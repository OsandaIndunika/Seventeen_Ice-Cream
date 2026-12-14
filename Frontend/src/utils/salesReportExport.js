import { jsPDF } from "jspdf";

// ==========================================
// REPORT CONFIGURATION
// ==========================================

const COMPANY_NAME =
  "SATHUTU SINA DAIRIES";

const BUSINESS_TIME_ZONE =
  "Asia/Colombo";

const CURRENCY = "LKR";

// ==========================================
// COMMON HELPERS
// ==========================================

function numeric(value) {
  if (
    value == null ||
    value === "" ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : null;
}

function firstValue(...values) {
  return values.find(
    (value) =>
      value !== null &&
      value !== undefined &&
      value !== ""
  );
}

function money(value) {
  const amount = numeric(value);

  if (amount === null) {
    return "Not available";
  }

  return (
    "Rs. " +
    amount.toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 2,

        maximumFractionDigits: 2,
      }
    )
  );
}

function csvMoney(value) {
  const amount = numeric(value);

  return amount === null
    ? ""
    : amount.toFixed(2);
}

function count(value) {
  const amount = numeric(value);

  return amount === null
    ? "Not available"
    : amount.toLocaleString("en-LK");
}

function array(value) {
  return Array.isArray(value)
    ? value
    : [];
}

function label(value) {
  return String(
    value ?? "Not available"
  ).replaceAll("_", " ");
}

// ==========================================
// DATE HELPERS
// ==========================================

function businessDate(value = new Date()) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts =
    new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: BUSINESS_TIME_ZONE,

        year: "numeric",

        month: "2-digit",

        day: "2-digit",
      }
    ).formatToParts(date);

  const part = (type) =>
    parts.find(
      (entry) => entry.type === type
    )?.value;

  return (
    `${part("year")}-` +
    `${part("month")}-` +
    `${part("day")}`
  );
}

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
    }
  );
}

// ==========================================
// REPORT METADATA
//
// Report dates must describe the selected
// backend results, not unrelated UI dates.
// ==========================================

function reportMetadata(
  report,
  options = {}
) {
  return {
    fromDate: firstValue(
      report.fromDate,
      report.dateFrom,
      report.businessDate,
      report.date,
      options.fromDate,
      options.date
    ),

    toDate: firstValue(
      report.toDate,
      report.dateTo,
      report.businessDate,
      report.date,
      options.toDate,
      options.date
    ),

    vehicleNumber: firstValue(
      options.vehicleNumber,
      report.vehicleNumber,
      report.selectedVehicleNumber,
      report.vehicleId != null
        ? `Vehicle ${report.vehicleId}`
        : null,
      options.vehicleId != null &&
      options.vehicleId !== "" &&
      options.vehicleId !== "ALL"
        ? `Vehicle ${options.vehicleId}`
        : null,
      "All Authorized Vehicles"
    ),

    managerName: firstValue(
      report.salesRepresentativeName,
      report.managerName,
      options.managerName,
      "Sales Representative"
    ),

    generatedAt:
      report.generatedAt ??
      new Date().toISOString(),
  };
}

// ==========================================
// REPORT VALIDATION
// ==========================================

function requireReport(report) {
  if (
    !report ||
    typeof report !== "object" ||
    Array.isArray(report)
  ) {
    throw new Error(
      "Load a sales report before exporting."
    );
  }

  if (
    !report.summary ||
    typeof report.summary !== "object"
  ) {
    throw new Error(
      "Sales report summary is missing."
    );
  }

  return report;
}

// ==========================================
// NORMALIZE REPORT SECTIONS
//
// The backend remains authoritative.
//
// Missing fields are shown as unavailable,
// rather than converted into zero.
// ==========================================

function normalizeReport(source) {
  const report =
    requireReport(source);

  const summary =
    report.summary ?? {};

  const payments =
    report.paymentSummary ?? {};

  const credit =
    report.creditSummary ?? {};

  const wholesale =
    report.wholesaleSummary ?? {};

  return {
    report,

    summary,

    payments,

    credit,

    wholesale,

    dailySales: array(
      report.dailySales ??
      report.dailyPerformance
    ),

    hourlySales: array(
      report.hourlySales ??
      report.hourlyPerformance
    ),

    products: array(
      report.productSales ??
      report.products ??
      report.productPerformance
    ),

    paymentBreakdown: array(
      report.paymentBreakdown ??
      report.paymentMethods ??
      report.paymentMethodBreakdown
    ),

    vehicles: array(
      report.vehicleSales ??
      report.vehiclePerformance
    ),

    invoices: array(
      report.recentInvoices
    ),
  };
}

