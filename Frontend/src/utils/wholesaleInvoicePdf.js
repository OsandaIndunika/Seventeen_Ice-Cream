// src/utils/wholesaleInvoicePdf.js

import { jsPDF } from "jspdf";

import { autoTable } from "jspdf-autotable";

// =====================================================
// PDF CONFIGURATION
// =====================================================

const COMPANY_NAME = "SEVENTEEN ICE CREAM";

const INVOICE_TITLE = "WHOLESALE INVOICE";

const TIME_ZONE = "Asia/Colombo";

const PAGE_MARGIN = 14;

const COLORS = {
  navy: [23, 38, 91],

  blue: [54, 84, 255],

  text: [30, 41, 59],

  muted: [100, 116, 139],

  border: [226, 232, 240],

  light: [248, 250, 252],

  white: [255, 255, 255],

  green: [21, 128, 61],

  amber: [180, 83, 9],

  red: [185, 28, 28],
};

// =====================================================
// GENERAL VALUE HELPERS
// =====================================================

function safeText(value, fallback = "-") {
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

  const text = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return text || fallback;
}

function numberValue(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    !value.trim()
  ) {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : null;
}

// =====================================================
// MONEY FORMATTING
//
// No financial values are recalculated.
//
// Missing amounts are shown as unavailable,
// not incorrectly converted to zero.
// =====================================================

function money(value, currency = "LKR") {
  const amount = numberValue(value);

  if (amount === null) {
    return "Unavailable";
  }

  const currencyCode =
    safeText(currency, "LKR")
      .toUpperCase();

  const formatted = amount.toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    }
  );

  if (currencyCode === "LKR") {
    return `Rs. ${formatted}`;
  }

  return `${currencyCode} ${formatted}`;
}

// =====================================================
// QUANTITY FORMATTING
// =====================================================

function quantityText(value) {
  const quantity = numberValue(value);

  if (
    quantity === null ||
    quantity <= 0 ||
    !Number.isInteger(quantity)
  ) {
    return "-";
  }

  return quantity.toLocaleString("en-LK");
}

// =====================================================
// DATE FORMATTING
//
// Preserves the original saved invoice date.
//
// Uses Asia/Colombo for timestamps.
//
// Missing dates are never replaced with
// the current date.
// =====================================================

