// =====================================================
// SALES MONITORING CONSTANTS
// =====================================================

export const FACTORY_TIME_ZONE =
  "Asia/Colombo";

export const CURRENCY_CODE =
  "LKR";

export const CURRENCY_LOCALE =
  "en-LK";

export const DEFAULT_GRAPH_DAYS =
  7;

export const MAX_GRAPH_DAYS =
  366;

export const CASH_COLLECTION_STATUS =
  "CONFIRMED";

// =====================================================
// EXISTING DASHBOARD THEME
// =====================================================

export const SALES_MONITORING_COLORS = {
  primary: "#3654FF",

  navy: "#17265B",

  background: "#FFF9F3",

  border: "#E5EAF5",

  muted: "#71809C",

  outlet: "#3654FF",

  vehicle: "#17265B",

  outletCash: "#10B981",

  vehicleCash: "#0F766E",

  totalSales: "#17265B",

  totalCash: "#059669",

  success: "#059669",

  warning: "#D97706",

  error: "#DC2626",
};

// =====================================================
// CASH COLLECTION SOURCE TYPES
// =====================================================

export const CASH_SOURCE_TYPES = {
  OUTLET: "OUTLET",

  VEHICLE: "VEHICLE",
};

export const CASH_REFERENCE_TYPES = {
  OUTLET_SALE: "OUTLET_SALE",

  DIRECT_BILL: "DIRECT_BILL",

  WHOLESALE_ORDER: "WHOLESALE_ORDER",
};

// =====================================================
// CACHED FORMATTERS
// =====================================================

const moneyFormatter =
  new Intl.NumberFormat(
    CURRENCY_LOCALE,

    {
      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    }
  );

const countFormatter =
  new Intl.NumberFormat(
    CURRENCY_LOCALE,

    {
      maximumFractionDigits: 0,
    }
  );

const factoryDateFormatter =
  new Intl.DateTimeFormat(
    "en-CA",

    {
      timeZone: FACTORY_TIME_ZONE,

      year: "numeric",

      month: "2-digit",

      day: "2-digit",
    }
  );

// =====================================================
// SAFE NUMERIC CONVERSION
//
// Missing values are returned as null.
//
// No fallback to zero.
// =====================================================

export function numberValue(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean"
  ) {
    return null;
  }

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    !value.trim()
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

// =====================================================
// SAFE NON-NEGATIVE INTEGER
// =====================================================

export function countValue(value) {
  const number =
    numberValue(value);

  if (
    number === null ||
    !Number.isSafeInteger(number) ||
    number < 0
  ) {
    return null;
  }

  return number;
}

// =====================================================
// FORMAT SRI LANKAN RUPEES
//
// Example:
// 129780 -> Rs. 129,780.00
//
// Missing amount -> —
// Actual zero -> Rs. 0.00
// =====================================================

export function formatMoney(value) {
  const number =
    numberValue(value);

  if (number === null) {
    return "—";
  }

  return `Rs. ${moneyFormatter.format(number)}`;
}

// =====================================================
// FORMAT MONEY WITHOUT CURRENCY PREFIX
// =====================================================

export function formatAmount(value) {
  const number =
    numberValue(value);

  return number === null

    ? "—"

    : moneyFormatter.format(number);
}

// =====================================================
// FORMAT TRANSACTION COUNTS
// =====================================================

export function formatCount(value) {
  const number =
    countValue(value);

  return number === null

    ? "—"

    : countFormatter.format(number);
}

// =====================================================
// FORMAT CHART AXIS AMOUNTS
//
// 1000 -> 1k
// 1000000 -> 1M
// =====================================================

export function formatAxis(value) {
  const number =
    numberValue(value);

  if (number === null) {
    return "—";
  }

  const absolute =
    Math.abs(number);

  if (absolute >= 1000000000) {
    return `${Number(
      (number / 1000000000).toFixed(1)
    )}B`;
  }

  if (absolute >= 1000000) {
    return `${Number(
      (number / 1000000).toFixed(1)
    )}M`;
  }

  if (absolute >= 1000) {
    return `${Number(
      (number / 1000).toFixed(1)
    )}k`;
  }

  return String(number);
}

