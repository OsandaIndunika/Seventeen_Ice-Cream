import {
  TrendingUp,
  Store,
  Truck,
  Banknote,
  Wallet,
  Coins,
  Receipt,
  HandCoins,
  Clock3,
  AlertTriangle,
  CheckCircle2,
  Info,
  CalendarDays,
} from "lucide-react";

// =====================================================
// REPORTING MODES
//
// DAILY:
//
// Display financial totals for one business date.
//
// PERIOD:
//
// Display accumulated financial totals for the
// selected From Date and To Date.
//
// Period totals are calculated by:
//
// AdminSalesMonitoring.jsx
//
// This component only displays the supplied totals.
// =====================================================

const REPORTING_DAILY = "DAILY";

const REPORTING_PERIOD = "PERIOD";

// =====================================================
// EXISTING FORMATTING HELPERS
// =====================================================

function formatMoney(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }

  return `Rs. ${new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value))}`;
}

function formatCount(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }

  return new Intl.NumberFormat("en-LK").format(
    Number(value)
  );
}

// =====================================================
// NEW: VALIDATE REPORTING DATE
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
// NEW: FORMAT BUSINESS DATE
//
// Uses UTC formatting to prevent accidental
// browser time-zone date shifts.
// =====================================================

function formatDate(value) {
  if (!isValidDate(value)) {
    return "—";
  }

  const date = new Date(
    `${value}T12:00:00.000Z`
  );

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// =====================================================
// NEW: CALCULATE INCLUSIVE REPORTING DAYS
//
// Examples:
//
// 2026-12-07 to 2026-12-13 = 7 days.
//
// 2026-11-14 to 2026-12-13 = 30 days.
// =====================================================

function getReportingDays(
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

  const start = Date.parse(
    `${fromDate}T00:00:00.000Z`
  );

  const end = Date.parse(
    `${toDate}T00:00:00.000Z`
  );

  const days =
    Math.round(
      (end - start) / 86400000
    ) + 1;

  return (
    Number.isSafeInteger(days) &&
    days >= 1 &&
    days <= 366
  )
    ? days
    : null;
}

// =====================================================
// NEW: RESOLVE REPORTING INFORMATION
//
// Supports explicit reporting props supplied by:
//
// AdminSalesMonitoring.jsx
//
// Also supports reporting information contained
// inside the supplied summary object.
//
// Existing callers without reporting props
// continue to use daily reporting mode.
// =====================================================

function resolveReportingInformation({
  summary,
  reportingMode,
  businessDate,
  fromDate,
  toDate,
}) {
  const requestedMode =
    reportingMode ??
    summary?.reportingMode ??
    REPORTING_DAILY;

  const mode =
    requestedMode === REPORTING_PERIOD
      ? REPORTING_PERIOD
      : REPORTING_DAILY;

  const isPeriod =
    mode === REPORTING_PERIOD;

  const selectedBusinessDate =
    businessDate ??
    summary?.businessDate ??
    null;

  const selectedFromDate =
    fromDate ??
    summary?.fromDate ??
    null;

  const selectedToDate =
    toDate ??
    summary?.toDate ??
    null;

  const reportingDays =
    isPeriod
      ? getReportingDays(
          selectedFromDate,
          selectedToDate
        )
      : 1;

  const hasValidRange =
    isValidDate(selectedFromDate) &&
    isValidDate(selectedToDate) &&
    selectedFromDate <= selectedToDate &&
    reportingDays !== null;

  let label;

  let dateLabel;

  if (isPeriod) {

    label =
      reportingDays !== null
        ? `${reportingDays}-Day Total`
        : "Period Total";

    dateLabel =
      hasValidRange
        ? `${formatDate(
            selectedFromDate
          )} — ${formatDate(
            selectedToDate
          )}`
        : "Selected reporting period";

  } else {

    label = "Daily Total";

    dateLabel =
      isValidDate(selectedBusinessDate)
        ? formatDate(
            selectedBusinessDate
          )
        : "Selected business date";
  }

  return {
    mode,

    isPeriod,

    businessDate:
      isValidDate(selectedBusinessDate)
        ? selectedBusinessDate
        : null,

    fromDate:
      selectedFromDate,

    toDate:
      selectedToDate,

    reportingDays,

    label,

    dateLabel,
  };
}

// =====================================================
// EXISTING: VALIDATE SETTLEMENT AMOUNTS
//
// Missing amounts remain unavailable.
//
// Do not assume unavailable settlement information
// means that the Administrator received no cash.
// =====================================================

function hasValidAmount(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return false;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return false;
  }

  const amount = Number(value);

  return (
    Number.isFinite(amount) &&
    amount >= 0
  );
}

