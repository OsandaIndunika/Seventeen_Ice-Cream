import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import defaultChatbotApi, {
  CHATBOT_REQUEST_TIMEOUT,
} from "../services/chatbotApi";

import {
  CHATBOT_CART_OPERATIONS,
  normalizeSelectionItems,
  mergeSelectionItems,
  selectionItemsMatch,
  hasDuplicateSelectionItems,
  isUsableSelection,
  canConfirmSelection,
  prepareSelectionDisplay,
  createEmptySelection,
  getBelowMinimumItems,
  createCombinedSelectionReply,
  prepareSelectionActions,
} from "../utils/chatbotCartUtils";

// =====================================================
// CREATE CHATBOT REQUEST ERROR
// =====================================================

function createRequestError(message, code) {
  const error =
    new Error(message);

  error.code =
    code;

  return error;
}

// =====================================================
// CREATE ABORT ERROR
// =====================================================

function createAbortError() {
  const error =
    new Error(
      "The chatbot request was cancelled."
    );

  error.name =
    "AbortError";

  error.code =
    "ABORTED";

  return error;
}

// =====================================================
// NEW: CHECK WHETHER A SELECTION CAN BE VIEWED
//
// Viewing the cart and confirming an order are
// different operations.
//
// VIEW_CART:
//
// A valid, non-empty product selection can be viewed
// even when the wholesale minimum has not been met.
//
// ADD_TO_CART:
//
// Conversational checkout still requires complete
// backend validation and wholesale minimum eligibility.
// =====================================================

function canViewSelection(selection) {
  return (
    Boolean(selection) &&

    selection.valid === true &&

    Array.isArray(selection.items) &&

    selection.items.length > 0 &&

    isUsableSelection(selection)
  );
}

// =====================================================
// NEW: PREPARE GENERAL CHATBOT ACTIONS
//
// Preserve existing supported backend actions.
//
// Ensure that VIEW_CART is available for the current
// validated product selection.
//
// Do not introduce a checkout action when the current
// selection is invalid or below the wholesale minimum.
//
// This function only prepares display actions.
//
// Actual shopping cart synchronization remains in:
//
// ChatbotWidget.jsx
// CartContext.jsx
// =====================================================

function prepareCartActions(
  responseActions,

  selection,

  {
    allowCheckout = true,
  } = {}
) {
  const preparedActions =
    prepareSelectionActions(
      responseActions,

      allowCheckout
        ? selection
        : null
    );

  const actions =
    Array.isArray(preparedActions)

      ? preparedActions.filter((action) => {
          if (
            !action ||

            typeof action !== "object" ||

            typeof action.type !== "string"
          ) {
            return false;
          }

          // Preserve ordinary navigation actions.

          if (
            action.type !== "ADD_TO_CART"
          ) {
            return true;
          }

          // Only allow checkout with the complete
          // current validated selection.

          return (
            allowCheckout &&

            canConfirmSelection(selection) &&

            selectionItemsMatch(
              selection.items,

              action.items
            )
          );
        })

      : [];

  // ===================================================
  // ENSURE VIEW CART ACTION
  //
  // The customer can inspect the current selection
  // without starting registration or checkout.
  //
  // Do not require wholesale minimum quantities here.
  // ===================================================

  if (
    canViewSelection(selection) &&

    !actions.some(
      (action) =>
        action.type === "VIEW_CART"
    )
  ) {
    actions.push({
      type: "VIEW_CART",
    });
  }

  // ===================================================
  // PREVENT DUPLICATE VIEW CART BUTTONS
  // ===================================================

  let viewCartAdded = false;

  return actions.filter((action) => {
    if (action.type !== "VIEW_CART") {
      return true;
    }

    if (viewCartAdded) {
      return false;
    }

    viewCartAdded = true;

    return true;
  });
}

