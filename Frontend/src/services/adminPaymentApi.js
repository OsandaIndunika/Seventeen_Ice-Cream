/**
 * ADMIN PAYMENT API SERVICE
 * Seventeen Ice Cream Management System
 *
 * Existing functionality:
 *
 * - Bank transfer slip verification.
 * - Bank transfer approval and rejection.
 * - Wholesale cheque photo verification.
 * - Wholesale cheque approval and rejection.
 * - Wholesale cheque bank clearance confirmation.
 *
 * UPDATED:
 *
 * - Combined wholesale and direct sales cheque history.
 * - Complete confirmed cheque payment history.
 * - Cheque clearance reminders.
 * - Early cheque confirmation review alerts.
 * - Source-specific receipt identification.
 * - Actual vehicle registration numbers.
 *
 * Only ADMIN is authorized to access
 * administrative payment operations.
 */

// ==========================================
// 1. API CONFIGURATION
// ==========================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const PAYMENT_BASE = "/api/admin/payments";

// ==========================================
// NEW: COMBINED CHEQUE PAYMENT API
//
// AdminChequeController.java
//
// GET /api/admin/payment-proofs/all-cheques
//
// GET /api/admin/payment-proofs/cheque-reminders
//
// Existing PAYMENT_BASE remains unchanged.
// ==========================================

const PAYMENT_PROOF_BASE =
  "/api/admin/payment-proofs";

// ==========================================
// NEW: SUPPORTED PAYMENT SOURCES
//
// Wholesale and direct sales receipt IDs
// belong to different database tables.
// ==========================================

const PAYMENT_SOURCES = new Set([
  "WHOLESALE",
  "DIRECT_SALES",
]);

// ==========================================
// NEW: SUPPORTED REMINDER FILTERS
//
// These match the existing
// AdminChequeController.java filters.
// ==========================================

const REMINDER_FILTERS = new Set([
  "ALL",
  "DUE_TODAY",
  "OVERDUE",
  "UPCOMING",
  "UNKNOWN",
]);

// ==========================================
// 2. GET JWT AUTHENTICATION TOKEN
//
// Existing authentication storage preserved.
// ==========================================

function getToken() {
  try {
    const auth = JSON.parse(
      sessionStorage.getItem("seventeen_auth") ||
      "null"
    );

    return (
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      ""
    );

  } catch {
    return "";
  }
}

// ==========================================
// 3. VALIDATE PAYMENT RECEIPT ID
// ==========================================

function validId(value) {

  const id = String(
    value ?? ""
  ).trim();

  if (
    !/^\d+$/.test(id) ||
    !Number.isSafeInteger(Number(id)) ||
    Number(id) <= 0
  ) {

    throw new Error(
      "Invalid payment receipt ID."
    );
  }

  return id;
}

// ==========================================
// NEW: VALIDATE REMINDER STATUS FILTER
//
// The status filter affects reminders only.
//
// The complete payment history remains
// available through chequePayments.
// ==========================================

function validReminderFilter(
  value = "ALL"
) {

  const status = String(
    value ?? "ALL"
  )
    .trim()
    .toUpperCase();

  const normalized =
    status || "ALL";

  if (
    !REMINDER_FILTERS.has(normalized)
  ) {

    throw new Error(
      "Invalid cheque reminder status filter."
    );
  }

  return normalized;
}

// ==========================================
// NEW: VALIDATE PAYMENT SOURCE
//
// Never interpret an unknown payment source
// as a wholesale payment.
// ==========================================

function validPaymentSource(value) {

  const source = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    !PAYMENT_SOURCES.has(source)
  ) {

    throw new Error(
      "Invalid cheque payment source."
    );
  }

  return source;
}

// ==========================================
// NEW: GET SOURCE-SPECIFIC CHEQUE IDENTIFIER
//
// Examples:
//
// WHOLESALE:4
// DIRECT_SALES:4
//
// Both records may have the same numeric ID,
// but they are different payment records.
//
// Used only for display and identity validation.
// ==========================================

function chequeKeyOf(record) {

  if (
    !record ||
    typeof record !== "object" ||
    Array.isArray(record)
  ) {

    throw new Error(
      "Invalid cheque payment record."
    );
  }

  const source =
    validPaymentSource(
      record.paymentSource
    );

  const receiptId =
    validId(
      record.receiptId ??
      record.id
    );

  // If both identifiers are returned,
  // ensure that they refer to the same receipt.

  if (
    record.id != null &&
    record.receiptId != null &&
    Number(validId(record.id)) !==
      Number(validId(record.receiptId))
  ) {

    throw new Error(
      "Inconsistent cheque receipt identifiers."
    );
  }

  return `${source}:${Number(receiptId)}`;
}

