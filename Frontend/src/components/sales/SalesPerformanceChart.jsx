import {
  useMemo,
  useState,
} from "react";

import {
  BarChart3,
  TrendingUp,
  Clock3,
  Wallet,
  Landmark,
  ReceiptText,
  AlertCircle,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";

// ==========================================
// CONFIGURATION
// ==========================================

const DISPLAY_LOCALE = "en-LK";

const CURRENCY = "LKR";

const BUSINESS_ZONE = "Asia/Colombo";

const COLORS = {
  directSales: "#3654FF",
  wholesaleSales: "#0EA5E9",
  totalSales: "#17265B",
  totalCash: "#059669",
  bankTransfers: "#7C3AED",
  cheques: "#D97706",
  invoiceCount: "#3654FF",
  grid: "#E2E8F0",
  axis: "#64748B",
};

const CHART_MARGIN = {
  top: 15,
  right: 20,
  left: 5,
  bottom: 10,
};

// ==========================================
// NUMBER VALIDATION
//
// Accept:
// - Valid numbers.
// - Numeric strings returned by Spring Boot.
// - Genuine zero values.
//
// Reject:
// - Missing values.
// - Empty strings.
// - Boolean values.
// - Objects.
// - Non-finite numbers.
//
// Missing data must not be converted
// into zero financial values.
// ==========================================

function numeric(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

// ==========================================
// VALIDATE NON-NEGATIVE COUNTS
//
// Used for invoice quantities.
//
// Missing invoice counts remain unknown.
// ==========================================

function validCount(value) {
  const number = numeric(value);

  if (
    number === null ||
    !Number.isSafeInteger(number) ||
    number < 0
  ) {
    return null;
  }

  return number;
}

// ==========================================
// SELECT AVAILABLE BACKEND FIELD
//
// Preserve genuine zero values.
//
// Do not replace an invalid supplied
// value with an invented amount.
// ==========================================

function firstAvailable(...values) {
  for (const value of values) {
    if (
      value !== null &&
      value !== undefined
    ) {
      return value;
    }
  }

  return null;
}

// ==========================================
// MONEY FORMATTER
// ==========================================

function money(value) {
  const amount = numeric(value);

  if (amount === null) {
    return "Unavailable";
  }

  return new Intl.NumberFormat(
    DISPLAY_LOCALE,
    {
      style: "currency",
      currency: CURRENCY,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  ).format(amount);
}

// ==========================================
// COMPACT MONEY AXIS FORMATTER
//
// Examples:
//
// 1,000     -> 1K
// 100,000   -> 100K
// 1,000,000 -> 1M
//
// The exact monetary amount remains
// available through chart tooltips.
// ==========================================

function compactMoney(value) {
  const amount = numeric(value);

  if (amount === null) {
    return "—";
  }

  return new Intl.NumberFormat(
    "en",
    {
      notation: "compact",
      maximumFractionDigits: 1,
    }
  ).format(amount);
}

// ==========================================
// COUNT FORMATTER
// ==========================================

function count(value) {
  const amount = validCount(value);

  if (amount === null) {
    return "Unavailable";
  }

  return amount.toLocaleString(
    DISPLAY_LOCALE,
    {
      maximumFractionDigits: 0,
    }
  );
}

// ==========================================
// VALIDATE BUSINESS DATE
//
// Backend date values should use:
//
// YYYY-MM-DD
//
// Date-only values are preserved without
// shifting them through the browser's
// local timezone.
//
// Supports timestamps when supplied
// instead of date-only values.
// ==========================================

function normalizeBusinessDate(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const raw = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {

    const parsed = new Date(
      `${raw}T00:00:00Z`
    );

    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== raw
    ) {
      return null;
    }

    return raw;
  }

  // For timestamps, require an explicit
  // timezone to avoid interpreting an
  // unknown timezone as the browser timezone.

  if (
    typeof value === "string" &&
    !/(Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  ) {
    return null;
  }

  const parsed = new Date(value);

  if (!Number.isFinite(parsed.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: BUSINESS_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(parsed);

  const get = (type) =>
    parts.find(
      (part) => part.type === type
    )?.value;

  return (
    `${get("year")}-` +
    `${get("month")}-` +
    `${get("day")}`
  );
}

// ==========================================
// SHORT DATE LABEL
//
// Used by the daily chart X-axis.
// ==========================================

function dateLabel(value) {
  if (!value) {
    return "—";
  }

  const parsed = new Date(
    `${value}T00:00:00Z`
  );

  if (!Number.isFinite(parsed.getTime())) {
    return String(value);
  }

  return parsed.toLocaleDateString(
    "en-GB",
    {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }
  );
}

// ==========================================
// COMPLETE DATE LABEL
//
// Used by the chart tooltip so historical
// dates from different years remain clear.
// ==========================================

function fullDateLabel(value) {
  if (!value) {
    return "Date unavailable";
  }

  const parsed = new Date(
    `${value}T00:00:00Z`
  );

  if (!Number.isFinite(parsed.getTime())) {
    return String(value);
  }

  return parsed.toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }
  );
}

// ==========================================
// VALIDATE BUSINESS HOUR
//
// Supports:
// 0 through 23.
// "08:00"
// "8 AM"
// "08:00 AM"
// "4 PM"
//
// Invalid hours are not converted to
// midnight or another incorrect hour.
// ==========================================

function normalizeHour(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean"
  ) {
    return null;
  }

  const raw = String(value).trim();

  if (!raw) {
    return null;
  }

  // Numeric hours: 0 through 23.

  if (/^\d{1,2}$/.test(raw)) {
    const hour = Number(raw);

    return (
      Number.isInteger(hour) &&
      hour >= 0 &&
      hour <= 23
    )
      ? hour
      : null;
  }

  // 24-hour clock format.

  const clock24 = raw.match(
    /^(\d{1,2}):00(?::00)?$/
  );

  if (clock24) {
    const hour = Number(clock24[1]);

    return hour >= 0 && hour <= 23
      ? hour
      : null;
  }

  // 12-hour clock format.

  const clock12 = raw.match(
    /^(\d{1,2})(?::00)?\s*(AM|PM)$/i
  );

  if (clock12) {
    let hour = Number(clock12[1]);

    if (hour < 1 || hour > 12) {
      return null;
    }

    const period =
      clock12[2].toUpperCase();

    if (hour === 12) {
      hour = 0;
    }

    if (period === "PM") {
      hour += 12;
    }

    return hour;
  }

  return null;
}

// ==========================================
// FORMAT HOURLY CHART LABEL
// ==========================================

function hourLabel(hour) {
  return (
    `${String(hour).padStart(2, "0")}:00`
  );
}

// ==========================================
// COMPLETE HOURLY TOOLTIP LABEL
// ==========================================

function fullHourLabel(hour) {
  if (
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23
  ) {
    return "Hour unavailable";
  }

  const start =
    hourLabel(hour);

  const end =
    `${String(hour).padStart(2, "0")}:59`;

  return `${start} – ${end}`;
}

// ==========================================
// NORMALIZE REPORT CHART DATA
//
// Supports the existing report DTO names
// and compatible alternative field names.
//
// Financial values are supplied by
// SalesReportService.java.
//
// No current wholesale prices are used.
//
// No sales or payment amounts are
// independently recalculated here.
// ==========================================

function normalizeRow(row) {
  const source =
    row &&
    typeof row === "object" &&
    !Array.isArray(row)

      ? row

      : {};

  return {

    // ======================================
    // DIRECT SALES
    // ======================================

    directSales: numeric(
      firstAvailable(
        source.directSales,
        source.directSalesAmount,
        source.directSalesRevenue,
        source.totalDirectSales,
        source.directRevenue
      )
    ),

    // ======================================
    // WHOLESALE SALES
    // ======================================

    wholesaleSales: numeric(
      firstAvailable(
        source.wholesaleSales,
        source.wholesaleSalesAmount,
        source.wholesaleSalesRevenue,
        source.totalWholesaleSales,
        source.wholesaleRevenue
      )
    ),

    // ======================================
    // TOTAL RECORDED SALES
    //
    // Use the backend-provided total.
    //
    // Never add confirmed payments
    // to recorded sales.
    // ======================================

    totalSales: numeric(
      firstAvailable(
        source.totalSales,
        source.totalSalesAmount,
        source.totalRevenue,
        source.totalRecordedSales,
        source.recordedSales
      )
    ),

    // ======================================
    // CONFIRMED PHYSICAL CASH
    //
    // Actual confirmed cash collections.
    //
    // Later credit collections are
    // attributed to their collection date.
    //
    // Bank transfers and cheques are not
    // included in physical cash totals.
    // ======================================

    totalCash: numeric(
      firstAvailable(
        source.totalCash,
        source.cashCollected,
        source.confirmedCash,
        source.totalCashCollected,
        source.confirmedPhysicalCash,
        source.cashCollections
      )
    ),

    // ======================================
    // CONFIRMED BANK TRANSFERS
    //
    // Pending and rejected bank slips
    // must be excluded by the backend.
    //
    // Prefer explicitly confirmed fields.
    // ======================================

    bankTransfers: numeric(
      firstAvailable(
        source.confirmedBankTransfers,
        source.confirmedBankTransferAmount,
        source.totalConfirmedBankTransfers,
        source.confirmedBankTransfer,
        source.bankTransfers
      )
    ),

    // ======================================
    // CONFIRMED CHEQUES
    //
    // Approved but uncleared cheques
    // must be excluded by the backend.
    // ======================================

    cheques: numeric(
      firstAvailable(
        source.confirmedCheques,
        source.confirmedChequeAmount,
        source.totalConfirmedCheques,
        source.confirmedCheque,
        source.cheques
      )
    ),

    // ======================================
    // DIRECT SALES INVOICE COUNT
    //
    // Represents invoices created,
    // not the number of cash collections.
    // ======================================

    invoiceCount: validCount(
      firstAvailable(
        source.invoiceCount,
        source.totalInvoices,
        source.directInvoiceCount,
        source.directInvoices,
        source.totalDirectInvoices,
        source.invoicesCreated
      )
    ),
  };
}

// ==========================================
// NORMALIZE DAILY REPORT ROWS
//
// Preserve all valid backend dates.
//
// Sort chronologically rather than
// depending on the server response order.
//
// Missing dates are not reconstructed
// as zero-sales days.
//
// Missing financial values remain null.
// ==========================================

function normalizeDaily(rows) {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows
    .filter(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row)
    )
    .map((row) => {

      const date =
        normalizeBusinessDate(
          firstAvailable(
            row.date,
            row.businessDate,
            row.salesDate,
            row.reportDate
          )
        );

      return {
        ...normalizeRow(row),

        date,

        label: dateLabel(date),

        tooltipLabel:
          fullDateLabel(date),
      };

    })
    .filter(
      (row) => row.date !== null
    )
    .sort(
      (first, second) =>
        first.date.localeCompare(
          second.date
        )
    );
}

// ==========================================
// NORMALIZE HOURLY REPORT ROWS
//
// The reporting backend combines
// corresponding hours across multiple
// selected dates.
//
// Preserve the backend's values.
//
// Do not independently combine rows,
// since this could duplicate figures
// already aggregated by Spring Boot.
// ==========================================

function normalizeHourly(rows) {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows
    .filter(
      (row) =>
        row &&
        typeof row === "object" &&
        !Array.isArray(row)
    )
    .map((row) => {

      const hour =
        normalizeHour(
          firstAvailable(
            row.hour,
            row.businessHour,
            row.hourOfDay,
            row.hourLabel,
            row.label
          )
        );

      return {
        ...normalizeRow(row),

        hour,

        label:
          hour === null
            ? "—"
            : hourLabel(hour),

        tooltipLabel:
          fullHourLabel(hour),
      };

    })
    .filter(
      (row) => row.hour !== null
    )
    .sort(
      (first, second) =>
        first.hour - second.hour
    );
}

// ==========================================
// CHECK AVAILABLE SERIES
//
// Zero is a valid chart value.
//
// Null means the backend did not provide
// usable data for that financial series.
// ==========================================

function hasSeries(rows, key) {
  return rows.some(
    (row) =>
      row[key] !== null &&
      row[key] !== undefined
  );
}

// ==========================================
// FILTER AVAILABLE CHART SERIES
//
// Do not display legends for completely
// unavailable report fields.
// ==========================================

function availableSeries(rows, series) {
  return series.filter(
    (item) =>
      hasSeries(rows, item.dataKey)
  );
}

// ==========================================
// CHECK INCOMPLETE CHART SERIES
//
// A report may include some dates with
// missing financial values.
//
// These missing values are not treated
// as genuine zero amounts.
// ==========================================

function hasMissingSeriesValues(
  rows,
  series
) {
  return rows.some(
    (row) =>
      series.some(
        (item) =>
          row[item.dataKey] === null ||
          row[item.dataKey] === undefined
      )
  );
}

// ==========================================
// EXISTING EMPTY CHART
//
// Distinguishes unavailable information
// from an actual report containing zeros.
// ==========================================

function EmptyChart({ text }) {
  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-xl bg-slate-50 px-5 text-center">

      <BarChart3
        size={34}
        className="mb-3 text-slate-300"
        aria-hidden="true"
      />

      <p className="text-sm text-slate-500">
        {text}
      </p>

    </div>
  );
}