// =====================================================
// VALIDATE ISO BUSINESS DATE
//
// Supported format:
// YYYY-MM-DD
//
// Rejects invalid calendar dates.
// =====================================================

export function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date =
    new Date(`${value}T12:00:00.000Z`);

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return (
    date.toISOString().slice(0, 10) ===
    value
  );
}

// =====================================================
// GET TODAY'S FACTORY DATE
//
// Asia/Colombo is used regardless of the
// browser computer's configured timezone.
// =====================================================

export function getFactoryToday(
  now = new Date()
) {
  const date =
    now instanceof Date

      ? now

      : new Date(now);

  if (Number.isNaN(date.getTime())) {
    throw new Error(
      "Invalid date supplied."
    );
  }

  const parts =
    factoryDateFormatter.formatToParts(date);

  const year =
    parts.find(
      (part) => part.type === "year"
    )?.value;

  const month =
    parts.find(
      (part) => part.type === "month"
    )?.value;

  const day =
    parts.find(
      (part) => part.type === "day"
    )?.value;

  return `${year}-${month}-${day}`;
}

// =====================================================
// SHIFT DATE WITHOUT TIMEZONE ERRORS
//
// Examples:
//
// shiftDate("2026-12-07", -6)
// -> 2026-12-01
//
// shiftDate("2026-12-07", 1)
// -> 2026-12-08
// =====================================================

export function shiftDate(
  date,

  days
) {
  if (
    !isValidDate(date) ||
    !Number.isInteger(days)
  ) {
    throw new Error(
      "Invalid date or date offset."
    );
  }

  const parsed =
    new Date(`${date}T12:00:00.000Z`);

  parsed.setUTCDate(
    parsed.getUTCDate() + days
  );

  return parsed
    .toISOString()
    .slice(0, 10);
}

// =====================================================
// FORMAT BUSINESS DATE
//
// Default:
// 18 November 2026
//
// formatDate(value, false):
// 18 Nov
//
// formatDate(value, true):
// 18 Nov 2026
//
// Also supports an options object.
// =====================================================

export function formatDate(
  value,

  options = {}
) {
  if (!isValidDate(value)) {
    return "—";
  }

  const date =
    new Date(`${value}T12:00:00.000Z`);

  let formatOptions;

  if (typeof options === "boolean") {
    formatOptions = {
      day: "2-digit",

      month: "short",

      ...(options
        ? { year: "numeric" }
        : {}),
    };
  } else {
    formatOptions = {
      day: options.day ?? "numeric",

      month: options.month ?? "long",

      year: options.year ?? "numeric",
    };
  }

  return new Intl.DateTimeFormat(
    "en-GB",

    {
      ...formatOptions,

      timeZone: "UTC",
    }
  ).format(date);
}

// =====================================================
// FORMAT SHORT CHART DATE
// =====================================================

export function formatShortDate(value) {
  return formatDate(
    value,

    false
  );
}

// =====================================================
// FORMAT DATE RANGE
// =====================================================

export function formatDateRange(
  fromDate,

  toDate
) {
  if (
    !isValidDate(fromDate) ||
    !isValidDate(toDate)
  ) {
    return "—";
  }

  return (
    `${formatDate(fromDate, true)} – ` +
    `${formatDate(toDate, true)}`
  );
}

// =====================================================
// PARSE SERVER TIMESTAMP
//
// The backend supplies OffsetDateTime values.
// Require a timezone offset or UTC marker to avoid
// silently interpreting timestamps in browser time.
// =====================================================

function parseServerTimestamp(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())

      ? null

      : value;
  }

  if (
    typeof value !== "string" ||
    !/(Z|[+-]\d{2}:\d{2})$/i.test(value)
  ) {
    return null;
  }

  const date =
    new Date(value);

  return Number.isNaN(date.getTime())

    ? null

    : date;
}

