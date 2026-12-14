
const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  const AUTH_STORAGE_KEY = "seventeen_auth";
  
  const COOLROOM_API_BASE =
    `${API_BASE}/api/factory-manager/coolrooms`;
  
  const MAX_INTEGER = 2147483647;
  
  // =====================================================
  // GET AUTHENTICATED JWT TOKEN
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
        ? token.replace(/^Bearer\s+/i, "").trim()
        : null;
  
    } catch {
      return null;
    }
  }
  
  // =====================================================
  // API ERROR HELPER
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
  // =====================================================
  
  function getBackendErrorMessage(data) {
    if (!data) return "";
  
    for (const value of [
      data.detail,
      data.message,
      data.error,
    ]) {
      if (
        typeof value === "string" &&
        value.trim()
      ) {
        return value.trim();
      }
    }
  
    return "";
  }
  
  // =====================================================
  // AUTHENTICATED API REQUEST
  //
  // No automatic POST retries.
  // No independent stock modifications.
  // All actual quantities come from PostgreSQL.
  // =====================================================
  
  async function request(path = "", options = {}) {
    const endpoint =
      `${COOLROOM_API_BASE}${path}`;
  
    const token = getToken();
  
    if (!token) {
      throw createApiError(
        "Login session missing. Please sign in again.",
        401,
        endpoint
      );
    }
  
    let response;
  
    try {
      response = await fetch(endpoint, {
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
      });
  
    } catch (err) {
      throw createApiError(
        "Cannot connect to Spring Boot. " +
        "Check whether the backend is running.",
        0,
        endpoint,
        {
          cause: err?.message,
        }
      );
    }
  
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
          cause: err?.message,
        }
      );
    }
  
    let data = null;
    let validJson = true;
  
    if (text.trim()) {
      try {
        data = JSON.parse(text);
  
      } catch {
        validJson = false;
      }
    }
  
    // ===================================================
    // HTTP ERROR HANDLING
    // ===================================================
  
    if (!response.ok) {
      const backendMessage =
        getBackendErrorMessage(data);
  
      let message;
  
      switch (response.status) {
        case 400:
          message =
            backendMessage ||
            "Invalid coolroom management request.";
          break;
  
        case 401:
          message =
            "Authentication required. " +
            "Please verify your login.";
          break;
  
        case 403:
          message =
            "Factory Manager access required.";
  
          if (backendMessage) {
            message += ` ${backendMessage}`;
          }
          break;
  
        case 404:
          message =
            backendMessage ||
            "The requested coolroom or production " +
            "batch could not be found.";
          break;
  
        case 409:
          message =
            backendMessage ||
            "Coolroom stock conflict. " +
            "Refresh the current information and retry.";
          break;
  
        default:
          if (response.status >= 500) {
            message =
              `Backend error (${response.status}) ` +
              `while requesting ${path || "/coolrooms"}.`;
  
            if (validJson && backendMessage) {
              message += ` ${backendMessage}`;
            }
          } else {
            message =
              backendMessage ||
              `Request failed (${response.status}).`;
          }
      }
  
      throw createApiError(
        message,
        response.status,
        endpoint,
        data
      );
    }
  
    // ===================================================
    // VALIDATE SUCCESSFUL JSON RESPONSE
    // ===================================================
  
    if (!validJson || data === null) {
      throw createApiError(
        "Invalid or empty server response. " +
        "The request result could not be confirmed.",
        0,
        endpoint
      );
    }
  
    return data;
  }
  
  // =====================================================
  // VALIDATE ARRAY RESPONSES
  // =====================================================
  
  async function requestArray(path = "", options = {}) {
    const result = await request(path, options);
  
    if (!Array.isArray(result)) {
      throw createApiError(
        "Invalid coolroom inventory response.",
        0,
        `${COOLROOM_API_BASE}${path}`,
        result
      );
    }
  
    return result;
  }
  
  // =====================================================
  // VALIDATE POSITIVE DATABASE ID
  // =====================================================
  
  function validateId(value, field, endpoint) {
    const id = Number(value);
  
    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw createApiError(
        `Select a valid ${field}.`,
        400,
        endpoint
      );
    }
  
    return id;
  }
  
  // =====================================================
  // VALIDATE REQUIRED TEXT
  // =====================================================
  
  function requiredText(
    value,
    field,
    maxLength,
    endpoint
  ) {
    const text =
      typeof value === "string"
        ? value.trim()
        : "";
  
    if (!text || text.length > maxLength) {
      throw createApiError(
        `${field} is required and must not exceed ` +
        `${maxLength} characters.`,
        400,
        endpoint
      );
    }
  
    return text;
  }
  
  // =====================================================
  // VALIDATE OPTIONAL DATE
  //
  // Matches Java LocalDate: YYYY-MM-DD.
  // =====================================================
  
  function validateDate(value, field, endpoint) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }
  
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw createApiError(
        `Invalid ${field}.`,
        400,
        endpoint
      );
    }
  
    const parsed =
      new Date(`${value}T00:00:00Z`);
  
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      throw createApiError(
        `Invalid ${field}.`,
        400,
        endpoint
      );
    }
  
    return value;
  }
  
  // =====================================================
  // 1. GET ALL REGISTERED COOLROOMS
  //
  // GET /api/factory-manager/coolrooms
  //
  // Includes empty and newly registered coolrooms.
  // =====================================================
  
  export function getCoolrooms() {
    return requestArray("");
  }
  
  // =====================================================
  // 2. CREATE NEW COOLROOM
  //
  // POST /api/factory-manager/coolrooms
  //
  // Request:
  // {
  //   coolroomName: "Coolroom 4"
  // }
  // =====================================================
  
  export async function createCoolroom(payload) {
    const coolroomName = requiredText(
      payload?.coolroomName,
      "Coolroom name",
      100,
      COOLROOM_API_BASE
    );
  
    const result = await request("", {
      method: "POST",
  
      body: JSON.stringify({
        coolroomName,
      }),
    });
  
    if (result?.success !== true) {
      throw createApiError(
        "Coolroom creation could not be confirmed. " +
        "Refresh the coolroom list before retrying.",
        0,
        COOLROOM_API_BASE,
        result
      );
    }
  
    return result;
  }
  
  // =====================================================
  // 3. GET SELECTED COOLROOM INVENTORY
  //
  // GET /api/factory-manager/coolrooms/{id}/inventory
  // =====================================================
  
  export async function getCoolroomInventory(
    coolroomId
  ) {
    const id = validateId(
      coolroomId,
      "coolroom",
      COOLROOM_API_BASE
    );
  
    return requestArray(
      `/${id}/inventory`
    );
  }
  
  // =====================================================
  // 4. GET PRODUCT CATALOGUE
  //
  // GET /api/factory-manager/coolrooms/products
  //
  // Product names, sizes and allowed flavours
  // are retrieved from the backend.
  // =====================================================
  
  export function getCoolroomProducts() {
    return requestArray("/products");
  }
  
  // =====================================================
  // 5. GET EXISTING PRODUCTION BATCHES
  //
  // GET /api/factory-manager/coolrooms/batches
  //
  // Uses URLSearchParams so Fruit & Nut is
  // correctly encoded in the request URL.
  // =====================================================
  
  export async function getProductionBatches(
    productId,
    flavour
  ) {
    const endpoint =
      `${COOLROOM_API_BASE}/batches`;
  
    const validProductId = requiredText(
      productId,
      "Product ID",
      100,
      endpoint
    );
  
    const validFlavour = requiredText(
      flavour,
      "Product flavour",
      100,
      endpoint
    );
  
    const params = new URLSearchParams({
      productId: validProductId,
      flavour: validFlavour,
    });
  
    return requestArray(
      `/batches?${params.toString()}`
    );
  }
  
  // =====================================================
  // VALIDATE STOCK ADDITION REQUEST
  //
  // Matches CoolroomManagementService.AddStockRequest.
  //
  // Existing batch:
  //     batchId = existing production batch ID
  //     batchNumber = existing batch number
  //     manufacturedDate = null
  //     expiryDate = null
  //
  // New batch:
  //     batchId = null
  //     batchNumber = new batch number
  //     manufacturedDate = YYYY-MM-DD
  //     expiryDate = YYYY-MM-DD
  //
  // operationKey must remain unchanged on retries.
  // =====================================================
  
  function validateStockPayload(payload, endpoint) {
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      throw createApiError(
        "Stock addition details are required.",
        400,
        endpoint
      );
    }
  
    const operationKey =
      typeof payload.operationKey === "string"
        ? payload.operationKey.trim()
        : "";
  
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
    if (!uuidPattern.test(operationKey)) {
      throw createApiError(
        "A valid stock addition UUID is required.",
        400,
        endpoint
      );
    }
  
    const productId = requiredText(
      payload.productId,
      "Product ID",
      100,
      endpoint
    );
  
    const flavour = requiredText(
      payload.flavour,
      "Product flavour",
      100,
      endpoint
    );
  
    const quantity =
      Number(payload.quantity);
  
    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > MAX_INTEGER
    ) {
      throw createApiError(
        "Quantity must be a positive whole number.",
        400,
        endpoint
      );
    }
  
    let batchId = null;
  
    if (
      payload.batchId !== null &&
      payload.batchId !== undefined &&
      payload.batchId !== ""
    ) {
      batchId = validateId(
        payload.batchId,
        "production batch",
        endpoint
      );
    }
  
    const batchNumber =
      typeof payload.batchNumber === "string" &&
      payload.batchNumber.trim()
        ? requiredText(
            payload.batchNumber,
            "Batch number",
            100,
            endpoint
          )
        : null;
  
    const manufacturedDate = validateDate(
      payload.manufacturedDate,
      "manufacturing date",
      endpoint
    );
  
    const expiryDate = validateDate(
      payload.expiryDate,
      "expiry date",
      endpoint
    );
  
    // New production batch validation.
  
    if (batchId === null) {
      if (!batchNumber) {
        throw createApiError(
          "A production batch number is required.",
          400,
          endpoint
        );
      }
  
      if (!manufacturedDate || !expiryDate) {
        throw createApiError(
          "Manufacturing and expiry dates are required " +
          "for a new production batch.",
          400,
          endpoint
        );
      }
  
      if (expiryDate <= manufacturedDate) {
        throw createApiError(
          "Expiry date must be after manufacturing date.",
          400,
          endpoint
        );
      }
    }
  
    return {
      operationKey,
      productId,
      flavour,
      batchId,
      batchNumber,
      manufacturedDate,
      expiryDate,
      quantity,
    };
  }
  
  // =====================================================
  // 6. ADD FINISHED PRODUCT STOCK
  //
  // POST /api/factory-manager/coolrooms/{id}/stock
  //
  // Backend performs all database operations.
  //
  // Existing quantities are increased, not replaced.
  // Existing batches are reused.
  // New batches are registered when required.
  //
  // Retrying the same operationKey must not
  // increase stock twice.
  // =====================================================
  
  export async function addCoolroomStock(
    coolroomId,
    payload
  ) {
    const id = validateId(
      coolroomId,
      "coolroom",
      COOLROOM_API_BASE
    );
  
    const path = `/${id}/stock`;
  
    const endpoint =
      `${COOLROOM_API_BASE}${path}`;
  
    const validatedPayload =
      validateStockPayload(
        payload,
        endpoint
      );
  
    const result = await request(path, {
      method: "POST",
  
      body: JSON.stringify(
        validatedPayload
      ),
    });
  
    if (result?.success !== true) {
      throw createApiError(
        "The backend did not confirm the stock addition. " +
        "Verify addition history before retrying.",
        0,
        endpoint,
        result
      );
    }
  
    return result;
  }
  
  // =====================================================
  // 7. GET STOCK ADDITION HISTORY
  //
  // GET /api/factory-manager/coolrooms/history
  //
  // Returns previously recorded additions,
  // manager information and timestamps.
  // =====================================================
  
  export function getCoolroomStockHistory() {
    return requestArray("/history");
  }
  