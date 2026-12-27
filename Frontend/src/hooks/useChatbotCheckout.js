import {
  useRef,
  useState,
} from "react";

import useChatbotRegistration from "./useChatbotRegistration";

import {
  CHATBOT_STEPS,
  CHATBOT_INPUT_TYPES,
  PAYMENT_METHODS,
  createDeliveryDraft,
  getStepDefinition,
  getNextDeliveryStep,
  isRegistrationStep,
  isDeliveryStep,
  isSensitiveStep,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
  isCreditPaymentMethod,
  requiresPaymentDetails,
} from "../utils/chatbotCheckoutSteps";

import {
  cleanText,
  validateStepAnswer,
  validateLocation,
  validateShopName,
  validateFullName,
  validateCreditPaymentDetails,
  selectionPriceSignature,
  formatChatbotMoney,
  moneyToCents,
  validateVerifiedSelection,
  validateCheckoutSelection,
  validateQuoteSelection,
} from "../utils/chatbotValidation";

import {
  getAuthToken,
} from "../services/chatbotCheckoutApi";

// =====================================================
// CHECKOUT API OPERATIONS
//
// Identifies which backend integration failed without
// exposing customer credentials or private information.
// =====================================================

const CHECKOUT_API_OPERATIONS = Object.freeze({

  LOGIN: "LOGIN",

  CUSTOMER_CONTEXT: "CUSTOMER_CONTEXT",

  PERSIST_AUTH: "PERSIST_AUTH",

  STORED_AUTH: "STORED_AUTH",

  VALIDATE_SELECTION: "VALIDATE_SELECTION",

  PAYMENT_DETAILS: "PAYMENT_DETAILS",

  ORDER_QUOTE: "ORDER_QUOTE",

  SUBMIT_ORDER: "SUBMIT_ORDER",
});

// =====================================================
// ADDITIONAL ORDER INFORMATION
//
// Existing WholesaleOrderRequest requires:
//
// shopName
// firstName
// lastName
// delivery city
//
// These fields are collected only when missing.
//
// Existing delivery step identifiers are preserved.
// =====================================================

const ADDITIONAL_ORDER_FIELDS = Object.freeze([

  "city",

  "shopName",

  "firstName",

  "lastName",
]);

const ADDITIONAL_ORDER_DEFINITIONS = Object.freeze({

  city: {

    field:
      "city",

    question:
      "Which city or town should we deliver your order to?",

    placeholder:
      "Enter delivery city or town",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  shopName: {

    field:
      "shopName",

    question:
      "What is the name of your shop or business for this order?",

    placeholder:
      "Enter shop or business name",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  firstName: {

    field:
      "firstName",

    question:
      "Please enter your first name for the order details.",

    placeholder:
      "Enter first name",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  lastName: {

    field:
      "lastName",

    question:
      "Please enter your last name for the order details.",

    placeholder:
      "Enter last name",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },
});

// =====================================================
// INITIAL CHECKOUT STATE
// =====================================================

function createCheckoutState() {

  return {

    step:
      CHATBOT_STEPS.GENERAL_CHAT,

    selection:
      null,

    customer:
      null,

    delivery: {

      ...createDeliveryDraft(),

      city:
        "",
    },

    orderDetails: {

      shopName:
        "",

      firstName:
        "",

      lastName:
        "",
    },

    additionalOrderField:
      "",

    paymentMethods:
      [],

    paymentMethod:
      "",

    quote:
      null,

    order:
      null,

    error:
      "",

    submissionUncertain:
      false,
  };
}

// =====================================================
// GENERAL HELPERS
// =====================================================

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value)
  );
}

function firstText(...values) {

  for (const value of values) {

    const text =
      cleanText(value);

    if (text) {

      return text;
    }
  }

  return "";
}

// =====================================================
// NORMALIZE CUSTOMER ROLE
// =====================================================

function normalizeCustomerRole(value) {

  return String(value ?? "")

    .trim()

    .toUpperCase()

    .replace(/^ROLE_/, "");
}

// =====================================================
// CREATE CHECKOUT API ERROR
//
// Preserve only safe information required for
// customer-friendly error handling.
// =====================================================

function createCheckoutApiError(
  message,

  code,

  operation,

  status
) {

  const error =
    new Error(message);

  error.code =
    code;

  error.operation =
    operation;

  if (status != null) {

    error.status =
      status;
  }

  return error;
}

// =====================================================
// EXECUTE CHECKOUT API OPERATION
//
// Existing API method signatures preserved.
// =====================================================

async function executeCheckoutApi(
  api,

  methodName,

  operation,

  ...args
) {

  if (
    typeof api?.[methodName] !== "function"
  ) {

    throw createCheckoutApiError(

      "The required checkout API operation is unavailable.",

      "INTEGRATION_REQUIRED",

      operation
    );
  }

  try {

    return await api[methodName](...args);

  } catch (error) {

    const statusValue =
      error?.status ??
      error?.response?.status;

    const numericStatus =
      Number(statusValue);

    const status =

      Number.isInteger(numericStatus) &&

      numericStatus >= 100 &&

      numericStatus <= 599

        ? numericStatus

        : undefined;

    throw createCheckoutApiError(

      "The checkout API operation could not be completed.",

      error?.code || "CHECKOUT_API_ERROR",

      operation,

      status
    );
  }
}

// =====================================================
// VALIDATE AUTHENTICATION RESPONSE
//
// Authentication alone does not establish checkout
// or credit eligibility.
// =====================================================

function validateAuthenticatedSession(auth) {

  const token =
    getAuthToken(auth);

  if (
    !auth ||

    typeof token !== "string" ||

    !token.trim()
  ) {

    throw createCheckoutApiError(

      "The authentication response does not contain a valid token.",

      "INVALID_AUTH_RESPONSE",

      CHECKOUT_API_OPERATIONS.LOGIN
    );
  }

  const user =
    auth.user ||
    auth.customer ||
    null;

  const role =
    normalizeCustomerRole(

      user?.role ??
      auth.role
    );

  if (
    role &&

    role !== "WHOLESALE"
  ) {

    throw createCheckoutApiError(

      "A wholesale customer account is required.",

      "WHOLESALE_ACCOUNT_REQUIRED",

      CHECKOUT_API_OPERATIONS.LOGIN,

      403
    );
  }

  if (
    user?.enabled === false ||

    auth.enabled === false
  ) {

    throw createCheckoutApiError(

      "The wholesale customer account is disabled.",

      "ACCOUNT_DISABLED",

      CHECKOUT_API_OPERATIONS.LOGIN,

      403
    );
  }

  if (
    user?.mustChangePassword === true ||

    auth.mustChangePassword === true
  ) {

    throw createCheckoutApiError(

      "The customer must change the account password.",

      "PASSWORD_CHANGE_REQUIRED",

      CHECKOUT_API_OPERATIONS.LOGIN,

      403
    );
  }

  return auth;
}

// =====================================================
// NORMALIZE AVAILABLE PAYMENT METHODS
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// CREDIT must be returned by the authenticated backend.
//
// Credit always requires the planned cash amount.
// =====================================================

function normalizeAvailablePaymentMethods(methods) {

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

      (
        typeof method !== "string" &&

        !isRecord(method)
      ) ||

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
      normalizePaymentMethod(
        rawCode
      );

    if (
      !isSupportedPaymentMethod(code) ||

      seen.has(code)
    ) {

      continue;
    }

    seen.add(code);

    result.push({

      ...(
        isRecord(method)

          ? method

          : {}
      ),

      code,

      label:
        getPaymentMethodLabel(code),

      requiresDetails:
        requiresPaymentDetails(method),

      detailsPrompt:
        cleanText(
          method.detailsPrompt
        ),
    });
  }

  return result;
}

// =====================================================
// FIND ELIGIBLE PAYMENT METHOD
// =====================================================

function findEligiblePaymentMethod(
  value,

  methods
) {

  const code =
    normalizePaymentMethod(value);

  if (!isSupportedPaymentMethod(code)) {

    return null;
  }

  const availableMethods =
    normalizeAvailablePaymentMethods(
      methods
    );

  return (

    availableMethods.find(

      (method) =>
        method.code === code

    ) || null
  );
}

// =====================================================
// PAYMENT METHOD QUESTION
//
// Display only backend-authorized methods.
// =====================================================

function buildPaymentQuestion(methods) {

  const available =
    normalizeAvailablePaymentMethods(
      methods
    );

  if (!available.length) {

    return (

      "No eligible payment methods are currently " +

      "available for your wholesale account. " +

      "Please contact the company or try again."
    );
  }

  return (

    "How would you like to pay for your order?\n\n" +

    available

      .map(

        (method) =>
          `• ${method.label}`
      )

      .join("\n") +

    "\n\nSelect an option or type your preferred payment method."
  );
}

// =====================================================
// PAYMENT STATUS DISPLAY
//
// Presentation only. Does not confirm payment.
// =====================================================

function formatPaymentStatus(value) {

  return String(value ?? "")

    .trim()

    .replace(/[_-]+/g, " ")

    .replace(/\s+/g, " ")

    .toLowerCase()

    .replace(

      /\b\w/g,

      (character) =>
        character.toUpperCase()
    );
}

// =====================================================
// FINAL ORDER IDEMPOTENCY KEY
// =====================================================

function createIdempotencyKey() {

  if (
    typeof globalThis.crypto?.randomUUID !==
      "function"
  ) {

    throw new Error(
      "Secure order confirmation is unavailable."
    );
  }

  return globalThis.crypto.randomUUID();
}

// =====================================================
// NORMALIZE SAVED DELIVERY INFORMATION
//
// Preserve actual city and other structured delivery
// information when supplied by the backend.
// =====================================================

function normalizeDelivery(delivery = {}) {

  const source =
    delivery || {};

  const location =
    validateLocation(

      source.location || {

        latitude:
          source.latitude,

        longitude:
          source.longitude,
      }
    );

  const address =
    firstText(

      source.address,

      source.streetAddress
    );

  return {

    address,

    phone:
      cleanText(
        source.phone
      ),

    notes:
      cleanText(
        source.notes
      ),

    city:

      address

        ? cleanText(source.city)

        : "",

    province:

      address

        ? cleanText(source.province)

        : "",

    postalCode:

      address

        ? cleanText(source.postalCode)

        : "",

    location:

      location.valid

        ? location.value

        : null,
  };
}

// =====================================================
// NORMALIZE EXISTING CUSTOMER ORDER DETAILS
//
// Do not invent missing customer names or shop names.
//
// If separate names are unavailable, the conversation
// asks for the missing fields.
// =====================================================

