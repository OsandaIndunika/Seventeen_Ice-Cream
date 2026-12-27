import {
  ShoppingCart,
  ArrowRight,
  IceCreamCone,
  ClipboardList,
  CheckCircle2,
  UserRound,
  Store,
  Wallet,
  XCircle,
  MapPin,
  RefreshCw,
  Banknote,
  Landmark,
  ReceiptText,
} from "lucide-react";

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// SUPPORTED CHATBOT BACKEND ACTIONS
//
// Existing backend actions preserved.
//
// These actions are not generated from arbitrary
// AI instructions.
// =====================================================

const ACTION_CONFIG = Object.freeze({

  ADD_TO_CART: {
    label:
      "Confirm & Continue to Order",

    icon:
      ShoppingCart,

    primary:
      true,
  },

  VIEW_CART: {
    label:
      "View Cart",

    icon:
      ShoppingCart,
  },

  BROWSE_FLAVOURS: {
    label:
      "Browse Flavours",

    icon:
      IceCreamCone,
  },

  VIEW_HOW_TO_ORDER: {
    label:
      "How to Order",

    icon:
      ClipboardList,
  },

  VIEW_PRODUCT: {
    label:
      "View Product",

    icon:
      ArrowRight,
  },

  VIEW_PRODUCT_DETAILS: {
    label:
      "View Product Details",

    icon:
      ArrowRight,
  },

  VIEW_WHOLESALE: {
    label:
      "Wholesale Information",

    icon:
      Store,
  },

});

// =====================================================
// SUPPORTED PAYMENT METHOD ICONS
//
// Only the following payment methods are supported:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Cash on Delivery remains excluded.
//
// These icons do not determine customer payment
// eligibility.
// =====================================================

const PAYMENT_ICONS = Object.freeze({

  CASH:
    Banknote,

  BANK_TRANSFER:
    Landmark,

  CHEQUE:
    ReceiptText,

  CREDIT:
    Wallet,

});

// =====================================================
// NEW: CREDIT CHECKOUT ACTION
//
// Supplied dynamically by useChatbotCheckout.js.
//
// This action returns the customer to the Credit
// amount input so that a new backend quotation
// can be requested.
//
// It does not process a payment, modify an existing
// order or independently approve credit.
// =====================================================

const CREDIT_AMOUNT_ACTION =
  "credit_amount";

// =====================================================
// UPDATED CHECKOUT CHOICE ICONS
//
// Existing checkout icons preserved.
//
// NEW:
//
// credit_amount -> Banknote
//
// No new choice is automatically generated.
// =====================================================

function getChoiceIcon(value) {
  const paymentCode =
    normalizePaymentMethod(value);

  // ===================================================
  // SUPPORTED PAYMENT METHOD ICONS
  // ===================================================

  if (
    isSupportedPaymentMethod(
      paymentCode
    )
  ) {
    return (
      PAYMENT_ICONS[paymentCode] ||

      Wallet
    );
  }

  // ===================================================
  // EXISTING CONVERSATIONAL ICONS
  // ===================================================

  const choice =
    String(value ?? "")
      .trim()
      .toLowerCase();

  switch (choice) {

    case "login":

      return UserRound;

    case "register":

      return Store;

    case "confirm":

      return CheckCircle2;

    case "cancel":

      return XCircle;

    case "restart":

      return RefreshCw;

    case "payment":

      return Wallet;

    case "delivery":

      return MapPin;

    // ===============================================
    // NEW: CHANGE CREDIT AMOUNT
    //
    // The customer can change the intended cash
    // payment before final order confirmation.
    // ===============================================

    case CREDIT_AMOUNT_ACTION:

      return Banknote;

    default:

      return ArrowRight;
  }
}

// =====================================================
// UPDATED: NORMALIZE CHECKOUT CHOICES
//
// Existing registration and checkout choices preserved.
//
// Unsupported payment choices are removed.
//
// NEW:
//
// Supports the following checkout action:
//
// {
//   label: "Change Credit Amount",
//   value: "credit_amount"
// }
//
// This action is not treated as a payment method.
//
// It must not appear in payment-only mode.
//
// The checkout controller determines whether the
// action is currently available.
// =====================================================

