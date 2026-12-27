const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const INVOICE_BASE =
  `${API_BASE}/api/outlet/pos/invoices`;

// =====================================================
// AUTHENTICATION
//
// Existing authentication storage retained.
// =====================================================

function getToken() {
  const raw =
    localStorage.getItem("seventeen_auth") ||
    sessionStorage.getItem("seventeen_auth");

  if (!raw) {
    return null;
  }

  try {
    const auth = JSON.parse(raw);

    if (typeof auth === "string") {
      return auth;
    }

    return (
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.data?.token ||
      null
    );
  } catch {
    return raw.startsWith("eyJ")
      ? raw
      : null;
  }
}

// =====================================================
// ERROR HANDLING
// =====================================================

function createApiError(message, status) {
  const error = new Error(message);

  error.status = status;

  return error;
}

function getErrorMessage(data, status) {
  if (status === 401) {
    return (
      "Your session has expired. " +
      "Please log in again."
    );
  }

  if (status === 403) {
    return (
      "You are not authorized to access " +
      "these invoices."
    );
  }

  if (status === 404) {
    return "The requested invoice was not found.";
  }

  if (
    typeof data === "string" &&
    data.trim()
  ) {
    return data;
  }

  return (
    data?.message ||
    data?.detail ||
    data?.error ||
    `Invoice request failed (${status}).`
  );
}

// =====================================================
// COMMON GET REQUEST
//
// Existing authenticated GET request retained.
//
// Supports:
//
// - JWT authentication.
// - Invoice history.
// - Invoice details.
// - AbortController.
// - Latest backend information.
//
// All invoice response fields are preserved.
// =====================================================

async function invoiceRequest(
  url,
  { signal } = {}
) {
  const token = getToken();

  if (!token) {
    throw createApiError(
      "Please log in to access invoice history.",
      401
    );
  }

  const response = await fetch(url, {
    method: "GET",

    headers: {
      Accept: "application/json",

      Authorization:
        `Bearer ${token.replace(/^Bearer\s+/i, "")}`,
    },

    signal,

    cache: "no-store",
  });

  const text = await response.text();

  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw createApiError(
      getErrorMessage(
        data,
        response.status
      ),

      response.status
    );
  }

  if (
    !data ||
    typeof data !== "object"
  ) {
    throw new Error(
      "Invalid invoice response received from server."
    );
  }

  return data;
}

// =====================================================
// VALIDATION
// =====================================================

function normalizeSaleId(value) {
  const saleId =
    String(value ?? "").trim();

  if (!/^[1-9]\d*$/.test(saleId)) {
    throw new Error(
      "Invalid sale ID."
    );
  }

  return saleId;
}