// ==========================================
// NEW: VALIDATE CHEQUE PAYMENT RECORD LIST
//
// Does not remove or replace existing fields.
//
// Important fields retained:
//
// - paymentSource
// - receiptId
// - reminderId
// - orderId
// - billId
// - invoiceNumber
// - vehicleId
// - vehicleNumber
// - chequeNumber
// - issuingBank
// - chequeDate
// - amount
// - status
// - paymentStatus
// - reminderStatus
// - confirmationReviewRequired
//
// No payment status is changed here.
// ==========================================

function validateChequeRecords(
  records,
  label,
  requiredSource = null
) {

  if (!Array.isArray(records)) {

    throw new Error(
      `Invalid ${label} returned by Spring Boot.`
    );
  }

  const seen = new Set();

  for (const record of records) {

    const key =
      chequeKeyOf(record);

    const source =
      validPaymentSource(
        record.paymentSource
      );

    // Used by the existing direct sales
    // cheque reminder endpoint.

    if (
      requiredSource !== null &&
      source !== requiredSource
    ) {

      throw new Error(
        `Unexpected payment source in ${label}.`
      );
    }

    // A numeric receipt ID may be repeated across
    // sources, but not within the same source.

    if (seen.has(key)) {

      throw new Error(
        `Duplicate cheque record received: ${key}.`
      );
    }

    seen.add(key);
  }

  // Preserve original backend records.

  return records;
}

// ==========================================
// NEW: VALIDATE COMBINED CHEQUE RESPONSE
//
// Expected response from
// AdminChequeController.java:
//
// {
//   success: true,
//   currentDate: "2026-12-27",
//   timezone: "Asia/Colombo",
//   paymentSource: "ALL",
//   currency: "LKR",
//   selectedStatus: "ALL",
//   totalChequeCount: 7,
//   wholesaleCount: 2,
//   directSalesCount: 5,
//   chequePayments: [...],
//   reminders: [...],
//   reviewAlerts: [...]
// }
//
// The entire response is preserved.
//
// Do not return only reminders, because doing so
// would hide confirmed cheque payment history.
// ==========================================

function validateCombinedChequeResponse(
  data,
  requiredSource = null
) {

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    data.success !== true
  ) {

    throw new Error(
      "Invalid cheque payment response returned by Spring Boot."
    );
  }

  // ========================================
  // COMPLETE CHEQUE PAYMENT HISTORY
  //
  // Includes confirmed and rejected records.
  // ========================================

  const chequePayments =
    validateChequeRecords(
      data.chequePayments,
      "cheque payment history",
      requiredSource
    );

  // ========================================
  // CHEQUE CLEARANCE REMINDERS
  // ========================================

  const reminders =
    validateChequeRecords(
      data.reminders,
      "cheque clearance reminders",
      requiredSource
    );

  // ========================================
  // CONFIRMATION REVIEW ALERTS
  //
  // Confirmed cheques with potential early
  // confirmation anomalies remain available
  // for Administrator review.
  // ========================================

  const reviewAlerts =
    validateChequeRecords(
      data.reviewAlerts,
      "cheque confirmation review alerts",
      requiredSource
    );

  // ========================================
  // VALIDATE REMINDER REFERENCES
  //
  // Every reminder and review alert must
  // refer to a record in the full history.
  // ========================================

  const paymentKeys = new Set(
    chequePayments.map(
      chequeKeyOf
    )
  );

  for (const reminder of [
    ...reminders,
    ...reviewAlerts,
  ]) {

    const key =
      chequeKeyOf(reminder);

    if (!paymentKeys.has(key)) {

      throw new Error(
        `Cheque reminder has no matching payment record: ${key}.`
      );
    }
  }

  // ========================================
  // PRESERVE COMPLETE BACKEND RESPONSE
  //
  // All summary counts, amounts, dates,
  // notification fields and record metadata
  // are retained.
  // ========================================

  return {

    ...data,

    chequePayments,

    reminders,

    reviewAlerts,
  };
}

