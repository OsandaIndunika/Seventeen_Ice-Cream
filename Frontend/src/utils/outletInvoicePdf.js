
import { jsPDF } from "jspdf";

// =====================================================
// PDF CONFIGURATION
// =====================================================

const COMPANY_NAME = "SEVENTEEN";

const COMPANY_SUBTITLE = "ICE CREAM";

const FACTORY_TIME_ZONE = "Asia/Colombo";

const DEFAULT_CURRENCY = "Rs.";

// =====================================================
// COMMON HELPERS
// =====================================================

function hasValue(value) {
  return (
    value !== null &&
    value !== undefined &&
    value !== ""
  );
}

function isValidNumber(value) {
  return (
    hasValue(value) &&
    typeof value !== "boolean" &&
    String(value).trim() !== "" &&
    Number.isFinite(Number(value))
  );
}

function formatMoney(value) {
  if (!isValidNumber(value)) {
    return "N/A";
  }

  return `${DEFAULT_CURRENCY} ${Number(
    value
  ).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatQuantity(value) {
  if (!isValidNumber(value)) {
    return "N/A";
  }

  return Number(value).toLocaleString("en-LK", {
    maximumFractionDigits: 3,
  });
}

function formatLabel(value) {
  if (!hasValue(value)) {
    return "N/A";
  }

  return String(value).replace(/_/g, " ");
}

function safeText(value) {
  if (!hasValue(value)) {
    return "N/A";
  }

  return String(value)
    .replace(/—/g, "N/A")
    .replace(/–/g, "-")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

// =====================================================
// DATE AND TIME FORMATTING
//
// LocalDateTime values returned by Spring Boot
// are treated as Sri Lankan local timestamps.
//
// Offset-aware timestamps are converted to
// Asia/Colombo.
// =====================================================

function formatDateTime(value) {
  if (!value) {
    return "N/A";
  }

  const raw = String(value);

  const localMatch = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/
  );

  if (localMatch) {
    const [
      ,
      year,
      month,
      day,
      hour,
      minute,
    ] = localMatch;

    const hours = Number(hour);

    const period =
      hours >= 12 ? "PM" : "AM";

    return (
      `${day}/${month}/${year}, ` +
      `${hours % 12 || 12}:${minute} ${period}`
    );
  }

  const dateOnlyMatch = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (dateOnlyMatch) {
    const [, year, month, day] =
      dateOnlyMatch;

    return `${day}/${month}/${year}`;
  }

  const date = new Date(raw);

  if (Number.isNaN(date.getTime())) {
    return raw;
  }

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

// =====================================================
// FLAVOUR FORMATTING
// =====================================================

function formatFlavours(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }

        return (
          item?.flavour ??
          item?.flavourName ??
          item?.name ??
          ""
        );
      })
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

// =====================================================
// ARRAY VALIDATION
// =====================================================

function optionalArray(value, label) {
  if (
    value === null ||
    value === undefined
  ) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new Error(
      `Invalid ${label} received from server.`
    );
  }

  if (
    value.some(
      (item) =>
        !item ||
        typeof item !== "object" ||
        Array.isArray(item)
    )
  ) {
    throw new Error(
      `Invalid item found in ${label}.`
    );
  }

  return value;
}

// =====================================================
// INVOICE RESPONSE NORMALIZATION
//
// Supports saved invoice details and previously
// normalized invoice objects.
//
// Never retrieves current product prices.
// =====================================================

export function normalizeOutletInvoice(
  response,
  fallbackSaleId = null
) {
  if (
    !response ||
    typeof response !== "object" ||
    Array.isArray(response)
  ) {
    throw new Error(
      "Invoice information is unavailable."
    );
  }

  const invoice =
    response.data ?? response;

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

  const saleId =
    header.saleId ??
    invoice.saleId ??
    header.id ??
    fallbackSaleId;

  const rawPackagedItems =
    invoice.packagedItems ??
    invoice.productItems ??
    invoice.items ??
    invoice.saleItems ??
    header.packagedItems ??
    header.items;

  const rawServingItems =
    invoice.servingItems ??
    invoice.servingSaleItems ??
    header.servingItems;

  const packagedItems = optionalArray(
    rawPackagedItems,
    "packaged invoice items"
  );

  const servingItems = optionalArray(
    rawServingItems,
    "serving invoice items"
  );

  return {
    saleId,

    invoiceNumber:
      header.invoiceNumber ??
      invoice.invoiceNumber ??
      header.receiptNumber ??
      (
        saleId != null
          ? `Sale-${saleId}`
          : null
      ),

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

    outletAddress:
      header.outletAddress ??
      invoice.outletAddress ??
      null,

    managerName:
      header.managerName ??
      invoice.managerName ??
      null,

    createdAt:
      header.createdAt ??
      invoice.createdAt ??
      header.saleDateTime ??
      invoice.saleDateTime ??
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

    totalQuantity:
      header.totalQuantity ??
      invoice.totalQuantity ??
      null,

    totalAmount:
      header.totalAmount ??
      invoice.totalAmount ??
      header.grandTotal ??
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

    packagedItems,

    servingItems,
  };
}

// =====================================================
// PACKAGED ITEM HELPERS
// =====================================================

function packagedName(item) {
  return (
    item.productName ??
    item.name ??
    (
      item.productId != null
        ? `Product #${item.productId}`
        : "Packaged Ice Cream"
    )
  );
}

