import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  BarChart3,
  CalendarDays,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Wifi,
  WifiOff,
  Clock3,
  Store,
  Truck,
  Banknote,
  Info,
} from "lucide-react";

// =====================================================
// EXISTING SALES MONITORING COMPONENTS
// =====================================================

import SalesSummaryCards from "./SalesSummaryCards";

import DailySalesChart from "./DailySalesChart";

import HourlyCashCollectionChart from
  "./HourlyCashCollectionChart";

import OutletSalesSummaryTable from
  "./OutletSalesSummaryTable";

import VehicleSalesSummaryTable from
  "./VehicleSalesSummaryTable";

import RecentCashCollectionsTable from
  "./RecentCashCollectionsTable";

// =====================================================
// EXISTING ADMIN DAILY CASH SETTLEMENT
//
// Cash settlements remain associated with a single
// business date.
//
// Historical reporting totals do not change
// original settlement records.
// =====================================================

import AdminCashSettlement from
  "./AdminCashSettlement";

// =====================================================
// CONFIGURATION
// =====================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const API_URL =
  `${API_BASE}/api/admin/sales-monitoring`;

const FACTORY_TIME_ZONE = "Asia/Colombo";

const REFRESH_INTERVAL = 3000;

const REQUEST_TIMEOUT = 15000;

const RECENT_LIMIT = 25;

// =====================================================
// NEW: REPORTING MODES
//
// DAILY:
//
// Summary cards display the selected business date.
//
// PERIOD:
//
// Summary cards display the accumulated totals
// between fromDate and toDate.
//
// The original backend API remains unchanged.
// =====================================================

const REPORTING_DAILY = "DAILY";

const REPORTING_PERIOD = "PERIOD";

const QUICK_PERIODS = [7, 30, 90];

const MAX_REPORTING_DAYS = 366;

// =====================================================
// GET EXISTING JWT TOKEN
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

    const token =
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.data?.token ||
      auth?.data?.accessToken ||
      (typeof auth === "string" ? auth : null);

    return typeof token === "string"
      ? token.replace(/^Bearer\s+/i, "").trim()
      : null;

  } catch {
    return null;
  }
}

// =====================================================
// DATE HELPERS
// =====================================================

function getFactoryToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return `${year}-${month}-${day}`;
}

function shiftDate(date, days) {
  const parsed = new Date(
    `${date}T12:00:00.000Z`
  );

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  parsed.setUTCDate(
    parsed.getUTCDate() + days
  );

  return parsed.toISOString().slice(0, 10);
}

// =====================================================
// VALIDATE ISO BUSINESS DATE
// =====================================================

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(
    `${value}T00:00:00.000Z`
  );

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// =====================================================
// COUNT INCLUSIVE REPORTING DAYS
// =====================================================

function getInclusiveDays(
  fromDate,
  toDate
) {
  if (
    !isValidDate(fromDate) ||
    !isValidDate(toDate)
  ) {
    return null;
  }

  const from = Date.parse(
    `${fromDate}T00:00:00Z`
  );

  const to = Date.parse(
    `${toDate}T00:00:00Z`
  );

  const days =
    Math.round(
      (to - from) / 86400000
    ) + 1;

  return (
    Number.isSafeInteger(days) &&
    days >= 1
  )
    ? days
    : null;
}

// =====================================================
// FORMAT DATE
// =====================================================

