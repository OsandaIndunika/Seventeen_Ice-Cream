
import {
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import { createPortal } from "react-dom";
  
  import { jsPDF } from "jspdf";
  
  import {
    ReceiptText,
    X,
    Printer,
    Download,
    Loader2,
    AlertCircle,
    RefreshCw,
    Package,
    IceCreamCone,
  } from "lucide-react";
  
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
  
  function formatDateTime(value) {
    if (!value) {
      return "—";
    }
  
    const raw = String(value);
  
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
  
  function formatLabel(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "—";
    }
  
    return String(value).replace(/_/g, " ");
  }
  
  function formatFlavours(value) {
    if (Array.isArray(value)) {
      return value
        .map((item) =>
          typeof item === "string"
            ? item
            : item?.flavour ??
              item?.flavourName ??
              item?.name
        )
        .filter(Boolean)
        .join(", ");
    }
  
    if (typeof value === "string") {
      const trimmed = value.trim();
  
      if (trimmed.startsWith("[")) {
        try {
          return formatFlavours(
            JSON.parse(trimmed)
          );
        } catch {
          return trimmed;
        }
      }
  
      return trimmed;
    }
  
    return "";
  }
  
  function paymentStatusClass(status) {
    switch (String(status || "").toUpperCase()) {
      case "PAID":
      case "COMPLETED":
      case "SUCCESS":
        return "text-emerald-700";
  
      case "PENDING":
      case "PARTIALLY_PAID":
        return "text-amber-700";
  
      case "FAILED":
      case "UNPAID":
      case "CANCELLED":
      case "REFUNDED":
        return "text-red-700";
  
      default:
        return "text-slate-600";
    }
  }
  
  // =====================================================
  // NORMALIZE BACKEND INVOICE RESPONSE
  // =====================================================
  
  function normalizeInvoice(invoice, fallbackSaleId) {
    if (!invoice) {
      return null;
    }
  
    const header =
      invoice.header ??
      invoice.summary ??
      invoice.sale ??
      invoice.invoice ??
      invoice;
  
    const payment =
      invoice.payment ??
      header.payment ??
      {};
  
    const packagedItems =
      invoice.packagedItems ??
      invoice.productItems ??
      invoice.items ??
      invoice.saleItems ??
      header.packagedItems ??
      header.items;
  
    const servingItems =
      invoice.servingItems ??
      invoice.servingSaleItems ??
      header.servingItems;
  
    const saleId =
      header.saleId ??
      invoice.saleId ??
      header.id ??
      fallbackSaleId;
  
    return {
      saleId,
  
      invoiceNumber:
        header.invoiceNumber ??
        invoice.invoiceNumber ??
        header.receiptNumber ??
        `Sale-${saleId ?? "unknown"}`,
  
      receiptKey:
        header.receiptKey ??
        invoice.receiptKey ??
        null,
  
      outletId:
        header.outletId ??
        invoice.outletId ??
        null,
  
      outletName:
        header.outletName ??
        invoice.outletName ??
        null,
  
      managerName:
        header.managerName ??
        invoice.managerName ??
        null,
  
      createdAt:
        header.createdAt ??
        invoice.createdAt ??
        null,
  
      businessDate:
        header.businessDate ??
        invoice.businessDate ??
        null,
  
      paymentMethod:
        header.paymentMethod ??
        invoice.paymentMethod ??
        payment.paymentMethod ??
        payment.method ??
        null,
  
      paymentStatus:
        header.paymentStatus ??
        invoice.paymentStatus ??
        payment.paymentStatus ??
        payment.status ??
        null,
  
      totalAmount:
        header.totalAmount ??
        invoice.totalAmount ??
        invoice.grandTotal ??
        null,
  
      amountPaid:
        header.amountPaid ??
        invoice.amountPaid ??
        payment.amountPaid ??
        null,
  
      cashReceived:
        header.cashReceived ??
        invoice.cashReceived ??
        payment.cashReceived ??
        null,
  
      changeAmount:
        header.changeAmount ??
        invoice.changeAmount ??
        payment.changeAmount ??
        null,
  
      totalQuantity:
        header.totalQuantity ??
        invoice.totalQuantity ??
        null,
  
      packagedItems: Array.isArray(packagedItems)
        ? packagedItems
        : [],
  
      servingItems: Array.isArray(servingItems)
        ? servingItems
        : [],
  
      itemsAvailable:
        Array.isArray(packagedItems) ||
        Array.isArray(servingItems),
    };
  }
  
  // =====================================================
  // PACKAGED PRODUCT DESCRIPTION
  // =====================================================
  
  function packagedDescription(item) {
    return [
      item.productSize ??
        item.size,
  
      item.flavour ??
        item.flavor,
    ]
      .filter(
        (value) =>
          value !== null &&
          value !== undefined &&
          value !== ""
      )
      .join(" | ");
  }
  
  function packagedName(item) {
    return (
      item.productName ??
      item.name ??
      (
        item.productId != null
          ? `Product #${item.productId}`
          : "Packaged Product"
      )
    );
  }
  
  // =====================================================
  // SERVING PRODUCT DESCRIPTION
  // =====================================================
  
  function servingName(item) {
    return (
      item.name ??
      item.servingName ??
      item.servingOptionName ??
      item.productName ??
      "Serving Ice Cream"
    );
  }
  
  function servingDescription(item) {
    const values = [];
  
    const coneType =
      item.cornType ??
      item.coneType;
  
    if (coneType) {
      values.push(formatLabel(coneType));
    }
  
    if (item.scoopCount != null) {
      values.push(
        `${item.scoopCount} scoop${
          Number(item.scoopCount) === 1
            ? ""
            : "s"
        }`
      );
    }
  
    const flavours = formatFlavours(
      item.flavours ??
      item.selectedFlavours
    );
  
    if (flavours) {
      values.push(flavours);
    }
  
    return values.join(" | ");
  }
  
  // =====================================================
  // PDF GENERATION
  //
  // All prices and totals come from the saved invoice.
  // No pricing calculations or sales requests are made.
  // =====================================================
  
  function createInvoicePdf(invoice) {
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
  
    const pageWidth =
      doc.internal.pageSize.getWidth();
  
    const pageHeight =
      doc.internal.pageSize.getHeight();
  
    const margin = 15;
  
    const right = pageWidth - margin;
  
    const contentWidth =
      pageWidth - margin * 2;
  
    const quantityX = margin + 105;
  
    const unitPriceX = margin + 143;
  
    const amountX = right;
  
    let y = margin;
  
    function safeText(value) {
      return String(value ?? "N/A")
        .replace(/—/g, "N/A")
        .replace(/–/g, "-");
    }
  
    function writeText(
      value,
      x,
      positionY,
      options = {}
    ) {
      doc.text(
        safeText(value),
        x,
        positionY,
        options
      );
    }
  
    function ensureSpace(height) {
      if (y + height > pageHeight - 22) {
        doc.addPage();
  
        y = margin;
  
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(30, 41, 59);
  
        writeText(
          `Invoice ${invoice.invoiceNumber}`,
          margin,
          y
        );
  
        y += 9;
      }
    }
  
    function divider() {
      doc.setDrawColor(210, 215, 220);
  
      doc.line(
        margin,
        y,
        right,
        y
      );
  
      y += 5;
    }
  
    function writeField(label, value) {
      doc.setFontSize(9);
  
      const lines = doc.splitTextToSize(
        safeText(value),
        contentWidth - 48
      );
  
      const rowHeight =
        Math.max(6, lines.length * 4.5 + 2);
  
      ensureSpace(rowHeight);
  
      doc.setFont("helvetica", "bold");
  
      writeText(label, margin, y);
  
      doc.setFont("helvetica", "normal");
  
      doc.text(
        lines,
        margin + 48,
        y
      );
  
      y += rowHeight;
    }
  
    // ===================================================
    // INVOICE HEADER
    // ===================================================
  
    doc.setTextColor(23, 37, 84);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(23);
  
    writeText(
      "SEVENTEEN",
      pageWidth / 2,
      y + 6,
      { align: "center" }
    );
  
    y += 13;
  
    doc.setFontSize(13);
  
    writeText(
      "ICE CREAM",
      pageWidth / 2,
      y,
      { align: "center" }
    );
  
    y += 7;
  
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
  
    writeText(
      "OUTLET SALES INVOICE",
      pageWidth / 2,
      y,
      { align: "center" }
    );
  
    y += 8;
  
    divider();
  
    doc.setTextColor(30, 41, 59);
  
    writeField(
      "Invoice Number:",
      invoice.invoiceNumber
    );
  
    writeField(
      "Sale ID:",
      invoice.saleId
    );
  
    writeField(
      "Outlet:",
      invoice.outletName
    );
  
    writeField(
      "Issued By:",
      invoice.managerName
    );
  
    writeField(
      "Date & Time:",
      formatDateTime(invoice.createdAt)
    );
  
    writeField(
      "Payment Method:",
      formatLabel(invoice.paymentMethod)
    );
  
    writeField(
      "Payment Status:",
      formatLabel(invoice.paymentStatus)
    );
  
    y += 3;
  
    divider();
  
    // ===================================================
    // PDF ITEM TABLE
    // ===================================================
  
    function tableHeader(title) {
      ensureSpace(22);
  
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(23, 37, 84);
  
      writeText(title, margin, y);
  
      y += 5;
  
      doc.setFillColor(241, 245, 249);
  
      doc.rect(
        margin,
        y,
        contentWidth,
        8,
        "F"
      );
  
      doc.setFontSize(8.5);
  
      writeText(
        "Product / Description",
        margin + 2,
        y + 5
      );
  
      writeText(
        "Qty",
        quantityX,
        y + 5,
        { align: "right" }
      );
  
      writeText(
        "Unit Price",
        unitPriceX,
        y + 5,
        { align: "right" }
      );
  
      writeText(
        "Amount",
        amountX - 2,
        y + 5,
        { align: "right" }
      );
  
      y += 12;
    }
  
    function writeItems(
      title,
      items,
      getName,
      getDescription
    ) {
      if (!items.length) {
        return;
      }
  
      tableHeader(title);
  
      items.forEach((item) => {
        const name = safeText(
          getName(item)
        );
  
        const description = safeText(
          getDescription(item) || ""
        );
  
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
  
        const nameLines =
          doc.splitTextToSize(name, 86);
  
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
  
        const descriptionLines = description
          ? doc.splitTextToSize(description, 86)
          : [];
  
        const allLines = [
          ...nameLines.map((line) => ({
            line,
            bold: true,
          })),
  
          ...descriptionLines.map((line) => ({
            line,
            bold: false,
          })),
        ];
  
        let cursor = 0;
  
        while (cursor < allLines.length) {
          if (y + 10 > pageHeight - 22) {
            ensureSpace(15);
            tableHeader(`${title} (continued)`);
          }
  
          const availableLines = Math.max(
            1,
            Math.floor(
              (pageHeight - 27 - y) / 4.5
            )
          );
  
          const chunk = allLines.slice(
            cursor,
            cursor + availableLines
          );
  
          const rowY = y;
  
          doc.setTextColor(30, 41, 59);
  
          chunk.forEach((entry, index) => {
            doc.setFont(
              "helvetica",
              entry.bold ? "bold" : "normal"
            );
  
            doc.setFontSize(
              entry.bold ? 9 : 8
            );
  
            writeText(
              entry.line,
              margin + 2,
              rowY + index * 4.5
            );
          });
  
          if (cursor === 0) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(8.5);
  
            writeText(
              formatQuantity(item.quantity),
              quantityX,
              rowY,
              { align: "right" }
            );
  
            writeText(
              formatMoney(item.unitPrice),
              unitPriceX,
              rowY,
              { align: "right" }
            );
  
            writeText(
              formatMoney(item.lineTotal),
              amountX - 2,
              rowY,
              { align: "right" }
            );
          }
  
          cursor += chunk.length;
  
          y += chunk.length * 4.5 + 3;
  
          if (cursor < allLines.length) {
            doc.addPage();
  
            y = margin;
  
            tableHeader(
              `${title} (continued)`
            );
          }
        }
  
        doc.setDrawColor(225, 230, 235);
  
        doc.line(
          margin,
          y - 1,
          right,
          y - 1
        );
  
        y += 3;
      });
  
      y += 5;
    }
  
    writeItems(
      "Packaged Ice Cream Products",
      invoice.packagedItems,
      packagedName,
      packagedDescription
    );
  
    writeItems(
      "Serving Ice Cream",
      invoice.servingItems,
      servingName,
      servingDescription
    );
  
    if (
      !invoice.packagedItems.length &&
      !invoice.servingItems.length
    ) {
      ensureSpace(12);
  
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
  
      writeText(
        "No item records returned.",
        margin,
        y
      );
  
      y += 10;
    }
  
    // ===================================================
    // TOTAL AND PAYMENT DETAILS
    // ===================================================
  
    ensureSpace(18);
  
    doc.setFillColor(239, 246, 255);
  
    doc.rect(
      margin,
      y,
      contentWidth,
      13,
      "F"
    );
  
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(23, 37, 84);
  
    writeText(
      "GRAND TOTAL",
      margin + 3,
      y + 8
    );
  
    writeText(
      formatMoney(invoice.totalAmount),
      right - 3,
      y + 8,
      { align: "right" }
    );
  
    y += 19;
  
    doc.setTextColor(30, 41, 59);
  
    if (invoice.totalQuantity != null) {
      writeField(
        "Total Quantity:",
        formatQuantity(invoice.totalQuantity)
      );
    }
  
    if (invoice.amountPaid != null) {
      writeField(
        "Amount Paid:",
        formatMoney(invoice.amountPaid)
      );
    }
  
    if (invoice.cashReceived != null) {
      writeField(
        "Cash Received:",
        formatMoney(invoice.cashReceived)
      );
    }
  
    if (invoice.changeAmount != null) {
      writeField(
        "Change:",
        formatMoney(invoice.changeAmount)
      );
    }
  
    // ===================================================
    // FOOTER
    // ===================================================
  
    ensureSpace(20);
  
    y += 4;
  
    divider();
  
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
  
    writeText(
      "Thank you for choosing Seventeen Ice Cream!",
      pageWidth / 2,
      y + 3,
      { align: "center" }
    );
  
    y += 9;
  
    doc.setFontSize(8);
  
    writeText(
      "Reprint of a previously recorded outlet sale.",
      pageWidth / 2,
      y,
      { align: "center" }
    );
  
    const pages =
      doc.internal.getNumberOfPages();
  
    for (
      let pageNumber = 1;
      pageNumber <= pages;
      pageNumber++
    ) {
      doc.setPage(pageNumber);
  
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
  
      writeText(
        `Page ${pageNumber} of ${pages}`,
        pageWidth / 2,
        pageHeight - 10,
        { align: "center" }
      );
    }
  
    return doc;
  }
  
  // =====================================================
  // REUSABLE INVOICE FIELD
  // =====================================================
  
  function InvoiceField({ label, value }) {
    return (
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {label}
        </p>
  
        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value ?? "—"}
        </p>
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE INVOICE ITEMS TABLE
  // =====================================================
  
  function InvoiceItemsTable({
    title,
    icon: Icon,
    items,
    getName,
    getDescription,
  }) {
    if (!items.length) {
      return null;
    }
  
    return (
      <div className="space-y-3">
  
        <div className="flex items-center gap-2">
  
          <Icon
            size={19}
            className="text-blue-600"
          />
  
          <h4 className="font-semibold text-slate-800">
            {title}
          </h4>
        </div>
  
        <div className="overflow-x-auto rounded-xl border border-slate-200">
  
          <table className="w-full text-left text-sm">
  
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
  
              <tr>
                <th className="px-4 py-3">
                  Product
                </th>
  
                <th className="px-4 py-3 text-center">
                  Qty
                </th>
  
                <th className="whitespace-nowrap px-4 py-3 text-right">
                  Unit Price
                </th>
  
                <th className="whitespace-nowrap px-4 py-3 text-right">
                  Amount
                </th>
              </tr>
            </thead>
  
            <tbody className="divide-y divide-slate-100">
  
              {items.map((item, index) => (
                <tr
                  key={
                    item.id ??
                    item.saleItemId ??
                    index
                  }
                >
  
                  <td className="px-4 py-4">
  
                    <p className="font-semibold text-slate-800">
                      {getName(item)}
                    </p>
  
                    {getDescription(item) && (
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {getDescription(item)}
                      </p>
                    )}
                  </td>
  
                  <td className="px-4 py-4 text-center text-slate-700">
  
                    {formatQuantity(
                      item.quantity
                    )}
                  </td>
  
                  <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">
  
                    {formatMoney(
                      item.unitPrice
                    )}
                  </td>
  
                  <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-slate-900">
  
                    {formatMoney(
                      item.lineTotal
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  
  // =====================================================
  // MAIN INVOICE DETAILS COMPONENT
  // =====================================================
  
  export default function OutletInvoiceDetails({
    saleId,
    invoice,
    loading = false,
    error = "",
    onClose,
    onRetry,
  }) {
    const [exportError, setExportError] =
      useState("");
  
    const [exporting, setExporting] =
      useState(false);
  
    const dialogRef = useRef(null);
  
    const closeRef = useRef(null);
  
    const normalized = useMemo(
      () => normalizeInvoice(invoice, saleId),
      [invoice, saleId]
    );
  
    // ===================================================
    // MODAL KEYBOARD AND SCROLL MANAGEMENT
    // ===================================================
  
    useEffect(() => {
      const previousOverflow =
        document.body.style.overflow;
  
      const previouslyFocused =
        document.activeElement;
  
      document.body.style.overflow = "hidden";
  
      closeRef.current?.focus();
  
      function handleKeyDown(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose?.();
          return;
        }
  
        if (event.key !== "Tab") {
          return;
        }
  
        const focusable =
          dialogRef.current?.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
          );
  
        if (!focusable?.length) {
          event.preventDefault();
          return;
        }
  
        const first = focusable[0];
  
        const last =
          focusable[focusable.length - 1];
  
        if (
          event.shiftKey &&
          document.activeElement === first
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          document.activeElement === last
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
  
        if (previouslyFocused?.isConnected) {
          previouslyFocused.focus?.();
        }
      };
    }, [onClose]);
  
    useEffect(() => {
      setExportError("");
    }, [invoice, saleId]);
  
    const hasCompleteInvoice = Boolean(
      normalized &&
      normalized.itemsAvailable &&
      (
        normalized.packagedItems.length > 0 ||
        normalized.servingItems.length > 0
      ) &&
      normalized.totalAmount !== null &&
      normalized.totalAmount !== "" &&
      Number.isFinite(
        Number(normalized.totalAmount)
      )
    );
  
    const canExport =
      hasCompleteInvoice &&
      !loading &&
      !error &&
      !exporting;
  
    // ===================================================
    // DOWNLOAD PDF
    // ===================================================
  
    function downloadInvoice() {
      if (!canExport) {
        return;
      }
  
      setExportError("");
      setExporting(true);
  
      try {
        const pdf =
          createInvoicePdf(normalized);
  
        const filename = String(
          normalized.invoiceNumber
        ).replace(
          /[^a-zA-Z0-9_-]/g,
          "_"
        );
  
        pdf.save(
          `${filename || "outlet-invoice"}.pdf`
        );
      } catch (err) {
        setExportError(
          err?.message ||
          "Unable to download invoice."
        );
      } finally {
        setExporting(false);
      }
    }
  
    // ===================================================
    // PRINT PDF
    //
    // Open the saved invoice PDF in a new browser tab.
    // The user can print using the PDF viewer.
    // ===================================================
  
    function printInvoice() {
      if (!canExport) {
        return;
      }
  
      setExportError("");
      setExporting(true);
  
      let printWindow = null;
      let pdfUrl = null;
  
      try {
        printWindow = window.open(
          "",
          "_blank"
        );
  
        if (!printWindow) {
          throw new Error(
            "The browser blocked the print window. Please allow pop-ups or download the invoice PDF."
          );
        }
  
        printWindow.opener = null;
  
        const pdf =
          createInvoicePdf(normalized);
  
        pdf.autoPrint();
  
        pdfUrl = URL.createObjectURL(
          pdf.output("blob")
        );
  
        printWindow.location.replace(pdfUrl);
  
        // Retain the URL long enough for the browser
        // PDF viewer to load the document.
  
        window.setTimeout(() => {
          URL.revokeObjectURL(pdfUrl);
        }, 300000);
  
      } catch (err) {
        if (pdfUrl) {
          URL.revokeObjectURL(pdfUrl);
        }
  
        printWindow?.close();
  
        setExportError(
          err?.message ||
          "Unable to print invoice."
        );
      } finally {
        setExporting(false);
      }
    }
  
    // ===================================================
    // INVOICE MODAL
    // ===================================================
  
    return createPortal(
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
          if (
            event.target ===
            event.currentTarget
          ) {
            onClose?.();
          }
        }}
      >
  
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="outlet-invoice-title"
          className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
  
          {/* ===========================================
              MODAL HEADER
          ============================================ */}
  
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
  
            <div className="flex items-center gap-3">
  
              <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
  
                <ReceiptText size={23} />
              </div>
  
              <div>
                <h3
                  id="outlet-invoice-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Invoice Details
                </h3>
  
                <p className="mt-1 text-xs text-slate-500">
  
                  {normalized?.invoiceNumber ||
                    `Sale ID: ${saleId}`}
                </p>
              </div>
            </div>
  
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close invoice details"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={23} />
            </button>
          </div>
  
          {/* ===========================================
              MODAL BODY
          ============================================ */}
  
          <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6">
  
            {/* LOADING */}
  
            {loading ? (
              <div
                role="status"
                className="flex min-h-64 flex-col items-center justify-center gap-3"
              >
  
                <Loader2
                  size={34}
                  className="animate-spin text-blue-600"
                />
  
                <p className="text-sm text-slate-500">
                  Loading saved invoice details...
                </p>
              </div>
  
            /* ERROR */
  
            ) : error ? (
              <div
                role="alert"
                className="flex min-h-60 flex-col items-center justify-center px-4 text-center"
              >
  
                <AlertCircle
                  size={35}
                  className="text-red-500"
                />
  
                <p className="mt-3 font-semibold text-red-700">
                  Unable to load invoice
                </p>
  
                <p className="mt-2 text-sm text-slate-600">
                  {error}
                </p>
  
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <RefreshCw size={17} />
  
                  Try Again
                </button>
              </div>
  
            /* SAVED INVOICE */
  
            ) : normalized ? (
  
              <div className="mx-auto max-w-3xl space-y-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
  
                {/* COMPANY HEADER */}
  
                <div className="border-b border-slate-200 pb-6 text-center">
  
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
  
                    <IceCreamCone size={30} />
                  </div>
  
                  <h2 className="text-3xl font-extrabold tracking-wide text-blue-950">
                    SEVENTEEN
                  </h2>
  
                  <p className="mt-1 text-lg font-semibold tracking-widest text-slate-600">
                    ICE CREAM
                  </p>
  
                  <p className="mt-3 text-xs font-semibold tracking-widest text-slate-500">
                    OUTLET SALES INVOICE
                  </p>
                </div>
  
                {/* INVOICE INFORMATION */}
  
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
  
                  <InvoiceField
                    label="Invoice Number"
                    value={normalized.invoiceNumber}
                  />
  
                  <InvoiceField
                    label="Sale ID"
                    value={normalized.saleId}
                  />
  
                  <InvoiceField
                    label="Outlet"
                    value={normalized.outletName}
                  />
  
                  <InvoiceField
                    label="Issued By"
                    value={normalized.managerName}
                  />
  
                  <InvoiceField
                    label="Date & Time"
                    value={formatDateTime(
                      normalized.createdAt
                    )}
                  />
  
                  <InvoiceField
                    label="Payment Method"
                    value={formatLabel(
                      normalized.paymentMethod
                    )}
                  />
                </div>
  
                {/* PACKAGED PRODUCTS */}
  
                <InvoiceItemsTable
                  title="Packaged Ice Cream Products"
                  icon={Package}
                  items={normalized.packagedItems}
                  getName={packagedName}
                  getDescription={packagedDescription}
                />
  
                {/* SERVING PRODUCTS */}
  
                <InvoiceItemsTable
                  title="Serving Ice Cream"
                  icon={IceCreamCone}
                  items={normalized.servingItems}
                  getName={servingName}
                  getDescription={servingDescription}
                />
  
                {!normalized.packagedItems.length &&
                  !normalized.servingItems.length && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
  
                      No saved invoice item records
                      were returned by the server.
                    </div>
                  )}
  
                {/* TOTALS */}
  
                <div className="space-y-4 border-t border-slate-200 pt-5">
  
                  {normalized.totalQuantity != null && (
                    <div className="flex items-center justify-between gap-3 text-sm">
  
                      <span className="text-slate-600">
                        Total Quantity
                      </span>
  
                      <span className="font-semibold text-slate-800">
  
                        {formatQuantity(
                          normalized.totalQuantity
                        )}
                      </span>
                    </div>
                  )}
  
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
  
                    <span className="font-bold text-blue-950">
                      Grand Total
                    </span>
  
                    <span className="text-2xl font-extrabold text-blue-950">
  
                      {formatMoney(
                        normalized.totalAmount
                      )}
                    </span>
                  </div>
  
                  {normalized.amountPaid != null && (
                    <div className="flex items-center justify-between gap-3 text-sm">
  
                      <span className="text-slate-600">
                        Amount Paid
                      </span>
  
                      <span className="font-semibold text-slate-800">
  
                        {formatMoney(
                          normalized.amountPaid
                        )}
                      </span>
                    </div>
                  )}
  
                  {normalized.cashReceived != null && (
                    <div className="flex items-center justify-between gap-3 text-sm">
  
                      <span className="text-slate-600">
                        Cash Received
                      </span>
  
                      <span className="font-semibold text-slate-800">
  
                        {formatMoney(
                          normalized.cashReceived
                        )}
                      </span>
                    </div>
                  )}
  
                  {normalized.changeAmount != null && (
                    <div className="flex items-center justify-between gap-3 text-sm">
  
                      <span className="text-slate-600">
                        Change
                      </span>
  
                      <span className="font-semibold text-slate-800">
  
                        {formatMoney(
                          normalized.changeAmount
                        )}
                      </span>
                    </div>
                  )}
  
                  <div className="flex items-center justify-between gap-3 text-sm">
  
                    <span className="text-slate-600">
                      Payment Status
                    </span>
  
                    <span
                      className={`font-bold ${paymentStatusClass(
                        normalized.paymentStatus
                      )}`}
                    >
  
                      {formatLabel(
                        normalized.paymentStatus
                      )}
                    </span>
                  </div>
                </div>
  
                {!hasCompleteInvoice && (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
                  >
                    Printing and downloading are
                    unavailable because required
                    invoice information is missing.
                  </div>
                )}
  
                {/* INVOICE FOOTER */}
  
                <div className="border-t border-dashed border-slate-300 pt-5 text-center">
  
                  <p className="text-sm font-semibold text-slate-700">
                    Thank you for choosing Seventeen
                    Ice Cream!
                  </p>
  
                  <p className="mt-2 text-xs text-slate-400">
                    Reprint of a previously recorded
                    outlet sale.
                  </p>
                </div>
              </div>
  
            ) : (
  
              <div className="flex min-h-60 flex-col items-center justify-center text-center">
  
                <ReceiptText
                  size={35}
                  className="text-slate-400"
                />
  
                <p className="mt-3 text-sm text-slate-500">
                  No invoice details available.
                </p>
              </div>
            )}
  
            {/* EXPORT ERROR */}
  
            {exportError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
  
                <AlertCircle
                  size={19}
                  className="shrink-0"
                />
  
                {exportError}
              </div>
            )}
          </div>
  
          {/* ===========================================
              MODAL ACTION BUTTONS
          ============================================ */}
  
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4">
  
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Close
            </button>
  
            <button
              type="button"
              onClick={printInvoice}
              disabled={!canExport}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer size={17} />
  
              Print Invoice
            </button>
  
            <button
              type="button"
              onClick={downloadInvoice}
              disabled={!canExport}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? (
                <Loader2
                  size={17}
                  className="animate-spin"
                />
              ) : (
                <Download size={17} />
              )}
  
              Download PDF
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }
  