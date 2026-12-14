const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

// =====================================================
// UPDATED: FACTORY MANAGER COOLROOM MANAGEMENT API
//
// PREVIOUS RESPONSIBILITY:
//
// ADMIN
//
// NEW RESPONSIBILITY:
//
// FACTORY_MANAGER
//
// Backend:
//
// AdminCoolroomManagementController.java
// AdminCoolroomManagementService.java
//
// Updated backend authorization:
//
// @PreAuthorize("hasRole('FACTORY_MANAGER')")
//
// All management endpoints now require an
// authenticated Factory Manager account.
//
// Existing API base path:
//
// /api/admin/coolrooms
//
// IMPORTANT:
//
// Existing filename, API paths and exported
// function names are intentionally preserved
// for compatibility with existing components.
//
// Authorization is enforced by Spring Boot,
// not by the API path or JavaScript function name.
//
// =====================================================
// SUPPORTED FUNCTIONALITY
// =====================================================
//
// 1. Retrieve registered coolrooms.
// 2. Create new empty coolrooms.
// 3. Retrieve coolroom removal preview.
// 4. Relocate stock and remove coolrooms.
// 5. Retrieve coolroom transfer history.
// 6. Retrieve coolroom removal history.
//
// =====================================================
// RESPONSIBILITY DISTRIBUTION
// =====================================================
//
// FACTORY MANAGER:
//
// - Coolroom Management.
// - Create new empty coolrooms.
// - Relocate stock during coolroom removal.
// - Remove emptied coolrooms.
// - View coolroom transfer history.
// - View coolroom removal history.
//
// ADMINISTRATOR:
//
// - Production batch registration.
// - Manual product allocation.
// - Product allocation history.
// - Read-only Coolroom Stock Overview.
//
// Existing Product Allocation API remains separate.
//
// Existing Admin Coolroom Stock Overview:
//
// /api/admin/coolroom-stock
//
// Existing Factory Manager delivery stock API:
//
// /api/factory-manager/delivery/coolroom-stock
//
// These independent APIs are not modified here.
//
// Existing request validation, JWT handling,
// timeouts, stock relocation payloads and
// response structures remain unchanged.
// =====================================================

const BASE_PATH = "/api/admin/coolrooms";

const AUTH_STORAGE_KEY = "seventeen_auth";

const REQUEST_TIMEOUT = 15000;

const MAX_NAME_LENGTH = 100;

const MAX_DESCRIPTION_LENGTH = 255;

// =====================================================
// GET EXISTING JWT TOKEN
//
// Existing authentication storage and token
// retrieval functionality preserved.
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
// AUTHENTICATION HEADERS
//
// UPDATED:
//
// Coolroom Management now requires Factory
// Manager authentication.
//
// Existing JWT authorization header handling
// remains unchanged.
//
// Actual role authorization is enforced by:
//
// SecurityConfig.java
//
// AdminCoolroomManagementController.java
//
// AdminCoolroomManagementService.java
//
// No frontend role override is performed.
// =====================================================

function getHeaders(hasBody = false) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Factory Manager authentication required. Please log in again."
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
// BACKEND ERROR MESSAGES
//
// Existing backend error messages are preserved.
//
// HTTP 403 fallback message now reflects the
// Factory Manager's Coolroom Management role.
//
// All other error handling remains unchanged.
// =====================================================

