import {
  CHATBOT_STEPS,
  WHOLESALE_MINIMUM_QUANTITY,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
} from "./chatbotCheckoutSteps";

import {
  MAX_CART_ITEMS,
  MAX_ORDER_ITEM_QUANTITY,
  isValidCartQuantity,
} from "./chatbotCartUtils";

// =====================================================
// MONETARY CONFIGURATION
//
// Existing PostgreSQL monetary data type:
//
// NUMERIC(12,2)
//
// Maximum supported amount:
//
// LKR 9,999,999,999.99
//
// Integer cents are used for credit payment
// validation and quotation balance verification.
// =====================================================

const MAX_MONEY_CENTS = 999999999999;

// =====================================================
// VALIDATION RESPONSE HELPERS
// =====================================================

function success(value) {
  return {
    valid: true,
    value,
    error: "",
  };
}

function failure(error) {
  return {
    valid: false,
    value: null,
    error,
  };
}

export function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

// =====================================================
// GENERAL OBJECT VALIDATION
// =====================================================

function isRecord(value) {
  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value)
  );
}

// =====================================================
// NAME VALIDATION
// =====================================================

export function validateFullName(value) {
  const name =
    cleanText(value);

  if (name.length < 2) {
    return failure(
      "Please enter your full name."
    );
  }

  if (name.length > 150) {
    return failure(
      "Your name is too long."
    );
  }

  if (!/\p{L}/u.test(name)) {
    return failure(
      "Please enter a valid name."
    );
  }

  return success(name);
}

// =====================================================
// BUSINESS NAME VALIDATION
// =====================================================

export function validateShopName(value) {
  const name =
    cleanText(value);

  if (
    name.length < 2 ||
    name.length > 200
  ) {
    return failure(
      "Please enter a business name between 2 and 200 characters."
    );
  }

  return success(name);
}

// =====================================================
// EMAIL VALIDATION
// =====================================================

export function validateEmail(value) {
  const email =
    cleanText(value).toLowerCase();

  if (
    email.length > 254 ||

    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return failure(
      "Please enter a valid email address."
    );
  }

  return success(email);
}

// =====================================================
// SRI LANKAN CONTACT NUMBER VALIDATION
//
// Supports:
//
// 0771234567
// +94771234567
// 94771234567
// =====================================================

export function validatePhone(value) {
  let phone =
    cleanText(value).replace(
      /[\s()-]/g,
      ""
    );

  if (/^\+94\d{9}$/.test(phone)) {
    phone =
      `0${phone.slice(3)}`;

  } else if (/^94\d{9}$/.test(phone)) {
    phone =
      `0${phone.slice(2)}`;
  }

  if (!/^0[1-9]\d{8}$/.test(phone)) {
    return failure(
      "Please enter a valid 10-digit Sri Lankan contact number."
    );
  }

  return success(phone);
}

// =====================================================
// ADDRESS VALIDATION
// =====================================================

export function validateAddress(value) {
  const address =
    cleanText(value);

  if (address.length < 5) {
    return failure(
      "Please provide a more complete address."
    );
  }

  if (address.length > 500) {
    return failure(
      "The address cannot exceed 500 characters."
    );
  }

  return success(address);
}

// =====================================================
// GPS LOCATION VALIDATION
// =====================================================

function validCoordinate(value) {
  return (
    (
      typeof value === "number" ||

      typeof value === "string"
    ) &&

    String(value).trim() !== "" &&

    Number.isFinite(
      Number(value)
    )
  );
}

export function validateLocation(value) {
  if (
    !value ||

    typeof value !== "object" ||

    Array.isArray(value)
  ) {
    return failure(
      "Please select your location using the GPS button."
    );
  }

  const rawLatitude =
    value.latitude ??
    value.lat;

  const rawLongitude =
    value.longitude ??
    value.lng ??
    value.lon;

  if (
    !validCoordinate(rawLatitude) ||

    !validCoordinate(rawLongitude)
  ) {
    return failure(
      "Invalid GPS coordinates."
    );
  }

  const latitude =
    Number(rawLatitude);

  const longitude =
    Number(rawLongitude);

  if (
    latitude < -90 ||

    latitude > 90 ||

    longitude < -180 ||

    longitude > 180
  ) {
    return failure(
      "Invalid GPS coordinates."
    );
  }

  return success({
    latitude,

    longitude,
  });
}

// =====================================================
// PASSWORD VALIDATION
//
// Existing password policy preserved.
//
// Do not trim or otherwise modify customer passwords.
// =====================================================

export function validatePassword(
  value,

  minimumLength = 8
) {
  if (
    typeof value !== "string"
  ) {
    return failure(
      "Please enter a password."
    );
  }

  if (
    value.length < minimumLength
  ) {
    return failure(
      `Your password must contain at least ${minimumLength} characters.`
    );
  }

  if (value.length > 128) {
    return failure(
      "Your password is too long."
    );
  }

  return success(value);
}

// =====================================================
// LOGIN PASSWORD VALIDATION
// =====================================================

export function validateLoginPassword(value) {
  if (
    typeof value !== "string" ||

    value.length === 0
  ) {
    return failure(
      "Please enter your password."
    );
  }

  return success(value);
}

// =====================================================
// CONFIRM PASSWORD VALIDATION
// =====================================================

export function validateConfirmPassword(
  password,

  confirmPassword
) {
  if (
    typeof confirmPassword !== "string" ||

    !confirmPassword
  ) {
    return failure(
      "Please confirm your password."
    );
  }

  if (password !== confirmPassword) {
    return failure(
      "The passwords do not match. Please try again."
    );
  }

  return success(confirmPassword);
}

// =====================================================
// DELIVERY NOTES
// =====================================================

export function validateDeliveryNotes(value) {
  const notes =
    cleanText(value);

  if (
    [
      "skip",

      "none",

      "no",
    ].includes(
      notes.toLowerCase()
    )
  ) {
    return success("");
  }

  if (notes.length > 500) {
    return failure(
      "Delivery instructions cannot exceed 500 characters."
    );
  }

  return success(notes);
}

