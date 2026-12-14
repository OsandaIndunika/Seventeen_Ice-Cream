import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  CalendarDays,
  RefreshCw,
  Download,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  Truck,
  ClipboardList,
  ReceiptText,
} from "lucide-react";

// ==========================================
// EXISTING REPORT COMPONENTS
// ==========================================

import SalesReportSummaryCards from
  "./SalesReportSummaryCards";

import SalesPerformanceChart from
  "./SalesPerformanceChart";

import SalesPaymentBreakdown from
  "./SalesPaymentBreakdown";

import SalesProductReportTable from
  "./SalesProductReportTable";

import SalesOperationsReport from
  "./SalesOperationsReport";

// ==========================================
// NEW: CENTRALIZED SALES REPORT API
//
// Authentication, date validation,
// request cancellation and API errors
// are handled by salesReportApi.js.
// ==========================================

import {
  salesReportApi,
  getSriLankaToday,
  getReportDateRange,
  normalizeReportFilters,
} from "../../services/salesReportApi";

// ==========================================
// NEW: CENTRALIZED REPORT EXPORT UTILITIES
//
// No duplicate PDF or CSV generation
// code is required inside this component.
//
// Existing jsPDF dependency is used
// through salesReportExport.js.
// ==========================================

import {
  exportSalesReportPdf,
  exportSalesReportCsv,
} from "../../utils/salesReportExport";

// ==========================================
// CONFIGURATION
// ==========================================

const REPORT_REFRESH_INTERVAL = 15000;

const BUSINESS_ZONE = "Asia/Colombo";

const RECENT_INVOICE_LIMIT = 20;

// ==========================================
// EXISTING STYLES
// ==========================================

const inputClass =
  "w-full rounded-xl border border-slate-200 " +
  "bg-slate-50 px-4 py-3 text-sm outline-none " +
  "focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";

const buttonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-4 py-3 text-sm " +
  "font-bold text-white hover:bg-[#2943D9] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// DATE HELPERS
//
// Uses the shared Sri Lanka business
// date helper from salesReportApi.js.
//
// All dates follow Asia/Colombo.
// ==========================================

function todayInSriLanka() {
  return getSriLankaToday();
}

// ==========================================
// VALIDATE REPORT FILTERS
//
// Uses the centralized validation rules.
//
// Existing date restrictions:
// - Valid calendar dates.
// - Start date <= End date.
// - No future dates.
// - Maximum 366-day reporting period.
// - Valid optional vehicle ID.
//
// Empty vehicle ID represents all
// authorized vehicles.
// ==========================================

function validateFilters(filters) {
  const normalized =
    normalizeReportFilters(filters);

  return {
    fromDate:
      normalized.fromDate,

    toDate:
      normalized.toDate,

    vehicleId:
      normalized.vehicleId == null
        ? ""
        : String(normalized.vehicleId),
  };
}

// ==========================================
// CREATE INITIAL REPORT FILTERS
//
// Initially select the current active
// sales vehicle, if available.
//
// The Sales Manager can subsequently
// choose another authorized historical
// vehicle or all authorized vehicles.
// ==========================================

function initialFilters(vehicleId) {
  const today =
    todayInSriLanka();

  return {
    fromDate: today,

    toDate: today,

    vehicleId:
      vehicleId
        ? String(vehicleId)
        : "",
  };
}

// ==========================================
// COMPARE REPORT FILTERS
//
// Used to prevent displaying or exporting
// results belonging to an older selection.
// ==========================================

function filtersMatch(first, second) {
  if (!first || !second) {
    return false;
  }

  return (
    first.fromDate === second.fromDate &&
    first.toDate === second.toDate &&
    String(first.vehicleId ?? "") ===
      String(second.vehicleId ?? "")
  );
}

// ==========================================
// FINANCIAL DISPLAY HELPERS
//
// Missing financial values are not
// silently converted into zero.
// ==========================================

function money(value) {
  if (
    value == null ||
    value === "" ||
    typeof value === "boolean" ||
    typeof value === "object" ||
    !Number.isFinite(Number(value))
  ) {
    return "Unavailable";
  }

  return new Intl.NumberFormat(
    "en-LK",
    {
      style: "currency",

      currency: "LKR",
    }
  ).format(Number(value));
}

// ==========================================
// FORMAT DATE AND TIME
// ==========================================

function displayDateTime(value) {
  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  if (
    !Number.isFinite(
      date.getTime()
    )
  ) {
    return "—";
  }

  return date.toLocaleString(
    "en-GB",
    {
      timeZone: BUSINESS_ZONE,
    }
  );
}

// ==========================================
// PAYMENT METHOD DISPLAY
// ==========================================

function paymentLabel(value) {
  const method = String(
    value ?? ""
  ).toUpperCase();

  const labels = {
    CASH: "Cash",

    CREDIT: "Credit",

    BANK_TRANSFER: "Bank Transfer",

    CHEQUE: "Cheque",
  };

  return (
    labels[method] ||
    value ||
    "—"
  );
}

// ==========================================
// PAYMENT STATUS DISPLAY
//
// Supports both the existing database
// PARTIAL status and the frontend
// PARTIALLY_PAID representation.
// ==========================================

function paymentStatusLabel(value) {
  const status = String(
    value ?? ""
  ).toUpperCase();

  const labels = {
    PAID: "Paid",

    PARTIAL: "Partially Paid",

    PARTIALLY_PAID: "Partially Paid",

    PENDING: "Pending",

    REJECTED: "Rejected",

    CANCELLED: "Cancelled",

    VOIDED: "Voided",
  };

  return (
    labels[status] ||
    status.replaceAll("_", " ") ||
    "Unavailable"
  );
}

// ==========================================
// PAYMENT STATUS COLOURS
//
// Display only.
//
// This does not confirm payments or
// change any invoice payment status.
// ==========================================

