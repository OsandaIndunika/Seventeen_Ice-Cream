import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import {
  MessageCircle,
  X,
  RotateCcw,
  ArrowRight,
} from "lucide-react";

import { useCart } from "../../context/CartContext";

import ChatbotHeader from "./ChatbotHeader";
import ChatbotInput from "./ChatbotInput";

import ChatbotMessage, {
  ChatbotTypingIndicator,
} from "./ChatbotMessage";

import ChatbotActions from "./ChatbotActions";

// =====================================================
// GENERAL CHATBOT HOOK
// =====================================================

import useChatbot from "../../hooks/useChatbot";

// =====================================================
// EXISTING CONVERSATIONAL CHECKOUT HOOK
// =====================================================

import useChatbotCheckout from "../../hooks/useChatbotCheckout";

// =====================================================
// EXISTING CHECKOUT API
// =====================================================

import {
  createChatbotCheckoutApi,
} from "../../services/chatbotCheckoutApi";

// =====================================================
// GENERAL CHATBOT API HELPERS
// =====================================================

import {
  CHATBOT_REQUEST_TIMEOUT,
  MAX_MESSAGE_LENGTH,
  normalizeChatbotLanguage,
  prepareChatbotHistory,
} from "../../services/chatbotApi";

// =====================================================
// CONVERSATIONAL CART UTILITIES
// =====================================================

import {
  MAX_CART_ITEMS,
  MAX_ORDER_ITEM_QUANTITY,
  CHATBOT_CART_OPERATIONS,
  normalizeSelectionItems,
  selectionItemsMatch,
  getCartCommand,
  createEmptySelection,
  canConfirmSelection,
  prepareSelectionActions,
  createCombinedSelectionReply,
} from "../../utils/chatbotCartUtils";

// =====================================================
// EXISTING CHECKOUT UTILITIES
// =====================================================