// ==========================================
// PARTIAL DATA NOTICE
// ==========================================

function PartialDataNotice({ visible }) {
  if (!visible) {
    return null;
  }

  return (
    <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">

      <AlertCircle
        size={16}
        className="shrink-0"
        aria-hidden="true"
      />

      <p>

        Some chart values are unavailable.
        Missing values are not treated as zero.

      </p>

    </div>
  );
}

// ==========================================
// CUSTOM FINANCIAL TOOLTIP
//
// Displays exact financial amounts.
//
// Invoice count series are displayed
// as integers rather than currency.
//
// filterNull={false} is configured
// on chart Tooltip components so missing
// values can be distinguished from zero.
// ==========================================

function FinancialTooltip({
  active,
  payload,
  label,
}) {
  if (
    !active ||
    !Array.isArray(payload) ||
    payload.length === 0
  ) {
    return null;
  }

  const source =
    payload[0]?.payload;

  const tooltipTitle =
    source?.tooltipLabel ??
    label ??
    "Report information";

  return (
    <div className="max-w-[320px] rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-lg">

      <p className="mb-3 font-bold text-[#17265B]">

        {tooltipTitle}

      </p>

      {payload.map((item, index) => {

        const isCount =
          item.dataKey === "invoiceCount";

        const formattedValue =
          isCount

            ? count(item.value)

            : money(item.value);

        return (
          <div
            key={`${item.dataKey}-${index}`}
            className="mt-2 flex items-center justify-between gap-6"
          >

            <span
              className="font-medium"
              style={{
                color:
                  item.color ||
                  COLORS.axis,
              }}
            >

              {item.name}

            </span>

            <strong className="whitespace-nowrap tabular-nums text-slate-700">

              {formattedValue}

            </strong>

          </div>
        );
      })}

    </div>
  );
}

