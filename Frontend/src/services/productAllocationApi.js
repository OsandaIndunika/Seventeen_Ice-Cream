
const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

// =====================================================
// ADMIN MANUAL PRODUCT ALLOCATION API
//
// Existing backend endpoint retained:
//
// /api/admin/sorting
//
// Handled by:
//
// AdminProductAllocationController.java
// ProductAllocationService.java
//
// Frontend components:
//
// AdminProductAllocation.jsx
// ProductAllocationForm.jsx
// CoolroomStockOverview.jsx
// ProductAllocationHistory.jsx
//
// Production batch registration is handled separately:
//
// AdminBatchNumberManagement.jsx
// BatchRegistrationForm.jsx
// BatchNumberHistory.jsx
// productionApi.js
//
// No IoT device authentication.
// No ESP32-CAM communication.
// No servo controller communication.
// No AI sorting machine status.
// =====================================================

const BASE_PATH = "/api/admin/sorting";

const AUTH_STORAGE_KEY = "seventeen_auth";

const REQUEST_TIMEOUT = 15000;

// =====================================================
// GET EXISTING JWT TOKEN
//
// Supports the existing authentication information
// stored in localStorage or sessionStorage.
//
// Original authentication functionality preserved.
// =====================================================

function getToken() {
  const raw =
    localStorage.getItem(AUTH_STORAGE_KEY) ||
    sessionStorage.getItem(AUTH_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    const auth = JSON.parse(raw);

    if (typeof auth === "string") {
      return auth.trim() || null;
    }

    const token =
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.access_token ||
      auth?.data?.token ||
      auth?.data?.accessToken ||
      auth?.user?.token;

    if (
      typeof token !== "string" ||
      !token.trim()
    ) {
      return null;
    }

    return token.trim();

  } catch {
    return null;
  }
}

// =====================================================
// GET AUTHENTICATION HEADERS
//
// All manual product allocation endpoints require
// an authenticated Administrator.
//
// Existing JWT header functionality preserved.
// =====================================================

function getHeaders(hasBody = false) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Administrator authentication required. Please log in again."
    );
  }

  const authorization =
    /^Bearer\s+/i.test(token)
      ? token
      : `Bearer ${token}`;

  const headers = {
    Accept: "application/json",

    Authorization: authorization,
  };

  if (hasBody) {
    headers["Content-Type"] =
      "application/json";
  }

  return headers;
}

// =====================================================
// GET SERVER ERROR MESSAGE
// =====================================================

function getErrorMessage(data, status) {
  // Use the backend's validation message when
  // one is available.

  if (data && typeof data === "object") {
    const candidates = [
      data.message,

      data.detail,

      data.reason,

      data.error,
    ];

    for (const message of candidates) {
      if (
        typeof message === "string" &&
        message.trim() &&
        message !== "No message available"
      ) {
        return message;
      }
    }
  }

  // Preserve existing readable fallback messages.

  switch (status) {
    case 400:
      return "Invalid product allocation information.";

    case 401:
      return "Your session is invalid or has expired. Please log in again.";

    case 403:
      return "You do not have permission to access product allocation management.";

    case 404:
      return "The requested product, batch, coolroom or allocation resource was not found.";

    case 409:
      return "The allocation conflicts with existing stock information. Verify the request and refresh the data.";

    case 422:
      return "The submitted allocation information could not be processed.";

    case 500:
      return "An internal server error occurred. Check the Spring Boot backend logs.";

    case 503:
      return "The backend service is temporarily unavailable.";

    default:
      return `Request failed with HTTP status ${status}.`;
  }
}

// =====================================================
// READ SERVER RESPONSE
//
// Supports JSON responses and handles unexpected
// non-JSON responses without crashing.
//
// Existing functionality preserved.
// =====================================================

