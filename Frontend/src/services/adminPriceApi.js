const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// =====================================================
// BACKEND API CONFIGURATION
//
// ADMIN PRICE MANAGEMENT:
// /api/admin/prices
//
// AUTHENTICATED WHOLESALE PRICE MANAGEMENT:
// /api/wholesale/prices
//
// PUBLIC WEBSITE:
// /api/public/wholesale-prices
//
// The public endpoint is handled exclusively by
// PublicWholesalePriceController.java.
//
// This Admin service does not use the public endpoint
// for price modification.
// =====================================================

const PRICE_API_BASE =
  `${API_BASE}/api/admin/prices`;

const WHOLESALE_API_BASE =
  `${API_BASE}/api/wholesale/prices`;

// =====================================================
// CORRECTED MAXIMUM PRICE
//
// Matches WholesalePriceController.java and
// AdminPriceManagementService.java.
//
// Existing price history uses NUMERIC(10, 2).
// =====================================================

const MAX_PRICE = 99999999.99;

// =====================================================
// AUTHENTICATION
//
// Uses the existing Seventeen Ice Cream JWT storage.
// Existing sessionStorage and localStorage support
// is preserved.
// =====================================================

function getToken() {
  const raw =
    sessionStorage.getItem("seventeen_auth") ||
    localStorage.getItem("seventeen_auth");

  if (!raw) {
    return "";
  }

  try {
    const auth = JSON.parse(raw);

    const token =
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      auth?.user?.accessToken ||
      auth?.user?.jwt ||
      "";

    return String(token)
      .trim()
      .replace(/^Bearer\s+/i, "")
      .trim();

  } catch {
    return "";
  }
}

// =====================================================
// CREATE API ERROR
//
// Existing error properties preserved.
// =====================================================

function createApiError(
  message,
  status = 0,
  data = null
) {
  const error = new Error(message);

  error.status = status;
  error.data = data;

  return error;
}

// =====================================================
// EXTRACT BACKEND ERROR MESSAGE
//
// Supports Spring Boot JSON error responses
// and plain-text error responses.
//
// HTML error pages are not displayed as messages.
// =====================================================

function getBackendErrorMessage(data) {
  if (!data) return "";

  const candidates = [
    data?.detail,

    data?.message,

    data?.error,

    data?.title,

    typeof data === "string"
      ? data
      : "",
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      candidate.trim() &&
      !/<(?:!doctype|html|head|body)\b/i.test(
        candidate
      )
    ) {
      const message = candidate.trim();

      // Generic server messages should not
      // hide more useful error information.

      if (
        message === "Internal Server Error" ||
        message === "Not Found" ||
        message === "Bad Request"
      ) {
        continue;
      }

      return message;
    }
  }

  return "";
}

// =====================================================
// COMMON AUTHENTICATED API REQUEST
//
// Existing JWT authentication preserved.
//
// No cached price responses.
// No automatic retry of price updates.
//
// Price changes must be explicitly submitted
// by the authenticated Administrator.
// =====================================================

