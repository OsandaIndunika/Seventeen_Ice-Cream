const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// ==========================================
// 1. CONFIGURATION
// ==========================================

const MAX_PAYMENT_FILE_SIZE =
  5 * 1024 * 1024;

const ALLOWED_PAYMENT_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

// ==========================================
// NEW: INVOICE HISTORY CONFIGURATION
// ==========================================

const DEFAULT_HISTORY_PAGE_SIZE = 20;

const MAX_HISTORY_PAGE_SIZE = 100;

const PAYMENT_METHODS = [
  "CASH",
  "CREDIT",
  "BANK_TRANSFER",
  "CHEQUE",
];

const HISTORY_PAYMENT_STATUSES = [
  "PENDING",
  "PARTIAL",
  "PAID",
];

// ==========================================
// 2. GET JWT AUTHENTICATION TOKEN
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
      null
    );
  } catch {
    return null;
  }
}

// ==========================================
// 3. COMMON AUTHENTICATED API REQUEST
//
// Supports:
// - JSON
// - FormData
// - AbortController signals
//
// IMPORTANT:
//
// FormData must not have a manually
// configured Content-Type header.
//
// UPDATED:
//
// Preserve HTTP response status so that
// billing components can distinguish
// definite validation rejection from
// uncertain network / server failures.
// ==========================================

async function request(path, options = {}) {
  const token = getToken();

  if (!token) {
    const error = new Error(
      "Please log in again."
    );

    error.status = 401;

    throw error;
  }

  const isFormData =
    typeof FormData !== "undefined" &&
    options.body instanceof FormData;

  // Use Headers to correctly handle
  // case-insensitive HTTP header names.

  const headers = new Headers(
    options.headers || {}
  );

  headers.set(
    "Accept",
    "application/json"
  );

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  if (isFormData) {

    // The browser must add the multipart
    // boundary automatically.

    headers.delete(
      "Content-Type"
    );

  } else if (
    !headers.has("Content-Type")
  ) {

    headers.set(
      "Content-Type",
      "application/json"
    );
  }

  let response;

  try {
    response = await fetch(
      `${BASE_URL}${path}`,

      {
        ...options,

        headers,
      }
    );
  } catch (error) {

    // Preserve intentional cancellation.

    if (error?.name === "AbortError") {
      throw error;
    }

    // Network failures do not have a
    // confirmed HTTP rejection status.
    //
    // The caller must retain an existing
    // receipt key when retrying an
    // uncertain financial request.

    throw new Error(
      "Cannot connect to Spring Boot on port 8080."
    );
  }

  const text = await response.text();

  let result;

  try {
    result = text
      ? JSON.parse(text)
      : null;
  } catch {
    result = text;
  }

  if (!response.ok) {

    const error = new Error(
      result?.detail ||

      result?.message ||

      result?.error ||

      (
        typeof result === "string" &&
        result

          ? result

          : `Request failed: ${response.status}`
      )
    );

    // NEW:
    // Preserve HTTP status for callers.

    error.status =
      response.status;

    error.response = {
      status: response.status,

      data: result,
    };

    throw error;
  }

  return result;
}

// ==========================================
// 4. VALIDATE SALES BILL ID
// ==========================================

function validBillId(value) {
  const id = Number(value);

  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === "" ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Invalid sales invoice ID."
    );
  }

  return id;
}

// ==========================================
// 4A. VALIDATE VEHICLE ID
//
// Used by the existing selected-lorry
// batch inventory functionality.
// ==========================================

function validVehicleId(value) {
  const id = Number(value);

  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === "" ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Select a valid lorry before " +
      "loading production batches."
    );
  }

  return id;
}

// ==========================================
// 5. VALIDATE PAYMENT AMOUNT
//
// Existing amount format preserved.
//
// Spring Boot remains authoritative
// for the invoice payment balance.
// ==========================================

function validAmount(value) {
  const amount = String(
    value ?? ""
  ).trim();

  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0
  ) {
    throw new Error(
      "Enter a valid positive amount " +
      "with at most two decimal places."
    );
  }

  return Number(amount).toFixed(2);
}

// ==========================================
// 6. VALIDATE UUID RECEIPT KEY
//
// Keep the same UUID for uncertain retries.
// ==========================================

