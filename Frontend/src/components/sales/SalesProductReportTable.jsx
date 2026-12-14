import {
  useMemo,
  useState,
} from "react";

import {
  Package,
  Search,
  Trophy,
  ArrowUpDown,
  TrendingUp,
  Calculator,
  AlertCircle,
  X,
  Boxes,
} from "lucide-react";

// ==========================================
// CONFIGURATION
// ==========================================

const DISPLAY_LOCALE = "en-LK";

const CURRENCY = "LKR";

const BEST_SELLING_LIMIT = 10;

const DEFAULT_SORT = "QUANTITY_DESC";

const inputClass =
  "w-full rounded-xl border border-slate-200 " +
  "bg-slate-50 px-4 py-3 text-sm outline-none " +
  "focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";

// ==========================================
// NUMBER VALIDATION
//
// Accept:
// - Valid numbers.
// - Numeric strings.
// - Genuine zero values.
//
// Reject:
// - Missing values.
// - Empty strings.
// - Boolean values.
// - Objects.
// - Negative values.
// - Non-finite numbers.
//
// Missing report values must not be
// silently converted into zero.
// ==========================================

function numeric(value) {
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

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    return null;
  }

  return amount;
}

// ==========================================
// VALIDATE PRODUCT QUANTITY
//
// Product quantities must be
// non-negative whole numbers.
// ==========================================

function validQuantity(value) {
  const amount =
    numeric(value);

  if (
    amount === null ||
    !Number.isSafeInteger(amount)
  ) {
    return null;
  }

  return amount;
}

// ==========================================
// SELECT AVAILABLE BACKEND FIELD
//
// Preserve genuine zero values.
//
// Do not replace an invalid supplied
// financial value with another value.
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
// TEXT NORMALIZATION
// ==========================================

function cleanText(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    return "";
  }

  return String(value).trim();
}

function normalizedText(value) {
  return cleanText(value)
    .toLowerCase();
}

// ==========================================
// MONEY FORMATTER
//
// All monetary values use LKR.
//
// Missing amounts remain unavailable.
// ==========================================

function money(value) {
  const amount =
    numeric(value);

  if (amount === null) {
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
  ).format(amount);
}

// ==========================================
// QUANTITY FORMATTER
// ==========================================

function quantity(value) {
  const amount =
    validQuantity(value);

  return amount === null

    ? "—"

    : amount.toLocaleString(
        DISPLAY_LOCALE,
        {
          maximumFractionDigits: 0,
        }
      );
}

// ==========================================
// PERCENTAGE FORMATTER
// ==========================================

function percentage(value) {
  const amount =
    numeric(value);

  if (amount === null) {
    return "—";
  }

  return (
    amount.toLocaleString(
      DISPLAY_LOCALE,
      {
        minimumFractionDigits: 1,

        maximumFractionDigits: 1,
      }
    ) + "%"
  );
}

// ==========================================
// CALCULATE DISPLAY PERCENTAGE
//
// Presentation-only calculation.
//
// Does not change any invoice records,
// quantities or financial values.
// ==========================================

function calculatePercentage(
  value,
  total
) {
  const amount =
    numeric(value);

  const denominator =
    numeric(total);

  if (
    amount === null ||
    denominator === null ||
    denominator <= 0
  ) {
    return null;
  }

  const result =
    amount / denominator * 100;

  return Number.isFinite(result)

    ? result

    : null;
}

// ==========================================
// SAFE QUANTITY SUM
//
// Only return a complete quantity total
// when all required values are valid.
//
// Prevent integer overflow.
// ==========================================

function sumQuantities(values) {
  if (!Array.isArray(values)) {
    return null;
  }

  let total = 0;

  for (const value of values) {
    const amount =
      validQuantity(value);

    if (amount === null) {
      return null;
    }

    total += amount;

    if (!Number.isSafeInteger(total)) {
      return null;
    }
  }

  return total;
}

// ==========================================
// SAFE MONETARY SUM
//
// Convert amounts into cents before
// adding them.
//
// Prevent floating-point accumulation
// errors when calculating display totals.
//
// Missing values do not become zero.
// ==========================================

function sumMoney(values) {
  if (!Array.isArray(values)) {
    return null;
  }

  let totalCents = 0;

  for (const value of values) {
    const amount =
      numeric(value);

    if (amount === null) {
      return null;
    }

    const cents =
      Math.round(amount * 100);

    if (
      !Number.isSafeInteger(cents) ||

      Math.abs(
        amount - cents / 100
      ) > 0.000001
    ) {
      return null;
    }

    totalCents += cents;

    if (
      !Number.isSafeInteger(totalCents)
    ) {
      return null;
    }
  }

  return totalCents / 100;
}

// ==========================================
// CALCULATE HISTORICAL AVERAGE PRICE
//
// Weighted average selling price:
//
// Original recorded revenue
// -------------------------
// Original quantity sold
//
// This uses historical saved invoice
// amounts, not the current wholesale
// price catalogue.
//
// Different historical selling prices
// are correctly represented through
// the weighted average.
// ==========================================

function averageSellingPrice(
  revenue,
  units
) {
  const amount =
    numeric(revenue);

  const count =
    validQuantity(units);

  if (
    amount === null ||
    count === null ||
    count <= 0
  ) {
    return null;
  }

  const result =
    amount / count;

  return Number.isFinite(result)

    ? result

    : null;
}

// ==========================================
// PRODUCT VARIANT IDENTIFICATION
//
// A product variant is identified by:
//
// - Product ID
// - Product size
// - Flavour
//
// Different flavours and sizes remain
// separate reporting rows.
//
// Batch-specific invoice quantities
// should already be aggregated by
// SalesReportRepository.
// ==========================================

function productVariantKey(product) {
  return JSON.stringify([
    normalizedText(product.productId),

    normalizedText(product.size),

    normalizedText(product.flavour),
  ]);
}

// ==========================================
// NORMALIZE PRODUCT REPORT ROWS
//
// Existing fields supported:
//
// productId
// productName
// size
// flavour
// quantitySold
// totalSales
//
// Alternative report DTO field names
// are supported for compatibility.
//
// No current product prices are loaded.
// ==========================================

