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
    .replace(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,
      ""
    );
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
// NEW: NORMALIZE PRODUCTION BATCH NUMBER
//
// Production batch numbers are identifiers.
//
// Examples:
//
// 055
// 055-P
// 056-K
// 057-S
//
// Do not convert production batch numbers into
// numerical values.
//
// Leading zeros must remain unchanged.
//
// Missing historical batch information remains null.
// =====================================================

function normalizeBatchNumber(value) {
  if (typeof value !== "string") {
    return null;
  }

  const batchNumber = value.trim();

  return batchNumber || null;
}

// =====================================================
// NEW: VALIDATE POSITIVE INTEGER
//
// Used only for checking historical batch quantities.
//
// Original financial invoice quantities remain
// unchanged.
// =====================================================

function positiveInteger(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return null;
  }

  const raw = String(value).trim();

  if (!/^\d+$/.test(raw)) {
    return null;
  }

  const number = Number(raw);

  if (
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return null;
  }

  return number;
}

// =====================================================
// NEW: VALIDATE PRODUCTION BATCH ID
//
// Batch ID is the actual production batch identity.
//
// Different production batches may have identical
// displayed batch numbers.
// =====================================================

function validBatchId(value) {
  if (typeof value === "number") {
    return (
      Number.isSafeInteger(value) &&
      value > 0
    );
  }

  if (typeof value === "string") {
    return /^[1-9]\d*$/.test(
      value.trim()
    );
  }

  return false;
}

// =====================================================
// NEW: REVIEW HISTORICAL BATCH INFORMATION
//
// Backend DTO fields:
//
// item.batchNumber
// item.batchAllocations
//
// BatchAllocation:
//
// batchId
// batchNumber
// quantity
//
// Actual database source:
//
// public.outlet_sale_batch_allocations
// public.product_batches
//
// IMPORTANT:
//
// Do not retrieve current freezer stock.
//
// Do not invent missing historical batch numbers.
//
// Do not remove separate allocation records when
// their displayed batch numbers are identical.
//
// Batch allocation validation is independent of
// financial invoice validation.
// =====================================================

