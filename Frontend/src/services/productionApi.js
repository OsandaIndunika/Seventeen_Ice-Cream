
const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  // =====================================================
  // ADMIN BATCH NUMBER MANAGEMENT API
  //
  // Backend:
  //
  // AdminProductionController.java
  // ProductionManagementService.java
  //
  // Frontend:
  //
  // AdminBatchNumberManagement.jsx
  // BatchRegistrationForm.jsx
  // BatchNumberHistory.jsx
  //
  // Production batch registration is separate from
  // manual product allocation.
  //
  // Registering a batch does not directly increase
  // coolroom stock.
  // =====================================================
  
  const BASE_PATH = "/api/admin/production";
  
  const AUTH_STORAGE_KEY = "seventeen_auth";
  
  const REQUEST_TIMEOUT = 15000;
  
  const FACTORY_TIME_ZONE = "Asia/Colombo";
  
  const MAX_QUANTITY = 1000000;
  
  const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  // =====================================================
  // GET EXISTING JWT TOKEN
  //
  // Preserves the authentication storage structure
  // used by the existing application.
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
  // All production management endpoints require
  // an authenticated Administrator.
  //
  // ADMIN role validation is performed by Spring
  // Security and the backend controller.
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
        return "Invalid production batch information.";
  
      case 401:
        return "Your session is invalid or has expired. Please log in again.";
  
      case 403:
        return "You do not have permission to access Batch Number Management.";
  
      case 404:
        return "The requested production batch, product or flavour was not found.";
  
      case 409:
        return (
          "The production batch conflicts with an existing record. " +
          "Verify the batch number and previous registration request."
        );
  
      case 422:
        return "The submitted production batch information could not be processed.";
  
      case 500:
        return (
          "An internal server error occurred. " +
          "Check the Spring Boot backend logs."
        );
  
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
  // non-JSON responses.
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
  // Supports:
  //
  // GET requests.
  // POST requests.
  // JWT authentication.
  // JSON request bodies.
  // JSON responses.
  // Backend validation messages.
  // Request timeout handling.
  // Network connection error handling.
  //
  // IMPORTANT:
  //
  // Do not automatically retry POST requests.
  //
  // Registration retries must use the original UUID
  // generated by BatchRegistrationForm.jsx.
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
  
    const headers =
      getHeaders(hasBody);
  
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
      // HANDLE UNSUCCESSFUL RESPONSE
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
      // VALIDATE SUCCESSFUL JSON RESPONSE
      // -------------------------------------------------
  
      if (data === null) {
        throw new Error(
          method === "POST"
            ? (
                "The backend returned an empty or invalid registration response. " +
                "The batch may already have been recorded. " +
                "Retry the same request using its original request reference."
              )
            : (
                "The backend returned an empty or invalid JSON response."
              )
        );
      }
  
      return data;
  
    } catch (error) {
  
      // -------------------------------------------------
      // REQUEST TIMEOUT
      // -------------------------------------------------
  
      if (error?.name === "AbortError") {
        if (method === "POST") {
          throw new Error(
            "The production batch registration timed out. " +
            "The server may already have registered the batch. " +
            "Retry the same registration request without changing its request reference."
          );
        }
  
        throw new Error(
          "The server took too long to respond. Please refresh the production data and try again."
        );
      }
  
      // -------------------------------------------------
      // NETWORK CONNECTION ERROR
      // -------------------------------------------------
  
      if (error instanceof TypeError) {
        if (method === "POST") {
          throw new Error(
            "Unable to confirm the production registration response. " +
            "Check the backend connection and retry the same request " +
            "to avoid registering the manufactured products twice."
          );
        }
  
        throw new Error(
          "Unable to connect to the backend. " +
          "Make sure Spring Boot is running and the API URL is correct."
        );
      }
  
      // Preserve existing backend validation errors.
  
      throw error;
  
    } finally {
      clearTimeout(timeout);
    }
  }
  
  // =====================================================
  // VALIDATE ARRAY RESPONSE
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
  // VALIDATE OBJECT RESPONSE
  // =====================================================
  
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
  
  // =====================================================
  // VALIDATE REQUIRED POSITIVE ID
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
  // VALIDATE PRODUCT ID
  // =====================================================
  
  function validateProductId(value) {
    const productId =
      typeof value === "string"
        ? value.trim()
        : "";
  
    if (
      !productId ||
      productId.length > 40
    ) {
      throw new Error(
        "Please select a valid product."
      );
    }
  
    return productId;
  }
  
  // =====================================================
  // VALIDATE PRODUCT FLAVOUR
  // =====================================================
  
  function validateFlavour(value) {
    const flavour =
      typeof value === "string"
        ? value.trim()
        : "";
  
    if (
      !flavour ||
      flavour.length > 100
    ) {
      throw new Error(
        "Please select a valid product flavour."
      );
    }
  
    return flavour;
  }
  
  // =====================================================
  // VALIDATE BATCH NUMBER
  //
  // Preserve leading zeros.
  //
  // Examples:
  //
  // 057
  // 058
  // 001
  // CH-058
  //
  // Do not convert batch numbers into numbers.
  // =====================================================
  
  function validateBatchNumber(value) {
    const batchNumber =
      typeof value === "string"
        ? value.trim()
        : "";
  
    if (!batchNumber) {
      throw new Error(
        "Enter the new production batch number."
      );
    }
  
    if (batchNumber.length > 100) {
      throw new Error(
        "Batch number cannot exceed 100 characters."
      );
    }
  
    return batchNumber;
  }
  
  // =====================================================
  // GET CURRENT FACTORY DATE
  //
  // Uses Sri Lanka's local date instead of UTC.
  // =====================================================
  
  function getFactoryDate() {
    const parts = new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone: FACTORY_TIME_ZONE,
  
        year: "numeric",
  
        month: "2-digit",
  
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const values = Object.fromEntries(
      parts
        .filter(
          (part) => part.type !== "literal"
        )
        .map(
          (part) => [
            part.type,
            part.value,
          ]
        )
    );
  
    return (
      `${values.year}-${values.month}-${values.day}`
    );
  }
  
  // =====================================================
  // VALIDATE DATE-ONLY VALUE
  //
  // Expected format:
  //
  // YYYY-MM-DD
  //
  // Checks both the format and actual calendar date.
  //
  // No browser timezone conversion is performed
  // on manufacturing and expiry dates.
  // =====================================================
  
  function validateDate(value, label) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith("0000-")
    ) {
      throw new Error(
        `A valid ${label} is required.`
      );
    }
  
    const date = new Date(
      `${value}T00:00:00Z`
    );
  
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new Error(
        `The selected ${label} is invalid.`
      );
    }
  
    return value;
  }
  
  // =====================================================
  // BUILD OPTIONAL PRODUCT AND FLAVOUR QUERY
  //
  // URLSearchParams correctly encodes flavours
  // containing spaces and special characters.
  //
  // Example:
  //
  // Fruit & Nut
  // =====================================================
  
  function buildBatchQuery(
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
        validateProductId(productId)
      );
    }
  
    if (
      flavour !== null &&
      flavour !== undefined &&
      String(flavour).trim()
    ) {
      parameters.set(
        "flavour",
        validateFlavour(flavour)
      );
    }
  
    return parameters.toString();
  }
  
  // =====================================================
  // 1. GET PRODUCTION PRODUCTS AND FLAVOURS
  //
  // GET /api/admin/production/products
  //
  // Used by:
  //
  // AdminBatchNumberManagement.jsx
  // BatchRegistrationForm.jsx
  //
  // Example response:
  //
  // [
  //   {
  //     productId: "4l-bag",
  //     productName: "Ice Cream Bag",
  //     flavour: "Fruit & Nut"
  //   }
  // ]
  //
  // Product prices are not modified.
  // =====================================================
  
  export async function getProductionProducts() {
    const data = await request(
      "/products"
    );
  
    return requireArray(
      data,
      "production product catalogue"
    );
  }
  
  // =====================================================
  // 2. GET PREVIOUS PRODUCTION BATCH NUMBER
  //
  // GET /api/admin/production/batches/latest
  //
  // Required query parameters:
  //
  // productId
  // flavour
  //
  // Automatically called whenever the Administrator
  // selects a product type and flavour.
  //
  // Example:
  //
  // getLatestBatch(
  //   "4l-bag",
  //   "Fruit & Nut"
  // )
  //
  // Expected response fields:
  //
  // found
  // productId
  // productName
  // flavour
  // batchId
  // previousBatchNumber
  // suggestedBatchNumber
  // manufacturingDate
  // expiryDate
  // manufacturedQuantity
  // unallocatedQuantity
  // createdAt
  // message
  //
  // Historical and fully allocated batches may
  // still be returned as the previous batch.
  //
  // No stock modifications occur.
  // =====================================================
  
  export async function getLatestBatch(
    productId,
    flavour
  ) {
    const validProductId =
      validateProductId(productId);
  
    const validFlavour =
      validateFlavour(flavour);
  
    const parameters =
      new URLSearchParams();
  
    parameters.set(
      "productId",
      validProductId
    );
  
    parameters.set(
      "flavour",
      validFlavour
    );
  
    const data = await request(
      `/batches/latest?${parameters.toString()}`
    );
  
    const result = requireObject(
      data,
      "previous batch number"
    );
  
    if (typeof result.found !== "boolean") {
      throw new Error(
        "Invalid previous batch number lookup response."
      );
    }
  
    // Confirm that the response belongs to the
    // requested product and flavour.
  
    if (
      String(result.productId) !== validProductId ||
      result.flavour !== validFlavour
    ) {
      throw new Error(
        "The returned previous batch does not match the selected product and flavour."
      );
    }
  
    if (
      result.found === true &&
      (
        typeof result.previousBatchNumber !== "string" ||
        !result.previousBatchNumber.trim()
      )
    ) {
      throw new Error(
        "The backend did not return a valid previous batch number."
      );
    }
  
    // Do not calculate or reserve a suggested batch
    // number in the API service.
    //
    // Preserve the backend response exactly.
  
    return result;
  }
  
  // =====================================================
  // 3. GET REGISTERED PRODUCTION BATCHES
  //
  // GET /api/admin/production/batches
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
  //   "4l-bag",
  //   "Fruit & Nut"
  // )
  //
  // Unlike the Product Allocation batches endpoint,
  // this endpoint includes historical, expired,
  // fully allocated and incomplete production records
  // returned by the backend.
  //
  // Used by:
  //
  // AdminBatchNumberManagement.jsx
  // BatchNumberHistory.jsx
  // =====================================================
  
  export async function getProductionBatches(
    productId = null,
    flavour = null
  ) {
    const query = buildBatchQuery(
      productId,
      flavour
    );
  
    const endpoint = query
      ? `/batches?${query}`
      : "/batches";
  
    const data = await request(endpoint);
  
    return requireArray(
      data,
      "registered production batch history"
    );
  }
  
  // =====================================================
  // 4. GET INDIVIDUAL PRODUCTION BATCH
  //
  // GET /api/admin/production/batches/{id}
  //
  // Retrieves an existing database batch using
  // its unique batch ID.
  //
  // This is not the manually entered batch number.
  // =====================================================
  
  export async function getProductionBatch(
    batchId
  ) {
    const id = validatePositiveId(
      batchId,
      "production batch"
    );
  
    const data = await request(
      `/batches/${id}`
    );
  
    return requireObject(
      data,
      "production batch details"
    );
  }
  
  // =====================================================
  // 5. GET PRODUCTION SUMMARY
  //
  // GET /api/admin/production/summary
  //
  // Used by:
  //
  // AdminBatchNumberManagement.jsx
  //
  // Expected summary fields:
  //
  // totalBatches
  // registeredBatches
  // totalManufacturedQuantity
  // availableUnallocatedQuantity
  // totalAllocatedQuantity
  // todayProducedQuantity
  // legacyBatches
  //
  // Return the backend summary directly.
  //
  // Do not calculate all-time production totals
  // from a limited batch history response.
  // =====================================================
  
  export async function getProductionSummary() {
    const data = await request(
      "/summary"
    );
  
    return requireObject(
      data,
      "production summary"
    );
  }
  
  // =====================================================
  // 6. REGISTER NEW PRODUCTION BATCH
  //
  // POST /api/admin/production/batches
  //
  // Required request:
  //
  // {
  //   requestKey: "unique UUID",
  //   productId: "4l-bag",
  //   flavour: "Fruit & Nut",
  //   batchNumber: "058",
  //   manufacturingDate: "2026-12-05",
  //   expiryDate: "2027-03-05",
  //   quantity: 200
  // }
  //
  // The backend initializes:
  //
  // manufactured_quantity = quantity
  //
  // unallocated_quantity = quantity
  //
  // Original manufactured quantity remains unchanged
  // during subsequent manual allocations.
  //
  // This API does not create coolroom stock.
  //
  // IMPORTANT:
  //
  // The requestKey is supplied by BatchRegistrationForm.
  //
  // Never generate a new UUID inside this service.
  // Retries must reuse the original request reference.
  // =====================================================
  
  export async function createProductionBatch(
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
        "Production batch registration details are required."
      );
    }
  
    // -------------------------------------------------
    // VALIDATE UNIQUE REQUEST KEY
    // -------------------------------------------------
  
    const requestKey =
      typeof payload.requestKey === "string"
        ? payload.requestKey.trim()
        : "";
  
    if (!UUID_PATTERN.test(requestKey)) {
      throw new Error(
        "A valid unique production registration request key is required."
      );
    }
  
    // -------------------------------------------------
    // VALIDATE PRODUCT AND FLAVOUR
    // -------------------------------------------------
  
    const productId =
      validateProductId(
        payload.productId
      );
  
    const flavour =
      validateFlavour(
        payload.flavour
      );
  
    // -------------------------------------------------
    // VALIDATE NEW BATCH NUMBER
    // -------------------------------------------------
  
    const batchNumber =
      validateBatchNumber(
        payload.batchNumber
      );
  
    // -------------------------------------------------
    // VALIDATE MANUFACTURING DATE
    // -------------------------------------------------
  
    const manufacturingDate =
      validateDate(
        payload.manufacturingDate,
        "manufacturing date"
      );
  
    // -------------------------------------------------
    // VALIDATE EXPIRY DATE
    // -------------------------------------------------
  
    const expiryDate =
      validateDate(
        payload.expiryDate,
        "expiry date"
      );
  
    if (expiryDate < manufacturingDate) {
      throw new Error(
        "Expiry date cannot be before the manufacturing date."
      );
    }
  
    // -------------------------------------------------
    // VALIDATE MANUFACTURED QUANTITY
    //
    // Quantity represents individual packaged units,
    // not total production volume in litres.
    // -------------------------------------------------
  
    const quantity = Number(
      payload.quantity
    );
  
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY
    ) {
      throw new Error(
        `Manufactured quantity must be between 1 and ${MAX_QUANTITY} units.`
      );
    }
  
    // -------------------------------------------------
    // PREPARE FINAL BACKEND REQUEST
    //
    // Only send fields required by the Java DTO.
    //
    // recordedBy is obtained from the authenticated
    // backend principal.
    //
    // manufacturedQuantity and unallocatedQuantity
    // are initialized by the backend.
    // -------------------------------------------------
  
    const productionRequest = {
      requestKey,
  
      productId,
  
      flavour,
  
      batchNumber,
  
      manufacturingDate,
  
      expiryDate,
  
      quantity,
    };
  
    // -------------------------------------------------
    // SEND PRODUCTION BATCH REGISTRATION
    //
    // Current-date eligibility is enforced by the form
    // for new requests and must also be enforced by
    // the backend.
    //
    // Do not reject an original retry solely because
    // the current date has changed since submission.
    // -------------------------------------------------
  
    const result = await request(
      "/batches",
      {
        method: "POST",
  
        body: productionRequest,
      }
    );
  
    // -------------------------------------------------
    // VALIDATE SUCCESSFUL REGISTRATION RESPONSE
    // -------------------------------------------------
  
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result) ||
      result.success !== true
    ) {
      throw new Error(
        result?.message ||
          "Production batch registration could not be confirmed."
      );
    }
  
    return result;
  }
  
  // =====================================================
  // OPTIONAL FACTORY DATE VALIDATION HELPER
  //
  // Can be used by other production components
  // when validating a NEW registration.
  //
  // Existing pending request retries should not be
  // rejected just because the date has changed.
  // =====================================================
  
  export function validateNewProductionDates(
    manufacturingDate,
    expiryDate
  ) {
    const manufactured = validateDate(
      manufacturingDate,
      "manufacturing date"
    );
  
    const expiry = validateDate(
      expiryDate,
      "expiry date"
    );
  
    const today = getFactoryDate();
  
    if (manufactured > today) {
      throw new Error(
        "Manufacturing date cannot be in the future."
      );
    }
  
    if (expiry < manufactured) {
      throw new Error(
        "Expiry date cannot be before the manufacturing date."
      );
    }
  
    if (expiry < today) {
      throw new Error(
        "Expired products cannot be registered as newly available production stock."
      );
    }
  
    return true;
  }
  