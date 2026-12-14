import { useMemo } from "react";

import {
  CreditCard,
  Wallet,
  Landmark,
  CheckCircle2,
  AlertCircle,
  ReceiptText,
  Clock3,
  PieChart as PieChartIcon,
} from "lucide-react";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

// ==========================================
// CONFIGURATION
// ==========================================

const DISPLAY_LOCALE = "en-LK";

const CURRENCY = "LKR";

// ==========================================
// EXISTING PAYMENT METHOD CONFIGURATION
//
// Original payment methods and colours
// remain unchanged.
// ==========================================

const METHODS = [
  {
    method: "CASH",
    label: "Cash",
    color: "#059669",
  },
  {
    method: "CREDIT",
    label: "Credit",
    color: "#F59E0B",
  },
  {
    method: "BANK_TRANSFER",
    label: "Bank Transfer",
    color: "#3654FF",
  },
  {
    method: "CHEQUE",
    label: "Cheque",
    color: "#8B5CF6",
  },
];

// ==========================================
// CONFIRMED COLLECTION CONFIGURATION
//
// Physical cash, confirmed direct bank
// transfers and cleared direct cheques
// are separate collection categories.
//
// CREDIT is an invoice payment method,
// not an additional collection category.
// ==========================================

const COLLECTION_COLORS = {
  cash: "#059669",
  bankTransfer: "#3654FF",
  cheque: "#8B5CF6",
};

// ==========================================
// VALIDATE REPORT NUMERIC VALUES
//
// Accept:
// - Valid numbers.
// - Numeric strings.
// - Genuine zero values.
//
// Reject:
// - Missing values.
// - Empty strings.
// - Boolean values.
// - Objects.
// - Negative financial amounts.
// - Non-finite numbers.
//
// Missing values must not be converted
// into zero.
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

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    return null;
  }

  return amount;
}

// ==========================================
// VALIDATE INVOICE COUNT
//
// Invoice counts must be non-negative
// whole numbers.
// ==========================================

function validCount(value) {
  const amount = numeric(value);

  if (
    amount === null ||
    !Number.isSafeInteger(amount)
  ) {
    return null;
  }

  return amount;
}

// ==========================================
// SELECT AVAILABLE BACKEND FIELD
//
// Preserve genuine zero values.
//
// Do not replace an invalid supplied
// value with a different financial
// amount.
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
// SAFE OBJECT
// ==========================================

function safeObject(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {};
  }

  return value;
}

// ==========================================
// MONEY FORMATTER
//
// Missing amounts remain unavailable.
//
// Genuine zero amounts are displayed
// as LKR 0.00.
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
// COUNT FORMATTER
// ==========================================

function number(value) {
  const amount = validCount(value);

  return amount === null

    ? "—"

    : amount.toLocaleString(
        DISPLAY_LOCALE,
        {
          maximumFractionDigits: 0,
        }
      );
}

// ==========================================
// PERCENTAGE FORMATTER
// ==========================================

function percentage(value) {
  const amount = numeric(value);

  if (amount === null) {
    return "—";
  }

  return `${amount.toLocaleString(
    DISPLAY_LOCALE,
    {
      minimumFractionDigits: 1,

      maximumFractionDigits: 1,
    }
  )}%`;
}

// ==========================================
// CALCULATE DISPLAY PERCENTAGE
//
// Used only for presentation.
//
// Does not modify original invoice
// amounts or backend payment balances.
//
// If the denominator is missing or zero,
// the percentage is unavailable.
// ==========================================

function calculatePercentage(
  amount,
  total
) {
  const value = numeric(amount);

  const denominator = numeric(total);

  if (
    value === null ||
    denominator === null ||
    denominator <= 0
  ) {
    return null;
  }

  const result =
    (value / denominator) * 100;

  return Number.isFinite(result)

    ? result

    : null;
}

// ==========================================
// SAFE FINANCIAL SUM
//
// Calculate a presentation total only
// when every required component is
// available.
//
// Prevent incomplete values from being
// represented as complete totals.
//
// Convert monetary amounts to cents
// before adding them to reduce floating
// point rounding differences.
// ==========================================