function normalizeOrderDetails(
  customer,

  auth
) {

  return {

    shopName:
      firstText(

        customer?.shopName,

        customer?.shop?.name,

        auth?.user?.shopName
      ),

    firstName:
      firstText(

        customer?.firstName,

        auth?.user?.firstName
      ),

    lastName:
      firstText(

        customer?.lastName,

        auth?.user?.lastName
      ),
  };
}

// =====================================================
// GET MISSING ADDITIONAL ORDER FIELD
// =====================================================

function getMissingOrderField(current) {

  return (

    ADDITIONAL_ORDER_FIELDS.find(
      (field) => {

        const value =

          field === "city"

            ? current.delivery?.city

            : current.orderDetails?.[field];

        return !cleanText(value);
      }
    ) || ""
  );
}

// =====================================================
// VALIDATE ADDITIONAL ORDER INFORMATION
// =====================================================

function validateAdditionalOrderField(
  field,

  value
) {

  if (field === "shopName") {

    return validateShopName(value);
  }

  if (
    field === "firstName" ||

    field === "lastName"
  ) {

    return validateFullName(value);
  }

  if (field === "city") {

    const city =
      cleanText(value);

    if (
      city.length < 2 ||

      city.length > 150 ||

      !/\p{L}/u.test(city)
    ) {

      return {

        valid:
          false,

        value:
          null,

        error:
          "Please enter a valid delivery city or town.",
      };
    }

    return {

      valid:
        true,

      value:
        city,

      error:
        "",
    };
  }

  return {

    valid:
      false,

    value:
      null,

    error:
      "The requested customer information is invalid.",
  };
}

// =====================================================
// CREATE CHECKOUT VALIDATION ERROR
// =====================================================

function createSelectionValidationError(
  message,

  code = "INVALID_CHECKOUT_SELECTION"
) {

  const error =
    new Error(message);

  error.code =
    code;

  error.operation =
    CHECKOUT_API_OPERATIONS.VALIDATE_SELECTION;

  return error;
}

// =====================================================
// SPECIFIC INTEGRATION ERROR MESSAGES
// =====================================================

function integrationErrorMessage(operation) {

  switch (operation) {

    case CHECKOUT_API_OPERATIONS.LOGIN:

      return (

        "The wholesale account sign-in service has not " +

        "been configured correctly. Please contact support."
      );

    case CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT:

      return (

        "The wholesale account verification service is " +

        "not configured correctly. Your credentials may " +

        "be valid, but checkout cannot continue until " +

        "account details and payment eligibility can be verified."
      );

    case CHECKOUT_API_OPERATIONS.PERSIST_AUTH:

      return (

        "Your account was authenticated, but the website " +

        "could not configure your checkout session. " +

        "Please contact support."
      );

    case CHECKOUT_API_OPERATIONS.STORED_AUTH:

      return (

        "The existing account session could not be accessed. " +

        "Please check the checkout authentication configuration."
      );

    case CHECKOUT_API_OPERATIONS.VALIDATE_SELECTION:

      return (

        "The wholesale product validation service has " +

        "not been configured correctly."
      );

    case CHECKOUT_API_OPERATIONS.PAYMENT_DETAILS:

      return (

        "The selected payment information service has " +

        "not been configured correctly."
      );

    case CHECKOUT_API_OPERATIONS.ORDER_QUOTE:

      return (

        "The final order quotation service has not " +

        "been configured correctly."
      );

    case CHECKOUT_API_OPERATIONS.SUBMIT_ORDER:

      return (

        "The wholesale order submission service is not " +

        "configured correctly, or required customer " +

        "information is unavailable."
      );

    default:

      return (

        "The checkout service has not been fully configured."
      );
  }
}

// =====================================================
// CUSTOMER-FRIENDLY ERROR MESSAGE
//
// Includes Credit-specific validation errors.
//
// Do not expose raw backend exception messages.
// =====================================================

function checkoutErrorMessage(error) {

  switch (error?.code) {

    case "INTEGRATION_REQUIRED":

      return integrationErrorMessage(
        error.operation
      );

    case "INVALID_AUTH_RESPONSE":

      return (

        "The account service did not return a valid " +

        "authentication session. Please try signing in again."
      );

    case "WHOLESALE_ACCOUNT_REQUIRED":

      return (

        "Please sign in using a registered wholesale " +

        "customer account."
      );

    case "ACCOUNT_DISABLED":

      return (

        "Your wholesale account is currently disabled. " +

        "Please contact the company."
      );

    case "PASSWORD_CHANGE_REQUIRED":

      return (

        "You must change your account password before " +

        "placing an order. Please sign in through the " +

        "website and complete the password change."
      );

    case "NO_ELIGIBLE_PAYMENT_METHODS":

      return (

        "No eligible payment methods are currently " +

        "available for your wholesale account."
      );

    case "INVALID_CUSTOMER_CONTEXT":

      return (

        "Your account details and checkout eligibility " +

        "could not be verified. Please contact the company."
      );

    case "INVALID_CREDIT_CASH_AMOUNT":

      return (

        "Please enter a valid cash amount in LKR, " +

        "using no more than two decimal places. " +

        "Enter 0 for full credit."
      );

    case "CREDIT_AMOUNT_MISMATCH":

      return (

        "The prepared credit cash amount does not " +

        "match the amount you entered. Please try again."
      );

    case "INVALID_CREDIT_QUOTE":

      return (

        "The remaining credit amount could not be verified. " +

        "Please review the cash amount and try again."
      );

    case "PAYMENT_DETAILS_REQUIRED":

      return (

        "Additional payment information is required " +

        "before obtaining your final quotation."
      );

    case "PAYMENT_METHOD_NOT_ELIGIBLE":

      return (

        "The selected payment method is no longer " +

        "available for your wholesale account."
      );

    case "PAYMENT_METHOD_MISMATCH":

      return (

        "The quotation does not match your selected " +

        "payment method. Please try again."
      );

    case "INVALID_ORDER_QUOTE":

      return (

        "Your final order quotation could not be verified. " +

        "Please obtain a new quotation."
      );

    case "INVALID_DELIVERY_DETAILS":

      return (

        "Please provide complete delivery information, " +

        "including a valid contact number and GPS location."
      );

    case "TIMEOUT":

      return (

        "The request timed out. Please try again."
      );

    case "NETWORK_ERROR":

      return (

        "Unable to connect to the required service. " +

        "Please check your connection and try again."
      );

    case "CANCELLED":

      return (

        "The request was cancelled."
      );

    case "INVALID_CHECKOUT_SELECTION":

      return (

        "Your current product selection is invalid. " +

        "Please review your conversational cart and try again."
      );

    case "SELECTION_VALIDATION_FAILED":

      return (

        "The complete product selection could not be verified. " +

        "Please review your selected products and quantities."
      );

    default:

      break;
  }

  switch (error?.status) {

    case 400:

      return (

        "Some submitted checkout information is invalid. " +

        "Please review your details and try again."
      );

    case 401:

      if (
        error.operation ===
          CHECKOUT_API_OPERATIONS.LOGIN
      ) {

        return (

          "The email address or password is incorrect, " +

          "or the account could not be authenticated."
        );
      }

      return (

        "Your authenticated checkout session could not " +

        "be verified. Please sign in again."
      );

    case 403:

      return (

        "Your account is not currently eligible " +

        "to complete this wholesale order."
      );

    case 404:

      if (error?.operation) {

        return integrationErrorMessage(
          error.operation
        );
      }

      return (

        "The requested checkout information could " +

        "not be found."
      );

    case 409:

      return (

        "Some order or account information has changed. " +

        "Please review it."
      );

    case 429:

      return (

        "Too many requests. Please try again shortly."
      );

    default:

      return (

        "Unable to complete this operation. Please try again."
      );
  }
}

// =====================================================
// BUILD VERIFIED CREDIT DISPLAY
//
// Uses backend-verified quote values only.
//
// Does not calculate actual payments received.
// =====================================================

function buildCreditDisplay(quote) {

  if (
    !quote ||

    !isCreditPaymentMethod(
      quote.paymentMethod
    )
  ) {

    return "";
  }

  if (
    quote.creditCashAmount == null ||

    quote.requestedCredit == null
  ) {

    return "";
  }

  return (

    `Planned Cash Payment: ${
      formatChatbotMoney(
        quote.creditCashAmount
      )
    }\n` +

    `Requested Credit: ${
      formatChatbotMoney(
        quote.requestedCredit
      )
    }\n\n` +

    "The planned cash amount is not a confirmed payment.\n"
  );
}

// =====================================================
// MAIN CHECKOUT HOOK
// =====================================================

