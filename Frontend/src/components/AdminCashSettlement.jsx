import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    Wallet,
    HandCoins,
    ReceiptText,
    CalendarDays,
    RefreshCw,
    Loader2,
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Clock3,
    ShieldCheck,
    Info,
    LayoutDashboard,
    ArrowRight,
    History,
    Wifi,
    WifiOff,
    Eye,
  } from "lucide-react";
  
  // =====================================================
  // CASH SETTLEMENT COMPONENTS
  // =====================================================
  
  import CashSettlementSummary from
    "./CashSettlementSummary";
  
  import CashSettlementTable from
    "./CashSettlementTable";
  
  import CashSettlementModal from
    "./CashSettlementModal";
  
  import CashSettlementHistory, {
    getHistoryRows,
  } from "./CashSettlementHistory";
  
  import CashSettlementDetails, {
    extractSettlementDetails,
  } from "./CashSettlementDetails";
  
  // =====================================================
  // CUSTOM HOOK
  // =====================================================
  
  import useAdminCashSettlement from
    "../hooks/useAdminCashSettlement";
  
  // =====================================================
  // API HELPERS
  // =====================================================
  
  import {
    getFactoryBusinessDate,
    validateBusinessDate,
    normalizeMoneyAmount,
  } from "../services/adminCashSettlementApi";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const HISTORY_LIMIT = 25;
  
  const REFRESH_INTERVAL = 3000;
  
  const MAX_HISTORY_DAYS = 366;
  
  // =====================================================
  // SEVENTEEN ICE CREAM THEME
  // =====================================================
  
  const THEME = {
    primary: "#3654FF",
    navy: "#17265B",
    cream: "#FFF9F3",
    white: "#FFFFFF",
    lightBlue: "#EDF1FF",
    border: "#E5EAF5",
    muted: "#71809C",
    green: "#17A778",
    red: "#E35D6A",
  };
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const PRIMARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-4 py-3 " +
    "text-xs font-bold text-white transition " +
    "hover:bg-[#2845E5] disabled:cursor-not-allowed " +
    "disabled:opacity-50";
  
  const SECONDARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-4 py-3 text-xs font-bold text-[#3654FF] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const INPUT_CLASS =
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-4 py-3 text-xs font-semibold text-[#17265B] " +
    "outline-none transition focus:border-[#3654FF] " +
    "focus:ring-2 focus:ring-[#3654FF]/10 " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // =====================================================
  // AVAILABLE MANAGEMENT TABS
  // =====================================================
  
  const TABS = [
    {
      id: "OVERVIEW",
      label: "Settlement Overview",
      icon: LayoutDashboard,
    },
  
    {
      id: "HANDOVERS",
      label: "Receive Cash",
      icon: HandCoins,
    },
  
    {
      id: "HISTORY",
      label: "Settlement History",
      icon: History,
    },
  ];
  
  // =====================================================
  // ERROR HELPERS
  // =====================================================
  
  function errorMessage(error, fallback) {
    return error?.message || fallback;
  }
  
  function isAbortError(error) {
    return error?.name === "AbortError";
  }
  
  function isAuthorizationError(error) {
    return (
      error?.status === 401 ||
      error?.status === 403
    );
  }
  
  // =====================================================
  // FORMAT MONEY
  //
  // Missing amounts remain unavailable.
  //
  // BigInt is used for exact decimal display.
  // =====================================================
  
  function formatMoney(value) {
    try {
      const [whole, fraction] =
        normalizeMoneyAmount(value).split(".");
  
      return (
        "Rs. " +
        BigInt(whole).toLocaleString("en-LK") +
        "." +
        fraction
      );
  
    } catch {
      return "—";
    }
  }
  
  // =====================================================
  // CONVERT MONEY TO EXACT INTEGER CENTS
  //
  // Used for comparing the original expected amount
  // with the latest outstanding amount.
  //
  // No authoritative financial calculation is
  // performed here.
  // =====================================================
  
  function toCents(value) {
    try {
      return BigInt(
        normalizeMoneyAmount(value).replace(".", "")
      );
  
    } catch {
      return null;
    }
  }
  
  // =====================================================
  // FORMAT BUSINESS DATE
  // =====================================================
  
  function formatBusinessDate(value) {
    try {
      const validDate =
        validateBusinessDate(value);
  
      return new Date(
        `${validDate}T00:00:00Z`
      ).toLocaleDateString("en-GB", {
        timeZone: "UTC",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  
    } catch {
      return "Date unavailable";
    }
  }
  
  // =====================================================
  // FORMAT TIMESTAMP
  //
  // All timestamps are displayed in Sri Lankan time.
  // =====================================================
  
  function formatTimestamp(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (!Number.isFinite(date.getTime())) {
      return "—";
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
  // VALIDATE POSITIVE DATABASE ID
  // =====================================================
  
  function isPositiveId(value) {
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return false;
    }
  
    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {
      return false;
    }
  
    const id = String(value).trim();
  
    if (!/^[1-9]\d{0,18}$/.test(id)) {
      return false;
    }
  
    return BigInt(id) <= 9223372036854775807n;
  }
  
  // =====================================================
  // NORMALIZE SOURCE TYPE
  // =====================================================
  
  function getSourceType(source) {
    return String(
      source?.sourceType ?? ""
    ).trim().toUpperCase();
  }
  
  // =====================================================
  // NORMALIZE SOURCE STATUS
  // =====================================================
  
  function getSourceStatus(source) {
    return String(
      source?.status ??
      source?.settlementStatus ??
      "UNKNOWN"
    ).trim().toUpperCase();
  }
  
  // =====================================================
  // SOURCE NAME
  // =====================================================
  
  function getSourceName(source) {
    return (
      source?.sourceName ||
      source?.outletName ||
      source?.vehicleNumber ||
      (
        getSourceType(source) === "OUTLET"
          ? `Outlet ${source?.outletId ?? "—"}`
          : getSourceType(source) === "VEHICLE"
            ? `Vehicle ${source?.vehicleId ?? "—"}`
            : "Unknown source"
      )
    );
  }
  
  // =====================================================
  // ORIGINAL CASH COLLECTOR
  // =====================================================
  
  function getCollectorName(source) {
    return (
      source?.collectorName ||
      source?.collectorFullName ||
      source?.collectedByName ||
      (
        source?.collectorUserId != null
          ? `User ${source.collectorUserId}`
          : "Unknown collector"
      )
    );
  }
  
  // =====================================================
  // SOURCE FINANCIAL FIELD ACCESSORS
  // =====================================================
  
  function getExpectedCash(source) {
    return (
      source?.expectedCashAmount ??
      source?.totalCashCollected ??
      source?.expectedAmount ??
      source?.cashCollected ??
      null
    );
  }
  
  function getReceivedCash(source) {
    return (
      source?.receivedAmount ??
      source?.totalReceivedAmount ??
      source?.cashReceived ??
      source?.totalCashReceived ??
      null
    );
  }
  
  function getOutstandingCash(source) {
    return (
      source?.outstandingAmount ??
      source?.expectedOutstandingAmount ??
      source?.totalOutstandingAmount ??
      null
    );
  }
  
  // =====================================================
  // UNIQUE CASH SOURCE KEY
  //
  // Grouped by:
  //
  // - Original business date.
  // - Source type.
  // - Outlet ID or vehicle ID.
  // - Original cash collector.
  //
  // Outlet and vehicle IDs are kept separate.
  // =====================================================
  
  function getSourceKey(source, fallbackDate = null) {
    if (!source) {
      return null;
    }
  
    return JSON.stringify([
      source.businessDate ||
        fallbackDate ||
        null,
  
      getSourceType(source),
  
      source.outletId == null
        ? null
        : String(source.outletId),
  
      source.vehicleId == null
        ? null
        : String(source.vehicleId),
  
      source.collectorUserId == null
        ? null
        : String(source.collectorUserId),
    ]);
  }
  
  // =====================================================
  // NORMALIZE SOURCE FOR MODAL
  //
  // Preserve the original backend fields.
  //
  // The expected outstanding amount is captured
  // when the modal is opened.
  // =====================================================
  
  function normalizeSource(
    source,
    fallbackDate
  ) {
    if (!source) {
      return null;
    }
  
    return {
      ...source,
  
      businessDate:
        source.businessDate ||
        fallbackDate,
  
      sourceType:
        getSourceType(source),
  
      sourceName:
        getSourceName(source),
  
      collectorName:
        getCollectorName(source),
  
      outletId:
        source.outletId ?? null,
  
      vehicleId:
        source.vehicleId ?? null,
  
      collectorUserId:
        source.collectorUserId ?? null,
  
      expectedCashAmount:
        getExpectedCash(source),
  
      receivedAmount:
        getReceivedCash(source),
  
      outstandingAmount:
        getOutstandingCash(source),
  
      expectedOutstandingAmount:
        getOutstandingCash(source),
  
      status:
        getSourceStatus(source),
    };
  }
  
  // =====================================================
  // VALIDATE CASH SOURCE ELIGIBILITY
  //
  // Frontend safeguard only.
  //
  // Spring Boot remains responsible for authorization,
  // concurrent settlement protection, validation and
  // financial calculations.
  // =====================================================
  
  function getSourceRestriction(
    source,
    businessDate
  ) {
    if (!source) {
      return "The selected cash source is unavailable.";
    }
  
    if (
      source.canReceiveCash === false ||
      source.canSettle === false ||
      source.settlementEligible === false ||
      source.reconciliationRequired === true
    ) {
      return "This cash source is not eligible for settlement.";
    }
  
    const type =
      getSourceType(source);
  
    if (!["OUTLET", "VEHICLE"].includes(type)) {
      return "Invalid cash source type.";
    }
  
    if (
      !isPositiveId(
        source.collectorUserId
      )
    ) {
      return "The original cash collector is unavailable.";
    }
  
    if (type === "OUTLET") {
      if (
        !isPositiveId(source.outletId) ||
        source.vehicleId != null
      ) {
        return "Invalid outlet cash source.";
      }
    }
  
    if (type === "VEHICLE") {
      if (
        !isPositiveId(source.vehicleId) ||
        source.outletId != null
      ) {
        return "Invalid vehicle cash source.";
      }
    }
  
    try {
      const date = validateBusinessDate(
        source.businessDate ||
        businessDate
      );
  
      if (
        businessDate &&
        date !== businessDate
      ) {
        return "The selected source belongs to a different business date.";
      }
  
    } catch {
      return "Invalid cash source business date.";
    }
  
    const outstanding =
      toCents(
        getOutstandingCash(source)
      );
  
    if (
      outstanding === null ||
      outstanding <= 0n
    ) {
      return "No positive outstanding cash is available.";
    }
  
    const status =
      getSourceStatus(source);
  
    if (
      ![
        "PENDING",
        "PARTIALLY_SETTLED",
        "SHORTAGE",
        "EXCESS",
      ].includes(status)
    ) {
      return "This cash source must be reviewed before receiving another settlement.";
    }
  
    return null;
  }
  
  // =====================================================
  // VALIDATE HISTORY DATE RANGE
  // =====================================================
  
  function validateHistoryRange(
    fromDate,
    toDate
  ) {
    const from = validateBusinessDate(
      fromDate,
      "History start date"
    );
  
    const to = validateBusinessDate(
      toDate,
      "History end date"
    );
  
    const today =
      getFactoryBusinessDate();
  
    if (from > to) {
      throw new Error(
        "History start date cannot be after the end date."
      );
    }
  
    if (to > today) {
      throw new Error(
        "History dates cannot be in the future."
      );
    }
  
    const days =
      (
        Date.parse(`${to}T00:00:00Z`) -
        Date.parse(`${from}T00:00:00Z`)
      ) / 86400000 + 1;
  
    if (days > MAX_HISTORY_DAYS) {
      throw new Error(
        `History date range cannot exceed ${MAX_HISTORY_DAYS} days.`
      );
    }
  
    return {
      fromDate: from,
      toDate: to,
    };
  }
  
  // =====================================================
  // SMALL SUMMARY METRIC
  //
  // Used in the main workspace header.
  // =====================================================
  
  function HeaderMetric({
    label,
    amount,
  }) {
    return (
      <div className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-4">
  
        <p className="text-[11px] font-semibold text-blue-100">
  
          {label}
  
        </p>
  
        <p className="mt-2 break-words text-lg font-extrabold text-white sm:text-xl">
  
          {formatMoney(amount)}
  
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // LIVE CONNECTION INDICATOR
  // =====================================================
  
  function ConnectionIndicator({
    loading,
    refreshing,
    error,
    isStale,
    hasData,
    pollingEnabled,
    refreshInterval,
  }) {
    if (loading) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-bold text-blue-700">
  
          <Loader2
            size={13}
            className="animate-spin"
          />
  
          Connecting
  
        </span>
      );
    }
  
    if (error || isStale) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700">
  
          <WifiOff size={13} />
  
          {hasData
            ? "Data may be outdated"
            : "Disconnected"}
  
        </span>
      );
    }
  
    if (refreshing) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[10px] font-bold text-blue-700">
  
          <RefreshCw
            size={13}
            className="animate-spin"
          />
  
          Refreshing
  
        </span>
      );
    }
  
    if (!hasData) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-600">
  
          <Clock3 size={13} />
  
          Waiting for data
  
        </span>
      );
    }
  
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-700">
  
        <Wifi size={13} />
  
        {pollingEnabled
          ? `Live · ${refreshInterval / 1000}s refresh`
          : "Connected"}
  
      </span>
    );
  }
  
  // =====================================================
  // REUSABLE NOTIFICATION
  // =====================================================
  
  function Notification({
    type = "error",
    title,
    message,
    onDismiss,
  }) {
    if (!message) {
      return null;
    }
  
    const success =
      type === "success";
  
    const warning =
      type === "warning";
  
    const Icon =
      success
        ? CheckCircle2
        : warning
          ? AlertTriangle
          : AlertCircle;
  
    const colours =
      success
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : warning
          ? "border-amber-200 bg-amber-50 text-amber-800"
          : "border-rose-200 bg-rose-50 text-rose-700";
  
    return (
      <div
        role={success ? "status" : "alert"}
        className={`flex items-start gap-3 rounded-2xl border p-4 ${colours}`}
      >
  
        <Icon
          size={21}
          className="mt-0.5 shrink-0"
        />
  
        <div className="min-w-0 flex-1">
  
          {title && (
            <p className="text-sm font-extrabold">
  
              {title}
  
            </p>
          )}
  
          <p className="mt-1 break-words text-xs leading-6">
  
            {message}
  
          </p>
  
        </div>
  
        {typeof onDismiss === "function" && (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-2 py-1 text-[11px] font-bold hover:bg-black/5"
          >
  
            Dismiss
  
          </button>
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // UNRESOLVED FINANCIAL OPERATION PANEL
  //
  // Important:
  //
  // An interrupted POST request does not necessarily
  // mean that the database transaction failed.
  //
  // Confirmation retries reuse the original UUID.
  //
  // Voids are verified by retrieving the saved
  // receipt status.
  //
  // No new settlement can be created while an earlier
  // financial operation remains unresolved.
  // =====================================================
  
  function RecoveryPanel({
    pendingConfirmation,
    pendingVoid,
    busy,
    authorizationBlocked,
    onRetryConfirmation,
    onReviewHistory,
    onVerifyVoid,
    onViewVoidDetails,
  }) {
    if (
      !pendingConfirmation &&
      !pendingVoid
    ) {
      return null;
    }
  
    return (
      <section className="rounded-[22px] border border-amber-200 bg-amber-50 p-5 sm:p-6">
  
        <div className="flex items-start gap-3">
  
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
  
            <AlertTriangle size={24} />
  
          </div>
  
          <div>
  
            <h3 className="text-base font-extrabold text-amber-800">
  
              Financial Operation Requires Verification
  
            </h3>
  
            <p className="mt-2 text-xs leading-6 text-amber-800">
  
              The backend may already have saved the
              previous financial operation. New cash
              settlements are temporarily disabled
              until its result has been verified.
  
            </p>
  
          </div>
  
        </div>
  
        {/* =========================================
            UNCERTAIN CASH CONFIRMATION
            ========================================= */}
  
        {pendingConfirmation && (
  
          <div className="mt-5 rounded-2xl border border-amber-200 bg-white p-4">
  
            <h4 className="text-sm font-extrabold text-[#17265B]">
  
              Unresolved Cash Handover
  
            </h4>
  
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Business Date
  
                </p>
  
                <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                  {pendingConfirmation.businessDate}
  
                </p>
  
              </div>
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Source Type
  
                </p>
  
                <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                  {pendingConfirmation.sourceType}
  
                  {" · "}
  
                  {pendingConfirmation.outletId ??
                    pendingConfirmation.vehicleId ??
                    "—"}
  
                </p>
  
              </div>
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Original Collector
  
                </p>
  
                <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                  User {pendingConfirmation.collectorUserId}
  
                </p>
  
              </div>
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Expected Outstanding
  
                </p>
  
                <p className="mt-1 text-sm font-extrabold text-[#17265B]">
  
                  {formatMoney(
                    pendingConfirmation.expectedOutstandingAmount
                  )}
  
                </p>
  
              </div>
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Physical Cash Received
  
                </p>
  
                <p className="mt-1 text-sm font-extrabold text-emerald-700">
  
                  {formatMoney(
                    pendingConfirmation.receivedAmount
                  )}
  
                </p>
  
              </div>
  
              <div>
  
                <p className="text-[11px] text-[#71809C]">
  
                  Handover Type
  
                </p>
  
                <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                  {pendingConfirmation.finalHandover
                    ? "Final Handover"
                    : "Partial Handover"}
  
                </p>
  
              </div>
  
            </div>
  
            <div className="mt-4 rounded-xl bg-[#F7F9FD] p-3">
  
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                Original Request UUID
  
              </p>
  
              <p className="mt-2 break-all font-mono text-xs font-semibold text-[#17265B]">
  
                {pendingConfirmation.requestKey}
  
              </p>
  
            </div>
  
            {pendingConfirmation.remarks && (
  
              <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-6 text-[#71809C]">
  
                Remarks: {pendingConfirmation.remarks}
  
              </p>
  
            )}
  
            <div className="mt-5 flex flex-wrap gap-2">
  
              <button
                type="button"
                disabled={
                  busy ||
                  authorizationBlocked
                }
                onClick={onRetryConfirmation}
                className={PRIMARY_BUTTON}
              >
  
                <RefreshCw
                  size={16}
                  className={
                    busy ? "animate-spin" : ""
                  }
                />
  
                Retry Original Request
  
              </button>
  
              <button
                type="button"
                disabled={
                  busy ||
                  authorizationBlocked
                }
                onClick={onReviewHistory}
                className={SECONDARY_BUTTON}
              >
  
                <ReceiptText size={16} />
  
                Review Settlement History
  
              </button>
  
            </div>
  
            <p className="mt-3 text-[11px] leading-5 text-amber-800">
  
              Retrying preserves the original request
              UUID, collector, business date and
              monetary amounts. Do not create a new
              request for the same physical cash.
  
            </p>
  
          </div>
  
        )}
  
        {/* =========================================
            UNCERTAIN SETTLEMENT REVERSAL
            ========================================= */}
  
        {pendingVoid && (
  
          <div className="mt-5 rounded-2xl border border-amber-200 bg-white p-4">
  
            <h4 className="text-sm font-extrabold text-[#17265B]">
  
              Unresolved Settlement Reversal
  
            </h4>
  
            <p className="mt-3 text-xs text-[#71809C]">
  
              Settlement ID:{" "}
  
              <strong className="text-[#17265B]">
  
                {pendingVoid.settlementId}
  
              </strong>
  
            </p>
  
            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-[#71809C]">
  
              Reason: {pendingVoid.reason}
  
            </p>
  
            <div className="mt-4 flex flex-wrap gap-2">
  
              <button
                type="button"
                disabled={
                  busy ||
                  authorizationBlocked
                }
                onClick={onVerifyVoid}
                className={PRIMARY_BUTTON}
              >
  
                {busy ? (
  
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />
  
                ) : (
  
                  <ShieldCheck size={16} />
  
                )}
  
                Verify Saved Receipt Status
  
              </button>
  
              <button
                type="button"
                disabled={
                  busy ||
                  authorizationBlocked
                }
                onClick={() =>
                  onViewVoidDetails(
                    pendingVoid.settlementId
                  )
                }
                className={SECONDARY_BUTTON}
              >
  
                <Eye size={16} />
  
                View Receipt
  
              </button>
  
            </div>
  
            <p className="mt-3 text-[11px] leading-5 text-amber-800">
  
              The receipt will be checked using the
              read-only details endpoint. The reversal
              request is not automatically repeated.
  
            </p>
  
          </div>
  
        )}
  
      </section>
    );
  }
  
  // =====================================================
  // MAIN ADMIN CASH SETTLEMENT COMPONENT
  //
  // Supports:
  //
  // 1. Independent settlement overview.
  // 2. Physical cash handover management.
  // 3. Outlet cash receipts.
  // 4. Vehicle cash receipts.
  // 5. Full and partial handovers.
  // 6. Cash shortages.
  // 7. Excess cash.
  // 8. Historical settlement records.
  // 9. Individual receipt details.
  // 10. Audited settlement reversals.
  // 11. Uncertain financial request recovery.
  // 12. Automatic three-second refresh.
  //
  // Optional props:
  //
  // date:
  // Parent-controlled selected business date.
  //
  // onDateChange:
  // Updates the parent's selected date.
  //
  // enabled:
  // Allows the parent to disable dashboard polling
  // while keeping this component mounted.
  //
  // onSettlementChanged:
  // Optional callback for refreshing related
  // Admin Sales Monitoring information.
  //
  // onBack:
  // Optional callback to return to Sales Monitoring.
  //
  // Existing financial and inventory functionality
  // is not modified.
  // =====================================================
  
  export default function AdminCashSettlement({
    date: controlledDate = null,
  
    onDateChange,
  
    enabled = true,
  
    onSettlementChanged,
  
    onBack,
  }) {
  
    // ===================================================
    // MAIN NAVIGATION
    // ===================================================
  
    const [activeTab, setActiveTab] =
      useState("OVERVIEW");
  
    // ===================================================
    // SELECTED BUSINESS DATE
    // ===================================================
  
    const [localDate, setLocalDate] =
      useState(() =>
        getFactoryBusinessDate()
      );
  
    const selectedDate =
      controlledDate ||
      localDate;
  
    // ===================================================
    // SETTLEMENT MODAL STATE
    // ===================================================
  
    const [
      selectedSource,
      setSelectedSource,
    ] = useState(null);
  
    // ===================================================
    // RECEIPT DETAILS MODAL STATE
    // ===================================================
  
    const [
      selectedReceipt,
      setSelectedReceipt,
    ] = useState(null);
  
    // ===================================================
    // PAGE NOTIFICATIONS
    // ===================================================
  
    const [pageError, setPageError] =
      useState("");
  
    const [pageSuccess, setPageSuccess] =
      useState("");
  
    // ===================================================
    // UNCERTAIN OPERATION VERIFICATION STATE
    // ===================================================
  
    const [verifying, setVerifying] =
      useState(false);
  
    const verificationLockRef =
      useRef(false);
  
    // ===================================================
    // INDEPENDENT HISTORY STATE
    //
    // History uses its own selected date range
    // and pagination.
    //
    // It does not change the main dashboard's
    // original selected business date.
    // ===================================================
  
    const [
      historyFromDate,
      setHistoryFromDate,
    ] = useState(
      () => selectedDate
    );
  
    const [
      historyToDate,
      setHistoryToDate,
    ] = useState(
      () => selectedDate
    );
  
    const [
      historyOffset,
      setHistoryOffset,
    ] = useState(0);
  
    const [
      historyData,
      setHistoryData,
    ] = useState(null);
  
    const [
      loadedHistoryKey,
      setLoadedHistoryKey,
    ] = useState(null);
  
    const [
      historyLoading,
      setHistoryLoading,
    ] = useState(false);
  
    const [
      historyRefreshing,
      setHistoryRefreshing,
    ] = useState(false);
  
    const [
      historyError,
      setHistoryError,
    ] = useState("");
  
    const [
      historySourceScope,
      setHistorySourceScope,
    ] = useState(null);
  
    const [
      additionalAuthBlocked,
      setAdditionalAuthBlocked,
    ] = useState(false);
  
    // ===================================================
    // LIFECYCLE REFERENCES
    // ===================================================
  
    const mountedRef =
      useRef(false);
  
    const historyControllerRef =
      useRef(null);
  
    const historyVersionRef =
      useRef(0);
  
    const historyLoaderRef =
      useRef(null);
  
    const historyDataRef =
      useRef(null);
  
    const loadedHistoryKeyRef =
      useRef(null);
  
    // ===================================================
    // EXISTING CASH SETTLEMENT HOOK
    //
    // All financial mutations and dashboard polling
    // are delegated to this hook.
    //
    // No second dashboard polling timer is added.
    // ===================================================
  
    const {
      dashboard,
  
      summary,
  
      sources,
  
      pendingSources,
  
      businessDate,
  
      loading,
  
      refreshing,
  
      error,
  
      errorStatus,
  
      lastUpdated,
  
      hasData,
  
      isStale,
  
      submitting,
  
      voiding,
  
      mutating,
  
      canMutate,
  
      mutationError,
  
      successMessage,
  
      isAuthorizationBlocked,
  
      pendingConfirmation,
  
      pendingVoid,
  
      hasUnresolvedMutation,
  
      refresh,
  
      confirmSettlement,
  
      retryPendingConfirmation,
  
      clearPendingConfirmation,
  
      voidSettlement,
  
      clearPendingVoid,
  
      loadHistory,
  
      loadSettlementDetails,
  
      clearMessages,
  
      pollingEnabled,
  
      refreshInterval,
  
    } = useAdminCashSettlement({
      date: selectedDate,
  
      historyLimit: HISTORY_LIMIT,
  
      historyOffset: 0,
  
      enabled,
  
      polling: true,
  
      refreshInterval: REFRESH_INTERVAL,
    });
  
    // ===================================================
    // EFFECTIVE BUSINESS DATE
    // ===================================================
  
    const effectiveBusinessDate =
      businessDate ||
      selectedDate;
  
    // ===================================================
    // AUTHORIZATION STATE
    // ===================================================
  
    const authorizationBlocked =
      isAuthorizationBlocked ||
      additionalAuthBlocked ||
      errorStatus === 401 ||
      errorStatus === 403;
  
    // ===================================================
    // GLOBAL FINANCIAL OPERATION STATE
    // ===================================================
  
    const busy =
      mutating ||
      verifying;
  
    const allowNewMutation =
      enabled &&
      canMutate &&
      !authorizationBlocked &&
      !verifying &&
      !hasUnresolvedMutation;
  
    const navigationLocked =
      busy ||
      Boolean(selectedSource) ||
      Boolean(selectedReceipt);
  
    // ===================================================
    // HISTORY QUERY IDENTITY
    //
    // Prevent a previous date range or page from
    // being displayed as the newly selected range.
    // ===================================================
  
    const historyQueryKey = useMemo(
      () =>
        JSON.stringify({
          fromDate: historyFromDate,
          toDate: historyToDate,
          limit: HISTORY_LIMIT,
          offset: historyOffset,
        }),
  
      [
        historyFromDate,
        historyToDate,
        historyOffset,
      ]
    );
  
    const visibleHistory =
      !authorizationBlocked &&
      loadedHistoryKey === historyQueryKey
        ? historyData
        : null;
  
    // ===================================================
    // COMPONENT MOUNT AND CLEANUP
    // ===================================================
  
    useEffect(() => {
      mountedRef.current = true;
  
      return () => {
        mountedRef.current = false;
  
        historyVersionRef.current += 1;
  
        historyControllerRef.current?.abort();
  
        historyControllerRef.current = null;
      };
    }, []);
  
    // ===================================================
    // WARN BEFORE LEAVING WITH AN UNCERTAIN MUTATION
    //
    // The existing hook stores pending request UUIDs
    // in React memory.
    //
    // A browser refresh or page exit may discard
    // that local recovery information.
    // ===================================================
  
    useEffect(() => {
      if (
        !mutating &&
        !hasUnresolvedMutation &&
        !verifying
      ) {
        return undefined;
      }
  
      function handleBeforeUnload(event) {
        event.preventDefault();
  
        event.returnValue = "";
      }
  
      window.addEventListener(
        "beforeunload",
        handleBeforeUnload
      );
  
      return () => {
        window.removeEventListener(
          "beforeunload",
          handleBeforeUnload
        );
      };
  
    }, [
      mutating,
      hasUnresolvedMutation,
      verifying,
    ]);
  
    // ===================================================
    // CLOSE MODALS AND REMOVE PROTECTED HISTORY
    // WHEN AUTHORIZATION FAILS
    // ===================================================
  
    useEffect(() => {
      if (!authorizationBlocked) {
        return;
      }
  
      historyVersionRef.current += 1;
  
      historyControllerRef.current?.abort();
  
      historyControllerRef.current = null;
  
      historyDataRef.current = null;
  
      loadedHistoryKeyRef.current = null;
  
      setHistoryData(null);
  
      setLoadedHistoryKey(null);
  
      setHistoryLoading(false);
  
      setHistoryRefreshing(false);
  
      setSelectedSource(null);
  
      setSelectedReceipt(null);
  
    }, [authorizationBlocked]);
  
    // ===================================================
    // CLOSE THE CASH INPUT MODAL IF CONFIRMATION
    // BECOMES UNCERTAIN
    //
    // The existing CashSettlementModal prevents
    // closing itself during uncertain confirmation.
    //
    // Move recovery to the main workspace so the
    // Administrator can access the retry controls.
    // ===================================================
  
    useEffect(() => {
      if (
        pendingConfirmation &&
        !mutating
      ) {
        setSelectedSource(null);
      }
  
    }, [
      pendingConfirmation,
      mutating,
    ]);
  
    // ===================================================
    // CURRENT SELECTED CASH SOURCE
    //
    // Compare the modal's original snapshot with
    // the most recent successfully loaded source.
    //
    // Polling must not silently replace the original
    // expected amount inside the form.
    // ===================================================
  
    const currentSelectedSource = useMemo(() => {
      if (!selectedSource) {
        return null;
      }
  
      const selectedKey =
        getSourceKey(
          selectedSource,
          effectiveBusinessDate
        );
  
      const matchingSources =
        sources.filter(
          (source) =>
            getSourceKey(
              source,
              effectiveBusinessDate
            ) === selectedKey
        );
  
      // Duplicate source groups are not safe to settle.
  
      if (matchingSources.length !== 1) {
        return null;
      }
  
      const normalized =
        normalizeSource(
          matchingSources[0],
          effectiveBusinessDate
        );
  
      return {
        ...normalized,
  
        settlementEligible:
          !getSourceRestriction(
            normalized,
            effectiveBusinessDate
          ),
      };
  
    }, [
      selectedSource,
      sources,
      effectiveBusinessDate,
    ]);
  
    // ===================================================
    // VALIDATE ORIGINAL AND LATEST CASH BALANCES
    // ===================================================
  
    const selectedSourceChanged = useMemo(() => {
      if (!selectedSource) {
        return false;
      }
  
      if (!currentSelectedSource) {
        return true;
      }
  
      const originalOutstanding =
        toCents(
          selectedSource.expectedOutstandingAmount
        );
  
      const latestOutstanding =
        toCents(
          currentSelectedSource.outstandingAmount
        );
  
      return (
        originalOutstanding === null ||
  
        latestOutstanding === null ||
  
        originalOutstanding !== latestOutstanding ||
  
        currentSelectedSource.settlementEligible === false
      );
  
    }, [
      selectedSource,
      currentSelectedSource,
    ]);
  
    // ===================================================
    // CLEAR LOCAL NOTIFICATIONS
    // ===================================================
  
    const clearLocalMessages =
      useCallback(() => {
        setPageError("");
  
        setPageSuccess("");
  
        clearMessages();
  
      }, [clearMessages]);
  
    // ===================================================
    // LOAD HISTORICAL SETTLEMENT RECEIPTS
    //
    // Uses the previously generated hook.
    //
    // Old history requests are cancelled when the
    // selected date range or page changes.
    //
    // This loader does not repeat financial mutations.
    // ===================================================
  
    const refreshHistory = useCallback(
      async (
        {
          initial = false,
        } = {}
      ) => {
        if (
          !mountedRef.current ||
          !enabled ||
          authorizationBlocked
        ) {
          return null;
        }
  
        historyControllerRef.current?.abort();
  
        const requestVersion =
          ++historyVersionRef.current;
  
        const controller =
          new AbortController();
  
        historyControllerRef.current =
          controller;
  
        const hasCurrentHistory =
          historyDataRef.current !== null &&
          loadedHistoryKeyRef.current === historyQueryKey;
  
        setHistoryError("");
  
        if (
          initial ||
          !hasCurrentHistory
        ) {
          setHistoryLoading(true);
  
          setHistoryRefreshing(false);
  
          historyDataRef.current = null;
  
          loadedHistoryKeyRef.current = null;
  
          setHistoryData(null);
  
          setLoadedHistoryKey(null);
  
        } else {
          setHistoryRefreshing(true);
        }
  
        try {
          const range =
            validateHistoryRange(
              historyFromDate,
              historyToDate
            );
  
          const result =
            await loadHistory({
              fromDate:
                range.fromDate,
  
              toDate:
                range.toDate,
  
              limit:
                HISTORY_LIMIT,
  
              offset:
                historyOffset,
  
              signal:
                controller.signal,
            });
  
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            requestVersion !==
              historyVersionRef.current
          ) {
            return null;
          }
  
          const rows =
            getHistoryRows(result);
  
          if (
            !Array.isArray(rows) ||
            rows.some(
              (row) =>
                !row ||
                typeof row !== "object" ||
                Array.isArray(row)
            )
          ) {
            throw new Error(
              "Invalid settlement history response received."
            );
          }
  
          historyDataRef.current =
            result;
  
          loadedHistoryKeyRef.current =
            historyQueryKey;
  
          setHistoryData(result);
  
          setLoadedHistoryKey(
            historyQueryKey
          );
  
          setHistoryError("");
  
          return result;
  
        } catch (requestError) {
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            isAbortError(requestError) ||
            requestVersion !==
              historyVersionRef.current
          ) {
            return null;
          }
  
          setHistoryError(
            errorMessage(
              requestError,
  
              "Unable to retrieve cash settlement history."
            )
          );
  
          // Remove protected records after
          // authorization failure.
  
          if (
            isAuthorizationError(requestError)
          ) {
            setAdditionalAuthBlocked(true);
  
            historyDataRef.current = null;
  
            loadedHistoryKeyRef.current = null;
  
            setHistoryData(null);
  
            setLoadedHistoryKey(null);
          }
  
          return null;
  
        } finally {
          if (
            mountedRef.current &&
            requestVersion ===
              historyVersionRef.current
          ) {
            historyControllerRef.current =
              null;
  
            setHistoryLoading(false);
  
            setHistoryRefreshing(false);
          }
        }
      },
  
      [
        enabled,
  
        authorizationBlocked,
  
        historyFromDate,
  
        historyToDate,
  
        historyOffset,
  
        historyQueryKey,
  
        loadHistory,
      ]
    );
  
    // ===================================================
    // RETAIN LATEST HISTORY LOADER
    // ===================================================
  
    useEffect(() => {
      historyLoaderRef.current =
        refreshHistory;
  
    }, [refreshHistory]);
  
    // ===================================================
    // LOAD HISTORY WHEN ITS TAB IS SELECTED
    //
    // No independent history polling interval.
    //
    // History reloads:
    //
    // - When History is opened.
    // - When the date range changes.
    // - When pagination changes.
    // - After successful financial operations.
    // - When the Administrator manually refreshes.
    // ===================================================
  
    useEffect(() => {
      if (
        !enabled ||
        authorizationBlocked ||
        activeTab !== "HISTORY"
      ) {
        return undefined;
      }
  
      void refreshHistory({
        initial: true,
      });
  
      return () => {
        historyVersionRef.current += 1;
  
        historyControllerRef.current?.abort();
  
        historyControllerRef.current = null;
      };
  
    }, [
      activeTab,
  
      enabled,
  
      authorizationBlocked,
  
      refreshHistory,
    ]);
  
    // ===================================================
    // BUSINESS DATE CHANGE
    // ===================================================
  
    function handleDateChange(value) {
      if (
        navigationLocked ||
        hasUnresolvedMutation
      ) {
        return;
      }
  
      try {
        const validDate =
          validateBusinessDate(value);
  
        if (
          validDate >
          getFactoryBusinessDate()
        ) {
          throw new Error(
            "Business date cannot be in the future."
          );
        }
  
        clearLocalMessages();
  
        if (
          typeof onDateChange === "function"
        ) {
          onDateChange(validDate);
  
        } else {
          setLocalDate(validDate);
        }
  
        setHistoryFromDate(validDate);
  
        setHistoryToDate(validDate);
  
        setHistoryOffset(0);
  
        setHistorySourceScope(null);
  
      } catch (dateError) {
        setPageError(
          errorMessage(
            dateError,
            "Invalid business date."
          )
        );
      }
    }
  
    // ===================================================
    // SELECT TODAY
    // ===================================================
  
    function selectToday() {
      handleDateChange(
        getFactoryBusinessDate()
      );
    }
  
    // ===================================================
    // CHANGE MANAGEMENT TAB
    // ===================================================
  
    function navigateTo(tab) {
      if (
        navigationLocked ||
        !TABS.some(
          (item) => item.id === tab
        )
      ) {
        return;
      }
  
      setPageError("");
  
      setActiveTab(tab);
    }
  
    // ===================================================
    // MANUAL DASHBOARD REFRESH
    // ===================================================
  
    async function handleRefresh() {
      if (busy) {
        return null;
      }
  
      setPageError("");
  
      try {
        const result =
          await refresh();
  
        if (
          result &&
          mountedRef.current
        ) {
          setAdditionalAuthBlocked(false);
  
          if (
            activeTab === "HISTORY" &&
            !authorizationBlocked
          ) {
            await refreshHistory();
          }
        }
  
        return result;
  
      } catch (refreshError) {
        if (mountedRef.current) {
          setPageError(
            errorMessage(
              refreshError,
  
              "Unable to refresh settlement information."
            )
          );
        }
  
        return null;
      }
    }
  
    // ===================================================
    // HISTORY DATE RANGE CHANGE
    // ===================================================
  
    function handleHistoryDateRangeChange(
      fromDate,
      toDate
    ) {
      if (busy) {
        return;
      }
  
      // Retain the user's input even when temporarily
      // incomplete. The history loader validates
      // dates before requesting backend data.
  
      setHistoryFromDate(fromDate);
  
      setHistoryToDate(toDate);
  
      setHistoryOffset(0);
  
      setHistorySourceScope(null);
  
      setHistoryError("");
    }
  
    // ===================================================
    // HISTORY PAGINATION
    // ===================================================
  
    function handleHistoryPageChange(
      nextOffset
    ) {
      if (
        busy ||
        historyLoading ||
        historyRefreshing
      ) {
        return;
      }
  
      if (
        !Number.isSafeInteger(nextOffset) ||
        nextOffset < 0
      ) {
        return;
      }
  
      setHistoryOffset(nextOffset);
    }
  
    // ===================================================
    // OPEN PHYSICAL CASH HANDOVER MODAL
    //
    // Called by CashSettlementTable.jsx.
    //
    // Capture the backend's current outstanding
    // balance as an immutable form snapshot.
    // ===================================================
  
    function handleOpenSettlementModal(source) {
      if (
        !allowNewMutation ||
        selectedReceipt ||
        selectedSource
      ) {
        setPageError(
          "Cash settlement is temporarily unavailable. Refresh or resolve the previous operation first."
        );
  
        return;
      }
  
      const normalized =
        normalizeSource(
          source,
          effectiveBusinessDate
        );
  
      const restriction =
        getSourceRestriction(
          normalized,
          effectiveBusinessDate
        );
  
      if (restriction) {
        setPageError(restriction);
  
        return;
      }
  
      // Verify that the source still exists
      // exactly once in the latest response.
  
      const sourceKey =
        getSourceKey(
          normalized,
          effectiveBusinessDate
        );
  
      const matches =
        sources.filter(
          (item) =>
            getSourceKey(
              item,
              effectiveBusinessDate
            ) === sourceKey
        );
  
      if (matches.length !== 1) {
        setPageError(
          "The selected cash source is no longer uniquely available. Refresh the dashboard."
        );
  
        return;
      }
  
      const latestSource =
        normalizeSource(
          matches[0],
          effectiveBusinessDate
        );
  
      const latestRestriction =
        getSourceRestriction(
          latestSource,
          effectiveBusinessDate
        );
  
      if (latestRestriction) {
        setPageError(latestRestriction);
  
        return;
      }
  
      clearLocalMessages();
  
      setSelectedSource(latestSource);
    }
  
    // ===================================================
    // CLOSE PHYSICAL CASH HANDOVER MODAL
    // ===================================================
  
    function handleCloseSettlementModal() {
      if (busy) {
        return;
      }
  
      setSelectedSource(null);
    }
  
    // ===================================================
    // REFRESH RELATED INFORMATION AFTER MUTATION
    //
    // The hook already refreshes its own dashboard.
    //
    // This function only refreshes:
    //
    // - Independent historical receipt data.
    // - Optional parent Sales Monitoring information.
    //
    // A refresh failure must not be interpreted as
    // failure of an already successful settlement.
    // ===================================================
  
    const notifySettlementChanged =
      useCallback(async (result) => {
        if (!mountedRef.current) {
          return;
        }
  
        // Reload history on the next History visit.
  
        historyVersionRef.current += 1;
  
        historyControllerRef.current?.abort();
  
        historyControllerRef.current = null;
  
        historyDataRef.current = null;
  
        loadedHistoryKeyRef.current = null;
  
        setHistoryData(null);
  
        setLoadedHistoryKey(null);
  
        setHistoryLoading(false);
  
        setHistoryRefreshing(false);
  
        if (activeTab === "HISTORY") {
          try {
            await historyLoaderRef.current?.({
              initial: true,
            });
  
          } catch (historyRefreshError) {
            if (mountedRef.current) {
              setHistoryError(
                errorMessage(
                  historyRefreshError,
  
                  "Settlement saved, but history could not be refreshed."
                )
              );
            }
          }
        }
  
        if (
          typeof onSettlementChanged === "function"
        ) {
          try {
            await onSettlementChanged(result);
  
          } catch (parentRefreshError) {
            if (mountedRef.current) {
              setPageError(
                "The settlement operation completed, but related sales monitoring information could not be refreshed. Refresh manually."
              );
            }
          }
        }
  
      }, [
        activeTab,
        onSettlementChanged,
      ]);
  
    // ===================================================
    // CONFIRM PHYSICAL CASH HANDOVER
    //
    // Called by CashSettlementModal.jsx.
    //
    // Preserve the exact UUID supplied by the modal.
    //
    // Backend is responsible for:
    //
    // - Confirming physical cash.
    // - Creating settlement header records.
    // - Creating settlement allocation items.
    // - Preventing duplicate settlements.
    // - Preventing cash over-allocation.
    // - Recording Administrator identity.
    // ===================================================
  
    async function handleConfirmSettlement(
      payload
    ) {
      if (!allowNewMutation) {
        throw new Error(
          "Cash settlement confirmation is currently unavailable."
        );
      }
  
      if (
        !selectedSource ||
        selectedSourceChanged
      ) {
        throw new Error(
          "The outstanding cash balance has changed. Close this form and review the updated cash source."
        );
      }
  
      const requestSourceKey =
        getSourceKey(
          payload,
          effectiveBusinessDate
        );
  
      const selectedKey =
        getSourceKey(
          selectedSource,
          effectiveBusinessDate
        );
  
      if (
        requestSourceKey !== selectedKey
      ) {
        throw new Error(
          "The settlement request does not match the selected cash source."
        );
      }
  
      const expectedRequestAmount =
        toCents(
          payload.expectedOutstandingAmount
        );
  
      const expectedSourceAmount =
        toCents(
          selectedSource.expectedOutstandingAmount
        );
  
      if (
        expectedRequestAmount === null ||
        expectedSourceAmount === null ||
        expectedRequestAmount !==
          expectedSourceAmount
      ) {
        throw new Error(
          "The original outstanding amount has changed."
        );
      }
  
      setPageError("");
  
      setPageSuccess("");
  
      try {
        const result =
          await confirmSettlement(payload);
  
        if (mountedRef.current) {
          setSelectedSource(null);
  
          setPageSuccess(
            result?.duplicate
              ? "This physical cash handover was already recorded. No duplicate receipt was created."
              : "Physical cash handover recorded successfully."
          );
  
          await notifySettlementChanged(result);
        }
  
        return result;
  
      } catch (confirmationError) {
        if (mountedRef.current) {
          setPageError(
            errorMessage(
              confirmationError,
  
              "Unable to confirm the physical cash handover."
            )
          );
  
          // Close the input modal after an uncertain
          // result, allowing the recovery panel to
          // handle the original request UUID.
  
          if (
            confirmationError?.uncertain
          ) {
            setSelectedSource(null);
          }
        }
  
        throw confirmationError;
      }
    }
  
    // ===================================================
    // RETRY ORIGINAL UNCERTAIN CONFIRMATION
    //
    // Never generate a replacement UUID.
    //
    // The custom hook retains the complete
    // original normalized confirmation request.
    // ===================================================
  
    async function handleRetryConfirmation() {
      if (
        busy ||
        authorizationBlocked ||
        !pendingConfirmation ||
        pendingVoid
      ) {
        return;
      }
  
      clearLocalMessages();
  
      try {
        const result =
          await retryPendingConfirmation();
  
        if (mountedRef.current) {
          setSelectedSource(null);
  
          setPageSuccess(
            result?.duplicate
              ? "The original cash handover has been verified. It was already recorded successfully."
              : "The original cash handover has now been recorded successfully."
          );
  
          await notifySettlementChanged(result);
        }
  
      } catch (retryError) {
        if (mountedRef.current) {
          setPageError(
            errorMessage(
              retryError,
  
              "The original settlement remains unresolved. Review its saved receipt before continuing."
            )
          );
        }
      }
    }
  
    // ===================================================
    // VIEW HISTORY FOR AN INDIVIDUAL SOURCE
    //
    // History is scoped to:
    //
    // - Original business date.
    // - Source type.
    // - Original outlet or vehicle.
    // - Original collector.
    //
    // Source filtering applies to the loaded history
    // page, as implemented by CashSettlementHistory.
    // ===================================================
  
    function handleViewSourceHistory(source) {
      if (
        busy ||
        authorizationBlocked
      ) {
        return;
      }
  
      try {
        const normalized =
          normalizeSource(
            source,
            effectiveBusinessDate
          );
  
        const sourceDate =
          validateBusinessDate(
            normalized.businessDate
          );
  
        setHistoryFromDate(sourceDate);
  
        setHistoryToDate(sourceDate);
  
        setHistoryOffset(0);
  
        setHistorySourceScope(
          normalized
        );
  
        setPageError("");
  
        setActiveTab("HISTORY");
  
      } catch (sourceError) {
        setPageError(
          errorMessage(
            sourceError,
  
            "Unable to open source settlement history."
          )
        );
      }
    }
  
    // ===================================================
    // REVIEW HISTORY FOR AN UNCERTAIN CONFIRMATION
    //
    // Allows the Administrator to locate the
    // original receipt and compare its UUID.
    // ===================================================
  
    function handleReviewPendingHistory() {
      if (
        busy ||
        authorizationBlocked ||
        !pendingConfirmation
      ) {
        return;
      }
  
      setSelectedSource(null);
  
      setHistoryFromDate(
        pendingConfirmation.businessDate
      );
  
      setHistoryToDate(
        pendingConfirmation.businessDate
      );
  
      setHistoryOffset(0);
  
      setHistorySourceScope(
        normalizeSource(
          pendingConfirmation,
          pendingConfirmation.businessDate
        )
      );
  
      setActiveTab("HISTORY");
    }
  
    // ===================================================
    // OPEN INDIVIDUAL SETTLEMENT RECEIPT
    // ===================================================
  
    function handleViewSettlementDetails(
      settlementId
    ) {
      if (
        busy ||
        authorizationBlocked
      ) {
        return;
      }
  
      if (
        !isPositiveId(settlementId)
      ) {
        setPageError(
          "A valid cash settlement ID is required."
        );
  
        return;
      }
  
      setSelectedSource(null);
  
      setSelectedReceipt({
        id:
          String(settlementId),
  
        initialVoidMode:
          false,
      });
    }
  
    // ===================================================
    // OPEN RECEIPT IN VOID MODE
    //
    // The actual receipt is retrieved from the
    // backend before permitting a reversal.
    //
    // No direct reversal is performed by the
    // history table.
    // ===================================================
  
    function handleOpenVoidMode(
      settlementId
    ) {
      if (
        !allowNewMutation ||
        busy
      ) {
        setPageError(
          "Settlement reversal is currently unavailable."
        );
  
        return;
      }
  
      if (
        !isPositiveId(settlementId)
      ) {
        setPageError(
          "Invalid settlement receipt ID."
        );
  
        return;
      }
  
      clearLocalMessages();
  
      setSelectedSource(null);
  
      setSelectedReceipt({
        id:
          String(settlementId),
  
        initialVoidMode:
          true,
      });
    }
  
    // ===================================================
    // CLOSE RECEIPT DETAILS
    // ===================================================
  
    function handleCloseReceiptDetails() {
      if (busy) {
        return;
      }
  
      setSelectedReceipt(null);
    }
  
    // ===================================================
    // AUTHENTICATED RECEIPT DETAILS LOADER
    //
    // Clear protected information if the independent
    // details request receives HTTP 401 or 403.
    // ===================================================
  
    const loadProtectedReceiptDetails =
      useCallback(
        async (
          settlementId,
          options = {}
        ) => {
          if (authorizationBlocked) {
            throw new Error(
              "Administrator authorization is required."
            );
          }
  
          try {
            return await loadSettlementDetails(
              settlementId,
              options
            );
  
          } catch (detailsError) {
            if (
              mountedRef.current &&
              isAuthorizationError(detailsError)
            ) {
              setAdditionalAuthBlocked(true);
            }
  
            throw detailsError;
          }
        },
  
        [
          authorizationBlocked,
          loadSettlementDetails,
        ]
      );
  
    // ===================================================
    // VOID INCORRECT SETTLEMENT
    //
    // Does not delete the original saved receipt.
    //
    // Does not modify customer sales invoices.
    //
    // Does not reverse original customer payments.
    //
    // Does not automatically return physical money.
    //
    // Backend records the reversal reason,
    // Administrator and reversal timestamp.
    // ===================================================
  
    async function handleVoidSettlement(
      settlementId,
      payload
    ) {
      if (!allowNewMutation) {
        throw new Error(
          "Cash settlement reversal is temporarily unavailable."
        );
      }
  
      if (
        !selectedReceipt ||
        String(selectedReceipt.id) !==
          String(settlementId)
      ) {
        throw new Error(
          "The reversal request does not match the selected receipt."
        );
      }
  
      setPageError("");
  
      setPageSuccess("");
  
      try {
        const result =
          await voidSettlement(
            settlementId,
            payload
          );
  
        if (mountedRef.current) {
          setPageSuccess(
            result?.message ||
            "Settlement reversal completed successfully."
          );
  
          await notifySettlementChanged(result);
        }
  
        // Keep the details dialog open so that
        // CashSettlementDetails can retrieve and
        // display the actual VOIDED receipt.
  
        return result;
  
      } catch (voidError) {
        if (mountedRef.current) {
          setPageError(
            errorMessage(
              voidError,
  
              "Unable to verify the settlement reversal."
            )
          );
        }
  
        throw voidError;
      }
    }
  
    // ===================================================
    // VERIFY UNCERTAIN REVERSAL
    //
    // Retrieve the actual saved receipt status.
    //
    // Clear the unresolved operation only if the
    // original receipt is verified as VOIDED.
    //
    // If the receipt is still active, leave the
    // operation unresolved for further review.
    // ===================================================
  
    async function handleVerifyPendingVoid() {
      if (
        busy ||
        authorizationBlocked ||
        !pendingVoid ||
        verificationLockRef.current
      ) {
        return;
      }
  
      verificationLockRef.current =
        true;
  
      setVerifying(true);
  
      setPageError("");
  
      setPageSuccess("");
  
      try {
        const settlementId =
          pendingVoid.settlementId;
  
        const result =
          await loadProtectedReceiptDetails(
            settlementId
          );
  
        const { receipt } =
          extractSettlementDetails(
            result
          );
  
        if (!receipt) {
          throw new Error(
            "Unable to verify the saved settlement receipt."
          );
        }
  
        const actualId =
          receipt.settlementId ??
          receipt.id;
  
        if (
          String(actualId) !==
          String(settlementId)
        ) {
          throw new Error(
            "The backend returned a mismatched settlement receipt."
          );
        }
  
        const status =
          String(
            receipt.status ??
            receipt.settlementStatus ??
            ""
          ).toUpperCase();
  
        if (status !== "VOIDED") {
          throw new Error(
            "The receipt is not currently marked as VOIDED. The earlier reversal remains unresolved. Do not repeat it until its original outcome has been established."
          );
        }
  
        clearPendingVoid({
          verified: true,
        });
  
        if (mountedRef.current) {
          setPageSuccess(
            "The saved receipt has been verified as VOIDED. The previous reversal was successful."
          );
  
          await refresh();
  
          await notifySettlementChanged(
            result
          );
        }
  
      } catch (verificationError) {
        if (mountedRef.current) {
          setPageError(
            errorMessage(
              verificationError,
  
              "Unable to verify the previous reversal."
            )
          );
        }
  
      } finally {
        verificationLockRef.current =
          false;
  
        if (mountedRef.current) {
          setVerifying(false);
        }
      }
    }
  
    // ===================================================
    // VERIFY A SAVED RECEIPT AGAINST AN UNCERTAIN
    // CONFIRMATION REQUEST
    //
    // Called when CashSettlementDetails successfully
    // retrieves a saved receipt from the backend.
    //
    // Only clear an uncertain confirmation when:
    //
    // - Original request UUID matches.
    // - Original business date matches.
    // - Source type matches.
    // - Outlet or vehicle ID matches.
    // - Original collector matches.
    // - Expected amount matches.
    // - Received amount matches.
    // - Final handover flag matches.
    // - Remarks match.
    // - Receipt status is recognized.
    //
    // This prevents manually clearing an unresolved
    // request using an unrelated receipt.
    // ===================================================
  
    const handleReceiptLoaded =
      useCallback(
        (response, receipt) => {
          if (
            !receipt ||
            mutating ||
            verifying ||
            authorizationBlocked
          ) {
            return;
          }
  
          const receiptId =
            receipt.settlementId ??
            receipt.id;
  
          const status =
            String(
              receipt.status ??
              receipt.settlementStatus ??
              ""
            ).toUpperCase();
  
          // ===========================================
          // VERIFY UNCERTAIN CONFIRMATION
          // ===========================================
  
          if (pendingConfirmation) {
            const original =
              pendingConfirmation;
  
            const receiptRequestKey =
              String(
                receipt.requestKey ??
                ""
              ).trim().toLowerCase();
  
            const originalRequestKey =
              String(
                original.requestKey
              ).trim().toLowerCase();
  
            const receiptExpected =
              toCents(
                receipt.expectedAmount ??
                receipt.expectedOutstandingAmount
              );
  
            const originalExpected =
              toCents(
                original.expectedOutstandingAmount
              );
  
            const receiptReceived =
              toCents(
                receipt.receivedAmount
              );
  
            const originalReceived =
              toCents(
                original.receivedAmount
              );
  
            const validStatus =
              [
                "CONFIRMED",
                "SETTLED",
                "PARTIAL",
                "PARTIALLY_SETTLED",
                "SHORTAGE",
                "EXCESS",
                "VOIDED",
              ].includes(status);
  
            const matchingSource =
              getSourceKey(receipt) ===
              getSourceKey(original);
  
            const matchingRemarks =
              String(
                receipt.remarks ?? ""
              ).trim() ===
              String(
                original.remarks ?? ""
              ).trim();
  
            const matchingReceipt =
              Boolean(receiptRequestKey) &&
  
              receiptRequestKey ===
                originalRequestKey &&
  
              matchingSource &&
  
              receiptExpected !== null &&
  
              originalExpected !== null &&
  
              receiptExpected ===
                originalExpected &&
  
              receiptReceived !== null &&
  
              originalReceived !== null &&
  
              receiptReceived ===
                originalReceived &&
  
              receipt.finalHandover ===
                original.finalHandover &&
  
              matchingRemarks &&
  
              validStatus;
  
            if (matchingReceipt) {
              try {
                clearPendingConfirmation({
                  verified: true,
                });
  
                setPageError("");
  
                setPageSuccess(
                  status === "VOIDED"
                    ? "The original settlement request was verified. Its saved receipt has subsequently been voided."
                    : "The original settlement receipt has been verified successfully. No duplicate receipt is required."
                );
  
                void refresh();
  
              } catch (verificationError) {
                setPageError(
                  errorMessage(
                    verificationError,
  
                    "Unable to clear the verified confirmation."
                  )
                );
              }
            }
          }
  
          // ===========================================
          // VERIFY UNCERTAIN REVERSAL
          // ===========================================
  
          if (
            pendingVoid &&
            String(receiptId) ===
              String(pendingVoid.settlementId) &&
            status === "VOIDED"
          ) {
            try {
              clearPendingVoid({
                verified: true,
              });
  
              setPageError("");
  
              setPageSuccess(
                "The original settlement reversal has been verified successfully."
              );
  
              void refresh();
  
            } catch (verificationError) {
              setPageError(
                errorMessage(
                  verificationError,
  
                  "Unable to clear the verified reversal."
                )
              );
            }
          }
        },
  
        [
          pendingConfirmation,
  
          pendingVoid,
  
          mutating,
  
          verifying,
  
          authorizationBlocked,
  
          clearPendingConfirmation,
  
          clearPendingVoid,
  
          refresh,
        ]
      );
  
    // ===================================================
    // OPTIONAL BACK TO SALES MONITORING
    //
    // Prevent the built-in back button from
    // navigating away during an unresolved
    // financial operation.
    // ===================================================
  
    function handleBack() {
      if (
        busy ||
        hasUnresolvedMutation ||
        selectedSource ||
        selectedReceipt
      ) {
        setPageError(
          "Finish or resolve the current cash settlement operation before leaving this section."
        );
  
        return;
      }
  
      if (
        typeof onBack === "function"
      ) {
        onBack();
      }
    }
  
    // ===================================================
    // DISPLAYED FINANCIAL INFORMATION
    //
    // Do not expose protected financial data
    // after authorization fails.
    // ===================================================
  
    const visibleSummary =
      authorizationBlocked
        ? null
        : summary;
  
    const visibleSources =
      authorizationBlocked
        ? []
        : sources;
  
    const combinedError =
      pageError ||
      mutationError ||
      "";
  
    const combinedSuccess =
      pageSuccess ||
      successMessage ||
      "";
  
    // ===================================================
    // RENDER
    // ===================================================
  
    if (!enabled) {
      return null;
    }
  
    return (
      <section className="space-y-6 text-[#17265B]">
  
        {/* ==========================================
            OPTIONAL BACK NAVIGATION
            ========================================== */}
  
        {typeof onBack === "function" && (
  
          <div className="flex items-center justify-between gap-3">
  
            <button
              type="button"
              onClick={handleBack}
              disabled={
                navigationLocked ||
                hasUnresolvedMutation
              }
              className={SECONDARY_BUTTON}
            >
  
              <ArrowRight
                size={16}
                className="rotate-180"
              />
  
              Back to Sales Monitoring
  
            </button>
  
          </div>
  
        )}
  
        {/* ==========================================
            MAIN CASH SETTLEMENT HEADER
            ========================================== */}
  
        <div
          className="overflow-hidden rounded-[24px] p-6 text-white shadow-lg shadow-blue-950/10 sm:p-8"
          style={{
            backgroundColor: THEME.navy,
          }}
        >
  
          <div className="flex flex-wrap items-start justify-between gap-5">
  
            <div className="min-w-0 flex-1">
  
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-blue-100">
  
                <ShieldCheck size={14} />
  
                Administrator Finance
  
              </div>
  
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
  
                Daily Cash Settlement
  
              </h1>
  
              <p className="mt-3 max-w-2xl text-xs leading-6 text-blue-100/80 sm:text-sm">
  
                Monitor physical cash collected from
                retail outlets and delivery vehicles,
                confirm end-of-day cash handovers,
                reconcile outstanding balances and
                maintain complete settlement records.
  
              </p>
  
              <div className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-blue-100">
  
                <CalendarDays size={16} />
  
                {formatBusinessDate(
                  effectiveBusinessDate
                )}
  
              </div>
  
            </div>
  
            <div className="hidden h-24 w-24 shrink-0 items-center justify-center rounded-[24px] bg-white/10 lg:flex">
  
              <HandCoins
                size={48}
                className="text-blue-200"
              />
  
            </div>
  
          </div>
  
          {/* ========================================
              QUICK FINANCIAL TOTALS
              ======================================== */}
  
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
  
            <HeaderMetric
              label="Total Cash Collected"
              amount={
                visibleSummary?.totalCashCollected
              }
            />
  
            <HeaderMetric
              label="Cash Received by Admin"
              amount={
                visibleSummary?.totalCashReceived
              }
            />
  
            <HeaderMetric
              label="Outstanding Cash"
              amount={
                visibleSummary?.totalOutstandingAmount
              }
            />
  
          </div>
  
        </div>
  
        {/* ==========================================
            BUSINESS DATE AND LIVE STATUS CONTROLS
            ========================================== */}
  
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
  
          <div className="flex flex-wrap items-end justify-between gap-4">
  
            <div className="flex flex-wrap items-end gap-3">
  
              <div>
  
                <label
                  htmlFor="admin-cash-settlement-date"
                  className="mb-2 block text-[11px] font-bold text-[#71809C]"
                >
  
                  Settlement Business Date
  
                </label>
  
                <div className="relative">
  
                  <CalendarDays
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#3654FF]"
                  />
  
                  <input
                    id="admin-cash-settlement-date"
                    type="date"
                    value={selectedDate}
                    max={getFactoryBusinessDate()}
                    disabled={
                      navigationLocked ||
                      hasUnresolvedMutation ||
                      (
                        controlledDate !== null &&
                        typeof onDateChange !== "function"
                      )
                    }
                    onChange={(event) =>
                      handleDateChange(
                        event.target.value
                      )
                    }
                    className={`${INPUT_CLASS} pl-10`}
                  />
  
                </div>
  
              </div>
  
              <button
                type="button"
                onClick={selectToday}
                disabled={
                  navigationLocked ||
                  hasUnresolvedMutation ||
                  (
                    controlledDate !== null &&
                    typeof onDateChange !== "function"
                  )
                }
                className={SECONDARY_BUTTON}
              >
  
                <CalendarDays size={15} />
  
                Today
  
              </button>
  
            </div>
  
            <div className="flex flex-wrap items-center gap-3">
  
              <ConnectionIndicator
                loading={loading}
                refreshing={refreshing}
                error={
                  authorizationBlocked
                    ? "Authorization required"
                    : error
                }
                isStale={isStale}
                hasData={
                  hasData &&
                  !authorizationBlocked
                }
                pollingEnabled={
                  pollingEnabled
                }
                refreshInterval={
                  refreshInterval
                }
              />
  
              <button
                type="button"
                disabled={
                  loading ||
                  refreshing ||
                  busy
                }
                onClick={() =>
                  void handleRefresh()
                }
                className={PRIMARY_BUTTON}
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
                  : "Refresh"}
  
              </button>
  
            </div>
  
          </div>
  
          {lastUpdated &&
            !authorizationBlocked && (
  
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5EAF5] pt-3 text-[11px] text-[#71809C]">
  
              <Clock3
                size={14}
                className="text-[#3654FF]"
              />
  
              Last successful update:{" "}
  
              <strong className="text-[#17265B]">
  
                {formatTimestamp(lastUpdated)}
  
              </strong>
  
              <span className="text-[#71809C]">
  
                · Asia/Colombo
  
              </span>
  
            </div>
  
          )}
  
        </div>
  
        {/* ==========================================
            AUTHORIZATION WARNING
            ========================================== */}
  
        {authorizationBlocked && (
  
          <Notification
            type="error"
            title="Administrator Authorization Required"
            message="Your session may have expired or access to cash settlement information has been denied. Log in again or refresh after restoring Administrator access."
          />
  
        )}
  
        {/* ==========================================
            FINANCIAL OPERATION SUCCESS
            ========================================== */}
  
        {combinedSuccess && (
  
          <Notification
            type="success"
            title="Cash Settlement Updated"
            message={combinedSuccess}
            onDismiss={
              busy
                ? undefined
                : clearLocalMessages
            }
          />
  
        )}
  
        {/* ==========================================
            FINANCIAL OPERATION ERROR
            ========================================== */}
  
        {combinedError && (
  
          <Notification
            type="error"
            title="Cash Settlement Notification"
            message={combinedError}
            onDismiss={
              busy ||
              hasUnresolvedMutation
                ? undefined
                : clearLocalMessages
            }
          />
  
        )}
  
        {/* ==========================================
            AUTOMATIC REFRESH ERROR
            ========================================== */}
  
        {error &&
          !authorizationBlocked && (
  
          <Notification
            type={
              hasData
                ? "warning"
                : "error"
            }
            title="Cash Settlement Data Refresh Failed"
            message={
              hasData
                ? `${error} Previously retrieved data may be outdated. New financial operations are disabled until a successful refresh.`
                : error
            }
          />
  
        )}
  
        {/* ==========================================
            UNRESOLVED FINANCIAL REQUEST RECOVERY
            ========================================== */}
  
        <RecoveryPanel
          pendingConfirmation={
            authorizationBlocked
              ? null
              : pendingConfirmation
          }
          pendingVoid={
            authorizationBlocked
              ? null
              : pendingVoid
          }
          busy={busy}
          authorizationBlocked={
            authorizationBlocked
          }
          onRetryConfirmation={
            handleRetryConfirmation
          }
          onReviewHistory={
            handleReviewPendingHistory
          }
          onVerifyVoid={
            handleVerifyPendingVoid
          }
          onViewVoidDetails={
            handleViewSettlementDetails
          }
        />
  
        {/* ==========================================
            FINANCIAL OPERATION IN PROGRESS
            ========================================== */}
  
        {busy && (
  
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs font-semibold text-blue-700"
          >
  
            <Loader2
              size={20}
              className="shrink-0 animate-spin"
            />
  
            {verifying
              ? "Verifying the saved financial receipt..."
              : voiding
                ? "Processing settlement reversal..."
                : "Recording physical cash handover..."}
  
          </div>
  
        )}
  
        {/* ==========================================
            MANAGEMENT TABS
            ========================================== */}
  
        <div className={`${CARD_CLASS} p-2`}>
  
          <nav
            aria-label="Cash settlement navigation"
            className="flex flex-wrap gap-2"
          >
  
            {TABS.map((tab) => {
              const Icon = tab.icon;
  
              const isActive =
                activeTab === tab.id;
  
              return (
                <button
                  key={tab.id}
                  type="button"
                  disabled={
                    navigationLocked
                  }
                  aria-current={
                    isActive
                      ? "page"
                      : undefined
                  }
                  onClick={() =>
                    navigateTo(tab.id)
                  }
                  className={`flex min-w-[150px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    isActive
                      ? "bg-[#3654FF] text-white shadow-sm"
                      : "text-[#71809C] hover:bg-[#EDF1FF] hover:text-[#3654FF]"
                  }`}
                >
  
                  <Icon size={18} />
  
                  {tab.label}
  
                  {tab.id === "HANDOVERS" &&
                    hasData &&
                    !authorizationBlocked &&
                    pendingSources.length > 0 && (
  
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
  
                      {pendingSources.length}
  
                    </span>
  
                  )}
  
                </button>
              );
            })}
  
          </nav>
  
        </div>
  
        {/* ==========================================
            MAIN MANAGEMENT CONTENT
            ========================================== */}
  
        {authorizationBlocked ? (
  
          <div className={`${CARD_CLASS} p-10 text-center`}>
  
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
  
              <ShieldCheck size={32} />
  
            </div>
  
            <h3 className="mt-5 text-lg font-extrabold text-[#17265B]">
  
              Restricted Financial Information
  
            </h3>
  
            <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#71809C]">
  
              Cash settlement information is only
              available to an authenticated and
              authorized Administrator.
  
            </p>
  
            <button
              type="button"
              onClick={() =>
                void handleRefresh()
              }
              disabled={
                loading ||
                refreshing ||
                busy
              }
              className={`${PRIMARY_BUTTON} mt-5`}
            >
  
              <RefreshCw size={16} />
  
              Retry Connection
  
            </button>
  
          </div>
  
        ) : activeTab === "OVERVIEW" ? (
  
          /* ========================================
             SETTLEMENT OVERVIEW
             ======================================== */
  
          <div className="space-y-6">
  
            <CashSettlementSummary
              summary={visibleSummary}
              businessDate={
                effectiveBusinessDate
              }
              loading={loading}
              refreshing={refreshing}
              error={error}
              lastUpdated={lastUpdated}
              isStale={isStale}
              onRefresh={
                busy
                  ? undefined
                  : handleRefresh
              }
            />
  
            {/* QUICK ACCESS TO RECEIVE CASH */}
  
            <div className={`${CARD_CLASS} p-5 sm:p-6`}>
  
              <div className="flex flex-wrap items-center justify-between gap-5">
  
                <div className="flex items-start gap-3">
  
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                    <HandCoins size={25} />
  
                  </div>
  
                  <div>
  
                    <h3 className="text-sm font-extrabold text-[#17265B]">
  
                      Ready to Receive Physical Cash?
  
                    </h3>
  
                    <p className="mt-2 max-w-xl text-xs leading-6 text-[#71809C]">
  
                      View individual outlet and vehicle
                      cash collectors and record the
                      actual money handed over to the
                      Administrator.
  
                    </p>
  
                  </div>
  
                </div>
  
                <button
                  type="button"
                  disabled={
                    busy ||
                    !hasData ||
                    authorizationBlocked
                  }
                  onClick={() =>
                    navigateTo("HANDOVERS")
                  }
                  className={PRIMARY_BUTTON}
                >
  
                  <HandCoins size={16} />
  
                  Open Cash Handovers
  
                  <ArrowRight size={15} />
  
                </button>
  
              </div>
  
            </div>
  
          </div>
  
        ) : activeTab === "HANDOVERS" ? (
  
          /* ========================================
             PHYSICAL CASH HANDOVER MANAGEMENT
             ======================================== */
  
          <CashSettlementTable
            sources={visibleSources}
            businessDate={
              effectiveBusinessDate
            }
            loading={loading}
            refreshing={refreshing}
            submitting={submitting}
            voiding={voiding}
            disabled={
              verifying ||
              authorizationBlocked ||
              !hasData ||
              Boolean(selectedSource) ||
              Boolean(selectedReceipt)
            }
            canMutate={
              allowNewMutation
            }
            hasUnresolvedMutation={
              hasUnresolvedMutation
            }
            isStale={isStale}
            error={error}
            onRefresh={handleRefresh}
            onReceiveCash={
              handleOpenSettlementModal
            }
            onViewHistory={
              handleViewSourceHistory
            }
          />
  
        ) : activeTab === "HISTORY" ? (
  
          /* ========================================
             HISTORICAL SETTLEMENT RECEIPTS
             ======================================== */
  
          <CashSettlementHistory
            history={visibleHistory}
            fromDate={historyFromDate}
            toDate={historyToDate}
            limit={HISTORY_LIMIT}
            offset={historyOffset}
            loading={
              historyLoading ||
              (
                enabled &&
                !visibleHistory &&
                !historyError &&
                loadedHistoryKey !==
                  historyQueryKey
              )
            }
            refreshing={
              historyRefreshing
            }
            error={historyError}
            disabled={
              busy ||
              authorizationBlocked ||
              Boolean(selectedReceipt)
            }
            sourceScope={
              historySourceScope
            }
            onClearSourceScope={() => {
              setHistorySourceScope(null);
  
              setHistoryOffset(0);
            }}
            onDateRangeChange={
              handleHistoryDateRangeChange
            }
            onPageChange={
              handleHistoryPageChange
            }
            onRefresh={() =>
              refreshHistory()
            }
            onViewDetails={
              handleViewSettlementDetails
            }
            onVoid={
              allowNewMutation &&
              !historyError
                ? handleOpenVoidMode
                : undefined
            }
          />
  
        ) : (
  
          /* ========================================
             FALLBACK CONTENT
             ======================================== */
  
          <div className={`${CARD_CLASS} p-8 text-center`}>
  
            <Wallet
              size={34}
              className="mx-auto text-[#3654FF]"
            />
  
            <h3 className="mt-4 text-base font-extrabold text-[#17265B]">
  
              Cash Settlement Workspace
  
            </h3>
  
            <p className="mt-2 text-xs text-[#71809C]">
  
              Select a valid settlement section.
  
            </p>
  
            <button
              type="button"
              onClick={() =>
                setActiveTab("OVERVIEW")
              }
              className={`${PRIMARY_BUTTON} mt-5`}
            >
  
              Return to Overview
  
            </button>
  
          </div>
  
        )}
  
        {/* ==========================================
            FINANCIAL ACCOUNTING INFORMATION
            ========================================== */}
  
        {!authorizationBlocked && (
  
          <div className="rounded-[22px] border border-[#DCE4FF] bg-[#EDF1FF] p-5">
  
            <div className="flex items-start gap-3">
  
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#3654FF]">
  
                <Info size={21} />
  
              </div>
  
              <div>
  
                <h3 className="text-sm font-extrabold text-[#17265B]">
  
                  Cash Settlement and Sales Accounting
  
                </h3>
  
                <div className="mt-3 space-y-2 text-xs leading-6 text-[#52638A]">
  
                  <p>
                    Total Cash Collected represents
                    confirmed customer cash collected
                    by outlet and vehicle cash
                    collectors.
                  </p>
  
                  <p>
                    Cash Received by Admin represents
                    the physical amount handed over,
                    counted and confirmed by the
                    Administrator.
                  </p>
  
                  <p>
                    Outstanding Cash represents
                    customer cash that has not yet
                    been allocated to an active
                    settlement receipt.
                  </p>
  
                  <p>
                    Partial handovers preserve the
                    remaining outstanding balance.
                    Final handovers can record shortages
                    or excess amounts where appropriate.
                  </p>
  
                  <p>
                    Cash settlement does not create
                    additional sales, duplicate
                    customer payments, modify existing
                    invoice balances or deduct product
                    inventory.
                  </p>
  
                  <p>
                    Bank transfers, card payments,
                    cheque payments and unpaid credit
                    balances remain separate from
                    physical cash settlements.
                  </p>
  
                </div>
  
              </div>
  
            </div>
  
          </div>
  
        )}
  
        {/* ==========================================
            PHYSICAL CASH HANDOVER MODAL
  
            The original source snapshot is retained
            while the Administrator enters the actual
            physical cash received.
            ========================================== */}
  
        {selectedSource &&
          !authorizationBlocked && (
  
          <CashSettlementModal
            open={true}
            source={selectedSource}
            currentSource={
              currentSelectedSource
            }
            onClose={
              handleCloseSettlementModal
            }
            onConfirm={
              handleConfirmSettlement
            }
            submitting={submitting}
            disabled={
              !allowNewMutation ||
              selectedSourceChanged ||
              verifying
            }
            error={mutationError}
            pendingConfirmation={
              pendingConfirmation
            }
          />
  
        )}
  
        {/* ==========================================
            CASH SETTLEMENT RECEIPT DETAILS
  
            Supports original collection allocations,
            Administrator information, receipt history
            and audited settlement reversal.
            ========================================== */}
  
        {selectedReceipt &&
          !authorizationBlocked && (
  
          <CashSettlementDetails
            open={true}
            settlementId={
              selectedReceipt.id
            }
            onClose={
              handleCloseReceiptDetails
            }
            loadSettlementDetails={
              loadProtectedReceiptDetails
            }
            onVoid={
              handleVoidSettlement
            }
            voiding={voiding}
            canMutate={
              allowNewMutation
            }
            hasUnresolvedMutation={
              hasUnresolvedMutation
            }
            initialVoidMode={
              selectedReceipt.initialVoidMode
            }
            onReceiptLoaded={
              handleReceiptLoaded
            }
          />
  
        )}
  
        {/* ==========================================
            WORKSPACE FOOTER
            ========================================== */}
  
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] px-1 py-4">
  
          <div className="flex items-center gap-2 text-[11px] font-medium text-[#71809C]">
  
            <ShieldCheck
              size={16}
              className="text-[#3654FF]"
            />
  
            Seventeen Ice Cream Factory
  
            · Administrator Cash Settlement
  
          </div>
  
          <p className="text-[11px] text-[#71809C]">
  
            Currency: LKR · Asia/Colombo
  
          </p>
  
        </footer>
  
      </section>
    );
  }