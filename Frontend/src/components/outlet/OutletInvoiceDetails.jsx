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
// NEW: NORMALIZE PRODUCTION BATCH NUMBER
//
// Batch numbers are identifiers.
//
// Preserve leading zeros, letters and hyphens.
//
// Examples of supported formats:
//
// 055
// 055-P
// 056-K
// 057-S
//
// Do not convert batch numbers into numerical values.
// =====================================================

function normalizeBatchNumber(value) {
  if (typeof value !== "string") {
    return null;
  }

  const number = value.trim();

  return number || null;
}

// =====================================================
// NEW: VALIDATE POSITIVE INTEGER
//
// Used only for reviewing saved batch allocations.
//
// Does not change original invoice quantities.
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
// =====================================================

function validBatchId(value) {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return false;
  }

  return /^[1-9]\d*$/.test(
    String(value).trim()
  );
}

// =====================================================
// NEW: GET HISTORICAL BATCH INFORMATION
//
// Backend fields:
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
// Database source:
//
// public.outlet_sale_batch_allocations
// public.product_batches
//
// No current freezer inventory is used.
//
// Batch quantities are reviewed separately from
// the original invoice financial quantities.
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
    positiveInteger(item?.quantity);

  // ===================================================
  // HISTORICAL ITEM WITHOUT ALLOCATION RECORDS
  // ===================================================

  if (allocations.length === 0) {
    return {
      allocations: [],

      batchNumber: fallbackBatchNumber,

      status: invalidAllocationList
        ? "INCOMPLETE"
        : fallbackBatchNumber
          ? "UNVERIFIED"
          : "NOT_RECORDED",

      warning: invalidAllocationList
        ? "Invalid batch allocation information."
        : fallbackBatchNumber
          ? "Batch allocation quantities are unavailable."
          : null,
    };
  }

  // ===================================================
  // REVIEW RECORDED ALLOCATIONS
  // ===================================================

  let allocatedQuantity = 0;

  let identifiedQuantity = 0;

  let invalidAllocation = false;

  const savedAllocations =
    allocations.map((allocation, index) => {
      const batchId =
        allocation?.batchId ?? null;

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
        allocatedQuantity += quantity;
      }

      if (
        quantity !== null &&
        hasValidBatchId &&
        batchNumber !== null
      ) {
        identifiedQuantity += quantity;
      }

      return {
        key: `${batchId ?? "unknown"}-${index}`,

        batchId,

        batchNumber,

        quantity,
      };
    });

  // Preserve distinct batch allocation records.
  //
  // Remove repeated labels only from the
  // convenience display string.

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
  // REVIEW QUANTITY COVERAGE
  //
  // This does not modify:
  //
  // item.quantity
  // item.unitPrice
  // item.lineTotal
  // invoice.totalAmount
  // ===================================================

  let status = "RECORDED";

  let warning = null;

  if (soldQuantity === null) {
    status = "INCOMPLETE";

    warning =
      "Sold quantity could not be verified.";

  } else if (
    allocatedQuantity > soldQuantity
  ) {
    status = "MISMATCH";

    warning =
      "Batch allocation quantity mismatch.";

  } else if (
    allocatedQuantity < soldQuantity
  ) {
    status = "INCOMPLETE";

    warning =
      "Batch information is incomplete.";

  } else if (
    invalidAllocation ||
    identifiedQuantity !== soldQuantity
  ) {
    status = "INCOMPLETE";

    warning =
      "Some batch details are unavailable.";
  }

  return {
    allocations: savedAllocations,

    batchNumber: displayBatchNumber,

    status,

    warning,
  };
}

// =====================================================
// NEW: FORMAT BATCH INFORMATION FOR PDF
//
// Single batch:
//
// 055
//
// Multiple batch allocations:
//
// Each batch number and its allocated quantity
// appear on separate lines.
//
// Missing historical information:
//
// Not recorded
//
// Original financial item rows are not duplicated.
// =====================================================