async function request(url, options = {}) {
  const token = getToken();

  if (!token) {
    throw createApiError(
      "Authentication required. Please log in again.",
      401
    );
  }

  let response;

  try {
    response = await fetch(url, {
      ...options,

      cache: "no-store",

      headers: {
        Accept: "application/json",

        ...(options.body
          ? {
              "Content-Type": "application/json",
            }
          : {}),

        ...(options.headers || {}),

        Authorization: `Bearer ${token}`,
      },
    });

  } catch (error) {

    if (error?.name === "AbortError") {
      throw error;
    }

    throw createApiError(
      "Unable to connect to the backend. " +
      "Check whether Spring Boot is running.",
      0
    );
  }

  // ===================================================
  // READ BACKEND RESPONSE
  // ===================================================

  let raw;

  try {
    raw = await response.text();

  } catch (error) {

    if (error?.name === "AbortError") {
      throw error;
    }

    throw createApiError(
      "Unable to read the server response.",
      0
    );
  }

  let data = null;
  let validJson = false;

  if (raw.trim()) {
    try {
      data = JSON.parse(raw);

      validJson = true;

    } catch {
      data = raw;
    }
  }

  // ===================================================
  // HANDLE BACKEND ERRORS
  // ===================================================

  if (!response.ok) {
    const backendMessage =
      getBackendErrorMessage(data);

    let message;

    switch (response.status) {

      case 400:

        message =
          backendMessage ||
          "Invalid price update details.";

        break;

      case 401:

        message =
          "Your login session has expired. " +
          "Please log in again.";

        break;

      case 403:

        message =
          "Administrator permission is required.";

        break;

      case 404:

        message =
          backendMessage ||
          "The requested price record or API " +
          "endpoint was not found.";

        break;

      case 405:

        message =
          "The backend does not support this " +
          "price management operation.";

        break;

      case 409:

        message =
          backendMessage ||
          "The price has changed. Refresh the " +
          "price list and try again.";

        break;

      // ===============================================
      // BACKEND INTERNAL SERVER ERROR
      //
      // Do not automatically retry.
      //
      // A duplicate controller mapping or database
      // error must be corrected in Spring Boot.
      // ===============================================

      case 500:

        message =
          backendMessage ||
          "The backend could not complete the price " +
          "management request. Check the Spring Boot " +
          "terminal for the original error.";

        break;

      case 502:
      case 503:
      case 504:

        message =
          backendMessage ||
          "The backend service is temporarily unavailable. " +
          "Check Spring Boot and try again.";

        break;

      default:

        message =
          backendMessage ||
          `Price management request failed ` +
          `(${response.status}).`;
    }

    throw createApiError(
      message,
      response.status,
      data
    );
  }

  // ===================================================
  // VALIDATE JSON RESPONSE
  // ===================================================

  if (!validJson || data === null) {
    throw createApiError(
      "Invalid price management API response.",
      0,
      data
    );
  }

  return data;
}

// =====================================================
// VALIDATE ARRAY RESPONSE
// =====================================================

function requireArray(
  data,
  description
) {
  if (
    !Array.isArray(data) ||

    data.some(
      (row) =>
        row === null ||
        typeof row !== "object" ||
        Array.isArray(row)
    )
  ) {
    throw createApiError(
      `Invalid ${description} response.`,
      0,
      data
    );
  }

  return data;
}

// =====================================================
// VALIDATE OBJECT RESPONSE
// =====================================================

function requireObject(
  data,
  description
) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw createApiError(
      `Invalid ${description} response.`,
      0,
      data
    );
  }

  return data;
}

// =====================================================
// VALIDATE PRODUCT ID
//
// Existing wholesale_products.id values
// are retained.
//
// Example:
// 1l-tub
// 2l-tub
// 4l-bag
// 500ml-tub
//
// Encoded price record IDs are validated separately.
// =====================================================

function validateProductId(productId) {
  if (typeof productId !== "string") {
    throw createApiError(
      "A valid product ID is required.",
      400
    );
  }

  const id = productId.trim();

  if (
    !id ||
    id.length > 40
  ) {
    throw createApiError(
      "A valid product ID is required.",
      400
    );
  }

  return id;
}

// =====================================================
// VALIDATE FLAVOUR
//
// Actual existing catalogue flavour values are used.
//
// No hardcoded product price combinations.
//
// Product ID and flavour together identify
// an existing wholesale catalogue record.
// =====================================================

function validateFlavour(flavour) {
  if (typeof flavour !== "string") {
    throw createApiError(
      "A valid product flavour is required.",
      400
    );
  }

  const value = flavour.trim();

  if (
    !value ||
    value.length > 100
  ) {
    throw createApiError(
      "A valid product flavour is required.",
      400
    );
  }

  return value;
}

// =====================================================
// VALIDATE PRICE RECORD ID
//
// Supports encoded IDs representing actual
// single-column or composite database primary keys.
//
// Used for:
// - Wholesale catalogue records.
// - Outlet packaged retail prices.
// - Cone and waffle cup prices.
//
// Do not convert encoded IDs into numbers.
// =====================================================