// =====================================================
// NEW: PREPARE SUGGESTED CUSTOMER QUESTIONS
//
// Preserve backend-supplied suggested questions.
//
// Only introduce cart-specific suggestions when
// explicitly requested by the current operation.
// =====================================================

function prepareSuggestedQuestions(
  questions,

  additionalQuestions = []
) {
  const source =
    Array.isArray(questions)

      ? questions

      : [];

  const additional =
    Array.isArray(additionalQuestions)

      ? additionalQuestions

      : [];

  return Array.from(
    new Set(
      [
        ...source,

        ...additional,
      ]
        .filter(
          (question) =>
            typeof question === "string" &&

            question.trim()
        )
        .map(
          (question) =>
            question.trim()
        )
    )
  );
}

// =====================================================
// MAIN GENERAL CHATBOT HOOK
//
// Responsibilities:
//
// - Retain conversational product selections.
// - Accept initial website shopping cart context.
// - Send general chatbot messages.
// - Merge newly requested products exactly once.
// - Validate complete merged product selections.
// - Preserve the previous cart after failed updates.
// - Reject stale or cancelled responses.
// - Prevent simultaneous cart updates.
// - Expose current validated checkout eligibility.
// - Prepare existing View Cart and checkout actions.
//
// Does not handle:
//
// - Direct CartContext mutations.
// - Website route navigation.
// - Registration.
// - Customer login.
// - GPS collection.
// - Payment details.
// - Credit amount verification.
// - Final order submission.
//
// Those responsibilities remain in the existing
// ChatbotWidget.jsx and useChatbotCheckout.js.
// =====================================================