async function readResponse(response) {
  const text = await response.text();

  if (!text.trim()) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// =====================================================
// COMMON AUTHENTICATED API REQUEST
//
// Handles:
//
// - JWT authentication.
// - GET and POST requests.
// - JSON responses.
// - Backend validation errors.
// - Request timeouts.
// - Network connection errors.
//
// No automatic POST retries.
//
// Allocation retries must reuse the same requestKey
// generated by ProductAllocationForm.jsx.
//
// Existing request handling preserved.
// =====================================================

async function request(
  endpoint,
  options = {}
) {
  const {
    method = "GET",
    body,
  } = options;

  const hasBody =
    body !== undefined &&
    body !== null;

  const headers = getHeaders(hasBody);

  const controller =
    new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  );

  const url =
    `${API_BASE}${BASE_PATH}${endpoint}`;

  try {
    const response = await fetch(url, {
      method,

      headers,

      signal: controller.signal,

      cache: "no-store",

      redirect: "error",

      ...(hasBody
        ? {
            body: JSON.stringify(body),
          }
        : {}),
    });

    const data =
      await readResponse(response);

    // -------------------------------------------------
    // HANDLE UNSUCCESSFUL BACKEND RESPONSE
    // -------------------------------------------------

    if (!response.ok) {
      const error = new Error(
        getErrorMessage(
          data,
          response.status
        )
      );

      error.status = response.status;

      error.data = data;

      throw error;
    }

    // -------------------------------------------------
    // VALIDATE SUCCESSFUL RESPONSE
    // -------------------------------------------------

    if (data === null) {
      throw new Error(
        "The backend returned an empty or invalid JSON response."
      );
    }

    return data;

  } catch (error) {

    // -------------------------------------------------
    // REQUEST TIMEOUT
    // -------------------------------------------------

    if (
      error?.name === "AbortError"
    ) {
      if (method === "POST") {
        throw new Error(
          "The allocation request timed out. " +
            "The server may already have recorded the allocation. " +
            "Retry the same allocation request without changing its request reference."
        );
      }

      throw new Error(
        "The server took too long to respond. Please refresh the data and try again."
      );
    }

    // -------------------------------------------------
    // NETWORK CONNECTION ERROR
    // -------------------------------------------------

    if (error instanceof TypeError) {
      if (method === "POST") {
        throw new Error(
          "Unable to confirm the allocation response. " +
            "Check the backend connection and retry the same allocation request " +
            "to avoid recording stock twice."
        );
      }

      throw new Error(
        "Unable to connect to the backend. " +
          "Make sure Spring Boot is running and the API URL is correct."
      );
    }

    // Preserve backend validation errors.

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}

// =====================================================
// VALIDATE ARRAY RESPONSE
//
// All GET endpoints used by the existing allocation
// React components are expected to return JSON arrays.
// =====================================================

function requireArray(data, label) {
  if (!Array.isArray(data)) {
    throw new Error(
      `Invalid ${label} response received from the backend.`
    );
  }

  return data;
}

// =====================================================
// VALIDATE REQUIRED POSITIVE ID
//
// Existing ID validation preserved.
// =====================================================

function validatePositiveId(value, label) {
  const id = Number(value);

  if (
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      `A valid ${label} is required.`
    );
  }

  return id;
}

// =====================================================
// NEW: NORMALIZE OPTIONAL PRODUCTION QUANTITY
//
// Supports numeric values and numeric strings.
//
// Missing historical quantities remain NULL.
//
// Zero remains zero.
//
// Invalid or negative quantities are not treated
// as valid available production stock.
// =====================================================

function normalizeOptionalQuantity(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value === "string" &&
      !value.trim()
    )
  ) {
    return null;
  }

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  const quantity = Number(value);

  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 0
  ) {
    return null;
  }

  return quantity;
}

// =====================================================
// NEW: NORMALIZE REGISTERED PRODUCTION BATCH
//
// Production batches are now registered separately
// under Batch Number Management.
//
// New backend response fields:
//
// manufacturedQuantity
// unallocatedQuantity
// availableQuantity
//
// Existing frontend components originally used:
//
// availableQuantity
//
// This helper preserves the existing field and
// supports the new quantity fields.
//
// IMPORTANT:
//
// Never calculate available production quantity
// from original manufactured quantity.
//
// Never calculate it from current coolroom stock.
//
// Never initialize a missing historical quantity
// as new available stock.
// =====================================================

function normalizeProductionBatch(batch) {
  if (
    !batch ||
    typeof batch !== "object" ||
    Array.isArray(batch)
  ) {
    throw new Error(
      "Invalid production batch record received from the backend."
    );
  }

  // Original manufactured quantity.

  const manufacturedQuantity =
    normalizeOptionalQuantity(
      batch.manufacturedQuantity
    );

  // Existing available quantity field.

  const availableQuantity =
    normalizeOptionalQuantity(
      batch.availableQuantity
    );

  // New remaining unallocated quantity field.

  const unallocatedQuantity =
    normalizeOptionalQuantity(
      batch.unallocatedQuantity
    );

  // When both fields are supplied, they should
  // represent the same remaining production stock.
  //
  // Reject inconsistent responses rather than
  // enabling allocation using incorrect quantities.

  if (
    availableQuantity !== null &&
    unallocatedQuantity !== null &&
    availableQuantity !== unallocatedQuantity
  ) {
    throw new Error(
      "Inconsistent available production quantities for batch " +
      `${batch.batchNumber ?? batch.batchId ?? "unknown"}. ` +
      "Refresh the data and verify the backend batch response."
    );
  }

  // Support both the existing and new response formats.
  //
  // Missing quantities remain unknown.

  const remainingQuantity =
    unallocatedQuantity ??
    availableQuantity ??
    null;

  // Validate remaining quantity against the
  // original manufactured quantity when known.

  if (
    manufacturedQuantity !== null &&
    remainingQuantity !== null &&
    remainingQuantity > manufacturedQuantity
  ) {
    throw new Error(
      "Remaining production quantity exceeds manufactured quantity for batch " +
      `${batch.batchNumber ?? batch.batchId ?? "unknown"}.`
    );
  }

  return {
    ...batch,

    manufacturedQuantity,

    unallocatedQuantity:
      remainingQuantity,

    availableQuantity:
      remainingQuantity,
  };
}

