import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Store,
    Truck,
    Search,
    Filter,
    X,
    Wallet,
    HandCoins,
    RefreshCw,
    Loader2,
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Clock3,
    UserRound,
    ChevronDown,
    ChevronRight,
    ReceiptText,
    Info,
    CalendarDays,
    CircleDollarSign,
    ShieldCheck,
  } from "lucide-react";
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const INPUT_CLASS =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-3.5 py-3 text-xs text-[#17265B] " +
    "outline-none transition focus:border-[#3654FF] " +
    "focus:ring-2 focus:ring-[#3654FF]/10";
  
  const PRIMARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-3.5 py-2.5 " +
    "text-xs font-bold text-white transition " +
    "hover:bg-[#2845E5] disabled:cursor-not-allowed " +
    "disabled:opacity-50";
  
  const SECONDARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-3.5 py-2.5 text-xs font-bold text-[#3654FF] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // =====================================================
  // SUPPORTED CASH SOURCE TYPES
  // =====================================================
  
  const SOURCE_TYPES = [
    {
      value: "ALL",
      label: "All Sources",
    },
    {
      value: "OUTLET",
      label: "Retail Outlets",
    },
    {
      value: "VEHICLE",
      label: "Delivery Vehicles",
    },
  ];
  
  // =====================================================
  // SUPPORTED SETTLEMENT STATUSES
  //
  // These are source-level statuses supplied by
  // the backend, not independent frontend financial
  // calculations.
  // =====================================================
  
  const STATUS_OPTIONS = [
    {
      value: "ALL",
      label: "All Statuses",
    },
    {
      value: "PENDING",
      label: "Pending",
    },
    {
      value: "PARTIALLY_SETTLED",
      label: "Partially Settled",
    },
    {
      value: "SETTLED",
      label: "Settled",
    },
    {
      value: "SHORTAGE",
      label: "Cash Shortage",
    },
    {
      value: "EXCESS",
      label: "Excess Cash",
    },
    {
      value: "RECONCILIATION_REQUIRED",
      label: "Reconciliation Required",
    },
    {
      value: "UNKNOWN",
      label: "Unknown Status",
    },
  ];
  
  // =====================================================
  // MONEY HELPERS
  //
  // Preserve missing financial values as unavailable.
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
  
  function formatCount(value) {
    const number = numericValue(value);
  
    if (
      number === null ||
      number < 0 ||
      !Number.isSafeInteger(number)
    ) {
      return "—";
    }
  
    return number.toLocaleString("en-LK");
  }
  
  // =====================================================
  // TEXT HELPERS
  // =====================================================
  
  function normalizeText(value) {
    return String(value ?? "").trim();
  }
  
  function normalizeUppercase(value) {
    return normalizeText(value).toUpperCase();
  }
  
  // =====================================================
  // DATE HELPERS
  // =====================================================
  
  function formatBusinessDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return "—";
    }
  
    const date = new Date(
      `${value}T00:00:00Z`
    );
  
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      return "—";
    }
  
    return date.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  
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
      hour12: true,
    });
  }
  
  // =====================================================
  // IDENTIFIER VALIDATION
  //
  // IDs are not converted to unsafe JavaScript numbers.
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
  // SOURCE TYPE
  // =====================================================
  
  function getSourceType(source) {
    const type =
      normalizeUppercase(
        source?.sourceType
      );
  
    if (
      type === "OUTLET" ||
      type === "VEHICLE"
    ) {
      return type;
    }
  
    return "UNKNOWN";
  }
  
  // =====================================================
  // SOURCE STATUS
  //
  // Preserve backend status values.
  //
  // Unknown statuses must not automatically become
  // PENDING or SETTLED.
  // =====================================================
  
  function getSourceStatus(source) {
    const status =
      normalizeUppercase(
        source?.status ??
        source?.settlementStatus
      );
  
    const supportedStatuses = [
      "PENDING",
      "PARTIALLY_SETTLED",
      "SETTLED",
      "SHORTAGE",
      "EXCESS",
      "RECONCILIATION_REQUIRED",
    ];
  
    return supportedStatuses.includes(status)
      ? status
      : "UNKNOWN";
  }
  
  // =====================================================
  // SOURCE NAME
  // =====================================================
  
  function getSourceName(source) {
    const name =
      normalizeText(
        source?.sourceName
      );
  
    if (name) {
      return name;
    }
  
    const type =
      getSourceType(source);
  
    if (type === "OUTLET") {
      return isPositiveId(source?.outletId)
        ? `Outlet ${source.outletId}`
        : "Unknown Outlet";
    }
  
    if (type === "VEHICLE") {
      return (
        normalizeText(
          source?.vehicleNumber
        ) ||
        (
          isPositiveId(source?.vehicleId)
            ? `Vehicle ${source.vehicleId}`
            : "Unknown Vehicle"
        )
      );
    }
  
    return "Unknown Cash Source";
  }
  
  // =====================================================
  // COLLECTOR INFORMATION
  //
  // Original recorded collector remains responsible
  // for the source cash.
  //
  // Do not substitute the currently selected vehicle
  // user or currently working outlet manager.
  // =====================================================
  
  function getCollectorName(source) {
    return (
      normalizeText(
        source?.collectorName
      ) ||
      normalizeText(
        source?.collectedByName
      ) ||
      (
        isPositiveId(source?.collectorUserId)
          ? `User ${source.collectorUserId}`
          : "Unknown Collector"
      )
    );
  }
  
  // =====================================================
  // FINANCIAL FIELD ACCESSORS
  //
  // These aliases support the expected settlement
  // source DTO field names.
  //
  // No new totals are independently calculated.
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
  
  function getAllocatedCash(source) {
    return (
      source?.allocatedAmount ??
      source?.totalAllocatedAmount ??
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
  
  function getPendingCash(source) {
    return (
      source?.pendingAmount ??
      source?.totalPendingAmount ??
      null
    );
  }
  
  function getShortageCash(source) {
    return (
      source?.shortageAmount ??
      source?.totalShortageAmount ??
      null
    );
  }
  
  function getExcessCash(source) {
    return (
      source?.excessAmount ??
      source?.totalExcessAmount ??
      null
    );
  }
  
  function getCashTransactionCount(source) {
    return (
      source?.cashTransactionCount ??
      source?.collectionCount ??
      null
    );
  }
  
  // =====================================================
  // UNIQUE SOURCE GROUP KEY
  //
  // Outlet ID and vehicle ID can have identical
  // numeric values.
  //
  // Include the source type, business date and
  // collector identity to keep them separate.
  // =====================================================
  
  function getSourceKey(source, businessDate) {
    return JSON.stringify([
      source?.businessDate ||
        businessDate ||
        null,
  
      getSourceType(source),
  
      source?.outletId == null
        ? null
        : String(source.outletId),
  
      source?.vehicleId == null
        ? null
        : String(source.vehicleId),
  
      source?.collectorUserId == null
        ? null
        : String(source.collectorUserId),
    ]);
  }
  
  // =====================================================
  // SEARCHABLE SOURCE INFORMATION
  // =====================================================
  
  function getSearchText(source) {
    return [
      getSourceName(source),
  
      getCollectorName(source),
  
      getSourceType(source),
  
      getSourceStatus(source),
  
      source?.collectorUserId,
  
      source?.outletId,
  
      source?.vehicleId,
  
      source?.vehicleNumber,
  
      source?.businessDate,
    ]
      .filter(
        (value) =>
          value !== null &&
          value !== undefined
      )
      .join(" ")
      .toLowerCase();
  }
  
  // =====================================================
  // VALIDATE SOURCE BUSINESS DATE
  // =====================================================
  
  function isValidBusinessDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }
  
    const date =
      new Date(`${value}T00:00:00Z`);
  
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }
  
  // =====================================================
  // DETERMINE WHETHER CASH CAN BE RECEIVED
  //
  // This is a frontend safeguard only.
  //
  // The backend must still validate authorization,
  // outstanding amounts and concurrent settlements.
  // =====================================================
  
  function getReceiveRestriction(
    source,
    businessDate
  ) {
    if (!source) {
      return "Invalid cash source.";
    }
  
    if (
      source.canReceiveCash === false ||
      source.canSettle === false
    ) {
      return "This cash source cannot currently receive another settlement.";
    }
  
    const type =
      getSourceType(source);
  
    const status =
      getSourceStatus(source);
  
    const outstanding =
      numericValue(
        getOutstandingCash(source)
      );
  
    const date =
      source.businessDate ||
      businessDate;
  
    if (!isValidBusinessDate(date)) {
      return "A valid business date is required.";
    }
  
    if (
      businessDate &&
      source.businessDate &&
      source.businessDate !== businessDate
    ) {
      return "The source belongs to a different business date.";
    }
  
    if (
      !isPositiveId(
        source.collectorUserId
      )
    ) {
      return "Original cash collector is unavailable.";
    }
  
    if (type === "OUTLET") {
      if (
        !isPositiveId(source.outletId) ||
        source.vehicleId != null
      ) {
        return "Invalid outlet cash source.";
      }
  
    } else if (type === "VEHICLE") {
      if (
        !isPositiveId(source.vehicleId) ||
        source.outletId != null
      ) {
        return "Invalid vehicle cash source.";
      }
  
    } else {
      return "Unknown cash source type.";
    }
  
    if (outstanding === null) {
      return "Outstanding cash amount is unavailable.";
    }
  
    if (outstanding <= 0) {
      return "No positive outstanding cash remains.";
    }
  
    if (
      status === "RECONCILIATION_REQUIRED" ||
      status === "UNKNOWN"
    ) {
      return "Review the settlement information before receiving additional cash.";
    }
  
    if (status === "SETTLED") {
      return "This source is already marked as settled.";
    }
  
    if (
      ![
        "PENDING",
        "PARTIALLY_SETTLED",
        "SHORTAGE",
        "EXCESS",
      ].includes(status)
    ) {
      return "Cash settlement is unavailable.";
    }
  
    return null;
  }
  
  // =====================================================
  // STATUS CONFIGURATION
  // =====================================================
  
  const STATUS_CONFIG = {
    PENDING: {
      label: "Pending",
      icon: Clock3,
      className:
        "border-amber-200 bg-amber-50 text-amber-700",
    },
  
    PARTIALLY_SETTLED: {
      label: "Partially Settled",
      icon: Clock3,
      className:
        "border-blue-200 bg-blue-50 text-blue-700",
    },
  
    SETTLED: {
      label: "Settled",
      icon: CheckCircle2,
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  
    SHORTAGE: {
      label: "Cash Shortage",
      icon: AlertTriangle,
      className:
        "border-rose-200 bg-rose-50 text-rose-700",
    },
  
    EXCESS: {
      label: "Excess Cash",
      icon: CircleDollarSign,
      className:
        "border-teal-200 bg-teal-50 text-teal-700",
    },
  
    RECONCILIATION_REQUIRED: {
      label: "Review Required",
      icon: AlertCircle,
      className:
        "border-orange-200 bg-orange-50 text-orange-700",
    },
  
    UNKNOWN: {
      label: "Unknown",
      icon: AlertCircle,
      className:
        "border-slate-200 bg-slate-100 text-slate-600",
    },
  };
  
  // =====================================================
  // REUSABLE STATUS BADGE
  // =====================================================
  
  function SettlementStatus({
    status,
  }) {
    const configuration =
      STATUS_CONFIG[status] ||
      STATUS_CONFIG.UNKNOWN;
  
    const StatusIcon =
      configuration.icon;
  
    return (
      <span
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[10px] font-bold ${configuration.className}`}
      >
  
        <StatusIcon
          size={12}
          className="shrink-0"
        />
  
        {configuration.label}
  
      </span>
    );
  }
  
  // =====================================================
  // CASH SOURCE ICON
  // =====================================================
  
  function SourceIcon({
    sourceType,
  }) {
    if (sourceType === "OUTLET") {
      return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
          <Store size={20} />
  
        </div>
      );
    }
  
    if (sourceType === "VEHICLE") {
      return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
  
          <Truck size={20} />
  
        </div>
      );
    }
  
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
  
        <Wallet size={20} />
  
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE TABLE SUMMARY COUNTER
  // =====================================================
  
  function SourceCounter({
    label,
    count,
    icon: Icon,
    tone = "blue",
  }) {
    const colours = {
      blue: "bg-[#EDF1FF] text-[#3654FF]",
      green: "bg-emerald-50 text-emerald-600",
      orange: "bg-amber-50 text-amber-600",
      red: "bg-rose-50 text-rose-600",
    };
  
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-[#E5EAF5] bg-white p-4">
  
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            colours[tone] ||
            colours.blue
          }`}
        >
  
          <Icon size={19} />
  
        </div>
  
        <div className="min-w-0">
  
          <p className="text-[11px] font-medium text-[#71809C]">
            {label}
          </p>
  
          <p className="mt-1 text-xl font-extrabold text-[#17265B]">
            {formatCount(count)}
          </p>
  
        </div>
  
      </div>
    );
  }
  
  // =====================================================
  // EXPANDED SOURCE DETAILS
  //
  // Displays original collector, business date,
  // original collections and reconciliation amounts.
  // =====================================================
  
  function ExpandedSourceDetails({
    source,
    businessDate,
  }) {
    const fields = [
      {
        label: "Business Date",
        value: formatBusinessDate(
          source?.businessDate ||
          businessDate
        ),
      },
      {
        label: "Original Collector",
        value: getCollectorName(source),
      },
      {
        label: "Collector User ID",
        value:
          source?.collectorUserId == null
            ? "—"
            : String(source.collectorUserId),
      },
      {
        label: "Source ID",
        value:
          getSourceType(source) === "OUTLET"
            ? String(source?.outletId ?? "—")
            : String(source?.vehicleId ?? "—"),
      },
      {
        label: "Original Cash Transactions",
        value: formatCount(
          getCashTransactionCount(source)
        ),
      },
      {
        label: "Original Customer Cash",
        value: formatMoney(
          getExpectedCash(source)
        ),
      },
      {
        label: "Physical Cash Received",
        value: formatMoney(
          getReceivedCash(source)
        ),
      },
      {
        label: "Allocated Cash",
        value: formatMoney(
          getAllocatedCash(source)
        ),
      },
      {
        label: "Outstanding Cash",
        value: formatMoney(
          getOutstandingCash(source)
        ),
      },
      {
        label: "Pending Handover",
        value: formatMoney(
          getPendingCash(source)
        ),
      },
      {
        label: "Unresolved Shortage",
        value: formatMoney(
          getShortageCash(source)
        ),
      },
      {
        label: "Excess Cash",
        value: formatMoney(
          getExcessCash(source)
        ),
      },
      {
        label: "Settlement Receipts",
        value: formatCount(
          source?.settlementCount
        ),
      },
      {
        label: "Last Handover",
        value: formatTimestamp(
          source?.lastReceivedAt ??
          source?.lastSettlementAt
        ),
      },
    ];
  
    return (
      <div className="rounded-2xl border border-[#E5EAF5] bg-[#F7F9FD] p-4 sm:p-5">
  
        <div className="mb-4 flex items-center gap-2">
  
          <ReceiptText
            size={17}
            className="text-[#3654FF]"
          />
  
          <h4 className="text-sm font-extrabold text-[#17265B]">
            Cash Source Details
          </h4>
  
        </div>
  
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  
          {fields.map((field) => (
  
            <div
              key={field.label}
              className="min-w-0 rounded-xl border border-[#E5EAF5] bg-white p-3"
            >
  
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#71809C]">
  
                {field.label}
  
              </p>
  
              <p className="mt-2 break-words text-xs font-bold text-[#17265B]">
  
                {field.value}
  
              </p>
  
            </div>
  
          ))}
  
        </div>
  
        {source?.remarks && (
  
          <div className="mt-4 rounded-xl border border-[#E5EAF5] bg-white p-4">
  
            <p className="text-xs font-bold text-[#17265B]">
              Settlement Remarks
            </p>
  
            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-[#71809C]">
  
              {String(source.remarks)}
  
            </p>
  
          </div>
  
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // SOURCE ACTION BUTTONS
  //
  // Receiving physical cash is delegated to the
  // parent modal.
  //
  // This component never directly calls POST /confirm.
  // =====================================================
  
  function SourceActions({
    source,
  
    businessDate,
  
    disabled,
  
    canMutate,
  
    hasUnresolvedMutation,
  
    onReceiveCash,
  
    onViewHistory,
  }) {
    const outstanding =
      numericValue(
        getOutstandingCash(source)
      );
  
    const status =
      getSourceStatus(source);
  
    const restriction =
      getReceiveRestriction(
        source,
        businessDate
      );
  
    const receiveDisabled =
      disabled ||
      !canMutate ||
      hasUnresolvedMutation ||
      Boolean(restriction) ||
      typeof onReceiveCash !== "function";
  
    const receiveLabel =
      status === "SHORTAGE"
        ? "Receive Remaining Cash"
        : status === "PARTIALLY_SETTLED"
          ? "Receive Balance"
          : "Receive Cash";
  
    let disabledReason = restriction;
  
    if (hasUnresolvedMutation) {
      disabledReason =
        "Resolve the earlier financial operation first.";
  
    } else if (disabled || !canMutate) {
      disabledReason =
        "Cash settlement actions are temporarily unavailable.";
    }
  
    return (
      <div className="space-y-2">
  
        {outstanding !== null &&
        outstanding > 0 ? (
  
          <button
            type="button"
            disabled={receiveDisabled}
            title={
              receiveDisabled
                ? disabledReason ||
                  "Cash handover is unavailable."
                : "Record physical cash received."
            }
            onClick={() => {
              if (!receiveDisabled) {
                onReceiveCash(source);
              }
            }}
            className={`${PRIMARY_BUTTON} w-full whitespace-nowrap`}
          >
  
            <HandCoins size={15} />
  
            {receiveLabel}
  
          </button>
  
        ) : status === "SETTLED" &&
            outstanding === 0 ? (
  
          <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-[11px] font-semibold text-emerald-700">
  
            <CheckCircle2 size={15} />
  
            Fully Reconciled
  
          </div>
  
        ) : (
  
          <p className="text-[11px] leading-5 text-[#71809C]">
  
            {restriction ||
              "No outstanding cash available."}
  
          </p>
  
        )}
  
        {typeof onViewHistory === "function" && (
  
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onViewHistory(source)
            }
            className={`${SECONDARY_BUTTON} w-full whitespace-nowrap`}
          >
  
            <ReceiptText size={14} />
  
            View History
  
          </button>
  
        )}
  
        {receiveDisabled &&
          outstanding !== null &&
          outstanding > 0 &&
          disabledReason && (
  
            <p className="max-w-[220px] text-[10px] leading-4 text-[#71809C]">
  
              {disabledReason}
  
            </p>
  
          )}
  
      </div>
    );
  }
  
  // =====================================================
  // MOBILE FINANCIAL FIELD
  // =====================================================
  
  function MobileAmount({
    label,
    amount,
    className = "text-[#17265B]",
  }) {
    return (
      <div className="rounded-xl bg-[#F7F9FD] p-3">
  
        <p className="text-[10px] font-medium text-[#71809C]">
  
          {label}
  
        </p>
  
        <p
          className={`mt-2 break-words text-sm font-extrabold ${className}`}
        >
  
          {formatMoney(amount)}
  
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // MOBILE SOURCE CARD
  // =====================================================
  
  function MobileSourceCard({
    source,
  
    businessDate,
  
    expanded,
  
    onToggleExpanded,
  
    disabled,
  
    canMutate,
  
    hasUnresolvedMutation,
  
    onReceiveCash,
  
    onViewHistory,
  }) {
    const status =
      getSourceStatus(source);
  
    const sourceType =
      getSourceType(source);
  
    return (
      <article className="rounded-2xl border border-[#E5EAF5] bg-white p-4">
  
        <div className="flex flex-wrap items-start justify-between gap-3">
  
          <div className="flex min-w-0 items-center gap-3">
  
            <SourceIcon
              sourceType={sourceType}
            />
  
            <div className="min-w-0">
  
              <h3 className="break-words text-sm font-extrabold text-[#17265B]">
  
                {getSourceName(source)}
  
              </h3>
  
              <p className="mt-1 text-[11px] text-[#71809C]">
  
                {sourceType === "OUTLET"
                  ? "Retail Outlet"
                  : sourceType === "VEHICLE"
                    ? "Delivery Vehicle"
                    : "Unknown Source"}
  
              </p>
  
            </div>
  
          </div>
  
          <SettlementStatus
            status={status}
          />
  
        </div>
  
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E5EAF5] p-3">
  
          <UserRound
            size={17}
            className="shrink-0 text-[#3654FF]"
          />
  
          <div>
  
            <p className="text-[10px] text-[#71809C]">
              Cash Collector
            </p>
  
            <p className="mt-1 text-xs font-bold text-[#17265B]">
  
              {getCollectorName(source)}
  
            </p>
  
          </div>
  
        </div>
  
        <div className="mt-4 grid grid-cols-2 gap-2">
  
          <MobileAmount
            label="Cash Collected"
            amount={getExpectedCash(source)}
          />
  
          <MobileAmount
            label="Cash Received"
            amount={getReceivedCash(source)}
            className="text-emerald-700"
          />
  
          <MobileAmount
            label="Outstanding"
            amount={getOutstandingCash(source)}
            className="text-amber-700"
          />
  
          <MobileAmount
            label="Allocated"
            amount={getAllocatedCash(source)}
            className="text-[#3654FF]"
          />
  
          <MobileAmount
            label="Cash Shortage"
            amount={getShortageCash(source)}
            className="text-rose-600"
          />
  
          <MobileAmount
            label="Excess Cash"
            amount={getExcessCash(source)}
            className="text-teal-700"
          />
  
        </div>
  
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#71809C]">
  
          <span className="inline-flex items-center gap-1.5">
  
            <CalendarDays size={13} />
  
            {formatBusinessDate(
              source?.businessDate ||
              businessDate
            )}
  
          </span>
  
          <span>
  
            {formatCount(
              getCashTransactionCount(source)
            )}{" "}
            cash transactions
  
          </span>
  
        </div>
  
        <div className="mt-4">
  
          <SourceActions
            source={source}
            businessDate={businessDate}
            disabled={disabled}
            canMutate={canMutate}
            hasUnresolvedMutation={
              hasUnresolvedMutation
            }
            onReceiveCash={onReceiveCash}
            onViewHistory={onViewHistory}
          />
  
        </div>
  
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#EDF1FF] px-3 py-2.5 text-xs font-bold text-[#3654FF] transition hover:bg-blue-100"
        >
  
          {expanded
            ? "Hide Source Details"
            : "View Source Details"}
  
          <ChevronDown
            size={15}
            className={`transition-transform ${
              expanded
                ? "rotate-180"
                : ""
            }`}
          />
  
        </button>
  
        {expanded && (
  
          <div className="mt-3">
  
            <ExpandedSourceDetails
              source={source}
              businessDate={businessDate}
            />
  
          </div>
  
        )}
  
      </article>
    );
  }
  
  // =====================================================
  // TABLE SORT OPTIONS
  // =====================================================
  
  const SORT_OPTIONS = [
    {
      value: "OUTSTANDING_DESC",
      label: "Highest Outstanding Cash",
    },
    {
      value: "COLLECTED_DESC",
      label: "Highest Cash Collected",
    },
    {
      value: "RECEIVED_DESC",
      label: "Highest Cash Received",
    },
    {
      value: "SOURCE_ASC",
      label: "Source Name A–Z",
    },
    {
      value: "COLLECTOR_ASC",
      label: "Collector Name A–Z",
    },
  ];
  
  // =====================================================
  // NUMERIC DESCENDING COMPARATOR
  //
  // Missing amounts are placed after valid amounts.
  // =====================================================
  
  function compareMoneyDescending(
    first,
    second
  ) {
    const a = numericValue(first);
    const b = numericValue(second);
  
    if (a === null && b === null) {
      return 0;
    }
  
    if (a === null) {
      return 1;
    }
  
    if (b === null) {
      return -1;
    }
  
    return b - a;
  }
  
  // =====================================================
  // MAIN CASH SETTLEMENT TABLE
  //
  // Expected props:
  //
  // sources:
  // Backend source summaries.
  //
  // businessDate:
  // Selected business date.
  //
  // loading:
  // Initial data loading.
  //
  // refreshing:
  // Dashboard refresh status.
  //
  // submitting / voiding:
  // Financial operation state.
  //
  // canMutate:
  // Supplied by useAdminCashSettlement.
  //
  // hasUnresolvedMutation:
  // Prevent new financial operations while an
  // earlier confirmation or reversal is unresolved.
  //
  // onReceiveCash(source):
  // Opens the physical cash handover modal.
  //
  // onViewHistory(source):
  // Optional source settlement history callback.
  //
  // onRefresh():
  // Refreshes the backend dashboard.
  //
  // No financial records are created by this table.
  // =====================================================
  
  export default function CashSettlementTable({
    sources = [],
  
    businessDate = null,
  
    loading = false,
  
    refreshing = false,
  
    submitting = false,
  
    voiding = false,
  
    disabled = false,
  
    canMutate = false,
  
    hasUnresolvedMutation = false,
  
    isStale = false,
  
    error = "",
  
    onRefresh,
  
    onReceiveCash,
  
    onViewHistory,
  }) {
    // ===================================================
    // LOCAL TABLE FILTERS
    // ===================================================
  
    const [search, setSearch] =
      useState("");
  
    const [sourceFilter, setSourceFilter] =
      useState("ALL");
  
    const [statusFilter, setStatusFilter] =
      useState("ALL");
  
    const [sortBy, setSortBy] =
      useState("OUTSTANDING_DESC");
  
    const [expandedKey, setExpandedKey] =
      useState(null);
  
    // ===================================================
    // VALIDATE SOURCE RESPONSE
    // ===================================================
  
    const validSourceResponse =
      Array.isArray(sources) &&
      sources.every(
        (source) =>
          source !== null &&
          typeof source === "object" &&
          !Array.isArray(source)
      );
  
    const allSources = useMemo(() => {
      return validSourceResponse
        ? sources
        : [];
    }, [
      sources,
      validSourceResponse,
    ]);
  
    // ===================================================
    // DETECT DUPLICATE SOURCE GROUPS
    //
    // Do not allow ambiguous cash source groups
    // to create financial settlements.
    // ===================================================
  
    const hasDuplicateSources = useMemo(() => {
      const keys = new Set();
  
      for (const source of allSources) {
        const key =
          getSourceKey(
            source,
            businessDate
          );
  
        if (keys.has(key)) {
          return true;
        }
  
        keys.add(key);
      }
  
      return false;
    }, [
      allSources,
      businessDate,
    ]);
  
    // ===================================================
    // SOURCE STATUS COUNTS
    //
    // Counts only describe the number of displayed
    // source groups, not monetary totals.
    // ===================================================
  
    const sourceCounts = useMemo(() => {
      return {
        total:
          allSources.length,
  
        pending:
          allSources.filter((source) =>
            [
              "PENDING",
              "PARTIALLY_SETTLED",
            ].includes(
              getSourceStatus(source)
            )
          ).length,
  
        settled:
          allSources.filter(
            (source) =>
              getSourceStatus(source) ===
              "SETTLED"
          ).length,
  
        discrepancies:
          allSources.filter((source) =>
            [
              "SHORTAGE",
              "EXCESS",
              "RECONCILIATION_REQUIRED",
              "UNKNOWN",
            ].includes(
              getSourceStatus(source)
            )
          ).length,
      };
    }, [allSources]);
  
    // ===================================================
    // FILTER AND SORT SOURCE GROUPS
    // ===================================================
  
    const filteredSources = useMemo(() => {
      const query =
        search.trim().toLowerCase();
  
      const result =
        allSources.filter((source) => {
          if (
            sourceFilter !== "ALL" &&
            getSourceType(source) !==
              sourceFilter
          ) {
            return false;
          }
  
          if (
            statusFilter !== "ALL" &&
            getSourceStatus(source) !==
              statusFilter
          ) {
            return false;
          }
  
          if (
            query &&
            !getSearchText(source).includes(
              query
            )
          ) {
            return false;
          }
  
          return true;
        });
  
      result.sort((a, b) => {
        let comparison = 0;
  
        switch (sortBy) {
  
          case "COLLECTED_DESC":
  
            comparison =
              compareMoneyDescending(
                getExpectedCash(a),
                getExpectedCash(b)
              );
  
            break;
  
          case "RECEIVED_DESC":
  
            comparison =
              compareMoneyDescending(
                getReceivedCash(a),
                getReceivedCash(b)
              );
  
            break;
  
          case "SOURCE_ASC":
  
            comparison =
              getSourceName(a).localeCompare(
                getSourceName(b),
                "en",
                {
                  numeric: true,
                  sensitivity: "base",
                }
              );
  
            break;
  
          case "COLLECTOR_ASC":
  
            comparison =
              getCollectorName(a).localeCompare(
                getCollectorName(b),
                "en",
                {
                  numeric: true,
                  sensitivity: "base",
                }
              );
  
            break;
  
          case "OUTSTANDING_DESC":
  
          default:
  
            comparison =
              compareMoneyDescending(
                getOutstandingCash(a),
                getOutstandingCash(b)
              );
  
            break;
        }
  
        if (comparison !== 0) {
          return comparison;
        }
  
        return getSourceKey(
          a,
          businessDate
        ).localeCompare(
          getSourceKey(
            b,
            businessDate
          )
        );
      });
  
      return result;
  
    }, [
      allSources,
  
      search,
  
      sourceFilter,
  
      statusFilter,
  
      sortBy,
  
      businessDate,
    ]);
  
    // ===================================================
    // ACTIVE FILTER CHECK
    // ===================================================
  
    const hasFilters =
      Boolean(search.trim()) ||
      sourceFilter !== "ALL" ||
      statusFilter !== "ALL" ||
      sortBy !== "OUTSTANDING_DESC";
  
    // ===================================================
    // FINANCIAL ACTION AVAILABILITY
    // ===================================================
  
    const tableDisabled =
      disabled ||
      loading ||
      submitting ||
      voiding ||
      isStale ||
      Boolean(error) ||
      !validSourceResponse ||
      hasDuplicateSources;
  
    const allowMutation =
      canMutate &&
      !tableDisabled &&
      !hasUnresolvedMutation;
  
    const allowRefresh =
      typeof onRefresh === "function" &&
      !loading &&
      !refreshing &&
      !submitting &&
      !voiding;
  
    // ===================================================
    // RESET FILTERS
    // ===================================================
  
    function resetFilters() {
      setSearch("");
  
      setSourceFilter("ALL");
  
      setStatusFilter("ALL");
  
      setSortBy("OUTSTANDING_DESC");
  
      setExpandedKey(null);
    }
  
    // ===================================================
    // EXPAND OR COLLAPSE SOURCE
    // ===================================================
  
    function toggleExpanded(key) {
      setExpandedKey((current) =>
        current === key
          ? null
          : key
      );
    }
  
    // ===================================================
    // PASS ORIGINAL CASH SOURCE TO PARENT
    //
    // Preserve original IDs, business date and
    // backend-calculated outstanding amount.
    // ===================================================
  
    function handleReceiveCash(source) {
      if (
        !allowMutation ||
        typeof onReceiveCash !== "function"
      ) {
        return;
      }
  
      if (
        getReceiveRestriction(
          source,
          businessDate
        )
      ) {
        return;
      }
  
      onReceiveCash({
        ...source,
  
        businessDate:
          source.businessDate ||
          businessDate,
  
        sourceType:
          getSourceType(source),
  
        outletId:
          source.outletId ?? null,
  
        vehicleId:
          source.vehicleId ?? null,
  
        collectorUserId:
          source.collectorUserId,
  
        collectorName:
          getCollectorName(source),
  
        sourceName:
          getSourceName(source),
  
        expectedOutstandingAmount:
          getOutstandingCash(source),
      });
    }
  
    // ===================================================
    // PASS SOURCE TO OPTIONAL HISTORY VIEW
    // ===================================================
  
    function handleViewHistory(source) {
      if (
        tableDisabled ||
        typeof onViewHistory !== "function"
      ) {
        return;
      }
  
      onViewHistory({
        ...source,
  
        businessDate:
          source.businessDate ||
          businessDate,
  
        sourceName:
          getSourceName(source),
  
        collectorName:
          getCollectorName(source),
      });
    }
  
    // ===================================================
    // RENDER COMPONENT
    // ===================================================
  
    return (
      <section className="space-y-5">
  
        {/* =========================================
            SECTION HEADER
            ========================================= */}
  
        <div className="flex flex-wrap items-start justify-between gap-4">
  
          <div>
  
            <div className="flex items-center gap-3">
  
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                <HandCoins size={23} />
  
              </div>
  
              <div>
  
                <h2 className="text-lg font-extrabold text-[#17265B] sm:text-xl">
  
                  Cash Handover Management
  
                </h2>
  
                <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                  Receive and reconcile physical cash
                  from individual cash collectors.
  
                </p>
  
              </div>
  
            </div>
  
            {businessDate && (
  
              <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#E5EAF5] bg-white px-3 py-2 text-[11px] font-semibold text-[#17265B]">
  
                <CalendarDays
                  size={14}
                  className="text-[#3654FF]"
                />
  
                {formatBusinessDate(businessDate)}
  
              </div>
  
            )}
  
          </div>
  
          {typeof onRefresh === "function" && (
  
            <button
              type="button"
              onClick={() => onRefresh()}
              disabled={!allowRefresh}
              className={SECONDARY_BUTTON}
            >
  
              <RefreshCw
                size={15}
                className={
                  refreshing || loading
                    ? "animate-spin"
                    : ""
                }
              />
  
              {refreshing
                ? "Refreshing..."
                : "Refresh Sources"}
  
            </button>
  
          )}
  
        </div>
  
        {/* =========================================
            SOURCE STATUS COUNTERS
            ========================================= */}
  
        {validSourceResponse &&
          !loading &&
          !error &&
          !isStale && (
  
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
  
            <SourceCounter
              label="Cash Sources"
              count={sourceCounts.total}
              icon={Wallet}
              tone="blue"
            />
  
            <SourceCounter
              label="Pending Sources"
              count={sourceCounts.pending}
              icon={Clock3}
              tone="orange"
            />
  
            <SourceCounter
              label="Settled Sources"
              count={sourceCounts.settled}
              icon={CheckCircle2}
              tone="green"
            />
  
            <SourceCounter
              label="Discrepancies"
              count={
                sourceCounts.discrepancies
              }
              icon={AlertTriangle}
              tone="red"
            />
  
          </div>
  
        )}
  
        {/* =========================================
            FINANCIAL OPERATION STATUS
            ========================================= */}
  
        {(submitting || voiding) && (
  
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs font-semibold text-blue-700"
          >
  
            <Loader2
              size={19}
              className="shrink-0 animate-spin"
            />
  
            {voiding
              ? "Processing settlement reversal..."
              : "Recording physical cash handover..."}
  
          </div>
  
        )}
  
        {/* =========================================
            UNRESOLVED FINANCIAL OPERATION WARNING
            ========================================= */}
  
        {hasUnresolvedMutation && (
  
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
          >
  
            <AlertTriangle
              size={20}
              className="mt-0.5 shrink-0 text-amber-600"
            />
  
            <div>
  
              <p className="text-sm font-bold text-amber-800">
  
                Previous Financial Operation Unresolved
  
              </p>
  
              <p className="mt-1 text-xs leading-6 text-amber-800">
  
                Verify or retry the original financial
                operation before recording another
                cash handover. New confirmations are
                temporarily disabled to prevent
                duplicate settlement records.
  
              </p>
  
            </div>
  
          </div>
  
        )}
  
        {/* =========================================
            STALE DATA WARNING
            ========================================= */}
  
        {isStale && (
  
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-800"
          >
  
            <AlertTriangle
              size={19}
              className="shrink-0"
            />
  
            The displayed cash source information may
            be outdated. Refresh successfully before
            recording another physical cash handover.
  
          </div>
  
        )}
  
        {/* =========================================
            BACKEND ERROR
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
                Cash Source Retrieval Failed
              </p>
  
              <p className="mt-1 text-xs leading-6 text-rose-600">
  
                {error}
  
              </p>
  
            </div>
  
          </div>
  
        )}
  
        {/* =========================================
            INVALID OR DUPLICATE SOURCE RESPONSE
            ========================================= */}
  
        {(!validSourceResponse ||
          hasDuplicateSources) && (
  
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4"
          >
  
            <AlertCircle
              size={20}
              className="shrink-0 text-rose-600"
            />
  
            <div>
  
              <p className="text-sm font-bold text-rose-700">
  
                Invalid Cash Source Information
  
              </p>
  
              <p className="mt-1 text-xs leading-6 text-rose-600">
  
                {hasDuplicateSources
                  ? "Duplicate cash source groups were returned by the backend. Settlement actions are disabled until the source information is corrected."
                  : "The backend returned an invalid cash source response. No financial settlement can be recorded."}
  
              </p>
  
            </div>
  
          </div>
  
        )}
  
        {/* =========================================
            SEARCH AND FILTER CONTROLS
            ========================================= */}
  
        <div className={`${CARD_CLASS} p-4 sm:p-5`}>
  
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
  
            <div className="flex items-center gap-2">
  
              <Filter
                size={16}
                className="text-[#3654FF]"
              />
  
              <h3 className="text-sm font-extrabold text-[#17265B]">
  
                Filter Cash Sources
  
              </h3>
  
            </div>
  
            {hasFilters && (
  
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-bold text-[#3654FF] transition hover:bg-[#EDF1FF]"
              >
  
                <X size={14} />
  
                Clear Filters
  
              </button>
  
            )}
  
          </div>
  
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  
            {/* SEARCH */}
  
            <div>
  
              <label
                htmlFor="cash-settlement-search"
                className="mb-2 block text-[11px] font-bold text-[#71809C]"
              >
  
                Search
  
              </label>
  
              <div className="relative">
  
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#71809C]"
                />
  
                <input
                  id="cash-settlement-search"
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder="Outlet, vehicle or collector"
                  className={`${INPUT_CLASS} pl-10`}
                />
  
              </div>
  
            </div>
  
            {/* SOURCE TYPE */}
  
            <div>
  
              <label
                htmlFor="cash-settlement-source-filter"
                className="mb-2 block text-[11px] font-bold text-[#71809C]"
              >
  
                Source Type
  
              </label>
  
              <select
                id="cash-settlement-source-filter"
                value={sourceFilter}
                onChange={(event) =>
                  setSourceFilter(
                    event.target.value
                  )
                }
                className={INPUT_CLASS}
              >
  
                {SOURCE_TYPES.map((option) => (
  
                  <option
                    key={option.value}
                    value={option.value}
                  >
  
                    {option.label}
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
            {/* SETTLEMENT STATUS */}
  
            <div>
  
              <label
                htmlFor="cash-settlement-status-filter"
                className="mb-2 block text-[11px] font-bold text-[#71809C]"
              >
  
                Settlement Status
  
              </label>
  
              <select
                id="cash-settlement-status-filter"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value
                  )
                }
                className={INPUT_CLASS}
              >
  
                {STATUS_OPTIONS.map((option) => (
  
                  <option
                    key={option.value}
                    value={option.value}
                  >
  
                    {option.label}
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
            {/* SORT ORDER */}
  
            <div>
  
              <label
                htmlFor="cash-settlement-sort"
                className="mb-2 block text-[11px] font-bold text-[#71809C]"
              >
  
                Sort By
  
              </label>
  
              <select
                id="cash-settlement-sort"
                value={sortBy}
                onChange={(event) =>
                  setSortBy(event.target.value)
                }
                className={INPUT_CLASS}
              >
  
                {SORT_OPTIONS.map((option) => (
  
                  <option
                    key={option.value}
                    value={option.value}
                  >
  
                    {option.label}
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
          </div>
  
          <p className="mt-4 text-[11px] text-[#71809C]">
  
            Showing{" "}
  
            <strong className="text-[#17265B]">
              {filteredSources.length}
            </strong>
  
            {" "}of{" "}
  
            <strong className="text-[#17265B]">
              {allSources.length}
            </strong>
  
            {" "}cash source groups.
  
          </p>
  
        </div>
  
        {/* =========================================
            CASH SOURCE TABLE
            ========================================= */}
  
        <div className={CARD_CLASS}>
  
          <div className="border-b border-[#E5EAF5] px-5 py-5">
  
            <h3 className="text-base font-extrabold text-[#17265B]">
  
              Daily Cash Handover Sources
  
            </h3>
  
            <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
              Cash is grouped by business date,
              outlet or delivery vehicle and the
              original cash collector.
  
            </p>
  
          </div>
  
          {loading &&
          allSources.length === 0 ? (
  
            /* =====================================
               INITIAL LOADING
               ===================================== */
  
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 p-6">
  
              <Loader2
                size={30}
                className="animate-spin text-[#3654FF]"
              />
  
              <p className="text-sm font-semibold text-[#71809C]">
  
                Loading cash handover sources...
  
              </p>
  
            </div>
  
          ) : !validSourceResponse ||
              hasDuplicateSources ? (
  
            /* =====================================
               INVALID RESPONSE
               ===================================== */
  
            <div className="p-10 text-center">
  
              <AlertCircle
                size={34}
                className="mx-auto text-rose-500"
              />
  
              <p className="mt-4 text-sm font-bold text-[#17265B]">
  
                Cash source data requires correction.
  
              </p>
  
              <p className="mt-2 text-xs text-[#71809C]">
  
                Refresh after resolving the backend
                data issue.
  
              </p>
  
            </div>
  
          ) : filteredSources.length === 0 ? (
  
            /* =====================================
               EMPTY RESULT
               ===================================== */
  
            <div className="p-10 text-center">
  
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                {hasFilters
                  ? <Search size={28} />
                  : error
                    ? <AlertCircle size={28} />
                    : <Wallet size={28} />}
  
              </div>
  
              <h3 className="mt-5 text-base font-extrabold text-[#17265B]">
  
                {error
                  ? "Cash Sources Unavailable"
                  : hasFilters
                    ? "No Matching Cash Sources"
                    : "No Cash Handover Sources"}
  
              </h3>
  
              <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[#71809C]">
  
                {error
                  ? "A valid cash source response could not be retrieved."
                  : hasFilters
                    ? "Try another search term or remove the selected filters."
                    : "No cash handover source groups were returned for the selected business date."}
  
              </p>
  
              {hasFilters && (
  
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`${SECONDARY_BUTTON} mt-5`}
                >
  
                  <X size={15} />
  
                  Clear Filters
  
                </button>
  
              )}
  
            </div>
  
          ) : (
  
            <>
  
              {/* =================================
                  DESKTOP TABLE
                  ================================= */}
  
              <div className="hidden overflow-x-auto lg:block">
  
                <table className="w-full min-w-[1380px] border-collapse text-left">
  
                  <thead className="bg-[#F7F9FD]">
  
                    <tr className="border-b border-[#E5EAF5] text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                      <th className="px-4 py-4">
                        Source
                      </th>
  
                      <th className="px-4 py-4">
                        Cash Collector
                      </th>
  
                      <th className="px-4 py-4 text-right">
                        Cash Collected
                      </th>
  
                      <th className="px-4 py-4 text-right">
                        Cash Received
                      </th>
  
                      <th className="px-4 py-4 text-right">
                        Outstanding
                      </th>
  
                      <th className="px-4 py-4 text-right">
                        Shortage
                      </th>
  
                      <th className="px-4 py-4 text-right">
                        Excess
                      </th>
  
                      <th className="px-4 py-4 text-center">
                        Status
                      </th>
  
                      <th className="px-4 py-4">
                        Actions
                      </th>
  
                      <th className="px-3 py-4">
  
                        <span className="sr-only">
                          Source Details
                        </span>
  
                      </th>
  
                    </tr>
  
                  </thead>
  
                  {filteredSources.map((source) => {
                    const key =
                      getSourceKey(
                        source,
                        businessDate
                      );
  
                    const sourceType =
                      getSourceType(source);
  
                    const status =
                      getSourceStatus(source);
  
                    const expanded =
                      expandedKey === key;
  
                    const hasOutstanding =
                      (
                        numericValue(
                          getOutstandingCash(source)
                        ) ?? 0
                      ) > 0;
  
                    const hasShortage =
                      (
                        numericValue(
                          getShortageCash(source)
                        ) ?? 0
                      ) > 0;
  
                    const hasExcess =
                      (
                        numericValue(
                          getExcessCash(source)
                        ) ?? 0
                      ) > 0;
  
                    return (
  
                      <tbody
                        key={key}
                        className="border-b border-[#E5EAF5] last:border-b-0"
                      >
  
                        <tr
                          className={`align-top text-xs transition ${
                            expanded
                              ? "bg-[#F7F9FD]"
                              : "hover:bg-[#FAFBFE]"
                          }`}
                        >
  
                          {/* CASH SOURCE */}
  
                          <td className="px-4 py-5">
  
                            <div className="flex min-w-[150px] items-start gap-3">
  
                              <SourceIcon
                                sourceType={
                                  sourceType
                                }
                              />
  
                              <div>
  
                                <p className="font-extrabold text-[#17265B]">
  
                                  {getSourceName(
                                    source
                                  )}
  
                                </p>
  
                                <p className="mt-1 text-[10px] text-[#71809C]">
  
                                  {sourceType === "OUTLET"
                                    ? "Retail Outlet"
                                    : sourceType === "VEHICLE"
                                      ? "Delivery Vehicle"
                                      : "Unknown Source"}
  
                                </p>
  
                                <p className="mt-2 text-[10px] text-[#71809C]">
  
                                  {formatCount(
                                    getCashTransactionCount(
                                      source
                                    )
                                  )}{" "}
                                  cash transactions
  
                                </p>
  
                              </div>
  
                            </div>
  
                          </td>
  
                          {/* ORIGINAL CASH COLLECTOR */}
  
                          <td className="px-4 py-5">
  
                            <div className="min-w-[120px]">
  
                              <p className="font-bold text-[#17265B]">
  
                                {getCollectorName(
                                  source
                                )}
  
                              </p>
  
                              <p className="mt-1 text-[10px] text-[#71809C]">
  
                                User ID:{" "}
  
                                {source.collectorUserId == null
                                  ? "—"
                                  : String(
                                      source.collectorUserId
                                    )}
  
                              </p>
  
                            </div>
  
                          </td>
  
                          {/* CUSTOMER CASH COLLECTED */}
  
                          <td className="whitespace-nowrap px-4 py-5 text-right font-bold text-[#17265B]">
  
                            {formatMoney(
                              getExpectedCash(
                                source
                              )
                            )}
  
                          </td>
  
                          {/* PHYSICAL CASH RECEIVED */}
  
                          <td className="whitespace-nowrap px-4 py-5 text-right font-bold text-emerald-700">
  
                            {formatMoney(
                              getReceivedCash(
                                source
                              )
                            )}
  
                          </td>
  
                          {/* OUTSTANDING CASH */}
  
                          <td className={`whitespace-nowrap px-4 py-5 text-right font-extrabold ${
                            hasOutstanding
                              ? "text-amber-700"
                              : "text-[#17265B]"
                          }`}>
  
                            {formatMoney(
                              getOutstandingCash(
                                source
                              )
                            )}
  
                          </td>
  
                          {/* CASH SHORTAGE */}
  
                          <td className={`whitespace-nowrap px-4 py-5 text-right font-bold ${
                            hasShortage
                              ? "text-rose-600"
                              : "text-[#71809C]"
                          }`}>
  
                            {formatMoney(
                              getShortageCash(
                                source
                              )
                            )}
  
                          </td>
  
                          {/* EXCESS CASH */}
  
                          <td className={`whitespace-nowrap px-4 py-5 text-right font-bold ${
                            hasExcess
                              ? "text-teal-700"
                              : "text-[#71809C]"
                          }`}>
  
                            {formatMoney(
                              getExcessCash(
                                source
                              )
                            )}
  
                          </td>
  
                          {/* SETTLEMENT STATUS */}
  
                          <td className="px-4 py-5 text-center">
  
                            <SettlementStatus
                              status={status}
                            />
  
                          </td>
  
                          {/* CASH HANDOVER ACTIONS */}
  
                          <td className="min-w-[170px] px-4 py-5">
  
                            <SourceActions
                              source={source}
                              businessDate={
                                businessDate
                              }
                              disabled={
                                tableDisabled
                              }
                              canMutate={
                                allowMutation
                              }
                              hasUnresolvedMutation={
                                hasUnresolvedMutation
                              }
                              onReceiveCash={
                                typeof onReceiveCash ===
                                "function"
                                  ? handleReceiveCash
                                  : undefined
                              }
                              onViewHistory={
                                typeof onViewHistory ===
                                "function"
                                  ? handleViewHistory
                                  : undefined
                              }
                            />
  
                          </td>
  
                          {/* EXPAND SOURCE DETAILS */}
  
                          <td className="px-3 py-5">
  
                            <button
                              type="button"
                              aria-expanded={
                                expanded
                              }
                              aria-label={
                                expanded
                                  ? "Hide source details"
                                  : "Show source details"
                              }
                              onClick={() =>
                                toggleExpanded(key)
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5EAF5] bg-white text-[#3654FF] transition hover:bg-[#EDF1FF]"
                            >
  
                              {expanded
                                ? (
                                    <ChevronDown
                                      size={17}
                                    />
                                  )
                                : (
                                    <ChevronRight
                                      size={17}
                                    />
                                  )}
  
                            </button>
  
                          </td>
  
                        </tr>
  
                        {/* =========================
                            EXPANDED SOURCE DETAILS
                            ========================= */}
  
                        {expanded && (
  
                          <tr className="bg-[#FAFBFE]">
  
                            <td
                              colSpan={10}
                              className="px-4 pb-5"
                            >
  
                              <ExpandedSourceDetails
                                source={source}
                                businessDate={
                                  businessDate
                                }
                              />
  
                            </td>
  
                          </tr>
  
                        )}
  
                      </tbody>
  
                    );
                  })}
  
                </table>
  
              </div>
  
              {/* =================================
                  MOBILE AND TABLET CARDS
                  ================================= */}
  
              <div className="space-y-3 p-4 lg:hidden">
  
                {filteredSources.map((source) => {
                  const key =
                    getSourceKey(
                      source,
                      businessDate
                    );
  
                  return (
  
                    <MobileSourceCard
                      key={key}
                      source={source}
                      businessDate={
                        businessDate
                      }
                      expanded={
                        expandedKey === key
                      }
                      onToggleExpanded={() =>
                        toggleExpanded(key)
                      }
                      disabled={
                        tableDisabled
                      }
                      canMutate={
                        allowMutation
                      }
                      hasUnresolvedMutation={
                        hasUnresolvedMutation
                      }
                      onReceiveCash={
                        typeof onReceiveCash ===
                        "function"
                          ? handleReceiveCash
                          : undefined
                      }
                      onViewHistory={
                        typeof onViewHistory ===
                        "function"
                          ? handleViewHistory
                          : undefined
                      }
                    />
  
                  );
                })}
  
              </div>
  
              {/* =================================
                  TABLE FOOTER
                  ================================= */}
  
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] px-5 py-4">
  
                <p className="text-[11px] text-[#71809C]">
  
                  {filteredSources.length} cash
                  source group
                  {filteredSources.length === 1
                    ? ""
                    : "s"}{" "}
                  displayed.
  
                </p>
  
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#71809C]">
  
                  <ShieldCheck
                    size={15}
                    className="text-[#3654FF]"
                  />
  
                  Administrator-authorized settlements
  
                </span>
  
              </div>
  
            </>
  
          )}
  
        </div>
  
        {/* =========================================
            IMPORTANT HANDOVER INSTRUCTIONS
            ========================================= */}
  
        <div className="rounded-2xl border border-[#DCE4FF] bg-[#EDF1FF] p-4 sm:p-5">
  
          <div className="flex items-start gap-3">
  
            <Info
              size={21}
              className="mt-0.5 shrink-0 text-[#3654FF]"
            />
  
            <div>
  
              <h3 className="text-sm font-extrabold text-[#17265B]">
  
                Physical Cash Handover Instructions
  
              </h3>
  
              <div className="mt-2 space-y-1 text-xs leading-6 text-[#52638A]">
  
                <p>
                  Confirm cash only after physically
                  receiving and counting the amount
                  handed over by the original cash
                  collector.
                </p>
  
                <p>
                  Partial handovers can be recorded
                  without incorrectly marking the
                  entire source as settled.
                </p>
  
                <p>
                  Record the actual received amount
                  and provide appropriate remarks
                  when a final handover contains
                  shortages or excess cash.
                </p>
  
                <p>
                  A cash settlement does not create
                  another customer payment or sales
                  transaction. Existing customer
                  payment records remain unchanged.
                </p>
  
              </div>
  
            </div>
  
          </div>
  
        </div>
  
      </section>
    );
  }