function formatBatchForPdf(item) {
  const information =
    getBatchInformation(item);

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

  const showAllocationQuantity =
    information.allocations.length > 1 ||
    information.status !== "RECORDED";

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

        return `${batchNumber} (Qty: ${quantity})`;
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
// NORMALIZE BACKEND INVOICE RESPONSE
//
// Existing response normalization preserved.
//
// Packaged items now contain:
//
// batchNumber
// batchAllocations
//
// Complete packaged item objects are retained.
// =====================================================

function normalizeInvoice(
  invoice,
  fallbackSaleId
) {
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

    // Preserve complete packaged sale records.
    //
    // Do not reconstruct individual product fields,
    // because this could remove batch allocations.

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
//
// Existing serving information preserved.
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
    values.push(
      formatLabel(coneType)
    );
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
// Existing internal jsPDF functionality retained.
//
// NEW:
//
// Packaged products contain an additional
// Batch Number column.
//
// Serving products retain the original table
// without a Batch Number column.
//
// All prices and totals come from saved invoices.
//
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

  const right =
    pageWidth - margin;

  const contentWidth =
    pageWidth - margin * 2;

  const quantityX =
    margin + 105;

  const unitPriceX =
    margin + 143;

  const amountX =
    right;

  const bottomLimit =
    pageHeight - 22;

  let y = margin;

  // ===================================================
  // PDF TEXT HELPERS
  // ===================================================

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

  // ===================================================
  // CONTINUATION PAGE
  // ===================================================

  function addContinuationPage() {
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

  function ensureSpace(height) {
    if (y + height > bottomLimit) {
      addContinuationPage();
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

  // ===================================================
  // PDF HEADER FIELD
  // ===================================================

  function writeField(label, value) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    const lines = doc.splitTextToSize(
      safeText(value),
      contentWidth - 48
    );

    const rowHeight =
      Math.max(
        6,
        lines.length * 4.5 + 2
      );

    ensureSpace(rowHeight);

    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");

    writeText(
      label,
      margin,
      y
    );

    doc.setFont(
      "helvetica",
      "normal"
    );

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

  doc.setFont(
    "helvetica",
    "normal"
  );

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
    formatDateTime(
      invoice.createdAt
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

  y += 3;

  divider();

  // ===================================================
  // NEW: PDF TABLE COLUMN CONFIGURATION
  //
  // Separate layouts are used for:
  //
  // 1. Packaged products with batch numbers.
  // 2. Existing serving products.
  //
  // The serving product table remains unchanged.
  // ===================================================

  function getTableColumns(showBatch) {
    if (showBatch) {
      return {
        productX: margin + 2,

        productWidth: 53,

        batchX: margin + 59,

        batchWidth: 32,

        quantityX: margin + 105,

        quantityWidth: 11,

        unitPriceX: margin + 142,

        unitPriceWidth: 33,

        amountX: right - 2,

        amountWidth: 33,
      };
    }

    return {
      productX: margin + 2,

      productWidth: 86,

      quantityX,

      quantityWidth: 13,

      unitPriceX,

      unitPriceWidth: 34,

      amountX: amountX - 2,

      amountWidth: 31,
    };
  }

  // ===================================================
  // UPDATED: PDF TABLE HEADER
  // ===================================================

  function tableHeader(
    title,
    showBatch = false
  ) {
    ensureSpace(27);

    const columns =
      getTableColumns(showBatch);

    doc.setFont(
      "helvetica",
      "bold"
    );

    doc.setFontSize(11);
    doc.setTextColor(23, 37, 84);

    writeText(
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

    doc.setFontSize(8.5);

    writeText(
      "Product / Description",
      columns.productX,
      y + 5
    );

    // NEW: Batch column for packaged products.

    if (showBatch) {
      writeText(
        "Batch Number",
        columns.batchX,
        y + 5
      );
    }

    writeText(
      "Qty",
      columns.quantityX,
      y + 5,
      { align: "right" }
    );

    writeText(
      "Unit Price",
      columns.unitPriceX,
      y + 5,
      { align: "right" }
    );

    writeText(
      "Amount",
      columns.amountX,
      y + 5,
      { align: "right" }
    );

    y += 12;
  }

  // ===================================================
  // UPDATED: WRITE PDF ITEMS
  //
  // Batch details are printed alongside the original
  // product row.
  //
  // Multiple batch records do not create additional
  // financial invoice rows.
  //
  // Long batch descriptions wrap inside the
  // Batch Number column.
  //
  // Column headings are repeated on continuation pages.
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
      getTableColumns(showBatch);

    const lineHeight = 4.5;

    tableHeader(
      title,
      showBatch
    );

    items.forEach((item) => {
      // ===============================================
      // PRODUCT NAME
      // ===============================================

      const name = safeText(
        getName(item)
      );

      const description = safeText(
        getDescription(item) || ""
      );

      doc.setFontSize(9);
      doc.setFont(
        "helvetica",
        "bold"
      );

      const nameLines =
        doc.splitTextToSize(
          name,
          columns.productWidth
        );

      // ===============================================
      // PRODUCT DESCRIPTION
      // ===============================================

      doc.setFont(
        "helvetica",
        "normal"
      );

      doc.setFontSize(8);

      const descriptionLines =
        description
          ? doc.splitTextToSize(
              description,
              columns.productWidth
            )
          : [];

      const productLines = [
        ...nameLines.map(
          (line) => ({
            line,
            bold: true,
          })
        ),

        ...descriptionLines.map(
          (line) => ({
            line,
            bold: false,
          })
        ),
      ];

      // ===============================================
      // NEW: BATCH NUMBER LINES
      //
      // Supports:
      //
      // Single batch.
      // Multiple batches.
      // Missing historical batches.
      // Incomplete batch allocation information.
      // ===============================================

      let batchLines = [];

      if (showBatch) {
        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(8);

        batchLines =
          doc.splitTextToSize(
            safeText(
              formatBatchForPdf(item)
            ),

            columns.batchWidth
          );
      }

      // ===============================================
      // ORIGINAL FINANCIAL VALUES
      //
      // Wrap each field within its own column to
      // prevent long values from overlapping.
      // ===============================================

      doc.setFont(
        "helvetica",
        "normal"
      );

      doc.setFontSize(8.5);

      const quantityLines =
        doc.splitTextToSize(
          safeText(
            formatQuantity(
              item.quantity
            )
          ),
          columns.quantityWidth
        );

      const unitPriceLines =
        doc.splitTextToSize(
          safeText(
            formatMoney(
              item.unitPrice
            )
          ),
          columns.unitPriceWidth
        );

      const amountLines =
        doc.splitTextToSize(
          safeText(
            formatMoney(
              item.lineTotal
            )
          ),
          columns.amountWidth
        );

      // ===============================================
      // DETERMINE REQUIRED ROW HEIGHT
      //
      // Preserve enough space for the longest column.
      // ===============================================

      const totalLines =
        Math.max(
          1,
          productLines.length,
          batchLines.length,
          quantityLines.length,
          unitPriceLines.length,
          amountLines.length
        );

      let cursor = 0;

      while (cursor < totalLines) {
        // =============================================
        // CONTINUATION PAGE
        // =============================================

        if (
          y + 10 >
          bottomLimit
        ) {
          addContinuationPage();

          tableHeader(
            `${title} (continued)`,
            showBatch
          );
        }

        const availableLines =
          Math.max(
            1,

            Math.floor(
              (
                bottomLimit -
                5 -
                y
              ) / lineHeight
            )
          );

        const chunkLength =
          Math.min(
            availableLines,
            totalLines - cursor
          );

        const rowY = y;

        doc.setTextColor(
          30,
          41,
          59
        );

        // =============================================
        // WRITE PRODUCT NAME AND DESCRIPTION
        // =============================================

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

          doc.setFont(
            "helvetica",
            entry.bold
              ? "bold"
              : "normal"
          );

          doc.setFontSize(
            entry.bold ? 9 : 8
          );

          writeText(
            entry.line,

            columns.productX,

            rowY +
              index * lineHeight
          );
        }

        // =============================================
        // WRITE HISTORICAL BATCH INFORMATION
        // =============================================

        if (showBatch) {
          doc.setFont(
            "helvetica",
            "normal"
          );

          doc.setFontSize(8);

          doc.setTextColor(
            30,
            64,
            175
          );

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

            writeText(
              batchLine,

              columns.batchX,

              rowY +
                index * lineHeight
            );
          }
        }

        // =============================================
        // WRITE ORIGINAL QUANTITY AND PRICES
        //
        // Values are written only once across
        // the complete row.
        // =============================================

        doc.setTextColor(
          30,
          41,
          59
        );

        doc.setFont(
          "helvetica",
          "normal"
        );

        doc.setFontSize(8.5);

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

          if (
            quantityLines[lineIndex] !== undefined
          ) {
            writeText(
              quantityLines[lineIndex],

              columns.quantityX,

              positionY,

              { align: "right" }
            );
          }

          if (
            unitPriceLines[lineIndex] !== undefined
          ) {
            writeText(
              unitPriceLines[lineIndex],

              columns.unitPriceX,

              positionY,

              { align: "right" }
            );
          }

          if (
            amountLines[lineIndex] !== undefined
          ) {
            writeText(
              amountLines[lineIndex],

              columns.amountX,

              positionY,

              { align: "right" }
            );
          }
        }

        cursor += chunkLength;

        y +=
          chunkLength *
            lineHeight +
          3;

        // =============================================
        // CONTINUE LONG PRODUCT / BATCH INFORMATION
        // =============================================

        if (cursor < totalLines) {
          addContinuationPage();

          tableHeader(
            `${title} (continued)`,
            showBatch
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
  //
  // NEW:
  //
  // true enables Batch Number column.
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
  // Existing cone and cup invoice table.
  //
  // No artificial batch numbers assigned.
  // ===================================================

  writeItems(
    "Serving Ice Cream",

    invoice.servingItems,

    servingName,

    servingDescription,

    false
  );

  if (
    !invoice.packagedItems.length &&
    !invoice.servingItems.length
  ) {
    ensureSpace(12);

    doc.setFont(
      "helvetica",
      "normal"
    );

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
  //
  // Existing original invoice amounts preserved.
  // ===================================================

  ensureSpace(18);

  doc.setFillColor(
    239,
    246,
    255
  );

  doc.rect(
    margin,

    y,

    contentWidth,

    13,

    "F"
  );

  doc.setFont(
    "helvetica",
    "bold"
  );

  doc.setFontSize(13);
  doc.setTextColor(23, 37, 84);

  writeText(
    "GRAND TOTAL",

    margin + 3,

    y + 8
  );

  writeText(
    formatMoney(
      invoice.totalAmount
    ),

    right - 3,

    y + 8,

    { align: "right" }
  );

  y += 19;

  doc.setTextColor(
    30,
    41,
    59
  );

  if (invoice.totalQuantity != null) {
    writeField(
      "Total Quantity:",

      formatQuantity(
        invoice.totalQuantity
      )
    );
  }

  if (invoice.amountPaid != null) {
    writeField(
      "Amount Paid:",

      formatMoney(
        invoice.amountPaid
      )
    );
  }

  if (invoice.cashReceived != null) {
    writeField(
      "Cash Received:",

      formatMoney(
        invoice.cashReceived
      )
    );
  }

  if (invoice.changeAmount != null) {
    writeField(
      "Change:",

      formatMoney(
        invoice.changeAmount
      )
    );
  }

  // ===================================================
  // FOOTER
  // ===================================================

  ensureSpace(24);

  y += 4;

  divider();

  doc.setFont(
    "helvetica",
    "normal"
  );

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

  // ===================================================
  // PAGE NUMBERS
  // ===================================================

  const pages =
    doc.internal.getNumberOfPages();

  for (
    let pageNumber = 1;
    pageNumber <= pages;
    pageNumber++
  ) {
    doc.setPage(pageNumber);

    doc.setFont(
      "helvetica",
      "normal"
    );

    doc.setFontSize(8);

    doc.setTextColor(
      100,
      116,
      139
    );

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

function InvoiceField({
  label,
  value,
}) {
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
// NEW: BATCH NUMBER CELL CONTENT
//
// Display actual historical batch information.
//
// Single recorded batch:
// Display batch number.
//
// Multiple allocations:
// Display each batch and allocated quantity.
//
// Missing historical batch:
// Display Not recorded.
//
// Incomplete batch information:
// Display a separate warning.
//
// Financial invoice values remain unchanged.
// =====================================================

function InvoiceBatchInformation({
  item,
}) {
  const information =
    getBatchInformation(item);

  // ===================================================
  // NO DETAILED BATCH ALLOCATIONS
  // ===================================================

  if (
    information.allocations.length === 0
  ) {
    return (
      <div className="min-w-[90px] space-y-1">

        {information.batchNumber ? (
          <span className="inline-block max-w-full break-all rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
            {information.batchNumber}
          </span>
        ) : (
          <span className="text-xs font-medium text-slate-400">
            Not recorded
          </span>
        )}

        {information.warning && (
          <p className="max-w-[150px] text-[11px] leading-4 text-amber-700">
            {information.warning}
          </p>
        )}

      </div>
    );
  }

  const showAllocationQuantity =
    information.allocations.length > 1 ||
    information.status !== "RECORDED";

  // ===================================================
  // DISPLAY ACTUAL BATCH ALLOCATIONS
  // ===================================================

  return (
    <div className="min-w-[90px] space-y-2">

      {information.allocations.map(
        (allocation) => (
          <div
            key={allocation.key}
            className="space-y-1"
          >

            {allocation.batchNumber ? (
              <span className="inline-block max-w-full break-all rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                {allocation.batchNumber}
              </span>
            ) : (
              <span className="text-xs font-medium text-slate-400">
                Not recorded
              </span>
            )}

            {showAllocationQuantity && (
              <p className="text-[11px] text-slate-500">

                Batch Qty:{" "}

                {allocation.quantity === null
                  ? "Unavailable"
                  : formatQuantity(
                      allocation.quantity
                    )}

              </p>
            )}

          </div>
        )
      )}

      {/* =============================================
          HISTORICAL BATCH ALLOCATION WARNING
      ============================================== */}

      {information.warning && (

        <div className="flex max-w-[160px] items-start gap-1.5 rounded-md bg-amber-50 p-2">

          <AlertCircle
            size={13}
            className="mt-0.5 shrink-0 text-amber-600"
          />

          <p className="text-[11px] leading-4 text-amber-700">

            {information.warning}

          </p>

        </div>

      )}

    </div>
  );
}

// =====================================================
// UPDATED: REUSABLE INVOICE ITEMS TABLE
//
// NEW OPTIONAL PROP:
//
// showBatch = false
//
// true:
// Packaged ice cream products with Batch Number.
//
// false:
// Existing cone and cup serving products.
//
// No existing serving columns are changed.
// =====================================================

function InvoiceItemsTable({
  title,
  icon: Icon,
  items,
  getName,
  getDescription,
  showBatch = false,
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

        <table
          className={
            "w-full text-left text-sm " +
            (
              showBatch
                ? "min-w-[620px]"
                : ""
            )
          }
        >

          {/* =========================================
              TABLE HEADER
          ========================================== */}

          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">

            <tr>

              <th className="px-4 py-3">
                Product
              </th>

              {/* NEW: BATCH NUMBER COLUMN */}

              {showBatch && (

                <th className="whitespace-nowrap px-4 py-3">

                  Batch Number

                </th>

              )}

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

          {/* =========================================
              ORIGINAL INVOICE ITEMS
          ========================================== */}

          <tbody className="divide-y divide-slate-100">

            {items.map((item, index) => (

              <tr
                key={
                  item.id ??
                  item.saleItemId ??
                  index
                }
              >

                {/* PRODUCT NAME AND DESCRIPTION */}

                <td className="px-4 py-4 align-top">

                  <p className="font-semibold text-slate-800">

                    {getName(item)}

                  </p>

                  {getDescription(item) && (

                    <p className="mt-1 text-xs leading-5 text-slate-500">

                      {getDescription(item)}

                    </p>

                  )}

                </td>

                {/* ===================================
                    NEW: ACTUAL BATCH NUMBER
                ==================================== */}

                {showBatch && (

                  <td className="px-4 py-4 align-top">

                    <InvoiceBatchInformation
                      item={item}
                    />

                  </td>

                )}

                {/* ORIGINAL SOLD QUANTITY */}

                <td className="px-4 py-4 text-center align-top text-slate-700">

                  {formatQuantity(
                    item.quantity
                  )}

                </td>

                {/* ORIGINAL UNIT PRICE */}

                <td className="whitespace-nowrap px-4 py-4 text-right align-top text-slate-700">

                  {formatMoney(
                    item.unitPrice
                  )}

                </td>

                {/* ORIGINAL LINE TOTAL */}

                <td className="whitespace-nowrap px-4 py-4 text-right align-top font-semibold text-slate-900">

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
//
// Existing component name and props preserved.
//
// No changes required to existing parent component
// usage or invoice history hook interfaces.
// =====================================================

export default function OutletInvoiceDetails({
  saleId,
  invoice,
  loading = false,
  error = "",
  onClose,
  onRetry,
}) {
  const [
    exportError,
    setExportError,
  ] = useState("");

  const [
    exporting,
    setExporting,
  ] = useState(false);

  const dialogRef =
    useRef(null);

  const closeRef =
    useRef(null);

  const normalized = useMemo(
    () =>
      normalizeInvoice(
        invoice,
        saleId
      ),

    [
      invoice,
      saleId,
    ]
  );

  // ===================================================
  // MODAL KEYBOARD AND SCROLL MANAGEMENT
  //
  // Existing functionality preserved.
  // ===================================================

  useEffect(() => {
    const previousOverflow =
      document.body.style.overflow;

    const previouslyFocused =
      document.activeElement;

    document.body.style.overflow =
      "hidden";

    closeRef.current?.focus();

    function handleKeyDown(event) {
      if (
        event.key === "Escape"
      ) {
        event.preventDefault();

        onClose?.();

        return;
      }

      if (
        event.key !== "Tab"
      ) {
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

      const first =
        focusable[0];

      const last =
        focusable[
          focusable.length - 1
        ];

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

      if (
        previouslyFocused?.isConnected
      ) {
        previouslyFocused.focus?.();
      }
    };

  }, [onClose]);

  // ===================================================
  // CLEAR EXPORT ERRORS WHEN INVOICE CHANGES
  // ===================================================

  useEffect(() => {
    setExportError("");

  }, [
    invoice,
    saleId,
  ]);

  // ===================================================
  // COMPLETE INVOICE VALIDATION
  //
  // Missing historical batch information does not
  // prevent a valid financial invoice from printing
  // or downloading.
  //
  // Existing export requirements preserved.
  // ===================================================

  const hasCompleteInvoice =
    Boolean(
      normalized &&

      normalized.itemsAvailable &&

      (
        normalized.packagedItems.length > 0 ||
        normalized.servingItems.length > 0
      ) &&

      normalized.totalAmount !== null &&

      normalized.totalAmount !== "" &&

      Number.isFinite(
        Number(
          normalized.totalAmount
        )
      )
    );

  const canExport =

    hasCompleteInvoice &&

    !loading &&

    !error &&

    !exporting;

  // ===================================================
  // DOWNLOAD PDF
  //
  // Uses updated internal PDF generator.
  //
  // Packaged products now include batch numbers.
  // ===================================================

  function downloadInvoice() {
    if (!canExport) {
      return;
    }

    setExportError("");

    setExporting(true);

    try {
      const pdf =
        createInvoicePdf(
          normalized
        );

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
  // Open saved invoice PDF in a new browser tab.
  //
  // Uses the same batch-aware PDF generator as
  // Download PDF.
  //
  // Existing printing functionality retained.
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
        createInvoicePdf(
          normalized
        );

      pdf.autoPrint();

      pdfUrl =
        URL.createObjectURL(
          pdf.output("blob")
        );

      printWindow.location.replace(
        pdfUrl
      );

      // Retain URL long enough for the
      // browser PDF viewer to load the document.

      window.setTimeout(() => {
        URL.revokeObjectURL(
          pdfUrl
        );
      }, 300000);

    } catch (err) {
      if (pdfUrl) {
        URL.revokeObjectURL(
          pdfUrl
        );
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

              {/* =====================================
                  INVOICE INFORMATION
              ====================================== */}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                <InvoiceField
                  label="Invoice Number"

                  value={
                    normalized.invoiceNumber
                  }
                />

                <InvoiceField
                  label="Sale ID"

                  value={
                    normalized.saleId
                  }
                />

                <InvoiceField
                  label="Outlet"

                  value={
                    normalized.outletName
                  }
                />

                <InvoiceField
                  label="Issued By"

                  value={
                    normalized.managerName
                  }
                />

                <InvoiceField
                  label="Date & Time"

                  value={
                    formatDateTime(
                      normalized.createdAt
                    )
                  }
                />

                <InvoiceField
                  label="Payment Method"

                  value={
                    formatLabel(
                      normalized.paymentMethod
                    )
                  }
                />

              </div>

              {/* =====================================
                  PACKAGED PRODUCTS

                  NEW:

                  showBatch enables the actual
                  production Batch Number column.
              ====================================== */}

              <InvoiceItemsTable
                title="Packaged Ice Cream Products"

                icon={Package}

                items={
                  normalized.packagedItems
                }

                getName={
                  packagedName
                }

                getDescription={
                  packagedDescription
                }

                showBatch={true}
              />

              {/* =====================================
                  SERVING PRODUCTS

                  Existing cone and cup table
                  remains unchanged.
              ====================================== */}

              <InvoiceItemsTable
                title="Serving Ice Cream"

                icon={IceCreamCone}

                items={
                  normalized.servingItems
                }

                getName={
                  servingName
                }

                getDescription={
                  servingDescription
                }
              />

              {/* =====================================
                  NO SAVED INVOICE ITEMS
              ====================================== */}

              {!normalized.packagedItems.length &&
                !normalized.servingItems.length && (

                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">

                    No saved invoice item records
                    were returned by the server.

                  </div>

                )}

              {/* =====================================
                  TOTALS

                  Original saved financial values
                  remain unchanged.
              ====================================== */}

              <div className="space-y-4 border-t border-slate-200 pt-5">

                {/* TOTAL QUANTITY */}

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

                {/* GRAND TOTAL */}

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

                {/* AMOUNT PAID */}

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

                {/* CASH RECEIVED */}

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

                {/* CHANGE AMOUNT */}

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

                {/* PAYMENT STATUS */}

                <div className="flex items-center justify-between gap-3 text-sm">

                  <span className="text-slate-600">

                    Payment Status

                  </span>

                  <span
                    className={
                      `font-bold ${paymentStatusClass(
                        normalized.paymentStatus
                      )}`
                    }
                  >

                    {formatLabel(
                      normalized.paymentStatus
                    )}

                  </span>

                </div>

              </div>

              {/* =====================================
                  INCOMPLETE FINANCIAL INVOICE

                  Missing historical batch records
                  alone do not disable export.
              ====================================== */}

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

              {/* =====================================
                  INVOICE FOOTER
              ====================================== */}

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

          {/* =========================================
              EXPORT ERROR
          ========================================== */}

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

          {/* CLOSE INVOICE */}

          <button
            type="button"

            onClick={onClose}

            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >

            Close

          </button>

          {/* PRINT INVOICE */}

          <button
            type="button"

            onClick={printInvoice}

            disabled={!canExport}

            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
          >

            <Printer size={17} />

            Print Invoice

          </button>

          {/* DOWNLOAD PDF */}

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