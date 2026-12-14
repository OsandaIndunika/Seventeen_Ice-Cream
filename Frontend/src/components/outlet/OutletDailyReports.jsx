
import {
    useMemo,
    useState,
  } from "react";
  
  import {
    CalendarDays,
    ChartNoAxesCombined,
    ReceiptText,
    Wallet,
    TrendingUp,
    Download,
    RefreshCw,
    Loader2,
    AlertCircle,
    ArrowUpDown,
    Info,
  } from "lucide-react";
  
  // =====================================================
  // NUMBER HELPERS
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
  
  function formatMoney(value) {
    const number = nullableNumber(value);
  
    if (number === null) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  function formatQuantity(value) {
    const number = nullableNumber(value);
  
    return number === null
      ? "—"
      : number.toLocaleString("en-LK", {
          maximumFractionDigits: 3,
        });
  }
  
  function formatCompactNumber(value) {
    return new Intl.NumberFormat(
      "en-LK",
      {
        notation: "compact",
        maximumFractionDigits: 1,
      }
    ).format(value);
  }
  
  // =====================================================
  // BUSINESS DATE HELPERS
  // =====================================================
  
  function validDate(value) {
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
    if (!validDate(value)) {
      return "—";
    }
  
    const [
      year,
      month,
      day,
    ] = value.split("-");
  
    return `${day}/${month}/${year}`;
  }
  
  function formatShortDate(value) {
    if (!validDate(value)) {
      return "—";
    }
  
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "UTC",
        day: "2-digit",
        month: "short",
      }
    ).format(
      new Date(`${value}T00:00:00Z`)
    );
  }
  
  function getColomboTimestamp() {
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        year: "numeric",
  
        month: "2-digit",
  
        day: "2-digit",
  
        hour: "2-digit",
  
        minute: "2-digit",
  
        second: "2-digit",
  
        hour12: false,
      }
    ).format(new Date());
  }
  
  // =====================================================
  // NORMALIZE DAILY SALES RECORD
  // =====================================================
  
  function normalizeDailyRecord(record) {
    const date =
      record.saleDate ??
      record.businessDate ??
      record.reportDate ??
      record.date ??
      null;
  
    const totalBills = nullableNumber(
      record.totalBills ??
      record.billCount ??
      record.totalSales
    );
  
    const totalSalesRevenue = nullableNumber(
      record.totalSalesRevenue ??
      record.totalRevenue ??
      record.salesRevenue
    );
  
    const totalPackagedQuantity = nullableNumber(
      record.totalPackagedQuantity ??
      record.packagedQuantity ??
      record.packagedQuantitySold
    );
  
    const totalServingQuantity = nullableNumber(
      record.totalServingQuantity ??
      record.servingQuantity ??
      record.servingQuantitySold
    );
  
    const recordedTotalQuantity = nullableNumber(
      record.totalQuantity ??
      record.totalQuantitySold
    );
  
    const totalQuantity =
      recordedTotalQuantity ??
      (
        totalPackagedQuantity !== null &&
        totalServingQuantity !== null
          ? totalPackagedQuantity +
            totalServingQuantity
          : null
      );
  
    const averageBillValue =
      nullableNumber(
        record.averageBillValue ??
        record.averageSaleValue
      ) ??
      (
        totalSalesRevenue !== null &&
        totalBills !== null &&
        totalBills > 0
          ? totalSalesRevenue / totalBills
          : null
      );
  
    return {
      ...record,
  
      saleDate: date,
  
      totalBills,
  
      totalSalesRevenue,
  
      totalPackagedQuantity,
  
      totalServingQuantity,
  
      totalQuantity,
  
      averageBillValue,
    };
  }
  
  // =====================================================
  // SUM ONLY COMPLETE VALUES
  //
  // If any daily record lacks a required value,
  // do not display an incomplete sum as a full total.
  // =====================================================
  
  function completeSum(records, key) {
    if (!records.length) {
      return null;
    }
  
    const values = records.map(
      (record) => record[key]
    );
  
    if (
      values.some(
        (value) =>
          value === null ||
          !Number.isFinite(value)
      )
    ) {
      return null;
    }
  
    return values.reduce(
      (sum, value) => sum + value,
      0
    );
  }
  
  // =====================================================
  // DAILY REPORT TOTALS
  // =====================================================
  
  function calculateTotals(records) {
    const totalBills = completeSum(
      records,
      "totalBills"
    );
  
    const totalSalesRevenue = completeSum(
      records,
      "totalSalesRevenue"
    );
  
    const totalPackagedQuantity = completeSum(
      records,
      "totalPackagedQuantity"
    );
  
    const totalServingQuantity = completeSum(
      records,
      "totalServingQuantity"
    );
  
    const totalQuantity = completeSum(
      records,
      "totalQuantity"
    );
  
    const averageBillValue =
      totalBills !== null &&
      totalBills > 0 &&
      totalSalesRevenue !== null
        ? totalSalesRevenue / totalBills
        : null;
  
    return {
      totalBills,
  
      totalSalesRevenue,
  
      totalPackagedQuantity,
  
      totalServingQuantity,
  
      totalQuantity,
  
      averageBillValue,
    };
  }
  
  // =====================================================
  // CSV EXPORT HELPERS
  //
  // Uses saved report values only.
  //
  // Protect textual cells from spreadsheet
  // formula injection.
  // =====================================================
  
  function csvCell(value) {
    if (
      value === null ||
      value === undefined
    ) {
      return '""';
    }
  
    let text = String(value);
  
    if (
      typeof value === "string" &&
      /^[\s\u0000-\u001F]*[=+\-@]/.test(text)
    ) {
      text = `'${text}`;
    }
  
    return `"${text.replace(/"/g, '""')}"`;
  }
  
  function csvMoney(value) {
    return (
      typeof value === "number" &&
      Number.isFinite(value)
    )
      ? Number(value.toFixed(2))
      : null;
  }
  
  function downloadDailyReportCsv(
    records,
    totals,
    {
      outletName,
      fromDate,
      toDate,
    } = {}
  ) {
    if (!records.length) {
      throw new Error(
        "No daily sales records are available for export."
      );
    }
  
    const rows = [
      [
        "SEVENTEEN ICE CREAM - DAILY OUTLET SALES REPORT",
      ],
  
      [
        "Outlet",
        outletName ?? "",
      ],
  
      [
        "From Date",
        fromDate ?? "",
      ],
  
      [
        "To Date",
        toDate ?? "",
      ],
  
      [
        "Exported At (Asia/Colombo)",
        getColomboTimestamp(),
      ],
  
      [
        "Scope",
        "Returned daily sales records only",
      ],
  
      [],
  
      [
        "Sales Date",
        "Total Bills",
        "Packaged Products Sold",
        "Serving Products Sold",
        "Total Products Sold",
        "Sales Revenue (LKR)",
        "Average Bill Value (LKR)",
      ],
  
      ...records.map((record) => [
        record.saleDate,
  
        record.totalBills,
  
        record.totalPackagedQuantity,
  
        record.totalServingQuantity,
  
        record.totalQuantity,
  
        csvMoney(
          record.totalSalesRevenue
        ),
  
        csvMoney(
          record.averageBillValue
        ),
      ]),
  
      [
        "TOTAL",
  
        totals.totalBills,
  
        totals.totalPackagedQuantity,
  
        totals.totalServingQuantity,
  
        totals.totalQuantity,
  
        csvMoney(
          totals.totalSalesRevenue
        ),
  
        csvMoney(
          totals.averageBillValue
        ),
      ],
    ];
  
    const csv = rows
      .map((row) =>
        row.map(csvCell).join(",")
      )
      .join("\r\n");
  
    // UTF-8 BOM helps Excel identify encoding.
  
    const blob = new Blob(
      ["\uFEFF", csv],
      {
        type: "text/csv;charset=utf-8;",
      }
    );
  
    const safeFrom =
      validDate(fromDate)
        ? fromDate
        : "start";
  
    const safeTo =
      validDate(toDate)
        ? toDate
        : "end";
  
    const filename =
      `Seventeen-Daily-Sales-${safeFrom}-to-${safeTo}.csv`;
  
    const url =
      URL.createObjectURL(blob);
  
    const link =
      document.createElement("a");
  
    try {
      link.href = url;
  
      link.download = filename;
  
      document.body.appendChild(link);
  
      link.click();
    } finally {
      link.remove();
  
      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }
  
    return filename;
  }
  
  // =====================================================
  // REUSABLE SMALL REPORT CARD
  // =====================================================
  
  function ReportCard({
    label,
    value,
    description,
    icon: Icon,
    iconClass,
  }) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
  
        <div className="flex items-start justify-between gap-3">
  
          <div className="min-w-0">
  
            <p className="text-xs font-medium text-slate-500">
              {label}
            </p>
  
            <p className="mt-2 break-words text-xl font-bold text-slate-900">
              {value}
            </p>
          </div>
  
          <div
            className={`shrink-0 rounded-xl p-3 ${iconClass}`}
          >
            <Icon size={20} />
          </div>
        </div>
  
        {description && (
          <p className="mt-3 text-xs leading-5 text-slate-500">
            {description}
          </p>
        )}
      </div>
    );
  }
  
  // =====================================================
  // DAILY SALES CHART
  //
  // Native SVG.
  //
  // Uses only dates returned by the backend.
  // Missing days are not invented as zero-sales days.
  // =====================================================
  
  function DailySalesChart({
    records,
    metric,
  }) {
    const chartData = useMemo(() => {
      return records
        .filter((record) => {
          const value = record[metric];
  
          return (
            validDate(record.saleDate) &&
            value !== null &&
            Number.isFinite(value)
          );
        })
        .sort(
          (a, b) =>
            a.saleDate.localeCompare(
              b.saleDate
            )
        );
    }, [records, metric]);
  
    const invalidCount =
      records.length - chartData.length;
  
    if (!chartData.length) {
      return (
        <div className="flex min-h-52 flex-col items-center justify-center text-center">
  
          <ChartNoAxesCombined
            size={38}
            className="text-slate-300"
          />
  
          <p className="mt-3 text-sm font-medium text-slate-600">
            No daily chart data available
          </p>
        </div>
      );
    }
  
    // ===================================================
    // CHART DIMENSIONS AND SCALE
    // ===================================================
  
    const width = Math.max(
      680,
      chartData.length * 62 + 95
    );
  
    const height = 280;
  
    const padding = {
      top: 25,
      right: 20,
      bottom: 55,
      left: 75,
    };
  
    const chartWidth =
      width -
      padding.left -
      padding.right;
  
    const chartHeight =
      height -
      padding.top -
      padding.bottom;
  
    const maximum = Math.max(
      0,
      ...chartData.map(
        (record) => record[metric]
      )
    );
  
    const minimum = Math.min(
      0,
      ...chartData.map(
        (record) => record[metric]
      )
    );
  
    const lower = minimum;
  
    const upper =
      maximum === minimum
        ? maximum + 1
        : maximum;
  
    const range = upper - lower;
  
    const getY = (value) =>
      padding.top +
      (
        (upper - value) /
        range
      ) *
        chartHeight;
  
    const zeroY = getY(0);
  
    const step =
      chartWidth /
      chartData.length;
  
    const barWidth = Math.min(
      38,
      step * 0.62
    );
  
    const ticks = Array.from(
      { length: 5 },
      (_, index) =>
        lower +
        (range * index) / 4
    );
  
    const isRevenue =
      metric === "totalSalesRevenue";
  
    const chartColor =
      isRevenue
        ? "#3b82f6"
        : "#14b8a6";
  
    return (
      <div className="space-y-3">
  
        <div className="overflow-x-auto rounded-xl bg-white">
  
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{
              width: "100%",
              minWidth: `${width}px`,
            }}
            role="img"
            aria-label={
              isRevenue
                ? "Daily sales revenue chart"
                : "Daily sales bill count chart"
            }
          >
            <title>
              {isRevenue
                ? "Daily sales revenue"
                : "Daily sales bill count"}
            </title>
  
            {/* GRID LINES AND Y-AXIS */}
  
            {ticks.map((value, index) => {
              const y = getY(value);
  
              return (
                <g key={index}>
  
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 4"
                  />
  
                  <text
                    x={padding.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {isRevenue
                      ? `Rs. ${formatCompactNumber(value)}`
                      : formatCompactNumber(value)}
                  </text>
                </g>
              );
            })}
  
            {/* ZERO BASELINE */}
  
            <line
              x1={padding.left}
              y1={zeroY}
              x2={width - padding.right}
              y2={zeroY}
              stroke="#94a3b8"
            />
  
            {/* DAILY BARS */}
  
            {chartData.map((record, index) => {
              const value = record[metric];
  
              const valueY = getY(value);
  
              const x =
                padding.left +
                index * step +
                (step - barWidth) / 2;
  
              const y =
                Math.min(
                  valueY,
                  zeroY
                );
  
              const barHeight =
                Math.abs(
                  valueY - zeroY
                );
  
              return (
                <g
                  key={`${record.saleDate}-${index}`}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx="3"
                    fill={chartColor}
                  >
                    <title>
                      {formatDate(record.saleDate)}
                      {" — "}
                      {isRevenue
                        ? formatMoney(value)
                        : `${formatQuantity(value)} bills`}
                    </title>
                  </rect>
  
                  <text
                    x={x + barWidth / 2}
                    y={
                      value >= 0
                        ? valueY - 7
                        : valueY + 13
                    }
                    fontSize="9"
                    fontWeight="600"
                    textAnchor="middle"
                    fill="#475569"
                  >
                    {formatCompactNumber(value)}
                  </text>
  
                  <text
                    x={x + barWidth / 2}
                    y={
                      height -
                      padding.bottom +
                      24
                    }
                    fontSize="10"
                    textAnchor="middle"
                    fill="#64748b"
                  >
                    {formatShortDate(
                      record.saleDate
                    )}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
  
        {chartData.length > 9 && (
          <p className="text-center text-xs text-slate-400">
            Scroll horizontally to view all
            daily records.
          </p>
        )}
  
        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
  
          <span
            className="h-3 w-3 rounded-sm"
            style={{
              backgroundColor: chartColor,
            }}
          />
  
          {isRevenue
            ? "Daily Sales Revenue"
            : "Daily Sales Bills"}
        </div>
  
        {invalidCount > 0 && (
          <p className="text-xs text-amber-700">
            {invalidCount} daily record(s) could
            not be plotted because the date or
            selected metric was unavailable.
          </p>
        )}
      </div>
    );
  }
  
  // =====================================================
  // MAIN COMPONENT
  // =====================================================
  
  export default function OutletDailyReports({
    dailySales = [],
  
    outlet = null,
  
    fromDate = "",
  
    toDate = "",
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  
    isStale = false,
  
    onRefresh,
  }) {
    const [
      chartMetric,
      setChartMetric,
    ] = useState(
      "totalSalesRevenue"
    );
  
    const [
      sortOrder,
      setSortOrder,
    ] = useState("DESC");
  
    const [
      exportError,
      setExportError,
    ] = useState("");
  
    // ===================================================
    // PREPARE DAILY REPORT RECORDS
    // ===================================================
  
    const records = useMemo(() => {
      if (!Array.isArray(dailySales)) {
        return [];
      }
  
      return dailySales
        .filter(
          (record) =>
            record &&
            typeof record === "object" &&
            !Array.isArray(record)
        )
        .map(normalizeDailyRecord);
    }, [dailySales]);
  
    const sortedRecords = useMemo(() => {
      return [...records].sort((a, b) => {
        const aValid =
          validDate(a.saleDate);
  
        const bValid =
          validDate(b.saleDate);
  
        if (!aValid && !bValid) {
          return 0;
        }
  
        if (!aValid) {
          return 1;
        }
  
        if (!bValid) {
          return -1;
        }
  
        const result =
          a.saleDate.localeCompare(
            b.saleDate
          );
  
        return sortOrder === "ASC"
          ? result
          : -result;
      });
    }, [records, sortOrder]);
  
    // ===================================================
    // TOTALS
    // ===================================================
  
    const totals = useMemo(
      () => calculateTotals(records),
      [records]
    );
  
    // ===================================================
    // HIGHEST REVENUE DAY
    // ===================================================
  
    const highestRevenueDay = useMemo(() => {
      const valid = records
        .filter(
          (record) =>
            validDate(record.saleDate) &&
            record.totalSalesRevenue !== null
        )
        .sort(
          (a, b) =>
            b.totalSalesRevenue -
              a.totalSalesRevenue ||
            a.saleDate.localeCompare(
              b.saleDate
            )
        );
  
      return valid[0] ?? null;
    }, [records]);
  
    // ===================================================
    // HANDLE CSV EXPORT
    // ===================================================
  
    function exportCsv() {
      if (
        loading ||
        refreshing ||
        !sortedRecords.length
      ) {
        return;
      }
  
      setExportError("");
  
      try {
        downloadDailyReportCsv(
          sortedRecords,
  
          totals,
  
          {
            outletName:
              outlet?.outletName,
  
            fromDate,
  
            toDate,
          }
        );
      } catch (err) {
        setExportError(
          err?.message ||
          "Unable to download daily sales report."
        );
      }
    }
  
    const busy = loading || refreshing;
  
    const hasIncompleteTotals =
      records.length > 0 &&
      [
        totals.totalBills,
  
        totals.totalSalesRevenue,
  
        totals.totalPackagedQuantity,
  
        totals.totalServingQuantity,
  
        totals.totalQuantity,
      ].some(
        (value) => value === null
      );
  
    const highestDayDescription =
      highestRevenueDay
        ? formatMoney(
            highestRevenueDay.totalSalesRevenue
          )
        : "No valid daily revenue available.";
  
    // ===================================================
    // MAIN USER INTERFACE
    // ===================================================
  
    return (
      <section className="space-y-5">
  
        {/* HEADER */}
  
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  
          <div className="flex items-start gap-3">
  
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
  
              <CalendarDays size={25} />
            </div>
  
            <div>
  
              <h3 className="text-xl font-bold text-slate-900">
                Daily Sales Reports
              </h3>
  
              <p className="mt-1 text-sm text-slate-500">
                Daily sales and revenue breakdown.
              </p>
  
              {fromDate && toDate && (
                <p className="mt-1 text-xs text-slate-400">
  
                  {formatDate(fromDate)}
  
                  {" – "}
  
                  {formatDate(toDate)}
                </p>
              )}
            </div>
          </div>
  
          <div className="flex flex-wrap items-center gap-2">
  
            {typeof onRefresh === "function" && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Refresh
              </button>
            )}
  
            <button
              type="button"
              onClick={exportCsv}
              disabled={
                busy ||
                records.length === 0 ||
                isStale ||
                Boolean(error)
              }
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={17} />
  
              Export CSV
            </button>
          </div>
        </div>
  
        {/* ERROR MESSAGES */}
  
        {(error || exportError) && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle
              size={19}
              className="shrink-0"
            />
  
            <div className="space-y-1">
  
              {error && <p>{error}</p>}
  
              {exportError && (
                <p>{exportError}</p>
              )}
            </div>
          </div>
        )}
  
        {/* STALE REPORT */}
  
        {isStale && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
  
            <AlertCircle
              size={19}
              className="shrink-0"
            />
  
            The last successfully loaded report
            is being displayed. Refresh before
            exporting daily sales data.
          </div>
        )}
  
        {/* DAILY REPORT SUMMARY */}
  
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
  
          <ReportCard
            label="Highest Recorded Revenue Day"
  
            value={
              loading
                ? "Loading..."
                : highestRevenueDay
                  ? formatDate(
                      highestRevenueDay.saleDate
                    )
                  : "—"
            }
  
            description={
              loading
                ? ""
                : highestDayDescription
            }
  
            icon={TrendingUp}
  
            iconClass="bg-emerald-50 text-emerald-700"
          />
  
          <ReportCard
            label="Daily Records"
  
            value={
              loading
                ? "—"
                : formatQuantity(
                    records.length
                  )
            }
  
            description="Daily records returned by the reporting service."
  
            icon={CalendarDays}
  
            iconClass="bg-blue-50 text-blue-700"
          />
  
          <ReportCard
            label="Revenue in Returned Records"
  
            value={
              loading
                ? "—"
                : formatMoney(
                    totals.totalSalesRevenue
                  )
            }
  
            description="Revenue summed from available daily records."
  
            icon={Wallet}
  
            iconClass="bg-violet-50 text-violet-700"
          />
  
          <ReportCard
            label="Bills in Returned Records"
  
            value={
              loading
                ? "—"
                : formatQuantity(
                    totals.totalBills
                  )
            }
  
            description="Sales bills summed from available daily records."
  
            icon={ReceiptText}
  
            iconClass="bg-orange-50 text-orange-700"
          />
        </div>
  
        {/* DAILY SALES CHART */}
  
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  
            <div>
  
              <h4 className="font-bold text-slate-900">
                Daily Sales Trend
              </h4>
  
              <p className="mt-1 text-xs text-slate-500">
                Compare sales performance by date.
              </p>
            </div>
  
            <div className="flex flex-wrap gap-2">
  
              <button
                type="button"
                aria-pressed={
                  chartMetric ===
                  "totalSalesRevenue"
                }
                onClick={() =>
                  setChartMetric(
                    "totalSalesRevenue"
                  )
                }
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  chartMetric ===
                  "totalSalesRevenue"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Revenue
              </button>
  
              <button
                type="button"
                aria-pressed={
                  chartMetric ===
                  "totalBills"
                }
                onClick={() =>
                  setChartMetric(
                    "totalBills"
                  )
                }
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  chartMetric ===
                  "totalBills"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Bill Count
              </button>
            </div>
          </div>
  
          {loading ? (
  
            <div
              role="status"
              className="flex min-h-52 flex-col items-center justify-center gap-3"
            >
  
              <Loader2
                size={30}
                className="animate-spin text-blue-600"
              />
  
              <p className="text-sm text-slate-500">
                Loading daily sales chart...
              </p>
            </div>
  
          ) : (
  
            <DailySalesChart
              records={records}
              metric={chartMetric}
            />
          )}
        </div>
  
        {/* DAILY REPORT TABLE */}
  
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
  
            <div>
              <h4 className="font-bold text-slate-900">
                Daily Sales Records
              </h4>
  
              <p className="mt-1 text-xs text-slate-500">
                Recorded transactions grouped
                by business date.
              </p>
            </div>
  
            <button
              type="button"
              onClick={() =>
                setSortOrder(
                  (previous) =>
                    previous === "DESC"
                      ? "ASC"
                      : "DESC"
                )
              }
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
  
              <ArrowUpDown size={15} />
  
              {sortOrder === "DESC"
                ? "Newest First"
                : "Oldest First"}
            </button>
          </div>
  
          {loading ? (
  
            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3"
            >
  
              <Loader2
                size={30}
                className="animate-spin text-blue-600"
              />
  
              <p className="text-sm text-slate-500">
                Loading daily sales records...
              </p>
            </div>
  
          ) : sortedRecords.length === 0 ? (
  
            <div className="flex min-h-56 flex-col items-center justify-center p-6 text-center">
  
              <CalendarDays
                size={38}
                className="text-slate-300"
              />
  
              <h4 className="mt-4 font-semibold text-slate-700">
                {error
                  ? "Daily reports unavailable"
                  : "No daily sales records"}
              </h4>
  
              <p className="mt-2 text-sm text-slate-500">
                {error
                  ? "Refresh the report and try again."
                  : "No daily records were returned for the selected date range."}
              </p>
            </div>
  
          ) : (
  
            <div className="overflow-x-auto">
  
              <table className="w-full whitespace-nowrap text-left text-sm">
  
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
  
                  <tr>
  
                    <th
                      className="px-4 py-4"
                      aria-sort={
                        sortOrder === "ASC"
                          ? "ascending"
                          : "descending"
                      }
                    >
                      Date
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Bills
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Packaged Qty
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Serving Qty
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Total Qty
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Sales Revenue
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Average Bill
                    </th>
                  </tr>
                </thead>
  
                <tbody className="divide-y divide-slate-100">
  
                  {sortedRecords.map(
                    (record, index) => (
                      <tr
                        key={`${record.saleDate}-${index}`}
                        className="transition hover:bg-slate-50"
                      >
  
                        <td className="px-4 py-4">
  
                          <div className="flex items-center gap-2">
  
                            <CalendarDays
                              size={15}
                              className="text-slate-400"
                            />
  
                            <span className="font-medium text-slate-800">
  
                              {formatDate(
                                record.saleDate
                              )}
                            </span>
                          </div>
  
                          {highestRevenueDay === record && (
                            <p className="mt-1 text-xs font-medium text-emerald-600">
                              Highest recorded revenue
                            </p>
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right text-slate-700">
  
                          {formatQuantity(
                            record.totalBills
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right text-blue-700">
  
                          {formatQuantity(
                            record.totalPackagedQuantity
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right text-orange-700">
  
                          {formatQuantity(
                            record.totalServingQuantity
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right font-semibold text-slate-800">
  
                          {formatQuantity(
                            record.totalQuantity
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right font-semibold text-emerald-700">
  
                          {formatMoney(
                            record.totalSalesRevenue
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right text-slate-700">
  
                          {formatMoney(
                            record.averageBillValue
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
  
                {/* TOTALS FOOTER */}
  
                <tfoot className="border-t-2 border-slate-200 bg-blue-50 font-bold text-slate-900">
  
                  <tr>
  
                    <td className="px-4 py-4">
                      Total Returned Records
                    </td>
  
                    <td className="px-4 py-4 text-right">
  
                      {formatQuantity(
                        totals.totalBills
                      )}
                    </td>
  
                    <td className="px-4 py-4 text-right">
  
                      {formatQuantity(
                        totals.totalPackagedQuantity
                      )}
                    </td>
  
                    <td className="px-4 py-4 text-right">
  
                      {formatQuantity(
                        totals.totalServingQuantity
                      )}
                    </td>
  
                    <td className="px-4 py-4 text-right">
  
                      {formatQuantity(
                        totals.totalQuantity
                      )}
                    </td>
  
                    <td className="px-4 py-4 text-right text-emerald-700">
  
                      {formatMoney(
                        totals.totalSalesRevenue
                      )}
                    </td>
  
                    <td className="px-4 py-4 text-right">
  
                      {formatMoney(
                        totals.averageBillValue
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
  
          <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
  
            {loading
              ? "Loading daily records..."
              : `${sortedRecords.length} daily record(s) displayed`}
          </div>
        </div>
  
        {/* INCOMPLETE TOTALS WARNING */}
  
        {!loading &&
          hasIncompleteTotals && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
  
              <AlertCircle
                size={18}
                className="shrink-0"
              />
  
              Some daily records contain missing
              sales values. Affected totals are
              displayed as a dash rather than
              an incomplete or misleading total.
            </div>
          )}
  
        {/* INFORMATION */}
  
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-5 text-blue-700">
  
          <Info
            size={18}
            className="mt-0.5 shrink-0"
          />
  
          <p>
            Daily reports use business dates
            returned by the backend. Dates without
            returned records are not automatically
            treated as zero-sales days. Table totals
            cover returned records only. CSV export
            does not create or modify sales,
            payments or stock records.
          </p>
        </div>
      </section>
    );
  }
  