function validReceiptKey(value) {
  const receiptKey = String(
    value ?? ""
  ).trim();

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      receiptKey
    )
  ) {
    throw new Error(
      "Invalid payment receipt key."
    );
  }

  return receiptKey;
}

// ==========================================
// 7. VALIDATE PAYMENT EVIDENCE FILE
//
// Existing 5 MB limit and file types
// remain unchanged.
// ==========================================

function validPaymentFile(file) {
  if (
    typeof File === "undefined" ||
    !(file instanceof File)
  ) {
    throw new Error(
      "Select a payment slip or cheque photo."
    );
  }

  if (
    file.size <= 0 ||
    file.size > MAX_PAYMENT_FILE_SIZE
  ) {
    throw new Error(
      "Payment evidence must be smaller than " +
      "or equal to 5 MB."
    );
  }

  if (
    !ALLOWED_PAYMENT_FILE_TYPES.includes(
      file.type
    )
  ) {
    throw new Error(
      "Only JPG, PNG and PDF payment " +
      "evidence files are allowed."
    );
  }

  return file;
}

// ==========================================
// 8. VALIDATE BANK TRANSACTION REFERENCE
// ==========================================

function validTransferReference(value) {
  const reference = String(
    value ?? ""
  ).trim();

  if (
    !reference ||
    reference.length > 150
  ) {
    throw new Error(
      "Enter a valid bank transaction reference " +
      "(maximum 150 characters)."
    );
  }

  return reference;
}

// ==========================================
// 9. VALIDATE CHEQUE DETAILS
// ==========================================

function validChequeNumber(value) {
  const number = String(
    value ?? ""
  ).trim();

  if (
    !number ||
    number.length > 100
  ) {
    throw new Error(
      "Enter a valid cheque number " +
      "(maximum 100 characters)."
    );
  }

  return number;
}

function validIssuingBank(value) {
  const bank = String(
    value ?? ""
  ).trim();

  if (
    !bank ||
    bank.length > 150
  ) {
    throw new Error(
      "Enter a valid cheque issuing bank " +
      "(maximum 150 characters)."
    );
  }

  return bank;
}

function validChequeDate(value) {
  const date = String(
    value ?? ""
  ).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error(
      "Enter a valid cheque date in YYYY-MM-DD format."
    );
  }

  const parsedDate = new Date(
    `${date}T00:00:00`
  );

  if (
    Number.isNaN(
      parsedDate.getTime()
    ) ||

    Number.isNaN(
      Date.parse(date)
    )
  ) {
    throw new Error(
      "Invalid cheque date."
    );
  }

  // Reject invalid calendar dates.

  const [
    year,
    month,
    day,
  ] = date.split("-").map(Number);

  const checkDate = new Date(
    Date.UTC(
      year,
      month - 1,
      day
    )
  );

  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    throw new Error(
      "Invalid cheque calendar date."
    );
  }

  return date;
}

// ==========================================
// 9A. VALIDATE BATCH BILL ITEMS
//
// Existing batch-aware billing functionality
// remains unchanged.
//
// Different production batches of the same
// product remain separate invoice lines.
//
// Optional expectedPrice is preserved.
//
// The backend independently validates
// current wholesale prices and stock.
// ==========================================

function validateBatchBillItems(items) {
  if (
    !Array.isArray(items) ||
    items.length === 0
  ) {
    throw new Error(
      "Add at least one product to the bill."
    );
  }

  return items.map((item, index) => {
    if (
      !item ||
      typeof item !== "object"
    ) {
      throw new Error(
        `Invalid bill item at row ${index + 1}.`
      );
    }

    const productId = String(
      item.productId ?? ""
    ).trim();

    const flavour = String(
      item.flavour ?? ""
    ).trim();

    const quantity = Number(
      item.quantity
    );

    const vehicleBatchStockId = Number(
      item.vehicleBatchStockId
    );

    if (!productId || !flavour) {
      throw new Error(
        `Select a valid product and flavour ` +
        `for row ${index + 1}.`
      );
    }

    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error(
        `Enter a valid quantity for ` +
        `row ${index + 1}.`
      );
    }

    if (
      item.vehicleBatchStockId == null ||

      String(
        item.vehicleBatchStockId
      ).trim() === "" ||

      !Number.isSafeInteger(
        vehicleBatchStockId
      ) ||

      vehicleBatchStockId <= 0
    ) {
      throw new Error(
        `Select a production batch for ` +
        `row ${index + 1}.`
      );
    }

    return {
      ...item,

      productId,

      flavour,

      quantity,

      vehicleBatchStockId,
    };
  });
}

