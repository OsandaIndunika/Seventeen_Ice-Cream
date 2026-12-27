import {
  buildSelectionRequest,
  validateVerifiedSelection,
  moneyToCents,
  validatePaymentMethod,
  validateEligiblePaymentMethod,
} from "../utils/chatbotValidation";

import {
  getPaymentMethodLabel,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  SUPPORTED_PAYMENT_METHODS,
} from "../utils/chatbotCheckoutSteps";

// =====================================================
// API CONFIGURATION
//
// Main Spring Boot backend: port 8080.
// Chatbot microservice: port 8091.
// =====================================================

const FACTORY_API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).trim().replace(/\/+$/, "");

const CHATBOT_API_URL = (
  import.meta.env.VITE_CHATBOT_API_URL ||
  "http://localhost:8091"
).trim().replace(/\/+$/, "");

const AUTH_KEY = "seventeen_auth";

const REQUEST_TIMEOUT = 20000;

// PostgreSQL NUMERIC(12,2).

const MAX_MONEY_CENTS = 999999999999;

// =====================================================
// EXISTING CHECKOUT ENDPOINT CONFIGURATION
// =====================================================

const CUSTOMER_CONTEXT_ENDPOINT = (
  import.meta.env.VITE_CHATBOT_CUSTOMER_CONTEXT_PATH ||
  "/api/wholesale/checkout/context"
).trim();

const ORDER_QUOTE_ENDPOINT = (
  import.meta.env.VITE_CHATBOT_QUOTE_PATH ||
  "/api/wholesale/checkout/quote"
).trim();

const ORDER_CONFIRM_ENDPOINT = (
  import.meta.env.VITE_CHATBOT_CONFIRM_PATH ||
  "/api/wholesale/checkout/confirm"
).trim();

const CUSTOMER_PROFILE_ENDPOINT = (
  import.meta.env.VITE_CHATBOT_CUSTOMER_PROFILE_PATH ||
  "/api/wholesale/profile"
).trim();

// =====================================================
// API ENDPOINTS
//
// Existing endpoints preserved.
// =====================================================

const ENDPOINTS = Object.freeze({
  LOGIN: "/api/auth/login",

  REGISTER: "/api/auth/wholesale/register",

  VALIDATE_SELECTION:
    "/api/public/chatbot/validate-selection",

  CUSTOMER_CONTEXT:
    CUSTOMER_CONTEXT_ENDPOINT,

  CUSTOMER_PROFILE:
    CUSTOMER_PROFILE_ENDPOINT,

  ORDER_QUOTE:
    ORDER_QUOTE_ENDPOINT,

  ORDER_CONFIRM:
    ORDER_CONFIRM_ENDPOINT,
});

// =====================================================
// API ERROR
// =====================================================

export class ChatbotCheckoutApiError extends Error {
  constructor(message, status = 0, code = "") {
    super(message);

    this.name = "ChatbotCheckoutApiError";
    this.status = status;
    this.code = code;
  }
}

// =====================================================
// GENERAL HELPERS
// =====================================================

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function isRecord(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function firstText(...values) {
  for (const value of values) {
    const text = cleanText(value);

    if (text) {
      return text;
    }
  }

  return "";
}

// =====================================================
// NORMALIZE ACCOUNT ROLE
// =====================================================

function normalizeAccountRole(role) {
  return String(role ?? "")
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, "");
}

// =====================================================
// NORMALIZE BACKEND PAYMENT METHOD
// =====================================================

function normalizeBackendPaymentMethod(value) {
  const code = String(value ?? "")
    .trim()
    .toUpperCase();

  return normalizePaymentMethod(
    code === "BANK"
      ? "BANK_TRANSFER"
      : value
  );
}

// =====================================================
// MAP PAYMENT METHOD TO EXISTING ORDER REQUEST
// =====================================================

function toStoredPaymentMethod(method) {
  switch (method) {
    case "CASH":
      return "cash";

    case "BANK_TRANSFER":
      return "bank";

    case "CHEQUE":
      return "cheque";

    case "CREDIT":
      return "credit";

    default:
      throw new ChatbotCheckoutApiError(
        "Unsupported wholesale payment method.",
        400,
        "UNSUPPORTED_PAYMENT_METHOD"
      );
  }
}

// =====================================================
// AUTHENTICATION HELPERS
// =====================================================

export function getAuthToken(auth) {
  const token =
    auth?.token ||
    auth?.accessToken ||
    auth?.jwt ||
    auth?.user?.token ||
    auth?.user?.accessToken ||
    auth?.user?.jwt ||
    "";

  return typeof token === "string"
    ? token
        .trim()
        .replace(/^Bearer\s+/i, "")
        .trim()
    : "";
}

// =====================================================
// GET EXISTING STORED AUTHENTICATION
// =====================================================

export function getStoredAuth() {
  for (const storage of [
    "sessionStorage",
    "localStorage",
  ]) {
    try {
      const auth = JSON.parse(
        window[storage].getItem(AUTH_KEY) ||
          "null"
      );

      if (getAuthToken(auth)) {
        return auth;
      }
    } catch {
      // Ignore inaccessible or invalid storage.
    }
  }

  return null;
}

// =====================================================
// PERSIST CHATBOT AUTHENTICATION
//
// Existing authentication storage key preserved.
// Passwords are not stored.
// =====================================================

export function persistChatbotAuth(auth) {
  if (!getAuthToken(auth)) {
    throw new ChatbotCheckoutApiError(
      "Invalid authentication response.",
      401,
      "INVALID_AUTH_RESPONSE"
    );
  }

  const safeAuth = {
    ...auth,
  };

  delete safeAuth.password;
  delete safeAuth.confirmPassword;
  delete safeAuth.currentPassword;
  delete safeAuth.newPassword;

  if (
    safeAuth.user &&
    typeof safeAuth.user === "object"
  ) {
    safeAuth.user = {
      ...safeAuth.user,
    };

    delete safeAuth.user.password;
    delete safeAuth.user.confirmPassword;
    delete safeAuth.user.currentPassword;
    delete safeAuth.user.newPassword;
  }

  try {
    sessionStorage.setItem(
      AUTH_KEY,
      JSON.stringify(safeAuth)
    );
  } catch {
    throw new ChatbotCheckoutApiError(
      "Unable to save the authenticated checkout session.",
      0,
      "AUTH_STORAGE_UNAVAILABLE"
    );
  }
}

// =====================================================
// SAFE API ERROR MESSAGES
//
// Do not expose passwords, tokens or private
// payment information.
// =====================================================

function getErrorMessage(status) {
  switch (status) {
    case 400:
      return "The submitted information is invalid.";

    case 401:
      return "Please sign in using valid account details.";

    case 403:
      return "Your account is not permitted to perform this operation.";

    case 404:
      return "The requested service or information could not be found.";

    case 409:
      return "The request conflicts with existing information. Please review it.";

    case 429:
      return "Too many requests. Please try again shortly.";

    default:
      return status >= 500
        ? "The service is temporarily unavailable."
        : "Unable to complete the request.";
  }
}

// =====================================================
// GENERIC JSON REQUEST
//
// Existing behavior preserved:
// - JSON and multipart requests.
// - Bearer authentication.
// - Timeout handling.
// - Request cancellation.
// - Expected HTTP status verification.
// - No automatic POST retries.
// =====================================================