// ==========================================
// 4. COMMON AUTHENTICATED API REQUEST
//
// Supports:
// - JSON responses.
// - Empty responses.
// - Bank slip downloads.
// - Cheque photo downloads.
// - JWT authentication.
//
// UPDATED:
//
// Allows a specific API base to be selected.
//
// Existing requests continue using:
//
// /api/admin/payments
//
// Combined cheque retrieval uses:
//
// /api/admin/payment-proofs
//
// Existing payment action URLs are unchanged.
// ==========================================

async function request(
  path = "",
  {
    method = "GET",
    body,
    blob = false,
    signal,

    // Existing API remains the default.

    base = PAYMENT_BASE,

  } = {}
) {

  const token = getToken();

  if (!token) {

    throw new Error(
      "Your login session has expired. " +
      "Please log in again."
    );
  }

  // ========================================
  // REQUEST HEADERS
  // ========================================

  const headers = {

    Authorization: `Bearer ${token}`,

    Accept: blob
      ? "*/*"
      : "application/json",
  };

  if (body !== undefined) {

    headers["Content-Type"] =
      "application/json";
  }

  // ========================================
  // SEND REQUEST TO SPRING BOOT
  // ========================================

  let response;

  try {

    response = await fetch(
      `${API_BASE}${base}${path}`,
      {
        method,

        headers,

        cache: "no-store",

        signal,

        ...(body !== undefined
          ? {
              body: JSON.stringify(body),
            }
          : {}),
      }
    );

  } catch (err) {

    if (err.name === "AbortError") {

      throw err;
    }

    throw new Error(
      "Cannot connect to Spring Boot. " +
      "Check your backend on port 8080."
    );
  }

  // ========================================
  // HANDLE BINARY PAYMENT PROOF
  //
  // Returns the actual image or PDF
  // as a Blob object.
  // ========================================

  if (response.ok && blob) {

    const proof =
      await response.blob();

    if (!proof.size) {

      throw new Error(
        "The bank slip is empty."
      );
    }

    return proof;
  }

  // ========================================
  // HANDLE JSON OR EMPTY RESPONSE
  // ========================================

  const raw =
    await response.text();

  let data = null;

  if (raw) {

    try {

      data = JSON.parse(raw);

    } catch {

      data = raw;
    }
  }

  // ========================================
  // HANDLE BACKEND ERRORS
  // ========================================

  if (!response.ok) {

    const message =
      typeof data === "object" &&
      data !== null

        ? data.message ||
          data.detail ||
          data.error

        : data;

    // ======================================
    // AUTHENTICATION FAILURE
    // ======================================

    if (response.status === 401) {

      throw new Error(
        "Please log in again."
      );
    }

    // ======================================
    // AUTHORIZATION FAILURE
    //
    // Preserve the existing payment API
    // authorization message.
    //
    // Provide a specific message for the
    // combined cheque retrieval API.
    // ======================================

    if (response.status === 403) {

      if (base === PAYMENT_PROOF_BASE) {

        throw new Error(
          "Only Admin can access cheque payment " +
          "history and clearance reminders."
        );
      }

      throw new Error(
        "Only Admin can review bank transfers."
      );
    }

    // ======================================
    // NEW: COMBINED CHEQUE ENDPOINT NOT FOUND
    //
    // Do not silently fall back to the old
    // wholesale-only list.
    //
    // Doing so could hide direct sales cheques
    // and produce incomplete payment totals.
    // ======================================

    if (
      response.status === 404 &&
      base === PAYMENT_PROOF_BASE
    ) {

      throw new Error(
        "The cheque payment endpoint was not found. " +

        "Ensure the updated AdminChequeController.java " +

        "is running in Spring Boot."
      );
    }

    // Other backend errors.

    throw new Error(

      message ||

      `Payment request failed (HTTP ${response.status}).`
    );
  }

  return data;
}

// ==========================================
// SECTION A: BANK TRANSFER PAYMENTS
//
// EXISTING FUNCTIONALITY RETAINED
// ==========================================

// ==========================================
// 5. GET ALL BANK TRANSFER PAYMENTS
//
// GET /api/admin/payments/bank-transfers
// ==========================================

export async function getBankTransfers(
  signal
) {

  const data = await request(
    "/bank-transfers",
    {
      signal,
    }
  );

  if (!Array.isArray(data)) {

    throw new Error(
      "Invalid bank transfer list returned by Spring Boot."
    );
  }

  return data;
}

