// =====================================================
// ADMIN CUSTOMER PURCHASE API
//
// Existing API Gateway:
// http://localhost:8080
//
// Backend service:
// http://localhost:8090
//
// Read-only administrative customer purchase reporting.
// =====================================================

const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const API_PATH = "/api/admin/customer-purchases";
  
  const AUTH_STORAGE_KEY = "seventeen_auth";
  
  export const PURCHASE_SOURCES = Object.freeze({
    ALL: "ALL",
    WHOLESALE: "WHOLESALE",
    SALES_MANAGER: "SALES_MANAGER",
  });
  
  export const DEFAULT_PURCHASE_FILTERS = Object.freeze({
    source: "ALL",
    search: "",
    from: "",
    to: "",
  });
  
  // =====================================================
  // JWT AUTHENTICATION
  // =====================================================
  
  function extractToken(value) {
    if (!value) {
      return "";
    }
  
    if (typeof value === "string") {
      return value.trim().replace(/^Bearer\s+/i, "");
    }
  
    if (typeof value !== "object") {
      return "";
    }
  
    const candidates = [
      value.token,
      value.accessToken,
      value.jwt,
      value.user?.token,
      value.user?.accessToken,
      value.data?.token,
      value.data?.accessToken,
    ];
  
    const token = candidates.find(
      (candidate) =>
        typeof candidate === "string" &&
        candidate.trim()
    );
  
    return token
      ? token.trim().replace(/^Bearer\s+/i, "")
      : "";
  }
  
  function getToken() {
    if (typeof window === "undefined") {
      return "";
    }
  
    const storageNames = [
      "sessionStorage",
      "localStorage",
    ];
  
    for (const name of storageNames) {
      try {
        const raw = window[name].getItem(
          AUTH_STORAGE_KEY
        );
  
        if (!raw) {
          continue;
        }
  
        let value;
  
        try {
          value = JSON.parse(raw);
        } catch {
          // Also support a raw JWT stored as text.
          value = raw;
        }
  
        const token = extractToken(value);
  
        if (token) {
          return token;
        }
      } catch {
        // Continue if browser storage is unavailable.
      }
    }
  
    return "";
  }
  
  // =====================================================
  // API ERROR
  // =====================================================
  
  export class CustomerPurchaseApiError extends Error {
    constructor(message, status = 0, data = null) {
      super(message);
  
      this.name = "CustomerPurchaseApiError";
      this.status = status;
      this.data = data;
    }
  }
  
  // =====================================================
  // RESPONSE HANDLING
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
  
  function getResponseError(response, data) {
    if (response.status === 401) {
      return "Your login session has expired. Please log in again.";
    }
  
    if (response.status === 403) {
      return "Only authorized administrators can access customer purchase records.";
    }
  
    if (response.status === 404) {
      return (
        data?.message ||
        "The requested customer purchase record or API endpoint was not found."
      );
    }
  
    if (response.status >= 500) {
      return "Unable to load customer purchase records from the server. Please try again.";
    }
  
    const message =
      data?.message ||
      data?.detail ||
      data?.error;
  
    return typeof message === "string"
      ? message
      : "Customer purchase request failed.";
  }
  
  // =====================================================
  // READ-ONLY HTTP REQUEST
  // =====================================================
  
  async function request(path = "", options = {}) {
    const token = getToken();
  
    if (!token) {
      throw new CustomerPurchaseApiError(
        "Authentication is required. Please log in.",
        401
      );
    }
  
    const { signal } = options;
  
    let response;
  
    try {
      response = await fetch(
        `${BASE_URL}${API_PATH}${path}`,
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
    } catch (error) {
      if (error.name === "AbortError") {
        throw error;
      }
  
      throw new CustomerPurchaseApiError(
        "Unable to connect to the backend through the API Gateway."
      );
    }
  
    const data = await parseResponse(response);
  
    if (!response.ok) {
      throw new CustomerPurchaseApiError(
        getResponseError(response, data),
        response.status,
        data
      );
    }
  
    if (
      data === null ||
      typeof data !== "object"
    ) {
      throw new CustomerPurchaseApiError(
        "Invalid customer purchase response received from the server.",
        response.status
      );
    }
  
    return data;
  }
  
  // =====================================================
  // RESPONSE VALIDATION
  // =====================================================
  
  function requireObject(value, label) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new CustomerPurchaseApiError(
        `Invalid ${label} response received.`
      );
    }
  
    return value;
  }
  
  function requireArray(value, label) {
    if (!Array.isArray(value)) {
      throw new CustomerPurchaseApiError(
        `Invalid ${label} response received.`
      );
    }
  
    return value;
  }
  
  function validatePurchaseDetails(data) {
    requireObject(data, "purchase details");
  
    requireObject(
      data.header,
      "purchase header"
    );
  
    requireArray(
      data.items,
      "purchase items"
    );
  
    return data;
  }
  
  // =====================================================
  // SOURCE VALIDATION
  // =====================================================
  
  function normalizeSource(source, allowAll = true) {
    const normalized = String(
      source || (allowAll ? "ALL" : "")
    )
      .trim()
      .toUpperCase();
  
    const allowed = allowAll
      ? ["ALL", "WHOLESALE", "SALES_MANAGER"]
      : ["WHOLESALE", "SALES_MANAGER"];
  
    if (!allowed.includes(normalized)) {
      throw new CustomerPurchaseApiError(
        "Invalid customer purchase source."
      );
    }
  
    return normalized;
  }
  
  // =====================================================
  // FILTER QUERY PARAMETERS
  // =====================================================
  
  function buildFilterQuery(filters = {}) {
    const params = new URLSearchParams();
  
    const source = normalizeSource(
      filters.source,
      true
    );
  
    params.set("source", source);
  
    const search = String(
      filters.search ?? ""
    ).trim();
  
    const from = String(
      filters.from ?? ""
    ).trim();
  
    const to = String(
      filters.to ?? ""
    ).trim();
  
    if (search) {
      params.set("search", search);
    }
  
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  
    if (from && !datePattern.test(from)) {
      throw new CustomerPurchaseApiError(
        "Invalid start date."
      );
    }
  
    if (to && !datePattern.test(to)) {
      throw new CustomerPurchaseApiError(
        "Invalid end date."
      );
    }
  
    if (from && to && from > to) {
      throw new CustomerPurchaseApiError(
        "The start date cannot be after the end date."
      );
    }
  
    if (from) {
      params.set("from", from);
    }
  
    if (to) {
      params.set("to", to);
    }
  
    return `?${params.toString()}`;
  }
  
  // =====================================================
  // PURCHASE ID VALIDATION
  // =====================================================
  
  function normalizePurchaseId(purchaseId) {
    if (
      typeof purchaseId === "number" &&
      !Number.isSafeInteger(purchaseId)
    ) {
      throw new CustomerPurchaseApiError(
        "Invalid purchase ID."
      );
    }
  
    const value = String(
      purchaseId ?? ""
    ).trim();
  
    if (!/^[1-9]\d*$/.test(value)) {
      throw new CustomerPurchaseApiError(
        "Invalid purchase ID."
      );
    }
  
    return value;
  }
  
  // =====================================================
  // GET CUSTOMER PURCHASE DASHBOARD
  //
  // GET /api/admin/customer-purchases/dashboard
  // =====================================================
  
  export async function getAdminCustomerPurchaseDashboard(
    filters = {},
    options = {}
  ) {
    const query = buildFilterQuery(filters);
  
    const data = await request(
      `/dashboard${query}`,
      options
    );
  
    requireObject(data, "purchase dashboard");
  
    requireArray(data.shops, "customer shops");
  
    return data;
  }
  
  // =====================================================
  // GET CUSTOMER SHOP LIST
  //
  // GET /api/admin/customer-purchases/shops
  // =====================================================
  
  export async function getAdminCustomerPurchaseShops(
    filters = {},
    options = {}
  ) {
    const query = buildFilterQuery(filters);
  
    const data = await request(
      `/shops${query}`,
      options
    );
  
    return requireArray(
      data,
      "customer shop list"
    );
  }
  
  // =====================================================
  // GET INDIVIDUAL SHOP PURCHASE HISTORY
  //
  // GET /api/admin/customer-purchases/
  //     shops/{source}/{shopKey}/purchases
  // =====================================================
  
  export async function getAdminCustomerPurchaseShopHistory(
    source,
    shopKey,
    options = {}
  ) {
    const normalizedSource = normalizeSource(
      source,
      false
    );
  
    const key = String(shopKey ?? "").trim();
  
    if (!/^[A-Za-z0-9_-]{43}$/.test(key)) {
      throw new CustomerPurchaseApiError(
        "Invalid customer shop identifier."
      );
    }
  
    const data = await request(
      `/shops/${encodeURIComponent(
        normalizedSource
      )}/${encodeURIComponent(key)}/purchases`,
      options
    );
  
    requireObject(
      data,
      "customer purchase history"
    );
  
    requireObject(
      data.shop,
      "customer shop information"
    );
  
    requireArray(
      data.purchases,
      "customer purchase history"
    );
  
    data.purchases.forEach(
      validatePurchaseDetails
    );
  
    return data;
  }
  
  // =====================================================
  // GET INDIVIDUAL PURCHASE DETAILS
  //
  // GET /api/admin/customer-purchases/
  //     purchases/{source}/{purchaseId}
  // =====================================================
  
  export async function getAdminCustomerPurchaseDetails(
    source,
    purchaseId,
    options = {}
  ) {
    const normalizedSource = normalizeSource(
      source,
      false
    );
  
    const id = normalizePurchaseId(purchaseId);
  
    const data = await request(
      `/purchases/${encodeURIComponent(
        normalizedSource
      )}/${encodeURIComponent(id)}`,
      options
    );
  
    return validatePurchaseDetails(data);
  }
  
  // =====================================================
  // SHARED DISPLAY HELPERS
  //
  // Preserve missing historical values.
  // Never convert missing values into zero.
  // =====================================================
  
  export function purchaseValue(
    value,
    fallback = "Not recorded"
  ) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ""
    ) {
      return fallback;
    }
  
    return String(value);
  }
  
  export function formatPurchaseMoney(value) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ""
    ) {
      return "Not recorded";
    }
  
    const amount = Number(value);
  
    if (!Number.isFinite(amount)) {
      return "Not recorded";
    }
  
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  export function formatPurchaseQuantity(value) {
    if (
      value === null ||
      value === undefined ||
      String(value).trim() === ""
    ) {
      return "Not recorded";
    }
  
    const quantity = Number(value);
  
    if (!Number.isFinite(quantity)) {
      return "Not recorded";
    }
  
    return quantity.toLocaleString("en-LK");
  }
  
  export function formatPurchaseDateTime(value) {
    if (!value) {
      return "Not recorded";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "Not recorded";
    }
  
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }
  
  export function purchaseSourceLabel(source) {
    switch (source) {
      case "WHOLESALE":
        return "Online Wholesale";
  
      case "SALES_MANAGER":
        return "Sales Manager";
  
      case "ALL":
        return "All Sources";
  
      default:
        return purchaseValue(source);
    }
  }
  
  export function purchaseStatusLabel(status) {
    if (!status) {
      return "Not recorded";
    }
  
    return String(status)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) =>
        letter.toUpperCase()
      );
  }
  
  export function purchaseSourceClass(source) {
    if (source === "WHOLESALE") {
      return "bg-blue-50 text-blue-700 border-blue-200";
    }
  
    if (source === "SALES_MANAGER") {
      return "bg-violet-50 text-violet-700 border-violet-200";
    }
  
    return "bg-slate-100 text-slate-600 border-slate-200";
  }
  
  export function purchaseStatusClass(status) {
    const normalized = String(
      status ?? ""
    ).toUpperCase();
  
    if (
      [
        "PAID",
        "DELIVERED",
        "COMPLETED",
        "CONFIRMED",
        "COMPLETE",
      ].includes(normalized)
    ) {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
  
    if (
      [
        "PENDING",
        "PARTIAL",
        "PLACED",
        "PROCESSING",
        "ASSIGNED",
        "IN_TRANSIT",
        "OUT_FOR_DELIVERY",
        "UNPAID",
      ].includes(normalized)
    ) {
      return "bg-amber-50 text-amber-700 border-amber-200";
    }
  
    if (
      [
        "CANCELLED",
        "REJECTED",
        "FAILED",
        "INCONSISTENT",
      ].includes(normalized)
    ) {
      return "bg-red-50 text-red-700 border-red-200";
    }
  
    return "bg-slate-100 text-slate-600 border-slate-200";
  }