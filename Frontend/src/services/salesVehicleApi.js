/**
 * SALES VEHICLE API SERVICE
 * Seventeen Ice Cream Management System
 *
 * Frontend: React + Vite
 * Backend: Spring Boot
 *
 * Existing API methods and routes preserved.
 *
 * PAYMENT REQUIREMENTS:
 *
 * CASH:
 * Full outstanding amount must be received in cash.
 *
 * CREDIT:
 * Partial or full cash payments are permitted.
 *
 * CHEQUE:
 * Cheque must cover the full outstanding amount.
 *
 * BANK TRANSFER:
 * Sales Manager can only view payment status.
 *
 * Bank transfer approval belongs to Admin.
 */

// ==========================================
// 1. API CONFIGURATION
// ==========================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const AUTH_KEY = "seventeen_auth";

const MAX_FILE_SIZE = 5_000_000;

const MAX_PAYMENT_AMOUNT = 9999999999.99;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

// ==========================================
// 2. READ JWT AUTHENTICATION
//
// Existing sessionStorage authentication
// preserved.
// ==========================================

function getToken() {
  try {
    const stored =
      sessionStorage.getItem(AUTH_KEY);

    if (!stored) return null;

    const auth = JSON.parse(stored);

    const token =
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      null;

    if (typeof token !== "string") {
      return null;
    }

    return (
      token
        .trim()
        .replace(/^Bearer\s+/i, "") ||
      null
    );

  } catch (error) {
    console.error(
      "Unable to read authentication:",
      error
    );

    return null;
  }
}

// ==========================================
// 3. CREATE API ERROR
//
// Existing Error behaviour preserved.
//
// Additional fields allow React components
// to identify backend HTTP failures.
// ==========================================

function createApiError(
  message,
  status = null,
  data = null
) {
  const error = new Error(message);

  error.name = "SalesVehicleApiError";

  error.status = status;

  error.data = data;

  return error;
}

// ==========================================
// 4. HANDLE BACKEND ERRORS
// ==========================================

function getErrorMessage(data, status) {
  const backendMessage =
    data !== null &&
    typeof data === "object"
      ? data.message ||
        data.detail ||
        data.error
      : typeof data === "string"
        ? data
        : null;

  if (status === 401) {
    return (
      "Your login session has expired. " +
      "Please sign in again."
    );
  }

  if (status === 403) {
    return (
      backendMessage ||
      "Access denied. You are not authorized " +
      "for this operation."
    );
  }

  if (status === 404) {
    return (
      backendMessage ||
      "The requested API endpoint or record " +
      "was not found."
    );
  }

  if (status === 409) {
    return (
      backendMessage ||
      "This operation conflicts with the current " +
      "order, payment or vehicle state. " +
      "Refresh the latest information."
    );
  }

  if (status === 400) {
    return (
      backendMessage ||
      "Invalid request. Please check " +
      "the entered information."
    );
  }

  if (status === 413) {
    return (
      "The uploaded payment proof exceeds " +
      "the maximum permitted file size."
    );
  }

  if (status === 415) {
    return (
      "Unsupported payment proof file type. " +
      "Upload a JPG, PNG or PDF file."
    );
  }

  if (status === 422) {
    return (
      backendMessage ||
      "The payment does not satisfy the " +
      "required payment conditions."
    );
  }

  if (status === 429) {
    return (
      backendMessage ||
      "Too many requests. Please try again shortly."
    );
  }

  return (
    backendMessage ||
    `Request failed (HTTP ${status}).`
  );
}

// ==========================================
// 5. PARSE BACKEND RESPONSE
//
// Existing JSON, text and empty response
// handling preserved.
// ==========================================

async function parseResponse(response) {
  const raw = await response.text();

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);

  } catch {
    return raw;
  }
}

// ==========================================
// 6. COMMON API REQUEST
//
// Supports:
//
// - Existing vehicle requests.
// - Sales session requests.
// - Inventory and order requests.
// - JSON payment submissions.
// - Multipart cheque uploads.
//
// No automatic retry of payment operations.
// ==========================================