function formatDate(date) {
  if (!date) {
    return "—";
  }

  const parsed = new Date(
    `${date}T12:00:00.000Z`
  );

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

// =====================================================
// FORMAT DATE AND TIME
// =====================================================

function formatDateTime(value) {
  if (!value) {
    return "Not updated yet";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: FACTORY_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

// =====================================================
// EXISTING DEFAULT FILTERS
//
// Today remains the default business date.
//
// The original seven-day graph is preserved.
// =====================================================

function createDefaultFilters() {
  const today = getFactoryToday();

  return {
    date: today,

    fromDate: shiftDate(today, -6),

    toDate: today,
  };
}

// =====================================================
// NEW: COMPARE REPORTING FILTERS
//
// Prevent unnecessary requests when the same
// reporting dates are selected again.
//
// Example:
//
// Today and Last 7 Days may use the same
// backend date parameters.
//
// The reporting mode changes the displayed
// summary without requiring another request.
// =====================================================

function sameFilters(first, second) {
  return (
    first?.date === second?.date &&
    first?.fromDate === second?.fromDate &&
    first?.toDate === second?.toDate
  );
}

// =====================================================
// VALIDATE FILTERS
// =====================================================

function validateFilters(filters, today) {
  const {
    date,
    fromDate,
    toDate,
  } = filters;

  if (!date || !fromDate || !toDate) {
    return "Select the business date and both graph dates.";
  }

  if (
    !isValidDate(date) ||
    !isValidDate(fromDate) ||
    !isValidDate(toDate)
  ) {
    return "Select valid reporting dates.";
  }

  if (fromDate > toDate) {
    return "Start date cannot be after end date.";
  }

  if (
    date > today ||
    fromDate > today ||
    toDate > today
  ) {
    return "Future dates are not allowed.";
  }

  if (
    date < fromDate ||
    date > toDate
  ) {
    return "Business date must be within the graph date range.";
  }

  const totalDays =
    getInclusiveDays(
      fromDate,
      toDate
    );

  if (
    totalDays === null ||
    totalDays > MAX_REPORTING_DAYS
  ) {
    return "The selected date range cannot exceed 366 days.";
  }

  return null;
}

// =====================================================
// NEW: PERIOD SUMMARY FIELDS
//
// These fields already exist in the
// DailySalesResponse backend DTO.
//
// No changes to the existing Java DTOs
// or PostgreSQL tables are required.
// =====================================================

const PERIOD_MONEY_FIELDS = [
  "totalSales",
  "outletSales",
  "vehicleSales",
  "totalCashCollected",
  "outletCashCollected",
  "vehicleCashCollected",
];

const PERIOD_COUNT_FIELDS = [
  "totalTransactionCount",
  "outletTransactionCount",
  "vehicleTransactionCount",
  "totalCashTransactionCount",
  "outletCashTransactionCount",
  "vehicleCashTransactionCount",
];

// =====================================================
// NEW: CONVERT MONEY TO EXACT INTEGER CENTS
//
// Prevent floating-point accumulation errors.
//
// Examples:
//
// 2600.00 -> 260000
// 4600.00 -> 460000
//
// Missing amounts are not silently converted
// into zero.
// =====================================================

function moneyToCents(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return null;
  }

  if (
    typeof value === "number" &&
    !Number.isFinite(value)
  ) {
    return null;
  }

  const normalized =
    String(value).trim();

  if (
    !/^\d+(\.\d{1,2})?$/.test(normalized)
  ) {
    return null;
  }

  const [
    whole,
    fraction = "",
  ] = normalized.split(".");

  try {
    return (
      BigInt(whole) * 100n +
      BigInt(
        fraction.padEnd(2, "0")
      )
    );

  } catch {
    return null;
  }
}

// =====================================================
// NEW: CONVERT INTEGER CENTS TO DECIMAL
// =====================================================

function centsToMoney(cents) {
  const value =
    cents.toString().padStart(3, "0");

  return (
    value.slice(0, -2) +
    "." +
    value.slice(-2)
  );
}

// =====================================================
// NEW: VALIDATE TRANSACTION COUNT
// =====================================================

function parseTransactionCount(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return null;
  }

  const normalized =
    String(value).trim();

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const count =
    Number(normalized);

  return (
    Number.isSafeInteger(count) &&
    count >= 0
  )
    ? count
    : null;
}

// =====================================================
// NEW: CALCULATE ACCUMULATED PERIOD SUMMARY
//
// IMPORTANT:
//
// The existing dashboard.summary represents
// only one selected business date.
//
// dashboard.dailySales contains financial totals
// for every date in the selected graph range.
//
// This function aggregates those existing daily
// financial records.
//
// No additional sales are created.
//
// No customer cash collection is duplicated.
//
// No settlement receipt amount is added
// to customer cash collections.
//
// All six original summary card amounts and
// transaction counts are calculated.
//
// Missing, duplicate or invalid daily records
// cause the period summary to remain unavailable.
// =====================================================

function calculatePeriodSummary(
  dailySales,
  fromDate,
  toDate
) {
  if (
    !Array.isArray(dailySales) ||
    !isValidDate(fromDate) ||
    !isValidDate(toDate)
  ) {
    return null;
  }

  const expectedDays =
    getInclusiveDays(
      fromDate,
      toDate
    );

  if (
    expectedDays === null ||
    expectedDays > MAX_REPORTING_DAYS
  ) {
    return null;
  }

  const rowsByDate = new Map();

  // ===============================================
  // VALIDATE DAILY HISTORICAL RECORDS
  // ===============================================

  for (const row of dailySales) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row)
    ) {
      return null;
    }

    const rowDate =
      row.businessDate ??
      row.date ??
      null;

    if (!isValidDate(rowDate)) {
      return null;
    }

    // Do not include transactions outside the
    // selected reporting period.

    if (
      rowDate < fromDate ||
      rowDate > toDate
    ) {
      continue;
    }

    // Do not count the same business date twice.

    if (rowsByDate.has(rowDate)) {
      return null;
    }

    rowsByDate.set(
      rowDate,
      row
    );
  }

  // The existing backend returns a date series
  // including days without transactions.

  if (
    rowsByDate.size !== expectedDays
  ) {
    return null;
  }

  const periodRows = [];

  for (
    let day = 0;
    day < expectedDays;
    day += 1
  ) {
    const businessDate =
      shiftDate(
        fromDate,
        day
      );

    const row =
      rowsByDate.get(
        businessDate
      );

    if (!row) {
      return null;
    }

    periodRows.push(row);
  }

  // ===============================================
  // INITIALIZE PERIOD SUMMARY
  // ===============================================

  const result = {
    reportingMode: REPORTING_PERIOD,

    fromDate,

    toDate,

    reportingDays: expectedDays,
  };

  // ===============================================
  // AGGREGATE ALL SIX MONETARY FIELDS
  // ===============================================

  for (const field of PERIOD_MONEY_FIELDS) {
    let totalCents = 0n;

    for (const row of periodRows) {
      const amount =
        moneyToCents(
          row[field]
        );

      if (amount === null) {
        return null;
      }

      totalCents += amount;
    }

    result[field] =
      centsToMoney(
        totalCents
      );
  }

  // ===============================================
  // AGGREGATE ALL SIX TRANSACTION COUNTS
  // ===============================================

  for (const field of PERIOD_COUNT_FIELDS) {
    let total = 0;

    for (const row of periodRows) {
      const count =
        parseTransactionCount(
          row[field]
        );

      if (count === null) {
        return null;
      }

      total += count;

      if (!Number.isSafeInteger(total)) {
        return null;
      }
    }

    result[field] = total;
  }

  return result;
}

// =====================================================
// VALIDATE BACKEND RESPONSE
//
// Existing response structure remains unchanged.
//
// Cash settlement information is retrieved through
// the independent AdminCashSettlement component.
// =====================================================

function validateDashboard(data) {
  if (
    !data ||
    typeof data !== "object" ||
    !data.summary ||
    typeof data.summary !== "object" ||
    !Array.isArray(data.dailySales) ||
    !Array.isArray(data.hourlyCashCollections) ||
    !Array.isArray(data.outletSales) ||
    !Array.isArray(data.vehicleSales) ||
    !Array.isArray(data.recentCashCollections)
  ) {
    throw new Error(
      "Invalid sales monitoring response received from the server."
    );
  }

  return data;
}

// =====================================================
// AUTHENTICATED API REQUEST
//
// Existing endpoint preserved:
//
// GET /api/admin/sales-monitoring/dashboard
//
// Query parameters:
//
// date
// fromDate
// toDate
// recentLimit
//
// Reporting mode is a frontend display option.
//
// No new backend parameter is required.
// =====================================================

