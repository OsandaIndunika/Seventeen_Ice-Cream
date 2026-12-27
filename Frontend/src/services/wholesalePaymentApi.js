/**
 * WHOLESALE PAYMENT API SERVICE
 * Seventeen Ice Cream Management System
 *
 * Frontend: React + Vite
 * Backend: Spring Boot
 *
 * Wholesale customers can:
 *
 * - View their order payment details.
 * - Upload full-payment bank transfer slips.
 * - View Admin approval status.
 * - View confirmed paid amount.
 * - View remaining balance.
 * - Download their own authorized payment proof.
 *
 * PAYMENT REQUIREMENTS:
 *
 * CASH:
 * Full outstanding amount must be paid in cash.
 *
 * BANK TRANSFER:
 * Full outstanding amount must be transferred.
 *
 * CHEQUE:
 * Full outstanding amount must be paid using cheque.
 *
 * CREDIT:
 * Partial or full cash payments are permitted
 * through the authorized Sales Manager.
 *
 * Only Admin can approve bank transfers.
 */

// =====================================================
// 1. API CONFIGURATION
// =====================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const AUTH_KEY = "seventeen_auth";

// Existing Spring Boot endpoints retained.

const PAYMENT_BASE =
  "/api/wholesale/payments";

const MAX_FILE_SIZE = 5_000_000;

const MAX_PAYMENT_AMOUNT = 9999999999.99;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

// =====================================================
// 2. READ JWT AUTHENTICATION TOKEN
//
// Existing sessionStorage authentication preserved.
// =====================================================

function getToken() {
  let auth;

  try {
    auth = JSON.parse(
      sessionStorage.getItem(AUTH_KEY) ||
      "null"
    );
  } catch {
    auth = null;
  }

  const token =
    auth?.token ||
    auth?.accessToken ||
    auth?.jwt ||
    auth?.user?.token ||
    "";

  if (typeof token !== "string") {
    return "";
  }

  return token
    .trim()
    .replace(/^Bearer\s+/i, "");
}

// =====================================================
// 3. VALIDATE DATABASE ID
// =====================================================

function validId(value, label = "ID") {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    throw new Error(
      `Please provide a valid ${label}.`
    );
  }

  const raw = String(value).trim();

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

// =====================================================
// 4. MONETARY VALUE VALIDATION
//
// Missing monetary values remain unavailable.
//
// Payment comparisons use integer cents.
//
// No frontend invoice balance calculation.
// =====================================================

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

  if (
    !Number.isSafeInteger(cents)
  ) {
    return null;
  }

  return cents;
}

// =====================================================
// 5. VALIDATE PAYMENT AMOUNT
//
// Payment must be:
// - Positive.
// - Valid monetary amount.
// - Maximum two decimal places.
// - Within supported monetary range.
// =====================================================

function validAmount(value) {
  const cents =
    toCents(value);

  if (
    cents === null ||
    cents <= 0
  ) {
    throw new Error(
      "Enter a valid transferred amount " +
      "with at most two decimal places."
    );
  }

  return (cents / 100).toFixed(2);
}

// =====================================================
// 6. NORMALIZE PAYMENT METHOD
//
// Supports existing checkout method values:
//
// bank
// bank_transfer
// BANK_TRANSFER
// Bank Transfer
// cash
// cheque
// credit
// =====================================================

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

    case "CHECK":
    case "CHEQUE":
      return "CHEQUE";

    case "CREDIT":
      return "CREDIT";

    default:
      return method;
  }
}

// =====================================================
// 7. NORMALIZE PAYMENT STATUS
// =====================================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// 8. VALIDATE BANK SLIP FILE
//
// Supported formats:
// JPG
// JPEG
// PNG
// PDF
//
// Maximum size: 5 MB.
//
// Actual file signature validation remains
// the responsibility of Spring Boot.
// =====================================================