function normalizeProducts(products) {
  const sourceAvailable =
    Array.isArray(products);

  const source =
    sourceAvailable

      ? products

      : [];

  const rows = [];

  const warnings = [];

  const seenVariants =
    new Map();

  let invalidRows = 0;

  // ========================================
  // NORMALIZE INDIVIDUAL PRODUCT ROWS
  // ========================================

  source.forEach((product, index) => {
    if (
      !product ||
      typeof product !== "object" ||
      Array.isArray(product)
    ) {
      invalidRows += 1;

      return;
    }

    const productId =
      cleanText(
        firstAvailable(
          product.productId,

          product.product_id
        )
      );

    const productName =
      cleanText(
        firstAvailable(
          product.productName,

          product.product_name,

          product.name
        )
      ) || productId;

    const size =
      cleanText(
        firstAvailable(
          product.size,

          product.productSize,

          product.product_size
        )
      );

    const flavour =
      cleanText(
        firstAvailable(
          product.flavour,

          product.flavor
        )
      );

    // A product ID is needed to identify
    // historical product variants safely.

    if (!productId) {
      invalidRows += 1;

      return;
    }

    // ======================================
    // ORIGINAL QUANTITY SOLD
    // ======================================

    const quantitySold =
      validQuantity(
        firstAvailable(
          product.quantitySold,

          product.unitsSold,

          product.totalQuantity,

          product.totalQuantitySold,

          product.totalUnitsSold,

          product.soldQuantity,

          product.quantity
        )
      );

    // ======================================
    // ORIGINAL SALES REVENUE
    //
    // These values must come from the
    // saved direct-sales invoice items.
    //
    // Never multiply the sold quantity
    // by the current wholesale price.
    // ======================================

    const totalSales =
      numeric(
        firstAvailable(
          product.totalSales,

          product.totalSalesAmount,

          product.revenue,

          product.salesAmount,

          product.salesRevenue,

          product.totalRevenue,

          product.totalAmount,

          product.totalLineAmount
        )
      );

    const normalized = {
      ...product,

      productId,

      productName,

      size,

      flavour,

      quantitySold,

      totalSales,

      averagePrice:
        averageSellingPrice(
          totalSales,

          quantitySold
        ),

      duplicate: false,

      inconsistent: false,
    };

    const variantKey =
      productVariantKey(
        normalized
      );

    normalized.variantKey =
      variantKey;

    normalized.key =
      `${variantKey}-${index}`;

    if (!seenVariants.has(variantKey)) {
      seenVariants.set(
        variantKey,
        []
      );
    }

    seenVariants
      .get(variantKey)
      .push(normalized);

    // A positive revenue with zero
    // recorded units is inconsistent
    // for this gross product report.

    if (
      quantitySold === 0 &&
      totalSales !== null &&
      totalSales > 0
    ) {
      normalized.inconsistent =
        true;

      warnings.push(
        `${productName} / ${flavour || "Unknown flavour"} ` +
        "has positive revenue but zero recorded units."
      );
    }

    rows.push(normalized);
  });

  // ========================================
  // DETECT DUPLICATE PRODUCT VARIANTS
  //
  // Do not silently sum duplicate rows.
  //
  // The backend is expected to provide
  // one aggregated row per product,
  // size and flavour.
  //
  // Keep duplicate records visible for
  // investigation, but exclude affected
  // totals and ranking calculations.
  // ========================================

  for (
    const matching of
    seenVariants.values()
  ) {
    if (matching.length > 1) {
      matching.forEach((row) => {
        row.duplicate = true;
      });

      const first =
        matching[0];

      warnings.push(
        `Multiple report rows were returned for ` +
        `${first.productName} / ` +
        `${first.flavour || "Unknown flavour"} / ` +
        `${first.size || "Unknown size"}.`
      );
    }
  }

  if (invalidRows > 0) {
    warnings.push(
      `${invalidRows} invalid product report row(s) ` +
      "were excluded because their product identity " +
      "or record structure was unavailable."
    );
  }

  return {
    rows,

    warnings,

    sourceAvailable,

    invalidRows,

    hasDuplicates:
      rows.some(
        (row) => row.duplicate
      ),

    hasInconsistentRows:
      rows.some(
        (row) => row.inconsistent
      ),
  };
}

// ==========================================
// SORT NUMERIC VALUES SAFELY
//
// Missing values always appear last.
//
// Avoid subtracting Infinity from
// Infinity when both values are missing.
// ==========================================

function compareNumeric(
  first,
  second,
  direction = "DESC"
) {
  const a =
    numeric(first);

  const b =
    numeric(second);

  if (
    a === null &&
    b === null
  ) {
    return 0;
  }

  if (a === null) {
    return 1;
  }

  if (b === null) {
    return -1;
  }

  return direction === "ASC"

    ? a - b

    : b - a;
}

// ==========================================
// PRODUCT NAME COMPARISON
// ==========================================

function compareProductNames(
  first,
  second
) {
  return (
    cleanText(
      first.productName ||
      first.productId
    ).localeCompare(
      cleanText(
        second.productName ||
        second.productId
      ),

      undefined,

      {
        sensitivity: "base",

        numeric: true,
      }
    ) ||

    cleanText(first.size)
      .localeCompare(
        cleanText(second.size),

        undefined,

        {
          sensitivity: "base",

          numeric: true,
        }
      ) ||

    cleanText(first.flavour)
      .localeCompare(
        cleanText(second.flavour),

        undefined,

        {
          sensitivity: "base",
        }
      ) ||

    first.productId.localeCompare(
      second.productId
    )
  );
}

// ==========================================
// SORT PRODUCT REPORT ROWS
//
// Existing sorting options preserved.
//
// Additional options:
// - Lowest revenue.
// - Highest average price.
// - Lowest average price.
// ==========================================

function sortProducts(
  rows,
  sortBy
) {
  return [...rows].sort(
    (first, second) => {
      let comparison = 0;

      switch (sortBy) {

        case "REVENUE_DESC":

          comparison =
            compareNumeric(
              first.totalSales,

              second.totalSales,

              "DESC"
            );

          break;

        case "REVENUE_ASC":

          comparison =
            compareNumeric(
              first.totalSales,

              second.totalSales,

              "ASC"
            );

          break;

        case "QUANTITY_ASC":

          comparison =
            compareNumeric(
              first.quantitySold,

              second.quantitySold,

              "ASC"
            );

          break;

        case "PRICE_DESC":

          comparison =
            compareNumeric(
              first.averagePrice,

              second.averagePrice,

              "DESC"
            );

          break;

        case "PRICE_ASC":

          comparison =
            compareNumeric(
              first.averagePrice,

              second.averagePrice,

              "ASC"
            );

          break;

        case "NAME_ASC":

          return compareProductNames(
            first,
            second
          );

        case "QUANTITY_DESC":

        default:

          comparison =
            compareNumeric(
              first.quantitySold,

              second.quantitySold,

              "DESC"
            );

          break;
      }

      return (
        comparison ||

        compareProductNames(
          first,

          second
        )
      );
    }
  );
}

// ==========================================
// CREATE UNIQUE FILTER OPTIONS
//
// Case-insensitive option matching.
//
// Example:
// Vanilla and vanilla are treated as
// the same flavour filter.
//
// Original display names are preserved.
// ==========================================

