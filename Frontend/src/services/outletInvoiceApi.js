
const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  const INVOICE_BASE = `${API_BASE}/api/outlet/pos/invoices`;
  
  // =====================================================
  // AUTHENTICATION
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
      return raw.startsWith("eyJ") ? raw : null;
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
      return "Your session has expired. Please log in again.";
    }
  
    if (status === 403) {
      return "You are not authorized to access these invoices.";
    }
  
    if (status === 404) {
      return "The requested invoice was not found.";
    }
  
    if (typeof data === "string" && data.trim()) {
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
  // =====================================================
  
  async function invoiceRequest(url, { signal } = {}) {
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
        Authorization: `Bearer ${token.replace(/^Bearer\s+/i, "")}`,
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
        getErrorMessage(data, response.status),
        response.status
      );
    }
  
    if (!data || typeof data !== "object") {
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
    const saleId = String(value ?? "").trim();
  
    if (!/^[1-9]\d*$/.test(saleId)) {
      throw new Error("Invalid sale ID.");
    }
  
    return saleId;
  }
  
  function validateDate(value, label) {
    if (!value) {
      return;
    }
  
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error(`${label} must use YYYY-MM-DD.`);
    }
  
    const date = new Date(`${value}T00:00:00Z`);
  
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new Error(`${label} is invalid.`);
    }
  }
  
  // =====================================================
  // GET OUTLET INVOICE HISTORY
  //
  // GET /api/outlet/pos/invoices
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
    validateDate(fromDate, "From date");
    validateDate(toDate, "To date");
  
    if (fromDate && toDate && fromDate > toDate) {
      throw new Error(
        "From date cannot be after the to date."
      );
    }
  
    if (!Number.isInteger(page) || page < 0) {
      throw new Error("Invalid page number.");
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
  
    const params = new URLSearchParams();
  
    if (fromDate) {
      params.set("fromDate", fromDate);
    }
  
    if (toDate) {
      params.set("toDate", toDate);
    }
  
    if (String(saleId ?? "").trim()) {
      params.set("saleId", normalizeSaleId(saleId));
    }
  
    params.set("page", String(page));
    params.set("size", String(size));
  
    return invoiceRequest(
      `${INVOICE_BASE}?${params.toString()}`,
      { signal }
    );
  }
  
  // =====================================================
  // GET INDIVIDUAL INVOICE DETAILS
  //
  // GET /api/outlet/pos/invoices/{saleId}
  // =====================================================
  
  export async function getOutletInvoiceDetails(
    saleId,
    { signal } = {}
  ) {
    const id = normalizeSaleId(saleId);
  
    return invoiceRequest(
      `${INVOICE_BASE}/${encodeURIComponent(id)}`,
      { signal }
    );
  }
  