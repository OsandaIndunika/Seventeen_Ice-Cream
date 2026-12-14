const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

// =====================================================
// UPDATED: ADMIN READ-ONLY COOLROOM STOCK API
//
// PREVIOUS RESPONSIBILITY:
//
// FACTORY_MANAGER
//
// NEW RESPONSIBILITY:
//
// ADMIN
//
// Previous API:
//
// /api/factory-manager/coolroom-stock
//
// Updated API:
//
// /api/admin/coolroom-stock
//
// Backend:
//
// FactoryManagerCoolroomStockController.java
//
// Updated controller authorization:
//
// @PreAuthorize("hasRole('ADMIN')")
//
// Shared service:
//
// ProductAllocationService.java
//
// =====================================================
// EXISTING FUNCTIONALITY PRESERVED
// =====================================================
//
// Production batch registration and product allocation
// remain restricted to the Administrator.
//
// Coolroom creation, removal and stock relocation
// are now managed by the Factory Manager.
//
// The Administrator can retrieve actual coolroom
// inventory through this read-only API.
//
// IMPORTANT:
//
// Existing filename and exported function names
// are intentionally preserved to avoid unnecessary
// changes to existing frontend component imports.
//
// Authorization is determined by Spring Boot,
// not by JavaScript function names.
//
// This API only supports GET requests.
//
// Existing Factory Manager delivery stock APIs
// remain independent and unchanged.
// =====================================================

const BASE_PATH =
  "/api/admin/coolroom-stock";

const AUTH_STORAGE_KEY = "seventeen_auth";

const REQUEST_TIMEOUT = 15000;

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

    return (
      typeof token === "string" &&
      token.trim()
    )
      ? token.trim()
      : null;

  } catch {

    return null;
  }
}

// =====================================================
// AUTHENTICATED READ-ONLY ADMIN API REQUEST
//
// Existing GET request functionality preserved.
//
// Administrator authorization is enforced by:
//
// SecurityConfig.java
//
// FactoryManagerCoolroomStockController.java
//
// No frontend role override is performed.
//
// Existing JWT authentication remains unchanged.
// =====================================================

async function request(endpoint = "") {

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

  const controller =
    new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT
  );

  try {

    const response = await fetch(

      `${API_BASE}${BASE_PATH}${endpoint}`,

      {
        method: "GET",

        headers: {
          Accept: "application/json",

          Authorization: authorization,
        },

        signal: controller.signal,

        cache: "no-store",

        redirect: "error",
      }
    );

    // =================================================
    // READ BACKEND RESPONSE
    //
    // Existing JSON response handling preserved.
    // =================================================

    const text = await response.text();

    let data = null;

    try {

      data = JSON.parse(text);

    } catch {

      data = null;
    }

    // =================================================
    // HANDLE BACKEND ERRORS
    //
    // HTTP 401:
    //
    // Authentication required or expired session.
    //
    // HTTP 403:
    //
    // Authenticated account does not have
    // Administrator overview permission.
    //
    // Factory Manager cannot access this
    // dedicated Admin Coolroom Stock Overview API.
    //
    // Existing backend error messages are preserved.
    // =================================================

    if (!response.ok) {

      const fallback =
        response.status === 401

          ? "Your session has expired. Please log in again."

          : response.status === 403

          ? "You do not have permission to view coolroom stock."

          : `Unable to load coolroom stock. HTTP ${response.status}.`;

      const error = new Error(

        data?.message ||
        data?.detail ||
        fallback
      );

      error.status = response.status;

      error.data = data;

      throw error;
    }

    // =================================================
    // VALIDATE SUCCESSFUL RESPONSE
    //
    // Both coolroom list and coolroom stock
    // endpoints must return JSON arrays.
    //
    // Existing response validation preserved.
    // =================================================

    if (!Array.isArray(data)) {

      throw new Error(
        "Invalid coolroom stock response received from the backend."
      );
    }

    return data;

  } catch (error) {

    // =================================================
    // REQUEST TIMEOUT
    //
    // Existing 15-second request timeout preserved.
    // =================================================

    if (error?.name === "AbortError") {

      throw new Error(
        "The stock request timed out. Please refresh the data."
      );
    }

    // =================================================
    // NETWORK CONNECTION ERROR
    // =================================================

    if (error instanceof TypeError) {

      throw new Error(
        "Unable to connect to the Spring Boot backend."
      );
    }

    throw error;

  } finally {

    clearTimeout(timeout);
  }
}