async function fetchDashboard(
  filters,
  signal
) {
  const token = getToken();

  if (!token) {
    const error = new Error(
      "Your login session is unavailable. Please sign in again."
    );

    error.status = 401;

    throw error;
  }

  const params = new URLSearchParams({
    date: filters.date,

    fromDate: filters.fromDate,

    toDate: filters.toDate,

    recentLimit: String(RECENT_LIMIT),
  });

  const response = await fetch(
    `${API_URL}/dashboard?${params.toString()}`,
    {
      method: "GET",

      headers: {
        Authorization: `Bearer ${token}`,

        Accept: "application/json",
      },

      signal,
    }
  );

  const body = await response
    .json()
    .catch(() => null);

  if (!response.ok) {
    const message =
      response.status === 401
        ? "Your session has expired. Please sign in again."
        : response.status === 403
        ? "Administrator permission is required."
        : body?.message ||
          body?.detail ||
          body?.error ||
          `Unable to load sales monitoring (${response.status}).`;

    const error = new Error(message);

    error.status = response.status;

    throw error;
  }

  const data =
    validateDashboard(body);

  // ===============================================
  // PREVENT INCORRECT REPORTING DATE RESPONSES
  // ===============================================

  if (
    (
      data.businessDate &&
      data.businessDate !== filters.date
    ) ||
    (
      data.fromDate &&
      data.fromDate !== filters.fromDate
    ) ||
    (
      data.toDate &&
      data.toDate !== filters.toDate
    )
  ) {
    throw new Error(
      "The server returned information for a different reporting period."
    );
  }

  return data;
}

// =====================================================
// EXISTING STYLES
// =====================================================

const inputClass =
  "w-full rounded-xl border border-[#DDE4F0] " +
  "bg-white px-3 py-2.5 text-sm text-[#17265B] " +
  "outline-none transition focus:border-[#3654FF] " +
  "focus:ring-2 focus:ring-[#3654FF]/15";

const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-4 py-2.5 " +
  "text-sm font-semibold text-white transition " +
  "hover:bg-[#2945E5] disabled:cursor-not-allowed " +
  "disabled:opacity-50";

// =====================================================
// NEW: QUICK REPORTING BUTTON STYLE
// =====================================================