function validateFile(file) {
  if (
    typeof File === "undefined" ||
    !(file instanceof File)
  ) {
    throw new Error(
      "Please select a bank transfer slip."
    );
  }

  if (file.size <= 0) {
    throw new Error(
      "The selected bank slip file is empty."
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      "Maximum bank slip file size is 5 MB."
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
      !ALLOWED_FILE_TYPES.includes(
        fileType
      )
    )
  ) {
    throw new Error(
      "Only JPG, JPEG, PNG or PDF " +
      "files are supported."
    );
  }

  return file;
}

// =====================================================
// 9. VALIDATE RECEIPT KEY
//
// Receipt keys help prevent duplicate payments
// when the same upload request is retried.
//
// Existing UUID format preserved.
// =====================================================

function validReceiptKey(value) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value)
  ) {
    throw new Error(
      "A valid payment receipt key is required."
    );
  }

  return value.toLowerCase();
}

// =====================================================
// 10. GENERATE RECEIPT UUID
// =====================================================

function createReceiptKey() {
  if (
    typeof globalThis.crypto?.randomUUID
      !== "function"
  ) {
    throw new Error(
      "Unable to generate a secure payment " +
      "receipt key. Use HTTPS or localhost " +
      "in a supported browser."
    );
  }

  return globalThis.crypto.randomUUID();
}

// =====================================================
// 11. STABLE BANK SLIP UPLOAD KEYS
//
// Reuse the same receipt key when retrying an
// upload with the same order, file and amount.
//
// Existing WeakMap approach preserved.
//
// Keys are stored temporarily in memory.
//
// A changed amount or file represents
// a different upload payload.
// =====================================================

const pendingUploadKeys =
  new WeakMap();

function getUploadReceiptKey(
  orderId,
  file,
  amount
) {
  let fileKeys =
    pendingUploadKeys.get(file);

  if (!fileKeys) {
    fileKeys = new Map();

    pendingUploadKeys.set(
      file,
      fileKeys
    );
  }

  const uploadIdentifier =
    `${orderId}:${amount}`;

  if (
    !fileKeys.has(uploadIdentifier)
  ) {
    fileKeys.set(
      uploadIdentifier,
      createReceiptKey()
    );
  }

  return fileKeys.get(
    uploadIdentifier
  );
}

// =====================================================
// 12. CLEAR SUCCESSFUL UPLOAD RECEIPT KEY
//
// Only clear the temporary receipt key after
// a successful backend upload response.
//
// Failed uploads preserve the same key.
// =====================================================

function clearUploadReceiptKey(
  orderId,
  file,
  amount
) {
  const fileKeys =
    pendingUploadKeys.get(file);

  if (!fileKeys) {
    return;
  }

  const uploadIdentifier =
    `${orderId}:${amount}`;

  fileKeys.delete(uploadIdentifier);

  if (fileKeys.size === 0) {
    pendingUploadKeys.delete(file);
  }
}

// =====================================================
// 13. ACTIVE BANK SLIP UPLOADS
//
// Prevent concurrent bank slip submissions
// for the same wholesale order.
//
// Protects against:
// - Rapid button clicks.
// - Duplicate component submissions.
// - Overlapping payment requests.
//
// Backend idempotency remains authoritative.
// =====================================================

const activeBankUploads =
  new Set();

// =====================================================
// 14. CREATE API ERROR
//
// Preserve ordinary Error behaviour.
//
// Also expose HTTP status and backend response
// for the existing React payment components.
// =====================================================

function createApiError(
  message,
  status = null,
  data = null
) {
  const error = new Error(message);

  error.name =
    "WholesalePaymentApiError";

  error.status = status;

  error.data = data;

  return error;
}

// =====================================================
// 15. HANDLE BACKEND ERROR MESSAGES
// =====================================================