// =====================================================
// PAYMENT METHOD VALIDATION
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Backend eligibility is checked when the available
// payment method list is supplied.
// =====================================================

export function validatePaymentMethod(
  value,

  availableMethods = undefined
) {
  const code =
    normalizePaymentMethod(value);

  if (!code) {
    return failure(
      "Please select a payment method."
    );
  }

  if (
    !isSupportedPaymentMethod(code)
  ) {
    return failure(
      "Please select a supported payment method: Cash, Bank Transfer, Cheque or Credit."
    );
  }

  // ===============================================
  // OPTIONAL BACKEND ELIGIBILITY VALIDATION
  // ===============================================

  if (
    availableMethods !== undefined
  ) {
    if (
      !Array.isArray(availableMethods)
    ) {
      return failure(
        "Available payment methods could not be verified."
      );
    }

    const availableMethod =
      availableMethods.some((method) => {

        if (!method) {
          return false;
        }

        if (
          method.available === false ||

          method.eligible === false ||

          method.disabled === true
        ) {
          return false;
        }

        const methodCode =
          normalizePaymentMethod(

            typeof method === "string"

              ? method

              : method.code
          );

        return (
          isSupportedPaymentMethod(
            methodCode
          ) &&

          methodCode === code
        );
      });

    if (!availableMethod) {

      return failure(
        "The selected payment method is not available for your wholesale account."
      );
    }
  }

  return success(code);
}

// =====================================================
// VALIDATE ELIGIBLE PAYMENT METHOD
// =====================================================

export function validateEligiblePaymentMethod(
  value,

  availableMethods
) {
  if (
    !Array.isArray(availableMethods)
  ) {
    return failure(
      "Available payment methods could not be verified."
    );
  }

  return validatePaymentMethod(

    value,

    availableMethods
  );
}

// =====================================================
// NEW: STRICT CREDIT MONETARY CONVERSION
//
// Converts a valid monetary amount into integer cents.
//
// Accepted:
//
// 0
// 100
// 3000
// 3000.50
// "3000.50"
//
// Rejected:
//
// - Negative values.
// - Empty values.
// - Boolean values.
// - Objects.
// - NaN.
// - Infinity.
// - Scientific notation strings.
// - More than two decimal places.
// - Amounts outside NUMERIC(12,2).
//
// Unlike the existing generic moneyToCents helper,
// this helper performs strict decimal input validation
// without silently rounding credit payment amounts.
// =====================================================

function creditMoneyToCents(value) {

  if (
    typeof value !== "number" &&

    typeof value !== "string"
  ) {

    return null;
  }

  if (
    typeof value === "number" &&

    !Number.isFinite(value)
  ) {

    return null;
  }

  const text =
    String(value).trim();

  // Require a valid non-negative decimal amount.

  if (
    !/^\d+(?:\.\d{1,2})?$/.test(text)
  ) {

    return null;
  }

  const [
    wholePart,

    decimalPart = "",

  ] = text.split(".");

  const wholeAmount =
    Number(wholePart);

  if (
    !Number.isSafeInteger(wholeAmount) ||

    wholeAmount < 0 ||

    wholeAmount > 9999999999
  ) {

    return null;
  }

  const decimalAmount =
    Number(

      decimalPart.padEnd(
        2,

        "0"
      )
    );

  const cents =

    wholeAmount * 100 +

    decimalAmount;

  if (
    !Number.isSafeInteger(cents) ||

    cents < 0 ||

    cents > MAX_MONEY_CENTS
  ) {

    return null;
  }

  return cents;
}

// =====================================================
// NEW: VALIDATE CREDIT CASH AMOUNT
//
// The customer enters how much they intend to pay
// in cash when selecting Credit.
//
// Example:
//
// Verified order total: 8370.00
// Planned cash:         3000.00
// Requested credit:     5370.00
//
// Zero is permitted for full-credit orders.
//
// The verified total is optional because the
// customer may enter the credit cash amount before
// the final backend quotation is generated.
//
// If a verified total is supplied, the cash amount
// must not exceed that total.
//
// This only validates an intended cash amount.
//
// It does not confirm collection of a payment.
// =====================================================

export function validateCreditCashAmount(
  value,

  verifiedTotal = undefined
) {

  if (
    value === null ||

    value === undefined ||

    (
      typeof value === "string" &&

      !value.trim()
    )
  ) {

    return failure(

      "Please enter the amount you intend to pay in cash. " +

      "Enter 0 if you wish to request credit for the entire bill."
    );
  }

  const cashCents =
    creditMoneyToCents(
      value
    );

  if (cashCents === null) {

    return failure(

      "Please enter a valid non-negative cash amount in LKR, " +

      "using no more than two decimal places."
    );
  }

  // ===============================================
  // OPTIONAL VERIFIED ORDER TOTAL VALIDATION
  //
  // Do not invent a final order total if the backend
  // has not supplied one.
  // ===============================================

  if (verifiedTotal !== undefined) {

    const totalCents =
      creditMoneyToCents(
        verifiedTotal
      );

    if (
      totalCents === null ||

      totalCents <= 0
    ) {

      return failure(
        "The final order total could not be verified."
      );
    }

    if (cashCents > totalCents) {

      return failure(

        "The planned cash amount cannot exceed your total bill of " +

        formatChatbotMoney(
          verifiedTotal
        ) +

        "."
      );
    }
  }

  return success(
    cashCents / 100
  );
}

// =====================================================
// NEW: VALIDATE CREDIT PAYMENT DETAILS
//
// Accepts either:
//
// 3000
//
// "3000"
//
// {
//   creditCashAmount: 3000
// }
//
// Returns:
//
// {
//   valid: true,
//   value: {
//     creditCashAmount: 3000
//   },
//   error: ""
// }
//
// Compatible with:
//
// chatbotCheckoutApi.js
// useChatbotCheckout.js
// WholesaleCheckoutQuoteRequest.java
// =====================================================

