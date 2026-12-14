import {
    validateDashboard,
  } from "../utils/salesMonitoringUtils";
  
  // =====================================================
  // API CONFIGURATION
  // =====================================================
  
  const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const API_URL =
    `${API_BASE}/api/admin/sales-monitoring`;
  
  export const SALES_MONITORING_REFRESH_INTERVAL =
    3000;
  
  export const SALES_MONITORING_REQUEST_TIMEOUT =
    15000;
  
  export const DEFAULT_RECENT_LIMIT = 25;
  
  export const MAX_RECENT_LIMIT = 100;
  
  // =====================================================
  // CUSTOM API ERROR
  // =====================================================
  
  export class SalesMonitoringApiError extends Error {
    constructor(
      message,
      status = null,
      details = null
    ) {
      super(message);
  
      this.name = "SalesMonitoringApiError";
  
      this.status = status;
  
      this.details = details;
    }
  }
  
  // =====================================================
  // READ EXISTING JWT AUTHENTICATION TOKEN
  //
  // Existing storage key:
  // seventeen_auth
  //
  // Both localStorage and sessionStorage supported.
  // =====================================================
  
  export function getAdminToken() {
    const storageOptions = [
      localStorage,
      sessionStorage,
    ];
  
    for (const storage of storageOptions) {
      try {
        const raw =
          storage.getItem("seventeen_auth");
  
        if (!raw) {
          continue;
        }
  
        let auth;
  
        try {
          auth = JSON.parse(raw);
        } catch {
          auth = raw;
        }
  
        const token =
          typeof auth === "string"
            ? auth
            : auth?.token ||
              auth?.accessToken ||
              auth?.jwt ||
              auth?.access_token ||
              auth?.data?.token ||
              auth?.data?.accessToken ||
              auth?.data?.jwt ||
              auth?.user?.token ||
              auth?.user?.accessToken;
  
        if (typeof token !== "string") {
          continue;
        }
  
        const normalizedToken = token
          .replace(/^Bearer\s+/i, "")
          .trim();
  
        if (normalizedToken) {
          return normalizedToken;
        }
      } catch {
        // Continue checking the other storage.
      }
    }
  
    return null;
  }
  
  // =====================================================
  // BUILD URL QUERY PARAMETERS
  //
  // Undefined, null and empty values are omitted.
  // Backend default parameters remain supported.
  // =====================================================
  
  function buildQueryString(parameters = {}) {
    const query = new URLSearchParams();
  
    for (
      const [key, value]
      of Object.entries(parameters)
    ) {
      if (
        value === undefined ||
        value === null ||
        value === ""
      ) {
        continue;
      }
  
      query.set(
        key,
        String(value)
      );
    }
  
    const result = query.toString();
  
    return result
      ? `?${result}`
      : "";
  }
  
  // =====================================================
  // NORMALIZE SERVER ERROR MESSAGES
  // =====================================================
  
  function getServerErrorMessage(
    body,
    status
  ) {
    switch (status) {
      case 401:
        return (
          "Your login session has expired. " +
          "Please sign in again."
        );
  
      case 403:
        return (
          "Administrator permission is required " +
          "to access sales monitoring."
        );
  
      case 404:
        return (
          "Sales monitoring endpoint was not found. " +
          "Verify that the backend is running with " +
          "the updated controller."
        );
  
      case 429:
        return (
          "Too many sales monitoring requests. " +
          "Please try again shortly."
        );
  
      default:
        break;
    }
  
    const serverMessage = [
      body?.message,
      body?.detail,
      body?.error,
    ].find(
      (value) =>
        typeof value === "string" &&
        value.trim()
    );
  
    if (status >= 500) {
      return (
        "The server could not retrieve sales monitoring " +
        "information. Check the Spring Boot backend logs."
      );
    }
  
    return (
      serverMessage ||
      `Sales monitoring request failed (${status}).`
    );
  }
  
  // =====================================================
  // VALIDATE JSON ARRAY RESPONSE
  // =====================================================
  
  function requireArray(
    response,
    description
  ) {
    if (!Array.isArray(response)) {
      throw new SalesMonitoringApiError(
        `Invalid ${description} response received from the server.`
      );
    }
  
    return response;
  }
  
  // =====================================================
  // VALIDATE JSON OBJECT RESPONSE
  // =====================================================
  
  function requireObject(
    response,
    description
  ) {
    if (
      !response ||
      typeof response !== "object" ||
      Array.isArray(response)
    ) {
      throw new SalesMonitoringApiError(
        `Invalid ${description} response received from the server.`
      );
    }
  
    return response;
  }
  
  // =====================================================
  // COMMON AUTHENTICATED GET REQUEST
  //
  // Features:
  //
  // 1. Existing JWT authentication.
  // 2. Read-only GET requests.
  // 3. No browser caching.
  // 4. Request timeout.
  // 5. External request cancellation.
  // 6. JSON validation.
  // 7. Clear API error messages.
  //
  // No sales, cash or stock records are modified.
  // =====================================================
  
  async function getRequest(
    path,
    parameters = {},
    options = {}
  ) {
    const {
      signal: externalSignal,
  
      timeout = SALES_MONITORING_REQUEST_TIMEOUT,
    } = options;
  
    const token = getAdminToken();
  
    if (!token) {
      throw new SalesMonitoringApiError(
        "Authentication required. Please sign in again.",
        401
      );
    }
  
    const controller =
      new AbortController();
  
    let timedOut = false;
  
    function handleExternalAbort() {
      controller.abort();
    }
  
    if (externalSignal?.aborted) {
      controller.abort();
    } else if (externalSignal) {
      externalSignal.addEventListener(
        "abort",
        handleExternalAbort,
        { once: true }
      );
    }
  
    const timeoutId = window.setTimeout(
      () => {
        timedOut = true;
  
        controller.abort();
      },
  
      timeout
    );
  
    try {
      const query =
        buildQueryString(parameters);
  
      const response = await fetch(
        `${API_URL}${path}${query}`,
        {
          method: "GET",
  
          headers: {
            Authorization: `Bearer ${token}`,
  
            Accept: "application/json",
          },
  
          cache: "no-store",
  
          signal: controller.signal,
        }
      );
  
      const responseText =
        await response.text();
  
      let body = null;
  
      if (responseText) {
        try {
          body = JSON.parse(responseText);
        } catch {
          if (response.ok) {
            throw new SalesMonitoringApiError(
              "The server returned an invalid JSON response.",
              response.status
            );
          }
        }
      }
  
      if (!response.ok) {
        throw new SalesMonitoringApiError(
          getServerErrorMessage(
            body,
            response.status
          ),
  
          response.status,
  
          body
        );
      }
  
      if (body === null) {
        throw new SalesMonitoringApiError(
          "The server returned an empty response.",
          response.status
        );
      }
  
      return body;
    } catch (error) {
      // =============================================
      // REQUEST TIMEOUT
      // =============================================
  
      if (timedOut) {
        throw new SalesMonitoringApiError(
          "Sales monitoring request timed out."
        );
      }
  
      // =============================================
      // REQUEST CANCELLED BY COMPONENT
      // =============================================
  
      if (
        externalSignal?.aborted ||
        error?.name === "AbortError"
      ) {
        throw new DOMException(
          "Sales monitoring request cancelled.",
          "AbortError"
        );
      }
  
      // =============================================
      // EXISTING API ERROR
      // =============================================
  
      if (
        error instanceof SalesMonitoringApiError
      ) {
        throw error;
      }
  
      // =============================================
      // NETWORK ERROR
      // =============================================
  
      if (error instanceof TypeError) {
        throw new SalesMonitoringApiError(
          "Unable to connect to the sales monitoring server. " +
          "Check the backend connection."
        );
      }
  
      throw new SalesMonitoringApiError(
        error?.message ||
        "Unable to retrieve sales monitoring information."
      );
    } finally {
      window.clearTimeout(timeoutId);
  
      externalSignal?.removeEventListener(
        "abort",
        handleExternalAbort
      );
    }
  }
  
  // =====================================================
  // 1. GET COMPLETE SALES DASHBOARD
  //
  // GET /api/admin/sales-monitoring/dashboard
  //
  // Optional parameters:
  // date
  // fromDate
  // toDate
  // recentLimit
  //
  // Main endpoint used by three-second polling.
  // =====================================================
  
  export async function getAdminSalesDashboard(
    {
      date,
  
      businessDate,
  
      fromDate,
  
      toDate,
  
      recentLimit = DEFAULT_RECENT_LIMIT,
    } = {},
  
    options = {}
  ) {
    const response = await getRequest(
      "/dashboard",
  
      {
        date: date ?? businessDate,
  
        fromDate,
  
        toDate,
  
        recentLimit,
      },
  
      options
    );
  
    return validateDashboard(response);
  }
  
  // =====================================================
  // 2. GET SELECTED DAY SALES SUMMARY
  //
  // GET /api/admin/sales-monitoring/summary
  // =====================================================
  
  export async function getAdminSalesSummary(
    date,
  
    options = {}
  ) {
    const response = await getRequest(
      "/summary",
  
      { date },
  
      options
    );
  
    return requireObject(
      response,
  
      "sales summary"
    );
  }
  
  // =====================================================
  // 3. GET DAILY SALES AND CASH COLLECTIONS
  //
  // GET /api/admin/sales-monitoring/daily-sales
  //
  // Includes:
  // - Outlet sales.
  // - Vehicle sales.
  // - Total recorded sales.
  // - Outlet cash collections.
  // - Vehicle cash collections.
  // - Total confirmed cash collections.
  // - Transaction counts.
  // =====================================================
  
  export async function getDailySales(
    fromDate,
  
    toDate,
  
    options = {}
  ) {
    const response = await getRequest(
      "/daily-sales",
  
      {
        fromDate,
  
        toDate,
      },
  
      options
    );
  
    return requireArray(
      response,
  
      "daily sales"
    );
  }
  
  // =====================================================
  // 4. GET HOURLY CASH COLLECTIONS
  //
  // GET /api/admin/sales-monitoring/hourly-cash
  //
  // Backend returns all 24 hours.
  // =====================================================
  
  export async function getHourlyCashCollections(
    date,
  
    options = {}
  ) {
    const response = await getRequest(
      "/hourly-cash",
  
      { date },
  
      options
    );
  
    return requireArray(
      response,
  
      "hourly cash collections"
    );
  }
  
  // =====================================================
  // 5. GET INDIVIDUAL OUTLET SALES
  //
  // GET /api/admin/sales-monitoring/outlets
  // =====================================================
  
  export async function getOutletSalesSummary(
    date,
  
    options = {}
  ) {
    const response = await getRequest(
      "/outlets",
  
      { date },
  
      options
    );
  
    return requireArray(
      response,
  
      "outlet sales summary"
    );
  }
  
  // =====================================================
  // 6. GET INDIVIDUAL VEHICLE SALES
  //
  // GET /api/admin/sales-monitoring/vehicles
  //
  // Vehicle recorded sales include:
  //
  // Direct vehicle bills
  // +
  // Completed wholesale orders.
  //
  // No frontend inventory calculations are used.
  // =====================================================
  
  export async function getVehicleSalesSummary(
    date,
  
    options = {}
  ) {
    const response = await getRequest(
      "/vehicles",
  
      { date },
  
      options
    );
  
    return requireArray(
      response,
  
      "vehicle sales summary"
    );
  }
  
  // =====================================================
  // 7. GET RECENT CONFIRMED CASH COLLECTIONS
  //
  // GET /api/admin/sales-monitoring/cash-collections
  //
  // Cash sources:
  //
  // OUTLET / OUTLET_SALE
  // VEHICLE / DIRECT_BILL
  // VEHICLE / WHOLESALE_ORDER
  // =====================================================
  
  export async function getRecentCashCollections(
    date,
  
    limit = DEFAULT_RECENT_LIMIT,
  
    options = {}
  ) {
    const response = await getRequest(
      "/cash-collections",
  
      {
        date,
  
        limit,
      },
  
      options
    );
  
    return requireArray(
      response,
  
      "recent cash collections"
    );
  }
  
  // =====================================================
  // COMPATIBILITY EXPORTS
  // =====================================================
  
  export const getSalesDashboard =
    getAdminSalesDashboard;
  
  export const getSalesSummary =
    getAdminSalesSummary;
  
  export const getDailySalesReport =
    getDailySales;
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  const adminSalesMonitoringApi = {
    getAdminSalesDashboard,
  
    getAdminSalesSummary,
  
    getSalesDashboard,
  
    getSalesSummary,
  
    getDailySales,
  
    getDailySalesReport,
  
    getHourlyCashCollections,
  
    getOutletSalesSummary,
  
    getVehicleSalesSummary,
  
    getRecentCashCollections,
  };
  
  export default adminSalesMonitoringApi;