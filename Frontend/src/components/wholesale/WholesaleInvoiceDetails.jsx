import {
    useEffect,
    useId,
    useRef,
    useState,
  } from "react";
  
  import { createPortal } from "react-dom";
  
  import {
    X,
    ReceiptText,
    Download,
    Printer,
    Eye,
    RefreshCw,
    Loader2,
    AlertCircle,
    AlertTriangle,
    UserRound,
    Store,
    MapPin,
    Truck,
    Package,
    Wallet,
    CircleCheck,
    Clock3,
    Info,
  } from "lucide-react";
  
  import {
    downloadWholesaleInvoicePdf,
    previewWholesaleInvoicePdf,
    printWholesaleInvoicePdf,
  } from "../../utils/wholesaleInvoicePdf";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const TIME_ZONE = "Asia/Colombo";
  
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
  // VALUE FORMATTING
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
  
  function formatQuantity(value) {
    const quantity = numberValue(value);
  
    if (
      quantity === null ||
      quantity <= 0 ||
      !Number.isInteger(quantity)
    ) {
      return "—";
    }
  
    return quantity.toLocaleString("en-LK");
  }
  
  // =====================================================
  // DATE FORMATTING
  //
  // Original invoice date is preserved.
  // Missing dates are not replaced with today.
  // =====================================================
  
  function formatInvoiceDate(value) {
    if (!value) {
      return "—";
    }
  
    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      const [year, month, day] =
        value.split("-");
  
      return `${day}/${month}/${year}`;
    }
  
    let dateValue = value;
  
    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(
        value
      )
    ) {
      dateValue = `${value}+05:30`;
    }
  
    const date = new Date(dateValue);
  
    if (Number.isNaN(date.getTime())) {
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
  
  // =====================================================
  // ADDRESS FORMATTING
  // =====================================================
  
  function formatAddress(address) {
    if (typeof address === "string") {
      return safeText(address);
    }
  
    if (
      !address ||
      typeof address !== "object"
    ) {
      return "—";
    }
  
    const parts = [
      address.streetAddress ||
        address.address ||
        address.addressLine1,
  
      address.addressLine2,
  
      address.city,
  
      address.province ||
        address.state,
  
      address.postalCode,
  
      address.country,
    ]
      .map((part) => safeText(part, ""))
      .filter(Boolean);
  
    return [...new Set(parts)].join(", ") || "—";
  }
  
  // =====================================================
  // PAYMENT METHOD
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
  // GENERAL STATUS DISPLAY
  // =====================================================
  
  function statusLabel(value) {
    const status = safeText(value, "")
      .toUpperCase();
  
    const labels = {
      PLACED: "Placed",
      WAITING: "Waiting",
      ASSIGNED: "Processing",
      PROCESSING: "Processing",
      IN_TRANSIT: "On the Way",
      ON_THE_WAY: "On the Way",
      DELIVERED: "Delivered",
      COMPLETED: "Completed",
      CANCELLED: "Cancelled",
      CANCELED: "Cancelled",
      REJECTED: "Rejected",
      PAID: "Paid",
      PARTIALLY_PAID: "Partially Paid",
      PENDING: "Pending",
      PENDING_REVIEW: "Awaiting Review",
      APPROVED: "Awaiting Clearance",
      CONFIRMED: "Confirmed",
      OVERPAID: "Overpaid",
      UNVERIFIED: "Unverified",
    };
  
    return (
      labels[status] ||
      status.replace(/_/g, " ") ||
      "Unavailable"
    );
  }
  
  // =====================================================
  // STATUS BADGE
  // =====================================================
  
  function StatusBadge({ status }) {
    const normalized = safeText(
      status,
      ""
    ).toUpperCase();
  
    let className =
      "bg-slate-100 text-slate-600";
  
    if (
      [
        "PAID",
        "CONFIRMED",
        "DELIVERED",
        "COMPLETED",
      ].includes(normalized)
    ) {
      className =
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
      className =
        "bg-amber-50 text-amber-700";
    } else if (
      [
        "REJECTED",
        "CANCELLED",
        "CANCELED",
        "OVERPAID",
      ].includes(normalized)
    ) {
      className =
        "bg-red-50 text-red-700";
    } else if (
      [
        "PLACED",
        "PROCESSING",
        "ASSIGNED",
        "IN_TRANSIT",
        "ON_THE_WAY",
      ].includes(normalized)
    ) {
      className =
        "bg-blue-50 text-blue-700";
    }
  
    return (
      <span
        className={`
          inline-flex items-center rounded-full
          px-3 py-1 text-xs font-semibold
          ${className}
        `}
      >
        {statusLabel(status)}
      </span>
    );
  }
  
  // =====================================================
  // PAYMENT REQUIREMENTS
  //
  // Informational only.
  // All actual payment operations remain in the
  // existing wholesale payment components.
  // =====================================================
  
  function paymentTerms(method) {
    switch (normalizePaymentMethod(method)) {
      case "CASH":
        return (
          "The full outstanding amount must be paid " +
          "using cash. Partial payments are not " +
          "permitted for cash orders."
        );
  
      case "BANK_TRANSFER":
        return (
          "The full outstanding amount must be paid " +
          "through bank transfer after delivery. " +
          "Upload the bank slip through My Orders. " +
          "Payment is confirmed after Admin verification."
        );
  
      case "CHEQUE":
        return (
          "The full outstanding amount must be paid " +
          "using cheque. Payment is confirmed only " +
          "after Admin confirmation of cheque clearance."
        );
  
      case "CREDIT":
        return (
          "Partial cash payments may be made to the " +
          "authorized Sales Manager. The remaining " +
          "amount is recorded as outstanding credit."
        );
  
      default:
        return "";
    }
  }
  
  // =====================================================
  // INFORMATION FIELD
  // =====================================================
  
  function InfoField({ label, children }) {
    return (
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">
          {label}
        </p>
  
        <div className="mt-1 break-words text-sm font-medium text-slate-800">
          {children}
        </div>
      </div>
    );
  }
  
  // =====================================================
  // INFORMATION SECTION
  // =====================================================
  
  function InformationSection({
    title,
    icon: Icon,
    children,
  }) {
    return (
      <section
        className="
          rounded-2xl border border-slate-200
          bg-white p-5
        "
      >
        <div className="mb-4 flex items-center gap-2">
          <Icon
            className="h-5 w-5 text-[#3654FF]"
          />
  
          <h3 className="text-sm font-bold text-slate-900">
            {title}
          </h3>
        </div>
  
        {children}
      </section>
    );
  }
  
  // =====================================================
  // FINANCIAL TOTAL ROW
  // =====================================================
  
  function TotalRow({
    label,
    value,
    valueClass = "text-slate-800",
    emphasized = false,
  }) {
    return (
      <div
        className={`
          flex items-start justify-between
          gap-4 py-2
          ${
            emphasized
              ? "border-t border-slate-200 pt-4"
              : ""
          }
        `}
      >
        <span
          className={`
            text-sm
            ${
              emphasized
                ? "font-bold text-slate-900"
                : "text-slate-600"
            }
          `}
        >
          {label}
        </span>
  
        <span
          className={`
            text-right break-words
            ${
              emphasized
                ? "text-lg font-bold"
                : "text-sm font-semibold"
            }
            ${valueClass}
          `}
        >
          {value}
        </span>
      </div>
    );
  }
  
  // =====================================================
  // COMPLETE INVOICE CONTENT
  // =====================================================
  
  function InvoiceContent({ invoice }) {
    const currency =
      safeText(invoice.currency, "LKR");
  
    const reconciled =
      invoice.paymentReconciled === true;
  
    const items = Array.isArray(invoice.items)
      ? invoice.items
      : [];
  
    const outstanding = numberValue(
      invoice.outstandingBalance
    );
  
    const overpaid = numberValue(
      invoice.overpaidAmount
    );
  
    const actualPaymentStatus = reconciled
      ? invoice.paymentStatus
      : "UNVERIFIED";
  
    const terms = paymentTerms(
      invoice.paymentMethod
    );
  
    const backendNote = safeText(
      invoice.paymentNote,
      ""
    );
  
    return (
      <div className="space-y-5">
        {/* ===================================== */}
        {/* INVOICE HEADER                       */}
        {/* ===================================== */}
  
        <div
          className="
            rounded-2xl border border-slate-200
            bg-white p-5 sm:p-6
          "
        >
          <div
            className="
              flex flex-col justify-between gap-4
              sm:flex-row sm:items-start
            "
          >
            <div>
              <h3 className="text-2xl font-extrabold tracking-tight text-[#17265B]">
                SEVENTEEN
              </h3>
  
              <p className="mt-1 text-sm font-semibold tracking-widest text-slate-500">
                ICE CREAM
              </p>
  
              <p className="mt-3 text-sm text-slate-500">
                Wholesale purchase invoice
              </p>
            </div>
  
            <div className="sm:text-right">
              <p className="break-all text-lg font-bold text-[#17265B]">
                {safeText(invoice.invoiceNumber)}
              </p>
  
              <p className="mt-1 text-sm text-slate-500">
                Invoice Date:{" "}
                {formatInvoiceDate(
                  invoice.invoiceDate
                )}
              </p>
  
              <div className="mt-3">
                <StatusBadge
                  status={actualPaymentStatus}
                />
              </div>
            </div>
          </div>
  
          <div className="mt-5 h-1 rounded-full bg-[#3654FF]" />
  
          <div
            className="
              mt-5 grid grid-cols-1 gap-4
              sm:grid-cols-2 lg:grid-cols-4
            "
          >
            <InfoField label="Order ID">
              #{safeText(invoice.orderId)}
            </InfoField>
  
            <InfoField label="Invoice Type">
              {safeText(
                invoice.invoiceType
              ).replace(/_/g, " ")}
            </InfoField>
  
            <InfoField label="Payment Method">
              {paymentMethodLabel(
                invoice.paymentMethod
              )}
            </InfoField>
  
            <InfoField label="Purchase Order Number">
              {safeText(
                invoice.purchaseOrderNumber
              )}
            </InfoField>
          </div>
        </div>
  
        {/* ===================================== */}
        {/* CUSTOMER AND DELIVERY INFORMATION    */}
        {/* ===================================== */}
  
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InformationSection
            title="Customer Information"
            icon={UserRound}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoField label="Customer Name">
                {safeText(invoice.customerName)}
              </InfoField>
  
              <InfoField label="Shop Name">
                <span className="flex items-start gap-2">
                  <Store className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
  
                  {safeText(invoice.shopName)}
                </span>
              </InfoField>
  
              <InfoField label="Email Address">
                {safeText(invoice.email)}
              </InfoField>
  
              <InfoField label="Phone Number">
                {safeText(invoice.phone)}
              </InfoField>
  
              <div className="sm:col-span-2">
                <InfoField label="Billing Address">
                  {formatAddress(
                    invoice.billingAddress
                  )}
                </InfoField>
              </div>
            </div>
          </InformationSection>
  
          <InformationSection
            title="Delivery Information"
            icon={Truck}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InfoField label="Order Status">
                <StatusBadge
                  status={invoice.orderStatus}
                />
              </InfoField>
  
              <InfoField label="Delivery Status">
                <StatusBadge
                  status={invoice.deliveryStatus}
                />
              </InfoField>
  
              <InfoField label="Assigned Vehicle">
                {safeText(
                  invoice.vehicleNumber,
                  "Not assigned"
                )}
              </InfoField>
  
              <InfoField label="Order Number">
                #{safeText(invoice.orderId)}
              </InfoField>
  
              <div className="sm:col-span-2">
                <InfoField label="Delivery Address">
                  <span className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
  
                    {formatAddress(
                      invoice.deliveryAddress
                    )}
                  </span>
                </InfoField>
              </div>
            </div>
          </InformationSection>
        </div>
  
        {/* ===================================== */}
        {/* ORIGINAL ORDERED PRODUCTS            */}
        {/* ===================================== */}
  
        <section
          className="
            overflow-hidden rounded-2xl
            border border-slate-200 bg-white
          "
        >
          <div
            className="
              flex items-center justify-between
              gap-3 border-b border-slate-100 p-5
            "
          >
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-[#3654FF]" />
  
              <h3 className="text-sm font-bold text-slate-900">
                Ordered Products
              </h3>
            </div>
  
            <span className="text-xs text-slate-500">
              {items.length} product lines
            </span>
          </div>
  
          {items.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Product details are unavailable for this invoice.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#17265B] text-white">
                  <tr>
                    <th className="px-4 py-3 font-semibold">
                      #
                    </th>
  
                    <th className="px-4 py-3 font-semibold">
                      Product
                    </th>
  
                    <th className="px-4 py-3 font-semibold">
                      Size
                    </th>
  
                    <th className="px-4 py-3 font-semibold">
                      Flavour
                    </th>
  
                    <th className="px-4 py-3 text-center font-semibold">
                      Qty
                    </th>
  
                    <th className="px-4 py-3 text-right font-semibold">
                      Unit Price
                    </th>
  
                    <th className="px-4 py-3 text-right font-semibold">
                      Amount
                    </th>
                  </tr>
                </thead>
  
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, index) => (
                    <tr
                      key={`${item?.productId}-${item?.flavour}-${index}`}
                      className="
                        odd:bg-white even:bg-slate-50
                        transition hover:bg-blue-50/30
                      "
                    >
                      <td className="px-4 py-4 text-slate-500">
                        {index + 1}
                      </td>
  
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-800">
                          {safeText(
                            item?.productName,
                            safeText(item?.productId)
                          )}
                        </p>
  
                        {item?.productId && (
                          <p className="mt-1 text-xs text-slate-400">
                            {safeText(item.productId)}
                          </p>
                        )}
                      </td>
  
                      <td className="px-4 py-4 text-slate-600">
                        {safeText(item?.size)}
                      </td>
  
                      <td className="px-4 py-4 text-slate-600">
                        {safeText(item?.flavour)}
                      </td>
  
                      <td className="px-4 py-4 text-center font-medium text-slate-700">
                        {formatQuantity(
                          item?.quantity
                        )}
                      </td>
  
                      <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
                        {formatMoney(
                          item?.unitPrice,
                          currency
                        )}
                      </td>
  
                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-slate-900">
                        {formatMoney(
                          item?.lineTotal,
                          currency
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
  
          <div className="border-t border-slate-100 px-5 py-3">
            <p className="text-xs text-slate-500">
              Product prices and line totals are retrieved
              from the original saved wholesale order.
            </p>
          </div>
        </section>
  
        {/* ===================================== */}
        {/* PAYMENT INFORMATION AND ACTUAL TOTALS */}
        {/* ===================================== */}
  
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <InformationSection
            title="Payment Information"
            icon={Wallet}
          >
            <div className="space-y-4">
              <InfoField label="Selected Payment Method">
                {paymentMethodLabel(
                  invoice.paymentMethod
                )}
              </InfoField>
  
              <InfoField label="Current Payment Status">
                <StatusBadge
                  status={actualPaymentStatus}
                />
              </InfoField>
  
              {/* ACTUAL PAYMENT VERIFICATION STATUS */}
  
              {reconciled ? (
                <div
                  className="
                    flex items-start gap-3
                    rounded-xl border border-emerald-100
                    bg-emerald-50 p-4
                  "
                >
                  <CircleCheck
                    className="
                      mt-0.5 h-5 w-5 shrink-0
                      text-emerald-600
                    "
                  />
  
                  <div>
                    <p className="text-sm font-semibold text-emerald-800">
                      Payment records reconciled
                    </p>
  
                    <p className="mt-1 text-xs leading-relaxed text-emerald-700">
                      Displayed payment amounts are based on
                      confirmed payment records. This does not
                      necessarily mean the invoice is fully paid.
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  className="
                    flex items-start gap-3
                    rounded-xl border border-amber-200
                    bg-amber-50 p-4
                  "
                >
                  <AlertTriangle
                    className="
                      mt-0.5 h-5 w-5 shrink-0
                      text-amber-600
                    "
                  />
  
                  <div>
                    <p className="text-sm font-semibold text-amber-900">
                      Payment information unverified
                    </p>
  
                    <p className="mt-1 text-xs leading-relaxed text-amber-800">
                      Confirmed payment details are currently
                      unavailable. Refresh the invoice to try again.
                    </p>
                  </div>
                </div>
              )}
  
              {/* SELECTED PAYMENT METHOD REQUIREMENTS */}
  
              {terms && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold text-slate-800">
                    Payment Requirements
                  </p>
  
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {terms}
                  </p>
                </div>
              )}
  
              {/* ACTUAL BACKEND PAYMENT NOTE */}
  
              {backendNote && (
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
  
                  <p className="break-words text-xs leading-relaxed text-slate-500">
                    {backendNote}
                  </p>
                </div>
              )}
  
              <p className="text-xs leading-relaxed text-slate-500">
                Payment operations remain available through
                the existing My Orders and Sales Manager
                payment workflows.
              </p>
            </div>
          </InformationSection>
  
          <InformationSection
            title="Invoice Totals"
            icon={ReceiptText}
          >
            {/* NO FRONTEND FINANCIAL CALCULATIONS */}
  
            <TotalRow
              label="Product Subtotal"
              value={formatMoney(
                invoice.productSubtotal,
                currency
              )}
            />
  
            <TotalRow
              label="Delivery Charge"
              value={formatMoney(
                invoice.deliveryCharge,
                currency
              )}
            />
  
            <TotalRow
              label="Tax Amount"
              value={formatMoney(
                invoice.taxAmount,
                currency
              )}
            />
  
            <TotalRow
              label="Invoice Total"
              value={formatMoney(
                invoice.totalAmount,
                currency
              )}
              valueClass="text-[#17265B]"
              emphasized
            />
  
            <div className="my-3 border-t border-slate-200" />
  
            <TotalRow
              label="Confirmed Payments"
              value={
                reconciled
                  ? formatMoney(
                      invoice.paidAmount,
                      currency
                    )
                  : "Unverified"
              }
              valueClass={
                reconciled
                  ? "text-emerald-700"
                  : "text-slate-500"
              }
            />
  
            <TotalRow
              label="Outstanding Balance"
              value={
                reconciled
                  ? formatMoney(
                      invoice.outstandingBalance,
                      currency
                    )
                  : "Unverified"
              }
              valueClass={
                !reconciled ||
                outstanding === null
                  ? "text-slate-500"
                  : outstanding > 0
                    ? "text-amber-700"
                    : "text-emerald-700"
              }
            />
  
            {reconciled &&
              overpaid !== null &&
              overpaid > 0 && (
                <TotalRow
                  label="Overpaid Amount"
                  value={formatMoney(
                    invoice.overpaidAmount,
                    currency
                  )}
                  valueClass="text-red-700"
                />
              )}
  
            <div
              className="
                mt-4 flex flex-wrap items-center
                justify-between gap-3
                rounded-xl bg-slate-50 p-4
              "
            >
              <span className="text-sm font-semibold text-slate-700">
                Payment Status
              </span>
  
              <StatusBadge
                status={actualPaymentStatus}
              />
            </div>
  
            {reconciled &&
              outstanding !== null &&
              outstanding > 0 && (
                <div className="mt-4 flex items-start gap-2 text-xs text-amber-700">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
  
                  <span>
                    This invoice has an outstanding payment balance.
                  </span>
                </div>
              )}
          </InformationSection>
        </div>
  
        {/* ===================================== */}
        {/* INVOICE FOOTER                       */}
        {/* ===================================== */}
  
        <div
          className="
            rounded-xl border border-slate-200
            bg-slate-50 p-4 text-center
          "
        >
          <p className="text-sm font-semibold text-[#17265B]">
            Thank you for your business.
          </p>
  
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            This order-based invoice does not by itself
            confirm delivery or full payment.
          </p>
        </div>
      </div>
    );
  }
  
  // =====================================================
  // WHOLESALE INVOICE DETAILS MODAL
  //
  // Props:
  //
  // open
  // invoice
  // orderId
  // loading
  // error
  // onClose
  // onRefresh
  //
  // Supports:
  // - Loading and error states.
  // - Escape key closing.
  // - Keyboard focus management.
  // - Body scroll locking.
  // - PDF downloading, previewing and printing.
  // =====================================================
  
  export default function WholesaleInvoiceDetails({
    open = false,
    invoice = null,
    orderId = null,
    loading = false,
    error = "",
    onClose,
    onRefresh,
  }) {
    const titleId = useId();
  
    const dialogRef = useRef(null);
  
    const closeButtonRef = useRef(null);
  
    const onCloseRef = useRef(onClose);
  
    const [pdfError, setPdfError] =
      useState("");
  
    const [pdfAction, setPdfAction] =
      useState("");
  
    useEffect(() => {
      onCloseRef.current = onClose;
    }, [onClose]);
  
    // Clear previous PDF errors when switching invoices.
  
    useEffect(() => {
      setPdfError("");
      setPdfAction("");
    }, [
      open,
      orderId,
      invoice?.invoiceNumber,
    ]);
  
    // ===================================================
    // MODAL KEYBOARD AND SCROLL MANAGEMENT
    // ===================================================
  
    useEffect(() => {
      if (
        !open ||
        typeof document === "undefined"
      ) {
        return undefined;
      }
  
      const previousFocus =
        document.activeElement;
  
      const previousOverflow =
        document.body.style.overflow;
  
      document.body.style.overflow =
        "hidden";
  
      closeButtonRef.current?.focus();
  
      function handleKeyDown(event) {
        if (event.key === "Escape") {
          event.preventDefault();
  
          onCloseRef.current?.();
  
          return;
        }
  
        if (event.key !== "Tab") {
          return;
        }
  
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll(
            [
              "button:not([disabled])",
              "a[href]",
              "input:not([disabled])",
              "select:not([disabled])",
              "textarea:not([disabled])",
              '[tabindex]:not([tabindex="-1"])',
            ].join(",")
          ) || []
        ).filter(
          (element) =>
            element.getClientRects().length > 0
        );
  
        if (focusable.length === 0) {
          event.preventDefault();
  
          dialogRef.current?.focus();
  
          return;
        }
  
        const first = focusable[0];
  
        const last =
          focusable[focusable.length - 1];
  
        const active = document.activeElement;
  
        if (
          !dialogRef.current?.contains(active)
        ) {
          event.preventDefault();
  
          if (event.shiftKey) {
            last.focus();
          } else {
            first.focus();
          }
  
          return;
        }
  
        if (
          event.shiftKey &&
          active === first
        ) {
          event.preventDefault();
  
          last.focus();
        } else if (
          !event.shiftKey &&
          active === last
        ) {
          event.preventDefault();
  
          first.focus();
        }
      }
  
      document.addEventListener(
        "keydown",
        handleKeyDown
      );
  
      return () => {
        document.body.style.overflow =
          previousOverflow;
  
        document.removeEventListener(
          "keydown",
          handleKeyDown
        );
  
        if (
          previousFocus?.isConnected &&
          typeof previousFocus.focus ===
            "function"
        ) {
          previousFocus.focus();
        }
      };
    }, [open]);
  
    // ===================================================
    // PDF ACTIONS
    //
    // Use the full individual invoice response.
    // Execute directly within the click handler
    // to reduce browser popup blocking.
    // ===================================================
  
    function handlePdfAction(action) {
      if (
        !invoice ||
        loading ||
        error ||
        pdfAction
      ) {
        return;
      }
  
      setPdfError("");
      setPdfAction(action);
  
      try {
        switch (action) {
          case "download":
            downloadWholesaleInvoicePdf(
              invoice
            );
  
            break;
  
          case "preview":
            previewWholesaleInvoicePdf(
              invoice
            );
  
            break;
  
          case "print":
            printWholesaleInvoicePdf(
              invoice
            );
  
            break;
  
          default:
            throw new Error(
              "Unsupported PDF action."
            );
        }
      } catch (actionError) {
        setPdfError(
          actionError?.message ||
            "Unable to generate the wholesale invoice PDF."
        );
      } finally {
        setPdfAction("");
      }
    }
  
    const validInvoice =
      invoice &&
      (
        orderId === null ||
        String(invoice.orderId) ===
          String(orderId)
      );
  
    const pdfAvailable =
      Boolean(validInvoice) &&
      !loading &&
      !error &&
      Array.isArray(invoice?.items) &&
      invoice.items.length > 0;
  
    if (
      !open ||
      typeof document === "undefined"
    ) {
      return null;
    }
  
    return createPortal(
      <div
        className="
          fixed inset-0 z-[100]
          flex items-center justify-center
          bg-slate-950/60 p-2
          backdrop-blur-sm sm:p-5
        "
        onMouseDown={(event) => {
          if (
            event.target === event.currentTarget
          ) {
            onClose?.();
          }
        }}
      >
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="
            flex max-h-[94dvh] w-full max-w-6xl
            flex-col overflow-hidden rounded-2xl
            bg-slate-50 shadow-2xl
            outline-none
          "
        >
          {/* =================================== */}
          {/* MODAL HEADER                       */}
          {/* =================================== */}
  
          <header
            className="
              flex shrink-0 items-start
              justify-between gap-4
              border-b border-slate-200
              bg-white px-4 py-4 sm:px-6
            "
          >
            <div className="flex min-w-0 items-start gap-3">
              <div
                className="
                  flex h-11 w-11 shrink-0
                  items-center justify-center
                  rounded-xl bg-blue-50
                  text-[#3654FF]
                "
              >
                <ReceiptText className="h-6 w-6" />
              </div>
  
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-lg font-bold text-[#17265B]"
                >
                  Wholesale Invoice
                </h2>
  
                <p className="mt-1 break-words text-xs text-slate-500">
                  {validInvoice
                    ? safeText(invoice.invoiceNumber)
                    : `Order #${safeText(orderId)}`}
                </p>
              </div>
            </div>
  
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close invoice details"
              className="
                rounded-xl p-2
                text-slate-500 transition
                hover:bg-slate-100
                hover:text-slate-900
              "
            >
              <X className="h-6 w-6" />
            </button>
          </header>
  
          {/* =================================== */}
          {/* SCROLLABLE INVOICE BODY            */}
          {/* =================================== */}
  
          <div
            className="
              min-h-0 flex-1 overflow-y-auto
              p-4 sm:p-6
            "
            aria-busy={loading}
          >
            {/* LOADING */}
  
            {loading ? (
              <div
                className="
                  flex min-h-[320px] flex-col
                  items-center justify-center gap-3
                "
                role="status"
              >
                <Loader2 className="h-8 w-8 animate-spin text-[#3654FF]" />
  
                <p className="text-sm font-medium text-slate-600">
                  Loading invoice details...
                </p>
              </div>
            ) : error ? (
              /* ERROR */
  
              <div
                className="
                  flex min-h-[280px] flex-col
                  items-center justify-center
                  gap-4 text-center
                "
                role="alert"
              >
                <div className="rounded-full bg-red-50 p-4">
                  <AlertCircle className="h-8 w-8 text-red-600" />
                </div>
  
                <h3 className="font-semibold text-slate-900">
                  Unable to load invoice
                </h3>
  
                <p className="max-w-md text-sm text-slate-600">
                  {error}
                </p>
  
                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    className={primaryButtonClass}
                  >
                    <RefreshCw className="h-4 w-4" />
  
                    Try Again
                  </button>
                )}
              </div>
            ) : validInvoice ? (
              /* ACTUAL INVOICE */
  
              <InvoiceContent
                invoice={invoice}
              />
            ) : (
              /* NO INVOICE DATA */
  
              <div
                className="
                  flex min-h-[280px] flex-col
                  items-center justify-center
                  gap-3 text-center
                "
              >
                <ReceiptText className="h-10 w-10 text-slate-300" />
  
                <p className="text-sm text-slate-500">
                  Invoice details are unavailable.
                </p>
  
                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    className={secondaryButtonClass}
                  >
                    <RefreshCw className="h-4 w-4" />
  
                    Reload Invoice
                  </button>
                )}
              </div>
            )}
  
            {/* PDF ERROR */}
  
            {pdfError && (
              <div
                className="
                  mt-4 flex items-start gap-3
                  rounded-xl border border-red-200
                  bg-red-50 p-4
                "
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
  
                <p className="text-sm text-red-700">
                  {pdfError}
                </p>
              </div>
            )}
          </div>
  
          {/* =================================== */}
          {/* MODAL FOOTER ACTIONS               */}
          {/* =================================== */}
  
          <footer
            className="
              flex shrink-0 flex-wrap
              items-center justify-between gap-3
              border-t border-slate-200
              bg-white px-4 py-4 sm:px-6
            "
          >
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              Close
            </button>
  
            <div className="flex flex-wrap items-center gap-2">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className={secondaryButtonClass}
                  title="Refresh invoice details"
                >
                  <RefreshCw
                    className={`
                      h-4 w-4
                      ${loading ? "animate-spin" : ""}
                    `}
                  />
  
                  Refresh
                </button>
              )}
  
              <button
                type="button"
                disabled={!pdfAvailable || Boolean(pdfAction)}
                onClick={() =>
                  handlePdfAction("preview")
                }
                className={secondaryButtonClass}
              >
                <Eye className="h-4 w-4" />
  
                Preview
              </button>
  
              <button
                type="button"
                disabled={!pdfAvailable || Boolean(pdfAction)}
                onClick={() =>
                  handlePdfAction("print")
                }
                className={secondaryButtonClass}
              >
                <Printer className="h-4 w-4" />
  
                Print
              </button>
  
              <button
                type="button"
                disabled={!pdfAvailable || Boolean(pdfAction)}
                onClick={() =>
                  handlePdfAction("download")
                }
                className={primaryButtonClass}
              >
                <Download className="h-4 w-4" />
  
                Download PDF
              </button>
            </div>
          </footer>
        </section>
      </div>,
  
      document.body
    );
  }