function validatePriceId(priceId) {
  if (
    typeof priceId !== "string" &&
    typeof priceId !== "number"
  ) {
    throw createApiError(
      "A valid price record ID is required.",
      400
    );
  }

  if (
    typeof priceId === "number" &&
    (
      !Number.isSafeInteger(priceId) ||
      priceId <= 0
    )
  ) {
    throw createApiError(
      "Invalid price record ID.",
      400
    );
  }

  const value = String(priceId).trim();

  if (
    !value ||
    value.length > 4096 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw createApiError(
      "Invalid price record ID.",
      400
    );
  }

  return value;
}

// =====================================================
// VALIDATE MONEY
//
// Maximum two decimal places.
// Price must be greater than zero.
//
// Maximum:
// Rs. 99,999,999.99
//
// Matches existing backend price validation.
//
// No automatic rounding of invalid prices.
// =====================================================

function validatePrice(
  value,
  fieldName = "Price"
) {
  if (
    value === null ||
    value === undefined ||

    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    throw createApiError(
      `${fieldName} is required.`,
      400
    );
  }

  const raw = String(value).trim();

  if (!raw) {
    throw createApiError(
      `${fieldName} is required.`,
      400
    );
  }

  if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
    throw createApiError(
      `${fieldName} must be a positive number ` +
      "with no more than two decimal places.",
      400
    );
  }

  const price = Number(raw);

  if (
    !Number.isFinite(price) ||
    price <= 0
  ) {
    throw createApiError(
      `${fieldName} must be greater than zero.`,
      400
    );
  }

  if (price > MAX_PRICE) {
    throw createApiError(
      `${fieldName} exceeds the supported maximum ` +
      "of Rs. 99,999,999.99.",
      400
    );
  }

  return price;
}

// =====================================================
// VALIDATE PRICE UPDATE PAYLOAD
//
// ONLY:
//
// expectedPrice
// newPrice
//
// No change reason.
// No change_reason field.
//
// expectedPrice prevents overwriting prices
// that were modified after the Admin opened
// the price edit form.
// =====================================================

function validateUpdatePayload(payload) {
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    throw createApiError(
      "Price update details are required.",
      400
    );
  }

  return {
    expectedPrice: validatePrice(
      payload.expectedPrice,
      "Existing price"
    ),

    newPrice: validatePrice(
      payload.newPrice,
      "New price"
    ),
  };
}

// =====================================================
// NEW: VALIDATE WHOLESALE CATALOGUE RESPONSE
//
// Authoritative table:
//
// public.wholesale_price_catalog
//
// Every record must contain:
//
// productId
// flavour
// unitPrice
//
// Reject duplicate product/flavour combinations.
//
// Supports additional fields returned by the
// corrected AdminPriceManagementService:
//
// priceId
// sourceTable
// sourceKey
// wholesalePrice
// priceUpdatedAt
// active
//
// Original response fields are preserved.
// =====================================================