function packagedDescription(item) {
  const size =
    item.productSize ??
    item.size;

  const flavour =
    item.flavour ??
    item.flavor;

  return [
    size,
    flavour,
  ]
    .filter(hasValue)
    .join(" | ");
}

// =====================================================
// SERVING ITEM HELPERS
// =====================================================

function servingName(item) {
  return (
    item.servingName ??
    item.servingOptionName ??
    item.itemName ??
    item.name ??
    item.productName ??
    "Serving Ice Cream"
  );
}

function servingDescription(item) {
  const details = [];

  const cornType =
    item.cornType ??
    item.coneType;

  if (hasValue(cornType)) {
    details.push(
      formatLabel(cornType)
    );
  }

  if (hasValue(item.scoopCount)) {
    details.push(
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
    details.push(flavours);
  }

  return details.join(" | ");
}

// =====================================================
// SAVED ITEM VALUES
// =====================================================

function getItemQuantity(item) {
  return (
    item.quantity ??
    item.qty ??
    null
  );
}

function getItemUnitPrice(item) {
  return (
    item.unitPrice ??
    item.savedUnitPrice ??
    null
  );
}

function getItemLineTotal(item) {
  return (
    item.lineTotal ??
    item.totalPrice ??
    item.totalAmount ??
    item.subtotal ??
    null
  );
}

// =====================================================
// VALIDATE INVOICE BEFORE EXPORT
//
// Do not generate incomplete invoices.
// Never substitute missing amounts with zero.
// =====================================================

function validateNormalizedInvoice(invoice) {
  if (
    !hasValue(invoice.saleId) &&
    !hasValue(invoice.invoiceNumber)
  ) {
    throw new Error(
      "Invoice identification is missing."
    );
  }

  if (
    !isValidNumber(invoice.totalAmount) ||
    Number(invoice.totalAmount) < 0
  ) {
    throw new Error(
      "The saved invoice total is missing or invalid."
    );
  }

  const allItems = [
    ...invoice.packagedItems,
    ...invoice.servingItems,
  ];

  if (allItems.length === 0) {
    throw new Error(
      "No saved invoice items are available."
    );
  }

  allItems.forEach((item, index) => {
    const quantity =
      getItemQuantity(item);

    const unitPrice =
      getItemUnitPrice(item);

    const lineTotal =
      getItemLineTotal(item);

    if (
      !isValidNumber(quantity) ||
      Number(quantity) <= 0
    ) {
      throw new Error(
        `Invoice item ${index + 1} has an invalid quantity.`
      );
    }

    if (
      !isValidNumber(unitPrice) ||
      Number(unitPrice) < 0
    ) {
      throw new Error(
        `Invoice item ${index + 1} has a missing or invalid saved unit price.`
      );
    }

    if (
      !isValidNumber(lineTotal) ||
      Number(lineTotal) < 0
    ) {
      throw new Error(
        `Invoice item ${index + 1} has a missing or invalid saved line total.`
      );
    }
  });

  return invoice;
}

export function validateOutletInvoice(response) {
  return validateNormalizedInvoice(
    normalizeOutletInvoice(response)
  );
}

export function canExportOutletInvoice(response) {
  try {
    validateOutletInvoice(response);

    return true;
  } catch {
    return false;
  }
}

// =====================================================
// CREATE PDF DOCUMENT
// =====================================================

export function createOutletInvoicePdf(
  response,
  {
    reprint = true,
    companyName = COMPANY_NAME,
    companySubtitle = COMPANY_SUBTITLE,
    fontName = "helvetica",
  } = {}
) {
  const invoice = validateOutletInvoice(
    response
  );

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth =
    doc.internal.pageSize.getWidth();

  const pageHeight =
    doc.internal.pageSize.getHeight();

  const margin = 15;

  const right = pageWidth - margin;

  const contentWidth =
    pageWidth - margin * 2;

  const bottom = pageHeight - 20;

  const columns = {
    name: margin + 2,
    quantity: margin + 101,
    unitPrice: margin + 138,
    total: right - 2,
  };

  let y = margin;

  doc.setProperties({
    title:
      `Outlet Invoice ${invoice.invoiceNumber ?? invoice.saleId}`,

    subject:
      "Seventeen Ice Cream Outlet Sales Invoice",

    author:
      companyName,

    creator:
      "Seventeen Ice Cream Management System",
  });

  // ===================================================
  // DRAWING HELPERS
  // ===================================================

  function setFont(
    style = "normal",
    size = 10
  ) {
    doc.setFont(fontName, style);
    doc.setFontSize(size);
  }

  function text(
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

  function divider() {
    doc.setDrawColor(
      215,
      220,
      225
    );

    doc.line(
      margin,
      y,
      right,
      y
    );

    y += 5;
  }

  function addPage() {
    doc.addPage();

    y = margin;

    setFont("bold", 11);

    doc.setTextColor(
      23,
      37,
      84
    );

    text(
      companyName,
      margin,
      y
    );

    y += 6;

    setFont("normal", 9);

    text(
      `Invoice: ${invoice.invoiceNumber ?? invoice.saleId}`,
      margin,
      y
    );

    y += 7;

    divider();
  }

  function ensureSpace(height) {
    if (y + height > bottom) {
      addPage();
    }
  }

  // ===================================================
  // FIELD WRITER
  // ===================================================

  function writeField(label, value) {
    setFont("normal", 9);

    const valueLines =
      doc.splitTextToSize(
        safeText(value),
        contentWidth - 50
      );

    let cursor = 0;

    while (cursor < valueLines.length) {
      ensureSpace(10);

      const capacity = Math.max(
        1,
        Math.floor(
          (bottom - y - 4) / 4.5
        )
      );

      const chunk =
        valueLines.slice(
          cursor,
          cursor + capacity
        );

      doc.setTextColor(
        30,
        41,
        59
      );

      setFont("bold", 9);

      if (cursor === 0) {
        text(
          label,
          margin,
          y
        );
      }

      setFont("normal", 9);

      chunk.forEach((line, index) => {
        text(
          line,
          margin + 50,
          y + index * 4.5
        );
      });

      y += chunk.length * 4.5 + 2;

      cursor += chunk.length;

      if (cursor < valueLines.length) {
        addPage();
      }
    }
  }

  // ===================================================
  // COMPANY HEADER
  // ===================================================

  doc.setTextColor(
    23,
    37,
    84
  );

  setFont("bold", 25);

  text(
    companyName,
    pageWidth / 2,
    y + 6,
    {
      align: "center",
    }
  );

  y += 14;

  setFont("bold", 13);

  text(
    companySubtitle,
    pageWidth / 2,
    y,
    {
      align: "center",
    }
  );

  y += 8;

  setFont("normal", 10);

  text(
    "OUTLET SALES INVOICE",
    pageWidth / 2,
    y,
    {
      align: "center",
    }
  );

  y += 8;

  divider();

  // ===================================================
  // INVOICE INFORMATION
  // ===================================================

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

  if (hasValue(invoice.outletAddress)) {
    writeField(
      "Outlet Address:",
      invoice.outletAddress
    );
  }

  writeField(
    "Issued By:",
    invoice.managerName
  );

  writeField(
    "Date & Time:",
    formatDateTime(
      invoice.createdAt ??
      invoice.businessDate
    )
  );

  writeField(
    "Payment Method:",
    formatLabel(
      invoice.paymentMethod
    )
  );

  writeField(
    "Payment Status:",
    formatLabel(
      invoice.paymentStatus
    )
  );

  ensureSpace(8);

  y += 3;

  divider();

  // ===================================================
  // ITEM TABLE HEADER
  // ===================================================

  function writeTableHeader(title) {
    ensureSpace(25);

    doc.setTextColor(
      23,
      37,
      84
    );

    setFont("bold", 11);

    text(
      title,
      margin,
      y
    );

    y += 5;

    doc.setFillColor(
      241,
      245,
      249
    );

    doc.rect(
      margin,
      y,
      contentWidth,
      8,
      "F"
    );

    setFont("bold", 8.5);

    text(
      "Product / Description",
      columns.name,
      y + 5
    );

    text(
      "Qty",
      columns.quantity,
      y + 5,
      {
        align: "right",
      }
    );

    text(
      "Unit Price",
      columns.unitPrice,
      y + 5,
      {
        align: "right",
      }
    );

    text(
      "Amount",
      columns.total,
      y + 5,
      {
        align: "right",
      }
    );

    y += 13;
  }

  // ===================================================
  // WRITE ITEM TABLE
  // ===================================================

  function writeItems(
    title,
    items,
    getName,
    getDescription
  ) {
    if (!items.length) {
      return;
    }

    writeTableHeader(title);

    items.forEach((item) => {
      const name =
        safeText(getName(item));

      const description =
        getDescription(item);

      setFont("bold", 9);

      const nameLines =
        doc.splitTextToSize(
          name,
          84
        );

      setFont("normal", 8);

      const descriptionLines =
        description
          ? doc.splitTextToSize(
              safeText(description),
              84
            )
          : [];

      const lines = [
        ...nameLines.map((line) => ({
          value: line,
          bold: true,
        })),

        ...descriptionLines.map((line) => ({
          value: line,
          bold: false,
        })),
      ];

      let cursor = 0;

      while (cursor < lines.length) {
        if (y + 10 > bottom) {
          addPage();

          writeTableHeader(
            `${title} (continued)`
          );
        }

        const availableLines =
          Math.max(
            1,
            Math.floor(
              (bottom - y - 6) / 4.5
            )
          );

        const chunk =
          lines.slice(
            cursor,
            cursor + availableLines
          );

        const rowY = y;

        doc.setTextColor(
          30,
          41,
          59
        );

        chunk.forEach((line, index) => {
          setFont(
            line.bold
              ? "bold"
              : "normal",

            line.bold
              ? 9
              : 8
          );

          text(
            line.value,
            columns.name,
            rowY + index * 4.5
          );
        });

        // Quantity and monetary values are
        // printed only once per invoice item.

        if (cursor === 0) {
          setFont("normal", 8.5);

          text(
            formatQuantity(
              getItemQuantity(item)
            ),
            columns.quantity,
            rowY,
            {
              align: "right",
            }
          );

          text(
            formatMoney(
              getItemUnitPrice(item)
            ),
            columns.unitPrice,
            rowY,
            {
              align: "right",
            }
          );

          text(
            formatMoney(
              getItemLineTotal(item)
            ),
            columns.total,
            rowY,
            {
              align: "right",
            }
          );
        }

        y += chunk.length * 4.5 + 3;

        cursor += chunk.length;

        if (cursor < lines.length) {
          addPage();

          writeTableHeader(
            `${title} (continued)`
          );
        }
      }

      doc.setDrawColor(
        225,
        230,
        235
      );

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

  // ===================================================
  // PACKAGED PRODUCTS
  // ===================================================

  writeItems(
    "Packaged Ice Cream Products",
    invoice.packagedItems,
    packagedName,
    packagedDescription
  );

  // ===================================================
  // SERVING PRODUCTS
  // ===================================================

  writeItems(
    "Serving Ice Cream",
    invoice.servingItems,
    servingName,
    servingDescription
  );

  // ===================================================
  // GRAND TOTAL
  // ===================================================

  ensureSpace(24);

  doc.setFillColor(
    239,
    246,
    255
  );

  doc.roundedRect(
    margin,
    y,
    contentWidth,
    14,
    2,
    2,
    "F"
  );

  doc.setTextColor(
    23,
    37,
    84
  );

  setFont("bold", 13);

  text(
    "GRAND TOTAL",
    margin + 3,
    y + 9
  );

  text(
    formatMoney(
      invoice.totalAmount
    ),
    right - 3,
    y + 9,
    {
      align: "right",
    }
  );

  y += 21;

  // ===================================================
  // PAYMENT DETAILS
  // ===================================================

  if (hasValue(invoice.totalQuantity)) {
    writeField(
      "Total Quantity:",
      formatQuantity(
        invoice.totalQuantity
      )
    );
  }

  if (hasValue(invoice.amountPaid)) {
    writeField(
      "Amount Paid:",
      formatMoney(
        invoice.amountPaid
      )
    );
  }

  if (hasValue(invoice.cashReceived)) {
    writeField(
      "Cash Received:",
      formatMoney(
        invoice.cashReceived
      )
    );
  }

  if (hasValue(invoice.changeAmount)) {
    writeField(
      "Change:",
      formatMoney(
        invoice.changeAmount
      )
    );
  }

  // ===================================================
  // THANK YOU MESSAGE
  // ===================================================

  ensureSpace(26);

  y += 4;

  divider();

  doc.setTextColor(
    71,
    85,
    105
  );

  setFont("bold", 10);

  text(
    "Thank you for choosing Seventeen Ice Cream!",
    pageWidth / 2,
    y + 3,
    {
      align: "center",
    }
  );

  y += 10;

  if (reprint) {
    setFont("normal", 8);

    text(
      "Reprint of a previously recorded outlet sale.",
      pageWidth / 2,
      y,
      {
        align: "center",
      }
    );
  }

  // ===================================================
  // PAGE NUMBERS
  // ===================================================

  const pageCount =
    doc.internal.getNumberOfPages();

  for (
    let page = 1;
    page <= pageCount;
    page++
  ) {
    doc.setPage(page);

    doc.setTextColor(
      100,
      116,
      139
    );

    setFont("normal", 8);

    text(
      `Page ${page} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 10,
      {
        align: "center",
      }
    );
  }

  return doc;
}

// =====================================================
// GENERATE SAFE PDF FILE NAME
// =====================================================

export function getOutletInvoiceFilename(
  response
) {
  const invoice =
    normalizeOutletInvoice(response);

  const identifier = String(
    invoice.invoiceNumber ??
    invoice.saleId ??
    "unknown"
  ).replace(
    /[^a-zA-Z0-9_-]/g,
    "_"
  );

  return (
    `Seventeen-Outlet-Invoice-${identifier}.pdf`
  );
}

// =====================================================
// DOWNLOAD INVOICE PDF
// =====================================================

export function downloadOutletInvoicePdf(
  invoice,
  options = {}
) {
  const pdf =
    createOutletInvoicePdf(
      invoice,
      options
    );

  const filename =
    options.filename ||
    getOutletInvoiceFilename(
      invoice
    );

  pdf.save(filename);

  return filename;
}

// =====================================================
// GET PDF BLOB
// =====================================================

export function getOutletInvoicePdfBlob(
  invoice,
  options = {}
) {
  const pdf =
    createOutletInvoicePdf(
      invoice,
      options
    );

  return pdf.output("blob");
}

// =====================================================
// PRINT PREVIOUS INVOICE
//
// Opens a browser PDF viewer.
// No new sale or stock movement is created.
// =====================================================

export function printOutletInvoice(
  invoice,
  options = {}
) {
  validateOutletInvoice(invoice);

  let printWindow = null;

  let pdfUrl = null;

  try {
    printWindow =
      window.open("", "_blank");

    if (!printWindow) {
      throw new Error(
        "The browser blocked the print window. Please allow pop-ups or download the invoice PDF."
      );
    }

    printWindow.opener = null;

    const pdf =
      createOutletInvoicePdf(
        invoice,
        options
      );

    pdf.autoPrint();

    pdfUrl =
      URL.createObjectURL(
        pdf.output("blob")
      );

    printWindow.location.replace(
      pdfUrl
    );

    // Give the browser PDF viewer enough
    // time to load the generated document.

    window.setTimeout(() => {
      URL.revokeObjectURL(
        pdfUrl
      );
    }, 300000);

    return true;
  } catch (error) {
    if (pdfUrl) {
      URL.revokeObjectURL(
        pdfUrl
      );
    }

    printWindow?.close();

    throw error;
  }
}

// =====================================================
// COMPATIBILITY EXPORTS
// =====================================================

export const createInvoicePdf =
  createOutletInvoicePdf;

export const downloadInvoicePdf =
  downloadOutletInvoicePdf;

export const printInvoicePdf =
  printOutletInvoice;

export default createOutletInvoicePdf;