function uniqueTextOptions(values) {
  const options =
    new Map();

  for (const value of values) {
    const label =
      cleanText(value);

    if (!label) {
      continue;
    }

    const key =
      normalizedText(label);

    if (!options.has(key)) {
      options.set(
        key,

        {
          value: key,

          label,
        }
      );
    }
  }

  return Array.from(
    options.values()
  ).sort((first, second) =>
    first.label.localeCompare(
      second.label,

      undefined,

      {
        sensitivity: "base",

        numeric: true,
      }
    )
  );
}

// ==========================================
// CALCULATE PRODUCT REPORT TOTALS
//
// Only calculate complete totals when
// the supplied product records are
// available and consistent.
//
// Missing quantities and revenue
// are not replaced with zero.
//
// An actual empty backend array is a
// valid empty product report.
// ==========================================

function calculateTotals(
  rows,
  sourceComplete = true
) {
  if (
    !sourceComplete ||
    !Array.isArray(rows)
  ) {
    return {
      variants: null,

      quantity: null,

      revenue: null,

      averagePrice: null,
    };
  }

  const validRows =
    rows.every(
      (row) =>
        !row.duplicate &&
        !row.inconsistent
    );

  if (!validRows) {
    return {
      variants: null,

      quantity: null,

      revenue: null,

      averagePrice: null,
    };
  }

  const totalQuantity =
    sumQuantities(
      rows.map(
        (row) =>
          row.quantitySold
      )
    );

  const totalRevenue =
    sumMoney(
      rows.map(
        (row) =>
          row.totalSales
      )
    );

  return {
    variants:
      rows.length,

    quantity:
      totalQuantity,

    revenue:
      totalRevenue,

    averagePrice:
      averageSellingPrice(
        totalRevenue,

        totalQuantity
      ),
  };
}

// ==========================================
// REUSABLE PROGRESS BAR
//
// Used for:
//
// - Best-selling product comparison.
// - Quantity contribution.
// - Revenue contribution.
//
// Missing percentages remain unavailable.
// ==========================================

function ProgressBar({
  value,
  color = "bg-[#3654FF]",
  label,
}) {
  const amount =
    numeric(value);

  if (amount === null) {
    return (
      <p className="text-xs text-slate-400">

        Percentage unavailable

      </p>
    );
  }

  const bounded =
    Math.max(
      0,

      Math.min(
        100,

        amount
      )
    );

  return (
    <div
      role="progressbar"

      aria-label={
        label ||
        "Product sales contribution"
      }

      aria-valuemin={0}

      aria-valuemax={100}

      aria-valuenow={bounded}

      className="h-2 overflow-hidden rounded-full bg-slate-100"
    >

      <div
        className={
          "h-full rounded-full " +
          color
        }

        style={{
          width: `${bounded}%`,
        }}
      />

    </div>
  );
}

// ==========================================
// REPORT DATA WARNING
// ==========================================

function DataWarning({
  title,
  messages,
}) {
  if (
    !Array.isArray(messages) ||
    messages.length === 0
  ) {
    return null;
  }

  return (
    <div
      role="status"

      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
    >

      <AlertCircle
        size={20}

        className="mt-0.5 shrink-0"

        aria-hidden="true"
      />

      <div className="min-w-0">

        <p className="font-semibold">

          {title}

        </p>

        <ul className="mt-2 space-y-1 text-xs leading-relaxed">

          {messages.map(
            (message, index) => (

              <li key={`${index}-${message}`}>

                {message}

              </li>

            )
          )}

        </ul>

      </div>

    </div>
  );
}

// ==========================================
// REUSABLE METRIC CARD
// ==========================================

function MetricCard({
  label,
  value,
  icon: Icon,
  color = "text-[#3654FF]",
  background = "bg-blue-50",
  description,
}) {
  const unavailable =
    value === "Unavailable" ||
    value === "—";

  return (
    <div
      className={
        "min-w-0 rounded-xl p-4 " +

        (
          unavailable

            ? "bg-slate-50"

            : background
        )
      }
    >

      <div className="flex items-start justify-between gap-3">

        <p className="text-xs font-medium text-slate-500">

          {label}

        </p>

        {Icon && (

          <Icon
            size={19}

            className={
              "shrink-0 " +

              (
                unavailable

                  ? "text-slate-400"

                  : color
              )
            }

            aria-hidden="true"
          />

        )}

      </div>

      <p
        className={
          "mt-2 break-words text-xl font-bold tabular-nums " +

          (
            unavailable

              ? "text-slate-400"

              : color
          )
        }
      >

        {value}

      </p>

      {description && (

        <p className="mt-2 text-xs leading-relaxed text-slate-500">

          {description}

        </p>

      )}

    </div>
  );
}

// ==========================================
// BEST-SELLING PRODUCT CARD
//
// Existing card appearance preserved.
//
// Supports ranking by:
// - Quantity sold.
// - Historical sales revenue.
//
// Shows both quantity and revenue
// regardless of the selected rank metric.
// ==========================================

function BestSellingCard({
  product,
  rank,
  rankingMode,
  maximumValue,
  totalQuantity,
  totalRevenue,
}) {
  const rankedValue =
    rankingMode === "REVENUE"

      ? product.totalSales

      : product.quantitySold;

  const rankingPercentage =
    calculatePercentage(
      rankedValue,

      maximumValue
    );

  const quantityShare =
    calculatePercentage(
      product.quantitySold,

      totalQuantity
    );

  const revenueShare =
    calculatePercentage(
      product.totalSales,

      totalRevenue
    );

  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">

      {/* ================================== */}
      {/* PRODUCT HEADER */}
      {/* ================================== */}

      <div className="flex items-start gap-3">

        <div
          className={
            "flex h-10 w-10 shrink-0 items-center " +
            "justify-center rounded-xl font-bold " +

            (
              rank === 1

                ? "bg-amber-100 text-amber-700"

                : "bg-blue-50 text-[#3654FF]"
            )
          }
        >

          {rank === 1 ? (

            <Trophy
              size={19}

              aria-label="Highest-ranked product"
            />

          ) : (

            `#${rank}`

          )}

        </div>

        <div className="min-w-0 flex-1">

          <p className="break-words font-bold text-[#17265B]">

            {product.productName ||
              product.productId}

          </p>

          <p className="mt-1 text-xs text-slate-500">

            {product.flavour || "—"}

            {product.size
              ? ` · ${product.size}`
              : ""}

          </p>

          <p className="mt-1 text-[11px] text-slate-400">

            {product.productId}

          </p>

        </div>

      </div>

      {/* ================================== */}
      {/* RANKING METRIC */}
      {/* ================================== */}

      <div className="mt-4 flex items-center justify-between gap-3">

        <span className="text-xs text-slate-500">

          {rankingMode === "REVENUE"
            ? "Sales Revenue"
            : "Units Sold"}

        </span>

        <strong className="break-words text-right text-lg tabular-nums text-[#3654FF]">

          {rankingMode === "REVENUE"

            ? money(product.totalSales)

            : quantity(
                product.quantitySold
              )}

        </strong>

      </div>

      <div className="mt-3">

        <ProgressBar

          value={
            rankingPercentage
          }

          label={
            `${product.productName} relative to the leading ranked product`
          }

        />

      </div>

      <p className="mt-2 text-[11px] text-slate-400">

        Relative to the highest-ranked variant.

      </p>

      {/* ================================== */}
      {/* PRODUCT SALES METRICS */}
      {/* ================================== */}

      <div className="mt-4 space-y-3">

        <div className="flex justify-between gap-3 text-sm">

          <span className="text-slate-500">

            Units Sold

          </span>

          <strong className="tabular-nums">

            {quantity(
              product.quantitySold
            )}

          </strong>

        </div>

        <div className="flex justify-between gap-3 text-sm">

          <span className="text-slate-500">

            Sales Revenue

          </span>

          <strong className="break-words text-right tabular-nums text-emerald-700">

            {money(
              product.totalSales
            )}

          </strong>

        </div>

        <div className="flex justify-between gap-3 text-xs">

          <span className="text-slate-500">

            Average Selling Price

          </span>

          <strong className="text-right text-slate-700">

            {money(
              product.averagePrice
            )}

          </strong>

        </div>

      </div>

      {/* ================================== */}
      {/* CONTRIBUTION PERCENTAGES */}
      {/* ================================== */}

      <div className="mt-4 border-t border-slate-100 pt-3">

        <div className="flex justify-between gap-3 text-xs">

          <span className="text-slate-500">

            Share of Report Units

          </span>

          <strong className="text-[#3654FF]">

            {percentage(
              quantityShare
            )}

          </strong>

        </div>

        <div className="mt-2 flex justify-between gap-3 text-xs">

          <span className="text-slate-500">

            Share of Report Revenue

          </span>

          <strong className="text-emerald-700">

            {percentage(
              revenueShare
            )}

          </strong>

        </div>

      </div>

    </article>
  );
}

