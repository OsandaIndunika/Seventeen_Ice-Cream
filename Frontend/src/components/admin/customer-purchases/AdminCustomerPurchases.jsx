import {
    useEffect,
    useRef,
  } from "react";
  
  import {
    Store,
    RefreshCw,
    Loader2,
    ShieldCheck,
    Info,
  } from "lucide-react";
  
  import useAdminCustomerPurchases from "../../../hooks/useAdminCustomerPurchases";
  
  import CustomerPurchaseSummary from "./CustomerPurchaseSummary";
  
  import CustomerPurchaseFilters from "./CustomerPurchaseFilters";
  
  import CustomerPurchaseTable from "./CustomerPurchaseTable";
  
  import CustomerPurchaseHistory from "./CustomerPurchaseHistory";
  
  import CustomerPurchaseDetails from "./CustomerPurchaseDetails";
  
  // =====================================================
  // ADMIN CUSTOMER PURCHASES
  //
  // Supported purchase sources:
  //
  // WHOLESALE
  // Online wholesale customer purchases.
  //
  // SALES_MANAGER
  // Customer shops supplied through direct sales bills.
  //
  // All operations remain read-only.
  //
  // Original customer details, quantities, prices,
  // invoices and recorded production batch allocations
  // remain unchanged.
  // =====================================================
  
  export default function AdminCustomerPurchases() {
    // ===================================================
    // ADMIN CUSTOMER PURCHASE HOOK
    // ===================================================
  
    const {
      filters,
      applyFilters,
      clearFilters,
  
      dashboard,
      dashboardLoading,
      dashboardError,
  
      shops,
  
      selectedShop,
      openShop,
      closeShop,
  
      shopHistory,
      shopHistoryLoading,
      shopHistoryError,
  
      selectedPurchase,
      openPurchase,
      closePurchase,
  
      purchaseDetails,
      purchaseDetailsLoading,
      purchaseDetailsError,
  
      refreshing,
      refresh,
    } = useAdminCustomerPurchases();
  
    // ===================================================
    // CURRENT VIEW
    // ===================================================
  
    const isPurchaseDetailsView =
      selectedPurchase !== null;
  
    const isShopHistoryView =
      selectedShop !== null &&
      selectedPurchase === null;
  
    const isDashboardView =
      selectedShop === null &&
      selectedPurchase === null;
  
    // ===================================================
    // SCROLL TO CURRENT VIEW
    // ===================================================
  
    const viewRef = useRef(null);
  
    const viewKey = selectedPurchase
      ? `purchase:${selectedPurchase.sourceType}:${selectedPurchase.purchaseId}`
      : selectedShop
        ? `shop:${selectedShop.sourceType}:${selectedShop.shopKey}`
        : "dashboard";
  
    const previousView = useRef(viewKey);
  
    useEffect(() => {
      if (previousView.current !== viewKey) {
        previousView.current = viewKey;
  
        viewRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, [viewKey]);
  
    // ===================================================
    // UI
    // ===================================================
  
    return (
      <div className="min-w-0 space-y-6">
  
        {/* ============================================= */}
        {/* PAGE HEADER */}
        {/* ============================================= */}
  
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
  
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  
            <div className="flex items-start gap-4">
  
              <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-[#3654FF] p-3 text-white">
  
                <Store size={27} />
  
              </div>
  
              <div className="min-w-0">
  
                <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
  
                  Customer Purchases
  
                </h1>
  
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500">
  
                  View online wholesale customers,
                  Sales Manager customer shops,
                  original purchase histories and
                  recorded production batch details.
  
                </p>
  
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
  
                  <ShieldCheck size={14} />
  
                  Read-only Admin Access
  
                </div>
  
              </div>
  
            </div>
  
            {/* REFRESH BUTTON */}
  
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-[#3654FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 lg:self-auto"
            >
  
              {refreshing ? (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              ) : (
                <RefreshCw size={18} />
              )}
  
              {refreshing
                ? "Loading..."
                : "Refresh Records"}
  
            </button>
  
          </div>
  
        </section>
  
        {/* ============================================= */}
        {/* CUSTOMER SHOPS DASHBOARD */}
        {/* ============================================= */}
  
        <div
          ref={viewRef}
          className="scroll-mt-6 space-y-6"
        >
  
          {isDashboardView && (
            <>
  
              {/* ======================================= */}
              {/* DASHBOARD SUMMARY */}
              {/* ======================================= */}
  
              {!dashboardError && (
                <CustomerPurchaseSummary
                  dashboard={dashboard}
                  loading={dashboardLoading}
                />
              )}
  
              {/* ======================================= */}
              {/* SOURCE AND DATE FILTERS */}
              {/* ======================================= */}
  
              <CustomerPurchaseFilters
                filters={filters}
                onApply={applyFilters}
                onClear={clearFilters}
              />
  
              {/* ======================================= */}
              {/* CUSTOMER SHOP LIST */}
              {/* ======================================= */}
  
              <CustomerPurchaseTable
                shops={shops}
                loading={dashboardLoading}
                error={dashboardError}
                selectedShop={selectedShop}
                onViewHistory={openShop}
                onRetry={refresh}
              />
  
              {/* ======================================= */}
              {/* HISTORICAL DATA INFORMATION */}
              {/* ======================================= */}
  
              <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
  
                <Info
                  size={20}
                  className="mt-0.5 shrink-0 text-blue-600"
                />
  
                <div>
  
                  <p className="text-sm font-semibold text-blue-900">
                    Customer Purchase Traceability
                  </p>
  
                  <p className="mt-1 text-xs leading-relaxed text-blue-800">
  
                    Online wholesale purchases and
                    Sales Manager direct sales are
                    displayed separately. Purchase
                    values represent recorded orders
                    or invoices, not necessarily
                    confirmed payments.
  
                  </p>
  
                  <p className="mt-2 text-xs leading-relaxed text-blue-800">
  
                    Historical batch numbers are shown
                    only when original saved allocation
                    information exists.
  
                  </p>
  
                </div>
  
              </div>
  
            </>
          )}
  
          {/* =========================================== */}
          {/* SELECTED CUSTOMER SHOP HISTORY */}
          {/* =========================================== */}
  
          {isShopHistoryView && (
            <CustomerPurchaseHistory
              selectedShop={selectedShop}
              history={shopHistory}
              loading={shopHistoryLoading}
              error={shopHistoryError}
              onBack={closeShop}
              onViewPurchase={openPurchase}
              onRetry={refresh}
            />
          )}
  
          {/* =========================================== */}
          {/* INDIVIDUAL PURCHASE AND BATCH DETAILS */}
          {/* =========================================== */}
  
          {isPurchaseDetailsView && (
            <CustomerPurchaseDetails
              selectedPurchase={selectedPurchase}
              details={purchaseDetails}
              loading={purchaseDetailsLoading}
              error={purchaseDetailsError}
              onBack={closePurchase}
              onRetry={refresh}
            />
          )}
  
        </div>
  
      </div>
    );
  }