export function validateCreditPaymentDetails(
  value,

  verifiedTotal = undefined
) {

  const rawAmount =

    isRecord(value)

      ? value.creditCashAmount

      : value;

  const validation =
    validateCreditCashAmount(

      rawAmount,

      verifiedTotal
    );

  if (!validation.valid) {

    return validation;
  }

  return success({

    creditCashAmount:
      validation.value,
  });
}

// =====================================================
// NEW: VALIDATE PAYMENT DETAILS
//
// Credit uses the built-in cash amount validator.
//
// Other payment methods remain controlled by their
// existing payment preparation adapters.
//
// CASH, BANK_TRANSFER and CHEQUE do not require
// additional details in the current default backend
// checkout workflow.
// =====================================================

export function validatePaymentDetails(
  method,

  value,

  verifiedTotal = undefined
) {

  const validation =
    validatePaymentMethod(
      method
    );

  if (!validation.valid) {

    return validation;
  }

  if (validation.value === "CREDIT") {

    return validateCreditPaymentDetails(

      value,

      verifiedTotal
    );
  }

  return failure(

    "Additional payment details for this method " +

    "must be handled by the configured payment service."
  );
}

// =====================================================
// NEW: CALCULATE CREDIT PAYMENT BREAKDOWN
//
// Presentation and validation helper.
//
// The final backend quotation remains authoritative.
//
// Do not use this local calculation to create
// or confirm an actual order.
//
// Example:
//
// calculateCreditBreakdown(8370, 3000)
//
// Returns:
//
// {
//   totalAmount: 8370,
//   creditCashAmount: 3000,
//   requestedCredit: 5370
// }
//
// Actual payment received is not calculated here.
// =====================================================

export function calculateCreditBreakdown(
  verifiedTotal,

  creditCashAmount
) {

  const totalCents =
    creditMoneyToCents(
      verifiedTotal
    );

  if (
    totalCents === null ||

    totalCents <= 0
  ) {

    return failure(
      "The order total could not be verified."
    );
  }

  const cashValidation =
    validateCreditCashAmount(

      creditCashAmount,

      verifiedTotal
    );

  if (!cashValidation.valid) {

    return cashValidation;
  }

  const cashCents =
    creditMoneyToCents(
      cashValidation.value
    );

  const requestedCreditCents =

    totalCents -

    cashCents;

  if (
    !Number.isSafeInteger(
      requestedCreditCents
    ) ||

    requestedCreditCents < 0
  ) {

    return failure(
      "The remaining credit amount could not be calculated."
    );
  }

  return success({

    totalAmount:
      totalCents / 100,

    creditCashAmount:
      cashCents / 100,

    requestedCredit:
      requestedCreditCents / 100,
  });
}

// =====================================================
// UPDATED: VALIDATE CONVERSATIONAL ANSWER
//
// Existing registration, login, delivery and payment
// validation preserved.
//
// NEW:
//
// PAYMENT_DETAILS supports the intended cash amount
// when CREDIT is the selected payment method.
//
// Example:
//
// validateStepAnswer(
//   CHATBOT_STEPS.PAYMENT_DETAILS,
//   "3000",
//   {},
//   {
//     paymentMethod: "CREDIT"
//   }
// );
//
// An optional verifiedTotal may be supplied only if
// the backend has already verified that final total.
// =====================================================

export function validateStepAnswer(
  step,

  value,

  draft = {},

  options = {}
) {
  switch (step) {

    case CHATBOT_STEPS.REGISTER_FULL_NAME:

      return validateFullName(value);

    case CHATBOT_STEPS.REGISTER_SHOP_NAME:

      return validateShopName(value);

    case CHATBOT_STEPS.REGISTER_EMAIL:

    case CHATBOT_STEPS.LOGIN_EMAIL:

      return validateEmail(value);

    case CHATBOT_STEPS.REGISTER_PHONE:

    case CHATBOT_STEPS.DELIVERY_PHONE:

      return validatePhone(value);

    case CHATBOT_STEPS.REGISTER_ADDRESS:

    case CHATBOT_STEPS.DELIVERY_ADDRESS:

      return validateAddress(value);

    case CHATBOT_STEPS.REGISTER_LOCATION:

    case CHATBOT_STEPS.DELIVERY_LOCATION:

      return validateLocation(value);

    case CHATBOT_STEPS.REGISTER_PASSWORD:

      return validatePassword(

        value,

        options.minimumPasswordLength ?? 8
      );

    case CHATBOT_STEPS.REGISTER_CONFIRM_PASSWORD:

      return validateConfirmPassword(

        draft.password,

        value
      );

    case CHATBOT_STEPS.LOGIN_PASSWORD:

      return validateLoginPassword(value);

    case CHATBOT_STEPS.DELIVERY_NOTES:

      return validateDeliveryNotes(value);

    case CHATBOT_STEPS.PAYMENT_METHOD:

      return validatePaymentMethod(

        value,

        options.availablePaymentMethods
      );

    // =============================================
    // NEW: CREDIT PAYMENT DETAILS STEP
    //
    // Accept typed numerical input or an existing
    // structured payment details object.
    // =============================================

    case CHATBOT_STEPS.PAYMENT_DETAILS: {

      const paymentMethod =
        normalizePaymentMethod(

          options.paymentMethod ??

          options.selectedPaymentMethod ??

          draft.paymentMethod
        );

      if (paymentMethod === "CREDIT") {

        return validateCreditPaymentDetails(

          value,

          options.verifiedTotal
        );
      }

      return failure(

        "Additional payment details must be handled " +

        "using the configured payment control."
      );
    }

    default:

      return failure(
        "This answer is not valid for the current step."
      );
  }
}

// =====================================================
// NORMALIZE PRODUCT IDENTIFIER
//
// Preserve existing case-insensitive product comparison.
// =====================================================