function validateDate(value, label) {
  if (!value) {
    return;
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new Error(
      `${label} must use YYYY-MM-DD.`
    );
  }

  const date =
    new Date(`${value}T00:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||

    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error(
      `${label} is invalid.`
    );
  }
}

// =====================================================
// NEW: NORMALIZE BATCH NUMBER
//
// Production batch numbers are identifiers,
// not numerical quantities.
//
// Preserve:
//
// "055"
// "055-P"
// "056-K"
// "057-S"
//
// Never convert batch numbers using Number()
// or parseInt(), because leading zeros
// would be lost.
//
// Missing batch information remains null.
// =====================================================

function normalizeBatchNumber(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  // The updated Spring Boot DTO returns
  // batch numbers as Strings.

  if (typeof value !== "string") {
    return null;
  }

  const batchNumber = value.trim();

  return batchNumber || null;
}

// =====================================================
// NEW: NORMALIZE SAVED BATCH ALLOCATION
//
// Backend DTO:
//
// BatchAllocation(
//     Long batchId,
//     String batchNumber,
//     int quantity
// )
//
// Database source:
//
// public.outlet_sale_batch_allocations
// public.product_batches
//
// Preserve original batch IDs and quantities.
//
// Do not create artificial batch records.
//
// Do not replace the sold quantity with
// the batch allocation quantity.
// =====================================================

function normalizeBatchAllocation(allocation) {
  if (
    !allocation ||
    typeof allocation !== "object" ||
    Array.isArray(allocation)
  ) {
    throw createApiError(
      "Invalid batch allocation received from server.",
      502
    );
  }

  return {
    // Preserve existing and future backend fields.

    ...allocation,

    // Preserve original batch identity.

    batchId:
      allocation.batchId ?? null,

    // Preserve leading zeros and letters.

    batchNumber:
      normalizeBatchNumber(
        allocation.batchNumber
      ),

    // Preserve original recorded allocation quantity.
    //
    // Missing values must not become zero.
    //
    // Invalid or incomplete historical quantities
    // remain available for traceability review.

    quantity:
      allocation.quantity ?? null,
  };
}

// =====================================================
// NEW: NORMALIZE SAVED BATCH ALLOCATIONS
//
// A packaged sale item may contain:
//
// - No historical batch records.
// - One historical batch record.
// - Multiple historical batch records.
//
// Preserve original allocation order.
//
// Do not remove records simply because
// different production batches have the
// same displayed batch number.
// =====================================================

function normalizeBatchAllocations(value) {
  // Older backend responses or historical invoices
  // may not contain batch information.

  if (
    value === null ||
    value === undefined
  ) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw createApiError(
      "Invalid invoice batch allocation list.",
      502
    );
  }

  return value.map(
    normalizeBatchAllocation
  );
}

// =====================================================
// NEW: RESOLVE BATCH DISPLAY VALUE
//
// The backend normally provides batchNumber.
//
// If the display value is unavailable but
// saved batch allocations exist, derive the
// display label from those actual allocations.
//
// This does not create new batch information.
//
// Distinct batch IDs remain preserved in
// the original batchAllocations list.
// =====================================================

function resolveBatchNumber(
  item,
  batchAllocations
) {
  // Use detailed saved allocations when available.

  if (batchAllocations.length > 0) {
    const batchNumbers = batchAllocations
      .map(
        (allocation) =>
          allocation.batchNumber
      )
      .filter(
        (batchNumber) =>
          batchNumber !== null
      );

    // Remove duplicate display labels only.
    //
    // The allocation records themselves
    // remain unchanged.

    const uniqueBatchNumbers = [
      ...new Set(batchNumbers),
    ];

    if (uniqueBatchNumbers.length === 0) {
      return null;
    }

    return uniqueBatchNumbers.join(", ");
  }

  // Support a backend response containing
  // only the recorded batch display value.

  return normalizeBatchNumber(
    item.batchNumber
  );
}

// =====================================================
// NEW: NORMALIZE PACKAGED INVOICE ITEM
//
// Existing original fields preserved:
//
// id
// saleId
// stockId
// productId
// productName
// productSize
// flavour
// quantity
// unitPrice
// lineTotal
//
// New fields:
//
// batchNumber
// batchAllocations
//
// No financial values are recalculated.
//
// No current freezer inventory is used.
//
// Each original sale item remains one item.
// =====================================================

function normalizePackagedItem(item) {
  if (
    !item ||
    typeof item !== "object" ||
    Array.isArray(item)
  ) {
    throw createApiError(
      "Invalid packaged invoice item received from server.",
      502
    );
  }

  const batchAllocations =
    normalizeBatchAllocations(
      item.batchAllocations
    );

  const batchNumber =
    resolveBatchNumber(
      item,
      batchAllocations
    );

  return {
    // Preserve all original product and
    // financial information.

    ...item,

    // Actual recorded batch number.

    batchNumber,

    // Actual historical batch allocations.

    batchAllocations,
  };
}

// =====================================================
// NEW: NORMALIZE COMPLETE INVOICE DETAILS
//
// Existing backend response:
//
// InvoiceDetailsResponse
//
// Contains:
//
// invoice
// packagedItems
// servingItems
// packagedSubtotal
// servingSubtotal
// calculatedTotal
// recordedTotal
// reconciliationDifference
// packagedQuantity
// servingQuantity
// totalQuantity
// lineTotalsMatch
// totalsMatch
// quantitiesMatch
// reconciliationRequired
// reconciliationMessage
// timeZone
// generatedAt
//
// All existing fields remain unchanged.
//
// Only packaged item batch information
// is normalized.
// =====================================================

function normalizeInvoiceDetails(
  data,
  requestedSaleId
) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw createApiError(
      "Invalid invoice details received from server.",
      502
    );
  }

  // ===================================================
  // VALIDATE ORIGINAL INVOICE HEADER
  // ===================================================

  if (
    !data.invoice ||
    typeof data.invoice !== "object" ||
    Array.isArray(data.invoice)
  ) {
    throw createApiError(
      "The original invoice header is unavailable.",
      502
    );
  }

  // ===================================================
  // VERIFY REQUESTED INVOICE ID
  //
  // Prevent an unexpected invoice response
  // from being displayed for another sale.
  //
  // Backend authorization remains authoritative.
  // ===================================================

  const returnedSaleId =
    String(
      data.invoice.saleId ?? ""
    ).trim();

  if (
    returnedSaleId !==
    String(requestedSaleId)
  ) {
    throw createApiError(
      "The returned invoice does not match " +
      "the requested sale.",
      502
    );
  }

  // ===================================================
  // VALIDATE ORIGINAL PACKAGED ITEMS
  //
  // A serving-only invoice legitimately
  // contains an empty packaged item list.
  // ===================================================

  if (!Array.isArray(data.packagedItems)) {
    throw createApiError(
      "Packaged invoice items are unavailable.",
      502
    );
  }

  // ===================================================
  // VALIDATE ORIGINAL SERVING ITEMS
  //
  // A packaged-only invoice legitimately
  // contains an empty serving item list.
  //
  // Existing cone and cup information
  // remains unchanged.
  // ===================================================

  if (!Array.isArray(data.servingItems)) {
    throw createApiError(
      "Serving invoice items are unavailable.",
      502
    );
  }

  // ===================================================
  // PRESERVE COMPLETE INVOICE RESPONSE
  //
  // Do not reconstruct the invoice response
  // using only selected fields.
  //
  // The spread operator preserves all existing
  // backend properties, including reconciliation.
  //
  // Only packagedItems is enhanced with
  // normalized batch information.
  // ===================================================

  return {
    ...data,

    packagedItems:
      data.packagedItems.map(
        normalizePackagedItem
      ),
  };
}

// =====================================================
// GET OUTLET INVOICE HISTORY
//
// GET /api/outlet/pos/invoices
//
// Existing function signature preserved.
//
// Existing date filtering, pagination
// and sale ID searching preserved.
//
// No additional batch allocation request
// is required for invoice history.
// =====================================================

export async function getOutletInvoiceHistory(
  {
    fromDate = "",

    toDate = "",

    saleId = "",

    page = 0,

    size = 20,
  } = {},

  { signal } = {}
) {
  validateDate(
    fromDate,
    "From date"
  );

  validateDate(
    toDate,
    "To date"
  );

  if (
    fromDate &&
    toDate &&
    fromDate > toDate
  ) {
    throw new Error(
      "From date cannot be after the to date."
    );
  }

  if (
    !Number.isInteger(page) ||
    page < 0
  ) {
    throw new Error(
      "Invalid page number."
    );
  }

  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > 100
  ) {
    throw new Error(
      "Page size must be between 1 and 100."
    );
  }

  const params =
    new URLSearchParams();

  if (fromDate) {
    params.set(
      "fromDate",
      fromDate
    );
  }

  if (toDate) {
    params.set(
      "toDate",
      toDate
    );
  }

  if (
    String(saleId ?? "").trim()
  ) {
    params.set(
      "saleId",
      normalizeSaleId(saleId)
    );
  }

  params.set(
    "page",
    String(page)
  );

  params.set(
    "size",
    String(size)
  );

  return invoiceRequest(
    `${INVOICE_BASE}?${params.toString()}`,

    { signal }
  );
}

// =====================================================
// UPDATED: GET INDIVIDUAL INVOICE DETAILS
//
// GET /api/outlet/pos/invoices/{saleId}
//
// Existing function signature preserved.
//
// Returns:
//
// - Original saved invoice.
// - Original packaged products.
// - Actual production batch numbers.
// - Actual production batch IDs.
// - Actual historical batch allocations.
// - Original cone and cup products.
// - Original product quantities.
// - Original unit prices.
// - Original line totals.
// - Original invoice totals.
// - Existing reconciliation information.
//
// Batch information comes from the updated:
//
// OutletInvoiceDto.java
// OutletInvoiceRepository.java
// OutletInvoiceService.java
//
// No additional HTTP request is required.
//
// No payment or inventory record is modified.
// =====================================================

export async function getOutletInvoiceDetails(
  saleId,

  { signal } = {}
) {
  const id =
    normalizeSaleId(saleId);

  // ===================================================
  // RETRIEVE COMPLETE BACKEND INVOICE
  // ===================================================

  const data =
    await invoiceRequest(
      `${INVOICE_BASE}/${encodeURIComponent(id)}`,

      { signal }
    );

  // ===================================================
  // PRESERVE ACTUAL SAVED BATCH INFORMATION
  //
  // The returned response is compatible with:
  //
  // useOutletInvoiceHistory.js
  // OutletInvoiceDetails.jsx
  // outletInvoicePdf.js
  //
  // Historical items without recorded batches
  // receive:
  //
  // batchNumber: null
  // batchAllocations: []
  //
  // The frontend can display "Not recorded".
  // ===================================================

  return normalizeInvoiceDetails(
    data,

    id
  );
}