async function request(
  path,
  options = {}
) {
  const token = getToken();

  if (!token) {
    throw createApiError(
      "Your login session has expired. " +
      "Please log in again.",
      401
    );
  }

  const {
    headers: customHeaders = {},
    ...fetchOptions
  } = options;

  const headers = new Headers(
    customHeaders
  );

  // Attach authenticated JWT.

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  if (!headers.has("Accept")) {
    headers.set(
      "Accept",
      "application/json"
    );
  }

  // ========================================
  // MULTIPART REQUEST HANDLING
  //
  // Browser generates multipart boundaries.
  // ========================================

  if (
    fetchOptions.body instanceof FormData
  ) {
    headers.delete("Content-Type");

  } else if (
    fetchOptions.body != null &&
    !headers.has("Content-Type")
  ) {
    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE}${path}`,
      {
        ...fetchOptions,

        headers,
      }
    );

  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }

    // Do not automatically retry financial
    // requests after network failures.

    throw createApiError(
      "Cannot connect to the sales API. " +
      "Check that your Spring Boot backend " +
      "or API Gateway is running."
    );
  }

  const data =
    await parseResponse(response);

  if (!response.ok) {
    throw createApiError(
      getErrorMessage(
        data,
        response.status
      ),

      response.status,

      data
    );
  }

  return data;
}

// ==========================================
// 7. VALIDATE DATABASE IDs
// ==========================================

function validId(value, label = "ID") {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    throw new Error(
      `Please provide a valid ${label}.`
    );
  }

  const raw =
    String(value).trim();

  const id = Number(raw);

  if (
    !/^\d+$/.test(raw) ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      `Please provide a valid ${label}.`
    );
  }

  return id;
}

// ==========================================
// 8. CONVERT MONEY TO INTEGER CENTS
//
// Used only for strict monetary validation.
//
// Missing financial values remain unknown.
//
// No invoice balance calculation.
// ==========================================

function toCents(value) {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  const raw =
    String(value).trim();

  if (
    !/^\d+(\.\d{1,2})?$/.test(raw)
  ) {
    return null;
  }

  const amount = Number(raw);

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > MAX_PAYMENT_AMOUNT
  ) {
    return null;
  }

  const cents =
    Math.round(amount * 100);

  if (!Number.isSafeInteger(cents)) {
    return null;
  }

  return cents;
}

// ==========================================
// 9. VALIDATE PAYMENT AMOUNT
//
// Existing positive amount validation.
//
// Supports a maximum of two decimal places.
// ==========================================

function validAmount(value) {
  const cents =
    toCents(value);

  if (
    cents === null ||
    cents <= 0
  ) {
    throw new Error(
      "Enter a valid positive payment amount " +
      "with at most two decimal places."
    );
  }

  return (cents / 100).toFixed(2);
}

// ==========================================
// 10. VALIDATE PAYMENT RECEIPT KEY
//
// Existing receipt UUID requirement retained.
//
// The caller supplies the UUID.
//
// Never generate a new UUID automatically
// when retrying the same payment.
// ==========================================

function validReceiptKey(receiptKey) {
  if (
    typeof receiptKey !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(receiptKey)
  ) {
    throw new Error(
      "A valid payment receipt key is required."
    );
  }

  return receiptKey.toLowerCase();
}

// ==========================================
// 11. NORMALIZE PAYMENT METHOD
// ==========================================

function normalizePaymentMethod(value) {
  const method = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  switch (method) {
    case "BANK":
    case "BANK_TRANSFER":
      return "BANK_TRANSFER";

    case "CASH":
      return "CASH";

    case "CREDIT":
      return "CREDIT";

    case "CHECK":
    case "CHEQUE":
      return "CHEQUE";

    default:
      return method;
  }
}

// ==========================================
// 12. NORMALIZE PAYMENT STATUS
// ==========================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// ==========================================
// 13. VALIDATE PAYMENT PROOF FILE
//
// Existing cheque proof functionality
// retained.
//
// Supported formats:
//
// JPG
// JPEG
// PNG
// PDF
//
// Maximum size: 5 MB.
//
// Backend validates actual file signatures.
// ==========================================

function validatePaymentProof(file) {
  if (
    typeof File === "undefined" ||
    !(file instanceof File)
  ) {
    throw new Error(
      "Please select a payment proof file."
    );
  }

  if (file.size <= 0) {
    throw new Error(
      "The selected payment proof is empty."
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      "Payment proof must not exceed 5 MB."
    );
  }

  const fileType = String(
    file.type || ""
  ).toLowerCase();

  const validExtension =
    /\.(jpg|jpeg|png|pdf)$/i.test(
      file.name || ""
    );

  if (
    !validExtension ||
    (
      fileType &&
      !ALLOWED_FILE_TYPES.includes(fileType)
    )
  ) {
    throw new Error(
      "Upload a JPG, JPEG, PNG or PDF file."
    );
  }

  return file;
}

// ==========================================
// 14. PREPARE PAYMENT PROOF UPLOAD
//
// Existing multipart field names preserved:
//
// receiptKey
// amount
// file
// ==========================================

function paymentForm(
  amount,
  file,
  receiptKey
) {
  const validFile =
    validatePaymentProof(file);

  const normalizedAmount =
    validAmount(amount);

  const normalizedReceiptKey =
    validReceiptKey(receiptKey);

  const form = new FormData();

  form.append(
    "receiptKey",
    normalizedReceiptKey
  );

  form.append(
    "amount",
    normalizedAmount
  );

  form.append(
    "file",
    validFile
  );

  return form;
}

// ==========================================
// 15. DOWNLOAD PRIVATE PAYMENT PROOF
//
// Retained for authorized non-bank proof
// functionality.
//
// Spring Boot must deny Sales Manager
// access to BANK_TRANSFER proofs.
//
// No bank slip approval or download
// functionality is added.
// ==========================================

async function downloadProof(path) {
  const token = getToken();

  if (!token) {
    throw createApiError(
      "Please log in again.",
      401
    );
  }

  let response;

  try {
    response = await fetch(
      `${API_BASE}${path}`,
      {
        method: "GET",

        headers: {
          Authorization: `Bearer ${token}`,

          Accept: "*/*",
        },

        cache: "no-store",
      }
    );

  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }

    throw createApiError(
      "Cannot connect to the payment server."
    );
  }

  if (!response.ok) {
    const data =
      await parseResponse(response);

    if (response.status === 403) {
      throw createApiError(
        "You cannot access this payment proof.",

        response.status,

        data
      );
    }

    if (response.status === 401) {
      throw createApiError(
        "Please log in again.",

        response.status,

        data
      );
    }

    throw createApiError(
      "Unable to download payment proof.",

      response.status,

      data
    );
  }

  const blob =
    await response.blob();

  if (
    !(blob instanceof Blob) ||
    blob.size === 0
  ) {
    throw createApiError(
      "No payment proof file was returned."
    );
  }

  return blob;
}

// ==========================================
// 16. NORMALIZE BOOLEAN VALUES
//
// Existing functionality preserved.
// ==========================================

function toBoolean(value) {
  if (value === true || value === 1) {
    return true;
  }

  if (value === false || value === 0) {
    return false;
  }

  const normalized = String(
    value ?? ""
  ).trim().toLowerCase();

  return (
    normalized === "true" ||
    normalized === "1"
  );
}

// ==========================================
// 17. NORMALIZE VEHICLE RECORD
//
// Existing functionality preserved.
// ==========================================

function normalizeVehicle(vehicle) {
  if (
    !vehicle ||
    typeof vehicle !== "object"
  ) {
    throw new Error(
      "Invalid vehicle information returned " +
      "by Spring Boot."
    );
  }

  const rawId =
    vehicle.id ??
    vehicle.vehicleId ??
    vehicle.vehicle_id;

  return {
    ...vehicle,

    id: validId(
      rawId,
      "vehicle ID"
    ),

    vehicleNumber:
      vehicle.vehicleNumber ??
      vehicle.vehicle_number ??
      "Unknown Vehicle",

    status: String(
      vehicle.status ?? "UNKNOWN"
    ).toUpperCase(),

    occupied: toBoolean(
      vehicle.occupied
    ),

    selectedByMe: toBoolean(
      vehicle.selectedByMe ??
      vehicle.selected_by_me
    ),
  };
}

// ==========================================
// 18. NORMALIZE CURRENT SALES SESSION
//
// Existing functionality preserved.
// ==========================================

function normalizeSession(data) {
  if (
    !data ||
    typeof data !== "object"
  ) {
    return {
      active: false,

      vehicleId: null,

      vehicleNumber: "",
    };
  }

  const rawVehicleId =
    data.vehicleId ??
    data.vehicle_id ??
    data.vehicle?.id;

  const numericId =
    Number(rawVehicleId);

  const validVehicleId =
    rawVehicleId !== null &&
    rawVehicleId !== undefined &&
    rawVehicleId !== "" &&
    Number.isSafeInteger(numericId) &&
    numericId > 0;

  const active =
    toBoolean(data.active) &&
    validVehicleId;

  return {
    ...data,

    active,

    vehicleId:
      active ? numericId : null,

    vehicleNumber:
      data.vehicleNumber ??
      data.vehicle_number ??
      data.vehicle?.vehicleNumber ??
      "",
  };
}

// ==========================================
// 19. GET AVAILABLE SALES VEHICLES
//
// Existing endpoint preserved.
// ==========================================

async function getVehicles() {
  const data = await request(
    "/api/sales/vehicles"
  );

  if (!Array.isArray(data)) {
    throw new Error(
      "Spring Boot did not return " +
      "a valid vehicle list."
    );
  }

  return data.map(normalizeVehicle);
}

// ==========================================
// 20. GET CURRENT SALES SESSION
//
// Existing endpoint preserved.
// ==========================================

async function getCurrentSession() {
  const data = await request(
    "/api/sales/sessions/current"
  );

  if (
    data !== null &&
    (
      typeof data !== "object" ||
      Array.isArray(data)
    )
  ) {
    throw new Error(
      "Spring Boot returned an invalid " +
      "sales session."
    );
  }

  return normalizeSession(data);
}

// ==========================================
// 21. SELECT SALES VEHICLE
//
// Existing endpoint and request preserved.
// ==========================================

async function selectVehicle(vehicleId) {
  const id = validId(
    vehicleId,
    "vehicle ID"
  );

  return request(
    "/api/sales/sessions",
    {
      method: "POST",

      body: JSON.stringify({
        vehicleId: id,
      }),
    }
  );
}

// ==========================================
// 22. END CURRENT SALES SESSION
//
// Existing endpoint preserved.
// ==========================================

async function endSession() {
  return request(
    "/api/sales/sessions/current/end",
    {
      method: "POST",
    }
  );
}

// ==========================================
// 23. GET SALES VEHICLE INVENTORY
//
// Existing functionality preserved.
// ==========================================

async function getInventory(vehicleId) {
  const id = validId(
    vehicleId,
    "vehicle ID"
  );

  const data = await request(
    `/api/sales/vehicles/${id}/inventory`
  );

  if (!Array.isArray(data)) {
    throw new Error(
      "Spring Boot did not return " +
      "a valid inventory list."
    );
  }

  return data;
}

// ==========================================
// 24. GET VEHICLE WHOLESALE ORDERS
//
// Existing functionality preserved.
// ==========================================

async function getOrders(vehicleId) {
  const id = validId(
    vehicleId,
    "vehicle ID"
  );

  const data = await request(
    `/api/sales/vehicles/${id}/orders`
  );

  if (!Array.isArray(data)) {
    throw new Error(
      "Spring Boot did not return " +
      "a valid order list."
    );
  }

  return data;
}

// ==========================================
// 25. GET TODAY'S CONFIRMED CASH
//
// Only confirmed physical cash should
// be included in Today's Cash.
//
// Bank transfers are not physical cash.
//
// Cheque submissions are not physical cash.
//
// Existing reporting endpoint preserved.
//
// No additional cash collection is created
// by this API method.
// ==========================================

async function getTodaysCash() {
  return request(
    "/api/sales/cash/today"
  );
}

// ==========================================
// 26. VALIDATE PAYMENT SUMMARY RESPONSE
//
// Existing backend fields:
//
// orderId
// checkoutMethod
// orderTotal
// confirmedPaid
// remainingBalance
// plannedCash
// requestedCredit
// paymentStatus
// receipts
//
// Do not independently calculate balances.
// ==========================================

function validatePaymentSummary(
  data,
  orderId
) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw createApiError(
      "Invalid wholesale payment summary " +
      "returned by Spring Boot."
    );
  }

  if (
    data.orderId != null &&
    String(data.orderId) !==
      String(orderId)
  ) {
    throw createApiError(
      "The server returned payment information " +
      "for another wholesale order."
    );
  }

  if (!Array.isArray(data.receipts)) {
    throw createApiError(
      "Wholesale payment receipt information " +
      "is unavailable."
    );
  }

  return data;
}

// ==========================================
// 27. GET WHOLESALE PAYMENT SUMMARY
//
// Used by:
//
// SalesManagerDashboard.jsx
// WholesalePaymentPanel.jsx
//
// Actual payment information:
//
// - Order total.
// - Confirmed paid amount.
// - Remaining balance.
// - Payment method.
// - Planned cash.
// - Requested credit.
// - Payment history.
// - Admin approval status.
//
// Bank transfer status remains read-only.
//
// Existing function name and endpoint
// preserved.
//
// Optional signal supports future
// AbortController integration.
// ==========================================

async function getPaymentSummary(
  orderId,
  options = {}
) {
  const id = validId(
    orderId,
    "order ID"
  );

  const data = await request(
    `/api/sales/payments/orders/${id}`,
    {
      method: "GET",

      cache: "no-store",

      signal: options?.signal,
    }
  );

  return validatePaymentSummary(
    data,
    id
  );
}

// ==========================================
// 28. CHECK CHEQUE RECEIPT
// ==========================================

function isChequeReceipt(receipt) {
  return (
    normalizePaymentMethod(
      receipt?.method ??
      receipt?.paymentMethod
    ) === "CHEQUE"
  );
}

// ==========================================
// 29. CHECK EXISTING PENDING CHEQUE
//
// Prevent another cheque submission when
// a cheque is already awaiting:
//
// - Admin review.
// - Admin approval.
// - Bank clearance.
// ==========================================

function hasPendingCheque(summary) {
  if (!Array.isArray(summary?.receipts)) {
    throw createApiError(
      "Unable to verify existing cheque receipts."
    );
  }

  return summary.receipts.some(
    (receipt) =>
      isChequeReceipt(receipt) &&
      [
        "PENDING",
        "PENDING_REVIEW",
        "APPROVED",
        "VERIFIED",
      ].includes(
        normalizeStatus(
          receipt?.status
        )
      )
  );
}

// ==========================================
// 30. FIND EXISTING RECEIPT BY UUID
//
// If the backend exposes receiptKey,
// recognize an identical payment retry.
//
// This is only an additional frontend check.
//
// Backend idempotency remains authoritative.
// ==========================================

function findReceiptByKey(
  summary,
  receiptKey
) {
  if (!Array.isArray(summary?.receipts)) {
    return null;
  }

  const key =
    String(receiptKey ?? "")
      .trim()
      .toLowerCase();

  if (!key) {
    return null;
  }

  return (
    summary.receipts.find(
      (receipt) => {
        const existingKey = String(
          receipt?.receiptKey ??
          receipt?.receipt_key ??
          ""
        )
          .trim()
          .toLowerCase();

        return (
          existingKey !== "" &&
          existingKey === key
        );
      }
    ) || null
  );
}

// ==========================================
// 31. VALIDATE COMMON PAYMENT CONDITIONS
//
// Uses actual backend summary.
//
// No frontend calculation:
//
// orderTotal - confirmedPaid
//
// Delivery completion remains enforced
// by Spring Boot.
//
// If deliveryStatus is available in the
// summary, validate it here as well.
// ==========================================

function validateCommonPaymentConditions(
  summary
) {
  if (
    summary.deliveryStatus != null &&
    normalizeStatus(
      summary.deliveryStatus
    ) !== "DELIVERED"
  ) {
    throw createApiError(
      "Payment collection becomes available " +
      "only after the order has been delivered.",
      409
    );
  }

  const status =
    normalizeStatus(
      summary.paymentStatus
    );

  if (status === "OVERPAID") {
    throw createApiError(
      "An overpayment has already been recorded " +
      "for this wholesale order. Contact Admin " +
      "before collecting another payment.",
      409
    );
  }

  if (status === "PAID") {
    throw createApiError(
      "This wholesale order has already " +
      "been fully paid.",
      409
    );
  }

  const remainingCents =
    toCents(
      summary.remainingBalance
    );

  if (remainingCents === null) {
    throw createApiError(
      "The current outstanding order balance " +
      "is unavailable. Refresh payment details.",
      409
    );
  }

  if (remainingCents === 0) {
    throw createApiError(
      "This wholesale order is fully paid. " +
      "No additional payment is required.",
      409
    );
  }

  return remainingCents;
}

// ==========================================
// 32. VALIDATE CASH COLLECTION
//
// CASH:
//
// Full outstanding amount is mandatory.
//
// CREDIT:
//
// Partial or full cash payment is permitted.
//
// BANK TRANSFER / CHEQUE:
//
// Cannot record cash through this endpoint.
// ==========================================

function validateCashCollection(
  summary,
  amount
) {
  const method =
    normalizePaymentMethod(
      summary.checkoutMethod ??
      summary.paymentMethod
    );

  // ========================================
  // VALIDATE SELECTED PAYMENT METHOD
  // ========================================

  if (
    method !== "CASH" &&
    method !== "CREDIT"
  ) {
    throw createApiError(
      "Cash collection is only permitted for " +
      "cash or credit wholesale orders.",
      400
    );
  }

  // ========================================
  // VALIDATE ACTUAL OUTSTANDING BALANCE
  // ========================================

  const remainingCents =
    validateCommonPaymentConditions(
      summary
    );

  const amountCents =
    toCents(amount);

  if (
    amountCents === null ||
    amountCents <= 0
  ) {
    throw createApiError(
      "A valid positive cash payment " +
      "amount is required.",
      400
    );
  }

  // ========================================
  // PREVENT OVERPAYMENT
  // ========================================

  if (amountCents > remainingCents) {
    throw createApiError(
      "The received cash amount cannot exceed " +
      "the outstanding order balance.",
      409
    );
  }

  // ========================================
  // CASH: REQUIRE FULL OUTSTANDING
  // ========================================

  if (
    method === "CASH" &&
    amountCents !== remainingCents
  ) {
    throw createApiError(
      "Cash orders require the full outstanding " +
      "amount to be received in cash. " +
      "Partial cash payments are only permitted " +
      "for credit orders.",
      409
    );
  }

  // ========================================
  // CREDIT: ALLOW PARTIAL OR FULL CASH
  //
  // Positive amount up to remaining balance.
  //
  // The backend records actual cash received.
  // ========================================

  return summary;
}

// ==========================================
// 33. VALIDATE CHEQUE COLLECTION
//
// CHEQUE:
//
// Full outstanding amount required.
//
// CASH / CREDIT / BANK:
//
// Cheque submission is not permitted.
//
// Pending or approved uncleared cheques
// prevent additional cheque submissions.
// ==========================================

function validateChequeCollection(
  summary,
  amount
) {
  const method =
    normalizePaymentMethod(
      summary.checkoutMethod ??
      summary.paymentMethod
    );

  // ========================================
  // VALIDATE SELECTED PAYMENT METHOD
  // ========================================

  if (method !== "CHEQUE") {
    throw createApiError(
      "Cheque collection is only permitted " +
      "for orders placed using the cheque " +
      "payment method.",
      400
    );
  }

  // ========================================
  // VALIDATE ACTUAL OUTSTANDING BALANCE
  // ========================================

  const remainingCents =
    validateCommonPaymentConditions(
      summary
    );

  // ========================================
  // PREVENT ADDITIONAL PENDING CHEQUES
  // ========================================

  if (hasPendingCheque(summary)) {
    throw createApiError(
      "A cheque has already been submitted " +
      "for this order and is awaiting Admin " +
      "review or bank clearance.",
      409
    );
  }

  // ========================================
  // VALIDATE CHEQUE AMOUNT
  // ========================================

  const amountCents =
    toCents(amount);

  if (
    amountCents === null ||
    amountCents <= 0
  ) {
    throw createApiError(
      "A valid positive cheque amount " +
      "is required.",
      400
    );
  }

  // ========================================
  // ENFORCE FULL OUTSTANDING CHEQUE
  // ========================================

  if (
    amountCents !== remainingCents
  ) {
    throw createApiError(
      "The cheque amount must equal the full " +
      "outstanding order balance. Partial " +
      "cheque payments and overpayments " +
      "are not permitted.",
      409
    );
  }

  return summary;
}

// ==========================================
// 34. ACTIVE WHOLESALE PAYMENT REQUESTS
//
// Prevent simultaneous cash and cheque
// submissions for the same order.
//
// This lock applies to the current browser
// application instance.
//
// Backend transaction locking and UUID
// validation remain authoritative.
// ==========================================

const activePaymentOrders =
  new Set();

// ==========================================
// 35. EXECUTE PROTECTED PAYMENT REQUEST
//
// Ensures:
//
// - Authenticated session.
// - Valid order ID.
// - No overlapping payment submission.
// - Same session throughout validation.
// - Release lock after success or failure.
//
// No automatic payment retry.
// ==========================================

async function withPaymentLock(
  orderId,
  operation
) {
  const id = validId(
    orderId,
    "order ID"
  );

  const initialToken =
    getToken();

  if (!initialToken) {
    throw createApiError(
      "Your login session has expired. " +
      "Please log in again.",
      401
    );
  }

  if (
    activePaymentOrders.has(id)
  ) {
    throw createApiError(
      "A payment submission is already " +
      "in progress for this order.",
      409
    );
  }

  activePaymentOrders.add(id);

  function ensureSameSession() {
    if (
      getToken() !== initialToken
    ) {
      throw createApiError(
        "Your authentication session has changed. " +
        "Refresh payment details before continuing.",
        401
      );
    }
  }

  try {
    return await operation(
      id,
      ensureSameSession
    );

  } finally {
    activePaymentOrders.delete(id);
  }
}

// ==========================================
// 36. RECORD CASH RECEIVED
//
// Existing endpoint:
//
// POST /api/sales/payments/orders/{id}/cash
//
// Existing request fields:
//
// receiptKey
// amount
//
// Existing function signature:
//
// receiveWholesaleCash(
//   orderId,
//   amount,
//   receiptKey
// )
//
// UPDATED PAYMENT RULES:
//
// CASH:
// Full outstanding amount.
//
// CREDIT:
// Partial or full outstanding amount.
//
// BANK / CHEQUE:
// Cash collection prohibited.
//
// Only call after physically collecting cash.
// ==========================================

async function receiveWholesaleCash(
  orderId,
  amount,
  receiptKey
) {
  const id = validId(
    orderId,
    "order ID"
  );

  const paymentAmount =
    validAmount(amount);

  const key =
    validReceiptKey(receiptKey);

  return withPaymentLock(
    id,

    async (
      lockedOrderId,
      ensureSameSession
    ) => {
      // ====================================
      // LOAD LATEST PAYMENT SUMMARY
      // ====================================

      const summary =
        await getPaymentSummary(
          lockedOrderId
        );

      ensureSameSession();

      // ====================================
      // CHECK EXISTING RECEIPT UUID
      //
      // An identical request may have already
      // reached the backend even if the earlier
      // response was lost.
      //
      // Do not create another receipt key.
      // ====================================

      const existingReceipt =
        findReceiptByKey(
          summary,
          key
        );

      if (existingReceipt) {
        const existingMethod =
          normalizePaymentMethod(
            existingReceipt.method ??
            existingReceipt.paymentMethod
          );

        if (
          existingMethod !== "CASH" ||
          toCents(
            existingReceipt.amount
          ) !== toCents(paymentAmount)
        ) {
          throw createApiError(
            "This receipt key is already associated " +
            "with a different payment.",
            409
          );
        }

        // The backend must validate the
        // idempotent retry and return its
        // existing payment response.

      } else {
        // ==================================
        // STRICT CASH / CREDIT VALIDATION
        // ==================================

        validateCashCollection(
          summary,
          paymentAmount
        );
      }

      // ====================================
      // VERIFY SAME AUTHENTICATION SESSION
      // ====================================

      ensureSameSession();

      // ====================================
      // EXISTING CASH COLLECTION ENDPOINT
      //
      // Request structure remains unchanged.
      //
      // Do not separately update Today's Cash.
      //
      // Spring Boot records payment and cash
      // collection within its transaction.
      // ====================================

      return request(
        `/api/sales/payments/orders/${lockedOrderId}/cash`,
        {
          method: "POST",

          body: JSON.stringify({
            receiptKey: key,

            amount: paymentAmount,
          }),
        }
      );
    }
  );
}

// ==========================================
// BANK TRANSFER VERIFICATION REMOVED
// ==========================================
//
// Sales Manager cannot:
//
// - Approve bank transfers.
// - Reject bank transfers.
// - Review uploaded bank slips.
// - Download uploaded bank slips.
//
// Removed functions remain unavailable:
//
// verifyBankTransfer()
// getBankTransferSlips()
// getBankTransferProof()
//
// All bank transfer approval operations
// belong to the Admin payment API.
//
// Sales Manager reads payment status using:
//
// getPaymentSummary(orderId)
//
// ==========================================

// ==========================================
// 37. SUBMIT CHEQUE FOR ADMIN REVIEW
//
// Existing endpoint:
//
// POST /api/sales/payments/orders/{id}/cheque
//
// Existing multipart fields:
//
// receiptKey
// amount
// file
//
// Existing function signature:
//
// submitCheque(
//   orderId,
//   amount,
//   file,
//   receiptKey
// )
//
// UPDATED RULES:
//
// - Order must use cheque payment method.
// - Cheque must cover full outstanding amount.
// - No existing pending cheque.
// - Valid proof file required.
// - Preserve receipt UUID.
//
// Submission does not mean bank clearance.
//
// Admin must approve the cheque and confirm
// clearance before payment becomes confirmed.
// ==========================================

async function submitCheque(
  orderId,
  amount,
  file,
  receiptKey
) {
  const id = validId(
    orderId,
    "order ID"
  );

  const paymentAmount =
    validAmount(amount);

  const key =
    validReceiptKey(receiptKey);

  const validFile =
    validatePaymentProof(file);

  return withPaymentLock(
    id,

    async (
      lockedOrderId,
      ensureSameSession
    ) => {
      // ====================================
      // LOAD LATEST PAYMENT SUMMARY
      // ====================================

      const summary =
        await getPaymentSummary(
          lockedOrderId
        );

      ensureSameSession();

      // ====================================
      // IDENTIFY EXISTING RECEIPT UUID
      //
      // Preserve identical retries if the
      // original request already succeeded.
      // ====================================

      const existingReceipt =
        findReceiptByKey(
          summary,
          key
        );

      if (existingReceipt) {
        const existingMethod =
          normalizePaymentMethod(
            existingReceipt.method ??
            existingReceipt.paymentMethod
          );

        if (
          existingMethod !== "CHEQUE" ||
          toCents(
            existingReceipt.amount
          ) !== toCents(paymentAmount)
        ) {
          throw createApiError(
            "This receipt key is already associated " +
            "with a different payment.",
            409
          );
        }

        // The backend must validate the
        // original receipt and recognize
        // this idempotent retry.

      } else {
        // ==================================
        // STRICT CHEQUE VALIDATION
        // ==================================

        validateChequeCollection(
          summary,
          paymentAmount
        );
      }

      // ====================================
      // PREPARE EXISTING MULTIPART REQUEST
      // ====================================

      const form = paymentForm(
        paymentAmount,

        validFile,

        key
      );

      // ====================================
      // VERIFY SAME AUTHENTICATION SESSION
      // ====================================

      ensureSameSession();

      // ====================================
      // EXISTING CHEQUE SUBMISSION ENDPOINT
      //
      // No automatic confirmation.
      //
      // Pending cheques do not reduce the
      // confirmed invoice balance.
      // ====================================

      return request(
        `/api/sales/payments/orders/${lockedOrderId}/cheque`,

        {
          method: "POST",

          body: form,
        }
      );
    }
  );
}

// ==========================================
// 38. GET PRIVATE PAYMENT PROOF
//
// Retained for existing authorized
// cheque/non-bank proof viewing.
//
// IMPORTANT:
//
// Backend must reject bank-transfer proof
// requests from Sales Manager.
//
// Existing receipt ID argument and endpoint
// remain unchanged.
// ==========================================

async function getPaymentProof(receiptId) {
  const id = validId(
    receiptId,
    "receipt ID"
  );

  return downloadProof(
    `/api/sales/payments/proof/${id}`
  );
}

// ==========================================
// 39. REFRESH SALES DASHBOARD
//
// Existing response structure preserved:
//
// {
//   inventory,
//   orders,
//   cash
// }
//
// No additional payment recording.
//
// No additional stock changes.
//
// No additional cash collection.
// ==========================================

async function refreshDashboard(vehicleId) {
  const id = validId(
    vehicleId,
    "vehicle ID"
  );

  const [
    inventory,
    orders,
    cash,
  ] = await Promise.all([
    getInventory(id),

    getOrders(id),

    getTodaysCash(),
  ]);

  return {
    inventory,

    orders,

    cash,
  };
}

// ==========================================
// 40. EXPORT SALES VEHICLE API
//
// Existing exported method names preserved.
//
// Existing vehicle, session, inventory,
// wholesale order and cash reporting
// functionalities remain compatible.
//
// Bank transfer approval and bank slip
// viewing methods remain removed.
// ==========================================

export const salesVehicleApi = {

  // ========================================
  // VEHICLE MANAGEMENT
  // ========================================

  getVehicles,

  // ========================================
  // SALES SESSION
  // ========================================

  currentSession: getCurrentSession,

  getCurrentSession,

  selectVehicle,

  endSession,

  // ========================================
  // INVENTORY
  // ========================================

  getInventory,

  // ========================================
  // WHOLESALE ORDERS
  // ========================================

  getOrders,

  // ========================================
  // DAILY CASH
  // ========================================

  getTodaysCash,

  // ========================================
  // PAYMENT SUMMARY
  //
  // Includes read-only bank approval status.
  // ========================================

  getPaymentSummary,

  // ========================================
  // CASH COLLECTION
  //
  // CASH: Full outstanding amount.
  //
  // CREDIT: Partial or full cash payment.
  // ========================================

  receiveWholesaleCash,

  // ========================================
  // CHEQUE SUBMISSION
  //
  // Full outstanding cheque amount.
  // ========================================

  submitCheque,

  // ========================================
  // PAYMENT PROOF
  //
  // Authorized non-bank proof only.
  // ========================================

  getPaymentProof,

  // ========================================
  // DASHBOARD REFRESH
  // ========================================

  refreshDashboard,
};