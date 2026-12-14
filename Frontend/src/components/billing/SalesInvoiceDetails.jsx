import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    X,
    ReceiptText,
    Download,
    Share2,
    RefreshCw,
    Loader2,
    AlertCircle,
    CheckCircle2,
    CalendarDays,
    Truck,
    Phone,
    Store,
    CreditCard,
    Wallet,
    Landmark,
    Package,
    Clock3,
  } from "lucide-react";
  
  import { jsPDF } from "jspdf";
  
  import { salesBillingApi } from
    "../../services/salesBillingApi";
  
  // ==========================================
  // STYLES
  // ==========================================
  
  const buttonClass =
    "inline-flex items-center justify-center " +
    "gap-2 rounded-xl bg-[#3654FF] px-5 py-3 " +
    "text-sm font-bold text-white " +
    "hover:bg-[#2943D9] disabled:opacity-50 " +
    "disabled:cursor-not-allowed";
  
  // ==========================================
  // HELPERS
  // ==========================================
  
  function money(value) {
    if (
      value == null ||
      value === "" ||
      !Number.isFinite(Number(value))
    ) {
      return "Not available";
    }
  
    return (
      "Rs. " +
      Number(value).toLocaleString("en-LK", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  
  function formatDateTime(value) {
    if (!value) {
      return "Not available";
    }
  
    const date = new Date(value);
  
    if (
      Number.isNaN(date.getTime())
    ) {
      return "Invalid date";
    }
  
    return date.toLocaleString(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        day: "2-digit",
  
        month: "short",
  
        year: "numeric",
  
        hour: "2-digit",
  
        minute: "2-digit",
  
        hour12: true,
      }
    );
  }
  
  function paymentMethodName(method) {
    const normalized = String(
      method ?? ""
    ).toUpperCase();
  
    return (
      {
        CASH: "Cash",
  
        CREDIT: "Credit",
  
        BANK_TRANSFER: "Bank Transfer",
  
        CHEQUE: "Cheque",
      }[normalized] ||
  
      normalized ||
  
      "Unknown"
    );
  }
  
  function paymentStatusName(status) {
    const normalized = String(
      status ?? ""
    ).toUpperCase();
  
    return (
      {
        PAID: "Paid",
  
        PARTIAL: "Partially Paid",
  
        PARTIALLY_PAID: "Partially Paid",
  
        PENDING: "Pending",
  
        CANCELLED: "Cancelled",
  
        VOIDED: "Voided",
      }[normalized] ||
  
      normalized.replaceAll("_", " ") ||
  
      "Unknown"
    );
  }
  
  function batchNumber(item) {
    return String(
      item?.batchNumber ??
      item?.batch_number ??
      ""
    ).trim();
  }
  
  function invoiceNumber(bill) {
    return (
      bill?.invoiceNumber ||
      `INV-${bill?.id ?? bill?.billId}`
    );
  }
  
  function proofStatusName(value) {
    const status = String(
      value ?? ""
    ).toUpperCase();
  
    return (
      {
        PENDING_REVIEW:
          "Awaiting Admin Review",
  
        APPROVED:
          "Approved — Awaiting Clearance",
  
        CONFIRMED:
          "Confirmed",
  
        REJECTED:
          "Rejected by Admin",
      }[status] ||
  
      status.replaceAll("_", " ") ||
  
      "Unknown"
    );
  }
  
  // ==========================================
  // PAYMENT STATUS COLOUR
  // ==========================================
  
  function statusColor(status) {
    const normalized = String(
      status ?? ""
    ).toUpperCase();
  
    if (
      ["PAID", "CONFIRMED"].includes(
        normalized
      )
    ) {
      return "bg-green-50 text-green-700";
    }
  
    if (
      ["REJECTED", "VOIDED", "CANCELLED"].includes(
        normalized
      )
    ) {
      return "bg-red-50 text-red-700";
    }
  
    if (
      [
        "PARTIAL",
        "PARTIALLY_PAID",
        "PENDING",
        "PENDING_REVIEW",
        "APPROVED",
      ].includes(normalized)
    ) {
      return "bg-amber-50 text-amber-700";
    }
  
    return "bg-slate-100 text-slate-600";
  }
  
  // ==========================================
  // VALIDATE FINANCIAL RESPONSE
  //
  // Missing financial data must not be
  // silently converted into zero payments.
  // ==========================================
  
  function requireMoney(value, label) {
    if (
      value == null ||
      value === "" ||
      typeof value === "boolean" ||
      !Number.isFinite(Number(value)) ||
      Number(value) < 0
    ) {
      throw new Error(
        `Invalid ${label} returned by Spring Boot.`
      );
    }
  
    const amount = Number(value);
  
    const cents =
      Math.round(amount * 100);
  
    if (
      !Number.isSafeInteger(cents) ||
      Math.abs(
        amount - cents / 100
      ) > 0.000001
    ) {
      throw new Error(
        `Invalid monetary precision for ${label}.`
      );
    }
  
    return cents / 100;
  }
  
  // ==========================================
  // VALIDATE SAVED INVOICE
  // ==========================================
  
  function validateSavedBill(bill, expectedId) {
    if (
      !bill ||
      typeof bill !== "object" ||
      Number(
        bill.id ?? bill.billId
      ) !== Number(expectedId)
    ) {
      throw new Error(
        "Spring Boot returned an incorrect invoice."
      );
    }
  
    if (!Array.isArray(bill.items)) {
      throw new Error(
        "Saved invoice items are missing."
      );
    }
  
    return {
      ...bill,
  
      id:
        Number(bill.id ?? bill.billId),
  
      paymentMethod: String(
        bill.paymentMethod ?? ""
      ).toUpperCase(),
  
      paymentStatus: String(
        bill.paymentStatus ?? ""
      ).toUpperCase(),
    };
  }
  
  // ==========================================
  // VALIDATE CONFIRMED PAYMENT TOTALS
  //
  // Use actual backend confirmed payments.
  //
  // Bank transfer and cheque proof statuses
  // are kept separate from payment status.
  //
  // Do not mark an invoice PAID merely because
  // a payment proof has been uploaded.
  // ==========================================
  
  function normalizePaymentTotals(
    bill,
    paymentSummary = null
  ) {
  
    if (
      paymentSummary &&
      Number(paymentSummary.billId) !==
        Number(bill.id)
    ) {
      throw new Error(
        "Payment information belongs to another invoice."
      );
    }
  
    const total = requireMoney(
  
      bill.totalAmount,
  
      "invoice total"
    );
  
    if (paymentSummary?.totalAmount != null) {
      const summaryTotal = requireMoney(
        paymentSummary.totalAmount,
        "payment summary invoice total"
      );
  
      if (
        Math.round(summaryTotal * 100) !==
        Math.round(total * 100)
      ) {
        throw new Error(
          "Invoice and payment summary totals do not match."
        );
      }
    }
  
    const confirmedCash = requireMoney(
  
      paymentSummary?.confirmedCash ??
        bill.confirmedCash,
  
      "confirmed cash"
    );
  
    const confirmedNonCash = requireMoney(
  
      paymentSummary?.confirmedNonCash ??
        bill.confirmedNonCash,
  
      "confirmed non-cash payments"
    );
  
    const totalCents =
      Math.round(total * 100);
  
    const cashCents =
      Math.round(confirmedCash * 100);
  
    const nonCashCents =
      Math.round(confirmedNonCash * 100);
  
    const paidCents =
      cashCents + nonCashCents;
  
    if (paidCents > totalCents) {
      throw new Error(
        "Confirmed payments exceed the invoice total."
      );
    }
  
    const confirmedPaid =
      paidCents / 100;
  
    const remainingBalance =
      (totalCents - paidCents) / 100;
  
    const reportedPaid =
      paymentSummary?.confirmedPaid ??
      bill.confirmedPaid;
  
    if (
      reportedPaid != null &&
      Math.round(
        requireMoney(
          reportedPaid,
          "reported confirmed payments"
        ) * 100
      ) !== paidCents
    ) {
      throw new Error(
        "Confirmed payment totals are inconsistent. " +
        "Refresh the invoice before downloading it."
      );
    }
  
    const reportedRemaining =
      paymentSummary?.remainingBalance ??
      bill.remainingBalance;
  
    if (
      reportedRemaining != null &&
      Math.round(
        requireMoney(
          reportedRemaining,
          "reported remaining balance"
        ) * 100
      ) !== totalCents - paidCents
    ) {
      throw new Error(
        "The reported invoice balance is inconsistent. " +
        "Refresh the invoice before continuing."
      );
    }
  
    const savedStatus = String(
      bill.paymentStatus ?? ""
    ).toUpperCase();
  
    const paymentStatus =
  
      ["CANCELLED", "VOIDED"].includes(
        savedStatus
      )
  
        ? savedStatus
  
        : paidCents >= totalCents
  
          ? "PAID"
  
          : paidCents > 0
  
            ? "PARTIAL"
  
            : "PENDING";
  
    return {
      ...bill,
  
      totalAmount: total,
  
      confirmedCash,
  
      confirmedNonCash,
  
      confirmedPaid,
  
      remainingBalance,
  
      paymentStatus,
  
      savedPaymentStatus: savedStatus,
  
      payments:
        Array.isArray(paymentSummary?.payments)
          ? paymentSummary.payments
          : [],
    };
  }
  
  // ==========================================
  // LOAD LATEST SAVED INVOICE
  //
  // Uses existing API methods.
  //
  // Historical invoices do not require
  // current catalogue prices.
  // ==========================================
  
  async function loadSavedInvoice(billId) {
  
    const id = Number(billId);
  
    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw new Error(
        "Invalid sales invoice ID."
      );
    }
  
    const result =
      await salesBillingApi.getBill(id);
  
    const bill =
      validateSavedBill(
        result,
        id
      );
  
    let summary = null;
  
    if (
      ["BANK_TRANSFER", "CHEQUE"].includes(
        bill.paymentMethod
      )
    ) {
  
      summary =
        await salesBillingApi.getBillPayments(id);
  
      if (
        !summary ||
        !Array.isArray(summary.payments)
      ) {
        throw new Error(
          "Invalid saved payment information."
        );
      }
    }
  
    return normalizePaymentTotals(
      bill,
      summary
    );
  }
  
  // ==========================================
  // VALIDATE PDF INVOICE ITEMS
  //
  // Older invoices may not contain a saved
  // production batch allocation.
  //
  // Do not invent historical batch numbers.
  //
  // Missing batch references are explicitly
  // shown as Not recorded.
  // ==========================================
  
  function validatePDFItems(bill) {
    if (
      !Array.isArray(bill.items) ||
      bill.items.length === 0
    ) {
      throw new Error(
        "Cannot generate an invoice PDF " +
        "without saved invoice items."
      );
    }
  
    for (const item of bill.items) {
  
      if (
        !Number.isSafeInteger(
          Number(item.quantity)
        ) ||
        Number(item.quantity) <= 0
      ) {
        throw new Error(
          "Saved invoice contains an invalid quantity."
        );
      }
  
      requireMoney(
        item.unitPrice,
        "saved unit price"
      );
  
      requireMoney(
        item.lineTotal,
        "saved line total"
      );
    }
  }
  
  // ==========================================
  // GENERATE HISTORICAL SALES INVOICE PDF
  //
  // Uses original:
  // - Invoice ID
  // - Created date
  // - Customer details
  // - Vehicle
  // - Products
  // - Flavours
  // - Production batch numbers
  // - Saved unit prices
  // - Saved line totals
  //
  // Includes latest verified payment details.
  //
  // No current wholesale prices are used.
  // ==========================================
  
  function buildInvoicePDF(bill) {
  
    validatePDFItems(bill);
  
    const doc = new jsPDF({
      orientation: "portrait",
  
      unit: "mm",
  
      format: "a4",
    });
  
    const pageWidth = 210;
  
    const margin = 15;
  
    let y = 20;
  
    function write(
      value,
      x,
      positionY,
      options = {}
    ) {
      doc.text(
        String(value ?? ""),
        x,
        positionY,
        options
      );
    }
  
    function ensureSpace(height = 12) {
  
      if (y + height > 280) {
  
        doc.addPage();
  
        y = 20;
      }
    }
  
    // ========================================
    // COMPANY HEADER
    // ========================================
  
    doc.setFont(
      "helvetica",
      "bold"
    );
  
    doc.setFontSize(20);
  
    doc.setTextColor(
      23,
      38,
      91
    );
  
    write(
      "SATHUTU SINA DAIRIES",
      margin,
      y
    );
  
    y += 7;
  
    doc.setFont(
      "helvetica",
      "normal"
    );
  
    doc.setFontSize(10);
  
    write(
      "Ice Cream and Dairy Products",
      margin,
      y
    );
  
    y += 5;
  
    write(
      "Sri Lanka",
      margin,
      y
    );
  
    doc.setFont(
      "helvetica",
      "bold"
    );
  
    doc.setFontSize(13);
  
    write(
      "SALES INVOICE",
  
      pageWidth - margin,
  
      21,
  
      { align: "right" }
    );
  
    doc.setDrawColor(
      30,
      58,
      138
    );
  
    doc.setLineWidth(0.8);
  
    doc.line(
      margin,
      38,
      195,
      38
    );
  
    y = 48;
  
    doc.setTextColor(
      30,
      41,
      59
    );
  
    doc.setFont(
      "helvetica",
      "normal"
    );
  
    doc.setFontSize(10);
  
    // ========================================
    // ORIGINAL INVOICE INFORMATION
    // ========================================
  
    write(
  
      `Invoice No: ${invoiceNumber(bill)}`,
  
      margin,
  
      y
    );
  
    y += 6;
  
    write(
  
      `Original Date: ${formatDateTime(bill.createdAt)}`,
  
      margin,
  
      y
    );
  
    y += 8;
  
    doc.setFont(
      "helvetica",
      "bold"
    );
  
    write(
      "BILL TO",
      margin,
      y
    );
  
    y += 6;
  
    doc.setFont(
      "helvetica",
      "normal"
    );
  
    const customerLines =
      doc.splitTextToSize(
  
        bill.customerName ||
        "Customer",
  
        175
      );
  
    doc.text(
      customerLines,
      margin,
      y
    );
  
    y +=
      customerLines.length * 5 + 2;
  
    if (bill.customerPhone) {
  
      write(
  
        `Phone: ${bill.customerPhone}`,
  
        margin,
  
        y
      );
  
      y += 6;
    }
  
    write(
  
      `Vehicle: ${bill.vehicleNumber || "Not recorded"}`,
  
      margin,
  
      y
    );
  
    y += 12;
  
    // ========================================
    // PRODUCT TABLE HEADER
    // ========================================
  
    function drawTableHeader() {
  
      doc.setFillColor(
        232,
        238,
        248
      );
  
      doc.rect(
        margin,
        y - 6,
        180,
        10,
        "F"
      );
  
      doc.setTextColor(
        23,
        38,
        91
      );
  
      doc.setFont(
        "helvetica",
        "bold"
      );
  
      doc.setFontSize(9);
  
      write("PRODUCT", 18, y);
  
      write("BATCH", 109, y);
  
      write("QTY", 139, y, {
        align: "right",
      });
  
      write("PRICE", 161, y, {
        align: "right",
      });
  
      write("AMOUNT", 192, y, {
        align: "right",
      });
  
      y += 10;
    }
  
    ensureSpace(20);
  
    drawTableHeader();
  
    // ========================================
    // ORIGINAL SAVED PRODUCT ITEMS
    // ========================================
  
    for (const item of bill.items) {
  
      doc.setFont(
        "helvetica",
        "normal"
      );
  
      doc.setFontSize(9);
  
      const description = [
  
        item.productName ??
        item.productId ??
        "Product",
  
        item.flavour,
  
        item.size
          ? `(${item.size})`
          : "",
  
      ]
        .filter(Boolean)
        .join(" - ");
  
      const descriptionLines =
        doc.splitTextToSize(
          description,
          86
        );
  
      const savedBatch =
        batchNumber(item) ||
        "Not recorded";
  
      const batchLines =
        doc.splitTextToSize(
          savedBatch,
          23
        );
  
      const rowHeight = Math.max(
  
        10,
  
        descriptionLines.length * 5 + 4,
  
        batchLines.length * 5 + 4
      );
  
      if (y + rowHeight > 280) {
  
        doc.addPage();
  
        y = 20;
  
        drawTableHeader();
      }
  
      doc.setFont(
        "helvetica",
        "normal"
      );
  
      doc.setFontSize(9);
  
      doc.setTextColor(
        30,
        41,
        59
      );
  
      doc.text(
        descriptionLines,
        18,
        y
      );
  
      doc.text(
        batchLines,
        109,
        y
      );
  
      write(
        item.quantity,
        139,
        y,
        { align: "right" }
      );
  
      write(
  
        Number(item.unitPrice).toFixed(2),
  
        161,
  
        y,
  
        { align: "right" }
      );
  
      write(
  
        Number(item.lineTotal).toFixed(2),
  
        192,
  
        y,
  
        { align: "right" }
      );
  
      y += rowHeight;
  
      doc.setDrawColor(
        220,
        226,
        235
      );
  
      doc.line(
        16,
        y - 3,
        194,
        y - 3
      );
    }
  
    // ========================================
    // ORIGINAL INVOICE TOTAL
    // ========================================
  
    y += 8;
  
    ensureSpace(100);
  
    doc.setDrawColor(
      30,
      58,
      138
    );
  
    doc.setLineWidth(0.6);
  
    doc.line(
      110,
      y,
      195,
      y
    );
  
    y += 8;
  
    doc.setFont(
      "helvetica",
      "bold"
    );
  
    doc.setFontSize(12);
  
    write(
      "TOTAL",
      110,
      y
    );
  
    write(
  
      money(bill.totalAmount),
  
      194,
  
      y,
  
      { align: "right" }
    );
  
    y += 12;
  
    // ========================================
    // CURRENT CONFIRMED PAYMENT DETAILS
    // ========================================
  
    doc.setFont(
      "helvetica",
      "normal"
    );
  
    doc.setFontSize(10);
  
    const paymentRows = [
  
      [
        "Payment Method",
  
        paymentMethodName(
          bill.paymentMethod
        ),
      ],
  
      [
        "Payment Status",
  
        paymentStatusName(
          bill.paymentStatus
        ),
      ],
  
      [
        "Confirmed Cash",
  
        money(
          bill.confirmedCash
        ),
      ],
  
      [
        "Confirmed Bank / Cheque",
  
        money(
          bill.confirmedNonCash
        ),
      ],
  
      [
        "Total Confirmed Paid",
  
        money(
          bill.confirmedPaid
        ),
      ],
  
      [
        "Outstanding Balance",
  
        money(
          bill.remainingBalance
        ),
      ],
  
    ];
  
    for (
      const [label, value] of
      paymentRows
    ) {
  
      ensureSpace(8);
  
      write(
        `${label}:`,
        margin,
        y
      );
  
      write(
        value,
        194,
        y,
        { align: "right" }
      );
  
      y += 7;
    }
  
    y += 5;
  
    // ========================================
    // PAYMENT NOTE
    // ========================================
  
    const isPaid =
      bill.paymentStatus === "PAID" &&
      Number(bill.remainingBalance) === 0;
  
    const isVoided =
      ["CANCELLED", "VOIDED"].includes(
        bill.paymentStatus
      );
  
    const note = isVoided
  
      ? "This invoice is marked cancelled or voided."
  
      : isPaid
  
        ? (
            "Full payment has been confirmed " +
            "in the company records."
          )
  
        : (
            "This invoice is not proof of full payment. " +
            "Any outstanding balance remains payable."
          );
  
    const notes = [
  
      note,
  
      "Reprinted from the saved sales invoice record.",
  
      `Reprinted on: ${formatDateTime(
        new Date().toISOString()
      )}`,
  
    ];
  
    if (
      bill.items.some(
        (item) => !batchNumber(item)
      )
    ) {
      notes.push(
        "Some historical production batch references " +
        "were not recorded in the database."
      );
    }
  
    doc.setFontSize(9);
  
    doc.setTextColor(
      100,
      116,
      139
    );
  
    for (const text of notes) {
  
      const lines =
        doc.splitTextToSize(
          text,
          175
        );
  
      ensureSpace(
        lines.length * 5 + 5
      );
  
      doc.text(
        lines,
        margin,
        y
      );
  
      y +=
        lines.length * 5 + 4;
    }
  
    // ========================================
    // FOOTER
    // ========================================
  
    y += 10;
  
    ensureSpace(20);
  
    doc.setTextColor(
      30,
      58,
      138
    );
  
    doc.setFont(
      "helvetica",
      "bold"
    );
  
    write(
  
      "Thank you for choosing Sathutu Sina Dairies!",
  
      pageWidth / 2,
  
      y,
  
      { align: "center" }
    );
  
    y += 6;
  
    doc.setFont(
      "helvetica",
      "normal"
    );
  
    write(
  
      "Happiness in Every Scoop!",
  
      pageWidth / 2,
  
      y,
  
      { align: "center" }
    );
  
    // PAGE NUMBERS
  
    const totalPages =
      doc.getNumberOfPages();
  
    for (
      let page = 1;
      page <= totalPages;
      page++
    ) {
  
      doc.setPage(page);
  
      doc.setFontSize(8);
  
      doc.setTextColor(
        148,
        163,
        184
      );
  
      write(
  
        `${invoiceNumber(bill)} | Page ${page} of ${totalPages}`,
  
        pageWidth / 2,
  
        290,
  
        { align: "center" }
      );
    }
  
    return doc;
  }
  
  // ==========================================
  // GENERATE PDF FILENAME
  // ==========================================
  
  function pdfFileName(bill) {
  
    const status = String(
      bill.paymentStatus ?? "PENDING"
    ).replace(
      /[^A-Z0-9_-]/gi,
      "_"
    );
  
    return (
      `Invoice-${bill.id}-${status}.pdf`
    );
  }
  
  // ==========================================
  // PAYMENT SUMMARY CARD
  // ==========================================
  
  function PaymentCard({
    label,
    value,
    color = "text-[#17265B]",
  }) {
    return (
      <article className="rounded-xl border border-slate-200 bg-white p-4">
  
        <p className="text-xs font-semibold text-slate-500">
          {label}
        </p>
  
        <p className={`mt-2 text-xl font-bold ${color}`}>
          {value}
        </p>
  
      </article>
    );
  }
  
  // ==========================================
  // PAYMENT PROOF RECORDS
  // ==========================================
  
  function PaymentProofHistory({
    records = [],
  }) {
  
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
  
        <h3 className="flex items-center gap-2 font-bold text-[#17265B]">
  
          <Landmark
            size={20}
            className="text-[#3654FF]"
          />
  
          Bank / Cheque Payment History
  
        </h3>
  
        <p className="mt-2 text-xs text-slate-500">
  
          Payment evidence is displayed for
          reference only. Only the Admin can
          verify bank deposits or confirm
          cheque clearance.
  
        </p>
  
        {records.length === 0 && (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
  
            No bank transfer or cheque evidence
            has been submitted for this invoice.
  
          </p>
        )}
  
        <div className="mt-4 space-y-3">
  
          {records.map((payment, index) => (
  
            <article
              key={
                payment.id ??
                payment.paymentId ??
                index
              }
              className="rounded-xl border border-slate-200 p-4"
            >
  
              <div className="flex flex-wrap items-center justify-between gap-3">
  
                <div>
  
                  <p className="font-semibold text-[#17265B]">
  
                    {paymentMethodName(
                      payment.method
                    )}
  
                  </p>
  
                  <p className="mt-1 font-bold">
  
                    {money(payment.amount)}
  
                  </p>
  
                </div>
  
                <span
                  className={
                    "rounded-full px-3 py-1.5 " +
                    "text-xs font-bold " +
  
                    statusColor(
                      payment.status
                    )
                  }
                >
  
                  {proofStatusName(
                    payment.status
                  )}
  
                </span>
  
              </div>
  
              <div className="mt-4 grid gap-3 text-xs text-slate-600 sm:grid-cols-2">
  
                <p>
  
                  <strong>Submitted:</strong>{" "}
  
                  {formatDateTime(
                    payment.createdAt
                  )}
  
                </p>
  
                {payment.transferReference && (
                  <p>
  
                    <strong>
                      Transfer Reference:
                    </strong>{" "}
  
                    {payment.transferReference}
  
                  </p>
                )}
  
                {payment.chequeNumber && (
                  <p>
  
                    <strong>
                      Cheque Number:
                    </strong>{" "}
  
                    {payment.chequeNumber}
  
                  </p>
                )}
  
                {payment.issuingBank && (
                  <p>
  
                    <strong>
                      Issuing Bank:
                    </strong>{" "}
  
                    {payment.issuingBank}
  
                  </p>
                )}
  
                {payment.chequeDate && (
                  <p>
  
                    <strong>
                      Cheque Date:
                    </strong>{" "}
  
                    {payment.chequeDate}
  
                  </p>
                )}
  
                {payment.proofOriginalName && (
                  <p className="break-all">
  
                    <strong>
                      Evidence File:
                    </strong>{" "}
  
                    {payment.proofOriginalName}
  
                  </p>
                )}
  
                {payment.reviewedAt && (
                  <p>
  
                    <strong>Reviewed:</strong>{" "}
  
                    {formatDateTime(
                      payment.reviewedAt
                    )}
  
                  </p>
                )}
  
                {payment.confirmedAt && (
                  <p>
  
                    <strong>Confirmed:</strong>{" "}
  
                    {formatDateTime(
                      payment.confirmedAt
                    )}
  
                  </p>
                )}
  
              </div>
  
              {payment.rejectionReason && (
                <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
  
                  <strong>
                    Rejection Reason:
                  </strong>{" "}
  
                  {payment.rejectionReason}
  
                </p>
              )}
  
            </article>
          ))}
  
        </div>
  
      </section>
    );
  }
  
  // ==========================================
  // MAIN INVOICE DETAILS COMPONENT
  // ==========================================
  
  export default function SalesInvoiceDetails({
    billId,
    onClose,
  }) {
  
    const [bill, setBill] =
      useState(null);
  
    const [loading, setLoading] =
      useState(true);
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [generatingPDF, setGeneratingPDF] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [success, setSuccess] =
      useState("");
  
    const [stale, setStale] =
      useState(false);
  
    const mountedRef =
      useRef(false);
  
    const requestRef =
      useRef(0);
  
    const pdfBusyRef =
      useRef(false);
  
    const refreshBusyRef =
      useRef(false);
  
    const dialogRef =
      useRef(null);
  
    const closeButtonRef =
      useRef(null);
  
    const previousFocusRef =
      useRef(null);
  
    // ========================================
    // LOAD SELECTED INVOICE
    // ========================================
  
    const loadInvoice = useCallback(
      async ({ background = false } = {}) => {
  
        if (refreshBusyRef.current) {
          return null;
        }
  
        refreshBusyRef.current = true;
  
        const requestId =
          ++requestRef.current;
  
        if (background) {
  
          setRefreshing(true);
  
        } else {
  
          setLoading(true);
  
          setBill(null);
        }
  
        setError("");
  
        try {
  
          const latest =
            await loadSavedInvoice(billId);
  
          if (
            !mountedRef.current ||
            requestId !== requestRef.current
          ) {
            return null;
          }
  
          setBill(latest);
  
          setStale(false);
  
          return latest;
  
        } catch (err) {
  
          if (
            mountedRef.current &&
            requestId === requestRef.current
          ) {
  
            setError(
              err?.message ||
              "Unable to load the saved invoice."
            );
  
            setStale(true);
          }
  
          return null;
  
        } finally {
  
          if (
            requestId === requestRef.current
          ) {
  
            refreshBusyRef.current = false;
  
            if (mountedRef.current) {
  
              setLoading(false);
  
              setRefreshing(false);
            }
          }
        }
      },
      [billId]
    );
  
    // ========================================
    // INITIAL LOAD
    // ========================================
  
    useEffect(() => {
  
      mountedRef.current = true;
  
      refreshBusyRef.current = false;
  
      loadInvoice();
  
      return () => {
  
        mountedRef.current = false;
  
        requestRef.current += 1;
  
        refreshBusyRef.current = false;
      };
  
    }, [loadInvoice]);
  
    // ========================================
    // MODAL SCROLL LOCK AND FOCUS
    // ========================================
  
    useEffect(() => {
  
      const previousOverflow =
        document.body.style.overflow;
  
      previousFocusRef.current =
        document.activeElement;
  
      document.body.style.overflow =
        "hidden";
  
      closeButtonRef.current?.focus();
  
      return () => {
  
        document.body.style.overflow =
          previousOverflow;
  
        previousFocusRef.current?.focus?.();
      };
  
    }, []);
  
    // ========================================
    // KEYBOARD SUPPORT
    // ========================================
  
    useEffect(() => {
  
      function handleKeyDown(event) {
  
        if (
          event.key === "Escape" &&
          !pdfBusyRef.current
        ) {
  
          event.preventDefault();
  
          onClose?.();
  
          return;
        }
  
        if (event.key !== "Tab") {
          return;
        }
  
        const elements =
          dialogRef.current?.querySelectorAll(
  
            'button:not([disabled]), ' +
            '[href], ' +
            'input:not([disabled]), ' +
            'select:not([disabled]), ' +
            'textarea:not([disabled]), ' +
            '[tabindex="0"]'
          );
  
        if (!elements?.length) {
          return;
        }
  
        const first = elements[0];
  
        const last =
          elements[elements.length - 1];
  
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
  
        document.removeEventListener(
          "keydown",
          handleKeyDown
        );
      };
  
    }, [onClose]);
  
    // ========================================
    // MANUAL REFRESH
    // ========================================
  
    async function refreshInvoice() {
  
      if (
        refreshing ||
        generatingPDF
      ) {
        return;
      }
  
      setSuccess("");
  
      const latest =
        await loadInvoice({
          background: true,
        });
  
      if (
        latest &&
        mountedRef.current
      ) {
        setSuccess(
          "Latest invoice and payment details retrieved."
        );
      }
    }
  
    // ========================================
    // DOWNLOAD OR SHARE SAVED INVOICE PDF
    //
    // Always retrieve the latest saved invoice
    // before generating the PDF.
    //
    // Does not create another sales bill.
    // Does not change stock or payments.
    // ========================================
  
    async function exportInvoice(mode) {
  
      if (
        pdfBusyRef.current ||
        refreshBusyRef.current ||
        !bill
      ) {
        return;
      }
  
      pdfBusyRef.current = true;
  
      setGeneratingPDF(true);
  
      setError("");
  
      setSuccess("");
  
      try {
  
        const latest =
          await loadSavedInvoice(billId);
  
        if (!mountedRef.current) {
          return;
        }
  
        setBill(latest);
  
        setStale(false);
  
        const doc =
          buildInvoicePDF(latest);
  
        const filename =
          pdfFileName(latest);
  
        // DOWNLOAD PDF
  
        if (mode === "download") {
  
          doc.save(filename);
  
          setSuccess(
            "Saved invoice PDF downloaded successfully."
          );
  
          return;
        }
  
        // SHARE PDF
  
        const blob =
          doc.output("blob");
  
        const file = new File(
  
          [blob],
  
          filename,
  
          {
            type: "application/pdf",
          }
        );
  
        const shareData = {
  
          title:
            `Invoice ${invoiceNumber(latest)}`,
  
          text:
            "Your sales invoice from Sathutu Sina Dairies.",
  
          files: [file],
        };
  
        if (
          navigator.share &&
          navigator.canShare?.(
            shareData
          )
        ) {
  
          try {
  
            await navigator.share(
              shareData
            );
  
            if (mountedRef.current) {
  
              setSuccess(
                "Invoice shared successfully."
              );
            }
  
          } catch (shareError) {
  
            if (
              shareError.name === "AbortError"
            ) {
              return;
            }
  
            // Some browsers restrict sharing
            // after asynchronous network calls.
            // Download the PDF as a fallback.
  
            doc.save(filename);
  
            if (mountedRef.current) {
  
              setSuccess(
                "Invoice downloaded. Attach it " +
                "to WhatsApp or an email."
              );
            }
          }
  
        } else {
  
          doc.save(filename);
  
          setSuccess(
            "Invoice downloaded. Attach it " +
            "to WhatsApp or an email."
          );
        }
  
      } catch (err) {
  
        if (mountedRef.current) {
  
          setError(
            err?.message ||
            "Unable to generate the invoice PDF."
          );
        }
  
      } finally {
  
        pdfBusyRef.current = false;
  
        if (mountedRef.current) {
  
          setGeneratingPDF(false);
        }
      }
    }
  
    // ========================================
    // DERIVED INVOICE INFORMATION
    // ========================================
  
    const hasMissingBatches =
      Array.isArray(bill?.items) &&
      bill.items.some(
        (item) => !batchNumber(item)
      );
  
    const isNonCash =
      ["BANK_TRANSFER", "CHEQUE"].includes(
        bill?.paymentMethod
      );
  
    const isPaid =
      bill?.paymentStatus === "PAID" &&
      Number(bill?.remainingBalance) === 0;
  
    // ========================================
    // MAIN MODAL RENDER
    // ========================================
  
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
  
          if (
            event.target === event.currentTarget &&
            !pdfBusyRef.current
          ) {
            onClose?.();
          }
        }}
      >
  
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="saved-invoice-title"
          className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#FFF9F3] shadow-2xl"
        >
  
          {/* ================================== */}
          {/* MODAL HEADER */}
          {/* ================================== */}
  
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white p-5">
  
            <div className="flex items-center gap-3">
  
              <div className="rounded-xl bg-[#EEF1FF] p-3 text-[#3654FF]">
  
                <ReceiptText size={25} />
  
              </div>
  
              <div>
  
                <h2
                  id="saved-invoice-title"
                  className="text-xl font-bold text-[#17265B]"
                >
  
                  {bill
                    ? invoiceNumber(bill)
                    : `Invoice INV-${billId}`}
  
                </h2>
  
                <p className="mt-1 text-xs text-slate-500">
  
                  Saved Sales Invoice
  
                </p>
  
              </div>
  
            </div>
  
            <div className="flex items-center gap-3">
  
              <button
                type="button"
                onClick={refreshInvoice}
                disabled={
                  loading ||
                  refreshing ||
                  generatingPDF
                }
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-[#3654FF] disabled:opacity-50"
              >
  
                <RefreshCw
                  size={17}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                {refreshing
                  ? "Refreshing..."
                  : "Refresh"}
  
              </button>
  
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                disabled={generatingPDF}
                aria-label="Close invoice details"
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
  
                <X size={24} />
  
              </button>
  
            </div>
  
          </header>
  
          {/* ================================== */}
          {/* SCROLLABLE INVOICE BODY */}
          {/* ================================== */}
  
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
  
            {/* LOADING */}
  
            {loading && (
              <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
  
                <Loader2
                  size={24}
                  className="animate-spin text-[#3654FF]"
                />
  
                Loading saved invoice...
  
              </div>
            )}
  
            {/* ERROR */}
  
            {error && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
  
                <AlertCircle
                  size={20}
                  className="shrink-0"
                />
  
                <div>
  
                  <p className="font-bold">
                    Invoice operation failed
                  </p>
  
                  <p className="mt-1">
                    {error}
                  </p>
  
                  <button
                    type="button"
                    onClick={refreshInvoice}
                    disabled={
                      refreshing ||
                      generatingPDF
                    }
                    className="mt-2 font-bold underline disabled:opacity-50"
                  >
  
                    Retry Invoice Retrieval
  
                  </button>
  
                </div>
  
              </div>
            )}
  
            {/* SUCCESS */}
  
            {success && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl bg-green-50 p-4 text-sm text-green-700"
              >
  
                <CheckCircle2 size={20} />
  
                {success}
  
              </div>
            )}
  
            {/* STALE DATA WARNING */}
  
            {stale && bill && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
  
                The latest invoice refresh failed.
                The displayed details may be outdated.
                Refresh successfully before exporting
                the invoice.
  
              </div>
            )}
  
            {/* ================================== */}
            {/* SAVED INVOICE CONTENT */}
            {/* ================================== */}
  
            {!loading && bill && (
              <>
  
                {/* COMPANY AND CUSTOMER INFORMATION */}
  
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
  
                  <div className="flex flex-wrap items-start justify-between gap-4">
  
                    <div>
  
                      <h3 className="font-serif text-xl font-bold text-[#17265B]">
  
                        Sathutu Sina Dairies
  
                      </h3>
  
                      <p className="mt-1 text-sm text-slate-500">
  
                        Ice Cream and Dairy Products
  
                      </p>
  
                    </div>
  
                    <span
                      className={
                        "inline-flex items-center gap-2 " +
                        "rounded-full px-4 py-2 " +
                        "text-xs font-bold " +
  
                        statusColor(
                          bill.paymentStatus
                        )
                      }
                    >
  
                      {isPaid
                        ? <CheckCircle2 size={16} />
                        : <Clock3 size={16} />}
  
                      {paymentStatusName(
                        bill.paymentStatus
                      )}
  
                    </span>
  
                  </div>
  
                  <div className="mt-6 grid gap-5 border-t border-slate-100 pt-5 sm:grid-cols-2">
  
                    <div className="flex items-start gap-3">
  
                      <Store
                        size={19}
                        className="mt-1 text-[#3654FF]"
                      />
  
                      <div>
  
                        <p className="text-xs text-slate-500">
  
                          Customer / Shop
  
                        </p>
  
                        <p className="mt-1 font-bold">
  
                          {bill.customerName ||
                            "Not recorded"}
  
                        </p>
  
                      </div>
  
                    </div>
  
                    <div className="flex items-start gap-3">
  
                      <Phone
                        size={19}
                        className="mt-1 text-[#3654FF]"
                      />
  
                      <div>
  
                        <p className="text-xs text-slate-500">
  
                          Customer Phone
  
                        </p>
  
                        <p className="mt-1 font-bold">
  
                          {bill.customerPhone ||
                            "Not recorded"}
  
                        </p>
  
                      </div>
  
                    </div>
  
                    <div className="flex items-start gap-3">
  
                      <Truck
                        size={19}
                        className="mt-1 text-[#3654FF]"
                      />
  
                      <div>
  
                        <p className="text-xs text-slate-500">
  
                          Original Sales Vehicle
  
                        </p>
  
                        <p className="mt-1 font-bold">
  
                          {bill.vehicleNumber ||
                            "Not recorded"}
  
                        </p>
  
                      </div>
  
                    </div>
  
                    <div className="flex items-start gap-3">
  
                      <CalendarDays
                        size={19}
                        className="mt-1 text-[#3654FF]"
                      />
  
                      <div>
  
                        <p className="text-xs text-slate-500">
  
                          Original Invoice Date
  
                        </p>
  
                        <p className="mt-1 font-bold">
  
                          {formatDateTime(
                            bill.createdAt
                          )}
  
                        </p>
  
                      </div>
  
                    </div>
  
                    <div className="flex items-start gap-3">
  
                      <CreditCard
                        size={19}
                        className="mt-1 text-[#3654FF]"
                      />
  
                      <div>
  
                        <p className="text-xs text-slate-500">
  
                          Payment Method
  
                        </p>
  
                        <p className="mt-1 font-bold">
  
                          {paymentMethodName(
                            bill.paymentMethod
                          )}
  
                        </p>
  
                      </div>
  
                    </div>
  
                  </div>
  
                </section>
  
                {/* ================================== */}
                {/* ORIGINAL SAVED INVOICE ITEMS */}
                {/* ================================== */}
  
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
  
                  <h3 className="flex items-center gap-2 font-bold text-[#17265B]">
  
                    <Package
                      size={20}
                      className="text-[#3654FF]"
                    />
  
                    Original Sold Products
  
                  </h3>
  
                  <p className="mt-2 text-xs text-slate-500">
  
                    Prices and batch numbers are
                    retrieved from the original
                    saved invoice.
  
                  </p>
  
                  <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
  
                    <table className="w-full min-w-[720px] text-left text-sm">
  
                      <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
  
                        <tr>
  
                          <th className="p-3">
                            Product
                          </th>
  
                          <th className="p-3">
                            Flavour
                          </th>
  
                          <th className="p-3">
                            Batch No.
                          </th>
  
                          <th className="p-3 text-right">
                            Qty
                          </th>
  
                          <th className="p-3 text-right">
                            Unit Price
                          </th>
  
                          <th className="p-3 text-right">
                            Line Total
                          </th>
  
                        </tr>
  
                      </thead>
  
                      <tbody>
  
                        {bill.items.map((item, index) => (
  
                          <tr
                            key={
                              `${item.itemId ??
                                item.id ??
                                index}-${index}`
                            }
                            className="border-t border-slate-100"
                          >
  
                            <td className="p-3">
  
                              <p className="font-semibold">
  
                                {item.productName ||
                                  item.productId ||
                                  "Product"}
  
                              </p>
  
                              {item.size && (
                                <p className="mt-1 text-xs text-slate-500">
  
                                  {item.size}
  
                                </p>
                              )}
  
                            </td>
  
                            <td className="p-3">
  
                              {item.flavour ||
                                "—"}
  
                            </td>
  
                            <td className="p-3">
  
                              {batchNumber(item) ? (
  
                                <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700">
  
                                  {batchNumber(item)}
  
                                </span>
  
                              ) : (
  
                                <span className="text-xs text-amber-700">
  
                                  Not recorded
  
                                </span>
  
                              )}
  
                            </td>
  
                            <td className="p-3 text-right">
  
                              {item.quantity}
  
                            </td>
  
                            <td className="whitespace-nowrap p-3 text-right">
  
                              {money(item.unitPrice)}
  
                            </td>
  
                            <td className="whitespace-nowrap p-3 text-right font-bold">
  
                              {money(item.lineTotal)}
  
                            </td>
  
                          </tr>
                        ))}
  
                        {bill.items.length === 0 && (
                          <tr>
  
                            <td
                              colSpan={6}
                              className="p-6 text-center text-slate-500"
                            >
  
                              No saved invoice items
                              were returned.
  
                            </td>
  
                          </tr>
                        )}
  
                      </tbody>
  
                    </table>
  
                  </div>
  
                  {hasMissingBatches && (
                    <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
  
                      <AlertCircle
                        size={17}
                        className="shrink-0"
                      />
  
                      Some historical invoice lines
                      do not have recorded batch
                      references. Missing values are
                      not reconstructed or invented.
  
                    </div>
                  )}
  
                </section>
  
                {/* ================================== */}
                {/* FINANCIAL SUMMARY */}
                {/* ================================== */}
  
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
  
                  <h3 className="flex items-center gap-2 font-bold text-[#17265B]">
  
                    <Wallet
                      size={20}
                      className="text-[#3654FF]"
                    />
  
                    Invoice Payment Summary
  
                  </h3>
  
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  
                    <PaymentCard
  
                      label="Original Invoice Total"
  
                      value={money(
                        bill.totalAmount
                      )}
  
                    />
  
                    <PaymentCard
  
                      label="Confirmed Cash"
  
                      value={money(
                        bill.confirmedCash
                      )}
  
                      color="text-emerald-700"
  
                    />
  
                    <PaymentCard
  
                      label="Confirmed Bank / Cheque"
  
                      value={money(
                        bill.confirmedNonCash
                      )}
  
                      color="text-emerald-700"
  
                    />
  
                    <PaymentCard
  
                      label="Total Confirmed Paid"
  
                      value={money(
                        bill.confirmedPaid
                      )}
  
                      color="text-emerald-700"
  
                    />
  
                    <PaymentCard
  
                      label="Remaining Balance"
  
                      value={money(
                        bill.remainingBalance
                      )}
  
                      color={
                        Number(
                          bill.remainingBalance
                        ) > 0
                          ? "text-rose-600"
                          : "text-emerald-700"
                      }
  
                    />
  
                    <PaymentCard
  
                      label="Payment Status"
  
                      value={paymentStatusName(
                        bill.paymentStatus
                      )}
  
                    />
  
                  </div>
  
                  {isPaid && (
                    <div className="mt-5 flex items-center gap-2 rounded-xl bg-green-50 p-4 text-sm font-semibold text-green-700">
  
                      <CheckCircle2 size={20} />
  
                      Full invoice payment has
                      been confirmed.
  
                    </div>
                  )}
  
                  {Number(
                    bill.remainingBalance
                  ) > 0 && (
  
                    <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
  
                      <AlertCircle
                        size={20}
                        className="shrink-0"
                      />
  
                      This invoice contains an
                      outstanding balance.
                      Reprinting the invoice does
                      not confirm payment or modify
                      its balance.
  
                    </div>
                  )}
  
                  {bill.savedPaymentStatus &&
                    bill.savedPaymentStatus !==
                      bill.paymentStatus &&
                    !(
                      bill.savedPaymentStatus === "PARTIALLY_PAID" &&
                      bill.paymentStatus === "PARTIAL"
                    ) && (
  
                      <p className="mt-4 text-xs text-amber-700">
  
                        Saved payment status differs
                        from the status calculated
                        using confirmed payment
                        records. The financial
                        summary above uses confirmed
                        payment amounts.
  
                      </p>
                    )}
  
                </section>
  
                {/* ================================== */}
                {/* BANK / CHEQUE PAYMENT HISTORY */}
                {/* ================================== */}
  
                {isNonCash && (
  
                  <PaymentProofHistory
                    records={bill.payments}
                  />
  
                )}
  
                {/* READ-ONLY NOTICE */}
  
                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs leading-relaxed text-blue-800">
  
                  This is a read-only historical
                  invoice. Downloading or sharing
                  the PDF does not create another
                  invoice, deduct lorry stock or
                  modify payment records.
  
                </div>
  
              </>
            )}
  
          </div>
  
          {/* ================================== */}
          {/* MODAL FOOTER */}
          {/* ================================== */}
  
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white p-4 sm:p-5">
  
            <button
  
              type="button"
  
              onClick={onClose}
  
              disabled={generatingPDF}
  
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
  
            >
  
              Close
  
            </button>
  
            <button
  
              type="button"
  
              onClick={() =>
                exportInvoice("share")
              }
  
              disabled={
                loading ||
                refreshing ||
                generatingPDF ||
                stale ||
                !bill ||
                bill.items.length === 0
              }
  
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EEF1FF] px-5 py-3 text-sm font-bold text-[#17265B] hover:bg-[#DDE3FF] disabled:opacity-50"
  
            >
  
              <Share2 size={17} />
  
              Share Invoice
  
            </button>
  
            <button
  
              type="button"
  
              onClick={() =>
                exportInvoice("download")
              }
  
              disabled={
                loading ||
                refreshing ||
                generatingPDF ||
                stale ||
                !bill ||
                bill.items.length === 0
              }
  
              className={buttonClass}
  
            >
  
              {generatingPDF ? (
  
                <Loader2
                  size={17}
                  className="animate-spin"
                />
  
              ) : (
  
                <Download size={17} />
  
              )}
  
              {generatingPDF
                ? "Preparing Invoice..."
                : "Download Invoice PDF"}
  
            </button>
  
          </footer>
  
        </section>
  
      </div>
    );
  }