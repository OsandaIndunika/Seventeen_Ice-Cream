
// =====================================================
// API CONFIGURATION
// =====================================================

const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const REPORT_BASE =
    `${API_BASE}/api/outlet/pos/reports`;
  
  export const OUTLET_REPORT_TIME_ZONE =
    "Asia/Colombo";
  
  // =====================================================
  // REPORT CONSTANTS
  // =====================================================
  
  export const OUTLET_REPORT_SORT_BY =
    Object.freeze({
      QUANTITY: "QUANTITY",
      REVENUE: "REVENUE",
    });
  
  export const OUTLET_REPORT_CATEGORY =
    Object.freeze({
      ALL: "ALL",
      PACKAGED: "PACKAGED",
      SERVING: "SERVING",
    });
  
  export const DEFAULT_PRODUCT_LIMIT = 10;
  
  export const MAX_PRODUCT_LIMIT = 100;
  
  // =====================================================
  // AUTHENTICATION
  // =====================================================
  
  function getToken() {
    const raw =
      localStorage.getItem(
        "seventeen_auth"
      ) ||
      sessionStorage.getItem(
        "seventeen_auth"
      );
  
    if (!raw) {
      return null;
    }
  
    try {
      const auth =
        JSON.parse(raw);
  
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
      return (
        /^Bearer\s+/i.test(raw) ||
        raw.startsWith("eyJ")
      )
        ? raw
        : null;
    }
  }
  
  // =====================================================
  // ERROR HANDLING
  // =====================================================
  
  function createApiError(
    message,
    status = null,
    data = null
  ) {
    const error =
      new Error(message);
  
    error.status = status;
  
    error.data = data;
  
    return error;
  }
  
  function getErrorMessage(
    data,
    status
  ) {
    switch (status) {
      case 401:
        return (
          "Your session has expired. " +
          "Please log in again."
        );
  
      case 403:
        return (
          "You are not authorized to access " +
          "outlet sales reports."
        );
  
      default:
        break;
    }
  
    if (
      typeof data === "string" &&
      data.trim()
    ) {
      return data;
    }
  
    return (
      data?.message ||
      data?.detail ||
      data?.error ||
      `Sales report request failed (${status}).`
    );
  }
  
  // =====================================================
  // COMMON GET REQUEST
  // =====================================================
  
  async function reportRequest(
    path,
    params = null,
    {
      signal,
    } = {}
  ) {
    const token =
      getToken();
  
    if (
      typeof token !== "string" ||
      !token.trim()
    ) {
      throw createApiError(
        "Please log in to access outlet sales reports.",
        401
      );
    }
  
    const cleanToken =
      token
        .replace(/^Bearer\s+/i, "")
        .trim();
  
    if (!cleanToken) {
      throw createApiError(
        "Invalid authentication token.",
        401
      );
    }
  
    const query =
      params?.toString();
  
    const url =
      `${REPORT_BASE}${path}` +
      (
        query
          ? `?${query}`
          : ""
      );
  
    let response;
  
    try {
      response = await fetch(
        url,
        {
          method: "GET",
  
          headers: {
            Accept:
              "application/json",
  
            Authorization:
              `Bearer ${cleanToken}`,
          },
  
          signal,
  
          cache:
            "no-store",
        }
      );
    } catch (error) {
      if (
        signal?.aborted ||
        error?.name === "AbortError"
      ) {
        throw error;
      }
  
      throw createApiError(
        "Unable to connect to the outlet reporting server. Please check your connection and try again."
      );
    }
  
    const raw =
      await response.text();
  
    let data = null;
  
    if (raw) {
      try {
        data =
          JSON.parse(raw);
      } catch {
        data = raw;
      }
    }
  
    if (!response.ok) {
      throw createApiError(
        getErrorMessage(
          data,
          response.status
        ),
        response.status,
        data
      );
    }
  
    if (
      data === null ||
      typeof data !== "object"
    ) {
      throw createApiError(
        "Invalid sales report response received from server.",
        response.status
      );
    }
  
    return data;
  }
  
  // =====================================================
  // DATE HELPERS
  //
  // Use Asia/Colombo instead of the browser's
  // current timezone or UTC date.
  // =====================================================
  
  export function getColomboToday(
    now = new Date()
  ) {
    const parts =
      new Intl.DateTimeFormat(
        "en-GB",
        {
          timeZone:
            OUTLET_REPORT_TIME_ZONE,
  
          year:
            "numeric",
  
          month:
            "2-digit",
  
          day:
            "2-digit",
        }
      ).formatToParts(now);
  
    const year =
      parts.find(
        (part) =>
          part.type === "year"
      )?.value;
  
    const month =
      parts.find(
        (part) =>
          part.type === "month"
      )?.value;
  
    const day =
      parts.find(
        (part) =>
          part.type === "day"
      )?.value;
  
    return `${year}-${month}-${day}`;
  }
  
  export function validateReportDate(
    value,
    label = "Date"
  ) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw new Error(
        `${label} must use YYYY-MM-DD.`
      );
    }
  
    const date =
      new Date(
        `${value}T00:00:00Z`
      );
  
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new Error(
        `${label} is invalid.`
      );
    }
  
    return value;
  }
  
  // =====================================================
  // SHIFT DATE BY NUMBER OF CALENDAR DAYS
  //
  // UTC is used only for calendar arithmetic.
  // The starting date is a Sri Lankan business date.
  // =====================================================
  
  export function shiftReportDate(
    dateValue,
    days
  ) {
    validateReportDate(
      dateValue
    );
  
    if (!Number.isInteger(days)) {
      throw new Error(
        "Invalid number of calendar days."
      );
    }
  
    const date =
      new Date(
        `${dateValue}T00:00:00Z`
      );
  
    date.setUTCDate(
      date.getUTCDate() + days
    );
  
    return date
      .toISOString()
      .slice(0, 10);
  }
  
  // =====================================================
  // REPORT DATE RANGE VALIDATION
  // =====================================================
  
  export function validateOutletReportDateRange(
    fromDate,
    toDate
  ) {
    const from =
      validateReportDate(
        fromDate,
        "From date"
      );
  
    const to =
      validateReportDate(
        toDate,
        "To date"
      );
  
    if (from > to) {
      throw new Error(
        "From date cannot be after the to date."
      );
    }
  
    const today =
      getColomboToday();
  
    if (to > today) {
      throw new Error(
        "Sales reports cannot include future dates."
      );
    }
  
    return {
      fromDate: from,
      toDate: to,
    };
  }
  
  // =====================================================
  // SORT VALIDATION
  // =====================================================
  
  export function normalizeReportSortBy(
    value =
      OUTLET_REPORT_SORT_BY.QUANTITY
  ) {
    const sortBy =
      String(value)
        .trim()
        .toUpperCase();
  
    if (
      !Object.values(
        OUTLET_REPORT_SORT_BY
      ).includes(sortBy)
    ) {
      throw new Error(
        "Invalid best-selling product sort option."
      );
    }
  
    return sortBy;
  }
  
  // =====================================================
  // CATEGORY VALIDATION
  // =====================================================
  
  export function normalizeReportCategory(
    value =
      OUTLET_REPORT_CATEGORY.ALL
  ) {
    const category =
      String(value)
        .trim()
        .toUpperCase();
  
    if (
      !Object.values(
        OUTLET_REPORT_CATEGORY
      ).includes(category)
    ) {
      throw new Error(
        "Invalid product category."
      );
    }
  
    return category;
  }
  
  // =====================================================
  // PRODUCT LIMIT VALIDATION
  // =====================================================
  
  export function normalizeReportLimit(
    value =
      DEFAULT_PRODUCT_LIMIT
  ) {
    if (
      value === null ||
      value === "" ||
      typeof value === "boolean"
    ) {
      throw new Error(
        "Invalid product limit."
      );
    }
  
    const limit =
      Number(value);
  
    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_PRODUCT_LIMIT
    ) {
      throw new Error(
        `Product limit must be between 1 and ${MAX_PRODUCT_LIMIT}.`
      );
    }
  
    return limit;
  }
  
  // =====================================================
  // CREATE COMMON DATE PARAMETERS
  // =====================================================
  
  function createDateParams({
    fromDate,
    toDate,
  }) {
    const range =
      validateOutletReportDateRange(
        fromDate,
        toDate
      );
  
    const params =
      new URLSearchParams();
  
    params.set(
      "fromDate",
      range.fromDate
    );
  
    params.set(
      "toDate",
      range.toDate
    );
  
    return params;
  }
  
  // =====================================================
  // DEFAULT DATE RANGE
  //
  // First day of current month until today.
  // =====================================================
  
  export function getDefaultOutletReportRange() {
    const today =
      getColomboToday();
  
    return {
      fromDate:
        `${today.slice(0, 7)}-01`,
  
      toDate:
        today,
    };
  }
  
  // =====================================================
  // GET COMPLETE SALES REPORT DASHBOARD
  //
  // GET /api/outlet/pos/reports/dashboard
  //
  // Parameters:
  // fromDate
  // toDate
  // sortBy
  // productLimit
  // =====================================================
  
  export async function getOutletSalesDashboard(
    {
      fromDate,
      toDate,
  
      sortBy =
        OUTLET_REPORT_SORT_BY.QUANTITY,
  
      productLimit =
        DEFAULT_PRODUCT_LIMIT,
    } = getDefaultOutletReportRange(),
  
    {
      signal,
    } = {}
  ) {
    const params =
      createDateParams({
        fromDate,
        toDate,
      });
  
    params.set(
      "sortBy",
      normalizeReportSortBy(
        sortBy
      )
    );
  
    params.set(
      "productLimit",
      String(
        normalizeReportLimit(
          productLimit
        )
      )
    );
  
    return reportRequest(
      "/dashboard",
      params,
      {
        signal,
      }
    );
  }
  
  // =====================================================
  // GET SALES SUMMARY
  //
  // GET /api/outlet/pos/reports/summary
  // =====================================================
  
  export async function getOutletSalesSummary(
    {
      fromDate,
      toDate,
    } = getDefaultOutletReportRange(),
  
    {
      signal,
    } = {}
  ) {
    const params =
      createDateParams({
        fromDate,
        toDate,
      });
  
    return reportRequest(
      "/summary",
      params,
      {
        signal,
      }
    );
  }
  
  // =====================================================
  // GET DAILY SALES
  //
  // GET /api/outlet/pos/reports/daily-sales
  // =====================================================
  
  export async function getOutletDailySales(
    {
      fromDate,
      toDate,
    } = getDefaultOutletReportRange(),
  
    {
      signal,
    } = {}
  ) {
    const params =
      createDateParams({
        fromDate,
        toDate,
      });
  
    return reportRequest(
      "/daily-sales",
      params,
      {
        signal,
      }
    );
  }
  
  // =====================================================
  // GET BEST-SELLING PRODUCTS
  //
  // GET /api/outlet/pos/reports/best-selling-products
  //
  // category:
  // ALL / PACKAGED / SERVING
  //
  // sortBy:
  // QUANTITY / REVENUE
  // =====================================================
  
  export async function getOutletBestSellingProducts(
    {
      fromDate,
      toDate,
  
      category =
        OUTLET_REPORT_CATEGORY.ALL,
  
      sortBy =
        OUTLET_REPORT_SORT_BY.QUANTITY,
  
      limit =
        DEFAULT_PRODUCT_LIMIT,
    } = getDefaultOutletReportRange(),
  
    {
      signal,
    } = {}
  ) {
    const params =
      createDateParams({
        fromDate,
        toDate,
      });
  
    params.set(
      "category",
      normalizeReportCategory(
        category
      )
    );
  
    params.set(
      "sortBy",
      normalizeReportSortBy(
        sortBy
      )
    );
  
    params.set(
      "limit",
      String(
        normalizeReportLimit(
          limit
        )
      )
    );
  
    return reportRequest(
      "/best-selling-products",
      params,
      {
        signal,
      }
    );
  }
  
  // =====================================================
  // GET ASSIGNED OUTLET INFORMATION
  //
  // GET /api/outlet/pos/reports/outlet
  //
  // The backend resolves the outlet using the
  // authenticated manager's identity.
  // =====================================================
  
  export async function getOutletReportOutlet(
    {
      signal,
    } = {}
  ) {
    return reportRequest(
      "/outlet",
      null,
      {
        signal,
      }
    );
  }
  
  // =====================================================
  // CONVENIENCE FUNCTIONS
  // =====================================================
  
  export function getOutletBestSellingPackagedProducts(
    filters = getDefaultOutletReportRange(),
    options = {}
  ) {
    return getOutletBestSellingProducts(
      {
        ...filters,
  
        category:
          OUTLET_REPORT_CATEGORY.PACKAGED,
      },
      options
    );
  }
  
  export function getOutletBestSellingServingProducts(
    filters = getDefaultOutletReportRange(),
    options = {}
  ) {
    return getOutletBestSellingProducts(
      {
        ...filters,
  
        category:
          OUTLET_REPORT_CATEGORY.SERVING,
      },
      options
    );
  }
  
  // =====================================================
  // COMPATIBILITY EXPORTS
  // =====================================================
  
  export const getOutletSalesReportDashboard =
    getOutletSalesDashboard;
  
  export const getOutletSalesReport =
    getOutletSalesDashboard;
  
  export const getOutletSalesReportSummary =
    getOutletSalesSummary;
  
  export const getOutletSalesReportDailySales =
    getOutletDailySales;
  
  export const getOutletSalesReportProducts =
    getOutletBestSellingProducts;
  
  export const getOutletSalesReportOutlet =
    getOutletReportOutlet;
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  export default {
    getOutletSalesDashboard,
  
    getOutletSalesSummary,
  
    getOutletDailySales,
  
    getOutletBestSellingProducts,
  
    getOutletBestSellingPackagedProducts,
  
    getOutletBestSellingServingProducts,
  
    getOutletReportOutlet,
  };
  