function getErrorMessage(data, status) {
  const backendMessage =
    typeof data === "object" &&
    data !== null
      ? data.message ||
        data.detail ||
        data.error
      : typeof data === "string"
        ? data
        : null;

  if (status === 401) {
    return (
      "Your login session has expired. " +
      "Please log in again."
    );
  }

  if (status === 403) {
    return (
      backendMessage ||
      "You are not authorized to access this payment."
    );
  }

  if (status === 404) {
    return (
      backendMessage ||
      "The requested payment record or API " +
      "was not found."
    );
  }

  if (status === 409) {
    return (
      backendMessage ||
      "This payment conflicts with an existing " +
      "payment record. Please refresh payment details."
    );
  }

  if (status === 400) {
    return (
      backendMessage ||
      "Invalid payment request. " +
      "Please check your information."
    );
  }

  if (status === 413) {
    return (
      "The uploaded bank slip exceeds the " +
      "maximum permitted file size."
    );
  }

  if (status === 415) {
    return (
      "Unsupported file type. " +
      "Please upload a JPG, PNG or PDF file."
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
      "Too many payment requests. " +
      "Please try again shortly."
    );
  }

  return (
    backendMessage ||
    `Request failed (HTTP ${status}).`
  );
}

// =====================================================
// 16. PARSE BACKEND RESPONSE
//
// Handles:
// - JSON responses.
// - Plain-text responses.
// - Empty responses.
// - Spring Boot problem+json responses.
//
// Existing response behaviour preserved.
// =====================================================