function getErrorMessage(data, status) {
  if (
    data &&
    typeof data === "object"
  ) {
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

  switch (status) {
    case 400:
      return "Invalid coolroom management information.";

    case 401:
      return "Your session has expired. Please log in again.";

    case 403:
      return "Only Factory Managers can manage factory coolrooms.";

    case 404:
      return "The requested coolroom or stock record was not found.";

    case 409:
      return (
        "The coolroom operation conflicts with existing inventory. " +
        "Refresh the stock information and verify the requested operation."
      );

    case 422:
      return "The submitted coolroom operation could not be processed.";

    case 500:
      return "An internal server error occurred. Check the Spring Boot backend logs.";

    case 503:
      return "The backend service is temporarily unavailable.";

    default:
      return `Request failed with HTTP status ${status}.`;
  }
}

// =====================================================
// READ JSON RESPONSE
//
// Existing response parsing remains unchanged.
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
// All requests communicate with:
//
// /api/admin/coolrooms
//
// This API now authorizes FACTORY_MANAGER.
//
// Existing request methods, JSON handling,
// timeout handling and error handling preserved.
//
// Modification requests are never automatically retried.
//
// Coolroom removal retries must retain their original
// operationKey and transfer payload.
// =====================================================

async function request(
  endpoint = "",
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

    if (data === null) {
      throw new Error(
        "The backend returned an empty or invalid JSON response."
      );
    }

    return data;

  } catch (error) {

    // =================================================
    // EXISTING REQUEST TIMEOUT HANDLING
    //
    // Modification requests may have completed
    // even if the frontend did not receive
    // the successful response.
    //
    // Do not automatically resubmit operations.
    // =================================================

    if (error?.name === "AbortError") {
      if (method !== "GET") {
        throw new Error(
          "The coolroom operation timed out. " +
          "The backend may already have completed the operation. " +
          "Verify the current coolroom records before submitting again."
        );
      }

      throw new Error(
        "The server took too long to respond. Please refresh and try again."
      );
    }

    // =================================================
    // EXISTING NETWORK ERROR HANDLING
    // =================================================

    if (error instanceof TypeError) {
      if (method !== "GET") {
        throw new Error(
          "Unable to confirm the coolroom operation. " +
          "Check the backend connection and verify whether the operation was completed."
        );
      }

      throw new Error(
        "Unable to connect to the backend. " +
        "Make sure Spring Boot is running and the API URL is correct."
      );
    }

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}

// =====================================================
// RESPONSE VALIDATION
//
// Existing validation helpers preserved.
// =====================================================

function requireArray(data, label) {
  if (!Array.isArray(data)) {
    throw new Error(
      `Invalid ${label} response received from the backend.`
    );
  }

  return data;
}

function requireObject(data, label) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      `Invalid ${label} response received from the backend.`
    );
  }

  return data;
}

function requireSuccess(data, fallback) {
  const result = requireObject(
    data,
    "coolroom operation"
  );

  if (result.success !== true) {
    throw new Error(
      result.message || fallback
    );
  }

  return result;
}

// =====================================================
// VALIDATE POSITIVE INTEGER ID
//
// Existing ID validation remains unchanged.
// =====================================================

function validatePositiveId(
  value,
  label
) {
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
// VALIDATE UUID
//
// Existing coolroom removal operation key
// validation remains unchanged.
//
// The same operation key must be retained
// when retrying the same removal operation.
// =====================================================

function validateOperationKey(value) {
  const operationKey =
    typeof value === "string"
      ? value.trim()
      : "";

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(operationKey)) {
    throw new Error(
      "A valid unique operation key is required."
    );
  }

  return operationKey;
}

// =====================================================
// 1. GET REGISTERED COOLROOMS
//
// GET /api/admin/coolrooms
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Returns existing registered active coolrooms.
//
// Newly created empty coolrooms are included.
//
// Removed coolrooms are excluded according
// to existing backend behavior.
//
// No stock quantities are changed.
//
// IMPORTANT:
//
// Existing exported function name:
//
// getAdminCoolrooms()
//
// is intentionally preserved to avoid changing
// existing Coolroom Management component imports.
//
// The function now communicates with the
// Factory Manager-authorized management API.
//
// Admin Product Allocation retrieves its
// coolroom list through its independent API.
// =====================================================

export async function getAdminCoolrooms() {
  const data = await request("");

  return requireArray(
    data,
    "coolroom list"
  );
}

// =====================================================
// 2. CREATE NEW EMPTY COOLROOM
//
// POST /api/admin/coolrooms
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Request:
//
// {
//   coolroomName: "Coolroom 4",
//   description: "Optional description"
// }
//
// Initial quantity is zero.
//
// No production batches or stock records are
// independently created by the frontend.
//
// Newly created coolrooms become available
// to the Administrator through:
//
// - Existing Product Allocation.
// - Admin Coolroom Stock Overview.
//
// Existing name and description validation
// remain unchanged.
// =====================================================