function paymentStatusClass(value) {
  const status = String(
    value ?? ""
  ).toUpperCase();

  if (status === "PAID") {
    return "bg-green-50 text-green-700";
  }

  if (
    [
      "PARTIAL",
      "PARTIALLY_PAID",
      "PENDING",
    ].includes(status)
  ) {
    return "bg-amber-50 text-amber-700";
  }

  if (
    [
      "REJECTED",
      "CANCELLED",
      "VOIDED",
    ].includes(status)
  ) {
    return "bg-red-50 text-red-700";
  }

  return "bg-slate-100 text-slate-600";
}

// ==========================================
// VALIDATE SAVED INVOICE ID
// ==========================================

function validInvoiceId(value) {
  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === ""
  ) {
    return false;
  }

  const id =
    Number(value);

  return (
    Number.isSafeInteger(id) &&
    id > 0
  );
}

// ==========================================
// NORMALIZE AUTHORIZED VEHICLE OPTIONS
//
// Supports:
// vehicleId
// vehicle_id
// id
//
// Prevents duplicate dropdown options.
//
// No vehicle ownership is determined
// by this frontend helper.
//
// Spring Boot remains responsible for
// authorization.
// ==========================================

function normalizeVehicleOptions(result) {
  if (!Array.isArray(result)) {
    throw new Error(
      "Invalid report vehicle list."
    );
  }

  const vehicles =
    new Map();

  for (const vehicle of result) {
    if (
      !vehicle ||
      typeof vehicle !== "object"
    ) {
      continue;
    }

    const id = Number(
      vehicle.vehicleId ??
      vehicle.vehicle_id ??
      vehicle.id
    );

    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      continue;
    }

    vehicles.set(
      id,

      {
        ...vehicle,

        vehicleId: id,

        vehicleNumber:
          vehicle.vehicleNumber ??
          vehicle.vehicle_number ??
          `Vehicle ${id}`,
      }
    );
  }

  return Array.from(
    vehicles.values()
  ).sort((first, second) =>
    String(
      first.vehicleNumber
    ).localeCompare(
      String(second.vehicleNumber),

      undefined,

      {
        numeric: true,
      }
    )
  );
}

// ==========================================
// VALIDATE COMPLETE REPORT RESPONSE
//
// Required:
// - Valid report object.
// - Valid summary object.
//
// Existing report sections and financial
// fields are preserved without recalculation.
//
// No missing financial data is replaced
// with invented values.
// ==========================================

function validateReportResponse(
  result,
  requestedFilters
) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    throw new Error(
      "The server returned an invalid sales report."
    );
  }

  if (
    !result.summary ||
    typeof result.summary !== "object" ||
    Array.isArray(result.summary)
  ) {
    throw new Error(
      "Sales report summary is missing."
    );
  }

  // ======================================
  // VERIFY RETURNED REPORT DATES
  //
  // Prevent data belonging to another
  // requested period from being displayed.
  // ======================================

  if (
    result.fromDate != null &&
    String(result.fromDate) !==
      requestedFilters.fromDate
  ) {
    throw new Error(
      "The returned report has an unexpected start date."
    );
  }

  if (
    result.toDate != null &&
    String(result.toDate) !==
      requestedFilters.toDate
  ) {
    throw new Error(
      "The returned report has an unexpected end date."
    );
  }

  // ======================================
  // VERIFY RETURNED VEHICLE FILTER
  //
  // If the backend provides vehicleId,
  // it must match the requested filter.
  // ======================================

  if (
    Object.prototype.hasOwnProperty.call(
      result,
      "vehicleId"
    ) &&
    requestedFilters.vehicleId !== ""
  ) {
    if (
      result.vehicleId == null ||
      Number(result.vehicleId) !==
        Number(requestedFilters.vehicleId)
    ) {
      throw new Error(
        "The returned report belongs to a different vehicle."
      );
    }
  }

  // ======================================
  // VALIDATE EXISTING ARRAY SECTIONS
  //
  // Missing optional sections are allowed.
  // Invalid response types are rejected.
  // ======================================

  const arraySections = [
    "dailySales",

    "hourlySales",

    "paymentBreakdown",

    "productSales",

    "bestSellingProducts",

    "vehicleSales",

    "recentInvoices",

    "vehicles",
  ];

  for (const section of arraySections) {
    if (
      result[section] != null &&
      !Array.isArray(result[section])
    ) {
      throw new Error(
        `Invalid ${section} section in the sales report.`
      );
    }
  }

  // ======================================
  // PRESERVE BACKEND RESPONSE
  //
  // Use the actual requested dates only
  // when the backend omits date metadata.
  // ======================================

  return {
    ...result,

    fromDate:
      result.fromDate ??
      requestedFilters.fromDate,

    toDate:
      result.toDate ??
      requestedFilters.toDate,
  };
}

// ==========================================
// LOAD COMPLETE REPORT
//
// Uses salesReportApi.js.
//
// GET /api/sales/reports/dashboard
//
// The component does not send:
// - Sales Manager email.
// - Sales Manager account ID.
// - Employee ID.
//
// Authentication and report authorization
// remain the responsibility of Spring Boot.
// ==========================================

async function getReport(
  filters,
  signal
) {
  const validatedFilters =
    validateFilters(filters);

  const result =
    await salesReportApi.getDashboard(
      {
        fromDate:
          validatedFilters.fromDate,

        toDate:
          validatedFilters.toDate,

        vehicleId:
          validatedFilters.vehicleId,

        recentLimit:
          RECENT_INVOICE_LIMIT,
      },

      {
        signal,
      }
    );

  return validateReportResponse(
    result,
    validatedFilters
  );
}

// ==========================================
// RECENT INVOICES COMPONENT
//
// Existing table and navigation
// functionality preserved.
//
// Displays original invoice information
// returned by the reporting endpoint.
//
// Does not create additional invoices
// or change payment balances.
// ==========================================

