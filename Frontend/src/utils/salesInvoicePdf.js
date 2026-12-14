import { jsPDF } from "jspdf";

import { salesBillingApi } from
  "../services/salesBillingApi";

// ==========================================
// COMPANY CONFIGURATION
// ==========================================

const COMPANY_NAME =
  "SATHUTU SINA DAIRIES";

const COMPANY_DESCRIPTION =
  "Ice Cream and Dairy Products";

const COMPANY_COUNTRY =
  "Sri Lanka";

const BUSINESS_TIME_ZONE =
  "Asia/Colombo";

const PAGE_WIDTH = 210;

const PAGE_MARGIN = 15;

const PAGE_BOTTOM = 278;

// ==========================================
// MONEY VALIDATION
//
// Do not silently convert missing financial
// information into zero.
// ==========================================

function requireMoney(value, label) {
  if (
    value == null ||
    String(value).trim() === "" ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    throw new Error(
      `Missing or invalid ${label}.`
    );
  }

  const amount = Number(value);

  const cents = Math.round(
    amount * 100
  );

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isSafeInteger(cents) ||
    Math.abs(
      amount - cents / 100
    ) > 0.000001
  ) {
    throw new Error(
      `Invalid ${label}.`
    );
  }

  return cents / 100;
}

function money(value) {
  return (
    "Rs. " +
    Number(value).toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 2,

        maximumFractionDigits: 2,
      }
    )
  );
}

// ==========================================
// DATE FORMATTER
// ==========================================

function formatDateTime(value) {
  if (!value) {
    return "Not recorded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return date.toLocaleString(
    "en-GB",
    {
      timeZone: BUSINESS_TIME_ZONE,

      day: "2-digit",

      month: "short",

      year: "numeric",

      hour: "2-digit",

      minute: "2-digit",

      hour12: true,
    }
  );
}

// ==========================================
// PAYMENT LABELS
// ==========================================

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

      VOIDED: "Voided",

      CANCELLED: "Cancelled",
    }[normalized] ||

    normalized.replaceAll("_", " ") ||

    "Unknown"
  );
}

// ==========================================
// SAVED INVOICE HELPERS
// ==========================================

function validBillId(value) {
  const id = Number(value);

  if (
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Invalid saved invoice ID."
    );
  }

  return id;
}

function invoiceNumber(bill) {
  return (
    bill.invoiceNumber ||
    `INV-${bill.id ?? bill.billId}`
  );
}

function savedBatchNumber(item) {
  return String(
    item.batchNumber ??
    item.batch_number ??
    ""
  ).trim();
}

// ==========================================
// VALIDATE SAVED INVOICE ITEMS
//
// Historical unit prices are taken only
// from the original saved sales invoice.
//
// Current wholesale prices are never used.
// ==========================================

function validateInvoiceItems(items) {
  if (
    !Array.isArray(items) ||
    items.length === 0
  ) {
    throw new Error(
      "Saved invoice items are unavailable."
    );
  }

  return items.map((item, index) => {
    if (
      !item ||
      typeof item !== "object"
    ) {
      throw new Error(
        `Invalid invoice item at row ${index + 1}.`
      );
    }

    const quantity = Number(
      item.quantity
    );

    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      throw new Error(
        `Invalid saved quantity at row ${index + 1}.`
      );
    }

    const unitPrice = requireMoney(
      item.unitPrice,
      "saved unit price"
    );

    const lineTotal = requireMoney(
      item.lineTotal,
      "saved line total"
    );

    return {
      ...item,

      quantity,

      unitPrice,

      lineTotal,

      batchNumber:
        savedBatchNumber(item),
    };
  });
}

// ==========================================
// VALIDATE FINANCIAL INFORMATION
//
// Confirmed cash and confirmed non-cash
// payments remain separate.
//
// Pending bank slips and uncleared cheques
// must not be included in confirmed totals.
// ==========================================