// ==========================================
// 9B. NEW: GET SRI LANKA BUSINESS DATE
//
// Invoice history filters follow the
// Asia/Colombo business calendar.
// ==========================================

function todayInSriLanka() {
  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "Asia/Colombo",

      year: "numeric",

      month: "2-digit",

      day: "2-digit",
    }
  ).formatToParts(new Date());

  const value = (type) =>
    parts.find(
      (part) => part.type === type
    )?.value;

  return (
    `${value("year")}-` +
    `${value("month")}-` +
    `${value("day")}`
  );
}

// ==========================================
// 9C. NEW: VALIDATE OPTIONAL HISTORY DATE
// ==========================================

function optionalHistoryDate(
  value,
  fieldName
) {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const date = String(value).trim();

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error(
      `${fieldName} must use YYYY-MM-DD format.`
    );
  }

  const parsed = new Date(
    `${date}T00:00:00Z`
  );

  if (
    Number.isNaN(parsed.getTime()) ||

    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error(
      `Invalid ${fieldName.toLowerCase()}.`
    );
  }

  if (date > todayInSriLanka()) {
    throw new Error(
      `${fieldName} cannot be in the future.`
    );
  }

  return date;
}

// ==========================================
// 9D. NEW: VALIDATE INVOICE HISTORY
// VEHICLE FILTER
//
// No active vehicle is required merely
// to retrieve owned historical invoices.
// ==========================================

function optionalHistoryVehicleId(value) {
  if (
    value == null ||

    String(value).trim() === "" ||

    String(value).toUpperCase() === "ALL"
  ) {
    return null;
  }

  const id = Number(value);

  if (
    typeof value === "boolean" ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Invalid invoice history vehicle."
    );
  }

  return id;
}

// ==========================================
// 9E. NEW: VALIDATE PAGINATION
//
// Backend pagination starts at page 0.
// ==========================================

function validHistoryPage(value) {
  const page = Number(
    value ?? 0
  );

  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 2147483647
  ) {
    throw new Error(
      "Invalid invoice history page."
    );
  }

  return page;
}

function validHistoryPageSize(value) {
  const size = Number(
    value ??
    DEFAULT_HISTORY_PAGE_SIZE
  );

  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > MAX_HISTORY_PAGE_SIZE
  ) {
    throw new Error(
      `Page size must be between 1 and ${MAX_HISTORY_PAGE_SIZE}.`
    );
  }

  return size;
}

// ==========================================
// 9F. NEW: VALIDATE PAYMENT METHOD FILTER
// ==========================================

function optionalPaymentMethod(value) {
  const method = String(
    value ?? ""
  )
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (!method || method === "ALL") {
    return null;
  }

  if (
    !PAYMENT_METHODS.includes(method)
  ) {
    throw new Error(
      "Invalid invoice payment method filter."
    );
  }

  return method;
}

// ==========================================
// 9G. NEW: VALIDATE PAYMENT STATUS FILTER
//
// Backend invoice statuses:
// PENDING
// PARTIAL
// PAID
//
// PARTIALLY_PAID is accepted from older
// frontend components and normalized.
// ==========================================

function optionalPaymentStatus(value) {
  let status = String(
    value ?? ""
  )
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (!status || status === "ALL") {
    return null;
  }

  if (status === "PARTIALLY_PAID") {
    status = "PARTIAL";
  }

  if (status === "UNPAID") {
    status = "PENDING";
  }

  if (
    !HISTORY_PAYMENT_STATUSES.includes(
      status
    )
  ) {
    throw new Error(
      "Invalid invoice payment status filter."
    );
  }

  return status;
}

// ==========================================
// 9H. NEW: BUILD HISTORY QUERY PARAMETERS
//
// Supported parameters:
//
// fromDate
// toDate
// vehicleId
// paymentMethod
// paymentStatus
// search
// page
// size
//
// Never accepts a Sales Manager ID or
// email as a filter.
//
// Spring Boot determines ownership from
// the authenticated JWT.
// ==========================================