function sumMoney(values) {
  if (
    !Array.isArray(values) ||
    values.length === 0
  ) {
    return null;
  }

  let totalCents = 0;

  for (const value of values) {
    const amount = numeric(value);

    if (amount === null) {
      return null;
    }

    const cents =
      Math.round(amount * 100);

    if (
      !Number.isSafeInteger(cents) ||
      Math.abs(
        amount - cents / 100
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

// ==========================================
// COMPARE FINANCIAL VALUES
//
// Used for detecting inconsistent
// report totals.
//
// No database correction is performed.
// ==========================================

function sameMoney(first, second) {
  const firstValue = numeric(first);

  const secondValue = numeric(second);

  if (
    firstValue === null ||
    secondValue === null
  ) {
    return false;
  }

  return (
    Math.round(firstValue * 100) ===
    Math.round(secondValue * 100)
  );
}

// ==========================================
// NORMALIZE PAYMENT METHOD
//
// Supports existing payment method
// naming conventions.
// ==========================================

function normalizeMethod(value) {
  const method = String(
    value ?? ""
  )
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (method === "BANKTRANSFER") {
    return "BANK_TRANSFER";
  }

  if (method === "CHECK") {
    return "CHEQUE";
  }

  return method;
}

// ==========================================
// NORMALIZE BACKEND PAYMENT BREAKDOWN
//
// Expected payment methods:
//
// CASH
// CREDIT
// BANK_TRANSFER
// CHEQUE
//
// Existing financial fields:
//
// invoiceCount
// totalAmount
// confirmedPaid
// remainingBalance
// periodCollections
//
// Alternative DTO field names are
// supported.
//
// IMPORTANT:
//
// The backend should return one summary
// row per payment method.
//
// Duplicate rows are not automatically
// summed because that could duplicate
// financial totals.
//
// Missing payment methods remain visible
// as unavailable rather than zero.
// ==========================================

function normalizeBreakdown(source) {
  const sourceAvailable =
    Array.isArray(source);

  const sourceRows =
    sourceAvailable

      ? source

      : [];

  const grouped =
    new Map();

  const warnings = [];

  let invalidRows = 0;

  let unsupportedRows = 0;

  // ========================================
  // GROUP ROWS BY PAYMENT METHOD
  // ========================================

  for (const row of sourceRows) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row)
    ) {
      invalidRows += 1;

      continue;
    }

    const method =
      normalizeMethod(
        firstAvailable(
          row.paymentMethod,

          row.method,

          row.payment_method
        )
      );

    const supported =
      METHODS.some(
        (config) =>
          config.method === method
      );

    if (!supported) {
      unsupportedRows += 1;

      continue;
    }

    if (!grouped.has(method)) {
      grouped.set(method, []);
    }

    grouped.get(method).push(row);
  }

  if (invalidRows > 0) {
    warnings.push(
      `${invalidRows} invalid payment report row(s) were excluded.`
    );
  }

  if (unsupportedRows > 0) {
    warnings.push(
      `${unsupportedRows} unsupported payment method row(s) were excluded.`
    );
  }

  // ========================================
  // PRESERVE ALL FOUR PAYMENT METHODS
  // ========================================

  const rows = METHODS.map((config) => {
    const matching =
      grouped.get(config.method) || [];

    const duplicate =
      matching.length > 1;

    if (duplicate) {
      warnings.push(
        `Multiple summary rows were returned for ${config.label}. ` +
        "Its values are unavailable until the backend response is corrected."
      );
    }

    const row =
      matching.length === 1

        ? matching[0]

        : {};

    // ======================================
    // INVOICE COUNT
    // ======================================

    const invoiceCount = validCount(
      firstAvailable(
        row.invoiceCount,

        row.totalInvoices,

        row.directInvoiceCount,

        row.directInvoices,

        row.count
      )
    );

    // ======================================
    // ORIGINAL INVOICE VALUE
    //
    // Not the actual collected amount.
    // ======================================

    const totalAmount = numeric(
      firstAvailable(
        row.totalAmount,

        row.totalSales,

        row.totalSalesAmount,

        row.invoiceAmount,

        row.totalInvoiceAmount,

        row.invoiceTotal,

        row.invoiceValue,

        row.salesAmount,

        row.totalInvoiceValue
      )
    );

    // ======================================
    // CURRENT CONFIRMED PAYMENTS
    //
    // Confirmed payments against invoices
    // in the selected sales period.
    //
    // May include payments recorded after
    // the original invoice date.
    // ======================================

    const confirmedPaid = numeric(
      firstAvailable(
        row.confirmedPaid,

        row.confirmedAmount,

        row.paidAmount,

        row.confirmedPayments,

        row.totalConfirmedPaid,

        row.confirmedPaymentAmount
      )
    );

    // ======================================
    // CURRENT OUTSTANDING BALANCE
    //
    // Backend-provided amount.
    //
    // Do not independently change the
    // remaining invoice balance.
    // ======================================

    const remainingBalance = numeric(
      firstAvailable(
        row.remainingBalance,

        row.outstandingBalance,

        row.outstandingAmount,

        row.totalOutstandingBalance,

        row.unpaidAmount
      )
    );

    // ======================================
    // ACTUAL PERIOD COLLECTIONS
    //
    // Payment collections recorded during
    // the selected report dates.
    //
    // These may relate to invoices created
    // before the selected period.
    //
    // Do not use confirmedPaid as a
    // fallback for period collections.
    // ======================================

    const periodCollections = numeric(
      firstAvailable(
        row.periodCollections,

        row.collectedAmount,

        row.confirmedCollections,

        row.periodConfirmedCollections,

        row.collectionsDuringPeriod,

        row.periodCollectionAmount,

        row.totalPeriodCollections
      )
    );

    // ======================================
    // CHECK PAYMENT CONSISTENCY
    //
    // Detect unexpected values without
    // modifying backend records.
    // ======================================

    let inconsistent = false;

    if (
      totalAmount !== null &&
      confirmedPaid !== null &&
      confirmedPaid > totalAmount
    ) {
      inconsistent = true;
    }

    if (
      totalAmount !== null &&
      remainingBalance !== null &&
      remainingBalance > totalAmount
    ) {
      inconsistent = true;
    }

    if (
      totalAmount !== null &&
      confirmedPaid !== null &&
      remainingBalance !== null
    ) {
      const combined = sumMoney([
        confirmedPaid,

        remainingBalance,
      ]);

      if (
        combined === null ||
        !sameMoney(
          combined,
          totalAmount
        )
      ) {
        inconsistent = true;
      }
    }

    if (inconsistent) {
      warnings.push(
        `${config.label} contains inconsistent invoice and payment totals.`
      );
    }

    // ======================================
    // RETURN NORMALIZED ROW
    // ======================================

    return {
      ...config,

      available:
        matching.length === 1,

      duplicate,

      inconsistent,

      invoiceCount,

      totalAmount,

      confirmedPaid,

      remainingBalance,

      periodCollections,
    };
  });

  return {
    rows,

    warnings,

    sourceAvailable,

    hasRecords:
      sourceRows.length > 0,
  };
}

// ==========================================
// NORMALIZE CONFIRMED PAYMENT SUMMARY
//
// Existing report financial values are
// preserved.
//
// Physical cash must remain separate
// from confirmed non-cash payments.
// ==========================================

function normalizePaymentSummary(source) {
  const summary =
    safeObject(source);

  // ========================================
  // DIRECT PHYSICAL CASH
  //
  // Includes immediate direct sales cash
  // and subsequent direct credit cash
  // collections during the report period.
  // ========================================

  const directCash = numeric(
    firstAvailable(
      summary.directCash,

      summary.directCashCollected,

      summary.directCashCollections,

      summary.confirmedDirectCash,

      summary.directConfirmedCash
    )
  );

  // ========================================
  // WHOLESALE PHYSICAL CASH
  // ========================================

  const wholesaleCash = numeric(
    firstAvailable(
      summary.wholesaleCash,

      summary.wholesaleCashCollected,

      summary.wholesaleCashCollections,

      summary.confirmedWholesaleCash,

      summary.wholesaleConfirmedCash
    )
  );

  // ========================================
  // TOTAL PHYSICAL CASH
  //
  // Prefer the authoritative backend
  // total.
  //
  // If absent, calculate only when both
  // direct and wholesale cash amounts
  // are available.
  // ========================================

  const rawTotalCash =
    firstAvailable(
      summary.totalCash,

      summary.totalCashCollected,

      summary.confirmedCash,

      summary.confirmedPhysicalCash,

      summary.cashCollected,

      summary.totalConfirmedCash
    );

  const totalCash =
    rawTotalCash !== null

      ? numeric(rawTotalCash)

      : sumMoney([
          directCash,

          wholesaleCash,
        ]);

  // ========================================
  // CONFIRMED DIRECT BANK TRANSFERS
  //
  // Pending and rejected payment proofs
  // are not confirmed payments.
  //
  // Prefer explicitly confirmed fields.
  // ========================================

  const bankTransfers = numeric(
    firstAvailable(
      summary.confirmedBankTransfers,

      summary.confirmedBankTransferAmount,

      summary.totalConfirmedBankTransfers,

      summary.confirmedBankTransfer,

      summary.confirmedDirectBankTransfers,

      summary.directConfirmedBankTransfers
    )
  );

  // ========================================
  // CONFIRMED DIRECT CHEQUES
  //
  // Only confirmed and bank-cleared
  // cheques belong to this amount.
  // ========================================

  const cheques = numeric(
    firstAvailable(
      summary.confirmedCheques,

      summary.confirmedChequeAmount,

      summary.totalConfirmedCheques,

      summary.confirmedCheque,

      summary.confirmedDirectCheques,

      summary.directConfirmedCheques
    )
  );

  // ========================================
  // TOTAL TRACKED COLLECTIONS
  //
  // Physical cash +
  // Confirmed direct bank transfers +
  // Confirmed direct cleared cheques.
  //
  // Credit collections are already
  // included in physical cash where
  // applicable.
  //
  // Do not add credit invoice values
  // to confirmed payment collections.
  //
  // Prefer the authoritative backend
  // amount where available.
  // ========================================

  const rawTotalCollections =
    firstAvailable(
      summary.totalConfirmedCollections,

      summary.totalCollections,

      summary.totalConfirmedPayments,

      summary.totalTrackedCollections,

      summary.confirmedCollections
    );

  const calculatedCollections =
    sumMoney([
      totalCash,

      bankTransfers,

      cheques,
    ]);

  const totalCollections =
    rawTotalCollections !== null

      ? numeric(
          rawTotalCollections
        )

      : calculatedCollections;

  // ========================================
  // CHECK COLLECTION TOTAL CONSISTENCY
  // ========================================

  const warnings = [];

  const calculatedCash =
    sumMoney([
      directCash,

      wholesaleCash,
    ]);

  const cashMismatch =
    totalCash !== null &&
    calculatedCash !== null &&
    !sameMoney(
      totalCash,
      calculatedCash
    );

  if (cashMismatch) {
    warnings.push(
      "Total physical cash does not match the direct and wholesale cash subtotals."
    );
  }

  const collectionsMismatch =
    totalCollections !== null &&
    calculatedCollections !== null &&
    !sameMoney(
      totalCollections,
      calculatedCollections
    );

  if (collectionsMismatch) {
    warnings.push(
      "Total tracked collections do not match the available cash, bank transfer and cheque subtotals."
    );
  }

  // ========================================
  // RETURN ORIGINAL REPORT AMOUNTS
  // ========================================

  return {
    directCash,

    wholesaleCash,

    totalCash,

    bankTransfers,

    cheques,

    totalCollections,

    calculatedCollections,

    cashMismatch,

    collectionsMismatch,

    warnings,
  };
}

// ==========================================
// PAYMENT METHOD ICON
// ==========================================

function getPaymentIcon(method) {
  switch (method) {

    case "CASH":
      return Wallet;

    case "CREDIT":
      return CreditCard;

    case "BANK_TRANSFER":
      return Landmark;

    case "CHEQUE":
      return CheckCircle2;

    default:
      return ReceiptText;
  }
}

// ==========================================
// REUSABLE EMPTY CHART
// ==========================================

function EmptyChart({
  title,
  description,
}) {
  return (
    <div className="flex h-full min-h-[250px] flex-col items-center justify-center rounded-xl bg-slate-50 px-5 text-center">

      <PieChartIcon
        size={36}
        className="mb-3 text-slate-300"
        aria-hidden="true"
      />

      <p className="text-sm font-semibold text-slate-600">
        {title}
      </p>

      {description && (

        <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
          {description}
        </p>

      )}

    </div>
  );
}

// ==========================================
// FINANCIAL DATA WARNING
// ==========================================

function DataWarning({
  title,
  messages,
}) {
  if (
    !Array.isArray(messages) ||
    messages.length === 0
  ) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
    >

      <AlertCircle
        size={20}
        className="mt-0.5 shrink-0"
        aria-hidden="true"
      />

      <div className="min-w-0">

        <p className="font-semibold">
          {title}
        </p>

        <ul className="mt-2 space-y-1 text-xs leading-relaxed">

          {messages.map(
            (message, index) => (

              <li key={`${index}-${message}`}>
                {message}
              </li>

            )
          )}

        </ul>

      </div>

    </div>
  );
}

