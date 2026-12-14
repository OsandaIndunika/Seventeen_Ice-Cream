
import {
    Trophy,
    Package,
    IceCreamCone,
    ChartNoAxesColumnIncreasing,
    ArrowDownWideNarrow,
    Loader2,
    AlertCircle,
    RefreshCw,
    ShoppingBag,
  } from "lucide-react";
  
  // =====================================================
  // NUMBER AND TEXT HELPERS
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
  
  function formatQuantity(value) {
    const number = nullableNumber(value);
  
    return number === null
      ? "—"
      : number.toLocaleString("en-LK", {
          maximumFractionDigits: 3,
        });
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
  
  function formatLabel(value) {
    return String(value ?? "")
      .replace(/_/g, " ")
      .trim();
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
      const text = value.trim();
  
      if (text.startsWith("[")) {
        try {
          return formatFlavours(
            JSON.parse(text)
          );
        } catch {
          return text;
        }
      }
  
      return text;
    }
  
    return "";
  }
  
  // =====================================================
  // PRODUCT NORMALIZATION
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
      (
        product.itemId != null
          ? `Product #${product.itemId}`
          : "Unnamed product"
      )
    );
  }
  
  function getProductDescription(product) {
    const type = getProductType(product);
  
    const details = [];
  
    if (type === "PACKAGED") {
      const size =
        product.productSize ??
        product.size;
  
      if (size) {
        details.push(size);
      }
    }
  
    if (type === "SERVING") {
      const cornType =
        product.cornType ??
        product.coneType;
  
      if (cornType) {
        details.push(
          formatLabel(cornType)
        );
      }
  
      if (product.scoopCount != null) {
        details.push(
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
      product.flavour ??
      product.selectedFlavours
    );
  
    if (flavours) {
      details.push(flavours);
    }
  
    return details.join(" • ");
  }
  
  function getQuantity(product) {
    return nullableNumber(
      product.totalQuantitySold ??
      product.quantitySold ??
      product.totalQuantity
    );
  }
  
  function getRevenue(product) {
    return nullableNumber(
      product.totalSalesRevenue ??
      product.salesRevenue ??
      product.totalRevenue
    );
  }
  
  // =====================================================
  // PRODUCT CATEGORY LABEL
  // =====================================================
  
  function ProductCategory({ type }) {
    if (type === "PACKAGED") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
  
          <Package size={13} />
  
          Packaged
        </span>
      );
    }
  
    if (type === "SERVING") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700">
  
          <IceCreamCone size={13} />
  
          Serving
        </span>
      );
    }
  
    return (
      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
        Unknown
      </span>
    );
  }
  
  // =====================================================
  // RANK INDICATOR
  // =====================================================
  
  function RankBadge({ rank }) {
    let classes =
      "bg-slate-100 text-slate-600";
  
    if (rank === 1) {
      classes =
        "bg-amber-100 text-amber-800";
    } else if (rank === 2) {
      classes =
        "bg-slate-200 text-slate-700";
    } else if (rank === 3) {
      classes =
        "bg-orange-100 text-orange-800";
    }
  
    return (
      <div
        className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold ${classes}`}
      >
        {rank ?? "—"}
      </div>
    );
  }
  
  // =====================================================
  // MAIN COMPONENT
  //
  // Products are supplied by useOutletSalesReport.
  //
  // Preserve the backend ranking order.
  // Do not re-rank a truncated product list.
  // =====================================================
  
  export default function OutletBestSellingProducts({
    products = [],
  
    selectedCategory = "ALL",
  
    sortBy = "QUANTITY",
  
    productLimit = 10,
  
    onCategoryChange,
  
    onSortByChange,
  
    onProductLimitChange,
  
    onRefresh,
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  }) {
    const records = Array.isArray(products)
      ? products
      : [];
  
    const busy = loading || refreshing;
  
    const categoryOptions = [
      {
        value: "ALL",
        label: "All Products",
      },
      {
        value: "PACKAGED",
        label: "Packaged Ice Cream",
      },
      {
        value: "SERVING",
        label: "Serving Ice Cream",
      },
    ];
  
    const rankLabel =
      sortBy === "REVENUE"
        ? "Sales Revenue"
        : "Quantity Sold";
  
    const limits = [
      ...new Set([
        5,
        10,
        20,
        50,
        100,
        Number(productLimit),
      ]),
    ]
      .filter(
        (value) =>
          Number.isInteger(value) &&
          value >= 1 &&
          value <= 100
      )
      .sort((a, b) => a - b);
  
    return (
      <section className="space-y-4">
  
        {/* HEADER */}
  
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
  
          <div className="flex items-start gap-3">
  
            <div className="rounded-xl bg-amber-50 p-3 text-amber-700">
              <Trophy size={25} />
            </div>
  
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Best-Selling Products
              </h3>
  
              <p className="mt-1 text-sm text-slate-500">
                Product rankings by quantity
                sold or sales revenue.
              </p>
            </div>
          </div>
  
          {typeof onRefresh === "function" && (
            <button
              type="button"
              disabled={busy}
              onClick={onRefresh}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />
  
              Refresh
            </button>
          )}
        </div>
  
        {/* CATEGORY AND RANKING FILTERS */}
  
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
  
          <div className="flex flex-wrap gap-2">
  
            {categoryOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={
                  selectedCategory === option.value
                }
                disabled={
                  busy ||
                  typeof onCategoryChange !==
                    "function"
                }
                onClick={() =>
                  onCategoryChange?.(
                    option.value
                  )
                }
                className={`rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  selectedCategory === option.value
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
  
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
  
            {/* SORT BY */}
  
            <div>
              <label
                htmlFor="outlet-product-sort"
                className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Rank Products By
              </label>
  
              <div className="relative">
  
                <ArrowDownWideNarrow
                  size={17}
                  className="pointer-events-none absolute left-3 top-3 text-slate-400"
                />
  
                <select
                  id="outlet-product-sort"
                  value={sortBy}
                  disabled={
                    busy ||
                    typeof onSortByChange !==
                      "function"
                  }
                  onChange={(event) =>
                    onSortByChange?.(
                      event.target.value
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 disabled:opacity-60"
                >
                  <option value="QUANTITY">
                    Quantity Sold
                  </option>
  
                  <option value="REVENUE">
                    Sales Revenue
                  </option>
                </select>
              </div>
            </div>
  
            {/* PRODUCT LIMIT */}
  
            <div>
              <label
                htmlFor="outlet-product-limit"
                className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500"
              >
                Number of Products
              </label>
  
              <select
                id="outlet-product-limit"
                value={productLimit}
                disabled={
                  busy ||
                  typeof onProductLimitChange !==
                    "function"
                }
                onChange={(event) =>
                  onProductLimitChange?.(
                    Number(event.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 disabled:opacity-60"
              >
                {limits.map((limit) => (
                  <option
                    key={limit}
                    value={limit}
                  >
                    Top {limit} Products
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
  
        {/* ERROR */}
  
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle
              size={19}
              className="shrink-0"
            />
  
            {error}
          </div>
        )}
  
        {/* PRODUCTS TABLE */}
  
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
  
            <div className="flex items-center gap-2">
  
              <ChartNoAxesColumnIncreasing
                size={19}
                className="text-blue-600"
              />
  
              <h4 className="font-semibold text-slate-800">
                Product Rankings
              </h4>
            </div>
  
            <span className="text-xs text-slate-500">
              Ranked by {rankLabel}
            </span>
          </div>
  
          {/* LOADING */}
  
          {loading ? (
            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3"
            >
              <Loader2
                size={30}
                className="animate-spin text-blue-600"
              />
  
              <p className="text-sm text-slate-500">
                Loading product rankings...
              </p>
            </div>
  
          /* EMPTY STATE */
  
          ) : records.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center p-6 text-center">
  
              <div className="mb-4 rounded-full bg-slate-100 p-4">
                <ShoppingBag
                  size={32}
                  className="text-slate-400"
                />
              </div>
  
              <h4 className="font-semibold text-slate-700">
                {error
                  ? "Product rankings unavailable"
                  : "No product sales found"}
              </h4>
  
              <p className="mt-2 text-sm text-slate-500">
                {error
                  ? "Refresh the report and try again."
                  : "No products were returned for the selected reporting period and category."}
              </p>
            </div>
  
          ) : (
  
            <div className="overflow-x-auto">
  
              <table className="w-full whitespace-nowrap text-left text-sm">
  
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
  
                  <tr>
  
                    <th className="px-4 py-4">
                      Rank
                    </th>
  
                    <th className="px-4 py-4">
                      Product
                    </th>
  
                    <th className="px-4 py-4">
                      Category
                    </th>
  
                    <th
                      className={`px-4 py-4 text-right ${
                        sortBy === "QUANTITY"
                          ? "text-blue-700"
                          : ""
                      }`}
                    >
                      Quantity Sold
                    </th>
  
                    <th
                      className={`px-4 py-4 text-right ${
                        sortBy === "REVENUE"
                          ? "text-blue-700"
                          : ""
                      }`}
                    >
                      Sales Revenue
                    </th>
  
                    <th className="px-4 py-4 text-right">
                      Bills
                    </th>
                  </tr>
                </thead>
  
                <tbody className="divide-y divide-slate-100">
  
                  {records.map((product, index) => {
                    const type =
                      getProductType(product);
  
                    const name =
                      getProductName(product);
  
                    const description =
                      getProductDescription(product);
  
                    const rank =
                      nullableNumber(product.rank) ??
                      index + 1;
  
                    return (
                      <tr
                        key={`${type}-${product.itemId ?? product.productId ?? name}-${index}`}
                        className="transition hover:bg-slate-50"
                      >
  
                        <td className="px-4 py-4">
                          <RankBadge rank={rank} />
                        </td>
  
                        <td className="min-w-56 whitespace-normal px-4 py-4">
  
                          <p className="font-semibold text-slate-800">
                            {name}
                          </p>
  
                          {description && (
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                              {description}
                            </p>
                          )}
                        </td>
  
                        <td className="px-4 py-4">
  
                          <ProductCategory
                            type={type}
                          />
                        </td>
  
                        <td
                          className={`px-4 py-4 text-right font-semibold ${
                            sortBy === "QUANTITY"
                              ? "text-blue-700"
                              : "text-slate-700"
                          }`}
                        >
                          {formatQuantity(
                            getQuantity(product)
                          )}
                        </td>
  
                        <td
                          className={`px-4 py-4 text-right font-semibold ${
                            sortBy === "REVENUE"
                              ? "text-blue-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatMoney(
                            getRevenue(product)
                          )}
                        </td>
  
                        <td className="px-4 py-4 text-right text-slate-600">
  
                          {formatQuantity(
                            product.billCount ??
                            product.totalBills
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
  
          {/* TABLE FOOTER */}
  
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
  
            <span>
              {loading
                ? "Loading..."
                : `${records.length} product${
                    records.length === 1
                      ? ""
                      : "s"
                  } displayed`}
            </span>
  
            <span>
              Based on recorded outlet sales
            </span>
          </div>
        </div>
      </section>
    );
  }
  