function getBatchInformation(item) {
  const fallbackBatchNumber =
    normalizeBatchNumber(
      item?.batchNumber
    );

  const rawAllocations =
    item?.batchAllocations;

  const invalidAllocationList =
    rawAllocations != null &&
    !Array.isArray(rawAllocations);

  const allocations = Array.isArray(
    rawAllocations
  )
    ? rawAllocations
    : [];

  const soldQuantity =
    positiveInteger(
      item?.quantity ??
      item?.qty
    );

  // ===================================================
  // HISTORICAL INVOICE WITHOUT ALLOCATION RECORDS
  //
  // Missing batch information must not prevent
  // exporting an otherwise valid historical invoice.
  // ===================================================

  if (allocations.length === 0) {
    return {
      allocations: [],

      batchNumber:
        fallbackBatchNumber,

      status:
        invalidAllocationList

          ? "INCOMPLETE"

          : fallbackBatchNumber

            ? "UNVERIFIED"

            : "NOT_RECORDED",

      warning:
        invalidAllocationList

          ? "Invalid batch allocation information."

          : fallbackBatchNumber

            ? "Batch allocation quantities are unavailable."

            : null,
    };
  }

  // ===================================================
  // REVIEW INDIVIDUAL SAVED BATCH ALLOCATIONS
  // ===================================================

  let allocatedQuantity = 0;

  let identifiedQuantity = 0;

  let invalidAllocation = false;

  const savedAllocations =
    allocations.map(
      (allocation, index) => {
        const batchId =
          allocation?.batchId ??
          null;

        const batchNumber =
          normalizeBatchNumber(
            allocation?.batchNumber
          );

        const quantity =
          positiveInteger(
            allocation?.quantity
          );

        const hasValidBatchId =
          validBatchId(batchId);

        if (
          quantity === null ||
          !hasValidBatchId ||
          batchNumber === null
        ) {
          invalidAllocation = true;
        }

        if (quantity !== null) {
          allocatedQuantity +=
            quantity;
        }

        if (
          quantity !== null &&
          hasValidBatchId &&
          batchNumber !== null
        ) {
          identifiedQuantity +=
            quantity;
        }

        return {
          key:
            `${batchId ?? "unknown"}-${index}`,

          batchId,

          batchNumber,

          quantity,
        };
      }
    );

  // ===================================================
  // RESOLVE ACTUAL BATCH DISPLAY NUMBER
  //
  // Duplicate display labels are removed only
  // from the convenience batchNumber value.
  //
  // Individual saved allocations are preserved.
  // ===================================================

  const batchNumbers = [
    ...new Set(
      savedAllocations

        .map(
          (allocation) =>
            allocation.batchNumber
        )

        .filter(Boolean)
    ),
  ];

  const displayBatchNumber =
    batchNumbers.length > 0

      ? batchNumbers.join(", ")

      : null;

  // ===================================================
  // REVIEW HISTORICAL QUANTITY COVERAGE
  //
  // Never use batch allocations to replace the
  // original quantity sold.
  //
  // Original invoice totals remain unchanged.
  // ===================================================

  let status = "RECORDED";

  let warning = null;

  if (soldQuantity === null) {
    status = "INCOMPLETE";

    warning =
      "Sold quantity could not be verified.";

  } else if (
    !Number.isSafeInteger(
      allocatedQuantity
    ) ||

    !Number.isSafeInteger(
      identifiedQuantity
    )
  ) {
    status = "INCOMPLETE";

    warning =
      "Batch allocation quantities could not be verified.";

  } else if (
    allocatedQuantity >
    soldQuantity
  ) {
    status = "MISMATCH";

    warning =
      "Batch allocation quantity mismatch.";

  } else if (
    allocatedQuantity <
    soldQuantity
  ) {
    status = "INCOMPLETE";

    warning =
      "Batch information is incomplete.";

  } else if (
    invalidAllocation ||

    identifiedQuantity !==
      soldQuantity
  ) {
    status = "INCOMPLETE";

    warning =
      "Some batch details are unavailable.";
  }

  return {
    allocations:
      savedAllocations,

    batchNumber:
      displayBatchNumber,

    status,

    warning,
  };
}

// =====================================================
// NEW: FORMAT HISTORICAL BATCH INFORMATION FOR PDF
//
// A single fully recorded batch:
// Display the actual batch number.
//
// Multiple allocations:
// Display every saved batch number and its quantity.
//
// Missing batch records:
// Display "Not recorded".
//
// Incomplete or mismatched allocations:
// Include an explanatory warning.
//
// Original invoice item amounts are not duplicated.
// =====================================================

function formatBatchForPdf(item) {
  const information =
    getBatchInformation(item);

  // ===================================================
  // NO DETAILED ALLOCATIONS
  // ===================================================

  if (
    information.allocations.length === 0
  ) {
    return [
      information.batchNumber ??
        "Not recorded",

      information.warning,
    ]

      .filter(Boolean)

      .join("\n");
  }

  // ===================================================
  // DISPLAY INDIVIDUAL BATCH ALLOCATIONS
  // ===================================================

  const showAllocationQuantity =

    information.allocations.length > 1 ||

    information.status !==
      "RECORDED";

  const lines =
    information.allocations.map(
      (allocation) => {
        const batchNumber =
          allocation.batchNumber ??
          "Not recorded";

        if (!showAllocationQuantity) {
          return batchNumber;
        }

        const quantity =
          allocation.quantity === null

            ? "N/A"

            : formatQuantity(
                allocation.quantity
              );

        return (
          `${batchNumber} ` +
          `(Qty: ${quantity})`
        );
      }
    );

  if (information.warning) {
    lines.push(
      information.warning
    );
  }

  return lines.join("\n");
}

