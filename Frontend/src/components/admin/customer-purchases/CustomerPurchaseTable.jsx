import {
    Store,
    Phone,
    MapPin,
    Eye,
    Loader2,
    AlertCircle,
    RefreshCw,
  } from "lucide-react";
  
  import {
    formatPurchaseMoney,
    formatPurchaseQuantity,
    formatPurchaseDateTime,
    purchaseSourceLabel,
    purchaseSourceClass,
    purchaseValue,
  } from "../../../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // TABLE STYLES
  // =====================================================
  
  const headingClass =
    "whitespace-nowrap px-5 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  
  const cellClass =
    "px-5 py-4 align-top text-sm text-slate-700";
  
  // =====================================================
  // CUSTOMER PURCHASE TABLE
  // =====================================================
  
  export default function CustomerPurchaseTable({
    shops = [],
    loading = false,
    error = "",
    selectedShop = null,
    onViewHistory,
    onRetry,
  }) {
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* ============================================= */}
        {/* TABLE HEADER */}
        {/* ============================================= */}
  
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
  
          <div className="flex items-center gap-3">
  
            <div className="rounded-xl bg-blue-50 p-2.5 text-[#3654FF]">
  
              <Store size={22} />
  
            </div>
  
            <div>
  
              <h2 className="font-semibold text-slate-900">
                Customer Shop Records
              </h2>
  
              <p className="mt-1 text-sm text-slate-500">
                Online wholesale and direct sales customers
              </p>
  
            </div>
  
          </div>
  
          {!loading && !error && (
            <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-600">
              {shops.length} shop{shops.length === 1 ? "" : "s"}
            </span>
          )}
  
        </div>
  
        {/* ============================================= */}
        {/* LOADING */}
        {/* ============================================= */}
  
        {loading ? (
          <div
            role="status"
            className="flex min-h-52 flex-col items-center justify-center gap-3 p-6"
          >
  
            <Loader2
              size={30}
              className="animate-spin text-[#3654FF]"
            />
  
            <p className="text-sm text-slate-500">
              Loading customer shops...
            </p>
  
          </div>
        ) : error ? (
  
          /* =========================================== */
          /* ERROR */
          /* =========================================== */
  
          <div
            role="alert"
            className="m-5 rounded-xl border border-red-200 bg-red-50 p-5"
          >
  
            <div className="flex items-start gap-3">
  
              <AlertCircle
                size={21}
                className="mt-0.5 shrink-0 text-red-600"
              />
  
              <div>
  
                <p className="font-semibold text-red-800">
                  Unable to load customer shops
                </p>
  
                <p className="mt-1 text-sm text-red-700">
                  {error}
                </p>
  
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-200"
                >
  
                  <RefreshCw size={15} />
  
                  Try Again
  
                </button>
  
              </div>
  
            </div>
  
          </div>
        ) : shops.length === 0 ? (
  
          /* =========================================== */
          /* EMPTY STATE */
          /* =========================================== */
  
          <div className="flex min-h-56 flex-col items-center justify-center p-8 text-center">
  
            <Store
              size={40}
              className="mb-4 text-slate-300"
            />
  
            <h3 className="font-semibold text-slate-700">
              No customer shops found
            </h3>
  
            <p className="mt-2 max-w-sm text-sm text-slate-500">
              Try changing the purchase source, search text
              or date range.
            </p>
  
          </div>
        ) : (
  
          /* =========================================== */
          /* CUSTOMER TABLE */
          /* =========================================== */
  
          <div className="overflow-x-auto">
  
            <table className="w-full min-w-[1050px]">
  
              <thead className="border-b border-slate-200 bg-slate-50">
  
                <tr>
  
                  <th className={headingClass}>
                    Customer Shop
                  </th>
  
                  <th className={headingClass}>
                    Source
                  </th>
  
                  <th className={headingClass}>
                    Contact Information
                  </th>
  
                  <th className={headingClass}>
                    Purchases
                  </th>
  
                  <th className={headingClass}>
                    Recorded Value
                  </th>
  
                  <th className={headingClass}>
                    Latest Purchase
                  </th>
  
                  <th className={headingClass}>
                    Action
                  </th>
  
                </tr>
  
              </thead>
  
              <tbody className="divide-y divide-slate-100">
  
                {shops.map((shop) => {
                  const active =
                    selectedShop?.shopKey ===
                      shop.shopKey &&
                    selectedShop?.sourceType ===
                      shop.sourceType;
  
                  return (
                    <tr
                      key={`${shop.sourceType}:${shop.shopKey}`}
                      className={
                        active
                          ? "bg-blue-50/60"
                          : "transition hover:bg-slate-50"
                      }
                    >
  
                      {/* SHOP NAME */}
  
                      <td className={cellClass}>
  
                        <div className="flex items-start gap-3">
  
                          <div className="rounded-lg bg-slate-100 p-2.5 text-slate-600">
  
                            <Store size={18} />
  
                          </div>
  
                          <div className="min-w-0">
  
                            <p className="max-w-56 break-words font-semibold text-slate-900">
                              {purchaseValue(
                                shop.shopName,
                                "Shop name not recorded"
                              )}
                            </p>
  
                            {shop.customerId != null && (
                              <p className="mt-1 text-xs text-slate-500">
                                Customer ID: {shop.customerId}
                              </p>
                            )}
  
                          </div>
  
                        </div>
  
                      </td>
  
                      {/* SOURCE TYPE */}
  
                      <td className={cellClass}>
  
                        <span
                          className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${purchaseSourceClass(
                            shop.sourceType
                          )}`}
                        >
                          {purchaseSourceLabel(
                            shop.sourceType
                          )}
                        </span>
  
                      </td>
  
                      {/* CUSTOMER CONTACT */}
  
                      <td className={cellClass}>
  
                        <div className="space-y-2">
  
                          <div className="flex items-start gap-2">
  
                            <Phone
                              size={14}
                              className="mt-0.5 shrink-0 text-slate-400"
                            />
  
                            <span>
                              {purchaseValue(
                                shop.phone
                              )}
                            </span>
  
                          </div>
  
                          <div className="flex items-start gap-2">
  
                            <MapPin
                              size={15}
                              className="mt-0.5 shrink-0 text-slate-400"
                            />
  
                            <span className="max-w-52 break-words text-xs leading-relaxed text-slate-500">
                              {purchaseValue(
                                shop.address
                              )}
                            </span>
  
                          </div>
  
                        </div>
  
                      </td>
  
                      {/* PURCHASE COUNT */}
  
                      <td className={cellClass}>
  
                        <span className="font-semibold text-slate-900">
                          {formatPurchaseQuantity(
                            shop.purchaseCount
                          )}
                        </span>
  
                      </td>
  
                      {/* RECORDED PURCHASE VALUE */}
  
                      <td className={cellClass}>
  
                        <span className="whitespace-nowrap font-semibold text-emerald-700">
                          {formatPurchaseMoney(
                            shop.totalAmount
                          )}
                        </span>
  
                      </td>
  
                      {/* LATEST PURCHASE */}
  
                      <td className={cellClass}>
  
                        <span className="whitespace-nowrap text-xs text-slate-600">
                          {formatPurchaseDateTime(
                            shop.latestPurchaseAt
                          )}
                        </span>
  
                      </td>
  
                      {/* OPEN PURCHASE HISTORY */}
  
                      <td className={cellClass}>
  
                        <button
                          type="button"
                          onClick={() =>
                            onViewHistory?.(shop)
                          }
                          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                        >
  
                          <Eye size={15} />
  
                          View History
  
                        </button>
  
                      </td>
  
                    </tr>
                  );
                })}
  
              </tbody>
  
            </table>
  
          </div>
        )}
  
      </section>
    );
  }