function RecentInvoices({
  invoices,
  onViewInvoice,
  onViewInvoiceHistory,
}) {
  const rows =
    Array.isArray(invoices)
      ? invoices
      : [];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      {/* ================================== */}
      {/* HEADER */}
      {/* ================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

            <ReceiptText size={20} />

            Recent Invoices

          </h3>

          <p className="mt-1 text-sm text-slate-500">

            Latest invoices within the
            selected report period.

          </p>

        </div>

        {typeof onViewInvoiceHistory ===
          "function" && (

          <button
            type="button"

            onClick={() =>
              onViewInvoiceHistory()
            }

            className={buttonClass}
          >
            View Invoice History
          </button>

        )}

      </div>

      {/* ================================== */}
      {/* INVOICE TABLE */}
      {/* ================================== */}

      <div className="mt-5 overflow-x-auto">

        <table className="w-full min-w-[780px] text-left text-sm">

          <thead className="bg-slate-50 text-slate-600">

            <tr>

              <th className="p-3">
                Invoice
              </th>

              <th className="p-3">
                Customer
              </th>

              <th className="p-3">
                Method
              </th>

              <th className="p-3 text-right">
                Total
              </th>

              <th className="p-3 text-right">
                Balance
              </th>

              <th className="p-3">
                Status
              </th>

              <th className="p-3">
                Date
              </th>

              <th className="p-3">
                Action
              </th>

            </tr>

          </thead>

          <tbody>

            {rows.map((row, index) => {

              const id =
                row.billId ??
                row.id;

              const validId =
                validInvoiceId(id);

              return (

                <tr
                  key={
                    validId
                      ? id
                      : `invoice-row-${index}`
                  }

                  className="border-b border-slate-100"
                >

                  {/* INVOICE NUMBER */}

                  <td className="p-3 font-bold text-[#3654FF]">

                    {row.invoiceNumber ||
                      (
                        validId
                          ? `INV-${id}`
                          : "Unavailable"
                      )}

                  </td>

                  {/* CUSTOMER */}

                  <td className="p-3">

                    {row.customerName ||
                      row.shopName ||
                      "Customer"}

                  </td>

                  {/* PAYMENT METHOD */}

                  <td className="p-3">

                    {paymentLabel(
                      row.paymentMethod
                    )}

                  </td>

                  {/* ORIGINAL INVOICE TOTAL */}

                  <td className="p-3 text-right">

                    {money(
                      row.totalAmount ??
                      row.billTotal
                    )}

                  </td>

                  {/* CURRENT REMAINING BALANCE */}

                  <td className="p-3 text-right text-rose-600">

                    {money(
                      row.remainingBalance
                    )}

                  </td>

                  {/* PAYMENT STATUS */}

                  <td className="p-3">

                    <span
                      className={
                        "inline-flex rounded-full " +
                        "px-3 py-1 text-xs font-bold " +
                        paymentStatusClass(
                          row.paymentStatus
                        )
                      }
                    >

                      {paymentStatusLabel(
                        row.paymentStatus
                      )}

                    </span>

                  </td>

                  {/* ORIGINAL INVOICE DATE */}

                  <td className="p-3 text-xs">

                    {displayDateTime(
                      row.createdAt
                    )}

                  </td>

                  {/* VIEW SAVED INVOICE */}

                  <td className="p-3">

                    {typeof onViewInvoice ===
                      "function" &&
                      validId ? (

                      <button
                        type="button"

                        onClick={() =>
                          onViewInvoice(
                            Number(id)
                          )
                        }

                        className="font-bold text-[#3654FF] hover:underline"
                      >
                        View
                      </button>

                    ) : (

                      <span className="text-slate-400">
                        —
                      </span>

                    )}

                  </td>

                </tr>

              );
            })}

            {/* EMPTY INVOICE LIST */}

            {rows.length === 0 && (

              <tr>

                <td
                  colSpan={8}

                  className="p-8 text-center text-slate-500"
                >

                  No invoices found within
                  this period.

                </td>

              </tr>

            )}

          </tbody>

        </table>

      </div>

    </section>
  );
}

// ==========================================
// MAIN DAILY REPORT COMPONENT
//
// Existing props preserved:
//
// vehicleId
// vehicleNumber
// refreshVersion
// onViewInvoice
// onViewInvoiceHistory
//
// Optional managerName can be supplied
// when generating report export metadata.
//
// Existing parent components do not
// need to supply this additional prop.
// ==========================================