// =====================================================
// FORMAT DATE AND TIME
//
// Always displayed in Sri Lankan time.
// =====================================================

export function formatDateTime(value) {
  const date =
    parseServerTimestamp(value);

  if (!date) {
    return "—";
  }

  return new Intl.DateTimeFormat(
    "en-GB",

    {
      timeZone: FACTORY_TIME_ZONE,

      day: "2-digit",

      month: "short",

      year: "numeric",

      hour: "2-digit",

      minute: "2-digit",

      second: "2-digit",

      hour12: true,
    }
  ).format(date);
}

// =====================================================
// FORMAT SEPARATE DATE AND TIME
//
// Used by RecentCashCollectionsTable.jsx.
// =====================================================

export function formatDateTimeParts(value) {
  const date =
    parseServerTimestamp(value);

  if (!date) {
    return {
      date: "—",

      time: "—",
    };
  }

  return {
    date:
      new Intl.DateTimeFormat(
        "en-GB",

        {
          timeZone: FACTORY_TIME_ZONE,

          day: "2-digit",

          month: "short",

          year: "numeric",
        }
      ).format(date),

    time:
      new Intl.DateTimeFormat(
        "en-GB",

        {
          timeZone: FACTORY_TIME_ZONE,

          hour: "2-digit",

          minute: "2-digit",

          second: "2-digit",

          hour12: true,
        }
      ).format(date),
  };
}

// =====================================================
// FORMAT 24-HOUR VALUE AS 12-HOUR TIME
//
// 0  -> 12:00 AM
// 12 -> 12:00 PM
// 15 -> 3:00 PM
// =====================================================

export function formatHour(value) {
  const hour =
    countValue(value);

  if (
    hour === null ||
    hour > 23
  ) {
    return "—";
  }

  const period =
    hour >= 12
      ? "PM"
      : "AM";

  const displayHour =
    hour % 12 || 12;

  return `${displayHour}:00 ${period}`;
}

// =====================================================
// FORMAT 24-HOUR CHART LABEL
//
// 0  -> 00:00
// 9  -> 09:00
// 15 -> 15:00
// =====================================================

export function formatHourLabel(value) {
  const hour =
    countValue(value);

  if (
    hour === null ||
    hour > 23
  ) {
    return "—";
  }

  return (
    `${String(hour).padStart(2, "0")}:00`
  );
}

// =====================================================
// CALCULATE INCLUSIVE DATE RANGE
// =====================================================

export function getDateRangeDays(
  fromDate,

  toDate
) {
  if (
    !isValidDate(fromDate) ||
    !isValidDate(toDate) ||
    fromDate > toDate
  ) {
    return null;
  }

  const start =
    Date.parse(`${fromDate}T00:00:00Z`);

  const end =
    Date.parse(`${toDate}T00:00:00Z`);

  return (
    Math.round(
      (end - start) / 86400000
    ) + 1
  );
}

// =====================================================
// CREATE DEFAULT DASHBOARD FILTERS
//
// Last seven days including today.
// =====================================================

export function createDefaultFilters(
  today = getFactoryToday()
) {
  return {
    date: today,

    fromDate: shiftDate(
      today,

      -(DEFAULT_GRAPH_DAYS - 1)
    ),

    toDate: today,
  };
}

// =====================================================
// CREATE QUICK DATE RANGE FILTERS
//
// Supports:
// Last 7 days.
// Last 30 days.
// Last 90 days.
//
// Maximum: 366 days.
// =====================================================

export function createDateRangeFilters(
  days,

  today = getFactoryToday()
) {
  if (
    !Number.isInteger(days) ||
    days < 1 ||
    days > MAX_GRAPH_DAYS
  ) {
    throw new Error(
      `Date range must be between 1 and ${MAX_GRAPH_DAYS} days.`
    );
  }

  return {
    date: today,

    fromDate: shiftDate(
      today,

      -(days - 1)
    ),

    toDate: today,
  };
}