function validateWholesalePriceRows(
  data,
  description = "wholesale price list"
) {
  const rows = requireArray(
    data,
    description
  );

  const variants = new Set();

  return rows.map((row) => {

    // ===============================================
    // VALIDATE PRODUCT AND FLAVOUR
    // ===============================================

    if (
      typeof row.productId !== "string" ||
      !row.productId.trim() ||
      row.productId.trim().length > 40
    ) {
      throw createApiError(
        "The wholesale catalogue contains " +
        "an invalid product ID.",
        0,
        row
      );
    }

    if (
      typeof row.flavour !== "string" ||
      !row.flavour.trim() ||
      row.flavour.trim().length > 100
    ) {
      throw createApiError(
        "The wholesale catalogue contains " +
        "an invalid flavour for " +
        `${row.productId}.`,
        0,
        row
      );
    }

    const productId =
      row.productId.trim();

    const flavour =
      row.flavour.trim();

    // ===============================================
    // PREVENT DUPLICATE PRODUCT / FLAVOUR PRICES
    //
    // Case and whitespace normalization is used
    // only for duplicate detection.
    //
    // Original database flavour spelling is retained.
    // ===============================================

    const variantKey =
      `${productId}\u0000` +
      flavour.toLowerCase();

    if (variants.has(variantKey)) {
      throw createApiError(
        "Duplicate wholesale price records found for " +
        `${productId} / ${flavour}. ` +
        "Check the existing PostgreSQL catalogue.",
        409,
        row
      );
    }

    variants.add(variantKey);

    // ===============================================
    // VALIDATE ACTUAL DATABASE SELLING PRICE
    //
    // No fallback to wholesale_products.unit_price.
    //
    // Missing prices must not be displayed as zero.
    // ===============================================

    const rawPrice =
      row.unitPrice;

    if (
      rawPrice === null ||
      rawPrice === undefined ||

      (
        typeof rawPrice !== "number" &&
        typeof rawPrice !== "string"
      ) ||

      String(rawPrice).trim() === ""
    ) {
      throw createApiError(
        "Wholesale price is missing for " +
        `${productId} / ${flavour}.`,
        0,
        row
      );
    }

    const unitPrice =
      Number(rawPrice);

    if (
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||

      !/^\d+(\.\d{1,2})?$/.test(
        String(rawPrice).trim()
      )
    ) {
      throw createApiError(
        "Invalid wholesale price for " +
        `${productId} / ${flavour}.`,
        0,
        row
      );
    }

    // ===============================================
    // PRESERVE ALL ORIGINAL BACKEND RESPONSE FIELDS
    // ===============================================

    return {
      ...row,

      productId: row.productId,

      flavour: row.flavour,

      unitPrice,

      wholesalePrice: unitPrice,
    };
  });
}

// =====================================================
// VALIDATE SUCCESSFUL UPDATE
//
// Existing update response format is preserved.
// =====================================================

function requireSuccessfulUpdate(data) {
  const result = requireObject(
    data,
    "price update"
  );

  if (result.success !== true) {
    throw createApiError(
      result.message ||
      "The server did not confirm the price update.",
      0,
      result
    );
  }

  return result;
}

// =====================================================
// 1. GET ALL ADMIN PRICE LISTS
//
// GET /api/admin/prices
//
// Corrected backend wholesale price source:
//
// public.wholesale_price_catalog
//
// Existing retail price source:
//
// public.outlet_pos_retail_prices
//
// Existing serving option price source:
//
// public.outlet_pos_serving_options
//
// Expected response:
//
// {
//   success: true,
//   wholesalePrices: [],
//   retailPrices: [],
//   servingOptions: [],
//   wholesaleProductCount: 22,
//   retailPriceCount: 20,
//   servingOptionCount: 6
// }
//
// Counts are retrieved dynamically.
//
// Wholesale count represents individual
// product/flavour price records.
// =====================================================

export async function getAdminPrices() {
  const response = await request(
    PRICE_API_BASE,
    {
      method: "GET",
    }
  );

  const data = requireObject(
    response,
    "admin price list"
  );

  if (data.success !== true) {
    throw createApiError(
      data.message ||
      "Unable to retrieve Admin price lists.",
      0,
      data
    );
  }

  // ===============================================
  // LOAD ACTUAL WHOLESALE CATALOGUE RECORDS
  // ===============================================

  const wholesalePrices =
    validateWholesalePriceRows(
      data.wholesalePrices,
      "wholesale price list"
    );

  // ===============================================
  // EXISTING RETAIL PRICE RESPONSE
  // ===============================================

  const retailPrices = requireArray(
    data.retailPrices,
    "retail price list"
  );

  // ===============================================
  // EXISTING SERVING PRICE RESPONSE
  // ===============================================

  const servingOptions = requireArray(
    data.servingOptions,
    "serving option price list"
  );

  return {
    ...data,

    wholesalePrices,

    retailPrices,

    servingOptions,

    wholesaleProductCount:
      wholesalePrices.length,

    retailPriceCount:
      retailPrices.length,

    servingOptionCount:
      servingOptions.length,
  };
}

