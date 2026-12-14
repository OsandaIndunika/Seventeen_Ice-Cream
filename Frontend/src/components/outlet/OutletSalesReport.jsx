
import {
    useId,
    useMemo,
    useState,
  } from "react";
  
  import {
    ChartNoAxesCombined,
    LayoutDashboard,
    ChartColumnIncreasing,
    CalendarDays,
    CalendarRange,
    Store,
    RefreshCw,
    Loader2,
    AlertCircle,
    CheckCircle2,
    Clock3,
    Filter,
    RotateCcw,
    Info,
    Package,
    IceCreamCone,
    ArrowRight,
  } from "lucide-react";
  
  // =====================================================
  // EXISTING REPORT COMPONENTS
  // =====================================================
  
  import OutletSalesSummaryCards
    from "./OutletSalesSummaryCards";
  
  import OutletBestSellingProducts
    from "./OutletBestSellingProducts";
  
  import OutletProductSalesChart
    from "./OutletProductSalesChart";
  
  import OutletDailyReports
    from "./OutletDailyReports";
  
  // =====================================================
  // EXISTING REPORT HOOK
  // =====================================================
  
  import useOutletSalesReport, {
    OUTLET_REPORT_PRESETS,
  } from "../../hooks/useOutletSalesReport";
  
  // =====================================================
  // EXISTING API HELPERS
  // =====================================================
  
  import {
    getColomboToday,
    OUTLET_REPORT_TIME_ZONE,
  } from "../../services/outletSalesReportApi";
  
  // =====================================================
  // REPORT CONFIGURATION
  // =====================================================
  
  const DEFAULT_AUTO_REFRESH_MS = 30000;
  
  const MAX_CHART_PRODUCTS = 10;
  
  // =====================================================
  // REPORT TABS
  // =====================================================
  
  const REPORT_TABS = Object.freeze({
    OVERVIEW: "OVERVIEW",
  
    PRODUCTS: "PRODUCTS",
  
    DAILY: "DAILY",
  });
  
  const TAB_OPTIONS = [
    {
      value: REPORT_TABS.OVERVIEW,
  
      label: "Sales Overview",
  
      icon: LayoutDashboard,
    },
  
    {
      value: REPORT_TABS.PRODUCTS,
  
      label: "Product Performance",
  
      icon: ChartColumnIncreasing,
    },
  
    {
      value: REPORT_TABS.DAILY,
  
      label: "Daily Reports",
  
      icon: CalendarDays,
    },
  ];
  
  // =====================================================
  // DATE RANGE PRESETS
  // =====================================================
  
  const PRESET_OPTIONS = [
    {
      value: OUTLET_REPORT_PRESETS.TODAY,
  
      label: "Today",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.YESTERDAY,
  
      label: "Yesterday",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.LAST_7_DAYS,
  
      label: "Last 7 Days",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.LAST_30_DAYS,
  
      label: "Last 30 Days",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.THIS_MONTH,
  
      label: "This Month",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.LAST_MONTH,
  
      label: "Last Month",
    },
  
    {
      value: OUTLET_REPORT_PRESETS.CUSTOM,
  
      label: "Custom Range",
    },
  ];
  
  // =====================================================
  // COMMON HELPERS
  // =====================================================
  
  function nullableNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      typeof value === "boolean" ||
      String(value).trim() === ""
    ) {
      return null;
    }
  
    const number = Number(value);
  
    return Number.isFinite(number)
      ? number
      : null;
  }
  
  function formatQuantity(value) {
    const number =
      nullableNumber(value);
  
    if (number === null) {
      return "—";
    }
  
    return number.toLocaleString("en-LK", {
      maximumFractionDigits: 3,
    });
  }
  
  function formatMoney(value) {
    const number =
      nullableNumber(value);
  
    if (number === null) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
  
      maximumFractionDigits: 2,
    })}`;
  }
  
  // =====================================================
  // BUSINESS DATE HELPERS
  // =====================================================
  
  function isValidDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }
  
    const date = new Date(
      `${value}T00:00:00Z`
    );
  
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }
  
  function formatDate(value) {
    if (!isValidDate(value)) {
      return "—";
    }
  
    const [
      year,
      month,
      day,
    ] = value.split("-");
  
    return `${day}/${month}/${year}`;
  }
  
  function formatDateRange(
    fromDate,
    toDate
  ) {
    if (
      !isValidDate(fromDate) ||
      !isValidDate(toDate)
    ) {
      return "Date range unavailable";
    }
  
    if (fromDate === toDate) {
      return formatDate(fromDate);
    }
  
    return (
      `${formatDate(fromDate)} – ` +
      `${formatDate(toDate)}`
    );
  }
  
  // =====================================================
  // DATE AND TIME FORMATTING
  //
  // Spring Boot LocalDateTime values are treated
  // as existing Asia/Colombo local timestamps.
  //
  // Offset-aware timestamps are converted into
  // Asia/Colombo.
  // =====================================================
  
  function formatDateTime(value) {
    if (!value) {
      return "—";
    }
  
    const raw = String(value);
  
    const localMatch = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/
    );
  
    if (localMatch) {
      const [
        ,
        year,
        month,
        day,
        hour,
        minute,
      ] = localMatch;
  
      const hours =
        Number(hour);
  
      const period =
        hours >= 12
          ? "PM"
          : "AM";
  
      return (
        `${day}/${month}/${year}, ` +
        `${hours % 12 || 12}:${minute} ${period}`
      );
    }
  
    const date = new Date(raw);
  
    if (Number.isNaN(date.getTime())) {
      return raw;
    }
  
    return new Intl.DateTimeFormat(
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
  
        hour:
          "2-digit",
  
        minute:
          "2-digit",
  
        hour12:
          true,
      }
    ).format(date);
  }
  
  // =====================================================
  // GET PRESET DISPLAY LABEL
  // =====================================================
  
  function getPresetLabel(value) {
    return (
      PRESET_OPTIONS.find(
        (option) =>
          option.value === value
      )?.label ||
      "Selected Period"
    );
  }
  
  // =====================================================
  // AUTO REFRESH VALIDATION
  //
  // 0 disables automatic refresh.
  // Minimum supported interval is 15 seconds.
  // =====================================================
  
  function normalizeAutoRefreshMs(value) {
    const interval = Number(value);
  
    if (
      !Number.isFinite(interval) ||
      interval < 15000 ||
      interval > 2147483647
    ) {
      return 0;
    }
  
    return Math.floor(interval);
  }
  
  // =====================================================
  // REUSABLE STATUS INDICATOR
  // =====================================================
  
  function ReportStatus({
    loading,
    refreshing,
    error,
    isStale,
    hasReport,
  }) {
    if (loading) {
      return (
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700">
  
          <Loader2
            size={14}
            className="animate-spin"
          />
  
          Loading Report
        </div>
      );
    }
  
    if (refreshing) {
      return (
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700">
  
          <RefreshCw
            size={14}
            className="animate-spin"
          />
  
          Refreshing
        </div>
      );
    }
  
    if (isStale) {
      return (
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
  
          <AlertCircle size={14} />
  
          Outdated Report
        </div>
      );
    }
  
    if (error) {
      return (
        <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
  
          <AlertCircle size={14} />
  
          Report Unavailable
        </div>
      );
    }
  
    if (hasReport) {
      return (
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
  
          <CheckCircle2 size={14} />
  
          Report Loaded
        </div>
      );
    }
  
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
  
        <Info size={14} />
  
        No Report
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE REPORT LOADING COMPONENT
  // =====================================================
  
  function ReportLoading() {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"
      >
  
        <div className="rounded-full bg-blue-50 p-5">
  
          <Loader2
            size={38}
            className="animate-spin text-blue-600"
          />
        </div>
  
        <h3 className="mt-5 text-lg font-semibold text-slate-800">
          Loading Outlet Sales Report
        </h3>
  
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
          Retrieving recorded sales, revenue,
          product rankings and daily sales
          information.
        </p>
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE REPORT ERROR COMPONENT
  // =====================================================
  
  function ReportError({
    error,
    onRetry,
    busy,
  }) {
    return (
      <div
        role="alert"
        className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-red-100 bg-white p-6 text-center shadow-sm"
      >
  
        <div className="rounded-full bg-red-50 p-5">
  
          <AlertCircle
            size={38}
            className="text-red-500"
          />
        </div>
  
        <h3 className="mt-5 text-lg font-semibold text-slate-900">
          Unable to Load Sales Report
        </h3>
  
        <p className="mt-2 max-w-lg break-words text-sm leading-6 text-slate-500">
          {error ||
            "The sales report could not be loaded."}
        </p>
  
        <button
          type="button"
          onClick={onRetry}
          disabled={
            busy ||
            typeof onRetry !== "function"
          }
          className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
  
          <RefreshCw
            size={17}
            className={
              busy
                ? "animate-spin"
                : ""
            }
          />
  
          Try Again
        </button>
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE EMPTY REPORT COMPONENT
  // =====================================================
  
  function EmptyReport({
    onRefresh,
    busy,
  }) {
    return (
      <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
  
        <div className="rounded-full bg-slate-100 p-5">
  
          <ChartNoAxesCombined
            size={38}
            className="text-slate-400"
          />
        </div>
  
        <h3 className="mt-5 text-lg font-semibold text-slate-800">
          No Sales Report Available
        </h3>
  
        <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
          No report has been loaded. Select
          a reporting period or refresh
          the report.
        </p>
  
        <button
          type="button"
          onClick={onRefresh}
          disabled={
            busy ||
            typeof onRefresh !== "function"
          }
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
  
          <RefreshCw size={16} />
  
          Refresh Report
        </button>
      </div>
    );
  }
  
  // =====================================================
  // PRODUCT CATEGORY SUMMARY
  //
  // Uses recorded summary quantities only.
  //
  // Quantities are not obtained by adding the
  // limited best-selling product ranking lists.
  // =====================================================
  
  function ProductCategorySummary({
    summary,
  }) {
    const packagedQuantity =
      nullableNumber(
        summary?.totalPackagedQuantity ??
        summary?.packagedQuantitySold ??
        summary?.packagedQuantity
      );
  
    const servingQuantity =
      nullableNumber(
        summary?.totalServingQuantity ??
        summary?.servingQuantitySold ??
        summary?.servingQuantity
      );
  
    const totalQuantity =
      packagedQuantity !== null &&
      servingQuantity !== null
        ? packagedQuantity +
          servingQuantity
        : null;
  
    const canCalculateShare =
      packagedQuantity !== null &&
      servingQuantity !== null &&
      packagedQuantity >= 0 &&
      servingQuantity >= 0 &&
      totalQuantity > 0;
  
    const packagedShare =
      canCalculateShare
        ? packagedQuantity /
          totalQuantity *
          100
        : null;
  
    const servingShare =
      canCalculateShare
        ? servingQuantity /
          totalQuantity *
          100
        : null;
  
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
        <div>
  
          <h3 className="text-lg font-bold text-slate-900">
            Product Sales Distribution
          </h3>
  
          <p className="mt-1 text-sm text-slate-500">
            Packaged and serving ice cream
            quantities sold during the
            selected period.
          </p>
        </div>
  
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
  
          {/* PACKAGED PRODUCTS */}
  
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
  
            <div className="flex items-center gap-2 text-sm font-medium text-blue-700">
  
              <Package size={19} />
  
              Packaged Ice Cream
            </div>
  
            <p className="mt-3 text-2xl font-bold text-blue-900">
  
              {formatQuantity(
                packagedQuantity
              )}
            </p>
  
            <p className="mt-1 text-xs text-blue-700">
              Recorded units sold
            </p>
  
            {packagedShare !== null && (
              <p className="mt-3 text-sm font-semibold text-blue-700">
  
                {packagedShare.toFixed(1)}%
                {" of total units"}
              </p>
            )}
          </div>
  
          {/* SERVING PRODUCTS */}
  
          <div className="rounded-xl border border-orange-100 bg-orange-50 p-4">
  
            <div className="flex items-center gap-2 text-sm font-medium text-orange-700">
  
              <IceCreamCone size={19} />
  
              Serving Ice Cream
            </div>
  
            <p className="mt-3 text-2xl font-bold text-orange-900">
  
              {formatQuantity(
                servingQuantity
              )}
            </p>
  
            <p className="mt-1 text-xs text-orange-700">
              Recorded units sold
            </p>
  
            {servingShare !== null && (
              <p className="mt-3 text-sm font-semibold text-orange-700">
  
                {servingShare.toFixed(1)}%
                {" of total units"}
              </p>
            )}
          </div>
        </div>
  
        {/* SALES DISTRIBUTION BAR */}
  
        {canCalculateShare ? (
          <div className="mt-5 space-y-3">
  
            <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-100">
  
              <div
                className="bg-blue-500 transition-all duration-300"
                style={{
                  width: `${packagedShare}%`,
                }}
                aria-label={`Packaged products: ${packagedShare.toFixed(1)} percent`}
              />
  
              <div
                className="bg-orange-500 transition-all duration-300"
                style={{
                  width: `${servingShare}%`,
                }}
                aria-label={`Serving products: ${servingShare.toFixed(1)} percent`}
              />
            </div>
  
            <div className="flex flex-wrap justify-center gap-5 text-xs text-slate-500">
  
              <div className="flex items-center gap-2">
  
                <span className="h-3 w-3 rounded-sm bg-blue-500" />
  
                Packaged
              </div>
  
              <div className="flex items-center gap-2">
  
                <span className="h-3 w-3 rounded-sm bg-orange-500" />
  
                Serving
              </div>
            </div>
          </div>
  
        ) : totalQuantity === 0 &&
            packagedQuantity === 0 &&
            servingQuantity === 0 ? (
  
          <p className="mt-4 text-sm text-slate-500">
            No packaged or serving product
            sales were recorded during this
            period.
          </p>
  
        ) : (
  
          <p className="mt-4 text-xs leading-5 text-slate-500">
            Product distribution percentages
            are unavailable because valid
            quantities for both categories
            are required.
          </p>
        )}
  
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-400">
          Distribution is based on recorded
          quantities rather than revenue,
          profit or the number of scoops.
        </p>
      </div>
    );
  }
  
  // =====================================================
  // MAIN OUTLET SALES REPORT COMPONENT
  // =====================================================
  
  export default function OutletSalesReport({
    enabled = true,
  
    autoRefreshMs =
      DEFAULT_AUTO_REFRESH_MS,
  }) {
    // ===================================================
    // LOCAL UI STATE
    // ===================================================
  
    const [
      activeTab,
      setActiveTab,
    ] = useState(
      REPORT_TABS.OVERVIEW
    );
  
    const [
      autoRefreshEnabled,
      setAutoRefreshEnabled,
    ] = useState(
      normalizeAutoRefreshMs(
        autoRefreshMs
      ) > 0
    );
  
    // Unique IDs prevent conflicts when
    // multiple report components are mounted.
  
    const componentId = useId();
  
    const fromDateId =
      `${componentId}-from-date`;
  
    const toDateId =
      `${componentId}-to-date`;
  
    const autoRefreshId =
      `${componentId}-auto-refresh`;
  
    const reportContentId =
      `${componentId}-report-content`;
  
    // ===================================================
    // AUTO REFRESH CONFIGURATION
    // ===================================================
  
    const configuredRefreshMs =
      normalizeAutoRefreshMs(
        autoRefreshMs
      );
  
    const effectiveRefreshMs =
      autoRefreshEnabled
        ? configuredRefreshMs
        : 0;
  
    // ===================================================
    // SINGLE SHARED REPORT HOOK
    //
    // All child components receive data from
    // this hook.
    //
    // Do not initialize the hook separately
    // inside each report component.
    // ===================================================
  
    const {
      // Filter state
  
      filters,
  
      appliedFilters,
  
      filterError,
  
      hasUnappliedFilters,
  
      selectedCategory,
  
      // Filter actions
  
      updateFilter,
  
      applyFilters,
  
      resetFilters,
  
      changePreset,
  
      changeSortBy,
  
      changeProductLimit,
  
      changeCategory,
  
      // Report data
  
      report,
  
      hasReport,
  
      outlet,
  
      summary,
  
      dailySales,
  
      bestSellingProducts,
  
      bestSellingPackagedProducts,
  
      bestSellingServingProducts,
  
      visibleProducts,
  
      // Request state
  
      loading,
  
      refreshing,
  
      busy,
  
      error,
  
      isStale,
  
      // Timestamps
  
      generatedAt,
  
      lastUpdated,
  
      timeZone,
  
      // Request actions
  
      refresh,
  
      retry,
    } = useOutletSalesReport({
      enabled,
  
      autoRefreshMs:
        effectiveRefreshMs,
    });
  
    // ===================================================
    // BUSINESS DATE
    // ===================================================
  
    const today =
      getColomboToday();
  
    // ===================================================
    // REPORT PERIOD
    // ===================================================
  
    const displayedFromDate =
      report?.fromDate ??
      appliedFilters.fromDate;
  
    const displayedToDate =
      report?.toDate ??
      appliedFilters.toDate;
  
    const displayedDateRange =
      formatDateRange(
        displayedFromDate,
  
        displayedToDate
      );
  
    const appliedPresetLabel =
      getPresetLabel(
        appliedFilters.preset
      );
  
    // ===================================================
    // OUTLET INFORMATION
    // ===================================================
  
    const outletName =
      outlet?.outletName ??
      outlet?.name ??
      null;
  
    const outletId =
      outlet?.outletId ??
      outlet?.id ??
      null;
  
    const outletAddress =
      outlet?.outletAddress ??
      outlet?.address ??
      null;
  
    // ===================================================
    // SUMMARY INFORMATION
    // ===================================================
  
    const totalRevenue =
      nullableNumber(
        summary?.totalSalesRevenue ??
        summary?.totalRevenue ??
        summary?.totalSalesAmount
      );
  
    const totalBills =
      nullableNumber(
        summary?.totalBills ??
        summary?.billCount ??
        summary?.totalSales
      );
  
    // ===================================================
    // OVERVIEW PRODUCT CHART
    //
    // Uses the complete overall ranking list.
    // Does not use a selected category's
    // truncated ranking list.
    // ===================================================
  
    const overviewProducts =
      useMemo(() => {
        return Array.isArray(
          bestSellingProducts
        )
          ? bestSellingProducts
          : [];
      }, [
        bestSellingProducts,
      ]);
  
    // ===================================================
    // RANKING COUNTS
    //
    // These counts indicate returned ranking
    // entries, not all products sold.
    // ===================================================
  
    const rankingCounts =
      useMemo(() => {
        return {
          all:
            Array.isArray(
              bestSellingProducts
            )
              ? bestSellingProducts.length
              : 0,
  
          packaged:
            Array.isArray(
              bestSellingPackagedProducts
            )
              ? bestSellingPackagedProducts.length
              : 0,
  
          serving:
            Array.isArray(
              bestSellingServingProducts
            )
              ? bestSellingServingProducts.length
              : 0,
        };
      }, [
        bestSellingProducts,
  
        bestSellingPackagedProducts,
  
        bestSellingServingProducts,
      ]);
  
    // ===================================================
    // HANDLE DATE RANGE FORM
    // ===================================================
  
    function handleApplyFilters(event) {
      event.preventDefault();
  
      if (busy) {
        return;
      }
  
      applyFilters();
    }
  
    // ===================================================
    // HANDLE RESET FILTERS
    // ===================================================
  
    function handleResetFilters() {
      if (busy) {
        return;
      }
  
      resetFilters();
    }
  
    // ===================================================
    // HANDLE DATE PRESET SELECTION
    // ===================================================
  
    function handlePresetChange(value) {
      if (busy) {
        return;
      }
  
      changePreset(value);
    }
  
    // ===================================================
    // HANDLE REPORT TAB NAVIGATION
    // ===================================================
  
    function handleTabChange(value) {
      if (
        Object.values(
          REPORT_TABS
        ).includes(value)
      ) {
        setActiveTab(value);
      }
    }
  
    // ===================================================
    // HANDLE KEYBOARD TAB NAVIGATION
    // ===================================================
  
    function handleTabKeyDown(
      event,
      currentIndex
    ) {
      let nextIndex =
        currentIndex;
  
      switch (event.key) {
        case "ArrowRight":
  
          nextIndex =
            (
              currentIndex + 1
            ) % TAB_OPTIONS.length;
  
          break;
  
        case "ArrowLeft":
  
          nextIndex =
            (
              currentIndex -
              1 +
              TAB_OPTIONS.length
            ) % TAB_OPTIONS.length;
  
          break;
  
        case "Home":
  
          nextIndex = 0;
  
          break;
  
        case "End":
  
          nextIndex =
            TAB_OPTIONS.length - 1;
  
          break;
  
        default:
          return;
      }
  
      event.preventDefault();
  
      const nextTab =
        TAB_OPTIONS[nextIndex];
  
      setActiveTab(
        nextTab.value
      );
  
      document
        .getElementById(
          `${componentId}-tab-${nextTab.value}`
        )
        ?.focus();
    }
  
    // ===================================================
    // DERIVED STATUS
    // ===================================================
  
    const reportAvailable =
      Boolean(
        hasReport &&
        report
      );
  
    const fatalError =
      Boolean(
        error &&
        !reportAvailable
      );
  
    const reportLoading =
      loading;
  
    const lastUpdatedLabel =
      formatDateTime(
        lastUpdated
      );
  
    const generatedAtLabel =
      formatDateTime(
        generatedAt
      );
  
    // ===================================================
    // REPORT DISABLED
    //
    // All hooks are initialized before this return
    // to preserve React hook ordering.
    // ===================================================
  
    if (!enabled) {
      return null;
    }
  
    // ===================================================
    // MAIN USER INTERFACE
    // ===================================================
  
    return (
      <section className="space-y-6">
  
        {/* =============================================
            MAIN PAGE HEADER
        ============================================== */}
  
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
  
          <div className="flex items-start gap-4">
  
            <div className="shrink-0 rounded-2xl bg-blue-50 p-4 text-blue-700">
  
              <ChartNoAxesCombined size={30} />
            </div>
  
            <div>
  
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Outlet Sales Report
              </h1>
  
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Monitor outlet sales revenue,
                product performance, best-selling
                ice creams and daily sales
                information.
              </p>
  
              <div
                aria-live="polite"
                className="mt-3"
              >
  
                <ReportStatus
                  loading={loading}
  
                  refreshing={refreshing}
  
                  error={error}
  
                  isStale={isStale}
  
                  hasReport={
                    reportAvailable
                  }
                />
              </div>
            </div>
          </div>
  
          {/* MANUAL REFRESH */}
  
          <button
            type="button"
            onClick={refresh}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
  
            <RefreshCw
              size={18}
              className={
                busy
                  ? "animate-spin"
                  : ""
              }
            />
  
            {refreshing
              ? "Refreshing..."
              : loading
                ? "Loading..."
                : "Refresh Report"}
          </button>
        </div>
  
        {/* =============================================
            ASSIGNED OUTLET INFORMATION
        ============================================== */}
  
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
  
            {/* OUTLET DETAILS */}
  
            <div className="flex items-start gap-3">
  
              <div className="shrink-0 rounded-xl bg-violet-50 p-3 text-violet-700">
  
                <Store size={25} />
              </div>
  
              <div className="min-w-0">
  
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Assigned Outlet
                </p>
  
                <h2 className="mt-1 break-words text-lg font-bold text-slate-900">
  
                  {outletName ||
                    (
                      loading
                        ? "Loading outlet..."
                        : "Outlet information unavailable"
                    )}
                </h2>
  
                {outletId !== null && (
                  <p className="mt-1 text-xs text-slate-500">
  
                    Outlet ID: {outletId}
                  </p>
                )}
  
                {outletAddress && (
                  <p className="mt-1 break-words text-sm text-slate-500">
  
                    {outletAddress}
                  </p>
                )}
              </div>
            </div>
  
            {/* REPORT UPDATE INFORMATION */}
  
            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
  
              <div>
  
                <div className="flex items-center gap-2 text-xs text-slate-500">
  
                  <Clock3 size={14} />
  
                  Last Updated
                </div>
  
                <p className="mt-1 text-sm font-semibold text-slate-700">
  
                  {lastUpdatedLabel}
                </p>
              </div>
  
              <div>
  
                <div className="flex items-center gap-2 text-xs text-slate-500">
  
                  <CalendarDays size={14} />
  
                  Business Date
                </div>
  
                <p className="mt-1 text-sm font-semibold text-slate-700">
  
                  {formatDate(today)}
                </p>
              </div>
            </div>
          </div>
        </div>
  
        {/* =============================================
            DATE RANGE FILTERS
        ============================================== */}
  
        <form
          onSubmit={
            handleApplyFilters
          }
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
  
          {/* FILTER HEADER */}
  
          <div className="flex flex-wrap items-start justify-between gap-3">
  
            <div className="flex items-start gap-3">
  
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
  
                <CalendarRange size={22} />
              </div>
  
              <div>
  
                <h3 className="font-bold text-slate-900">
                  Reporting Period
                </h3>
  
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Select a date preset or enter
                  a custom date range.
                </p>
              </div>
            </div>
  
            {/* APPLIED DATE RANGE */}
  
            <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5">
  
              <p className="text-xs font-medium text-blue-600">
                Applied Reporting Period
              </p>
  
              <p className="mt-1 text-sm font-semibold text-blue-900">
  
                {displayedDateRange}
              </p>
            </div>
          </div>
  
          {/* DATE PRESET BUTTONS */}
  
          <div>
  
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Quick Date Selection
            </p>
  
            <div className="flex flex-wrap gap-2">
  
              {PRESET_OPTIONS.map(
                (option) => (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy}
                    aria-pressed={
                      filters.preset ===
                      option.value
                    }
                    onClick={() =>
                      handlePresetChange(
                        option.value
                      )
                    }
                    className={`rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      filters.preset ===
                      option.value
                        ? "bg-blue-600 text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                    }`}
                  >
  
                    {option.label}
                  </button>
                )
              )}
            </div>
          </div>
  
          {/* CUSTOM DATE INPUTS */}
  
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
  
            {/* FROM DATE */}
  
            <div>
  
              <label
                htmlFor={fromDateId}
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                From Date
              </label>
  
              <div className="relative">
  
                <CalendarDays
                  size={17}
                  className="pointer-events-none absolute left-3 top-3.5 text-slate-400"
                />
  
                <input
                  id={fromDateId}
  
                  type="date"
  
                  required
  
                  disabled={busy}
  
                  value={
                    filters.fromDate
                  }
  
                  max={
                    filters.toDate &&
                    filters.toDate < today
                      ? filters.toDate
                      : today
                  }
  
                  onChange={(event) =>
                    updateFilter(
                      "fromDate",
  
                      event.target.value
                    )
                  }
  
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>
  
            {/* TO DATE */}
  
            <div>
  
              <label
                htmlFor={toDateId}
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                To Date
              </label>
  
              <div className="relative">
  
                <CalendarDays
                  size={17}
                  className="pointer-events-none absolute left-3 top-3.5 text-slate-400"
                />
  
                <input
                  id={toDateId}
  
                  type="date"
  
                  required
  
                  disabled={busy}
  
                  value={
                    filters.toDate
                  }
  
                  min={
                    filters.fromDate ||
                    undefined
                  }
  
                  max={today}
  
                  onChange={(event) =>
                    updateFilter(
                      "toDate",
  
                      event.target.value
                    )
                  }
  
                  className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>
  
          {/* FILTER VALIDATION ERROR */}
  
          {filterError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
  
              <AlertCircle
                size={19}
                className="shrink-0"
              />
  
              <p>{filterError}</p>
            </div>
          )}
  
          {/* UNAPPLIED FILTER WARNING */}
  
          {hasUnappliedFilters && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
  
              <Info
                size={19}
                className="mt-0.5 shrink-0"
              />
  
              <p>
                You have unapplied filter changes.
                Select Apply Filters to load
                the report for the new
                reporting period.
              </p>
            </div>
          )}
  
          {/* FILTER ACTIONS */}
  
          <div className="flex flex-col gap-4 border-t border-slate-100 pt-4 lg:flex-row lg:items-center lg:justify-between">
  
            <div className="flex flex-wrap items-center gap-3">
  
              {/* APPLY FILTERS */}
  
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
  
                {loading ? (
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                ) : (
                  <Filter size={17} />
                )}
  
                Apply Filters
              </button>
  
              {/* RESET FILTERS */}
  
              <button
                type="button"
                onClick={
                  handleResetFilters
                }
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
  
                <RotateCcw size={16} />
  
                Reset Filters
              </button>
            </div>
  
            {/* AUTO REFRESH SWITCH */}
  
            {configuredRefreshMs > 0 && (
              <label
                htmlFor={
                  autoRefreshId
                }
                className="flex cursor-pointer items-center gap-3"
              >
  
                <input
                  id={
                    autoRefreshId
                  }
  
                  type="checkbox"
  
                  checked={
                    autoRefreshEnabled
                  }
  
                  onChange={(event) =>
                    setAutoRefreshEnabled(
                      event.target.checked
                    )
                  }
  
                  className="peer sr-only"
                />
  
                <span
                  className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:bg-blue-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-300"
                  aria-hidden="true"
                />
  
                <span>
  
                  <span className="block text-sm font-medium text-slate-700">
                    Auto Refresh
                  </span>
  
                  <span className="mt-0.5 block text-xs text-slate-500">
  
                    {autoRefreshEnabled
                      ? `Every ${configuredRefreshMs / 1000} seconds`
                      : "Disabled"}
                  </span>
                </span>
              </label>
            )}
          </div>
        </form>
  
        {/* =============================================
            STALE REPORT WARNING
        ============================================== */}
  
        {isStale &&
          reportAvailable && (
            <div
              role="alert"
              className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
  
              <div className="flex items-start gap-3">
  
                <AlertCircle
                  size={21}
                  className="mt-0.5 shrink-0 text-amber-600"
                />
  
                <div>
  
                  <p className="text-sm font-semibold text-amber-900">
                    Showing Previously Loaded Report
                  </p>
  
                  <p className="mt-1 text-xs leading-5 text-amber-800">
                    The latest refresh was unsuccessful.
                    The last successfully loaded
                    report remains visible.
                  </p>
  
                  {error && (
                    <p className="mt-2 text-xs text-amber-700">
  
                      {error}
                    </p>
                  )}
                </div>
              </div>
  
              <button
                type="button"
                onClick={retry}
                disabled={busy}
                className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-amber-200 bg-white px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
  
                <RefreshCw
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Retry Refresh
              </button>
            </div>
          )}
  
        {/* =============================================
            REPORT NAVIGATION TABS
        ============================================== */}
  
        <div
          role="tablist"
          aria-label="Sales report sections"
          className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
        >
  
          {TAB_OPTIONS.map(
            (tab, index) => {
              const Icon = tab.icon;
  
              const selected =
                activeTab === tab.value;
  
              return (
                <button
                  key={tab.value}
  
                  id={`${componentId}-tab-${tab.value}`}
  
                  type="button"
  
                  role="tab"
  
                  aria-selected={
                    selected
                  }
  
                  aria-controls={
                    reportContentId
                  }
  
                  tabIndex={
                    selected
                      ? 0
                      : -1
                  }
  
                  onClick={() =>
                    handleTabChange(
                      tab.value
                    )
                  }
  
                  onKeyDown={(event) =>
                    handleTabKeyDown(
                      event,
  
                      index
                    )
                  }
  
                  className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                    selected
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
  
                  <Icon size={19} />
  
                  {tab.label}
                </button>
              );
            }
          )}
        </div>
  
        {/* =============================================
            MAIN REPORT CONTENT
        ============================================== */}
  
        <div
          id={reportContentId}
  
          role="tabpanel"
  
          aria-labelledby={`${componentId}-tab-${activeTab}`}
  
          aria-busy={
            busy
          }
  
          className="space-y-6"
        >
  
          {/* ===========================================
              INITIAL LOADING
          ============================================ */}
  
          {reportLoading ? (
  
            <ReportLoading />
  
          /* ===========================================
              FATAL REPORT ERROR
          ============================================ */
  
          ) : fatalError ? (
  
            <ReportError
              error={error}
  
              onRetry={retry}
  
              busy={busy}
            />
  
          /* ===========================================
              NO REPORT AVAILABLE
          ============================================ */
  
          ) : !reportAvailable ? (
  
            <EmptyReport
              onRefresh={refresh}
  
              busy={busy}
            />
  
          /* ===========================================
              SALES OVERVIEW TAB
          ============================================ */
  
          ) : activeTab ===
              REPORT_TABS.OVERVIEW ? (
  
            <div className="space-y-6">
  
              {/* SALES SUMMARY CARDS */}
  
              <OutletSalesSummaryCards
                summary={
                  summary
                }
  
                outlet={
                  outlet
                }
  
                fromDate={
                  displayedFromDate
                }
  
                toDate={
                  displayedToDate
                }
  
                loading={
                  loading
                }
  
                refreshing={
                  refreshing
                }
  
                error={
                  error
                }
  
                isStale={
                  isStale
                }
              />
  
              {/* PRODUCT DISTRIBUTION */}
  
              <ProductCategorySummary
                summary={
                  summary
                }
              />
  
              {/* OVERALL BEST-SELLING PRODUCT CHART */}
  
              <OutletProductSalesChart
                products={
                  overviewProducts
                }
  
                metric={
                  appliedFilters.sortBy
                }
  
                onMetricChange={
                  changeSortBy
                }
  
                maxProducts={
                  MAX_CHART_PRODUCTS
                }
  
                selectedCategory="ALL"
  
                loading={
                  loading
                }
  
                refreshing={
                  refreshing
                }
  
                error={
                  error
                }
              />
  
              {/* QUICK NAVIGATION */}
  
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
  
                {/* PRODUCT PERFORMANCE NAVIGATION */}
  
                <button
                  type="button"
  
                  onClick={() =>
                    handleTabChange(
                      REPORT_TABS.PRODUCTS
                    )
                  }
  
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
                >
  
                  <div className="flex items-start gap-3">
  
                    <div className="shrink-0 rounded-xl bg-blue-50 p-3 text-blue-700">
  
                      <ChartColumnIncreasing
                        size={23}
                      />
                    </div>
  
                    <div>
  
                      <p className="font-semibold text-slate-900">
                        Product Performance
                      </p>
  
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        View detailed best-selling
                        product rankings and
                        sales comparisons.
                      </p>
                    </div>
                  </div>
  
                  <ArrowRight
                    size={20}
                    className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-600"
                  />
                </button>
  
                {/* DAILY REPORT NAVIGATION */}
  
                <button
                  type="button"
  
                  onClick={() =>
                    handleTabChange(
                      REPORT_TABS.DAILY
                    )
                  }
  
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
                >
  
                  <div className="flex items-start gap-3">
  
                    <div className="shrink-0 rounded-xl bg-emerald-50 p-3 text-emerald-700">
  
                      <CalendarDays
                        size={23}
                      />
                    </div>
  
                    <div>
  
                      <p className="font-semibold text-slate-900">
                        Daily Sales Reports
                      </p>
  
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        Analyze daily revenue
                        and download sales
                        records as CSV.
                      </p>
                    </div>
                  </div>
  
                  <ArrowRight
                    size={20}
                    className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-blue-600"
                  />
                </button>
              </div>
            </div>
  
          /* ===========================================
              PRODUCT PERFORMANCE TAB
          ============================================ */
  
          ) : activeTab ===
              REPORT_TABS.PRODUCTS ? (
  
            <div className="space-y-6">
  
              {/* RANKING SUMMARY */}
  
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
  
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
                  <p className="text-xs font-medium text-slate-500">
                    Overall Ranking Entries
                  </p>
  
                  <p className="mt-2 text-2xl font-bold text-slate-900">
  
                    {formatQuantity(
                      rankingCounts.all
                    )}
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
                    Returned overall rankings
                  </p>
                </div>
  
                <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
  
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-600">
  
                    <Package size={17} />
  
                    Packaged Rankings
                  </div>
  
                  <p className="mt-2 text-2xl font-bold text-blue-700">
  
                    {formatQuantity(
                      rankingCounts.packaged
                    )}
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
                    Returned packaged entries
                  </p>
                </div>
  
                <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
  
                  <div className="flex items-center gap-2 text-xs font-medium text-orange-600">
  
                    <IceCreamCone size={17} />
  
                    Serving Rankings
                  </div>
  
                  <p className="mt-2 text-2xl font-bold text-orange-700">
  
                    {formatQuantity(
                      rankingCounts.serving
                    )}
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
                    Returned serving entries
                  </p>
                </div>
              </div>
  
              {/* BEST-SELLING PRODUCTS TABLE */}
  
              <OutletBestSellingProducts
                products={
                  visibleProducts
                }
  
                selectedCategory={
                  selectedCategory
                }
  
                sortBy={
                  appliedFilters.sortBy
                }
  
                productLimit={
                  appliedFilters.productLimit
                }
  
                onCategoryChange={
                  changeCategory
                }
  
                onSortByChange={
                  changeSortBy
                }
  
                onProductLimitChange={
                  changeProductLimit
                }
  
                onRefresh={
                  refresh
                }
  
                loading={
                  loading
                }
  
                refreshing={
                  refreshing
                }
  
                error={
                  error
                }
              />
  
              {/* SELECTED PRODUCT CATEGORY CHART */}
  
              <OutletProductSalesChart
                products={
                  visibleProducts
                }
  
                metric={
                  appliedFilters.sortBy
                }
  
                onMetricChange={
                  changeSortBy
                }
  
                maxProducts={
                  MAX_CHART_PRODUCTS
                }
  
                selectedCategory={
                  selectedCategory
                }
  
                loading={
                  loading
                }
  
                refreshing={
                  refreshing
                }
  
                error={
                  error
                }
              />
  
              {/* PRODUCT DISTRIBUTION */}
  
              <ProductCategorySummary
                summary={
                  summary
                }
              />
  
              {/* RANKING INFORMATION */}
  
              <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-700">
  
                <Info
                  size={18}
                  className="mt-0.5 shrink-0"
                />
  
                <p>
                  Product rankings are retrieved
                  from recorded outlet sales.
                  Ranking entry counts represent
                  the limited result lists
                  returned by the reporting
                  service, not the total number
                  of unique products sold.
                </p>
              </div>
            </div>
  
          /* ===========================================
              DAILY SALES REPORT TAB
          ============================================ */
  
          ) : activeTab ===
              REPORT_TABS.DAILY ? (
  
            <div className="space-y-6">
  
              {/* REPORT PERIOD TOTALS */}
  
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
  
                <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
  
                  <p className="text-sm font-medium text-slate-500">
                    Reporting Period Revenue
                  </p>
  
                  <p className="mt-3 break-words text-2xl font-bold text-emerald-700">
  
                    {formatMoney(
                      totalRevenue
                    )}
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
  
                    {displayedDateRange}
                  </p>
                </div>
  
                <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
  
                  <p className="text-sm font-medium text-slate-500">
                    Reporting Period Bills
                  </p>
  
                  <p className="mt-3 text-2xl font-bold text-blue-700">
  
                    {formatQuantity(
                      totalBills
                    )}
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
  
                    {displayedDateRange}
                  </p>
                </div>
              </div>
  
              {/* DAILY SALES REPORTS COMPONENT */}
  
              <OutletDailyReports
                dailySales={
                  dailySales
                }
  
                outlet={
                  outlet
                }
  
                fromDate={
                  displayedFromDate
                }
  
                toDate={
                  displayedToDate
                }
  
                loading={
                  loading
                }
  
                refreshing={
                  refreshing
                }
  
                error={
                  error
                }
  
                isStale={
                  isStale
                }
  
                onRefresh={
                  refresh
                }
              />
            </div>
  
          ) : null}
        </div>
  
        {/* =============================================
            REPORT FOOTER
        ============================================== */}
  
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
  
            {/* REPORT PERIOD */}
  
            <div>
  
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Applied Period
              </p>
  
              <p className="mt-1 text-sm font-semibold text-slate-700">
  
                {appliedPresetLabel}
              </p>
  
              <p className="mt-1 text-xs text-slate-500">
  
                {displayedDateRange}
              </p>
            </div>
  
            {/* SERVER GENERATION TIME */}
  
            <div>
  
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Report Generated At
              </p>
  
              <p className="mt-1 text-sm font-semibold text-slate-700">
  
                {generatedAtLabel}
              </p>
  
              <p className="mt-1 text-xs text-slate-500">
                Backend generation time
              </p>
            </div>
  
            {/* LAST SUCCESSFUL LOAD */}
  
            <div>
  
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Last Successful Load
              </p>
  
              <p className="mt-1 text-sm font-semibold text-slate-700">
  
                {lastUpdatedLabel}
              </p>
  
              <p className="mt-1 text-xs text-slate-500">
                Frontend retrieval time
              </p>
            </div>
  
            {/* TIMEZONE */}
  
            <div>
  
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Reporting Timezone
              </p>
  
              <p className="mt-1 text-sm font-semibold text-slate-700">
  
                {timeZone ||
                  OUTLET_REPORT_TIME_ZONE}
              </p>
  
              <p className="mt-1 text-xs text-slate-500">
                Sri Lankan business dates
              </p>
            </div>
          </div>
  
          {/* REPORT INFORMATION */}
  
          <div className="mt-5 flex items-start gap-3 border-t border-slate-100 pt-4 text-xs leading-6 text-slate-500">
  
            <Info
              size={18}
              className="mt-0.5 shrink-0 text-blue-500"
            />
  
            <p>
              Sales reports are generated from
              recorded outlet transactions.
              Revenue represents the sales
              amounts reported by the backend
              and should not be interpreted as
              net profit or collected cash
              unless the reporting service
              explicitly defines it that way.
              Viewing, filtering, refreshing
              or exporting reports does not
              create new sales, deduct stock
              or modify payment records.
            </p>
          </div>
        </div>
      </section>
    );
  }
  