// =====================================================
// VALIDATE SALES DASHBOARD FILTERS
//
// Matches the existing backend date restrictions.
//
// Returns null when valid.
// Returns an error message when invalid.
// =====================================================

export function validateFilters(
  filters,

  today = getFactoryToday()
) {
  const date =
    filters?.date ??
    filters?.businessDate;

  const fromDate =
    filters?.fromDate;

  const toDate =
    filters?.toDate;

  if (
    !isValidDate(date) ||
    !isValidDate(fromDate) ||
    !isValidDate(toDate)
  ) {
    return (
      "Select a valid business date " +
      "and both reporting dates."
    );
  }

  if (fromDate > toDate) {
    return (
      "Start date cannot be after end date."
    );
  }

  if (
    date > today ||
    fromDate > today ||
    toDate > today
  ) {
    return (
      "Future reporting dates are not allowed."
    );
  }

  if (
    date < fromDate ||
    date > toDate
  ) {
    return (
      "Selected business date must be " +
      "within the graph date range."
    );
  }

  const days =
    getDateRangeDays(
      fromDate,

      toDate
    );

  if (
    days === null ||
    days > MAX_GRAPH_DAYS
  ) {
    return (
      `Sales date range cannot exceed ` +
      `${MAX_GRAPH_DAYS} days.`
    );
  }

  return null;
}

// =====================================================
// VALIDATE COMPLETE DASHBOARD RESPONSE
//
// Expected existing Spring Boot response:
//
// businessDate
// fromDate
// toDate
// timeZone
// generatedAt
// refreshIntervalMs
// updateMode
// summary
// dailySales
// hourlyCashCollections
// outletSales
// vehicleSales
// recentCashCollections
//
// The existing DTO structure is preserved.
// =====================================================

const SUMMARY_MONEY_FIELDS = [
  "outletSales",

  "vehicleSales",

  "totalSales",

  "outletCashCollected",

  "vehicleCashCollected",

  "totalCashCollected",
];

const SUMMARY_COUNT_FIELDS = [
  "outletTransactionCount",

  "vehicleTransactionCount",

  "totalTransactionCount",

  "outletCashTransactionCount",

  "vehicleCashTransactionCount",

  "totalCashTransactionCount",
];

export function validateDashboard(data) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      "Invalid sales dashboard response."
    );
  }

  if (
    !data.summary ||
    typeof data.summary !== "object" ||
    Array.isArray(data.summary)
  ) {
    throw new Error(
      "Sales summary is missing from the dashboard response."
    );
  }

  // Validate response arrays.

  const requiredArrays = [
    "dailySales",

    "hourlyCashCollections",

    "outletSales",

    "vehicleSales",

    "recentCashCollections",
  ];

  for (const field of requiredArrays) {
    if (!Array.isArray(data[field])) {
      throw new Error(
        `Invalid dashboard field: ${field}.`
      );
    }

    if (
      data[field].some(
        (row) =>
          !row ||
          typeof row !== "object" ||
          Array.isArray(row)
      )
    ) {
      throw new Error(
        `Invalid records in dashboard field: ${field}.`
      );
    }
  }

  // Validate required financial amounts.
  // Actual zero values are accepted.

  for (const field of SUMMARY_MONEY_FIELDS) {
    if (
      numberValue(data.summary[field]) === null
    ) {
      throw new Error(
        `Missing or invalid sales summary amount: ${field}.`
      );
    }
  }

  // Validate transaction counts.

  for (const field of SUMMARY_COUNT_FIELDS) {
    if (
      countValue(data.summary[field]) === null
    ) {
      throw new Error(
        `Missing or invalid transaction count: ${field}.`
      );
    }
  }

  // Validate business dates.

  if (
    !isValidDate(data.businessDate) ||
    !isValidDate(data.fromDate) ||
    !isValidDate(data.toDate)
  ) {
    throw new Error(
      "The server returned invalid reporting dates."
    );
  }

  if (
    data.fromDate > data.toDate ||
    data.businessDate < data.fromDate ||
    data.businessDate > data.toDate
  ) {
    throw new Error(
      "The server returned an invalid reporting period."
    );
  }

  // Preserve the original backend response.
  // No financial totals are recalculated here.

  return data;
}