async function parseResponse(response) {
  const raw =
    await response.text();

  if (!raw) {
    return null;
  }

  const contentType =
    (
      response.headers.get(
        "content-type"
      ) || ""
    ).toLowerCase();

  if (
    contentType.includes(
      "application/json"
    ) ||
    contentType.includes("+json")
  ) {
    try {
      return JSON.parse(raw);
    } catch {
      if (!response.ok) {
        return raw;
      }

      throw createApiError(
        "Invalid JSON response from Spring Boot.",
        response.status
      );
    }
  }

  // Some backend endpoints may return JSON
  // without the correct Content-Type header.

  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

// =====================================================
// 17. COMMON AUTHENTICATED API REQUEST
//
// Correctly supports:
// - JSON requests.
// - Multipart file uploads.
// - Plain-text responses.
// - Binary payment proof downloads.
//
// Existing JWT and endpoint behaviour retained.
//
// Payment requests are never automatically retried.
// =====================================================

async function request(
  path,
  options = {},
  responseType = "json"
) {
  const token = getToken();

  if (!token) {
    throw createApiError(
      "Your login session has expired. " +
      "Please log in again.",
      401
    );
  }

  const headers = new Headers(
    options.headers || {}
  );

  // ========================================
  // JWT AUTHENTICATION
  // ========================================

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  // ========================================
  // ACCEPT HEADER
  // ========================================

  if (!headers.has("Accept")) {
    headers.set(
      "Accept",
      responseType === "blob"
        ? "*/*"
        : "application/json"
    );
  }

  // ========================================
  // MULTIPART REQUEST HANDLING
  //
  // Browser must generate multipart
  // boundaries automatically.
  // ========================================

  if (
    options.body instanceof FormData
  ) {
    headers.delete("Content-Type");

  } else if (
    options.body != null &&
    !headers.has("Content-Type")
  ) {
    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  let response;

  // ========================================
  // EXECUTE REQUEST
  // ========================================

  try {
    response = await fetch(
      `${API_BASE}${path}`,
      {
        cache: "no-store",

        ...options,

        headers,
      }
    );
  } catch (error) {
    if (
      error?.name === "AbortError"
    ) {
      throw error;
    }

    // Do not automatically retry financial
    // transactions after network failures.

    throw createApiError(
      "Cannot connect to the payment API. " +
      "Check that your Spring Boot backend " +
      "or API Gateway is running."
    );
  }

  // ========================================
  // HANDLE UNSUCCESSFUL RESPONSES
  // ========================================

  if (!response.ok) {
    const data =
      await parseResponse(response);

    throw createApiError(
      getErrorMessage(
        data,
        response.status
      ),

      response.status,

      data
    );
  }

  // ========================================
  // HANDLE BINARY FILE DOWNLOADS
  // ========================================

  if (responseType === "blob") {
    return response.blob();
  }

  // ========================================
  // HANDLE JSON OR TEXT RESPONSES
  // ========================================

  return parseResponse(response);
}

// =====================================================
// 18. VALIDATE PAYMENT SUMMARY RESPONSE
//
// Expected existing backend fields:
//
// orderId
// checkoutMethod
// orderTotal
// plannedCash
// requestedCredit
// confirmedPaid
// remainingBalance
// paymentStatus
// receipts
//
// Financial values are not recalculated.
//
// Existing backend response structure
// remains unchanged.
// =====================================================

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

  // Verify that the returned information
  // belongs to the requested order.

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

  // Do not substitute unavailable payment
  // history with an empty receipt list.

  if (!Array.isArray(data.receipts)) {
    throw createApiError(
      "Wholesale payment receipt information " +
      "is unavailable."
    );
  }

  return data;
}

// =====================================================
// 19. GET MY WHOLESALE ORDER PAYMENT
//
// Existing endpoint:
//
// GET /api/wholesale/payments/orders/{orderId}
//
// Returns:
// - Order total.
// - Confirmed paid amount.
// - Remaining balance.
// - Payment method.
// - Payment status.
// - Payment receipt history.
// - Admin approval status.
//
// This method is read-only.
//
// Existing function signature preserved.
//
// Optional request options allow future
// AbortController support.
// =====================================================

export async function getMyOrderPayment(
  orderId,
  options = {}
) {
  const id = validId(
    orderId,
    "order ID"
  );

  const data = await request(
    `${PAYMENT_BASE}/orders/${encodeURIComponent(id)}`,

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

// =====================================================
// 20. CHECK BANK TRANSFER RECEIPT
// =====================================================

function isBankReceipt(receipt) {
  const method =
    normalizePaymentMethod(
      receipt?.method ??
      receipt?.paymentMethod
    );

  return method === "BANK_TRANSFER";
}

// =====================================================
// 21. CHECK PENDING BANK TRANSFER
//
// Prevent another upload when an existing
// bank receipt is awaiting Admin review
// or final confirmation.
//
// CONFIRMED:
// Already included in backend confirmed payments.
//
// REJECTED:
// Corrected proof may be uploaded if an
// outstanding payment remains.
//
// PENDING / PENDING_REVIEW / APPROVED / VERIFIED:
// Another upload is not permitted.
// =====================================================

function hasPendingBankTransfer(summary) {
  const receipts =
    summary?.receipts;

  if (!Array.isArray(receipts)) {
    throw createApiError(
      "Unable to verify existing bank transfer receipts."
    );
  }

  return receipts.some(
    (receipt) =>
      isBankReceipt(receipt) &&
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

// =====================================================
// 22. VALIDATE FULL BANK TRANSFER REQUIREMENT
//
// IMPORTANT:
//
// Customers cannot submit partial bank
// transfer payments.
//
// Retrieve the latest actual payment
// summary before uploading.
//
// Requirements:
//
// 1. Order must belong to customer.
//    Enforced by backend authorization.
//
// 2. Checkout method must be BANK_TRANSFER.
//
// 3. Outstanding amount must be available.
//
// 4. Outstanding amount must be positive.
//
// 5. Order must not be fully paid or overpaid.
//
// 6. No existing pending bank slip.
//
// 7. Declared amount must exactly match
//    the full outstanding balance.
//
// 8. Delivery completion is enforced by
//    the backend, and checked here if the
//    payment summary includes deliveryStatus.
//
// No independent calculation of balances.
// =====================================================

async function validateBankTransferPayment(
  orderId,
  declaredAmount
) {
  // ========================================
  // LOAD LATEST ACTUAL PAYMENT SUMMARY
  // ========================================

  const summary =
    await getMyOrderPayment(orderId);

  // ========================================
  // VALIDATE CHECKOUT PAYMENT METHOD
  // ========================================

  const method =
    normalizePaymentMethod(
      summary.checkoutMethod ??
      summary.paymentMethod
    );

  if (method !== "BANK_TRANSFER") {
    throw createApiError(
      "Bank slip uploads are only permitted " +
      "for orders placed using the bank " +
      "transfer payment method.",
      400
    );
  }

  // ========================================
  // CHECK DELIVERY STATUS IF AVAILABLE
  //
  // Existing payment summary may not
  // include deliveryStatus.
  //
  // Backend must always verify delivery
  // independently before accepting uploads.
  // ========================================

  if (
    summary.deliveryStatus != null &&
    normalizeStatus(
      summary.deliveryStatus
    ) !== "DELIVERED"
  ) {
    throw createApiError(
      "Bank transfer slips can only be " +
      "uploaded after the order has been delivered.",
      409
    );
  }

  // ========================================
  // VALIDATE PAYMENT STATUS
  // ========================================

  const paymentStatus =
    normalizeStatus(
      summary.paymentStatus
    );

  if (
    paymentStatus === "OVERPAID"
  ) {
    throw createApiError(
      "An overpayment has already been " +
      "recorded for this order. Please contact " +
      "the administration before making " +
      "another payment.",
      409
    );
  }

  if (
    paymentStatus === "PAID"
  ) {
    throw createApiError(
      "This wholesale order has already " +
      "been fully paid.",
      409
    );
  }

  // ========================================
  // RETRIEVE ACTUAL OUTSTANDING AMOUNT
  //
  // No calculation using orderTotal
  // minus confirmedPaid.
  // ========================================

  const remainingCents =
    toCents(
      summary.remainingBalance
    );

  if (remainingCents === null) {
    throw createApiError(
      "The current outstanding order balance " +
      "is unavailable. Refresh payment details " +
      "before uploading a bank slip.",
      409
    );
  }

  if (remainingCents === 0) {
    throw createApiError(
      "This wholesale order is already fully paid. " +
      "No further payment is required.",
      409
    );
  }

  // ========================================
  // PREVENT DUPLICATE PENDING BANK SLIPS
  // ========================================

  if (
    hasPendingBankTransfer(summary)
  ) {
    throw createApiError(
      "A bank transfer slip has already been " +
      "submitted for this order and is awaiting " +
      "Admin approval or final confirmation.",
      409
    );
  }

  // ========================================
  // VALIDATE DECLARED BANK TRANSFER AMOUNT
  // ========================================

  const declaredCents =
    toCents(declaredAmount);

  if (
    declaredCents === null ||
    declaredCents <= 0
  ) {
    throw createApiError(
      "A valid positive transferred amount " +
      "is required.",
      400
    );
  }

  // ========================================
  // ENFORCE FULL OUTSTANDING PAYMENT
  //
  // No partial bank transfers.
  //
  // Do not silently replace the customer's
  // declared amount with a different amount.
  // ========================================

  if (
    declaredCents !== remainingCents
  ) {
    throw createApiError(
      "The bank transfer amount must equal " +
      "the full outstanding order balance. " +
      "Partial bank transfers and overpayments " +
      "are not permitted. Refresh the payment " +
      "details and verify your actual bank transaction.",
      409
    );
  }

  return summary;
}

// =====================================================
// 23. UPLOAD MY BANK TRANSFER SLIP
//
// Existing endpoint:
//
// POST /api/wholesale/payments/orders/{orderId}/bank-slip
//
// Existing multipart fields:
//
// file
// amount
// receiptKey
//
// Existing function signature:
//
// uploadMyBankSlip(
//   orderId,
//   file,
//   amount,
//   receiptKey
// )
//
// receiptKey remains optional.
//
// Existing WholesaleOrderPayment.jsx works
// without any changes.
//
// Uploading a bank slip does not confirm
// payment or reduce the invoice balance.
//
// Only Admin can verify the actual
// credited bank amount.
// =====================================================

export async function uploadMyBankSlip(
  orderId,
  file,
  amount,
  receiptKey = null
) {
  // ========================================
  // VALIDATE ORDER ID
  // ========================================

  const id = validId(
    orderId,
    "order ID"
  );

  // ========================================
  // VALIDATE BANK SLIP FILE
  // ========================================

  const validFile =
    validateFile(file);

  // ========================================
  // VALIDATE DECLARED PAYMENT AMOUNT
  // ========================================

  const declaredAmount =
    validAmount(amount);

  // ========================================
  // VERIFY AUTHENTICATION
  //
  // Store the current token temporarily
  // to detect authentication changes
  // during pre-upload validation.
  // ========================================

  const initialToken =
    getToken();

  if (!initialToken) {
    throw createApiError(
      "Your login session has expired. " +
      "Please log in again.",
      401
    );
  }

  // ========================================
  // PREVENT CONCURRENT UPLOADS
  // ========================================

  if (
    activeBankUploads.has(id)
  ) {
    throw createApiError(
      "A bank slip upload is already " +
      "in progress for this order.",
      409
    );
  }

  activeBankUploads.add(id);

  try {
    // ======================================
    // PRESERVE RECEIPT UUID
    //
    // Use explicitly supplied UUID when
    // provided by the calling component.
    //
    // Otherwise reuse a temporary UUID
    // for the same order, file and amount.
    // ======================================

    const key =
      validReceiptKey(
        receiptKey ??
        getUploadReceiptKey(
          id,
          validFile,
          declaredAmount
        )
      );

    // ======================================
    // NEW: VALIDATE LATEST PAYMENT DETAILS
    //
    // Protect against outdated balances
    // or payment method changes.
    //
    // Full bank transfer amount required.
    // ======================================

    await validateBankTransferPayment(
      id,
      declaredAmount
    );

    // ======================================
    // VERIFY SESSION HAS NOT CHANGED
    //
    // Prevent a payment operation from
    // continuing under another login session.
    // ======================================

    if (
      getToken() !== initialToken
    ) {
      throw createApiError(
        "Your authentication session has changed. " +
        "Refresh the payment details before " +
        "submitting your bank slip.",
        401
      );
    }

    // ======================================
    // PREPARE MULTIPART REQUEST
    //
    // Existing backend parameter names
    // remain exactly the same.
    // ======================================

    const form = new FormData();

    form.append(
      "file",
      validFile
    );

    form.append(
      "amount",
      declaredAmount
    );

    form.append(
      "receiptKey",
      key
    );

    // ======================================
    // SUBMIT BANK SLIP TO SPRING BOOT
    //
    // No manual Content-Type header.
    //
    // Browser generates the multipart
    // boundary automatically.
    // ======================================

    const response = await request(
      `${PAYMENT_BASE}/orders/${encodeURIComponent(id)}/bank-slip`,

      {
        method: "POST",

        body: form,
      }
    );

    // ======================================
    // CLEAR TEMPORARY RECEIPT UUID
    //
    // Only clear after a successful
    // backend upload response.
    //
    // Explicit receipt keys remain
    // managed by the calling component.
    // ======================================

    if (receiptKey == null) {
      clearUploadReceiptKey(
        id,
        validFile,
        declaredAmount
      );
    }

    // Existing response returned unchanged.

    return response;

  } catch (error) {
    // ======================================
    // FAILED OR UNCERTAIN UPLOAD
    //
    // Preserve the temporary receipt UUID.
    //
    // Do not automatically retry.
    //
    // The customer interface should refresh
    // actual payment history before allowing
    // another submission attempt.
    // ======================================

    throw error;

  } finally {
    // ======================================
    // RELEASE CONCURRENT UPLOAD LOCK
    // ======================================

    activeBankUploads.delete(id);
  }
}

// =====================================================
// 24. GET MY PAYMENT PROOF
//
// Existing endpoint:
//
// GET /api/wholesale/payments/receipts/{receiptId}/proof
//
// Returns an actual Blob.
//
// Wholesale customers can retrieve only
// their own authorized payment proof.
//
// Spring Boot must enforce order ownership.
//
// This method does not grant approval permission.
//
// Existing function signature preserved.
// =====================================================

export async function getMyPaymentProof(
  receiptId
) {
  const id = validId(
    receiptId,
    "receipt ID"
  );

  const blob = await request(
    `${PAYMENT_BASE}/receipts/${encodeURIComponent(id)}/proof`,

    {
      method: "GET",

      headers: {
        Accept: "*/*",
      },

      cache: "no-store",
    },

    "blob"
  );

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