export function normalizeProductId(value) {

  if (
    typeof value !== "string" &&

    typeof value !== "number"
  ) {

    return "";
  }

  if (
    typeof value === "number" &&

    !Number.isFinite(value)
  ) {

    return "";
  }

  return cleanText(

    String(value)

  ).toLowerCase();
}

// =====================================================
// NORMALIZE PRODUCT FLAVOUR
//
// Existing yoghurt flavour aliases preserved.
//
// Vanilla and Chocolate remain distinct selections.
// =====================================================

export function normalizeFlavour(
  productId,

  flavour
) {

  if (
    typeof flavour !== "string"
  ) {

    return "";
  }

  const value =
    cleanText(flavour)

      .toLowerCase()

      .replace(/\s+/g, " ");

  if (
    normalizeProductId(productId) ===
      "yoghurt-drink" &&

    [
      "plain",

      "original",

      "yoghurt",
    ].includes(value)
  ) {

    return "yoghurt";
  }

  return value;
}

// =====================================================
// PRODUCT / FLAVOUR SELECTION KEY
//
// Product identity includes both product ID and flavour.
//
// Example:
//
// 2l-tub / Vanilla
// 2l-tub / Chocolate
//
// These must remain separate order entries.
// =====================================================

export function createSelectionKey(
  productId,

  flavour
) {

  return JSON.stringify([

    normalizeProductId(
      productId
    ),

    normalizeFlavour(

      productId,

      flavour
    ),
  ]);
}

// =====================================================
// VALIDATE INDIVIDUAL ORDER SELECTION ITEM
//
// Does not trust prices supplied by the browser.
//
// Returns only product identity and quantity.
// =====================================================

export function validateSelectionItem(item) {

  if (
    !item ||

    typeof item !== "object" ||

    Array.isArray(item)
  ) {

    return failure(
      "Invalid selected product."
    );
  }

  const normalizedId =
    normalizeProductId(
      item.productId
    );

  const rawFlavour =
    item.selectedFlavour ||
    item.flavour;

  const normalizedFlavour =
    normalizeFlavour(

      item.productId,

      rawFlavour
    );

  if (
    !normalizedId ||

    !normalizedFlavour
  ) {

    return failure(
      "A selected product contains an invalid identifier or flavour."
    );
  }

  if (
    !isValidCartQuantity(
      item.quantity
    )
  ) {

    return failure(
      `Each product quantity must be between 1 and ${MAX_ORDER_ITEM_QUANTITY}.`
    );
  }

  return success({

    productId:
      String(
        item.productId
      ).trim(),

    flavour:
      cleanText(
        rawFlavour
      ),

    quantity:
      Number(
        item.quantity
      ),
  });
}

// =====================================================
// MONETARY VALIDATION
//
// Existing generic monetary conversion preserved.
//
// Work with integer cents for reliable comparisons.
//
// No locally generated product price is accepted.
// =====================================================

export function moneyToCents(
  value,

  allowZero = true
) {

  if (
    value === null ||

    value === undefined ||

    (
      typeof value !== "number" &&

      typeof value !== "string"
    ) ||

    String(value).trim() === ""
  ) {

    return null;
  }

  const amount =
    Number(value);

  if (
    !Number.isFinite(amount) ||

    amount < 0
  ) {

    return null;
  }

  const cents =
    Math.round(
      amount * 100
    );

  if (
    !Number.isSafeInteger(cents) ||

    Math.abs(
      amount * 100 - cents
    ) >= 0.0001 ||

    (
      !allowZero &&

      cents <= 0
    )
  ) {

    return null;
  }

  return cents;
}

// =====================================================
// FORMAT CHATBOT MONEY
// =====================================================