// =====================================================
// NORMALIZE DAILY SALES CHART DATA
//
// No missing amount is replaced with zero.
// =====================================================

export function normalizeDailySalesData(
  data = []
) {
  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .filter(
      (row) =>
        row &&
        isValidDate(row.businessDate)
    )
    .map((row) => {
      const normalized = {
        ...row,
      };

      for (
        const field
        of SUMMARY_MONEY_FIELDS
      ) {
        normalized[field] =
          numberValue(row[field]);
      }

      for (
        const field
        of SUMMARY_COUNT_FIELDS
      ) {
        normalized[field] =
          countValue(row[field]);
      }

      return normalized;
    })
    .sort(
      (a, b) =>
        a.businessDate.localeCompare(
          b.businessDate
        )
    );
}

// =====================================================
// NORMALIZE HOURLY CASH COLLECTION CHART DATA
//
// Backend normally returns all 24 hours.
//
// Missing hours are represented by null amounts,
// not invented zero-value transactions.
// =====================================================

export function normalizeHourlyCashData(
  data = []
) {
  if (!Array.isArray(data)) {
    return [];
  }

  const byHour = new Map();

  for (const row of data) {
    const hour =
      countValue(row?.hour);

    if (
      hour === null ||
      hour > 23
    ) {
      continue;
    }

    if (byHour.has(hour)) {
      throw new Error(
        `Duplicate hourly cash collection record: ${hour}.`
      );
    }

    byHour.set(
      hour,

      {
        ...row,

        hour,

        hourLabel:
          row.hourLabel ||
          formatHourLabel(hour),

        outletCashCollected:
          numberValue(
            row.outletCashCollected
          ),

        vehicleCashCollected:
          numberValue(
            row.vehicleCashCollected
          ),

        totalCashCollected:
          numberValue(
            row.totalCashCollected
          ),

        outletCashTransactionCount:
          countValue(
            row.outletCashTransactionCount
          ),

        vehicleCashTransactionCount:
          countValue(
            row.vehicleCashTransactionCount
          ),

        totalCashTransactionCount:
          countValue(
            row.totalCashTransactionCount
          ),
      }
    );
  }

  return Array.from(
    { length: 24 },

    (_, hour) => {
      return (
        byHour.get(hour) ||

        {
          hour,

          hourLabel:
            formatHourLabel(hour),

          outletCashCollected: null,

          vehicleCashCollected: null,

          totalCashCollected: null,

          outletCashTransactionCount: null,

          vehicleCashTransactionCount: null,

          totalCashTransactionCount: null,
        }
      );
    }
  );
}

// =====================================================
// SUM MONEY FIELD
//
// Uses integer cents to avoid normal floating-point
// accumulation errors for two-decimal-place amounts.
//
// Authoritative accounting totals remain in the
// Spring Boot backend using BigDecimal.
// =====================================================

export function sumMoneyField(
  rows,

  field
) {
  if (!Array.isArray(rows)) {
    return null;
  }

  let totalCents = 0;

  for (const row of rows) {
    const amount =
      numberValue(row?.[field]);

    if (amount === null) {
      return null;
    }

    const scaledAmount =
      amount * 100;

    const cents =
      Math.round(scaledAmount);

    if (
      !Number.isSafeInteger(cents) ||
      Math.abs(
        scaledAmount - cents
      ) > 0.000001
    ) {
      return null;
    }

    totalCents += cents;

    if (
      !Number.isSafeInteger(totalCents)
    ) {
      return null;
    }
  }

  return totalCents / 100;
}

// =====================================================
// SUM TRANSACTION COUNT FIELD
// =====================================================