// ==========================================
// 6. GET UPLOADED BANK SLIP
//
// GET /api/admin/payments/
// bank-transfers/{receiptId}/proof
//
// Returns JPG, PNG or PDF as Blob.
// ==========================================

export function getBankSlip(
  receiptId,
  signal
) {

  return request(

    `/bank-transfers/${validId(receiptId)}/proof`,

    {

      blob: true,

      signal,
    }
  );
}

// ==========================================
// 7. APPROVE BANK TRANSFER
//
// POST /api/admin/payments/
// bank-transfers/{receiptId}/approve
//
// Admin enters the actual verified amount.
//
// Status:
// PENDING_REVIEW -> CONFIRMED
// ==========================================

export function approveBankTransfer(
  receiptId,
  amount
) {

  const value = String(
    amount ?? ""
  ).trim();

  // Validate the verified amount.

  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(value) ||
    Number(value) <= 0
  ) {

    throw new Error(
      "Enter a positive verified amount " +
      "with at most two decimal places."
    );
  }

  return request(

    `/bank-transfers/${validId(receiptId)}/approve`,

    {

      method: "POST",

      body: {

        amount: value,
      },
    }
  );
}

// ==========================================
// 8. REJECT BANK TRANSFER
//
// POST /api/admin/payments/
// bank-transfers/{receiptId}/reject
//
// Status:
// PENDING_REVIEW -> REJECTED
// ==========================================

export function rejectBankTransfer(
  receiptId,
  reason
) {

  const value = String(
    reason ?? ""
  ).trim();

  if (
    !value ||
    value.length > 500
  ) {

    throw new Error(
      "Enter a rejection reason " +
      "(1–500 characters)."
    );
  }

  return request(

    `/bank-transfers/${validId(receiptId)}/reject`,

    {

      method: "POST",

      body: {

        reason: value,
      },
    }
  );
}

// ==========================================
// SECTION B: EXISTING WHOLESALE CHEQUE
// PAYMENT MANAGEMENT
//
// Existing methods and endpoints remain
// unchanged for backward compatibility.
// ==========================================

// ==========================================
// 9. GET EXISTING WHOLESALE CHEQUE PAYMENTS
//
// GET /api/admin/payments/cheques
//
// IMPORTANT:
//
// This existing method remains wholesale-only.
//
// The new combined cheque payments page should
// use getAllChequePayments() instead.
//
// Existing components calling this method
// continue receiving an array.
// ==========================================

export async function getChequePayments(
  signal
) {

  const data = await request(

    "/cheques",

    {
      signal,
    }
  );

  if (!Array.isArray(data)) {

    throw new Error(
      "Invalid cheque payment list."
    );
  }

  return data;
}

// ==========================================
// 10. GET UPLOADED WHOLESALE CHEQUE PHOTO
//
// GET /api/admin/payments/
// cheques/{receiptId}/proof
//
// Retrieves the uploaded cheque proof through
// the existing wholesale payment endpoint.
//
// Returns an actual Blob object.
//
// IMPORTANT:
//
// Do not pass DIRECT_SALES receipt IDs here.
// ==========================================

export function getChequeProof(
  receiptId,
  signal
) {

  return request(

    `/cheques/${validId(receiptId)}/proof`,

    {

      blob: true,

      signal,
    }
  );
}

// ==========================================
// 11. APPROVE WHOLESALE CHEQUE
//
// POST /api/admin/payments/
// cheques/{receiptId}/approve
//
// Status:
// PENDING_REVIEW -> APPROVED
//
// Approval does NOT mean the cheque
// has cleared through the bank.
//
// Existing wholesale workflow preserved.
// ==========================================

export function approveCheque(
  receiptId
) {

  return request(

    `/cheques/${validId(receiptId)}/approve`,

    {

      method: "POST",
    }
  );
}

// ==========================================
// 12. CONFIRM WHOLESALE CHEQUE BANK CLEARANCE
//
// POST /api/admin/payments/
// cheques/{receiptId}/confirm-cleared
//
// Admin must verify that the cheque
// has actually cleared and the money
// has been credited to the company.
//
// Status:
// APPROVED -> CONFIRMED
//
// Existing payment balance calculations
// remain inside WholesalePaymentService.
// ==========================================

export function confirmChequeCleared(
  receiptId
) {

  return request(

    `/cheques/${validId(receiptId)}/confirm-cleared`,

    {

      method: "POST",
    }
  );
}

