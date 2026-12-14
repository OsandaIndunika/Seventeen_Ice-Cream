
const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const AUTH_STORAGE_KEY = "seventeen_auth";

// =====================================================
// FACTORY MANAGER DELIVERY API BASE
//
// Factory Manager delivery stock operations.
//
// Delivery Person and Sales Manager APIs remain separate.
//
// No delivery shift token or sales session is required.
// =====================================================

const DELIVERY_API_BASE =
  `${API_BASE}/api/factory-manager/delivery`;

// =====================================================
// GET JWT TOKEN
//
// Existing sessionStorage and localStorage
// authentication functionality preserved.
//
// Supported token formats:
//
// auth.token
// auth.accessToken
// auth.jwt
// auth.user.token
// auth.user.accessToken
// auth.user.jwt
// =====================================================

function getToken() {
  try {
    const raw =
      sessionStorage.getItem(AUTH_STORAGE_KEY) ??
      localStorage.getItem(AUTH_STORAGE_KEY);

    const auth = JSON.parse(raw || "null");

    const token =
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      auth?.user?.accessToken ||
      auth?.user?.jwt ||
      null;

    return typeof token === "string"
      ? token
          .trim()
          .replace(/^Bearer\s+/i, "")
          .trim()
      : null;

  } catch {
    return null;
  }
}

// =====================================================
// CREATE API ERROR
//
// Existing error properties preserved:
//
// error.message
// error.status
// error.endpoint
// error.data
//
// Used by FactoryDeliveryManagement.jsx.
// =====================================================

function createApiError(
  message,
  status,
  endpoint,
  data = null
) {
  const error = new Error(message);

  error.status = status;

  error.endpoint = endpoint;

  error.data = data;

  return error;
}

// =====================================================
// EXTRACT BACKEND ERROR MESSAGE
//
// Supports Spring Boot JSON error responses
// and ProblemDetail responses.
//
// Prevents entire HTML error pages from being
// displayed inside the React dashboard.
// =====================================================

function getBackendErrorMessage(data) {
  if (!data) return "";

  const candidates =
    typeof data === "string"
      ? [data]
      : [
          data.detail,
          data.message,
          data.error,
          data.title,
        ];

  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    const message = candidate.trim();

    if (!message) {
      continue;
    }

    // Ignore HTML error documents.

    if (
      /<!doctype\s+html/i.test(message) ||
      /<html[\s>]/i.test(message) ||
      /<body[\s>]/i.test(message) ||
      /<head[\s>]/i.test(message)
    ) {
      continue;
    }

    return message;
  }

  return "";
}

// =====================================================
// VALIDATE ARRAY RESPONSE
//
// All existing GET endpoints return arrays.
//
// An empty array is valid when no records exist.
//
// An invalid object or HTML response must not be
// interpreted as an empty vehicle inventory.
//
// Do not change, filter or recalculate stock fields.
//
// The original response records are preserved.
// =====================================================

function requireArrayResponse(data, path) {
  const endpoint =
    `${DELIVERY_API_BASE}${path}`;

  if (!Array.isArray(data)) {
    throw createApiError(
      `Invalid delivery stock response from ${path}. ` +
      "Expected an array of records.",

      0,

      endpoint,

      data
    );
  }

  // Validate that each array entry is a record.
  //
  // Do not require optional batch fields here.
  // An unallocated batch may legitimately contain
  // a null batchId or batchNumber.

  const invalidRecord = data.some(
    (row) =>
      row === null ||
      typeof row !== "object" ||
      Array.isArray(row)
  );

  if (invalidRecord) {
    throw createApiError(
      `Invalid inventory record returned by ${path}.`,

      0,

      endpoint,

      data
    );
  }

  return data;
}