function normalizeCheckoutChoices(
  choices,

  paymentOnly = false
) {
  if (!Array.isArray(choices)) {
    return [];
  }

  const seen =
    new Set();

  const result =
    [];

  for (const choice of choices) {
    if (
      !choice ||

      typeof choice !== "object" ||

      Array.isArray(choice) ||

      typeof choice.value !== "string" ||

      !choice.value.trim() ||

      !choice.label
    ) {
      continue;
    }

    // ===============================================
    // NORMALIZE PAYMENT METHOD
    // ===============================================

    const paymentCode =
      normalizePaymentMethod(
        choice.value
      );

    const supportedPayment =
      isSupportedPaymentMethod(
        paymentCode
      );

    // ===============================================
    // NEW: IDENTIFY CREDIT AMOUNT CHANGE ACTION
    //
    // CREDIT is a payment method.
    //
    // credit_amount is a checkout action.
    //
    // They must remain separate.
    // ===============================================

    const choiceValue =
      choice.value
        .trim()
        .toLowerCase();

    const isCreditAmountAction =
      choiceValue === CREDIT_AMOUNT_ACTION;

    // ===============================================
    // REMOVE OBSOLETE CASH ON DELIVERY
    // ===============================================

    if (
      paymentCode === "CASH_ON_DELIVERY" ||

      paymentCode === "COD"
    ) {
      continue;
    }

    // ===============================================
    // PAYMENT-ONLY MODE
    //
    // Accept only:
    //
    // Cash
    // Bank Transfer
    // Cheque
    // Credit
    //
    // The Change Credit Amount action belongs to
    // final order review, not payment selection.
    // ===============================================

    if (
      paymentOnly &&

      !supportedPayment
    ) {
      continue;
    }

    // ===============================================
    // FILTER INELIGIBLE PAYMENT METHODS
    // ===============================================

    if (
      supportedPayment &&

      (
        choice.available === false ||

        choice.eligible === false
      )
    ) {
      continue;
    }

    // ===============================================
    // RESPECT CREDIT AMOUNT ACTION AVAILABILITY
    //
    // Do not introduce this action independently.
    //
    // Display it only if the checkout hook supplies
    // it and does not explicitly mark it unavailable.
    // ===============================================

    if (
      isCreditAmountAction &&

      (
        choice.available === false ||

        choice.eligible === false
      )
    ) {
      continue;
    }

    // ===============================================
    // PREVENT DUPLICATE CHOICES
    // ===============================================

    const key =

      supportedPayment

        ? `payment:${paymentCode}`

        : isCreditAmountAction

          ? `choice:${CREDIT_AMOUNT_ACTION}`

          : `choice:${choice.value}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);

    // ===============================================
    // NORMALIZED CHECKOUT CHOICE
    // ===============================================

    result.push({

      ...choice,

      // Preserve the existing checkout value.
      //
      // The credit_amount action must be forwarded
      // to the checkout hook without converting it
      // into the CREDIT payment method.

      value:
        choice.value,

      // Use consistent payment display labels.

      label:

        supportedPayment

          ? getPaymentMethodLabel(
              paymentCode
            )

          : isCreditAmountAction

            ? "Change Credit Amount"

            : choice.label,

      primary:
        choice.primary === true,

      disabled:
        choice.disabled === true,

      isPayment:
        supportedPayment,

      paymentCode:

        supportedPayment

          ? paymentCode

          : null,

      // NEW: Credit amount change action indicator.

      isCreditAmountAction,
    });
  }

  return result;
}

// =====================================================
// ACTION BUTTON
//
// Existing visual design preserved.
// =====================================================

function ActionButton({
  label,

  icon: Icon,

  onClick,

  disabled = false,

  primary = false,

  danger = false,
}) {
  return (
    <button
      type="button"

      onClick={onClick}

      disabled={disabled}

      className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${
        primary

          ? "border-[#3654FF] bg-[#3654FF] text-white hover:bg-[#233BC8]"

          : danger

            ? "border-red-200 bg-white text-red-600 hover:bg-red-50"

            : "border-[#DCE6FF] bg-white text-[#3654FF] hover:bg-[#EDF1FF]"
      }`}
    >

      {/* ACTION ICON */}

      {Icon && (

        <Icon
          size={17}

          className="shrink-0"
        />

      )}

      {/* ACTION LABEL */}

      <span className="text-center">

        {label}

      </span>

    </button>
  );
}