// ==========================================
// SUMMARY METRICS
// ==========================================

function summaryMetrics(data) {
  const s = data.summary;
  const p = data.payments;
  const c = data.credit;
  const w = data.wholesale;

  return [

    [
      "Direct Sales",

      firstValue(
        s.directSales,
        s.directSalesAmount,
        s.totalDirectSales
      ),

      "money",
    ],

    [
      "Wholesale Sales",

      firstValue(
        s.wholesaleSales,
        s.wholesaleSalesAmount,
        s.totalWholesaleSales
      ),

      "money",
    ],

    [
      "Total Recorded Sales",

      firstValue(
        s.totalSales,
        s.totalSalesAmount,
        s.totalRevenue
      ),

      "money",
    ],

    [
      "Direct Sales Invoices",

      firstValue(
        s.invoiceCount,
        s.totalInvoices,
        s.directInvoiceCount,
        s.directInvoices
      ),

      "count",
    ],

    [
      "Direct Units Sold",

      firstValue(
        s.totalUnitsSold,
        s.unitsSold,
        s.directUnitsSold
      ),

      "count",
    ],

    [
      "Confirmed Direct Cash",

      firstValue(
        p.directCash,
        p.directCashCollected,
        p.directCashCollections,
        p.confirmedDirectCash
      ),

      "money",
    ],

    [
      "Confirmed Wholesale Cash",

      firstValue(
        p.wholesaleCash,
        p.wholesaleCashCollected,
        p.wholesaleCashCollections,
        p.confirmedWholesaleCash
      ),

      "money",
    ],

    [
      "Total Confirmed Cash",

      firstValue(
        p.totalCash,
        p.totalCashCollected,
        p.confirmedCash,
        s.totalCash,
        s.confirmedCash
      ),

      "money",
    ],

    [
      "Confirmed Bank Transfers",

      firstValue(
        p.confirmedBankTransfers,
        p.bankTransfers,
        p.bankTransferAmount
      ),

      "money",
    ],

    [
      "Confirmed Cheques",

      firstValue(
        p.confirmedCheques,
        p.cheques,
        p.chequeAmount
      ),

      "money",
    ],

    [
      "Credit Invoices",

      firstValue(
        c.totalCreditInvoices,
        c.creditInvoiceCount,
        c.creditInvoices
      ),

      "count",
    ],

    [
      "Credit Sales Value",

      firstValue(
        c.totalCreditSales,
        c.creditSales,
        c.creditSalesAmount,
        c.totalCreditAmount
      ),

      "money",
    ],

    [
      "Confirmed Credit Payments",

      firstValue(
        c.confirmedCreditPayments,
        c.confirmedPaid,
        c.collectedAmount
      ),

      "money",
    ],

    [
      "Outstanding Credit",

      firstValue(
        c.outstandingCreditAmount,
        c.outstandingCredit,
        c.remainingBalance
      ),

      "money",
    ],

    [
      "Assigned Wholesale Orders",

      firstValue(
        w.assignedOrders,
        w.totalAssignedOrders,
        w.totalOrders
      ),

      "count",
    ],

    [
      "Delivered Wholesale Orders",

      firstValue(
        w.deliveredOrders,
        w.completedOrders,
        s.deliveredOrders
      ),

      "count",
    ],

    [
      "Pending Wholesale Deliveries",

      firstValue(
        w.pendingOrders,
        w.activeOrders,
        w.undeliveredOrders
      ),

      "count",
    ],
  ];
}

// ==========================================
// CSV ESCAPING
//
// Protect against spreadsheet formulas
// embedded in customer names, invoice
// labels and other text values.
//
// All values are quoted.
// ==========================================