export async function createCoolroom(payload) {
  requireObject(
    payload,
    "create coolroom request"
  );

  const coolroomName =
    typeof payload.coolroomName === "string"
      ? payload.coolroomName.trim()
      : "";

  if (!coolroomName) {
    throw new Error(
      "Coolroom name is required."
    );
  }

  if (
    coolroomName.length >
    MAX_NAME_LENGTH
  ) {
    throw new Error(
      `Coolroom name cannot exceed ${MAX_NAME_LENGTH} characters.`
    );
  }

  const description =
    typeof payload.description === "string"
      ? payload.description.trim()
      : "";

  if (
    description.length >
    MAX_DESCRIPTION_LENGTH
  ) {
    throw new Error(
      `Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`
    );
  }

  const result = await request("", {
    method: "POST",

    body: {
      coolroomName,

      ...(description
        ? { description }
        : {}),
    },
  });

  return requireSuccess(
    result,
    "Coolroom could not be created."
  );
}

// =====================================================
// 3. GET COOLROOM REMOVAL PREVIEW
//
// GET /api/admin/coolrooms/{id}/removal-preview
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Retrieves:
//
// - Source coolroom details.
// - Total current quantity.
// - Existing batch stock.
// - Available destination coolrooms.
// - Whether removal is permitted.
//
// This endpoint does not modify stock.
//
// Preview quantities are validated again by
// the backend when removal is confirmed.
//
// Existing response validation preserved.
// =====================================================

export async function getCoolroomRemovalPreview(
  coolroomId
) {
  const id = validatePositiveId(
    coolroomId,
    "coolroom"
  );

  const data = await request(
    `/${id}/removal-preview`
  );

  const preview = requireObject(
    data,
    "coolroom removal preview"
  );

  requireArray(
    preview.stock,
    "source coolroom stock"
  );

  requireArray(
    preview.destinationCoolrooms,
    "destination coolroom"
  );

  return preview;
}

// =====================================================
// 4. RELOCATE STOCK AND REMOVE COOLROOM
//
// POST /api/admin/coolrooms/{id}/remove
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Request:
//
// {
//   operationKey: "unique UUID",
//   physicallyConfirmed: true,
//   transfers: [
//     {
//       batchId: 12,
//       destinationCoolroomId: 2,
//       quantity: 100
//     },
//     {
//       batchId: 12,
//       destinationCoolroomId: 3,
//       quantity: 50
//     }
//   ]
// }
//
// Empty coolrooms use transfers: [].
//
// All stock must be accounted for before removal.
//
// Backend performs transactional stock relocation
// and soft deletion of the source coolroom.
//
// Existing production batch IDs, batch numbers,
// manufacturing dates and expiry dates remain
// unchanged.
//
// Original manufactured quantities and
// unallocated production quantities remain unchanged.
//
// Updated coolroom quantities become available
// in the Admin Coolroom Stock Overview after
// the existing transaction completes.
//
// Existing operation UUID validation,
// physical transfer confirmation, quantity
// validation and duplicate transfer merging
// remain unchanged.
// =====================================================