// =====================================================
// API REQUEST HELPER
//
// Existing JWT authentication preserved.
//
// Actual database operations are performed by:
//
// FactoryDeliveryStockService.java
//
// ORIGINAL INVENTORY TABLES:
//
// public.delivery_vehicles
// public.vehicle_stock
// public.vehicle_batch_stock
// public.product_batches
// public.coolroom_batch_stock
// public.factory_vehicle_stock_transfers
//
// The API service does not execute database operations.
//
// No stock initialization.
// No daily stock reset.
// No production batch creation.
// No independent stock deduction.
// =====================================================

async function request(path, options = {}) {
  const endpoint =
    `${DELIVERY_API_BASE}${path}`;

  const token = getToken();

  // ===================================================
  // VERIFY EXISTING LOGIN SESSION
  // ===================================================

  if (!token) {
    throw createApiError(
      "Login session missing. Please sign in again.",

      401,

      endpoint
    );
  }

  // ===================================================
  // SEND AUTHENTICATED REQUEST
  //
  // Preserve existing Authorization header.
  //
  // no-store prevents cached stock information
  // from being reused during inventory refreshes.
  //
  // No automatic POST retries.
  // ===================================================

  let response;

  try {
    response = await fetch(
      endpoint,
      {
        ...options,

        cache: "no-store",

        headers: {
          Accept: "application/json",

          ...(options.body
            ? {
                "Content-Type": "application/json",
              }
            : {}),

          ...options.headers,

          Authorization: `Bearer ${token}`,
        },
      }
    );

  } catch (err) {

    // A failed network request does not prove
    // that a POST transaction was unsuccessful.
    //
    // The backend may already have committed
    // the stock replenishment.
    //
    // FactoryDeliveryManagement.jsx retains
    // the original transfer UUID.

    throw createApiError(
      "Cannot connect to Spring Boot. " +
      "Check whether the backend is running.",

      0,

      endpoint,

      {
        cause: err?.message || "Network error",
      }
    );
  }

  // ===================================================
  // READ BACKEND RESPONSE
  // ===================================================

  let text;

  try {
    text = await response.text();

  } catch (err) {
    throw createApiError(
      "Unable to read the server response. " +
      "The request result could not be confirmed.",

      0,

      endpoint,

      {
        responseStatus: response.status,

        cause:
          err?.message ||
          "Response read error",
      }
    );
  }

  // ===================================================
  // PARSE JSON RESPONSE
  //
  // Preserve original backend field names and values.
  //
  // Do not convert production batch numbers
  // into numeric values.
  //
  // Example:
  //
  // "055" remains "055".
  // ===================================================

  let data = null;

  let validJson = true;

  if (text.trim()) {
    try {
      data = JSON.parse(text);

    } catch {
      validJson = false;

      data = {
        message: text,
      };
    }
  }

  // ===================================================
  // HANDLE HTTP ERRORS
  // ===================================================

  if (!response.ok) {
    const backendMessage =
      getBackendErrorMessage(data);

    let message;

    // ===============================================
    // 401 UNAUTHORIZED
    //
    // Missing, invalid or expired authentication,
    // or an authentication filter issue.
    // ===============================================

    if (response.status === 401) {
      message =
        `Authentication required for ${path}. ` +
        "Please verify your login.";

      if (backendMessage) {
        message += ` ${backendMessage}`;
      }

    // ===============================================
    // 403 FORBIDDEN
    //
    // FACTORY_MANAGER role is required.
    //
    // Existing mandatory password change
    // restrictions may also apply.
    // ===============================================

    } else if (response.status === 403) {
      message =
        `Factory Manager access required for ${path}.`;

      if (backendMessage) {
        message += ` ${backendMessage}`;
      }

    // ===============================================
    // 400 BAD REQUEST
    //
    // Invalid vehicle ID.
    // Invalid coolroom stock ID.
    // Invalid UUID.
    // Invalid transfer quantity.
    // ===============================================

    } else if (response.status === 400) {
      message =
        backendMessage ||
        "Invalid stock management request.";

    // ===============================================
    // 404 NOT FOUND
    //
    // Vehicle or source batch not found.
    // Incorrect backend endpoint.
    // ===============================================

    } else if (response.status === 404) {
      message =
        backendMessage ||
        `Delivery stock resource not found: ${path}`;

    // ===============================================
    // 409 CONFLICT
    //
    // Supports the corrected backend's
    // inventory reconciliation errors.
    //
    // Examples:
    //
    // - Insufficient coolroom stock.
    //
    // - Aggregate and batch quantity mismatch.
    //
    // - Aggregate and batch reservation mismatch.
    //
    // - Invalid production batch allocation.
    //
    // - Concurrent stock changes.
    //
    // - Existing transfer UUID conflict.
    //
    // Preserve actual backend validation messages.
    // ===============================================

    } else if (response.status === 409) {
      message =
        backendMessage ||
        "Stock transfer conflict. Refresh the " +
        "current inventory and verify that aggregate " +
        "and batch stock quantities are synchronized.";

    // ===============================================
    // 500 AND OTHER SERVER ERRORS
    //
    // Examples:
    //
    // - Incorrect database table names.
    // - Incorrect SQL column names.
    // - Database transaction failure.
    // - Stock synchronization failure.
    //
    // Include the endpoint for diagnosis.
    // ===============================================

    } else if (response.status >= 500) {
      message =
        `Backend error (${response.status}) ` +
        `while requesting ${path}.`;

      if (validJson && backendMessage) {
        message += ` ${backendMessage}`;
      }

    // ===============================================
    // OTHER HTTP ERRORS
    // ===============================================

    } else {
      message =
        backendMessage ||
        `Request failed (${response.status}) ` +
        `while requesting ${path}.`;
    }

    throw createApiError(
      message,

      response.status,

      endpoint,

      data
    );
  }

  // ===================================================
  // VALIDATE SUCCESSFUL RESPONSE FORMAT
  //
  // A successful HTTP status with an empty or
  // non-JSON body is not sufficient to confirm
  // successful inventory retrieval or replenishment.
  //
  // Use status 0 because the operation's result
  // could not be confirmed from the response.
  // ===================================================

  if (!validJson || data === null) {
    throw createApiError(
      `Invalid server response from ${path}.`,

      0,

      endpoint,

      data
    );
  }

  return data;
}