// =====================================================
// 2. GET EXISTING WHOLESALE PRICES
//
// GET /api/wholesale/prices
//
// Controller:
//
// WholesalePriceController.java
//
// Service:
//
// SalesBillingService.wholesalePrices()
//
// Authoritative price source:
//
// public.wholesale_price_catalog
//
// Each record represents a product and flavour.
//
// IMPORTANT:
//
// This Admin API continues using the authenticated
// wholesale endpoint.
//
// The customer website uses the separate:
//
// GET /api/public/wholesale-prices
//
// There is no need to change the Admin frontend
// to use the public website endpoint.
// =====================================================

export async function getWholesalePrices() {
  const data = await request(
    WHOLESALE_API_BASE,
    {
      method: "GET",
    }
  );

  return validateWholesalePriceRows(
    data,
    "wholesale price list"
  );
}

// =====================================================
// 3. GET PACKAGED RETAIL PRICES
//
// GET /api/admin/prices/retail
//
// Existing database table:
//
// public.outlet_pos_retail_prices
//
// Existing functionality preserved.
// =====================================================

export async function getRetailPrices() {
  const data = await request(
    `${PRICE_API_BASE}/retail`,
    {
      method: "GET",
    }
  );

  return requireArray(
    data,
    "retail price list"
  );
}

// =====================================================
// 4. GET CONE AND WAFFLE CUP PRICES
//
// GET /api/admin/prices/serving-options
//
// Existing database table:
//
// public.outlet_pos_serving_options
//
// Existing functionality preserved.
// =====================================================

export async function getServingOptionPrices() {
  const data = await request(
    `${PRICE_API_BASE}/serving-options`,
    {
      method: "GET",
    }
  );

  return requireArray(
    data,
    "serving option price list"
  );
}

// =====================================================
// 5. UPDATE WHOLESALE PRICE
//
// PUT /api/wholesale/prices
//
// Existing function signature preserved:
//
// updateWholesalePrice(
//   productId,
//   flavour,
//   payload
// )
//
// Example:
//
// updateWholesalePrice(
//   "1l-tub",
//   "Chocolate",
//   {
//     expectedPrice: 456,
//     newPrice: 480
//   }
// );
//
// The existing WholesalePriceController request
// uses unitPrice rather than newPrice.
//
// Request body:
//
// {
//   productId: "1l-tub",
//   flavour: "Chocolate",
//   expectedPrice: 456,
//   unitPrice: 480
// }
//
// Updates the exact product and flavour.
//
// No reason is included.
//
// Existing customer bills and historical invoices
// are not modified by this API.
// =====================================================

export async function updateWholesalePrice(
  productId,
  flavour,
  payload
) {
  const id = validateProductId(
    productId
  );

  const selectedFlavour =
    validateFlavour(flavour);

  const update =
    validateUpdatePayload(payload);

  const data = await request(
    WHOLESALE_API_BASE,
    {
      method: "PUT",

      body: JSON.stringify({
        productId: id,

        flavour: selectedFlavour,

        expectedPrice:
          update.expectedPrice,

        unitPrice:
          update.newPrice,
      }),
    }
  );

  return requireSuccessfulUpdate(
    data
  );
}

// =====================================================
// NEW: UPDATE WHOLESALE PRICE USING ENCODED PRICE ID
//
// Alternative existing Admin endpoint:
//
// PUT /api/admin/prices/{priceId}
//
// Supports the corrected
// AdminPriceManagementService.java.
//
// priceId contains the actual database identity:
//
// product_id + flavour
//
// Example:
//
// updateWholesalePriceById(
//   row.priceId,
//   {
//     expectedPrice: row.unitPrice,
//     newPrice: 480
//   }
// );
//
// Existing updateWholesalePrice() remains unchanged.
//
// This additional function is optional.
// Existing AdminPriceManagement.jsx does not need
// to change its current wholesale update calls.
// =====================================================

export async function updateWholesalePriceById(
  priceId,
  payload
) {
  const id = validatePriceId(
    priceId
  );

  const update =
    validateUpdatePayload(payload);

  const data = await request(
    `${PRICE_API_BASE}/` +
      encodeURIComponent(id),

    {
      method: "PUT",

      body: JSON.stringify(update),
    }
  );

  return requireSuccessfulUpdate(
    data
  );
}