// =====================================================
// UPDATED: NORMALIZE CASH SETTLEMENT SUMMARY
//
// Settlement information is permitted only in
// DAILY reporting mode.
//
// Prevent daily settlement figures from being
// incorrectly associated with period cash totals.
//
// Also prevent settlement information belonging
// to a different business date from appearing
// inside the selected day's cash collection card.
// =====================================================

function normalizeSettlementSummary(
  settlementSummary,
  salesSummary,
  reporting
) {
  // Never associate daily settlement amounts
  // with accumulated reporting-period totals.

  if (reporting?.isPeriod) {
    return null;
  }

  if (
    !settlementSummary ||
    typeof settlementSummary !== "object" ||
    Array.isArray(settlementSummary)
  ) {
    return null;
  }

  const selectedBusinessDate =
    reporting?.businessDate ??
    salesSummary?.businessDate ??
    null;

  const settlementBusinessDate =
    settlementSummary.businessDate ??
    settlementSummary.date ??
    null;

  // Reject settlement data from another date.

  if (
    selectedBusinessDate &&
    settlementBusinessDate &&
    selectedBusinessDate !==
      settlementBusinessDate
  ) {
    return null;
  }

  // When a specific business date is selected,
  // require the settlement response to identify
  // its business date before displaying it.

  if (
    selectedBusinessDate &&
    !isValidDate(
      settlementBusinessDate
    )
  ) {
    return null;
  }

  return {
    businessDate:
      settlementBusinessDate ??
      selectedBusinessDate ??
      null,

    totalCashCollected:
      settlementSummary.totalCashCollected ??
      settlementSummary.totalExpectedAmount ??
      null,

    totalCashReceived:
      settlementSummary.totalCashReceived ??
      settlementSummary.totalReceivedAmount ??
      null,

    totalAllocatedAmount:
      settlementSummary.totalAllocatedAmount ??
      settlementSummary.totalCashAllocated ??
      null,

    totalOutstandingAmount:
      settlementSummary.totalOutstandingAmount ??
      settlementSummary.outstandingAmount ??
      settlementSummary.totalOutstandingCash ??
      null,

    totalShortageAmount:
      settlementSummary.totalShortageAmount ??
      settlementSummary.totalShortage ??
      null,

    totalExcessAmount:
      settlementSummary.totalExcessAmount ??
      settlementSummary.totalExcess ??
      null,

    totalPendingAmount:
      settlementSummary.totalPendingAmount ??
      settlementSummary.pendingAmount ??
      settlementSummary.totalPendingCash ??
      null,

    reconciliationRequired:
      settlementSummary.reconciliationRequired === true,
  };
}

// =====================================================
// EXISTING: CASH RECONCILIATION PROGRESS
//
// Uses allocated cash rather than actual received cash.
//
// Example:
//
// Expected cash: Rs. 7,200
// Received cash: Rs. 7,300
// Allocated cash: Rs. 7,200
// Excess cash: Rs. 100
//
// Reconciliation progress = 100%
//
// This calculation is only used for DAILY
// settlement information.
//
// Backend remains financially authoritative.
// =====================================================

function calculateReconciliationProgress(
  settlement
) {
  if (!settlement) {
    return null;
  }

  const expected =
    settlement.totalCashCollected;

  const allocated =
    settlement.totalAllocatedAmount;

  if (
    !hasValidAmount(expected) ||
    !hasValidAmount(allocated)
  ) {
    return null;
  }

  const expectedAmount =
    Number(expected);

  const allocatedAmount =
    Number(allocated);

  if (
    allocatedAmount >
    expectedAmount
  ) {
    return null;
  }

  if (expectedAmount === 0) {
    return null;
  }

  return Math.min(
    100,
    Math.max(
      0,
      (
        allocatedAmount /
        expectedAmount
      ) * 100
    )
  );
}

// =====================================================
// EXISTING: INDIVIDUAL SETTLEMENT METRIC
//
// Used underneath the Total Cash Collected card
// when DAILY reporting mode is selected.
// =====================================================