export default function SalesDailyReports({
  vehicleId,
  vehicleNumber,
  refreshVersion = 0,
  onViewInvoice,
  onViewInvoiceHistory,
  managerName,
}) {

  // ========================================
  // REPORT FILTER STATE
  // ========================================

  const [filters, setFilters] =
    useState(() =>
      initialFilters(vehicleId)
    );

  const [
    appliedFilters,
    setAppliedFilters,
  ] = useState(() =>
    initialFilters(vehicleId)
  );

  // ========================================
  // REPORT DATA STATE
  // ========================================

  const [report, setReport] =
    useState(null);

  // Records the filters associated with
  // the currently loaded report.
  //
  // Prevents old data being exported
  // after a new filter selection.

  const [
    loadedFilters,
    setLoadedFilters,
  ] = useState(null);

  // ========================================
  // AUTHORIZED VEHICLES
  // ========================================

  const [vehicles, setVehicles] =
    useState([]);

  const [
    vehiclesLoading,
    setVehiclesLoading,
  ] = useState(true);

  const [
    vehicleError,
    setVehicleError,
  ] = useState("");

  // ========================================
  // EXISTING REPORT LOADING STATES
  // ========================================

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  // ========================================
  // EXISTING ERROR STATES
  // ========================================

  const [error, setError] =
    useState("");

  const [filterError, setFilterError] =
    useState("");

  const [exportError, setExportError] =
    useState("");

  // ========================================
  // EXPORT STATES
  // ========================================

  const [exporting, setExporting] =
    useState("");

  const [
    exportSuccess,
    setExportSuccess,
  ] = useState("");

  // ========================================
  // REQUEST REFERENCES
  // ========================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const requestIdRef =
    useRef(0);

  const vehicleRequestRef =
    useRef(null);

  const exportingRef =
    useRef(false);

  // ========================================
  // LOAD AUTHORIZED VEHICLE OPTIONS
  //
  // Uses:
  //
  // salesReportApi.getVehicleOptions()
  //
  // Historical vehicles remain available
  // when the selected date range changes.
  //
  // Do not replace all historical vehicle
  // options with only the vehicles found
  // in a single report.
  // ========================================

  const loadVehicles =
    useCallback(async () => {

      vehicleRequestRef.current?.abort();

      const controller =
        new AbortController();

      vehicleRequestRef.current =
        controller;

      setVehiclesLoading(true);

      setVehicleError("");

      try {

        const result =
          await salesReportApi.getVehicleOptions(
            {
              signal:
                controller.signal,
            }
          );

        const normalized =
          normalizeVehicleOptions(
            result
          );

        if (
          controller.signal.aborted ||
          vehicleRequestRef.current !==
            controller
        ) {
          return;
        }

        setVehicles(normalized);

        setVehicleError("");

      } catch (err) {

        if (
          err?.name !== "AbortError" &&
          !controller.signal.aborted &&
          vehicleRequestRef.current ===
            controller
        ) {

          setVehicleError(
            err?.message ||
            "Unable to load historical vehicles."
          );
        }

      } finally {

        if (
          !controller.signal.aborted &&
          vehicleRequestRef.current ===
            controller
        ) {

          vehicleRequestRef.current =
            null;

          setVehiclesLoading(false);
        }
      }

    }, []);

  // ========================================
  // INITIAL VEHICLE OPTIONS LOADING
  // ========================================

  useEffect(() => {

    loadVehicles();

    return () => {

      vehicleRequestRef.current?.abort();

      vehicleRequestRef.current =
        null;
    };

  }, [loadVehicles, vehicleId]);

  // ========================================
  // AVAILABLE VEHICLE OPTIONS
  //
  // Preserve the active vehicle as a
  // dropdown option when it is not yet
  // included in the historical vehicle list.
  //
  // Backend authorization still applies
  // whenever report data is requested.
  // ========================================

  const vehicleOptions =
    useMemo(() => {

      const options =
        new Map();

      for (const vehicle of vehicles) {

        options.set(
          String(vehicle.vehicleId),

          vehicle
        );
      }

      if (
        validInvoiceId(vehicleId) &&
        !options.has(String(vehicleId))
      ) {

        options.set(
          String(vehicleId),

          {
            vehicleId:
              Number(vehicleId),

            vehicleNumber:
              vehicleNumber ||
              `Vehicle ${vehicleId}`,
          }
        );
      }

      return Array.from(
        options.values()
      );

    }, [
      vehicles,
      vehicleId,
      vehicleNumber,
    ]);

  // ========================================
  // RESOLVE SELECTED VEHICLE NAME
  //
  // Used by the report heading and
  // report export filenames.
  //
  // Do not label a single-vehicle report
  // as "All Authorized Vehicles".
  // ========================================

  const appliedVehicleNumber =
    useMemo(() => {

      if (
        appliedFilters.vehicleId === ""
      ) {

        return "All Authorized Vehicles";
      }

      const selected =
        vehicleOptions.find(
          (vehicle) =>
            String(vehicle.vehicleId) ===
            String(
              appliedFilters.vehicleId
            )
        );

      return (
        selected?.vehicleNumber ||
        `Vehicle ${appliedFilters.vehicleId}`
      );

    }, [
      appliedFilters.vehicleId,
      vehicleOptions,
    ]);

  // ========================================
  // LOAD REPORT DATA
  //
  // Existing functionality preserved:
  //
  // - Initial report load.
  // - Manual report refresh.
  // - Automatic report refresh.
  // - Report refresh after sales changes.
  //
  // Updated:
  //
  // - Centralized API service.
  // - Ignore cancelled requests.
  // - Ignore outdated responses.
  // - Preserve previous data on failed
  //   background refresh.
  // - Prevent overlapping requests.
  // ========================================

  const loadReport =
    useCallback(

      async (
        {
          background = false,
        } = {}
      ) => {

        if (!mountedRef.current) {
          return;
        }

        // Prevent overlapping automatic
        // refresh requests.

        if (
          background &&
          requestRef.current
        ) {
          return;
        }

        // Cancel an older report request
        // before loading a new selection.

        requestRef.current?.abort();

        const controller =
          new AbortController();

        requestRef.current =
          controller;

        const requestId =
          ++requestIdRef.current;

        const requestedFilters = {
          ...appliedFilters,
        };

        // ==================================
        // LOADING STATE
        // ==================================

        if (background) {

          setRefreshing(true);

        } else {

          setLoading(true);

          setRefreshing(false);

          setReport(null);

          setLoadedFilters(null);
        }

        setError("");

        setExportError("");

        // ==================================
        // RETRIEVE AUTHORITATIVE REPORT
        // ==================================

        try {

          const result =
            await getReport(
              requestedFilters,

              controller.signal
            );

          if (
            !mountedRef.current ||

            controller.signal.aborted ||

            requestId !==
              requestIdRef.current
          ) {
            return;
          }

          // Preserve all original report
          // financial and operational data.

          setReport(result);

          setLoadedFilters(
            requestedFilters
          );

          // ==================================
          // MERGE ANY ADDITIONAL VEHICLE
          // OPTIONS PROVIDED BY THE REPORT
          //
          // Never replace the complete
          // historical vehicle list.
          // ==================================

          if (
            Array.isArray(result.vehicles)
          ) {

            const reportVehicles =
              normalizeVehicleOptions(
                result.vehicles
              );

            setVehicles((previous) => {

              const merged =
                new Map();

              for (
                const vehicle of previous
              ) {

                merged.set(
                  vehicle.vehicleId,

                  vehicle
                );
              }

              for (
                const vehicle of reportVehicles
              ) {

                merged.set(
                  vehicle.vehicleId,

                  vehicle
                );
              }

              return normalizeVehicleOptions(
                Array.from(
                  merged.values()
                )
              );
            });
          }

        } catch (err) {

          if (
            mountedRef.current &&

            !controller.signal.aborted &&

            requestId ===
              requestIdRef.current &&

            err?.name !== "AbortError"
          ) {

            setError(
              err?.message ||
              "Unable to retrieve the sales report."
            );
          }

        } finally {

          if (
            mountedRef.current &&

            requestId ===
              requestIdRef.current
          ) {

            requestRef.current =
              null;

            setLoading(false);

            setRefreshing(false);
          }
        }

      },

      [appliedFilters]
    );

  // ========================================
  // INITIAL LOAD AND AUTOMATIC REFRESH
  //
  // Refresh today's reports every
  // 15 seconds while the page is visible.
  //
  // Historical reports are manually
  // refreshable.
  //
  // refreshVersion allows the parent
  // dashboard to trigger updated reports
  // after bill creation or payment changes.
  //
  // Cleanup cancels outstanding requests
  // when leaving the Daily Reports tab.
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    loadReport();

    function refreshIfVisible() {

      if (
        document.visibilityState ===
          "visible" &&

        appliedFilters.toDate ===
          todayInSriLanka() &&

        !exportingRef.current
      ) {

        loadReport({
          background: true,
        });
      }
    }

    const timer =
      window.setInterval(
        refreshIfVisible,

        REPORT_REFRESH_INTERVAL
      );

    // Refresh when returning to today's
    // report after leaving the browser tab.

    window.addEventListener(
      "focus",

      refreshIfVisible
    );

    document.addEventListener(
      "visibilitychange",

      refreshIfVisible
    );

    return () => {

      mountedRef.current = false;

      requestRef.current?.abort();

      requestRef.current =
        null;

      requestIdRef.current += 1;

      window.clearInterval(timer);

      window.removeEventListener(
        "focus",

        refreshIfVisible
      );

      document.removeEventListener(
        "visibilitychange",

        refreshIfVisible
      );
    };

  }, [
    loadReport,

    refreshVersion,

    appliedFilters.toDate,
  ]);

  // ========================================
  // APPLY NEW REPORT FILTERS
  //
  // Immediately invalidate the old
  // report so that it cannot be exported
  // using newly selected date metadata.
  // ========================================

  function commitFilters(next) {

    const validated =
      validateFilters(next);

    setFilterError("");

    setExportError("");

    setExportSuccess("");

    setFilters(validated);

    // If the same filters are applied
    // again, simply refresh their data.

    if (
      filtersMatch(
        validated,
        appliedFilters
      )
    ) {

      loadReport();

      return;
    }

    // Cancel old requests immediately.

    requestRef.current?.abort();

    requestRef.current =
      null;

    requestIdRef.current += 1;

    setLoading(true);

    setRefreshing(false);

    setReport(null);

    setLoadedFilters(null);

    setError("");

    setAppliedFilters(validated);
  }

  // ========================================
  // QUICK DATE FILTERS
  //
  // Uses centralized date preset helper.
  //
  // Existing filters:
  //
  // TODAY
  // YESTERDAY
  // LAST_7_DAYS
  // THIS_MONTH
  //
  // Additional filters:
  //
  // LAST_30_DAYS
  // LAST_MONTH
  //
  // Existing vehicle selection remains
  // unchanged when selecting a date preset.
  // ========================================

  function applyPreset(preset) {

    if (exportingRef.current) {
      return;
    }

    try {

      const range =
        getReportDateRange(preset);

      const next = {
        ...filters,

        fromDate:
          range.fromDate,

        toDate:
          range.toDate,
      };

      commitFilters(next);

    } catch (err) {

      setFilterError(
        err?.message ||
        "Unable to apply the selected date range."
      );
    }
  }

  // ========================================
  // APPLY CUSTOM REPORT FILTERS
  // ========================================

  function applyFilters(event) {

    event.preventDefault();

    if (exportingRef.current) {
      return;
    }

    setFilterError("");

    setExportError("");

    setExportSuccess("");

    try {

      commitFilters(filters);

    } catch (err) {

      setFilterError(
        err?.message ||
        "Invalid report filters."
      );
    }
  }

  // ========================================
  // RESET FILTERS
  //
  // Existing reset behavior preserved:
  //
  // From Date = Today
  // To Date = Today
  // Vehicle = All Authorized Vehicles
  // ========================================

  function resetFilters() {

    if (exportingRef.current) {
      return;
    }

    const today =
      todayInSriLanka();

    const next = {
      fromDate: today,

      toDate: today,

      vehicleId: "",
    };

    try {

      commitFilters(next);

    } catch (err) {

      setFilterError(
        err?.message ||
        "Unable to reset report filters."
      );
    }
  }

  // ========================================
  // CHECK WHETHER FILTERS HAVE CHANGED
  //
  // Unapplied filters are not used to
  // label existing report results.
  // ========================================

  const filtersChanged =
    !filtersMatch(
      filters,

      appliedFilters
    );

  // ========================================
  // VERIFY CURRENT REPORT
  //
  // The displayed report must belong to
  // the actual applied filter selection.
  // ========================================

  const reportMatchesFilters =
    Boolean(report) &&

    filtersMatch(
      loadedFilters,

      appliedFilters
    );

  // ========================================
  // REPORT DISPLAY VEHICLE
  //
  // Prefer the backend vehicle name.
  //
  // Fall back to the applied vehicle
  // option rather than an unrelated
  // currently selected lorry.
  // ========================================

  const reportVehicleNumber =
    appliedFilters.vehicleId === ""
      ? "All Authorized Vehicles"

      : (
          report?.vehicleNumber ||
          appliedVehicleNumber
        );

  // ========================================
  // EXPORT ELIGIBILITY
  //
  // Export only the latest successfully
  // loaded report for the applied filters.
  //
  // Do not export:
  //
  // - Missing report data.
  // - Failed report responses.
  // - Older report selections.
  // - Unapplied filter selections.
  // - Reports currently being refreshed.
  // ========================================

  const canExport =
    Boolean(report) &&

    reportMatchesFilters &&

    !filtersChanged &&

    !loading &&

    !refreshing &&

    !error &&

    !exporting;

  // ========================================
  // EXPORT REPORT ACTIONS
  //
  // NEW:
  //
  // Uses salesReportExport.js.
  //
  // PDF:
  //
  // exportSalesReportPdf()
  //
  // CSV:
  //
  // exportSalesReportCsv()
  //
  // Export data comes directly from the
  // loaded Spring Boot report response.
  //
  // No additional financial calculations,
  // invoice creation or database updates.
  // ========================================

  async function exportReport(type) {

    if (
      !canExport ||
      exportingRef.current
    ) {
      return;
    }

    const selectedFormat =
      String(type)
        .trim()
        .toUpperCase();

    if (
      !["PDF", "CSV"].includes(
        selectedFormat
      )
    ) {

      setExportError(
        "Unsupported report export format."
      );

      return;
    }

    exportingRef.current = true;

    setExporting(selectedFormat);

    setExportError("");

    setExportSuccess("");

    try {

      // ==================================
      // PRESERVE ACTUAL REPORT METADATA
      //
      // Never use unapplied form values
      // when generating the export.
      // ==================================

      const exportOptions = {

        fromDate:
          report.fromDate ??
          appliedFilters.fromDate,

        toDate:
          report.toDate ??
          appliedFilters.toDate,

        vehicleId:
          appliedFilters.vehicleId ||
          null,

        vehicleNumber:
          reportVehicleNumber,

        managerName:
          report.salesRepresentativeName ??
          report.managerName ??
          managerName,
      };

      // ==================================
      // REPORT SNAPSHOT
      //
      // Only metadata is supplemented.
      // All financial values and report
      // arrays remain unchanged.
      // ==================================

      const exportData = {

        ...report,

        fromDate:
          exportOptions.fromDate,

        toDate:
          exportOptions.toDate,

        vehicleNumber:
          exportOptions.vehicleNumber,
      };

      // ==================================
      // GENERATE SELECTED EXPORT
      // ==================================

      let filename;

      if (
        selectedFormat === "PDF"
      ) {

        filename =
          await exportSalesReportPdf(
            exportData,

            exportOptions
          );

      } else {

        filename =
          await exportSalesReportCsv(
            exportData,

            exportOptions
          );
      }

      if (
        mountedRef.current
      ) {

        setExportSuccess(
          `${selectedFormat} report generated successfully.` +

          (
            typeof filename === "string" &&
            filename

              ? ` File: ${filename}`

              : ""
          )
        );
      }

    } catch (err) {

      if (
        mountedRef.current
      ) {

        setExportError(
          err?.message ||
          "Unable to export the report."
        );
      }

    } finally {

      exportingRef.current = false;

      if (
        mountedRef.current
      ) {

        setExporting("");
      }
    }
  }

  // ========================================
  // ACTIVE DATE PRESET
  //
  // Used only for highlighting the selected
  // preset button.
  // ========================================

  function isActivePreset(preset) {

    try {

      const range =
        getReportDateRange(preset);

      return (
        filters.fromDate ===
          range.fromDate &&

        filters.toDate ===
          range.toDate
      );

    } catch {

      return false;
    }
  }

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section className="space-y-6">

      {/* ================================== */}
      {/* HEADER */}
      {/* ================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h2 className="flex items-center gap-3 font-serif text-2xl font-bold text-[#17265B]">

            <ClipboardList
              size={25}

              className="text-[#3654FF]"
            />

            Daily Sales Reports

          </h2>

          <p className="mt-2 text-sm text-slate-500">

            Monitor recorded sales,
            confirmed payments,
            product performance and
            historical vehicle operations.

          </p>

        </div>

        <button
          type="button"

          onClick={() => {

            setExportSuccess("");

            loadReport({
              background: true,
            });
          }}

          disabled={
            loading ||
            refreshing ||
            Boolean(exporting)
          }

          className={buttonClass}
        >

          <RefreshCw
            size={17}

            className={
              refreshing
                ? "animate-spin"
                : ""
            }
          />

          {refreshing
            ? "Refreshing..."
            : "Refresh Report"}

        </button>

      </div>

      {/* ================================== */}
      {/* REPORT FILTERS */}
      {/* ================================== */}

      <form
        onSubmit={applyFilters}

        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >

        {/* ================================== */}
        {/* QUICK DATE PRESETS */}
        {/* ================================== */}

        <div className="flex flex-wrap gap-2">

          {[
            ["TODAY", "Today"],

            ["YESTERDAY", "Yesterday"],

            ["LAST_7_DAYS", "Last 7 Days"],

            ["LAST_30_DAYS", "Last 30 Days"],

            ["THIS_MONTH", "This Month"],

            ["LAST_MONTH", "Last Month"],

          ].map(([value, label]) => {

            const active =
              isActivePreset(value);

            return (

              <button
                key={value}

                type="button"

                onClick={() =>
                  applyPreset(value)
                }

                disabled={
                  Boolean(exporting)
                }

                aria-pressed={active}

                className={
                  "rounded-lg border px-4 py-2 " +
                  "text-sm font-bold " +
                  "disabled:opacity-50 " +

                  (
                    active

                      ? (
                          "border-[#3654FF] " +
                          "bg-[#3654FF] text-white"
                        )

                      : (
                          "border-blue-100 " +
                          "bg-blue-50 " +
                          "text-[#3654FF] " +
                          "hover:bg-blue-100"
                        )
                  )
                }
              >

                {label}

              </button>

            );
          })}

        </div>

        {/* ================================== */}
        {/* DATE AND VEHICLE FILTERS */}
        {/* ================================== */}

        <div className="mt-5 grid gap-4 lg:grid-cols-3">

          {/* FROM DATE */}

          <div>

            <label
              htmlFor="report-from-date"

              className="mb-2 flex items-center gap-2 text-sm font-bold"
            >

              <CalendarDays size={16} />

              From Date

            </label>

            <input
              id="report-from-date"

              type="date"

              max={todayInSriLanka()}

              value={filters.fromDate}

              onChange={(event) => {

                setFilterError("");

                setExportSuccess("");

                setFilters((old) => ({

                  ...old,

                  fromDate:
                    event.target.value,
                }));
              }}

              disabled={
                Boolean(exporting)
              }

              className={inputClass}

              required
            />

          </div>

          {/* TO DATE */}

          <div>

            <label
              htmlFor="report-to-date"

              className="mb-2 flex items-center gap-2 text-sm font-bold"
            >

              <CalendarDays size={16} />

              To Date

            </label>

            <input
              id="report-to-date"

              type="date"

              max={todayInSriLanka()}

              min={
                filters.fromDate ||
                undefined
              }

              value={filters.toDate}

              onChange={(event) => {

                setFilterError("");

                setExportSuccess("");

                setFilters((old) => ({

                  ...old,

                  toDate:
                    event.target.value,
                }));
              }}

              disabled={
                Boolean(exporting)
              }

              className={inputClass}

              required
            />

          </div>

          {/* VEHICLE FILTER */}

          <div>

            <label
              htmlFor="report-vehicle"

              className="mb-2 flex items-center gap-2 text-sm font-bold"
            >

              <Truck size={16} />

              Vehicle

            </label>

            <select
              id="report-vehicle"

              value={
                filters.vehicleId
              }

              onChange={(event) => {

                setFilterError("");

                setExportSuccess("");

                setFilters((old) => ({

                  ...old,

                  vehicleId:
                    event.target.value,
                }));
              }}

              disabled={
                Boolean(exporting)
              }

              className={inputClass}
            >

              <option value="">

                All Authorized Vehicles

              </option>

              {/* PRESERVE SELECTED FILTER */}

              {filters.vehicleId !== "" &&

                !vehicleOptions.some(
                  (vehicle) =>
                    String(
                      vehicle.vehicleId
                    ) ===
                    String(
                      filters.vehicleId
                    )
                ) && (

                <option
                  value={
                    filters.vehicleId
                  }
                >

                  Vehicle {filters.vehicleId}

                </option>

              )}

              {/* AUTHORIZED VEHICLES */}

              {vehicleOptions.map(
                (vehicle) => (

                  <option
                    key={
                      vehicle.vehicleId
                    }

                    value={
                      String(
                        vehicle.vehicleId
                      )
                    }
                  >

                    {vehicle.vehicleNumber ||
                      `Vehicle ${vehicle.vehicleId}`}

                  </option>

                )
              )}

            </select>

            {vehiclesLoading && (

              <p className="mt-2 text-xs text-slate-500">

                Loading historical vehicles...

              </p>

            )}

          </div>

        </div>

        {/* ================================== */}
        {/* FILTER BUTTONS */}
        {/* ================================== */}

        <div className="mt-5 flex flex-wrap gap-3">

          <button
            type="submit"

            disabled={
              Boolean(exporting)
            }

            className={buttonClass}
          >

            Apply Filters

          </button>

          <button
            type="button"

            onClick={resetFilters}

            disabled={
              Boolean(exporting)
            }

            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >

            Reset Filters

          </button>

        </div>

        {/* ================================== */}
        {/* UNAPPLIED FILTER INFORMATION */}
        {/* ================================== */}

        {filtersChanged && (

          <p
            role="status"

            className="mt-3 text-xs text-amber-700"
          >

            Filters have changed.
            Select Apply Filters to
            generate the updated report.

            Export is disabled until
            the new filters are applied.

          </p>

        )}

        {/* ================================== */}
        {/* FILTER ERROR */}
        {/* ================================== */}

        {filterError && (

          <p
            role="alert"

            className="mt-3 text-sm text-red-600"
          >

            {filterError}

          </p>

        )}

        {/* ================================== */}
        {/* VEHICLE OPTIONS ERROR */}
        {/* ================================== */}

        {vehicleError && (

          <div
            role="alert"

            className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
          >

            <p>
              {vehicleError}
            </p>

            <button
              type="button"

              onClick={loadVehicles}

              disabled={
                vehiclesLoading
              }

              className="mt-2 font-bold underline disabled:opacity-50"
            >

              {vehiclesLoading
                ? "Loading Vehicles..."
                : "Retry Vehicle Options"}

            </button>

          </div>

        )}

      </form>

      {/* ================================== */}
      {/* LOADING */}
      {/* ================================== */}

      {loading && (

        <div
          role="status"

          className="flex items-center justify-center gap-3 rounded-2xl bg-white py-16 text-slate-500"
        >

          <Loader2
            size={23}

            className="animate-spin"
          />

          Loading sales report...

        </div>

      )}

      {/* ================================== */}
      {/* REPORT ERROR */}
      {/* ================================== */}

      {error && (

        <div
          role="alert"

          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >

          <AlertCircle
            size={20}

            className="shrink-0"
          />

          <div>

            <p>
              {error}
            </p>

            {report &&
              reportMatchesFilters && (

              <p className="mt-2">

                Previously retrieved data
                is displayed below.

                Refresh successfully
                before exporting.

              </p>

            )}

            <button
              type="button"

              onClick={() =>
                loadReport()
              }

              disabled={
                loading ||
                Boolean(exporting)
              }

              className="mt-2 font-bold underline disabled:opacity-50"
            >

              Retry Report

            </button>

          </div>

        </div>

      )}

      {/* ================================== */}
      {/* COMPLETE REPORT CONTENT */}
      {/* ================================== */}

      {!loading &&

        report &&

        reportMatchesFilters && (

        <>

          {/* ================================== */}
          {/* REPORT PERIOD AND EXPORT BUTTONS */}
          {/* ================================== */}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">

            <div>

              <p className="text-sm font-bold">

                Reporting Period

              </p>

              <p className="mt-1 text-sm text-slate-600">

                {report.fromDate}

                {" — "}

                {report.toDate}

              </p>

              <p className="mt-1 text-xs text-slate-500">

                {reportVehicleNumber}

              </p>

              <p className="mt-1 text-xs text-slate-500">

                Updated:{" "}

                {displayDateTime(
                  report.generatedAt
                )}

              </p>

              {refreshing && (

                <p
                  role="status"

                  className="mt-2 flex items-center gap-2 text-xs text-[#3654FF]"
                >

                  <RefreshCw
                    size={13}

                    className="animate-spin"
                  />

                  Retrieving latest report data...

                </p>

              )}

              {error && (

                <p className="mt-2 text-xs font-semibold text-amber-700">

                  Report data may be outdated.

                </p>

              )}

            </div>

            {/* ================================== */}
            {/* EXPORT ACTIONS */}
            {/* ================================== */}

            <div className="flex flex-wrap gap-3">

              {/* PDF EXPORT */}

              <button
                type="button"

                onClick={() =>
                  exportReport("PDF")
                }

                disabled={!canExport}

                className={buttonClass}
              >

                {exporting === "PDF" ? (

                  <Loader2
                    size={16}

                    className="animate-spin"
                  />

                ) : (

                  <Download size={16} />

                )}

                {exporting === "PDF"
                  ? "Generating PDF..."
                  : "Export PDF"}

              </button>

              {/* CSV EXPORT */}

              <button
                type="button"

                onClick={() =>
                  exportReport("CSV")
                }

                disabled={!canExport}

                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >

                {exporting === "CSV" ? (

                  <Loader2
                    size={16}

                    className="animate-spin"
                  />

                ) : (

                  <FileSpreadsheet
                    size={16}
                  />

                )}

                {exporting === "CSV"
                  ? "Generating CSV..."
                  : "Export CSV"}

              </button>

            </div>

          </div>

          {/* ================================== */}
          {/* EXPORT ERROR */}
          {/* ================================== */}

          {exportError && (

            <div
              role="alert"

              className="flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
            >

              <AlertCircle
                size={18}

                className="shrink-0"
              />

              <p>
                {exportError}
              </p>

            </div>

          )}

          {/* ================================== */}
          {/* EXPORT SUCCESS */}
          {/* ================================== */}

          {exportSuccess && (

            <p
              role="status"

              className="break-words rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
            >

              {exportSuccess}

            </p>

          )}

          {/* ================================== */}
          {/* EXISTING SALES SUMMARY CARDS */}
          {/*
            Original component props preserved.

            All financial values come directly
            from the backend report response.
          */}
          {/* ================================== */}

          <SalesReportSummaryCards

            summary={
              report.summary
            }

            paymentSummary={
              report.paymentSummary
            }

            creditSummary={
              report.creditSummary
            }

          />

          {/* ================================== */}
          {/* EXISTING SALES PERFORMANCE CHART */}
          {/*
            Daily and hourly sales data.

            No frontend-generated example
            data is introduced.
          */}
          {/* ================================== */}

          <SalesPerformanceChart

            dailySales={
              report.dailySales
            }

            hourlySales={
              report.hourlySales
            }

          />

          {/* ================================== */}
          {/* EXISTING PAYMENT BREAKDOWN */}
          {/*
            Preserve separate:

            Cash collections.
            Credit sales.
            Confirmed bank transfers.
            Cleared cheques.
            Outstanding balances.

            Payment verification remains
            under the existing Admin workflow.
          */}
          {/* ================================== */}

          <SalesPaymentBreakdown

            paymentBreakdown={
              report.paymentBreakdown
            }

            paymentSummary={
              report.paymentSummary
            }

          />

          {/* ================================== */}
          {/* EXISTING PRODUCT PERFORMANCE */}
          {/*
            Original sales quantities and
            saved invoice prices.

            No current wholesale repricing.
          */}
          {/* ================================== */}

          <SalesProductReportTable

            products={
              report.productSales
            }

            bestSellingProducts={
              report.bestSellingProducts
            }

          />

          {/* ================================== */}
          {/* EXISTING OPERATIONS REPORT */}
          {/*
            Wholesale orders.
            Wholesale delivery performance.
            Outstanding credit.
            Historical vehicle performance.

            Existing component props unchanged.
          */}
          {/* ================================== */}

          <SalesOperationsReport

            wholesaleSummary={
              report.wholesaleSummary
            }

            creditSummary={
              report.creditSummary
            }

            vehicleSales={
              report.vehicleSales
            }

          />

          {/* ================================== */}
          {/* EXISTING RECENT INVOICES */}
          {/*
            Selecting an invoice invokes
            the existing dashboard callback.

            The parent dashboard handles
            navigation to the saved invoice.
          */}
          {/* ================================== */}

          <RecentInvoices

            invoices={
              report.recentInvoices
            }

            onViewInvoice={
              onViewInvoice
            }

            onViewInvoiceHistory={
              onViewInvoiceHistory
            }

          />

          {/* ================================== */}
          {/* REPORTING INFORMATION */}
          {/* ================================== */}

          <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500">

            Sales revenue is based on
            recorded sales.

            Confirmed payment collections
            are reported separately.

            Outstanding balances represent
            current unpaid amounts for
            invoices created within the
            selected period.

            Product analysis covers direct
            sales invoice items.

            Historical wholesale sales
            attribution depends on recorded
            vehicle sessions.

            Report dates and times follow
            the Asia/Colombo business timezone.

          </p>

        </>

      )}

    </section>
  );
}