function buildHistoryQuery(filters = {}) {
  const fromDate =
    optionalHistoryDate(
      filters.fromDate,
      "Start date"
    );

  const toDate =
    optionalHistoryDate(
      filters.toDate,
      "End date"
    );

  if (
    fromDate &&
    toDate &&
    fromDate > toDate
  ) {
    throw new Error(
      "Start date cannot be after end date."
    );
  }

  const vehicleId =
    optionalHistoryVehicleId(
      filters.vehicleId
    );

  const paymentMethod =
    optionalPaymentMethod(
      filters.paymentMethod
    );

  const paymentStatus =
    optionalPaymentStatus(
      filters.paymentStatus
    );

  const search = String(
    filters.search ?? ""
  ).trim();

  if (search.length > 150) {
    throw new Error(
      "Invoice search must not exceed 150 characters."
    );
  }

  const page = validHistoryPage(
    filters.page
  );

  const size = validHistoryPageSize(
    filters.size ??
    filters.pageSize
  );

  const query =
    new URLSearchParams();

  if (fromDate) {
    query.set(
      "fromDate",
      fromDate
    );
  }

  if (toDate) {
    query.set(
      "toDate",
      toDate
    );
  }

  if (vehicleId !== null) {
    query.set(
      "vehicleId",
      String(vehicleId)
    );
  }

  if (paymentMethod) {
    query.set(
      "paymentMethod",
      paymentMethod
    );
  }

  if (paymentStatus) {
    query.set(
      "paymentStatus",
      paymentStatus
    );
  }

  if (search) {
    query.set(
      "search",
      search
    );
  }

  query.set(
    "page",
    String(page)
  );

  query.set(
    "size",
    String(size)
  );

  return {
    query,

    page,

    size,
  };
}

// ==========================================
// 9I. NEW: VALIDATE PAGINATED HISTORY RESPONSE
//
// Expected backend structure:
//
// {
//   content: [],
//   page: 0,
//   size: 20,
//   totalElements: 17,
//   totalPages: 1,
//   summary: {}
// }
//
// Existing backend financial values remain
// unchanged.
//
// Do not calculate overall financial
// summaries from the current page alone.
// ==========================================

function validateHistoryResponse(
  response,
  requestedPage,
  requestedSize
) {
  if (
    !response ||
    typeof response !== "object" ||
    Array.isArray(response)
  ) {
    throw new Error(
      "Invalid invoice history response."
    );
  }

  const content =
    response.content ??
    response.invoices ??
    response.items ??
    response.records;

  if (!Array.isArray(content)) {
    throw new Error(
      "Spring Boot did not return invoice history records."
    );
  }

  const pagination =
    response.pagination ?? {};

  const page = Number(
    response.page ??
    response.number ??
    response.currentPage ??
    response.pageNumber ??
    pagination.page ??
    requestedPage
  );

  const size = Number(
    response.size ??
    response.pageSize ??
    pagination.size ??
    requestedSize
  );

  const rawTotalElements =
    response.totalElements ??
    response.totalRecords ??
    response.totalInvoices ??
    pagination.totalElements ??
    pagination.totalRecords;

  const rawTotalPages =
    response.totalPages ??
    pagination.totalPages;

  if (
    rawTotalElements == null &&
    rawTotalPages == null
  ) {
    throw new Error(
      "Invoice history pagination metadata is missing."
    );
  }

  const totalElements =
    rawTotalElements == null

      ? null

      : Number(rawTotalElements);

  const totalPages =
    rawTotalPages == null

      ? Math.ceil(
          totalElements / size
        )

      : Number(rawTotalPages);

  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||

    !Number.isSafeInteger(size) ||
    size <= 0 ||

    !Number.isSafeInteger(totalPages) ||
    totalPages < 0 ||

    (
      totalElements !== null &&

      (
        !Number.isSafeInteger(
          totalElements
        ) ||

        totalElements < 0
      )
    )
  ) {
    throw new Error(
      "Invalid invoice history pagination information."
    );
  }

  if (
    content.length > size
  ) {
    throw new Error(
      "Invoice history contains more records than the returned page size."
    );
  }

  const seenIds =
    new Set();

  const normalizedContent =
    content.map((invoice) => {
      if (
        !invoice ||
        typeof invoice !== "object" ||
        Array.isArray(invoice)
      ) {
        throw new Error(
          "Invalid saved invoice record."
        );
      }

      const id = validBillId(
        invoice.id ??
        invoice.billId
      );

      if (seenIds.has(id)) {
        throw new Error(
          "Duplicate invoice records returned by Spring Boot."
        );
      }

      seenIds.add(id);

      return {
        ...invoice,

        id,

        billId: id,

        invoiceNumber:
          invoice.invoiceNumber ||
          `INV-${id}`,

        customerName:
          invoice.customerName ??
          invoice.shopName ??
          "",

        totalAmount:
          invoice.totalAmount ??
          invoice.billTotal,
      };
    });

  return {
    ...response,

    content:
      normalizedContent,

    page,

    size,

    totalElements,

    totalPages,

    summary:
      response.summary ?? {},
  };
}