export function normalizeSavedInvoice(
  bill
) {
  if (
    !bill ||
    typeof bill !== "object"
  ) {
    throw new Error(
      "Saved sales invoice is required."
    );
  }

  const id = validBillId(
    bill.id ?? bill.billId
  );

  const items =
    validateInvoiceItems(bill.items);

  const totalAmount = requireMoney(
    bill.totalAmount,
    "invoice total"
  );

  const confirmedCash = requireMoney(
    bill.confirmedCash,
    "confirmed cash"
  );

  const confirmedNonCash = requireMoney(
    bill.confirmedNonCash,
    "confirmed non-cash payments"
  );

  const totalCents = Math.round(
    totalAmount * 100
  );

  const cashCents = Math.round(
    confirmedCash * 100
  );

  const nonCashCents = Math.round(
    confirmedNonCash * 100
  );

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

  // Verify any additional financial totals
  // supplied by Spring Boot.

  if (bill.confirmedPaid != null) {
    const reportedPaid = requireMoney(
      bill.confirmedPaid,
      "reported confirmed payments"
    );

    if (
      Math.round(reportedPaid * 100) !==
      paidCents
    ) {
      throw new Error(
        "Confirmed payment totals are inconsistent."
      );
    }
  }

  if (bill.remainingBalance != null) {
    const reportedBalance = requireMoney(
      bill.remainingBalance,
      "reported remaining balance"
    );

    if (
      Math.round(reportedBalance * 100) !==
      totalCents - paidCents
    ) {
      throw new Error(
        "Invoice balance is inconsistent."
      );
    }
  }

  // Verify original saved invoice items
  // against the saved invoice total.

  let itemTotalCents = 0;

  for (const item of items) {
    const lineCents = Math.round(
      item.lineTotal * 100
    );

    const calculatedLineCents =
      Math.round(item.unitPrice * 100) *
      item.quantity;

    if (
      !Number.isSafeInteger(
        calculatedLineCents
      ) ||
      calculatedLineCents !== lineCents
    ) {
      throw new Error(
        "A saved invoice line total is inconsistent."
      );
    }

    itemTotalCents += lineCents;
  }

  if (
    !Number.isSafeInteger(itemTotalCents) ||
    itemTotalCents !== totalCents
  ) {
    throw new Error(
      "Saved invoice items do not match the original invoice total."
    );
  }

  const originalStatus = String(
    bill.paymentStatus ?? ""
  ).toUpperCase();

  const paymentStatus =
    ["VOIDED", "CANCELLED"].includes(
      originalStatus
    )
      ? originalStatus

      : paidCents >= totalCents
        ? "PAID"

        : paidCents > 0
          ? "PARTIAL"

          : "PENDING";

  return {
    ...bill,

    id,

    invoiceNumber:
      invoiceNumber({
        ...bill,
        id,
      }),

    items,

    totalAmount,

    confirmedCash,

    confirmedNonCash,

    confirmedPaid,

    remainingBalance,

    paymentStatus,
  };
}

// ==========================================
// RETRIEVE LATEST SAVED INVOICE
//
// GET /api/sales/bills/{billId}
//
// The service independently validates
// the authenticated manager's ownership.
//
// No new sales invoice is created.
// ==========================================

export async function getLatestSavedInvoice(
  billId,
  options = {}
) {
  const id = validBillId(billId);

  const bill = await salesBillingApi.getBill(
    id,
    options
  );

  if (
    Number(bill?.id ?? bill?.billId) !== id
  ) {
    throw new Error(
      "Spring Boot returned the wrong invoice."
    );
  }

  return normalizeSavedInvoice(bill);
}

// ==========================================
// BUILD SALES INVOICE PDF
//
// Returns a jsPDF instance.
//
// Existing company branding and general
// sales invoice design are preserved.
//
// Supports historical invoices without
// production batch snapshots.
// ==========================================