async function requestJson(
  baseUrl,
  path,
  {
    method = "GET",
    body,
    token = "",
    signal,
    headers = {},
    timeout = REQUEST_TIMEOUT,
    expectedStatus,
  } = {}
) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/api/") ||
    path.includes("\\") ||
    path.includes("..") ||
    /[\r\n]/.test(path)
  ) {
    throw new ChatbotCheckoutApiError(
      "Invalid API endpoint configuration.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  const controller = new AbortController();

  let timedOut = false;

  const abortRequest = () => {
    controller.abort();
  };

  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener(
      "abort",
      abortRequest,
      {
        once: true,
      }
    );
  }

  const timer = window.setTimeout(() => {
    timedOut = true;

    controller.abort();
  }, timeout);

  try {
    const requestHeaders = new Headers(headers);

    requestHeaders.set(
      "Accept",
      "application/json"
    );

    requestHeaders.delete("Authorization");

    if (token) {
      requestHeaders.set(
        "Authorization",
        `Bearer ${token}`
      );
    }

    const isFormData =
      typeof FormData !== "undefined" &&
      body instanceof FormData;

    if (
      body !== undefined &&
      !isFormData
    ) {
      requestHeaders.set(
        "Content-Type",
        "application/json"
      );
    }

    if (isFormData) {
      requestHeaders.delete("Content-Type");
    }

    const response = await fetch(
      `${baseUrl}${path}`,
      {
        method,

        headers: requestHeaders,

        body:
          body === undefined
            ? undefined
            : isFormData
              ? body
              : JSON.stringify(body),

        cache: "no-store",

        signal: controller.signal,

        redirect: "error",
      }
    );

    if (!response.ok) {
      throw new ChatbotCheckoutApiError(
        getErrorMessage(response.status),
        response.status
      );
    }

    if (
      expectedStatus !== undefined &&
      response.status !== expectedStatus
    ) {
      throw new ChatbotCheckoutApiError(
        "The backend returned an unexpected response status.",
        response.status,
        "UNEXPECTED_RESPONSE_STATUS"
      );
    }

    if (response.status === 204) {
      return null;
    }

    const text = await response.text();

    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new ChatbotCheckoutApiError(
        "Invalid response received from the server.",
        response.status,
        "INVALID_RESPONSE"
      );
    }

  } catch (error) {
    if (
      error instanceof ChatbotCheckoutApiError
    ) {
      throw error;
    }

    if (timedOut) {
      throw new ChatbotCheckoutApiError(
        "The request timed out. Please try again.",
        0,
        "TIMEOUT"
      );
    }

    if (controller.signal.aborted) {
      throw new ChatbotCheckoutApiError(
        "The request was cancelled.",
        0,
        "CANCELLED"
      );
    }

    throw new ChatbotCheckoutApiError(
      "Unable to connect to the required service.",
      0,
      "NETWORK_ERROR"
    );

  } finally {
    window.clearTimeout(timer);

    signal?.removeEventListener(
      "abort",
      abortRequest
    );
  }
}

// =====================================================
// FACTORY BACKEND REQUEST
// =====================================================

export function factoryRequest(
  path,
  options = {}
) {
  return requestJson(
    FACTORY_API_URL,
    path,
    options
  );
}

// =====================================================
// CHATBOT MICROSERVICE REQUEST
//
// Authentication headers are not forwarded to
// the general chatbot microservice.
// =====================================================

export function chatbotCheckoutRequest(
  path,
  options = {}
) {
  const {
    token,
    headers,
    ...safeOptions
  } = options;

  return requestJson(
    CHATBOT_API_URL,
    path,
    safeOptions
  );
}

// =====================================================
// AUTHENTICATION RESPONSE NORMALIZATION
// =====================================================

function normalizeAuthResponse(response) {
  const auth =
    response?.auth ||
    response?.data ||
    response;

  const token = getAuthToken(auth);

  if (!token) {
    return null;
  }

  const user = auth?.user;

  const role = normalizeAccountRole(
    user?.role ?? auth?.role
  );

  return {
    token,

    tokenType:
      auth?.tokenType || "Bearer",

    role,

    enabled:
      user?.enabled ??
      auth?.enabled,

    mustChangePassword:
      user?.mustChangePassword ??
      auth?.mustChangePassword,

    user:
      user &&
      typeof user === "object"

        ? {
            id: user.id,

            employeeId: user.employeeId,

            email: user.email,

            name: user.name,

            fullName: user.fullName,

            role,

            enabled: user.enabled,

            mustChangePassword:
              user.mustChangePassword,
          }

        : undefined,
  };
}

// =====================================================
// VERIFY AUTHENTICATED WHOLESALE SESSION
// =====================================================

function requireAuthenticatedSession(auth) {
  const token = getAuthToken(auth);

  if (!token) {
    throw new ChatbotCheckoutApiError(
      "Please sign in to your wholesale account.",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  const role = normalizeAccountRole(
    auth?.user?.role ??
    auth?.role
  );

  if (
    role &&
    role !== "WHOLESALE"
  ) {
    throw new ChatbotCheckoutApiError(
      "A wholesale customer account is required.",
      403,
      "WHOLESALE_ACCOUNT_REQUIRED"
    );
  }

  if (
    auth?.enabled === false ||
    auth?.user?.enabled === false
  ) {
    throw new ChatbotCheckoutApiError(
      "Your wholesale account is disabled.",
      403,
      "ACCOUNT_DISABLED"
    );
  }

  if (
    auth?.mustChangePassword === true ||
    auth?.user?.mustChangePassword === true
  ) {
    throw new ChatbotCheckoutApiError(
      "You must change your password before ordering.",
      403,
      "PASSWORD_CHANGE_REQUIRED"
    );
  }

  return token;
}

// =====================================================
// EXISTING COORDINATE VALIDATION
//
// Never convert a missing coordinate to zero.
// =====================================================

function normalizeCoordinate(
  value,
  minimum,
  maximum
) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    (
      typeof value === "string" &&
      !value.trim()
    )
  ) {
    return null;
  }

  const number = Number(value);

  if (
    !Number.isFinite(number) ||
    number < minimum ||
    number > maximum
  ) {
    return null;
  }

  return number;
}

// =====================================================
// NEW: DEFAULT WHOLESALE REGISTRATION MAPPER
//
// FIX:
//
// Previously, a custom mapRegistration adapter was
// mandatory. Registration failed before fetch()
// when the adapter was not configured.
//
// The built-in mapper now prepares registration
// information for the existing Spring Boot endpoint.
//
// POST /api/auth/wholesale/register
//
// Important:
// - Never trim or modify the actual password.
// - Never submit confirmPassword.
// - Never manufacture a business registration number.
// - Never send registration data to the AI service.
// =====================================================