// =====================================================
// MAIN CHATBOT ACTIONS
//
// Existing props preserved:
//
// actions
// choices
// suggestedQuestions
// onAction
// onChoice
// onSuggestion
// disabled
// checkoutActive
// paymentOnly
//
// NEW:
//
// Supports the dynamically supplied credit_amount
// checkout action.
//
// No new props are required.
//
// Actual credit amount changes remain controlled by
// ChatbotWidget.jsx and useChatbotCheckout.js.
// =====================================================

export default function ChatbotActions({
  actions = [],

  choices = [],

  suggestedQuestions = [],

  onAction,

  onChoice,

  onSuggestion,

  disabled = false,

  checkoutActive = false,

  paymentOnly = false,
}) {

  // ===================================================
  // SUPPORTED AI / RULE-BASED ACTIONS
  // ===================================================

  const supportedActions = (
    Array.isArray(actions)

      ? actions

      : []
  ).filter((action) => {

    if (
      !action ||

      !Object.prototype.hasOwnProperty.call(
        ACTION_CONFIG,

        action.type
      )
    ) {
      return false;
    }

    // ===============================================
    // VALIDATE ORDER SELECTION ACTION
    // ===============================================

    if (
      action.type === "ADD_TO_CART"
    ) {
      return (
        Array.isArray(action.items) &&

        action.items.length > 0
      );
    }

    // ===============================================
    // VALIDATE PRODUCT NAVIGATION ACTIONS
    // ===============================================

    if (
      [
        "VIEW_PRODUCT",

        "VIEW_PRODUCT_DETAILS",
      ].includes(action.type)
    ) {
      return Boolean(
        action.productId
      );
    }

    return true;
  });

  // ===================================================
  // UPDATED CONVERSATIONAL CHECKOUT CHOICES
  //
  // Removes unsupported legacy payment options.
  //
  // Preserves:
  //
  // Registration
  // Login
  // Delivery
  // Eligible payment methods
  // Change Credit Amount
  // Final order confirmation
  // Retry Same Order
  // Cancel checkout
  //
  // Only supplied checkout choices are rendered.
  // ===================================================

  const checkoutChoices =
    normalizeCheckoutChoices(
      choices,

      paymentOnly
    );

  // ===================================================
  // SUGGESTED CUSTOMER QUESTIONS
  //
  // Existing suggested question behavior preserved.
  // ===================================================

  const suggestions = [
    ...new Set(
      (
        Array.isArray(
          suggestedQuestions
        )

          ? suggestedQuestions

          : []
      )
        .filter(
          (question) =>
            typeof question === "string"
        )
        .map(
          (question) =>
            question.trim()
        )
        .filter(Boolean)
    ),
  ].slice(0, 5);

  // ===================================================
  // UPDATED: HANDLE CURRENT CHECKOUT CHOICE
  //
  // Existing checkout interaction restrictions
  // remain unchanged.
  //
  // The credit_amount action is forwarded to the
  // checkout hook through the existing onChoice
  // callback.
  // ===================================================

  function handleCheckoutChoice(choice) {
    if (
      disabled ||

      !checkoutActive ||

      !choice ||

      choice.disabled ||

      typeof onChoice !== "function"
    ) {
      return;
    }

    // ===============================================
    // PREVENT SELECTING UNSUPPORTED PAYMENT METHODS
    // ===============================================

    if (
      paymentOnly &&

      !isSupportedPaymentMethod(
        choice.paymentCode
      )
    ) {
      return;
    }

    // ===============================================
    // VERIFY CURRENT CHOICE AVAILABILITY
    //
    // Do not execute a historical or unsupported
    // checkout action.
    // ===============================================

    const available =
      checkoutChoices.some(
        (entry) =>

          entry.value === choice.value &&

          entry.disabled !== true
      );

    if (!available) {
      return;
    }

    // ===============================================
    // NEW: CHANGE CREDIT AMOUNT ROUTING
    //
    // This action is forwarded to:
    //
    // ChatbotWidget.handleChoice("credit_amount")
    //
    // The widget then sends the action to
    // useChatbotCheckout.
    //
    // The existing checkout hook invalidates the
    // previous unsubmitted quote and returns the
    // customer to the Credit amount input.
    // ===============================================

    if (choice.isCreditAmountAction) {

      if (paymentOnly) {
        return;
      }

      return onChoice(
        choice.value
      );
    }

    // ===============================================
    // EXISTING CHECKOUT ACTION ROUTING
    //
    // Preserve the value and return the callback
    // result.
    // ===============================================

    return onChoice(
      choice.value
    );
  }

  // ===================================================
  // HANDLE GENERAL CHATBOT ACTION
  // ===================================================

  function handleGeneralAction(action) {
    if (
      disabled ||

      checkoutActive ||

      typeof onAction !== "function"
    ) {
      return;
    }

    if (
      !supportedActions.includes(action)
    ) {
      return;
    }

    onAction(action);
  }

  // ===================================================
  // HANDLE SUGGESTED QUESTION
  // ===================================================

  function handleSuggestion(question) {
    if (
      disabled ||

      checkoutActive ||

      typeof onSuggestion !== "function" ||

      !suggestions.includes(question)
    ) {
      return;
    }

    onSuggestion(question);
  }

  // ===================================================
  // CHECKOUT MODE
  //
  // Hide old product actions and normal AI suggestions
  // while registration or checkout is active.
  //
  // Only current checkout controller choices
  // are displayed.
  //
  // During an uncertain submission, ChatbotWidget
  // supplies only the permitted Retry Same Order action.
  //
  // No additional checkout buttons are generated here.
  // ===================================================

  if (checkoutActive) {

    if (checkoutChoices.length === 0) {
      return null;
    }

    return (
      <div className="space-y-2">

        {checkoutChoices.map(
          (choice) => (

            <ActionButton

              key={choice.value}

              label={
                choice.label
              }

              icon={
                getChoiceIcon(

                  choice.isPayment

                    ? choice.paymentCode

                    : choice.value

                )
              }

              // Final order confirmation and Retry
              // Same Order remain primary actions.
              //
              // Change Credit Amount is a secondary
              // action by default.

              primary={
                choice.primary ||

                choice.value === "confirm"
              }

              danger={
                choice.value === "cancel"
              }

              disabled={
                disabled ||

                choice.disabled ||

                typeof onChoice !== "function"
              }

              onClick={() =>
                handleCheckoutChoice(
                  choice
                )
              }

            />

          )
        )}

      </div>
    );
  }

  // ===================================================
  // NORMAL CHATBOT MODE
  //
  // Existing product actions and suggested questions
  // remain unchanged.
  // ===================================================

  if (
    !supportedActions.length &&

    !suggestions.length
  ) {
    return null;
  }

  return (
    <div className="mt-3 space-y-3">

      {/* =============================================
          GENERAL CHATBOT ACTIONS
          ============================================= */}

      {supportedActions.length > 0 && (

        <div className="space-y-2">

          {supportedActions.map(
            (action, index) => {

              const configuration =
                ACTION_CONFIG[action.type];

              return (
                <ActionButton

                  key={
                    `${action.type}-${index}`
                  }

                  label={
                    configuration.label
                  }

                  icon={
                    configuration.icon
                  }

                  primary={
                    configuration.primary
                  }

                  disabled={
                    disabled ||

                    typeof onAction !== "function"
                  }

                  onClick={() =>
                    handleGeneralAction(
                      action
                    )
                  }

                />
              );
            }
          )}

        </div>

      )}

      {/* =============================================
          SUGGESTED CUSTOMER QUESTIONS
          ============================================= */}

      {suggestions.length > 0 && (

        <div className="flex flex-wrap gap-2">

          {suggestions.map(
            (question) => (

              <button
                key={question}

                type="button"

                onClick={() =>
                  handleSuggestion(
                    question
                  )
                }

                disabled={
                  disabled ||

                  typeof onSuggestion !== "function"
                }

                className="rounded-full border border-[#DCE6FF] bg-[#FAFBFF] px-3 py-2 text-[11px] font-medium leading-5 text-[#3654FF] transition hover:bg-[#EAF0FF] disabled:cursor-not-allowed disabled:opacity-40"
              >

                {question}

              </button>

            )
          )}

        </div>

      )}

    </div>
  );
}