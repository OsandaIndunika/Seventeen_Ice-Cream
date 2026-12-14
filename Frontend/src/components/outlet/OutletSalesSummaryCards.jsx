
import {
    Wallet,
    ReceiptText,
    Package,
    IceCreamCone,
    Calculator,
    ShoppingBag,
    CalendarDays,
    ChartNoAxesCombined,
    AlertCircle,
    Loader2,
  } from "lucide-react";
  
  // =====================================================
  // NUMBER HELPERS
  //
  // Missing values must remain unknown.
  // Do not convert null values into zero.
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
  
  function formatDate(value) {
    if (!value) {
      return "—";
    }
  
    const raw = String(value);
  
    const match = raw.match(
      /^(\d{4})-(\d{2})-(\d{2})$/
    );
  
    if (!match) {
      return raw;
    }
  
    const [, year, month, day] = match;
  
    return `${day}/${month}/${year}`;
  }
  
  // =====================================================
  // NORMALIZE SUMMARY
  //
  // Supports the previously designed sales report DTO.
  // All sales values are obtained from recorded data.
  // =====================================================
  
  function normalizeSummary(summary) {
    if (
      !summary ||
      typeof summary !== "object" ||
      Array.isArray(summary)
    ) {
      return null;
    }
  
    const totalSalesRevenue = nullableNumber(
      summary.totalSalesRevenue ??
      summary.totalRevenue ??
      summary.totalSalesAmount
    );
  
    const totalBills = nullableNumber(
      summary.totalBills ??
      summary.billCount ??
      summary.totalSales
    );
  
    const totalPackagedQuantity = nullableNumber(
      summary.totalPackagedQuantity ??
      summary.packagedQuantitySold ??
      summary.packagedQuantity
    );
  
    const totalServingQuantity = nullableNumber(
      summary.totalServingQuantity ??
      summary.servingQuantitySold ??
      summary.servingQuantity
    );
  
    // Use the backend total when available.
  
    const recordedTotalQuantity = nullableNumber(
      summary.totalQuantity ??
      summary.totalProductsSold ??
      summary.totalQuantitySold
    );
  
    const totalQuantity =
      recordedTotalQuantity ??
      (
        totalPackagedQuantity !== null &&
        totalServingQuantity !== null
          ? totalPackagedQuantity +
            totalServingQuantity
          : null
      );
  
    // Average bill value is calculated only when
    // the required revenue and bill count exist.
  
    const recordedAverage = nullableNumber(
      summary.averageBillValue ??
      summary.averageSaleValue
    );
  
    const averageBillValue =
      recordedAverage ??
      (
        totalSalesRevenue !== null &&
        totalBills !== null &&
        totalBills > 0
          ? totalSalesRevenue / totalBills
          : null
      );
  
    return {
      totalSalesRevenue,
      totalBills,
      totalPackagedQuantity,
      totalServingQuantity,
      totalQuantity,
      averageBillValue,
    };
  }
  
  // =====================================================
  // REUSABLE SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    label,
    value,
    description,
    icon: Icon,
    iconClass,
    valueClass = "text-slate-900",
    loading = false,
  }) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
  
        <div className="flex items-start justify-between gap-3">
  
          <p className="text-sm font-medium leading-6 text-slate-500">
            {label}
          </p>
  
          <div
            className={`shrink-0 rounded-xl p-3 ${iconClass}`}
          >
            <Icon size={23} />
          </div>
        </div>
  
        {loading ? (
          <div
            role="status"
            className="mt-4 h-8 w-32 animate-pulse rounded-lg bg-slate-200"
          />
        ) : (
          <p
            className={`mt-3 break-words text-2xl font-bold tracking-tight ${valueClass}`}
          >
            {value}
          </p>
        )}
  
        <p className="mt-3 text-xs leading-5 text-slate-400">
          {description}
        </p>
      </div>
    );
  }
  
  // =====================================================
  // MAIN COMPONENT
  // =====================================================
  
  export default function OutletSalesSummaryCards({
    summary = null,
  
    outlet = null,
  
    fromDate = "",
  
    toDate = "",
  
    loading = false,
  
    refreshing = false,
  
    error = "",
  
    isStale = false,
  }) {
    const data = normalizeSummary(summary);
  
    const cards = [
      {
        label: "Total Sales Revenue",
  
        value: formatMoney(
          data?.totalSalesRevenue
        ),
  
        description:
          "Recorded sales revenue during the selected period.",
  
        icon: Wallet,
  
        iconClass:
          "bg-emerald-50 text-emerald-700",
  
        valueClass:
          "text-emerald-700",
      },
  
      {
        label: "Total Bills",
  
        value: formatQuantity(
          data?.totalBills
        ),
  
        description:
          "Total recorded sales bills.",
  
        icon: ReceiptText,
  
        iconClass:
          "bg-blue-50 text-blue-700",
  
        valueClass:
          "text-blue-700",
      },
  
      {
        label: "Packaged Products Sold",
  
        value: formatQuantity(
          data?.totalPackagedQuantity
        ),
  
        description:
          "Total packaged ice cream units sold.",
  
        icon: Package,
  
        iconClass:
          "bg-violet-50 text-violet-700",
  
        valueClass:
          "text-violet-700",
      },
  
      {
        label: "Serving Products Sold",
  
        value: formatQuantity(
          data?.totalServingQuantity
        ),
  
        description:
          "Total serving ice cream units sold.",
  
        icon: IceCreamCone,
  
        iconClass:
          "bg-orange-50 text-orange-700",
  
        valueClass:
          "text-orange-700",
      },
  
      {
        label: "Average Bill Value",
  
        value: formatMoney(
          data?.averageBillValue
        ),
  
        description:
          "Average recorded revenue per sales bill.",
  
        icon: Calculator,
  
        iconClass:
          "bg-teal-50 text-teal-700",
  
        valueClass:
          "text-teal-700",
      },
  
      {
        label: "Total Products Sold",
  
        value: formatQuantity(
          data?.totalQuantity
        ),
  
        description:
          "Combined packaged and serving quantities.",
  
        icon: ShoppingBag,
  
        iconClass:
          "bg-slate-100 text-slate-700",
  
        valueClass:
          "text-slate-900",
      },
    ];
  
    return (
      <section className="space-y-4">
  
        {/* HEADER */}
  
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
  
          <div className="flex items-start gap-3">
  
            <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
              <ChartNoAxesCombined size={24} />
            </div>
  
            <div>
              <h3 className="text-xl font-bold text-slate-900">
                Sales Overview
              </h3>
  
              <p className="mt-1 text-sm text-slate-500">
                {outlet?.outletName ||
                  "Outlet sales performance"}
              </p>
            </div>
          </div>
  
          <div className="flex flex-wrap items-center gap-3">
  
            {fromDate && toDate && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
  
                <CalendarDays size={15} />
  
                {formatDate(fromDate)}
  
                {" – "}
  
                {formatDate(toDate)}
              </div>
            )}
  
            {refreshing && (
              <div className="inline-flex items-center gap-2 text-xs text-blue-600">
  
                <Loader2
                  size={15}
                  className="animate-spin"
                />
  
                Refreshing...
              </div>
            )}
          </div>
        </div>
  
        {/* ERROR MESSAGE */}
  
        {error && !data && !loading && (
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
  
        {/* STALE DATA MESSAGE */}
  
        {isStale && data && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            <AlertCircle
              size={19}
              className="shrink-0"
            />
  
            Showing the last successfully loaded
            sales report. Refresh the report to
            obtain the latest figures.
          </div>
        )}
  
        {/* SUMMARY CARDS */}
  
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
  
          {cards.map((card) => (
            <SummaryCard
              key={card.label}
              {...card}
              loading={loading}
            />
          ))}
        </div>
  
        {/* DATA AVAILABILITY */}
  
        {!loading && !data && !error && (
          <p className="text-xs text-slate-500">
            No sales summary has been loaded.
            Missing values are displayed as a dash.
          </p>
        )}
  
        {data && !loading && (
          <p className="text-xs leading-5 text-slate-500">
            Sales figures are based on recorded
            transactions for the selected reporting
            period. Average bill value is calculated
            using available revenue and bill count
            information.
          </p>
        )}
      </section>
    );
  }
  