export default function useChatbotCheckout({

  api,

  onOrderPlaced,

  minimumPasswordLength = 8,

} = {}) {

  // ===================================================
  // REACT STATE
  // ===================================================

  const [

    checkout,

    setCheckout,

  ] = useState(
    createCheckoutState
  );

  const [

    busy,

    setBusy,

  ] = useState(false);

  // ===================================================
  // SYNCHRONOUS REFERENCES
  // ===================================================

  const checkoutRef =
    useRef(
      createCheckoutState()
    );

  const busyRef =
    useRef(false);

  const authRef =
    useRef(null);

  const loginEmailRef =
    useRef("");

  const paymentDetailsRef =
    useRef(null);

  const idempotencyKeyRef =
    useRef("");

  // ===================================================
  // EXISTING REGISTRATION HOOK
  // ===================================================

  const registration =
    useChatbotRegistration({

      api,

      minimumPasswordLength,
    });

  // ===================================================
  // UPDATE CHECKOUT STATE
  // ===================================================

  function replaceCheckout(next) {

    checkoutRef.current =
      next;

    setCheckout(next);
  }

  function updateCheckout(changes) {

    replaceCheckout({

      ...checkoutRef.current,

      ...changes,
    });
  }

  function changeStep(step) {

    updateCheckout({

      step,

      additionalOrderField:
        "",

      error:
        "",
    });
  }

  // ===================================================
  // BUSY STATE
  // ===================================================

  function lock() {

    if (busyRef.current) {

      return false;
    }

    busyRef.current =
      true;

    setBusy(true);

    return true;
  }

  function unlock() {

    busyRef.current =
      false;

    setBusy(false);
  }

  // ===================================================
  // VERIFY COMPLETE CONVERSATIONAL CART
  //
  // Do not merge the cart again.
  // ===================================================

  async function verifyCompleteSelection(items) {

    const validation =
      validateCheckoutSelection(items);

    if (!validation.valid) {

      throw createSelectionValidationError(
        validation.error
      );
    }

    const requestedItems =
      validation.value.map(

        (item) => ({

          productId:
            item.productId,

          flavour:
            item.flavour,

          quantity:
            item.quantity,
        })
      );

    const response =
      await executeCheckoutApi(

        api,

        "validateSelection",

        CHECKOUT_API_OPERATIONS.VALIDATE_SELECTION,

        requestedItems
      );

    try {

      return validateVerifiedSelection(

        response,

        requestedItems
      );

    } catch {

      throw createSelectionValidationError(

        "The backend could not verify the complete product selection.",

        "SELECTION_VALIDATION_FAILED"
      );
    }
  }

  // ===================================================
  // NEW: GET COMPLETE CURRENT STEP DEFINITION
  //
  // Supports Credit numerical input configuration.
  //
  // Additional mandatory order questions reuse the
  // existing DELIVERY_NOTES conversation stage.
  // ===================================================

  function getCurrentDefinition(
    current = checkoutRef.current
  ) {

    if (
      current.step === CHATBOT_STEPS.DELIVERY_NOTES &&

      current.additionalOrderField
    ) {

      return (

        ADDITIONAL_ORDER_DEFINITIONS[
          current.additionalOrderField
        ] ||

        getStepDefinition(
          current.step
        )
      );
    }

    const method =
      findEligiblePaymentMethod(

        current.paymentMethod,

        current.paymentMethods
      );

    return getStepDefinition(

      current.step,

      {
        paymentMethod:
          method?.code ??
          current.paymentMethod,

        detailsPrompt:
          method?.detailsPrompt || "",
      }
    );
  }

  // ===================================================
  // GET QUESTION FOR CURRENT STEP
  // ===================================================

  function getCurrentQuestion() {

    const current =
      checkoutRef.current;

    const definition =
      getCurrentDefinition(current);

    // ===============================================
    // ADDITIONAL MANDATORY ORDER INFORMATION
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.DELIVERY_NOTES &&

      current.additionalOrderField
    ) {

      return definition.question || "";
    }

    // ===============================================
    // SAVED DELIVERY ADDRESS
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.DELIVERY_ADDRESS &&

      current.delivery.address
    ) {

      return (

        "Your saved delivery address is:\n" +

        current.delivery.address +

        "\n\nType Confirm to use it, or enter a new address."
      );
    }

    // ===============================================
    // SAVED CONTACT NUMBER
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.DELIVERY_PHONE &&

      current.delivery.phone
    ) {

      return (

        "Your saved delivery contact number is " +

        current.delivery.phone +

        ". Type Confirm to use it, or enter a new number."
      );
    }

    // ===============================================
    // SAVED GPS LOCATION
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.DELIVERY_LOCATION &&

      current.delivery.location
    ) {

      return (

        "I have your saved shop location. " +

        "You can confirm it or select a different delivery location."
      );
    }

    // ===============================================
    // AVAILABLE PAYMENT METHODS
    // ===============================================

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_METHOD
    ) {

      return buildPaymentQuestion(
        current.paymentMethods
      );
    }

    // ===============================================
    // UPDATED: PAYMENT DETAILS
    // ===============================================

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_DETAILS
    ) {

      const method =
        findEligiblePaymentMethod(

          current.paymentMethod,

          current.paymentMethods
        );

      if (!method) {

        return (

          "The selected payment method is no longer available. " +

          "Please go back and choose another method."
        );
      }

      // =============================================
      // CREDIT PAYMENT DETAILS
      //
      // Use current verified product subtotal as
      // guidance only.
      //
      // Final total is determined by backend quote.
      // =============================================

      if (isCreditPaymentMethod(method.code)) {

        const subtotal =
          current.selection?.totalAmount;

        const validSubtotal =
          moneyToCents(
            subtotal,
            false
          );

        return (

          (
            validSubtotal !== null

              ? (

                  `Current verified product subtotal: ${
                    formatChatbotMoney(subtotal)
                  }\n\n` +

                  "The final bill may include delivery charges or tax.\n\n"
                )

              : ""
          ) +

          definition.question
        );
      }

      if (method.detailsPrompt) {

        return method.detailsPrompt;
      }

      switch (method.code) {

        case "CASH":

          return (

            "Please provide the required cash payment information " +

            "using the secure payment control."
          );

        case "BANK_TRANSFER":

          return (

            "Please provide the required bank transfer information " +

            "using the secure payment control."
          );

        case "CHEQUE":

          return (

            "Please provide the required cheque information " +

            "using the secure payment control."
          );

        default:

          return definition.question;
      }
    }

    // ===============================================
    // UNCERTAIN ORDER SUBMISSION
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.ORDER_REVIEW &&

      current.submissionUncertain
    ) {

      return (

        "The previous order submission could not be confirmed. " +

        "Retry the same order using its original confirmation reference. " +

        "Do not start another order until this submission is resolved."
      );
    }

    return definition.question || "";
  }

  // ===================================================
  // GET AVAILABLE CONVERSATION BUTTONS
  // ===================================================

  function getCurrentChoices() {

    const current =
      checkoutRef.current;

    if (
      current.step ===
        CHATBOT_STEPS.PAYMENT_METHOD
    ) {

      return normalizeAvailablePaymentMethods(

        current.paymentMethods

      ).map(

        (method) => ({

          label:
            method.label,

          value:
            method.code,
        })
      );
    }

    // ===============================================
    // FINAL ORDER REVIEW BUTTONS
    // ===============================================

    if (
      current.step ===
        CHATBOT_STEPS.ORDER_REVIEW
    ) {

      const validPayment =
        Boolean(

          findEligiblePaymentMethod(

            current.paymentMethod,

            current.paymentMethods
          )
        );

      const validQuote =
        Boolean(

          current.quote?.quoteId &&

          idempotencyKeyRef.current
        );

      if (current.submissionUncertain) {

        return [

          {
            label:
              "Retry Same Order",

            value:
              "confirm",

            disabled:
              !validQuote,
          },
        ];
      }

      const choices = (

        getStepDefinition(
          current.step
        ).choices || []

      ).map(

        (choice) => ({

          ...choice,

          disabled:

            choice.disabled === true ||

            (
              choice.value === "confirm" &&

              (
                !validPayment ||

                !validQuote
              )
            ),
        })
      );

      // =============================================
      // NEW: CHANGE CREDIT CASH AMOUNT
      //
      // Available before actual order submission.
      // =============================================

      if (

        isCreditPaymentMethod(
          current.paymentMethod
        ) &&

        validQuote
      ) {

        choices.splice(

          1,

          0,

          {
            label:
              "Change Credit Amount",

            value:
              "credit_amount",
          }
        );
      }

      return choices;
    }

    // ===============================================
    // SAVED DELIVERY LOCATION
    // ===============================================

    if (
      current.step === CHATBOT_STEPS.DELIVERY_LOCATION &&

      current.delivery.location
    ) {

      return [

        {
          label:
            "Use Saved Location",

          value:
            "confirm",
        },
      ];
    }

    return (

      getCurrentDefinition(current).choices ||

      []
    );
  }

  // ===================================================
  // CREATE CHATBOT RESPONSE
  //
  // Existing result properties preserved.
  //
  // NEW:
  //
  // inputProps
  // inputField
  // creditAmountInput
  //
  // These allow the payment details component to
  // render the numerical Credit input.
  // ===================================================

  function createResult({

    accepted = true,

    reply = "",

    displayText = null,

    ...extra

  } = {}) {

    const current =
      checkoutRef.current;

    const definition =
      getCurrentDefinition(current);

    return {

      accepted,

      step:
        current.step,

      reply:

        reply ||

        getCurrentQuestion(),

      displayText,

      inputType:
        definition.inputType,

      placeholder:
        definition.placeholder || "",

      inputProps:
        definition.inputProps || null,

      inputField:
        definition.field || "",

      creditAmountInput:

        current.step === CHATBOT_STEPS.PAYMENT_DETAILS &&

        isCreditPaymentMethod(
          current.paymentMethod
        ),

      choices:
        getCurrentChoices(),

      sensitive:
        isSensitiveStep(
          current.step
        ),

      ...extra,
    };
  }

  function rejectAnswer(message) {

    updateCheckout({

      error:
        message,
    });

    return createResult({

      accepted:
        false,

      reply:
        message,
    });
  }

  // ===================================================
  // RESET PRIVATE CHECKOUT INFORMATION
  // ===================================================

  function clearPrivateState() {

    authRef.current =
      null;

    loginEmailRef.current =
      "";

    paymentDetailsRef.current =
      null;

    idempotencyKeyRef.current =
      "";
  }

  // ===================================================
  // INVALIDATE PREVIOUS ORDER QUOTATION
  //
  // Never discard unresolved order submissions.
  // ===================================================

  function invalidateQuote() {

    if (
      checkoutRef.current.submissionUncertain
    ) {

      return false;
    }

    idempotencyKeyRef.current =
      "";

    updateCheckout({

      quote:
        null,
    });

    return true;
  }

  // ===================================================
  // RESET SELECTED PAYMENT METHOD
  // ===================================================

  function resetPaymentSelection() {

    if (
      checkoutRef.current.submissionUncertain
    ) {

      return false;
    }

    paymentDetailsRef.current =
      null;

    invalidateQuote();

    updateCheckout({

      paymentMethod:
        "",
    });

    return true;
  }

  // ===================================================
  // CANCEL CHECKOUT INTERNALLY
  //
  // Does not clear existing product selection.
  // ===================================================

  function cancelInternal() {

    if (
      checkoutRef.current.submissionUncertain
    ) {

      return rejectAnswer(

        "The previous submission must be resolved " +

        "before starting another order."
      );
    }

    registration.cancel();

    clearPrivateState();

    replaceCheckout(
      createCheckoutState()
    );

    return createResult({

      cancelled:
        true,

      reply:

        "Chatbot checkout has been cancelled. " +

        "Your existing product selection has not been changed.",
    });
  }

  function cancelCheckout() {

    if (busyRef.current) {

      return rejectAnswer(
        "Please wait until the current operation finishes."
      );
    }

    return cancelInternal();
  }

  // ===================================================
  // LOAD VERIFIED CUSTOMER CONTEXT
  // ===================================================

  async function loadVerifiedCustomerContext(auth) {

    validateAuthenticatedSession(auth);

    const customer =
      await executeCheckoutApi(

        api,

        "loadCustomerContext",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT,

        auth
      );

    if (!isRecord(customer)) {

      throw createCheckoutApiError(

        "The backend customer context is invalid.",

        "INVALID_CUSTOMER_CONTEXT",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT
      );
    }

    const role =
      normalizeCustomerRole(
        customer.role
      );

    if (
      role !== "WHOLESALE" ||

      customer.canOrder !== true ||

      customer.enabled === false
    ) {

      throw createCheckoutApiError(

        "An eligible wholesale account is required.",

        "WHOLESALE_ACCOUNT_REQUIRED",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT,

        403
      );
    }

    if (
      customer.mustChangePassword === true
    ) {

      throw createCheckoutApiError(

        "A password change is required.",

        "PASSWORD_CHANGE_REQUIRED",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT,

        403
      );
    }

    return {

      ...customer,

      role,
    };
  }

  // ===================================================
  // ACTIVATE VERIFIED WHOLESALE CUSTOMER
  // ===================================================

  async function activateCustomer(

    auth,

    persist = false
  ) {

    validateAuthenticatedSession(auth);

    const customer =
      await loadVerifiedCustomerContext(
        auth
      );

    const paymentMethods =
      normalizeAvailablePaymentMethods(
        customer.paymentMethods
      );

    if (!paymentMethods.length) {

      throw createCheckoutApiError(

        "No eligible payment methods are available.",

        "NO_ELIGIBLE_PAYMENT_METHODS",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT,

        403
      );
    }

    if (persist) {

      await executeCheckoutApi(

        api,

        "persistAuth",

        CHECKOUT_API_OPERATIONS.PERSIST_AUTH,

        auth
      );
    }

    authRef.current =
      auth;

    updateCheckout({

      customer: {

        customerId:
          customer.customerId,

        customerName:
          customer.customerName,

        role:
          customer.role,

        canOrder:
          customer.canOrder,
      },

      delivery:
        normalizeDelivery(
          customer.delivery
        ),

      orderDetails:
        normalizeOrderDetails(

          customer,

          auth
        ),

      paymentMethods,

      paymentMethod:
        "",

      quote:
        null,
    });

    paymentDetailsRef.current =
      null;

    idempotencyKeyRef.current =
      "";

    changeStep(
      CHATBOT_STEPS.DELIVERY_ADDRESS
    );

    const greeting =

      customer.customerName

        ? `Thank you, ${customer.customerName}. `

        : "Your wholesale account has been verified. ";

    return createResult({

      reply:

        greeting +

        getCurrentQuestion(),

      displayText:
        null,
    });
  }

  // ===================================================
  // REFRESH CUSTOMER PAYMENT ELIGIBILITY
  //
  // Do not overwrite customer-entered delivery or
  // additional order details.
  // ===================================================

  async function refreshPaymentMethods() {

    if (
      !getAuthToken(
        authRef.current
      )
    ) {

      throw createCheckoutApiError(

        "Please sign in to your wholesale account.",

        "AUTHENTICATION_REQUIRED",

        CHECKOUT_API_OPERATIONS.CUSTOMER_CONTEXT,

        401
      );
    }

    const customer =
      await loadVerifiedCustomerContext(
        authRef.current
      );

    const methods =
      normalizeAvailablePaymentMethods(
        customer.paymentMethods
      );

    updateCheckout({

      customer: {

        customerId:
          customer.customerId,

        customerName:
          customer.customerName,

        role:
          customer.role,

        canOrder:
          true,
      },

      paymentMethods:
        methods,
    });

    return methods;
  }

  // ===================================================
  // RETURN TO AVAILABLE PAYMENT METHODS
  // ===================================================

  function paymentMethodUnavailable() {

    resetPaymentSelection();

    changeStep(
      CHATBOT_STEPS.PAYMENT_METHOD
    );

    const current =
      checkoutRef.current;

    return rejectAnswer(

      current.paymentMethods.length

        ? (

            "Your previous payment method is no longer available. " +

            "Please choose another eligible payment method."
          )

        : (

            "No eligible payment methods are currently available " +

            "for your wholesale account."
          )
    );
  }

  // ===================================================
  // CHECK EXISTING AUTHENTICATED ACCOUNT
  // ===================================================

  async function checkCustomerAccount() {

    try {

      const existingAuth =
        await executeCheckoutApi(

          api,

          "getStoredAuth",

          CHECKOUT_API_OPERATIONS.STORED_AUTH
        );

      if (
        !getAuthToken(existingAuth)
      ) {

        changeStep(
          CHATBOT_STEPS.ACCOUNT_CHECK
        );

        return createResult();
      }

      return await activateCustomer(

        existingAuth,

        false
      );

    } catch (error) {

      authRef.current =
        null;

      changeStep(
        CHATBOT_STEPS.ACCOUNT_CHECK
      );

      if (error?.status === 401) {

        return createResult({

          reply:

            "Your previous session has expired or " +

            "could not be verified. " +

            "Do you already have a registered wholesale account?",
        });
      }

      return rejectAnswer(
        checkoutErrorMessage(error)
      );
    }
  }

  // ===================================================
  // START CHATBOT CHECKOUT
  //
  // Receives complete merged conversational cart.
  //
  // No duplicate product merging.
  // ===================================================

  async function startCheckout(items) {

    if (!lock()) {

      return rejectAnswer(
        "Please wait until the current operation finishes."
      );
    }

    try {

      const current =
        checkoutRef.current;

      if (
        current.submissionUncertain ||

        ![
          CHATBOT_STEPS.GENERAL_CHAT,

          CHATBOT_STEPS.ORDER_SUCCESS,

        ].includes(current.step)
      ) {

        return rejectAnswer(
          "Please complete or cancel your current checkout first."
        );
      }

      const initialValidation =
        validateCheckoutSelection(items);

      if (!initialValidation.valid) {

        return rejectAnswer(
          initialValidation.error
        );
      }

      clearPrivateState();

      registration.cancel();

      replaceCheckout(
        createCheckoutState()
      );

      const reviewedSignature =
        selectionPriceSignature(items);

      const verified =
        await verifyCompleteSelection(
          initialValidation.value
        );

      updateCheckout({

        selection:
          verified,
      });

      if (verified.minimumsMet !== true) {

        return rejectAnswer(

          "Each product/flavour combination requires at least " +

          `${verified.minimumQuantity} units. ` +

          "Please adjust your selected quantities before ordering."
        );
      }

      const verifiedSignature =
        selectionPriceSignature(
          verified.items
        );

      if (verifiedSignature === null) {

        return rejectAnswer(
          "Current wholesale prices could not be verified."
        );
      }

      if (
        reviewedSignature === null ||

        reviewedSignature !==
          verifiedSignature
      ) {

        changeStep(
          CHATBOT_STEPS.REVIEW_SELECTION
        );

        return createResult({

          selection:
            verified,

          reply:

            "Please review the verified wholesale prices. " +

            `Your product subtotal is ${
              formatChatbotMoney(
                verified.totalAmount
              )
            }.`,
        });
      }

      return await checkCustomerAccount();

    } catch (error) {

      return rejectAnswer(
        checkoutErrorMessage(error)
      );

    } finally {

      unlock();
    }
  }

  // ===================================================
  // CONFIRM VERIFIED PRODUCT SELECTION
  // ===================================================

  async function confirmSelection() {

    const current =
      checkoutRef.current;

    if (
      !current.selection ||

      !Array.isArray(
        current.selection.items
      ) ||

      current.selection.items.length === 0
    ) {

      return rejectAnswer(
        "No valid product selection is available."
      );
    }

    const previousSignature =
      selectionPriceSignature(
        current.selection.items
      );

    const verified =
      await verifyCompleteSelection(
        current.selection.items
      );

    const latestSignature =
      selectionPriceSignature(
        verified.items
      );

    updateCheckout({

      selection:
        verified,
    });

    if (verified.minimumsMet !== true) {

      return createResult({

        accepted:
          false,

        selection:
          verified,

        reply:

          "The wholesale minimum quantities are not satisfied. " +

          "Please cancel checkout and adjust your product selection.",
      });
    }

    if (latestSignature === null) {

      return rejectAnswer(
        "The current product prices could not be verified."
      );
    }

    if (
      previousSignature === null ||

      previousSignature !==
        latestSignature
    ) {

      return createResult({

        selection:
          verified,

        reply:

          "Wholesale prices have changed. " +

          "Please review the updated selection before continuing.",
      });
    }

    return checkCustomerAccount();
  }

  // ===================================================
  // HANDLE ACCOUNT CHOICE
  // ===================================================

  function handleAccountChoice(value) {

    const choice =
      cleanText(value).toLowerCase();

    if (
      [
        "login",

        "yes",

        "existing",
      ].includes(choice)
    ) {

      loginEmailRef.current =
        "";

      authRef.current =
        null;

      changeStep(
        CHATBOT_STEPS.LOGIN_EMAIL
      );

      return createResult();
    }

    if (
      [
        "register",

        "no",

        "new",
      ].includes(choice)
    ) {

      const result =
        registration.start();

      changeStep(
        result.step
      );

      return result;
    }

    return rejectAnswer(
      "Please choose Sign In or Register."
    );
  }

  // ===================================================
  // HANDLE EXISTING CUSTOMER LOGIN
  //
  // Login and customer-context verification remain
  // separate backend operations.
  // ===================================================

  async function handleLoginAnswer(value) {

    const currentStep =
      checkoutRef.current.step;

    const validation =
      validateStepAnswer(

        currentStep,

        value
      );

    if (!validation.valid) {

      return rejectAnswer(
        validation.error
      );
    }

    if (
      currentStep ===
        CHATBOT_STEPS.LOGIN_EMAIL
    ) {

      loginEmailRef.current =
        validation.value;

      changeStep(
        CHATBOT_STEPS.LOGIN_PASSWORD
      );

      return createResult({

        displayText:
          null,
      });
    }

    if (
      !loginEmailRef.current ||

      !loginEmailRef.current.trim()
    ) {

      changeStep(
        CHATBOT_STEPS.LOGIN_EMAIL
      );

      return createResult({

        accepted:
          false,

        reply:
          "Please enter your registered email address again.",

        displayText:
          null,
      });
    }

    let auth;

    try {

      auth =
        await executeCheckoutApi(

          api,

          "login",

          CHECKOUT_API_OPERATIONS.LOGIN,

          {
            email:
              loginEmailRef.current,

            password:
              validation.value,
          }
        );

      validateAuthenticatedSession(auth);

    } catch (error) {

      authRef.current =
        null;

      return rejectAnswer(
        checkoutErrorMessage(error)
      );
    }

    try {

      const result =
        await activateCustomer(

          auth,

          true
        );

      loginEmailRef.current =
        "";

      return {

        ...result,

        displayText:
          null,
      };

    } catch (error) {

      authRef.current =
        null;

      if (error?.status === 401) {

        return rejectAnswer(

          "Your login was accepted, but the authenticated " +

          "checkout session could not be verified. " +

          "Please sign in again or contact support."
        );
      }

      if (
        error?.code === "INTEGRATION_REQUIRED" ||

        error?.status === 404
      ) {

        return rejectAnswer(

          "Your login was accepted. However, " +

          integrationErrorMessage(
            error.operation
          ).replace(/^The /, "the ")
        );
      }

      return rejectAnswer(
        checkoutErrorMessage(error)
      );
    }
  }

  // ===================================================
  // HANDLE WHOLESALE REGISTRATION
  // ===================================================

  async function handleRegistrationAnswer(value) {

    const result =
      await registration.answer(value);

    changeStep(
      result.step
    );

    if (result.cancelled) {

      changeStep(
        CHATBOT_STEPS.ACCOUNT_CHECK
      );

      return createResult();
    }

    if (!result.registered) {

      return result;
    }

    const registrationResult =
      result.registrationResult;

    if (registrationResult.approvalRequired) {

      changeStep(
        CHATBOT_STEPS.ACCOUNT_CHECK
      );

      return createResult({

        reply:

          "Your wholesale registration was submitted successfully. " +

          "Once your account is approved, sign in to continue your order.",
      });
    }

    if (
      getAuthToken(
        registrationResult.auth
      )
    ) {

      try {

        return await activateCustomer(

          registrationResult.auth,

          true
        );

      } catch (error) {

        authRef.current =
          null;

        changeStep(
          CHATBOT_STEPS.LOGIN_EMAIL
        );

        if (
          error?.code === "INTEGRATION_REQUIRED" ||

          error?.status === 404
        ) {

          return createResult({

            accepted:
              false,

            reply:

              "Your account was registered successfully. " +

              checkoutErrorMessage(error) +

              "\n\nPlease sign in after the issue has been resolved.",
          });
        }

        return createResult({

          reply:

            "Your account was registered. " +

            "Please sign in with your wholesale account to continue.",
        });
      }
    }

    changeStep(
      CHATBOT_STEPS.LOGIN_EMAIL
    );

    return createResult({

      reply:

        "Your wholesale account has been successfully registered! " +

        "Please enter your registered email address to sign in.",
    });
  }

  // ===================================================
  // NEW: CONTINUE DELIVERY COMPLETION
  //
  // Collect mandatory missing order information before
  // entering the payment selection stage.
  //
  // No additional conversation step identifiers.
  // ===================================================

  function completeDeliveryQuestions() {

    const current =
      checkoutRef.current;

    const missingField =
      getMissingOrderField(current);

    if (missingField) {

      updateCheckout({

        step:
          CHATBOT_STEPS.DELIVERY_NOTES,

        additionalOrderField:
          missingField,

        error:
          "",
      });

      return createResult();
    }

    changeStep(
      CHATBOT_STEPS.PAYMENT_METHOD
    );

    return createResult();
  }

  // ===================================================
  // NEW: HANDLE ADDITIONAL MANDATORY ORDER DETAILS
  // ===================================================

  function handleAdditionalOrderAnswer(value) {

    const current =
      checkoutRef.current;

    const field =
      current.additionalOrderField;

    const validation =
      validateAdditionalOrderField(

        field,

        value
      );

    if (!validation.valid) {

      return rejectAnswer(
        validation.error
      );
    }

    if (field === "city") {

      updateCheckout({

        delivery: {

          ...current.delivery,

          city:
            validation.value,
        },
      });

    } else {

      updateCheckout({

        orderDetails: {

          ...current.orderDetails,

          [field]:
            validation.value,
        },
      });
    }

    invalidateQuote();

    const result =
      completeDeliveryQuestions();

    return {

      ...result,

      displayText:
        validation.value,
    };
  }

  // ===================================================
  // HANDLE DELIVERY QUESTIONS
  // ===================================================

  function handleDeliveryAnswer(value) {

    const current =
      checkoutRef.current;

    if (
      current.step === CHATBOT_STEPS.DELIVERY_NOTES &&

      current.additionalOrderField
    ) {

      return handleAdditionalOrderAnswer(value);
    }

    const definition =
      getStepDefinition(
        current.step
      );

    let suppliedValue =
      value;

    const confirmSaved =

      typeof value === "string" &&

      [
        "confirm",

        "yes",

        "use saved",

      ].includes(
        value.trim().toLowerCase()
      );

    if (
      confirmSaved &&

      current.step !==
        CHATBOT_STEPS.DELIVERY_NOTES
    ) {

      suppliedValue =
        current.delivery[
          definition.field
        ];

      if (!suppliedValue) {

        return rejectAnswer(
          "No saved information is available for this question."
        );
      }
    }

    const validation =
      validateStepAnswer(

        current.step,

        suppliedValue,

        current.delivery
      );

    if (!validation.valid) {

      return rejectAnswer(
        validation.error
      );
    }

    const nextDelivery = {

      ...current.delivery,

      [definition.field]:
        validation.value,
    };

    // ===============================================
    // CLEAR CITY WHEN DELIVERY ADDRESS CHANGES
    //
    // Do not reuse a city or postal code from an
    // unrelated saved shop address.
    // ===============================================

    if (

      current.step === CHATBOT_STEPS.DELIVERY_ADDRESS &&

      cleanText(validation.value).toLowerCase() !==

        cleanText(current.delivery.address).toLowerCase()
    ) {

      nextDelivery.city =
        "";

      nextDelivery.province =
        "";

      nextDelivery.postalCode =
        "";

      nextDelivery.location =
        null;
    }

    updateCheckout({

      delivery:
        nextDelivery,
    });

    invalidateQuote();

    const displayText =

      current.step === CHATBOT_STEPS.DELIVERY_LOCATION

        ? "Delivery location confirmed"

        : validation.value ||
          "No delivery instructions";

    // ===============================================
    // VERIFY REQUIRED ORDER DETAILS BEFORE PAYMENT
    // ===============================================

    if (
      current.step ===
        CHATBOT_STEPS.DELIVERY_NOTES
    ) {

      const result =
        completeDeliveryQuestions();

      return {

        ...result,

        displayText,
      };
    }

    const nextStep =
      getNextDeliveryStep(
        current.step
      );

    changeStep(nextStep);

    return createResult({

      displayText,
    });
  }

  // ===================================================
  // NEW: BUILD FINAL VERIFIED ORDER SUMMARY
  //
  // Contains Credit information only when verified
  // by the authenticated backend quotation.
  // ===================================================

  function buildOrderSummary(
    current,

    quote,

    method
  ) {

    const credit =
      isCreditPaymentMethod(
        method.code
      );

    return {

      items:
        quote.items,

      totalQuantity:

        quote.totalQuantity ??

        current.selection?.totalQuantity,

      productSubtotal:
        quote.productSubtotal,

      deliveryCharge:
        quote.deliveryCharge ?? null,

      taxAmount:
        quote.taxAmount ?? null,

      totalAmount:
        quote.totalAmount,

      currency:
        quote.currency,

      delivery:
        current.delivery,

      paymentMethod:
        method.label,

      paymentMethodCode:
        method.code,

      ...(credit

        ? {

            creditCashAmount:
              quote.creditCashAmount,

            requestedCredit:
              quote.requestedCredit,
          }

        : {}
      ),

      expiresAt:
        quote.expiresAt ?? null,
    };
  }

  // ===================================================
  // NEW: RETURN CUSTOMER TO CREDIT AMOUNT INPUT
  //
  // Clears an unsubmitted quotation and previous
  // payment details.
  //
  // Never clears an uncertain order submission.
  // ===================================================

  function requestCreditAmountAgain(message = "") {

    if (
      checkoutRef.current.submissionUncertain
    ) {

      return rejectAnswer(
        "Please resolve the previous order submission first."
      );
    }

    invalidateQuote();

    paymentDetailsRef.current =
      null;

    changeStep(
      CHATBOT_STEPS.PAYMENT_DETAILS
    );

    if (message) {

      return rejectAnswer(

        message +

        "\n\n" +

        getCurrentQuestion()
      );
    }

    return createResult();
  }

  // ===================================================
  // UPDATED: PREPARE FINAL ORDER QUOTE
  //
  // Backend quotation remains authoritative.
  //
  // Credit verification uses the exact planned cash
  // amount supplied by the customer.
  // ===================================================

  async function prepareOrderQuote() {

    const current =
      checkoutRef.current;

    if (current.submissionUncertain) {

      return rejectAnswer(

        "Resolve the previous order submission before " +

        "requesting another quotation."
      );
    }

    invalidateQuote();

    if (
      !current.selection ||

      !Array.isArray(current.selection.items) ||

      current.selection.items.length === 0
    ) {

      return rejectAnswer(
        "No verified product selection is available."
      );
    }

    const selectedCode =
      normalizePaymentMethod(
        current.paymentMethod
      );

    if (
      !isSupportedPaymentMethod(selectedCode)
    ) {

      return paymentMethodUnavailable();
    }

    // ===============================================
    // CHECK REQUIRED ORDER INFORMATION
    // ===============================================

    const missingField =
      getMissingOrderField(current);

    if (missingField) {

      resetPaymentSelection();

      return completeDeliveryQuestions();
    }

    // ===============================================
    // VERIFY COMPLETE PRODUCT SELECTION
    // ===============================================

    const verified =
      await verifyCompleteSelection(
        current.selection.items
      );

    if (verified.minimumsMet !== true) {

      updateCheckout({

        selection:
          verified,
      });

      return createResult({

        accepted:
          false,

        selection:
          verified,

        reply:

          "Wholesale minimum quantities are not satisfied. " +

          "Please cancel checkout and review your product selection.",
      });
    }

    const verifiedPriceSignature =
      selectionPriceSignature(
        verified.items
      );

    if (verifiedPriceSignature === null) {

      return rejectAnswer(
        "Current product prices could not be verified."
      );
    }

    // ===============================================
    // REFRESH CUSTOMER PAYMENT ELIGIBILITY
    // ===============================================

    const availableMethods =
      await refreshPaymentMethods();

    const selectedMethod =
      findEligiblePaymentMethod(

        selectedCode,

        availableMethods
      );

    updateCheckout({

      selection:
        verified,
    });

    if (!selectedMethod) {

      return paymentMethodUnavailable();
    }

    // ===============================================
    // REQUIRED PAYMENT DETAILS
    // ===============================================

    if (
      selectedMethod.requiresDetails &&

      paymentDetailsRef.current === null
    ) {

      changeStep(
        CHATBOT_STEPS.PAYMENT_DETAILS
      );

      return createResult();
    }

    // ===============================================
    // VERIFY CREDIT PAYMENT INFORMATION
    //
    // Do not use the product subtotal as a final
    // total that may include delivery or tax.
    // ===============================================

    if (isCreditPaymentMethod(selectedMethod.code)) {

      const creditValidation =
        validateCreditPaymentDetails(
          paymentDetailsRef.current
        );

      if (!creditValidation.valid) {

        return requestCreditAmountAgain(
          creditValidation.error
        );
      }
    }

    // ===============================================
    // OBTAIN BACKEND ORDER QUOTATION
    // ===============================================

    let quote;

    try {

      quote =
        await executeCheckoutApi(

          api,

          "quoteOrder",

          CHECKOUT_API_OPERATIONS.ORDER_QUOTE,

          authRef.current,

          {
            items:
              verified.items,

            delivery:
              checkoutRef.current.delivery,

            paymentMethod:
              selectedMethod.code,

            paymentDetails:
              paymentDetailsRef.current,
          }
        );

    } catch (error) {

      // =============================================
      // INVALID CREDIT QUOTATION REQUEST
      //
      // No actual order has been submitted.
      //
      // Customer may safely enter another amount.
      // =============================================

      if (

        isCreditPaymentMethod(selectedMethod.code) &&

        (
          error?.status === 400 ||

          error?.code === "INVALID_CREDIT_CASH_AMOUNT" ||

          error?.code === "INVALID_CREDIT_QUOTE"
        )
      ) {

        return requestCreditAmountAgain(

          "The backend could not accept the Credit quotation. " +

          "Please check the planned cash amount and ensure " +

          "it does not exceed the final bill."
        );
      }

      throw error;
    }

    // ===============================================
    // VERIFY COMPLETE QUOTATION
    //
    // NEW:
    //
    // Compare original payment method and exact
    // prepared Credit cash amount.
    // ===============================================

    const quoteValidation =
      validateQuoteSelection(

        quote,

        verified,

        {
          paymentMethod:
            selectedMethod.code,

          paymentDetails:
            paymentDetailsRef.current,
        }
      );

    if (!quoteValidation.valid) {

      return rejectAnswer(
        quoteValidation.error
      );
    }

    // ===============================================
    // USE THE VERIFIED NORMALIZED QUOTATION
    //
    // Do not continue using an unchecked raw response.
    // ===============================================

    const verifiedQuote =
      quoteValidation.value;

    // ===============================================
    // CREATE ORIGINAL ORDER REQUEST KEY
    //
    // Generated once per accepted quotation.
    // ===============================================

    idempotencyKeyRef.current =
      createIdempotencyKey();

    updateCheckout({

      paymentMethod:
        selectedMethod.code,

      quote:
        verifiedQuote,

      submissionUncertain:
        false,
    });

    changeStep(
      CHATBOT_STEPS.ORDER_REVIEW
    );

    // ===============================================
    // DISPLAY VERIFIED COMPLETE ORDER SUMMARY
    // ===============================================

    return createResult({

      orderSummary:
        buildOrderSummary(

          checkoutRef.current,

          verifiedQuote,

          selectedMethod
        ),

      reply:

        "Your order details have been verified.\n\n" +

        `Payment Method: ${selectedMethod.label}\n` +

        `Final Amount: ${
          formatChatbotMoney(
            verifiedQuote.totalAmount
          )
        }\n\n` +

        buildCreditDisplay(
          verifiedQuote
        ) +

        "\nPlease review and confirm your order.",
    });
  }

  // ===================================================
  // HANDLE PAYMENT METHOD
  // ===================================================

  async function handlePaymentMethod(value) {

    const current =
      checkoutRef.current;

    const code =
      normalizePaymentMethod(
        cleanText(value)
      );

    if (!isSupportedPaymentMethod(code)) {

      return rejectAnswer(

        "Please choose an available payment method: " +

        "Cash, Bank Transfer, Cheque or Credit."
      );
    }

    const currentMethod =
      findEligiblePaymentMethod(

        code,

        current.paymentMethods
      );

    if (!currentMethod) {

      return rejectAnswer(

        "This payment method is not currently available " +

        "for your wholesale account."
      );
    }

    const latestMethods =
      await refreshPaymentMethods();

    const method =
      findEligiblePaymentMethod(

        code,

        latestMethods
      );

    if (!method) {

      return paymentMethodUnavailable();
    }

    invalidateQuote();

    paymentDetailsRef.current =
      null;

    updateCheckout({

      paymentMethod:
        method.code,
    });

    // ===============================================
    // CREDIT ALWAYS REQUIRES DETAILS
    //
    // Other payment methods follow backend
    // requirements.
    // ===============================================

    if (method.requiresDetails) {

      changeStep(
        CHATBOT_STEPS.PAYMENT_DETAILS
      );

      return createResult({

        displayText:
          method.label,

        reply:

          `You selected ${method.label}.\n\n` +

          getCurrentQuestion(),
      });
    }

    // ===============================================
    // NO ADDITIONAL PAYMENT DETAILS REQUIRED
    // ===============================================

    const result =
      await prepareOrderQuote();

    return {

      ...result,

      displayText:
        method.label,
    };
  }

  // ===================================================
  // UPDATED: HANDLE REQUIRED PAYMENT DETAILS
  //
  // CREDIT accepts:
  //
  // "3000"
  //
  // 3000
  //
  // {
  //   creditCashAmount: 3000
  // }
  //
  // Other payment methods continue to use their
  // existing structured secure payment controls.
  // ===================================================

  async function handlePaymentDetails(value) {

    const current =
      checkoutRef.current;

    const code =
      normalizePaymentMethod(
        current.paymentMethod
      );

    if (!isSupportedPaymentMethod(code)) {

      return paymentMethodUnavailable();
    }

    let suppliedDetails =
      value;

    // ===============================================
    // NEW: VALIDATE CREDIT CASH AMOUNT
    // ===============================================

    if (isCreditPaymentMethod(code)) {

      const creditValidation =
        validateCreditPaymentDetails(
          value
        );

      if (!creditValidation.valid) {

        return rejectAnswer(
          creditValidation.error
        );
      }

      suppliedDetails =
        creditValidation.value;

    } else if (!isRecord(value)) {

      // Preserve existing secure control requirement
      // for non-credit payment methods.

      return rejectAnswer(
        "Please use the secure payment information control."
      );
    }

    // ===============================================
    // VERIFY CURRENT PAYMENT ELIGIBILITY
    // ===============================================

    const latestMethods =
      await refreshPaymentMethods();

    const method =
      findEligiblePaymentMethod(

        code,

        latestMethods
      );

    if (!method) {

      return paymentMethodUnavailable();
    }

    if (!method.requiresDetails) {

      paymentDetailsRef.current =
        null;

      return prepareOrderQuote();
    }

    // ===============================================
    // PREPARE PAYMENT DETAILS
    //
    // Credit preparation validates the format of
    // the planned amount.
    //
    // Final verification against the bill occurs
    // through the authenticated quotation endpoint.
    // ===============================================

    const details =
      await executeCheckoutApi(

        api,

        "preparePaymentDetails",

        CHECKOUT_API_OPERATIONS.PAYMENT_DETAILS,

        authRef.current,

        method.code,

        suppliedDetails
      );

    if (
      !isRecord(details) ||

      details.valid === false ||

      details.success === false
    ) {

      return rejectAnswer(
        "Payment information could not be verified."
      );
    }

    // ===============================================
    // VERIFY PREPARED CREDIT AMOUNT
    //
    // The prepared amount must match customer input.
    // ===============================================

    if (isCreditPaymentMethod(method.code)) {

      const preparedValidation =
        validateCreditPaymentDetails(
          details
        );

      if (!preparedValidation.valid) {

        return rejectAnswer(
          preparedValidation.error
        );
      }

      if (

        moneyToCents(
          preparedValidation.value.creditCashAmount
        ) !==

        moneyToCents(
          suppliedDetails.creditCashAmount
        )
      ) {

        return rejectAnswer(

          "The prepared credit cash amount does not " +

          "match the amount you entered."
        );
      }

      paymentDetailsRef.current = {

        ...details,

        creditCashAmount:
          preparedValidation.value.creditCashAmount,
      };

    } else {

      paymentDetailsRef.current =
        details;
    }

    // ===============================================
    // REQUEST FINAL AUTHORITATIVE QUOTATION
    //
    // Do not treat the entered cash amount as an
    // actual confirmed payment.
    // ===============================================

    const result =
      await prepareOrderQuote();

    return {

      ...result,

      displayText:
        null,
    };
  }

  // ===================================================
  // NEW: VERIFY ORDER CONFIRMATION RESPONSE
  //
  // Prevent displaying a different confirmed amount
  // or payment method from the accepted quotation.
  //
  // A mismatched response is not grounds for
  // submitting a new order.
  // ===================================================

  function verifyConfirmedOrder(
    order,

    quote,

    selectedCode
  ) {

    const orderId =
      order?.orderId;

    const validOrderId =

      (
        typeof orderId === "number" &&

        Number.isSafeInteger(orderId) &&

        orderId > 0
      ) ||

      (
        typeof orderId === "string" &&

        /^[1-9]\d*$/.test(
          orderId.trim()
        )
      );

    if (
      !isRecord(order) ||

      order.success === false ||

      order.placed !== true ||

      !validOrderId
    ) {

      return false;
    }

    const confirmedTotal =
      moneyToCents(

        order.totalAmount ??
        order.finalTotal,

        false
      );

    const quotedTotal =
      moneyToCents(

        quote.totalAmount,

        false
      );

    if (
      confirmedTotal === null ||

      quotedTotal === null ||

      confirmedTotal !==
        quotedTotal
    ) {

      return false;
    }

    if (
      order.paymentMethod != null &&

      normalizePaymentMethod(
        order.paymentMethod
      ) !== selectedCode
    ) {

      return false;
    }

    if (
      order.currency != null &&

      order.currency !== quote.currency
    ) {

      return false;
    }

    return true;
  }

  // ===================================================
  // UPDATED: SUBMIT FINAL ORDER
  //
  // Existing duplicate order prevention preserved.
  //
  // An uncertain submission keeps its original
  // quotation, delivery, products, payment amount
  // and idempotency reference.
  // ===================================================

  async function submitFinalOrder() {

    const current =
      checkoutRef.current;

    if (
      !current.quote?.quoteId ||

      !idempotencyKeyRef.current ||

      !getAuthToken(authRef.current)
    ) {

      return rejectAnswer(

        "A verified order quotation and authenticated " +

        "customer account are required."
      );
    }

    const selectedCode =
      normalizePaymentMethod(
        current.paymentMethod
      );

    if (!isSupportedPaymentMethod(selectedCode)) {

      if (current.submissionUncertain) {

        return rejectAnswer(

          "The previous submission cannot currently be retried. " +

          "Please check My Orders or contact the company."
        );
      }

      return paymentMethodUnavailable();
    }

    // ===============================================
    // VERIFY NEW ORDER BEFORE SUBMISSION
    //
    // Never alter an uncertain submission.
    // ===============================================

    if (!current.submissionUncertain) {

      const quoteValidation =
        validateQuoteSelection(

          current.quote,

          current.selection,

          {
            paymentMethod:
              selectedCode,

            paymentDetails:
              paymentDetailsRef.current,
          }
        );

      if (!quoteValidation.valid) {

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.PAYMENT_METHOD
        );

        return rejectAnswer(

          "The order quotation no longer matches your selection. " +

          "Please select a payment method to obtain a new quotation."
        );
      }

      // =============================================
      // CHECK MISSING MANDATORY ORDER INFORMATION
      // =============================================

      const missingField =
        getMissingOrderField(current);

      if (missingField) {

        resetPaymentSelection();

        return completeDeliveryQuestions();
      }

      // =============================================
      // CHECK LOCALLY OBSERVED QUOTATION EXPIRY
      //
      // Actual expiration is enforced by backend.
      //
      // This check applies only before a new
      // submission, never to an uncertain retry.
      // =============================================

      const expiresAt =
        Date.parse(
          current.quote.expiresAt || ""
        );

      if (
        Number.isFinite(expiresAt) &&

        Date.now() >= expiresAt
      ) {

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.PAYMENT_METHOD
        );

        return rejectAnswer(

          "Your previous quotation has expired. " +

          "Please select your payment method to obtain a new quotation."
        );
      }

      // =============================================
      // VALIDATE CURRENT BACKEND PAYMENT ELIGIBILITY
      // =============================================

      const latestMethods =
        await refreshPaymentMethods();

      const selectedMethod =
        findEligiblePaymentMethod(

          selectedCode,

          latestMethods
        );

      if (!selectedMethod) {

        return paymentMethodUnavailable();
      }

      if (
        selectedMethod.requiresDetails &&

        paymentDetailsRef.current === null
      ) {

        invalidateQuote();

        changeStep(
          CHATBOT_STEPS.PAYMENT_DETAILS
        );

        return createResult({

          reply:

            "Additional payment information is now required. " +

            getCurrentQuestion(),
        });
      }

      // =============================================
      // FINAL CREDIT AMOUNT VALIDATION
      //
      // Uses the actual backend-verified final total.
      // =============================================

      if (isCreditPaymentMethod(selectedCode)) {

        const creditValidation =
          validateCreditPaymentDetails(

            paymentDetailsRef.current,

            current.quote.totalAmount
          );

        if (!creditValidation.valid) {

          return requestCreditAmountAgain(
            creditValidation.error
          );
        }
      }
    }

    // ===============================================
    // BEGIN ACTUAL ORDER SUBMISSION
    // ===============================================

    changeStep(
      CHATBOT_STEPS.ORDER_SUBMITTING
    );

    let order;

    try {

      order =
        await executeCheckoutApi(

          api,

          "submitOrder",

          CHECKOUT_API_OPERATIONS.SUBMIT_ORDER,

          authRef.current,

          {

            quoteId:
              current.quote.quoteId,

            idempotencyKey:
              idempotencyKeyRef.current,

            items:
              current.selection.items,

            delivery:
              current.delivery,

            // =========================================
            // EXISTING WHOLESALE ORDER CUSTOMER FIELDS
            //
            // Used by the default checkout API adapter
            // to build WholesaleOrderRequest.java.
            // =========================================

            orderDetails:
              current.orderDetails,

            shopName:
              current.orderDetails.shopName,

            firstName:
              current.orderDetails.firstName,

            lastName:
              current.orderDetails.lastName,

            // Existing guided checkout billing default.

            sameBillingAddress:
              true,

            paymentMethod:
              selectedCode,

            paymentDetails:
              paymentDetailsRef.current,
          }
        );

      // =============================================
      // REQUIRE ACTUAL BACKEND ORDER CONFIRMATION
      // =============================================

      if (
        !verifyConfirmedOrder(

          order,

          current.quote,

          selectedCode
        )
      ) {

        throw createCheckoutApiError(

          "Order creation has not been confirmed.",

          "ORDER_NOT_CONFIRMED",

          CHECKOUT_API_OPERATIONS.SUBMIT_ORDER
        );
      }

    } catch (error) {

      changeStep(
        CHATBOT_STEPS.ORDER_REVIEW
      );

      // =============================================
      // INTEGRATION NOT CONFIGURED
      // =============================================

      if (
        error?.code === "INTEGRATION_REQUIRED"
      ) {

        return rejectAnswer(

          current.submissionUncertain

            ? (

                "The previous submission remains unresolved. " +

                "Please check My Orders or contact the company."
              )

            : checkoutErrorMessage(error)
        );
      }

      // =============================================
      // DEFINITIVELY REJECTED NEW ORDER
      // =============================================

      if (
        error?.code === "ORDER_REJECTED" &&

        !current.submissionUncertain
      ) {

        updateCheckout({

          submissionUncertain:
            false,
        });

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.PAYMENT_METHOD
        );

        return rejectAnswer(

          "The order was rejected. Please review your " +

          "payment details and obtain a new quotation."
        );
      }

      // =============================================
      // UNCERTAIN ORDER SUBMISSION
      //
      // Do not generate a new idempotency key.
      // Do not clear quotation or payment information.
      // Do not allow a different order to be started.
      // =============================================

      updateCheckout({

        submissionUncertain:
          true,
      });

      return rejectAnswer(

        "The order submission could not be confirmed. " +

        "Please retry the same order. " +

        "Do not create a duplicate order."
      );
    }

    // =================================================
    // SUCCESSFUL ORDER CONFIRMATION
    // =================================================

    const confirmedOrderNumber =
      order.orderNumber ??
      order.orderId;

    const confirmedPaymentMethod =
      order.paymentMethod ??
      selectedCode;

    const normalizedConfirmedMethod =
      normalizePaymentMethod(
        confirmedPaymentMethod
      );

    const confirmedPaymentLabel =

      isSupportedPaymentMethod(
        normalizedConfirmedMethod
      )

        ? getPaymentMethodLabel(
            normalizedConfirmedMethod
          )

        : String(
            confirmedPaymentMethod
          );

    const confirmedTotal =
      order.totalAmount ??
      order.finalTotal;

    // ===============================================
    // PRESERVE ACCEPTED CREDIT ARRANGEMENT
    //
    // The accepted quotation contains the requested
    // plan, not evidence of actual cash collection.
    // ===============================================

    const creditInformation =

      isCreditPaymentMethod(selectedCode)

        ? {

            creditCashAmount:
              current.quote.creditCashAmount,

            requestedCredit:
              current.quote.requestedCredit,
          }

        : {};

    const confirmedOrder = {

      orderId:
        order.orderId,

      orderNumber:
        confirmedOrderNumber,

      orderStatus:
        order.orderStatus ||
        order.status ||
        "",

      paymentStatus:
        order.paymentStatus ?? "",

      paymentMethod:
        confirmedPaymentMethod,

      totalAmount:
        confirmedTotal,

      currency:
        order.currency ??
        current.quote.currency,

      ...creditInformation,

      placed:
        true,
    };

    updateCheckout({

      order:
        confirmedOrder,

      submissionUncertain:
        false,
    });

    changeStep(
      CHATBOT_STEPS.ORDER_SUCCESS
    );

    // ===============================================
    // CLEAR PRIVATE PAYMENT AND LOGIN INFORMATION
    // ===============================================

    paymentDetailsRef.current =
      null;

    loginEmailRef.current =
      "";

    idempotencyKeyRef.current =
      "";

    // ===============================================
    // EXISTING ORDER PLACED CALLBACK
    //
    // Callback failure must never create another
    // actual order.
    // ===============================================

    let callbackFailed =
      false;

    if (
      typeof onOrderPlaced === "function"
    ) {

      try {

        await Promise.resolve(
          onOrderPlaced(order)
        );

      } catch {

        callbackFailed =
          true;
      }
    }

    // ===============================================
    // DISPLAY ACTUAL ORDER CONFIRMATION
    // ===============================================

    return createResult({

      orderPlaced:
        true,

      order:
        checkoutRef.current.order,

      callbackFailed,

      reply:

        "Thank you! Your wholesale order has been " +

        "successfully placed.\n\n" +

        `Order Number: ${confirmedOrderNumber}\n` +

        `Order Total: ${
          formatChatbotMoney(
            confirmedTotal
          )
        }\n` +

        `Payment Method: ${confirmedPaymentLabel}\n` +

        buildCreditDisplay({

          ...confirmedOrder,

          paymentMethod:
            selectedCode,
        }) +

        (
          confirmedOrder.paymentStatus

            ? `Payment Status: ${
                formatPaymentStatus(
                  confirmedOrder.paymentStatus
                )
              }\n`

            : "Payment Status: Not available yet\n"
        ) +

        (
          callbackFailed

            ? (

                "\nThe order was created, but the website " +

                "could not refresh its display. " +

                "Please check My Orders.\n"
              )

            : ""
        ) +

        "\nThank you for choosing Seventeen Ice Cream!",
    });
  }

  // ===================================================
  // UPDATED: HANDLE FINAL ORDER REVIEW
  //
  // Existing confirmation, payment changes, delivery
  // changes and cancellation preserved.
  //
  // NEW:
  //
  // credit_amount -> change intended cash amount.
  // ===================================================

  async function handleOrderReview(value) {

    const current =
      checkoutRef.current;

    const decision =
      cleanText(value).toLowerCase();

    if (
      current.submissionUncertain &&

      ![
        "confirm",

        "yes",
      ].includes(decision)
    ) {

      return rejectAnswer(

        "Please resolve the previous submission before " +

        "changing or cancelling this order."
      );
    }

    switch (decision) {

      case "confirm":

      case "yes":

        return submitFinalOrder();

      case "credit_amount":

        if (
          !isCreditPaymentMethod(
            current.paymentMethod
          )
        ) {

          return rejectAnswer(
            "Please select Credit before entering a credit cash amount."
          );
        }

        return requestCreditAmountAgain();

      case "payment":

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.PAYMENT_METHOD
        );

        await refreshPaymentMethods();

        return createResult();

      case "delivery":

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.DELIVERY_ADDRESS
        );

        return createResult();

      case "cancel":

        return cancelInternal();

      default:

        return rejectAnswer(
          "Please confirm the order or select an available action."
        );
    }
  }

  // ===================================================
  // HANDLE ANY CUSTOMER ANSWER
  //
  // Private checkout answers remain outside general
  // chatbot messages and Ollama history.
  // ===================================================

  async function answer(value) {

    if (!lock()) {

      return rejectAnswer(
        "Please wait until the current operation finishes."
      );
    }

    try {

      const currentStep =
        checkoutRef.current.step;

      updateCheckout({

        error:
          "",
      });

      // =============================================
      // REGISTRATION QUESTIONS
      // =============================================

      if (isRegistrationStep(currentStep)) {

        return await handleRegistrationAnswer(
          value
        );
      }

      // =============================================
      // DELIVERY QUESTIONS
      // =============================================

      if (isDeliveryStep(currentStep)) {

        return handleDeliveryAnswer(
          value
        );
      }

      // =============================================
      // OTHER CHECKOUT STATES
      // =============================================

      switch (currentStep) {

        case CHATBOT_STEPS.REVIEW_SELECTION:

          if (
            cleanText(value).toLowerCase() === "cancel"
          ) {

            return cancelInternal();
          }

          if (

            ![
              "confirm",

              "yes",
            ].includes(

              cleanText(value).toLowerCase()
            )
          ) {

            return rejectAnswer(
              "Please confirm or cancel your selection."
            );
          }

          return await confirmSelection();

        case CHATBOT_STEPS.ACCOUNT_CHECK:

          return handleAccountChoice(
            value
          );

        case CHATBOT_STEPS.LOGIN_EMAIL:

        case CHATBOT_STEPS.LOGIN_PASSWORD:

          return await handleLoginAnswer(
            value
          );

        case CHATBOT_STEPS.PAYMENT_METHOD:

          return await handlePaymentMethod(
            value
          );

        case CHATBOT_STEPS.PAYMENT_DETAILS:

          return await handlePaymentDetails(
            value
          );

        case CHATBOT_STEPS.ORDER_REVIEW:

          return await handleOrderReview(
            value
          );

        case CHATBOT_STEPS.ORDER_SUBMITTING:

          return rejectAnswer(
            "Your order is being submitted."
          );

        case CHATBOT_STEPS.ORDER_SUCCESS:

          return createResult({

            reply:
              "Your order has already been placed successfully.",
          });

        default:

          return createResult({

            accepted:
              false,

            handled:
              false,

            reply:
              "There is no active checkout conversation.",
          });
      }

    } catch (error) {

      return rejectAnswer(
        checkoutErrorMessage(error)
      );

    } finally {

      unlock();
    }
  }

  // ===================================================
  // SELECT GPS LOCATION
  //
  // Requires explicit browser permission.
  // ===================================================

  async function selectCurrentLocation() {

    const originalStep =
      checkoutRef.current.step;

    if (
      ![
        CHATBOT_STEPS.REGISTER_LOCATION,

        CHATBOT_STEPS.DELIVERY_LOCATION,

      ].includes(originalStep)
    ) {

      return rejectAnswer(
        "Location selection is not required at this step."
      );
    }

    if (
      typeof navigator === "undefined" ||

      !navigator.geolocation
    ) {

      return rejectAnswer(
        "GPS location is not supported by your browser."
      );
    }

    if (!lock()) {

      return rejectAnswer(
        "Please wait until the current operation finishes."
      );
    }

    let position;

    try {

      position =
        await new Promise(
          (resolve, reject) => {

            navigator.geolocation.getCurrentPosition(

              resolve,

              reject,

              {
                enableHighAccuracy:
                  true,

                timeout:
                  15000,

                maximumAge:
                  0,
              }
            );
          }
        );

    } catch {

      return rejectAnswer(

        "Unable to obtain your GPS location. " +

        "Please enable location access or use the " +

        "existing map location selector."
      );

    } finally {

      unlock();
    }

    if (
      checkoutRef.current.step !==
        originalStep
    ) {

      return rejectAnswer(

        "The conversation has changed. " +

        "Please select the location again."
      );
    }

    return answer({

      latitude:
        position.coords.latitude,

      longitude:
        position.coords.longitude,
    });
  }

  // ===================================================
  // BACK NAVIGATION
  //
  // Existing navigation preserved.
  //
  // Additional order fields support backward movement
  // without introducing new chatbot states.
  // ===================================================

  function back() {

    if (
      busyRef.current ||

      checkoutRef.current.submissionUncertain
    ) {

      return rejectAnswer(
        "Please resolve the current operation first."
      );
    }

    const current =
      checkoutRef.current;

    const currentStep =
      current.step;

    // ===============================================
    // REGISTRATION BACK NAVIGATION
    // ===============================================

    if (isRegistrationStep(currentStep)) {

      const result =
        registration.back();

      changeStep(

        result.cancelled

          ? CHATBOT_STEPS.ACCOUNT_CHECK

          : result.step
      );

      return result.cancelled

        ? createResult()

        : result;
    }

    // ===============================================
    // ADDITIONAL ORDER QUESTION BACK NAVIGATION
    // ===============================================

    if (
      currentStep === CHATBOT_STEPS.DELIVERY_NOTES &&

      current.additionalOrderField
    ) {

      const index =
        ADDITIONAL_ORDER_FIELDS.indexOf(
          current.additionalOrderField
        );

      if (index > 0) {

        updateCheckout({

          additionalOrderField:
            ADDITIONAL_ORDER_FIELDS[index - 1],

          error:
            "",
        });

      } else {

        changeStep(
          CHATBOT_STEPS.DELIVERY_NOTES
        );
      }

      return createResult();
    }

    // ===============================================
    // EXISTING CHECKOUT BACK NAVIGATION
    // ===============================================

    switch (currentStep) {

      case CHATBOT_STEPS.LOGIN_EMAIL:

        loginEmailRef.current =
          "";

        authRef.current =
          null;

        changeStep(
          CHATBOT_STEPS.ACCOUNT_CHECK
        );

        break;

      case CHATBOT_STEPS.LOGIN_PASSWORD:

        loginEmailRef.current =
          "";

        authRef.current =
          null;

        changeStep(
          CHATBOT_STEPS.LOGIN_EMAIL
        );

        break;

      case CHATBOT_STEPS.DELIVERY_PHONE:

        changeStep(
          CHATBOT_STEPS.DELIVERY_ADDRESS
        );

        break;

      case CHATBOT_STEPS.DELIVERY_LOCATION:

        changeStep(
          CHATBOT_STEPS.DELIVERY_PHONE
        );

        break;

      case CHATBOT_STEPS.DELIVERY_NOTES:

        changeStep(
          CHATBOT_STEPS.DELIVERY_LOCATION
        );

        break;

      case CHATBOT_STEPS.PAYMENT_METHOD:

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.DELIVERY_NOTES
        );

        break;

      case CHATBOT_STEPS.PAYMENT_DETAILS:

      case CHATBOT_STEPS.ORDER_REVIEW:

        resetPaymentSelection();

        changeStep(
          CHATBOT_STEPS.PAYMENT_METHOD
        );

        break;

      default:

        return rejectAnswer(
          "There is no previous question at this stage."
        );
    }

    return createResult();
  }

  // ===================================================
  // RESET CHECKOUT
  //
  // Only resets transactional checkout state.
  //
  // Conversation-level cart reset remains controlled
  // by ChatbotWidget.jsx and useChatbot.js.
  // ===================================================

  function resetCheckout() {

    if (
      busyRef.current ||

      checkoutRef.current.submissionUncertain
    ) {

      return false;
    }

    registration.cancel();

    clearPrivateState();

    replaceCheckout(
      createCheckoutState()
    );

    return true;
  }

  // ===================================================
  // CURRENT CHAT INPUT CONFIGURATION
  // ===================================================

  const currentDefinition =
    getCurrentDefinition(
      checkout
    );

  const isCheckoutActive =

    checkout.step !==
      CHATBOT_STEPS.GENERAL_CHAT;

  const sensitiveInput =
    isSensitiveStep(
      checkout.step
    );

  const passwordInput =

    currentDefinition.inputType ===
      CHATBOT_INPUT_TYPES.PASSWORD;

  const locationInput =

    currentDefinition.inputType ===
      CHATBOT_INPUT_TYPES.LOCATION;

  const paymentMethodInput =

    checkout.step ===
      CHATBOT_STEPS.PAYMENT_METHOD;

  const paymentDetailsInput =

    checkout.step ===
      CHATBOT_STEPS.PAYMENT_DETAILS;

  // ===================================================
  // NEW: CREDIT AMOUNT INPUT CONFIGURATION
  // ===================================================

  const creditAmountInput =

    paymentDetailsInput &&

    isCreditPaymentMethod(
      checkout.paymentMethod
    );

  // ===================================================
  // NEW: VERIFIED CREDIT SUMMARY
  //
  // Do not expose unverified private payment drafts.
  //
  // These values are supplied only after successful
  // quotation verification.
  // ===================================================

  const creditSummary =

    checkout.quote &&

    isCreditPaymentMethod(
      checkout.quote.paymentMethod
    )

      ? {

          creditCashAmount:
            checkout.quote.creditCashAmount,

          requestedCredit:
            checkout.quote.requestedCredit,

          totalAmount:
            checkout.quote.totalAmount,

          currency:
            checkout.quote.currency,
        }

      : null;

  // ===================================================
  // PUBLIC CHECKOUT CONTROLLER
  //
  // All existing public properties and actions
  // remain available for ChatbotWidget.jsx.
  //
  // New optional properties support Credit-specific
  // numerical inputs and verified payment summaries.
  //
  // Private authentication references and raw
  // payment information are not exposed.
  // ===================================================

  return {

    step:
      checkout.step,

    busy:

      busy ||

      registration.busy,

    isCheckoutActive,

    isRegistrationActive:
      isRegistrationStep(
        checkout.step
      ),

    sensitiveInput,

    passwordInput,

    locationInput,

    paymentMethodInput,

    paymentDetailsInput,

    // ===============================================
    // NEW: CREDIT INPUT PROPERTIES
    // ===============================================

    creditAmountInput,

    inputProps:
      currentDefinition.inputProps || null,

    inputField:
      currentDefinition.field || "",

    creditSummary,

    creditCashAmount:

      creditSummary?.creditCashAmount ??

      null,

    requestedCredit:

      creditSummary?.requestedCredit ??

      null,

    // ===============================================
    // EXISTING CONVERSATION CONFIGURATION
    // ===============================================

    question:
      getCurrentQuestion(),

    inputType:
      currentDefinition.inputType,

    placeholder:

      paymentMethodInput

        ? "Type your preferred payment method..."

        : currentDefinition.placeholder || "",

    choices:
      getCurrentChoices(),

    error:

      checkout.error ||

      (
        isRegistrationStep(
          checkout.step
        )

          ? registration.error

          : ""
      ),

    selection:
      checkout.selection,

    customer:
      checkout.customer,

    registrationSummary:
      registration.summary,

    delivery:
      checkout.delivery,

    paymentMethods:
      checkout.paymentMethods,

    paymentMethod:
      checkout.paymentMethod,

    quote:
      checkout.quote,

    order:
      checkout.order,

    submissionUncertain:
      checkout.submissionUncertain,

    orderPlaced:

      checkout.step ===
        CHATBOT_STEPS.ORDER_SUCCESS,

    // ===============================================
    // EXISTING CONVERSATION ACTIONS
    // ===============================================

    startCheckout,

    answer,

    back,

    cancelCheckout,

    resetCheckout,

    selectCurrentLocation,
  };
}

export { useChatbotCheckout };