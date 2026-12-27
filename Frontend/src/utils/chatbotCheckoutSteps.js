// =====================================================
// CHATBOT CONVERSATION STEPS
//
// Existing conversation step identifiers preserved.
//
// CREDIT payment uses the existing PAYMENT_DETAILS
// step instead of introducing a separate checkout state.
//
// This preserves compatibility with:
//
// useChatbotCheckout.js
// chatbotValidation.js
// chatbotCheckoutApi.js
// ChatbotWidget.jsx
// ChatbotInput.jsx
// =====================================================

export const CHATBOT_STEPS = Object.freeze({

  GENERAL_CHAT: "GENERAL_CHAT",

  REVIEW_SELECTION: "REVIEW_SELECTION",

  ACCOUNT_CHECK: "ACCOUNT_CHECK",

  LOGIN_EMAIL: "LOGIN_EMAIL",

  LOGIN_PASSWORD: "LOGIN_PASSWORD",

  REGISTER_FULL_NAME: "REGISTER_FULL_NAME",

  REGISTER_SHOP_NAME: "REGISTER_SHOP_NAME",

  REGISTER_EMAIL: "REGISTER_EMAIL",

  REGISTER_PHONE: "REGISTER_PHONE",

  REGISTER_ADDRESS: "REGISTER_ADDRESS",

  REGISTER_LOCATION: "REGISTER_LOCATION",

  REGISTER_PASSWORD: "REGISTER_PASSWORD",

  REGISTER_CONFIRM_PASSWORD: "REGISTER_CONFIRM_PASSWORD",

  REGISTER_REVIEW: "REGISTER_REVIEW",

  DELIVERY_ADDRESS: "DELIVERY_ADDRESS",

  DELIVERY_PHONE: "DELIVERY_PHONE",

  DELIVERY_LOCATION: "DELIVERY_LOCATION",

  DELIVERY_NOTES: "DELIVERY_NOTES",

  PAYMENT_METHOD: "PAYMENT_METHOD",

  PAYMENT_DETAILS: "PAYMENT_DETAILS",

  ORDER_REVIEW: "ORDER_REVIEW",

  ORDER_SUBMITTING: "ORDER_SUBMITTING",

  ORDER_SUCCESS: "ORDER_SUCCESS",
});

// =====================================================
// CONVERSATION INPUT TYPES
//
// Existing input type identifiers preserved.
//
// The CREDIT amount is entered through the existing
// PAYMENT_DETAILS control.
//
// Its numerical input configuration is provided
// separately through getPaymentDetailsDefinition().
//
// No new mandatory input type is introduced.
// =====================================================

export const CHATBOT_INPUT_TYPES = Object.freeze({

  TEXT: "text",

  EMAIL: "email",

  PHONE: "tel",

  PASSWORD: "password",

  LOCATION: "location",

  CHOICE: "choice",

  CONFIRMATION: "confirmation",

  PAYMENT_DETAILS: "payment-details",

  NONE: "none",
});

// =====================================================
// WHOLESALE MINIMUM
//
// Existing minimum quantity remains unchanged.
// =====================================================

export const WHOLESALE_MINIMUM_QUANTITY = 5;

// =====================================================
// NEW: CREDIT PAYMENT CONFIGURATION
//
// Existing PostgreSQL column:
//
// public.wholesale_orders.credit_cash_amount
//
// Data type:
//
// NUMERIC(12,2)
//
// Minimum amount:
//     0.00
//
// Maximum database-supported amount:
//     9,999,999,999.99
//
// Decimal precision:
//     Maximum two decimal places.
//
// The actual maximum cash amount for an order is
// determined by its verified final bill total.
//
// This configuration is only used for the input
// interface and does not approve customer credit.
// =====================================================

export const CREDIT_PAYMENT_CONFIG = Object.freeze({

  currency:
    "LKR",

  field:
    "creditCashAmount",

  minimumAmount:
    0,

  maximumAmount:
    9999999999.99,

  decimalPlaces:
    2,

  allowZero:
    true,
});

// =====================================================
// SUPPORTED PAYMENT METHODS
//
// Only the following four payment methods are supported:
//
// 1. Cash
// 2. Bank Transfer
// 3. Cheque
// 4. Credit
//
// Cash on Delivery and other unsupported payment
// methods are excluded.
//
// This configuration does not grant payment eligibility.
//
// The authenticated backend determines which payment
// methods are available to each wholesale customer.
// =====================================================

