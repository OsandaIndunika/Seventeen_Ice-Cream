
import {
    useMemo,
    useState,
  } from "react";
  
  import {
    ChartBar,
    Package,
    IceCreamCone,
    Loader2,
    AlertCircle,
    Info,
  } from "lucide-react";
  
  // =====================================================
  // CHART CONFIGURATION
  // =====================================================
  
  const CHART_METRICS = Object.freeze({
    QUANTITY: "QUANTITY",
    REVENUE: "REVENUE",
  });
  
  const PRODUCT_COLORS = {
    PACKAGED: "#3b82f6",
  
    SERVING: "#f59e0b",
  
    UNKNOWN: "#94a3b8",
  };
  
  // =====================================================
  // NUMBER HELPERS
  // =====================================================
  
  function nullableNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      typeof value === "boolean" ||
      String(value).trim() === ""
    ) {
      return null;
    }
  
    const number = Number(value);
  
    return Number.isFinite(number)
      ? number
      : null;
  }
  
  function formatMoney(value) {
    const number = nullableNumber(value);
  
    if (number === null) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  function formatQuantity(value) {
    const number = nullableNumber(value);
  
    if (number === null) {
      return "—";
    }
  
    return number.toLocaleString("en-LK", {
      maximumFractionDigits: 3,
    });
  }
  
  // =====================================================
  // PRODUCT HELPERS
  // =====================================================
  
  function getProductType(product) {
    const type = String(
      product.itemType ??
      product.productType ??
      product.category ??
      ""
    ).toUpperCase();
  
    if (
      type === "PACKAGED" ||
      type === "PACKAGED_PRODUCT"
    ) {
      return "PACKAGED";
    }
  
    if (
      type === "SERVING" ||
      type === "SERVING_ICE_CREAM"
    ) {
      return "SERVING";
    }
  
    return "UNKNOWN";
  }
  
  function getProductName(product) {
    return (
      product.itemName ??
      product.productName ??
      product.servingOptionName ??
      product.servingName ??
      product.name ??
      "Unnamed product"
    );
  }
  
  function formatFlavours(value) {
    if (Array.isArray(value)) {
      return value
        .map((item) =>
          typeof item === "string"
            ? item
            : item?.flavour ??
              item?.flavourName ??
              item?.name ??
              ""
        )
        .filter(Boolean)
        .join(", ");
    }
  
    if (typeof value === "string") {
      if (value.trim().startsWith("[")) {
        try {
          return formatFlavours(
            JSON.parse(value)
          );
        } catch {
          return value;
        }
      }
  
      return value;
    }
  
    return "";
  }
  
  function getProductDescription(product) {
    const type = getProductType(product);
  
    const description = [];
  
    if (type === "PACKAGED") {
      const size =
        product.productSize ??
        product.size;
  
      if (size) {
        description.push(size);
      }
    }
  
    if (type === "SERVING") {
      const cornType =
        product.cornType ??
        product.coneType;
  
      if (cornType) {
        description.push(
          String(cornType).replace(/_/g, " ")
        );
      }
  
      if (product.scoopCount != null) {
        description.push(
          `${product.scoopCount} scoop${
            Number(product.scoopCount) === 1
              ? ""
              : "s"
          }`
        );
      }
    }
  
    const flavours = formatFlavours(
      product.flavours ??
      product.flavour
    );
  
    if (flavours) {
      description.push(flavours);
    }
  
    return description.join(" • ");
  }
  
  // =====================================================
  // CHART HELPERS
  // =====================================================
  
  function getMetricValue(product, metric) {
    if (metric === CHART_METRICS.REVENUE) {
      return nullableNumber(
        product.totalSalesRevenue ??
        product.salesRevenue ??
        product.totalRevenue
      );
    }
  
    return nullableNumber(
      product.totalQuantitySold ??
      product.quantitySold ??
      product.totalQuantity
    );
  }
  
  function formatMetric(value, metric) {
    if (metric === CHART_METRICS.REVENUE) {
      return formatMoney(value);
    }
  
    return value === null
      ? "—"
      : `${formatQuantity(value)} units`;
  }
  
  function normalizeMetric(value) {
    return value === CHART_METRICS.REVENUE
      ? CHART_METRICS.REVENUE
      : CHART_METRICS.QUANTITY;
  }
  
  // =====================================================
  // REUSABLE CHART LEGEND
  // =====================================================
  
  function LegendItem({
    label,
    color,
    icon: Icon,
  }) {
    return (
      <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
  
        <span
          className="h-3 w-3 rounded-sm"
          style={{
            backgroundColor: color,
          }}
        />
  
        {Icon && <Icon size={14} />}
  
        {label}
      </div>
    );
  }
  
  // =====================================================
  // REUSABLE PRODUCT CHART ROW
  // =====================================================
  
  function ProductChartRow({
    product,
    metric,
    maxValue,
  }) {
    const percentage =
      maxValue > 0
        ? Math.max(
            0,
            Math.min(
              100,
              product.value / maxValue * 100
            )
          )
        : 0;
  
    const color =
      PRODUCT_COLORS[product.type] ??
      PRODUCT_COLORS.UNKNOWN;
  
    return (
      <div className="space-y-2">
  
        <div className="flex items-start justify-between gap-4">
  
          <div className="min-w-0">
  
            <p className="break-words text-sm font-semibold text-slate-800">
              {product.name}
            </p>
  
            {product.description && (
              <p className="mt-1 text-xs leading-5 text-slate-500">
                {product.description}
              </p>
            )}
          </div>
  
          <p className="shrink-0 text-sm font-bold tabular-nums text-slate-700">
  
            {formatMetric(
              product.value,
              metric
            )}
          </p>
        </div>
  
        {/* NATIVE SVG BAR */}
  
        <svg
          viewBox="0 0 100 10"
          preserveAspectRatio="none"
          className="h-6 w-full overflow-hidden rounded-md"
          role="img"
          aria-label={`${product.name}: ${formatMetric(
            product.value,
            metric
          )}`}
        >
          <title>
            {product.name}:{" "}
            {formatMetric(
              product.value,
              metric
            )}
          </title>
  
          <rect
            x="0"
            y="0"
            width="100"
            height="10"
            fill="#f1f5f9"
          />
  
          <rect
            x="0"
            y="0"
            width={percentage}
            height="10"
            fill={color}
            className="transition-all duration-300"
          />
        </svg>
      </div>
    );
  }
  
  // =====================================================
  // MAIN COMPONENT
  //
  // Supports controlled and uncontrolled metric state.
  //
  // Recommended:
  // metric={appliedFilters.sortBy}
  // onMetricChange={changeSortBy}
  //
  // The backend should return the correct ranking
  // whenever the ranking metric is changed.
  // =====================================================
  
  export default function OutletProductSalesChart({
    products = [],
  
    metric,
  
    onMetricChange,
  
    maxProducts = 10,
  
    selectedCategory = "ALL",
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  }) {
    const [
      localMetric,
      setLocalMetric,
    ] = useState(
      CHART_METRICS.QUANTITY
    );
  
    const controlled =
      metric !== undefined &&
      metric !== null;
  
    const activeMetric = normalizeMetric(
      controlled
        ? metric
        : localMetric
    );
  
    const chartLimit =
      Number.isInteger(Number(maxProducts)) &&
      Number(maxProducts) > 0
        ? Math.min(
            Number(maxProducts),
            100
          )
        : 10;
  
    // ===================================================
    // PREPARE CHART DATA
    // ===================================================
  
    const chartData = useMemo(() => {
      const records =
        Array.isArray(products)
          ? products
          : [];
  
      const normalized = records.map(
        (product, index) => ({
          key:
            `${getProductType(product)}-${product.itemId ?? index}-${index}`,
  
          name:
            getProductName(product),
  
          description:
            getProductDescription(product),
  
          type:
            getProductType(product),
  
          value:
            getMetricValue(
              product,
              activeMetric
            ),
        })
      );
  
      // Missing or negative values cannot be
      // represented by this positive bar chart.
  
      const valid = normalized.filter(
        (item) =>
          item.value !== null &&
          item.value >= 0
      );
  
      // Preserve backend ranking order when the
      // metric is controlled by the report hook.
  
      // In uncontrolled mode, compare only the
      // currently supplied product records.
  
      const ordered = controlled
        ? valid
        : [...valid].sort(
            (a, b) => b.value - a.value
          );
  
      const visible = ordered.slice(
        0,
        chartLimit
      );
  
      const maxValue = Math.max(
        0,
        ...visible.map(
          (item) => item.value
        )
      );
  
      return {
        records: visible,
  
        maxValue,
  
        unavailableCount:
          normalized.length - valid.length,
  
        suppliedCount:
          normalized.length,
      };
    }, [
      products,
      activeMetric,
      chartLimit,
      controlled,
    ]);
  
    // ===================================================
    // CHANGE CHART METRIC
    // ===================================================
  
    function changeMetric(value) {
      const next = normalizeMetric(value);
  
      if (!controlled) {
        setLocalMetric(next);
      }
  
      onMetricChange?.(next);
    }
  
    const busy = loading || refreshing;
  
    const categoryLabel =
      selectedCategory === "PACKAGED"
        ? "Packaged Ice Cream"
        : selectedCategory === "SERVING"
          ? "Serving Ice Cream"
          : "All Products";
  
    const metricLabel =
      activeMetric === CHART_METRICS.REVENUE
        ? "Sales Revenue"
        : "Quantity Sold";
  
    const canChangeMetric =
      !controlled ||
      typeof onMetricChange === "function";
  
    // ===================================================
    // USER INTERFACE
    // ===================================================
  
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* HEADER */}
  
        <div className="border-b border-slate-200 p-5">
  
          <div className="flex items-start gap-3">
  
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
              <ChartBar size={24} />
            </div>
  
            <div className="flex-1">
  
              <h3 className="text-lg font-bold text-slate-900">
                Product Sales Comparison
              </h3>
  
              <p className="mt-1 text-sm text-slate-500">
                {categoryLabel} — {metricLabel}
              </p>
            </div>
  
            {refreshing && (
              <Loader2
                size={20}
                className="animate-spin text-blue-600"
              />
            )}
          </div>
  
          {/* METRIC SELECTION */}
  
          <div className="mt-5 flex flex-wrap gap-2">
  
            <button
              type="button"
              aria-pressed={
                activeMetric ===
                CHART_METRICS.QUANTITY
              }
              disabled={
                busy || !canChangeMetric
              }
              onClick={() =>
                changeMetric(
                  CHART_METRICS.QUANTITY
                )
              }
              className={`rounded-xl px-4 py-2 text-sm font-medium transition disabled:opacity-60 ${
                activeMetric ===
                CHART_METRICS.QUANTITY
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Quantity Sold
            </button>
  
            <button
              type="button"
              aria-pressed={
                activeMetric ===
                CHART_METRICS.REVENUE
              }
              disabled={
                busy || !canChangeMetric
              }
              onClick={() =>
                changeMetric(
                  CHART_METRICS.REVENUE
                )
              }
              className={`rounded-xl px-4 py-2 text-sm font-medium transition disabled:opacity-60 ${
                activeMetric ===
                CHART_METRICS.REVENUE
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Sales Revenue
            </button>
          </div>
        </div>
  
        {/* CHART CONTENT */}
  
        <div className="p-5">
  
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle
                size={18}
                className="shrink-0"
              />
  
              {error}
            </div>
          )}
  
          {loading ? (
  
            <div
              role="status"
              className="flex min-h-64 flex-col items-center justify-center gap-3"
            >
              <Loader2
                size={32}
                className="animate-spin text-blue-600"
              />
  
              <p className="text-sm text-slate-500">
                Loading product sales chart...
              </p>
            </div>
  
          ) : chartData.records.length === 0 ? (
  
            <div className="flex min-h-64 flex-col items-center justify-center p-5 text-center">
  
              <ChartBar
                size={40}
                className="text-slate-300"
              />
  
              <h4 className="mt-4 font-semibold text-slate-700">
                No chart data available
              </h4>
  
              <p className="mt-2 text-sm text-slate-500">
                No valid product sales values
                were returned for this selection.
              </p>
            </div>
  
          ) : (
  
            <div className="space-y-6">
  
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
  
                <span>
                  {chartData.records.length} products
                  displayed
                </span>
  
                <span>
                  Highest value:{" "}
  
                  {formatMetric(
                    chartData.maxValue,
                    activeMetric
                  )}
                </span>
              </div>
  
              {chartData.records.map((product) => (
                <ProductChartRow
                  key={product.key}
                  product={product}
                  metric={activeMetric}
                  maxValue={
                    chartData.maxValue
                  }
                />
              ))}
  
              {/* LEGEND */}
  
              <div className="flex flex-wrap justify-center gap-5 border-t border-slate-100 pt-4">
  
                <LegendItem
                  label="Packaged"
                  color={
                    PRODUCT_COLORS.PACKAGED
                  }
                  icon={Package}
                />
  
                <LegendItem
                  label="Serving"
                  color={
                    PRODUCT_COLORS.SERVING
                  }
                  icon={IceCreamCone}
                />
  
                {chartData.records.some(
                  (item) =>
                    item.type === "UNKNOWN"
                ) && (
                  <LegendItem
                    label="Unknown category"
                    color={
                      PRODUCT_COLORS.UNKNOWN
                    }
                  />
                )}
              </div>
  
              {chartData.maxValue === 0 && (
                <p className="text-center text-xs text-slate-500">
                  All displayed product values
                  are zero.
                </p>
              )}
            </div>
          )}
  
          {/* MISSING DATA WARNING */}
  
          {!loading &&
            chartData.unavailableCount > 0 && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
  
                <AlertCircle
                  size={17}
                  className="shrink-0"
                />
  
                {chartData.unavailableCount} product
                record(s) were excluded from the
                chart because the selected metric
                was missing, invalid or negative.
              </div>
            )}
  
          {/* INFORMATION */}
  
          <div className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
  
            <Info
              size={16}
              className="mt-0.5 shrink-0"
            />
  
            <p>
              {controlled
                ? "The chart displays the ranked product records supplied by the sales reporting service."
                : "The chart compares only the supplied product records, which may represent a limited ranking list."}
  
              {" "}
  
              All bars are scaled relative to the
              highest displayed value.
            </p>
          </div>
        </div>
      </section>
    );
  }
  