function csvCell(value) {
  if (value == null) {
    return '""';
  }

  let text = String(value);

  // Ordinary signed numeric strings remain
  // numeric. Other formula-like text is escaped.

  const plainNumber =
    /^-?\d+(\.\d+)?$/.test(text);

  if (
    !plainNumber &&
    (
      /^[\s\uFEFF]*[=+\-@]/.test(text) ||
      /^[\t\r\n]/.test(text)
    )
  ) {
    text = "'" + text;
  }

  return (
    '"' +
    text.replaceAll('"', '""') +
    '"'
  );
}

function csvContent(rows) {
  return (
    "\uFEFF" +

    rows
      .map(
        (row) =>
          row.map(csvCell).join(",")
      )
      .join("\r\n")
  );
}

// ==========================================
// DOWNLOAD BROWSER FILE
// ==========================================

function downloadBlob(
  blob,
  filename
) {
  const url =
    URL.createObjectURL(blob);

  const anchor =
    document.createElement("a");

  anchor.href = url;

  anchor.download = filename;

  document.body.appendChild(
    anchor
  );

  try {
    anchor.click();
  } finally {
    anchor.remove();

    // Allow the browser to start the file
    // download before releasing the Blob URL.

    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }

  return filename;
}

// ==========================================
// REPORT FILENAME
// ==========================================

function safeFilename(value) {
  return String(value)
    .replace(
      /[^a-zA-Z0-9_.-]/g,
      "_"
    );
}

function reportFilename(
  metadata,
  extension
) {
  return safeFilename(
    `Sales-Report-${
      metadata.fromDate ||
      "unspecified"
    }-to-${
      metadata.toDate ||
      "unspecified"
    }-${metadata.vehicleNumber}.${extension}`
  );
}

// ==========================================
// DAILY SALES ROWS
// ==========================================

function dailyRows(data) {
  return data.dailySales.map(
    (row) => [

      firstValue(
        row.date,
        row.businessDate,
        row.salesDate
      ),

      firstValue(
        row.invoiceCount,
        row.directInvoiceCount,
        row.directInvoices
      ),

      firstValue(
        row.directSales,
        row.directSalesAmount
      ),

      firstValue(
        row.wholesaleSales,
        row.wholesaleSalesAmount
      ),

      firstValue(
        row.totalSales,
        row.totalSalesAmount
      ),

      firstValue(
        row.totalCash,
        row.cashCollected,
        row.confirmedCash,
        row.cashCollections
      ),
    ]
  );
}

// ==========================================
// HOURLY SALES ROWS
// ==========================================

function hourlyRows(data) {
  return data.hourlySales.map(
    (row) => [
      firstValue(
        row.hour,
        row.hourLabel,
        row.label
      ),

      firstValue(
        row.invoiceCount,
        row.directInvoiceCount
      ),

      firstValue(
        row.directSales,
        row.salesAmount
      ),

      row.wholesaleSales,

      firstValue(
        row.totalSales,
        row.totalSalesAmount
      ),

      firstValue(
        row.cashCollected,
        row.totalCash,
        row.confirmedCash
      ),
    ]
  );
}

// ==========================================
// PRODUCT REPORT ROWS
// ==========================================

function productRows(data) {
  return data.products.map(
    (row) => [

      firstValue(
        row.productName,
        row.productId
      ),

      row.size ?? "",

      row.flavour ?? "",

      firstValue(
        row.quantitySold,
        row.totalQuantity,
        row.unitsSold,
        row.quantity
      ),

      firstValue(
        row.salesAmount,
        row.totalSales,
        row.totalRevenue,
        row.revenue
      ),
    ]
  );
}

// ==========================================
// PAYMENT METHOD REPORT ROWS
//
// Payment-method invoice values and actual
// confirmed collections are different.
// ==========================================

function paymentRows(data) {
  return data.paymentBreakdown.map(
    (row) => [

      label(
        row.paymentMethod ??
        row.method
      ),

      firstValue(
        row.invoiceCount,
        row.count
      ),

      firstValue(
        row.invoiceAmount,
        row.totalInvoiceAmount,
        row.salesAmount,
        row.totalAmount
      ),

      firstValue(
        row.confirmedPaid,
        row.confirmedAmount,
        row.confirmedPayments
      ),

      firstValue(
        row.remainingBalance,
        row.outstandingAmount,
        row.outstandingBalance
      ),
    ]
  );
}