export function sumCountField(
  rows,

  field
) {
  if (!Array.isArray(rows)) {
    return null;
  }

  let total = 0;

  for (const row of rows) {
    const count =
      countValue(row?.[field]);

    if (count === null) {
      return null;
    }

    total += count;

    if (!Number.isSafeInteger(total)) {
      return null;
    }
  }

  return total;
}

// =====================================================
// COMPATIBILITY SUM HELPER
//
// Transaction count fields are handled separately
// from financial amount fields.
// =====================================================

export function sumField(
  rows,

  field
) {
  if (
    typeof field === "string" &&
    field.toLowerCase().endsWith("count")
  ) {
    return sumCountField(
      rows,

      field
    );
  }

  return sumMoneyField(
    rows,

    field
  );
}

// =====================================================
// CALCULATE DAILY REPORTING PERIOD TOTALS
//
// Used for frontend graph display only.
//
// Backend summary remains authoritative for
// individual business-day financial totals.
// =====================================================

export function calculateDailyTotals(
  data = []
) {
  const rows =
    normalizeDailySalesData(data);

  if (!rows.length) {
    return {
      outletSales: null,

      vehicleSales: null,

      totalSales: null,

      outletCashCollected: null,

      vehicleCashCollected: null,

      totalCashCollected: null,

      outletTransactionCount: null,

      vehicleTransactionCount: null,

      totalTransactionCount: null,

      outletCashTransactionCount: null,

      vehicleCashTransactionCount: null,

      totalCashTransactionCount: null,
    };
  }

  const result = {};

  const uniqueDates =
    new Set(
      rows.map(
        (row) => row.businessDate
      )
    );

  if (
    uniqueDates.size !== rows.length
  ) {
    throw new Error(
      "Duplicate business dates found in daily sales data."
    );
  }

  for (
    const field
    of SUMMARY_MONEY_FIELDS
  ) {
    result[field] =
      sumMoneyField(
        rows,

        field
      );
  }

  for (
    const field
    of SUMMARY_COUNT_FIELDS
  ) {
    result[field] =
      sumCountField(
        rows,

        field
      );
  }

  return result;
}

// =====================================================
// CALCULATE HOURLY CASH STATISTICS
// =====================================================

export function calculateHourlyCashStatistics(
  data = []
) {
  const rows =
    normalizeHourlyCashData(data);

  const total =
    rows.length === 24

      ? sumMoneyField(
          rows,

          "totalCashCollected"
        )

      : null;

  const transactions =
    rows.length === 24

      ? sumCountField(
          rows,

          "totalCashTransactionCount"
        )

      : null;

  let peakHour = null;

  if (total !== null) {
    for (const row of rows) {
      const amount =
        numberValue(
          row.totalCashCollected
        );

      if (
        amount !== null &&
        amount > 0 &&
        (
          peakHour === null ||
          amount >
            peakHour.totalCashCollected
        )
      ) {
        peakHour = row;
      }
    }
  }

  return {
    total,

    transactions,

    peakHour,
  };
}

// =====================================================
// NORMALIZE STATUS TEXT
// =====================================================

export function normalizeStatus(value) {
  return String(
    value ?? ""
  )
    .trim()
    .toUpperCase();
}

// =====================================================
// CHECK CONFIRMED PHYSICAL CASH COLLECTION
//
// Allowed sources:
//
// OUTLET / OUTLET_SALE
//
// VEHICLE / DIRECT_BILL
//
// VEHICLE / WHOLESALE_ORDER
//
// Bank transfers, cheques and unpaid credits
// are not included as physical cash.
// =====================================================

export function isConfirmedCash(row) {
  if (!row) {
    return false;
  }

  if (
    normalizeStatus(
      row.collectionStatus
    ) !== CASH_COLLECTION_STATUS
  ) {
    return false;
  }

  const sourceType =
    normalizeStatus(
      row.sourceType
    );

  const referenceType =
    normalizeStatus(
      row.referenceType
    );

  return (
    (
      sourceType === "OUTLET" &&
      referenceType === "OUTLET_SALE"
    ) ||

    (
      sourceType === "VEHICLE" &&
      (
        referenceType === "DIRECT_BILL" ||
        referenceType === "WHOLESALE_ORDER"
      )
    )
  );
}