// =====================================================
// INVOICE RESPONSE NORMALIZATION
//
// Supports saved invoice details and previously
// normalized invoice objects.
//
// Never retrieves current product prices.
//
// Complete packaged product objects are retained,
// including:
//
// batchNumber
// batchAllocations
//
// Existing invoice response aliases remain supported.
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

  // Preserve original packaged sale objects.
  //
  // Do not reconstruct only selected properties.
  //
  // Historical batch allocation fields remain
  // available to the PDF generator.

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
//
// Existing serving product functionality preserved.
//
// No artificial production batch numbers are
// assigned to cone or cup items.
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
//
// Original financial fields remain authoritative.
//
// Batch allocation quantities are not used
// to calculate invoice monetary values.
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
// Existing financial validation preserved.
//
// Do not generate incomplete financial invoices.
//
// Never substitute missing amounts with zero.
//
// Missing historical production batch information
// does not invalidate the saved financial invoice.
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

// =====================================================
// PUBLIC INVOICE VALIDATION
//
// Existing exported functions preserved.
// =====================================================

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
//
// NEW:
//
// Packaged product table includes Batch Number.
//
// Existing serving product table remains unchanged.
//
// Original invoice totals are never recalculated.
//
// Existing configuration options remain supported.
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

  const right =
    pageWidth - margin;

  const contentWidth =
    pageWidth - margin * 2;

  const bottom =
    pageHeight - 20;

  const lineHeight = 4.5;

  let y = margin;

  // ===================================================
  // NEW: PDF COLUMN CONFIGURATION
  //
  // Packaged product layout:
  //
  // Product / Description
  // Batch Number
  // Qty
  // Unit Price
  // Amount
  //
  // Serving product layout:
  //
  // Product / Description
  // Qty
  // Unit Price
  // Amount
  //
  // Each column has a defined text wrapping width.
  // ===================================================

  function getTableColumns(
    showBatch = false
  ) {
    if (showBatch) {
      return {
        name:
          margin + 2,

        nameWidth:
          51,

        batch:
          margin + 57,

        batchWidth:
          32,

        quantity:
          margin + 105,

        quantityWidth:
          12,

        unitPrice:
          margin + 141,

        unitPriceWidth:
          32,

        total:
          right - 2,

        totalWidth:
          33,
      };
    }

    // Existing serving product column positions
    // are preserved.

    return {
      name:
        margin + 2,

      nameWidth:
        84,

      quantity:
        margin + 101,

      quantityWidth:
        12,

      unitPrice:
        margin + 138,

      unitPriceWidth:
        33,

      total:
        right - 2,

      totalWidth:
        36,
    };
  }

  // ===================================================
  // PDF DOCUMENT METADATA
  // ===================================================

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
    doc.setFont(
      fontName,
      style
    );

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

  // ===================================================
  // CONTINUATION PAGE HEADER
  //
  // Existing company and invoice identification
  // remain visible on additional pages.
  // ===================================================

  function addPage() {
    doc.addPage();

    y = margin;

    setFont(
      "bold",
      11
    );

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

    setFont(
      "normal",
      9
    );

    text(
      `Invoice: ${invoice.invoiceNumber ?? invoice.saleId}`,

      margin,

      y
    );

    y += 7;

    divider();
  }

  function ensureSpace(height) {
    if (
      y + height > bottom
    ) {
      addPage();
    }
  }

  // ===================================================
  // FIELD WRITER
  //
  // Existing header and payment field functionality
  // preserved.
  // ===================================================

  function writeField(
    label,
    value
  ) {
    setFont(
      "normal",
      9
    );

    const valueLines =
      doc.splitTextToSize(

        safeText(value),

        contentWidth - 50
      );

    let cursor = 0;

    while (
      cursor < valueLines.length
    ) {
      ensureSpace(10);

      const capacity =
        Math.max(

          1,

          Math.floor(
            (bottom - y - 4) /
            lineHeight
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

      setFont(
        "bold",
        9
      );

      if (cursor === 0) {
        text(
          label,

          margin,

          y
        );
      }

      setFont(
        "normal",
        9
      );

      chunk.forEach(
        (line, index) => {
          text(
            line,

            margin + 50,

            y +
              index * lineHeight
          );
        }
      );

      y +=
        chunk.length *
          lineHeight +
        2;

      cursor +=
        chunk.length;

      if (
        cursor < valueLines.length
      ) {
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

  setFont(
    "bold",
    25
  );

  text(
    companyName,

    pageWidth / 2,

    y + 6,

    {
      align: "center",
    }
  );

  y += 14;

  setFont(
    "bold",
    13
  );

  text(
    companySubtitle,

    pageWidth / 2,

    y,

    {
      align: "center",
    }
  );

  y += 8;

  setFont(
    "normal",
    10
  );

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

  if (
    hasValue(
      invoice.outletAddress
    )
  ) {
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
  // UPDATED: ITEM TABLE HEADER
  //
  // NEW OPTIONAL PARAMETER:
  //
  // showBatch = false
  //
  // true:
  // Include Batch Number column.
  //
  // false:
  // Preserve existing serving product columns.
  // ===================================================

  function writeTableHeader(
    title,
    showBatch = false
  ) {
    ensureSpace(30);

    const columns =
      getTableColumns(
        showBatch
      );

    doc.setTextColor(
      23,
      37,
      84
    );

    setFont(
      "bold",
      11
    );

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

    setFont(
      "bold",
      8.5
    );

    text(
      "Product / Description",

      columns.name,

      y + 5
    );

    // =================================================
    // NEW: BATCH NUMBER COLUMN HEADER
    // =================================================

    if (showBatch) {
      text(
        "Batch Number",

        columns.batch,

        y + 5
      );
    }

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
  // UPDATED: WRITE ITEM TABLE
  //
  // Each original sale item remains one financial row.
  //
  // Historical production batch allocations are
  // displayed in the additional Batch Number column.
  //
  // Multiple batches never duplicate original sold
  // quantities, prices or line totals.
  //
  // Long descriptions and batch information wrap
  // within their assigned columns.
  //
  // Table headings repeat on continuation pages.
  // ===================================================

  function writeItems(
    title,
    items,
    getName,
    getDescription,
    showBatch = false
  ) {
    if (!items.length) {
      return;
    }

    const columns =
      getTableColumns(
        showBatch
      );

    writeTableHeader(
      title,

      showBatch
    );

    items.forEach((item) => {
      // ===============================================
      // ORIGINAL PRODUCT NAME
      // ===============================================

      const name =
        safeText(
          getName(item)
        );

      const description =
        getDescription(item);

      setFont(
        "bold",
        9
      );

      const nameLines =
        doc.splitTextToSize(

          name,

          columns.nameWidth
        );

      // ===============================================
      // ORIGINAL PRODUCT DESCRIPTION
      // ===============================================

      setFont(
        "normal",
        8
      );

      const descriptionLines =
        description

          ? doc.splitTextToSize(

              safeText(description),

              columns.nameWidth
            )

          : [];

      const productLines = [

        ...nameLines.map(
          (line) => ({
            value: line,

            bold: true,
          })
        ),

        ...descriptionLines.map(
          (line) => ({
            value: line,

            bold: false,
          })
        ),
      ];

      // ===============================================
      // NEW: HISTORICAL BATCH NUMBER COLUMN
      //
      // Includes:
      //
      // Actual batch numbers.
      // Multiple allocation quantities.
      // Missing batch messages.
      // Incomplete allocation warnings.
      // ===============================================

      let batchLines = [];

      let batchInformation = null;

      if (showBatch) {
        batchInformation =
          getBatchInformation(item);

        setFont(
          "normal",
          8
        );

        batchLines =
          doc.splitTextToSize(

            safeText(
              formatBatchForPdf(item)
            ),

            columns.batchWidth
          );
      }

      // ===============================================
      // ORIGINAL SOLD QUANTITY
      //
      // Never use historical allocation quantity
      // as a replacement for sold quantity.
      // ===============================================

      setFont(
        "normal",
        8.5
      );

      const quantityLines =
        doc.splitTextToSize(

          safeText(
            formatQuantity(
              getItemQuantity(item)
            )
          ),

          columns.quantityWidth
        );

      // ===============================================
      // ORIGINAL SAVED UNIT PRICE
      // ===============================================

      const unitPriceLines =
        doc.splitTextToSize(

          safeText(
            formatMoney(
              getItemUnitPrice(item)
            )
          ),

          columns.unitPriceWidth
        );

      // ===============================================
      // ORIGINAL SAVED LINE TOTAL
      // ===============================================

      const totalAmountLines =
        doc.splitTextToSize(

          safeText(
            formatMoney(
              getItemLineTotal(item)
            )
          ),

          columns.totalWidth
        );

      // ===============================================
      // CALCULATE REQUIRED VISUAL ROW HEIGHT
      //
      // This is a layout calculation only.
      //
      // No financial calculations are performed.
      //
      // The longest column determines the row height.
      // ===============================================

      const totalLines =
        Math.max(

          1,

          productLines.length,

          batchLines.length,

          quantityLines.length,

          unitPriceLines.length,

          totalAmountLines.length
        );

      let cursor = 0;

      // ===============================================
      // WRITE ITEM ACROSS AVAILABLE PAGE SPACE
      // ===============================================

      while (
        cursor < totalLines
      ) {
        if (
          y + lineHeight + 7 >
          bottom
        ) {
          addPage();

          writeTableHeader(
            `${title} (continued)`,

            showBatch
          );
        }

        const availableLines =
          Math.max(

            1,

            Math.floor(
              (
                bottom -
                y -
                6
              ) / lineHeight
            )
          );

        const chunkLength =
          Math.min(

            availableLines,

            totalLines - cursor
          );

        const rowY = y;

        // =============================================
        // PRODUCT NAME AND DESCRIPTION
        // =============================================

        doc.setTextColor(
          30,
          41,
          59
        );

        for (
          let index = 0;
          index < chunkLength;
          index++
        ) {
          const entry =
            productLines[
              cursor + index
            ];

          if (!entry) {
            continue;
          }

          setFont(

            entry.bold

              ? "bold"

              : "normal",

            entry.bold

              ? 9

              : 8
          );

          text(
            entry.value,

            columns.name,

            rowY +
              index * lineHeight
          );
        }

        // =============================================
        // NEW: WRITE BATCH INFORMATION
        //
        // Valid recorded batch information is blue.
        //
        // Missing batch information is neutral grey.
        //
        // Incomplete or inconsistent batch records
        // are shown in amber.
        //
        // Warning messages are also printed as text,
        // so they remain understandable in grayscale.
        // =============================================

        if (showBatch) {
          setFont(
            "normal",
            8
          );

          if (
            batchInformation?.status ===
            "NOT_RECORDED"
          ) {
            doc.setTextColor(
              100,
              116,
              139
            );

          } else if (
            batchInformation?.warning
          ) {
            doc.setTextColor(
              146,
              64,
              14
            );

          } else {
            doc.setTextColor(
              30,
              64,
              175
            );
          }

          for (
            let index = 0;
            index < chunkLength;
            index++
          ) {
            const batchLine =
              batchLines[
                cursor + index
              ];

            if (
              batchLine === undefined
            ) {
              continue;
            }

            text(
              batchLine,

              columns.batch,

              rowY +
                index * lineHeight
            );
          }
        }

        // =============================================
        // ORIGINAL QUANTITY AND MONETARY VALUES
        //
        // Every wrapped financial value is written
        // only once.
        //
        // Batch continuation pages do not duplicate
        // the original financial values.
        // =============================================

        doc.setTextColor(
          30,
          41,
          59
        );

        setFont(
          "normal",
          8.5
        );

        for (
          let index = 0;
          index < chunkLength;
          index++
        ) {
          const lineIndex =
            cursor + index;

          const positionY =
            rowY +
              index * lineHeight;

          // Original sold quantity.

          if (
            quantityLines[lineIndex] !==
            undefined
          ) {
            text(
              quantityLines[lineIndex],

              columns.quantity,

              positionY,

              {
                align: "right",
              }
            );
          }

          // Original saved unit price.

          if (
            unitPriceLines[lineIndex] !==
            undefined
          ) {
            text(
              unitPriceLines[lineIndex],

              columns.unitPrice,

              positionY,

              {
                align: "right",
              }
            );
          }

          // Original saved line total.

          if (
            totalAmountLines[lineIndex] !==
            undefined
          ) {
            text(
              totalAmountLines[lineIndex],

              columns.total,

              positionY,

              {
                align: "right",
              }
            );
          }
        }

        // =============================================
        // ADVANCE ROW POSITION
        // =============================================

        y +=

          chunkLength *
            lineHeight +

          3;

        cursor +=
          chunkLength;

        // =============================================
        // CONTINUE LONG BATCH OR PRODUCT INFORMATION
        //
        // Repeat the appropriate table headings.
        // =============================================

        if (
          cursor < totalLines
        ) {
          addPage();

          writeTableHeader(
            `${title} (continued)`,

            showBatch
          );
        }
      }

      // ===============================================
      // ORIGINAL ITEM ROW SEPARATOR
      // ===============================================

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
  //
  // NEW:
  //
  // true enables the Batch Number column.
  //
  // Actual historical batch information is printed
  // alongside each original packaged product.
  // ===================================================

  writeItems(
    "Packaged Ice Cream Products",

    invoice.packagedItems,

    packagedName,

    packagedDescription,

    true
  );

  // ===================================================
  // SERVING PRODUCTS
  //
  // Existing cone and cup functionality preserved.
  //
  // No Batch Number column is added to this table.
  // ===================================================

  writeItems(
    "Serving Ice Cream",

    invoice.servingItems,

    servingName,

    servingDescription,

    false
  );

  // ===================================================
  // GRAND TOTAL
  //
  // Uses the original saved invoice total.
  //
  // No financial calculations are performed using
  // historical batch allocation quantities.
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

  setFont(
    "bold",
    13
  );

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
  //
  // Existing original payment values preserved.
  // ===================================================

  if (
    hasValue(
      invoice.totalQuantity
    )
  ) {
    writeField(
      "Total Quantity:",

      formatQuantity(
        invoice.totalQuantity
      )
    );
  }

  if (
    hasValue(
      invoice.amountPaid
    )
  ) {
    writeField(
      "Amount Paid:",

      formatMoney(
        invoice.amountPaid
      )
    );
  }

  if (
    hasValue(
      invoice.cashReceived
    )
  ) {
    writeField(
      "Cash Received:",

      formatMoney(
        invoice.cashReceived
      )
    );
  }

  if (
    hasValue(
      invoice.changeAmount
    )
  ) {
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

  setFont(
    "bold",
    10
  );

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
    setFont(
      "normal",
      8
    );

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
  //
  // Existing PDF page numbering preserved.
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

    setFont(
      "normal",
      8
    );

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
//
// Existing filename format preserved.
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
//
// Uses the updated batch-aware PDF generator.
//
// Existing function signature and return value
// preserved.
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
//
// Blob now contains actual historical batch information
// for packaged products.
//
// Existing exported function preserved.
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
//
// Batch numbers are included in the printed invoice.
//
// No new sale or stock movement is created.
//
// Existing printing functionality preserved.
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
      window.open(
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
//
// All existing export names preserved.
//
// Existing components can continue using their
// original imports without modifications.
// =====================================================

export const createInvoicePdf =
  createOutletInvoicePdf;

export const downloadInvoicePdf =
  downloadOutletInvoicePdf;

export const printInvoicePdf =
  printOutletInvoice;

export default createOutletInvoicePdf;