export async function removeCoolroom(
  coolroomId,
  payload
) {
  const sourceCoolroomId =
    validatePositiveId(
      coolroomId,
      "source coolroom"
    );

  requireObject(
    payload,
    "coolroom removal request"
  );

  const operationKey =
    validateOperationKey(
      payload.operationKey
    );

  // ===================================================
  // REQUIRE PHYSICAL STOCK RELOCATION CONFIRMATION
  // ===================================================

  if (
    payload.physicallyConfirmed !== true
  ) {
    throw new Error(
      "Confirm that all required physical stock relocations have been completed."
    );
  }

  // ===================================================
  // VALIDATE TRANSFER ARRAY
  //
  // An empty array is allowed for an empty coolroom.
  //
  // Backend verifies that no stock remains.
  // ===================================================

  if (
    !Array.isArray(payload.transfers)
  ) {
    throw new Error(
      "Stock relocation details must be supplied."
    );
  }

  // ===================================================
  // MERGE DUPLICATE TRANSFER ENTRIES
  //
  // Merge entries belonging to the same
  // production batch and destination coolroom.
  //
  // Existing merging functionality preserved.
  // ===================================================

  const mergedTransfers = new Map();

  for (const item of payload.transfers) {
    requireObject(
      item,
      "stock relocation"
    );

    const batchId =
      validatePositiveId(
        item.batchId,
        "production batch"
      );

    const destinationCoolroomId =
      validatePositiveId(
        item.destinationCoolroomId,
        "destination coolroom"
      );

    // =================================================
    // PREVENT SELF-TRANSFERS
    // =================================================

    if (
      destinationCoolroomId ===
      sourceCoolroomId
    ) {
      throw new Error(
        "The source coolroom cannot be selected as its own destination."
      );
    }

    // =================================================
    // VALIDATE TRANSFER QUANTITY
    //
    // Must be a positive whole number within
    // the supported PostgreSQL INTEGER limit.
    // =================================================

    const quantity =
      Number(item.quantity);

    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > 2147483647
    ) {
      throw new Error(
        "Each relocation quantity must be a valid positive whole number."
      );
    }

    // =================================================
    // IDENTIFY MATCHING BATCH AND DESTINATION
    // =================================================

    const key =
      `${batchId}:${destinationCoolroomId}`;

    const previous =
      mergedTransfers.get(key);

    const totalQuantity =
      (previous?.quantity || 0) +
      quantity;

    if (
      totalQuantity > 2147483647
    ) {
      throw new Error(
        "The relocation quantity exceeds the supported limit."
      );
    }

    mergedTransfers.set(key, {
      batchId,

      destinationCoolroomId,

      quantity: totalQuantity,
    });
  }

  // ===================================================
  // PREPARE NORMALIZED TRANSFER ARRAY
  // ===================================================

  const transfers =
    Array.from(
      mergedTransfers.values()
    );

  // ===================================================
  // SUBMIT EXISTING COOLROOM REMOVAL REQUEST
  //
  // Existing API path and request payload
  // remain unchanged.
  //
  // The authenticated Factory Manager's
  // identity is resolved by the backend.
  //
  // No user email or user ID is submitted
  // through the request body.
  // ===================================================

  const result = await request(
    `/${sourceCoolroomId}/remove`,
    {
      method: "POST",

      body: {
        operationKey,

        physicallyConfirmed: true,

        transfers,
      },
    }
  );

  return requireSuccess(
    result,
    "Coolroom could not be removed."
  );
}

// =====================================================
// 5. GET COOLROOM STOCK RELOCATION HISTORY
//
// GET /api/admin/coolrooms/transfers
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Historical records remain available even when
// the original source coolroom is deactivated.
//
// Existing historical Administrator records
// remain preserved.
//
// New transfers record the authenticated
// Factory Manager through the backend.
//
// No stock modifications are performed.
//
// Existing response validation preserved.
// =====================================================

export async function getCoolroomTransferHistory() {
  const data = await request(
    "/transfers"
  );

  return requireArray(
    data,
    "coolroom transfer history"
  );
}

// =====================================================
// 6. GET COOLROOM REMOVAL HISTORY
//
// GET /api/admin/coolrooms/removal-history
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Retrieves previously completed coolroom removals.
//
// Includes:
//
// - Previously empty removed coolrooms.
// - Coolrooms removed after stock relocation.
// - Total transferred quantities.
// - Historical removal information.
//
// Original coolroom records are preserved
// for historical auditing.
//
// Existing Administrator removal history
// remains unchanged.
//
// New removal operations record the authenticated
// Factory Manager through the backend.
//
// Existing API path, response fields and
// validation remain unchanged.
// =====================================================

export async function getCoolroomRemovalHistory() {
  const data = await request(
    "/removal-history"
  );

  return requireArray(
    data,
    "coolroom removal history"
  );
}