export const PAYMENT_METHODS = Object.freeze({

  CASH: "CASH",

  BANK_TRANSFER: "BANK_TRANSFER",

  CHEQUE: "CHEQUE",

  CREDIT: "CREDIT",
});

// =====================================================
// SUPPORTED PAYMENT METHOD LIST
//
// Shared by validation and checkout API functionality.
//
// Existing order preserved.
// =====================================================

export const SUPPORTED_PAYMENT_METHODS = Object.freeze([

  PAYMENT_METHODS.CASH,

  PAYMENT_METHODS.BANK_TRANSFER,

  PAYMENT_METHODS.CHEQUE,

  PAYMENT_METHODS.CREDIT,
]);

// =====================================================
// PAYMENT METHOD DISPLAY LABELS
// =====================================================

export const PAYMENT_METHOD_LABELS = Object.freeze({

  CASH: "Cash",

  BANK_TRANSFER: "Bank Transfer",

  CHEQUE: "Cheque",

  CREDIT: "Credit",
});

// =====================================================
// UPDATED: NORMALIZE PAYMENT METHOD
//
// Supports:
//
// cash          -> CASH
// Cash          -> CASH
// bank          -> BANK_TRANSFER
// BANK          -> BANK_TRANSFER
// Bank Transfer -> BANK_TRANSFER
// bank-transfer -> BANK_TRANSFER
// bank_transfer -> BANK_TRANSFER
// Cheque        -> CHEQUE
// credit        -> CREDIT
//
// The additional BANK alias supports the existing
// WholesaleOrderResponse database representation.
//
// Unsupported methods remain unsupported.
// =====================================================

export function normalizePaymentMethod(value) {

  if (typeof value !== "string") {

    return "";
  }

  const normalized =
    value

      .trim()

      .toUpperCase()

      .replace(/[\s-]+/g, "_");

  // ===============================================
  // EXISTING DATABASE BANK PAYMENT IDENTIFIER
  // ===============================================

  if (normalized === "BANK") {

    return PAYMENT_METHODS.BANK_TRANSFER;
  }

  return normalized;
}

// =====================================================
// CHECK SUPPORTED PAYMENT METHOD
//
// Reject unsupported methods, including:
//
// CASH_ON_DELIVERY
// CARD
// CREDIT_CARD
// DEBIT_CARD
// ONLINE_PAYMENT
//
// This function checks supported identifiers only.
//
// Backend eligibility must be checked separately.
// =====================================================

export function isSupportedPaymentMethod(value) {

  return SUPPORTED_PAYMENT_METHODS.includes(

    normalizePaymentMethod(value)
  );
}

// =====================================================
// NEW: CHECK CREDIT PAYMENT METHOD
//
// Shared helper for the checkout hook, payment
// controls and order summary components.
// =====================================================

export function isCreditPaymentMethod(value) {

  return (

    normalizePaymentMethod(value) ===

      PAYMENT_METHODS.CREDIT
  );
}

// =====================================================
// REGISTRATION STEPS
//
// Existing conversational registration preserved.
// =====================================================

export const REGISTRATION_STEPS = Object.freeze([

  {
    step:
      CHATBOT_STEPS.REGISTER_FULL_NAME,

    field:
      "fullName",

    question:
      "What is your full name?",

    placeholder:
      "Enter your full name",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_SHOP_NAME,

    field:
      "shopName",

    question:
      "What is the name of your shop or business?",

    placeholder:
      "Enter your business name",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_EMAIL,

    field:
      "email",

    question:
      "What is your email address?",

    placeholder:
      "Enter your email address",

    inputType:
      CHATBOT_INPUT_TYPES.EMAIL,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_PHONE,

    field:
      "phone",

    question:
      "What is your contact number?",

    placeholder:
      "Enter your contact number",

    inputType:
      CHATBOT_INPUT_TYPES.PHONE,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_ADDRESS,

    field:
      "address",

    question:
      "What is the complete address of your shop?",

    placeholder:
      "Enter your shop address",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_LOCATION,

    field:
      "location",

    question:
      "Please set the GPS location of your shop using the location button.",

    placeholder:
      "",

    inputType:
      CHATBOT_INPUT_TYPES.LOCATION,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_PASSWORD,

    field:
      "password",

    question:
      "Please create a password for your wholesale account.",

    placeholder:
      "Enter a secure password",

    inputType:
      CHATBOT_INPUT_TYPES.PASSWORD,

    sensitive:
      true,
  },

  {
    step:
      CHATBOT_STEPS.REGISTER_CONFIRM_PASSWORD,

    field:
      "confirmPassword",

    question:
      "Please enter your password again to confirm it.",

    placeholder:
      "Confirm your password",

    inputType:
      CHATBOT_INPUT_TYPES.PASSWORD,

    sensitive:
      true,
  },
]);