// =====================================================
// FILTER CONFIRMED CASH COLLECTIONS
// =====================================================

export function filterConfirmedCashCollections(
  rows = []
) {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows.filter(
    isConfirmedCash
  );
}

// =====================================================
// GET CASH COLLECTION SOURCE LABEL
//
// Supports either:
//
// getCashSourceLabel(row)
//
// getCashSourceLabel(sourceType, referenceType)
//
// getCashSourceLabel(referenceType)
// =====================================================

export function getCashSourceLabel(
  source,

  reference
) {
  const sourceType =
    typeof source === "object" &&
    source !== null

      ? normalizeStatus(source.sourceType)

      : normalizeStatus(source);

  const referenceType =
    typeof source === "object" &&
    source !== null

      ? normalizeStatus(source.referenceType)

      : normalizeStatus(
          reference ?? source
        );

  if (
    referenceType === "OUTLET_SALE" &&
    (
      sourceType === "OUTLET" ||
      sourceType === "OUTLET_SALE"
    )
  ) {
    return "Outlet POS";
  }

  if (
    referenceType === "DIRECT_BILL" &&
    (
      sourceType === "VEHICLE" ||
      sourceType === "DIRECT_BILL"
    )
  ) {
    return "Direct Sale";
  }

  if (
    referenceType === "WHOLESALE_ORDER" &&
    (
      sourceType === "VEHICLE" ||
      sourceType === "WHOLESALE_ORDER"
    )
  ) {
    return "Wholesale Order";
  }

  return "Unknown Source";
}

// =====================================================
// GET CASH RECEIPT REFERENCE LABEL
// =====================================================

export function referenceLabel(row) {
  const id =
    row?.referenceId ?? "—";

  switch (
    normalizeStatus(row?.referenceType)
  ) {
    case "OUTLET_SALE":

      return `Sale #${id}`;

    case "DIRECT_BILL":

      return `Bill #${id}`;

    case "WHOLESALE_ORDER":

      return `Order #${id}`;

    default:

      return `Reference #${id}`;
  }
}

// =====================================================
// GET HUMAN-READABLE STATUS LABEL
//
// ON_THE_WAY -> On The Way
// PARTIALLY_PAID -> Partially Paid
// =====================================================

export function formatStatus(value) {
  const status =
    normalizeStatus(value);

  if (!status) {
    return "Unknown";
  }

  return status
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(
      /\b\w/g,

      (letter) =>
        letter.toUpperCase()
    );
}

// =====================================================
// VEHICLE STATUS STYLES
// =====================================================

export function getVehicleStatusClass(
  value
) {
  const status =
    normalizeStatus(value);

  const styles = {
    ACTIVE:
      "bg-emerald-50 text-emerald-700",

    AVAILABLE:
      "bg-emerald-50 text-emerald-700",

    ONLINE:
      "bg-emerald-50 text-emerald-700",

    ON_THE_WAY:
      "bg-blue-50 text-blue-700",

    IN_TRANSIT:
      "bg-blue-50 text-blue-700",

    IN_USE:
      "bg-blue-50 text-blue-700",

    BUSY:
      "bg-amber-50 text-amber-700",

    MAINTENANCE:
      "bg-amber-50 text-amber-700",

    INACTIVE:
      "bg-gray-100 text-gray-600",

    OFFLINE:
      "bg-gray-100 text-gray-600",
  };

  return (
    styles[status] ||
    "bg-gray-100 text-gray-600"
  );
}

// =====================================================
// OUTLET STATUS LABEL
// =====================================================

export function getOutletStatusLabel(active) {
  if (active === true) {
    return "Active";
  }

  if (active === false) {
    return "Inactive";
  }

  return "Unknown";
}

// =====================================================
// OUTLET STATUS STYLES
// =====================================================