// =====================================================
// GET ARRAY RESPONSE HELPER
//
// All five inventory GET endpoints use this helper.
//
// Existing response records are returned unchanged.
//
// No aggregate or batch quantities are recalculated.
// =====================================================

async function requestArray(path) {
  const data = await request(path);

  return requireArrayResponse(
    data,
    path
  );
}

// =====================================================
// DELIVERY STOCK APIS
//
// All existing exported function names preserved.
//
// Compatible with FactoryDeliveryManagement.jsx.
// =====================================================

// =====================================================
// GET BOTH EXISTING DELIVERY VEHICLES
//
// GET /api/factory-manager/delivery/vehicles
//
// Returns existing vehicles:
//
// LA-2398
// LA-2099
//
// Expected fields:
//
// vehicleId
// vehicleNumber
// status
//
// Existing vehicle IDs are preserved.
//
// No vehicle creation.
// No stock initialization.
// =====================================================

export function getDeliveryVehicles() {
  return requestArray("/vehicles");
}

// =====================================================
// GET ORIGINAL VEHICLE STOCK BY PRODUCTION BATCH
//
// GET /api/factory-manager/delivery/inventory
//
// CORRECT ORIGINAL INVENTORY TABLES:
//
// public.vehicle_stock
// public.vehicle_batch_stock
// public.product_batches
// public.wholesale_products
//
// DATABASE RELATIONSHIPS:
//
// delivery_vehicles.id
//     =
// vehicle_stock.vehicle_id
//
// vehicle_stock.id
//     =
// vehicle_batch_stock.vehicle_stock_id
//
// vehicle_batch_stock.batch_id
//     =
// product_batches.id
//
// Updated backend response fields:
//
// stockId
// vehicleStockId
// vehicleBatchStockId
// vehicleId
// vehicleNumber
// productId
// productName
// size
// flavour
// batchId
// batchNumber
// manufacturedDate
// expiryDate
// quantity
// batchQuantity
// remainingQuantity
// batchReservedQuantity
// reservedQuantity
// batchAvailableQuantity
// productTotalQuantity
// totalQuantity
// productReservedQuantity
// productAvailableQuantity
// batchAllocated
// stockStatus
//
// IMPORTANT:
//
// All original response fields are preserved.
//
// productTotalQuantity may be repeated for
// multiple batch records of the same product.
//
// Do not sum repeated aggregate quantities
// in this API service.
//
// Grouping and reconciliation display are handled
// by FactoryDeliveryManagement.jsx.
//
// Null batch IDs for unallocated stock are
// preserved for reconciliation warnings.
//
// Previous day's remaining stock is preserved.
// =====================================================