// ==========================================
// VEHICLE REPORT ROWS
// ==========================================

function vehicleRows(data) {
  return data.vehicles.map(
    (row) => [

      firstValue(
        row.vehicleNumber,
        row.vehicleId
      ),

      firstValue(
        row.invoiceCount,
        row.directInvoiceCount,
        row.totalInvoices
      ),

      row.deliveredOrders,

      row.directSales,

      row.wholesaleSales,

      row.totalSales,

      firstValue(
        row.totalCash,
        row.cashCollected,
        row.confirmedCash
      ),
    ]
  );
}

// ==========================================
// SAVED INVOICE EXPORT ROWS
// ==========================================

function invoiceRows(invoices) {
  return invoices.map(
    (bill) => [

      bill.invoiceNumber ||
      `INV-${bill.id ?? bill.billId}`,

      bill.customerName ??
      bill.shopName ??
      "",

      bill.vehicleNumber ?? "",

      formatDateTime(
        bill.createdAt
      ),

      label(bill.paymentMethod),

      label(bill.paymentStatus),

      firstValue(
        bill.totalAmount,
        bill.billTotal
      ),

      bill.confirmedCash,

      bill.confirmedNonCash,

      bill.confirmedPaid,

      bill.remainingBalance,
    ]
  );
}

// ==========================================
// CSV ROW FORMATTER
// ==========================================

function formatCsvRows(
  rows,
  moneyColumns = []
) {
  return rows.map(
    (row) =>
      row.map(
        (value, index) =>
          moneyColumns.includes(index)
            ? csvMoney(value)

            : value ?? ""
      )
  );
}

// ==========================================
// EXPORT COMPLETE SALES REPORT AS CSV
// ==========================================

export function exportSalesReportCsv(
  report,
  options = {}
) {
  const data =
    normalizeReport(report);

  const metadata =
    reportMetadata(
      report,
      options
    );

  const rows = [

    [COMPANY_NAME],

    ["SALES PERFORMANCE REPORT"],

    ["From Date", metadata.fromDate],

    ["To Date", metadata.toDate],

    ["Vehicle", metadata.vehicleNumber],

    ["Sales Representative", metadata.managerName],

    [
      "Report Generated",
      formatDateTime(metadata.generatedAt),
    ],

    ["Currency", CURRENCY],

    [],

    ["SALES SUMMARY"],

    ["Metric", "Value"],

    ...summaryMetrics(data).map(
      ([name, value, type]) => [

        name,

        type === "money"
          ? csvMoney(value)
          : value ?? "",
      ]
    ),

    [],

    ["DAILY SALES PERFORMANCE"],

    [
      "Date",
      "Direct Invoices",
      "Direct Sales (LKR)",
      "Wholesale Sales (LKR)",
      "Total Sales (LKR)",
      "Confirmed Cash (LKR)",
    ],

    ...formatCsvRows(
      dailyRows(data),
      [2, 3, 4, 5]
    ),

    [],

    ["HOURLY SALES PERFORMANCE"],

    [
      "Hour",
      "Direct Invoices",
      "Direct Sales (LKR)",
      "Wholesale Sales (LKR)",
      "Total Sales (LKR)",
      "Confirmed Cash (LKR)",
    ],

    ...formatCsvRows(
      hourlyRows(data),
      [2, 3, 4, 5]
    ),

    [],

    ["PAYMENT METHOD BREAKDOWN"],

    [
      "Payment Method",
      "Invoice Count",
      "Invoice Value (LKR)",
      "Confirmed Paid (LKR)",
      "Outstanding (LKR)",
    ],

    ...formatCsvRows(
      paymentRows(data),
      [2, 3, 4]
    ),

    [],

    ["PRODUCT SALES PERFORMANCE"],

    [
      "Product",
      "Size",
      "Flavour",
      "Units Sold",
      "Sales Value (LKR)",
    ],

    ...formatCsvRows(
      productRows(data),
      [4]
    ),

    [],

    ["VEHICLE SALES PERFORMANCE"],

    [
      "Vehicle",
      "Direct Invoices",
      "Delivered Orders",
      "Direct Sales (LKR)",
      "Wholesale Sales (LKR)",
      "Total Sales (LKR)",
      "Confirmed Cash (LKR)",
    ],

    ...formatCsvRows(
      vehicleRows(data),
      [3, 4, 5, 6]
    ),

    [],

    ["RECENT DIRECT SALES INVOICES"],

    [
      "Invoice",
      "Customer",
      "Vehicle",
      "Date",
      "Payment Method",
      "Payment Status",
      "Invoice Total (LKR)",
      "Confirmed Cash (LKR)",
      "Confirmed Non-Cash (LKR)",
      "Confirmed Paid (LKR)",
      "Remaining Balance (LKR)",
    ],

    ...formatCsvRows(
      invoiceRows(data.invoices),
      [6, 7, 8, 9, 10]
    ),

    [],

    [
      "Note",
      "Recorded sales and confirmed payment collections are separate measures.",
    ],

    [
      "Note",
      "Pending payment proofs and uncleared cheques are not confirmed payments.",
    ],

    [
      "Note",
      "Credit balances may include payments recorded after the selected sales period.",
    ],

    [
      "Note",
      "Blank values indicate missing or unavailable report fields.",
    ],
  ];

  const blob = new Blob(
    [csvContent(rows)],

    {
      type: "text/csv;charset=utf-8;",
    }
  );

  return downloadBlob(
    blob,

    options.filename ||
    reportFilename(
      metadata,
      "csv"
    )
  );
}