// =====================================================
// 6. UPDATE EXISTING PACKAGED RETAIL PRICE
//
// PUT /api/admin/prices/retail/{priceId}
//
// priceId is returned by AdminPriceManagementService.
//
// It identifies the exact existing database row.
//
// Do not use productId alone because retail prices
// can vary by outlet, product and flavour.
//
// Request:
//
// {
//   expectedPrice: 550,
//   newPrice: 600
// }
//
// Existing functionality preserved.
// =====================================================

export async function updateRetailPrice(
  priceId,
  payload
) {
  const id = validatePriceId(
    priceId
  );

  const update =
    validateUpdatePayload(payload);

  const data = await request(
    `${PRICE_API_BASE}/retail/` +
      encodeURIComponent(id),

    {
      method: "PUT",

      body: JSON.stringify(update),
    }
  );

  return requireSuccessfulUpdate(
    data
  );
}

// =====================================================
// 7. UPDATE CONE OR WAFFLE CUP PRICE
//
// PUT /api/admin/prices/serving-options/{priceId}
//
// Updates the original serving option price.
//
// Does not change:
//
// - Serving name.
// - Serving code.
// - Flavour mode.
// - Scoop count.
// - Active status.
// - Previously completed retail sales.
//
// No reason is required.
//
// Existing functionality preserved.
// =====================================================

export async function updateServingOptionPrice(
  priceId,
  payload
) {
  const id = validatePriceId(
    priceId
  );

  const update =
    validateUpdatePayload(payload);

  const data = await request(
    `${PRICE_API_BASE}/serving-options/` +
      encodeURIComponent(id),

    {
      method: "PUT",

      body: JSON.stringify(update),
    }
  );

  return requireSuccessfulUpdate(
    data
  );
}

// =====================================================
// 8. GET ALL PRICE CHANGE HISTORY
//
// GET /api/admin/prices/history
//
// Retrieves existing price history records.
//
// Corrected backend response may contain:
//
// historyId
// productId
// productName
// size
// flavour
// priceType
// oldPrice
// newPrice
// priceDifference
// changedById
// changedBy
// changedAt
// sourceTable
// sourceKey
//
// Original fields are preserved.
//
// No reason is required when updating a price.
// Historical reasons remain stored in PostgreSQL.
// =====================================================

export async function getPriceHistory() {
  const data = await request(
    `${PRICE_API_BASE}/history`,
    {
      method: "GET",
    }
  );

  return requireArray(
    data,
    "price change history"
  );
}

// =====================================================
// 9. GET INDIVIDUAL PRODUCT PRICE HISTORY
//
// GET /api/admin/prices/{productId}/history
//
// Returns history belonging to an existing product.
//
// Includes all available flavour-specific price changes
// belonging to the selected product.
//
// IMPORTANT:
//
// This endpoint uses the original productId,
// not the encoded priceId.
//
// Existing functionality preserved.
// =====================================================

export async function getProductPriceHistory(
  productId
) {
  const id = validateProductId(
    productId
  );

  const data = await request(
    `${PRICE_API_BASE}/` +
      encodeURIComponent(id) +
      "/history",

    {
      method: "GET",
    }
  );

  return requireArray(
    data,
    "product price history"
  );
}

// =====================================================
// 10. PRICE DISPLAY HELPER
//
// Sri Lankan Rupees.
//
// Display only.
//
// Does not modify database prices.
//
// Existing display format preserved.
// =====================================================

export function formatPrice(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "Not configured";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Invalid price";
  }

  return `Rs. ${amount.toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// DEFAULT EXPORT
//
// All existing exported functions are preserved.
//
// updateWholesalePriceById is an additional optional
// function supporting the corrected Admin service.
// =====================================================

const adminPriceApi = {
  getAdminPrices,

  getWholesalePrices,

  getRetailPrices,

  getServingOptionPrices,

  updateWholesalePrice,

  updateWholesalePriceById,

  updateRetailPrice,

  updateServingOptionPrice,

  getPriceHistory,

  getProductPriceHistory,

  formatPrice,
};

export default adminPriceApi;