// =====================================================
// 1. GET AVAILABLE PRODUCTS AND FLAVOURS
//
// GET /api/admin/sorting/products
//
// Used by:
//
// AdminProductAllocation.jsx
// ProductAllocationForm.jsx
//
// Example response:
//
// [
//   {
//     productId: "2l-tub",
//     productName: "Ice Cream Tub",
//     flavour: "Chocolate"
//   }
// ]
//
// The same existing product catalogue is used
// by Batch Number Management.
//
// Product prices are not modified.
//
// Existing endpoint and response preserved.
// =====================================================

export async function getAllocationProducts() {
  const data = await request(
    "/products"
  );

  return requireArray(
    data,
    "product catalogue"
  );
}

// =====================================================
// 2. GET AVAILABLE REGISTERED PRODUCTION BATCHES
//
// GET /api/admin/sorting/batches
//
// Optional filters:
//
// productId
// flavour
//
// Examples:
//
// getProductionBatches()
//
// getProductionBatches(
//   "2l-tub",
//   "Chocolate"
// )
//
// IMPORTANT:
//
// This endpoint is different from:
//
// GET /api/admin/production/batches
//
// The production endpoint returns registered
// batch history.
//
// The allocation endpoint returns only eligible
// batches with available unallocated stock.
//
// Expected response:
//
// [
//   {
//     batchId: 96,
//     batchNumber: "058",
//     productId: "4l-bag",
//     productName: "Ice Cream Bag",
//     flavour: "Fruit & Nut",
//     manufacturingDate: "2026-12-05",
//     expiryDate: "2027-03-05",
//     manufacturedQuantity: 200,
//     unallocatedQuantity: 150,
//     availableQuantity: 150
//   }
// ]
//
// Batch registration information is retrieved
// from the existing product_batches table.
//
// No batch numbers, manufacturing dates or
// expiry dates are created by this endpoint.
// =====================================================

export async function getProductionBatches(
  productId = null,
  flavour = null
) {
  const parameters =
    new URLSearchParams();

  if (
    productId !== null &&
    productId !== undefined &&
    String(productId).trim()
  ) {
    parameters.set(
      "productId",
      String(productId).trim()
    );
  }

  if (
    flavour !== null &&
    flavour !== undefined &&
    String(flavour).trim()
  ) {
    parameters.set(
      "flavour",
      String(flavour).trim()
    );
  }

  const query =
    parameters.toString();

  const endpoint = query
    ? `/batches?${query}`
    : "/batches";

  const data = await request(endpoint);

  // -------------------------------------------------
  // VALIDATE BATCH RESPONSE
  // -------------------------------------------------

  const batches = requireArray(
    data,
    "production batch"
  );

  // -------------------------------------------------
  // NORMALIZE NEW PRODUCTION QUANTITY FIELDS
  //
  // Preserve all existing batch information.
  //
  // Supports both original and updated backend
  // response formats.
  //
  // Invalid, expired and fully allocated batches
  // are excluded by the backend eligibility rules.
  //
  // The existing ProductAllocationForm also checks
  // that the available quantity is positive.
  // -------------------------------------------------

  return batches.map(
    normalizeProductionBatch
  );
}

// =====================================================
// 3. GET REGISTERED COOLROOMS
//
// GET /api/admin/sorting/coolrooms
//
// Retrieves existing active coolrooms:
//
// coolroomId
// coolroomName
// totalQuantity
//
// No hardcoded coolroom numbers.
//
// Current recorded stock is not physical
// storage capacity.
//
// Existing functionality preserved.
// =====================================================

export async function getCoolrooms() {
  const data = await request(
    "/coolrooms"
  );

  return requireArray(
    data,
    "coolroom"
  );
}