// ==========================================
// REUSABLE CHART HEADER
//
// Existing dashboard heading colours
// and icon styles preserved.
// ==========================================

function ChartHeader({
  title,
  description,
  icon: Icon,
  children,
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">

      <div className="min-w-0">

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <Icon
            size={20}
            className="shrink-0 text-[#3654FF]"
            aria-hidden="true"
          />

          {title}

        </h3>

        {description && (
          <p className="mt-1 text-sm leading-relaxed text-slate-500">

            {description}

          </p>
        )}

      </div>

      {children}

    </div>
  );
}

// ==========================================
// CHART MODE SWITCH
//
// BAR  - Bar chart.
// LINE - Line chart.
//
// Existing Daily Sales chart mode
// functionality preserved.
// ==========================================

function ChartModeSwitch({
  mode,
  onChange,
}) {
  return (
    <div className="flex rounded-lg bg-slate-100 p-1">

      {[
        ["BAR", "Bar Chart"],
        ["LINE", "Line Chart"],
      ].map(([value, label]) => (

        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={
            "rounded-md px-3 py-2 text-xs font-bold " +

            (
              mode === value

                ? "bg-white text-[#3654FF] shadow-sm"

                : "text-slate-500 hover:text-slate-700"
            )
          }
        >

          {label}

        </button>

      ))}

    </div>
  );
}

