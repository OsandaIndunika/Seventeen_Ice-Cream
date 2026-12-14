
import {
    ReceiptText,
    RefreshCw,
    Search,
    X,
    Eye,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Loader2,
    AlertCircle,
    FileText,
    Hash,
    Store,
    UserRound,
  } from "lucide-react";
  
  import useOutletInvoiceHistory from "../hooks/useOutletInvoiceHistory";
  
  import OutletInvoiceDetails from "./OutletInvoiceDetails";
  
  // =====================================================
  // FORMATTING HELPERS
  // =====================================================
  
  function formatMoney(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "—";
    }
  
    const number = Number(value);
  
    if (!Number.isFinite(number)) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  function formatDateTime(value) {
    if (!value) {
      return "—";
    }
  
    const raw = String(value);
  
    // Backend LocalDateTime without timezone is treated
    // as an already-local Sri Lankan timestamp.
  
    const localMatch = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/
    );
  
    if (localMatch) {
      const [, year, month, day, hour, minute] =
        localMatch;
  
      const hours = Number(hour);
  
      const period = hours >= 12 ? "PM" : "AM";
  
      return (
        `${day}/${month}/${year}, ` +
        `${hours % 12 || 12}:${minute} ${period}`
      );
    }
  
    const date = new Date(raw);
  
    if (Number.isNaN(date.getTime())) {
      return raw;
    }
  
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }
  
  function formatQuantity(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "—";
    }
  
    const number = Number(value);
  
    return Number.isFinite(number)
      ? number.toLocaleString("en-LK")
      : "—";
  }
  
  function paymentLabel(value) {
    return value
      ? String(value).replace(/_/g, " ")
      : "UNKNOWN";
  }
  
  function paymentStatusClass(status) {
    switch (String(status || "").toUpperCase()) {
      case "PAID":
      case "COMPLETED":
      case "SUCCESS":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
  
      case "PENDING":
      case "PARTIALLY_PAID":
        return "bg-amber-50 text-amber-700 border-amber-200";
  
      case "FAILED":
      case "UNPAID":
      case "CANCELLED":
      case "REFUNDED":
        return "bg-red-50 text-red-700 border-red-200";
  
      default:
        return "bg-slate-100 text-slate-600 border-slate-200";
    }
  }
  
  function getSaleId(invoice) {
    return invoice?.saleId ?? invoice?.id;
  }
  
  // =====================================================
  // REUSABLE SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    label,
    value,
    icon: Icon,
    iconClass,
  }) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-500">
              {label}
            </p>
  
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {value}
            </p>
          </div>
  
          <div
            className={`rounded-xl p-3 ${iconClass}`}
          >
            <Icon size={23} />
          </div>
        </div>
      </div>
    );
  }
  
  // =====================================================
  // MAIN COMPONENT
  // =====================================================
  
  export default function OutletInvoiceHistory({
    enabled = true,
  }) {
    const {
      filters,
      updateFilter,
      applyFilters,
      resetFilters,
      filterError,
  
      invoices,
      loading,
      refreshing,
      error,
      refresh,
  
      page,
      pageSize,
      totalElements,
      totalPages,
      hasNext,
      hasPrevious,
      nextPage,
      previousPage,
      changePageSize,
  
      selectedSaleId,
      invoiceDetails,
      detailsLoading,
      detailsError,
      openInvoice,
      closeInvoice,
      retryDetails,
    } = useOutletInvoiceHistory(enabled);
  
    if (!enabled) {
      return null;
    }
  
    const busy = loading || refreshing;
  
    const hasFilters = Boolean(
      filters.fromDate ||
      filters.toDate ||
      filters.saleId
    );
  
    const firstRecord =
      invoices.length > 0
        ? page * pageSize + 1
        : 0;
  
    const lastRecord =
      invoices.length > 0
        ? page * pageSize + invoices.length
        : 0;
  
    // ===================================================
    // USER INTERFACE
    // ===================================================
  
    return (
      <section className="space-y-6">
  
        {/* =============================================
            HEADER
        ============================================== */}
  
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  
          <div className="flex items-start gap-4">
  
            <div className="rounded-2xl bg-blue-50 p-4 text-blue-700">
              <ReceiptText size={28} />
            </div>
  
            <div>
              <h2 className="text-2xl font-bold text-slate-900">
                Invoice History
              </h2>
  
              <p className="mt-1 text-sm text-slate-500">
                View, download and reprint previously
                generated outlet invoices.
              </p>
            </div>
          </div>
  
          <button
            type="button"
            onClick={refresh}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={busy ? "animate-spin" : ""}
            />
  
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>
  
        {/* =============================================
            SUMMARY CARDS
        ============================================== */}
  
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
  
          <SummaryCard
            label="Total Matching Invoices"
            value={formatQuantity(totalElements)}
            icon={ReceiptText}
            iconClass="bg-blue-50 text-blue-700"
          />
  
          <SummaryCard
            label="Invoices on This Page"
            value={
              loading
                ? "—"
                : formatQuantity(invoices.length)
            }
            icon={FileText}
            iconClass="bg-emerald-50 text-emerald-700"
          />
        </div>
  
        {/* =============================================
            SEARCH FILTERS
        ============================================== */}
  
        <form
          onSubmit={(event) => {
            event.preventDefault();
            applyFilters();
          }}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
  
          <div className="mb-4 flex items-center gap-2">
            <Search
              size={19}
              className="text-slate-500"
            />
  
            <h3 className="font-semibold text-slate-900">
              Search Invoices
            </h3>
          </div>
  
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
  
            {/* FROM DATE */}
  
            <div>
              <label
                htmlFor="invoice-from-date"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                From Date
              </label>
  
              <div className="relative">
                <CalendarDays
                  size={17}
                  className="pointer-events-none absolute left-3 top-3 text-slate-400"
                />
  
                <input
                  id="invoice-from-date"
                  type="date"
                  value={filters.fromDate}
                  max={filters.toDate || undefined}
                  onChange={(event) =>
                    updateFilter(
                      "fromDate",
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
  
            {/* TO DATE */}
  
            <div>
              <label
                htmlFor="invoice-to-date"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                To Date
              </label>
  
              <div className="relative">
                <CalendarDays
                  size={17}
                  className="pointer-events-none absolute left-3 top-3 text-slate-400"
                />
  
                <input
                  id="invoice-to-date"
                  type="date"
                  value={filters.toDate}
                  min={filters.fromDate || undefined}
                  onChange={(event) =>
                    updateFilter(
                      "toDate",
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
  
            {/* SALE ID */}
  
            <div>
              <label
                htmlFor="invoice-sale-id"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Sale ID
              </label>
  
              <div className="relative">
                <Hash
                  size={17}
                  className="pointer-events-none absolute left-3 top-3 text-slate-400"
                />
  
                <input
                  id="invoice-sale-id"
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter sale ID"
                  value={filters.saleId}
                  onChange={(event) =>
                    updateFilter(
                      "saleId",
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>
          </div>
  
          {/* FILTER ERROR */}
  
          {filterError && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle
                size={17}
                className="shrink-0"
              />
  
              {filterError}
            </div>
          )}
  
          {/* FILTER BUTTONS */}
  
          <div className="mt-5 flex flex-wrap items-center gap-3">
  
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Search size={17} />
  
              Search Invoices
            </button>
  
            <button
              type="button"
              onClick={resetFilters}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <X size={17} />
  
              Clear Filters
            </button>
  
            {hasFilters && (
              <span className="text-xs text-slate-400">
                Press Search to apply your filters.
              </span>
            )}
          </div>
        </form>
  
        {/* =============================================
            API ERROR
        ============================================== */}
  
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
          >
            <div className="flex items-center gap-3 text-sm text-red-700">
              <AlertCircle
                size={20}
                className="shrink-0"
              />
  
              {error}
            </div>
  
            <button
              type="button"
              onClick={refresh}
              disabled={busy}
              className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
            >
              Try Again
            </button>
          </div>
        )}
  
        {/* =============================================
            INVOICE HISTORY TABLE
        ============================================== */}
  
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
  
            <div>
              <h3 className="font-semibold text-slate-900">
                Previous Invoices
              </h3>
  
              <p className="mt-1 text-xs text-slate-500">
                Most recently created invoices first.
              </p>
            </div>
  
            <div className="flex items-center gap-2">
  
              <label
                htmlFor="invoice-page-size"
                className="text-sm text-slate-500"
              >
                Rows:
              </label>
  
              <select
                id="invoice-page-size"
                value={pageSize}
                disabled={busy}
                onChange={(event) =>
                  changePageSize(event.target.value)
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
  
          {/* LOADING */}
  
          {loading ? (
            <div
              role="status"
              className="flex min-h-60 flex-col items-center justify-center gap-3"
            >
              <Loader2
                size={32}
                className="animate-spin text-blue-600"
              />
  
              <p className="text-sm text-slate-500">
                Loading invoice history...
              </p>
            </div>
  
          /* EMPTY STATE */
  
          ) : invoices.length === 0 ? (
            <div className="flex min-h-60 flex-col items-center justify-center px-6 text-center">
  
              <div className="mb-4 rounded-full bg-slate-100 p-5">
                <ReceiptText
                  size={35}
                  className="text-slate-400"
                />
              </div>
  
              <h4 className="font-semibold text-slate-700">
                {error
                  ? "Invoice history unavailable"
                  : "No invoices found"}
              </h4>
  
              <p className="mt-2 max-w-sm text-sm text-slate-500">
                {error
                  ? "Please retry the request."
                  : "No saved invoices match the selected filters."}
              </p>
            </div>
  
          ) : (
  
            <div className="overflow-x-auto">
  
              <table className="w-full whitespace-nowrap text-left text-sm">
  
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
  
                  <tr>
                    <th className="px-5 py-4">
                      Invoice Number
                    </th>
  
                    <th className="px-5 py-4">
                      Date & Time
                    </th>
  
                    <th className="px-5 py-4">
                      Outlet
                    </th>
  
                    <th className="px-5 py-4">
                      Issued By
                    </th>
  
                    <th className="px-5 py-4 text-center">
                      Quantity
                    </th>
  
                    <th className="px-5 py-4">
                      Payment Method
                    </th>
  
                    <th className="px-5 py-4">
                      Payment Status
                    </th>
  
                    <th className="px-5 py-4 text-right">
                      Total Amount
                    </th>
  
                    <th className="px-5 py-4 text-center">
                      Action
                    </th>
                  </tr>
                </thead>
  
                <tbody className="divide-y divide-slate-100">
  
                  {invoices.map((invoice, index) => {
                    const saleId = getSaleId(invoice);
  
                    return (
                      <tr
                        key={
                          saleId ??
                          invoice.receiptKey ??
                          index
                        }
                        className="transition hover:bg-slate-50"
                      >
  
                        <td className="px-5 py-4">
  
                          <p className="font-semibold text-blue-700">
                            {invoice.invoiceNumber ||
                              invoice.receiptNumber ||
                              `Sale #${saleId ?? "—"}`}
                          </p>
  
                          <p className="mt-1 text-xs text-slate-400">
                            Sale ID: {saleId ?? "—"}
                          </p>
                        </td>
  
                        <td className="px-5 py-4 text-slate-600">
                          {formatDateTime(invoice.createdAt)}
                        </td>
  
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2 text-slate-600">
  
                            <Store
                              size={15}
                              className="text-slate-400"
                            />
  
                            {invoice.outletName ||
                              "—"}
                          </div>
                        </td>
  
                        <td className="px-5 py-4">
  
                          <div className="flex items-center gap-2 text-slate-600">
  
                            <UserRound
                              size={15}
                              className="text-slate-400"
                            />
  
                            {invoice.managerName ||
                              "—"}
                          </div>
                        </td>
  
                        <td className="px-5 py-4 text-center font-medium text-slate-700">
                          {formatQuantity(
                            invoice.totalQuantity
                          )}
                        </td>
  
                        <td className="px-5 py-4">
  
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
  
                            {paymentLabel(
                              invoice.paymentMethod
                            )}
                          </span>
                        </td>
  
                        <td className="px-5 py-4">
  
                          <span
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${paymentStatusClass(
                              invoice.paymentStatus
                            )}`}
                          >
  
                            {paymentLabel(
                              invoice.paymentStatus
                            )}
                          </span>
                        </td>
  
                        <td className="px-5 py-4 text-right font-bold text-slate-900">
  
                          {formatMoney(
                            invoice.totalAmount
                          )}
                        </td>
  
                        <td className="px-5 py-4 text-center">
  
                          <button
                            type="button"
                            disabled={saleId == null}
                            onClick={() =>
                              openInvoice(saleId)
                            }
                            className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                          >
                            <Eye size={15} />
  
                            View Invoice
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
  
          {/* ===========================================
              PAGINATION
          ============================================ */}
  
          <div className="flex flex-col gap-4 border-t border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
  
            <p className="text-sm text-slate-500">
              {loading ? (
                "Loading records..."
              ) : (
                <>
                  Showing {firstRecord}–{lastRecord}
  
                  {totalElements !== null &&
                    ` of ${totalElements}`}
  
                  {" invoices"}
                </>
              )}
            </p>
  
            <div className="flex items-center gap-3">
  
              <button
                type="button"
                onClick={previousPage}
                disabled={!hasPrevious || busy}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Previous invoice page"
              >
                <ChevronLeft size={19} />
              </button>
  
              <span className="text-sm font-medium text-slate-700">
  
                Page {page + 1}
  
                {totalPages !== null &&
                  ` of ${Math.max(1, totalPages)}`}
              </span>
  
              <button
                type="button"
                onClick={nextPage}
                disabled={!hasNext || busy}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Next invoice page"
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </div>
        </div>
  
        {/* =============================================
            INFORMATION
        ============================================== */}
  
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700">
  
          <ReceiptText
            size={20}
            className="mt-0.5 shrink-0"
          />
  
          <p>
            Previous invoices are retrieved from saved
            sales records. Viewing, downloading or
            reprinting an invoice does not create a
            new sale or change outlet stock.
          </p>
        </div>
  
        {/* =============================================
            INVOICE DETAILS MODAL
        ============================================== */}
  
        {selectedSaleId !== null && (
          <OutletInvoiceDetails
            saleId={selectedSaleId}
            invoice={invoiceDetails}
            loading={detailsLoading}
            error={detailsError}
            onClose={closeInvoice}
            onRetry={retryDetails}
          />
        )}
      </section>
    );
  }
  