export function getOutletStatusClass(active) {
  return active === true

    ? "bg-emerald-50 text-emerald-700"

    : "bg-gray-100 text-gray-600";
}

// =====================================================
// CASH SOURCE STYLES
// =====================================================

export function getCashSourceClass(
  referenceType
) {
  switch (
    normalizeStatus(referenceType)
  ) {
    case "OUTLET_SALE":

      return (
        "bg-blue-50 text-blue-700"
      );

    case "DIRECT_BILL":

      return (
        "bg-violet-50 text-violet-700"
      );

    case "WHOLESALE_ORDER":

      return (
        "bg-indigo-50 text-indigo-700"
      );

    default:

      return (
        "bg-gray-100 text-gray-600"
      );
  }
}

// =====================================================
// SORT NUMERIC TABLE VALUES
//
// Missing values are always placed last,
// regardless of ascending/descending order.
// =====================================================

export function compareNumericValues(
  first,

  second,

  direction = "desc"
) {
  const a =
    numberValue(first);

  const b =
    numberValue(second);

  if (a === null) {
    return b === null ? 0 : 1;
  }

  if (b === null) {
    return -1;
  }

  return direction === "asc"

    ? a - b

    : b - a;
}

// =====================================================
// SORT TEXT TABLE VALUES
// =====================================================

export function compareTextValues(
  first,

  second,

  direction = "asc"
) {
  const a =
    String(first ?? "").trim();

  const b =
    String(second ?? "").trim();

  if (!a) {
    return !b ? 0 : 1;
  }

  if (!b) {
    return -1;
  }

  const comparison =
    a.localeCompare(
      b,

      undefined,

      {
        sensitivity: "base",

        numeric: true,
      }
    );

  return direction === "asc"

    ? comparison

    : -comparison;
}

// =====================================================
// SORT RECENT CASH COLLECTIONS
//
// Most recently collected cash appears first.
// =====================================================

export function sortRecentCashCollections(
  data = []
) {
  if (!Array.isArray(data)) {
    return [];
  }

  return [...data]
    .filter(Boolean)
    .sort((a, b) => {
      const first =
        parseServerTimestamp(
          a.collectedAt
        )?.getTime() ?? -Infinity;

      const second =
        parseServerTimestamp(
          b.collectedAt
        )?.getTime() ?? -Infinity;

      if (first !== second) {
        return second - first;
      }

      const sourceComparison =
        compareTextValues(
          a.sourceType,

          b.sourceType
        );

      if (sourceComparison !== 0) {
        return sourceComparison;
      }

      return compareNumericValues(
        a.collectionId,

        b.collectionId,

        "desc"
      );
    });
}

// =====================================================
// CONNECTION STATUS LABELS
// =====================================================

export function getConnectionStatusLabel(
  status
) {
  const labels = {
    CONNECTING:
      "Connecting",

    CONNECTED:
      "Live monitoring",

    DISCONNECTED:
      "Connection unavailable",

    OFFLINE:
      "Offline",

    PAUSED:
      "Auto refresh paused",

    SUSPENDED:
      "Monitoring suspended",

    AUTH_REQUIRED:
      "Authentication required",

    DISABLED:
      "Monitoring disabled",
  };

  return (
    labels[normalizeStatus(status)] ||
    "Unknown connection status"
  );
}

// =====================================================
// ERROR MESSAGE HELPER
// =====================================================

export function errorMessage(
  error,

  fallback =
    "Unable to retrieve sales monitoring information."
) {
  if (
    typeof error === "string" &&
    error.trim()
  ) {
    return error;
  }

  return (
    error?.message ||
    fallback
  );
}

// =====================================================
// COMPATIBILITY EXPORTS
// =====================================================

export const formatCurrency =
  formatMoney;

export const formatChartAxis =
  formatAxis;

export const formatBusinessDate =
  formatDate;

export const getToday =
  getFactoryToday;

export const getDefaultFilters =
  createDefaultFilters;

export const getReferenceLabel =
  referenceLabel;

export const toNumber =
  numberValue;