export default function useChatbot({
  api = defaultChatbotApi,

  language = "en",
} = {}) {
  // ===================================================
  // CURRENT CONVERSATIONAL CART
  //
  // null:
  //
  // No independent conversational cart exists.
  //
  // The website cart supplied through payload.cartItems
  // may be used as the initial selection.
  //
  // Empty selection:
  //
  // The customer explicitly cleared the conversational
  // cart.
  //
  // Do not automatically reintroduce initial website
  // products after an explicit clear operation.
  // ===================================================

  const [
    currentSelection,

    setCurrentSelection,
  ] = useState(null);

  // ===================================================
  // EXISTING REQUEST STATE
  // ===================================================

  const [
    sending,

    setSending,
  ] = useState(false);

  const [
    error,

    setError,
  ] = useState("");

  // ===================================================
  // EXISTING REFERENCES
  //
  // currentSelectionRef:
  //
  // Contains the latest successfully validated
  // conversational cart.
  //
  // requestRef:
  //
  // Identifies the currently active request.
  //
  // mountedRef:
  //
  // Prevents updates after component unmounting.
  // ===================================================

  const currentSelectionRef =
    useRef(null);

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  // ===================================================
  // COMPONENT LIFECYCLE
  // ===================================================

  useEffect(() => {
    mountedRef.current =
      true;

    return () => {
      mountedRef.current =
        false;

      const controller =
        requestRef.current;

      requestRef.current =
        null;

      controller?.abort();
    };
  }, []);

  // ===================================================
  // COMMIT VALIDATED CART
  //
  // Keep the latest selection reference and React
  // state synchronized.
  //
  // CartContext synchronization is handled separately
  // by ChatbotWidget.jsx.
  // ===================================================

  const commitSelection =
    useCallback((selection) => {
      currentSelectionRef.current =
        selection;

      if (mountedRef.current) {
        setCurrentSelection(
          selection
        );
      }

      return selection;
    }, []);

  // ===================================================
  // GET LATEST CURRENT SELECTION
  //
  // Used by ChatbotWidget before:
  //
  // - Viewing the website shopping cart.
  // - Synchronizing selected products.
  // - Starting conversational checkout.
  // ===================================================

  const getCurrentSelection =
    useCallback(() => {
      return currentSelectionRef.current;
    }, []);

  // ===================================================
  // CANCEL PENDING CHATBOT REQUEST
  //
  // Cancellation must not clear an already validated
  // conversational cart.
  //
  // Remove the request identity before aborting so
  // delayed responses cannot update the cart.
  // ===================================================

  const cancelPendingRequest =
    useCallback(() => {
      const controller =
        requestRef.current;

      requestRef.current =
        null;

      controller?.abort();

      if (mountedRef.current) {
        setSending(false);
      }
    }, []);

  // ===================================================
  // CLEAR CONVERSATIONAL CART
  //
  // An explicitly cleared selection remains empty.
  //
  // This operation does not modify the normal
  // website CartContext.
  //
  // Products previously transferred into the website
  // cart remain in the website cart.
  // ===================================================

  const clearCart =
    useCallback(() => {
      cancelPendingRequest();

      const emptySelection =
        createEmptySelection(
          currentSelectionRef.current
        );

      commitSelection(
        emptySelection
      );

      if (mountedRef.current) {
        setError("");
      }

      return emptySelection;
    }, [
      cancelPendingRequest,

      commitSelection,
    ]);

  // ===================================================
  // UPDATED RESET CONVERSATIONAL CART
  //
  // Used when:
  //
  // - Starting a new conversation.
  // - Successfully transferring chatbot products
  //   to the website shopping cart.
  // - Successfully completing an actual order.
  //
  // IMPORTANT:
  //
  // Reset to null rather than an empty selection.
  //
  // The next conversation can then use the latest
  // website shopping cart as initial context.
  //
  // This prevents the old conversational selection
  // from being transferred or submitted again.
  //
  // Do not reset while the checkout controller has
  // an uncertain order submission.
  //
  // ChatbotWidget remains responsible for checking
  // the checkout controller's state.
  // ===================================================

  const resetCart =
    useCallback(() => {
      cancelPendingRequest();

      commitSelection(null);

      if (mountedRef.current) {
        setError("");
      }
    }, [
      cancelPendingRequest,

      commitSelection,
    ]);

  // ===================================================
  // CHECK WHETHER REQUEST IS STILL CURRENT
  //
  // Prevent stale backend responses from restoring
  // products after the customer clears, resets or
  // transfers their conversational cart.
  // ===================================================

  const ensureCurrentRequest =
    useCallback((controller) => {
      if (
        !mountedRef.current ||

        controller.signal.aborted ||

        requestRef.current !== controller
      ) {
        throw createAbortError();
      }
    }, []);

  // ===================================================
  // SEND GENERAL CHATBOT MESSAGE
  //
  // payload:
  //
  // {
  //   message,
  //   history,
  //   cartItems,
  //   language
  // }
  //
  // options:
  //
  // {
  //   signal,
  //   timeout,
  //   operation
  // }
  //
  // ADD:
  //
  // Merge newly returned product quantities into
  // the current conversational or initial website cart.
  //
  // REPLACE:
  //
  // Replace the conversational selection with the
  // new complete validated selection.
  //
  // VIEW and CLEAR:
  //
  // These operations are handled separately by
  // ChatbotWidget.jsx.
  // ===================================================

  const sendMessage =
    useCallback(async (
      payload,

      {
        signal,

        timeout =
          CHATBOT_REQUEST_TIMEOUT,

        operation =
          CHATBOT_CART_OPERATIONS.ADD,
      } = {}

    ) => {
      // ===============================================
      // VALIDATE SERVICE AVAILABILITY
      // ===============================================

      if (
        !api ||

        typeof api.sendMessage !==
          "function" ||

        typeof api.validateSelection !==
          "function"
      ) {
        throw createRequestError(
          "The chatbot API configuration is invalid.",

          "INVALID_API"
        );
      }

      if (!mountedRef.current) {
        throw createAbortError();
      }

      // ===============================================
      // PREVENT OVERLAPPING CART REQUESTS
      // ===============================================

      if (requestRef.current) {
        throw createRequestError(
          "A chatbot request is already in progress.",

          "CHATBOT_BUSY"
        );
      }

      if (signal?.aborted) {
        throw createAbortError();
      }

      // ===============================================
      // NORMALIZE DEFAULT CART OPERATION
      //
      // A regular question may not contain an explicit
      // cart command.
      //
      // Preserve the existing default ADD behaviour.
      // ===============================================

      const effectiveOperation =
        operation ??
        CHATBOT_CART_OPERATIONS.ADD;

      if (
        ![
          CHATBOT_CART_OPERATIONS.ADD,

          CHATBOT_CART_OPERATIONS.REPLACE,
        ].includes(effectiveOperation)
      ) {
        throw createRequestError(
          "This cart operation must be handled separately.",

          "INVALID_CART_OPERATION"
        );
      }

      // ===============================================
      // PREPARE REQUEST IDENTITY
      // ===============================================

      const controller =
        new AbortController();

      requestRef.current =
        controller;

      // Link ChatbotWidget cancellation to the
      // hook-owned request controller.

      const handleExternalAbort =
        () => {
          controller.abort();
        };

      signal?.addEventListener(
        "abort",

        handleExternalAbort,

        {
          once: true,
        }
      );

      setSending(true);

      setError("");

      // ===============================================
      // SNAPSHOT CURRENT CONVERSATIONAL CART
      //
      // This selection is retained if any part of the
      // next cart update fails.
      // ===============================================

      const previousSelection =
        currentSelectionRef.current;

      try {
        // =============================================
        // UPDATED: PREPARE CURRENT CART CONTEXT
        //
        // IMPORTANT FIX:
        //
        // If a conversational cart exists, the
        // conversational selection is authoritative.
        //
        // Otherwise, use the current website cart
        // provided by ChatbotWidget.jsx.
        //
        // Both the chatbot API and the initial cart
        // merge must use this same cart snapshot.
        //
        // This prevents website products from being
        // excluded from the complete selection.
        // =============================================

        const currentCartItems =

          previousSelection !== null

            ? normalizeSelectionItems(
                previousSelection.items,

                true
              )

            : normalizeSelectionItems(
                payload?.cartItems ?? [],

                true
              );

        if (
          !Array.isArray(currentCartItems)
        ) {
          throw createRequestError(
            "The current product selection is invalid.",

            "INVALID_CURRENT_CART"
          );
        }

        if (
          hasDuplicateSelectionItems(
            currentCartItems
          )
        ) {
          throw createRequestError(
            "The current cart contains duplicate product/flavour combinations.",

            "INVALID_CURRENT_CART"
          );
        }

        ensureCurrentRequest(
          controller
        );

        // =============================================
        // SEND GENERAL CHATBOT MESSAGE
        //
        // Only product identifiers, flavours,
        // quantities and general chatbot history
        // are sent to the chatbot service.
        //
        // Registration, authentication, payment
        // details and credit amounts remain handled
        // through the dedicated checkout controller.
        // =============================================

        const response =
          await api.sendMessage(
            {
              message:
                payload?.message,

              history:
                payload?.history ?? [],

              cartItems:
                currentCartItems,

              language:
                payload?.language ??
                language,
            },

            {
              signal:
                controller.signal,

              timeout,
            }
          );

        ensureCurrentRequest(
          controller
        );

        if (
          !response ||

          response.success !== true ||

          typeof response.reply !== "string" ||

          !response.reply.trim()
        ) {
          throw createRequestError(
            "The chatbot returned an invalid response.",

            "INVALID_CHATBOT_RESPONSE"
          );
        }

        // =============================================
        // GENERAL INFORMATION RESPONSE
        //
        // An ordinary AI answer must not change or
        // remove existing cart products.
        //
        // Examples:
        //
        // - What are the wholesale prices?
        // - What payment methods are available?
        // - What is the wholesale minimum quantity?
        //
        // Keep View Cart available when a usable
        // conversational cart already exists.
        //
        // Do not create a new cart merely because
        // the website cart was included as context.
        // =============================================

        if (!response.orderSelection) {
          const actions =
            prepareCartActions(
              response.actions,

              previousSelection,

              {
                allowCheckout: false,
              }
            );

          const suggestedQuestions =
            prepareSuggestedQuestions(
              response.suggestedQuestions,

              canViewSelection(
                previousSelection
              )

                ? [
                    "Show my cart",

                    "Clear my cart",
                  ]

                : []
            );

          return {
            response,

            selection:
              null,

            currentSelection:
              previousSelection,

            previousSelection,

            selectionChanged:
              false,

            cartUpdateFailed:
              false,

            cartError:
              "",

            reply:
              response.reply,

            actions,

            suggestedQuestions,
          };
        }

        // =============================================
        // PROCESS NEW PRODUCT SELECTION
        // =============================================

        try {
          const incomingSelection =
            response.orderSelection;

          // ===========================================
          // VALIDATE INCOMING PRODUCT SELECTION
          // ===========================================

          if (
            !isUsableSelection(
              incomingSelection
            )
          ) {
            throw createRequestError(
              "The newly requested product selection is invalid.",

              "INVALID_INCOMING_SELECTION"
            );
          }

          // ===========================================
          // NORMALIZE INCOMING PRODUCT ITEMS
          //
          // Normalize product IDs, flavours and
          // quantities using the existing utilities.
          //
          // Never trust an unverified AI-generated
          // total or selling price for the final cart.
          // ===========================================

          const incomingItems =
            normalizeSelectionItems(
              incomingSelection.items
            );

          if (
            !Array.isArray(incomingItems) ||

            incomingItems.length === 0
          ) {
            throw createRequestError(
              "No valid products were found in the requested selection.",

              "INVALID_INCOMING_SELECTION"
            );
          }

          // ===========================================
          // IMPORTANT FIX:
          //
          // DETERMINE EXISTING ITEMS
          //
          // OLD:
          //
          // previousSelection?.items ?? []
          //
          // This excluded previously selected website
          // products when previousSelection was null.
          //
          // NEW:
          //
          // currentCartItems
          //
          // Use the exact same cart supplied to the
          // chatbot API.
          //
          // ADD:
          //
          // Retain existing website/conversational
          // products and merge newly requested items.
          //
          // REPLACE:
          //
          // Start from an empty item list.
          // ===========================================

          const existingItems =

            effectiveOperation ===
              CHATBOT_CART_OPERATIONS.REPLACE

              ? []

              : currentCartItems;

          // ===========================================
          // MERGE PRODUCTS EXACTLY ONCE
          //
          // Example:
          //
          // Existing website cart:
          //
          // Vanilla cups: 10
          //
          // Chatbot request:
          //
          // Add 5 vanilla cups and 20 chocolate cups.
          //
          // Combined selection:
          //
          // Vanilla cups: 15
          // Chocolate cups: 20
          //
          // Do not perform another merge inside
          // ChatbotWidget.jsx.
          // ===========================================

          const mergedItems =
            mergeSelectionItems(
              existingItems,

              incomingItems
            );

          if (
            !Array.isArray(mergedItems) ||

            mergedItems.length === 0 ||

            hasDuplicateSelectionItems(
              mergedItems
            )
          ) {
            throw createRequestError(
              "The combined product selection is invalid.",

              "INVALID_MERGED_CART"
            );
          }

          ensureCurrentRequest(
            controller
          );

          // ===========================================
          // VALIDATE COMPLETE COMBINED CART
          //
          // Existing backend endpoint:
          //
          // POST
          // /api/public/chatbot/validate-selection
          //
          // Authoritative backend information:
          //
          // - Product IDs.
          // - Product names.
          // - Product flavours.
          // - Product quantities.
          // - Wholesale unit prices.
          // - Product subtotals.
          // - Total quantity.
          // - Total amount.
          // - Wholesale minimum requirements.
          //
          // No additional backend API is introduced.
          // ===========================================

          const validatedSelection =
            await api.validateSelection(
              mergedItems,

              {
                signal:
                  controller.signal,

                timeout,
              }
            );

          ensureCurrentRequest(
            controller
          );

          if (
            !isUsableSelection(
              validatedSelection
            )
          ) {
            throw createRequestError(
              "The complete cart could not be validated.",

              "CART_VALIDATION_FAILED"
            );
          }

          // ===========================================
          // VERIFY THE ENTIRE RESPONSE MATCHES
          // THE REQUESTED SELECTION
          //
          // Backend validation must not silently
          // omit or change product quantities.
          // ===========================================

          if (
            !selectionItemsMatch(
              mergedItems,

              validatedSelection.items
            )
          ) {
            throw createRequestError(
              "The validated cart differs from the requested cart.",

              "CART_SELECTION_MISMATCH"
            );
          }

          // ===========================================
          // PREPARE VERIFIED DISPLAY SELECTION
          //
          // Preserve the existing verified selection
          // format consumed by:
          //
          // ChatbotWidget.jsx
          // ChatbotMessage.jsx
          // ChatbotOrderSummary.jsx
          // ===========================================

          const selection =
            prepareSelectionDisplay(
              validatedSelection
            );

          if (
            !isUsableSelection(selection)
          ) {
            throw createRequestError(
              "Unable to prepare the complete product selection.",

              "INVALID_DISPLAY_SELECTION"
            );
          }

          // Ensure display preparation has not removed
          // or changed any validated product items.

          if (
            !selectionItemsMatch(
              mergedItems,

              selection.items
            )
          ) {
            throw createRequestError(
              "The display selection does not match the validated cart.",

              "DISPLAY_SELECTION_MISMATCH"
            );
          }

          // ===========================================
          // PREPARE CONSISTENT RESPONSE TEXT
          //
          // Prepare all response information before
          // committing the new selection.
          //
          // This ensures that an exception while
          // preparing the response does not leave
          // a partially committed cart update.
          // ===========================================

          const reply =
            createCombinedSelectionReply(
              selection,

              {
                updated:
                  existingItems.length > 0,
              }
            );

          if (
            typeof reply !== "string" ||

            !reply.trim()
          ) {
            throw createRequestError(
              "Unable to prepare the cart response.",

              "INVALID_CART_REPLY"
            );
          }

          // ===========================================
          // UPDATED: PREPARE CART ACTIONS
          //
          // ADD_TO_CART:
          //
          // Confirm & Continue to Order.
          //
          // Only available when the complete selection
          // meets all checkout requirements.
          //
          // VIEW_CART:
          //
          // Available for a valid non-empty selection.
          //
          // ChatbotWidget transfers this selection
          // into CartContext before navigating.
          // ===========================================

          const actions =
            prepareCartActions(
              response.actions,

              selection,

              {
                allowCheckout: true,
              }
            );

          // ===========================================
          // PREPARE SUGGESTED QUESTIONS
          // ===========================================

          const suggestedQuestions =
            prepareSuggestedQuestions(
              response.suggestedQuestions,

              [
                "Show my cart",

                "Clear my cart",
              ]
            );

          // ===========================================
          // FINAL REQUEST IDENTITY CHECK
          //
          // A cleared or transferred selection cannot
          // be restored by an old asynchronous response.
          // ===========================================

          ensureCurrentRequest(
            controller
          );

          // ===========================================
          // COMMIT ONLY THE COMPLETE VALIDATED CART
          //
          // The hook remains the single owner of the
          // conversational selection until the explicit
          // View Cart transfer occurs.
          // ===========================================

          commitSelection(
            selection
          );

          return {
            response,

            selection,

            currentSelection:
              selection,

            previousSelection,

            selectionChanged:
              true,

            cartUpdateFailed:
              false,

            cartError:
              "",

            reply,

            actions,

            suggestedQuestions,
          };

        } catch (cartError) {
          // ===========================================
          // IGNORE CANCELLED OR STALE REQUESTS
          //
          // These must not appear as ordinary cart
          // validation failures.
          // ===========================================

          ensureCurrentRequest(
            controller
          );

          // ===========================================
          // RETAIN PREVIOUS CART
          //
          // No new cart selection has been committed.
          //
          // Website CartContext also remains unchanged.
          // ===========================================

          const message =

            previousSelection?.items?.length

              ? (
                  "I could not validate the requested cart update. " +

                  "Your previous product selection has not been changed."
                )

              : (
                  "I could not validate the requested product selection. " +

                  "Please check the product name, flavour and quantity."
                );

          const cartErrorMessage =
            cartError?.message ||
            message;

          setError(
            cartErrorMessage
          );

          // ===========================================
          // PRESERVE PREVIOUS SAFE CART ACTIONS
          //
          // Never generate a checkout confirmation
          // for a failed product selection.
          //
          // A previously verified selection can still
          // be viewed when available.
          // ===========================================

          const actions =
            prepareCartActions(
              response.actions,

              previousSelection,

              {
                allowCheckout: false,
              }
            );

          return {
            response,

            selection:
              previousSelection,

            currentSelection:
              previousSelection,

            previousSelection,

            selectionChanged:
              false,

            cartUpdateFailed:
              true,

            cartError:
              cartErrorMessage,

            reply:
              message,

            actions,

            suggestedQuestions:

              canViewSelection(
                previousSelection
              )

                ? [
                    "Show my cart",
                  ]

                : [],
          };
        }

      } catch (requestError) {
        // =============================================
        // HANDLE CANCELLED REQUESTS
        // =============================================

        if (
          controller.signal.aborted ||

          requestRef.current !== controller ||

          !mountedRef.current
        ) {
          throw createAbortError();
        }

        setError(
          requestError?.message ||

          "The chatbot request could not be completed."
        );

        // Preserve existing error handling in
        // ChatbotWidget.jsx.

        throw requestError;

      } finally {
        // =============================================
        // CLEAN UP EXTERNAL ABORT LISTENER
        // =============================================

        signal?.removeEventListener(
          "abort",

          handleExternalAbort
        );

        // =============================================
        // RELEASE ONLY THE CURRENT REQUEST
        //
        // An old request must not unlock a newer
        // request that is already in progress.
        // =============================================

        if (
          requestRef.current === controller
        ) {
          requestRef.current =
            null;

          if (mountedRef.current) {
            setSending(false);
          }
        }
      }
    }, [
      api,

      language,

      ensureCurrentRequest,

      commitSelection,
    ]);

  // ===================================================
  // GET CURRENT CONVERSATIONAL CART ITEMS
  //
  // This is a read-only view of the current validated
  // conversational selection.
  //
  // Do not expose a second website shopping cart.
  // ===================================================

  const cartItems =
    useMemo(() => {
      return (
        currentSelection?.items ?? []
      );
    }, [
      currentSelection,
    ]);

  // ===================================================
  // CURRENT CART COUNT
  //
  // Number of different product/flavour combinations.
  // ===================================================

  const cartItemCount =
    cartItems.length;

  const hasCartItems =
    cartItemCount > 0;

  // ===================================================
  // CURRENT VERIFIED TOTAL QUANTITY
  //
  // Total number of units across all selected
  // products and flavours.
  // ===================================================

  const totalQuantity =

    currentSelection === null

      ? 0

      : currentSelection.totalQuantity ??
        null;

  // ===================================================
  // CURRENT VERIFIED TOTAL AMOUNT
  //
  // Only verified backend amounts are displayed.
  //
  // No independent wholesale price calculation is
  // introduced in this hook.
  // ===================================================

  const totalAmount =

    currentSelection === null

      ? 0

      : currentSelection.totalAmount ??
        null;

  // ===================================================
  // BELOW-MINIMUM PRODUCT ENTRIES
  //
  // Existing utility and backend minimum information
  // remain authoritative.
  // ===================================================

  const belowMinimumItems =
    useMemo(() => {
      return getBelowMinimumItems(
        currentSelection
      );
    }, [
      currentSelection,
    ]);

  // ===================================================
  // NEW: CURRENT VIEW CART ELIGIBILITY
  //
  // Viewing a valid cart does not require the
  // minimum wholesale order quantity.
  //
  // The normal cart page independently verifies
  // quantities and current prices before checkout.
  // ===================================================

  const viewCartAllowed =
    !sending &&

    canViewSelection(
      currentSelection
    );

  // ===================================================
  // EXISTING CHECKOUT ELIGIBILITY
  //
  // Starting the conversational checkout requires
  // the complete validated selection and successful
  // wholesale minimum validation.
  // ===================================================

  const checkoutAllowed =
    !sending &&

    canConfirmSelection(
      currentSelection
    );

  // ===================================================
  // VERIFY LATEST CHECKOUT SELECTION
  //
  // Used by ChatbotWidget before entering the
  // existing useChatbotCheckout workflow.
  //
  // Historical or outdated selections are rejected.
  // ===================================================

  const confirmSelection =
    useCallback((items) => {
      if (
        !mountedRef.current ||

        requestRef.current
      ) {
        return false;
      }

      const selection =
        currentSelectionRef.current;

      return (
        canConfirmSelection(selection) &&

        selectionItemsMatch(
          selection.items,

          items
        )
      );
    }, []);

  // ===================================================
  // NEW: VERIFY LATEST VIEW CART SELECTION
  //
  // Optional read-only helper.
  //
  // Existing callers do not need to use this method.
  //
  // Can be used by ChatbotWidget before transferring
  // the current selection to CartContext.
  //
  // Unlike confirmSelection(), wholesale minimums
  // are not required for viewing the cart.
  //
  // This method does not modify either cart.
  // ===================================================

  const confirmViewSelection =
    useCallback((items) => {
      if (
        !mountedRef.current ||

        requestRef.current
      ) {
        return false;
      }

      const selection =
        currentSelectionRef.current;

      if (
        !canViewSelection(selection)
      ) {
        return false;
      }

      return selectionItemsMatch(
        selection.items,

        items
      );
    }, []);

  // ===================================================
  // EXISTING CLEAR DISPLAY ERROR
  // ===================================================

  const clearError =
    useCallback(() => {
      if (mountedRef.current) {
        setError("");
      }
    }, []);

  // ===================================================
  // PUBLIC HOOK INTERFACE
  //
  // All existing properties and methods preserved.
  //
  // New optional properties:
  //
  // viewCartAllowed
  // confirmViewSelection
  //
  // No existing components are required to change
  // their current hook method calls.
  // ===================================================

  return {
    // ===============================================
    // GENERAL REQUEST STATE
    // ===============================================

    sending,

    busy:
      sending,

    error,

    // ===============================================
    // CURRENT CONVERSATIONAL CART
    // ===============================================

    currentSelection,

    currentSelectionRef,

    cartItems,

    cartItemCount,

    hasCartItems,

    totalQuantity,

    totalAmount,

    belowMinimumItems,

    minimumsMet:
      currentSelection?.minimumsMet === true,

    // ===============================================
    // CURRENT CART ELIGIBILITY
    // ===============================================

    viewCartAllowed,

    checkoutAllowed,

    // ===============================================
    // GENERAL CHATBOT OPERATIONS
    // ===============================================

    sendMessage,

    getCurrentSelection,

    confirmSelection,

    confirmViewSelection,

    clearCart,

    resetCart,

    clearError,

    cancelPendingRequest,
  };
}

// =====================================================
// EXISTING NAMED EXPORT
// =====================================================

export {
  useChatbot,
};