import {
    Store,
    ShoppingBag,
    Truck,
    ReceiptText,
    Wallet,
  } from "lucide-react";
  
  import {
    formatPurchaseMoney,
    formatPurchaseQuantity,
  } from "../../../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // REUSABLE SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    title,
    value,
    icon: Icon,
    colour,
    description,
    loading,
  }) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
        <div className="flex items-start justify-between gap-3">
  
          <div className="min-w-0">
  
            <p className="text-sm font-medium text-slate-500">
              {title}
            </p>
  
            {loading ? (
              <div className="mt-3 h-8 w-28 animate-pulse rounded-lg bg-slate-200" />
            ) : (
              <p className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-900">
                {value}
              </p>
            )}
  
          </div>
  
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${colour}`}
          >
            <Icon size={22} />
          </div>
  
        </div>
  
        {description && (
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            {description}
          </p>
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // CUSTOMER PURCHASE SUMMARY
  // =====================================================
  
  export default function CustomerPurchaseSummary({
    dashboard,
    loading = false,
  }) {
    const cards = [
      {
        title: "Total Customer Shops",
  
        value: formatPurchaseQuantity(
          dashboard?.totalShops
        ),
  
        icon: Store,
  
        colour: "bg-slate-100 text-slate-700",
  
        description:
          "Customer shop records matching the selected filters.",
      },
  
      {
        title: "Online Wholesale Shops",
  
        value: formatPurchaseQuantity(
          dashboard?.wholesaleShops
        ),
  
        icon: ShoppingBag,
  
        colour: "bg-blue-100 text-blue-700",
  
        description:
          "Shops identified through registered wholesale purchases.",
      },
  
      {
        title: "Sales Manager Shops",
  
        value: formatPurchaseQuantity(
          dashboard?.salesManagerShops
        ),
  
        icon: Truck,
  
        colour: "bg-violet-100 text-violet-700",
  
        description:
          "Shops identified through direct sales invoices.",
      },
  
      {
        title: "Online Wholesale Orders",
  
        value: formatPurchaseQuantity(
          dashboard?.wholesalePurchaseCount
        ),
  
        icon: ReceiptText,
  
        colour: "bg-cyan-100 text-cyan-700",
  
        description:
          "Recorded online wholesale orders.",
      },
  
      {
        title: "Direct Sales Invoices",
  
        value: formatPurchaseQuantity(
          dashboard?.salesManagerPurchaseCount
        ),
  
        icon: ReceiptText,
  
        colour: "bg-orange-100 text-orange-700",
  
        description:
          "Original Sales Manager purchase invoices.",
      },
  
      {
        title: "Wholesale Order Value",
  
        value: formatPurchaseMoney(
          dashboard?.wholesaleTotalAmount
        ),
  
        icon: Wallet,
  
        colour: "bg-emerald-100 text-emerald-700",
  
        description:
          "Recorded order value, not necessarily delivered or collected.",
      },
  
      {
        title: "Direct Sales Invoice Value",
  
        value: formatPurchaseMoney(
          dashboard?.salesManagerTotalAmount
        ),
  
        icon: Wallet,
  
        colour: "bg-teal-100 text-teal-700",
  
        description:
          "Recorded invoice value, not necessarily fully paid.",
      },
    ];
  
    return (
      <section
        aria-label="Customer purchase summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
  
        {cards.map((card) => (
          <SummaryCard
            key={card.title}
            {...card}
            loading={loading}
          />
        ))}
  
      </section>
    );
  }