// =====================================================
// DELIVERY CONVERSATION STEPS
//
// Existing delivery functionality preserved.
//
// Delivery questions remain in their existing order.
// =====================================================

export const DELIVERY_STEPS = Object.freeze([

  {
    step:
      CHATBOT_STEPS.DELIVERY_ADDRESS,

    field:
      "address",

    question:
      "What address should we deliver your order to?",

    placeholder:
      "Enter delivery address",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  {
    step:
      CHATBOT_STEPS.DELIVERY_PHONE,

    field:
      "phone",

    question:
      "What contact number should our delivery team use?",

    placeholder:
      "Enter delivery contact number",

    inputType:
      CHATBOT_INPUT_TYPES.PHONE,
  },

  {
    step:
      CHATBOT_STEPS.DELIVERY_LOCATION,

    field:
      "location",

    question:
      "Please confirm or set your delivery GPS location.",

    placeholder:
      "",

    inputType:
      CHATBOT_INPUT_TYPES.LOCATION,
  },

  {
    step:
      CHATBOT_STEPS.DELIVERY_NOTES,

    field:
      "notes",

    question:
      "Do you have any special delivery instructions? Type Skip if none.",

    placeholder:
      "Enter delivery instructions",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },
]);

// =====================================================
// NEW: CREDIT PAYMENT DETAILS DEFINITION
//
// Used only when CREDIT has been selected from
// the authenticated backend payment methods.
//
// Existing conversation step:
//
// PAYMENT_DETAILS
//
// Existing conversation input type:
//
// payment-details
//
// Actual input control:
//
// number
//
// Expected submitted value:
//
// {
//   creditCashAmount: 3000
// }
//
// The input can also submit a numeric string,
// which chatbotValidation.js converts into the
// required payment details object.
//
// Selecting Credit does not confirm that a payment
// has been made.
//
// The amount is an intended partial cash payment.
// =====================================================

export const CREDIT_PAYMENT_DETAILS = Object.freeze({

  step:
    CHATBOT_STEPS.PAYMENT_DETAILS,

  field:
    CREDIT_PAYMENT_CONFIG.field,

  paymentMethod:
    PAYMENT_METHODS.CREDIT,

  question:

    "How much of your order total do you " +

    "intend to pay in cash?\n\n" +

    "Please enter the amount in LKR. " +

    "Enter 0 if you wish to request credit " +

    "for the entire bill.\n\n" +

    "The remaining credit amount will be " +

    "calculated from the verified order total.",

  placeholder:
    "Enter cash amount in LKR",

  inputType:
    CHATBOT_INPUT_TYPES.PAYMENT_DETAILS,

  // ===============================================
  // NUMERICAL CONTROL CONFIGURATION
  //
  // The payment details React component can pass
  // these attributes to its numerical input.
  //
  // The existing chatbot input type remains
  // PAYMENT_DETAILS for compatibility.
  // ===============================================

  inputProps: Object.freeze({

    type:
      "number",

    inputMode:
      "decimal",

    min:
      CREDIT_PAYMENT_CONFIG.minimumAmount,

    max:
      CREDIT_PAYMENT_CONFIG.maximumAmount,

    step:
      "0.01",

    autoComplete:
      "off",

    required:
      true,
  }),

  currency:
    CREDIT_PAYMENT_CONFIG.currency,

  decimalPlaces:
    CREDIT_PAYMENT_CONFIG.decimalPlaces,

  allowZero:
    true,

  requiresDetails:
    true,

  // ===============================================
  // CUSTOMER INPUT GUIDANCE
  // ===============================================

  helpText:

    "Enter the amount you intend to pay in cash. " +

    "The remaining bill amount will be requested as credit.",

  // ===============================================
  // PRIVATE PAYMENT INFORMATION
  //
  // Do not send the payment details into the
  // general chatbot conversation or AI history.
  // ===============================================

  sensitive:
    true,
});

// =====================================================
// OTHER CONVERSATION STEPS
// =====================================================

const OTHER_STEPS = {

  [CHATBOT_STEPS.GENERAL_CHAT]: {

    question:
      "",

    placeholder:
      "Ask about products or orders...",

    inputType:
      CHATBOT_INPUT_TYPES.TEXT,
  },

  // ===================================================
  // REVIEW SELECTED PRODUCTS
  // ===================================================

  [CHATBOT_STEPS.REVIEW_SELECTION]: {

    question:
      "Please review the latest product prices and confirm your selection.",

    inputType:
      CHATBOT_INPUT_TYPES.CONFIRMATION,

    choices: [

      {
        label:
          "Confirm Selection",

        value:
          "confirm",
      },

      {
        label:
          "Cancel",

        value:
          "cancel",
      },
    ],
  },

  // ===================================================
  // WHOLESALE CUSTOMER ACCOUNT CHECK
  // ===================================================

  [CHATBOT_STEPS.ACCOUNT_CHECK]: {

    question:
      "Do you already have a registered wholesale customer account?",

    inputType:
      CHATBOT_INPUT_TYPES.CHOICE,

    choices: [

      {
        label:
          "Yes, Sign In",

        value:
          "login",
      },

      {
        label:
          "No, Register",

        value:
          "register",
      },
    ],
  },

  // ===================================================
  // EXISTING CUSTOMER LOGIN
  // ===================================================

  [CHATBOT_STEPS.LOGIN_EMAIL]: {

    field:
      "email",

    question:
      "Please enter your registered email address.",

    placeholder:
      "Enter registered email",

    inputType:
      CHATBOT_INPUT_TYPES.EMAIL,
  },

  [CHATBOT_STEPS.LOGIN_PASSWORD]: {

    field:
      "password",

    question:
      "Please enter your account password.",

    placeholder:
      "Enter password securely",

    inputType:
      CHATBOT_INPUT_TYPES.PASSWORD,

    sensitive:
      true,
  },

  // ===================================================
  // REGISTRATION REVIEW
  // ===================================================

  [CHATBOT_STEPS.REGISTER_REVIEW]: {

    question:
      "Please review your registration details. Shall I create your wholesale account?",

    inputType:
      CHATBOT_INPUT_TYPES.CONFIRMATION,

    choices: [

      {
        label:
          "Confirm Registration",

        value:
          "confirm",
      },

      {
        label:
          "Start Registration Again",

        value:
          "restart",
      },

      {
        label:
          "Cancel",

        value:
          "cancel",
      },
    ],
  },

  // ===================================================
  // PAYMENT METHOD SELECTION
  //
  // The following four methods are supported:
  //
  // CASH
  // BANK_TRANSFER
  // CHEQUE
  // CREDIT
  //
  // Actual choices are dynamically supplied by
  // useChatbotCheckout.js using verified payment
  // methods from the authenticated backend.
  //
  // No static choices are included here.
  //
  // A payment method must not be displayed as
  // available only because it is supported.
  //
  // CREDIT is displayed only when returned by
  // the authenticated customer-context endpoint.
  // ===================================================

  [CHATBOT_STEPS.PAYMENT_METHOD]: {

    question:
      "How would you like to pay for your order?",

    placeholder:
      "Choose an available payment method",

    inputType:
      CHATBOT_INPUT_TYPES.CHOICE,
  },

  // ===================================================
  // UPDATED: PAYMENT DETAILS
  //
  // Existing general payment details configuration
  // is preserved.
  //
  // CREDIT:
  //
  // getPaymentDetailsDefinition("CREDIT")
  //
  // returns CREDIT_PAYMENT_DETAILS.
  //
  // Other payment methods:
  //
  // Existing backend-provided prompts and secure
  // payment preparation adapters remain supported.
  //
  // No payment documents are required for ordinary
  // Cash, Bank Transfer and Cheque checkout unless
  // the authenticated backend explicitly requires
  // additional details.
  //
  // Never collect:
  //
  // - Banking passwords.
  // - Bank account PINs.
  // - Card security codes.
  // - One-time passwords.
  // ===================================================

  [CHATBOT_STEPS.PAYMENT_DETAILS]: {

    question:
      "Please provide the required payment information.",

    inputType:
      CHATBOT_INPUT_TYPES.PAYMENT_DETAILS,

    sensitive:
      true,
  },

  // ===================================================
  // FINAL ORDER REVIEW
  //
  // The backend quotation includes:
  //
  // - Products.
  // - Quantities.
  // - Wholesale prices.
  // - Product subtotal.
  // - Delivery charge.
  // - Tax.
  // - Final total.
  // - Selected payment method.
  //
  // When CREDIT is selected:
  //
  // - Planned cash payment.
  // - Requested credit amount.
  //
  // Existing confirmation choices preserved.
  //
  // Order creation requires explicit confirmation.
  // ===================================================

  [CHATBOT_STEPS.ORDER_REVIEW]: {

    question:
      "Please review your order, delivery details and final amount. Shall I place your order?",

    inputType:
      CHATBOT_INPUT_TYPES.CONFIRMATION,

    choices: [

      {
        label:
          "Confirm & Place Order",

        value:
          "confirm",
      },

      {
        label:
          "Change Payment Method",

        value:
          "payment",
      },

      {
        label:
          "Change Delivery Details",

        value:
          "delivery",
      },

      {
        label:
          "Cancel",

        value:
          "cancel",
      },
    ],
  },

  // ===================================================
  // ORDER SUBMISSION
  //
  // Disable new input while the actual order
  // submission is processing.
  // ===================================================

  [CHATBOT_STEPS.ORDER_SUBMITTING]: {

    question:
      "Your order is being submitted. Please wait.",

    inputType:
      CHATBOT_INPUT_TYPES.NONE,
  },

  // ===================================================
  // SUCCESSFUL ORDER
  //
  // Order placement does not automatically confirm
  // payment or completed delivery.
  // ===================================================

  [CHATBOT_STEPS.ORDER_SUCCESS]: {

    question:
      "Your order has been successfully placed.",

    inputType:
      CHATBOT_INPUT_TYPES.NONE,
  },

};

// =====================================================
// NEW: GET PAYMENT DETAILS DEFINITION
//
// Returns the appropriate payment input configuration
// for the selected payment method.
//
// Example:
//
// const definition =
//   getPaymentDetailsDefinition("CREDIT");
//
// Returned configuration:
//
// {
//   field: "creditCashAmount",
//   inputType: "payment-details",
//   inputProps: {
//     type: "number",
//     inputMode: "decimal",
//     min: 0,
//     max: 9999999999.99,
//     step: "0.01"
//   },
//   sensitive: true,
//   ...
// }
//
// Optional backend-provided detailsPrompt is supported.
//
// This helper does not grant payment eligibility.
// =====================================================

export function getPaymentDetailsDefinition(
  paymentMethod,

  {
    detailsPrompt = "",
  } = {}
) {

  const code =
    normalizePaymentMethod(
      paymentMethod
    );

  const backendPrompt =

    typeof detailsPrompt === "string"

      ? detailsPrompt.trim()

      : "";

  // ===============================================
  // CREDIT PAYMENT
  //
  // The amount is entered in LKR.
  //
  // The backend quotation determines the actual
  // remaining credit amount.
  // ===============================================

  if (code === PAYMENT_METHODS.CREDIT) {

    return {

      ...CREDIT_PAYMENT_DETAILS,

      inputProps: {

        ...CREDIT_PAYMENT_DETAILS.inputProps,
      },

      question:

        backendPrompt ||

        CREDIT_PAYMENT_DETAILS.question,
    };
  }

  // ===============================================
  // EXISTING GENERAL PAYMENT DETAILS
  //
  // Preserve existing secure payment details
  // handling for other payment methods.
  // ===============================================

  const definition =
    OTHER_STEPS[
      CHATBOT_STEPS.PAYMENT_DETAILS
    ];

  return {

    ...definition,

    question:

      backendPrompt ||

      definition.question,
  };
}

// =====================================================
// UPDATED: GET STEP DEFINITION
//
// Existing usage preserved:
//
// getStepDefinition(step)
//
// NEW OPTIONAL USAGE:
//
// getStepDefinition(
//   CHATBOT_STEPS.PAYMENT_DETAILS,
//   {
//     paymentMethod: "CREDIT"
//   }
// )
//
// Also supports an authenticated backend prompt:
//
// getStepDefinition(
//   CHATBOT_STEPS.PAYMENT_DETAILS,
//   {
//     paymentMethod: "CREDIT",
//     detailsPrompt: method.detailsPrompt
//   }
// )
//
// Existing registration, delivery and other
// definitions remain unchanged.
// =====================================================

export function getStepDefinition(
  step,

  options = {}
) {

  // ===============================================
  // NEW: PAYMENT-SPECIFIC STEP CONFIGURATION
  //
  // Preserve the original generic definition
  // when no options are supplied.
  // ===============================================

  if (
    step === CHATBOT_STEPS.PAYMENT_DETAILS &&
    options &&
    (
      options.paymentMethod ||

      options.detailsPrompt
    )
  ) {

    return getPaymentDetailsDefinition(

      options.paymentMethod,

      {
        detailsPrompt:
          options.detailsPrompt,
      }
    );
  }

  // ===============================================
  // EXISTING STEP LOOKUP
  // ===============================================

  return (

    REGISTRATION_STEPS.find(

      (item) =>
        item.step === step
    ) ||

    DELIVERY_STEPS.find(

      (item) =>
        item.step === step
    ) ||

    OTHER_STEPS[step] ||

    OTHER_STEPS[
      CHATBOT_STEPS.GENERAL_CHAT
    ]
  );
}

// =====================================================
// STEP HELPERS
// =====================================================

export function isRegistrationStep(step) {

  return (

    step ===
      CHATBOT_STEPS.REGISTER_REVIEW ||

    REGISTRATION_STEPS.some(

      (item) =>
        item.step === step
    )
  );
}

export function isDeliveryStep(step) {

  return DELIVERY_STEPS.some(

    (item) =>
      item.step === step
  );
}

// =====================================================
// NEW: PAYMENT DETAILS STEP CHECK
//
// Useful for configuring payment-specific controls
// without changing existing conversation steps.
// =====================================================

export function isPaymentDetailsStep(step) {

  return (

    step ===
      CHATBOT_STEPS.PAYMENT_DETAILS
  );
}

// =====================================================
// SENSITIVE INPUT CHECK
//
// Existing passwords and payment details remain
// marked as sensitive.
//
// Credit cash amount must not be included in
// general AI conversation history.
// =====================================================

export function isSensitiveStep(step) {

  return Boolean(

    getStepDefinition(
      step
    ).sensitive
  );
}

// =====================================================
// NEXT REGISTRATION STEP
//
// Existing registration order preserved.
// =====================================================

export function getNextRegistrationStep(step) {

  const index =
    REGISTRATION_STEPS.findIndex(

      (item) =>
        item.step === step
    );

  if (index < 0) {

    return null;
  }

  return (

    REGISTRATION_STEPS[index + 1]?.step ||

    CHATBOT_STEPS.REGISTER_REVIEW
  );
}

// =====================================================
// NEXT DELIVERY STEP
//
// Existing delivery step order preserved.
// =====================================================

export function getNextDeliveryStep(step) {

  const index =
    DELIVERY_STEPS.findIndex(

      (item) =>
        item.step === step
    );

  if (index < 0) {

    return null;
  }

  return (

    DELIVERY_STEPS[index + 1]?.step ||

    CHATBOT_STEPS.PAYMENT_METHOD
  );
}

// =====================================================
// NEW: CHECK REQUIRED PAYMENT DETAILS
//
// CREDIT requires a planned cash amount.
//
// Other payment methods require additional details
// only when explicitly indicated by the authenticated
// backend method configuration.
//
// Example:
//
// requiresPaymentDetails({
//   code: "CREDIT",
//   requiresDetails: true
// });
//
// This helper determines conversational navigation.
//
// It does not grant payment eligibility.
// =====================================================

export function requiresPaymentDetails(method) {

  const rawCode =

    typeof method === "string"

      ? method

      : method?.code;

  const code =
    normalizePaymentMethod(
      rawCode
    );

  if (
    !isSupportedPaymentMethod(
      code
    )
  ) {

    return false;
  }

  if (code === PAYMENT_METHODS.CREDIT) {

    return true;
  }

  return (

    method?.requiresDetails === true
  );
}

// =====================================================
// GET PAYMENT METHOD LABEL
//
// Only supported payment methods receive an approved
// display label.
// =====================================================

export function getPaymentMethodLabel(method) {

  const code =
    normalizePaymentMethod(
      method
    );

  if (!isSupportedPaymentMethod(code)) {

    return "Unsupported payment method";
  }

  return PAYMENT_METHOD_LABELS[code];
}

// =====================================================
// INITIAL REGISTRATION DRAFT
//
// Existing registration fields preserved.
// =====================================================

export function createRegistrationDraft() {

  return {

    fullName:
      "",

    shopName:
      "",

    email:
      "",

    phone:
      "",

    address:
      "",

    location:
      null,

    password:
      "",

    confirmPassword:
      "",
  };
}

// =====================================================
// INITIAL DELIVERY DRAFT
//
// Existing delivery fields preserved.
// =====================================================

export function createDeliveryDraft() {

  return {

    address:
      "",

    phone:
      "",

    location:
      null,

    notes:
      "",
  };
}