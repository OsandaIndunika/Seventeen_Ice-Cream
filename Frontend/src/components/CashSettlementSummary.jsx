import {
    Wallet,
    HandCoins,
    Clock3,
    Store,
    Truck,
    AlertTriangle,
    CircleDollarSign,
    Banknote,
    CheckCircle2,
    Info,
    RefreshCw,
    Loader2,
    AlertCircle,
    CalendarDays,
    ClipboardCheck,
  } from "lucide-react";
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  // =====================================================
  // MONEY HELPERS
  //
  // Missing financial values remain unavailable.
  // Monetary totals are calculated by the backend.
  // =====================================================
  
  function numericValue(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      (
        typeof value !== "number" &&
        typeof value !== "string"
      )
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
  
  function formatMoney(value) {
    const number = numericValue(value);
  
    if (number === null) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  function hasPositiveAmount(value) {
    const number = numericValue(value);
  
    return number !== null && number > 0;
  }
  
  // =====================================================
  // FORMAT BUSINESS DATE
  //
  // Preserve the actual selected business date.
  // =====================================================
  
  function formatBusinessDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return "Date unavailable";
    }
  
    const date = new Date(
      `${value}T00:00:00Z`
    );
  
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      return "Date unavailable";
    }
  
    return date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  
  // =====================================================
  // FORMAT LAST UPDATED TIMESTAMP
  // =====================================================
  
  function formatTimestamp(value) {
    if (!value) {
      return null;
    }
  
    const date = new Date(value);
  
    if (!Number.isFinite(date.getTime())) {
      return null;
    }
  
    return date.toLocaleString("en-GB", {
      timeZone: "Asia/Colombo",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  }
  
  // =====================================================
  // NORMALIZE SETTLEMENT PERCENTAGE
  //
  // This percentage is supplied by the backend.
  //
  // Only the visual progress bar is restricted to
  // the range 0 through 100.
  // =====================================================
  
  function normalizePercentage(value) {
    const number = numericValue(value);
  
    if (
      number === null ||
      number < 0 ||
      number > 100
    ) {
      return null;
    }
  
    return number;
  }
  
  // =====================================================
  // CARD COLOUR STYLES
  // =====================================================
  
  const CARD_TONES = {
    blue: {
      icon: "bg-[#EDF1FF] text-[#3654FF]",
      amount: "text-[#17265B]",
    },
  
    green: {
      icon: "bg-emerald-50 text-emerald-600",
      amount: "text-emerald-700",
    },
  
    orange: {
      icon: "bg-amber-50 text-amber-600",
      amount: "text-amber-700",
    },
  
    red: {
      icon: "bg-rose-50 text-rose-600",
      amount: "text-rose-700",
    },
  
    purple: {
      icon: "bg-violet-50 text-violet-600",
      amount: "text-[#17265B]",
    },
  
    teal: {
      icon: "bg-teal-50 text-teal-600",
      amount: "text-teal-700",
    },
  
    neutral: {
      icon: "bg-slate-100 text-slate-500",
      amount: "text-[#17265B]",
    },
  };
  
  // =====================================================
  // REUSABLE FINANCIAL SUMMARY CARD
  // =====================================================
  
  function SettlementMetricCard({
    title,
    amount,
    description,
    secondaryLabel,
    secondaryAmount,
    icon: Icon,
    tone = "blue",
    primary = false,
  }) {
    const colours =
      CARD_TONES[tone] ||
      CARD_TONES.blue;
  
    return (
      <article
        className={`flex min-h-[190px] min-w-0 flex-col rounded-[22px] border p-5 transition sm:p-6 ${
          primary
            ? "border-[#17265B] bg-[#17265B] text-white shadow-lg shadow-blue-950/10"
            : "border-[#E5EAF5] bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]"
        }`}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
  
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              primary
                ? "bg-white/10 text-white"
                : colours.icon
            }`}
          >
            <Icon size={23} />
          </div>
  
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
              primary
                ? "bg-white/10 text-blue-100"
                : "bg-[#F5F7FB] text-[#71809C]"
            }`}
          >
            LKR
          </span>
  
        </div>
  
        <p
          className={`text-xs font-semibold sm:text-sm ${
            primary
              ? "text-blue-100"
              : "text-[#71809C]"
          }`}
        >
          {title}
        </p>
  
        <h3
          className={`mt-2 break-words text-2xl font-extrabold tracking-tight sm:text-[28px] ${
            primary
              ? "text-white"
              : colours.amount
          }`}
        >
          {formatMoney(amount)}
        </h3>
  
        {secondaryLabel && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${
              primary
                ? "border-white/10"
                : "border-[#E5EAF5]"
            }`}
          >
            <span
              className={`text-[11px] font-medium ${
                primary
                  ? "text-blue-100/80"
                  : "text-[#71809C]"
              }`}
            >
              {secondaryLabel}
            </span>
  
            <span
              className={`text-xs font-bold ${
                primary
                  ? "text-white"
                  : "text-[#17265B]"
              }`}
            >
              {formatMoney(secondaryAmount)}
            </span>
          </div>
        )}
  
        <p
          className={`mt-auto pt-4 text-[11px] leading-5 ${
            primary
              ? "text-blue-100/80"
              : "text-[#71809C]"
          }`}
        >
          {description}
        </p>
      </article>
    );
  }
  
  // =====================================================
  // LOADING SKELETON
  // =====================================================
  
  function SummarySkeleton() {
    return (
      <div
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-busy="true"
        aria-label="Loading cash settlement summary"
      >
        {Array.from({
          length: 6,
        }).map((_, index) => (
          <div
            key={index}
            className={`${CARD_CLASS} min-h-[190px] animate-pulse p-6`}
          >
            <div className="h-11 w-11 rounded-2xl bg-[#EDF1FF]" />
  
            <div className="mt-6 h-3 w-36 max-w-full rounded bg-slate-200" />
  
            <div className="mt-3 h-8 w-44 max-w-full rounded bg-slate-200" />
  
            <div className="mt-6 h-3 w-full rounded bg-slate-100" />
  
            <div className="mt-2 h-3 w-3/4 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }
  
  // =====================================================
  // CASH RECONCILIATION PROGRESS
  //
  // Physical cash received may contain excess cash.
  //
  // Therefore, reconciliation progress uses the
  // allocated amount and the backend percentage,
  // rather than total physical cash received.
  // =====================================================
  
  function SettlementProgress({
    summary,
  }) {
    const percentage =
      normalizePercentage(
        summary?.settlementPercentage
      );
  
    const hasPercentage =
      percentage !== null;
  
    const isComplete =
      hasPercentage &&
      percentage >= 100;
  
    const collected =
      summary?.totalCashCollected;
  
    const allocated =
      summary?.totalAllocatedAmount;
  
    const outstanding =
      summary?.totalOutstandingAmount;
  
    return (
      <section className={`${CARD_CLASS} p-5 sm:p-6`}>
  
        <div className="flex flex-wrap items-start justify-between gap-4">
  
          <div className="flex items-start gap-3">
  
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                isComplete
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-[#EDF1FF] text-[#3654FF]"
              }`}
            >
              <ClipboardCheck size={23} />
            </div>
  
            <div>
              <h3 className="text-base font-extrabold text-[#17265B]">
                Cash Reconciliation Progress
              </h3>
  
              <p className="mt-1 text-xs leading-5 text-[#71809C]">
                Customer cash matched to confirmed
                physical handovers.
              </p>
            </div>
  
          </div>
  
          <div className="text-right">
  
            <p
              className={`text-3xl font-extrabold ${
                isComplete
                  ? "text-emerald-600"
                  : "text-[#3654FF]"
              }`}
            >
              {hasPercentage
                ? `${percentage.toFixed(1)}%`
                : "—"}
            </p>
  
            <p className="mt-1 text-[11px] text-[#71809C]">
              Reconciled
            </p>
  
          </div>
  
        </div>
  
        <div
          className="mt-6 h-3 overflow-hidden rounded-full bg-[#EDF1FF]"
          role={hasPercentage ? "progressbar" : undefined}
          aria-label="Cash reconciliation progress"
          aria-valuemin={
            hasPercentage ? 0 : undefined
          }
          aria-valuemax={
            hasPercentage ? 100 : undefined
          }
          aria-valuenow={
            hasPercentage
              ? percentage
              : undefined
          }
        >
          {hasPercentage && (
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isComplete
                  ? "bg-emerald-500"
                  : "bg-[#3654FF]"
              }`}
              style={{
                width: `${percentage}%`,
              }}
            />
          )}
        </div>
  
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
  
          <div className="rounded-xl bg-[#F7F9FD] p-4">
  
            <p className="text-[11px] font-medium text-[#71809C]">
              Total Customer Cash
            </p>
  
            <p className="mt-2 break-words text-lg font-extrabold text-[#17265B]">
              {formatMoney(collected)}
            </p>
  
          </div>
  
          <div className="rounded-xl bg-emerald-50 p-4">
  
            <p className="text-[11px] font-medium text-emerald-700">
              Allocated Cash
            </p>
  
            <p className="mt-2 break-words text-lg font-extrabold text-emerald-700">
              {formatMoney(allocated)}
            </p>
  
          </div>
  
          <div className="rounded-xl bg-amber-50 p-4">
  
            <p className="text-[11px] font-medium text-amber-700">
              Outstanding Cash
            </p>
  
            <p className="mt-2 break-words text-lg font-extrabold text-amber-700">
              {formatMoney(outstanding)}
            </p>
  
          </div>
  
        </div>
  
        {isComplete && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs leading-5 text-emerald-700">
  
            <CheckCircle2
              size={17}
              className="mt-0.5 shrink-0"
            />
  
            <span>
              All recorded customer cash for the selected
              business date has been allocated to
              confirmed settlements.
            </span>
  
          </div>
        )}
  
        {!hasPercentage && (
          <p className="mt-4 text-xs text-[#71809C]">
            Reconciliation percentage is currently
            unavailable.
          </p>
        )}
  
      </section>
    );
  }
  
  // =====================================================
  // MAIN CASH SETTLEMENT SUMMARY COMPONENT
  //
  // Expected props:
  //
  // summary:
  // Backend-calculated cash settlement summary.
  //
  // businessDate:
  // Selected business date.
  //
  // loading:
  // Initial data loading.
  //
  // refreshing:
  // Manual data refresh.
  //
  // error:
  // Reporting error message.
  //
  // lastUpdated:
  // Last successful refresh timestamp.
  //
  // onRefresh:
  // Optional refresh callback.
  //
  // isStale:
  // Existing information is no longer current.
  //
  // This component performs no financial mutations.
  // =====================================================
  
  export default function CashSettlementSummary({
    summary = null,
  
    businessDate = null,
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  
    lastUpdated = null,
  
    onRefresh,
  
    isStale = false,
  }) {
    const selectedDate =
      summary?.businessDate ||
      businessDate;
  
    const lastUpdatedText =
      formatTimestamp(lastUpdated);
  
    const hasSummary =
      summary !== null &&
      typeof summary === "object" &&
      !Array.isArray(summary);
  
    const hasShortage =
      hasPositiveAmount(
        summary?.totalShortageAmount
      );
  
    const hasExcess =
      hasPositiveAmount(
        summary?.totalExcessAmount
      );
  
    const hasOutstanding =
      hasPositiveAmount(
        summary?.totalOutstandingAmount
      );
  
    const canRefresh =
      typeof onRefresh === "function" &&
      !loading &&
      !refreshing;
  
    return (
      <section className="space-y-5">
  
        {/* =========================================
            SECTION HEADER
            ========================================= */}
  
        <div className="flex flex-wrap items-start justify-between gap-4">
  
          <div>
  
            <div className="mb-2 flex items-center gap-2">
  
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
                <Wallet size={19} />
  
              </div>
  
              <h2 className="text-xl font-extrabold text-[#17265B] sm:text-2xl">
                Daily Cash Settlement
              </h2>
  
            </div>
  
            <p className="max-w-3xl text-xs leading-6 text-[#71809C] sm:text-sm">
              Monitor customer cash collections and
              confirm the physical cash handed over
              to the Administrator.
            </p>
  
            <div className="mt-3 flex flex-wrap items-center gap-3">
  
              <span className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF5] bg-white px-3 py-2 text-[11px] font-semibold text-[#17265B]">
  
                <CalendarDays
                  size={14}
                  className="text-[#3654FF]"
                />
  
                {formatBusinessDate(selectedDate)}
  
              </span>
  
              {lastUpdatedText && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#71809C]">
  
                  <Clock3 size={13} />
  
                  Last updated: {lastUpdatedText}
  
                </span>
              )}
  
            </div>
  
          </div>
  
          {typeof onRefresh === "function" && (
            <button
              type="button"
              onClick={() => onRefresh()}
              disabled={!canRefresh}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-xs font-bold text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-50"
            >
  
              <RefreshCw
                size={16}
                className={
                  refreshing || loading
                    ? "animate-spin"
                    : ""
                }
              />
  
              {refreshing
                ? "Refreshing..."
                : "Refresh Summary"}
  
            </button>
          )}
  
        </div>
  
        {/* =========================================
            EXISTING DATA ERROR
            ========================================= */}
  
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
          >
  
            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0 text-rose-600"
            />
  
            <div>
  
              <p className="text-sm font-bold text-rose-700">
                Unable to refresh cash settlement information
              </p>
  
              <p className="mt-1 text-xs leading-5 text-rose-600">
                {error}
              </p>
  
              {hasSummary && (
                <p className="mt-2 text-xs font-semibold text-rose-700">
                  Previously retrieved information is
                  displayed below and may be outdated.
                </p>
              )}
  
            </div>
  
          </div>
        )}
  
        {/* =========================================
            STALE INFORMATION WARNING
            ========================================= */}
  
        {isStale && !error && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800"
          >
  
            <AlertTriangle
              size={18}
              className="shrink-0"
            />
  
            The displayed cash information may be
            outdated. Refresh before recording a
            new physical handover.
  
          </div>
        )}
  
        {/* =========================================
            INITIAL LOADING
            ========================================= */}
  
        {loading && !hasSummary ? (
  
          <>
  
            <div className="flex items-center gap-2 text-xs font-semibold text-[#71809C]">
  
              <Loader2
                size={16}
                className="animate-spin text-[#3654FF]"
              />
  
              Loading cash settlement information...
  
            </div>
  
            <SummarySkeleton />
  
          </>
  
        ) : !hasSummary ? (
  
          <div className={`${CARD_CLASS} p-8 text-center`}>
  
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
              <Wallet size={26} />
  
            </div>
  
            <h3 className="text-lg font-extrabold text-[#17265B]">
              Cash Settlement Summary Unavailable
            </h3>
  
            <p className="mt-2 text-sm text-[#71809C]">
              No valid settlement summary has been
              retrieved from the server.
            </p>
  
          </div>
  
        ) : (
  
          <>
  
            {/* =====================================
                MAIN FINANCIAL SUMMARY CARDS
                ===================================== */}
  
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  
              {/* TOTAL CUSTOMER CASH */}
  
              <SettlementMetricCard
                title="Total Cash Collected"
                amount={summary.totalCashCollected}
                description="Confirmed customer cash collected from retail outlets, direct vehicle sales and wholesale payments."
                icon={Wallet}
                primary
              />
  
              {/* PHYSICAL CASH RECEIVED */}
  
              <SettlementMetricCard
                title="Cash Received by Admin"
                amount={summary.totalCashReceived}
                description="Physical cash counted and confirmed by the Administrator for the selected business date."
                icon={HandCoins}
                tone="green"
                secondaryLabel="Matched to collections"
                secondaryAmount={
                  summary.totalAllocatedAmount
                }
              />
  
              {/* OUTSTANDING CASH */}
  
              <SettlementMetricCard
                title="Outstanding Cash"
                amount={summary.totalOutstandingAmount}
                description="Customer cash not yet matched to a valid physical cash settlement."
                icon={Clock3}
                tone={
                  hasOutstanding
                    ? "orange"
                    : "neutral"
                }
              />
  
              {/* OUTLET CASH RECEIVED */}
  
              <SettlementMetricCard
                title="Outlet Cash Received"
                amount={summary.outletCashReceived}
                description="Physical cash received from outlet cash collectors."
                icon={Store}
                tone="blue"
                secondaryLabel="Outlet cash collected"
                secondaryAmount={
                  summary.outletCashCollected
                }
              />
  
              {/* VEHICLE CASH RECEIVED */}
  
              <SettlementMetricCard
                title="Vehicle Cash Received"
                amount={summary.vehicleCashReceived}
                description="Physical cash received from collectors responsible for delivery vehicle sales."
                icon={Truck}
                tone="purple"
                secondaryLabel="Vehicle cash collected"
                secondaryAmount={
                  summary.vehicleCashCollected
                }
              />
  
              {/* PENDING HANDOVERS */}
  
              <SettlementMetricCard
                title="Pending Cash Handovers"
                amount={summary.totalPendingAmount}
                description="Cash still awaiting physical handover, excluding amounts classified as unresolved shortages."
                icon={Banknote}
                tone="orange"
              />
  
            </div>
  
            {/* =====================================
                CASH DISCREPANCIES AND ACTUAL
                RECEIPT-DATE INFORMATION
                ===================================== */}
  
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  
              <SettlementMetricCard
                title="Cash Shortage"
                amount={summary.totalShortageAmount}
                description="Outstanding cash classified by the backend as an unresolved shortage after final handover."
                icon={AlertTriangle}
                tone={
                  hasShortage
                    ? "red"
                    : "neutral"
                }
              />
  
              <SettlementMetricCard
                title="Excess Cash Received"
                amount={summary.totalExcessAmount}
                description="Physical cash received above the expected outstanding customer cash. Excess is not additional sales revenue."
                icon={CircleDollarSign}
                tone={
                  hasExcess
                    ? "teal"
                    : "neutral"
                }
              />
  
              <SettlementMetricCard
                title="Cash Actually Received Today"
                amount={summary.receivedTodayAmount}
                description="Physical cash received on the current receipt date, including handovers relating to earlier business dates."
                icon={CalendarDays}
                tone="green"
              />
  
            </div>
  
            {/* =====================================
                RECONCILIATION PROGRESS
                ===================================== */}
  
            <SettlementProgress
              summary={summary}
            />
  
            {/* =====================================
                CASH SHORTAGE WARNING
                ===================================== */}
  
            {hasShortage && (
  
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
              >
  
                <AlertTriangle
                  size={21}
                  className="mt-0.5 shrink-0 text-rose-600"
                />
  
                <div>
  
                  <h3 className="text-sm font-bold text-rose-700">
                    Cash Shortage Requires Attention
                  </h3>
  
                  <p className="mt-1 text-xs leading-6 text-rose-700">
  
                    An unresolved shortage of{" "}
  
                    <strong>
                      {formatMoney(
                        summary.totalShortageAmount
                      )}
                    </strong>
  
                    {" "}has been reported for the
                    selected business date. Review
                    the responsible cash collector
                    and settlement remarks.
  
                  </p>
  
                </div>
  
              </div>
  
            )}
  
            {/* =====================================
                EXCESS CASH WARNING
                ===================================== */}
  
            {hasExcess && (
  
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
  
                <Info
                  size={21}
                  className="mt-0.5 shrink-0 text-amber-600"
                />
  
                <div>
  
                  <h3 className="text-sm font-bold text-amber-800">
                    Excess Cash Requires Reconciliation
                  </h3>
  
                  <p className="mt-1 text-xs leading-6 text-amber-800">
  
                    Excess physical cash of{" "}
  
                    <strong>
                      {formatMoney(
                        summary.totalExcessAmount
                      )}
                    </strong>
  
                    {" "}has been recorded. This
                    amount is separate from recorded
                    sales and original customer
                    collections.
  
                  </p>
  
                </div>
  
              </div>
  
            )}
  
            {/* =====================================
                FINANCIAL INFORMATION NOTICE
                ===================================== */}
  
            <div className="rounded-[22px] border border-[#DCE4FF] bg-[#EDF1FF] p-5">
  
              <div className="flex items-start gap-3">
  
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#3654FF]">
  
                  <Info size={21} />
  
                </div>
  
                <div>
  
                  <h3 className="text-sm font-extrabold text-[#17265B]">
                    Understanding Daily Cash Settlement
                  </h3>
  
                  <div className="mt-3 space-y-2 text-xs leading-6 text-[#52638A]">
  
                    <p>
                      <strong>
                        Total Cash Collected:
                      </strong>{" "}
                      Customer cash already collected
                      by outlet managers, sales managers
                      or other recorded vehicle cash
                      collectors.
                    </p>
  
                    <p>
                      <strong>
                        Cash Received by Admin:
                      </strong>{" "}
                      Cash physically handed over,
                      counted and confirmed by the
                      Administrator.
                    </p>
  
                    <p>
                      <strong>
                        Outstanding Cash:
                      </strong>{" "}
                      Customer cash not yet allocated
                      to confirmed settlement receipts.
                      It may include unresolved shortages.
                    </p>
  
                    <p>
                      <strong>
                        Cash Settlement:
                      </strong>{" "}
                      Records the movement of existing
                      cash into the Administrator's
                      custody. It does not create new
                      sales, change customer payment
                      balances or deduct product stock.
                    </p>
  
                    <p>
                      Bank transfers, card payments,
                      cheque payments and unpaid credit
                      balances are not included in this
                      physical cash settlement process.
                    </p>
  
                  </div>
  
                </div>
  
              </div>
  
            </div>
  
          </>
  
        )}
  
      </section>
    );
  }