export function buildSalesInvoicePdf(
  sourceBill,
  {
    reprint = false,
  } = {}
) {
  const bill =
    normalizeSavedInvoice(sourceBill);

  const doc = new jsPDF({
    orientation: "portrait",

    unit: "mm",

    format: "a4",
  });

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
    if (y + height > PAGE_BOTTOM) {
      doc.addPage();

      y = 20;
    }
  }

  function writeParagraph(
    value,
    x = PAGE_MARGIN,
    width = 175
  ) {
    const lines = doc.splitTextToSize(
      String(value ?? ""),
      width
    );

    const height =
      lines.length * 5 + 3;

    ensureSpace(height);

    doc.text(
      lines,
      x,
      y
    );

    y += height;
  }

  // ========================================
  // COMPANY HEADER
  // ========================================

  doc.setTextColor(
    23, 38, 91
  );

  doc.setFont(
    "helvetica",
    "bold"
  );

  doc.setFontSize(20);

  write(
    COMPANY_NAME,
    PAGE_MARGIN,
    y
  );

  y += 7;

  doc.setFont(
    "helvetica",
    "normal"
  );

  doc.setFontSize(10);

  write(
    COMPANY_DESCRIPTION,
    PAGE_MARGIN,
    y
  );

  y += 5;

  write(
    COMPANY_COUNTRY,
    PAGE_MARGIN,
    y
  );

  doc.setFont(
    "helvetica",
    "bold"
  );

  doc.setFontSize(12);

  write(
    "SALES INVOICE",

    PAGE_WIDTH - PAGE_MARGIN,

    21,

    {
      align: "right",
    }
  );

  doc.setDrawColor(
    30, 58, 138
  );

  doc.setLineWidth(0.8);

  doc.line(
    PAGE_MARGIN,
    38,
    195,
    38
  );

  y = 48;

  // ========================================
  // ORIGINAL INVOICE INFORMATION
  // ========================================

  doc.setFont(
    "helvetica",
    "normal"
  );

  doc.setFontSize(10);

  doc.setTextColor(
    30, 41, 59
  );

  write(
    `Invoice No: ${invoiceNumber(bill)}`,
    PAGE_MARGIN,
    y
  );

  y += 6;

  write(
    `Invoice Date: ${formatDateTime(bill.createdAt)}`,
    PAGE_MARGIN,
    y
  );

  y += 9;

  doc.setFont(
    "helvetica",
    "bold"
  );

  write(
    "BILL TO",
    PAGE_MARGIN,
    y
  );

  y += 6;

  doc.setFont(
    "helvetica",
    "normal"
  );

  writeParagraph(
    bill.customerName ||
    bill.shopName ||
    "Customer"
  );

  if (bill.customerPhone) {
    writeParagraph(
      `Phone: ${bill.customerPhone}`
    );
  }

  writeParagraph(
    `Vehicle: ${bill.vehicleNumber || "Not recorded"}`
  );

  y += 7;

  // ========================================
  // PRODUCT TABLE HEADER
  // ========================================

  function drawTableHeader() {
    doc.setFillColor(
      232, 238, 248
    );

    doc.rect(
      PAGE_MARGIN,

      y - 6,

      180,

      10,

      "F"
    );

    doc.setFont(
      "helvetica",
      "bold"
    );

    doc.setFontSize(9);

    doc.setTextColor(
      23, 38, 91
    );

    write(
      "PRODUCT",
      18,
      y
    );

    write(
      "BATCH",
      100,
      y
    );

    write(
      "QTY",
      132,
      y,
      { align: "right" }
    );

    write(
      "PRICE",
      159,
      y,
      { align: "right" }
    );

    write(
      "AMOUNT",
      192,
      y,
      { align: "right" }
    );

    y += 10;
  }

  ensureSpace(20);

  drawTableHeader();

  // ========================================
  // ORIGINAL SAVED INVOICE ITEMS
  // ========================================

  for (const item of bill.items) {
    doc.setFont(
      "helvetica",
      "normal"
    );

    doc.setFontSize(9);

    const description = [
      item.productName ||
      item.productId ||
      "Product",

      item.flavour,

      item.size
        ? `(${item.size})`
        : "",
    ]
      .filter(Boolean)
      .join(" - ");

    const productLines =
      doc.splitTextToSize(
        description,
        77
      );

    const batchLines =
      doc.splitTextToSize(
        item.batchNumber ||
        "Not recorded",
        20
      );

    const rowHeight = Math.max(
      10,

      productLines.length * 5 + 4,

      batchLines.length * 5 + 4
    );

    if (y + rowHeight > PAGE_BOTTOM) {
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
      30, 41, 59
    );

    doc.text(
      productLines,
      18,
      y
    );

    doc.text(
      batchLines,
      100,
      y
    );

    write(
      item.quantity,
      132,
      y,
      { align: "right" }
    );

    write(
      item.unitPrice.toFixed(2),
      159,
      y,
      { align: "right" }
    );

    write(
      item.lineTotal.toFixed(2),
      192,
      y,
      { align: "right" }
    );

    y += rowHeight;

    doc.setDrawColor(
      220, 226, 235
    );

    doc.setLineWidth(0.2);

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

  y += 9;

  ensureSpace(90);

  doc.setDrawColor(
    30, 58, 138
  );

  doc.setLineWidth(0.6);

  doc.line(
    105,
    y,
    195,
    y
  );

  y += 9;

  doc.setFont(
    "helvetica",
    "bold"
  );

  doc.setFontSize(12);

  write(
    "TOTAL",
    105,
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
  // CONFIRMED PAYMENT INFORMATION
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
    ensureSpace(9);

    write(
      label,
      PAGE_MARGIN,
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

  y += 8;

  // ========================================
  // PAYMENT NOTE
  // ========================================

  doc.setFontSize(9);

  doc.setTextColor(
    100, 116, 139
  );

  const isPaid =
    bill.paymentStatus === "PAID" &&
    bill.remainingBalance === 0;

  const isVoided =
    ["VOIDED", "CANCELLED"].includes(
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

  writeParagraph(note);

  // ========================================
  // HISTORICAL INVOICE INFORMATION
  // ========================================

  if (reprint) {
    writeParagraph(
      "Reprinted from the original saved sales invoice."
    );

    writeParagraph(
      `Reprinted on: ${formatDateTime(
        new Date().toISOString()
      )}`
    );
  }

  if (
    bill.items.some(
      (item) => !item.batchNumber
    )
  ) {
    writeParagraph(
      "Some historical production batch numbers " +
      "were not recorded in the database."
    );
  }

  // ========================================
  // FOOTER
  // ========================================

  y += 10;

  ensureSpace(20);

  doc.setTextColor(
    30, 58, 138
  );

  doc.setFont(
    "helvetica",
    "bold"
  );

  write(
    "Thank you for choosing Sathutu Sina Dairies!",

    PAGE_WIDTH / 2,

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

    PAGE_WIDTH / 2,

    y,

    { align: "center" }
  );

  // ========================================
  // PAGE NUMBERS
  // ========================================

  const pages =
    doc.getNumberOfPages();

  for (
    let page = 1;
    page <= pages;
    page++
  ) {
    doc.setPage(page);

    doc.setFontSize(8);

    doc.setTextColor(
      148, 163, 184
    );

    write(
      `${invoiceNumber(bill)} | Page ${page} of ${pages}`,

      PAGE_WIDTH / 2,

      290,

      { align: "center" }
    );
  }

  return doc;
}

// ==========================================
// PDF FILENAME
// ==========================================

export function getInvoicePdfFileName(bill) {
  const id = validBillId(
    bill.id ?? bill.billId
  );

  const status = String(
    bill.paymentStatus ||
    "PENDING"
  ).replace(
    /[^a-zA-Z0-9_-]/g,
    "_"
  );

  return (
    `Invoice-${id}-${status}.pdf`
  );
}

// ==========================================
// GENERATE INVOICE PDF
//
// Compatibility alias.
// ==========================================

export function generateInvoicePdf(
  bill,
  options = {}
) {
  return buildSalesInvoicePdf(
    bill,
    options
  );
}

// ==========================================
// CREATE INVOICE PDF BLOB
// ==========================================

export function createInvoicePdfBlob(
  bill,
  options = {}
) {
  return buildSalesInvoicePdf(
    bill,
    options
  ).output("blob");
}

// ==========================================
// DOWNLOAD SAVED INVOICE
//
// Accepts either:
// - Saved invoice object.
// - Numeric invoice ID.
//
// Fetch the latest confirmed payment
// information before generating the PDF.
// ==========================================

export async function downloadInvoicePdf(
  billOrId,
  options = {}
) {
  const id = validBillId(
    typeof billOrId === "object"
      ? billOrId?.id ?? billOrId?.billId

      : billOrId
  );

  const bill =
    await getLatestSavedInvoice(
      id,
      options
    );

  const doc =
    buildSalesInvoicePdf(
      bill,
      {
        reprint:
          options.reprint ?? true,
      }
    );

  const filename =
    getInvoicePdfFileName(bill);

  doc.save(filename);

  return {
    bill,
    filename,
    downloaded: true,
  };
}

// ==========================================
// SHARE SAVED INVOICE
//
// Mobile:
// Uses supported native file sharing.
//
// Desktop / unsupported browsers:
// Downloads the PDF instead.
//
// Does not automatically send WhatsApp
// messages or emails.
// ==========================================

export async function shareInvoicePdf(
  billOrId,
  options = {}
) {
  const id = validBillId(
    typeof billOrId === "object"
      ? billOrId?.id ?? billOrId?.billId

      : billOrId
  );

  const bill =
    await getLatestSavedInvoice(
      id,
      options
    );

  const doc =
    buildSalesInvoicePdf(
      bill,
      {
        reprint:
          options.reprint ?? true,
      }
    );

  const filename =
    getInvoicePdfFileName(bill);

  if (
    typeof File !== "undefined" &&
    typeof navigator !== "undefined"
  ) {
    const file = new File(
      [doc.output("blob")],

      filename,

      {
        type: "application/pdf",
      }
    );

    const shareData = {
      title:
        `Invoice ${invoiceNumber(bill)}`,

      text:
        "Your sales invoice from Sathutu Sina Dairies.",

      files: [file],
    };

    if (
      navigator.share &&
      navigator.canShare?.(shareData)
    ) {
      try {
        await navigator.share(
          shareData
        );

        return {
          bill,
          filename,

          shared: true,

          downloaded: false,
        };

      } catch (error) {
        if (error?.name === "AbortError") {
          return {
            bill,
            filename,

            cancelled: true,

            shared: false,

            downloaded: false,
          };
        }

        // Browser user-activation restrictions
        // may prevent sharing after a fetch.
        // Download the file as a fallback.
      }
    }
  }

  doc.save(filename);

  return {
    bill,
    filename,

    shared: false,

    downloaded: true,
  };
}

// ==========================================
// COMPATIBILITY EXPORTS
// ==========================================

export const buildInvoicePDF =
  buildSalesInvoicePdf;

export const generateSalesInvoicePDF =
  buildSalesInvoicePdf;

export const downloadSalesInvoicePDF =
  downloadInvoicePdf;

export const shareSalesInvoicePDF =
  shareInvoicePdf;

// ==========================================
// DEFAULT EXPORT
// ==========================================

const salesInvoicePdf = {

  normalizeSavedInvoice,

  getLatestSavedInvoice,

  buildSalesInvoicePdf,

  buildInvoicePDF,

  generateInvoicePdf,

  generateSalesInvoicePDF,

  createInvoicePdfBlob,

  getInvoicePdfFileName,

  downloadInvoicePdf,

  downloadSalesInvoicePDF,

  shareInvoicePdf,

  shareSalesInvoicePDF,
};

export default salesInvoicePdf;