function SettlementMetric({
  title,
  amount,
  icon: Icon,
  iconClass,
  amountClass = "text-[#17265B]",
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EAF5] bg-white p-3">

      <div className="flex min-w-0 items-center gap-2">

        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
        >

          <Icon size={16} />

        </div>

        <span className="text-[11px] font-semibold leading-5 text-[#71809C]">

          {title}

        </span>

      </div>

      <span
        className={`break-words text-right text-xs font-extrabold tabular-nums ${amountClass}`}
      >

        {hasValidAmount(amount)
          ? formatMoney(amount)
          : "—"}

      </span>

    </div>
  );
}

// =====================================================
// UPDATED: DAILY CASH SETTLEMENT INFORMATION
//
// Displayed inside Total Cash Collected only when
// DAILY reporting mode is active.
//
// Supports existing:
//
// - Cash received by Admin.
// - Outstanding cash.
// - Pending handovers.
// - Cash shortages.
// - Excess cash.
// - Reconciliation progress.
// - Settlement loading state.
// - Settlement error state.
// - Stale settlement warnings.
//
// Original customer cash collections remain
// unchanged after physical cash handovers.
// =====================================================

function CashSettlementInformation({
  settlementSummary,
  businessDate = null,
  settlementLoading = false,
  settlementError = "",
  settlementStale = false,
}) {
  const settlement =
    settlementSummary;

  const hasSettlementData =
    Boolean(settlement);

  const receivedAmount =
    settlement?.totalCashReceived;

  const outstandingAmount =
    settlement?.totalOutstandingAmount;

  const shortageAmount =
    settlement?.totalShortageAmount;

  const excessAmount =
    settlement?.totalExcessAmount;

  const pendingAmount =
    settlement?.totalPendingAmount;

  const progress =
    calculateReconciliationProgress(
      settlement
    );

  const outstandingKnown =
    hasValidAmount(
      outstandingAmount
    );

  const shortageKnown =
    hasValidAmount(
      shortageAmount
    );

  const excessKnown =
    hasValidAmount(
      excessAmount
    );

  const receivedKnown =
    hasValidAmount(
      receivedAmount
    );

  const hasShortage =
    shortageKnown &&
    Number(shortageAmount) > 0;

  const hasExcess =
    excessKnown &&
    Number(excessAmount) > 0;

  const hasOutstanding =
    outstandingKnown &&
    Number(outstandingAmount) > 0;

  const expectedKnown =
    hasValidAmount(
      settlement?.totalCashCollected
    );

  const noCashCollected =
    expectedKnown &&
    Number(
      settlement.totalCashCollected
    ) === 0;

  const reconciliationRequired =
    settlement?.reconciliationRequired === true;

  const dataReliable =
    hasSettlementData &&
    !settlementLoading &&
    !settlementError &&
    !settlementStale &&
    !reconciliationRequired;

  // ===============================================
  // FULLY RECONCILED STATUS
  //
  // All required financial values must be known.
  //
  // Missing excess or received amounts must not
  // be interpreted as proof of reconciliation.
  // ===============================================

  const fullyReconciled =
    dataReliable &&
    receivedKnown &&
    outstandingKnown &&
    shortageKnown &&
    excessKnown &&
    Number(outstandingAmount) === 0 &&
    Number(shortageAmount) === 0 &&
    Number(excessAmount) === 0 &&
    Number(receivedAmount) ===
      Number(
        settlement.totalAllocatedAmount
      ) &&
    progress === 100;

  // ===============================================
  // SETTLEMENT STATUS
  // ===============================================

  let statusLabel =
    "Settlement Data Unavailable";

  let statusClass =
    "bg-slate-100 text-slate-600";

  let StatusIcon = Info;

  if (
    settlementLoading &&
    !hasSettlementData
  ) {

    statusLabel =
      "Loading Settlement";

    statusClass =
      "bg-blue-50 text-blue-700";

    StatusIcon = Clock3;

  } else if (
    settlementError ||
    settlementStale
  ) {

    statusLabel =
      "Review Latest Data";

    statusClass =
      "bg-amber-50 text-amber-700";

    StatusIcon = AlertTriangle;

  } else if (
    reconciliationRequired
  ) {

    statusLabel =
      "Review Required";

    statusClass =
      "bg-rose-50 text-rose-700";

    StatusIcon = AlertTriangle;

  } else if (
    settlementLoading
  ) {

    statusLabel =
      "Refreshing Settlement";

    statusClass =
      "bg-blue-50 text-blue-700";

    StatusIcon = Clock3;

  } else if (
    hasShortage
  ) {

    statusLabel =
      "Cash Shortage";

    statusClass =
      "bg-rose-50 text-rose-700";

    StatusIcon = AlertTriangle;

  } else if (
    hasExcess
  ) {

    statusLabel =
      "Excess Cash";

    statusClass =
      "bg-amber-50 text-amber-700";

    StatusIcon = AlertTriangle;

  } else if (
    fullyReconciled
  ) {

    statusLabel =
      "Fully Reconciled";

    statusClass =
      "bg-emerald-50 text-emerald-700";

    StatusIcon = CheckCircle2;

  } else if (
    hasOutstanding
  ) {

    statusLabel =
      "Cash Outstanding";

    statusClass =
      "bg-amber-50 text-amber-700";

    StatusIcon = Clock3;

  } else if (
    noCashCollected &&
    dataReliable &&
    receivedKnown &&
    outstandingKnown &&
    shortageKnown &&
    excessKnown &&
    Number(receivedAmount) === 0 &&
    Number(outstandingAmount) === 0 &&
    Number(shortageAmount) === 0 &&
    Number(excessAmount) === 0
  ) {

    statusLabel =
      "No Cash to Settle";

    statusClass =
      "bg-slate-100 text-slate-600";

    StatusIcon = Info;
  }

  const displayedBusinessDate =
    businessDate ??
    settlement?.businessDate ??
    null;

  return (
    <div className="mt-4 space-y-3 border-t border-[#E5EAF5] pt-4">

      {/* ==========================================
          CASH SETTLEMENT HEADING
          ========================================== */}

      <div className="flex flex-wrap items-center justify-between gap-2">

        <p className="text-xs font-extrabold text-[#17265B]">

          Physical Cash Settlement

        </p>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-bold ${statusClass}`}
        >

          <StatusIcon size={12} />

          {statusLabel}

        </span>

      </div>

      {/* ==========================================
          NEW: DAILY SETTLEMENT DATE
          ========================================== */}

      {isValidDate(
        displayedBusinessDate
      ) && (

        <div className="flex items-center gap-2 text-[11px] font-medium text-[#71809C]">

          <CalendarDays
            size={14}
            className="shrink-0 text-[#3654FF]"
          />

          <span>

            Business date:{" "}

            {formatDate(
              displayedBusinessDate
            )}

          </span>

        </div>

      )}

      {/* ==========================================
          ACTUAL CASH RECEIVED BY ADMIN
          ========================================== */}

      <SettlementMetric
        title="Cash Received by Admin"
        amount={receivedAmount}
        icon={HandCoins}
        iconClass="bg-emerald-50 text-emerald-600"
        amountClass="text-emerald-700"
      />

      {/* ==========================================
          OUTSTANDING CASH
          ========================================== */}

      <SettlementMetric
        title="Outstanding Cash"
        amount={outstandingAmount}
        icon={Clock3}
        iconClass="bg-amber-50 text-amber-600"
        amountClass={
          hasOutstanding
            ? "text-amber-700"
            : "text-[#17265B]"
        }
      />

      {/* ==========================================
          PENDING CASH HANDOVER
          ========================================== */}

      {hasValidAmount(
        pendingAmount
      ) && (

        <SettlementMetric
          title="Pending Handover"
          amount={pendingAmount}
          icon={Wallet}
          iconClass="bg-blue-50 text-blue-600"
          amountClass={
            Number(pendingAmount) > 0
              ? "text-blue-700"
              : "text-[#17265B]"
          }
        />

      )}

      {/* ==========================================
          CASH SHORTAGE
          ========================================== */}

      {shortageKnown && (

        <SettlementMetric
          title="Cash Shortage"
          amount={shortageAmount}
          icon={AlertTriangle}
          iconClass="bg-rose-50 text-rose-600"
          amountClass={
            hasShortage
              ? "text-rose-600"
              : "text-[#17265B]"
          }
        />

      )}

      {/* ==========================================
          EXCESS CASH
          ========================================== */}

      {excessKnown && (

        <SettlementMetric
          title="Excess Cash"
          amount={excessAmount}
          icon={Coins}
          iconClass="bg-teal-50 text-teal-600"
          amountClass={
            hasExcess
              ? "text-teal-700"
              : "text-[#17265B]"
          }
        />

      )}

      {/* ==========================================
          CASH RECONCILIATION PROGRESS
          ========================================== */}

      {progress !== null && (

        <div className="rounded-xl border border-[#E5EAF5] bg-[#F7F9FD] p-3">

          <div className="mb-2 flex items-center justify-between gap-2">

            <span className="text-[11px] font-bold text-[#71809C]">

              Cash Reconciliation

            </span>

            <span
              className={`text-xs font-extrabold tabular-nums ${
                fullyReconciled
                  ? "text-emerald-600"
                  : "text-[#3654FF]"
              }`}
            >

              {progress.toFixed(1)}%

            </span>

          </div>

          <div
            role="progressbar"
            aria-label="Cash reconciliation progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Number(
              progress.toFixed(1)
            )}
            className="h-2 overflow-hidden rounded-full bg-[#E5EAF5]"
          >

            <div
              className={`h-full rounded-full transition-all duration-500 ${
                fullyReconciled
                  ? "bg-emerald-500"
                  : hasShortage
                    ? "bg-amber-500"
                    : "bg-[#3654FF]"
              }`}
              style={{
                width: `${progress}%`,
              }}
            />

          </div>

          <p className="mt-2 text-[10px] leading-5 text-[#71809C]">

            {formatMoney(
              settlement.totalAllocatedAmount
            )}

            {" allocated out of "}

            {formatMoney(
              settlement.totalCashCollected
            )}

          </p>

        </div>

      )}

      {/* ==========================================
          SETTLEMENT INFORMATION UNAVAILABLE
          ========================================== */}

      {!hasSettlementData &&
        !settlementLoading &&
        !settlementError && (

        <div className="flex items-start gap-2 rounded-xl bg-[#EDF1FF] p-3">

          <Info
            size={15}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />

          <p className="text-[11px] leading-5 text-[#52638A]">

            Actual cash received and outstanding
            balances are available in the Daily
            Cash Settlement section below.

          </p>

        </div>

      )}

      {/* ==========================================
          SETTLEMENT LOADING NOTICE
          ========================================== */}

      {settlementLoading &&
        !hasSettlementData && (

        <p className="text-[11px] leading-5 text-[#71809C]">

          Retrieving cash settlement information...

        </p>

      )}

      {/* ==========================================
          SETTLEMENT ERROR
          ========================================== */}

      {settlementError && (

        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3"
        >

          <AlertTriangle
            size={15}
            className="mt-0.5 shrink-0 text-rose-600"
          />

          <p className="break-words text-[11px] leading-5 text-rose-700">

            {settlementError}

          </p>

        </div>

      )}

      {/* ==========================================
          STALE SETTLEMENT WARNING
          ========================================== */}

      {settlementStale &&
        !settlementError && (

        <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3">

          <Clock3
            size={15}
            className="mt-0.5 shrink-0 text-amber-600"
          />

          <p className="text-[11px] leading-5 text-amber-700">

            Settlement information may be outdated.
            Refresh the Daily Cash Settlement section.

          </p>

        </div>

      )}

      {/* ==========================================
          FULLY RECONCILED NOTICE
          ========================================== */}

      {fullyReconciled && (

        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3">

          <CheckCircle2
            size={16}
            className="mt-0.5 shrink-0 text-emerald-600"
          />

          <p className="text-[11px] font-semibold leading-5 text-emerald-700">

            All recorded customer cash for this
            business date has been reconciled.

          </p>

        </div>

      )}

      {/* ==========================================
          EXISTING ACCOUNTING INFORMATION
          ========================================== */}

      <p className="text-[10px] leading-5 text-[#71809C]">

        Physical cash handovers do not change the
        original customer cash collection total.

      </p>

    </div>
  );
}

// =====================================================
// NEW: PERIOD CASH COLLECTION INFORMATION
//
// Displayed instead of daily physical settlement
// information when Last 7 Days, Last 30 Days or
// Last 90 Days is selected.
//
// IMPORTANT:
//
// The original Total Cash Collected amount
// represents the complete reporting period.
//
// Daily Cash Settlement relates to a single
// selected business date.
//
// Do not display the selected day's received,
// outstanding, shortage or excess amounts as
// accumulated period settlement information.
// =====================================================

function PeriodCashCollectionInformation({
  reporting,
}) {
  return (
    <div className="mt-4 border-t border-[#E5EAF5] pt-4">

      <div className="rounded-xl border border-blue-100 bg-[#EDF1FF] p-3">

        <div className="flex items-start gap-2">

          <CalendarDays
            size={17}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />

          <div className="min-w-0">

            <p className="text-xs font-extrabold text-[#17265B]">

              Reporting Period Cash

            </p>

            <p className="mt-1 text-[11px] font-semibold leading-5 text-[#3654FF]">

              {reporting.dateLabel}

            </p>

            <p className="mt-2 text-[11px] leading-5 text-[#52638A]">

              This amount includes all confirmed
              customer cash collections within
              the selected reporting period.

            </p>

            <p className="mt-2 text-[11px] leading-5 text-[#52638A]">

              Physical cash received by Admin,
              outstanding balances, shortages and
              excess cash are managed separately
              in the Daily Cash Settlement section.

            </p>

            <p className="mt-2 text-[10px] font-medium leading-5 text-[#71809C]">

              Select Today or apply an individual
              Business Date to view daily
              settlement information.

            </p>

          </div>

        </div>

      </div>

    </div>
  );
}

// =====================================================
// UPDATED: INDIVIDUAL SUMMARY CARD
//
// Existing design, amounts, transaction counts,
// currency labels and icons remain unchanged.
//
// NEW:
//
// reporting:
//
// Displays the financial scope of each card.
//
// DAILY:
//
// Daily Total and selected business date.
//
// PERIOD:
//
// Number of reporting days and date range.
// =====================================================

function SummaryCard({
  title,
  amount,
  transactionCount,
  description,
  icon: Icon,
  iconClass,
  featured = false,
  children = null,
  reporting = null,
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-[20px] border p-5 shadow-sm transition hover:shadow-md ${
        featured
          ? "border-[#17265B] bg-[#17265B] text-white"
          : "border-[#E5EAF5] bg-white text-[#17265B]"
      }`}
    >

      {/* ==========================================
          EXISTING CARD ICON AND CURRENCY
          ========================================== */}

      <div className="flex items-start justify-between gap-3">

        <div
          className={`inline-flex rounded-2xl p-3 ${
            featured
              ? "bg-white/15 text-white"
              : iconClass
          }`}
        >

          <Icon
            size={24}
            strokeWidth={1.9}
          />

        </div>

        <div className="flex flex-wrap justify-end gap-1.5">

          {/* NEW: REPORTING MODE LABEL */}

          {reporting && (

            <div
              className={`rounded-full px-3 py-1 text-[10px] font-semibold ${
                featured
                  ? "bg-white/10 text-blue-100"
                  : reporting.isPeriod
                    ? "bg-[#EDF1FF] text-[#3654FF]"
                    : "bg-[#F3F6FC] text-[#71809C]"
              }`}
            >

              {reporting.label}

            </div>

          )}

          {/* EXISTING LKR LABEL */}

          <div
            className={`rounded-full px-3 py-1 text-[10px] font-semibold ${
              featured
                ? "bg-white/10 text-blue-100"
                : "bg-[#F3F6FC] text-[#71809C]"
            }`}
          >

            LKR

          </div>

        </div>

      </div>

      {/* ==========================================
          EXISTING CARD TITLE
          ========================================== */}

      <p
        className={`mt-5 text-sm font-semibold ${
          featured
            ? "text-blue-100"
            : "text-[#71809C]"
        }`}
      >

        {title}

      </p>

      {/* ==========================================
          EXISTING FINANCIAL AMOUNT

          Display the value supplied by the parent.

          No sales or settlement amount is
          recalculated here.
          ========================================== */}

      <h3 className="mt-2 break-words text-2xl font-extrabold tracking-tight tabular-nums lg:text-[27px]">

        {formatMoney(amount)}

      </h3>

      {/* ==========================================
          NEW: REPORTING DATE OR DATE RANGE
          ========================================== */}

      {reporting && (

        <div
          className={`mt-3 flex items-start gap-2 text-[11px] leading-5 ${
            featured
              ? "text-blue-100/90"
              : "text-[#71809C]"
          }`}
        >

          <CalendarDays
            size={14}
            className={`mt-0.5 shrink-0 ${
              featured
                ? "text-blue-200"
                : "text-[#3654FF]"
            }`}
          />

          <span>

            {reporting.dateLabel}

          </span>

        </div>

      )}

      {/* ==========================================
          EXISTING TRANSACTION COUNT
          ========================================== */}

      <div
        className={`mt-4 flex items-center gap-2 border-t pt-3 text-xs ${
          featured
            ? "border-white/15 text-blue-100"
            : "border-[#EDF1F8] text-[#71809C]"
        }`}
      >

        <Receipt size={15} />

        <span>

          {formatCount(transactionCount)} transactions

        </span>

      </div>

      {/* ==========================================
          EXISTING CARD DESCRIPTION
          ========================================== */}

      <p
        className={`mt-2 text-xs leading-5 ${
          featured
            ? "text-blue-100/80"
            : "text-gray-500"
        }`}
      >

        {description}

      </p>

      {/* ==========================================
          OPTIONAL ADDITIONAL CARD CONTENT
          ========================================== */}

      {children}

    </div>
  );
}