export function getVehicleInventory() {
  return requestArray("/inventory");
}

// =====================================================
// GET AVAILABLE FACTORY COOLROOM INVENTORY
//
// GET /api/factory-manager/delivery/coolroom-stock
//
// Retrieves available production batches from:
//
// Coolroom 1
// Coolroom 2
// Coolroom 3
//
// Expected response fields:
//
// coolroomStockId
// coolroomId
// coolroomName
// productId
// productName
// size
// flavour
// batchId
// batchNumber
// quantity
// availableQuantity
//
// Product names, sizes, flavours and production
// batch numbers are retrieved from PostgreSQL.
//
// Fruit & Nut and other existing flavours are
// supported dynamically.
//
// No hardcoded coolroom quantities.
// No new production stock is created here.
// =====================================================

export function getCoolroomInventory() {
  return requestArray("/coolroom-stock");
}

// =====================================================
// GET VEHICLE LOW STOCK ALERTS
//
// GET /api/factory-manager/delivery/low-stock
//
// Uses original aggregate vehicle stock through
// FactoryDeliveryStockService.java.
//
// Expected response fields:
//
// vehicleStockId
// vehicleId
// vehicleNumber
// productId
// productName
// size
// flavour
// remainingQuantity
// totalQuantity
// productTotalQuantity
// reservedQuantity
// availableQuantity
// stockStatus
//
// Alerts are calculated separately for each:
//
// - Vehicle.
// - Product ID.
// - Product flavour.
//
// Existing threshold:
//
// 0 units    : OUT_OF_STOCK
// 1-14 units : LOW_STOCK
// 15+ units  : NORMAL
//
// Actual stock calculations remain in the backend.
// =====================================================

export function getVehicleLowStockAlerts() {
  return requestArray("/low-stock");
}

// =====================================================
// GET EXISTING STOCK TRANSFER HISTORY
//
// GET /api/factory-manager/delivery/transfers
//
// Returns previously completed replenishments.
//
// Expected response fields:
//
// transferId
// transferKey
// coolroomId
// coolroomName
// vehicleId
// vehicleNumber
// productId
// productName
// size
// flavour
// batchId
// batchNumber
// quantity
// transferredQuantity
// transferredBy
// transferredAt
//
// All response fields are preserved.
//
// transferKey is used by the frontend to
// investigate previously uncertain transfers.
//
// No initial transfer history is generated.
// =====================================================

export function getVehicleTransferHistory() {
  return requestArray("/transfers");
}

// =====================================================
// VALIDATE POSITIVE INTEGER
//
// Accepts numeric values and decimal digit strings.
//
// Rejects:
//
// null
// undefined
// Boolean values
// Arrays
// Objects
// Negative values
// Fractional quantities
// Invalid numeric strings
//
// Existing numeric-string support is preserved.
// =====================================================

function positiveIntegerOf(value) {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    !/^\d+$/.test(value.trim())
  ) {
    return null;
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return null;
  }

  return number;
}