// ==========================================
// CUSTOM PAYMENT PIE TOOLTIP
//
// Displays the original monetary amount
// and its share of the complete available
// chart total.
//
// No misleading percentage is displayed
// when some required amounts are missing.
// ==========================================

function PaymentPieTooltip({
  active,
  payload,
}) {
  if (
    !active ||
    !Array.isArray(payload) ||
    payload.length === 0
  ) {
    return null;
  }

  const item =
    payload[0]?.payload;

  if (!item) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-lg">

      <div className="flex items-center gap-2">

        <span
          className="h-3 w-3 rounded-full"
          style={{
            backgroundColor: item.color,
          }}
        />

        <p className="font-bold text-[#17265B]">
          {item.name}
        </p>

      </div>

      <p className="mt-3 text-slate-500">
        Amount
      </p>

      <p className="mt-1 text-sm font-bold tabular-nums text-slate-700">
        {money(item.value)}
      </p>

      {item.share !== null &&
        item.share !== undefined && (

        <p className="mt-2 text-slate-500">

          Share:{" "}

          <strong className="text-slate-700">
            {percentage(item.share)}
          </strong>

        </p>

      )}

    </div>
  );
}

// ==========================================
// REUSABLE PAYMENT DOUGHNUT CHART
//
// Existing Recharts dependency is used.
//
// Animations are disabled so automatic
// report refresh does not repeatedly
// animate the complete chart.
// ==========================================