// ==========================================
// CREATE PDF REPORT DOCUMENT
// ==========================================

export function buildSalesReportPdf(
  report,
  options = {}
) {
  const data =
    normalizeReport(report);

  const metadata =
    reportMetadata(
      report,
      options
    );

  const doc = new jsPDF({
    orientation: "landscape",

    unit: "mm",

    format: "a4",
  });

  const pageWidth =
    doc.internal.pageSize.getWidth();

  const pageHeight =
    doc.internal.pageSize.getHeight();

  const margin = 12;

  const usableWidth =
    pageWidth - margin * 2;

  const bottom =
    pageHeight - 16;

  let y = 18;

  // ========================================
  // TEXT HELPERS
  // ========================================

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

  function ensureSpace(height = 15) {
    if (y + height > bottom) {
      doc.addPage();

      y = 18;
    }
  }

  function heading(title) {
    ensureSpace(24);

    doc.setTextColor(
      23, 38, 91
    );

    doc.setFont(
      "helvetica",
      "bold"
    );

    doc.setFontSize(13);

    write(
      title,
      margin,
      y
    );

    y += 8;
  }

  function paragraph(value) {
    doc.setFont(
      "helvetica",
      "normal"
    );

    doc.setFontSize(9);

    doc.setTextColor(
      71, 85, 105
    );

    const lines =
      doc.splitTextToSize(
        String(value ?? ""),
        usableWidth
      );

    const height =
      lines.length * 4.5 + 3;

    ensureSpace(height);

    doc.text(
      lines,
      margin,
      y
    );

    y += height;
  }

  // ========================================
  // REPORT HEADER
  // ========================================

  doc.setFont(
    "helvetica",
    "bold"
  );

  doc.setFontSize(19);

  doc.setTextColor(
    23, 38, 91
  );

  write(
    COMPANY_NAME,
    margin,
    y
  );

  doc.setFontSize(14);

  write(
    "SALES PERFORMANCE REPORT",

    pageWidth - margin,

    y,

    { align: "right" }
  );

  y += 8;

  doc.setFontSize(10);

  doc.setFont(
    "helvetica",
    "normal"
  );

  write(
    "Ice Cream and Dairy Products - Sri Lanka",
    margin,
    y
  );

  y += 7;

  doc.setDrawColor(
    30, 58, 138
  );

  doc.setLineWidth(0.7);

  doc.line(
    margin,
    y,
    pageWidth - margin,
    y
  );

  y += 9;

  paragraph(
    `Reporting Period: ${
      metadata.fromDate ||
      "Not specified"
    } to ${
      metadata.toDate ||
      "Not specified"
    }`
  );

  paragraph(
    `Vehicle: ${metadata.vehicleNumber}`
  );

  paragraph(
    `Sales Representative: ${metadata.managerName}`
  );

  paragraph(
    `Report Generated: ${formatDateTime(
      metadata.generatedAt
    )} | Currency: LKR`
  );

  y += 5;

  // ========================================
  // REUSABLE PAGINATED PDF TABLE
  //
  // No jspdf-autotable dependency required.
  //
  // Repeats table headers on new pages.
  // ========================================

  function drawTable(
    headers,
    rows,
    weights,
    rightAligned = []
  ) {
    const totalWeight =
      weights.reduce(
        (sum, weight) =>
          sum + weight,
        0
      );

    const widths =
      weights.map(
        (weight) =>
          usableWidth *
          weight /
          totalWeight
      );

    const positions = [];

    let x = margin;

    for (const width of widths) {
      positions.push(x);

      x += width;
    }

    function header() {
      doc.setFont(
        "helvetica",
        "bold"
      );

      doc.setFontSize(8.5);

      const wrapped = headers.map(
        (value, index) =>
          doc.splitTextToSize(
            String(value),
            widths[index] - 5
          )
      );

      const height = Math.max(
        10,

        ...wrapped.map(
          (lines) =>
            lines.length * 4 + 4
        )
      );

      ensureSpace(height + 8);

      doc.setFillColor(
        232, 238, 248
      );

      doc.rect(
        margin,
        y - 4,
        usableWidth,
        height,
        "F"
      );

      doc.setTextColor(
        23, 38, 91
      );

      wrapped.forEach(
        (lines, index) => {
          doc.text(
            lines,
            positions[index] + 2,
            y
          );
        }
      );

      y += height;
    }

    header();

    if (rows.length === 0) {
      paragraph(
        "No records were returned for this section."
      );

      y += 6;

      return;
    }

    for (const row of rows) {
      doc.setFont(
        "helvetica",
        "normal"
      );

      doc.setFontSize(8.5);

      const cells =
        headers.map(
          (_, index) =>
            doc.splitTextToSize(
              String(
                row[index] ??
                "Not available"
              ),

              widths[index] - 5
            )
        );

      const rowHeight = Math.max(
        9,

        ...cells.map(
          (lines) =>
            lines.length * 4 + 4
        )
      );

      if (
        y + rowHeight > bottom
      ) {
        doc.addPage();

        y = 18;

        header();
      }

      doc.setFont(
        "helvetica",
        "normal"
      );

      doc.setFontSize(8.5);

      doc.setTextColor(
        30, 41, 59
      );

      cells.forEach(
        (lines, index) => {
          const alignRight =
            rightAligned.includes(index);

          doc.text(
            lines,

            alignRight

              ? positions[index] +
                widths[index] - 3

              : positions[index] + 2,

            y,

            {
              align:
                alignRight
                  ? "right"
                  : "left",
            }
          );
        }
      );

      y += rowHeight;

      doc.setDrawColor(
        226, 232, 240
      );

      doc.setLineWidth(0.2);

      doc.line(
        margin,

        y - 3,

        pageWidth - margin,

        y - 3
      );
    }

    y += 7;
  }

  // ========================================
  // SALES SUMMARY
  // ========================================

  heading("1. Sales and Collection Summary");

  drawTable(
    [
      "Metric",
      "Value",
    ],

    summaryMetrics(data).map(
      ([name, value, type]) => [
        name,

        type === "money"
          ? money(value)
          : count(value),
      ]
    ),

    [2, 1],

    [1]
  );

  // ========================================
  // DAILY SALES PERFORMANCE
  // ========================================

  heading("2. Daily Sales Performance");

  drawTable(
    [
      "Date",
      "Invoices",
      "Direct Sales",
      "Wholesale Sales",
      "Total Sales",
      "Cash Collected",
    ],

    dailyRows(data).map(
      (row) =>
        row.map(
          (value, index) =>
            index >= 2
              ? money(value)
              : value
        )
    ),

    [1.2, 0.8, 1.4, 1.4, 1.4, 1.4],

    [1, 2, 3, 4, 5]
  );

  // ========================================
  // HOURLY PERFORMANCE
  // ========================================

  heading("3. Hourly Sales Performance");

  drawTable(
    [
      "Hour",
      "Invoices",
      "Direct Sales",
      "Wholesale Sales",
      "Total Sales",
      "Cash Collected",
    ],

    hourlyRows(data).map(
      (row) =>
        row.map(
          (value, index) =>
            index >= 2
              ? money(value)
              : value
        )
    ),

    [1, 0.8, 1.4, 1.4, 1.4, 1.4],

    [1, 2, 3, 4, 5]
  );

  // ========================================
  // PAYMENT METHOD BREAKDOWN
  // ========================================

  heading("4. Payment Method Breakdown");

  drawTable(
    [
      "Payment Method",
      "Invoices",
      "Invoice Value",
      "Confirmed Paid",
      "Outstanding",
    ],

    paymentRows(data).map(
      (row) =>
        row.map(
          (value, index) =>
            index >= 2
              ? money(value)
              : value
        )
    ),

    [1.5, 0.7, 1.4, 1.4, 1.4],

    [1, 2, 3, 4]
  );

  // ========================================
  // PRODUCT SALES PERFORMANCE
  // ========================================

  heading("5. Product Sales Performance");

  drawTable(
    [
      "Product",
      "Size",
      "Flavour",
      "Units Sold",
      "Sales Value",
    ],

    productRows(data).map(
      (row) => [
        row[0],
        row[1],
        row[2],
        count(row[3]),
        money(row[4]),
      ]
    ),

    [2, 0.8, 1.6, 0.8, 1.5],

    [3, 4]
  );

  // ========================================
  // VEHICLE PERFORMANCE
  // ========================================

  heading("6. Vehicle-wise Performance");

  drawTable(
    [
      "Vehicle",
      "Invoices",
      "Delivered",
      "Direct Sales",
      "Wholesale Sales",
      "Total Sales",
      "Confirmed Cash",
    ],

    vehicleRows(data).map(
      (row) =>
        row.map(
          (value, index) =>
            index >= 3
              ? money(value)
              : value
        )
    ),

    [1.1, 0.6, 0.7, 1.3, 1.3, 1.3, 1.3],

    [1, 2, 3, 4, 5, 6]
  );

  // ========================================
  // RECENT SAVED INVOICES
  // ========================================

  heading("7. Recent Direct Sales Invoices");

  drawTable(
    [
      "Invoice",
      "Customer",
      "Vehicle",
      "Date",
      "Method",
      "Status",
      "Total",
      "Paid",
      "Balance",
    ],

    invoiceRows(data.invoices).map(
      (row) => [

        row[0],
        row[1],
        row[2],
        row[3],
        row[4],
        row[5],

        money(row[6]),

        money(row[9]),

        money(row[10]),
      ]
    ),

    [0.8, 1.5, 0.9, 1.2, 1, 0.8, 1.2, 1.2, 1.2],

    [6, 7, 8]
  );

  // ========================================
  // REPORT DEFINITIONS AND NOTES
  // ========================================

  heading("8. Reporting Notes");

  paragraph(
    "Recorded sales represent invoice and eligible delivered " +
    "wholesale order values. Sales and cash collections must " +
    "not be added together as revenue."
  );

  paragraph(
    "Confirmed cash is based on actual recorded physical " +
    "cash collections. Bank transfers and cheques are " +
    "reported separately."
  );

  paragraph(
    "Pending bank slips and approved but uncleared cheques " +
    "do not count as confirmed payments."
  );

  paragraph(
    "Outstanding credit reflects current confirmed payment " +
    "records for the selected invoices and may change after " +
    "the original reporting period."
  );

  paragraph(
    "The report is based on the authorized backend response. " +
    "Missing fields are shown as unavailable. No historical " +
    "stock balance is reconstructed."
  );

  // ========================================
  // PAGE FOOTERS
  // ========================================

  const pages =
    doc.getNumberOfPages();

  for (
    let page = 1;
    page <= pages;
    page++
  ) {
    doc.setPage(page);

    doc.setDrawColor(
      226, 232, 240
    );

    doc.line(
      margin,

      pageHeight - 12,

      pageWidth - margin,

      pageHeight - 12
    );

    doc.setFont(
      "helvetica",
      "normal"
    );

    doc.setFontSize(8);

    doc.setTextColor(
      100, 116, 139
    );

    write(
      "Seventeen Ice Cream | Sales Management",

      margin,

      pageHeight - 6
    );

    write(
      `Page ${page} of ${pages}`,

      pageWidth - margin,

      pageHeight - 6,

      { align: "right" }
    );
  }

  return doc;
}