function defaultMapRegistration(draft) {
  if (!isRecord(draft)) {
    throw new ChatbotCheckoutApiError(
      "Complete wholesale registration details are required.",
      400,
      "INVALID_REGISTRATION_DETAILS"
    );
  }

  // -------------------------------------------------
  // MAP EXISTING CHATBOT REGISTRATION FIELDS
  // -------------------------------------------------

  const fullName = cleanText(
    draft.fullName
  );

  const shopName = cleanText(
    draft.shopName
  );

  const email = cleanText(
    draft.email
  );

  const phone = cleanText(
    draft.phone
  );

  // The normal registration page uses shopAddress.
  // The chatbot registration draft uses address.

  const shopAddress = firstText(
    draft.shopAddress,
    draft.address
  );

  // -------------------------------------------------
  // PRESERVE ORIGINAL PASSWORD
  // -------------------------------------------------

  const password =
    typeof draft.password === "string"
      ? draft.password
      : "";

  const confirmPassword =
    typeof draft.confirmPassword === "string"
      ? draft.confirmPassword
      : "";

  // -------------------------------------------------
  // VALIDATE REQUIRED REGISTRATION INFORMATION
  // -------------------------------------------------

  if (
    !fullName ||
    !shopName ||
    !email ||
    !phone ||
    !shopAddress
  ) {
    throw new ChatbotCheckoutApiError(
      "Full name, business name, email, contact number and shop address are required.",
      400,
      "INVALID_REGISTRATION_DETAILS"
    );
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new ChatbotCheckoutApiError(
      "Please provide a valid email address.",
      400,
      "INVALID_REGISTRATION_EMAIL"
    );
  }

  if (!password) {
    throw new ChatbotCheckoutApiError(
      "A registration password is required.",
      400,
      "INVALID_REGISTRATION_PASSWORD"
    );
  }

  if (password !== confirmPassword) {
    throw new ChatbotCheckoutApiError(
      "The registration passwords do not match.",
      400,
      "REGISTRATION_PASSWORD_MISMATCH"
    );
  }

  // -------------------------------------------------
  // MAP EXISTING GPS LOCATION
  //
  // Supports the chatbot location object and
  // already-normalized coordinate fields.
  // -------------------------------------------------

  const latitude = normalizeCoordinate(
    draft.location?.latitude ??
    draft.location?.lat ??
    draft.latitude,

    -90,
    90
  );

  const longitude = normalizeCoordinate(
    draft.location?.longitude ??
    draft.location?.lng ??
    draft.longitude,

    -180,
    180
  );

  if (
    latitude === null ||
    longitude === null
  ) {
    throw new ChatbotCheckoutApiError(
      "Please select a valid shop GPS location.",
      400,
      "INVALID_REGISTRATION_LOCATION"
    );
  }

  // -------------------------------------------------
  // EXISTING BUSINESS REGISTRATION NUMBER
  //
  // Include only when actually collected.
  //
  // Do not generate a fake number or use the phone
  // number as a business registration number.
  // -------------------------------------------------

  const businessRegistrationNumber = firstText(
    draft.businessRegistrationNumber,
    draft.registrationNumber
  );

  // -------------------------------------------------
  // PREPARE NORMAL WHOLESALE REGISTRATION REQUEST
  // -------------------------------------------------

  const payload = {
    fullName,

    shopName,

    email,

    phone,

    shopAddress,

    latitude,

    longitude,

    password,
  };

  if (businessRegistrationNumber) {
    payload.businessRegistrationNumber =
      businessRegistrationNumber;
  }

  return payload;
}

// =====================================================
// DEFAULT CUSTOMER CONTEXT REQUEST
// =====================================================