export function formatChatbotMoney(value) {

  const cents =
    moneyToCents(value);

  if (cents === null) {

    return "Unavailable";
  }

  return `Rs. ${(cents / 100).toLocaleString(

    "en-LK",

    {
      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// PREPARE ORDER VALIDATION REQUEST
//
// Existing default behaviour:
//
// Duplicate product/flavour combinations are combined.
//
// Strict behaviour:
//
// buildSelectionRequest(items, {
//   rejectDuplicates: true
// });
//
// Used by useChatbotCheckout because useChatbot has
// already merged the complete conversational cart.
//
// Prevents merging the same selection a second time.
//
// Only product identifiers, flavours and quantities
// are sent to the public validation endpoint.
// =====================================================

export function buildSelectionRequest(
  items,

  {
    rejectDuplicates = false,
  } = {}
) {

  if (
    !Array.isArray(items) ||

    items.length === 0
  ) {

    throw new Error(
      "Please select at least one product."
    );
  }

  if (
    items.length > MAX_CART_ITEMS
  ) {

    throw new Error(
      "Too many product/flavour combinations were selected."
    );
  }

  const selected =
    new Map();

  for (const item of items) {

    const validation =
      validateSelectionItem(item);

    if (!validation.valid) {

      throw new Error(
        validation.error
      );
    }

    const normalized =
      validation.value;

    const key =
      createSelectionKey(

        normalized.productId,

        normalized.flavour
      );

    const existing =
      selected.get(key);

    // =============================================
    // STRICT CHECKOUT DUPLICATE PROTECTION
    // =============================================

    if (
      existing &&

      rejectDuplicates
    ) {

      throw new Error(
        "The checkout selection contains duplicate product/flavour entries."
      );
    }

    // =============================================
    // EXISTING LEGACY REQUEST MERGING
    //
    // Preserved for callers that do not request
    // strict duplicate validation.
    // =============================================

    const combinedQuantity =

      (
        existing?.quantity ?? 0
      ) +

      normalized.quantity;

    if (
      !isValidCartQuantity(
        combinedQuantity
      )
    ) {

      throw new Error(
        "The selected quantity is too large."
      );
    }

    selected.set(

      key,

      {
        productId:
          existing?.productId ??
          normalized.productId,

        flavour:
          existing?.flavour ??
          normalized.flavour,

        quantity:
          combinedQuantity,
      }
    );
  }

  const result =
    Array.from(
      selected.values()
    );

  if (
    result.length === 0 ||

    result.length > MAX_CART_ITEMS
  ) {

    throw new Error(
      "Invalid number of selected products."
    );
  }

  return {

    items:
      result,
  };
}

// =====================================================
// ORDER CONTENT SIGNATURE
//
// Used to verify that the backend returns the complete
// selected cart.
//
// Independent of item ordering in the response.
// =====================================================

export function selectionContentSignature(items) {

  const request =
    buildSelectionRequest(
      items
    );

  return JSON.stringify(

    request.items

      .map((item) =>

        JSON.stringify([

          createSelectionKey(

            item.productId,

            item.flavour
          ),

          item.quantity,
        ])
      )

      .sort()
  );
}

// =====================================================
// COMPARE COMPLETE ORDER SELECTIONS
//
// Returns false if either selection is malformed.
//
// Does not change the original selections.
// =====================================================

export function checkoutSelectionsMatch(
  first,

  second
) {

  try {

    return (

      selectionContentSignature(
        first
      ) ===

      selectionContentSignature(
        second
      )
    );

  } catch {

    return false;
  }
}

// =====================================================
// REVIEWED PRICE SIGNATURE
//
// Includes:
//
// - Product identifier.
// - Product flavour.
// - Requested quantity.
// - Verified unit price in cents.
//
// Every product/flavour must occur only once.
// =====================================================

export function selectionPriceSignature(items) {

  if (
    !Array.isArray(items) ||

    items.length === 0 ||

    items.length > MAX_CART_ITEMS
  ) {

    return null;
  }

  const seen =
    new Set();

  const entries =
    [];

  for (const item of items) {

    const validation =
      validateSelectionItem(
        item
      );

    if (!validation.valid) {

      return null;
    }

    const normalized =
      validation.value;

    const price =
      moneyToCents(

        item.unitPrice ??
        item.price,

        false
      );

    const key =
      createSelectionKey(

        normalized.productId,

        normalized.flavour
      );

    if (
      price === null ||

      seen.has(key)
    ) {

      return null;
    }

    seen.add(key);

    entries.push(

      JSON.stringify([

        key,

        normalized.quantity,

        price,
      ])
    );
  }

  return JSON.stringify(
    entries.sort()
  );
}

// =====================================================
// VALIDATE VERIFIED PRODUCT TOTALS
//
// Verify each line using integer cents.
//
// Backend values remain authoritative.
//
// Existing chatbot selection validation requires:
//
// unitPrice
// subtotal
//
// Optional response aliases are supported for final
// quotation verification without changing the
// existing public chatbot selection contract.
// =====================================================

function validateVerifiedProductTotals(
  items,

  {
    allowAliases = false,
  } = {}
) {

  let totalCents = 0;

  let totalQuantity = 0;

  for (const item of items) {

    const validation =
      validateSelectionItem(
        item
      );

    if (!validation.valid) {

      throw new Error(
        validation.error
      );
    }

    const quantity =
      validation.value.quantity;

    const rawUnitPrice =

      allowAliases

        ? item.unitPrice ??
          item.price

        : item.unitPrice;

    const rawSubtotal =

      allowAliases

        ? item.subtotal ??
          item.lineTotal

        : item.subtotal;

    const unitPriceCents =
      moneyToCents(

        rawUnitPrice,

        false
      );

    if (unitPriceCents === null) {

      throw new Error(
        "Invalid verified product price."
      );
    }

    const expectedSubtotal =

      unitPriceCents *

      quantity;

    const actualSubtotal =
      moneyToCents(

        rawSubtotal,

        false
      );

    if (
      !Number.isSafeInteger(
        expectedSubtotal
      ) ||

      actualSubtotal !==
        expectedSubtotal
    ) {

      throw new Error(
        "Invalid product subtotal."
      );
    }

    totalCents +=
      expectedSubtotal;

    totalQuantity +=
      quantity;

    if (
      !Number.isSafeInteger(
        totalCents
      ) ||

      !Number.isSafeInteger(
        totalQuantity
      )
    ) {

      throw new Error(
        "The selected order total is too large."
      );
    }
  }

  return {

    totalCents,

    totalQuantity,
  };
}

// =====================================================
// VALIDATE VERIFIED CHATBOT SELECTION
//
// Verified endpoint:
//
// POST /api/public/chatbot/validate-selection
//
// Verified response fields:
//
// valid
// minimumsMet
// minimumQuantity
// items
// itemCount
// totalQuantity
// totalAmount
// currency
// message
// errors
// warnings
//
// Below-minimum carts can still be valid selections.
//
// Actual checkout requires minimumsMet = true.
//
// Existing functionality preserved.
// =====================================================

export function validateVerifiedSelection(
  response,

  requestedItems
) {

  // ===============================================
  // CHECK BACKEND VALIDATION RESULT
  // ===============================================

  if (
    !response ||

    typeof response !== "object" ||

    response.valid !== true
  ) {

    throw new Error(
      "The selected products could not be verified."
    );
  }

  if (
    response.errors != null &&

    (
      !Array.isArray(response.errors) ||

      response.errors.length > 0
    )
  ) {

    throw new Error(
      "The verified selection contains product validation errors."
    );
  }

  const items =
    response.items;

  if (
    !Array.isArray(items) ||

    items.length === 0 ||

    items.length > MAX_CART_ITEMS
  ) {

    throw new Error(
      "The verified order is empty or invalid."
    );
  }

  // ===============================================
  // VERIFY FULL PRODUCT / FLAVOUR / QUANTITY CONTENT
  //
  // No missing or unexpected product combinations.
  // ===============================================

  if (
    !checkoutSelectionsMatch(

      items,

      requestedItems
    )
  ) {

    throw new Error(
      "The verified products or quantities do not match your selection."
    );
  }

  // ===============================================
  // REJECT DUPLICATE OR INVALID PRODUCT ENTRIES
  // ===============================================

  if (
    selectionPriceSignature(
      items
    ) === null
  ) {

    throw new Error(
      "The verified order contains invalid or duplicate prices."
    );
  }

  // ===============================================
  // VERIFY COMPLETE PRODUCT TOTALS
  // ===============================================

  const {

    totalCents,

    totalQuantity,

  } = validateVerifiedProductTotals(
    items
  );

  if (
    moneyToCents(

      response.totalAmount,

      false
    ) !== totalCents ||

    !Number.isSafeInteger(
      Number(response.totalQuantity)
    ) ||

    Number(
      response.totalQuantity
    ) !== totalQuantity
  ) {

    throw new Error(
      "The verified order total does not match the product quantities."
    );
  }

  // ===============================================
  // VERIFY ITEM COUNT WHEN PROVIDED
  // ===============================================

  if (
    response.itemCount != null &&

    (
      !Number.isSafeInteger(
        Number(response.itemCount)
      ) ||

      Number(response.itemCount) !==
        items.length
    )
  ) {

    throw new Error(
      "The verified product count does not match the requested selection."
    );
  }

  // ===============================================
  // VERIFY CURRENCY
  // ===============================================

  if (
    response.currency !== "LKR"
  ) {

    throw new Error(
      "Unexpected order currency."
    );
  }

  // ===============================================
  // VERIFY WHOLESALE MINIMUM
  //
  // Retain the existing configured minimum policy.
  // ===============================================

  const minimumQuantity =
    Number(

      response.minimumQuantity ??

        WHOLESALE_MINIMUM_QUANTITY
    );

  if (
    !Number.isSafeInteger(
      minimumQuantity
    ) ||

    minimumQuantity <
      WHOLESALE_MINIMUM_QUANTITY ||

    minimumQuantity >
      MAX_ORDER_ITEM_QUANTITY
  ) {

    throw new Error(
      "Invalid wholesale minimum."
    );
  }

  const minimumsMet =

    response.minimumsMet === true &&

    items.every(

      (item) =>

        Number(item.quantity) >=
          minimumQuantity
    );

  // ===============================================
  // RETURN COMPLETE VERIFIED CART
  //
  // Preserve actual backend prices.
  // ===============================================

  return {

    ...response,

    items,

    minimumQuantity,

    minimumsMet,

    itemCount:
      items.length,

    totalAmount:
      totalCents / 100,

    totalQuantity,
  };
}

// =====================================================
// VALIDATE COMPLETE CHECKOUT SELECTION
//
// Strictly validates a cart which has already been
// merged by useChatbot.
//
// Unlike the legacy buildSelectionRequest behaviour,
// duplicates are rejected rather than combined.
// =====================================================

export function validateCheckoutSelection(items) {

  try {

    const request =
      buildSelectionRequest(

        items,

        {
          rejectDuplicates:
            true,
        }
      );

    return success(
      request.items
    );

  } catch (error) {

    return failure(

      error?.message ||

      "The complete checkout selection is invalid."
    );
  }
}

// =====================================================
// NEW: NORMALIZE QUOTATION PAYMENT METHOD
//
// Supports the backend stored identifier "bank"
// without changing the existing payment selector.
// =====================================================

function normalizeQuotePaymentMethod(value) {

  const code =
    String(value ?? "")
      .trim()
      .toUpperCase();

  return normalizePaymentMethod(

    code === "BANK"

      ? "BANK_TRANSFER"

      : value
  );
}

// =====================================================
// NEW: VALIDATE BACKEND CREDIT QUOTATION
//
// Expected backend quotation fields:
//
// paymentMethod: "CREDIT"
// totalAmount: 8370.00
// creditCashAmount: 3000.00
// requestedCredit: 5370.00
//
// Verification:
//
// 1. CREDIT must be the selected payment method.
// 2. Total must be positive.
// 3. Credit cash amount must be non-negative.
// 4. Credit cash amount must not exceed total.
// 5. Requested credit must be non-negative.
// 6. Cash + requested credit must equal total.
// 7. Returned cash must match customer input,
//    when original payment details are provided.
//
// The function verifies the backend response.
//
// It does not replace backend credit approval,
// credit eligibility or payment verification.
// =====================================================

export function validateCreditQuote(
  quote,

  expectedPaymentDetails = undefined
) {

  if (!isRecord(quote)) {

    return failure(
      "The credit quotation could not be verified."
    );
  }

  const paymentMethod =
    normalizeQuotePaymentMethod(
      quote.paymentMethod
    );

  if (
    paymentMethod !== "CREDIT"
  ) {

    return failure(
      "The order quotation does not contain the selected Credit payment method."
    );
  }

  // ===============================================
  // VERIFY BACKEND ORDER TOTAL
  // ===============================================

  const totalCents =
    creditMoneyToCents(
      quote.totalAmount
    );

  if (
    totalCents === null ||

    totalCents <= 0
  ) {

    return failure(
      "The final credit order total is invalid."
    );
  }

  // ===============================================
  // VERIFY PLANNED CASH AMOUNT
  // ===============================================

  const cashCents =
    creditMoneyToCents(
      quote.creditCashAmount
    );

  if (cashCents === null) {

    return failure(
      "The backend returned an invalid planned cash payment."
    );
  }

  if (cashCents > totalCents) {

    return failure(
      "The planned cash payment exceeds the final order total."
    );
  }

  // ===============================================
  // VERIFY REQUESTED CREDIT AMOUNT
  // ===============================================

  const requestedCreditCents =
    creditMoneyToCents(
      quote.requestedCredit
    );

  if (requestedCreditCents === null) {

    return failure(
      "The backend returned an invalid requested credit amount."
    );
  }

  // ===============================================
  // VERIFY EXACT CREDIT BREAKDOWN
  //
  // Do not silently modify the backend values.
  // ===============================================

  if (
    cashCents + requestedCreditCents !==
      totalCents
  ) {

    return failure(

      "The planned cash payment and requested credit amount " +

      "do not match the verified bill total."
    );
  }

  // ===============================================
  // VERIFY ORIGINAL CUSTOMER CASH AMOUNT
  //
  // The optional argument may contain:
  //
  // 3000
  //
  // or:
  //
  // {
  //   creditCashAmount: 3000
  // }
  // ===============================================

  if (expectedPaymentDetails !== undefined) {

    const expectedValidation =
      validateCreditPaymentDetails(

        expectedPaymentDetails,

        quote.totalAmount
      );

    if (!expectedValidation.valid) {

      return expectedValidation;
    }

    const expectedCashCents =
      creditMoneyToCents(

        expectedValidation.value
          .creditCashAmount
      );

    if (
      expectedCashCents !== cashCents
    ) {

      return failure(

        "The planned cash amount returned by the backend " +

        "does not match the amount you entered."
      );
    }
  }

  // ===============================================
  // RETURN VERIFIED CREDIT INFORMATION
  //
  // Zero planned cash and zero requested credit
  // are allowed where consistent with the total.
  //
  // Actual cash received is not determined here.
  // ===============================================

  return success({

    creditCashAmount:
      cashCents / 100,

    requestedCredit:
      requestedCreditCents / 100,
  });
}

// =====================================================
// NEW: VERIFY COMPLETE QUOTATION TOTALS
//
// Backend response:
//
// productSubtotal
// deliveryCharge
// taxAmount
// totalAmount
//
// Expected calculation:
//
// productSubtotal + deliveryCharge + taxAmount
//     = totalAmount
//
// This calculation only verifies consistency.
//
// Backend prices and totals remain authoritative.
// =====================================================

function validateQuoteTotals(
  quote,

  verifiedSelection
) {

  // ===============================================
  // VERIFY EACH QUOTED PRODUCT LINE
  // ===============================================

  let productTotals;

  try {

    productTotals =
      validateVerifiedProductTotals(

        quote.items,

        {
          allowAliases:
            true,
        }
      );

  } catch (error) {

    return failure(

      error?.message ||

      "The quoted product totals could not be verified."
    );
  }

  // ===============================================
  // VERIFY ORIGINAL REVIEWED PRODUCT SUBTOTAL
  // ===============================================

  const verifiedSubtotal =
    moneyToCents(

      verifiedSelection.totalAmount,

      false
    );

  const quoteSubtotal =
    moneyToCents(

      quote.productSubtotal,

      false
    );

  if (
    verifiedSubtotal === null ||

    quoteSubtotal === null ||

    verifiedSubtotal !==
      quoteSubtotal ||

    productTotals.totalCents !==
      quoteSubtotal
  ) {

    return failure(

      "The quotation subtotal does not match " +

      "the verified product selection."
    );
  }

  // ===============================================
  // VERIFY DELIVERY CHARGE
  //
  // Zero is allowed, but the backend must provide
  // the value explicitly.
  // ===============================================

  const deliveryChargeCents =
    moneyToCents(

      quote.deliveryCharge,

      true
    );

  if (
    deliveryChargeCents === null
  ) {

    return failure(
      "The quotation delivery charge could not be verified."
    );
  }

  // ===============================================
  // VERIFY TAX AMOUNT
  //
  // Zero is allowed, but the backend must provide
  // the value explicitly.
  // ===============================================

  const taxAmountCents =
    moneyToCents(

      quote.taxAmount,

      true
    );

  if (
    taxAmountCents === null
  ) {

    return failure(
      "The quotation tax amount could not be verified."
    );
  }

  // ===============================================
  // VERIFY ACTUAL FINAL QUOTATION AMOUNT
  // ===============================================

  const finalTotalCents =
    moneyToCents(

      quote.totalAmount,

      false
    );

  if (
    finalTotalCents === null ||

    finalTotalCents <= 0 ||

    finalTotalCents > MAX_MONEY_CENTS
  ) {

    return failure(
      "The final quotation amount is invalid."
    );
  }

  const expectedTotalCents =

    quoteSubtotal +

    deliveryChargeCents +

    taxAmountCents;

  if (
    !Number.isSafeInteger(
      expectedTotalCents
    ) ||

    expectedTotalCents > MAX_MONEY_CENTS ||

    expectedTotalCents !==
      finalTotalCents
  ) {

    return failure(

      "The final quotation amount does not match " +

      "the product subtotal, delivery charge and tax."
    );
  }

  // ===============================================
  // VERIFY TOTAL QUANTITY
  //
  // New quotation DTO returns totalQuantity.
  //
  // Preserve compatibility when an older custom
  // quotation adapter omits this optional field.
  // ===============================================

  if (quote.totalQuantity != null) {

    if (
      !Number.isSafeInteger(
        Number(quote.totalQuantity)
      ) ||

      Number(quote.totalQuantity) !==
        productTotals.totalQuantity
    ) {

      return failure(
        "The quotation total quantity does not match your selected products."
      );
    }
  }

  // ===============================================
  // RETURN VERIFIED MONETARY INFORMATION
  // ===============================================

  return success({

    productSubtotal:
      quoteSubtotal / 100,

    deliveryCharge:
      deliveryChargeCents / 100,

    taxAmount:
      taxAmountCents / 100,

    totalAmount:
      finalTotalCents / 100,

    totalQuantity:
      productTotals.totalQuantity,
  });
}

// =====================================================
// UPDATED: VALIDATE FINAL QUOTATION AGAINST VERIFIED CART
//
// Preserves existing signature:
//
// validateQuoteSelection(
//   quote,
//   verifiedSelection
// )
//
// NEW OPTIONAL ARGUMENT:
//
// validateQuoteSelection(
//   quote,
//   verifiedSelection,
//   {
//     paymentMethod: "CREDIT",
//     paymentDetails: {
//       creditCashAmount: 3000
//     }
//   }
// )
//
// The quote must contain:
//
// - Genuine backend-generated quote reference.
// - Correct currency.
// - Complete selected product list.
// - Correct product quantities.
// - Correct current wholesale prices.
// - Correct line subtotals.
// - Correct product subtotal.
// - Valid delivery charge.
// - Valid tax amount.
// - Correct final total.
//
// For CREDIT:
//
// - Valid planned cash amount.
// - Valid remaining requested credit amount.
// - Exact monetary reconciliation.
// - Original customer-entered amount, if supplied.
//
// No payment is considered received here.
// =====================================================

export function validateQuoteSelection(
  quote,

  verifiedSelection,

  options = {}
) {

  // ===============================================
  // STEP 1: VALIDATE QUOTATION STRUCTURE
  // ===============================================

  if (
    !isRecord(quote) ||

    typeof quote.quoteId !== "string" ||

    !quote.quoteId.trim() ||

    quote.currency !== "LKR" ||

    moneyToCents(

      quote.totalAmount,

      false
    ) === null ||

    !Array.isArray(quote.items) ||

    quote.items.length === 0 ||

    quote.items.length > MAX_CART_ITEMS ||

    !verifiedSelection ||

    verifiedSelection.valid !== true ||

    verifiedSelection.minimumsMet !== true ||

    !Array.isArray(verifiedSelection.items)
  ) {

    return failure(
      "The order quotation could not be verified."
    );
  }

  // ===============================================
  // STEP 2: VERIFY FULL PRODUCT SELECTION
  // ===============================================

  if (
    !checkoutSelectionsMatch(

      quote.items,

      verifiedSelection.items
    )
  ) {

    return failure(

      "The quotation products or quantities " +

      "do not match your selected cart."
    );
  }

  // ===============================================
  // STEP 3: VERIFY CURRENT REVIEWED PRICES
  //
  // Both price signatures reject duplicate
  // product/flavour entries.
  // ===============================================

  const verifiedSignature =
    selectionPriceSignature(
      verifiedSelection.items
    );

  const quoteSignature =
    selectionPriceSignature(
      quote.items
    );

  if (
    verifiedSignature === null ||

    quoteSignature === null ||

    verifiedSignature !==
      quoteSignature
  ) {

    return failure(
      "Product prices changed while preparing the quotation."
    );
  }

  // ===============================================
  // STEP 4: VERIFY COMPLETE QUOTATION TOTALS
  // ===============================================

  const totalsValidation =
    validateQuoteTotals(

      quote,

      verifiedSelection
    );

  if (!totalsValidation.valid) {

    return totalsValidation;
  }

  // ===============================================
  // STEP 5: VERIFY QUOTATION EXPIRATION INFORMATION
  //
  // The server remains responsible for enforcing
  // actual quotation expiration.
  //
  // Older custom quotation adapters may omit
  // expiresAt.
  // ===============================================

  if (
    quote.expiresAt !== undefined &&

    quote.expiresAt !== null
  ) {

    if (
      typeof quote.expiresAt !== "string" ||

      !Number.isFinite(

        Date.parse(
          quote.expiresAt
        )
      )
    ) {

      return failure(
        "The quotation expiration information is invalid."
      );
    }
  }

  // ===============================================
  // STEP 6: VERIFY SELECTED PAYMENT METHOD
  //
  // The new backend always supplies paymentMethod.
  //
  // Older custom adapters may omit it, provided
  // no selected or credit-specific payment
  // information requires verification.
  // ===============================================

  const hasQuotedPaymentMethod =

    quote.paymentMethod !== undefined &&

    quote.paymentMethod !== null;

  const hasExpectedPaymentMethod =

    options.paymentMethod !== undefined &&

    options.paymentMethod !== null;

  const hasCreditInformation =

    quote.creditCashAmount != null ||

    quote.requestedCredit != null;

  let quotedPaymentMethod =
    "";

  if (
    hasQuotedPaymentMethod ||

    hasExpectedPaymentMethod ||

    hasCreditInformation
  ) {

    quotedPaymentMethod =
      normalizeQuotePaymentMethod(
        quote.paymentMethod
      );

    if (
      !isSupportedPaymentMethod(
        quotedPaymentMethod
      )
    ) {

      return failure(
        "The quotation payment method could not be verified."
      );
    }
  }

  // ===============================================
  // STEP 7: VERIFY EXPECTED PAYMENT METHOD
  //
  // Existing two-argument callers remain supported.
  // ===============================================

  if (hasExpectedPaymentMethod) {

    const expectedPaymentMethod =
      normalizeQuotePaymentMethod(
        options.paymentMethod
      );

    if (
      !isSupportedPaymentMethod(
        expectedPaymentMethod
      ) ||

      quotedPaymentMethod !==
        expectedPaymentMethod
    ) {

      return failure(

        "The quotation payment method does not " +

        "match your selected payment method."
      );
    }
  }

  // ===============================================
  // STEP 8: VERIFY CREDIT PAYMENT INFORMATION
  // ===============================================

  let verifiedCreditInformation =
    {};

  if (quotedPaymentMethod === "CREDIT") {

    const creditValidation =
      validateCreditQuote(

        quote,

        options.paymentDetails
      );

    if (!creditValidation.valid) {

      return creditValidation;
    }

    verifiedCreditInformation =
      creditValidation.value;

  } else {

    // =============================================
    // PREVENT CREDIT INFORMATION ON NON-CREDIT
    // PAYMENT METHODS
    //
    // CASH, BANK_TRANSFER and CHEQUE must not
    // contain credit-specific cash or remaining
    // balance fields.
    // =============================================

    if (hasCreditInformation) {

      return failure(

        "The quotation contains unexpected credit " +

        "information for the selected payment method."
      );
    }
  }

  // ===============================================
  // STEP 9: RETURN COMPLETE VERIFIED QUOTATION
  //
  // Preserve all existing backend response fields.
  //
  // Normalize only verified monetary values and
  // the quotation payment method.
  //
  // Never invent a payment confirmation status.
  // ===============================================

  return success({

    ...quote,

    quoteId:
      quote.quoteId.trim(),

    ...totalsValidation.value,

    ...(
      quotedPaymentMethod

        ? {
            paymentMethod:
              quotedPaymentMethod,
          }

        : {}
    ),

    ...verifiedCreditInformation,
  });
}