// =====================================================
// MAIN SUMMARY COMPONENT
//
// EXISTING PROPS:
//
// summary
// settlementSummary
// settlementLoading
// settlementError
// settlementStale
//
// NEW REPORTING PROPS:
//
// reportingMode
// businessDate
// fromDate
// toDate
//
// Compatible with:
//
// <SalesSummaryCards
//   summary={displayedSummary}
//   reportingMode={reportingMode}
//   businessDate={dailyDetailDate}
//   fromDate={appliedFilters.fromDate}
//   toDate={appliedFilters.toDate}
// />
//
// DAILY:
//
// Displays one day's financial totals and
// optional physical settlement information.
//
// PERIOD:
//
// Displays accumulated financial totals.
//
// Daily settlement information is not displayed
// as part of the accumulated period totals.
//
// Existing parent components without the new
// reporting props continue to work.
//
// No additional API requests.
//
// No additional polling.
//
// No database modifications.
// =====================================================

export default function SalesSummaryCards({
  summary = {},

  reportingMode = null,

  businessDate = null,

  fromDate = null,

  toDate = null,

  settlementSummary = null,

  settlementLoading = false,

  settlementError = "",

  settlementStale = false,
}) {
  const data =
    summary || {};

  // ===================================================
  // NEW: RESOLVE CURRENT REPORTING SCOPE
  // ===================================================

  const reporting =
    resolveReportingInformation({
      summary: data,

      reportingMode,

      businessDate,

      fromDate,

      toDate,
    });

  const isPeriodReport =
    reporting.isPeriod;

  // ===================================================
  // UPDATED: RESOLVE CASH SETTLEMENT INFORMATION
  //
  // Only DAILY mode can display physical
  // settlement amounts.
  //
  // Existing independent or nested settlement
  // summary support remains preserved.
  //
  // In PERIOD mode, do not normalize or display
  // daily settlement financial amounts.
  // ===================================================

  const rawSettlementSummary =
    isPeriodReport
      ? null
      : (
          settlementSummary ??
          data.settlementSummary ??
          data.cashSettlementSummary ??
          null
        );

  const settlementData =
    isPeriodReport
      ? null
      : normalizeSettlementSummary(
          rawSettlementSummary,

          data,

          reporting
        );

  // ===================================================
  // EXISTING SIX SALES SUMMARY CARDS
  //
  // Original amounts, icons, transaction counts
  // and card ordering remain unchanged.
  //
  // Descriptions now identify daily or period
  // reporting when appropriate.
  // ===================================================

  const cards = [

    // ===============================================
    // EXISTING TOTAL RECORDED SALES
    // ===============================================

    {
      title: "Total Recorded Sales",

      amount:
        data.totalSales,

      transactionCount:
        data.totalTransactionCount,

      description:
        isPeriodReport
          ? "Accumulated outlet retail, direct vehicle and completed wholesale sales for the selected reporting period."
          : "Outlet retail, direct vehicle and completed wholesale sales.",

      icon:
        TrendingUp,

      iconClass:
        "bg-[#EDF1FF] text-[#3654FF]",

      featured:
        true,
    },

    // ===============================================
    // UPDATED: TOTAL CASH COLLECTED
    //
    // DAILY:
    //
    // Displays original confirmed customer cash
    // for the selected business date.
    //
    // Physical Cash Settlement information
    // appears below the daily amount.
    //
    // PERIOD:
    //
    // Displays accumulated confirmed cash
    // collections for the selected period.
    //
    // Daily settlement information is replaced
    // by a reporting-period explanation.
    //
    // Original cash totals are never reduced
    // after cash handovers.
    // ===============================================

    {
      title: "Total Cash Collected",

      amount:
        data.totalCashCollected,

      transactionCount:
        data.totalCashTransactionCount,

      description:
        isPeriodReport
          ? "Total confirmed customer cash collections across the selected reporting period."
          : "Total confirmed physical cash collections.",

      icon:
        Banknote,

      iconClass:
        "bg-emerald-50 text-emerald-600",

      showSettlementInformation:
        true,
    },

    // ===============================================
    // EXISTING OUTLET SALES
    // ===============================================

    {
      title: "Outlet Sales",

      amount:
        data.outletSales,

      transactionCount:
        data.outletTransactionCount,

      description:
        isPeriodReport
          ? "Accumulated retail POS sales from all registered outlets during the selected period."
          : "Retail POS sales from all registered outlets.",

      icon:
        Store,

      iconClass:
        "bg-blue-50 text-blue-600",
    },

    // ===============================================
    // EXISTING VEHICLE SALES
    // ===============================================

    {
      title: "Vehicle Sales",

      amount:
        data.vehicleSales,

      transactionCount:
        data.vehicleTransactionCount,

      description:
        isPeriodReport
          ? "Accumulated direct vehicle bills and completed wholesale orders during the selected period."
          : "Direct vehicle bills and completed wholesale orders.",

      icon:
        Truck,

      iconClass:
        "bg-violet-50 text-violet-600",
    },

    // ===============================================
    // EXISTING OUTLET CASH COLLECTED
    //
    // Represents confirmed customer cash
    // collected through retail outlet sales.
    //
    // Original amounts are not reduced after
    // the Administrator receives physical cash.
    // ===============================================

    {
      title: "Outlet Cash Collected",

      amount:
        data.outletCashCollected,

      transactionCount:
        data.outletCashTransactionCount,

      description:
        isPeriodReport
          ? "Accumulated confirmed cash payments from outlet retail sales during the selected period."
          : "Confirmed cash payments from outlet retail sales.",

      icon:
        Wallet,

      iconClass:
        "bg-emerald-50 text-emerald-600",
    },

    // ===============================================
    // EXISTING VEHICLE CASH COLLECTED
    //
    // Represents original confirmed customer cash
    // collected through direct bills and wholesale
    // order payments.
    //
    // Original cash collections remain separate
    // from Administrator settlement receipts.
    // ===============================================

    {
      title: "Vehicle Cash Collected",

      amount:
        data.vehicleCashCollected,

      transactionCount:
        data.vehicleCashTransactionCount,

      description:
        isPeriodReport
          ? "Accumulated confirmed cash from direct bills and wholesale orders during the selected period."
          : "Confirmed cash from direct bills and wholesale orders.",

      icon:
        Coins,

      iconClass:
        "bg-teal-50 text-teal-600",
    },
  ];

  // ===================================================
  // RENDER EXISTING SUMMARY GRID
  //
  // All six cards retain their original ordering.
  //
  // DAILY:
  //
  // Total Cash Collected contains the existing
  // Physical Cash Settlement information.
  //
  // PERIOD:
  //
  // Total Cash Collected contains accumulated
  // reporting-period information instead.
  //
  // This prevents daily settlement amounts
  // from being confused with period cash totals.
  // ===================================================

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">

      {cards.map((card) => {

        const {
          showSettlementInformation,

          ...cardProps

        } = card;

        return (

          <SummaryCard
            key={card.title}
            {...cardProps}
            reporting={reporting}
          >

            {/* ==================================
                TOTAL CASH COLLECTED EXTRA CONTENT
                ================================== */}

            {showSettlementInformation && (

              isPeriodReport ? (

                // ==============================
                // PERIOD REPORTING MODE
                //
                // Display reporting-period scope.
                //
                // Do not display daily received
                // cash or daily outstanding cash.
                // ==============================

                <PeriodCashCollectionInformation
                  reporting={reporting}
                />

              ) : (

                // ==============================
                // DAILY REPORTING MODE
                //
                // Preserve existing physical
                // settlement information.
                // ==============================

                <CashSettlementInformation
                  settlementSummary={
                    settlementData
                  }
                  businessDate={
                    reporting.businessDate
                  }
                  settlementLoading={
                    settlementLoading
                  }
                  settlementError={
                    settlementError
                  }
                  settlementStale={
                    settlementStale
                  }
                />

              )

            )}

          </SummaryCard>

        );
      })}

    </div>
  );
}