// =====================================================
// VALIDATE STOCK TRANSFER PAYLOAD
//
// Matches existing Spring Boot DTO:
//
// public record TransferRequest(
//     UUID transferKey,
//     Long vehicleId,
//     Long coolroomStockId,
//     Integer quantity
// ) {}
//
// Do not generate a different transfer UUID here.
//
// The component creates the original transferKey
// and reuses it when retrying the same operation.
// =====================================================

function validateTransferPayload(payload) {
  const endpoint =
    `${DELIVERY_API_BASE}/transfers`;

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    throw createApiError(
      "Stock transfer details are required.",

      400,

      endpoint
    );
  }

  // ===================================================
  // VALIDATE UNIQUE TRANSFER UUID
  // ===================================================

  const transferKey =
    typeof payload.transferKey === "string"
      ? payload.transferKey.trim()
      : "";

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (
    !transferKey ||
    !uuidPattern.test(transferKey)
  ) {
    throw createApiError(
      "A valid stock transfer UUID is required.",

      400,

      endpoint
    );
  }

  // ===================================================
  // VALIDATE EXISTING DELIVERY VEHICLE ID
  //
  // References delivery_vehicles.id.
  //
  // The backend verifies whether the vehicle
  // is LA-2398 or LA-2099.
  // ===================================================

  const vehicleId =
    positiveIntegerOf(payload.vehicleId);

  if (vehicleId === null) {
    throw createApiError(
      "Select a valid delivery vehicle.",

      400,

      endpoint
    );
  }

  // ===================================================
  // VALIDATE EXISTING COOLROOM STOCK ID
  //
  // References coolroom_batch_stock.id.
  //
  // The backend resolves the original product,
  // flavour and production batch using this ID.
  // ===================================================

  const coolroomStockId =
    positiveIntegerOf(
      payload.coolroomStockId
    );

  if (coolroomStockId === null) {
    throw createApiError(
      "Select a valid coolroom production batch.",

      400,

      endpoint
    );
  }

  // ===================================================
  // VALIDATE TRANSFER QUANTITY
  //
  // Must be a positive whole number.
  //
  // Java Integer maximum: 2147483647.
  //
  // Actual available coolroom stock is checked
  // within the backend database transaction.
  // ===================================================

  const quantity =
    positiveIntegerOf(payload.quantity);

  if (
    quantity === null ||
    quantity > 2147483647
  ) {
    throw createApiError(
      "Transfer quantity must be a valid " +
      "positive whole number.",

      400,

      endpoint
    );
  }

  // ===================================================
  // RETURN VALIDATED ORIGINAL REQUEST
  //
  // Only the four existing DTO fields are sent.
  //
  // Do not send calculated aggregate quantities,
  // batch quantities or reservation information.
  //
  // All actual quantities must be obtained from
  // PostgreSQL by the backend.
  // ===================================================

  return {
    transferKey,

    vehicleId,

    coolroomStockId,

    quantity,
  };
}

// =====================================================
// TRANSFER EXISTING COOLROOM STOCK TO DELIVERY VEHICLE
//
// POST /api/factory-manager/delivery/transfers
//
// Required backend transaction:
//
// STEP 1:
// Lock and validate the original destination vehicle.
//
// STEP 2:
// Lock and validate selected coolroom stock.
//
// STEP 3:
// Validate aggregate and production batch quantities.
//
// STEP 4:
// Deduct existing source stock from:
//
// public.coolroom_batch_stock
//
// STEP 5:
// Increase original aggregate stock in:
//
// public.vehicle_stock
//
// STEP 6:
// Increase or insert the corresponding batch
// allocation in the ORIGINAL table:
//
// public.vehicle_batch_stock
//
// Original relationship:
//
// vehicle_stock.id
//     =
// vehicle_batch_stock.vehicle_stock_id
//
// Existing batch:
// Increase its quantity.
//
// Different batch:
// Add an allocation for the existing production batch.
//
// STEP 7:
// Preserve existing aggregate and batch reservations.
//
// STEP 8:
// Verify final aggregate and batch reconciliation.
//
// STEP 9:
// Save transfer history in:
//
// public.factory_vehicle_stock_transfers
//
// STEP 10:
// Commit all operations within the same transaction.
//
// IMPORTANT:
//
// The redundant delivery_vehicle_batch_stock
// table is no longer used by the corrected services.
//
// No stock quantity is changed locally.
//
// No automatic POST retry is performed.
//
// All actual inventory updates are performed by
// FactoryDeliveryStockService.java.
// =====================================================