function PaymentDonutChart({
  data,
  total,
  centerLabel,
  complete = true,
  unavailableText =
    "Payment distribution is unavailable.",
  emptyText =
    "No positive amounts to display.",
}) {
  const rows =
    Array.isArray(data)

      ? data

      : [];

  // Do not present an incomplete financial
  // distribution as a complete percentage
  // breakdown.

  if (!complete) {
    return (
      <EmptyChart
        title={unavailableText}
        description={
          "One or more required amounts are unavailable " +
          "or inconsistent. Individual recorded amounts " +
          "remain visible in the report."
        }
      />
    );
  }

  if (
    rows.length === 0 ||
    numeric(total) === null ||
    total <= 0
  ) {
    return (
      <EmptyChart
        title={emptyText}
        description={
          "No positive recorded amounts are available " +
          "for the selected reporting period."
        }
      />
    );
  }

  return (
    <div className="relative h-full min-w-0">

      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
      >

        <PieChart>

          <Pie
            data={rows}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="45%"
            innerRadius={65}
            outerRadius={100}
            paddingAngle={
              rows.length > 1 ? 3 : 0
            }
            stroke="none"
            isAnimationActive={false}
          >

            {rows.map((item) => (

              <Cell
                key={item.key || item.name}
                fill={item.color}
              />

            ))}

          </Pie>

          <Tooltip
            content={
              <PaymentPieTooltip />
            }
          />

          <Legend
            wrapperStyle={{
              fontSize: "12px",
            }}
          />

        </PieChart>

      </ResponsiveContainer>

      <div
        className="pointer-events-none absolute left-1/2 top-[41%] w-[115px] -translate-x-1/2 -translate-y-1/2 text-center"
      >

        <p className="text-[10px] font-medium text-slate-500">
          {centerLabel}
        </p>

        <p className="mt-1 break-words text-xs font-bold tabular-nums text-[#17265B]">
          {money(total)}
        </p>

      </div>

    </div>
  );
}

// ==========================================
// CONFIRMED PAYMENT PROGRESS
//
// Display-only percentage calculation.
//
// Backend amounts are not changed.
//
// Example:
// Invoice value = Rs. 10,000
// Confirmed paid = Rs. 4,000
// Payment progress = 40%
//
// Do not calculate a percentage when
// financial information is incomplete
// or inconsistent.
// ==========================================

function PaymentProgress({
  totalAmount,
  confirmedPaid,
  remainingBalance,
  inconsistent,
}) {
  const total =
    numeric(totalAmount);

  const paid =
    numeric(confirmedPaid);

  if (
    inconsistent ||
    total === null ||
    paid === null ||
    total <= 0 ||
    paid > total
  ) {
    return (
      <p className="mt-3 text-xs text-slate-400">

        Payment progress unavailable.

      </p>
    );
  }

  const progress =
    calculatePercentage(
      paid,
      total
    );

  if (progress === null) {
    return null;
  }

  const boundedProgress =
    Math.max(
      0,

      Math.min(
        100,
        progress
      )
    );

  const fullyPaid =
    sameMoney(
      total,
      paid
    );

  const progressColor =
    fullyPaid

      ? "bg-emerald-500"

      : progress > 0

        ? "bg-amber-500"

        : "bg-slate-300";

  return (
    <div className="mt-4">

      <div className="flex items-center justify-between gap-3 text-xs">

        <span className="font-medium text-slate-500">

          Confirmed payment progress

        </span>

        <strong
          className={
            fullyPaid

              ? "text-emerald-600"

              : "text-slate-700"
          }
        >

          {percentage(progress)}

        </strong>

      </div>

      <div
        role="progressbar"
        aria-label="Confirmed invoice payment percentage"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={boundedProgress}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
      >

        <div
          className={
            "h-full rounded-full " +
            progressColor
          }
          style={{
            width: `${boundedProgress}%`,
          }}
        />

      </div>

      <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">

        <span className="text-emerald-600">

          Paid: {money(paid)}

        </span>

        <span className="text-rose-600">

          Balance: {money(remainingBalance)}

        </span>

      </div>

    </div>
  );
}

// ==========================================
// PAYMENT METHOD SUMMARY CARD
//
// Displays each original payment method
// with invoice values and current
// confirmed payment progress.
// ==========================================

function PaymentMethodCard({
  row,
  totalInvoiceValue,
}) {
  const Icon =
    getPaymentIcon(
      row.method
    );

  const share =
    calculatePercentage(
      row.totalAmount,

      totalInvoiceValue
    );

  return (
    <div className="min-w-0 rounded-xl border border-slate-200 p-4">

      {/* ================================== */}
      {/* PAYMENT METHOD HEADER */}
      {/* ================================== */}

      <div className="flex items-start justify-between gap-3">

        <div className="flex min-w-0 items-center gap-2">

          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{
              backgroundColor:
                row.color,
            }}
          />

          <Icon
            size={17}
            className="shrink-0"
            style={{
              color: row.color,
            }}
            aria-hidden="true"
          />

          <span className="text-sm font-bold text-slate-700">

            {row.label}

          </span>

        </div>

        <strong className="break-words text-right text-sm tabular-nums text-[#17265B]">

          {money(row.totalAmount)}

        </strong>

      </div>

      {/* ================================== */}
      {/* INVOICE COUNT AND VALUE SHARE */}
      {/* ================================== */}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">

        <p className="text-xs text-slate-500">

          Invoices:{" "}

          <strong className="text-slate-700">

            {number(row.invoiceCount)}

          </strong>

        </p>

        {share !== null && (

          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">

            {percentage(share)} of invoice value

          </span>

        )}

      </div>

      {/* ================================== */}
      {/* DUPLICATE REPORT ROW WARNING */}
      {/* ================================== */}

      {row.duplicate ? (

        <p className="mt-3 text-xs text-amber-700">

          Duplicate backend payment method records.
          Values are unavailable.

        </p>

      ) : !row.available ? (

        <p className="mt-3 text-xs text-slate-400">

          Payment method data was not returned
          by the reporting API.

        </p>

      ) : row.inconsistent ? (

        <p className="mt-3 text-xs text-amber-700">

          Invoice and payment totals are inconsistent.
          Payment progress is unavailable.

        </p>

      ) : (

        <PaymentProgress
          totalAmount={
            row.totalAmount
          }

          confirmedPaid={
            row.confirmedPaid
          }

          remainingBalance={
            row.remainingBalance
          }

          inconsistent={
            row.inconsistent
          }
        />

      )}

    </div>
  );
}