// ==========================================
// CHART METRIC CONFIGURATION
// ==========================================

const DAILY_SALES_SERIES = [
  {
    dataKey: "directSales",
    name: "Direct Sales",
    color: COLORS.directSales,
  },
  {
    dataKey: "wholesaleSales",
    name: "Wholesale Sales",
    color: COLORS.wholesaleSales,
  },
];

const TOTAL_SALES_SERIES = [
  {
    dataKey: "totalSales",
    name: "Recorded Sales",
    color: COLORS.totalSales,
  },
];

const CASH_SERIES = [
  {
    dataKey: "totalCash",
    name: "Confirmed Cash",
    color: COLORS.totalCash,
  },
];

const NON_CASH_SERIES = [
  {
    dataKey: "bankTransfers",
    name: "Confirmed Bank Transfers",
    color: COLORS.bankTransfers,
  },
  {
    dataKey: "cheques",
    name: "Confirmed Cheques",
    color: COLORS.cheques,
  },
];

const HOURLY_SALES_SERIES = [
  {
    dataKey: "totalSales",
    name: "Recorded Sales",
    color: COLORS.directSales,
  },
  {
    dataKey: "totalCash",
    name: "Confirmed Cash",
    color: COLORS.totalCash,
  },
];

const INVOICE_COUNT_SERIES = [
  {
    dataKey: "invoiceCount",
    name: "Direct Invoices Created",
    color: COLORS.invoiceCount,
  },
];