async function defaultLoadCustomerContext({
  token,
  request = factoryRequest,
}) {
  if (!token) {
    throw new ChatbotCheckoutApiError(
      "Please sign in to your wholesale account.",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  return request(
    ENDPOINTS.CUSTOMER_CONTEXT,
    {
      method: "GET",
      token,
    }
  );
}

// =====================================================
// DEFAULT CUSTOMER PROFILE REQUEST
// =====================================================

async function defaultLoadCustomerProfile({
  token,
  request = factoryRequest,
}) {
  if (!token) {
    throw new ChatbotCheckoutApiError(
      "Please sign in to your wholesale account.",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  const response = await request(
    ENDPOINTS.CUSTOMER_PROFILE,
    {
      method: "GET",
      token,
    }
  );

  const profile =
    response?.profile ||
    response?.data?.profile ||
    response?.data ||
    response;

  if (!isRecord(profile)) {
    throw new ChatbotCheckoutApiError(
      "Unable to retrieve the required wholesale customer profile.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  return profile;
}

// =====================================================
// PAYMENT METHOD NORMALIZATION
//
// Only backend-authorized methods are displayed.
// =====================================================

function normalizePaymentMethods(methods) {
  if (!Array.isArray(methods)) {
    throw new ChatbotCheckoutApiError(
      "Available payment methods could not be verified.",
      0,
      "INVALID_PAYMENT_METHODS"
    );
  }

  const seen = new Set();

  const result = [];

  for (const method of methods) {
    if (
      !method ||
      (
        typeof method !== "string" &&
        (
          typeof method !== "object" ||
          Array.isArray(method)
        )
      )
    ) {
      continue;
    }

    if (
      method.eligible === false ||
      method.available === false ||
      method.disabled === true
    ) {
      continue;
    }

    const rawCode =
      typeof method === "string"
        ? method
        : method.code;

    const code =
      normalizeBackendPaymentMethod(rawCode);

    if (
      !isSupportedPaymentMethod(code) ||
      seen.has(code)
    ) {
      continue;
    }

    seen.add(code);

    result.push({
      code,

      label:
        getPaymentMethodLabel(code),

      requiresDetails:
        code === "CREDIT" ||
        method.requiresDetails === true,

      detailsPrompt:
        typeof method.detailsPrompt === "string"
          ? method.detailsPrompt.trim()
          : "",

      description:
        typeof method.description === "string"
          ? method.description.trim()
          : undefined,
    });
  }

  return result.sort(
    (first, second) =>
      SUPPORTED_PAYMENT_METHODS.indexOf(
        first.code
      ) -
      SUPPORTED_PAYMENT_METHODS.indexOf(
        second.code
      )
  );
}

// =====================================================
// REQUIRE SUPPORTED PAYMENT METHOD
// =====================================================

function requireSupportedPaymentMethod(method) {
  const validation = validatePaymentMethod(
    normalizeBackendPaymentMethod(method)
  );

  if (!validation.valid) {
    throw new ChatbotCheckoutApiError(
      validation.error,
      400,
      "UNSUPPORTED_PAYMENT_METHOD"
    );
  }

  return validation.value;
}

// =====================================================
// REQUIRE VERIFIED PAYMENT ELIGIBILITY
// =====================================================

function requireEligiblePaymentMethod(
  method,
  availableMethods
) {
  const validation =
    validateEligiblePaymentMethod(
      method,
      availableMethods
    );

  if (!validation.valid) {
    throw new ChatbotCheckoutApiError(
      validation.error,
      403,
      "PAYMENT_METHOD_NOT_ELIGIBLE"
    );
  }

  return validation.value;
}

// =====================================================
// EXISTING STRICT CREDIT MONEY VALIDATION
//
// Zero is a valid planned cash amount.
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

  const text = String(value).trim();

  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const [
    whole,
    fraction = "",
  ] = text.split(".");

  const amount = Number(whole);

  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    amount > 9999999999
  ) {
    return null;
  }

  const cents =
    amount * 100 +
    Number(
      fraction.padEnd(2, "0")
    );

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
// NORMALIZE CREDIT PAYMENT DETAILS
//
// This is a planned cash amount, not a confirmed
// cash payment.
// =====================================================

function normalizeCreditPaymentDetails(details) {
  const rawAmount = isRecord(details)
    ? details.creditCashAmount
    : details;

  const cents = creditMoneyToCents(
    rawAmount
  );

  if (cents === null) {
    throw new ChatbotCheckoutApiError(
      "Enter a valid cash amount in LKR, using no more " +
      "than two decimal places. Enter 0 for full credit.",
      400,
      "INVALID_CREDIT_CASH_AMOUNT"
    );
  }

  return {
    creditCashAmount:
      cents / 100,
  };
}

// =====================================================
// DEFAULT PAYMENT DETAILS PREPARATION
// =====================================================

async function defaultPreparePaymentDetails({
  method,
  details,
}) {
  if (method === "CREDIT") {
    return normalizeCreditPaymentDetails(
      details
    );
  }

  throw new ChatbotCheckoutApiError(
    "Additional payment information requires a configured payment adapter.",
    0,
    "INTEGRATION_REQUIRED"
  );
}

// =====================================================
// BUILD QUOTATION DELIVERY INFORMATION
// =====================================================

function buildQuoteDelivery(delivery) {
  if (!isRecord(delivery)) {
    throw new ChatbotCheckoutApiError(
      "Complete delivery information is required.",
      400,
      "INVALID_DELIVERY_DETAILS"
    );
  }

  const address = cleanText(
    delivery.address
  );

  const phone = cleanText(
    delivery.phone
  );

  const notes = cleanText(
    delivery.notes
  );

  const latitude = normalizeCoordinate(
    delivery.location?.latitude,
    -90,
    90
  );

  const longitude = normalizeCoordinate(
    delivery.location?.longitude,
    -180,
    180
  );

  if (
    !address ||
    !phone ||
    latitude === null ||
    longitude === null
  ) {
    throw new ChatbotCheckoutApiError(
      "A delivery address, contact number and valid GPS location are required.",
      400,
      "INVALID_DELIVERY_DETAILS"
    );
  }

  return {
    address,

    phone,

    notes,

    location: {
      latitude,
      longitude,
    },
  };
}

// =====================================================
// BUILD QUOTATION PAYMENT DETAILS
// =====================================================

function buildQuotePaymentDetails(
  method,
  details
) {
  if (method === "CREDIT") {
    return normalizeCreditPaymentDetails(
      details
    );
  }

  if (
    isRecord(details) &&
    details.creditCashAmount !== undefined &&
    details.creditCashAmount !== null
  ) {
    throw new ChatbotCheckoutApiError(
      "A credit cash amount is only permitted when Credit is selected.",
      400,
      "INVALID_PAYMENT_DETAILS"
    );
  }

  if (
    isRecord(details) &&
    Object.entries(details).some(
      ([key, value]) =>
        key !== "creditCashAmount" &&
        value !== null &&
        value !== undefined
    )
  ) {
    throw new ChatbotCheckoutApiError(
      "A custom quotation adapter is required for these additional payment details.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  return null;
}

// =====================================================
// DEFAULT ORDER QUOTATION REQUEST
//
// POST /api/wholesale/checkout/quote
// =====================================================

async function defaultQuoteOrder({
  token,
  items,
  delivery,
  paymentMethod,
  paymentDetails,
  request = factoryRequest,
}) {
  const body = {
    items: items.map((item) => ({
      productId: item.productId,

      flavour: item.flavour,

      quantity: item.quantity,
    })),

    delivery: buildQuoteDelivery(
      delivery
    ),

    paymentMethod,

    paymentDetails:
      buildQuotePaymentDetails(
        paymentMethod,
        paymentDetails
      ),
  };

  return request(
    ENDPOINTS.ORDER_QUOTE,
    {
      method: "POST",

      token,

      body,

      expectedStatus: 200,
    }
  );
}

// =====================================================
// VERIFY CREDIT QUOTATION BREAKDOWN
// =====================================================

function verifyCreditQuotation(
  response,
  totalCents,
  requestedPaymentDetails
) {
  const requestedDetails =
    normalizeCreditPaymentDetails(
      requestedPaymentDetails
    );

  const requestedCashCents =
    creditMoneyToCents(
      requestedDetails.creditCashAmount
    );

  const confirmedCashCents =
    creditMoneyToCents(
      response?.creditCashAmount
    );

  const confirmedCreditCents =
    creditMoneyToCents(
      response?.requestedCredit
    );

  if (
    requestedCashCents === null ||
    confirmedCashCents === null ||
    confirmedCreditCents === null ||
    confirmedCashCents > totalCents ||
    confirmedCashCents !== requestedCashCents ||
    confirmedCashCents +
      confirmedCreditCents !== totalCents
  ) {
    throw new ChatbotCheckoutApiError(
      "The backend could not verify the requested credit payment breakdown.",
      409,
      "INVALID_CREDIT_QUOTE"
    );
  }

  return {
    creditCashAmount:
      confirmedCashCents / 100,

    requestedCredit:
      confirmedCreditCents / 100,
  };
}

// =====================================================
// VALIDATE ORIGINAL ORDER REQUEST KEY
// =====================================================

function requireUuid(value) {
  const key = cleanText(value);

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      key
    )
  ) {
    throw new ChatbotCheckoutApiError(
      "A valid original order request key is required.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  return key;
}

// =====================================================
// SPLIT VERIFIED CUSTOMER FULL NAME
//
// Do not invent missing surname information.
// =====================================================

function splitCustomerName(fullName) {
  const parts = cleanText(fullName)
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length < 2) {
    return {
      firstName:
        parts[0] || "",

      lastName: "",
    };
  }

  return {
    firstName:
      parts[0],

    lastName:
      parts.slice(1).join(" "),
  };
}

// =====================================================
// RESOLVE EXISTING ORDER CUSTOMER DETAILS
// =====================================================

function resolveOrderCustomer({
  auth,
  checkout,
  profile = {},
}) {
  const customer =
    isRecord(checkout.customerDetails)
      ? checkout.customerDetails
      : {};

  const orderDetails =
    isRecord(checkout.orderDetails)
      ? checkout.orderDetails
      : {};

  const email = firstText(
    auth?.user?.email,
    auth?.email,
    profile.email,
    profile.user?.email
  );

  const profileEmail = firstText(
    profile.email,
    profile.user?.email
  );

  if (
    email &&
    profileEmail &&
    email.toLowerCase() !==
      profileEmail.toLowerCase()
  ) {
    throw new ChatbotCheckoutApiError(
      "The retrieved customer profile does not match the authenticated account.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  const name = splitCustomerName(
    firstText(
      profile.fullName,
      profile.user?.fullName,
      auth?.user?.fullName,
      auth?.user?.name
    )
  );

  return {
    email,

    shopName: firstText(
      checkout.shopName,
      orderDetails.shopName,
      customer.shopName,
      profile.shopName,
      profile.shop?.name
    ),

    firstName: firstText(
      checkout.firstName,
      orderDetails.firstName,
      customer.firstName,
      profile.firstName,
      profile.user?.firstName,
      name.firstName
    ),

    lastName: firstText(
      checkout.lastName,
      orderDetails.lastName,
      customer.lastName,
      profile.lastName,
      profile.user?.lastName,
      name.lastName
    ),
  };
}

// =====================================================
// RESOLVE EXISTING ORDER DELIVERY DETAILS
// =====================================================

function resolveOrderDelivery({
  checkout,
  profile = {},
}) {
  const delivery = buildQuoteDelivery(
    checkout.delivery
  );

  const source =
    checkout.delivery || {};

  const additionalLocation =
    isRecord(checkout.deliveryLocation)

      ? checkout.deliveryLocation

      : isRecord(
          checkout.orderDetails?.deliveryLocation
        )

        ? checkout.orderDetails.deliveryLocation

        : {};

  const savedLocation =
    isRecord(profile.deliveryLocation)

      ? profile.deliveryLocation

      : isRecord(profile.delivery)

        ? profile.delivery

        : {};

  const savedAddress = firstText(
    savedLocation.streetAddress,
    savedLocation.address,
    profile.streetAddress,
    profile.address
  );

  const sameSavedAddress =
    Boolean(savedAddress) &&
    savedAddress.toLowerCase() ===
      delivery.address.toLowerCase();

  const sameAdditionalAddress =
    firstText(
      additionalLocation.streetAddress,
      additionalLocation.address
    ).toLowerCase() ===
      delivery.address.toLowerCase();

  const city = firstText(
    source.city,

    checkout.city,

    sameAdditionalAddress
      ? additionalLocation.city
      : "",

    sameSavedAddress
      ? savedLocation.city
      : "",

    sameSavedAddress
      ? profile.city
      : ""
  );

  const province = firstText(
    source.province,

    checkout.province,

    sameAdditionalAddress
      ? additionalLocation.province
      : "",

    sameSavedAddress
      ? savedLocation.province
      : "",

    sameSavedAddress
      ? profile.province
      : ""
  );

  const postalCode = firstText(
    source.postalCode,

    checkout.postalCode,

    sameAdditionalAddress
      ? additionalLocation.postalCode
      : "",

    sameSavedAddress
      ? savedLocation.postalCode
      : "",

    sameSavedAddress
      ? profile.postalCode
      : ""
  );

  return {
    phone:
      delivery.phone,

    deliveryLocation: {
      streetAddress:
        delivery.address,

      city,

      province:
        province || null,

      postalCode:
        postalCode || null,

      latitude:
        delivery.location.latitude,

      longitude:
        delivery.location.longitude,

      deliveryInstructions:
        delivery.notes,
    },
  };
}

// =====================================================
// BUILD EXISTING WHOLESALE ORDER REQUEST
//
// Existing mandatory customer fields and
// request-key protection preserved.
// =====================================================

function buildWholesaleOrderRequest({
  auth,
  checkout,
  profile = {},
  items,
  paymentMethod,
  paymentDetails,
}) {
  const customer = resolveOrderCustomer({
    auth,
    checkout,
    profile,
  });

  const delivery = resolveOrderDelivery({
    checkout,
    profile,
  });

  const missingFields = [];

  if (!customer.shopName) {
    missingFields.push("shop name");
  }

  if (!customer.email) {
    missingFields.push("account email");
  }

  if (!customer.firstName) {
    missingFields.push("first name");
  }

  if (!customer.lastName) {
    missingFields.push("last name");
  }

  if (!delivery.deliveryLocation.city) {
    missingFields.push("delivery city");
  }

  if (missingFields.length) {
    throw new ChatbotCheckoutApiError(
      "Additional checkout information is required: " +
      missingFields.join(", ") +
      ".",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  const sameBillingAddress =
    checkout.sameBillingAddress ??
    checkout.orderDetails?.sameBillingAddress ??
    true;

  if (
    typeof sameBillingAddress !== "boolean"
  ) {
    throw new ChatbotCheckoutApiError(
      "Invalid billing address selection.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  const billingAddress =
    sameBillingAddress

      ? null

      : firstText(
          checkout.billingAddress,
          checkout.orderDetails?.billingAddress
        );

  if (
    !sameBillingAddress &&
    !billingAddress
  ) {
    throw new ChatbotCheckoutApiError(
      "Billing address is required.",
      0,
      "INTEGRATION_REQUIRED"
    );
  }

  const creditCashAmount =
    paymentMethod === "CREDIT"

      ? normalizeCreditPaymentDetails(
          paymentDetails
        ).creditCashAmount

      : null;

  return {
    requestKey:
      requireUuid(
        checkout.idempotencyKey
      ),

    shopName:
      customer.shopName,

    email:
      customer.email,

    phone:
      delivery.phone,

    firstName:
      customer.firstName,

    lastName:
      customer.lastName,

    deliveryLocation:
      delivery.deliveryLocation,

    paymentMethod:
      toStoredPaymentMethod(
        paymentMethod
      ),

    creditCashAmount,

    sameBillingAddress,

    billingAddress,

    purchaseOrderNumber:
      firstText(
        checkout.purchaseOrderNumber,
        checkout.orderDetails?.purchaseOrderNumber
      ) || null,

    orderNotes:
      firstText(
        checkout.orderNotes,
        checkout.orderDetails?.orderNotes
      ) || null,

    items: items.map((item) => ({
      productId:
        item.productId,

      selectedFlavour:
        item.flavour,

      quantity:
        item.quantity,
    })),
  };
}

// =====================================================
// VALIDATE ACTUAL ORDER ID
// =====================================================

function isValidOrderId(value) {
  if (typeof value === "number") {
    return (
      Number.isSafeInteger(value) &&
      value > 0
    );
  }

  if (typeof value === "string") {
    return /^[1-9]\d*$/.test(
      value.trim()
    );
  }

  return false;
}

// =====================================================
// NORMALIZE ACTUAL ORDER CONFIRMATION
//
// Do not mark placed=true until backend confirmation
// has been verified.
// =====================================================

function normalizeConfirmedOrder(
  response,
  expectedPaymentMethod
) {
  if (!isRecord(response)) {
    throw new ChatbotCheckoutApiError(
      "Order creation has not been confirmed by the backend.",
      0,
      "ORDER_NOT_CONFIRMED"
    );
  }

  const orderId =
    response.orderId ??
    response.id;

  if (
    response.success === false ||
    response.placed === false ||
    !isValidOrderId(orderId)
  ) {
    throw new ChatbotCheckoutApiError(
      "Order creation has not been confirmed by the backend.",
      0,
      "ORDER_NOT_CONFIRMED"
    );
  }

  const totalCents = moneyToCents(
    response.finalTotal ??
    response.totalAmount,
    false
  );

  if (
    totalCents === null ||
    totalCents <= 0
  ) {
    throw new ChatbotCheckoutApiError(
      "The backend did not return a valid saved order total.",
      0,
      "ORDER_NOT_CONFIRMED"
    );
  }

  const confirmedPaymentMethod =
    normalizeBackendPaymentMethod(
      response.paymentMethod
    );

  if (
    !isSupportedPaymentMethod(
      confirmedPaymentMethod
    ) ||
    confirmedPaymentMethod !==
      expectedPaymentMethod
  ) {
    throw new ChatbotCheckoutApiError(
      "The saved order payment method could not be verified.",
      0,
      "ORDER_NOT_CONFIRMED"
    );
  }

  return {
    ...response,

    orderId,

    orderNumber:
      response.orderNumber ??
      orderId,

    orderStatus:
      response.orderStatus ??
      response.status ??
      "",

    paymentStatus:
      response.paymentStatus ??
      "",

    paymentMethod:
      confirmedPaymentMethod,

    totalAmount:
      totalCents / 100,

    currency: "LKR",

    placed: true,
  };
}

// =====================================================
// CHECK LEGACY UNCONFIGURED ADAPTER
// =====================================================

function isMissingIntegration(error) {
  return (
    error?.code ===
      "INTEGRATION_REQUIRED" &&

    (
      error?.status == null ||
      error.status === 0
    )
  );
}

// =====================================================
// CREATE CHATBOT CHECKOUT API
//
// Existing custom adapters retain priority.
//
// NEW:
//
// mapRegistration is optional.
//
// If unavailable, defaultMapRegistration is used.
// =====================================================

export function createChatbotCheckoutApi(
  adapters = {}
) {
  const configuredAdapters =
    adapters || {};

  // ===================================================
  // EXISTING AUTHENTICATION ADAPTERS
  // ===================================================

  const normalizeAuth =
    typeof configuredAdapters.normalizeAuth ===
      "function"

      ? configuredAdapters.normalizeAuth

      : normalizeAuthResponse;

  const saveAuth =
    typeof configuredAdapters.persistAuth ===
      "function"

      ? configuredAdapters.persistAuth

      : persistChatbotAuth;

  // ===================================================
  // NEW: REGISTRATION ADAPTER
  //
  // MAIN REGISTRATION ERROR FIX.
  //
  // Previously:
  // requireAdapter(configuredAdapters,
  //                "mapRegistration")
  //
  // Now:
  // Use the custom mapper if supplied.
  // Otherwise use the built-in registration mapper.
  // ===================================================

  const mapRegistrationAdapter =
    typeof configuredAdapters.mapRegistration ===
      "function"

      ? configuredAdapters.mapRegistration

      : defaultMapRegistration;

  // ===================================================
  // EXISTING CUSTOMER CONTEXT ADAPTER
  // ===================================================

  const loadCustomerContextAdapter =
    typeof configuredAdapters.loadCustomerContext ===
      "function"

      ? configuredAdapters.loadCustomerContext

      : defaultLoadCustomerContext;

  // ===================================================
  // EXISTING CUSTOMER PROFILE ADAPTER
  // ===================================================

  const loadCustomerProfileAdapter =
    typeof configuredAdapters.loadCustomerProfile ===
      "function"

      ? configuredAdapters.loadCustomerProfile

      : defaultLoadCustomerProfile;

  // ===================================================
  // EXISTING PAYMENT DETAILS ADAPTER
  // ===================================================

  const preparePaymentDetailsAdapter =
    typeof configuredAdapters.preparePaymentDetails ===
      "function"

      ? configuredAdapters.preparePaymentDetails

      : defaultPreparePaymentDetails;

  // ===================================================
  // EXISTING ORDER QUOTATION ADAPTER
  // ===================================================

  const quoteOrderAdapter =
    typeof configuredAdapters.quoteOrder ===
      "function"

      ? configuredAdapters.quoteOrder

      : defaultQuoteOrder;

  // ===================================================
  // EXISTING PENDING ORDER PAYLOADS
  //
  // Preserve original order submission information
  // for uncertain submission retries.
  // ===================================================

  const pendingOrderRequests = new Map();

  // ===================================================
  // LOAD VERIFIED CUSTOMER CONTEXT
  // ===================================================

  async function loadVerifiedCustomerContext(auth) {
    const token =
      requireAuthenticatedSession(auth);

    let response;

    try {
      response =
        await loadCustomerContextAdapter({
          token,

          request:
            factoryRequest,
        });

    } catch (error) {
      if (
        loadCustomerContextAdapter !==
          defaultLoadCustomerContext &&
        isMissingIntegration(error)
      ) {
        response =
          await defaultLoadCustomerContext({
            token,

            request:
              factoryRequest,
          });
      } else {
        throw error;
      }
    }

    if (!isRecord(response)) {
      throw new ChatbotCheckoutApiError(
        "The backend returned invalid customer account information.",
        0,
        "INVALID_CUSTOMER_CONTEXT"
      );
    }

    const role = normalizeAccountRole(
      response.role
    );

    if (role !== "WHOLESALE") {
      throw new ChatbotCheckoutApiError(
        "A wholesale customer account is required.",
        403,
        "WHOLESALE_ACCOUNT_REQUIRED"
      );
    }

    if (response.enabled === false) {
      throw new ChatbotCheckoutApiError(
        "Your wholesale account is currently disabled.",
        403,
        "ACCOUNT_DISABLED"
      );
    }

    if (
      response.mustChangePassword === true
    ) {
      throw new ChatbotCheckoutApiError(
        "You must change your account password before ordering.",
        403,
        "PASSWORD_CHANGE_REQUIRED"
      );
    }

    if (response.canOrder !== true) {
      throw new ChatbotCheckoutApiError(
        "Your wholesale account is not currently eligible to place orders.",
        403,
        "ACCOUNT_NOT_ELIGIBLE"
      );
    }

    const paymentMethods =
      normalizePaymentMethods(
        response.paymentMethods
      );

    if (!paymentMethods.length) {
      throw new ChatbotCheckoutApiError(
        "No eligible payment methods are currently available.",
        0,
        "NO_ELIGIBLE_PAYMENT_METHODS"
      );
    }

    const customerName = cleanText(
      response.customerName
    );

    const delivery =
      isRecord(response.delivery)
        ? response.delivery
        : {};

    return {
      customerId:
        response.customerId,

      role,

      canOrder: true,

      enabled:
        response.enabled,

      mustChangePassword:
        response.mustChangePassword,

      customerName,

      delivery,

      paymentMethods,
    };
  }

  // ===================================================
  // EXISTING DEFAULT ACTUAL ORDER SUBMISSION
  //
  // POST /api/wholesale/checkout/confirm?quoteId=...
  // ===================================================

  async function defaultSubmitOrder({
    auth,
    token,
    checkout,
    items,
    paymentMethod,
    paymentDetails,
  }) {
    const requestKey = requireUuid(
      checkout.idempotencyKey
    );

    const quoteId = cleanText(
      checkout.quoteId
    );

    const accountEmail = firstText(
      auth?.user?.email,
      auth?.email
    ).toLowerCase();

    if (!quoteId) {
      throw new ChatbotCheckoutApiError(
        "A valid order quotation is required.",
        0,
        "INTEGRATION_REQUIRED"
      );
    }

    let pending =
      pendingOrderRequests.get(
        requestKey
      );

    // Preserve the original retry information.

    if (pending) {
      if (
        pending.quoteId !== quoteId ||
        pending.paymentMethod !== paymentMethod ||
        pending.accountEmail !== accountEmail
      ) {
        throw new ChatbotCheckoutApiError(
          "The original order submission information must be preserved.",
          409,
          "ORDER_RETRY_MISMATCH"
        );
      }

    } else {
      let body;

      try {
        body = buildWholesaleOrderRequest({
          auth,
          checkout,
          items,
          paymentMethod,
          paymentDetails,
        });

      } catch (error) {
        if (!isMissingIntegration(error)) {
          throw error;
        }

        let profile;

        try {
          profile =
            await loadCustomerProfileAdapter({
              token,

              request:
                factoryRequest,
            });

        } catch (profileError) {
          if (
            profileError?.status === 401 ||
            profileError?.status === 403
          ) {
            throw profileError;
          }

          if (
            loadCustomerProfileAdapter !==
              defaultLoadCustomerProfile &&
            isMissingIntegration(profileError)
          ) {
            profile =
              await defaultLoadCustomerProfile({
                token,

                request:
                  factoryRequest,
              });

          } else {
            throw new ChatbotCheckoutApiError(
              "Required customer profile information could not be retrieved. No order was submitted.",
              0,
              "INTEGRATION_REQUIRED"
            );
          }
        }

        body = buildWholesaleOrderRequest({
          auth,
          checkout,
          profile,
          items,
          paymentMethod,
          paymentDetails,
        });
      }

      if (pendingOrderRequests.size >= 32) {
        throw new ChatbotCheckoutApiError(
          "Please resolve existing order submissions before starting another order.",
          0,
          "INTEGRATION_REQUIRED"
        );
      }

      pending = {
        quoteId,

        paymentMethod,

        accountEmail,

        body: JSON.parse(
          JSON.stringify(body)
        ),
      };

      pendingOrderRequests.set(
        requestKey,
        pending
      );
    }

    const confirmationPath =
      `${ENDPOINTS.ORDER_CONFIRM}` +
      `?quoteId=${encodeURIComponent(
        pending.quoteId
      )}`;

    const response =
      await factoryRequest(
        confirmationPath,
        {
          method: "POST",

          token,

          body:
            pending.body,

          expectedStatus: 201,
        }
      );

    const order =
      normalizeConfirmedOrder(
        response,
        pending.paymentMethod
      );

    pendingOrderRequests.delete(
      requestKey
    );

    return order;
  }

  // ===================================================
  // RETURN EXISTING CHATBOT CHECKOUT API
  // ===================================================

  return {
    // =================================================
    // EXISTING AUTHENTICATION STORAGE
    // =================================================

    getStoredAuth,

    persistAuth:
      saveAuth,

    // =================================================
    // EXISTING PRODUCT SELECTION VALIDATION
    // =================================================

    async validateSelection(items) {
      const request =
        buildSelectionRequest(items);

      const response =
        await chatbotCheckoutRequest(
          ENDPOINTS.VALIDATE_SELECTION,
          {
            method: "POST",

            body:
              request,
          }
        );

      return validateVerifiedSelection(
        response,
        request.items
      );
    },

    // =================================================
    // EXISTING WHOLESALE CUSTOMER LOGIN
    // =================================================

    async login(credentials) {
      if (
        !credentials ||
        typeof credentials.email !== "string" ||
        !credentials.email.trim() ||
        typeof credentials.password !== "string" ||
        credentials.password.length === 0
      ) {
        throw new ChatbotCheckoutApiError(
          "Email and password are required.",
          400,
          "INVALID_LOGIN_CREDENTIALS"
        );
      }

      const payload =
        typeof configuredAdapters.mapLogin ===
          "function"

          ? configuredAdapters.mapLogin(
              credentials
            )

          : {
              email:
                credentials.email.trim(),

              password:
                credentials.password,
            };

      const response =
        await factoryRequest(
          ENDPOINTS.LOGIN,
          {
            method: "POST",

            body:
              payload,
          }
        );

      const auth = normalizeAuth(
        response
      );

      if (!getAuthToken(auth)) {
        throw new ChatbotCheckoutApiError(
          "Unable to establish a signed-in session.",
          0,
          "INVALID_AUTH_RESPONSE"
        );
      }

      requireAuthenticatedSession(
        auth
      );

      // Do not persist authentication until the
      // wholesale customer context is verified.

      return auth;
    },

    // =================================================
    // FIXED: WHOLESALE CUSTOMER REGISTRATION
    //
    // The custom mapRegistration adapter is no longer
    // mandatory.
    //
    // New accounts are created through:
    //
    // POST /api/auth/wholesale/register
    //
    // Registration does not require a JWT.
    //
    // No automatic retries or duplicate submissions.
    // =================================================

    async register(registrationDraft) {
      // -----------------------------------------------
      // VALIDATE REGISTRATION CONTAINER
      // -----------------------------------------------

      if (!isRecord(registrationDraft)) {
        throw new ChatbotCheckoutApiError(
          "Complete wholesale registration details are required.",
          400,
          "INVALID_REGISTRATION_DETAILS"
        );
      }

      // -----------------------------------------------
      // MAP REGISTRATION DATA
      //
      // Existing custom adapters remain supported.
      // The default mapper is used when no custom
      // adapter has been configured.
      // -----------------------------------------------

      const mappedRegistration =
        await mapRegistrationAdapter(
          registrationDraft
        );

      if (!isRecord(mappedRegistration)) {
        throw new ChatbotCheckoutApiError(
          "The registration request could not be prepared correctly.",
          400,
          "INVALID_REGISTRATION_PAYLOAD"
        );
      }

      // -----------------------------------------------
      // PREVENT UNNECESSARY PRIVATE FIELD SUBMISSION
      // -----------------------------------------------

      const payload = {
        ...mappedRegistration,
      };

      delete payload.confirmPassword;
      delete payload.currentPassword;
      delete payload.newPassword;

      // -----------------------------------------------
      // VERIFY MAPPED ACCOUNT CREDENTIALS
      // -----------------------------------------------

      if (
        typeof payload.email !== "string" ||
        !payload.email.trim() ||
        typeof payload.password !== "string" ||
        payload.password.length === 0
      ) {
        throw new ChatbotCheckoutApiError(
          "A valid email address and password are required for registration.",
          400,
          "INVALID_REGISTRATION_CREDENTIALS"
        );
      }

      // -----------------------------------------------
      // SEND REGISTRATION TO MAIN SPRING BOOT BACKEND
      //
      // NOT the chatbot microservice.
      //
      // No Authorization header is required.
      // -----------------------------------------------

      const response =
        await factoryRequest(
          ENDPOINTS.REGISTER,
          {
            method: "POST",

            body:
              payload,
          }
        );

      // -----------------------------------------------
      // CHECK EXPLICIT BACKEND FAILURE
      //
      // The request helper has already rejected
      // unsuccessful HTTP response statuses.
      // -----------------------------------------------

      if (
        response?.success === false ||
        response?.registered === false ||
        response?.data?.success === false ||
        response?.data?.registered === false
      ) {
        throw new ChatbotCheckoutApiError(
          "Wholesale registration could not be completed.",
          400,
          "REGISTRATION_FAILED"
        );
      }

      // -----------------------------------------------
      // NORMALIZE OPTIONAL AUTHENTICATION RESPONSE
      //
      // Some registration endpoints create the account
      // without automatically signing in the customer.
      //
      // Do not require a JWT for successful registration.
      // -----------------------------------------------

      const auth =
        normalizeAuth(response);

      const approvalRequired =
        response?.approvalRequired === true ||
        response?.data?.approvalRequired === true;

      // -----------------------------------------------
      // RETURN EXISTING REGISTRATION CONTRACT
      //
      // useChatbotRegistration.js expects:
      //
      // registered: true
      //
      // No raw registration payload or password is
      // returned to the chatbot conversation.
      // -----------------------------------------------

      return {
        registered: true,

        auth:
          auth || null,

        approvalRequired,
      };
    },

    // =================================================
    // EXISTING AUTHENTICATED CUSTOMER CONTEXT
    // =================================================

    async loadCustomerContext(auth) {
      return loadVerifiedCustomerContext(
        auth
      );
    },

    // =================================================
    // EXISTING PAYMENT DETAILS PREPARATION
    //
    // Credit functionality preserved.
    // =================================================

    async preparePaymentDetails(
      auth,
      method,
      details
    ) {
      const token =
        requireAuthenticatedSession(auth);

      const supportedMethod =
        requireSupportedPaymentMethod(
          method
        );

      const customer =
        await loadVerifiedCustomerContext(
          auth
        );

      const paymentMethod =
        requireEligiblePaymentMethod(
          supportedMethod,
          customer.paymentMethods
        );

      const normalizedDetails =
        paymentMethod === "CREDIT"

          ? {
              ...(
                isRecord(details)
                  ? details
                  : {}
              ),

              ...normalizeCreditPaymentDetails(
                details
              ),
            }

          : details;

      let prepared;

      try {
        prepared =
          await preparePaymentDetailsAdapter({
            token,

            method:
              paymentMethod,

            details:
              normalizedDetails,

            request:
              factoryRequest,
          });

      } catch (error) {
        if (
          paymentMethod === "CREDIT" &&
          preparePaymentDetailsAdapter !==
            defaultPreparePaymentDetails &&
          isMissingIntegration(error)
        ) {
          prepared =
            await defaultPreparePaymentDetails({
              method:
                paymentMethod,

              details:
                normalizedDetails,
            });

        } else {
          throw error;
        }
      }

      if (paymentMethod === "CREDIT") {
        const verified =
          normalizeCreditPaymentDetails(
            prepared
          );

        if (
          creditMoneyToCents(
            verified.creditCashAmount
          ) !==
          creditMoneyToCents(
            normalizedDetails.creditCashAmount
          )
        ) {
          throw new ChatbotCheckoutApiError(
            "The prepared credit amount does not match the entered cash amount.",
            409,
            "CREDIT_AMOUNT_MISMATCH"
          );
        }

        return {
          ...(
            isRecord(prepared)
              ? prepared
              : {}
          ),

          ...verified,
        };
      }

      return prepared;
    },

    // =================================================
    // EXISTING FINAL ORDER QUOTATION
    //
    // POST /api/wholesale/checkout/quote
    // =================================================

    async quoteOrder(
      auth,
      checkout
    ) {
      const token =
        requireAuthenticatedSession(
          auth
        );

      if (!isRecord(checkout)) {
        throw new ChatbotCheckoutApiError(
          "Complete checkout details are required.",
          400,
          "INVALID_ORDER_QUOTE"
        );
      }

      const supportedMethod =
        requireSupportedPaymentMethod(
          checkout.paymentMethod
        );

      const customer =
        await loadVerifiedCustomerContext(
          auth
        );

      const paymentMethod =
        requireEligiblePaymentMethod(
          supportedMethod,
          customer.paymentMethods
        );

      const currentPaymentConfiguration =
        customer.paymentMethods.find(
          (method) =>
            method.code === paymentMethod
        );

      if (
        currentPaymentConfiguration?.requiresDetails &&
        !isRecord(checkout.paymentDetails)
      ) {
        throw new ChatbotCheckoutApiError(
          "Additional payment information is required for the selected payment method.",
          400,
          "PAYMENT_DETAILS_REQUIRED"
        );
      }

      const paymentDetails =
        paymentMethod === "CREDIT"

          ? {
              ...checkout.paymentDetails,

              ...normalizeCreditPaymentDetails(
                checkout.paymentDetails
              ),
            }

          : checkout.paymentDetails;

      const selectedItems =
        buildSelectionRequest(
          checkout.items
        ).items;

      const quoteArguments = {
        token,

        items:
          selectedItems,

        delivery:
          checkout.delivery,

        paymentMethod,

        paymentDetails,

        request:
          factoryRequest,
      };

      let response;

      let usedDefaultQuote =
        quoteOrderAdapter ===
        defaultQuoteOrder;

      try {
        response =
          await quoteOrderAdapter(
            quoteArguments
          );

      } catch (error) {
        if (
          quoteOrderAdapter !==
            defaultQuoteOrder &&
          isMissingIntegration(error)
        ) {
          usedDefaultQuote = true;

          response =
            await defaultQuoteOrder(
              quoteArguments
            );

        } else {
          throw error;
        }
      }

      const quoteId = cleanText(
        response?.quoteId
      );

      const totalCents = moneyToCents(
        response?.totalAmount,
        false
      );

      if (
        !quoteId ||
        response?.currency !== "LKR" ||
        totalCents === null ||
        totalCents <= 0 ||
        !Number.isSafeInteger(totalCents) ||
        totalCents > MAX_MONEY_CENTS
      ) {
        throw new ChatbotCheckoutApiError(
          "The backend could not verify the final order amount.",
          0,
          "INVALID_ORDER_QUOTE"
        );
      }

      if (
        usedDefaultQuote ||
        (
          response.paymentMethod !== undefined &&
          response.paymentMethod !== null
        )
      ) {
        const quotedPaymentMethod =
          normalizeBackendPaymentMethod(
            response.paymentMethod
          );

        if (
          quotedPaymentMethod !==
          paymentMethod
        ) {
          throw new ChatbotCheckoutApiError(
            "The verified order quotation contains an unexpected payment method.",
            409,
            "PAYMENT_METHOD_MISMATCH"
          );
        }
      }

      if (
        usedDefaultQuote ||
        response.expiresAt != null
      ) {
        if (
          typeof response.expiresAt !== "string" ||
          !Number.isFinite(
            Date.parse(response.expiresAt)
          )
        ) {
          throw new ChatbotCheckoutApiError(
            "The backend returned invalid quotation expiration information.",
            0,
            "INVALID_ORDER_QUOTE"
          );
        }
      }

      let creditInformation = {};

      if (paymentMethod === "CREDIT") {
        creditInformation =
          verifyCreditQuotation(
            response,
            totalCents,
            paymentDetails
          );

      } else if (usedDefaultQuote) {
        if (
          response.creditCashAmount != null ||
          response.requestedCredit != null
        ) {
          throw new ChatbotCheckoutApiError(
            "The quotation contains unexpected credit information.",
            409,
            "INVALID_ORDER_QUOTE"
          );
        }
      }

      return {
        ...response,

        quoteId,

        paymentMethod,

        totalAmount:
          totalCents / 100,

        ...creditInformation,
      };
    },

    // =================================================
    // EXISTING ACTUAL WHOLESALE ORDER SUBMISSION
    //
    // POST /api/wholesale/checkout/confirm
    //
    // Existing custom adapters and duplicate-order
    // protection preserved.
    // =================================================

    async submitOrder(
      auth,
      checkout
    ) {
      const token =
        requireAuthenticatedSession(
          auth
        );

      if (
        !isRecord(checkout) ||
        !cleanText(checkout.quoteId) ||
        !cleanText(checkout.idempotencyKey)
      ) {
        throw new ChatbotCheckoutApiError(
          "A confirmed order quote is required.",
          400,
          "INVALID_ORDER_QUOTE"
        );
      }

      const paymentMethod =
        requireSupportedPaymentMethod(
          checkout.paymentMethod
        );

      const paymentDetails =
        paymentMethod === "CREDIT"

          ? {
              ...(
                isRecord(checkout.paymentDetails)
                  ? checkout.paymentDetails
                  : {}
              ),

              ...normalizeCreditPaymentDetails(
                checkout.paymentDetails
              ),
            }

          : checkout.paymentDetails;

      const items =
        buildSelectionRequest(
          checkout.items
        ).items;

      let response;

      // Preserve custom submitOrder adapters.
      // Never retry through another adapter after
      // an uncertain custom submission.

      if (
        typeof configuredAdapters.submitOrder ===
        "function"
      ) {
        response =
          await configuredAdapters.submitOrder({
            token,

            quoteId:
              checkout.quoteId,

            idempotencyKey:
              checkout.idempotencyKey,

            items,

            delivery:
              checkout.delivery,

            paymentMethod,

            paymentDetails,

            request:
              factoryRequest,
          });

      } else {
        response =
          await defaultSubmitOrder({
            auth,
            token,
            checkout,
            items,
            paymentMethod,
            paymentDetails,
          });
      }

      const orderId =
        response?.orderId ??
        response?.id;

      if (
        response?.success === false ||
        response?.placed !== true ||
        !isValidOrderId(orderId)
      ) {
        throw new ChatbotCheckoutApiError(
          "Order creation has not been confirmed by the backend.",
          0,
          "ORDER_NOT_CONFIRMED"
        );
      }

      return {
        ...response,

        orderId,
      };
    },
  };
}