// =====================================================
// 4. CONFIRM MANUAL PRODUCT ALLOCATION
//
// POST /api/admin/sorting/allocations
//
// Required request:
//
// {
//   requestKey: "unique UUID",
//   batchId: 1,
//   productId: "2l-tub",
//   flavour: "Chocolate",
//   quantity: 50,
//   coolroomId: 2,
//   physicallyConfirmed: true
// }
//
// Production batches are registered separately
// under Batch Number Management.
//
// The Administrator only selects:
//
// Product type.
// Flavour.
// Existing registered batch.
// Quantity to transfer.
// Destination coolroom.
//
// The Administrator confirms that the products
// have physically been transferred.
//
// The backend:
//
// 1. Validates the Administrator.
// 2. Validates product and flavour.
// 3. Validates production batch.
// 4. Validates manufacturing and expiry dates.
// 5. Validates available production quantity.
// 6. Validates the destination coolroom.
// 7. Records allocation history.
// 8. Deducts unallocated production stock.
// 9. Increases destination coolroom stock.
//
// Original manufactured_quantity remains unchanged.
//
// All database updates execute inside a transaction.
//
// IMPORTANT:
//
// requestKey must be supplied by the form.
//
// Do not generate a new requestKey here because
// retries must use the original request reference.
//
// Existing allocation request structure preserved.
// =====================================================

export async function createProductAllocation(
  payload
) {
  // -------------------------------------------------
  // VALIDATE REQUEST OBJECT
  // -------------------------------------------------

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    throw new Error(
      "Product allocation details are required."
    );
  }

  // -------------------------------------------------
  // VALIDATE UNIQUE REQUEST KEY
  // -------------------------------------------------

  const requestKey =
    typeof payload.requestKey === "string"
      ? payload.requestKey.trim()
      : "";

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(requestKey)) {
    throw new Error(
      "A valid unique allocation request key is required."
    );
  }

  // -------------------------------------------------
  // VALIDATE REGISTERED PRODUCTION BATCH
  //
  // batchId references the existing product_batches
  // database record.
  //
  // Do not submit a new batch number.
  // Do not submit manufacturing or expiry dates.
  // -------------------------------------------------

  const batchId = validatePositiveId(
    payload.batchId,
    "production batch"
  );

  // -------------------------------------------------
  // VALIDATE PRODUCT
  // -------------------------------------------------

  const productId =
    typeof payload.productId === "string"
      ? payload.productId.trim()
      : "";

  if (
    !productId ||
    productId.length > 40
  ) {
    throw new Error(
      "Please select a valid product."
    );
  }

  // -------------------------------------------------
  // VALIDATE PRODUCT FLAVOUR
  // -------------------------------------------------

  const flavour =
    typeof payload.flavour === "string"
      ? payload.flavour.trim()
      : "";

  if (
    !flavour ||
    flavour.length > 100
  ) {
    throw new Error(
      "Please select a valid product flavour."
    );
  }

  // -------------------------------------------------
  // VALIDATE ALLOCATION QUANTITY
  //
  // Existing maximum allocation quantity preserved.
  //
  // Matches ProductAllocationService.java.
  //
  // Original manufactured batch quantity can be
  // greater than the maximum single transfer.
  //
  // Actual remaining stock is validated by
  // the backend transaction.
  // -------------------------------------------------

  const quantity = Number(
    payload.quantity
  );

  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 10000
  ) {
    throw new Error(
      "Allocation quantity must be between 1 and 10000 units."
    );
  }

  // -------------------------------------------------
  // VALIDATE DESTINATION COOLROOM
  // -------------------------------------------------

  const coolroomId = validatePositiveId(
    payload.coolroomId,
    "destination coolroom"
  );

  // -------------------------------------------------
  // VALIDATE PHYSICAL TRANSFER CONFIRMATION
  // -------------------------------------------------

  if (
    payload.physicallyConfirmed !== true
  ) {
    throw new Error(
      "Confirm that the products have physically been placed in the selected coolroom."
    );
  }

  // -------------------------------------------------
  // PREPARE FINAL BACKEND REQUEST
  //
  // Existing Java DTO fields preserved.
  //
  // Batch number and dates are retrieved by
  // the backend using batchId.
  //
  // Original manufactured quantity is not
  // supplied by the allocation request.
  //
  // Remaining quantity is calculated by the
  // backend, not trusted from the frontend.
  // -------------------------------------------------

  const allocationRequest = {
    requestKey,

    batchId,

    productId,

    flavour,

    quantity,

    coolroomId,

    physicallyConfirmed: true,
  };

  // -------------------------------------------------
  // SEND CONFIRMED MANUAL ALLOCATION
  // -------------------------------------------------

  const result = await request(
    "/allocations",
    {
      method: "POST",

      body: allocationRequest,
    }
  );

  // -------------------------------------------------
  // VALIDATE SUCCESSFUL ALLOCATION RESPONSE
  // -------------------------------------------------

  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    result.success !== true
  ) {
    throw new Error(
      result?.message ||
        "Product allocation could not be confirmed."
    );
  }

  // -------------------------------------------------
  // RETURN SUCCESSFUL ALLOCATION DETAILS
  //
  // Preserve all existing backend response fields.
  //
  // Existing fields:
  //
  // success
  // duplicate
  // allocationId
  // requestKey
  // batchId
  // batchNumber
  // productId
  // productName
  // flavour
  // quantity
  // coolroomId
  // coolroomName
  // remainingQuantity
  // allocatedBy
  // allocatedAt
  // coolroomBatchQuantity
  // status
  // message
  //
  // New optional fields:
  //
  // manufacturedQuantity
  // unallocatedQuantity
  //
  // Keep historical remainingQuantity separate
  // from any current unallocated quantity.
  //
  // A duplicate response must not cause another
  // stock modification.
  // -------------------------------------------------

  return result;
}