function formatInvoiceDate(value) {
  if (!value) {
    return "-";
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

  // The backend is configured for Asia/Colombo.
  // Treat timestamps without an explicit offset
  // as Sri Lankan local time.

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
    return "-";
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
//
// Supports either a saved address string
// or a structured address response.
//
// No GPS coordinates are printed.
// =====================================================

function formatAddress(address) {
  if (typeof address === "string") {
    return safeText(address);
  }

  if (
    !address ||
    typeof address !== "object"
  ) {
    return "-";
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

  const uniqueParts = [...new Set(parts)];

  return uniqueParts.length
    ? uniqueParts.join(", ")
    : "-";
}

// =====================================================
// PAYMENT METHOD DISPLAY
//
// The selected checkout method is preserved.
//
// CREDIT remains a separate checkout method
// even though payments are collected as cash.
// =====================================================

function paymentMethodLabel(value) {
  const method = safeText(value, "")
    .trim()
    .toUpperCase();

  switch (method) {
    case "CASH":
      return "Cash";

    case "BANK":
    case "BANK_TRANSFER":
    case "BANK TRANSFER":
      return "Bank Transfer";

    case "CHEQUE":
    case "CHECK":
      return "Cheque";

    case "CREDIT":
      return "Credit";

    default:
      return safeText(value);
  }
}

// =====================================================
// PAYMENT STATUS DISPLAY
//
// Use actual backend-calculated paymentStatus.
//
// Do not replace it with recordedPaymentStatus.
// =====================================================

function paymentStatusLabel(value) {
  const status = safeText(value, "")
    .toUpperCase();

  switch (status) {
    case "PAID":
      return "Paid";

    case "PARTIALLY_PAID":
      return "Partially Paid";

    case "PENDING":
      return "Pending";

    case "OVERPAID":
      return "Overpaid";

    case "UNVERIFIED":
      return "Unverified";

    case "PENDING_REVIEW":
      return "Awaiting Review";

    case "APPROVED":
      return "Awaiting Clearance";

    case "REJECTED":
      return "Rejected";

    default:
      return status
        ? status.replace(/_/g, " ")
        : "Unavailable";
  }
}

// =====================================================
// ORDER AND DELIVERY STATUS
// =====================================================

function statusLabel(value) {
  const status = safeText(value, "")
    .toUpperCase();

  switch (status) {
    case "PLACED":
      return "Placed";

    case "WAITING":
      return "Waiting";

    case "PROCESSING":
    case "ASSIGNED":
      return "Processing";

    case "IN_TRANSIT":
    case "ON_THE_WAY":
      return "On the Way";

    case "DELIVERED":
      return "Delivered";

    case "COMPLETED":
      return "Completed";

    case "CANCELLED":
    case "CANCELED":
      return "Cancelled";

    case "REJECTED":
      return "Rejected";

    default:
      return status
        ? status.replace(/_/g, " ")
        : "-";
  }
}

function paymentStatusColor(value) {
  const status = safeText(value, "")
    .toUpperCase();

  switch (status) {
    case "PAID":
      return COLORS.green;

    case "PARTIALLY_PAID":
    case "PENDING":
    case "PENDING_REVIEW":
    case "APPROVED":
      return COLORS.amber;

    case "REJECTED":
    case "OVERPAID":
      return COLORS.red;

    default:
      return COLORS.muted;
  }
}

// =====================================================
// PAYMENT RULE DESCRIPTION
//
// Informational text only.
//
// No payment operation is performed by the PDF.
// =====================================================

function paymentTerms(invoice) {
  const method = safeText(
    invoice.paymentMethod,
    ""
  ).toUpperCase();

  switch (method) {
    case "CASH":
      return (
        "Full outstanding payment is required " +
        "using cash."
      );

    case "BANK":
    case "BANK_TRANSFER":
    case "BANK TRANSFER":
      return (
        "Full outstanding payment is required " +
        "through bank transfer. Payment is " +
        "confirmed after Admin verification."
      );

    case "CHEQUE":
    case "CHECK":
      return (
        "Full outstanding payment is required " +
        "using cheque. Payment is confirmed " +
        "after cheque clearance."
      );

    case "CREDIT":
      return (
        "Partial cash payments may be made " +
        "to the authorized Sales Manager. " +
        "The remaining balance is outstanding credit."
      );

    default:
      return "";
  }
}

// =====================================================
// SAFE FILE NAME
// =====================================================

function safeFileName(invoice) {
  const invoiceNumber = safeText(
    invoice.invoiceNumber,
    `WS-INV-${invoice.orderId}`
  );

  const sanitized = invoiceNumber
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);

  return (
    `${sanitized || "wholesale-invoice"}.pdf`
  );
}

// =====================================================
// VALIDATE INVOICE BEFORE PDF GENERATION
// =====================================================

function validateInvoice(invoice) {
  if (
    !invoice ||
    typeof invoice !== "object" ||
    Array.isArray(invoice)
  ) {
    throw new Error(
      "Valid wholesale invoice details are required."
    );
  }

  const orderId =
    String(invoice.orderId ?? "").trim();

  if (!/^[1-9]\d*$/.test(orderId)) {
    throw new Error(
      "The wholesale invoice order ID is invalid."
    );
  }

  if (
    typeof invoice.invoiceNumber !== "string" ||
    !invoice.invoiceNumber.trim()
  ) {
    throw new Error(
      "The wholesale invoice number is unavailable."
    );
  }

  if (
    !Array.isArray(invoice.items) ||
    invoice.items.length === 0
  ) {
    throw new Error(
      "Invoice product details are unavailable. " +
      "Please reload the invoice before downloading."
    );
  }

  if (
    numberValue(invoice.totalAmount) === null ||
    numberValue(invoice.totalAmount) <= 0
  ) {
    throw new Error(
      "The original invoice total is unavailable or invalid."
    );
  }

  return invoice;
}

// =====================================================
// PDF PAGE HELPERS
// =====================================================

function pageWidth(doc) {
  return doc.internal.pageSize.getWidth();
}

function pageHeight(doc) {
  return doc.internal.pageSize.getHeight();
}

function contentWidth(doc) {
  return pageWidth(doc) - PAGE_MARGIN * 2;
}

function ensureSpace(
  doc,
  startY,
  requiredHeight = 15
) {
  const bottomLimit =
    pageHeight(doc) - 22;

  if (
    startY + requiredHeight >
    bottomLimit
  ) {
    doc.addPage();

    return 20;
  }

  return startY;
}

function lastTableY(doc, fallback) {
  return (
    doc.lastAutoTable?.finalY ??
    fallback
  );
}

// =====================================================
// DRAW SECTION HEADING
// =====================================================

function sectionHeading(doc, title, startY) {
  const y = ensureSpace(
    doc,
    startY,
    15
  );

  doc.setFont("helvetica", "bold");

  doc.setFontSize(11);

  doc.setTextColor(...COLORS.navy);

  doc.text(
    title,
    PAGE_MARGIN,
    y
  );

  return y + 5;
}

// =====================================================
// DRAW COMPANY HEADER
// =====================================================

function drawHeader(doc, invoice) {
  const width = pageWidth(doc);

  const rightX =
    width - PAGE_MARGIN;

  // Company heading.

  doc.setFont("helvetica", "bold");

  doc.setFontSize(22);

  doc.setTextColor(...COLORS.navy);

  doc.text(
    "SEVENTEEN",
    PAGE_MARGIN,
    22
  );

  doc.setFont("helvetica", "normal");

  doc.setFontSize(11);

  doc.setTextColor(...COLORS.muted);

  doc.text(
    "ICE CREAM",
    PAGE_MARGIN,
    29
  );

  // Invoice heading.

  doc.setFont("helvetica", "bold");

  doc.setFontSize(13);

  doc.setTextColor(...COLORS.navy);

  doc.text(
    INVOICE_TITLE,
    rightX,
    20,
    {
      align: "right",
    }
  );

  doc.setFont("helvetica", "normal");

  doc.setFontSize(9);

  doc.setTextColor(...COLORS.text);

  const invoiceNumberLines =
    doc.splitTextToSize(
      safeText(invoice.invoiceNumber),
      85
    );

  doc.text(
    invoiceNumberLines,
    rightX,
    27,
    {
      align: "right",
    }
  );

  const dateY =
    Math.max(
      34,
      27 + invoiceNumberLines.length * 4
    );

  doc.setTextColor(...COLORS.muted);

  doc.text(
    `Date: ${formatInvoiceDate(
      invoice.invoiceDate
    )}`,
    rightX,
    dateY,
    {
      align: "right",
    }
  );

  const dividerY = dateY + 6;

  doc.setDrawColor(...COLORS.blue);

  doc.setLineWidth(0.8);

  doc.line(
    PAGE_MARGIN,
    dividerY,
    rightX,
    dividerY
  );

  doc.setLineWidth(0.2);

  return dividerY + 7;
}

// =====================================================
// DRAW CUSTOMER AND ORDER DETAILS
// =====================================================

function drawCustomerDetails(
  doc,
  invoice,
  startY
) {
  const y = sectionHeading(
    doc,
    "CUSTOMER AND ORDER INFORMATION",
    startY
  );

  const customerRows = [
    [
      "Customer",
      safeText(invoice.customerName),
      "Order ID",
      safeText(invoice.orderId),
    ],

    [
      "Shop",
      safeText(invoice.shopName),
      "Purchase Order",
      safeText(invoice.purchaseOrderNumber),
    ],

    [
      "Email",
      safeText(invoice.email),
      "Order Status",
      statusLabel(invoice.orderStatus),
    ],

    [
      "Phone",
      safeText(invoice.phone),
      "Delivery Status",
      statusLabel(invoice.deliveryStatus),
    ],

    [
      "Billing Address",
      formatAddress(invoice.billingAddress),
      "Vehicle",
      safeText(invoice.vehicleNumber),
    ],

    [
      "Delivery Address",
      formatAddress(invoice.deliveryAddress),
      "Payment Method",
      paymentMethodLabel(
        invoice.paymentMethod
      ),
    ],
  ];

  autoTable(doc, {
    startY: y,

    theme: "grid",

    margin: {
      left: PAGE_MARGIN,

      right: PAGE_MARGIN,

      top: 20,

      bottom: 20,
    },

    body: customerRows,

    styles: {
      font: "helvetica",

      fontSize: 8.5,

      cellPadding: 3,

      textColor: COLORS.text,

      lineColor: COLORS.border,

      lineWidth: 0.15,

      overflow: "linebreak",

      valign: "middle",
    },

    columnStyles: {
      0: {
        cellWidth: 27,

        fontStyle: "bold",

        fillColor: COLORS.light,
      },

      1: {
        cellWidth: 65,
      },

      2: {
        cellWidth: 29,

        fontStyle: "bold",

        fillColor: COLORS.light,
      },

      3: {
        cellWidth: "auto",
      },
    },

    rowPageBreak: "avoid",
  });

  return lastTableY(doc, y) + 10;
}

// =====================================================
// DRAW ORIGINAL ORDER ITEMS
//
// Uses backend fields:
//
// productId
// productName
// size
// flavour
// quantity
// unitPrice
// lineTotal
//
// Original saved prices are never replaced
// using current catalogue prices.
//
// Line totals are not recalculated.
// =====================================================

function drawInvoiceItems(
  doc,
  invoice,
  startY
) {
  const y = sectionHeading(
    doc,
    "ORDERED PRODUCTS",
    startY
  );

  const currency =
    safeText(invoice.currency, "LKR");

  const rows = invoice.items.map(
    (item, index) => [
      String(index + 1),

      safeText(
        item?.productName,
        safeText(item?.productId)
      ),

      safeText(item?.size),

      safeText(item?.flavour),

      quantityText(item?.quantity),

      money(
        item?.unitPrice,
        currency
      ),

      money(
        item?.lineTotal,
        currency
      ),
    ]
  );

  autoTable(doc, {
    startY: y,

    margin: {
      left: PAGE_MARGIN,

      right: PAGE_MARGIN,

      top: 20,

      bottom: 20,
    },

    head: [
      [
        "#",
        "Product",
        "Size",
        "Flavour",
        "Qty",
        "Unit Price",
        "Amount",
      ],
    ],

    body: rows,

    theme: "grid",

    showHead: "everyPage",

    rowPageBreak: "avoid",

    styles: {
      font: "helvetica",

      fontSize: 8,

      cellPadding: 2.7,

      textColor: COLORS.text,

      lineColor: COLORS.border,

      lineWidth: 0.15,

      overflow: "linebreak",

      valign: "middle",
    },

    headStyles: {
      fillColor: COLORS.navy,

      textColor: COLORS.white,

      fontStyle: "bold",

      fontSize: 8,

      halign: "left",
    },

    alternateRowStyles: {
      fillColor: COLORS.light,
    },

    columnStyles: {
      0: {
        cellWidth: 9,

        halign: "center",
      },

      1: {
        cellWidth: 44,
      },

      2: {
        cellWidth: 20,
      },

      3: {
        cellWidth: 27,
      },

      4: {
        cellWidth: 12,

        halign: "center",
      },

      5: {
        cellWidth: 35,

        halign: "right",
      },

      6: {
        cellWidth: 35,

        halign: "right",
      },
    },

    didParseCell(data) {
      if (
        data.section === "head" &&
        data.column.index >= 4
      ) {
        data.cell.styles.halign =
          data.column.index === 4
            ? "center"
            : "right";
      }
    },
  });

  return lastTableY(doc, y) + 9;
}

// =====================================================
// DRAW ORIGINAL INVOICE TOTALS
//
// IMPORTANT:
//
// All amounts come from the backend.
//
// No invoice balance calculation.
//
// No example payment figures.
//
// No assumption that missing payment
// amounts are zero.
//
// Only verified confirmed payments are shown
// as paid when paymentReconciled is true.
// =====================================================

function drawFinancialTotals(
  doc,
  invoice,
  startY
) {
  const currency = safeText(
    invoice.currency,
    "LKR"
  );

  const reconciled =
    invoice.paymentReconciled === true;

  const totalRows = [
    [
      "Product Subtotal",

      money(
        invoice.productSubtotal,
        currency
      ),
    ],

    [
      "Delivery Charge",

      money(
        invoice.deliveryCharge,
        currency
      ),
    ],

    [
      "Tax Amount",

      money(
        invoice.taxAmount,
        currency
      ),
    ],

    [
      "INVOICE TOTAL",

      money(
        invoice.totalAmount,
        currency
      ),
    ],

    [
      "Confirmed Paid Amount",

      reconciled
        ? money(
            invoice.paidAmount,
            currency
          )
        : "Unverified",
    ],

    [
      "Outstanding Balance",

      reconciled
        ? money(
            invoice.outstandingBalance,
            currency
          )
        : "Unverified",
    ],
  ];

  const overpaid =
    numberValue(invoice.overpaidAmount);

  if (
    reconciled &&
    overpaid !== null &&
    overpaid > 0
  ) {
    totalRows.push([
      "Overpaid Amount",

      money(
        invoice.overpaidAmount,
        currency
      ),
    ]);
  }

  totalRows.push([
    "Payment Status",

    reconciled
      ? paymentStatusLabel(
          invoice.paymentStatus
        )
      : "Unverified",
  ]);

  const tableWidth = 104;

  const left =
    pageWidth(doc) -
    PAGE_MARGIN -
    tableWidth;

  // Keep the financial summary together
  // where possible.

  const estimatedHeight =
    totalRows.length * 10 + 12;

  const y = ensureSpace(
    doc,
    startY,
    estimatedHeight
  );

  autoTable(doc, {
    startY: y,

    tableWidth,

    margin: {
      left,

      right: PAGE_MARGIN,

      top: 20,

      bottom: 20,
    },

    body: totalRows,

    theme: "grid",

    pageBreak: "avoid",

    rowPageBreak: "avoid",

    styles: {
      font: "helvetica",

      fontSize: 9,

      cellPadding: 3,

      textColor: COLORS.text,

      lineColor: COLORS.border,

      lineWidth: 0.15,

      overflow: "linebreak",
    },

    columnStyles: {
      0: {
        cellWidth: 55,

        fontStyle: "bold",
      },

      1: {
        cellWidth: 49,

        halign: "right",
      },
    },

    didParseCell(data) {
      if (data.section !== "body") {
        return;
      }

      const rowLabel =
        totalRows[data.row.index]?.[0];

      if (
        rowLabel === "INVOICE TOTAL"
      ) {
        data.cell.styles.fillColor =
          COLORS.navy;

        data.cell.styles.textColor =
          COLORS.white;

        data.cell.styles.fontStyle =
          "bold";

        data.cell.styles.fontSize =
          10;
      }

      if (
        rowLabel === "Confirmed Paid Amount"
      ) {
        data.cell.styles.textColor =
          reconciled
            ? COLORS.green
            : COLORS.muted;
      }

      if (
        rowLabel === "Outstanding Balance"
      ) {
        const outstanding =
          numberValue(
            invoice.outstandingBalance
          );

        data.cell.styles.textColor =
          !reconciled ||
          outstanding === null
            ? COLORS.muted
            : outstanding > 0
              ? COLORS.amber
              : COLORS.green;

        data.cell.styles.fontStyle =
          "bold";
      }

      if (
        rowLabel === "Overpaid Amount"
      ) {
        data.cell.styles.textColor =
          COLORS.red;
      }

      if (
        rowLabel === "Payment Status"
      ) {
        data.cell.styles.fillColor =
          COLORS.light;

        data.cell.styles.textColor =
          reconciled
            ? paymentStatusColor(
                invoice.paymentStatus
              )
            : COLORS.muted;

        data.cell.styles.fontStyle =
          "bold";
      }
    },
  });

  return lastTableY(doc, y) + 9;
}

// =====================================================
// DRAW WRAPPED NOTES
// =====================================================

function drawWrappedParagraph(
  doc,
  text,
  startY
) {
  const content = safeText(text, "");

  if (!content) {
    return startY;
  }

  doc.setFont(
    "helvetica",
    "normal"
  );

  doc.setFontSize(8.5);

  doc.setTextColor(...COLORS.muted);

  const lines = doc.splitTextToSize(
    content,
    contentWidth(doc)
  );

  let y = startY;

  for (const line of lines) {
    y = ensureSpace(
      doc,
      y,
      5
    );

    doc.text(
      line,
      PAGE_MARGIN,
      y
    );

    y += 4.5;
  }

  return y + 2;
}

// =====================================================
// DRAW PAYMENT INFORMATION
//
// Invoice is not a payment receipt unless
// the actual payment information supports it.
//
// Pending bank slips and uncleared cheques
// are not treated as confirmed payments.
// =====================================================

function drawPaymentInformation(
  doc,
  invoice,
  startY
) {
  const headingY = sectionHeading(
    doc,
    "PAYMENT INFORMATION",
    startY
  );

  let y = headingY + 1;

  const terms = paymentTerms(invoice);

  if (terms) {
    y = drawWrappedParagraph(
      doc,
      terms,
      y
    );
  }

  const backendNote = safeText(
    invoice.paymentNote,
    ""
  );

  if (backendNote) {
    y = drawWrappedParagraph(
      doc,
      backendNote,
      y
    );
  }

  if (
    invoice.paymentReconciled !== true
  ) {
    y = drawWrappedParagraph(
      doc,
      "Confirmed payment information is " +
        "currently unavailable. This invoice " +
        "must not be treated as proof of payment.",
      y
    );
  } else {
    y = drawWrappedParagraph(
      doc,
      "Payment information reflects confirmed " +
        "payment records available at the time " +
        "the invoice details were retrieved.",
      y
    );
  }

  const invoiceType = safeText(
    invoice.invoiceType,
    ""
  );

  if (
    invoiceType.toUpperCase() ===
    "ORDER_BASED"
  ) {
    y = drawWrappedParagraph(
      doc,
      "This invoice is based on the original " +
        "wholesale order. It does not by itself " +
        "confirm delivery or full payment.",
      y
    );
  }

  return y + 3;
}

// =====================================================
// DRAW THANK-YOU MESSAGE
// =====================================================

function drawThankYou(doc, startY) {
  const y = ensureSpace(
    doc,
    startY,
    12
  );

  doc.setFont("helvetica", "bold");

  doc.setFontSize(10);

  doc.setTextColor(...COLORS.navy);

  doc.text(
    "Thank you for your business.",
    pageWidth(doc) / 2,
    y,
    {
      align: "center",
    }
  );
}

// =====================================================
// DRAW FOOTER ON ALL PAGES
// =====================================================

function drawPageFooters(doc, invoice) {
  const totalPages =
    doc.getNumberOfPages();

  for (
    let page = 1;
    page <= totalPages;
    page += 1
  ) {
    doc.setPage(page);

    const width = pageWidth(doc);

    const height = pageHeight(doc);

    const rightX =
      width - PAGE_MARGIN;

    doc.setDrawColor(...COLORS.border);

    doc.setLineWidth(0.2);

    doc.line(
      PAGE_MARGIN,
      height - 17,
      rightX,
      height - 17
    );

    doc.setFont(
      "helvetica",
      "normal"
    );

    doc.setFontSize(8);

    doc.setTextColor(...COLORS.muted);

    doc.text(
      "Computer-generated wholesale invoice",
      PAGE_MARGIN,
      height - 12
    );

    doc.text(
      `Page ${page} of ${totalPages}`,
      rightX,
      height - 12,
      {
        align: "right",
      }
    );

    // Small continuation header for
    // multi-page invoices.

    if (page > 1) {
      doc.setFontSize(8);

      doc.setTextColor(...COLORS.muted);

      doc.text(
        COMPANY_NAME,
        PAGE_MARGIN,
        11
      );

      doc.text(
        safeText(invoice.invoiceNumber)
          .slice(0, 65),
        rightX,
        11,
        {
          align: "right",
        }
      );
    }
  }
}

// =====================================================
// CREATE COMPLETE WHOLESALE INVOICE PDF
//
// Returns a jsPDF document.
//
// Does not automatically download or print.
//
// Does not send any financial modification
// request to Spring Boot.
// =====================================================

export function createWholesaleInvoicePdf(
  invoice
) {
  validateInvoice(invoice);

  const doc = new jsPDF({
    orientation: "portrait",

    unit: "mm",

    format: "a4",

    compress: true,
  });

  doc.setProperties({
    title:
      `${INVOICE_TITLE} ` +
      safeText(invoice.invoiceNumber),

    subject: "Wholesale purchase invoice",

    author: COMPANY_NAME,

    creator:
      "Seventeen Ice Cream Management System",
  });

  let y = drawHeader(
    doc,
    invoice
  );

  y = drawCustomerDetails(
    doc,
    invoice,
    y
  );

  y = drawInvoiceItems(
    doc,
    invoice,
    y
  );

  y = drawFinancialTotals(
    doc,
    invoice,
    y
  );

  y = drawPaymentInformation(
    doc,
    invoice,
    y
  );

  drawThankYou(
    doc,
    y
  );

  drawPageFooters(
    doc,
    invoice
  );

  doc.setPage(1);

  return doc;
}

// =====================================================
// DOWNLOAD WHOLESALE INVOICE
//
// Example usage:
//
// downloadWholesaleInvoicePdf(invoice);
//
// File name is based on actual invoice number.
// =====================================================

export function downloadWholesaleInvoicePdf(
  invoice
) {
  const doc =
    createWholesaleInvoicePdf(invoice);

  const filename =
    safeFileName(invoice);

  doc.save(filename);

  return filename;
}

// =====================================================
// GENERATE PDF BLOB
//
// Can be used by a future PDF preview component.
// =====================================================

export function getWholesaleInvoicePdfBlob(
  invoice
) {
  const doc =
    createWholesaleInvoicePdf(invoice);

  return doc.output("blob");
}

// =====================================================
// OPEN PDF IN A NEW BROWSER TAB
//
// Call directly from a user click to reduce
// the likelihood of popup blocking.
//
// Browser-specific PDF viewers are responsible
// for displaying or printing the document.
// =====================================================

function openPdfDocument(
  invoice,
  { print = false } = {}
) {
  if (typeof window === "undefined") {
    throw new Error(
      "PDF preview requires a browser."
    );
  }

  // Generate the PDF before opening the tab.
  // Invalid invoices will not leave blank tabs.

  const doc =
    createWholesaleInvoicePdf(invoice);

  if (print) {
    doc.autoPrint();
  }

  const blob = doc.output("blob");

  const url = window.URL.createObjectURL(
    blob
  );

  let previewWindow;

  try {
    previewWindow = window.open(
      "",
      "_blank"
    );

    if (!previewWindow) {
      throw new Error(
        "The PDF window was blocked. " +
        "Please allow popups or download " +
        "the invoice instead."
      );
    }

    // Prevent the new window from accessing
    // the original application window.

    previewWindow.opener = null;

    previewWindow.location.replace(url);

    // Release the browser object URL after
    // allowing the PDF viewer time to load.

    window.setTimeout(() => {
      window.URL.revokeObjectURL(url);
    }, 300000);

    return true;
  } catch (error) {
    window.URL.revokeObjectURL(url);

    try {
      previewWindow?.close();
    } catch {
      // Browser may already have closed the tab.
    }

    throw error;
  }
}

// =====================================================
// PREVIEW WHOLESALE INVOICE PDF
// =====================================================

export function previewWholesaleInvoicePdf(
  invoice
) {
  return openPdfDocument(
    invoice,
    {
      print: false,
    }
  );
}

// =====================================================
// PRINT WHOLESALE INVOICE PDF
//
// Requests printing through the PDF viewer.
//
// Some browsers ignore PDF autoPrint.
// In that case, the customer can use the
// viewer's built-in Print button.
// =====================================================

export function printWholesaleInvoicePdf(
  invoice
) {
  return openPdfDocument(
    invoice,
    {
      print: true,
    }
  );
}

// =====================================================
// DEFAULT EXPORT
// =====================================================

export default downloadWholesaleInvoicePdf;