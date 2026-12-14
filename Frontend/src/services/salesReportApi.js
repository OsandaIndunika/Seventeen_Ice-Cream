const BASE_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  // ==========================================
  // CONFIGURATION
  // ==========================================
  
  const REPORT_BASE = "/api/sales/reports";
  
  const BUSINESS_TIME_ZONE = "Asia/Colombo";
  
  const MAX_REPORT_DAYS = 366;
  
  // ==========================================
  // GET AUTHENTICATED JWT TOKEN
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
  // COMMON AUTHENTICATED GET REQUEST
  //
  // Reports are read-only.
  //
  // Preserve HTTP status information and
  // intentional AbortController cancellation.
  // ==========================================
  
  async function request(path, { signal } = {}) {
    const token = getToken();
  
    if (!token) {
      const error = new Error(
        "Please sign in again."
      );
  
      error.status = 401;
  
      throw error;
    }
  
    let response;
  
    try {
      response = await fetch(
        `${BASE_URL}${path}`,
        {
          method: "GET",
  
          cache: "no-store",
  
          signal,
  
          headers: {
            Accept: "application/json",
  
            Authorization: `Bearer ${token}`,
          },
        }
      );
    } catch (error) {
      if (error?.name === "AbortError") {
        throw error;
      }
  
      throw new Error(
        "Cannot connect to the sales reporting API."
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
          typeof result === "string" && result
            ? result
            : `Sales report request failed (${response.status}).`
        )
      );
  
      error.status = response.status;
  
      error.response = {
        status: response.status,
        data: result,
      };
  
      throw error;
    }
  
    if (
      result === null ||
      typeof result !== "object"
    ) {
      throw new Error(
        "Invalid sales report response from Spring Boot."
      );
    }
  
    return result;
  }
  
  // ==========================================
  // SRI LANKA BUSINESS DATE
  // ==========================================
  
  export function getSriLankaToday() {
    const parts = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: BUSINESS_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const part = (type) =>
      parts.find(
        (item) => item.type === type
      )?.value;
  
    return (
      `${part("year")}-` +
      `${part("month")}-` +
      `${part("day")}`
    );
  }
  
  // ==========================================
  // DATE VALIDATION
  // ==========================================
  
  function validDate(value, label) {
    const date = String(
      value ?? ""
    ).trim();
  
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
      throw new Error(
        `${label} must use YYYY-MM-DD format.`
      );
    }
  
    const parsed = new Date(
      `${date}T00:00:00.000Z`
    );
  
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new Error(
        `Invalid ${label.toLowerCase()}.`
      );
    }
  
    return date;
  }
  
  // ==========================================
  // VALIDATE OPTIONAL VEHICLE ID
  //
  // Empty / ALL means all vehicles authorized
  // for the authenticated Sales Manager.
  //
  // Backend independently enforces access.
  // ==========================================
  
  function optionalVehicleId(value) {
    if (
      value == null ||
      String(value).trim() === "" ||
      String(value).toUpperCase() === "ALL"
    ) {
      return null;
    }
  
    const id = Number(value);
  
    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw new Error(
        "Invalid reporting vehicle."
      );
    }
  
    return id;
  }
  
  // ==========================================
  // NORMALIZE REPORT FILTERS
  //
  // Default: current Sri Lanka business date.
  //
  // Both date boundaries are inclusive.
  // No manager ID or email is accepted.
  // ==========================================
  
  export function normalizeReportFilters(
    filters = {}
  ) {
    const today = getSriLankaToday();
  
    const fromDate = validDate(
      filters.fromDate ||
      filters.date ||
      today,
      "Start date"
    );
  
    const toDate = validDate(
      filters.toDate ||
      filters.date ||
      fromDate,
      "End date"
    );
  
    if (fromDate > toDate) {
      throw new Error(
        "Start date cannot be after end date."
      );
    }
  
    if (
      fromDate > today ||
      toDate > today
    ) {
      throw new Error(
        "Report dates cannot be in the future."
      );
    }
  
    const start = Date.parse(
      `${fromDate}T00:00:00Z`
    );
  
    const end = Date.parse(
      `${toDate}T00:00:00Z`
    );
  
    const days =
      Math.round(
        (end - start) / 86400000
      ) + 1;
  
    if (days > MAX_REPORT_DAYS) {
      throw new Error(
        `Select a report period of at most ${MAX_REPORT_DAYS} days.`
      );
    }
  
    return {
      fromDate,
      toDate,
  
      vehicleId: optionalVehicleId(
        filters.vehicleId
      ),
    };
  }
  
  // ==========================================
  // BUILD REPORT QUERY PARAMETERS
  // ==========================================
  
  function buildQuery(filters = {}) {
    const normalized =
      normalizeReportFilters(filters);
  
    const query = new URLSearchParams();
  
    query.set(
      "fromDate",
      normalized.fromDate
    );
  
    query.set(
      "toDate",
      normalized.toDate
    );
  
    if (normalized.vehicleId !== null) {
      query.set(
        "vehicleId",
        String(normalized.vehicleId)
      );
    }
  
    return query;
  }
  
  // ==========================================
  // REPORT DATE PRESETS
  // ==========================================
  
  function shiftDate(date, days) {
    const value = new Date(
      `${date}T00:00:00Z`
    );
  
    value.setUTCDate(
      value.getUTCDate() + days
    );
  
    return value
      .toISOString()
      .slice(0, 10);
  }
  
  export function getReportDateRange(
    preset = "TODAY"
  ) {
    const today = getSriLankaToday();
  
    const normalized = String(preset)
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_");
  
    switch (normalized) {
  
      case "TODAY":
        return {
          fromDate: today,
          toDate: today,
        };
  
      case "YESTERDAY": {
        const yesterday =
          shiftDate(today, -1);
  
        return {
          fromDate: yesterday,
          toDate: yesterday,
        };
      }
  
      case "LAST_7_DAYS":
      case "WEEK":
        return {
          fromDate: shiftDate(today, -6),
          toDate: today,
        };
  
      case "LAST_30_DAYS":
        return {
          fromDate: shiftDate(today, -29),
          toDate: today,
        };
  
      case "THIS_MONTH":
      case "MONTH":
        return {
          fromDate:
            `${today.slice(0, 7)}-01`,
  
          toDate: today,
        };
  
      case "LAST_MONTH": {
        const firstThisMonth =
          `${today.slice(0, 7)}-01`;
  
        const lastPreviousMonth =
          shiftDate(firstThisMonth, -1);
  
        return {
          fromDate:
            `${lastPreviousMonth.slice(0, 7)}-01`,
  
          toDate: lastPreviousMonth,
        };
      }
  
      case "THIS_YEAR":
        return {
          fromDate:
            `${today.slice(0, 4)}-01-01`,
  
          toDate: today,
        };
  
      default:
        throw new Error(
          "Invalid sales report date preset."
        );
    }
  }
  
  // ==========================================
  // VALIDATE RESPONSE TYPES
  // ==========================================
  
  function requireObject(result, label) {
    if (
      !result ||
      typeof result !== "object" ||
      Array.isArray(result)
    ) {
      throw new Error(
        `Invalid ${label} response from Spring Boot.`
      );
    }
  
    return result;
  }
  
  function requireArray(result, label) {
    if (!Array.isArray(result)) {
      throw new Error(
        `Invalid ${label} response from Spring Boot.`
      );
    }
  
    return result;
  }
  
  // ==========================================
  // COMMON REPORT SECTION REQUEST
  // ==========================================
  
  function reportRequest(
    endpoint,
    filters = {},
    options = {}
  ) {
    const query = buildQuery(filters);
  
    return request(
      `${REPORT_BASE}${endpoint}?${query.toString()}`,
      {
        signal:
          options.signal ??
          filters.signal,
      }
    );
  }
  
  // ==========================================
  // COMPLETE SALES REPORT API
  // ==========================================
  
  export const salesReportApi = {
  
    // ========================================
    // COMPLETE DAILY / HISTORICAL DASHBOARD
    //
    // GET /api/sales/reports/dashboard
    //
    // Returns summary, payments, credit,
    // wholesale, products, charts, vehicles
    // and recent invoice information.
    // ========================================
  
    async getDashboard(
      filters = {},
      options = {}
    ) {
      const result = await reportRequest(
        "/dashboard",
        filters,
        options
      );
  
      return requireObject(
        result,
        "sales dashboard"
      );
    },
  
    // ========================================
    // SALES SUMMARY
    // ========================================
  
    async getSummary(
      filters = {},
      options = {}
    ) {
      return requireObject(
        await reportRequest(
          "/summary",
          filters,
          options
        ),
        "sales summary"
      );
    },
  
    // ========================================
    // DAILY SALES PERFORMANCE
    // ========================================
  
    async getDailySales(
      filters = {},
      options = {}
    ) {
      return requireArray(
        await reportRequest(
          "/daily-sales",
          filters,
          options
        ),
        "daily sales"
      );
    },
  
    // ========================================
    // HOURLY SALES PERFORMANCE
    // ========================================
  
    async getHourlySales(
      filters = {},
      options = {}
    ) {
      return requireArray(
        await reportRequest(
          "/hourly-sales",
          filters,
          options
        ),
        "hourly sales"
      );
    },
  
    // ========================================
    // PAYMENT BREAKDOWN
    //
    // Includes confirmed financial records.
    // No payment is approved by this request.
    // ========================================
  
    getPaymentBreakdown(
      filters = {},
      options = {}
    ) {
      return reportRequest(
        "/payment-breakdown",
        filters,
        options
      );
    },
  
    // ========================================
    // PRODUCT-WISE SALES
    // ========================================
  
    async getProductSales(
      filters = {},
      options = {}
    ) {
      return requireArray(
        await reportRequest(
          "/products",
          filters,
          options
        ),
        "product sales"
      );
    },
  
    // ========================================
    // WHOLESALE DELIVERY SUMMARY
    // ========================================
  
    async getWholesaleSummary(
      filters = {},
      options = {}
    ) {
      return requireObject(
        await reportRequest(
          "/wholesale-summary",
          filters,
          options
        ),
        "wholesale summary"
      );
    },
  
    // ========================================
    // VEHICLE-WISE SALES PERFORMANCE
    // ========================================
  
    async getVehicleSales(
      filters = {},
      options = {}
    ) {
      return requireArray(
        await reportRequest(
          "/vehicles",
          filters,
          options
        ),
        "vehicle sales"
      );
    },
  
    // ========================================
    // AUTHORIZED HISTORICAL VEHICLE OPTIONS
    //
    // Does not require an active session.
    //
    // The backend determines which vehicles
    // belong to the manager's report history.
    // ========================================
  
    async getVehicleOptions(
      { signal } = {}
    ) {
      const result = await request(
        `${REPORT_BASE}/vehicle-options`,
        { signal }
      );
  
      return requireArray(
        result,
        "report vehicle options"
      );
    },
  
    // ========================================
    // RECENT DIRECT SALES INVOICES
    // ========================================
  
    async getRecentInvoices(
      filters = {},
      options = {}
    ) {
      const query = buildQuery(filters);
  
      const limit = Number(
        filters.recentLimit ??
        filters.limit ??
        20
      );
  
      if (
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
      ) {
        throw new Error(
          "Recent invoice limit must be between 1 and 100."
        );
      }
  
      query.set(
        "limit",
        String(limit)
      );
  
      const result = await request(
        `${REPORT_BASE}/recent-invoices?${query.toString()}`,
        {
          signal:
            options.signal ??
            filters.signal,
        }
      );
  
      return requireArray(
        result,
        "recent invoices"
      );
    },
  
    // ========================================
    // COMPATIBILITY ALIASES
    //
    // Allows the reporting components to use
    // descriptive method names.
    // ========================================
  
    getReport(filters, options) {
      return salesReportApi.getDashboard(
        filters,
        options
      );
    },
  
    getDailyReport(filters, options) {
      return salesReportApi.getDashboard(
        filters,
        options
      );
    },
  
    getSalesReport(filters, options) {
      return salesReportApi.getDashboard(
        filters,
        options
      );
    },
  
    getProducts(filters, options) {
      return salesReportApi.getProductSales(
        filters,
        options
      );
    },
  
    getVehicles(filters, options) {
      return salesReportApi.getVehicleSales(
        filters,
        options
      );
    },
  };
  
  // ==========================================
  // DEFAULT EXPORT
  // ==========================================
  
  export default salesReportApi;