// ==========================================
// MAIN PRODUCT REPORT COMPONENT
//
// Existing props preserved:
//
// products
// bestSellingProducts
//
// These props are supplied by:
//
// SalesDailyReports.jsx
//
// Through:
//
// salesReportApi.getDashboard()
//
// GET /api/sales/reports/dashboard
//
// ==========================================
// IMPORTANT:
//
// No additional API requests.
//
// No current wholesale price lookup.
//
// No invoice creation.
//
// No stock deductions.
//
// No production batch modifications.
//
// No database updates.
// ==========================================

export default function SalesProductReportTable({
  products,
  bestSellingProducts,
}) {

  // ========================================
  // EXISTING FILTER STATES
  // ========================================

  const [search, setSearch] =
    useState("");

  const [
    flavourFilter,
    setFlavourFilter,
  ] = useState("ALL");

  const [
    sortBy,
    setSortBy,
  ] = useState(DEFAULT_SORT);

  // ========================================
  // NEW: PRODUCT AND SIZE FILTERS
  // ========================================

  const [
    productFilter,
    setProductFilter,
  ] = useState("ALL");

  const [
    sizeFilter,
    setSizeFilter,
  ] = useState("ALL");

  // ========================================
  // NEW: BEST-SELLING PRODUCT RANK MODE
  //
  // QUANTITY:
  // Highest quantity sold.
  //
  // REVENUE:
  // Highest recorded sales revenue.
  // ========================================

  const [
    rankingMode,
    setRankingMode,
  ] = useState("QUANTITY");

  // ========================================
  // NORMALIZE COMPLETE PRODUCT REPORT
  // ========================================

  const normalized =
    useMemo(

      () =>
        normalizeProducts(
          products
        ),

      [products]
    );

  const rows =
    normalized.rows;

  // ========================================
  // NORMALIZE EXISTING BACKEND
  // BEST-SELLING PRODUCT RECORDS
  //
  // Preserve compatibility with the
  // existing bestSellingProducts prop.
  // ========================================

  const normalizedBestSelling =
    useMemo(

      () =>
        normalizeProducts(
          bestSellingProducts
        ),

      [bestSellingProducts]
    );

  // ========================================
  // COMPLETE REPORT TOTALS
  //
  // These totals refer to the complete
  // supplied direct product report.
  //
  // Search and filter selections do not
  // change these original totals.
  // ========================================

  const completeTotals =
    useMemo(

      () =>
        calculateTotals(

          rows,

          normalized.sourceAvailable &&

          normalized.invalidRows === 0
        ),

      [
        rows,

        normalized.sourceAvailable,

        normalized.invalidRows,
      ]
    );

  // ========================================
  // PRODUCT RANKING
  //
  // Prefer the complete product report
  // when ranking products.
  //
  // A backend best-selling list may
  // already be limited to ten products,
  // so it must not be used to determine
  // the highest-revenue products when
  // the complete product report exists.
  //
  // Retain the existing backend ranking
  // list as a fallback when the main
  // product report is unavailable.
  // ========================================

  const rankingSource =
    normalized.sourceAvailable

      ? rows

      : normalizedBestSelling.rows;

  const rankingSourceComplete =
    normalized.sourceAvailable

      ? (
          normalized.invalidRows === 0 &&

          !normalized.hasDuplicates &&

          !normalized.hasInconsistentRows
        )

      : (
          normalizedBestSelling.sourceAvailable &&

          normalizedBestSelling.invalidRows === 0 &&

          !normalizedBestSelling.hasDuplicates &&

          !normalizedBestSelling.hasInconsistentRows
        );

  const bestSelling =
    useMemo(() => {

      // Revenue ranking requires the
      // complete product report.

      if (
        rankingMode === "REVENUE" &&
        !normalized.sourceAvailable
      ) {
        return [];
      }

      if (!rankingSourceComplete) {
        return [];
      }

      const metric =
        rankingMode === "REVENUE"

          ? "totalSales"

          : "quantitySold";

      // Do not claim an accurate top-ten
      // ranking when some ranking values
      // are unavailable.

      if (
        rankingSource.some(
          (row) =>
            row[metric] === null
        )
      ) {
        return [];
      }

      return [...rankingSource]

        .filter(
          (row) =>
            !row.duplicate &&

            !row.inconsistent &&

            row[metric] > 0
        )

        .sort((first, second) => {

          const mainComparison =
            compareNumeric(
              first[metric],

              second[metric],

              "DESC"
            );

          const secondaryComparison =
            rankingMode === "REVENUE"

              ? compareNumeric(
                  first.quantitySold,

                  second.quantitySold,

                  "DESC"
                )

              : compareNumeric(
                  first.totalSales,

                  second.totalSales,

                  "DESC"
                );

          return (
            mainComparison ||

            secondaryComparison ||

            compareProductNames(
              first,

              second
            )
          );
        })

        .slice(
          0,

          BEST_SELLING_LIMIT
        );

    }, [
      rankingMode,

      rankingSource,

      rankingSourceComplete,

      normalized.sourceAvailable,
    ]);

  const maximumRankingValue =
    bestSelling.length > 0

      ? (
          rankingMode === "REVENUE"

            ? bestSelling[0].totalSales

            : bestSelling[0].quantitySold
        )

      : null;

  // ========================================
  // PRODUCT FILTER OPTIONS
  //
  // One option per product ID.
  //
  // Different flavours remain separate
  // reporting rows.
  // ========================================

  const productOptions =
    useMemo(() => {

      const options =
        new Map();

      for (const row of rows) {
        if (
          !options.has(
            row.productId
          )
        ) {
          options.set(
            row.productId,

            {
              id:
                row.productId,

              name:
                row.productName ||
                row.productId,
            }
          );
        }
      }

      return Array.from(
        options.values()
      ).sort((first, second) =>

        first.name.localeCompare(
          second.name,

          undefined,

          {
            numeric: true,

            sensitivity: "base",
          }
        ) ||

        first.id.localeCompare(
          second.id
        )
      );

    }, [rows]);

  // ========================================
  // EXISTING FLAVOUR FILTER OPTIONS
  //
  // When a product is selected, show
  // only flavours recorded for that
  // product in this report.
  // ========================================

  const flavours =
    useMemo(() => {

      return uniqueTextOptions(

        rows

          .filter(
            (row) =>
              productFilter === "ALL" ||

              row.productId ===
                productFilter
          )

          .map(
            (row) =>
              row.flavour
          )
      );

    }, [
      rows,

      productFilter,
    ]);

  // ========================================
  // NEW: SIZE FILTER OPTIONS
  // ========================================

  const sizes =
    useMemo(() => {

      return uniqueTextOptions(

        rows

          .filter(
            (row) =>
              productFilter === "ALL" ||

              row.productId ===
                productFilter
          )

          .map(
            (row) =>
              row.size
          )
      );

    }, [
      rows,

      productFilter,
    ]);

  // ========================================
  // SEARCH AND FILTER PRODUCT REPORT
  //
  // Existing search fields:
  //
  // productId
  // productName
  // size
  // flavour
  //
  // New filters:
  //
  // product ID
  // size
  //
  // Search and filtering are local
  // display operations only.
  // ========================================

  const filtered =
    useMemo(() => {

      const query =
        normalizedText(search);

      const result =
        rows.filter((row) => {

          const text = [

            row.productId,

            row.productName,

            row.size,

            row.flavour,

          ]
            .join(" ")
            .toLowerCase();

          const matchesSearch =
            !query ||

            text.includes(query);

          const matchesProduct =
            productFilter === "ALL" ||

            row.productId ===
              productFilter;

          const matchesFlavour =
            flavourFilter === "ALL" ||

            normalizedText(row.flavour) ===
              flavourFilter;

          const matchesSize =
            sizeFilter === "ALL" ||

            normalizedText(row.size) ===
              sizeFilter;

          return (
            matchesSearch &&

            matchesProduct &&

            matchesFlavour &&

            matchesSize
          );
        });

      return sortProducts(
        result,

        sortBy
      );

    }, [
      rows,

      search,

      productFilter,

      flavourFilter,

      sizeFilter,

      sortBy,
    ]);

  // ========================================
  // FILTERED PRODUCT TOTALS
  //
  // These represent only the currently
  // displayed product records.
  //
  // They are not the total sales revenue
  // of the entire Sales Manager report.
  // ========================================

  const filteredTotals =
    useMemo(

      () =>
        calculateTotals(

          filtered,

          normalized.sourceAvailable &&

          normalized.invalidRows === 0
        ),

      [
        filtered,

        normalized.sourceAvailable,

        normalized.invalidRows,
      ]
    );

  // ========================================
  // CHECK ACTIVE FILTERS
  // ========================================

  const hasFilters =
    search.trim() !== "" ||

    productFilter !== "ALL" ||

    flavourFilter !== "ALL" ||

    sizeFilter !== "ALL" ||

    sortBy !== DEFAULT_SORT;

  // ========================================
  // CLEAR ALL PRODUCT FILTERS
  //
  // Does not reset report dates or
  // vehicle filters in SalesDailyReports.
  // ========================================

  function clearFilters() {
    setSearch("");

    setProductFilter("ALL");

    setFlavourFilter("ALL");

    setSizeFilter("ALL");

    setSortBy(DEFAULT_SORT);
  }

  // ========================================
  // CHANGE PRODUCT FILTER
  //
  // Reset dependent flavour and size
  // selections to prevent incompatible
  // combinations.
  // ========================================

  function changeProduct(value) {
    setProductFilter(value);

    setFlavourFilter("ALL");

    setSizeFilter("ALL");
  }

  // ========================================
  // FILTERED QUANTITY CONTRIBUTION
  //
  // Compare displayed quantities against
  // the complete supplied product report.
  // ========================================

  const filteredQuantityShare =
    calculatePercentage(
      filteredTotals.quantity,

      completeTotals.quantity
    );

  // ========================================
  // FILTERED REVENUE CONTRIBUTION
  //
  // The denominator is the complete
  // direct product report revenue.
  //
  // Wholesale revenue is excluded.
  // ========================================

  const filteredRevenueShare =
    calculatePercentage(
      filteredTotals.revenue,

      completeTotals.revenue
    );

  // ========================================
  // PRODUCT REPORT WARNINGS
  // ========================================

  const warnings = [
    ...normalized.warnings,
  ];

  if (!normalized.sourceAvailable) {
    warnings.push(
      "The complete product report was not returned by Spring Boot."
    );
  }

  if (
    rows.some(
      (row) =>
        row.quantitySold === null ||

        row.totalSales === null
    )
  ) {
    warnings.push(
      "Some product quantities or recorded revenue amounts " +
      "are missing or invalid. Missing amounts are not treated as zero."
    );
  }

  if (normalized.hasDuplicates) {
    warnings.push(
      "Duplicate product variants remain visible for investigation. " +
      "Affected totals and rankings are unavailable."
    );
  }

  if (normalized.hasInconsistentRows) {
    warnings.push(
      "Some product rows contain inconsistent quantities and revenue."
    );
  }

  // ========================================
  // CHECK WHETHER RANKING IS AVAILABLE
  // ========================================

  const rankingMetric =
    rankingMode === "REVENUE"

      ? "totalSales"

      : "quantitySold";

  const rankingAvailable =
    rankingSourceComplete &&

    (
      rankingMode !== "REVENUE" ||

      normalized.sourceAvailable
    ) &&

    rankingSource.every(
      (row) =>
        row[rankingMetric] !== null
    );

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section
      className="space-y-5"

      aria-label="Direct product sales report"
    >

      {/* ================================== */}
      {/* 1. BEST-SELLING PRODUCTS */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-start justify-between gap-3">

          <div>

            <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

              <Trophy
                size={21}

                className="text-amber-500"

                aria-hidden="true"
              />

              Best-Selling Products

            </h3>

            <p className="mt-2 text-sm leading-relaxed text-slate-500">

              Top {BEST_SELLING_LIMIT} direct-sales
              product variants ranked by{" "}

              {
                rankingMode === "REVENUE"

                  ? "recorded sales revenue."

                  : "quantity sold."
              }

            </p>

            <p className="mt-1 text-xs text-slate-400">

              Rankings are based on the report period
              and are independent of table filters.

            </p>

          </div>

          {/* ================================= */}
          {/* RANKING MODE SWITCH */}
          {/* ================================= */}

          <div className="flex rounded-lg bg-slate-100 p-1">

            {[
              ["QUANTITY", "By Quantity"],

              ["REVENUE", "By Revenue"],

            ].map(([value, label]) => (

              <button
                key={value}

                type="button"

                aria-pressed={
                  rankingMode === value
                }

                onClick={() =>
                  setRankingMode(value)
                }

                className={
                  "rounded-md px-3 py-2 text-xs font-bold " +

                  (
                    rankingMode === value

                      ? "bg-white text-[#3654FF] shadow-sm"

                      : "text-slate-500 hover:text-slate-700"
                  )
                }
              >

                {label}

              </button>

            ))}

          </div>

        </div>

        {/* ================================= */}
        {/* BACKEND RANKING FALLBACK NOTICE */}
        {/* ================================= */}

        {!normalized.sourceAvailable &&

          normalizedBestSelling.sourceAvailable &&

          rankingMode === "QUANTITY" && (

          <p className="mt-4 rounded-lg bg-blue-50 p-3 text-xs text-blue-800">

            Showing the backend-provided best-selling
            product list. Complete report contribution
            percentages are unavailable.

          </p>

        )}

        {/* ================================= */}
        {/* BEST-SELLING PRODUCT CARDS */}
        {/* ================================= */}

        {bestSelling.length > 0 ? (

          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

            {bestSelling.map(
              (product, index) => (

                <BestSellingCard

                  key={
                    product.key
                  }

                  product={
                    product
                  }

                  rank={
                    index + 1
                  }

                  rankingMode={
                    rankingMode
                  }

                  maximumValue={
                    maximumRankingValue
                  }

                  totalQuantity={
                    completeTotals.quantity
                  }

                  totalRevenue={
                    completeTotals.revenue
                  }

                />

              )
            )}

          </div>

        ) : (

          <div className="mt-5 flex flex-col items-center justify-center rounded-xl bg-slate-50 p-8 text-center">

            <Trophy
              size={34}

              className="mb-3 text-slate-300"

              aria-hidden="true"
            />

            <p className="text-sm font-medium text-slate-600">

              {rankingAvailable

                ? "No positive product sales were recorded for this ranking."

                : "Best-selling product rankings are unavailable."}

            </p>

            {!rankingAvailable && (

              <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">

                Complete and consistent product values
                are required to determine an accurate
                ranking.

              </p>

            )}

          </div>

        )}

      </article>

      {/* ================================== */}
      {/* 2. COMPLETE PRODUCT SALES SUMMARY */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <TrendingUp
            size={20}

            className="text-[#3654FF]"

            aria-hidden="true"
          />

          Product Sales Overview

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Complete direct product sales totals
          before applying table search and filters.

        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <MetricCard

            label="Total Product Variants"

            value={
              quantity(
                completeTotals.variants
              )
            }

            icon={Boxes}

            color="text-slate-700"

            background="bg-slate-50"

            description="Distinct product, size and flavour report rows."

          />

          <MetricCard

            label="Total Direct Units Sold"

            value={
              quantity(
                completeTotals.quantity
              )
            }

            icon={Package}

            description="Original quantities recorded in direct invoices."

          />

          <MetricCard

            label="Total Product Sales Revenue"

            value={
              money(
                completeTotals.revenue
              )
            }

            icon={TrendingUp}

            color="text-emerald-700"

            background="bg-emerald-50"

            description="Gross recorded direct product revenue."

          />

          <MetricCard

            label="Average Selling Price"

            value={
              money(
                completeTotals.averagePrice
              )
            }

            icon={Calculator}

            description="Weighted average across all reported units."

          />

        </div>

      </article>

      {/* ================================== */}
      {/* 3. PRODUCT REPORT TABLE */}
      {/* ================================== */}

      <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-start justify-between gap-3">

          <div>

            <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

              <Package
                size={20}

                className="text-[#3654FF]"

                aria-hidden="true"
              />

              Product Sales Report

            </h3>

            <p className="mt-2 text-sm leading-relaxed text-slate-500">

              Quantities and historical sales revenue
              are obtained from saved direct-sales
              invoice items.

            </p>

          </div>

          {hasFilters && (

            <button
              type="button"

              onClick={clearFilters}

              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >

              <X size={16} />

              Clear Filters

            </button>

          )}

        </div>

        {/* ================================= */}
        {/* REPORT DATA WARNINGS */}
        {/* ================================= */}

        {warnings.length > 0 && (

          <div className="mt-5">

            <DataWarning

              title="Product report information"

              messages={
                warnings
              }

            />

          </div>

        )}

        {/* ================================= */}
        {/* SEARCH FIELD */}
        {/* ================================= */}

        <div className="mt-5">

          <label
            htmlFor="sold-product-search"

            className="mb-2 block text-xs font-semibold text-slate-600"
          >

            Search Products

          </label>

          <div className="relative">

            <Search
              size={17}

              className="pointer-events-none absolute left-3 top-3.5 text-slate-400"

              aria-hidden="true"
            />

            <input
              id="sold-product-search"

              aria-label="Search sold products"

              value={
                search
              }

              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }

              placeholder="Search product name, ID, flavour or size..."

              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm outline-none focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100"
            />

            {search && (

              <button
                type="button"

                aria-label="Clear product search"

                onClick={() =>
                  setSearch("")
                }

                className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-700"
              >

                <X size={17} />

              </button>

            )}

          </div>

        </div>

        {/* ================================= */}
        {/* PRODUCT FILTERS */}
        {/* ================================= */}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

          {/* PRODUCT FILTER */}

          <div>

            <label
              htmlFor="report-product-filter"

              className="mb-2 block text-xs font-semibold text-slate-600"
            >

              Product

            </label>

            <select
              id="report-product-filter"

              aria-label="Filter by product"

              value={
                productFilter
              }

              onChange={(event) =>
                changeProduct(
                  event.target.value
                )
              }

              className={
                inputClass
              }
            >

              <option value="ALL">

                All Products

              </option>

              {/* Preserve a previously selected
                  product after report refresh. */}

              {productFilter !== "ALL" &&

                !productOptions.some(
                  (product) =>
                    product.id ===
                    productFilter
                ) && (

                <option value={productFilter}>

                  {productFilter} (not in current report)

                </option>

              )}

              {productOptions.map(
                (product) => (

                  <option
                    key={
                      product.id
                    }

                    value={
                      product.id
                    }
                  >

                    {product.name}

                    {product.name !== product.id
                      ? ` (${product.id})`
                      : ""}

                  </option>

                )
              )}

            </select>

          </div>

          {/* FLAVOUR FILTER */}

          <div>

            <label
              htmlFor="report-flavour-filter"

              className="mb-2 block text-xs font-semibold text-slate-600"
            >

              Flavour

            </label>

            <select
              id="report-flavour-filter"

              aria-label="Filter by flavour"

              value={
                flavourFilter
              }

              onChange={(event) =>
                setFlavourFilter(
                  event.target.value
                )
              }

              className={
                inputClass
              }
            >

              <option value="ALL">

                All Flavours

              </option>

              {flavourFilter !== "ALL" &&

                !flavours.some(
                  (flavour) =>
                    flavour.value ===
                    flavourFilter
                ) && (

                <option value={flavourFilter}>

                  {flavourFilter} (not in current report)

                </option>

              )}

              {flavours.map(
                (flavour) => (

                  <option
                    key={
                      flavour.value
                    }

                    value={
                      flavour.value
                    }
                  >

                    {flavour.label}

                  </option>

                )
              )}

            </select>

          </div>

          {/* SIZE FILTER */}

          <div>

            <label
              htmlFor="report-size-filter"

              className="mb-2 block text-xs font-semibold text-slate-600"
            >

              Product Size

            </label>

            <select
              id="report-size-filter"

              aria-label="Filter by product size"

              value={
                sizeFilter
              }

              onChange={(event) =>
                setSizeFilter(
                  event.target.value
                )
              }

              className={
                inputClass
              }
            >

              <option value="ALL">

                All Sizes

              </option>

              {sizeFilter !== "ALL" &&

                !sizes.some(
                  (size) =>
                    size.value ===
                    sizeFilter
                ) && (

                <option value={sizeFilter}>

                  {sizeFilter} (not in current report)

                </option>

              )}

              {sizes.map(
                (size) => (

                  <option
                    key={
                      size.value
                    }

                    value={
                      size.value
                    }
                  >

                    {size.label}

                  </option>

                )
              )}

            </select>

          </div>

          {/* SORTING */}

          <div>

            <label
              htmlFor="report-product-sort"

              className="mb-2 block text-xs font-semibold text-slate-600"
            >

              Sort Results

            </label>

            <div className="relative">

              <ArrowUpDown
                size={16}

                className="pointer-events-none absolute left-3 top-3.5 text-slate-400"

                aria-hidden="true"
              />

              <select
                id="report-product-sort"

                aria-label="Sort product report"

                value={
                  sortBy
                }

                onChange={(event) =>
                  setSortBy(
                    event.target.value
                  )
                }

                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm outline-none focus:border-[#3654FF]"
              >

                <option value="QUANTITY_DESC">

                  Most Units Sold

                </option>

                <option value="QUANTITY_ASC">

                  Fewest Units Sold

                </option>

                <option value="REVENUE_DESC">

                  Highest Revenue

                </option>

                <option value="REVENUE_ASC">

                  Lowest Revenue

                </option>

                <option value="PRICE_DESC">

                  Highest Average Price

                </option>

                <option value="PRICE_ASC">

                  Lowest Average Price

                </option>

                <option value="NAME_ASC">

                  Product Name

                </option>

              </select>

            </div>

          </div>

        </div>

        {/* ================================= */}
        {/* EXISTING FILTERED SUMMARY CARDS */}
        {/* ================================= */}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

          <MetricCard

            label="Displayed Product Variants"

            value={
              quantity(
                filteredTotals.variants
              )
            }

            icon={Boxes}

            color="text-slate-700"

            background="bg-slate-50"

          />

          <MetricCard

            label="Displayed Units Sold"

            value={
              quantity(
                filteredTotals.quantity
              )
            }

            icon={Package}

          />

          <MetricCard

            label="Displayed Sales Revenue"

            value={
              money(
                filteredTotals.revenue
              )
            }

            icon={TrendingUp}

            color="text-emerald-700"

            background="bg-emerald-50"

          />

          <MetricCard

            label="Displayed Average Price"

            value={
              money(
                filteredTotals.averagePrice
              )
            }

            icon={Calculator}

          />

        </div>

        {/* ================================= */}
        {/* FILTERED SALES CONTRIBUTION */}
        {/* ================================= */}

        <div className="mt-5 grid gap-4 md:grid-cols-2">

          <div className="rounded-xl border border-slate-200 p-4">

            <div className="flex items-center justify-between gap-3">

              <p className="text-sm font-semibold text-slate-600">

                Quantity Contribution

              </p>

              <strong className="text-[#3654FF]">

                {percentage(
                  filteredQuantityShare
                )}

              </strong>

            </div>

            <div className="mt-3">

              <ProgressBar

                value={
                  filteredQuantityShare
                }

                label="Filtered quantity contribution"

              />

            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">

              Displayed units as a percentage of all
              direct product units in the report.

            </p>

          </div>

          <div className="rounded-xl border border-slate-200 p-4">

            <div className="flex items-center justify-between gap-3">

              <p className="text-sm font-semibold text-slate-600">

                Revenue Contribution

              </p>

              <strong className="text-emerald-700">

                {percentage(
                  filteredRevenueShare
                )}

              </strong>

            </div>

            <div className="mt-3">

              <ProgressBar

                value={
                  filteredRevenueShare
                }

                color="bg-emerald-500"

                label="Filtered revenue contribution"

              />

            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">

              Displayed revenue as a percentage of
              the complete direct product report.

            </p>

          </div>

        </div>

        {/* ================================= */}
        {/* FILTERED RECORD COUNT */}
        {/* ================================= */}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">

          <p className="text-xs text-slate-500">

            {normalized.sourceAvailable

              ? (
                  `Showing ${filtered.length} of ` +
                  `${rows.length} product report records.`
                )

              : "Product report records are unavailable."}

          </p>

          {hasFilters && (

            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#3654FF]">

              Filters Applied

            </span>

          )}

        </div>

        {/* ================================= */}
        {/* PRODUCT SALES TABLE */}
        {/* ================================= */}

        <div className="mt-4 overflow-x-auto">

          <table className="w-full min-w-[1100px] text-left text-sm">

            <thead className="bg-slate-50 text-slate-600">

              <tr>

                <th
                  scope="col"

                  className="p-3"
                >

                  Product ID

                </th>

                <th
                  scope="col"

                  className="p-3"
                >

                  Product

                </th>

                <th
                  scope="col"

                  className="p-3"
                >

                  Size

                </th>

                <th
                  scope="col"

                  className="p-3"
                >

                  Flavour

                </th>

                <th
                  scope="col"

                  className="p-3 text-right"
                >

                  Units Sold

                </th>

                <th
                  scope="col"

                  className="p-3 text-right"
                >

                  Average Price

                </th>

                <th
                  scope="col"

                  className="p-3 text-right"
                >

                  Revenue

                </th>

                <th
                  scope="col"

                  className="p-3 text-right"
                >

                  Quantity Share

                </th>

                <th
                  scope="col"

                  className="p-3 text-right"
                >

                  Revenue Share

                </th>

              </tr>

            </thead>

            <tbody>

              {filtered.map((product) => {

                // ==========================
                // SHARE OF COMPLETE REPORT
                //
                // Do not use filtered totals
                // as the denominator.
                // ==========================

                const validRow =
                  !product.duplicate &&

                  !product.inconsistent;

                const quantityShare =
                  validRow

                    ? calculatePercentage(

                        product.quantitySold,

                        completeTotals.quantity
                      )

                    : null;

                const revenueShare =
                  validRow

                    ? calculatePercentage(

                        product.totalSales,

                        completeTotals.revenue
                      )

                    : null;

                return (

                  <tr
                    key={
                      product.key
                    }

                    className={
                      "border-b border-slate-100 " +

                      (
                        validRow

                          ? "hover:bg-slate-50"

                          : "bg-amber-50"
                      )
                    }
                  >

                    {/* PRODUCT ID */}

                    <td className="p-3 text-xs text-slate-500">

                      {product.productId || "—"}

                    </td>

                    {/* PRODUCT NAME */}

                    <td className="p-3">

                      <p className="font-semibold text-slate-700">

                        {product.productName ||
                          product.productId}

                      </p>

                      {product.duplicate && (

                        <p className="mt-1 text-xs text-amber-700">

                          Duplicate report variant

                        </p>

                      )}

                      {product.inconsistent && (

                        <p className="mt-1 text-xs text-amber-700">

                          Inconsistent report values

                        </p>

                      )}

                    </td>

                    {/* PRODUCT SIZE */}

                    <td className="p-3">

                      {product.size || "—"}

                    </td>

                    {/* PRODUCT FLAVOUR */}

                    <td className="p-3">

                      {product.flavour || "—"}

                    </td>

                    {/* ORIGINAL UNITS SOLD */}

                    <td className="p-3 text-right font-bold tabular-nums text-[#3654FF]">

                      {quantity(
                        product.quantitySold
                      )}

                    </td>

                    {/* WEIGHTED HISTORICAL PRICE */}

                    <td className="p-3 text-right tabular-nums">

                      {money(

                        validRow

                          ? product.averagePrice

                          : null

                      )}

                    </td>

                    {/* ORIGINAL SALES REVENUE */}

                    <td className="p-3 text-right font-semibold tabular-nums text-emerald-700">

                      {money(
                        product.totalSales
                      )}

                    </td>

                    {/* QUANTITY CONTRIBUTION */}

                    <td className="p-3 text-right">

                      <div className="ml-auto w-24">

                        <p className="mb-2 text-xs font-semibold tabular-nums text-slate-600">

                          {percentage(
                            quantityShare
                          )}

                        </p>

                        {quantityShare !== null && (

                          <ProgressBar

                            value={
                              quantityShare
                            }

                            label={`${product.productName} quantity share`}

                          />

                        )}

                      </div>

                    </td>

                    {/* REVENUE CONTRIBUTION */}

                    <td className="p-3 text-right">

                      <div className="ml-auto w-24">

                        <p className="mb-2 text-xs font-semibold tabular-nums text-emerald-700">

                          {percentage(
                            revenueShare
                          )}

                        </p>

                        {revenueShare !== null && (

                          <ProgressBar

                            value={
                              revenueShare
                            }

                            color="bg-emerald-500"

                            label={`${product.productName} revenue share`}

                          />

                        )}

                      </div>

                    </td>

                  </tr>

                );
              })}

              {/* ================================= */}
              {/* EMPTY PRODUCT REPORT */}
              {/* ================================= */}

              {filtered.length === 0 && (

                <tr>

                  <td
                    colSpan={9}

                    className="p-8 text-center"
                  >

                    <div className="flex flex-col items-center justify-center">

                      <Package
                        size={32}

                        className="mb-3 text-slate-300"

                        aria-hidden="true"
                      />

                      <p className="text-sm font-medium text-slate-500">

                        {!normalized.sourceAvailable

                          ? "Product sales information is unavailable."

                          : normalized.invalidRows > 0 && rows.length === 0

                            ? "No valid product report records could be displayed."

                            : rows.length === 0

                              ? "No direct product sales were recorded for this period."

                              : "No matching product sales records."}

                      </p>

                      {hasFilters && (

                        <button
                          type="button"

                          onClick={
                            clearFilters
                          }

                          className="mt-3 text-sm font-bold text-[#3654FF] hover:underline"
                        >

                          Clear Product Filters

                        </button>

                      )}

                    </div>

                  </td>

                </tr>

              )}

            </tbody>

            {/* ================================= */}
            {/* FILTERED REPORT TOTALS */}
            {/* ================================= */}

            {filtered.length > 0 && (

              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-[#17265B]">

                <tr>

                  <td
                    colSpan={4}

                    className="p-3"
                  >

                    Filtered Total

                  </td>

                  <td className="p-3 text-right tabular-nums">

                    {quantity(
                      filteredTotals.quantity
                    )}

                  </td>

                  <td className="p-3 text-right tabular-nums">

                    {money(
                      filteredTotals.averagePrice
                    )}

                  </td>

                  <td className="p-3 text-right tabular-nums text-emerald-700">

                    {money(
                      filteredTotals.revenue
                    )}

                  </td>

                  <td className="p-3 text-right">

                    {percentage(
                      filteredQuantityShare
                    )}

                  </td>

                  <td className="p-3 text-right text-emerald-700">

                    {percentage(
                      filteredRevenueShare
                    )}

                  </td>

                </tr>

              </tfoot>

            )}

          </table>

        </div>

        {/* ================================= */}
        {/* EXISTING REPORT NOTES */}
        {/* ================================= */}

        <div className="mt-5 rounded-xl bg-slate-50 p-4">

          <p className="text-xs font-bold text-slate-600">

            Product Report Interpretation

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-500">

            Product figures represent gross direct
            sales recorded in saved sales invoice
            items.

            Returns are not deducted and wholesale
            order items are not included in this
            product report.

            Average selling prices are calculated
            using original recorded sales revenue
            divided by original quantities sold,
            rather than current wholesale prices.

            Contribution percentages use the
            complete direct product report as
            their denominator.

            Missing or inconsistent information
            is not replaced with fabricated zero
            amounts.

          </p>

        </div>

      </article>

    </section>
  );
}