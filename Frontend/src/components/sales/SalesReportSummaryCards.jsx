import {
  TrendingUp,
  ReceiptText,
  Wallet,
  Landmark,
  CreditCard,
  CheckCircle2,
  Clock3,
  Package,
  Truck,
  Calculator,
  AlertCircle,
} from "lucide-react";

// ==========================================
// CONFIGURATION
// ==========================================

const CURRENCY = "LKR";

const DISPLAY_LOCALE = "en-LK";

// ==========================================
// NUMBER VALIDATION
//
// Financial values returned by Spring Boot
// may be JavaScript numbers or numeric
// strings.
//
// Do not convert missing, empty, boolean
// or invalid values into zero.
//
// Genuine zero values remain valid.
// ==========================================

function validNumber(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return null;
  }

  return number;
}

// ==========================================
// MONEY FORMATTER
//
// All financial information is displayed
// in Sri Lankan Rupees.
//
// Missing financial information must not
// be represented as Rs. 0.00.
//
// Existing genuine zero amounts remain
// visible as LKR 0.00.
// ==========================================

function money(value) {
  const number =
    validNumber(value);

  if (number === null) {
    return "Unavailable";
  }

  return new Intl.NumberFormat(
    DISPLAY_LOCALE,
    {
      style: "currency",

      currency: CURRENCY,

      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    }
  ).format(number);
}

// ==========================================
// COUNT FORMATTER
//
// Used for:
//
// Invoice counts.
// Product quantities.
// Delivered wholesale orders.
//
// Counts must be non-negative integers.
//
// Missing or invalid counts are displayed
// using an em dash rather than zero.
// ==========================================

function count(value) {
  const number =
    validNumber(value);

  if (
    number === null ||
    !Number.isSafeInteger(number) ||
    number < 0
  ) {
    return "—";
  }

  return number.toLocaleString(
    DISPLAY_LOCALE,
    {
      maximumFractionDigits: 0,
    }
  );
}

// ==========================================
// SAFE REPORT OBJECT
//
// Prevent unexpected response types from
// causing errors inside the summary cards.
//
// Existing financial values are not
// modified by this helper.
// ==========================================

function safeObject(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return {};
  }

  return value;
}

// ==========================================
// SELECT AVAILABLE BACKEND FIELD
//
// Supports alternative report DTO field
// names without recalculating any
// financial values.
//
// The first supplied field is used.
//
// Genuine zero is retained.
//
// An invalid supplied value remains
// unavailable instead of silently using
// a potentially different financial value.
// ==========================================

function firstAvailable(...values) {
  for (const value of values) {
    if (
      value !== null &&
      value !== undefined
    ) {
      return value;
    }
  }

  return null;
}

// ==========================================
// REUSABLE SUMMARY CARD
//
// Original card design preserved.
//
// Missing values use neutral text rather
// than appearing as confirmed financial
// results.
//
// Existing colours remain unchanged for
// valid amounts and quantities.
// ==========================================

function SummaryCard({
  label,
  value,
  description,
  icon: Icon,
  color = "text-[#3654FF]",
  iconBackground = "bg-blue-50",
}) {
  const unavailable =
    value === "Unavailable" ||
    value === "—";

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      {/* ================================== */}
      {/* CARD HEADER */}
      {/* ================================== */}

      <div className="flex items-start justify-between gap-3">

        <p className="text-sm font-semibold leading-relaxed text-slate-500">
          {label}
        </p>

        <div
          className={
            "shrink-0 rounded-xl p-3 " +

            (
              unavailable
                ? "bg-slate-100 text-slate-400"
                : iconBackground + " " + color
            )
          }
        >

          <Icon
            size={20}
            aria-hidden="true"
          />

        </div>

      </div>

      {/* ================================== */}
      {/* CARD VALUE */}
      {/* ================================== */}

      <p
        className={
          "mt-3 break-words text-2xl font-bold tabular-nums " +

          (
            unavailable
              ? "text-slate-400"
              : color
          )
        }
      >
        {value}
      </p>

      {/* ================================== */}
      {/* CARD DESCRIPTION */}
      {/* ================================== */}

      {description && (

        <p className="mt-3 text-xs leading-relaxed text-slate-500">

          {description}

        </p>

      )}

      {/* ================================== */}
      {/* MISSING INFORMATION MESSAGE */}
      {/* ================================== */}

      {unavailable && (

        <p className="mt-2 text-xs text-slate-400">

          Data not available in the report response.

        </p>

      )}

    </article>
  );
}