// ==========================================
// EXISTING COLLECTION CARD
//
// Original green collection card styling
// remains available.
//
// Missing amounts use a neutral display.
// ==========================================

function CollectionCard({
  label,
  value,
  icon: Icon,
  description,
}) {
  const unavailable =
    numeric(value) === null;

  return (
    <div
      className={
        "min-w-0 rounded-xl border p-4 " +

        (
          unavailable

            ? "border-slate-200 bg-slate-50"

            : "border-emerald-100 bg-emerald-50"
        )
      }
    >

      <div className="flex items-start justify-between gap-3">

        <p className="text-sm font-semibold text-slate-600">

          {label}

        </p>

        <Icon
          size={19}
          className={
            "shrink-0 " +

            (
              unavailable

                ? "text-slate-400"

                : "text-emerald-600"
            )
          }
          aria-hidden="true"
        />

      </div>

      <p
        className={
          "mt-3 break-words text-xl font-bold tabular-nums " +

          (
            unavailable

              ? "text-slate-400"

              : "text-emerald-700"
          )
        }
      >

        {money(value)}

      </p>

      {description && (

        <p className="mt-2 text-xs leading-relaxed text-slate-500">

          {description}

        </p>

      )}

      {unavailable && (

        <p className="mt-2 text-xs text-slate-400">

          Amount unavailable in the report.

        </p>

      )}

    </div>
  );
}

// ==========================================
// PAYMENT METHOD TOTAL SUMMARY
//
// Only calculate a combined value when
// every required payment method amount
// is available.
//
// This prevents a partial total from
// appearing as the complete report total.
// ==========================================

function calculateBreakdownTotals(rows) {
  const validRows =
    Array.isArray(rows) &&
    rows.length === METHODS.length &&
    rows.every(
      (row) =>
        row.available &&
        !row.duplicate
    );

  if (!validRows) {
    return {
      invoiceCount: null,

      totalAmount: null,

      confirmedPaid: null,

      remainingBalance: null,

      periodCollections: null,
    };
  }

  const invoiceCounts =
    rows.map(
      (row) =>
        validCount(
          row.invoiceCount
        )
    );

  const countTotal =
    invoiceCounts.every(
      (value) => value !== null
    )

      ? invoiceCounts.reduce(
          (sum, value) =>
            sum + value,
          0
        )

      : null;

  return {
    invoiceCount:
      Number.isSafeInteger(countTotal)

        ? countTotal

        : null,

    totalAmount:
      sumMoney(
        rows.map(
          (row) =>
            row.totalAmount
        )
      ),

    confirmedPaid:
      sumMoney(
        rows.map(
          (row) =>
            row.confirmedPaid
        )
      ),

    remainingBalance:
      sumMoney(
        rows.map(
          (row) =>
            row.remainingBalance
        )
      ),

    periodCollections:
      sumMoney(
        rows.map(
          (row) =>
            row.periodCollections
        )
      ),
  };
}

// ==========================================
// MAIN SALES PAYMENT BREAKDOWN COMPONENT
//
// Existing props preserved:
//
// paymentBreakdown
// paymentSummary
//
// Both props are supplied by:
//
// SalesDailyReports.jsx
//
// Through:
//
// salesReportApi.getDashboard()
//
// GET /api/sales/reports/dashboard
//
// ==========================================
// IMPORTANT:
//
// No additional API requests.
//
// No payment confirmation.
//
// No invoice creation.
//
// No cash collection insertion.
//
// No inventory modifications.
//
// No changes to Admin verification.
// ==========================================

