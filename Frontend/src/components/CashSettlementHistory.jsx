import {
    useMemo,
    useState,
  } from "react";
  
  import {
    ReceiptText,
    Search,
    Filter,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Loader2,
    AlertCircle,
    AlertTriangle,
    Eye,
    Store,
    Truck,
    X,
  } from "lucide-react";
  
  import {
    normalizeMoneyAmount,
    getFactoryBusinessDate,
  } from "../services/adminCashSettlementApi";
  
  // =====================================================
  // STYLES
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] bg-white " +
    "shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const INPUT_CLASS =
    "w-full rounded-xl border border-[#E5EAF5] bg-white " +
    "px-3.5 py-3 text-xs text-[#17265B] outline-none " +
    "focus:border-[#3654FF] focus:ring-2 focus:ring-[#3654FF]/10";
  
  const BUTTON_CLASS =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-3.5 py-2.5 text-xs font-bold text-[#3654FF] " +
    "transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed " +
    "disabled:opacity-50";
  
  // =====================================================
  // HELPERS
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
  
  function formatDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return "—";
    }
  
    const date = new Date(`${value}T00:00:00Z`);
  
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
  
  function getSettlementId(receipt) {
    return receipt?.settlementId ?? receipt?.id ?? null;
  }
  
  function isValidId(value) {
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return false;
    }
  
    return (
      /^[1-9]\d{0,18}$/.test(String(value ?? "")) &&
      BigInt(value) <= 9223372036854775807n
    );
  }
  
  function getSourceType(receipt) {
    return String(
      receipt?.sourceType ?? ""
    ).toUpperCase();
  }
  
  function getSourceName(receipt) {
    return (
      receipt?.sourceName ||
      receipt?.outletName ||
      receipt?.vehicleNumber ||
      (
        getSourceType(receipt) === "OUTLET"
          ? `Outlet ${receipt?.outletId ?? "—"}`
          : getSourceType(receipt) === "VEHICLE"
            ? `Vehicle ${receipt?.vehicleId ?? "—"}`
            : "Unknown source"
      )
    );
  }
  
  function getCollectorName(receipt) {
    return (
      receipt?.collectorName ||
      receipt?.collectorFullName ||
      receipt?.collectedByName ||
      (
        receipt?.collectorUserId != null
          ? `User ${receipt.collectorUserId}`
          : "Unknown collector"
      )
    );
  }
  
  function getStatus(receipt) {
    return String(
      receipt?.status ??
      receipt?.settlementStatus ??
      "UNKNOWN"
    ).toUpperCase();
  }
  
  // =====================================================
  // HISTORY RESPONSE ACCESSORS
  //
  // Supports common paginated DTO list field names.
  //
  // Missing or malformed responses are not interpreted
  // as successful empty history.
  // =====================================================
  
  export function getHistoryRows(history) {
    if (Array.isArray(history)) {
      return history;
    }
  
    if (!history || typeof history !== "object") {
      return null;
    }
  
    const candidates = [
      history.settlements,
      history.records,
      history.receipts,
      history.rows,
      history.items,
      history.content,
      history.results,
    ];
  
    return (
      candidates.find(Array.isArray) ?? null
    );
  }
  
  function normalizeCount(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }
  
    const count = Number(value);
  
    return (
      Number.isSafeInteger(count) &&
      count >= 0
    )
      ? count
      : null;
  }
  
  function getHistoryTotal(history) {
    return normalizeCount(
      history?.totalCount ??
      history?.totalRecords ??
      history?.totalElements ??
      history?.totalSettlements ??
      history?.total
    );
  }
  
  // =====================================================
  // STATUS STYLES
  // =====================================================
  
  const STATUS_CONFIG = {
    SETTLED: {
      label: "Settled",
      style: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  
    CONFIRMED: {
      label: "Confirmed",
      style: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  
    PARTIALLY_SETTLED: {
      label: "Partially Settled",
      style: "border-blue-200 bg-blue-50 text-blue-700",
    },
  
    PARTIAL: {
      label: "Partial",
      style: "border-blue-200 bg-blue-50 text-blue-700",
    },
  
    SHORTAGE: {
      label: "Shortage",
      style: "border-rose-200 bg-rose-50 text-rose-700",
    },
  
    EXCESS: {
      label: "Excess",
      style: "border-amber-200 bg-amber-50 text-amber-800",
    },
  
    VOIDED: {
      label: "Voided",
      style: "border-slate-200 bg-slate-100 text-slate-600",
    },
  
    PENDING: {
      label: "Pending",
      style: "border-amber-200 bg-amber-50 text-amber-700",
    },
  
    RECONCILIATION_REQUIRED: {
      label: "Review Required",
      style: "border-orange-200 bg-orange-50 text-orange-700",
    },
  };
  
  export function ReceiptStatus({ status }) {
    const config = STATUS_CONFIG[status] || {
      label: status || "Unknown",
      style: "border-slate-200 bg-slate-100 text-slate-600",
    };
  
    return (
      <span
        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[10px] font-bold ${config.style}`}
      >
        {config.label}
      </span>
    );
  }
  
  // =====================================================
  // MAIN HISTORY COMPONENT
  //
  // The parent loads history from the backend.
  //
  // Date range and pagination are server-side.
  //
  // Search, source type and status filters apply only
  // to the current loaded page.
  // =====================================================
  
  export default function CashSettlementHistory({
    history = null,
  
    fromDate = "",
  
    toDate = "",
  
    limit = 25,
  
    offset = 0,
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  
    disabled = false,
  
    sourceScope = null,
  
    onClearSourceScope,
  
    onDateRangeChange,
  
    onPageChange,
  
    onRefresh,
  
    onViewDetails,
  
    onVoid,
  }) {
    const [search, setSearch] = useState("");
  
    const [sourceFilter, setSourceFilter] =
      useState("ALL");
  
    const [statusFilter, setStatusFilter] =
      useState("ALL");
  
    const rows = useMemo(
      () => getHistoryRows(history),
      [history]
    );
  
    const validResponse =
      Array.isArray(rows) &&
      rows.every(
        (row) =>
          row &&
          typeof row === "object" &&
          !Array.isArray(row)
      );
  
    const allRows = useMemo(
      () => validResponse ? rows : [],
      [validResponse, rows]
    );
  
    const totalCount = getHistoryTotal(history);
  
    const pageSize =
      normalizeCount(history?.limit) ||
      normalizeCount(limit) ||
      25;
  
    const currentOffset =
      normalizeCount(history?.offset) ??
      normalizeCount(offset) ??
      0;
  
    const currentPage =
      Math.floor(currentOffset / pageSize) + 1;
  
    const totalPages =
      totalCount === null
        ? null
        : Math.max(1, Math.ceil(totalCount / pageSize));
  
    const hasNext =
      typeof history?.hasNext === "boolean"
        ? history.hasNext
        : totalCount !== null
          ? currentOffset + pageSize < totalCount
          : allRows.length === pageSize;
  
    const hasPrevious = currentOffset > 0;
  
    const busy = loading || refreshing;
  
    const filteredRows = useMemo(() => {
      const query = search.trim().toLowerCase();
  
      return allRows.filter((receipt) => {
        const type = getSourceType(receipt);
  
        if (
          sourceFilter !== "ALL" &&
          type !== sourceFilter
        ) {
          return false;
        }
  
        if (
          statusFilter !== "ALL" &&
          getStatus(receipt) !== statusFilter
        ) {
          return false;
        }
  
        // Source history scope applies to the loaded page.
        if (sourceScope) {
          const scopeType = getSourceType(sourceScope);
  
          const sourceId =
            type === "OUTLET"
              ? receipt.outletId
              : receipt.vehicleId;
  
          const scopeId =
            scopeType === "OUTLET"
              ? sourceScope.outletId
              : sourceScope.vehicleId;
  
          if (
            type !== scopeType ||
            String(sourceId ?? "") !== String(scopeId ?? "") ||
            String(receipt.collectorUserId ?? "") !==
              String(sourceScope.collectorUserId ?? "") ||
            (
              sourceScope.businessDate &&
              receipt.businessDate !== sourceScope.businessDate
            )
          ) {
            return false;
          }
        }
  
        if (!query) {
          return true;
        }
  
        const searchable = [
          receipt.settlementNumber,
          getSettlementId(receipt),
          getSourceName(receipt),
          getCollectorName(receipt),
          receipt.collectorUserId,
          receipt.receivedByName,
          receipt.businessDate,
          getStatus(receipt),
          receipt.requestKey,
        ]
          .filter((value) => value != null)
          .join(" ")
          .toLowerCase();
  
        return searchable.includes(query);
      });
    }, [
      allRows,
      search,
      sourceFilter,
      statusFilter,
      sourceScope,
    ]);
  
    const hasFilters =
      Boolean(search.trim()) ||
      sourceFilter !== "ALL" ||
      statusFilter !== "ALL";
  
    function clearFilters() {
      setSearch("");
      setSourceFilter("ALL");
      setStatusFilter("ALL");
    }
  
    function changePage(nextOffset) {
      if (
        busy ||
        nextOffset < 0 ||
        typeof onPageChange !== "function"
      ) {
        return;
      }
  
      onPageChange(nextOffset);
    }
  
    function openDetails(receipt) {
      const id = getSettlementId(receipt);
  
      if (
        !disabled &&
        isValidId(id) &&
        typeof onViewDetails === "function"
      ) {
        onViewDetails(id, receipt);
      }
    }
  
    return (
      <section className="space-y-5">
  
        {/* HEADER */}
  
        <div className="flex flex-wrap items-start justify-between gap-4">
  
          <div className="flex items-start gap-3">
  
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
              <ReceiptText size={23} />
  
            </div>
  
            <div>
  
              <h2 className="text-xl font-extrabold text-[#17265B]">
  
                Cash Settlement History
  
              </h2>
  
              <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                View physical cash handover receipts,
                discrepancies and audited reversals.
  
              </p>
  
            </div>
  
          </div>
  
          {typeof onRefresh === "function" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRefresh()}
              className={BUTTON_CLASS}
            >
  
              <RefreshCw
                size={16}
                className={busy ? "animate-spin" : ""}
              />
  
              Refresh History
  
            </button>
          )}
  
        </div>
  
        {/* FILTERS */}
  
        <div className={`${CARD_CLASS} p-5`}>
  
          <div className="mb-4 flex items-center gap-2">
  
            <Filter
              size={17}
              className="text-[#3654FF]"
            />
  
            <h3 className="text-sm font-extrabold text-[#17265B]">
  
              History Filters
  
            </h3>
  
          </div>
  
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
  
            <label>
  
              <span className="mb-2 block text-[11px] font-bold text-[#71809C]">
  
                From Business Date
  
              </span>
  
              <input
                type="date"
                value={fromDate}
                max={toDate || getFactoryBusinessDate()}
                disabled={disabled}
                onChange={(event) =>
                  onDateRangeChange?.(
                    event.target.value,
                    toDate
                  )
                }
                className={INPUT_CLASS}
              />
  
            </label>
  
            <label>
  
              <span className="mb-2 block text-[11px] font-bold text-[#71809C]">
  
                To Business Date
  
              </span>
  
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                max={getFactoryBusinessDate()}
                disabled={disabled}
                onChange={(event) =>
                  onDateRangeChange?.(
                    fromDate,
                    event.target.value
                  )
                }
                className={INPUT_CLASS}
              />
  
            </label>
  
            <label>
  
              <span className="mb-2 block text-[11px] font-bold text-[#71809C]">
  
                Search Current Page
  
              </span>
  
              <div className="relative">
  
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#71809C]"
                />
  
                <input
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder="Receipt or collector"
                  className={`${INPUT_CLASS} pl-10`}
                />
  
              </div>
  
            </label>
  
            <label>
  
              <span className="mb-2 block text-[11px] font-bold text-[#71809C]">
  
                Source Type
  
              </span>
  
              <select
                value={sourceFilter}
                onChange={(event) =>
                  setSourceFilter(event.target.value)
                }
                className={INPUT_CLASS}
              >
  
                <option value="ALL">All Sources</option>
  
                <option value="OUTLET">Retail Outlets</option>
  
                <option value="VEHICLE">Delivery Vehicles</option>
  
              </select>
  
            </label>
  
            <label>
  
              <span className="mb-2 block text-[11px] font-bold text-[#71809C]">
  
                Receipt Status
  
              </span>
  
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value)
                }
                className={INPUT_CLASS}
              >
  
                <option value="ALL">All Statuses</option>
  
                {Object.entries(STATUS_CONFIG).map(
                  ([value, config]) => (
                    <option
                      key={value}
                      value={value}
                    >
                      {config.label}
                    </option>
                  )
                )}
  
              </select>
  
            </label>
  
          </div>
  
          {sourceScope && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EDF1FF] p-3">
  
              <div>
  
                <p className="text-xs font-bold text-[#17265B]">
  
                  Source: {getSourceName(sourceScope)}
  
                </p>
  
                <p className="mt-1 text-[11px] text-[#71809C]">
  
                  Collector: {getCollectorName(sourceScope)}
  
                </p>
  
              </div>
  
              <button
                type="button"
                onClick={onClearSourceScope}
                className={BUTTON_CLASS}
              >
  
                <X size={14} />
  
                Clear Source
  
              </button>
  
            </div>
          )}
  
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
  
            <p className="text-[11px] leading-5 text-[#71809C]">
  
              {filteredRows.length} matching receipt(s)
              on the current page. Local filters do
              not search other pages.
  
            </p>
  
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className={BUTTON_CLASS}
              >
  
                <X size={14} />
  
                Clear Filters
  
              </button>
            )}
  
          </div>
  
        </div>
  
        {/* ERROR */}
  
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs leading-6 text-rose-700"
          >
  
            <AlertCircle
              size={19}
              className="mt-0.5 shrink-0"
            />
  
            {error}
  
          </div>
        )}
  
        {/* HISTORY TABLE */}
  
        <div className={CARD_CLASS}>
  
          {loading && !validResponse ? (
  
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 p-6">
  
              <Loader2
                size={30}
                className="animate-spin text-[#3654FF]"
              />
  
              <p className="text-sm font-semibold text-[#71809C]">
  
                Loading settlement history...
  
              </p>
  
            </div>
  
          ) : !validResponse ? (
  
            <div className="p-10 text-center">
  
              <AlertCircle
                size={32}
                className="mx-auto text-[#71809C]"
              />
  
              <p className="mt-4 text-sm font-bold text-[#17265B]">
  
                Settlement history unavailable
  
              </p>
  
              <p className="mt-2 text-xs text-[#71809C]">
  
                No valid history response has been retrieved.
  
              </p>
  
            </div>
  
          ) : filteredRows.length === 0 ? (
  
            <div className="p-10 text-center">
  
              <ReceiptText
                size={36}
                className="mx-auto text-[#3654FF]"
              />
  
              <p className="mt-4 text-sm font-bold text-[#17265B]">
  
                No matching settlement receipts
  
              </p>
  
              <p className="mt-2 text-xs text-[#71809C]">
  
                {hasFilters || sourceScope
                  ? "Try clearing the filters or viewing another page."
                  : "No receipts were returned for this period."}
  
              </p>
  
            </div>
  
          ) : (
  
            <div className="overflow-x-auto">
  
              <table className="w-full min-w-[1250px] border-collapse text-left">
  
                <thead className="bg-[#F7F9FD]">
  
                  <tr className="border-b border-[#E5EAF5] text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                    <th className="px-4 py-4">Receipt</th>
  
                    <th className="px-4 py-4">Source / Collector</th>
  
                    <th className="px-4 py-4">Business Date</th>
  
                    <th className="px-4 py-4 text-right">Expected</th>
  
                    <th className="px-4 py-4 text-right">Received</th>
  
                    <th className="px-4 py-4 text-right">Allocated</th>
  
                    <th className="px-4 py-4 text-right">Shortage</th>
  
                    <th className="px-4 py-4 text-right">Excess</th>
  
                    <th className="px-4 py-4">Received At</th>
  
                    <th className="px-4 py-4">Status</th>
  
                    <th className="px-4 py-4">Actions</th>
  
                  </tr>
  
                </thead>
  
                <tbody>
  
                  {filteredRows.map((receipt, index) => {
                    const id = getSettlementId(receipt);
  
                    const status = getStatus(receipt);
  
                    const type = getSourceType(receipt);
  
                    const Icon =
                      type === "OUTLET"
                        ? Store
                        : type === "VEHICLE"
                          ? Truck
                          : ReceiptText;
  
                    const isVoided = status === "VOIDED";
  
                    const validId = isValidId(id);
  
                    return (
                      <tr
                        key={`${id ?? "unknown"}-${index}`}
                        className={`border-b border-[#E5EAF5] align-top text-xs last:border-b-0 ${
                          isVoided
                            ? "bg-slate-50"
                            : "hover:bg-[#FAFBFE]"
                        }`}
                      >
  
                        <td className="px-4 py-5">
  
                          <p className="font-extrabold text-[#17265B]">
  
                            {receipt.settlementNumber || "—"}
  
                          </p>
  
                          <p className="mt-1 text-[10px] text-[#71809C]">
  
                            ID: {id ?? "—"}
  
                          </p>
  
                        </td>
  
                        <td className="px-4 py-5">
  
                          <div className="flex min-w-[140px] items-start gap-2">
  
                            <Icon
                              size={18}
                              className="shrink-0 text-[#3654FF]"
                            />
  
                            <div>
  
                              <p className="font-bold text-[#17265B]">
  
                                {getSourceName(receipt)}
  
                              </p>
  
                              <p className="mt-1 text-[11px] text-[#71809C]">
  
                                {getCollectorName(receipt)}
  
                              </p>
  
                            </div>
  
                          </div>
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-[#17265B]">
  
                          {formatDate(receipt.businessDate)}
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-right font-bold text-[#17265B]">
  
                          {formatMoney(receipt.expectedAmount)}
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-right font-bold text-emerald-700">
  
                          {formatMoney(receipt.receivedAmount)}
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-right font-bold text-[#3654FF]">
  
                          {formatMoney(receipt.allocatedAmount)}
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-right font-semibold text-rose-600">
  
                          {formatMoney(receipt.shortageAmount)}
  
                        </td>
  
                        <td className="whitespace-nowrap px-4 py-5 text-right font-semibold text-amber-700">
  
                          {formatMoney(receipt.excessAmount)}
  
                        </td>
  
                        <td className="min-w-[125px] px-4 py-5 text-[#71809C]">
  
                          {formatTimestamp(receipt.receivedAt)}
  
                        </td>
  
                        <td className="px-4 py-5">
  
                          <ReceiptStatus status={status} />
  
                        </td>
  
                        <td className="px-4 py-5">
  
                          <div className="flex flex-col gap-2">
  
                            <button
                              type="button"
                              disabled={
                                disabled ||
                                busy ||
                                !validId ||
                                typeof onViewDetails !== "function"
                              }
                              onClick={() => openDetails(receipt)}
                              className={BUTTON_CLASS}
                            >
  
                              <Eye size={15} />
  
                              View Details
  
                            </button>
  
                            {!isVoided &&
                              receipt.canVoid !== false &&
                              [
                                "CONFIRMED",
                                "SETTLED",
                                "PARTIAL",
                                "PARTIALLY_SETTLED",
                                "SHORTAGE",
                                "EXCESS",
                              ].includes(status) &&
                              typeof onVoid === "function" && (
  
                              <button
                                type="button"
                                disabled={disabled || busy || !validId}
                                onClick={() => onVoid(id, receipt)}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-3 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                              >
  
                                <AlertTriangle size={14} />
  
                                Void Receipt
  
                              </button>
                            )}
  
                          </div>
  
                        </td>
  
                      </tr>
                    );
                  })}
  
                </tbody>
  
              </table>
  
            </div>
  
          )}
  
          {/* PAGINATION */}
  
          {validResponse && (
  
            <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5EAF5] px-5 py-4">
  
              <div>
  
                <p className="text-xs font-bold text-[#17265B]">
  
                  Page {currentPage}
  
                  {totalPages !== null &&
                    ` of ${totalPages}`}
  
                </p>
  
                <p className="mt-1 text-[11px] text-[#71809C]">
  
                  {totalCount === null
                    ? `${allRows.length} loaded receipts`
                    : `${totalCount.toLocaleString("en-LK")} total receipts`}
  
                </p>
  
              </div>
  
              <div className="flex items-center gap-2">
  
                <button
                  type="button"
                  disabled={
                    busy ||
                    disabled ||
                    !hasPrevious ||
                    typeof onPageChange !== "function"
                  }
                  onClick={() =>
                    changePage(
                      Math.max(0, currentOffset - pageSize)
                    )
                  }
                  className={BUTTON_CLASS}
                >
  
                  <ChevronLeft size={16} />
  
                  Previous
  
                </button>
  
                <button
                  type="button"
                  disabled={
                    busy ||
                    disabled ||
                    !hasNext ||
                    typeof onPageChange !== "function"
                  }
                  onClick={() =>
                    changePage(currentOffset + pageSize)
                  }
                  className={BUTTON_CLASS}
                >
  
                  Next
  
                  <ChevronRight size={16} />
  
                </button>
  
              </div>
  
            </footer>
  
          )}
  
        </div>
  
        {/* AUDIT NOTICE */}
  
        <div className="flex items-start gap-3 rounded-2xl border border-[#DCE4FF] bg-[#EDF1FF] p-4">
  
          <CalendarDays
            size={19}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />
  
          <p className="text-xs leading-6 text-[#52638A]">
  
            Business dates refer to the original customer
            cash collections. Receipt timestamps refer to
            when the Administrator received the cash.
            Voided receipts remain visible for audit
            purposes and must not be counted as active
            physical cash settlements.
  
          </p>
  
        </div>
  
      </section>
    );
  }