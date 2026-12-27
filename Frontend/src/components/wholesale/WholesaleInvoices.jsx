import {
    useEffect,
    useMemo,
    useState,
  } from "react";
  
  import {
    ReceiptText,
    RefreshCw,
    Search,
    Filter,
    CalendarDays,
    Eye,
    Loader2,
    AlertCircle,
    X,
    ChevronLeft,
    ChevronRight,
    Wallet,
    CircleCheck,
    Info,
  } from "lucide-react";
  
  import useWholesaleInvoices from "../../hooks/useWholesaleInvoices";
  
  import WholesaleInvoiceSummaryCards from "./WholesaleInvoiceSummaryCards";
  
  import WholesaleInvoiceDetails from "./WholesaleInvoiceDetails";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const TIME_ZONE = "Asia/Colombo";
  
  const DEFAULT_PAGE_SIZE = 10;
  
  const PAGE_SIZE_OPTIONS = [
    5,
    10,
    20,
    50,
  ];
  
  const inputClass = `
    w-full rounded-xl border border-slate-200
    bg-white px-3 py-2.5 text-sm
    text-slate-700 outline-none
    transition placeholder:text-slate-400
    focus:border-[#3654FF]
    focus:ring-2 focus:ring-blue-100
  `;
  
  const primaryButtonClass = `
    inline-flex items-center justify-center gap-2
    rounded-xl bg-[#3654FF] px-4 py-2.5
    text-sm font-semibold text-white
    transition hover:bg-blue-700
    disabled:cursor-not-allowed disabled:opacity-50
  `;
  
  const secondaryButtonClass = `
    inline-flex items-center justify-center gap-2
    rounded-xl border border-slate-200
    bg-white px-4 py-2.5
    text-sm font-semibold text-slate-700
    transition hover:bg-slate-50
    disabled:cursor-not-allowed disabled:opacity-50
  `;
  
  // =====================================================
  // PAYMENT METHOD FILTER OPTIONS
  // =====================================================
  
  const PAYMENT_METHOD_OPTIONS = [
    {
      value: "ALL",
      label: "All Payment Methods",
    },
    {
      value: "CASH",
      label: "Cash",
    },
    {
      value: "BANK_TRANSFER",
      label: "Bank Transfer",
    },
    {
      value: "CHEQUE",
      label: "Cheque",
    },
    {
      value: "CREDIT",
      label: "Credit",
    },
  ];
  
  // =====================================================
  // PAYMENT STATUS FILTER OPTIONS
  // =====================================================
  
  const PAYMENT_STATUS_OPTIONS = [
    {
      value: "ALL",
      label: "All Payment Statuses",
    },
    {
      value: "PAID",
      label: "Paid",
    },
    {
      value: "PARTIALLY_PAID",
      label: "Partially Paid",
    },
    {
      value: "PENDING",
      label: "Pending",
    },
    {
      value: "PENDING_REVIEW",
      label: "Awaiting Review",
    },
    {
      value: "APPROVED",
      label: "Awaiting Clearance",
    },
    {
      value: "OVERPAID",
      label: "Overpaid",
    },
    {
      value: "REJECTED",
      label: "Rejected",
    },
    {
      value: "UNVERIFIED",
      label: "Unverified",
    },
  ];
  
  // =====================================================
  // DELIVERY STATUS FILTER OPTIONS
  // =====================================================
  
  const DELIVERY_STATUS_OPTIONS = [
    {
      value: "ALL",
      label: "All Delivery Statuses",
    },
    {
      value: "WAITING",
      label: "Waiting",
    },
    {
      value: "PROCESSING",
      label: "Processing",
    },
    {
      value: "ON_THE_WAY",
      label: "On the Way",
    },
    {
      value: "DELIVERED",
      label: "Delivered",
    },
    {
      value: "COMPLETED",
      label: "Completed",
    },
    {
      value: "CANCELLED",
      label: "Cancelled",
    },
    {
      value: "REJECTED",
      label: "Rejected",
    },
  ];
  
  // =====================================================
  // GENERAL HELPERS
  // =====================================================
  
  function safeText(value, fallback = "—") {
    if (
      value === null ||
      value === undefined
    ) {
      return fallback;
    }
  
    if (
      typeof value !== "string" &&
      typeof value !== "number"
    ) {
      return fallback;
    }
  
    const text = String(value).trim();
  
    return text || fallback;
  }
  
  function numberValue(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      (
        typeof value === "string" &&
        !value.trim()
      )
    ) {
      return null;
    }
  
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return null;
    }
  
    const parsed = Number(value);
  
    return Number.isFinite(parsed)
      ? parsed
      : null;
  }
  
  function formatMoney(value, currency = "LKR") {
    const amount = numberValue(value);
  
    if (amount === null) {
      return "Unavailable";
    }
  
    const formatted = amount.toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    );
  
    const code = safeText(
      currency,
      "LKR"
    ).toUpperCase();
  
    return code === "LKR"
      ? `Rs. ${formatted}`
      : `${code} ${formatted}`;
  }
  
  // =====================================================
  // DATE HELPERS
  //
  // All date filtering and display use the
  // Asia/Colombo business date.
  //
  // Original invoice dates are preserved.
  // =====================================================
  
  function parseInvoiceDate(value) {
    if (!value) {
      return null;
    }
  
    let dateValue = value;
  
    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      dateValue = `${value}T00:00:00+05:30`;
    } else if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(
        value
      )
    ) {
      dateValue = `${value}+05:30`;
    }
  
    const date = new Date(dateValue);
  
    return Number.isNaN(date.getTime())
      ? null
      : date;
  }
  
  function invoiceDateKey(value) {
    const date = parseInvoiceDate(value);
  
    if (!date) {
      return "";
    }
  
    const parts = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(date);
  
    const year = parts.find(
      (part) => part.type === "year"
    )?.value;
  
    const month = parts.find(
      (part) => part.type === "month"
    )?.value;
  
    const day = parts.find(
      (part) => part.type === "day"
    )?.value;
  
    if (!year || !month || !day) {
      return "";
    }
  
    return `${year}-${month}-${day}`;
  }
  
  function formatInvoiceDate(value) {
    const date = parseInvoiceDate(value);
  
    if (!date) {
      return "—";
    }
  
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).format(date);
  }
  
  function formatLastUpdated(value) {
    const date = parseInvoiceDate(value);
  
    if (!date) {
      return "";
    }
  
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }
    ).format(date);
  }
  
  // =====================================================
  // PAYMENT METHOD NORMALIZATION
  // =====================================================
  
  function normalizePaymentMethod(value) {
    const method = safeText(value, "")
      .toUpperCase()
      .replace(/\s+/g, "_");
  
    if (
      method === "BANK" ||
      method === "BANK_TRANSFER"
    ) {
      return "BANK_TRANSFER";
    }
  
    if (method === "CHECK") {
      return "CHEQUE";
    }
  
    return method;
  }
  
  function paymentMethodLabel(value) {
    switch (normalizePaymentMethod(value)) {
      case "CASH":
        return "Cash";
  
      case "BANK_TRANSFER":
        return "Bank Transfer";
  
      case "CHEQUE":
        return "Cheque";
  
      case "CREDIT":
        return "Credit";
  
      default:
        return safeText(value);
    }
  }
  
  // =====================================================
  // PAYMENT STATUS
  //
  // Always use actual reconciled paymentStatus.
  //
  // Do not use recordedPaymentStatus as the
  // authoritative payment indicator.
  // =====================================================
  
  function invoicePaymentStatus(invoice) {
    if (invoice?.paymentReconciled !== true) {
      return "UNVERIFIED";
    }
  
    return safeText(
      invoice.paymentStatus,
      "UNVERIFIED"
    )
      .toUpperCase()
      .replace(/\s+/g, "_");
  }
  
  // =====================================================
  // DELIVERY STATUS NORMALIZATION
  // =====================================================
  
  function normalizeDeliveryStatus(value) {
    const status = safeText(value, "")
      .toUpperCase()
      .replace(/\s+/g, "_");
  
    switch (status) {
      case "PLACED":
      case "WAITING":
        return "WAITING";
  
      case "ASSIGNED":
      case "PROCESSING":
        return "PROCESSING";
  
      case "IN_TRANSIT":
      case "ON_THE_WAY":
        return "ON_THE_WAY";
  
      case "CANCELED":
        return "CANCELLED";
  
      default:
        return status;
    }
  }
  
  // =====================================================
  // STATUS LABELS
  // =====================================================
  
  function statusLabel(value) {
    const status = safeText(value, "")
      .toUpperCase();
  
    const labels = {
      PAID: "Paid",
      PARTIALLY_PAID: "Partially Paid",
      PENDING: "Pending",
      PENDING_REVIEW: "Awaiting Review",
      APPROVED: "Awaiting Clearance",
      CONFIRMED: "Confirmed",
      REJECTED: "Rejected",
      OVERPAID: "Overpaid",
      UNVERIFIED: "Unverified",
      WAITING: "Waiting",
      PLACED: "Placed",
      PROCESSING: "Processing",
      ASSIGNED: "Processing",
      IN_TRANSIT: "On the Way",
      ON_THE_WAY: "On the Way",
      DELIVERED: "Delivered",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
      CANCELED: "Cancelled",
    };
  
    return (
      labels[status] ||
      status.replace(/_/g, " ") ||
      "Unavailable"
    );
  }
  
  // =====================================================
  // STATUS BADGE COMPONENT
  // =====================================================
  
  function StatusBadge({ status }) {
    const normalized = safeText(
      status,
      ""
    ).toUpperCase();
  
    let styles =
      "bg-slate-100 text-slate-600";
  
    if (
      [
        "PAID",
        "CONFIRMED",
        "DELIVERED",
        "COMPLETED",
      ].includes(normalized)
    ) {
      styles =
        "bg-emerald-50 text-emerald-700";
    } else if (
      [
        "PARTIALLY_PAID",
        "PENDING",
        "PENDING_REVIEW",
        "APPROVED",
        "WAITING",
        "UNVERIFIED",
      ].includes(normalized)
    ) {
      styles =
        "bg-amber-50 text-amber-700";
    } else if (
      [
        "REJECTED",
        "OVERPAID",
        "CANCELLED",
        "CANCELED",
      ].includes(normalized)
    ) {
      styles =
        "bg-red-50 text-red-700";
    } else if (
      [
        "PROCESSING",
        "PLACED",
        "ASSIGNED",
        "ON_THE_WAY",
        "IN_TRANSIT",
      ].includes(normalized)
    ) {
      styles =
        "bg-blue-50 text-blue-700";
    }
  
    return (
      <span
        className={`
          inline-flex whitespace-nowrap
          rounded-full px-2.5 py-1
          text-xs font-semibold
          ${styles}
        `}
      >
        {statusLabel(status)}
      </span>
    );
  }
  
  // =====================================================
  // PAYMENT METHOD BADGE
  // =====================================================
  
  function PaymentMethodBadge({ method }) {
    const normalized =
      normalizePaymentMethod(method);
  
    const styles = {
      CASH:
        "bg-emerald-50 text-emerald-700",
  
      BANK_TRANSFER:
        "bg-blue-50 text-blue-700",
  
      CHEQUE:
        "bg-violet-50 text-violet-700",
  
      CREDIT:
        "bg-amber-50 text-amber-700",
    };
  
    return (
      <span
        className={`
          inline-flex whitespace-nowrap
          rounded-lg px-2.5 py-1.5
          text-xs font-semibold
          ${
            styles[normalized] ||
            "bg-slate-100 text-slate-600"
          }
        `}
      >
        {paymentMethodLabel(method)}
      </span>
    );
  }
  
  // =====================================================
  // SEARCHABLE INVOICE INFORMATION
  //
  // Searches:
  // - Invoice number.
  // - Order ID.
  // - Customer name.
  // - Shop name.
  // - Purchase order number.
  // - Product name.
  // - Product ID.
  // - Product size and flavour.
  //
  // Product search depends on the invoice list
  // response containing item information.
  // =====================================================
  
  function searchableInvoiceText(invoice) {
    const productTexts = Array.isArray(
      invoice?.items
    )
      ? invoice.items.flatMap((item) => [
          item?.productId,
          item?.productName,
          item?.size,
          item?.flavour,
        ])
      : [];
  
    return [
      invoice?.invoiceNumber,
      invoice?.orderId,
      invoice?.customerName,
      invoice?.shopName,
      invoice?.purchaseOrderNumber,
      paymentMethodLabel(
        invoice?.paymentMethod
      ),
      statusLabel(
        invoicePaymentStatus(invoice)
      ),
      ...productTexts,
    ]
      .filter(
        (value) =>
          value !== null &&
          value !== undefined
      )
      .map((value) => String(value))
      .join(" ")
      .toLowerCase();
  }
  
  // =====================================================
  // LOADING STATE
  // =====================================================
  
  function InvoiceLoadingState() {
    return (
      <div
        className="
          flex min-h-[280px] flex-col
          items-center justify-center gap-3
          rounded-2xl border border-slate-200
          bg-white p-6
        "
        role="status"
      >
        <Loader2 className="h-9 w-9 animate-spin text-[#3654FF]" />
  
        <p className="text-sm font-semibold text-slate-600">
          Loading wholesale invoices...
        </p>
  
        <p className="text-xs text-slate-400">
          Retrieving your recorded invoice information.
        </p>
      </div>
    );
  }
  
  // =====================================================
  // EMPTY STATE
  // =====================================================
  
  function InvoiceEmptyState({
    hasFilters = false,
    onClearFilters,
  }) {
    return (
      <div
        className="
          flex min-h-[280px] flex-col
          items-center justify-center gap-3
          px-5 py-10 text-center
        "
      >
        <div
          className="
            flex h-16 w-16 items-center
            justify-center rounded-2xl
            bg-slate-100
          "
        >
          <ReceiptText className="h-8 w-8 text-slate-400" />
        </div>
  
        <h3 className="text-lg font-bold text-slate-800">
          {hasFilters
            ? "No matching invoices"
            : "No wholesale invoices"}
        </h3>
  
        <p className="max-w-sm text-sm leading-relaxed text-slate-500">
          {hasFilters
            ? "Try changing your search or filter selections."
            : "Invoices for your wholesale purchases will appear here when they are available."}
        </p>
  
        {hasFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className={secondaryButtonClass}
          >
            <X className="h-4 w-4" />
  
            Clear Filters
          </button>
        )}
      </div>
    );
  }
  
  // =====================================================
  // INDIVIDUAL INVOICE TABLE ROW
  // =====================================================
  
  function InvoiceTableRow({
    invoice,
    onOpenInvoice,
  }) {
    const currency = safeText(
      invoice.currency,
      "LKR"
    );
  
    const reconciled =
      invoice.paymentReconciled === true;
  
    const outstanding = numberValue(
      invoice.outstandingBalance
    );
  
    const paymentStatus =
      invoicePaymentStatus(invoice);
  
    const deliveryStatus =
      normalizeDeliveryStatus(
        invoice.deliveryStatus
      );
  
    return (
      <tr
        className="
          align-top transition
          hover:bg-blue-50/30
        "
      >
        {/* INVOICE NUMBER */}
  
        <td className="px-5 py-4">
          <div className="flex items-start gap-3">
            <div
              className="
                flex h-10 w-10 shrink-0
                items-center justify-center
                rounded-xl bg-blue-50
                text-[#3654FF]
              "
            >
              <ReceiptText className="h-5 w-5" />
            </div>
  
            <div className="min-w-0">
              <p className="whitespace-nowrap text-sm font-semibold text-[#17265B]">
                {safeText(
                  invoice.invoiceNumber
                )}
              </p>
  
              <p className="mt-1 whitespace-nowrap text-xs text-slate-500">
                Order #{safeText(invoice.orderId)}
              </p>
  
              {invoice.purchaseOrderNumber && (
                <p className="mt-1 break-words text-xs text-slate-400">
                  PO:{" "}
                  {safeText(
                    invoice.purchaseOrderNumber
                  )}
                </p>
              )}
            </div>
          </div>
        </td>
  
        {/* INVOICE DATE */}
  
        <td className="whitespace-nowrap px-5 py-4">
          <p className="text-sm font-medium text-slate-700">
            {formatInvoiceDate(
              invoice.invoiceDate
            )}
          </p>
        </td>
  
        {/* PAYMENT METHOD */}
  
        <td className="px-5 py-4">
          <PaymentMethodBadge
            method={invoice.paymentMethod}
          />
        </td>
  
        {/* ORIGINAL INVOICE TOTAL */}
  
        <td className="whitespace-nowrap px-5 py-4 text-right">
          <p className="text-sm font-semibold text-slate-900">
            {formatMoney(
              invoice.totalAmount,
              currency
            )}
          </p>
        </td>
  
        {/* CONFIRMED PAYMENTS */}
  
        <td className="whitespace-nowrap px-5 py-4 text-right">
          <p
            className={`
              text-sm font-semibold
              ${
                reconciled
                  ? "text-emerald-700"
                  : "text-slate-500"
              }
            `}
          >
            {reconciled
              ? formatMoney(
                  invoice.paidAmount,
                  currency
                )
              : "Unverified"}
          </p>
        </td>
  
        {/* ACTUAL OUTSTANDING BALANCE */}
  
        <td className="whitespace-nowrap px-5 py-4 text-right">
          <p
            className={`
              text-sm font-semibold
              ${
                !reconciled ||
                outstanding === null
                  ? "text-slate-500"
                  : outstanding > 0
                    ? "text-amber-700"
                    : "text-emerald-700"
              }
            `}
          >
            {reconciled
              ? formatMoney(
                  invoice.outstandingBalance,
                  currency
                )
              : "Unverified"}
          </p>
        </td>
  
        {/* PAYMENT STATUS */}
  
        <td className="px-5 py-4">
          <StatusBadge
            status={paymentStatus}
          />
        </td>
  
        {/* DELIVERY STATUS */}
  
        <td className="px-5 py-4">
          <StatusBadge
            status={deliveryStatus}
          />
        </td>
  
        {/* VIEW INVOICE */}
  
        <td className="px-5 py-4">
          <button
            type="button"
            onClick={() =>
              onOpenInvoice(invoice.orderId)
            }
            className="
              inline-flex items-center
              justify-center gap-2
              whitespace-nowrap rounded-xl
              border border-blue-100
              bg-blue-50 px-3 py-2
              text-xs font-semibold
              text-[#3654FF]
              transition hover:bg-blue-100
            "
            aria-label={`View invoice ${safeText(
              invoice.invoiceNumber
            )}`}
          >
            <Eye className="h-4 w-4" />
  
            View Invoice
          </button>
        </td>
      </tr>
    );
  }
  
  // =====================================================
  // MOBILE INVOICE CARD
  //
  // Responsive alternative to the desktop
  // invoice history table.
  // =====================================================
  
  function MobileInvoiceCard({
    invoice,
    onOpenInvoice,
  }) {
    const currency = safeText(
      invoice.currency,
      "LKR"
    );
  
    const reconciled =
      invoice.paymentReconciled === true;
  
    const outstanding = numberValue(
      invoice.outstandingBalance
    );
  
    return (
      <article
        className="
          rounded-2xl border border-slate-200
          bg-white p-4
        "
      >
        <div className="flex items-start gap-3">
          <div
            className="
              flex h-10 w-10 shrink-0
              items-center justify-center
              rounded-xl bg-blue-50
              text-[#3654FF]
            "
          >
            <ReceiptText className="h-5 w-5" />
          </div>
  
          <div className="min-w-0 flex-1">
            <h3 className="break-all text-sm font-bold text-[#17265B]">
              {safeText(
                invoice.invoiceNumber
              )}
            </h3>
  
            <p className="mt-1 text-xs text-slate-500">
              Order #{safeText(invoice.orderId)}
            </p>
  
            <p className="mt-1 text-xs text-slate-500">
              {formatInvoiceDate(
                invoice.invoiceDate
              )}
            </p>
          </div>
        </div>
  
        <div className="mt-4 flex flex-wrap gap-2">
          <PaymentMethodBadge
            method={invoice.paymentMethod}
          />
  
          <StatusBadge
            status={invoicePaymentStatus(invoice)}
          />
  
          <StatusBadge
            status={normalizeDeliveryStatus(
              invoice.deliveryStatus
            )}
          />
        </div>
  
        <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-3">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">
              Invoice Total
            </span>
  
            <span className="text-right text-sm font-semibold text-slate-900">
              {formatMoney(
                invoice.totalAmount,
                currency
              )}
            </span>
          </div>
  
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">
              Confirmed Payments
            </span>
  
            <span
              className={`
                text-right text-sm font-semibold
                ${
                  reconciled
                    ? "text-emerald-700"
                    : "text-slate-500"
                }
              `}
            >
              {reconciled
                ? formatMoney(
                    invoice.paidAmount,
                    currency
                  )
                : "Unverified"}
            </span>
          </div>
  
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">
              Outstanding Balance
            </span>
  
            <span
              className={`
                text-right text-sm font-semibold
                ${
                  !reconciled ||
                  outstanding === null
                    ? "text-slate-500"
                    : outstanding > 0
                      ? "text-amber-700"
                      : "text-emerald-700"
                }
              `}
            >
              {reconciled
                ? formatMoney(
                    invoice.outstandingBalance,
                    currency
                  )
                : "Unverified"}
            </span>
          </div>
        </div>
  
        <button
          type="button"
          onClick={() =>
            onOpenInvoice(invoice.orderId)
          }
          className={`
            ${secondaryButtonClass}
            mt-4 w-full text-[#3654FF]
          `}
        >
          <Eye className="h-4 w-4" />
  
          View Invoice
        </button>
      </article>
    );
  }
  
  // =====================================================
  // PAGINATION
  // =====================================================
  
  function InvoicePagination({
    page,
    pageSize,
    totalRecords,
    totalPages,
    onPageChange,
    onPageSizeChange,
  }) {
    if (totalRecords === 0) {
      return null;
    }
  
    const firstRecord =
      (page - 1) * pageSize + 1;
  
    const lastRecord = Math.min(
      page * pageSize,
      totalRecords
    );
  
    return (
      <div
        className="
          flex flex-col gap-4
          border-t border-slate-200
          px-4 py-4
          sm:flex-row sm:items-center
          sm:justify-between sm:px-5
        "
      >
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-slate-500">
            Showing{" "}
            <strong className="text-slate-700">
              {firstRecord}–{lastRecord}
            </strong>{" "}
            of{" "}
            <strong className="text-slate-700">
              {totalRecords}
            </strong>{" "}
            invoices
          </p>
  
          <select
            value={pageSize}
            onChange={(event) =>
              onPageSizeChange(
                Number(event.target.value)
              )
            }
            aria-label="Invoices per page"
            className="
              rounded-lg border border-slate-200
              bg-white px-2 py-1.5
              text-xs text-slate-600
              outline-none
            "
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option
                key={size}
                value={size}
              >
                {size} per page
              </option>
            ))}
          </select>
        </div>
  
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() =>
              onPageChange(page - 1)
            }
            aria-label="Previous page"
            className="
              rounded-lg border border-slate-200
              bg-white p-2 text-slate-600
              transition hover:bg-slate-50
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
  
          <span className="px-2 text-xs font-medium text-slate-600">
            Page {page} of {totalPages}
          </span>
  
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() =>
              onPageChange(page + 1)
            }
            aria-label="Next page"
            className="
              rounded-lg border border-slate-200
              bg-white p-2 text-slate-600
              transition hover:bg-slate-50
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }
  
  // =====================================================
  // MAIN WHOLESALE INVOICES COMPONENT
  //
  // Uses:
  // useWholesaleInvoices.js
  // WholesaleInvoiceSummaryCards.jsx
  // WholesaleInvoiceDetails.jsx
  //
  // Existing checkout and payment workflows
  // remain independent and unchanged.
  // =====================================================
  
  export default function WholesaleInvoices() {
    // ===================================================
    // API AND INVOICE STATE
    // ===================================================
  
    const {
      invoices,
      summary,
      loading,
      refreshing,
      error,
      lastUpdated,
  
      selectedInvoice,
      selectedOrderId,
      detailsLoading,
      detailsError,
  
      openInvoice,
      closeInvoice,
      refreshInvoices,
      refreshSelectedInvoice,
    } = useWholesaleInvoices({
      enabled: true,
  
      // Avoid unnecessary continuous
      // Supabase database requests.
  
      autoRefresh: false,
    });
  
    // ===================================================
    // SEARCH AND FILTER STATE
    // ===================================================
  
    const [search, setSearch] =
      useState("");
  
    const [paymentMethod, setPaymentMethod] =
      useState("ALL");
  
    const [paymentStatus, setPaymentStatus] =
      useState("ALL");
  
    const [deliveryStatus, setDeliveryStatus] =
      useState("ALL");
  
    const [dateFrom, setDateFrom] =
      useState("");
  
    const [dateTo, setDateTo] =
      useState("");
  
    const [sortOrder, setSortOrder] =
      useState("NEWEST");
  
    // ===================================================
    // PAGINATION STATE
    // ===================================================
  
    const [page, setPage] =
      useState(1);
  
    const [pageSize, setPageSize] =
      useState(DEFAULT_PAGE_SIZE);
  
    // ===================================================
    // VALIDATE DATE FILTER
    // ===================================================
  
    const invalidDateRange =
      Boolean(dateFrom && dateTo) &&
      dateFrom > dateTo;
  
    // ===================================================
    // DETECT ACTIVE FILTERS
    // ===================================================
  
    const hasFilters =
      search.trim() !== "" ||
      paymentMethod !== "ALL" ||
      paymentStatus !== "ALL" ||
      deliveryStatus !== "ALL" ||
      dateFrom !== "" ||
      dateTo !== "" ||
      sortOrder !== "NEWEST";
  
    // ===================================================
    // CLEAR FILTERS
    // ===================================================
  
    function clearFilters() {
      setSearch("");
  
      setPaymentMethod("ALL");
  
      setPaymentStatus("ALL");
  
      setDeliveryStatus("ALL");
  
      setDateFrom("");
  
      setDateTo("");
  
      setSortOrder("NEWEST");
  
      setPage(1);
    }
  
    // ===================================================
    // FILTER INVOICE HISTORY
    //
    // Filtering does not modify original invoice
    // records or backend financial summaries.
    //
    // The summary cards continue to represent
    // the complete authenticated customer history.
    // ===================================================
  
    const filteredInvoices = useMemo(() => {
      if (!Array.isArray(invoices)) {
        return [];
      }
  
      if (invalidDateRange) {
        return [];
      }
  
      const searchText =
        search.trim().toLowerCase();
  
      const searchTerms =
        searchText.split(/\s+/).filter(Boolean);
  
      const filtered = invoices.filter(
        (invoice) => {
          if (!invoice) {
            return false;
          }
  
          // -----------------------------------
          // SEARCH FILTER
          // -----------------------------------
  
          if (searchTerms.length > 0) {
            const searchable =
              searchableInvoiceText(
                invoice
              );
  
            const matchesSearch =
              searchTerms.every(
                (term) =>
                  searchable.includes(term)
              );
  
            if (!matchesSearch) {
              return false;
            }
          }
  
          // -----------------------------------
          // PAYMENT METHOD FILTER
          // -----------------------------------
  
          if (
            paymentMethod !== "ALL" &&
            normalizePaymentMethod(
              invoice.paymentMethod
            ) !== paymentMethod
          ) {
            return false;
          }
  
          // -----------------------------------
          // PAYMENT STATUS FILTER
          // -----------------------------------
  
          if (
            paymentStatus !== "ALL" &&
            invoicePaymentStatus(
              invoice
            ) !== paymentStatus
          ) {
            return false;
          }
  
          // -----------------------------------
          // DELIVERY STATUS FILTER
          // -----------------------------------
  
          if (
            deliveryStatus !== "ALL" &&
            normalizeDeliveryStatus(
              invoice.deliveryStatus
            ) !== deliveryStatus
          ) {
            return false;
          }
  
          // -----------------------------------
          // DATE RANGE FILTER
          //
          // Inclusive start and end dates.
          // -----------------------------------
  
          if (dateFrom || dateTo) {
            const invoiceDate =
              invoiceDateKey(
                invoice.invoiceDate
              );
  
            if (!invoiceDate) {
              return false;
            }
  
            if (
              dateFrom &&
              invoiceDate < dateFrom
            ) {
              return false;
            }
  
            if (
              dateTo &&
              invoiceDate > dateTo
            ) {
              return false;
            }
          }
  
          return true;
        }
      );
  
      // =====================================
      // SORTING
      //
      // Sort a new filtered array.
      //
      // Do not mutate the hook's invoice data.
      // =====================================
  
      return filtered.sort((a, b) => {
        const idA = String(
          a.orderId ?? ""
        );
  
        const idB = String(
          b.orderId ?? ""
        );
  
        // -----------------------------------
        // ORIGINAL INVOICE DATE
        // -----------------------------------
  
        if (
          sortOrder === "NEWEST" ||
          sortOrder === "OLDEST"
        ) {
          const dateA = parseInvoiceDate(
            a.invoiceDate
          )?.getTime();
  
          const dateB = parseInvoiceDate(
            b.invoiceDate
          )?.getTime();
  
          // Unknown dates remain last.
  
          if (
            dateA == null &&
            dateB != null
          ) {
            return 1;
          }
  
          if (
            dateB == null &&
            dateA != null
          ) {
            return -1;
          }
  
          if (
            dateA != null &&
            dateB != null &&
            dateA !== dateB
          ) {
            return sortOrder === "OLDEST"
              ? dateA - dateB
              : dateB - dateA;
          }
  
          return sortOrder === "OLDEST"
            ? idA.localeCompare(
                idB,
                undefined,
                { numeric: true }
              )
            : idB.localeCompare(
                idA,
                undefined,
                { numeric: true }
              );
        }
  
        // -----------------------------------
        // ORIGINAL INVOICE AMOUNT
        // -----------------------------------
  
        if (
          sortOrder === "AMOUNT_HIGH" ||
          sortOrder === "AMOUNT_LOW"
        ) {
          const amountA = numberValue(
            a.totalAmount
          );
  
          const amountB = numberValue(
            b.totalAmount
          );
  
          if (
            amountA === null &&
            amountB !== null
          ) {
            return 1;
          }
  
          if (
            amountB === null &&
            amountA !== null
          ) {
            return -1;
          }
  
          if (
            amountA !== null &&
            amountB !== null &&
            amountA !== amountB
          ) {
            return sortOrder === "AMOUNT_HIGH"
              ? amountB - amountA
              : amountA - amountB;
          }
        }
  
        // -----------------------------------
        // ACTUAL OUTSTANDING BALANCE
        //
        // Unverified balances remain last.
        // -----------------------------------
  
        if (
          sortOrder === "OUTSTANDING_HIGH"
        ) {
          const amountA =
            a.paymentReconciled === true
              ? numberValue(
                  a.outstandingBalance
                )
              : null;
  
          const amountB =
            b.paymentReconciled === true
              ? numberValue(
                  b.outstandingBalance
                )
              : null;
  
          if (
            amountA === null &&
            amountB !== null
          ) {
            return 1;
          }
  
          if (
            amountB === null &&
            amountA !== null
          ) {
            return -1;
          }
  
          if (
            amountA !== null &&
            amountB !== null &&
            amountA !== amountB
          ) {
            return amountB - amountA;
          }
        }
  
        return idB.localeCompare(
          idA,
          undefined,
          {
            numeric: true,
          }
        );
      });
    }, [
      invoices,
      search,
      paymentMethod,
      paymentStatus,
      deliveryStatus,
      dateFrom,
      dateTo,
      sortOrder,
      invalidDateRange,
    ]);
  
    // ===================================================
    // RESET PAGE WHEN FILTERS CHANGE
    // ===================================================
  
    useEffect(() => {
      setPage(1);
    }, [
      search,
      paymentMethod,
      paymentStatus,
      deliveryStatus,
      dateFrom,
      dateTo,
      sortOrder,
      pageSize,
    ]);
  
    // ===================================================
    // PAGINATED INVOICE RESULTS
    // ===================================================
  
    const totalPages = Math.max(
      1,
      Math.ceil(
        filteredInvoices.length /
          pageSize
      )
    );
  
    const currentPage = Math.min(
      Math.max(1, page),
      totalPages
    );
  
    useEffect(() => {
      setPage((previousPage) =>
        Math.min(
          Math.max(1, previousPage),
          totalPages
        )
      );
    }, [totalPages]);
  
    const visibleInvoices = useMemo(() => {
      const start =
        (currentPage - 1) * pageSize;
  
      return filteredInvoices.slice(
        start,
        start + pageSize
      );
    }, [
      filteredInvoices,
      currentPage,
      pageSize,
    ]);
  
    // ===================================================
    // PAGE CHANGE HANDLER
    // ===================================================
  
    function changePage(nextPage) {
      const normalized = Number(nextPage);
  
      if (!Number.isInteger(normalized)) {
        return;
      }
  
      setPage(
        Math.min(
          Math.max(1, normalized),
          totalPages
        )
      );
    }
  
    // ===================================================
    // PAGE SIZE CHANGE HANDLER
    // ===================================================
  
    function changePageSize(size) {
      if (!PAGE_SIZE_OPTIONS.includes(size)) {
        return;
      }
  
      setPageSize(size);
  
      setPage(1);
    }
  
    // ===================================================
    // MANUAL REFRESH
    // ===================================================
  
    function handleRefresh() {
      if (loading || refreshing) {
        return;
      }
  
      void refreshInvoices();
    }
  
    // ===================================================
    // VIEW INDIVIDUAL INVOICE
    //
    // Retrieve complete invoice details
    // instead of using an incomplete list row.
    // ===================================================
  
    function handleOpenInvoice(orderId) {
      void openInvoice(orderId);
    }
  
    // ===================================================
    // DISPLAY STATE
    // ===================================================
  
    const totalInvoices =
      Array.isArray(invoices)
        ? invoices.length
        : 0;
  
    const summaryLoading =
      loading && !summary;
  
    const invoiceModalOpen =
      selectedOrderId !== null;
  
    const updatedLabel =
      formatLastUpdated(lastUpdated);
  
    const initialLoadFailed =
      Boolean(error) &&
      !loading &&
      !lastUpdated;
  
    const showingPreviousData =
      Boolean(error) &&
      Boolean(lastUpdated);
  
    const productSearchAvailable =
      Array.isArray(invoices) &&
      invoices.some(
        (invoice) =>
          Array.isArray(invoice?.items) &&
          invoice.items.length > 0
      );
  
    // ===================================================
    // MAIN USER INTERFACE
    // ===================================================
  
    return (
      <div className="min-w-0 space-y-5">
        {/* ============================================= */}
        {/* 1. WHOLESALE INVOICE PAGE HEADER              */}
        {/* ============================================= */}
  
        <section
          className="
            rounded-2xl border border-slate-200
            bg-white p-5 shadow-sm sm:p-6
          "
        >
          <div
            className="
              flex flex-col justify-between
              gap-4 sm:flex-row sm:items-start
            "
          >
            <div className="flex min-w-0 items-start gap-4">
              <div
                className="
                  flex h-12 w-12 shrink-0
                  items-center justify-center
                  rounded-2xl bg-blue-50
                  text-[#3654FF]
                "
              >
                <ReceiptText className="h-6 w-6" />
              </div>
  
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-[#17265B] sm:text-2xl">
                  Wholesale Invoices
                </h2>
  
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  View your wholesale purchase invoices,
                  confirmed payment information and original
                  order details.
                </p>
  
                {updatedLabel && (
                  <p className="mt-2 text-xs text-slate-400">
                    Last updated: {updatedLabel}
                  </p>
                )}
              </div>
            </div>
  
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className={primaryButtonClass}
            >
              <RefreshCw
                className={`
                  h-4 w-4
                  ${
                    loading || refreshing
                      ? "animate-spin"
                      : ""
                  }
                `}
              />
  
              {refreshing
                ? "Refreshing..."
                : "Refresh Invoices"}
            </button>
          </div>
  
          {/* READ-ONLY INVOICE INFORMATION */}
  
          <div
            className="
              mt-5 flex items-start gap-3
              rounded-xl border border-blue-100
              bg-blue-50/70 p-4
            "
          >
            <Info
              className="
                mt-0.5 h-5 w-5 shrink-0
                text-[#3654FF]
              "
            />
  
            <p className="text-sm leading-relaxed text-blue-900">
              Invoices display recorded purchase and payment
              information. Open an invoice to view its details,
              download a PDF or print it. Payments continue to
              be handled through the existing payment workflows.
            </p>
          </div>
        </section>
  
        {/* ============================================= */}
        {/* 2. ACTUAL FINANCIAL SUMMARY CARDS             */}
        {/* ============================================= */}
  
        <WholesaleInvoiceSummaryCards
          summary={summary}
          loading={summaryLoading}
        />
  
        {/* ============================================= */}
        {/* 3. API ERROR                                  */}
        {/* ============================================= */}
  
        {error && (
          <div
            className="
              flex flex-col justify-between
              gap-4 rounded-2xl
              border border-red-200
              bg-red-50 p-4
              sm:flex-row sm:items-center
            "
            role="alert"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="
                  mt-0.5 h-5 w-5 shrink-0
                  text-red-600
                "
              />
  
              <div>
                <p className="text-sm font-semibold text-red-800">
                  Unable to refresh invoice information
                </p>
  
                <p className="mt-1 text-sm leading-relaxed text-red-700">
                  {error}
                </p>
  
                {showingPreviousData && (
                  <p className="mt-2 text-xs text-red-600">
                    Previously retrieved information is
                    displayed and may no longer reflect
                    the latest confirmed payments.
                  </p>
                )}
              </div>
            </div>
  
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="
                inline-flex shrink-0 items-center
                justify-center gap-2 rounded-xl
                border border-red-200 bg-white
                px-4 py-2.5 text-sm font-semibold
                text-red-700 transition
                hover:bg-red-100
                disabled:opacity-50
              "
            >
              <RefreshCw
                className={`
                  h-4 w-4
                  ${refreshing ? "animate-spin" : ""}
                `}
              />
  
              Try Again
            </button>
          </div>
        )}
  
        {/* ============================================= */}
        {/* 4. INITIAL LOADING                            */}
        {/* ============================================= */}
  
        {loading ? (
          <InvoiceLoadingState />
        ) : initialLoadFailed ? (
          <div
            className="
              rounded-2xl border border-slate-200
              bg-white p-8 text-center
            "
          >
            <ReceiptText className="mx-auto h-10 w-10 text-slate-300" />
  
            <h3 className="mt-3 font-semibold text-slate-800">
              Invoice history unavailable
            </h3>
  
            <p className="mt-2 text-sm text-slate-500">
              Resolve the displayed error and try again.
            </p>
          </div>
        ) : (
          <>
            {/* ========================================= */}
            {/* 5. SEARCH AND FILTERS                     */}
            {/* ========================================= */}
  
            <section
              className="
                rounded-2xl border border-slate-200
                bg-white p-5 shadow-sm
              "
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Filter className="h-5 w-5 text-[#3654FF]" />
  
                  <h3 className="text-sm font-bold text-slate-900">
                    Search and Filter Invoices
                  </h3>
                </div>
  
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="
                      inline-flex items-center
                      gap-1.5 text-xs font-semibold
                      text-[#3654FF]
                      hover:text-blue-700
                    "
                  >
                    <X className="h-4 w-4" />
  
                    Clear Filters
                  </button>
                )}
              </div>
  
              {/* SEARCH INPUT */}
  
              <div className="relative">
                <Search
                  className="
                    pointer-events-none absolute
                    left-3 top-1/2 h-5 w-5
                    -translate-y-1/2
                    text-slate-400
                  "
                />
  
                <input
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder={
                    productSearchAvailable
                      ? "Search invoice number, order ID, shop or product..."
                      : "Search invoice number, order ID or shop..."
                  }
                  aria-label="Search wholesale invoices"
                  className={`
                    ${inputClass}
                    pl-11
                  `}
                />
              </div>
  
              {/* FILTER SELECTIONS */}
  
              <div
                className="
                  mt-4 grid grid-cols-1 gap-4
                  sm:grid-cols-2 xl:grid-cols-4
                "
              >
                {/* PAYMENT METHOD */}
  
                <label className="block min-w-0">
                  <span className="mb-2 block text-xs font-semibold text-slate-600">
                    Payment Method
                  </span>
  
                  <select
                    value={paymentMethod}
                    onChange={(event) =>
                      setPaymentMethod(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    {PAYMENT_METHOD_OPTIONS.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      )
                    )}
                  </select>
                </label>
  
                {/* PAYMENT STATUS */}
  
                <label className="block min-w-0">
                  <span className="mb-2 block text-xs font-semibold text-slate-600">
                    Payment Status
                  </span>
  
                  <select
                    value={paymentStatus}
                    onChange={(event) =>
                      setPaymentStatus(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    {PAYMENT_STATUS_OPTIONS.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      )
                    )}
                  </select>
                </label>
  
                {/* DELIVERY STATUS */}
  
                <label className="block min-w-0">
                  <span className="mb-2 block text-xs font-semibold text-slate-600">
                    Delivery Status
                  </span>
  
                  <select
                    value={deliveryStatus}
                    onChange={(event) =>
                      setDeliveryStatus(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    {DELIVERY_STATUS_OPTIONS.map(
                      (option) => (
                        <option
                          key={option.value}
                          value={option.value}
                        >
                          {option.label}
                        </option>
                      )
                    )}
                  </select>
                </label>
  
                {/* SORTING */}
  
                <label className="block min-w-0">
                  <span className="mb-2 block text-xs font-semibold text-slate-600">
                    Sort By
                  </span>
  
                  <select
                    value={sortOrder}
                    onChange={(event) =>
                      setSortOrder(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    <option value="NEWEST">
                      Newest First
                    </option>
  
                    <option value="OLDEST">
                      Oldest First
                    </option>
  
                    <option value="AMOUNT_HIGH">
                      Invoice Amount: High to Low
                    </option>
  
                    <option value="AMOUNT_LOW">
                      Invoice Amount: Low to High
                    </option>
  
                    <option value="OUTSTANDING_HIGH">
                      Highest Outstanding Balance
                    </option>
                  </select>
                </label>
              </div>
  
              {/* DATE FILTERS */}
  
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block min-w-0">
                  <span
                    className="
                      mb-2 flex items-center
                      gap-2 text-xs font-semibold
                      text-slate-600
                    "
                  >
                    <CalendarDays className="h-4 w-4 text-slate-400" />
  
                    From Date
                  </span>
  
                  <input
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={(event) =>
                      setDateFrom(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />
                </label>
  
                <label className="block min-w-0">
                  <span
                    className="
                      mb-2 flex items-center
                      gap-2 text-xs font-semibold
                      text-slate-600
                    "
                  >
                    <CalendarDays className="h-4 w-4 text-slate-400" />
  
                    To Date
                  </span>
  
                  <input
                    type="date"
                    value={dateTo}
                    min={dateFrom || undefined}
                    onChange={(event) =>
                      setDateTo(
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />
                </label>
              </div>
  
              {invalidDateRange && (
                <div
                  className="
                    mt-4 flex items-center gap-2
                    rounded-xl bg-red-50 p-3
                    text-sm text-red-700
                  "
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
  
                  The From Date must not be later
                  than the To Date.
                </div>
              )}
  
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Filters apply to the invoice history below.
                Summary cards represent your complete
                invoice history.
              </p>
            </section>
  
            {/* ========================================= */}
            {/* 6. INVOICE HISTORY                        */}
            {/* ========================================= */}
  
            <section
              className="
                overflow-hidden rounded-2xl
                border border-slate-200 bg-white
                shadow-sm
              "
              aria-busy={refreshing}
            >
              <div
                className="
                  flex flex-wrap items-center
                  justify-between gap-3
                  border-b border-slate-200
                  px-5 py-4
                "
              >
                <div>
                  <h3 className="text-base font-bold text-[#17265B]">
                    Invoice History
                  </h3>
  
                  <p className="mt-1 text-xs text-slate-500">
                    {filteredInvoices.length} of{" "}
                    {totalInvoices} invoices
                  </p>
                </div>
  
                {refreshing && (
                  <span className="flex items-center gap-2 text-xs font-medium text-[#3654FF]">
                    <Loader2 className="h-4 w-4 animate-spin" />
  
                    Updating...
                  </span>
                )}
              </div>
  
              {filteredInvoices.length === 0 ? (
                <InvoiceEmptyState
                  hasFilters={hasFilters}
                  onClearFilters={clearFilters}
                />
              ) : (
                <>
                  {/* =================================== */}
                  {/* DESKTOP INVOICE TABLE               */}
                  {/* =================================== */}
  
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[1150px] text-left">
                      <thead className="border-b border-slate-200 bg-slate-50">
                        <tr>
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Invoice Number
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Date
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Payment Method
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-right text-xs font-semibold text-slate-600">
                            Invoice Total
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-right text-xs font-semibold text-slate-600">
                            Confirmed Paid
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-right text-xs font-semibold text-slate-600">
                            Outstanding
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Payment Status
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Delivery Status
                          </th>
  
                          <th className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-slate-600">
                            Actions
                          </th>
                        </tr>
                      </thead>
  
                      <tbody className="divide-y divide-slate-100">
                        {visibleInvoices.map(
                          (invoice) => (
                            <InvoiceTableRow
                              key={invoice.orderId}
                              invoice={invoice}
                              onOpenInvoice={
                                handleOpenInvoice
                              }
                            />
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
  
                  {/* =================================== */}
                  {/* MOBILE INVOICE CARDS                */}
                  {/* =================================== */}
  
                  <div className="grid grid-cols-1 gap-3 bg-slate-50/50 p-4 md:grid-cols-2 lg:hidden">
                    {visibleInvoices.map(
                      (invoice) => (
                        <MobileInvoiceCard
                          key={invoice.orderId}
                          invoice={invoice}
                          onOpenInvoice={
                            handleOpenInvoice
                          }
                        />
                      )
                    )}
                  </div>
  
                  {/* =================================== */}
                  {/* PAGINATION                          */}
                  {/* =================================== */}
  
                  <InvoicePagination
                    page={currentPage}
                    pageSize={pageSize}
                    totalRecords={
                      filteredInvoices.length
                    }
                    totalPages={totalPages}
                    onPageChange={changePage}
                    onPageSizeChange={
                      changePageSize
                    }
                  />
                </>
              )}
            </section>
  
            {/* ========================================= */}
            {/* 7. PAYMENT INFORMATION NOTICE            */}
            {/* ========================================= */}
  
            <section
              className="
                grid grid-cols-1 gap-3
                md:grid-cols-2
              "
            >
              <div
                className="
                  flex items-start gap-3
                  rounded-2xl border
                  border-slate-200 bg-white p-4
                "
              >
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <CircleCheck className="h-5 w-5 text-emerald-600" />
                </div>
  
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">
                    Confirmed Payment Records
                  </h4>
  
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Cash payments are recorded when received.
                    Bank transfers require Admin verification,
                    and cheque payments are confirmed after
                    clearance.
                  </p>
                </div>
              </div>
  
              <div
                className="
                  flex items-start gap-3
                  rounded-2xl border
                  border-slate-200 bg-white p-4
                "
              >
                <div className="rounded-xl bg-blue-50 p-2.5">
                  <Wallet className="h-5 w-5 text-[#3654FF]" />
                </div>
  
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">
                    Wholesale Payment Requirements
                  </h4>
  
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Cash, bank transfer and cheque orders
                    require full outstanding payment using
                    the selected method. Partial cash
                    payments are permitted only for credit
                    orders.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
  
        {/* ============================================= */}
        {/* 8. INDIVIDUAL INVOICE DETAILS MODAL           */}
        {/* ============================================= */}
  
        <WholesaleInvoiceDetails
          open={invoiceModalOpen}
          invoice={selectedInvoice}
          orderId={selectedOrderId}
          loading={detailsLoading}
          error={detailsError}
          onClose={closeInvoice}
          onRefresh={refreshSelectedInvoice}
        />
      </div>
    );
  }