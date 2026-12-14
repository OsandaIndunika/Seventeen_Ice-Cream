import {
    ReceiptText,
    Eye,
    ChevronLeft,
    ChevronRight,
    Loader2,
    FileSearch,
    CheckCircle2,
    Clock3,
    AlertCircle,
    Banknote,
    Landmark,
    CreditCard,
  } from "lucide-react";
  
  // ==========================================
  // HELPERS
  // ==========================================
  
  function money(value) {
    if (
      value == null ||
      value === "" ||
      !Number.isFinite(Number(value))
    ) {
      return "—";
    }
  
    return new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency: "LKR",
    }).format(Number(value));
  }
  
  function formatDate(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (
      Number.isNaN(date.getTime())
    ) {
      return "Invalid date";
    }
  
    return date.toLocaleDateString(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        day: "2-digit",
  
        month: "short",
  
        year: "numeric",
      }
    );
  }
  
  function formatTime(value) {
    if (!value) {
      return "";
    }
  
    const date = new Date(value);
  
    if (
      Number.isNaN(date.getTime())
    ) {
      return "";
    }
  
    return date.toLocaleTimeString(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        hour: "2-digit",
  
        minute: "2-digit",
  
        hour12: true,
      }
    );
  }
  
  // ==========================================
  // PAYMENT METHOD BADGE
  // ==========================================
  
  function PaymentMethodBadge({ method }) {
    const normalized = String(
      method ?? ""
    ).toUpperCase();
  
    const methods = {
  
      CASH: {
        label: "Cash",
  
        icon: Banknote,
  
        color:
          "bg-emerald-50 text-emerald-700",
      },
  
      CREDIT: {
        label: "Credit",
  
        icon: CreditCard,
  
        color:
          "bg-amber-50 text-amber-700",
      },
  
      BANK_TRANSFER: {
        label: "Bank Transfer",
  
        icon: Landmark,
  
        color:
          "bg-blue-50 text-blue-700",
      },
  
      CHEQUE: {
        label: "Cheque",
  
        icon: ReceiptText,
  
        color:
          "bg-purple-50 text-purple-700",
      },
    };
  
    const current =
      methods[normalized] ?? {
        label:
          normalized.replaceAll("_", " ") ||
          "Unknown",
  
        icon: AlertCircle,
  
        color:
          "bg-slate-100 text-slate-600",
      };
  
    const Icon =
      current.icon;
  
    return (
      <span
        className={
          "inline-flex items-center gap-1.5 " +
          "whitespace-nowrap rounded-full " +
          "px-3 py-1.5 text-xs font-semibold " +
          current.color
        }
      >
  
        <Icon size={14} />
  
        {current.label}
  
      </span>
    );
  }
  
  // ==========================================
  // PAYMENT STATUS BADGE
  // ==========================================
  
  function PaymentStatusBadge({ status }) {
    const normalized = String(
      status ?? ""
    ).toUpperCase();
  
    let label;
    let color;
    let Icon;
  
    switch (normalized) {
  
      case "PAID":
  
        label = "Paid";
  
        color =
          "bg-green-50 text-green-700";
  
        Icon = CheckCircle2;
  
        break;
  
      case "PARTIAL":
  
      case "PARTIALLY_PAID":
  
        label = "Partially Paid";
  
        color =
          "bg-amber-50 text-amber-700";
  
        Icon = Clock3;
  
        break;
  
      case "PENDING":
  
      case "UNPAID":
  
        label = "Pending";
  
        color =
          "bg-rose-50 text-rose-700";
  
        Icon = Clock3;
  
        break;
  
      case "CANCELLED":
  
      case "VOIDED":
  
        label =
          normalized === "CANCELLED"
            ? "Cancelled"
            : "Voided";
  
        color =
          "bg-slate-100 text-slate-600";
  
        Icon = AlertCircle;
  
        break;
  
      default:
  
        label =
          normalized.replaceAll("_", " ") ||
          "Unknown";
  
        color =
          "bg-slate-100 text-slate-600";
  
        Icon = AlertCircle;
    }
  
    return (
      <span
        className={
          "inline-flex items-center gap-1.5 " +
          "whitespace-nowrap rounded-full " +
          "px-3 py-1.5 text-xs font-semibold " +
          color
        }
      >
  
        <Icon size={14} />
  
        {label}
  
      </span>
    );
  }
  
  // ==========================================
  // PAGINATION
  // ==========================================
  
  function Pagination({
    page,
    pageSize,
    totalElements,
    totalPages,
    currentCount,
    loading,
    onPageChange,
  }) {
  
    const start =
      currentCount > 0
        ? page * pageSize + 1
        : 0;
  
    const end =
      currentCount > 0
        ? start + currentCount - 1
        : 0;
  
    const hasPrevious =
      page > 0;
  
    const hasNext =
      page + 1 < totalPages;
  
    const buttonClass =
      "inline-flex items-center justify-center " +
      "gap-2 rounded-xl border border-slate-200 " +
      "bg-white px-4 py-2.5 text-sm font-bold " +
      "text-[#17265B] hover:bg-slate-50 " +
      "disabled:cursor-not-allowed disabled:opacity-40";
  
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 p-4">
  
        <div>
  
          <p className="text-sm text-slate-600">
  
            Showing {start}–{end}
  
            {totalElements != null && (
              <> of {totalElements} invoices</>
            )}
  
          </p>
  
          <p className="mt-1 text-xs text-slate-400">
  
            Page {totalPages > 0 ? page + 1 : 0}
  
            {" of "}
  
            {totalPages}
  
          </p>
  
        </div>
  
        <div className="flex flex-wrap items-center gap-2">
  
          <button
            type="button"
            disabled={
              loading ||
              !hasPrevious
            }
            onClick={() =>
              onPageChange?.(0)
            }
            className={buttonClass}
          >
            First
          </button>
  
          <button
            type="button"
            disabled={
              loading ||
              !hasPrevious
            }
            onClick={() =>
              onPageChange?.(page - 1)
            }
            className={buttonClass}
          >
  
            <ChevronLeft size={17} />
  
            Previous
  
          </button>
  
          <span className="rounded-xl bg-[#EEF1FF] px-4 py-2.5 text-sm font-bold text-[#3654FF]">
  
            {totalPages > 0
              ? page + 1
              : 0}
  
          </span>
  
          <button
            type="button"
            disabled={
              loading ||
              !hasNext
            }
            onClick={() =>
              onPageChange?.(page + 1)
            }
            className={buttonClass}
          >
  
            Next
  
            <ChevronRight size={17} />
  
          </button>
  
          <button
            type="button"
            disabled={
              loading ||
              !hasNext
            }
            onClick={() =>
              onPageChange?.(
                totalPages - 1
              )
            }
            className={buttonClass}
          >
            Last
          </button>
  
        </div>
  
      </div>
    );
  }
  
  // ==========================================
  // MAIN INVOICE HISTORY TABLE
  // ==========================================
  
  export default function SalesInvoiceHistoryTable({
  
    invoices = [],
  
    page = 0,
  
    pageSize = 20,
  
    totalElements = null,
  
    totalPages = 0,
  
    loading = false,
  
    onPageChange,
  
    onSelectInvoice,
  
  }) {
  
    const rows =
      Array.isArray(invoices)
        ? invoices
        : [];
  
    // ========================================
    // LOADING STATE
    // ========================================
  
    if (loading && rows.length === 0) {
      return (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
  
          <Loader2
            size={22}
            className="animate-spin text-[#3654FF]"
          />
  
          Loading invoice history...
  
        </div>
      );
    }
  
    // ========================================
    // MAIN RENDER
    // ========================================
  
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* TABLE HEADER */}
  
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
  
          <div>
  
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">
  
              <ReceiptText
                size={20}
                className="text-[#3654FF]"
              />
  
              Saved Sales Invoices
  
            </h3>
  
            <p className="mt-1 text-xs text-slate-500">
              Select an invoice to view its complete
              saved details and download the PDF.
            </p>
  
          </div>
  
          {totalElements != null && (
            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
  
              {totalElements} matching invoices
  
            </span>
          )}
  
        </div>
  
        {/* ================================== */}
        {/* INVOICE TABLE */}
        {/* ================================== */}
  
        <div className="overflow-x-auto">
  
          <table className="w-full min-w-[1250px] text-left text-sm">
  
            <thead className="border-y border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-600">
  
              <tr>
  
                <th className="p-4">
                  Invoice
                </th>
  
                <th className="p-4">
                  Customer
                </th>
  
                <th className="p-4">
                  Vehicle
                </th>
  
                <th className="p-4">
                  Date
                </th>
  
                <th className="p-4">
                  Payment Method
                </th>
  
                <th className="p-4">
                  Payment Status
                </th>
  
                <th className="p-4 text-right">
                  Invoice Total
                </th>
  
                <th className="p-4 text-right">
                  Confirmed Paid
                </th>
  
                <th className="p-4 text-right">
                  Remaining Balance
                </th>
  
                <th className="p-4 text-center">
                  Action
                </th>
  
              </tr>
  
            </thead>
  
            <tbody>
  
              {rows.map((invoice, index) => {
  
                const id =
                  invoice.id ??
                  invoice.billId;
  
                const validId =
                  Number.isSafeInteger(Number(id)) &&
                  Number(id) > 0;
  
                const remaining =
                  invoice.remainingBalance;
  
                const hasBalance =
                  remaining != null &&
                  remaining !== "" &&
                  Number.isFinite(
                    Number(remaining)
                  );
  
                return (
                  <tr
                    key={id ?? index}
                    className="border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50"
                  >
  
                    {/* INVOICE NUMBER */}
  
                    <td className="p-4">
  
                      <button
                        type="button"
                        disabled={
                          !validId ||
                          loading ||
                          typeof onSelectInvoice !== "function"
                        }
                        onClick={() =>
                          onSelectInvoice?.(invoice)
                        }
                        className="whitespace-nowrap font-bold text-[#3654FF] hover:underline disabled:opacity-50"
                      >
  
                        {invoice.invoiceNumber ||
                          `INV-${id}`}
  
                      </button>
  
                    </td>
  
                    {/* CUSTOMER */}
  
                    <td className="p-4">
  
                      <p className="font-semibold text-[#17265B]">
  
                        {invoice.customerName ||
                          invoice.shopName ||
                          "Customer"}
  
                      </p>
  
                      {invoice.customerPhone && (
                        <p className="mt-1 text-xs text-slate-500">
  
                          {invoice.customerPhone}
  
                        </p>
                      )}
  
                    </td>
  
                    {/* VEHICLE */}
  
                    <td className="whitespace-nowrap p-4 font-medium">
  
                      {invoice.vehicleNumber ||
                        "Not available"}
  
                    </td>
  
                    {/* CREATED DATE */}
  
                    <td className="whitespace-nowrap p-4">
  
                      <p>
                        {formatDate(invoice.createdAt)}
                      </p>
  
                      <p className="mt-1 text-xs text-slate-500">
  
                        {formatTime(invoice.createdAt)}
  
                      </p>
  
                    </td>
  
                    {/* PAYMENT METHOD */}
  
                    <td className="p-4">
  
                      <PaymentMethodBadge
                        method={invoice.paymentMethod}
                      />
  
                    </td>
  
                    {/* PAYMENT STATUS */}
  
                    <td className="p-4">
  
                      <PaymentStatusBadge
                        status={invoice.paymentStatus}
                      />
  
                    </td>
  
                    {/* INVOICE TOTAL */}
  
                    <td className="whitespace-nowrap p-4 text-right font-bold">
  
                      {money(
                        invoice.totalAmount ??
                        invoice.billTotal
                      )}
  
                    </td>
  
                    {/* CONFIRMED PAYMENTS */}
  
                    <td className="whitespace-nowrap p-4 text-right font-semibold text-emerald-700">
  
                      {money(
                        invoice.confirmedPaid
                      )}
  
                    </td>
  
                    {/* REMAINING BALANCE */}
  
                    <td
                      className={
                        "whitespace-nowrap p-4 " +
                        "text-right font-semibold " +
                        (
                          !hasBalance
                            ? "text-slate-500"
  
                            : Number(remaining) > 0
                              ? "text-rose-600"
                              : "text-emerald-700"
                        )
                      }
                    >
  
                      {money(remaining)}
  
                    </td>
  
                    {/* ACTION */}
  
                    <td className="p-4 text-center">
  
                      <button
                        type="button"
                        disabled={
                          !validId ||
                          loading ||
                          typeof onSelectInvoice !== "function"
                        }
                        onClick={() =>
                          onSelectInvoice?.(invoice)
                        }
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#EEF1FF] px-3 py-2 text-xs font-bold text-[#3654FF] hover:bg-[#DDE3FF] disabled:opacity-50"
                      >
  
                        <Eye size={16} />
  
                        View Invoice
  
                      </button>
  
                    </td>
  
                  </tr>
                );
              })}
  
              {/* EMPTY STATE */}
  
              {rows.length === 0 && (
                <tr>
  
                  <td
                    colSpan={10}
                    className="p-12"
                  >
  
                    <div className="flex flex-col items-center justify-center text-center">
  
                      <FileSearch
                        size={42}
                        className="text-slate-300"
                      />
  
                      <p className="mt-4 font-bold text-[#17265B]">
  
                        No matching invoices
  
                      </p>
  
                      <p className="mt-2 max-w-md text-sm text-slate-500">
  
                        No saved invoices were found
                        for the selected filters.
                        Try clearing the filters or
                        choosing another date range.
  
                      </p>
  
                    </div>
  
                  </td>
  
                </tr>
              )}
  
            </tbody>
  
          </table>
  
        </div>
  
        {/* ================================== */}
        {/* PAGINATION */}
        {/* ================================== */}
  
        <Pagination
  
          page={page}
  
          pageSize={pageSize}
  
          totalElements={totalElements}
  
          totalPages={totalPages}
  
          currentCount={rows.length}
  
          loading={loading}
  
          onPageChange={onPageChange}
  
        />
  
        <div className="border-t border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
  
          Only confirmed payments reduce invoice
          balances. Submitted bank slips and
          uncleared cheques are not confirmed payments.
  
        </div>
  
      </section>
    );
  }