export default function SalesPaymentBreakdown({
  paymentBreakdown,
  paymentSummary,
}) {

  // ========================================
  // NORMALIZE PAYMENT METHOD REPORT
  // ========================================

  const normalized =
    useMemo(

      () =>
        normalizeBreakdown(
          paymentBreakdown
        ),

      [paymentBreakdown]
    );

  const rows =
    normalized.rows;

  // ========================================
  // NORMALIZE CONFIRMED COLLECTIONS
  // ========================================

  const summary =
    useMemo(

      () =>
        normalizePaymentSummary(
          paymentSummary
        ),

      [paymentSummary]
    );

  // ========================================
  // CALCULATE PAYMENT METHOD TOTALS
  //
  // Presentation totals only.
  // ========================================

  const totals =
    useMemo(

      () =>
        calculateBreakdownTotals(
          rows
        ),

      [rows]
    );

  // ========================================
  // PAYMENT BREAKDOWN COMPLETENESS
  //
  // Require all four original payment
  // method invoice amounts to calculate
  // a complete distribution percentage.
  //
  // Missing methods are not assumed
  // to have zero invoice value.
  // ========================================

  const completeInvoiceDistribution =
    normalized.sourceAvailable &&

    normalized.warnings.every(
      (message) =>
        !message.includes("excluded") &&
        !message.includes("Multiple summary rows")
    ) &&

    rows.every(
      (row) =>
        row.available &&
        !row.duplicate &&
        row.totalAmount !== null
    ) &&

    totals.totalAmount !== null;

  // ========================================
  // BUILD ORIGINAL INVOICE VALUE PIE DATA
  //
  // This pie chart represents invoice
  // values, not confirmed collections.
  // ========================================

  const pieData =
    useMemo(() => {

      if (!completeInvoiceDistribution) {
        return [];
      }

      return rows

        .filter(
          (row) =>
            row.totalAmount !== null &&
            row.totalAmount > 0
        )

        .map((row) => ({
          key:
            row.method,

          name:
            row.label,

          value:
            row.totalAmount,

          color:
            row.color,

          share:
            calculatePercentage(
              row.totalAmount,

              totals.totalAmount
            ),
        }));

    }, [
      rows,

      totals.totalAmount,

      completeInvoiceDistribution,
    ]);

  // ========================================
  // CONFIRMED COLLECTION DISTRIBUTION
  //
  // Categories:
  //
  // Physical cash.
  // Confirmed direct bank transfers.
  // Confirmed direct cleared cheques.
  //
  // Credit is not an additional
  // physical payment category.
  // ========================================

  const completeCollectionDistribution =
    summary.totalCash !== null &&

    summary.bankTransfers !== null &&

    summary.cheques !== null &&

    summary.calculatedCollections !== null &&

    !summary.cashMismatch &&

    !summary.collectionsMismatch;

  const collectionPieData =
    useMemo(() => {

      if (
        !completeCollectionDistribution
      ) {
        return [];
      }

      return [

        {
          key: "PHYSICAL_CASH",

          name: "Physical Cash",

          value:
            summary.totalCash,

          color:
            COLLECTION_COLORS.cash,
        },

        {
          key: "BANK_TRANSFER",

          name: "Confirmed Bank Transfers",

          value:
            summary.bankTransfers,

          color:
            COLLECTION_COLORS.bankTransfer,
        },

        {
          key: "CHEQUE",

          name: "Confirmed Cheques",

          value:
            summary.cheques,

          color:
            COLLECTION_COLORS.cheque,
        },

      ]

        .filter(
          (row) =>
            row.value !== null &&
            row.value > 0
        )

        .map((row) => ({

          ...row,

          share:
            calculatePercentage(
              row.value,

              summary.calculatedCollections
            ),

        }));

    }, [
      summary,

      completeCollectionDistribution,
    ]);

  // ========================================
  // CHECK MISSING PAYMENT METHOD FIELDS
  // ========================================

  const missingMethodValues =
    rows.some(
      (row) =>
        !row.available ||

        row.invoiceCount === null ||

        row.totalAmount === null ||

        row.confirmedPaid === null ||

        row.remainingBalance === null ||

        row.periodCollections === null
    );

  // ========================================
  // CHECK MISSING COLLECTION VALUES
  // ========================================

  const missingCollectionValues =
    [

      summary.directCash,

      summary.wholesaleCash,

      summary.totalCash,

      summary.bankTransfers,

      summary.cheques,

      summary.totalCollections,

    ].some(
      (value) => value === null
    );

  // ========================================
  // PAYMENT REPORT WARNINGS
  // ========================================

  const breakdownWarnings = [
    ...normalized.warnings,
  ];

  if (!normalized.sourceAvailable) {
    breakdownWarnings.push(
      "The payment method breakdown was not returned by Spring Boot."
    );

  } else if (!normalized.hasRecords) {
    breakdownWarnings.push(
      "No payment method summary rows were returned."
    );
  }

  if (
    normalized.sourceAvailable &&
    normalized.hasRecords &&
    missingMethodValues
  ) {
    breakdownWarnings.push(
      "Some payment method values are missing or invalid. " +
      "Unavailable amounts are not treated as zero."
    );
  }

  const collectionWarnings = [
    ...summary.warnings,
  ];

  if (missingCollectionValues) {
    collectionWarnings.push(
      "Some confirmed collection amounts are unavailable in the report response."
    );
  }

  // ========================================
  // OVERALL CONFIRMED PAYMENT PROGRESS
  //
  // Only display when the invoice
  // breakdown is complete and consistent.
  // ========================================

  const overallPaymentProgress =
    rows.every(
      (row) => !row.inconsistent
    ) &&

    totals.totalAmount !== null &&

    totals.confirmedPaid !== null &&

    totals.remainingBalance !== null &&

    totals.confirmedPaid <=
      totals.totalAmount &&

    sameMoney(
      sumMoney([
        totals.confirmedPaid,

        totals.remainingBalance,
      ]),

      totals.totalAmount
    );

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section
      className="space-y-5"
      aria-label="Sales payment breakdown"
    >

      {/* ================================== */}
      {/* 1. SALES BY PAYMENT METHOD */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <CreditCard
            size={20}
            className="text-[#3654FF]"
            aria-hidden="true"
          />

          Sales by Payment Method

        </h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-500">

          Original direct-sales invoice values grouped
          by payment method.

          These amounts represent recorded invoice
          values and are not necessarily confirmed
          payments.

        </p>

        {/* ================================= */}
        {/* REPORT WARNINGS */}
        {/* ================================= */}

        {breakdownWarnings.length > 0 && (

          <div className="mt-4">

            <DataWarning
              title="Payment breakdown information"
              messages={
                breakdownWarnings
              }
            />

          </div>

        )}

        {/* ================================= */}
        {/* PAYMENT METHOD CHART AND CARDS */}
        {/* ================================= */}

        <div className="mt-6 grid gap-5 lg:grid-cols-2">

          {/* ORIGINAL INVOICE VALUE CHART */}

          <div className="flex min-w-0 flex-col justify-center">

            <div className="h-[330px] min-w-0">

              <PaymentDonutChart
                data={pieData}

                total={
                  totals.totalAmount
                }

                centerLabel="Invoice Value"

                complete={
                  completeInvoiceDistribution
                }

                unavailableText="Complete invoice distribution is unavailable."

                emptyText="No positive invoice values to display."
              />

            </div>

            <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">

              Distribution of recorded direct-sales
              invoice values by original payment method.

            </p>

          </div>

          {/* PAYMENT METHOD SUMMARY CARDS */}

          <div className="space-y-3">

            {rows.map((row) => (

              <PaymentMethodCard
                key={row.method}

                row={row}

                totalInvoiceValue={
                  completeInvoiceDistribution

                    ? totals.totalAmount

                    : null
                }
              />

            ))}

          </div>

        </div>

        {/* ================================= */}
        {/* OVERALL INVOICE PAYMENT SUMMARY */}
        {/* ================================= */}

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">

          <h4 className="flex items-center gap-2 text-sm font-bold text-[#17265B]">

            <ReceiptText
              size={17}
              aria-hidden="true"
            />

            Direct Invoice Payment Summary

          </h4>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">

            <div>

              <p className="text-xs text-slate-500">

                Recorded Invoice Value

              </p>

              <p className="mt-1 break-words text-lg font-bold tabular-nums text-[#17265B]">

                {money(
                  totals.totalAmount
                )}

              </p>

            </div>

            <div>

              <p className="text-xs text-slate-500">

                Currently Confirmed Paid

              </p>

              <p className="mt-1 break-words text-lg font-bold tabular-nums text-emerald-600">

                {money(
                  totals.confirmedPaid
                )}

              </p>

            </div>

            <div>

              <p className="text-xs text-slate-500">

                Current Outstanding Balance

              </p>

              <p className="mt-1 break-words text-lg font-bold tabular-nums text-rose-600">

                {money(
                  totals.remainingBalance
                )}

              </p>

            </div>

          </div>

          {overallPaymentProgress ? (

            <PaymentProgress
              totalAmount={
                totals.totalAmount
              }

              confirmedPaid={
                totals.confirmedPaid
              }

              remainingBalance={
                totals.remainingBalance
              }

              inconsistent={false}
            />

          ) : (

            <p className="mt-4 text-xs text-slate-500">

              Overall payment progress is unavailable
              until all required invoice and payment
              totals are available and consistent.

            </p>

          )}

        </div>

        {/* ================================= */}
        {/* EXISTING PAYMENT METHOD TABLE */}
        {/* ================================= */}

        <div className="mt-6 overflow-x-auto">

          <table className="w-full min-w-[980px] text-left text-sm">

            <thead className="bg-slate-50 text-slate-600">

              <tr>

                <th
                  scope="col"
                  className="p-3"
                >

                  Payment Method

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Invoices

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Invoice Value

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Currently Confirmed Paid

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Remaining Balance

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Period Collections

                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >

                  Payment Progress

                </th>

              </tr>

            </thead>

            <tbody>

              {rows.map((row) => {

                const progress =
                  !row.inconsistent &&

                  row.confirmedPaid !== null &&

                  row.totalAmount !== null &&

                  row.confirmedPaid <=
                    row.totalAmount

                    ? calculatePercentage(
                        row.confirmedPaid,

                        row.totalAmount
                      )

                    : null;

                return (

                  <tr
                    key={row.method}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >

                    {/* PAYMENT METHOD */}

                    <td className="p-3 font-semibold">

                      <div className="flex items-center gap-2">

                        <span
                          className="h-3 w-3 shrink-0 rounded-full"

                          style={{
                            backgroundColor:
                              row.color,
                          }}
                        />

                        <span>
                          {row.label}
                        </span>

                      </div>

                      {row.duplicate ||
                        row.inconsistent ? (

                        <p className="mt-1 text-xs text-amber-700">

                          Check report data

                        </p>

                      ) : null}

                    </td>

                    {/* INVOICE COUNT */}

                    <td className="p-3 text-right tabular-nums">

                      {number(
                        row.invoiceCount
                      )}

                    </td>

                    {/* INVOICE VALUE */}

                    <td className="p-3 text-right tabular-nums">

                      {money(
                        row.totalAmount
                      )}

                    </td>

                    {/* CURRENT CONFIRMED PAID */}

                    <td className="p-3 text-right tabular-nums text-emerald-600">

                      {money(
                        row.confirmedPaid
                      )}

                    </td>

                    {/* REMAINING BALANCE */}

                    <td className="p-3 text-right tabular-nums text-rose-600">

                      {money(
                        row.remainingBalance
                      )}

                    </td>

                    {/* PERIOD COLLECTIONS */}

                    <td className="p-3 text-right tabular-nums">

                      {money(
                        row.periodCollections
                      )}

                    </td>

                    {/* PAYMENT PROGRESS */}

                    <td className="p-3 text-right">

                      <span
                        className={
                          "inline-flex rounded-full px-3 py-1 text-xs font-semibold " +

                          (
                            progress === null

                              ? "bg-slate-100 text-slate-400"

                              : progress >= 100

                                ? "bg-emerald-50 text-emerald-700"

                                : "bg-amber-50 text-amber-700"
                          )
                        }
                      >

                        {percentage(progress)}

                      </span>

                    </td>

                  </tr>

                );
              })}

            </tbody>

            {/* ================================= */}
            {/* PAYMENT METHOD TOTALS */}
            {/* ================================= */}

            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-[#17265B]">

              <tr>

                <td className="p-3">

                  Total

                </td>

                <td className="p-3 text-right tabular-nums">

                  {number(
                    totals.invoiceCount
                  )}

                </td>

                <td className="p-3 text-right tabular-nums">

                  {money(
                    totals.totalAmount
                  )}

                </td>

                <td className="p-3 text-right tabular-nums text-emerald-600">

                  {money(
                    totals.confirmedPaid
                  )}

                </td>

                <td className="p-3 text-right tabular-nums text-rose-600">

                  {money(
                    totals.remainingBalance
                  )}

                </td>

                <td className="p-3 text-right tabular-nums">

                  {money(
                    totals.periodCollections
                  )}

                </td>

                <td className="p-3 text-right">

                  {percentage(

                    overallPaymentProgress

                      ? calculatePercentage(
                          totals.confirmedPaid,

                          totals.totalAmount
                        )

                      : null

                  )}

                </td>

              </tr>

            </tfoot>

          </table>

        </div>

        {/* ================================= */}
        {/* PAYMENT TABLE INTERPRETATION */}
        {/* ================================= */}

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3">

          <Clock3
            size={17}
            className="shrink-0 text-[#3654FF]"
            aria-hidden="true"
          />

          <p className="text-xs leading-relaxed text-blue-800">

            Currently confirmed payments and remaining
            balances relate to invoices created within
            the selected sales period.

            Period collections relate to payments
            recorded during the selected dates and
            may include payments against earlier
            invoices.

            These amounts may differ and should not
            be added together.

          </p>

        </div>

      </article>

      {/* ================================== */}
      {/* 2. CONFIRMED PAYMENT COLLECTIONS */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <Wallet
            size={20}
            className="text-emerald-600"
            aria-hidden="true"
          />

          Confirmed Payment Collections

        </h3>

        <p className="mt-2 text-sm leading-relaxed text-slate-500">

          Actual confirmed payments recorded during
          the selected reporting dates.

          Physical cash and confirmed non-cash
          payments are reported separately.

        </p>

        {/* ================================= */}
        {/* COLLECTION REPORT WARNINGS */}
        {/* ================================= */}

        {collectionWarnings.length > 0 && (

          <div className="mt-4">

            <DataWarning
              title="Confirmed collection information"

              messages={
                collectionWarnings
              }
            />

          </div>

        )}

        {/* ================================= */}
        {/* EXISTING SIX COLLECTION CARDS */}
        {/* ================================= */}

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

          <CollectionCard
            label="Direct Sales Cash"

            value={
              summary.directCash
            }

            icon={Wallet}

            description={
              "Confirmed cash collected against direct sales " +
              "invoices, including subsequent credit collections."
            }
          />

          <CollectionCard
            label="Wholesale Order Cash"

            value={
              summary.wholesaleCash
            }

            icon={Wallet}

            description={
              "Confirmed physical cash collected against " +
              "authorized wholesale orders."
            }
          />

          <CollectionCard
            label="Total Physical Cash"

            value={
              summary.totalCash
            }

            icon={Wallet}

            description={
              "Combined direct and wholesale physical cash. " +
              "Bank transfers and cheques are excluded."
            }
          />

          <CollectionCard
            label="Confirmed Direct Bank Transfers"

            value={
              summary.bankTransfers
            }

            icon={Landmark}

            description={
              "Direct bank transfers confirmed by Admin " +
              "during the selected period."
            }
          />

          <CollectionCard
            label="Confirmed Direct Cheques"

            value={
              summary.cheques
            }

            icon={CheckCircle2}

            description={
              "Direct cheque payments confirmed after " +
              "bank clearance."
            }
          />

          <CollectionCard
            label="Total Tracked Collections"

            value={
              summary.totalCollections
            }

            icon={CheckCircle2}

            description={
              "Tracked physical cash and confirmed direct " +
              "bank transfer and cheque collections."
            }
          />

        </div>

        {/* ================================= */}
        {/* COLLECTION DISTRIBUTION CHART */}
        {/* ================================= */}

        <div className="mt-6 rounded-xl border border-slate-200 p-4">

          <h4 className="flex items-center gap-2 text-sm font-bold text-[#17265B]">

            <PieChartIcon
              size={19}
              className="text-[#3654FF]"
              aria-hidden="true"
            />

            Confirmed Collection Distribution

          </h4>

          <p className="mt-2 text-xs leading-relaxed text-slate-500">

            Distribution of actual tracked collections
            by physical cash, confirmed bank transfers
            and cleared cheques.

          </p>

          <div className="mt-4 grid gap-5 lg:grid-cols-2">

            {/* CONFIRMED COLLECTION CHART */}

            <div className="h-[320px] min-w-0">

              <PaymentDonutChart
                data={
                  collectionPieData
                }

                total={
                  summary.calculatedCollections
                }

                centerLabel="Collections"

                complete={
                  completeCollectionDistribution
                }

                unavailableText="Complete collection distribution is unavailable."

                emptyText="No positive confirmed collections to display."
              />

            </div>

            {/* COLLECTION CATEGORY BREAKDOWN */}

            <div className="flex flex-col justify-center gap-4">

              {[

                {
                  label: "Physical Cash",

                  value:
                    summary.totalCash,

                  color:
                    COLLECTION_COLORS.cash,
                },

                {
                  label: "Confirmed Bank Transfers",

                  value:
                    summary.bankTransfers,

                  color:
                    COLLECTION_COLORS.bankTransfer,
                },

                {
                  label: "Confirmed Cheques",

                  value:
                    summary.cheques,

                  color:
                    COLLECTION_COLORS.cheque,
                },

              ].map((item) => {

                const share =
                  completeCollectionDistribution

                    ? calculatePercentage(
                        item.value,

                        summary.calculatedCollections
                      )

                    : null;

                return (

                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 p-4"
                  >

                    <div className="flex items-start justify-between gap-3">

                      <div className="flex items-center gap-2">

                        <span
                          className="h-3 w-3 shrink-0 rounded-full"

                          style={{
                            backgroundColor:
                              item.color,
                          }}
                        />

                        <span className="text-sm font-semibold text-slate-600">

                          {item.label}

                        </span>

                      </div>

                      <strong className="break-words text-right text-sm tabular-nums text-[#17265B]">

                        {money(item.value)}

                      </strong>

                    </div>

                    {share !== null && (

                      <>

                        <div className="mt-3 flex items-center justify-between text-xs text-slate-500">

                          <span>

                            Share of tracked collections

                          </span>

                          <strong className="text-slate-700">

                            {percentage(share)}

                          </strong>

                        </div>

                        <div
                          role="progressbar"
                          aria-label={`${item.label} collection share`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={
                            Math.min(
                              100,
                              Math.max(
                                0,
                                share
                              )
                            )
                          }
                          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                        >

                          <div
                            className="h-full rounded-full"

                            style={{
                              width:
                                `${Math.min(
                                  100,
                                  Math.max(
                                    0,
                                    share
                                  )
                                )}%`,

                              backgroundColor:
                                item.color,
                            }}
                          />

                        </div>

                      </>

                    )}

                  </div>

                );
              })}

            </div>

          </div>

        </div>

        {/* ================================= */}
        {/* EXISTING PAYMENT REPORT NOTE */}
        {/* ================================= */}

        <p className="mt-4 text-xs leading-relaxed text-slate-500">

          Pending bank transfers, rejected payment
          proofs and approved but uncleared cheques
          are excluded from confirmed collections
          by the reporting backend.

          Wholesale non-cash collections are not
          included in this reporting implementation.

          Subsequent credit cash collections are
          included in the corresponding physical
          cash amount and must not be counted again.

        </p>

      </article>

      {/* ================================== */}
      {/* 3. FINANCIAL REPORT INTERPRETATION */}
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

              Payment Report Interpretation

            </p>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">

              Recorded invoice values represent sales,
              while confirmed collections represent
              verified payments.

              Credit invoice values are not physical
              cash collections.

              A bank transfer or cheque is included
              as confirmed only when the backend
              payment verification process confirms it.

              Outstanding balances are retrieved from
              the backend and are not independently
              modified by this component.

              Percentages and complete subtotals are
              calculated for presentation only.

              Missing financial information is never
              replaced with fabricated zero amounts.

              All monetary values are displayed in
              Sri Lankan Rupees (LKR).

            </p>

          </div>

        </div>

      </div>

    </section>
  );
}