// ==========================================
// 10. COMPLETE SALES BILLING API
// ==========================================

export const salesBillingApi = {

  // ========================================
  // EXISTING: GET BILLABLE PRODUCTS
  //
  // GET /api/sales/bills/products
  //
  // Current wholesale prices are obtained
  // from the backend.
  // ========================================

  getProducts(
    { signal } = {}
  ) {
    return request(
      "/api/sales/bills/products",

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );
  },

  // ========================================
  // EXISTING: GET GROUPED VEHICLE
  // BATCH INVENTORY
  //
  // GET
  // /api/sales/vehicles/{vehicleId}/batch-inventory
  //
  // Existing response preserved.
  // ========================================

  async getBatchInventory(
    vehicleId,
    { signal } = {}
  ) {
    const id =
      validVehicleId(vehicleId);

    const result = await request(
      `/api/sales/vehicles/${id}/batch-inventory`,

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );

    if (!Array.isArray(result)) {
      throw new Error(
        "Invalid lorry batch inventory response " +
        "from Spring Boot."
      );
    }

    return result;
  },

  // ========================================
  // EXISTING: CREATE SALES BILL
  //
  // POST /api/sales/bills
  //
  // Existing request payload preserved.
  //
  // Optional expectedPrice values are
  // passed through without replacement.
  //
  // Existing receipt-key retry protection
  // remains controlled by the caller
  // and Spring Boot.
  //
  // No invoice history record is separately
  // inserted by this function.
  // ========================================

  createBill(payload) {
    if (
      !payload ||
      typeof payload !== "object"
    ) {
      throw new Error(
        "Invalid sales bill request."
      );
    }

    const validatedItems =
      validateBatchBillItems(
        payload.items
      );

    return request(
      "/api/sales/bills",

      {
        method: "POST",

        body: JSON.stringify({
          ...payload,

          items:
            validatedItems,
        }),
      }
    );
  },

  // ========================================
  // EXISTING: GET BILL DETAILS
  //
  // GET /api/sales/bills/{billId}
  //
  // UPDATED:
  //
  // Optional AbortController signal.
  //
  // Used by:
  // SalesBillingPanel.jsx
  // Direct Payments
  // SalesInvoiceDetails.jsx
  // salesInvoicePdf.js
  //
  // Original unit prices and saved batch
  // numbers remain unchanged.
  // ========================================

  getBill(
    billId,
    { signal } = {}
  ) {
    const id =
      validBillId(billId);

    return request(
      `/api/sales/bills/${id}`,

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );
  },

  // ========================================
  // NEW: GET HISTORICAL SALES INVOICES
  //
  // GET /api/sales/bills/history
  //
  // Includes:
  //
  // CASH invoices
  // CREDIT invoices
  // BANK_TRANSFER invoices
  // CHEQUE invoices
  //
  // Includes fully paid and outstanding
  // invoices from previous vehicle sessions.
  //
  // Spring Boot verifies invoice ownership.
  //
  // This method does not require a new
  // sales invoice or a stock deduction.
  //
  // Example:
  //
  // salesBillingApi.getInvoiceHistory({
  //   fromDate: "2026-12-01",
  //   toDate: "2026-12-11",
  //   vehicleId: 2,
  //   paymentMethod: "CREDIT",
  //   page: 0,
  //   size: 20
  // });
  // ========================================

  async getInvoiceHistory(
    filters = {},
    options = {}
  ) {
    const {
      query,
      page,
      size,
    } = buildHistoryQuery(filters);

    const response = await request(
      `/api/sales/bills/history?${query.toString()}`,

      {
        method: "GET",

        cache: "no-store",

        signal:
          options.signal ??
          filters.signal,
      }
    );

    return validateHistoryResponse(
      response,
      page,
      size
    );
  },

  // ========================================
  // NEW: COMPATIBILITY ALIAS
  //
  // Used if an existing component imports
  // getBillHistory rather than
  // getInvoiceHistory.
  // ========================================

  getBillHistory(
    filters = {},
    options = {}
  ) {
    return salesBillingApi.getInvoiceHistory(
      filters,
      options
    );
  },

  // ========================================
  // NEW: INVOICE HISTORY ALIAS
  // ========================================

  getSalesInvoiceHistory(
    filters = {},
    options = {}
  ) {
    return salesBillingApi.getInvoiceHistory(
      filters,
      options
    );
  },

  // ========================================
  // NEW: RETRIEVE SAVED INVOICE DETAILS
  //
  // Alias for existing getBill().
  //
  // Does not create a separate endpoint.
  // ========================================

  getInvoiceDetails(
    billId,
    options = {}
  ) {
    return salesBillingApi.getBill(
      billId,
      options
    );
  },

  // ========================================
  // EXISTING: GET ALL DIRECT PAYMENT INVOICES
  //
  // GET /api/sales/bills/direct-invoices
  //
  // Preserve automatic Direct Payments
  // invoice listing.
  //
  // Previously confirmed payment invoices
  // must remain visible.
  //
  // Payment eligibility remains controlled
  // by SalesBillPaymentService.
  //
  // Do not filter out zero-balance invoices.
  // ========================================

  async getDirectPaymentInvoices(
    { signal } = {}
  ) {
    const result = await request(
      "/api/sales/bills/direct-invoices",

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );

    if (!Array.isArray(result)) {
      throw new Error(
        "Invalid direct sales invoices response " +
        "from Spring Boot."
      );
    }

    for (const invoice of result) {
      if (
        !invoice ||

        typeof invoice !== "object" ||

        Array.isArray(invoice)
      ) {
        throw new Error(
          "Invalid direct sales invoice record " +
          "received from Spring Boot."
        );
      }

      try {
        validBillId(
          invoice.id
        );

      } catch {
        throw new Error(
          "A direct sales invoice contains " +
          "an invalid invoice ID."
        );
      }
    }

    // Preserve financial values and proof
    // status exactly as returned by Spring Boot.

    return result;
  },

  // ========================================
  // EXISTING: RECORD CASH RECEIVED
  //
  // POST /api/sales/bills/{billId}/cash
  //
  // Existing request body and arguments
  // remain unchanged.
  //
  // No new receipt key is generated here.
  // ========================================

  receiveCash(
    billId,
    amount,
    receiptKey
  ) {
    return request(
      `/api/sales/bills/${encodeURIComponent(
        billId
      )}/cash`,

      {
        method: "POST",

        body: JSON.stringify({
          amount,

          receiptKey,
        }),
      }
    );
  },

  // ========================================
  // EXISTING: GET CREDIT BALANCES
  //
  // GET /api/sales/bills/credit-balances
  //
  // Returns outstanding owned CREDIT
  // invoices from the existing backend.
  // ========================================

  async getCreditBalances(
    { signal } = {}
  ) {
    const result = await request(
      "/api/sales/bills/credit-balances",

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );

    if (!Array.isArray(result)) {
      throw new Error(
        "Invalid sales credit balances response " +
        "from Spring Boot."
      );
    }

    return result;
  },

  // ========================================
  // EXISTING: COLLECT CREDIT CASH
  //
  // POST /api/sales/bills/{billId}/collections
  //
  // Existing validation and request
  // format remain unchanged.
  // ========================================

  collectCreditCash(
    billId,
    amount,
    receiptKey
  ) {
    const id =
      validBillId(billId);

    const validCashAmount =
      validAmount(amount);

    const key =
      validReceiptKey(receiptKey);

    return request(
      `/api/sales/bills/${id}/collections`,

      {
        method: "POST",

        body: JSON.stringify({
          amount:
            validCashAmount,

          receiptKey:
            key,
        }),
      }
    );
  },

  // ========================================
  // EXISTING: GET COMPANY BANK DETAILS
  //
  // GET /api/sales/bills/company-bank-details
  //
  // Bank account details are retrieved
  // from backend configuration.
  // ========================================

  getCompanyBankDetails(
    { signal } = {}
  ) {
    return request(
      "/api/sales/bills/company-bank-details",

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );
  },

  // ========================================
  // EXISTING: GET DIRECT SALES PAYMENTS
  //
  // GET /api/sales/bills/{billId}/payments
  //
  // Existing payment details preserved.
  //
  // Optional request cancellation supports
  // Invoice History details.
  // ========================================

  getBillPayments(
    billId,
    { signal } = {}
  ) {
    const id =
      validBillId(billId);

    return request(
      `/api/sales/bills/${id}/payments`,

      {
        method: "GET",

        cache: "no-store",

        signal,
      }
    );
  },

  // ========================================
  // EXISTING: SUBMIT BANK TRANSFER SLIP
  //
  // POST /api/sales/bills/{billId}/bank-slip
  //
  // Required FormData:
  //
  // receiptKey
  // amount
  // transferReference
  // file
  //
  // Existing validation, file restrictions
  // and request body preserved.
  //
  // Admin verification is not performed
  // by the Sales Manager.
  // ========================================

  submitBankSlip(
    billId,
    amount,
    transferReference,
    file,
    receiptKey
  ) {
    const id =
      validBillId(billId);

    const validatedAmount =
      validAmount(amount);

    const reference =
      validTransferReference(
        transferReference
      );

    const validatedFile =
      validPaymentFile(file);

    const key =
      validReceiptKey(receiptKey);

    const formData =
      new FormData();

    formData.append(
      "receiptKey",
      key
    );

    formData.append(
      "amount",
      validatedAmount
    );

    formData.append(
      "transferReference",
      reference
    );

    formData.append(
      "file",
      validatedFile
    );

    return request(
      `/api/sales/bills/${id}/bank-slip`,

      {
        method: "POST",

        body: formData,

        cache: "no-store",
      }
    );
  },

  // ========================================
  // EXISTING: SUBMIT CHEQUE PHOTOGRAPH
  //
  // POST /api/sales/bills/{billId}/cheque
  //
  // Required FormData:
  //
  // receiptKey
  // amount
  // chequeNumber
  // issuingBank
  // chequeDate
  // file
  //
  // Existing Admin cheque approval and
  // clearance functionality preserved.
  // ========================================

  submitCheque(
    billId,
    amount,
    chequeNumber,
    issuingBank,
    chequeDate,
    file,
    receiptKey
  ) {
    const id =
      validBillId(billId);

    const validatedAmount =
      validAmount(amount);

    const validatedChequeNumber =
      validChequeNumber(
        chequeNumber
      );

    const validatedIssuingBank =
      validIssuingBank(
        issuingBank
      );

    const validatedChequeDate =
      validChequeDate(
        chequeDate
      );

    const validatedFile =
      validPaymentFile(file);

    const key =
      validReceiptKey(receiptKey);

    const formData =
      new FormData();

    formData.append(
      "receiptKey",
      key
    );

    formData.append(
      "amount",
      validatedAmount
    );

    formData.append(
      "chequeNumber",
      validatedChequeNumber
    );

    formData.append(
      "issuingBank",
      validatedIssuingBank
    );

    formData.append(
      "chequeDate",
      validatedChequeDate
    );

    formData.append(
      "file",
      validatedFile
    );

    return request(
      `/api/sales/bills/${id}/cheque`,

      {
        method: "POST",

        body: formData,

        cache: "no-store",
      }
    );
  },

  // ========================================
  // EXISTING: GET WHOLESALE PRODUCT PRICES
  //
  // GET /api/wholesale/prices
  //
  // Original direct fetch behaviour
  // preserved as requested.
  //
  // Note:
  // This path requires authentication
  // under the supplied SecurityConfig.java.
  // Existing behaviour is intentionally
  // not changed as part of invoice history.
  // ========================================

  getWholesalePrices() {
    return fetch(
      `${BASE_URL}/api/wholesale/prices`
    ).then(async (response) => {
      if (!response.ok) {
        throw new Error(
          "Unable to load wholesale prices."
        );
      }

      return response.json();
    });
  },
};

// ==========================================
// DEFAULT EXPORT
// ==========================================

export default salesBillingApi;