import {
    ArrowLeft,
    Store,
    Phone,
    MapPin,
    ReceiptText,
    Wallet,
    CalendarDays,
    Eye,
    Loader2,
    AlertCircle,
    RefreshCw,
  } from "lucide-react";
  
  import {
    formatPurchaseMoney,
    formatPurchaseQuantity,
    formatPurchaseDateTime,
    purchaseValue,
    purchaseSourceLabel,
    purchaseSourceClass,
    purchaseStatusClass,
    purchaseStatusLabel,
  } from "../../../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // TABLE STYLES
  // =====================================================
  
  const headingClass =
    "whitespace-nowrap px-4 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  
  const cellClass =
    "px-4 py-4 align-top text-sm text-slate-700";
  
  // =====================================================
  // REUSABLE STATUS BADGE
  // =====================================================
  
  function StatusBadge({ value }) {
    return (
      <span
        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${purchaseStatusClass(
          value
        )}`}
      >
        {purchaseStatusLabel(value)}
      </span>
    );
  }
  
  // =====================================================
  // HISTORY SUMMARY CARD
  // =====================================================
  
  function HistoryStat({
    label,
    value,
    icon: Icon,
  }) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
  
        <div className="flex items-center gap-2 text-sm text-slate-500">
  
          <Icon
            size={17}
            className="text-[#3654FF]"
          />
  
          {label}
  
        </div>
  
        <p className="mt-2 break-words text-lg font-bold text-slate-900">
          {value}
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // CUSTOMER PURCHASE HISTORY
  // =====================================================
  
  export default function CustomerPurchaseHistory({
    selectedShop,
    history,
    loading = false,
    error = "",
    onBack,
    onViewPurchase,
    onRetry,
  }) {
    const shop = history?.shop || selectedShop;
  
    const purchases = history?.purchases ?? [];
  
    const isWholesale =
      shop?.sourceType === "WHOLESALE";
  
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* ============================================= */}
        {/* NAVIGATION */}
        {/* ============================================= */}
  
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
  
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
  
            <ArrowLeft size={17} />
  
            Back to Customer Shops
  
          </button>
  
          <span
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${purchaseSourceClass(
              shop?.sourceType
            )}`}
          >
            {purchaseSourceLabel(
              shop?.sourceType
            )}
          </span>
  
        </div>
  
        {/* ============================================= */}
        {/* CUSTOMER SHOP INFORMATION */}
        {/* ============================================= */}
  
        <div className="p-5 sm:p-6">
  
          <div className="flex flex-wrap items-start gap-4">
  
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#3654FF]">
  
              <Store size={28} />
  
            </div>
  
            <div className="min-w-0 flex-1">
  
              <h2 className="break-words text-xl font-bold text-slate-900">
  
                {purchaseValue(
                  shop?.shopName,
                  "Shop name not recorded"
                )}
  
              </h2>
  
              <p className="mt-1 text-sm text-slate-500">
                Complete recorded purchase history
              </p>
  
              {shop?.customerId != null && (
                <p className="mt-2 text-xs text-slate-500">
                  Customer ID: {shop.customerId}
                </p>
              )}
  
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
  
                <div className="flex items-center gap-2 text-sm text-slate-600">
  
                  <Phone
                    size={15}
                    className="text-slate-400"
                  />
  
                  {purchaseValue(shop?.phone)}
  
                </div>
  
                <div className="flex items-start gap-2 text-sm text-slate-600">
  
                  <MapPin
                    size={16}
                    className="mt-0.5 shrink-0 text-slate-400"
                  />
  
                  {purchaseValue(shop?.address)}
  
                </div>
  
              </div>
  
            </div>
  
          </div>
  
          {/* =========================================== */}
          {/* LOADING */}
          {/* =========================================== */}
  
          {loading ? (
            <div
              role="status"
              className="flex min-h-52 flex-col items-center justify-center gap-3"
            >
  
              <Loader2
                size={30}
                className="animate-spin text-[#3654FF]"
              />
  
              <p className="text-sm text-slate-500">
                Loading customer purchase history...
              </p>
  
            </div>
          ) : error ? (
  
            /* ========================================= */
            /* ERROR */
            /* ========================================= */
  
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4"
            >
  
              <div className="flex gap-3">
  
                <AlertCircle
                  size={20}
                  className="shrink-0 text-red-600"
                />
  
                <div>
  
                  <p className="font-semibold text-red-800">
                    Unable to load purchase history
                  </p>
  
                  <p className="mt-1 text-sm text-red-700">
                    {error}
                  </p>
  
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-200"
                  >
  
                    <RefreshCw size={15} />
  
                    Try Again
  
                  </button>
  
                </div>
  
              </div>
  
            </div>
          ) : history ? (
  
            <>
  
              {/* ======================================= */}
              {/* SHOP PURCHASE STATISTICS */}
              {/* ======================================= */}
  
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
  
                <HistoryStat
                  label="Recorded Purchases"
                  value={formatPurchaseQuantity(
                    shop?.purchaseCount
                  )}
                  icon={ReceiptText}
                />
  
                <HistoryStat
                  label="Total Recorded Value"
                  value={formatPurchaseMoney(
                    shop?.totalAmount
                  )}
                  icon={Wallet}
                />
  
                <HistoryStat
                  label="Latest Purchase"
                  value={formatPurchaseDateTime(
                    shop?.latestPurchaseAt
                  )}
                  icon={CalendarDays}
                />
  
              </div>
  
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                This history includes all recorded purchases
                for the selected shop, including purchases
                outside the dashboard date range.
              </p>
  
              {/* ======================================= */}
              {/* PURCHASE HISTORY */}
              {/* ======================================= */}
  
              <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
  
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
  
                  <h3 className="font-semibold text-slate-900">
                    {isWholesale
                      ? "Wholesale Order History"
                      : "Direct Sales Invoice History"}
                  </h3>
  
                  <span className="text-sm text-slate-500">
                    {purchases.length} records
                  </span>
  
                </div>
  
                {purchases.length === 0 ? (
                  <div className="flex min-h-44 flex-col items-center justify-center p-6 text-center">
  
                    <ReceiptText
                      size={36}
                      className="mb-3 text-slate-300"
                    />
  
                    <p className="font-medium text-slate-700">
                      No purchase records available
                    </p>
  
                  </div>
                ) : (
                  <div className="overflow-x-auto">
  
                    <table
                      className={`w-full ${
                        isWholesale
                          ? "min-w-[1150px]"
                          : "min-w-[950px]"
                      }`}
                    >
  
                      <thead className="bg-slate-50">
  
                        <tr>
  
                          <th className={headingClass}>
                            Reference
                          </th>
  
                          <th className={headingClass}>
                            Purchase Date
                          </th>
  
                          <th className={headingClass}>
                            Items
                          </th>
  
                          <th className={headingClass}>
                            Total Amount
                          </th>
  
                          <th className={headingClass}>
                            Payment Method
                          </th>
  
                          <th className={headingClass}>
                            Payment Status
                          </th>
  
                          <th className={headingClass}>
                            Purchase Status
                          </th>
  
                          {isWholesale && (
                            <th className={headingClass}>
                              Delivery Status
                            </th>
                          )}
  
                          <th className={headingClass}>
                            Action
                          </th>
  
                        </tr>
  
                      </thead>
  
                      <tbody className="divide-y divide-slate-100">
  
                        {purchases.map((purchase) => {
                          const header =
                            purchase.header;
  
                          return (
                            <tr
                              key={`${header.sourceType}:${header.purchaseId}`}
                              className="transition hover:bg-slate-50"
                            >
  
                              {/* REFERENCE */}
  
                              <td className={cellClass}>
  
                                <p className="whitespace-nowrap font-semibold text-slate-900">
                                  {purchaseValue(
                                    header.referenceNumber
                                  )}
                                </p>
  
                                <p className="mt-1 text-xs text-slate-500">
                                  ID: {header.purchaseId}
                                </p>
  
                              </td>
  
                              {/* PURCHASE DATE */}
  
                              <td className={cellClass}>
  
                                <span className="whitespace-nowrap text-xs">
                                  {formatPurchaseDateTime(
                                    header.createdAt
                                  )}
                                </span>
  
                              </td>
  
                              {/* ITEM COUNT */}
  
                              <td className={cellClass}>
  
                                {formatPurchaseQuantity(
                                  purchase.items?.length
                                )}
  
                              </td>
  
                              {/* ORIGINAL AMOUNT */}
  
                              <td className={cellClass}>
  
                                <p className="whitespace-nowrap font-semibold text-slate-900">
                                  {formatPurchaseMoney(
                                    header.totalAmount
                                  )}
                                </p>
  
                              </td>
  
                              {/* PAYMENT METHOD */}
  
                              <td className={cellClass}>
  
                                {purchaseStatusLabel(
                                  header.paymentMethod
                                )}
  
                              </td>
  
                              {/* PAYMENT STATUS */}
  
                              <td className={cellClass}>
  
                                <StatusBadge
                                  value={
                                    header.paymentStatus
                                  }
                                />
  
                              </td>
  
                              {/* PURCHASE STATUS */}
  
                              <td className={cellClass}>
  
                                <StatusBadge
                                  value={header.status}
                                />
  
                              </td>
  
                              {/* WHOLESALE DELIVERY STATUS */}
  
                              {isWholesale && (
                                <td className={cellClass}>
  
                                  <StatusBadge
                                    value={
                                      header.deliveryStatus
                                    }
                                  />
  
                                </td>
                              )}
  
                              {/* VIEW INDIVIDUAL PURCHASE */}
  
                              <td className={cellClass}>
  
                                <button
                                  type="button"
                                  onClick={() =>
                                    onViewPurchase?.(
                                      header
                                    )
                                  }
                                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                >
  
                                  <Eye size={15} />
  
                                  View Details
  
                                </button>
  
                              </td>
  
                            </tr>
                          );
                        })}
  
                      </tbody>
  
                    </table>
  
                  </div>
                )}
  
              </div>
  
            </>
          ) : null}
  
        </div>
  
      </section>
    );
  }