// =====================================================
// 1. GET REGISTERED FACTORY COOLROOMS
//
// UPDATED ENDPOINT:
//
// GET /api/admin/coolroom-stock/coolrooms
//
// Authorized role:
//
// ADMIN
//
// Returns:
//
// coolroomId
// coolroomName
// coolroomCode
// description
// active
// totalQuantity
//
// Existing response fields remain unchanged.
//
// When Factory Manager creates a new coolroom,
// the new active coolroom becomes available
// through this endpoint.
//
// Newly created empty coolrooms are included.
//
// Successfully removed coolrooms are excluded
// from the active coolroom list.
//
// IMPORTANT:
//
// Existing exported function name:
//
// getFactoryManagerCoolrooms()
//
// is intentionally preserved for compatibility
// with existing React component imports.
//
// The function now retrieves data through
// the Administrator-authorized API.
// =====================================================

export async function getFactoryManagerCoolrooms() {

  return request("/coolrooms");
}

// =====================================================
// 2. GET CURRENT COOLROOM STOCK
//
// UPDATED ENDPOINT:
//
// GET /api/admin/coolroom-stock
//
// Optional filter:
//
// GET /api/admin/coolroom-stock?coolroomId=1
//
// Authorized role:
//
// ADMIN
//
// Returns:
//
// stockId
// coolroomId
// coolroomName
// coolroomActive
// batchId
// batchNumber
// productId
// productName
// flavour
// manufacturingDate
// expiryDate
// quantity
// expired
//
// =====================================================
// SHARED INVENTORY INTEGRATION
// =====================================================
//
// When Admin allocates manufactured products:
//
// Updated coolroom stock becomes visible after refresh.
//
// When Factory Manager relocates coolroom stock:
//
// Updated source and destination quantities
// become visible after refresh.
//
// When Factory Manager transfers stock
// to delivery vehicles:
//
// Remaining coolroom stock becomes visible
// after refresh.
//
// All data is retrieved from the existing
// shared PostgreSQL inventory.
//
// No separate Administrator inventory is created.
//
// =====================================================
// READ-ONLY RESTRICTIONS
// =====================================================
//
// No stock modification.
//
// No coolroom creation.
//
// No coolroom removal.
//
// No batch registration.
//
// No direct stock addition.
//
// Existing exported function name:
//
// getFactoryManagerCoolroomStock()
//
// remains unchanged for frontend compatibility.
//
// Existing coolroom ID validation and optional
// filtering functionality are preserved.
// =====================================================

export async function getFactoryManagerCoolroomStock(
  coolroomId = null
) {

  const parameters =
    new URLSearchParams();

  // ===================================================
  // OPTIONAL COOLROOM FILTER
  //
  // null, undefined, empty string or "ALL":
  //
  // Retrieve stock from all coolrooms.
  //
  // Positive integer coolroom ID:
  //
  // Retrieve stock for the selected coolroom.
  //
  // Existing validation preserved.
  // ===================================================

  if (

    coolroomId !== null &&

    coolroomId !== undefined &&

    coolroomId !== "" &&

    coolroomId !== "ALL"

  ) {

    const id = Number(coolroomId);

    if (

      !Number.isSafeInteger(id) ||

      id <= 0

    ) {

      throw new Error(
        "A valid coolroom ID is required."
      );
    }

    parameters.set(

      "coolroomId",

      String(id)
    );
  }

  const query =
    parameters.toString();

  return request(

    query ? `?${query}` : ""
  );
}