// ==========================================
// MAIN SALES REPORT SUMMARY COMPONENT
//
// Existing props completely preserved:
//
// summary
// paymentSummary
// creditSummary
//
// These props are supplied by:
//
// SalesDailyReports.jsx
//
// The parent component retrieves report
// data through:
//
// salesReportApi.getDashboard()
//
// GET /api/sales/reports/dashboard
//
// ==========================================
// IMPORTANT FINANCIAL RULES
// ==========================================
//
// 1. Sales revenue and actual payment
//    collections are separate measures.
//
// 2. Creating an invoice does not mean
//    that payment has been received.
//
// 3. Pending bank slips are not confirmed
//    bank transfers.
//
// 4. Approved but uncleared cheques are
//    not confirmed cheque payments.
//
// 5. Credit collections do not create
//    additional sales revenue.
//
// 6. Outstanding balances are supplied
//    by the backend.
//
// 7. Historical invoice prices must not
//    be recalculated using current prices.
//
// 8. No financial values are hardcoded.
//
// 9. No records are inserted or updated
//    by this component.
//
// ==========================================

export default function SalesReportSummaryCards({
  summary,
  paymentSummary,
  creditSummary,
}) {

  // ========================================
  // VALIDATE REPORT SECTIONS
  // ========================================

  const sales =
    safeObject(summary);

  const payments =
    safeObject(paymentSummary);

  const credit =
    safeObject(creditSummary);

  // ========================================
  // 1. DIRECT SALES REVENUE
  //
  // Original saved direct invoice amounts.
  //
  // Authoritative backend source:
  //
  // public.sales_bills
  //
  // Includes invoices created using:
  //
  // CASH
  // CREDIT
  // BANK_TRANSFER
  // CHEQUE
  //
  // Payment confirmation is independent
  // of the original recorded sale.
  // ========================================

  const directSales =
    firstAvailable(
      sales.directSales,

      sales.directSalesAmount,

      sales.directSalesRevenue,

      sales.totalDirectSales,

      sales.directRevenue
    );

  // ========================================
  // 2. WHOLESALE SALES REVENUE
  //
  // Represents completed wholesale sales
  // attributed by the reporting backend
  // to the authenticated Sales Manager.
  //
  // Do not include outlet POS sales.
  //
  // Do not calculate wholesale revenue
  // from physical cash collections.
  // ========================================

  const wholesaleSales =
    firstAvailable(
      sales.wholesaleSales,

      sales.wholesaleSalesAmount,

      sales.wholesaleSalesRevenue,

      sales.totalWholesaleSales,

      sales.wholesaleRevenue
    );

  // ========================================
  // 3. TOTAL RECORDED SALES
  //
  // Use the authoritative total provided
  // by SalesReportService.
  //
  // Do not independently add revenue
  // and payments in the frontend.
  //
  // Existing DTO aliases preserved.
  // ========================================

  const totalSales =
    firstAvailable(
      sales.totalSales,

      sales.totalSalesAmount,

      sales.totalRevenue,

      sales.totalRecordedSales,

      sales.recordedSales
    );

  // ========================================
  // 4. CONFIRMED PHYSICAL CASH
  //
  // Authoritative payment source:
  //
  // public.sales_cash_collections
  //
  // Only confirmed physical cash should
  // contribute to this backend amount.
  //
  // Includes authorized direct-sales
  // and wholesale cash collections
  // attributed to this report.
  //
  // Later credit collections belong to
  // their actual cash collection date.
  //
  // Bank transfers and cheques must
  // never be added to physical cash.
  // ========================================

  const totalCash =
    firstAvailable(
      payments.totalCash,

      payments.confirmedCash,

      payments.confirmedPhysicalCash,

      payments.cashCollected,

      payments.totalCashCollected,

      sales.totalCash,

      sales.confirmedCash,

      sales.cashCollected,

      sales.totalCashCollected
    );

  // ========================================
  // 5. TOTAL OUTSTANDING INVOICE BALANCE
  //
  // Represents the current unpaid balance
  // of invoices created within the
  // selected reporting period.
  //
  // Pending and unconfirmed payments
  // must not reduce this amount.
  //
  // No frontend balance calculations.
  // ========================================

  const outstanding =
    firstAvailable(
      sales.outstandingBalance,

      sales.outstandingInvoiceBalance,

      sales.totalOutstandingBalance,

      sales.totalOutstandingInvoiceBalance,

      sales.outstandingAmount,

      payments.outstandingInvoiceBalance,

      payments.totalOutstandingInvoiceBalance
    );

  // ========================================
  // 6. OUTSTANDING CREDIT
  //
  // Outstanding CREDIT invoice balances.
  //
  // This amount may already form part of
  // the total outstanding invoice balance.
  //
  // Do not add these two cards together.
  //
  // Existing credit report fields
  // remain supported.
  // ========================================

  const outstandingCredit =
    firstAvailable(
      credit.outstandingBalance,

      credit.totalOutstandingBalance,

      credit.outstandingCredit,

      credit.outstandingCreditBalance,

      credit.totalOutstandingCredit,

      credit.outstandingCreditAmount,

      sales.outstandingCredit,

      sales.outstandingCreditBalance
    );

  // ========================================
  // 7. CONFIRMED BANK TRANSFERS
  //
  // Only confirmed direct-sales bank
  // transfer payments are included.
  //
  // Pending or rejected payment evidence
  // must not count as confirmed payment.
  //
  // Existing Admin approval workflow
  // remains unchanged.
  //
  // The original sales.bankTransfers
  // alias is retained for compatibility.
  //
  // It must represent confirmed transfers
  // in the backend DTO.
  // ========================================

  const bankTransfers =
    firstAvailable(
      payments.confirmedBankTransfers,

      payments.confirmedBankTransferAmount,

      payments.totalConfirmedBankTransfers,

      payments.confirmedBankTransfer,

      sales.confirmedBankTransfers,

      sales.confirmedBankTransferAmount,

      sales.bankTransfers
    );

  // ========================================
  // 8. CONFIRMED CHEQUES
  //
  // Only confirmed, bank-cleared cheque
  // payments are included.
  //
  // PENDING_REVIEW and APPROVED cheques
  // do not count as confirmed payments.
  //
  // The original sales.cheques alias is
  // retained for compatibility.
  //
  // It must represent confirmed cheques
  // in the backend DTO.
  // ========================================

  const cheques =
    firstAvailable(
      payments.confirmedCheques,

      payments.confirmedChequeAmount,

      payments.totalConfirmedCheques,

      payments.confirmedCheque,

      sales.confirmedCheques,

      sales.confirmedChequeAmount,

      sales.cheques
    );

  // ========================================
  // 9. TOTAL DIRECT INVOICES CREATED
  //
  // Includes all supported direct-sales
  // payment methods within the selected
  // reporting period.
  //
  // Does not count wholesale orders as
  // direct sales invoices.
  // ========================================

  const invoices =
    firstAvailable(
      sales.totalInvoices,

      sales.invoiceCount,

      sales.directInvoiceCount,

      sales.totalDirectInvoices,

      sales.invoicesCreated
    );

  // ========================================
  // 10. FULLY PAID INVOICES
  //
  // Invoice payment completion must be
  // determined by confirmed payment
  // records in the backend.
  // ========================================

  const paidInvoices =
    firstAvailable(
      sales.paidInvoices,

      sales.paidInvoiceCount,

      sales.fullyPaidInvoices,

      sales.fullyPaidInvoiceCount,

      sales.totalPaidInvoices
    );

  // ========================================
  // 11. PARTIALLY PAID INVOICES
  //
  // Supports both existing status naming
  // conventions:
  //
  // PARTIAL
  // PARTIALLY_PAID
  //
  // A partially paid invoice has some
  // confirmed payment and a positive
  // remaining balance.
  // ========================================

  const partialInvoices =
    firstAvailable(
      sales.partialInvoices,

      sales.partiallyPaidInvoices,

      sales.partialInvoiceCount,

      sales.partiallyPaidInvoiceCount,

      sales.totalPartiallyPaidInvoices
    );

  // ========================================
  // 12. PENDING INVOICES
  //
  // Invoices without confirmed payment.
  //
  // An uploaded bank slip or cheque
  // photograph does not make an invoice
  // fully or partially paid.
  // ========================================

  const pendingInvoices =
    firstAvailable(
      sales.pendingInvoices,

      sales.pendingInvoiceCount,

      sales.totalPendingInvoices
    );

  // ========================================
  // 13. DIRECT SALES PRODUCT UNITS
  //
  // Quantities come from saved invoice
  // items in the backend.
  //
  // Authoritative source:
  //
  // public.sales_bill_items
  //
  // No inventory is deducted here.
  //
  // Does not represent current lorry
  // stock quantities.
  // ========================================

  const unitsSold =
    firstAvailable(
      sales.unitsSold,

      sales.directUnitsSold,

      sales.totalUnitsSold,

      sales.directSalesUnits,

      sales.totalDirectUnitsSold
    );

  // ========================================
  // 14. AVERAGE DIRECT INVOICE VALUE
  //
  // Calculated by the backend using
  // recorded direct invoice revenue
  // and direct invoice count.
  //
  // Do not divide total direct and
  // wholesale revenue by direct invoices.
  //
  // No frontend financial recalculation.
  // ========================================

  const averageInvoice =
    firstAvailable(
      sales.averageInvoiceValue,

      sales.averageInvoiceAmount,

      sales.averageDirectInvoiceValue,

      sales.averageDirectInvoiceAmount,

      sales.averageBillValue
    );

  // ========================================
  // 15. DELIVERED WHOLESALE ORDERS
  //
  // Completed wholesale deliveries
  // attributed to the selected report
  // period and authorized vehicle scope.
  //
  // Pending or active orders should not
  // be counted as completed deliveries.
  // ========================================

  const deliveredOrders =
    firstAvailable(
      sales.deliveredOrders,

      sales.wholesaleDeliveredOrders,

      sales.deliveredWholesaleOrders,

      sales.deliveredOrderCount,

      sales.wholesaleDeliveredOrderCount
    );

  // ========================================
  // EXISTING SUMMARY CARDS
  //
  // All 15 original summary cards
  // remain available.
  //
  // Existing order, icons and financial
  // colour conventions are preserved.
  // ========================================

  const cards = [

    // ======================================
    // TOTAL SALES
    // ======================================

    {
      label: "Total Recorded Sales",

      value: money(totalSales),

      icon: TrendingUp,

      description:
        "Recorded direct sales and attributed " +
        "completed wholesale sales.",
    },

    // ======================================
    // DIRECT SALES REVENUE
    // ======================================

    {
      label: "Direct Sales Revenue",

      value: money(directSales),

      icon: ReceiptText,

      description:
        "Original saved direct-sales invoice amounts " +
        "within the selected reporting period.",
    },

    // ======================================
    // WHOLESALE SALES REVENUE
    // ======================================

    {
      label: "Wholesale Sales Revenue",

      value: money(wholesaleSales),

      icon: Truck,

      description:
        "Revenue from attributed completed " +
        "wholesale deliveries.",
    },

    // ======================================
    // PHYSICAL CASH COLLECTIONS
    // ======================================

    {
      label: "Confirmed Physical Cash",

      value: money(totalCash),

      icon: Wallet,

      color: "text-emerald-600",

      iconBackground: "bg-emerald-50",

      description:
        "Actual confirmed physical cash collections " +
        "during the selected period, including later " +
        "credit collections where applicable.",
    },

    // ======================================
    // CONFIRMED BANK TRANSFER PAYMENTS
    // ======================================

    {
      label: "Confirmed Bank Transfers",

      value: money(bankTransfers),

      icon: Landmark,

      color: "text-emerald-600",

      iconBackground: "bg-emerald-50",

      description:
        "Direct bank transfer payments confirmed " +
        "by Admin. Pending and rejected slips " +
        "are excluded.",
    },

    // ======================================
    // CONFIRMED CHEQUE PAYMENTS
    // ======================================

    {
      label: "Confirmed Cheques",

      value: money(cheques),

      icon: CheckCircle2,

      color: "text-emerald-600",

      iconBackground: "bg-emerald-50",

      description:
        "Direct cheque payments confirmed after " +
        "bank clearance. Uncleared cheques are excluded.",
    },

    // ======================================
    // TOTAL OUTSTANDING INVOICE BALANCE
    // ======================================

    {
      label: "Total Outstanding Invoice Balance",

      value: money(outstanding),

      icon: AlertCircle,

      color: "text-rose-600",

      iconBackground: "bg-rose-50",

      description:
        "Current unpaid balances of invoices " +
        "created within the selected reporting period.",
    },

    // ======================================
    // OUTSTANDING CREDIT BALANCE
    // ======================================

    {
      label: "Outstanding Credit",

      value: money(outstandingCredit),

      icon: CreditCard,

      color: "text-rose-600",

      iconBackground: "bg-rose-50",

      description:
        "Outstanding balances of CREDIT invoices " +
        "included in the selected credit report.",
    },

    // ======================================
    // INVOICES CREATED
    // ======================================

    {
      label: "Invoices Created",

      value: count(invoices),

      icon: ReceiptText,

      description:
        "All direct invoices created within " +
        "the selected dates.",
    },

    // ======================================
    // PAID INVOICES
    // ======================================

    {
      label: "Paid Invoices",

      value: count(paidInvoices),

      icon: CheckCircle2,

      color: "text-emerald-600",

      iconBackground: "bg-emerald-50",

      description:
        "Invoices with fully confirmed payment " +
        "and no remaining balance.",
    },

    // ======================================
    // PARTIALLY PAID INVOICES
    // ======================================

    {
      label: "Partially Paid Invoices",

      value: count(partialInvoices),

      icon: CreditCard,

      color: "text-amber-600",

      iconBackground: "bg-amber-50",

      description:
        "Invoices with some confirmed payment " +
        "and a remaining unpaid balance.",
    },

    // ======================================
    // PENDING INVOICES
    // ======================================

    {
      label: "Pending Invoices",

      value: count(pendingInvoices),

      icon: Clock3,

      color: "text-amber-600",

      iconBackground: "bg-amber-50",

      description:
        "Invoices without confirmed payment.",
    },

    // ======================================
    // DIRECT SALES PRODUCT QUANTITIES
    // ======================================

    {
      label: "Direct Sales Units",

      value: count(unitsSold),

      icon: Package,

      description:
        "Product quantities recorded in saved " +
        "direct-sales invoice items.",
    },

    // ======================================
    // AVERAGE DIRECT INVOICE VALUE
    // ======================================

    {
      label: "Average Direct Invoice",

      value: money(averageInvoice),

      icon: Calculator,

      description:
        "Average value of direct-sales invoices " +
        "calculated by the reporting backend.",
    },

    // ======================================
    // WHOLESALE DELIVERED ORDERS
    // ======================================

    {
      label: "Wholesale Delivered Orders",

      value: count(deliveredOrders),

      icon: Truck,

      description:
        "Completed wholesale deliveries " +
        "attributed to this report.",
    },
  ];

  // ========================================
  // VALIDATE REQUIRED SUMMARY RESPONSE
  //
  // If the main summary is missing,
  // do not display invented amounts.
  //
  // Existing unavailable summary
  // behaviour preserved.
  // ========================================

  if (
    !summary ||
    typeof summary !== "object" ||
    Array.isArray(summary)
  ) {
    return (

      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500"
      >

        <AlertCircle
          size={20}
          className="shrink-0 text-amber-500"
        />

        <div>

          <p className="font-semibold text-slate-700">

            Sales summary is unavailable.

          </p>

          <p className="mt-1">

            Refresh the sales report to retrieve
            the latest information from Spring Boot.

          </p>

        </div>

      </div>

    );
  }

  // ========================================
  // CHECK FOR MISSING REPORT VALUES
  //
  // An incomplete response must not be
  // mistaken for zero sales or zero
  // outstanding balances.
  //
  // Genuine zero values are not treated
  // as missing information.
  // ========================================

  const unavailableCards =
    cards.filter(
      (card) =>
        card.value === "Unavailable" ||
        card.value === "—"
    );

  const hasMissingValues =
    unavailableCards.length > 0;

  // ========================================
  // MAIN RENDER
  // ========================================

  return (

    <section
      aria-label="Sales and payment overview"
    >

      {/* ================================== */}
      {/* EXISTING SECTION HEADER */}
      {/* ================================== */}

      <div className="mb-4">

        <h3 className="text-lg font-bold text-[#17265B]">

          Sales and Payment Overview

        </h3>

        <p className="mt-1 text-sm text-slate-500">

          Financial performance for the selected
          dates and vehicles.

        </p>

      </div>

      {/* ================================== */}
      {/* FINANCIAL REPORT INFORMATION */}
      {/* ================================== */}

      <div className="mb-5 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">

        <ReceiptText
          size={20}
          className="mt-0.5 shrink-0 text-[#3654FF]"
          aria-hidden="true"
        />

        <div>

          <p className="text-sm font-bold text-[#17265B]">

            Sales Revenue and Payment Collections

          </p>

          <p className="mt-1 text-xs leading-relaxed text-blue-800">

            Recorded sales represent invoice revenue
            and attributed completed wholesale sales.
            Confirmed payments represent money actually
            received and verified. These are separate
            financial measures and must not be added
            together as additional sales revenue.

          </p>

        </div>

      </div>

      {/* ================================== */}
      {/* MISSING REPORT INFORMATION */}
      {/* ================================== */}

      {hasMissingValues && (

        <div
          role="status"
          className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >

          <AlertCircle
            size={20}
            className="mt-0.5 shrink-0"
          />

          <div>

            <p className="font-semibold">

              Some report information is unavailable.

            </p>

            <p className="mt-1 text-xs leading-relaxed">

              {unavailableCards.length} of {cards.length}
              {" "}
              summary values are missing or invalid.
              These values are not treated as zero.

              Refresh the report or verify the
              corresponding backend report fields.

            </p>

          </div>

        </div>

      )}

      {/* ================================== */}
      {/* EXISTING SUMMARY CARD GRID */}
      {/*
        Original responsive layout preserved:

        Mobile:
          1 column.

        Small screens:
          2 columns.

        Extra-large screens:
          3 columns.

        All 15 existing summary cards
        remain visible.
      */}
      {/* ================================== */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

        {cards.map((card) => (

          <SummaryCard

            key={card.label}

            {...card}

          />

        ))}

      </div>

      {/* ================================== */}
      {/* FINANCIAL INTERPRETATION NOTE */}
      {/* ================================== */}

      <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">

        <p className="text-xs font-bold text-slate-600">

          Report Interpretation

        </p>

        <p className="mt-2 text-xs leading-relaxed text-slate-500">

          Sales figures are based on recorded sales
          within the selected reporting period.

          Physical cash, confirmed bank transfers
          and confirmed cheque payments are reported
          separately from recorded sales.

          Outstanding credit may already be included
          in the total outstanding invoice balance
          and should not be added to it again.

          Payment statuses and unpaid balances reflect
          the backend report data at the time of
          retrieval.

          All monetary values are displayed in
          Sri Lankan Rupees (LKR).

        </p>

      </div>

    </section>

  );
}