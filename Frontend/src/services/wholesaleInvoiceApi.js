// src/services/wholesaleInvoiceApi.js

// =====================================================
// API CONFIGURATION
//
// Existing Spring Boot backend:
// http://localhost:8080
//
// Future API Gateway:
// Can use the same VITE_API_URL configuration.
//
// No direct Supabase database access from React.
// =====================================================

const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const INVOICE_API = `${BASE_URL}/api/wholesale/invoices`;
  
  const AUTH_STORAGE_KEY = "seventeen_auth";
  
  // =====================================================
  // CUSTOM API ERROR
  // =====================================================
  
  export class WholesaleInvoiceApiError extends Error {
    constructor(message, status = 0, details = null) {
      super(message);
  
      this.name = "WholesaleInvoiceApiError";
      this.status = status;
      this.details = details;
    }
  }
  
  // =====================================================
  // AUTHENTICATION HELPERS
  // =====================================================
  
  function normalizeToken(value) {
    if (typeof value !== "string") {
      return null;
    }
  
    const token = value
      .trim()
      .replace(/^Bearer\s+/i, "");
  
    const validJwt =
      /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  
    return validJwt.test(token)
      ? token
      : null;
  }
  
  // =====================================================
  // READ JWT FROM EXISTING AUTHENTICATION STORAGE
  //
  // Supports existing authentication structures:
  // token
  // accessToken
  // jwt
  // user.token
  // user.accessToken
  // data.token
  // data.accessToken
  //
  // Never logs or exposes the JWT.
  // =====================================================
  
  function tokenFromStorage(storage) {
    try {
      const raw = storage.getItem(AUTH_STORAGE_KEY);
  
      if (!raw) {
        return null;
      }
  
      let auth;
  
      try {
        auth = JSON.parse(raw);
      } catch {
        return normalizeToken(raw);
      }
  
      if (typeof auth === "string") {
        return normalizeToken(auth);
      }
  
      if (!auth || typeof auth !== "object") {
        return null;
      }
  
      const candidates = [
        auth.token,
        auth.accessToken,
        auth.jwt,
        auth.user?.token,
        auth.user?.accessToken,
        auth.data?.token,
        auth.data?.accessToken,
      ];
  
      for (const candidate of candidates) {
        const token = normalizeToken(candidate);
  
        if (token) {
          return token;
        }
      }
  
      return null;
    } catch {
      return null;
    }
  }
  
  function getToken() {
    if (typeof window === "undefined") {
      return null;
    }
  
    return (
      tokenFromStorage(window.sessionStorage) ||
      tokenFromStorage(window.localStorage)
    );
  }
  
  // =====================================================
  // RESPONSE HELPERS
  // =====================================================
  
  async function parseResponse(response) {
    const text = await response.text();
  
    if (!text.trim()) {
      return null;
    }
  
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  
  function responseError(response, data) {
    const status = response.status;
  
    if (status === 401) {
      return "Your login session has expired. Please log in again.";
    }
  
    if (status === 403) {
      return "You do not have permission to access this invoice.";
    }
  
    if (status === 404) {
      return "The requested wholesale invoice could not be found.";
    }
  
    if (status >= 500) {
      return (
        "Unable to retrieve wholesale invoices from the server. " +
        "Please try again."
      );
    }
  
    if (data && typeof data === "object") {
      if (
        typeof data.message === "string" &&
        data.message.trim()
      ) {
        return data.message;
      }
  
      if (
        typeof data.detail === "string" &&
        data.detail.trim()
      ) {
        return data.detail;
      }
  
      if (
        typeof data.error === "string" &&
        data.error.trim()
      ) {
        return data.error;
      }
    }
  
    if (
      typeof data === "string" &&
      data.trim() &&
      data.length <= 500 &&
      !data.includes("<")
    ) {
      return data;
    }
  
    return `Wholesale invoice request failed (${status}).`;
  }
  
  // =====================================================
  // AUTHENTICATED READ-ONLY REQUEST
  //
  // All invoice requests use GET.
  // No POST, PUT, PATCH or DELETE operations.
  //
  // Customer ownership is validated by Spring Boot.
  // No customer ID or customer email is supplied by
  // the frontend.
  // =====================================================
  
  async function invoiceRequest(
    path = "",
    { signal } = {}
  ) {
    const token = getToken();
  
    if (!token) {
      throw new WholesaleInvoiceApiError(
        "Please log in to your wholesale customer account.",
        401
      );
    }
  
    let response;
    let data;
  
    try {
      response = await fetch(
        `${INVOICE_API}${path}`,
        {
          method: "GET",
  
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
  
          cache: "no-store",
  
          signal,
        }
      );
  
      data = await parseResponse(response);
    } catch (error) {
      // Preserve request cancellation so React hooks
      // can ignore cancelled or outdated requests.
  
      if (error?.name === "AbortError") {
        throw error;
      }
  
      throw new WholesaleInvoiceApiError(
        "Unable to connect to the wholesale invoice server.",
        0
      );
    }
  
    if (!response.ok) {
      throw new WholesaleInvoiceApiError(
        responseError(response, data),
        response.status,
        data
      );
    }
  
    return data;
  }
  
  // =====================================================
  // VALIDATE RESPONSE STRUCTURE
  // =====================================================
  
  function isObject(value) {
    return (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    );
  }
  
  function validOrderId(value) {
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return false;
    }
  
    const text = String(value).trim();
  
    if (!/^[1-9]\d*$/.test(text)) {
      return false;
    }
  
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return false;
    }
  
    return true;
  }
  
  function validateInvoice(invoice) {
    if (!isObject(invoice)) {
      throw new WholesaleInvoiceApiError(
        "Invalid wholesale invoice response received.",
        502
      );
    }
  
    if (!validOrderId(invoice.orderId)) {
      throw new WholesaleInvoiceApiError(
        "The invoice contains an invalid order ID.",
        502
      );
    }
  
    if (
      typeof invoice.invoiceNumber !== "string" ||
      !invoice.invoiceNumber.trim()
    ) {
      throw new WholesaleInvoiceApiError(
        "The invoice number is unavailable.",
        502
      );
    }
  
    return invoice;
  }
  
  // =====================================================
  // 1. GET WHOLESALE INVOICE HISTORY
  //
  // GET /api/wholesale/invoices
  //
  // Returns invoices belonging only to the
  // authenticated wholesale customer.
  //
  // Historical saved prices and backend payment
  // calculations are preserved without modification.
  // =====================================================
  
  export async function getWholesaleInvoices(
    options = {}
  ) {
    const data = await invoiceRequest(
      "",
      options
    );
  
    if (!Array.isArray(data)) {
      throw new WholesaleInvoiceApiError(
        "Invalid wholesale invoice list received.",
        502
      );
    }
  
    return data.map(validateInvoice);
  }
  
  // =====================================================
  // 2. GET WHOLESALE INVOICE SUMMARY
  //
  // GET /api/wholesale/invoices/summary
  //
  // Confirmed backend fields:
  //
  // totalInvoices
  // totalInvoicedAmount
  // totalPaidAmount
  // totalOutstandingBalance
  // totalOverpaidAmount
  //
  // Additional backend fields are preserved.
  //
  // No frontend financial calculation.
  // =====================================================
  
  export async function getWholesaleInvoiceSummary(
    options = {}
  ) {
    const data = await invoiceRequest(
      "/summary",
      options
    );
  
    if (!isObject(data)) {
      throw new WholesaleInvoiceApiError(
        "Invalid wholesale invoice summary received.",
        502
      );
    }
  
    const requiredFields = [
      "totalInvoices",
      "totalInvoicedAmount",
      "totalPaidAmount",
      "totalOutstandingBalance",
      "totalOverpaidAmount",
    ];
  
    const hasRequiredFields = requiredFields.every(
      (field) =>
        Object.prototype.hasOwnProperty.call(
          data,
          field
        )
    );
  
    if (!hasRequiredFields) {
      throw new WholesaleInvoiceApiError(
        "The wholesale invoice summary is incomplete.",
        502
      );
    }
  
    return data;
  }
  
  // =====================================================
  // 3. GET INDIVIDUAL WHOLESALE INVOICE
  //
  // GET /api/wholesale/invoices/{orderId}
  //
  // Uses the actual order ID returned by the
  // wholesale invoice history endpoint.
  //
  // Customer ownership remains enforced by
  // WholesaleInvoiceService.java.
  // =====================================================
  
  export async function getWholesaleInvoiceDetails(
    orderId,
    options = {}
  ) {
    if (!validOrderId(orderId)) {
      throw new WholesaleInvoiceApiError(
        "A valid wholesale order ID is required.",
        400
      );
    }
  
    const data = await invoiceRequest(
      `/${encodeURIComponent(String(orderId).trim())}`,
      options
    );
  
    const invoice = validateInvoice(data);
  
    if (
      String(invoice.orderId) !==
      String(orderId).trim()
    ) {
      throw new WholesaleInvoiceApiError(
        "The server returned an unexpected invoice.",
        502
      );
    }
  
    if (!Array.isArray(invoice.items)) {
      throw new WholesaleInvoiceApiError(
        "The invoice product details are unavailable.",
        502
      );
    }
  
    return invoice;
  }
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  const wholesaleInvoiceApi = {
    getWholesaleInvoices,
    getWholesaleInvoiceSummary,
    getWholesaleInvoiceDetails,
  };
  
  export default wholesaleInvoiceApi;