// ==========================================
// 13. REJECT WHOLESALE CHEQUE PAYMENT
//
// POST /api/admin/payments/
// cheques/{receiptId}/reject
//
// Admin must provide a rejection reason.
//
// Supports:
// - Invalid cheque.
// - Incorrect cheque details.
// - Incorrect amount.
// - Dishonoured cheque before confirmation.
//
// Existing rejection workflow preserved.
// ==========================================

export function rejectCheque(
  receiptId,
  reason
) {

  const value = String(
    reason ?? ""
  ).trim();

  // Validate rejection reason.

  if (
    !value ||
    value.length > 500
  ) {

    throw new Error(
      "Enter a rejection reason " +
      "(1–500 characters)."
    );
  }

  return request(

    `/cheques/${validId(receiptId)}/reject`,

    {

      method: "POST",

      body: {

        reason: value,
      },
    }
  );
}

// ==========================================
// SECTION C: NEW COMBINED CHEQUE MANAGEMENT
//
// Read-only combined payment information.
//
// Existing database payment workflows
// remain unchanged.
// ==========================================

// ==========================================
// 14. GET ALL WHOLESALE AND DIRECT SALES CHEQUES
//
// GET /api/admin/payment-proofs/all-cheques
//
// Controller:
//
// AdminChequeController.java
//
// Supported filters:
//
// ?status=ALL
// ?status=DUE_TODAY
// ?status=OVERDUE
// ?status=UPCOMING
// ?status=UNKNOWN
//
// IMPORTANT:
//
// Returns the complete response object,
// not just an array.
//
// chequePayments:
// All wholesale and direct sales cheque
// payment records.
//
// reminders:
// Filtered active reminders and applicable
// confirmation review alerts.
//
// reviewAlerts:
// Cheques requiring confirmation review.
//
// Existing confirmed cheques such as INV-6
// remain available in chequePayments.
//
// Filtering reminders must not hide records
// from the complete payment history.
//
// No automatic payment confirmation.
// ==========================================

export async function getAllChequePayments(
  signal,
  status = "ALL"
) {

  const reminderStatus =
    validReminderFilter(status);

  const query = new URLSearchParams({

    status: reminderStatus,
  });

  const data = await request(

    `/all-cheques?${query.toString()}`,

    {

      base: PAYMENT_PROOF_BASE,

      method: "GET",

      signal,
    }
  );

  return validateCombinedChequeResponse(
    data
  );
}

// ==========================================
// 15. GET EXISTING DIRECT SALES CHEQUE REMINDERS
//
// GET /api/admin/payment-proofs/cheque-reminders
//
// This method is provided for backward
// compatibility and direct sales-only views.
//
// The updated backend returns:
//
// - Complete direct sales cheque history.
// - Active clearance reminders.
// - Confirmation review alerts.
// - Reminder summary counts and amounts.
//
// IMPORTANT:
//
// Do not combine this result again with
// getAllChequePayments().
//
// The combined endpoint already contains
// both wholesale and direct sales cheques.
// ==========================================

export async function getChequeReminders(
  signal,
  status = "ALL"
) {

  const reminderStatus =
    validReminderFilter(status);

  const query = new URLSearchParams({

    status: reminderStatus,
  });

  const data = await request(

    `/cheque-reminders?${query.toString()}`,

    {

      base: PAYMENT_PROOF_BASE,

      method: "GET",

      signal,
    }
  );

  // Existing reminder endpoint is
  // direct sales-only.

  return validateCombinedChequeResponse(
    data,
    "DIRECT_SALES"
  );
}

// ==========================================
// 16. EXPORT COMPLETE ADMIN PAYMENT API
// ==========================================

export const adminPaymentApi = {

  // ========================================
  // EXISTING BANK TRANSFER PAYMENTS
  // ========================================

  getBankTransfers,

  getBankSlip,

  approveBankTransfer,

  rejectBankTransfer,

  // ========================================
  // EXISTING WHOLESALE CHEQUE PAYMENTS
  // ========================================

  getChequePayments,

  getChequeProof,

  approveCheque,

  confirmChequeCleared,

  rejectCheque,

  // ========================================
  // NEW COMBINED CHEQUE PAYMENT HISTORY
  // ========================================

  getAllChequePayments,

  // ========================================
  // EXISTING DIRECT SALES REMINDER ENDPOINT
  // ========================================

  getChequeReminders,
};

// ==========================================
// DEFAULT EXPORT
// ==========================================

export default adminPaymentApi;