// ==========================================
// REUSABLE REPORT CHART
//
// Supports:
// - Financial bar charts.
// - Financial line charts.
// - Invoice count charts.
//
// IMPORTANT:
//
// Grouped bars are used for multiple
// financial series.
//
// Missing values cannot accidentally
// appear as complete stacked totals.
//
// Recorded sales and confirmed cash
// remain separate series.
//
// No additional chart library is needed.
// ==========================================

function ReportChart({
  rows = [],
  series = [],
  mode = "BAR",
  emptyText = "Report data is unavailable.",
  countAxis = false,
  hourly = false,
  height = 320,
}) {
  const visibleSeries =
    availableSeries(
      rows,
      series
    );

  const hasValues =
    rows.length > 0 &&
    visibleSeries.length > 0;

  const incomplete =
    hasMissingSeriesValues(
      rows,
      visibleSeries
    );

  // ========================================
  // DETERMINE AXIS FORMAT
  // ========================================

  const axisFormatter =
    countAxis

      ? (value) => count(value)

      : compactMoney;

  // ========================================
  // SHARED X-AXIS SETTINGS
  //
  // Daily data uses the original date as
  // the category key.
  //
  // Prevents identical day/month labels
  // from different years becoming
  // indistinguishable categories.
  // ========================================

  const xDataKey =
    hourly
      ? "hour"
      : "date";

  const xTickFormatter =
    hourly

      ? (value) => hourLabel(value)

      : dateLabel;

  // ========================================
  // LINE POINT VISIBILITY
  //
  // Show points for single-day reports.
  //
  // Otherwise a line chart with only
  // one data point may appear empty.
  // ========================================

  const showDots =
    rows.length <= 15;

  return (
    <>

      <div
        className="mt-6 w-full min-w-0"
        style={{ height }}
      >

        {!hasValues ? (

          <EmptyChart
            text={emptyText}
          />

        ) : (

          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
          >

            {mode === "LINE" ? (

              // ==========================
              // LINE CHART
              // ==========================

              <LineChart
                data={rows}
                margin={CHART_MARGIN}
              >

                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={COLORS.grid}
                />

                <XAxis
                  dataKey={xDataKey}
                  tickFormatter={xTickFormatter}
                  tick={{
                    fontSize: 11,
                    fill: COLORS.axis,
                  }}
                  minTickGap={15}
                  interval="preserveStartEnd"
                  tickMargin={10}
                />

                <YAxis
                  tickFormatter={axisFormatter}
                  allowDecimals={!countAxis}
                  tick={{
                    fontSize: 11,
                    fill: COLORS.axis,
                  }}
                  width={65}
                  domain={[
                    (minimum) =>
                      Math.min(0, minimum),

                    (maximum) =>
                      maximum === 0
                        ? 1
                        : Math.max(0, maximum),
                  ]}
                />

                <Tooltip
                  filterNull={false}
                  content={
                    <FinancialTooltip />
                  }
                />

                <Legend
                  wrapperStyle={{
                    fontSize: "12px",
                    paddingTop: "12px",
                  }}
                />

                {visibleSeries.map((item) => (

                  <Line
                    key={item.dataKey}
                    type="linear"
                    dataKey={item.dataKey}
                    name={item.name}
                    stroke={item.color}
                    strokeWidth={3}
                    dot={
                      showDots
                        ? {
                            r: 3,
                            strokeWidth: 1,
                          }
                        : false
                    }
                    activeDot={{
                      r: 5,
                    }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />

                ))}

              </LineChart>

            ) : (

              // ==========================
              // BAR CHART
              // ==========================

              <BarChart
                data={rows}
                margin={CHART_MARGIN}
                barGap={4}
                barCategoryGap="25%"
              >

                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={COLORS.grid}
                />

                <XAxis
                  dataKey={xDataKey}
                  tickFormatter={xTickFormatter}
                  tick={{
                    fontSize: hourly ? 10 : 11,
                    fill: COLORS.axis,
                  }}
                  minTickGap={15}
                  interval="preserveStartEnd"
                  tickMargin={10}
                />

                <YAxis
                  tickFormatter={axisFormatter}
                  allowDecimals={!countAxis}
                  tick={{
                    fontSize: 11,
                    fill: COLORS.axis,
                  }}
                  width={65}
                  domain={[
                    (minimum) =>
                      Math.min(0, minimum),

                    (maximum) =>
                      maximum === 0
                        ? 1
                        : Math.max(0, maximum),
                  ]}
                />

                <Tooltip
                  filterNull={false}
                  content={
                    <FinancialTooltip />
                  }
                />

                <Legend
                  wrapperStyle={{
                    fontSize: "12px",
                    paddingTop: "12px",
                  }}
                />

                {visibleSeries.map((item) => (

                  <Bar
                    key={item.dataKey}
                    dataKey={item.dataKey}
                    name={item.name}
                    fill={item.color}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={55}
                    isAnimationActive={false}
                  />

                ))}

              </BarChart>

            )}

          </ResponsiveContainer>

        )}

      </div>

      {hasValues && (

        <PartialDataNotice
          visible={incomplete}
        />

      )}

    </>
  );
}

// ==========================================
// MAIN SALES PERFORMANCE CHART COMPONENT
//
// Existing props preserved:
//
// dailySales
// hourlySales
//
// Supplied by:
//
// SalesDailyReports.jsx
//
// Data retrieved from:
//
// GET /api/sales/reports/dashboard
//
// No additional API calls are made.
//
// ==========================================

export default function SalesPerformanceChart({
  dailySales,
  hourlySales,
}) {

  // ========================================
  // EXISTING DAILY SALES CHART MODE
  // ========================================

  const [
    chartMode,
    setChartMode,
  ] = useState("BAR");

  // ========================================
  // ADDITIONAL CHART MODES
  // ========================================

  const [
    totalSalesMode,
    setTotalSalesMode,
  ] = useState("LINE");

  const [
    cashChartMode,
    setCashChartMode,
  ] = useState("BAR");

  const [
    nonCashChartMode,
    setNonCashChartMode,
  ] = useState("BAR");

  const [
    hourlyChartMode,
    setHourlyChartMode,
  ] = useState("BAR");

  // ========================================
  // NORMALIZE DAILY CHART DATA
  //
  // Recomputed only when the parent
  // supplies updated daily report data.
  // ========================================

  const daily = useMemo(
    () => normalizeDaily(dailySales),
    [dailySales]
  );

  // ========================================
  // NORMALIZE HOURLY CHART DATA
  // ========================================

  const hourly = useMemo(
    () => normalizeHourly(hourlySales),
    [hourlySales]
  );

  // ========================================
  // CHECK AVAILABLE REPORT INFORMATION
  // ========================================

  const hasDailySales =
    hasSeries(daily, "directSales") ||
    hasSeries(daily, "wholesaleSales");

  const hasTotalSales =
    hasSeries(daily, "totalSales");

  const hasDailyCash =
    hasSeries(daily, "totalCash");

  const hasDailyBankTransfers =
    hasSeries(daily, "bankTransfers");

  const hasDailyCheques =
    hasSeries(daily, "cheques");

  const hasDailyNonCash =
    hasDailyBankTransfers ||
    hasDailyCheques;

  const hasHourlySales =
    hasSeries(hourly, "totalSales");

  const hasHourlyCash =
    hasSeries(hourly, "totalCash");

  const hasHourlyValues =
    hasHourlySales ||
    hasHourlyCash;

  const hasDailyInvoiceCount =
    hasSeries(daily, "invoiceCount");

  const hasHourlyInvoiceCount =
    hasSeries(hourly, "invoiceCount");

  // ========================================
  // CHECK INVALID DATE / HOUR ROWS
  //
  // Invalid records cannot be plotted
  // accurately on a chronological chart.
  //
  // Notify the manager rather than
  // assigning incorrect dates or hours.
  // ========================================

  const invalidDailyRows =
    Array.isArray(dailySales)

      ? Math.max(
          0,
          dailySales.length - daily.length
        )

      : 0;

  const invalidHourlyRows =
    Array.isArray(hourlySales)

      ? Math.max(
          0,
          hourlySales.length - hourly.length
        )

      : 0;

  const hasInvalidRows =
    invalidDailyRows > 0 ||
    invalidHourlyRows > 0;

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section
      className="space-y-5"
      aria-label="Sales performance charts"
    >

      {/* ================================== */}
      {/* CHART SECTION INTRODUCTION */}
      {/* ================================== */}

      <div>

        <h3 className="text-lg font-bold text-[#17265B]">

          Sales Performance Analysis

        </h3>

        <p className="mt-1 text-sm text-slate-500">

          Analyze sales trends, confirmed
          payment collections and invoice
          activity within the selected
          reporting period.

        </p>

      </div>

      {/* ================================== */}
      {/* INVALID REPORT ROW WARNING */}
      {/* ================================== */}

      {hasInvalidRows && (

        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >

          <AlertCircle
            size={19}
            className="shrink-0"
          />

          <div>

            <p className="font-semibold">

              Some report rows could not be plotted.

            </p>

            <p className="mt-1 text-xs leading-relaxed">

              {invalidDailyRows} invalid daily rows
              and {invalidHourlyRows} invalid hourly
              rows were excluded because their
              dates or hours could not be interpreted.

              Verify the corresponding backend
              reporting fields.

            </p>

          </div>

        </div>

      )}

      {/* ================================== */}
      {/* 1. DAILY SALES PERFORMANCE */}
      {/*
        Existing direct and wholesale sales
        comparison preserved.

        Grouped bars prevent partial data
        from being interpreted as a complete
        stacked sales total.
      */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <ChartHeader
          title="Daily Sales Performance"
          description="Recorded direct and wholesale sales by business date."
          icon={TrendingUp}
        >

          <ChartModeSwitch
            mode={chartMode}
            onChange={setChartMode}
          />

        </ChartHeader>

        <ReportChart
          rows={daily}
          series={DAILY_SALES_SERIES}
          mode={chartMode}
          height={330}
          emptyText="Daily direct and wholesale sales data is unavailable."
        />

        {hasDailySales && (

          <p className="mt-4 text-xs leading-relaxed text-slate-500">

            Direct sales are based on original
            saved sales invoices.

            Wholesale sales represent completed
            deliveries attributed by the
            reporting backend.

            Payment confirmation is not required
            for a valid direct invoice to be
            included in recorded sales.

          </p>

        )}

      </article>

      {/* ================================== */}
      {/* 2. TOTAL RECORDED SALES TREND */}
      {/*
        Displays the backend's totalSales
        field directly.

        Do not calculate total sales by
        adding confirmed payment collections.
      */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <ChartHeader
          title="Total Recorded Sales Trend"
          description="Combined recorded sales for each date, using the authoritative backend report totals."
          icon={TrendingUp}
        >

          <ChartModeSwitch
            mode={totalSalesMode}
            onChange={setTotalSalesMode}
          />

        </ChartHeader>

        <ReportChart
          rows={daily}
          series={TOTAL_SALES_SERIES}
          mode={totalSalesMode}
          height={300}
          emptyText="Total recorded sales data is unavailable."
        />

        {hasTotalSales && (

          <p className="mt-4 text-xs leading-relaxed text-slate-500">

            This chart shows recorded sales,
            not total money collected.

            Subsequent credit collections do
            not increase the original sales
            revenue.

          </p>

        )}

      </article>

      {/* ================================== */}
      {/* 3. DAILY CONFIRMED CASH */}
      {/*
        Existing cash collection chart
        preserved.

        Cash is reported on its actual
        collection date.
      */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <ChartHeader
          title="Daily Confirmed Cash Collections"
          description="Actual confirmed physical cash collected on each date, including collections against earlier invoices."
          icon={Wallet}
        >

          <ChartModeSwitch
            mode={cashChartMode}
            onChange={setCashChartMode}
          />

        </ChartHeader>

        <ReportChart
          rows={daily}
          series={CASH_SERIES}
          mode={cashChartMode}
          height={300}
          emptyText="Daily cash collection data is unavailable."
        />

        {hasDailyCash && (

          <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-800">

            Only confirmed physical cash
            collections belong to this chart.

            Confirmed bank transfers and
            cleared cheques are reported
            separately.

          </div>

        )}

      </article>

      {/* ================================== */}
      {/* 4. CONFIRMED NON-CASH PAYMENTS */}
      {/*
        Bank transfers and cleared cheques
        are shown separately.

        Pending bank slips and approved
        but uncleared cheques must not
        be counted as confirmed.

        Values are taken directly from
        the corresponding backend fields.
      */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <ChartHeader
          title="Daily Confirmed Non-Cash Payments"
          description="Confirmed bank transfer and cleared cheque amounts reported for each business date."
          icon={Landmark}
        >

          <ChartModeSwitch
            mode={nonCashChartMode}
            onChange={setNonCashChartMode}
          />

        </ChartHeader>

        <ReportChart
          rows={daily}
          series={NON_CASH_SERIES}
          mode={nonCashChartMode}
          height={300}
          emptyText="Daily confirmed bank transfer and cheque data is unavailable."
        />

        {hasDailyNonCash && (

          <p className="mt-4 text-xs leading-relaxed text-slate-500">

            Bank slips awaiting Admin review
            and cheques awaiting bank clearance
            must remain excluded from confirmed
            payment amounts.

            These non-cash payments do not
            increase physical cash collections.

          </p>

        )}

        {hasDailyNonCash &&
          (
            !hasDailyBankTransfers ||
            !hasDailyCheques
          ) && (

          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">

            {
              !hasDailyBankTransfers

                ? "Daily confirmed bank transfer values are unavailable."

                : "Daily confirmed cheque values are unavailable."
            }

          </p>

        )}

      </article>

      {/* ================================== */}
      {/* 5. HOURLY SALES PERFORMANCE */}
      {/*
        Existing hourly comparison of
        recorded sales and confirmed cash
        is preserved.

        The backend groups equivalent
        Sri Lanka business hours when
        multiple dates are selected.
      */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <ChartHeader
          title="Hourly Sales Performance"
          description="Recorded sales and confirmed cash collections grouped by Sri Lanka business hour. Equivalent hours are combined by the backend for multiple selected dates."
          icon={Clock3}
        >

          <ChartModeSwitch
            mode={hourlyChartMode}
            onChange={setHourlyChartMode}
          />

        </ChartHeader>

        <ReportChart
          rows={hourly}
          series={HOURLY_SALES_SERIES}
          mode={hourlyChartMode}
          hourly={true}
          height={330}
          emptyText="Hourly sales and cash collection data is unavailable."
        />

        {hasHourlyValues && (

          <p className="mt-4 text-xs leading-relaxed text-slate-500">

            Recorded sales and confirmed cash
            collections are independent
            financial measures.

            They must not be added together
            as total sales revenue.

          </p>

        )}

        {hasHourlyValues &&
          (
            !hasHourlySales ||
            !hasHourlyCash
          ) && (

          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">

            {
              !hasHourlySales

                ? "Hourly recorded sales values are unavailable."

                : "Hourly confirmed cash values are unavailable."
            }

          </p>

        )}

      </article>

      {/* ================================== */}
      {/* 6. INVOICE COUNT ANALYSIS */}
      {/*
        Uses actual invoice counts returned
        by SalesReportService.java.

        Invoice counts are not calculated
        from recentInvoices because that
        list may be limited or paginated.

        Counts are not monetary amounts.
      */}
      {/* ================================== */}

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">

        {/* ================================= */}
        {/* DAILY DIRECT INVOICE ACTIVITY */}
        {/* ================================= */}

        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <ChartHeader
            title="Daily Invoice Activity"
            description="Number of direct sales invoices created on each business date."
            icon={ReceiptText}
          />

          <ReportChart
            rows={daily}
            series={INVOICE_COUNT_SERIES}
            mode="BAR"
            countAxis={true}
            height={280}
            emptyText="Daily invoice counts are unavailable."
          />

          {hasDailyInvoiceCount && (

            <p className="mt-4 text-xs leading-relaxed text-slate-500">

              Includes direct invoices created
              using Cash, Credit, Bank Transfer
              and Cheque payment methods,
              according to the backend report.

            </p>

          )}

        </article>

        {/* ================================= */}
        {/* HOURLY DIRECT INVOICE ACTIVITY */}
        {/* ================================= */}

        <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <ChartHeader
            title="Hourly Invoice Activity"
            description="Number of direct sales invoices created during each business hour."
            icon={Clock3}
          />

          <ReportChart
            rows={hourly}
            series={INVOICE_COUNT_SERIES}
            mode="BAR"
            countAxis={true}
            hourly={true}
            height={280}
            emptyText="Hourly invoice counts are unavailable."
          />

          {hasHourlyInvoiceCount && (

            <p className="mt-4 text-xs leading-relaxed text-slate-500">

              Use this chart to identify
              periods with higher direct
              sales invoice activity.

              Multiple selected dates are
              grouped by corresponding
              business hours by the backend.

            </p>

          )}

        </article>

      </div>

      {/* ================================== */}
      {/* REPORTING INFORMATION */}
      {/* ================================== */}

      <div className="rounded-xl border border-slate-200 bg-white p-4">

        <div className="flex items-start gap-3">

          <AlertCircle
            size={19}
            className="shrink-0 text-[#3654FF]"
            aria-hidden="true"
          />

          <div>

            <p className="text-sm font-bold text-[#17265B]">

              Chart Interpretation

            </p>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">

              All chart values are retrieved
              from the authorized backend
              sales report.

              Recorded sales, physical cash,
              confirmed bank transfers and
              cleared cheque payments are
              separate reporting measures.

              Missing financial values are
              not replaced with zero.

              Missing dates and hours are
              not reconstructed using
              invented records.

              Invoice quantities are displayed
              as whole numbers.

              All monetary values are shown
              in Sri Lankan Rupees (LKR).

              Reporting dates and hours
              follow the Asia/Colombo
              business timezone.

            </p>

          </div>

        </div>

      </div>

    </section>
  );
}