// ==========================================
// DOWNLOAD COMPLETE REPORT AS PDF
// ==========================================

export function exportSalesReportPdf(
  report,
  options = {}
) {
  const doc =
    buildSalesReportPdf(
      report,
      options
    );

  const filename =
    options.filename ||

    reportFilename(
      reportMetadata(
        report,
        options
      ),
      "pdf"
    );

  doc.save(filename);

  return filename;
}

// ==========================================
// EXPORT SAVED INVOICE HISTORY AS CSV
//
// IMPORTANT:
//
// Exports exactly the supplied invoice
// collection.
//
// If the history API is paginated, this
// function exports only the supplied page
// unless all matching pages are retrieved.
// ==========================================

export function exportInvoiceHistoryCsv(
  invoices,
  options = {}
) {
  const records =
    Array.isArray(invoices)

      ? invoices

      : invoices?.content ??
        invoices?.invoices;

  if (!Array.isArray(records)) {
    throw new Error(
      "Invalid invoice history collection."
    );
  }

  const totalElements =
    invoices?.totalElements;

  const scope =
    totalElements != null &&
    Number(totalElements) > records.length

      ? "Current supplied page only"

      : options.scope ||
        "Supplied invoice records";

  const rows = [

    [COMPANY_NAME],

    ["DIRECT SALES INVOICE HISTORY"],

    ["Export Scope", scope],

    ["Export Date", businessDate()],

    ["Invoice Records", records.length],

    [],

    [
      "Invoice",
      "Customer",
      "Vehicle",
      "Invoice Date",
      "Payment Method",
      "Payment Status",
      "Invoice Total (LKR)",
      "Confirmed Cash (LKR)",
      "Confirmed Non-Cash (LKR)",
      "Confirmed Paid (LKR)",
      "Remaining Balance (LKR)",
    ],

    ...formatCsvRows(
      invoiceRows(records),
      [6, 7, 8, 9, 10]
    ),
  ];

  const blob = new Blob(
    [csvContent(rows)],

    {
      type: "text/csv;charset=utf-8;",
    }
  );

  return downloadBlob(
    blob,

    options.filename ||

    `Sales-Invoice-History-${businessDate()}.csv`
  );
}