export async function transferStockToVehicle(payload) {
  const validatedPayload =
    validateTransferPayload(payload);

  const result = await request(
    "/transfers",
    {
      method: "POST",

      body: JSON.stringify(
        validatedPayload
      ),
    }
  );

  // ===================================================
  // VERIFY BACKEND TRANSFER CONFIRMATION
  //
  // Supports newly completed stock transfers:
  //
  // {
  //   success: true,
  //   alreadyTransferred: false
  // }
  //
  // Supports previously completed transfers:
  //
  // {
  //   success: true,
  //   alreadyTransferred: true
  // }
  //
  // A previously completed transfer must not
  // add the same stock a second time.
  // ===================================================

  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    result.success !== true
  ) {
    throw createApiError(
      "The backend did not confirm the stock transfer. " +
      "Verify transfer history before retrying.",

      0,

      `${DELIVERY_API_BASE}/transfers`,

      result
    );
  }

  // ===================================================
  // VERIFY CONFIRMED TRANSFER DETAILS
  //
  // The corrected backend returns transferId,
  // vehicleId and transferredQuantity.
  //
  // Validate these fields when present.
  //
  // Existing response compatibility is preserved
  // when optional fields are absent.
  //
  // If confirmation details do not match the
  // submitted request, retain the original UUID
  // through an uncertain-result error.
  // ===================================================

  const returnedVehicleId =
    result.vehicleId ??
    result.transfer?.vehicleId;

  const returnedQuantity =
    result.transferredQuantity ??
    result.quantity ??
    result.transfer?.quantity;

  const returnedTransferKey =
    result.transferKey ??
    result.transfer?.transferKey;

  if (
    returnedVehicleId != null &&
    positiveIntegerOf(returnedVehicleId) !==
      validatedPayload.vehicleId
  ) {
    throw createApiError(
      "The confirmed delivery vehicle does not match " +
      "the submitted stock transfer. " +
      "Verify transfer history before retrying.",

      0,

      `${DELIVERY_API_BASE}/transfers`,

      result
    );
  }

  if (
    returnedQuantity != null &&
    positiveIntegerOf(returnedQuantity) !==
      validatedPayload.quantity
  ) {
    throw createApiError(
      "The confirmed transfer quantity does not match " +
      "the submitted quantity. " +
      "Verify transfer history before retrying.",

      0,

      `${DELIVERY_API_BASE}/transfers`,

      result
    );
  }

  if (
    returnedTransferKey != null &&
    String(returnedTransferKey)
      .trim()
      .toLowerCase() !==
        validatedPayload.transferKey.toLowerCase()
  ) {
    throw createApiError(
      "The confirmed transfer key does not match " +
      "the original request. " +
      "Verify transfer history before retrying.",

      0,

      `${DELIVERY_API_BASE}/transfers`,

      result
    );
  }

  // ===================================================
  // RETURN ORIGINAL BACKEND RESPONSE
  //
  // Preserve all existing and additional fields:
  //
  // success
  // alreadyTransferred
  // transferId
  // vehicleId
  // vehicleNumber
  // coolroomId
  // coolroomName
  // productId
  // productName
  // size
  // flavour
  // batchId
  // batchNumber
  // transferredQuantity
  // remainingCoolroomQuantity
  // updatedVehicleBatchQuantity
  // updatedVehicleProductQuantity
  // stockStatus
  // message
  //
  // FactoryDeliveryManagement.jsx refreshes the
  // actual inventory after confirmed replenishment.
  //
  // No optimistic stock updates are made here.
  // ===================================================

  return result;
}