import {
  CHATBOT_STEPS,
  isRegistrationStep,
  isSensitiveStep,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// EXISTING CREDIT AND PRODUCT VALIDATION
// =====================================================

import {
  moneyToCents,
  validateCreditPaymentDetails,
  createSelectionKey,
  validateCheckoutSelection,
} from "../../utils/chatbotValidation";

// =====================================================
// GENERAL CONFIGURATION
// =====================================================

const EMPTY_ADAPTERS = Object.freeze({});

// =====================================================
// EXISTING APPLICATION ROUTES
// =====================================================

const ROUTES = Object.freeze({
  FLAVOURS: "/flavours",

  CART: "/cart",

  HOW_TO_ORDER: "/how-to-order",

  WHOLESALE: "/wholesale",
});

// =====================================================
// INITIAL SUGGESTED QUESTIONS
// =====================================================

const INITIAL_SUGGESTIONS = [
  "Show me available ice cream products.",

  "What are the wholesale prices?",

  "How do I place an order?",

  "What payment methods are available?",
];

// =====================================================
// CREATE CHAT MESSAGE
// =====================================================

let messageSequence = 0;

function createMessage(
  role,
  text,
  additional = {}
) {
  messageSequence += 1;

  return {
    id: `chat-${Date.now()}-${messageSequence}`,

    role,

    text,

    timestamp: new Date().toISOString(),

    ...additional,
  };
}

// =====================================================
// INITIAL WELCOME MESSAGE
// =====================================================

function createWelcomeMessage() {
  return createMessage(
    "assistant",

    "Hello! Welcome to Seventeen Ice Cream by Sathutu Sina Dairies. 🍦\n\n" +

      "I can help you explore our products, check wholesale prices, " +

      "register your business and place wholesale orders.\n\n" +

      "How can I help you today?",

    {
      source: "LOCAL",

      suggestedQuestions: INITIAL_SUGGESTIONS,
    }
  );
}

// =====================================================
// NORMALIZE AVAILABLE PAYMENT METHODS
//
// Supported methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Only backend-authorized methods are displayed.
// =====================================================

function preparePaymentMethods(methods) {
  if (!Array.isArray(methods)) {
    return [];
  }

  const seen =
    new Set();

  const result =
    [];

  for (const method of methods) {
    if (
      !method ||

      method.available === false ||

      method.eligible === false ||

      method.disabled === true
    ) {
      continue;
    }

    const rawCode =

      typeof method === "string"

        ? method

        : method.code;

    const code =
      normalizePaymentMethod(rawCode);

    if (
      !isSupportedPaymentMethod(code) ||

      seen.has(code)
    ) {
      continue;
    }

    seen.add(code);

    result.push({
      ...(
        typeof method === "object"

          ? method

          : {}
      ),

      code,

      label:
        getPaymentMethodLabel(code),

      requiresDetails:

        code === "CREDIT" ||

        method.requiresDetails === true,

      detailsPrompt:

        typeof method.detailsPrompt === "string"

          ? method.detailsPrompt

          : "",
    });
  }

  return result;
}

// =====================================================
// PREPARE CURRENT CHECKOUT CHOICES
//
// Existing registration and delivery choices preserved.
//
// Change Credit Amount is obtained dynamically from
// the checkout hook during final order review.
// =====================================================

function prepareCheckoutChoices(
  choices,

  step,

  paymentMethods
) {
  if (!Array.isArray(choices)) {
    return [];
  }

  const availablePayments =
    new Set(
      preparePaymentMethods(
        paymentMethods
      ).map(
        (method) =>
          method.code
      )
    );

  const seen =
    new Set();

  const result =
    [];

  for (const choice of choices) {
    if (
      !choice ||

      typeof choice.value !== "string" ||

      !choice.value.trim() ||

      !choice.label
    ) {
      continue;
    }

    const code =
      normalizePaymentMethod(
        choice.value
      );

    // Remove discontinued payment methods.

    if (
      code === "CASH_ON_DELIVERY" ||

      code === "COD"
    ) {
      continue;
    }

    // Backend-authorized payment choices.

    if (
      step === CHATBOT_STEPS.PAYMENT_METHOD
    ) {
      if (
        !isSupportedPaymentMethod(code) ||

        !availablePayments.has(code) ||

        choice.available === false ||

        choice.eligible === false ||

        seen.has(code)
      ) {
        continue;
      }

      seen.add(code);

      result.push({
        ...choice,

        value:
          code,

        label:
          getPaymentMethodLabel(code),

        disabled:
          choice.disabled === true,
      });

      continue;
    }

    // Preserve all other checkout choices.

    if (seen.has(choice.value)) {
      continue;
    }

    seen.add(choice.value);

    result.push({
      ...choice,
    });
  }

  return result;
}

// =====================================================
// EXISTING PREPARE NORMAL WEBSITE CART CONTEXT
//
// Only product IDs, flavours and quantities are
// forwarded to the general chatbot API.
//
// No private checkout information is included.
// =====================================================

function prepareWebsiteCartItems(cart) {
  if (!Array.isArray(cart)) {
    return [];
  }

  return cart
    .filter((item) => {
      if (!item) {
        return false;
      }

      const productId =
        String(
          item.productId ?? ""
        ).trim();

      const flavour =
        String(
          item.selectedFlavour ||

          item.flavour ||

          ""
        ).trim();

      const quantity =
        Number(item.quantity);

      return (
        productId !== "" &&

        flavour !== "" &&

        Number.isSafeInteger(quantity) &&

        quantity > 0 &&

        quantity <= MAX_ORDER_ITEM_QUANTITY
      );
    })
    .map((item) => ({
      productId:
        String(
          item.productId
        ).trim(),

      flavour:
        String(
          item.selectedFlavour ||

          item.flavour
        ).trim(),

      quantity:
        Number(item.quantity),
    }));
}

// =====================================================
// NEW: GET CART PRODUCT / FLAVOUR KEY
//
// Uses the shared normalization logic.
//
// Vanilla and Chocolate remain separate cart entries.
//
// Existing yoghurt flavour aliases remain compatible.
// =====================================================

function getCartSelectionKey(item) {
  if (!item) {
    return null;
  }

  const productId =
    item.productId;

  const flavour =
    item.selectedFlavour ||

    item.flavour;

  if (
    productId === null ||

    productId === undefined ||

    !String(productId).trim() ||

    !String(flavour ?? "").trim()
  ) {
    return null;
  }

  return createSelectionKey(
    productId,

    flavour
  );
}

// =====================================================
// NEW: PREPARE INITIAL WEBSITE CART SNAPSHOT
//
// Two separate snapshots are required.
//
// allItems:
//
// All website quantities originally supplied to
// the chatbot.
//
// manualItems:
//
// Only manually added website quantities.
//
// The second snapshot is supplied to syncChatbotCart
// because previously synchronized quantities are
// already tracked separately by CartContext.
//
// This prevents both duplication and accidental
// removal of existing chatbot-imported quantities.
// =====================================================

function prepareWebsiteCartSnapshot(cart) {
  const allItems =
    prepareWebsiteCartItems(cart);

  const sourceMap =
    new Map();

  if (Array.isArray(cart)) {
    for (const item of cart) {
      const key =
        getCartSelectionKey(item);

      if (!key) {
        continue;
      }

      const quantity =
        Number(item.quantity);

      if (
        !Number.isSafeInteger(quantity) ||

        quantity < 1
      ) {
        continue;
      }

      const rawImportedQuantity =
        Number(
          item.chatbotQuantity ?? 0
        );

      const importedQuantity =

        Number.isSafeInteger(
          rawImportedQuantity
        ) &&

        rawImportedQuantity >= 0 &&

        rawImportedQuantity <= quantity

          ? rawImportedQuantity

          : 0;

      const manualQuantity =
        quantity -

        importedQuantity;

      sourceMap.set(
        key,

        manualQuantity
      );
    }
  }

  const manualItems =
    allItems
      .map((item) => {
        const key =
          getCartSelectionKey(item);

        return {
          ...item,

          quantity:
            sourceMap.get(key) ??
            item.quantity,
        };
      })
      .filter(
        (item) =>
          item.quantity > 0
      );

  return {
    allItems,

    manualItems,
  };
}

// =====================================================
// NEW: PREPARE VERIFIED CART SYNCHRONIZATION ITEMS
//
// The complete selection must already have been
// validated by the existing chatbot backend.
//
// This helper preserves authoritative product
// prices, quantities and product information.
//
// Do not require minimumsMet here.
//
// Customers may view a cart containing quantities
// below the wholesale minimum and adjust them
// in the normal website cart.
// =====================================================

function prepareCartSynchronizationItems(
  selection,

  websiteCart = []
) {
  if (
    !selection ||

    typeof selection !== "object" ||

    selection.valid !== true ||

    !Array.isArray(selection.items) ||

    selection.items.length === 0
  ) {
    return null;
  }

  // Strictly reject duplicate product/flavour entries.

  const validation =
    validateCheckoutSelection(
      selection.items
    );

  if (!validation.valid) {
    return null;
  }

  const existingProductMap =
    new Map();

  if (Array.isArray(websiteCart)) {
    for (const item of websiteCart) {
      const key =
        getCartSelectionKey(item);

      if (key) {
        existingProductMap.set(
          key,

          item
        );
      }
    }
  }

  const result =
    [];

  let totalCents = 0;

  let totalQuantity = 0;

  for (const item of selection.items) {

    const quantity =
      Number(item.quantity);

    const unitPrice =
      item.unitPrice ??
      item.price;

    const unitPriceCents =
      moneyToCents(
        unitPrice,

        false
      );

    if (
      !Number.isSafeInteger(quantity) ||

      quantity < 1 ||

      unitPriceCents === null
    ) {
      return null;
    }

    const expectedSubtotal =
      unitPriceCents *
      quantity;

    if (
      !Number.isSafeInteger(
        expectedSubtotal
      )
    ) {
      return null;
    }

    const suppliedSubtotal =
      moneyToCents(

        item.subtotal ??
        item.lineTotal,

        false
      );

    if (
      suppliedSubtotal === null ||

      suppliedSubtotal !==
        expectedSubtotal
    ) {
      return null;
    }

    totalCents +=
      expectedSubtotal;

    totalQuantity +=
      quantity;

    if (
      !Number.isSafeInteger(totalCents) ||

      !Number.isSafeInteger(totalQuantity)
    ) {
      return null;
    }

    const key =
      getCartSelectionKey(item);

    if (!key) {
      return null;
    }

    const existingProduct =
      existingProductMap.get(key);

    const selectedFlavour =
      String(
        item.selectedFlavour ||

        item.flavour ||

        ""
      ).trim();

    result.push({

      productId:
        item.productId,

      productName:
        item.productName ||

        item.name ||

        existingProduct?.name ||

        "Ice Cream",

      name:
        item.productName ||

        item.name ||

        existingProduct?.name ||

        "Ice Cream",

      size:
        item.size ||

        existingProduct?.size ||

        "",

      unit:
        item.unit ||

        existingProduct?.unit ||

        "unit",

      flavour:
        selectedFlavour,

      selectedFlavour,

      quantity,

      unitPrice:
        unitPriceCents / 100,

      price:
        unitPriceCents / 100,

      subtotal:
        expectedSubtotal / 100,

      image:
        item.image ||

        item.imageUrl ||

        existingProduct?.image ||

        "",
    });
  }

  // Verify the complete selection subtotal.

  if (
    moneyToCents(
      selection.totalAmount,

      false
    ) !== totalCents
  ) {
    return null;
  }

  // Verify the total quantity when supplied.

  if (
    selection.totalQuantity !== null &&

    selection.totalQuantity !== undefined &&

    Number(selection.totalQuantity) !==
      totalQuantity
  ) {
    return null;
  }

  return result;
}

// =====================================================
// NEW: PREPARE ORDER QUANTITY MAP
//
// Used only for removing matching initial website
// cart quantities after successful chatbot ordering.
//
// Unrelated website products must remain unchanged.
// =====================================================

function prepareOrderQuantityMap(items) {
  const result =
    new Map();

  if (!Array.isArray(items)) {
    return result;
  }

  for (const item of items) {
    const key =
      getCartSelectionKey(item);

    const quantity =
      Number(item?.quantity);

    if (
      !key ||

      !Number.isSafeInteger(quantity) ||

      quantity < 1
    ) {
      continue;
    }

    const nextQuantity =
      (
        result.get(key) ?? 0
      ) +

      quantity;

    if (
      Number.isSafeInteger(
        nextQuantity
      )
    ) {
      result.set(
        key,

        nextQuantity
      );
    }
  }

  return result;
}

// =====================================================
// SAFE REGISTRATION REVIEW
//
// Passwords, authentication tokens and private
// credentials are never copied.
// =====================================================

function prepareRegistrationSummary(summary) {
  if (
    !summary ||

    typeof summary !== "object" ||

    Array.isArray(summary)
  ) {
    return null;
  }

  return {
    fullName:
      summary.fullName || "",

    shopName:
      summary.shopName || "",

    email:
      summary.email || "",

    phone:
      summary.phone || "",

    address:
      summary.address || "",

    location:
      Boolean(summary.location),

    passwordConfirmed:
      summary.passwordConfirmed === true,
  };
}

// =====================================================
// SAFE VERIFIED CREDIT BREAKDOWN
//
// Never interpret the intended cash amount as money
// already received.
//
// Zero is a valid intended cash amount.
// =====================================================

function prepareCreditBreakdown(
  source,

  paymentMethod
) {
  const code =
    normalizePaymentMethod(
      paymentMethod
    );

  if (
    code !== "CREDIT" ||

    !source ||

    typeof source !== "object"
  ) {
    return null;
  }

  const totalCents =
    moneyToCents(
      source.totalAmount,

      false
    );

  const cashCents =
    moneyToCents(
      source.creditCashAmount,

      true
    );

  const creditCents =
    moneyToCents(
      source.requestedCredit,

      true
    );

  if (
    totalCents === null ||

    cashCents === null ||

    creditCents === null
  ) {
    return null;
  }

  if (
    cashCents > totalCents ||

    creditCents > totalCents ||

    !Number.isSafeInteger(
      cashCents + creditCents
    ) ||

    cashCents + creditCents !== totalCents
  ) {
    return null;
  }

  return {
    creditCashAmount:
      cashCents / 100,

    requestedCredit:
      creditCents / 100,
  };
}

// =====================================================
// SAFE ORDER CONFIRMATION DISPLAY
//
// Only actual backend-confirmed orders are accepted.
// =====================================================

function prepareOrderConfirmation(order) {
  if (
    !order ||

    typeof order !== "object" ||

    Array.isArray(order) ||

    order.orderId === null ||

    order.orderId === undefined ||

    String(order.orderId).trim() === "" ||

    order.placed !== true ||

    order.success === false
  ) {
    return null;
  }

  const paymentCode =
    normalizePaymentMethod(

      order.paymentMethodCode ??

      order.paymentMethod
    );

  const paymentSupported =
    isSupportedPaymentMethod(
      paymentCode
    );

  const creditBreakdown =
    prepareCreditBreakdown(
      order,

      paymentCode
    );

  return {

    orderId:
      order.orderId,

    orderNumber:
      order.orderNumber ??

      order.orderId,

    orderStatus:
      order.orderStatus ||

      order.status ||

      "",

    paymentStatus:
      order.paymentStatus ?? "",

    paymentMethod:
      order.paymentMethod ?? "",

    paymentMethodCode:

      paymentSupported

        ? paymentCode

        : "",

    totalAmount:
      order.totalAmount ?? null,

    currency:
      order.currency ?? null,

    placed:
      true,

    ...(
      creditBreakdown ||

      {}
    ),
  };
}

// =====================================================
// SAFE FINAL QUOTATION DISPLAY
// =====================================================

function prepareOrderSummary(summary) {
  if (
    !summary ||

    typeof summary !== "object" ||

    Array.isArray(summary)
  ) {
    return null;
  }

  const paymentCode =
    normalizePaymentMethod(

      summary.paymentMethodCode ??

      summary.paymentMethod
    );

  const paymentSupported =
    isSupportedPaymentMethod(
      paymentCode
    );

  const creditBreakdown =
    prepareCreditBreakdown(
      summary,

      paymentCode
    );

  return {
    items:

      Array.isArray(summary.items)

        ? summary.items
            .filter(
              (item) =>
                item &&

                typeof item === "object"
            )
            .map((item) => ({

              productId:
                item.productId,

              productName:
                item.productName,

              size:
                item.size,

              flavour:
                item.selectedFlavour ||

                item.flavour,

              selectedFlavour:
                item.selectedFlavour ||

                item.flavour,

              quantity:
                item.quantity,

              unitPrice:
                item.unitPrice,

              subtotal:
                item.subtotal,
            }))

        : [],

    totalQuantity:
      summary.totalQuantity,

    productSubtotal:
      summary.productSubtotal,

    deliveryCharge:
      summary.deliveryCharge ?? null,

    taxAmount:
      summary.taxAmount ?? null,

    totalAmount:
      summary.totalAmount,

    currency:
      summary.currency,

    paymentMethod:

      paymentSupported

        ? getPaymentMethodLabel(
            paymentCode
          )

        : "Unavailable",

    paymentMethodCode:

      paymentSupported

        ? paymentCode

        : "",

    expiresAt:
      summary.expiresAt ?? null,

    ...(
      creditBreakdown ||

      {}
    ),

    delivery: {

      address:
        summary.delivery?.address || "",

      phone:
        summary.delivery?.phone || "",

      city:
        summary.delivery?.city || "",

      province:
        summary.delivery?.province || "",

      postalCode:
        summary.delivery?.postalCode || "",

      notes:
        summary.delivery?.notes || "",

      location:
        Boolean(
          summary.delivery?.location
        ),
    },
  };
}

// =====================================================
// SAFE CHECKOUT PRODUCT SELECTION DISPLAY
// =====================================================

function prepareCheckoutSelectionDisplay(selection) {
  if (
    !selection ||

    typeof selection !== "object" ||

    Array.isArray(selection)
  ) {
    return null;
  }

  return {

    valid:
      selection.valid === true,

    minimumsMet:
      selection.minimumsMet === true,

    minimumQuantity:
      selection.minimumQuantity ?? null,

    items:

      Array.isArray(selection.items)

        ? selection.items
            .filter(
              (item) =>
                item &&

                typeof item === "object"
            )
            .map((item) => ({

              productId:
                item.productId,

              productName:
                item.productName,

              size:
                item.size,

              flavour:
                item.flavour ||

                item.selectedFlavour,

              selectedFlavour:
                item.selectedFlavour ||

                item.flavour,

              quantity:
                item.quantity,

              unitPrice:
                item.unitPrice,

              subtotal:
                item.subtotal ??

                item.lineTotal,
            }))

        : [],

    itemCount:
      selection.itemCount ?? null,

    totalQuantity:
      selection.totalQuantity ?? null,

    totalAmount:
      selection.totalAmount ??

      selection.productSubtotal ??

      null,

    currency:
      selection.currency ?? null,

    message:

      typeof selection.message === "string"

        ? selection.message

        : "",

    errors:

      Array.isArray(selection.errors)

        ? selection.errors.filter(
            (error) =>
              typeof error === "string"
          )

        : [],

    warnings:

      Array.isArray(selection.warnings)

        ? selection.warnings.filter(
            (warning) =>
              typeof warning === "string"
          )

        : [],
  };
}

// =====================================================
// EXISTING BACK NAVIGATION PERMISSIONS
// =====================================================

function canNavigateBack(step) {
  if (isRegistrationStep(step)) {
    return true;
  }

  return [
    CHATBOT_STEPS.LOGIN_EMAIL,

    CHATBOT_STEPS.LOGIN_PASSWORD,

    CHATBOT_STEPS.DELIVERY_PHONE,

    CHATBOT_STEPS.DELIVERY_LOCATION,

    CHATBOT_STEPS.DELIVERY_NOTES,

    CHATBOT_STEPS.PAYMENT_METHOD,

    CHATBOT_STEPS.PAYMENT_DETAILS,

    CHATBOT_STEPS.ORDER_REVIEW,
  ].includes(step);
}

// =====================================================
// PRIVATE CHECKOUT ANSWER DETECTION
// =====================================================

function isPrivateCheckoutAnswer(step) {
  if (!step) {
    return false;
  }

  return (
    isSensitiveStep(step) ||

    isRegistrationStep(step) ||

    step === CHATBOT_STEPS.LOGIN_EMAIL ||

    step === CHATBOT_STEPS.LOGIN_PASSWORD ||

    step === CHATBOT_STEPS.DELIVERY_ADDRESS ||

    step === CHATBOT_STEPS.DELIVERY_PHONE ||

    step === CHATBOT_STEPS.DELIVERY_LOCATION ||

    step === CHATBOT_STEPS.DELIVERY_NOTES ||

    step === CHATBOT_STEPS.PAYMENT_DETAILS
  );
}

// =====================================================
// HEADER SENSITIVE INPUT STATUS
// =====================================================

function isHeaderSensitiveStep(step) {
  return (
    isSensitiveStep(step) ||

    step === CHATBOT_STEPS.LOGIN_EMAIL ||

    step === CHATBOT_STEPS.LOGIN_PASSWORD ||

    step === CHATBOT_STEPS.PAYMENT_DETAILS
  );
}

// =====================================================
// GENERAL CHATBOT ERROR MESSAGE
// =====================================================

function getGeneralChatError(error) {
  if (error?.status === 429) {
    return (
      "The assistant is receiving too many requests. " +

      "Please try again shortly."
    );
  }

  if (
    error?.status === 400 ||

    error?.code === "INVALID_MESSAGE" ||

    error?.code === "MESSAGE_TOO_LONG"
  ) {
    return (
      "I could not process that message. " +

      `Please enter a valid question containing no more than ${MAX_MESSAGE_LENGTH} characters.`
    );
  }

  if (
    error?.code === "INVALID_CART" ||

    error?.code === "INVALID_CURRENT_CART"
  ) {
    return (
      "The current product selection contains invalid information. " +

      "Please review your cart and try again."
    );
  }

  if (error?.code === "TIMEOUT") {
    return (
      "The assistant is taking longer than expected. " +

      "Please try again."
    );
  }

  return (
    "I am temporarily unable to connect to the chatbot service. " +

    "You can still browse our products using the Flavours page."
  );
}

// =====================================================
// MAIN CHATBOT WIDGET
//
// Existing public props preserved.
//
// NEW:
//
// Synchronizes confirmed conversational selection
// with CartContext before opening the website cart.
//
// Existing conversational checkout remains available
// independently of normal website checkout.
// =====================================================

export default function ChatbotWidget({
  checkoutAdapters = EMPTY_ADAPTERS,

  checkoutApi = null,

  renderPaymentDetails,

  onOrderPlaced,

  ordersRoute = "",

  language = "en",

  loginRoute = ROUTES.WHOLESALE,

  registrationRoute = ROUTES.WHOLESALE,

} = {}) {

  const navigate =
    useNavigate();

  // ===================================================
  // UPDATED WEBSITE SHOPPING CART
  //
  // NEW:
  //
  // syncChatbotCart
  //
  // Transfers verified chatbot selections into the
  // global website shopping cart.
  //
  // updateQuantity and removeFromCart are used for
  // removing matching website quantities only after
  // successful chatbot order creation.
  // ===================================================

  const {
    cart,

    syncChatbotCart,

    updateQuantity,

    removeFromCart,
  } = useCart();

  // ===================================================
  // GENERAL CHATBOT HOOK
  // ===================================================

  const chatbot =
    useChatbot({
      language,
    });

  const currentSelectionRef =
    chatbot.currentSelectionRef;

  // ===================================================
  // CHATBOT OPEN / CLOSED STATE
  // ===================================================

  const [
    isOpen,

    setIsOpen,
  ] = useState(false);

  // ===================================================
  // VISIBLE CHAT MESSAGES
  // ===================================================

  const [
    messages,

    setMessages,
  ] = useState(() => [
    createWelcomeMessage(),
  ]);

  // ===================================================
  // REQUEST STATES
  // ===================================================

  const [
    sending,

    setSending,
  ] = useState(false);

  const [
    checkoutInteractionBusy,

    setCheckoutInteractionBusy,
  ] = useState(false);

  // ===================================================
  // CONVERSATION VERSION
  // ===================================================

  const [
    conversationVersion,

    setConversationVersion,
  ] = useState(0);

  // ===================================================
  // EXISTING REFERENCES
  // ===================================================

  const generalHistoryRef =
    useRef([]);

  const interactionRef =
    useRef(false);

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const messageContainerRef =
    useRef(null);

  // ===================================================
  // NEW: LATEST WEBSITE CART REFERENCE
  //
  // Used for synchronization and successful order
  // cleanup.
  // ===================================================

  const latestWebsiteCartRef =
    useRef(cart);

  useLayoutEffect(() => {

    latestWebsiteCartRef.current =
      cart;

  }, [cart]);

  // ===================================================
  // NEW: INITIAL WEBSITE CART SNAPSHOT
  //
  // Recorded when the chatbot first establishes a
  // conversational product selection from website
  // cart context.
  //
  // Prevents double-counting the original website
  // quantities.
  // ===================================================

  const initialWebsiteCartSnapshotRef =
    useRef(null);

  // ===================================================
  // NEW: CHECKOUT ITEM SNAPSHOT
  //
  // Preserve the complete selection entering chatbot
  // checkout.
  //
  // Used only after actual order creation succeeds.
  // ===================================================

  const checkoutItemsRef =
    useRef([]);

  // ===================================================
  // NEW: ORDER CLEANUP PROTECTION
  //
  // Prevent processing the same successful order
  // confirmation multiple times in the widget.
  // ===================================================

  const cleanedOrderIdsRef =
    useRef(new Set());

  // ===================================================
  // CONFIGURED CHECKOUT API
  // ===================================================

  const api =
    useMemo(() => {

      return (
        checkoutApi ||

        createChatbotCheckoutApi(
          checkoutAdapters
        )
      );

    }, [
      checkoutApi,

      checkoutAdapters,
    ]);

  // ===================================================
  // EXISTING CONVERSATIONAL CHECKOUT HOOK
  // ===================================================

  const checkout =
    useChatbotCheckout({
      api,

      onOrderPlaced,
    });

  const latestCheckoutRef =
    useRef(checkout);

  useLayoutEffect(() => {

    latestCheckoutRef.current =
      checkout;

  }, [checkout]);

  // ===================================================
  // CURRENT BUSY STATE
  // ===================================================

  const busy =
    sending ||

    chatbot.sending ||

    checkout.busy ||

    checkoutInteractionBusy;

  // ===================================================
  // AVAILABLE PAYMENT METHODS
  // ===================================================

  const availablePaymentMethods =
    useMemo(() => {

      return preparePaymentMethods(
        checkout.paymentMethods
      );

    }, [
      checkout.paymentMethods,
    ]);

  const selectedPaymentCode =
    normalizePaymentMethod(
      checkout.paymentMethod
    );

  // ===================================================
  // EXISTING CREDIT PAYMENT INPUT STATUS
  // ===================================================

  const creditAmountInput =
    checkout.step ===
      CHATBOT_STEPS.PAYMENT_DETAILS &&

    selectedPaymentCode === "CREDIT";

  const currentCreditAmountInput =
    creditAmountInput ||

    (
      checkout.step ===
        CHATBOT_STEPS.PAYMENT_DETAILS &&

      checkout.creditAmountInput === true &&

      (
        !selectedPaymentCode ||

        selectedPaymentCode === "CREDIT"
      )
    );

  // ===================================================
  // SECURE PAYMENT CONTROL IDENTITY
  // ===================================================

  const paymentControlToken =
    useMemo(

      () =>
        Symbol(
          "chatbot-payment-control"
        ),

      [
        checkout.step,

        checkout.inputField,

        selectedPaymentCode,

        currentCreditAmountInput,

        checkout.isCheckoutActive,

        checkout.orderPlaced,

        conversationVersion,

        isOpen,
      ]
    );

  const latestPaymentControlTokenRef =
    useRef(paymentControlToken);

  useLayoutEffect(() => {

    latestPaymentControlTokenRef.current =
      paymentControlToken;

  }, [
    paymentControlToken,
  ]);

  // ===================================================
  // CURRENT CHECKOUT CHOICES
  // ===================================================

  const activeCheckoutChoices =
    useMemo(() => {

      const choices =
        prepareCheckoutChoices(
          checkout.choices,

          checkout.step,

          availablePaymentMethods
        );

      // Uncertain orders can only retry the same order.

      if (checkout.submissionUncertain) {
        return choices.filter(
          (choice) =>
            choice.value === "confirm"
        );
      }

      return choices;

    }, [
      checkout.choices,

      checkout.step,

      checkout.submissionUncertain,

      availablePaymentMethods,
    ]);

  // ===================================================
  // LATEST ASSISTANT MESSAGE
  // ===================================================

  const latestAssistantMessage =
    useMemo(() => {

      for (
        let index = messages.length - 1;

        index >= 0;

        index -= 1
      ) {
        if (
          messages[index].role ===
            "assistant"
        ) {
          return messages[index];
        }
      }

      return null;

    }, [messages]);

  const latestAssistantId =
    latestAssistantMessage?.id ?? null;

  const latestAssistantMessageRef =
    useRef(latestAssistantMessage);

  useLayoutEffect(() => {

    latestAssistantMessageRef.current =
      latestAssistantMessage;

  }, [
    latestAssistantMessage,
  ]);

  // ===================================================
  // COMPONENT LIFECYCLE
  // ===================================================

  useEffect(() => {

    mountedRef.current = true;

    return () => {

      mountedRef.current = false;

      requestRef.current?.abort();

      requestRef.current = null;

      generalHistoryRef.current = [];

      interactionRef.current = false;

      latestPaymentControlTokenRef.current =
        null;
    };

  }, []);

  // ===================================================
  // SCROLL TO LATEST MESSAGE
  // ===================================================

  useEffect(() => {

    if (!isOpen) {
      return;
    }

    const container =
      messageContainerRef.current;

    if (container) {
      container.scrollTop =
        container.scrollHeight;
    }

  }, [
    messages,

    isOpen,

    busy,

    checkout.step,

    checkout.inputField,
  ]);

  // ===================================================
  // OPEN / CLOSE CHATBOT
  //
  // Closing the widget does not clear either cart.
  // ===================================================

  function openChatbot() {
    setIsOpen(true);
  }

  function closeChatbot() {
    latestPaymentControlTokenRef.current =
      null;

    setIsOpen(false);
  }

  // ===================================================
  // ADD MESSAGE
  // ===================================================

  function appendMessage(message) {
    if (!mountedRef.current) {
      return;
    }

    setMessages(
      (previous) => [
        ...previous,

        message,
      ]
    );
  }

  // ===================================================
  // APPEND MULTIPLE MESSAGES
  // ===================================================

  function appendMessages(nextMessages) {
    if (
      !mountedRef.current ||

      !Array.isArray(nextMessages) ||

      !nextMessages.length
    ) {
      return;
    }

    setMessages(
      (previous) => [
        ...previous,

        ...nextMessages,
      ]
    );
  }

  // ===================================================
  // APPEND LOCAL VALIDATION MESSAGE
  // ===================================================

  function appendLocalError(text) {
    appendMessage(
      createMessage(
        "assistant",

        text,

        {
          source: "LOCAL",

          error: true,
        }
      )
    );
  }

  // ===================================================
  // NEW: RESET CONVERSATIONAL CART REFERENCES
  //
  // Does not clear the normal website cart.
  // ===================================================

  function resetConversationalReferences() {

    initialWebsiteCartSnapshotRef.current =
      null;

    checkoutItemsRef.current =
      [];
  }

  // ===================================================
  // DISPLAY CURRENT CONVERSATIONAL CART
  // ===================================================

  function displayCurrentSelection() {
    const selection =
      chatbot.getCurrentSelection() ??

      createEmptySelection();

    appendMessage(
      createMessage(
        "assistant",

        createCombinedSelectionReply(
          selection,

          {
            viewing: true,
          }
        ),

        {
          source:
            "LOCAL",

          selection,

          actions:
            prepareSelectionActions(
              [],

              selection
            ),

          suggestedQuestions:

            selection.items.length > 0

              ? [
                  "Clear my cart",
                ]

              : INITIAL_SUGGESTIONS,
        }
      )
    );
  }

  // ===================================================
  // CLEAR CONVERSATIONAL CART
  //
  // Existing normal website cart remains unchanged.
  //
  // Products previously transferred into the website
  // cart remain there until the customer explicitly
  // removes them using the website cart.
  // ===================================================

  function clearCurrentSelection() {
    const emptySelection =
      chatbot.clearCart();

    generalHistoryRef.current =
      [];

    resetConversationalReferences();

    appendMessage(
      createMessage(
        "assistant",

        "Your conversational cart has been cleared. " +

          "You can now select new products.",

        {
          source:
            "LOCAL",

          selection:
            emptySelection,

          actions:
            [],

          suggestedQuestions:
            INITIAL_SUGGESTIONS,
        }
      )
    );
  }

  // ===================================================
  // START NEW CONVERSATION
  // ===================================================

  function resetConversation() {
    const current =
      latestCheckoutRef.current;

    if (
      interactionRef.current ||

      busy ||

      current.busy ||

      current.submissionUncertain
    ) {
      return;
    }

    const reset =
      current.resetCheckout();

    if (!reset) {
      return;
    }

    requestRef.current?.abort();

    requestRef.current = null;

    generalHistoryRef.current =
      [];

    chatbot.resetCart();

    resetConversationalReferences();

    latestPaymentControlTokenRef.current =
      null;

    latestAssistantMessageRef.current =
      null;

    setConversationVersion(
      (previous) =>
        previous + 1
    );

    setMessages([
      createWelcomeMessage(),
    ]);
  }

  // ===================================================
  // NEW: TRANSFER CHATBOT CART TO WEBSITE CART
  //
  // IMPORTANT FIX FOR THE EMPTY CART PAGE.
  //
  // Previous implementation:
  //
  // navigate("/cart");
  //
  // Updated implementation:
  //
  // 1. Obtain the complete current chatbot selection.
  // 2. Verify product IDs, flavours, prices and quantities.
  // 3. Synchronize the selection through CartContext.
  // 4. Confirm that synchronization succeeded.
  // 5. Transfer checkout responsibility to website cart.
  // 6. Navigate to /cart.
  //
  // No wholesale order is created here.
  // ===================================================

  function transferChatbotCartToWebsite() {
    const current =
      latestCheckoutRef.current;

    if (
      interactionRef.current ||

      busy ||

      current.busy ||

      current.isCheckoutActive ||

      current.submissionUncertain ||

      current.orderPlaced
    ) {
      return;
    }

    // =================================================
    // GET LATEST VERIFIED CONVERSATIONAL SELECTION
    // =================================================

    const latestSelection =
      chatbot.getCurrentSelection();

    // If no conversational products exist, simply
    // open the normal website cart.

    if (
      !latestSelection ||

      (
        Array.isArray(
          latestSelection.items
        ) &&

        latestSelection.items.length === 0
      )
    ) {
      closeChatbot();

      navigate(ROUTES.CART);

      return;
    }

    if (
      latestSelection.valid !== true ||

      !Array.isArray(
        latestSelection.items
      )
    ) {
      appendLocalError(
        "Your current product selection could not be verified. " +

          "Please review your conversational cart before continuing."
      );

      return;
    }

    // =================================================
    // VERIFY CART SYNCHRONIZATION FUNCTION
    // =================================================

    if (
      typeof syncChatbotCart !== "function"
    ) {
      appendLocalError(
        "Website cart synchronization is not available. " +

          "Please check the CartContext configuration."
      );

      return;
    }

    // =================================================
    // PREPARE COMPLETE VERIFIED PRODUCT SELECTION
    // =================================================

    const synchronizationItems =
      prepareCartSynchronizationItems(

        latestSelection,

        latestWebsiteCartRef.current
      );

    if (
      !synchronizationItems ||

      synchronizationItems.length === 0
    ) {
      appendLocalError(
        "The selected products, quantities or wholesale prices " +

          "could not be verified for the website shopping cart."
      );

      return;
    }

    // =================================================
    // PREVENT REPEATED SIMULTANEOUS TRANSFERS
    // =================================================

    interactionRef.current =
      true;

    setCheckoutInteractionBusy(true);

    try {

      // ===============================================
      // INITIAL WEBSITE CART BASELINE
      //
      // Only the original manual website quantities
      // are supplied as overlap protection.
      // ===============================================

      const initialSnapshot =
        initialWebsiteCartSnapshotRef.current;

      const synchronizationOptions =

        initialSnapshot !== null

          ? {
              baseItems:
                initialSnapshot.manualItems,
            }

          : {};

      // ===============================================
      // SYNCHRONIZE CART THROUGH CARTCONTEXT
      //
      // Never use repeated addToCart calls here.
      // ===============================================

      const result =
        syncChatbotCart(

          synchronizationItems,

          synchronizationOptions
        );

      // ===============================================
      // CHECK ACTUAL SYNCHRONIZATION RESULT
      //
      // Never navigate to an allegedly updated cart
      // when synchronization has failed.
      // ===============================================

      if (
        !result ||

        result.success !== true
      ) {
        appendLocalError(
          result?.message ||

          "Unable to transfer your selected products to the website shopping cart."
        );

        return;
      }

      // ===============================================
      // UPDATE LATEST CART REFERENCE
      // ===============================================

      if (
        Array.isArray(result.cart)
      ) {
        latestWebsiteCartRef.current =
          result.cart;
      }

      // ===============================================
      // SUCCESSFUL CART HANDOFF
      //
      // The verified products are now stored in
      // CartContext.
      //
      // Clear the pending conversational selection so
      // the same selection is not simultaneously
      // available for a separate chatbot order.
      //
      // Do not call CartContext.clearCart().
      // ===============================================

      chatbot.resetCart();

      generalHistoryRef.current =
        [];

      resetConversationalReferences();

      latestAssistantMessageRef.current =
        null;

      latestPaymentControlTokenRef.current =
        null;

      setConversationVersion(
        (previous) =>
          previous + 1
      );

      // ===============================================
      // INFORM CUSTOMER
      // ===============================================

      appendMessage(
        createMessage(
          "assistant",

          "Your selected products have been transferred to the website shopping cart successfully.\n\n" +

            "You can review the products, change quantities and continue " +

            "through the normal website checkout.",

          {
            source:
              "LOCAL",

            actions: [
              {
                type:
                  "VIEW_CART",
              },
            ],

            suggestedQuestions: [
              "How do I place an order?",

              "Show me available ice cream products.",
            ],
          }
        )
      );

      // ===============================================
      // OPEN NORMAL WEBSITE SHOPPING CART
      // ===============================================

      closeChatbot();

      navigate(ROUTES.CART);

    } catch {

      appendLocalError(
        "Unable to synchronize your selected products with the website shopping cart. " +

          "Please try again."
      );

    } finally {

      interactionRef.current =
        false;

      if (mountedRef.current) {
        setCheckoutInteractionBusy(
          false
        );
      }
    }
  }

  // ===================================================
  // GENERAL CHATBOT MESSAGE HANDLER
  //
  // Existing conversational ordering functionality
  // preserved.
  //
  // NEW:
  //
  // Records the initial website cart snapshot when
  // an initial conversational cart is established.
  // ===================================================

  async function sendGeneralMessage(
    rawMessage
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      interactionRef.current ||

      current.isCheckoutActive ||

      current.orderPlaced ||

      current.submissionUncertain ||

      current.busy ||

      busy
    ) {
      return;
    }

    if (
      typeof rawMessage !== "string"
    ) {
      return;
    }

    const message =
      rawMessage.trim();

    if (!message) {
      return;
    }

    // Validate message length.

    if (
      message.length >
        MAX_MESSAGE_LENGTH
    ) {
      appendLocalError(
        `Please enter a message containing no more than ` +

          `${MAX_MESSAGE_LENGTH} characters. ` +

          `Your message contains ${message.length} characters.`
      );

      return;
    }

    const cartCommand =
      getCartCommand(message);

    // ===============================================
    // SHOW CURRENT CONVERSATIONAL CART
    // ===============================================

    if (
      cartCommand ===
        CHATBOT_CART_OPERATIONS.VIEW
    ) {
      appendMessage(
        createMessage(
          "user",

          message
        )
      );

      displayCurrentSelection();

      return;
    }

    // ===============================================
    // CLEAR CONVERSATIONAL CART
    // ===============================================

    if (
      cartCommand ===
        CHATBOT_CART_OPERATIONS.CLEAR
    ) {
      appendMessage(
        createMessage(
          "user",

          message
        )
      );

      clearCurrentSelection();

      return;
    }

    // ===============================================
    // PROTECT UNSUPPORTED CART EDIT COMMANDS
    // ===============================================

    if (
      cartCommand ===
        CHATBOT_CART_OPERATIONS.EDIT
    ) {
      appendMessages([

        createMessage(
          "user",

          message
        ),

        createMessage(
          "assistant",

          "Individual quantity replacement and removal commands " +

            "are not currently available. Your cart has not changed.\n\n" +

            "You can add more products, view your current cart, " +

            "or clear the cart and start a new selection.",

          {
            source:
              "LOCAL",

            suggestedQuestions: [
              "Show my cart",

              "Clear my cart",
            ],
          }
        ),

      ]);

      return;
    }

    // ===============================================
    // PREPARE CURRENT CART CONTEXT
    //
    // Before a conversational selection exists, use
    // the normal website cart as initial context.
    // ===============================================

    const previousSelection =
      currentSelectionRef.current;

    const usingWebsiteCartContext =
      previousSelection == null;

    const requestWebsiteSnapshot =

      usingWebsiteCartContext

        ? prepareWebsiteCartSnapshot(
            latestWebsiteCartRef.current
          )

        : null;

    const cartItems =

      usingWebsiteCartContext

        ? requestWebsiteSnapshot.allItems

        : normalizeSelectionItems(
            previousSelection.items,

            true
          );

    if (!cartItems) {
      appendLocalError(
        "Your current product selection contains invalid information. " +

          "Please review your cart and try again."
      );

      return;
    }

    if (
      cartItems.length >
        MAX_CART_ITEMS
    ) {
      appendLocalError(
        "Your cart contains too many product/flavour " +

          "combinations for a single chatbot request. " +

          "Please review your shopping cart and try again."
      );

      return;
    }

    // Lock current interaction.

    interactionRef.current =
      true;

    setSending(true);

    const controller =
      new AbortController();

    requestRef.current =
      controller;

    appendMessage(
      createMessage(
        "user",

        message
      )
    );

    try {

      // Only general conversation history is supplied
      // to the chatbot microservice.

      const history =
        prepareChatbotHistory(
          generalHistoryRef.current
        );

      const payload = {
        message,

        history,

        cartItems,

        language:
          normalizeChatbotLanguage(
            language
          ),
      };

      // useChatbot remains responsible for merging,
      // validation and conversational cart updates.

      const chatbotResult =
        await chatbot.sendMessage(

          payload,

          {
            signal:
              controller.signal,

            timeout:
              CHATBOT_REQUEST_TIMEOUT,

            operation:
              cartCommand,
          }
        );

      // Ignore stale or cancelled responses.

      if (
        !mountedRef.current ||

        controller.signal.aborted ||

        requestRef.current !== controller
      ) {
        return;
      }

      if (
        !chatbotResult ||

        typeof chatbotResult !== "object"
      ) {
        throw new Error(
          "Invalid chatbot hook response."
        );
      }

      const response =
        chatbotResult.response;

      if (
        !response ||

        response.success !== true
      ) {
        throw new Error(
          "Invalid chatbot response."
        );
      }

      const selection =
        chatbotResult.selection ?? null;

      const cartUpdateFailed =
        chatbotResult.cartUpdateFailed === true;

      // =============================================
      // NEW: SAVE INITIAL WEBSITE CART BASELINE
      //
      // Save the snapshot only when a verified
      // conversational selection is established.
      //
      // An ordinary chatbot question must not freeze
      // the website cart baseline.
      // =============================================

      if (
        usingWebsiteCartContext &&

        !cartUpdateFailed &&

        selection?.valid === true &&

        Array.isArray(selection.items) &&

        selection.items.length > 0 &&

        initialWebsiteCartSnapshotRef.current === null
      ) {
        initialWebsiteCartSnapshotRef.current =
          requestWebsiteSnapshot;
      }

      const reply =

        typeof chatbotResult.reply === "string"

          ? chatbotResult.reply.trim()

          : "";

      if (!reply) {
        throw new Error(
          "The chatbot returned an empty response."
        );
      }

      // Update general conversation history.

      generalHistoryRef.current =
        prepareChatbotHistory([

          ...generalHistoryRef.current,

          {
            role:
              "user",

            content:
              message,
          },

          {
            role:
              "assistant",

            content:
              reply,
          },

        ]);

      // Existing validated chatbot actions.

      const actions =

        Array.isArray(
          chatbotResult.actions
        )

          ? chatbotResult.actions.filter(
              (action) => {

                if (
                  !action ||

                  typeof action.type !== "string"
                ) {
                  return false;
                }

                // Preserve general navigation actions.

                if (
                  action.type !== "ADD_TO_CART"
                ) {
                  return true;
                }

                // Order confirmation only accepts
                // the current verified selection.

                return (
                  !cartUpdateFailed &&

                  canConfirmSelection(
                    selection
                  ) &&

                  selectionItemsMatch(
                    selection.items,

                    action.items
                  ) &&

                  chatbot.confirmSelection(
                    action.items
                  )
                );
              }
            )

          : [];

      // =============================================
      // NEW: ENSURE VIEW CART ACTION IS AVAILABLE
      //
      // A verified conversational selection may be
      // transferred to the website cart even if
      // wholesale minimum quantities are not yet met.
      // =============================================

      const latestSelection =
        chatbot.getCurrentSelection();

      if (
        latestSelection?.valid === true &&

        Array.isArray(
          latestSelection.items
        ) &&

        latestSelection.items.length > 0 &&

        !actions.some(
          (action) =>
            action.type === "VIEW_CART"
        )
      ) {
        actions.push({
          type:
            "VIEW_CART",
        });
      }

      // =============================================
      // EXISTING SUGGESTED QUESTIONS
      // =============================================

      const suggestedQuestions =

        Array.isArray(
          chatbotResult.suggestedQuestions
        )

          ? chatbotResult.suggestedQuestions.filter(
              (question) =>

                typeof question === "string" &&

                question.trim() &&

                question.trim().length <=
                  MAX_MESSAGE_LENGTH
            )

          : [];

      if (
        currentSelectionRef.current?.items?.length
      ) {
        suggestedQuestions.push(
          "Show my cart"
        );
      }

      const uniqueSuggestions =
        Array.from(
          new Set(
            suggestedQuestions
          )
        );

      // Display general chatbot response.

      appendMessage(
        createMessage(
          "assistant",

          reply,

          {
            source:
              response.source || "",

            aiUsed:
              response.aiUsed === true,

            fallbackUsed:
              response.fallbackUsed === true,

            intent:
              response.intent || "",

            error:
              cartUpdateFailed,

            selection,

            actions,

            suggestedQuestions:
              uniqueSuggestions,
          }
        )
      );

    } catch (error) {

      if (
        !mountedRef.current ||

        controller.signal.aborted ||

        requestRef.current !== controller ||

        error?.name === "AbortError"
      ) {
        return;
      }

      // Existing conversational cart remains unchanged.

      appendMessage(
        createMessage(
          "assistant",

          getGeneralChatError(error),

          {
            error:
              true,

            actions: [
              {
                type:
                  "BROWSE_FLAVOURS",
              },

              {
                type:
                  "VIEW_HOW_TO_ORDER",
              },
            ],

            suggestedQuestions:

              currentSelectionRef.current?.items?.length

                ? [
                    "Show my cart",
                  ]

                : [],
          }
        )
      );

    } finally {

      if (
        requestRef.current === controller
      ) {
        requestRef.current = null;

        interactionRef.current = false;

        if (mountedRef.current) {
          setSending(false);
        }
      }
    }
  }

  // ===================================================
  // NEW: CLEAN UP WEBSITE CART AFTER CHATBOT ORDER
  //
  // Called only after actual backend-confirmed
  // order creation.
  //
  // Remove matching quantities originally supplied
  // from the website cart.
  //
  // Do not clear unrelated website products.
  //
  // Do not clear website cart on failed or uncertain
  // order submission.
  // ===================================================

  function cleanupWebsiteCartAfterOrder(order) {

    const orderId =
      String(
        order?.orderId ?? ""
      ).trim();

    if (!orderId) {
      return false;
    }

    if (
      cleanedOrderIdsRef.current.has(
        orderId
      )
    ) {
      return true;
    }

    // Mark the cleanup attempt once. A repeated
    // confirmation must not remove quantities twice.

    cleanedOrderIdsRef.current.add(
      orderId
    );

    const initialSnapshot =
      initialWebsiteCartSnapshotRef.current;

    // No known website seed: leave the normal cart
    // unchanged instead of guessing which items belong
    // to the completed order.

    if (
      !initialSnapshot ||

      !initialSnapshot.allItems.length
    ) {
      return true;
    }

    const purchasedItems =
      checkoutItemsRef.current;

    if (
      !Array.isArray(purchasedItems) ||

      purchasedItems.length === 0
    ) {
      return false;
    }

    const purchasedQuantityMap =
      prepareOrderQuantityMap(
        purchasedItems
      );

    const seededQuantityMap =
      prepareOrderQuantityMap(
        initialSnapshot.allItems
      );

    const currentWebsiteCart =
      latestWebsiteCartRef.current;

    if (
      !Array.isArray(currentWebsiteCart)
    ) {
      return false;
    }

    if (
      typeof updateQuantity !== "function" ||

      typeof removeFromCart !== "function"
    ) {
      return false;
    }

    try {

      for (const websiteItem of currentWebsiteCart) {

        const key =
          getCartSelectionKey(
            websiteItem
          );

        if (!key) {
          continue;
        }

        const seededQuantity =
          seededQuantityMap.get(key) ??
          0;

        const purchasedQuantity =
          purchasedQuantityMap.get(key) ??
          0;

        const existingQuantity =
          Number(
            websiteItem.quantity
          );

        if (
          !Number.isSafeInteger(existingQuantity) ||

          existingQuantity < 1 ||

          seededQuantity < 1 ||

          purchasedQuantity < 1
        ) {
          continue;
        }

        // Remove only quantities represented both in
        // the original website seed and completed order.

        const removableQuantity =
          Math.min(

            seededQuantity,

            purchasedQuantity,

            existingQuantity
          );

        const remainingQuantity =
          existingQuantity -

          removableQuantity;

        if (
          remainingQuantity <= 0
        ) {
          removeFromCart(
            websiteItem.id
          );

        } else {

          updateQuantity(
            websiteItem.id,

            remainingQuantity
          );
        }
      }

      return true;

    } catch {

      return false;
    }
  }

  // ===================================================
  // DISPLAY CHECKOUT RESULT
  //
  // Existing registration, Credit and confirmation
  // functionality preserved.
  // ===================================================

  function displayCheckoutResult(
    result,

    {
      sensitive = false,

      customerLabel = "",
    } = {}
  ) {
    if (
      !result ||

      typeof result !== "object"
    ) {
      return;
    }

    const nextMessages =
      [];

    // Display accepted customer answer.

    if (
      result.accepted !== false
    ) {
      if (sensitive) {

        nextMessages.push(
          createMessage(
            "user",

            "Private information submitted."
          )
        );

      } else {

        const displayText =

          typeof result.displayText === "string"

            ? result.displayText

            : customerLabel;

        if (displayText) {

          nextMessages.push(
            createMessage(
              "user",

              displayText
            )
          );
        }
      }
    }

    // Prepare assistant response.

    const reply =

      typeof result.reply === "string"

        ? result.reply

        : "";

    const registrationSummary =
      prepareRegistrationSummary(
        result.registrationSummary
      );

    const orderSummary =
      prepareOrderSummary(
        result.orderSummary
      );

    const selection =
      prepareCheckoutSelectionDisplay(
        result.selection
      );

    // Actual confirmed order information.

    const order =

      result.orderPlaced === true

        ? prepareOrderConfirmation(
            result.order
          )

        : null;

    const orderSuccessfullyPlaced =
      result.orderPlaced === true &&

      Boolean(order);

    // =================================================
    // UPDATED: SUCCESSFUL ORDER CART CLEANUP
    //
    // Remove matching seeded website quantities.
    //
    // Preserve unrelated website products.
    //
    // Clear conversational cart only after actual
    // backend-confirmed order creation.
    // =================================================

    let websiteCartCleanupFailed =
      false;

    if (orderSuccessfullyPlaced) {

      const cleaned =
        cleanupWebsiteCartAfterOrder(
          order
        );

      websiteCartCleanupFailed =
        !cleaned;

      chatbot.resetCart();

      generalHistoryRef.current =
        [];

      resetConversationalReferences();
    }

    // =================================================
    // PRESERVE VERIFIED CREDIT INFORMATION
    // =================================================

    const creditCashAmount =
      order?.creditCashAmount ??

      orderSummary?.creditCashAmount;

    const requestedCredit =
      order?.requestedCredit ??

      orderSummary?.requestedCredit;

    const creditFields =

      creditCashAmount !== undefined &&

      requestedCredit !== undefined

        ? {
            creditCashAmount,

            requestedCredit,
          }

        : {};

    const invalidOrderConfirmation =
      result.orderPlaced === true &&

      !order;

    let safeReply =

      invalidOrderConfirmation

        ? (
            "The order confirmation could not be verified. " +

            "Please check My Orders or contact the company before placing another order."
          )

        : reply;

    // A cart cleanup problem must not cause the
    // customer to retry an already-created order.

    if (
      orderSuccessfullyPlaced &&

      websiteCartCleanupFailed
    ) {
      safeReply +=
        "\n\nYour order was created successfully, but the website shopping cart " +

        "could not be cleaned up completely. Please review your shopping cart " +

        "before placing another order.";
    }

    // Display assistant message.

    if (
      safeReply ||

      registrationSummary ||

      orderSummary ||

      order ||

      selection
    ) {
      nextMessages.push(
        createMessage(
          "assistant",

          safeReply,

          {
            source:
              "CHECKOUT",

            error:

              result.accepted === false ||

              invalidOrderConfirmation,

            selection,

            registrationSummary,

            orderSummary,

            orderPlaced:
              orderSuccessfullyPlaced,

            order,

            paymentMethod:
              order?.paymentMethod ??

              orderSummary?.paymentMethod ??

              "",

            paymentMethodCode:
              order?.paymentMethodCode ??

              orderSummary?.paymentMethodCode ??

              "",

            paymentStatus:
              order?.paymentStatus ?? "",

            totalAmount:
              order?.totalAmount ??

              orderSummary?.totalAmount ??

              null,

            taxAmount:
              orderSummary?.taxAmount ?? null,

            ...creditFields,
          }
        )
      );
    }

    appendMessages(
      nextMessages
    );
  }

  // ===================================================
  // EXECUTE CHECKOUT INTERACTION
  // ===================================================

  async function runCheckoutInteraction(
    operation,

    options = {}
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      interactionRef.current ||

      busy ||

      current.busy ||

      typeof operation !== "function"
    ) {
      return {
        accepted: false,
      };
    }

    interactionRef.current =
      true;

    setCheckoutInteractionBusy(true);

    try {

      const result =
        await operation();

      if (!mountedRef.current) {
        return {
          accepted: false,
        };
      }

      if (
        !result ||

        typeof result !== "object"
      ) {
        return {
          accepted: false,
        };
      }

      displayCheckoutResult(
        result,

        options
      );

      return result;

    } catch {

      if (mountedRef.current) {

        const latest =
          latestCheckoutRef.current;

        appendMessage(
          createMessage(
            "assistant",

            latest.submissionUncertain

              ? (
                  "The final order submission status is uncertain. " +

                  "Do not start another order. " +

                  "Use the available confirmation recovery action."
                )

              : (
                  "Unable to complete this checkout step. " +

                  "Please review the current information and try again."
                ),

            {
              source:
                "CHECKOUT",

              error:
                true,
            }
          )
        );
      }

      return {
        accepted: false,
      };

    } finally {

      interactionRef.current =
        false;

      if (mountedRef.current) {
        setCheckoutInteractionBusy(
          false
        );
      }
    }
  }

  // ===================================================
  // START CONVERSATIONAL CHECKOUT
  //
  // Existing complete chatbot checkout functionality
  // remains unchanged.
  //
  // NEW:
  //
  // Preserve the verified product snapshot for
  // successful website cart cleanup.
  // ===================================================

  function startConversationalCheckout(
    items,

    selection
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      current.isCheckoutActive ||

      current.orderPlaced ||

      current.submissionUncertain ||

      current.busy ||

      interactionRef.current ||

      busy
    ) {
      return;
    }

    const latestSelection =
      chatbot.getCurrentSelection();

    // Check wholesale minimum requirements.

    if (
      !canConfirmSelection(selection) ||

      !canConfirmSelection(latestSelection)
    ) {
      appendLocalError(
        "The selected products must be valid and meet " +

          "the wholesale minimum quantities before checkout."
      );

      return;
    }

    // Reject outdated selections.

    if (
      !selectionItemsMatch(
        selection.items,

        latestSelection.items
      ) ||

      !selectionItemsMatch(
        latestSelection.items,

        items
      ) ||

      !chatbot.confirmSelection(items)
    ) {
      appendLocalError(
        "Your product selection has changed. " +

          "Please view your current cart before continuing."
      );

      return;
    }

    const checkoutItems =
      items.map(
        (item) => ({
          ...item,
        })
      );

    // NEW: Save the exact checkout product selection.

    checkoutItemsRef.current =
      checkoutItems.map(
        (item) => ({
          ...item,
        })
      );

    // Starting checkout does not create an order.

    return runCheckoutInteraction(

      () =>
        current.startCheckout(
          checkoutItems
        ),

      {
        customerLabel:
          "Confirm & Continue to Order",
      }
    );
  }

  // ===================================================
  // CHECKOUT ANSWER ROUTING
  // ===================================================

  function sendCheckoutAnswer(
    value,

    {
      fromChoice = false,
    } = {}
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      !current.isCheckoutActive ||

      current.orderPlaced ||

      interactionRef.current ||

      current.busy ||

      busy
    ) {
      return;
    }

    // Uncertain submission protection.

    if (
      current.submissionUncertain &&

      (
        !fromChoice ||

        value !== "confirm"
      )
    ) {
      return;
    }

    // Payment details use separate callback.

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_DETAILS
    ) {
      return;
    }

    const sensitive =
      isPrivateCheckoutAnswer(
        current.step
      );

    let submittedValue =
      value;

    let customerLabel =
      "";

    const currentChoices =
      prepareCheckoutChoices(

        current.choices,

        current.step,

        current.paymentMethods
      );

    // ===============================================
    // PAYMENT METHOD SELECTION
    // ===============================================

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_METHOD
    ) {
      const code =
        normalizePaymentMethod(
          value
        );

      const availableMethod =
        preparePaymentMethods(
          current.paymentMethods
        ).find(
          (method) =>
            method.code === code
        );

      const matchingChoice =
        currentChoices.find(
          (choice) =>

            normalizePaymentMethod(
              choice.value
            ) === code &&

            choice.disabled !== true
        );

      if (
        !isSupportedPaymentMethod(code) ||

        !availableMethod ||

        !matchingChoice
      ) {
        appendLocalError(
          "Please select an available payment method " +

            "from the options displayed."
        );

        return;
      }

      submittedValue =
        code;

      customerLabel =
        getPaymentMethodLabel(code);

    } else {

      // =============================================
      // OTHER EXISTING CHECKOUT CHOICES
      //
      // Includes credit_amount.
      // =============================================

      const selectedChoice =
        currentChoices.find(
          (choice) =>
            choice.value === value
        );

      if (
        selectedChoice?.disabled === true
      ) {
        return;
      }

      if (
        fromChoice &&

        !selectedChoice
      ) {
        return;
      }

      // Require explicit final confirmation.

      if (
        current.step ===
          CHATBOT_STEPS.ORDER_REVIEW &&

        !fromChoice
      ) {
        return;
      }

      customerLabel =

        sensitive

          ? ""

          : selectedChoice?.label || "";
    }

    return runCheckoutInteraction(

      () =>
        current.answer(
          submittedValue
        ),

      {
        sensitive,

        customerLabel,
      }
    );
  }

  // ===================================================
  // MAIN SEND MESSAGE HANDLER
  //
  // Never send private checkout answers or payment
  // objects to Ollama.
  // ===================================================

  function handleSend(value) {
    const current =
      latestCheckoutRef.current;

    if (
      interactionRef.current ||

      busy ||

      current.busy ||

      current.submissionUncertain ||

      current.orderPlaced
    ) {
      return;
    }

    if (
      current.step ===
        CHATBOT_STEPS.ORDER_SUCCESS
    ) {
      return;
    }

    if (current.isCheckoutActive) {

      if (
        current.step ===
          CHATBOT_STEPS.PAYMENT_DETAILS
      ) {
        return;
      }

      if (
        current.step ===
          CHATBOT_STEPS.ORDER_REVIEW
      ) {
        return;
      }

      return sendCheckoutAnswer(
        value
      );
    }

    return sendGeneralMessage(
      value
    );
  }

  // ===================================================
  // GPS LOCATION BUTTON
  // ===================================================

  function handleLocation() {
    const current =
      latestCheckoutRef.current;

    if (
      !current.isCheckoutActive ||

      current.submissionUncertain ||

      current.orderPlaced ||

      ![
        CHATBOT_STEPS.REGISTER_LOCATION,

        CHATBOT_STEPS.DELIVERY_LOCATION,
      ].includes(current.step)
    ) {
      return;
    }

    return runCheckoutInteraction(

      () =>
        current.selectCurrentLocation(),

      {
        sensitive:
          true,

        customerLabel:
          "GPS location selected.",
      }
    );
  }

  // ===================================================
  // SECURE PAYMENT INFORMATION HANDLER
  //
  // Existing Credit input functionality preserved.
  // ===================================================

  function handlePaymentDetails(
    details,

    callbackToken
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      !mountedRef.current ||

      !current.isCheckoutActive ||

      current.step !==
        CHATBOT_STEPS.PAYMENT_DETAILS ||

      current.submissionUncertain ||

      current.orderPlaced ||

      interactionRef.current ||

      current.busy ||

      busy
    ) {
      return {
        accepted: false,
      };
    }

    // Prevent stale callbacks.

    if (
      !callbackToken ||

      callbackToken !==
        latestPaymentControlTokenRef.current
    ) {
      return {
        accepted: false,
      };
    }

    // Verify selected payment method.

    const methodCode =
      normalizePaymentMethod(
        current.paymentMethod
      );

    const availableMethod =
      preparePaymentMethods(
        current.paymentMethods
      ).find(
        (method) =>
          method.code === methodCode
      );

    if (
      !isSupportedPaymentMethod(methodCode) ||

      !availableMethod
    ) {
      appendLocalError(
        "The selected payment method is no longer available. " +

          "Please choose another eligible payment method."
      );

      return {
        accepted: false,
      };
    }

    if (
      selectedPaymentCode !==
        methodCode
    ) {
      return {
        accepted: false,
      };
    }

    // Validate payment details container.

    if (
      !details ||

      typeof details !== "object" ||

      Array.isArray(details)
    ) {
      appendLocalError(
        "Please provide the required payment information " +

          "using the secure payment control."
      );

      return {
        accepted: false,
      };
    }

    let submittedDetails =
      details;

    // Existing Credit amount validation.

    if (methodCode === "CREDIT") {

      const validation =
        validateCreditPaymentDetails(
          details
        );

      if (!validation.valid) {

        appendLocalError(
          validation.error ||

          "Please enter a valid cash amount for your credit order."
        );

        return {
          accepted: false,
        };
      }

      submittedDetails = {
        creditCashAmount:
          validation.value.creditCashAmount,
      };
    }

    return runCheckoutInteraction(

      () =>
        current.answer(
          submittedDetails
        ),

      {
        sensitive:
          true,
      }
    );
  }

  // ===================================================
  // HANDLE CHECKOUT CHOICES
  // ===================================================

  function handleChoice(value) {
    const current =
      latestCheckoutRef.current;

    if (
      !current.isCheckoutActive ||

      current.orderPlaced ||

      interactionRef.current ||

      current.busy ||

      busy
    ) {
      return;
    }

    const currentChoices =
      prepareCheckoutChoices(

        current.choices,

        current.step,

        current.paymentMethods
      );

    // Uncertain order submission protection.

    if (
      current.submissionUncertain &&

      value !== "confirm"
    ) {
      return;
    }

    // Payment method choice.

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_METHOD
    ) {
      const code =
        normalizePaymentMethod(value);

      if (
        !isSupportedPaymentMethod(code)
      ) {
        return;
      }

      const matchingChoice =
        currentChoices.find(
          (choice) =>

            normalizePaymentMethod(
              choice.value
            ) === code &&

            choice.disabled !== true
        );

      if (!matchingChoice) {
        return;
      }

      return sendCheckoutAnswer(

        matchingChoice.value,

        {
          fromChoice:
            true,
        }
      );
    }

    // Other choices, including credit_amount.

    const availableChoice =
      currentChoices.some(
        (choice) =>

          choice.value === value &&

          choice.disabled !== true
      );

    if (!availableChoice) {
      return;
    }

    return sendCheckoutAnswer(

      value,

      {
        fromChoice:
          true,
      }
    );
  }

  // ===================================================
  // HANDLE PREVIOUS QUESTION
  // ===================================================

  function handleBack() {
    const current =
      latestCheckoutRef.current;

    if (
      !current.isCheckoutActive ||

      current.submissionUncertain ||

      current.orderPlaced ||

      !canNavigateBack(current.step)
    ) {
      return;
    }

    return runCheckoutInteraction(
      () =>
        current.back()
    );
  }

  // ===================================================
  // CANCEL ACTIVE CHECKOUT
  //
  // The selected products remain available.
  //
  // No website cart quantities are removed.
  // ===================================================

  function handleCancelCheckout() {
    const current =
      latestCheckoutRef.current;

    if (
      !current.isCheckoutActive ||

      current.submissionUncertain ||

      current.orderPlaced
    ) {
      return;
    }

    return runCheckoutInteraction(
      () =>
        current.cancelCheckout()
    );
  }

  // ===================================================
  // UPDATED GENERAL CHATBOT ACTION HANDLER
  //
  // IMPORTANT FIX:
  //
  // VIEW_CART now transfers the verified selection
  // to the website shopping cart before navigation.
  //
  // Existing application navigation remains unchanged.
  // ===================================================

  function handleAction(
    action,

    originMessageId
  ) {
    const current =
      latestCheckoutRef.current;

    const originatingMessage =
      latestAssistantMessageRef.current;

    if (
      !action ||

      interactionRef.current ||

      busy ||

      current.busy ||

      current.isCheckoutActive ||

      current.orderPlaced ||

      current.submissionUncertain ||

      !originatingMessage ||

      originatingMessage.id !== originMessageId
    ) {
      return;
    }

    switch (action.type) {

      // =============================================
      // EXISTING CONVERSATIONAL CHECKOUT
      //
      // Confirm & Continue to Order still starts
      // the complete AI chatbot checkout.
      //
      // Does not duplicate items into CartContext.
      // =============================================

      case "ADD_TO_CART": {

        const recordedAction =
          originatingMessage.actions?.find(
            (candidate) =>

              candidate.type ===
                "ADD_TO_CART" &&

              selectionItemsMatch(
                candidate.items,

                action.items
              )
          );

        const latestSelection =
          chatbot.getCurrentSelection();

        if (
          !recordedAction ||

          !canConfirmSelection(
            latestSelection
          ) ||

          !selectionItemsMatch(
            recordedAction.items,

            latestSelection.items
          ) ||

          !chatbot.confirmSelection(
            recordedAction.items
          )
        ) {
          appendLocalError(
            "This product selection is no longer available. " +

              "Please request your current cart."
          );

          return;
        }

        return startConversationalCheckout(

          recordedAction.items,

          originatingMessage.selection
        );
      }

      // =============================================
      // MAIN FIX: VIEW WEBSITE CART
      //
      // Previously this only navigated to /cart.
      //
      // Now the complete verified selection is
      // synchronized before opening the cart page.
      // =============================================

      case "VIEW_CART": {

        const recordedAction =
          originatingMessage.actions?.some(
            (candidate) =>
              candidate.type === "VIEW_CART"
          );

        if (!recordedAction) {
          return;
        }

        return transferChatbotCartToWebsite();
      }

      // =============================================
      // BROWSE FLAVOURS
      // =============================================

      case "BROWSE_FLAVOURS":

        closeChatbot();

        navigate(
          ROUTES.FLAVOURS
        );

        return;

      // =============================================
      // HOW TO ORDER
      // =============================================

      case "VIEW_HOW_TO_ORDER":

        closeChatbot();

        navigate(
          ROUTES.HOW_TO_ORDER
        );

        return;

      // =============================================
      // WHOLESALE INFORMATION
      // =============================================

      case "VIEW_WHOLESALE":

        closeChatbot();

        navigate(
          ROUTES.WHOLESALE
        );

        return;

      // =============================================
      // CUSTOMER LOGIN
      // =============================================

      case "LOGIN":

        closeChatbot();

        navigate(
          loginRoute ||

          ROUTES.WHOLESALE
        );

        return;

      // =============================================
      // CUSTOMER REGISTRATION
      // =============================================

      case "REGISTER":

      case "REGISTER_WHOLESALE":

        closeChatbot();

        navigate(
          registrationRoute ||

          ROUTES.WHOLESALE
        );

        return;

      // =============================================
      // PRODUCT DETAILS
      // =============================================

      case "VIEW_PRODUCT":

      case "VIEW_PRODUCT_DETAILS": {

        const productId =
          String(
            action.productId ?? ""
          ).trim();

        if (
          !/^[a-zA-Z0-9_-]{1,100}$/.test(
            productId
          )
        ) {
          return;
        }

        closeChatbot();

        navigate(
          `/product/${encodeURIComponent(
            productId
          )}`
        );

        return;
      }

      default:

        return;
    }
  }

  // ===================================================
  // SUGGESTED QUESTION HANDLER
  // ===================================================

  function handleSuggestion(
    question,

    originMessageId
  ) {
    const current =
      latestCheckoutRef.current;

    if (
      current.isCheckoutActive ||

      current.submissionUncertain ||

      current.orderPlaced ||

      current.busy ||

      interactionRef.current ||

      busy ||

      latestAssistantMessageRef.current?.id !==
        originMessageId
    ) {
      return;
    }

    return sendGeneralMessage(
      question
    );
  }

  // ===================================================
  // DYNAMIC INPUT CONTROL KEY
  // ===================================================

  const inputControlKey = [
    conversationVersion,

    checkout.step ?? "general",

    checkout.inputType ?? "",

    checkout.inputField ?? "",

    selectedPaymentCode ?? "",

    currentCreditAmountInput

      ? "credit-amount"

      : "standard-input",

  ].join(":");

  // ===================================================
  // CHATBOT WIDGET UI
  //
  // Existing layout and Tailwind CSS styling preserved.
  // ===================================================

  return (
    <>

      {/* =============================================
          FLOATING CHATBOT LAUNCHER
          ============================================= */}

      {!isOpen && (

        <div className="fixed bottom-5 right-5 z-[70] flex items-end gap-3 sm:bottom-7 sm:right-7">

          <div className="hidden rounded-2xl border border-[#DCE6FF] bg-white px-4 py-3 shadow-lg sm:block">

            <p className="text-xs font-bold text-[#17265B]">

              Need help ordering?

            </p>

            <p className="mt-1 text-[10px] text-gray-500">

              Chat with Seventeen Assistant

            </p>

          </div>

          <button
            type="button"

            onClick={
              openChatbot
            }

            aria-label="Open Seventeen Ice Cream chatbot"

            aria-expanded={false}

            className="group relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#3654FF] text-white shadow-[0_12px_35px_rgba(54,84,255,0.35)] transition duration-300 hover:-translate-y-1 hover:bg-[#233BC8]"
          >

            <MessageCircle
              size={30}

              strokeWidth={1.8}
            />

            <span className="absolute right-1 top-1 h-4 w-4 rounded-full border-[3px] border-white bg-emerald-400" />

          </button>

        </div>

      )}

      {/* =============================================
          CHATBOT CONVERSATION PANEL
          ============================================= */}

      {isOpen && (

        <section
          role="region"

          aria-label="Seventeen Ice Cream chatbot"

          className="fixed inset-x-2 bottom-2 top-2 z-[80] flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-[#DCE6FF] bg-white shadow-[0_25px_80px_rgba(23,38,91,0.23)] sm:inset-x-auto sm:bottom-7 sm:right-7 sm:top-auto sm:h-[min(760px,calc(100dvh-56px))] sm:w-[440px] lg:w-[480px]"
        >

          {/* =========================================
              EXISTING CHATBOT HEADER
              ========================================= */}

          <ChatbotHeader

            onClose={
              closeChatbot
            }

            onMinimize={
              closeChatbot
            }

            onReset={
              resetConversation
            }

            checkoutActive={
              checkout.isCheckoutActive
            }

            sensitiveInput={

              checkout.sensitiveInput ||

              currentCreditAmountInput ||

              isHeaderSensitiveStep(
                checkout.step
              )
            }

            busy={busy}

            resetDisabled={
              checkout.submissionUncertain
            }

          />

          {/* =========================================
              CONVERSATION MESSAGE AREA
              ========================================= */}

          <div
            ref={
              messageContainerRef
            }

            role="log"

            aria-label="Chatbot conversation"

            aria-live="polite"

            className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-[#FFF9F3] px-3 py-5 sm:px-4"
          >

            {messages.map((message) => (

              <ChatbotMessage

                key={
                  message.id
                }

                message={
                  message
                }

                onAction={(action) =>

                  handleAction(
                    action,

                    message.id
                  )
                }

                onSuggestion={(question) =>

                  handleSuggestion(
                    question,

                    message.id
                  )
                }

                actionsDisabled={

                  busy ||

                  checkout.submissionUncertain ||

                  checkout.orderPlaced
                }

                checkoutActive={
                  checkout.isCheckoutActive
                }

                showActions={

                  message.id === latestAssistantId &&

                  !checkout.isCheckoutActive &&

                  !checkout.submissionUncertain &&

                  !checkout.orderPlaced
                }

              />

            ))}

            {/* PROCESSING INDICATOR */}

            {busy && (

              <ChatbotTypingIndicator />

            )}

          </div>

          {/* =========================================
              ACTIVE CHECKOUT CHOICES
              ========================================= */}

          {checkout.isCheckoutActive &&

            !checkout.orderPlaced &&

            activeCheckoutChoices.length > 0 && (

              <div className="max-h-[28dvh] shrink-0 overflow-y-auto border-t border-[#E5EAF5] bg-[#FFF9F3] px-4 py-3">

                <ChatbotActions

                  choices={
                    activeCheckoutChoices
                  }

                  checkoutActive={
                    true
                  }

                  paymentOnly={

                    checkout.step ===
                      CHATBOT_STEPS.PAYMENT_METHOD
                  }

                  onChoice={
                    handleChoice
                  }

                  disabled={
                    busy
                  }

                />

              </div>

            )}

          {/* =========================================
              SUCCESSFUL ORDER ACTIONS
              ========================================= */}

          {checkout.orderPlaced && (

            <div className="shrink-0 space-y-2 border-t border-[#E5EAF5] bg-white px-4 py-4">

              {/* VIEW MY ORDERS */}

              {ordersRoute && (

                <button
                  type="button"

                  onClick={() => {

                    closeChatbot();

                    navigate(
                      ordersRoute
                    );
                  }}

                  disabled={
                    busy
                  }

                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#233BC8] disabled:opacity-50"
                >

                  View My Orders

                  <ArrowRight
                    size={18}
                  />

                </button>

              )}

              {/* START NEW CONVERSATION */}

              <button
                type="button"

                onClick={
                  resetConversation
                }

                disabled={

                  busy ||

                  checkout.submissionUncertain
                }

                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE6FF] bg-white px-4 py-3 text-sm font-semibold text-[#3654FF] hover:bg-[#EDF1FF] disabled:opacity-50"
              >

                <RotateCcw
                  size={17}
                />

                Start New Conversation

              </button>

              {/* CLOSE ASSISTANT */}

              <button
                type="button"

                onClick={
                  closeChatbot
                }

                className="flex w-full items-center justify-center gap-2 py-2 text-xs font-medium text-gray-500 hover:text-[#17265B]"
              >

                <X
                  size={15}
                />

                Close Assistant

              </button>

            </div>

          )}

          {/* =========================================
              DYNAMIC CONVERSATIONAL INPUT
              ========================================= */}

          {!checkout.orderPlaced && (

            <ChatbotInput

              key={
                inputControlKey
              }

              step={
                checkout.step
              }

              inputType={
                checkout.inputType
              }

              placeholder={

                checkout.placeholder ||

                "Ask about products or orders..."
              }

              maxLength={

                checkout.isCheckoutActive

                  ? undefined

                  : MAX_MESSAGE_LENGTH
              }

              onSend={
                handleSend
              }

              onLocation={
                handleLocation
              }

              onBack={
                handleBack
              }

              onCancel={
                handleCancelCheckout
              }

              onPaymentDetails={(details) =>

                handlePaymentDetails(
                  details,

                  paymentControlToken
                )
              }

              renderPaymentDetails={
                renderPaymentDetails
              }

              paymentMethod={
                checkout.paymentMethod
              }

              paymentMethods={
                availablePaymentMethods
              }

              creditAmountInput={
                currentCreditAmountInput
              }

              inputProps={
                checkout.inputProps
              }

              inputField={
                checkout.inputField
              }

              busy={
                busy
              }

              disabled={

                busy ||

                checkout.submissionUncertain
              }

              checkoutActive={
                checkout.isCheckoutActive
              }

              submissionUncertain={
                checkout.submissionUncertain
              }

              canGoBack={

                !checkout.submissionUncertain &&

                canNavigateBack(
                  checkout.step
                )
              }

              hasChoices={
                Boolean(
                  activeCheckoutChoices.length
                )
              }

            />

          )}

        </section>

      )}

    </>
  );
}