// =====================================================
// 5. GET MANUAL ALLOCATION HISTORY
//
// GET /api/admin/sorting/allocations
//
// Used by:
//
// AdminProductAllocation.jsx
// ProductAllocationHistory.jsx
//
// Returns completed manual product allocations.
//
// Includes:
//
// Allocation ID.
// Unique request reference.
// Product type.
// Flavour.
// Registered production batch number.
// Manufacturing date.
// Expiry date.
// Transferred quantity.
// Destination coolroom.
// Remaining quantity at allocation time.
// Administrator.
// Allocation date and time.
// Completion status.
//
// The existing backend returns the latest
// 200 allocation records.
//
// Historical quantities are not recalculated
// from current production stock.
//
// No AI detection confidence.
// No servo event history.
//
// Existing functionality preserved.
// =====================================================

export async function getAllocationHistory() {
  const data = await request(
    "/allocations"
  );

  return requireArray(
    data,
    "allocation history"
  );
}

// =====================================================
// 6. GET CURRENT COOLROOM STOCK
//
// GET /api/admin/sorting/stock
//
// Optional coolroomId filter.
//
// Examples:
//
// getCoolroomStock()
//
// getCoolroomStock(2)
//
// Used by:
//
// AdminProductAllocation.jsx
// CoolroomStockOverview.jsx
//
// Returns actual recorded batch-based coolroom stock.
//
// Existing database sources:
//
// public.coolrooms
// public.coolroom_batch_stock
// public.product_batches
// public.wholesale_products
//
// Expected response:
//
// [
//   {
//     stockId: 12,
//     coolroomId: 2,
//     coolroomName: "Coolroom 2",
//     batchId: 96,
//     batchNumber: "058",
//     productId: "4l-bag",
//     productName: "Ice Cream Bag",
//     flavour: "Fruit & Nut",
//     manufacturingDate: "2026-12-05",
//     expiryDate: "2027-03-05",
//     quantity: 50,
//     expired: false
//   }
// ]
//
// The same production batch can appear in multiple
// coolrooms with different current quantities.
//
// IMPORTANT:
//
// quantity is the current quantity stored in
// the specified coolroom.
//
// It is not the original manufactured quantity.
//
// It is not the remaining unallocated quantity.
//
// It is not the sum of historical allocations.
//
// Registering a new production batch does not
// directly increase coolroom stock.
//
// Existing functionality preserved.
// =====================================================

export async function getCoolroomStock(
  coolroomId = null
) {
  const parameters =
    new URLSearchParams();

  if (
    coolroomId !== null &&
    coolroomId !== undefined &&
    coolroomId !== "" &&
    coolroomId !== "ALL"
  ) {
    const id = validatePositiveId(
      coolroomId,
      "coolroom"
    );

    parameters.set(
      "coolroomId",
      String(id)
    );
  }

  const query =
    parameters.toString();

  const endpoint = query
    ? `/stock?${query}`
    : "/stock";

  const data = await request(endpoint);

  // Preserve existing stock response exactly.
  //
  // CoolroomStockOverview.jsx groups the
  // stock records by coolroom and applies
  // product, flavour and expiry filters.

  return requireArray(
    data,
    "coolroom stock"
  );
}