// ==========================================
// EXPORT SELECTED REPORT FORMAT
// ==========================================

export function exportSalesReport(
  report,
  format = "PDF",
  options = {}
) {
  const selected = String(format)
    .trim()
    .toUpperCase();

  if (selected === "PDF") {
    return exportSalesReportPdf(
      report,
      options
    );
  }

  if (selected === "CSV") {
    return exportSalesReportCsv(
      report,
      options
    );
  }

  throw new Error(
    "Unsupported sales report export format."
  );
}

// ==========================================
// COMPATIBILITY ALIASES
// ==========================================

export const exportSalesReportPDF =
  exportSalesReportPdf;

export const exportSalesReportCSV =
  exportSalesReportCsv;

export const downloadSalesReportPDF =
  exportSalesReportPdf;

export const downloadSalesReportCSV =
  exportSalesReportCsv;

export const exportInvoiceHistoryCSV =
  exportInvoiceHistoryCsv;

export const exportReportToPDF =
  exportSalesReportPdf;

export const exportReportToCSV =
  exportSalesReportCsv;

// ==========================================
// DEFAULT EXPORT
// ==========================================

const salesReportExport = {

  buildSalesReportPdf,

  exportSalesReport,

  exportSalesReportPdf,

  exportSalesReportCsv,

  exportSalesReportPDF,

  exportSalesReportCSV,

  downloadSalesReportPDF,

  downloadSalesReportCSV,

  exportInvoiceHistoryCsv,

  exportInvoiceHistoryCSV,

  exportReportToPDF,

  exportReportToCSV,
};

export default salesReportExport;