function quickButtonClass(active) {
  return (
    "rounded-lg border px-4 py-2 text-xs " +
    "font-semibold transition " +
    (
      active
        ? "border-[#3654FF] bg-[#3654FF] text-white"
        : "border-[#E5EAF5] bg-white text-[#17265B] hover:bg-[#EDF1FF]"
    )
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function AdminSalesMonitoring() {

  // ===================================================
  // EXISTING DATE FILTERS
  // ===================================================

  const [filters, setFilters] = useState(
    createDefaultFilters
  );

  const [appliedFilters, setAppliedFilters] =
    useState(createDefaultFilters);

  // ===================================================
  // NEW: REPORTING MODE
  //
  // Default summary remains today's summary.
  //
  // Last 7 / 30 / 90 Days switch to PERIOD mode.
  // ===================================================

  const [
    reportingMode,
    setReportingMode,
  ] = useState(REPORTING_DAILY);

  // ===================================================
  // NEW: SELECTED QUICK REPORTING PERIOD
  //
  // TODAY
  // LAST_7
  // LAST_30
  // LAST_90
  // CUSTOM
  // ===================================================

  const [
    activeQuickPeriod,
    setActiveQuickPeriod,
  ] = useState("TODAY");

  // ===================================================
  // EXISTING DASHBOARD STATE
  // ===================================================

  const [dashboard, setDashboard] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [filterError, setFilterError] =
    useState("");

  const [connected, setConnected] =
    useState(false);

  const [autoRefresh, setAutoRefresh] =
    useState(true);

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const [today, setToday] =
    useState(getFactoryToday);

  const [pageVisible, setPageVisible] =
    useState(() => !document.hidden);

  const [browserOnline, setBrowserOnline] =
    useState(() => navigator.onLine);

  // ===================================================
  // EXISTING ADMIN AUTHORIZATION STATE
  // ===================================================

  const [
    authorizationBlocked,
    setAuthorizationBlocked,
  ] = useState(false);

  const mountedRef = useRef(false);

  const requestRef = useRef(null);

  // ===================================================
  // LOAD DASHBOARD
  //
  // Existing overlapping request protection preserved.
  //
  // Changing the reporting mode alone does not
  // automatically recreate the dashboard request.
  // ===================================================

  const loadDashboard = useCallback(
    async () => {
      if (
        !mountedRef.current ||
        requestRef.current
      ) {
        return;
      }

      const controller =
        new AbortController();

      requestRef.current =
        controller;

      let timedOut = false;

      const timeout =
        window.setTimeout(() => {
          timedOut = true;

          controller.abort();

        }, REQUEST_TIMEOUT);

      setRefreshing(true);

      try {
        const data =
          await fetchDashboard(
            appliedFilters,
            controller.signal
          );

        if (
          !mountedRef.current ||
          requestRef.current !== controller ||
          controller.signal.aborted
        ) {
          return;
        }

        setDashboard(data);

        setLastUpdated(
          data.generatedAt || null
        );

        setConnected(true);

        setError("");

        setAuthorizationBlocked(false);

        return data;

      } catch (err) {
        if (
          !mountedRef.current ||
          requestRef.current !== controller
        ) {
          return;
        }

        if (
          controller.signal.aborted &&
          !timedOut
        ) {
          return;
        }

        setConnected(false);

        setError(
          timedOut
            ? "The sales monitoring request timed out."
            : err?.message ||
              "Unable to retrieve sales monitoring information."
        );

        if (
          err?.status === 401 ||
          err?.status === 403
        ) {
          setAutoRefresh(false);

          setDashboard(null);

          setAuthorizationBlocked(true);
        }

      } finally {
        window.clearTimeout(timeout);

        if (
          requestRef.current === controller
        ) {
          requestRef.current = null;

          if (mountedRef.current) {
            setLoading(false);

            setRefreshing(false);
          }
        }
      }
    },

    [appliedFilters]
  );

  // ===================================================
  // INITIAL LOAD AND APPLIED FILTER CHANGES
  //
  // Actual date changes retrieve new backend data.
  //
  // The Daily Cash Settlement component remains
  // mounted independently of sales dashboard loading.
  // ===================================================

  useEffect(() => {
    mountedRef.current = true;

    setLoading(true);

    setDashboard(null);

    setLastUpdated(null);

    setError("");

    setConnected(false);

    void loadDashboard();

    return () => {
      mountedRef.current = false;

      const controller =
        requestRef.current;

      requestRef.current = null;

      controller?.abort();
    };

  }, [loadDashboard]);

  // ===================================================
  // EXISTING AUTOMATIC THREE-SECOND POLLING
  // ===================================================

  useEffect(() => {
    if (
      !autoRefresh ||
      !pageVisible ||
      !browserOnline ||
      authorizationBlocked
    ) {
      return;
    }

    const interval =
      window.setInterval(
        loadDashboard,
        REFRESH_INTERVAL
      );

    return () => {
      window.clearInterval(interval);
    };

  }, [
    autoRefresh,

    pageVisible,

    browserOnline,

    authorizationBlocked,

    loadDashboard,
  ]);

  // ===================================================
  // EXISTING BROWSER VISIBILITY AND CONNECTION
  // ===================================================

  useEffect(() => {
    function handleVisibilityChange() {
      setPageVisible(!document.hidden);
    }

    function handleOnline() {
      setBrowserOnline(true);
    }

    function handleOffline() {
      setBrowserOnline(false);

      setConnected(false);
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    window.addEventListener(
      "online",
      handleOnline
    );

    window.addEventListener(
      "offline",
      handleOffline
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      window.removeEventListener(
        "online",
        handleOnline
      );

      window.removeEventListener(
        "offline",
        handleOffline
      );
    };

  }, []);

  // ===================================================
  // EXISTING REFRESH AFTER RETURNING TO DASHBOARD
  // ===================================================

  useEffect(() => {
    if (
      autoRefresh &&
      pageVisible &&
      browserOnline &&
      !authorizationBlocked
    ) {
      void loadDashboard();
    }

  }, [
    autoRefresh,

    pageVisible,

    browserOnline,

    authorizationBlocked,

    loadDashboard,
  ]);

  // ===================================================
  // UPDATED: HANDLE FACTORY MIDNIGHT
  //
  // Today:
  //
  // Move to the new business date while preserving
  // the original default seven-day graph.
  //
  // Last 7 Days:
  //
  // Preserve a seven-day rolling reporting period.
  //
  // Last 30 Days:
  //
  // Preserve a thirty-day rolling reporting period.
  //
  // Last 90 Days:
  //
  // Preserve a ninety-day rolling reporting period.
  //
  // Historical business dates remain unchanged.
  // ===================================================

  useEffect(() => {
    const timer =
      window.setInterval(() => {
        const current =
          getFactoryToday();

        if (current === today) {
          return;
        }

        setToday(current);

        const displayingToday =
          appliedFilters.date === today &&
          appliedFilters.toDate === today;

        if (!displayingToday) {
          return;
        }

        let nextFilters;

        if (
          reportingMode === REPORTING_PERIOD
        ) {
          const selectedDays =
            getInclusiveDays(
              appliedFilters.fromDate,
              appliedFilters.toDate
            ) || 7;

          const safeDays =
            Math.min(
              MAX_REPORTING_DAYS,
              selectedDays
            );

          nextFilters = {
            ...appliedFilters,

            date: current,

            fromDate: shiftDate(
              current,
              -(safeDays - 1)
            ),

            toDate: current,
          };

        } else {
          nextFilters = {
            ...appliedFilters,

            date: current,

            toDate: current,

            fromDate:
              appliedFilters.fromDate ===
              shiftDate(today, -6)
                ? shiftDate(current, -6)
                : appliedFilters.fromDate,
          };
        }

        // Preserve the maximum allowed range.

        if (
          validateFilters(
            nextFilters,
            current
          )
        ) {
          nextFilters.fromDate =
            shiftDate(
              current,
              -(MAX_REPORTING_DAYS - 1)
            );
        }

        setAppliedFilters(
          (previous) =>
            sameFilters(
              previous,
              nextFilters
            )
              ? previous
              : nextFilters
        );

        // Preserve manually edited, unapplied
        // filters rather than overwriting them.

        setFilters(
          (previous) =>
            sameFilters(
              previous,
              appliedFilters
            )
              ? nextFilters
              : previous
        );

      }, 10000);

    return () => {
      window.clearInterval(timer);
    };

  }, [
    today,

    appliedFilters,

    reportingMode,
  ]);

  // ===================================================
  // UPDATE FILTER INPUT
  // ===================================================

  function updateFilter(name, value) {
    setFilters((previous) => ({
      ...previous,

      [name]: value,
    }));

    setFilterError("");
  }

  // ===================================================
  // NEW: APPLY REPORTING DATE SELECTION
  //
  // Avoid replacing appliedFilters with an equivalent
  // object because that would unnecessarily recreate
  // loadDashboard and reload the entire sales report.
  //
  // When only the reporting mode changes, reuse
  // existing successfully retrieved dailySales data.
  // ===================================================

  function applyReportingSelection(
    nextFilters,
    nextMode,
    nextQuickPeriod,
    currentDate = getFactoryToday()
  ) {
    const validationError =
      validateFilters(
        nextFilters,
        currentDate
      );

    if (validationError) {
      setFilterError(
        validationError
      );

      return;
    }

    const unchangedDates =
      sameFilters(
        appliedFilters,
        nextFilters
      );

    setToday(currentDate);

    setReportingMode(nextMode);

    setActiveQuickPeriod(
      nextQuickPeriod
    );

    setFilters({
      ...nextFilters,
    });

    setFilterError("");

    if (!unchangedDates) {
      setAppliedFilters({
        ...nextFilters,
      });

    } else if (!dashboard || error) {
      // Retry when the same date range was selected
      // but its previous request did not succeed.

      void loadDashboard();
    }
  }

  // ===================================================
  // UPDATED: APPLY MANUAL FILTERS
  //
  // Manual Business Date selection displays
  // the selected day's summary.
  //
  // The historical graph continues to use the
  // selected From Date and To Date.
  // ===================================================

  function applyFilters(event) {
    event.preventDefault();

    applyReportingSelection(
      {
        ...filters,
      },

      REPORTING_DAILY,

      "CUSTOM"
    );
  }

  // ===================================================
  // UPDATED: SELECT TODAY
  //
  // Summary cards:
  //
  // Today's financial totals.
  //
  // Historical graph:
  //
  // Existing default seven-day date range.
  // ===================================================

  function selectToday() {
    const nextFilters =
      createDefaultFilters();

    applyReportingSelection(
      nextFilters,

      REPORTING_DAILY,

      "TODAY",

      nextFilters.date
    );
  }

  // ===================================================
  // FIXED: SELECT LAST 7 / 30 / 90 DAYS
  //
  // Previously, the function only changed graph dates.
  //
  // dashboard.summary continued to contain today's
  // financial totals.
  //
  // The new implementation activates PERIOD mode.
  //
  // displayedSummary then uses the accumulated
  // financial totals from dashboard.dailySales.
  // ===================================================

  function selectLastDays(days) {
    if (
      !QUICK_PERIODS.includes(days)
    ) {
      return;
    }

    const end =
      getFactoryToday();

    const nextFilters = {
      date: end,

      fromDate: shiftDate(
        end,
        -(days - 1)
      ),

      toDate: end,
    };

    applyReportingSelection(
      nextFilters,

      REPORTING_PERIOD,

      `LAST_${days}`,

      end
    );
  }

  // ===================================================
  // NEW: DISPLAYED REPORTING SUMMARY
  //
  // DAILY:
  //
  // Use original dashboard.summary.
  //
  // PERIOD:
  //
  // Calculate accumulated financial totals using
  // the existing dashboard.dailySales records.
  //
  // Never silently fall back to today's summary
  // when period aggregation fails.
  // ===================================================

  const displayedSummary = useMemo(() => {
    if (!dashboard) {
      return null;
    }

    if (
      reportingMode === REPORTING_PERIOD
    ) {
      return calculatePeriodSummary(
        dashboard.dailySales,

        dashboard.fromDate ||
          appliedFilters.fromDate,

        dashboard.toDate ||
          appliedFilters.toDate
      );
    }

    return dashboard.summary;

  }, [
    dashboard,

    reportingMode,

    appliedFilters.fromDate,

    appliedFilters.toDate,
  ]);

  // ===================================================
  // NEW: REPORTING PERIOD INFORMATION
  // ===================================================

  const isPeriodReport =
    reportingMode === REPORTING_PERIOD;

  const reportingDays =
    getInclusiveDays(
      appliedFilters.fromDate,

      appliedFilters.toDate
    );

  const overviewTitle =
    isPeriodReport
      ? `Last ${reportingDays ?? ""} Days Sales Overview`
      : "Sales Overview";

  // ===================================================
  // EXISTING CASH SETTLEMENT CHANGE CALLBACK
  //
  // Cash settlement refresh remains independent.
  //
  // No customer sales, payment records or stock
  // quantities are modified by this callback.
  // ===================================================

  const handleSettlementChanged =
    useCallback(async () => {
      if (
        !mountedRef.current ||
        authorizationBlocked
      ) {
        return;
      }

      await loadDashboard();

    }, [
      loadDashboard,

      authorizationBlocked,
    ]);

  // ===================================================
  // EXISTING CONNECTION STATE
  // ===================================================

  const live =
    connected &&
    autoRefresh &&
    browserOnline &&
    pageVisible &&
    !authorizationBlocked;

  const hasData =
    Boolean(dashboard);

  // ===================================================
  // EXISTING SETTLEMENT BUSINESS DATE
  //
  // IMPORTANT:
  //
  // Period sales reporting does not combine cash
  // handovers from multiple business dates.
  //
  // The selected individual business date remains
  // responsible for:
  //
  // - Daily Cash Settlement.
  // - Hourly Cash Collections.
  // - Outlet Sales Performance.
  // - Vehicle Sales Performance.
  // - Recent Cash Collections.
  // ===================================================

  const settlementBusinessDate =
    appliedFilters.date;

  const dailyDetailDate =
    dashboard?.businessDate ||
    appliedFilters.date;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="space-y-6">

      {/* ==============================================
          EXISTING SALES MONITORING HEADER
          ============================================== */}

      <div className="overflow-hidden rounded-[24px] bg-[#17265B] p-6 text-white shadow-sm lg:p-8">

        <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">

          <div className="flex items-start gap-4">

            <div className="rounded-2xl bg-white/10 p-3">

              <BarChart3
                size={30}
                strokeWidth={1.8}
              />

            </div>

            <div>

              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">

                Seventeen Ice Cream

              </p>

              <h1 className="text-2xl font-bold md:text-3xl">

                Sales Monitoring

              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-blue-100">

                Monitor retail sales, direct vehicle
                sales, completed wholesale orders
                and confirmed cash collections.

              </p>

            </div>

          </div>

          <div className="flex flex-wrap items-center gap-3">

            <div
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
                live
                  ? "bg-emerald-400/15 text-emerald-200"
                  : "bg-white/10 text-white"
              }`}
            >

              {live ? (
                <Wifi size={15} />
              ) : (
                <WifiOff size={15} />
              )}

              {!browserOnline
                ? "Offline"
                : authorizationBlocked
                ? "Authorization required"
                : live
                ? "Live monitoring"
                : !autoRefresh
                ? "Auto refresh paused"
                : !pageVisible
                ? "Monitoring suspended"
                : "Connecting"}

            </div>

            <button
              type="button"
              onClick={loadDashboard}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#17265B] transition hover:bg-blue-50 disabled:opacity-60"
            >

              <RefreshCw
                size={17}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />

              Refresh

            </button>

          </div>

        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-4 text-xs text-blue-100">

          <span className="inline-flex items-center gap-2">

            <Clock3 size={15} />

            Last updated: {formatDateTime(lastUpdated)}

          </span>

          <span>

            Time zone: Asia/Colombo

          </span>

          <label className="inline-flex cursor-pointer items-center gap-2">

            <input
              type="checkbox"
              checked={autoRefresh}
              disabled={authorizationBlocked}
              onChange={(event) =>
                setAutoRefresh(
                  event.target.checked
                )
              }
              className="h-4 w-4 accent-[#3654FF]"
            />

            Refresh every 3 seconds

          </label>

        </div>

      </div>

      {/* ==============================================
          UPDATED REPORTING PERIOD FILTERS
          ============================================== */}

      <div className="rounded-[20px] border border-[#E5EAF5] bg-white p-5 shadow-sm">

        <div className="mb-5 flex items-center gap-3">

          <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

            <CalendarDays size={21} />

          </div>

          <div>

            <h2 className="font-bold text-[#17265B]">

              Reporting Period

            </h2>

            <p className="mt-1 text-xs text-gray-500">

              Select a business date or view accumulated
              sales and cash collections for a reporting
              period.

            </p>

          </div>

        </div>

        <form onSubmit={applyFilters}>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            {/* BUSINESS DATE */}

            <div>

              <label
                htmlFor="sales-business-date"
                className="mb-2 block text-xs font-semibold text-[#17265B]"
              >

                Business Date

              </label>

              <input
                id="sales-business-date"
                type="date"
                value={filters.date}
                max={today}
                onChange={(event) =>
                  updateFilter(
                    "date",
                    event.target.value
                  )
                }
                className={inputClass}
                required
              />

            </div>

            {/* FROM DATE */}

            <div>

              <label
                htmlFor="sales-from-date"
                className="mb-2 block text-xs font-semibold text-[#17265B]"
              >

                From Date

              </label>

              <input
                id="sales-from-date"
                type="date"
                value={filters.fromDate}
                max={today}
                onChange={(event) =>
                  updateFilter(
                    "fromDate",
                    event.target.value
                  )
                }
                className={inputClass}
                required
              />

            </div>

            {/* TO DATE */}

            <div>

              <label
                htmlFor="sales-to-date"
                className="mb-2 block text-xs font-semibold text-[#17265B]"
              >

                To Date

              </label>

              <input
                id="sales-to-date"
                type="date"
                value={filters.toDate}
                max={today}
                onChange={(event) =>
                  updateFilter(
                    "toDate",
                    event.target.value
                  )
                }
                className={inputClass}
                required
              />

            </div>

            {/* APPLY FILTERS */}

            <div className="flex items-end">

              <button
                type="submit"
                className={`${primaryButtonClass} w-full`}
              >

                <CalendarDays size={17} />

                Apply Filters

              </button>

            </div>

          </div>

          {/* ==========================================
              UPDATED QUICK REPORTING BUTTONS
              ========================================== */}

          <div className="mt-4 flex flex-wrap gap-2">

            {/* TODAY */}

            <button
              type="button"
              onClick={selectToday}
              aria-pressed={
                activeQuickPeriod === "TODAY"
              }
              className={quickButtonClass(
                activeQuickPeriod === "TODAY"
              )}
            >

              Today

            </button>

            {/* LAST 7 / 30 / 90 DAYS */}

            {QUICK_PERIODS.map((days) => (

              <button
                key={days}
                type="button"
                onClick={() =>
                  selectLastDays(days)
                }
                aria-pressed={
                  activeQuickPeriod ===
                  `LAST_${days}`
                }
                className={quickButtonClass(
                  activeQuickPeriod ===
                  `LAST_${days}`
                )}
              >

                Last {days} Days

              </button>

            ))}

          </div>

        </form>

        {/* ============================================
            NEW: CURRENT REPORTING MODE INFORMATION
            ============================================ */}

        <div className="mt-4 rounded-xl border border-[#E5EAF5] bg-[#F7F9FD] p-3.5">

          <div className="flex items-start gap-3">

            <Info
              size={18}
              className="mt-0.5 shrink-0 text-[#3654FF]"
            />

            <div className="min-w-0">

              <p className="text-xs font-bold text-[#17265B]">

                {isPeriodReport
                  ? `Reporting Mode: Last ${reportingDays ?? "—"} Days`
                  : "Reporting Mode: Daily Summary"}

              </p>

              <p className="mt-1 text-xs leading-5 text-[#71809C]">

                {isPeriodReport
                  ? `Summary cards display accumulated sales and cash collection totals from ${formatDate(
                      appliedFilters.fromDate
                    )} to ${formatDate(
                      appliedFilters.toDate
                    )}.`
                  : `Summary cards display financial totals for ${formatDate(
                      appliedFilters.date
                    )}. The historical sales graph uses the selected date range.`}

              </p>

              {isPeriodReport && (

                <p className="mt-2 text-[11px] font-medium leading-5 text-[#52638A]">

                  Daily Cash Settlement, hourly cash
                  collections, individual outlet and vehicle
                  performance, and recent cash collections
                  remain associated with{" "}

                  <strong>

                    {formatDate(
                      settlementBusinessDate
                    )}

                  </strong>.

                </p>

              )}

            </div>

          </div>

        </div>

        {/* UNAPPLIED FILTER INFORMATION */}

        {!sameFilters(
          filters,
          appliedFilters
        ) && (

          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">

            <Info
              size={16}
              className="mt-0.5 shrink-0"
            />

            Reporting dates have been edited.
            Select Apply Filters to display the
            updated business date and graph range.

          </div>

        )}

        {/* EXISTING FILTER ERROR */}

        {filterError && (

          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >

            <AlertCircle
              size={17}
              className="shrink-0"
            />

            {filterError}

          </div>

        )}

      </div>

      {/* ==============================================
          EXISTING CONNECTION ERROR
          ============================================== */}

      {error && (

        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >

          <div className="flex items-start gap-3">

            <AlertCircle
              size={21}
              className="mt-0.5 shrink-0 text-red-600"
            />

            <div>

              <p className="font-semibold text-red-700">

                Unable to refresh sales monitoring

              </p>

              <p className="mt-1 text-sm text-red-600">

                {error}

              </p>

              {hasData && (

                <p className="mt-1 text-xs text-red-600">

                  Showing the last successfully retrieved data.

                </p>

              )}

            </div>

          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={refreshing}
            className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
          >

            Retry

          </button>

        </div>

      )}

      {/* ==============================================
          EXISTING OFFLINE NOTICE
          ============================================== */}

      {!browserOnline && (

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

          Your internet connection is unavailable.
          Displayed information may be outdated.

        </div>

      )}

      {/* ==============================================
          EXISTING INITIAL LOADING
          ============================================== */}

      {loading && !dashboard && (

        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-[20px] border border-[#E5EAF5] bg-white">

          <Loader2
            size={36}
            className="animate-spin text-[#3654FF]"
          />

          <p className="mt-4 font-semibold text-[#17265B]">

            Loading Sales Monitoring

          </p>

          <p className="mt-2 text-sm text-gray-500">

            {isPeriodReport
              ? `Retrieving financial information for the last ${reportingDays ?? ""} days...`
              : "Retrieving the latest financial information..."}

          </p>

        </div>

      )}

      {/* ==============================================
          UPDATED SALES OVERVIEW

          DAILY MODE:

          Original dashboard.summary.

          PERIOD MODE:

          Accumulated dashboard.dailySales summary.
          ============================================== */}

      {dashboard && (

        <>

          <div className="flex flex-wrap items-center justify-between gap-3">

            <div>

              <h2 className="text-xl font-bold text-[#17265B]">

                {overviewTitle}

              </h2>

              <p className="mt-1 text-sm text-gray-500">

                {isPeriodReport
                  ? (
                    `${formatDate(
                      dashboard.fromDate ||
                      appliedFilters.fromDate
                    )} — ${formatDate(
                      dashboard.toDate ||
                      appliedFilters.toDate
                    )}`
                  )
                  : (
                    `Business date: ${formatDate(
                      dashboard.businessDate ||
                      appliedFilters.date
                    )}`
                  )}

              </p>

              {isPeriodReport && (

                <p className="mt-1 text-xs font-semibold text-[#3654FF]">

                  Accumulated financial totals
                  for {reportingDays} days

                </p>

              )}

            </div>

            {/* EXISTING CONNECTION STATUS */}

            <div className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500">

              {refreshing ? (

                <Loader2
                  size={15}
                  className="animate-spin"
                />

              ) : connected ? (

                <CheckCircle2
                  size={16}
                  className="text-emerald-600"
                />

              ) : (

                <AlertCircle
                  size={16}
                  className="text-amber-600"
                />

              )}

              {refreshing
                ? "Refreshing..."
                : connected
                ? "Data retrieved successfully"
                : "Data may be outdated"}

            </div>

          </div>

          {/* ==========================================
              FIXED: SALES SUMMARY CARDS

              Uses displayedSummary instead of
              always using dashboard.summary.

              All original six sales cards remain
              rendered through SalesSummaryCards.
              ========================================== */}

          {displayedSummary ? (

            <SalesSummaryCards
              summary={displayedSummary}
              reportingMode={reportingMode}
              businessDate={
                isPeriodReport
                  ? null
                  : dailyDetailDate
              }
              fromDate={
                appliedFilters.fromDate
              }
              toDate={
                appliedFilters.toDate
              }
            />

          ) : (

            <div
              role="alert"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >

              <div className="flex items-start gap-3">

                <AlertCircle
                  size={22}
                  className="mt-0.5 shrink-0 text-amber-700"
                />

                <div className="min-w-0">

                  <p className="text-sm font-bold text-amber-800">

                    Reporting Period Summary Unavailable

                  </p>

                  <p className="mt-2 text-xs leading-6 text-amber-800">

                    The selected period contains missing
                    or invalid daily financial records.
                    Unable to calculate reliable accumulated
                    sales and cash collection totals.

                  </p>

                  <p className="mt-2 text-xs leading-6 text-amber-800">

                    The original daily sales summary
                    will not be displayed as a substitute
                    for the selected reporting period.

                  </p>

                  <button
                    type="button"
                    onClick={loadDashboard}
                    disabled={refreshing}
                    className="mt-3 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-4 py-2 text-xs font-bold text-amber-800 disabled:opacity-50"
                  >

                    <RefreshCw
                      size={15}
                      className={
                        refreshing
                          ? "animate-spin"
                          : ""
                      }
                    />

                    Refresh Reporting Data

                  </button>

                </div>

              </div>

            </div>

          )}

          {/* ==========================================
              NEW: PERIOD SUMMARY SCOPE

              Prevent confusion between accumulated
              sales totals and daily settlement totals.
              ========================================== */}

          {isPeriodReport &&
            displayedSummary && (

            <div className="rounded-xl border border-blue-100 bg-[#EDF1FF] p-4">

              <div className="flex items-start gap-3">

                <Info
                  size={18}
                  className="mt-0.5 shrink-0 text-[#3654FF]"
                />

                <div>

                  <p className="text-xs font-bold text-[#17265B]">

                    Reporting Period Totals

                  </p>

                  <p className="mt-1 text-xs leading-6 text-[#52638A]">

                    The six sales summary cards above
                    include the entire selected period.

                    Physical Cash Settlement information
                    remains daily and must not be
                    interpreted as accumulated settlement
                    information for this reporting period.

                  </p>

                </div>

              </div>

            </div>

          )}

        </>

      )}

      {/* ==============================================
          EXISTING DAILY CASH SETTLEMENT WORKSPACE

          The component remains mounted independently
          of Sales Monitoring dashboard loading.

          The settlement date is still a single
          selected business date.

          No period totals are passed as settlement
          amounts.

          Existing cash handover functionality remains
          unchanged.
          ============================================== */}

      {isPeriodReport &&
        !authorizationBlocked && (

        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-4 shadow-sm">

          <div className="flex items-start gap-3">

            <div className="rounded-xl bg-[#EDF1FF] p-2.5 text-[#3654FF]">

              <CalendarDays size={19} />

            </div>

            <div>

              <p className="text-sm font-bold text-[#17265B]">

                Daily Cash Settlement Date

              </p>

              <p className="mt-1 text-xs leading-6 text-[#71809C]">

                Cash handovers below relate only to{" "}

                <strong className="text-[#17265B]">

                  {formatDate(
                    settlementBusinessDate
                  )}

                </strong>.

                To receive cash collected on another
                date, select that Business Date and
                click Apply Filters.

              </p>

            </div>

          </div>

        </div>

      )}

      <AdminCashSettlement
        date={settlementBusinessDate}
        enabled={!authorizationBlocked}
        onSettlementChanged={
          handleSettlementChanged
        }
      />

      {/* ==============================================
          EXISTING FINANCIAL DEFINITIONS AND GRAPHS
          ============================================== */}

      {dashboard && (

        <>

          {/* ==========================================
              EXISTING FINANCIAL DEFINITIONS
              ========================================== */}

          <div className="rounded-2xl border border-blue-100 bg-[#EDF1FF] p-4">

            <div className="flex items-start gap-3">

              <Info
                size={20}
                className="mt-0.5 shrink-0 text-[#3654FF]"
              />

              <div>

                <p className="font-semibold text-[#17265B]">

                  Understanding Sales and Cash Collections

                </p>

                <p className="mt-2 text-xs leading-6 text-[#566786] sm:text-sm">

                  Recorded sales include outlet retail sales,
                  direct vehicle bills and completed wholesale
                  orders. Cash collections include confirmed
                  physical cash receipts only. Bank transfers,
                  cheque payments and unpaid credit are not
                  included as physical cash collections.

                </p>

                <div className="mt-3 space-y-2 border-t border-blue-200/60 pt-3 text-xs leading-6 text-[#566786] sm:text-sm">

                  <p>

                    <strong className="text-[#17265B]">

                      Total Cash Collected:

                    </strong>{" "}

                    The original confirmed customer cash
                    collected through retail outlets,
                    direct vehicle sales and wholesale
                    order payments.

                  </p>

                  <p>

                    <strong className="text-[#17265B]">

                      Cash Received by Admin:

                    </strong>{" "}

                    The physical cash handed over,
                    counted and confirmed by the
                    Administrator through the Daily
                    Cash Settlement section.

                  </p>

                  <p>

                    <strong className="text-[#17265B]">

                      Outstanding Cash:

                    </strong>{" "}

                    Customer cash not yet allocated to
                    confirmed physical cash settlements.
                    This may include pending handovers
                    and unresolved cash shortages.

                  </p>

                  <p>

                    <strong className="text-[#17265B]">

                      Important:

                    </strong>{" "}

                    Receiving physical cash does not
                    create additional sales or customer
                    payments. Original cash collection
                    totals remain unchanged after
                    settlement.

                  </p>

                  {/* NEW REPORTING MODE EXPLANATION */}

                  <p>

                    <strong className="text-[#17265B]">

                      Reporting Period:

                    </strong>{" "}

                    Today displays financial totals for
                    the current business date. Last 7,
                    30 and 90 Days display accumulated
                    financial totals for their respective
                    reporting periods.

                  </p>

                </div>

              </div>

            </div>

          </div>

          {/* ==========================================
              EXISTING DAILY SALES AND CASH CHARTS

              Uses the complete selected graph range.
              ========================================== */}

          <DailySalesChart
            data={dashboard.dailySales}
            fromDate={
              dashboard.fromDate ||
              appliedFilters.fromDate
            }
            toDate={
              dashboard.toDate ||
              appliedFilters.toDate
            }
          />

          {/* ==========================================
              EXISTING HOURLY CASH COLLECTIONS

              Hourly data remains associated with
              the selected individual business date.
              ========================================== */}

          {isPeriodReport && (

            <div className="flex items-start gap-2 rounded-xl border border-[#E5EAF5] bg-white p-3 text-xs leading-5 text-[#71809C]">

              <Clock3
                size={17}
                className="mt-0.5 shrink-0 text-[#3654FF]"
              />

              Hourly cash collections below display{" "}

              <strong className="text-[#17265B]">

                {formatDate(
                  dailyDetailDate
                )}

              </strong>

              {" "}only.

            </div>

          )}

          <HourlyCashCollectionChart
            data={dashboard.hourlyCashCollections}
            businessDate={dailyDetailDate}
          />

          {/* ==========================================
              EXISTING OUTLET PERFORMANCE

              Remains daily because the original
              backend outlet summary is date-based.
              ========================================== */}

          <div>

            <div className="mb-4 flex items-center gap-3">

              <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

                <Store size={22} />

              </div>

              <div>

                <h2 className="text-lg font-bold text-[#17265B]">

                  Outlet Sales Performance

                </h2>

                <p className="text-xs text-gray-500">

                  Individual retail outlet performance.

                </p>

                {isPeriodReport && (

                  <p className="mt-1 text-[11px] font-semibold text-[#3654FF]">

                    Business date:{" "}

                    {formatDate(
                      dailyDetailDate
                    )}

                  </p>

                )}

              </div>

            </div>

            <OutletSalesSummaryTable
              data={dashboard.outletSales}
            />

          </div>

          {/* ==========================================
              EXISTING VEHICLE PERFORMANCE

              Remains daily because the original
              backend vehicle summary is date-based.
              ========================================== */}

          <div>

            <div className="mb-4 flex items-center gap-3">

              <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

                <Truck size={22} />

              </div>

              <div>

                <h2 className="text-lg font-bold text-[#17265B]">

                  Delivery Vehicle Sales Performance

                </h2>

                <p className="text-xs text-gray-500">

                  Direct sales and completed wholesale orders.

                </p>

                {isPeriodReport && (

                  <p className="mt-1 text-[11px] font-semibold text-[#3654FF]">

                    Business date:{" "}

                    {formatDate(
                      dailyDetailDate
                    )}

                  </p>

                )}

              </div>

            </div>

            <VehicleSalesSummaryTable
              data={dashboard.vehicleSales}
            />

          </div>

          {/* ==========================================
              EXISTING RECENT CONFIRMED CASH COLLECTIONS

              Original customer cash receipts remain
              separate from physical Admin settlements.
              ========================================== */}

          <div>

            <div className="mb-4 flex items-center gap-3">

              <div className="rounded-xl bg-[#ECFDF3] p-3 text-emerald-600">

                <Banknote size={22} />

              </div>

              <div>

                <h2 className="text-lg font-bold text-[#17265B]">

                  Recent Cash Collections

                </h2>

                <p className="text-xs text-gray-500">

                  Latest confirmed physical cash receipts.

                </p>

                {isPeriodReport && (

                  <p className="mt-1 text-[11px] font-semibold text-[#3654FF]">

                    Business date:{" "}

                    {formatDate(
                      dailyDetailDate
                    )}

                  </p>

                )}

              </div>

            </div>

            <RecentCashCollectionsTable
              data={dashboard.recentCashCollections}
              limit={RECENT_LIMIT}
            />

          </div>

        </>

      )}

    </div>
  );
}