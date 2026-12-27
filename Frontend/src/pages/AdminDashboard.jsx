import { useState } from "react";

import {
  LayoutDashboard,
  Tag,
  Package,
  LogOut,
  Clock,
  Landmark,
  ReceiptText,
  FileCheck2,
  Wallet,
  IceCreamCone,
  Menu,
  X,
  ChevronRight,
  ShieldCheck,
  ArrowRight,
  Boxes,
  ClipboardList,
  Snowflake,
  ChartNoAxesCombined,
  MapPin,
  Store,
} from "lucide-react";

// ==========================================
// EXISTING PAYMENT COMPONENTS
//
// Existing bank transfer, cheque and direct
// sales payment verification remain unchanged.
// ==========================================

import BankTransferPayments from
  "../components/BankTransferPayments";

import ChequePayments from
  "../components/ChequePayments";

import AdminSalesBillPayment from
  "../components/payments/AdminSalesBillPayment";

// ==========================================
// EXISTING READ-ONLY SALARY SUMMARY
//
// Factory Manager remains responsible for
// payroll calculation and approval.
// ==========================================

import AdminSalarySummary from
  "../components/AdminSalarySummary";

// ==========================================
// EXISTING ADMIN PRICE MANAGEMENT
// ==========================================

import AdminPriceManagement from
  "../components/AdminPriceManagement";

// ==========================================
// EXISTING RAW MATERIAL PURCHASE MANAGEMENT
// ==========================================

import AdminRawMaterialManagement from
  "../components/AdminRawMaterialManagement";

// ==========================================
// EXISTING BATCH NUMBER MANAGEMENT
//
// Registering a production batch does not
// directly increase physical coolroom stock.
// ==========================================

import AdminBatchNumberManagement from
  "../components/AdminBatchNumberManagement";

// ==========================================
// EXISTING MANUAL PRODUCT ALLOCATION
// ==========================================

import AdminProductAllocation from
  "../components/AdminProductAllocation";

// ==========================================
// EXISTING ADMIN READ-ONLY COOLROOM STOCK
//
// Existing component filename preserved.
//
// Coolroom creation, removal and stock
// relocation remain under Factory Manager.
// ==========================================

import FactoryManagerCoolroomStock from
  "../components/FactoryManagerCoolroomStock";

// ==========================================
// EXISTING ADMIN SALES MONITORING
//
// Supports:
//
// - Recorded sales summaries.
// - Confirmed customer cash collections.
// - Outlet sales performance.
// - Vehicle sales performance.
// - Daily sales graphs.
// - Hourly cash collection graphs.
// - Recent cash collection records.
// - Historical financial reporting.
//
// DAILY CASH SETTLEMENT:
//
// - Physical cash received by Admin.
// - Outstanding cash reconciliation.
// - Outlet cash handovers.
// - Vehicle cash handovers.
// - Full physical cash settlements.
// - Partial physical cash settlements.
// - Cash shortages.
// - Excess cash.
// - Settlement history.
// - Original cash collection allocations.
// - Individual settlement receipt details.
// - Audited settlement reversals.
// - Original request UUID recovery.
//
// IMPORTANT:
//
// AdminCashSettlement.jsx is already rendered
// inside AdminSalesMonitoring.jsx.
//
// Do not import or mount it separately here.
//
// Existing customer cash collections and
// recorded sales remain unchanged after
// physical cash handovers.
//
// No additional polling timer is introduced
// inside AdminDashboard.jsx.
// ==========================================

import AdminSalesMonitoring from
  "../components/AdminSalesMonitoring";

// ==========================================
// EXISTING ADMIN LIVE VEHICLE TRACKING
//
// Protected API:
//
// /api/admin/vehicle-tracking/**
//
// Supports:
//
// - Actual delivery vehicle GPS locations.
// - Animated delivery truck markers.
// - Observed delivery routes.
// - Live, delayed and offline vehicle status.
// - Apparent movement information.
// - Estimated vehicle speed.
// - Observed travel distance.
// - Individual vehicle following.
// - Vehicle search and filtering.
// - Manual and automatic refresh.
//
// Existing GPS information originates from
// the Delivery Person Dashboard.
//
// No artificial GPS locations are generated.
//
// Existing delivery and inventory
// functionality remains unchanged.
// ==========================================

import AdminVehicleTracking from
  "../components/AdminVehicleTracking";

// ==========================================
// NEW: ADMIN CUSTOMER PURCHASE MANAGEMENT
//
// Main component:
//
// AdminCustomerPurchases.jsx
//
// Supporting frontend components:
//
// CustomerPurchaseSummary.jsx
// CustomerPurchaseFilters.jsx
// CustomerPurchaseTable.jsx
// CustomerPurchaseHistory.jsx
// CustomerPurchaseDetails.jsx
//
// Supporting API:
//
// adminCustomerPurchaseApi.js
//
// Supporting hook:
//
// useAdminCustomerPurchases.js
//
// Backend:
//
// AdminCustomerPurchaseDto.java
// AdminCustomerPurchaseRepository.java
// AdminCustomerPurchaseService.java
// AdminCustomerPurchaseController.java
//
// Protected API:
//
// /api/admin/customer-purchases/**
//
// Authorized role:
//
// ADMIN
//
// PURCHASE SOURCES:
//
// WHOLESALE
// Online wholesale customer purchases.
//
// SALES_MANAGER
// Customer shops supplied through direct sales.
//
// SUPPORTED FUNCTIONALITY:
//
// - Customer shop information.
// - Registered wholesale customers.
// - Direct sales customer shops.
// - Shop contact information.
// - Shop addresses.
// - Recorded purchase counts.
// - Original purchase values.
// - Purchase source filtering.
// - Customer searching.
// - Purchase date filtering.
// - Individual shop purchase histories.
// - Original invoice details.
// - Purchased products.
// - Product sizes and flavours.
// - Original purchased quantities.
// - Original unit prices.
// - Original line totals.
// - Payment methods.
// - Recorded payment statuses.
// - Wholesale delivery information.
// - Historical vehicle stock deduction records.
// - Original production batch numbers.
// - Multiple batch allocations per item.
// - Batch-wise allocated quantities.
// - Batch traceability status.
//
// HISTORICAL BATCH TRACEABILITY:
//
// SALES_MANAGER:
//
// Original allocations are retrieved from
// public.sales_bill_batch_allocations.
//
// WHOLESALE:
//
// Original vehicle stock deduction records are
// retrieved from:
//
// public.vehicle_order_stock_deductions
//
// Stock deduction records alone do not identify
// the original production batch numbers.
//
// Missing historical batch allocations remain
// Not Recorded.
//
// Current stock is never used to guess previous
// customer purchase batch numbers.
//
// All operations are read-only.
//
// Existing orders, invoices, payments,
// production batches and physical stock
// remain unchanged.
// ==========================================

import AdminCustomerPurchases from
  "../components/admin/customer-purchases/AdminCustomerPurchases";

// ==========================================
// SEVENTEEN ICE CREAM THEME
//
// Existing theme preserved.
// ==========================================

const THEME = {
  primary: "#3654FF",

  navy: "#17265B",

  cream: "#FFF9F3",

  white: "#FFFFFF",

  lightBlue: "#EDF1FF",

  border: "#E5EAF5",

  muted: "#71809C",

  green: "#17A778",

  red: "#E35D6A",
};

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] " +
  "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";

const primaryButton =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "text-xs font-bold text-white shadow-sm " +
  "transition hover:bg-[#2845E5] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// ADMIN MENU
//
// All existing menu items retain their
// original relative ordering.
//
// NEW:
//
// Customer Purchases is added below
// Live Vehicle Tracking.
//
// Daily Cash Settlement remains available
// under the existing Sales Monitoring menu.
//
// No duplicate settlement menu is added.
//
// Coolroom Management and Offer Banner
// Management remain under Factory Manager.
// ==========================================

const menuItems = [

  // ========================================
  // EXISTING BATCH NUMBER MANAGEMENT
  // ========================================

  {
    label: "Batch Number Management",
    icon: ClipboardList,
  },

  // ========================================
  // EXISTING PRODUCT ALLOCATION
  // ========================================

  {
    label: "Product Allocation",
    icon: Boxes,
  },

  // ========================================
  // EXISTING COOLROOM STOCK OVERVIEW
  // ========================================

  {
    label: "Coolroom Stock Overview",
    icon: Snowflake,
  },

  // ========================================
  // EXISTING PRICE MANAGEMENT
  // ========================================

  {
    label: "Edit Prices",
    icon: Tag,
  },

  // ========================================
  // EXISTING ADMIN SALES MONITORING
  //
  // Includes Daily Cash Settlement.
  // ========================================

  {
    label: "Sales Monitoring",
    icon: ChartNoAxesCombined,
  },

  // ========================================
  // EXISTING LIVE VEHICLE TRACKING
  // ========================================

  {
    label: "Live Vehicle Tracking",
    icon: MapPin,
  },

  // ========================================
  // NEW: CUSTOMER PURCHASES
  //
  // Online wholesale customer shops.
  //
  // Sales Manager direct sales shops.
  //
  // Customer purchase histories.
  //
  // Individual purchase details.
  //
  // Historical production batch allocations.
  // ========================================

  {
    label: "Customer Purchases",
    icon: Store,
  },

  // ========================================
  // EXISTING RAW MATERIALS
  // ========================================

  {
    label: "Raw Materials",
    icon: Package,
  },

  // ========================================
  // EXISTING BANK TRANSFER PAYMENTS
  // ========================================

  {
    label: "Bank Transfer Payments",
    icon: Landmark,
  },

  // ========================================
  // EXISTING CHEQUE PAYMENTS
  // ========================================

  {
    label: "Cheque Payments",
    icon: ReceiptText,
  },

  // ========================================
  // EXISTING DIRECT SALES PAYMENTS
  // ========================================

  {
    label: "Direct Sales Payments",
    icon: FileCheck2,
  },

  // ========================================
  // EXISTING SALARY ALLOCATIONS
  // ========================================

  {
    label: "Salary Allocations",
    icon: Wallet,
  },
];

// ==========================================
// MAIN ADMIN DASHBOARD
//
// Management sections:
//
// 1. Batch Number Management.
// 2. Product Allocation.
// 3. Coolroom Stock Overview.
// 4. Edit Prices.
// 5. Sales Monitoring.
//    - Existing Sales Overview.
//    - Daily Cash Settlement.
//    - Cash Handover Management.
//    - Settlement History.
// 6. Live Vehicle Tracking.
// 7. Customer Purchases.
//    - Online wholesale customers.
//    - Sales Manager customers.
//    - Customer purchase histories.
//    - Individual purchase details.
//    - Production batch traceability.
// 8. Raw Materials.
// 9. Bank Transfer Payments.
// 10. Cheque Payments.
// 11. Direct Sales Payments.
// 12. Salary Allocations.
//
// All database operations remain delegated
// to the relevant management components
// and Spring Boot backend services.
// ==========================================

export default function AdminDashboard({
  user,
  onLogout,
}) {

  // ========================================
  // EXISTING ACTIVE MENU STATE
  //
  // Default page remains unchanged.
  // ========================================

  const [activeMenu, setActiveMenu] =
    useState("Batch Number Management");

  const [
    mobileMenuOpen,
    setMobileMenuOpen,
  ] = useState(false);

  // ========================================
  // EXISTING ADMINISTRATOR INFORMATION
  // ========================================

  const adminName =
    user?.fullName || "Admin User";

  const adminInitial =
    adminName.charAt(0).toUpperCase();

  // ========================================
  // EXISTING ACTIVE PAGE ICON
  // ========================================

  const ActivePageIcon =
    menuItems.find(
      (item) => item.label === activeMenu
    )?.icon || LayoutDashboard;

  // ========================================
  // EXISTING NAVIGATION HANDLER
  //
  // Close mobile navigation after selecting
  // a management section.
  // ========================================

  function navigateTo(menuName) {

    setActiveMenu(menuName);

    setMobileMenuOpen(false);
  }

  // ========================================
  // CURRENT PAGE DESCRIPTION
  // ========================================

  function getPageDescription() {

    // ======================================
    // EXISTING BATCH NUMBER MANAGEMENT
    // ======================================

    if (
      activeMenu === "Batch Number Management"
    ) {

      return (
        "Register manufactured ice cream batches, " +
        "view previous batch numbers, manage " +
        "manufacturing and expiry dates, and " +
        "monitor production quantities."
      );
    }

    // ======================================
    // EXISTING PRODUCT ALLOCATION
    // ======================================

    if (
      activeMenu === "Product Allocation"
    ) {

      return (
        "Manually allocate registered manufactured " +
        "ice cream batches to active coolrooms, view " +
        "batch-based inventory and allocation history."
      );
    }

    // ======================================
    // EXISTING ADMIN COOLROOM STOCK OVERVIEW
    // ======================================

    if (
      activeMenu === "Coolroom Stock Overview"
    ) {

      return (
        "View current factory coolroom inventory, " +
        "stored product quantities, flavours, " +
        "production batch numbers, manufacturing " +
        "dates and expiry information."
      );
    }

    // ======================================
    // EXISTING PRICE MANAGEMENT
    // ======================================

    if (
      activeMenu === "Edit Prices"
    ) {

      return (
        "Manage wholesale prices, outlet retail " +
        "prices, cone and waffle cup prices, " +
        "and price change history."
      );
    }

    // ======================================
    // EXISTING SALES MONITORING DESCRIPTION
    //
    // Existing financial monitoring preserved.
    //
    // Includes physical cash settlement.
    // ======================================

    if (
      activeMenu === "Sales Monitoring"
    ) {

      return (
        "Monitor recorded sales and confirmed cash " +
        "collections across retail outlets and delivery " +
        "vehicles, view daily and hourly financial graphs, " +
        "individual sales performance and recent cash " +
        "receipts. Confirm physical cash handovers, " +
        "reconcile outstanding balances and view " +
        "daily cash settlement history."
      );
    }

    // ======================================
    // EXISTING LIVE VEHICLE TRACKING
    // ======================================

    if (
      activeMenu === "Live Vehicle Tracking"
    ) {

      return (
        "Monitor live delivery vehicle locations, " +
        "view animated vehicle movement and observed " +
        "delivery routes on an interactive map, inspect " +
        "GPS tracking status and follow individual vehicles."
      );
    }

    // ======================================
    // NEW: CUSTOMER PURCHASES
    // ======================================

    if (
      activeMenu === "Customer Purchases"
    ) {

      return (
        "View online wholesale customers and Sales " +
        "Manager customer shops, search purchase " +
        "records, inspect individual order and invoice " +
        "histories, and trace recorded product batch " +
        "numbers and quantities supplied to customers."
      );
    }

    // ======================================
    // EXISTING RAW MATERIALS
    // ======================================

    if (
      activeMenu === "Raw Materials"
    ) {

      return (
        "Record raw material purchases, supplier " +
        "bills and daily expenditure, and view " +
        "previous purchase records."
      );
    }

    // ======================================
    // EXISTING DIRECT SALES PAYMENTS
    // ======================================

    if (
      activeMenu === "Direct Sales Payments"
    ) {

      return (
        "Review Sales Manager bank " +
        "transfers and cheque payments."
      );
    }

    // ======================================
    // EXISTING SALARY ALLOCATIONS
    // ======================================

    if (
      activeMenu === "Salary Allocations"
    ) {

      return (
        "View employee salaries verified and " +
        "approved by the Factory Manager."
      );
    }

    // ======================================
    // EXISTING FALLBACK DESCRIPTION
    // ======================================

    return (
      `Manage ${activeMenu.toLowerCase()} operations.`
    );
  }

  // ========================================
  // MAIN RENDER
  // ========================================

  return (

    <div
      className="min-h-screen text-[#17265B] md:flex"
      style={{
        backgroundColor: THEME.cream,
      }}
    >

      {/* ==================================
          EXISTING MOBILE SIDEBAR OVERLAY
          ================================== */}

      {mobileMenuOpen && (

        <div
          className="fixed inset-0 z-40 bg-[#17265B]/50 md:hidden"
          onClick={() =>
            setMobileMenuOpen(false)
          }
        />

      )}

      {/* ==================================
          EXISTING ADMIN SIDEBAR
          ================================== */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 transform flex-col bg-[#17265B] text-white shadow-xl transition-transform duration-300 md:sticky md:top-0 md:h-screen md:translate-x-0 md:shadow-none ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full"
        }`}
      >

        {/* ==================================
            EXISTING BRAND
            ================================== */}

        <div className="border-b border-white/10 px-5 pb-6 pt-7">

          <div className="flex items-center justify-between gap-2">

            <div className="flex items-center gap-3">

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#3654FF] shadow-lg shadow-blue-950/20">

                <IceCreamCone
                  size={24}
                  className="text-white"
                />

              </div>

              <div>

                <h1 className="text-lg font-extrabold leading-tight tracking-tight">

                  SEVENTEEN

                </h1>

                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-200">

                  Ice Cream

                </p>

              </div>

            </div>

            <button
              type="button"
              onClick={() =>
                setMobileMenuOpen(false)
              }
              className="rounded-lg p-2 text-white/80 transition hover:bg-white/10 md:hidden"
              aria-label="Close menu"
            >

              <X size={19} />

            </button>

          </div>

          {/* EXISTING MANAGEMENT PORTAL */}

          <div className="mt-6 rounded-xl border border-white/10 bg-white/10 px-4 py-3">

            <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-200">

              Management Portal

            </p>

            <p className="mt-1 text-sm font-bold">

              Administration

            </p>

          </div>

        </div>

        {/* ==================================
            EXISTING SIDEBAR NAVIGATION

            All existing menu items preserved.

            Daily Cash Settlement is accessed
            through Sales Monitoring.

            Live Vehicle Tracking remains
            directly below Sales Monitoring.

            NEW:

            Customer Purchases is available
            below Live Vehicle Tracking.
            ================================== */}

        <div className="flex-1 overflow-y-auto px-3 py-6">

          <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/70">

            Main Navigation

          </p>

          <nav className="space-y-1.5">

            {menuItems.map(
              ({
                label,
                icon: Icon,
              }) => {

                const isActive =
                  activeMenu === label;

                return (

                  <button
                    key={label}
                    type="button"
                    onClick={() =>
                      navigateTo(label)
                    }
                    aria-current={
                      isActive
                        ? "page"
                        : undefined
                    }
                    className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-3.5 text-left text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-[#3654FF] text-white shadow-lg shadow-blue-950/20"
                        : "text-blue-100/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >

                    <Icon
                      size={18}
                      className="shrink-0"
                    />

                    <span className="flex-1">

                      {label}

                    </span>

                    {isActive && (

                      <ChevronRight
                        size={15}
                        className="shrink-0 text-white/80"
                      />

                    )}

                  </button>

                );
              }
            )}

          </nav>

          {/* EXISTING AUTHORIZED ACCESS */}

          <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-4">

            <div className="flex items-center gap-2 text-xs font-semibold">

              <ShieldCheck
                size={16}
                className="text-[#90A5FF]"
              />

              Authorized Access

            </div>

            <p className="mt-2 text-[11px] leading-5 text-blue-100/70">

              Seventeen Ice Cream Factory
              administration workspace.

            </p>

          </div>

        </div>

        {/* ==================================
            EXISTING ADMIN ACCOUNT AND LOGOUT
            ================================== */}

        <div className="border-t border-white/10 p-4">

          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3654FF] font-bold text-white">

              {adminInitial}

            </div>

            <div className="min-w-0">

              <p className="truncate text-xs font-bold">

                {adminName}

              </p>

              <p className="mt-1 text-[10px] text-blue-200">

                Administrator

              </p>

            </div>

          </div>

          {/* EXISTING LOGOUT FUNCTION */}

          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-bold text-white transition hover:border-red-300/40 hover:bg-red-500/20"
          >

            <LogOut size={16} />

            Logout

          </button>

        </div>

      </aside>

      {/* ==================================
          EXISTING MAIN ADMIN WORKSPACE
          ================================== */}

      <main className="min-w-0 flex-1">

        {/* ==================================
            EXISTING TOP NAVIGATION
            ================================== */}

        <header className="sticky top-0 z-30 border-b border-[#E5EAF5] bg-white/95 px-4 py-4 shadow-sm backdrop-blur-md sm:px-6 lg:px-8">

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div className="flex min-w-0 items-center gap-3">

              {/* MOBILE NAVIGATION BUTTON */}

              <button
                type="button"
                onClick={() =>
                  setMobileMenuOpen(true)
                }
                className="rounded-xl border border-[#E5EAF5] p-2.5 text-[#17265B] transition hover:bg-[#EDF1FF] md:hidden"
                aria-label="Open navigation"
              >

                <Menu size={20} />

              </button>

              {/* CURRENT PAGE ICON */}

              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF] sm:flex">

                <ActivePageIcon size={22} />

              </div>

              <div className="min-w-0">

                <h2 className="truncate text-sm font-extrabold text-[#17265B] sm:text-base">

                  {activeMenu}

                </h2>

                <p className="mt-1 text-[11px] text-[#71809C]">

                  {getPageDescription()}

                </p>

              </div>

            </div>

            {/* EXISTING DATE DISPLAY */}

            <div className="hidden items-center gap-2 rounded-xl border border-[#E5EAF5] bg-[#EDF1FF] px-4 py-3 text-xs font-semibold text-[#17265B] xl:flex">

              <Clock
                size={15}
                className="text-[#3654FF]"
              />

              {new Date().toLocaleDateString(
                "en-GB",
                {
                  timeZone: "Asia/Colombo",
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }
              )}

            </div>

            {/* EXISTING ADMINISTRATOR PROFILE */}

            <div className="flex items-center gap-3">

              <div className="hidden text-right sm:block">

                <p className="text-xs font-bold text-[#17265B]">

                  {adminName}

                </p>

                <p className="mt-1 text-[10px] uppercase tracking-wide text-[#71809C]">

                  Administrator

                </p>

              </div>

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#3654FF] text-sm font-bold text-white">

                {adminInitial}

              </div>

            </div>

          </div>

        </header>

        {/* ==================================
            EXISTING MAIN PAGE CONTENT
            ================================== */}

        <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">

          {/* ==================================
              EXISTING SECTION HEADER

              These modules already contain
              their own page headings:

              - Batch Number Management.
              - Product Allocation.
              - Coolroom Stock Overview.
              - Edit Prices.
              - Sales Monitoring.
              - Live Vehicle Tracking.
              - Raw Materials.

              NEW:

              Customer Purchases already
              contains its own page heading.

              Do not render a duplicate
              heading for this module.

              Daily Cash Settlement also has
              its own internal heading.

              Existing payment and payroll
              headings remain unchanged.
              ================================== */}

          {activeMenu !== "Batch Number Management" &&
            activeMenu !== "Edit Prices" &&
            activeMenu !== "Raw Materials" &&
            activeMenu !== "Product Allocation" &&
            activeMenu !== "Coolroom Stock Overview" &&
            activeMenu !== "Sales Monitoring" &&
            activeMenu !== "Live Vehicle Tracking" &&
            activeMenu !== "Customer Purchases" && (

              <div className="mb-6">

                <h2 className="text-2xl font-extrabold text-[#17265B]">

                  {activeMenu}

                </h2>

                <p className="mt-2 text-sm leading-6 text-[#71809C]">

                  {getPageDescription()}

                </p>

              </div>

            )}

          {/* ==================================
              MANAGEMENT MODULE CONTENT
              ================================== */}

          {activeMenu === "Batch Number Management" ? (

            // ==================================
            // EXISTING BATCH NUMBER MANAGEMENT
            //
            // Supports:
            //
            // - Existing product selection.
            // - Product flavour selection.
            // - Previous batch numbers.
            // - Suggested batch numbers.
            // - Production registration.
            // - Manufacturing dates.
            // - Expiry dates.
            // - Manufactured quantities.
            // - Allocated quantities.
            // - Unallocated quantities.
            // - Production batch history.
            //
            // Existing functionality preserved.
            // ==================================

            <AdminBatchNumberManagement />

          ) : activeMenu === "Product Allocation" ? (

            // ==================================
            // EXISTING PRODUCT ALLOCATION
            //
            // Supports:
            //
            // - Product and flavour selection.
            // - Registered batch selection.
            // - Available unallocated stock.
            // - Allocation quantities.
            // - Active coolroom selection.
            // - Physical stock confirmation.
            // - Coolroom inventory.
            // - Allocation history.
            //
            // Existing stock transactions
            // remain unchanged.
            // ==================================

            <AdminProductAllocation />

          ) : activeMenu === "Coolroom Stock Overview" ? (

            // ==================================
            // EXISTING ADMIN COOLROOM STOCK
            //
            // Read-only monitoring of:
            //
            // - Registered coolrooms.
            // - Physical product stock.
            // - Product names and flavours.
            // - Production batch numbers.
            // - Manufacturing dates.
            // - Expiry dates.
            // - Expired stock.
            // - Current recorded quantities.
            //
            // Existing filtering and refresh
            // functionality remain unchanged.
            //
            // Factory Manager remains responsible
            // for coolroom operational management.
            // ==================================

            <FactoryManagerCoolroomStock />

          ) : activeMenu === "Edit Prices" ? (

            // ==================================
            // EXISTING ADMIN PRICE MANAGEMENT
            //
            // Supports:
            //
            // - Wholesale prices.
            // - Packaged retail prices.
            // - Cone prices.
            // - Waffle cup prices.
            // - Price change history.
            // - Price searching and filtering.
            //
            // Historical transaction prices
            // remain preserved.
            // ==================================

            <AdminPriceManagement />

          ) : activeMenu === "Sales Monitoring" ? (

            // ==================================
            // EXISTING ADMIN SALES MONITORING
            //
            // EXISTING SALES FUNCTIONALITY:
            //
            // - Total recorded sales.
            // - Total confirmed customer cash.
            // - Outlet sales.
            // - Vehicle sales.
            // - Outlet cash collected.
            // - Vehicle cash collected.
            // - Sales transaction counts.
            // - Cash transaction counts.
            // - Daily sales graphs.
            // - Hourly cash collection graphs.
            // - Individual outlet performance.
            // - Individual vehicle performance.
            // - Recent cash collection records.
            // - Historical reporting.
            //
            // ==================================
            // DAILY CASH SETTLEMENT
            // ==================================
            //
            // AdminSalesMonitoring.jsx already
            // contains AdminCashSettlement.jsx.
            //
            // The settlement component provides:
            //
            // 1. Settlement Overview.
            //
            // 2. Physical Cash Received by Admin.
            //
            // 3. Outstanding Cash.
            //
            // 4. Outlet cash handovers.
            //
            // 5. Vehicle cash handovers.
            //
            // 6. Full cash settlements.
            //
            // 7. Partial cash settlements.
            //
            // 8. Pending cash handovers.
            //
            // 9. Cash shortages.
            //
            // 10. Excess cash.
            //
            // 11. Cash reconciliation progress.
            //
            // 12. Cash settlement history.
            //
            // 13. Individual receipt details.
            //
            // 14. Original collection allocations.
            //
            // 15. Audited settlement reversals.
            //
            // 16. Uncertain request recovery.
            //
            // ==================================
            // BUSINESS DATE
            // ==================================
            //
            // Daily Cash Settlement uses the
            // applied business date selected
            // inside AdminSalesMonitoring.jsx.
            //
            // Historical outstanding cash
            // remains associated with its
            // original business date.
            //
            // Actual physical receipt timestamps
            // are recorded separately.
            //
            // ==================================
            // FINANCIAL ACCOUNTING
            // ==================================
            //
            // Total Cash Collected represents
            // original confirmed customer cash.
            //
            // Cash Received by Admin represents
            // actual physical cash handovers.
            //
            // Confirming a cash handover does
            // not decrease the original cash
            // collected from customers.
            //
            // A physical settlement does not
            // create additional sales or another
            // customer payment.
            //
            // ==================================
            // AUTOMATIC REFRESH
            // ==================================
            //
            // Existing Sales Monitoring refresh
            // remains approximately every
            // three seconds.
            //
            // The embedded settlement component
            // owns its independent API lifecycle.
            //
            // No duplicate polling interval is
            // created inside AdminDashboard.jsx.
            //
            // ==================================
            // BACKEND AUTHORIZATION
            // ==================================
            //
            // Existing ADMIN JWT authentication.
            //
            // Original Sales Monitoring API
            // remains read-only.
            //
            // Settlement confirmation and
            // reversal are handled by the
            // separate Admin Cash Settlement API.
            //
            // All authoritative financial
            // validation remains in Spring Boot.
            //
            // ==================================
            // DATABASE RECORDS
            // ==================================
            //
            // public.daily_cash_settlements
            //
            // public.cash_settlement_items
            //
            // Original customer cash is retrieved
            // from the existing collection sources.
            //
            // No modification of:
            //
            // - Original sales invoices.
            // - Original customer payments.
            // - Wholesale orders.
            // - Credit balances.
            // - Bank transfer records.
            // - Cheque records.
            // - Production batch stock.
            // - Coolroom stock.
            // - Delivery vehicle stock.
            // - Outlet freezer stock.
            // - Product prices.
            // - Employee payroll.
            //
            // ==================================
            // COMPONENT INTEGRATION
            // ==================================
            //
            // Do not mount AdminCashSettlement
            // separately inside AdminDashboard.
            //
            // The existing Sales Monitoring
            // component already contains the
            // complete cash settlement workspace.
            // ==================================

            <AdminSalesMonitoring />

          ) : activeMenu === "Live Vehicle Tracking" ? (

            // ==================================
            // EXISTING ADMIN VEHICLE TRACKING
            //
            // Supports:
            //
            // - Registered delivery vehicles.
            // - Actual recorded GPS coordinates.
            // - Animated vehicle markers.
            // - Observed delivery routes.
            // - Live tracking status.
            // - Delayed tracking status.
            // - Offline tracking status.
            // - Vehicles without GPS data.
            // - Apparent movement status.
            // - Estimated speed.
            // - Observed travel distance.
            // - Individual vehicle details.
            // - Vehicle searching and filtering.
            // - Follow vehicle functionality.
            // - Manual and automatic refresh.
            //
            // Existing Leaflet/OpenStreetMap
            // integration remains unchanged.
            //
            // Vehicle locations originate from
            // the Delivery Person Dashboard.
            //
            // No GPS coordinates or delivery
            // assignments are modified here.
            //
            // Existing component unmount
            // and polling cleanup preserved.
            // ==================================

            <AdminVehicleTracking />

          ) : activeMenu === "Customer Purchases" ? (

            // ==================================
            // NEW: ADMIN CUSTOMER PURCHASES
            // ==================================
            //
            // PURCHASE SOURCES:
            //
            // WHOLESALE:
            //
            // - Registered wholesale customers.
            // - Online wholesale orders.
            // - Original customer shop names.
            // - Contact information.
            // - Recorded delivery information.
            // - Payment methods.
            // - Payment statuses.
            // - Vehicle stock deduction records.
            //
            // SALES_MANAGER:
            //
            // - Direct sales customer shops.
            // - Original sales invoices.
            // - Customer contact information.
            // - Purchased products.
            // - Product sizes and flavours.
            // - Original quantities and prices.
            // - Historical batch allocations.
            //
            // ==================================
            // CUSTOMER PURCHASE SUMMARY
            // ==================================
            //
            // - Total customer shops.
            // - Online wholesale shops.
            // - Sales Manager customer shops.
            // - Wholesale order counts.
            // - Direct sales invoice counts.
            // - Original wholesale order values.
            // - Original direct sales values.
            //
            // Recorded order and invoice values
            // must not be interpreted as confirmed
            // customer cash collections.
            //
            // ==================================
            // CUSTOMER PURCHASE FILTERS
            // ==================================
            //
            // - All purchase sources.
            // - Online wholesale customers.
            // - Sales Manager customers.
            // - Customer shop search.
            // - Contact information search.
            // - Invoice reference search.
            // - Start date.
            // - End date.
            // - Clear filters.
            //
            // ==================================
            // CUSTOMER PURCHASE HISTORY
            // ==================================
            //
            // Administrators can select a shop
            // and retrieve its complete recorded
            // purchase history.
            //
            // Each purchase can be opened
            // independently to view its original
            // saved product and invoice details.
            //
            // ==================================
            // PRODUCTION BATCH TRACEABILITY
            // ==================================
            //
            // Direct sales batch allocations
            // originate from:
            //
            // public.sales_bill_batch_allocations
            //
            // Multiple allocations belonging to
            // the same purchased item are shown
            // independently without duplicating
            // the original purchased quantity
            // or the original invoice amount.
            //
            // Batch status values:
            //
            // COMPLETE
            // PARTIAL
            // NOT_RECORDED
            // INCONSISTENT
            //
            // Leading zeros in original batch
            // numbers remain preserved.
            //
            // Example:
            //
            // 055 remains 055.
            //
            // ==================================
            // WHOLESALE STOCK DEDUCTION
            // ==================================
            //
            // Deduction information originates
            // from:
            //
            // public.vehicle_order_stock_deductions
            //
            // A stock deduction record does not
            // independently establish delivery,
            // payment or original batch identity.
            //
            // Missing historical wholesale
            // batch numbers are displayed as
            // Not Recorded.
            //
            // Current physical stock is not used
            // to estimate historical allocations.
            //
            // ==================================
            // READ-ONLY BACKEND ACCESS
            // ==================================
            //
            // Protected API:
            //
            // /api/admin/customer-purchases/**
            //
            // Authorized role:
            //
            // ADMIN
            //
            // Existing SecurityConfig.java
            // restricts this API to authorized
            // administrators and supported GET
            // operations.
            //
            // ==================================
            // EXISTING DATA PRESERVATION
            // ==================================
            //
            // Customer Purchases never modifies:
            //
            // - Wholesale orders.
            // - Sales invoices.
            // - Customer payments.
            // - Credit balances.
            // - Bank transfers.
            // - Cheque payments.
            // - Daily cash settlements.
            // - Production batch inventory.
            // - Vehicle batch stock.
            // - Coolroom stock.
            // - Outlet inventory.
            // - Existing customer information.
            //
            // ==================================
            // COMPONENT LIFECYCLE
            // ==================================
            //
            // AdminCustomerPurchases owns its
            // own filters, selected customer,
            // purchase history, invoice details,
            // loading state and refresh handling.
            //
            // useAdminCustomerPurchases.js
            // manages API request cancellation.
            //
            // No additional polling timer or
            // database request is introduced
            // inside AdminDashboard.jsx.
            // ==================================

            <AdminCustomerPurchases />

          ) : activeMenu === "Raw Materials" ? (

            // ==================================
            // EXISTING RAW MATERIAL MANAGEMENT
            //
            // Supports:
            //
            // - Purchase dates.
            // - Supplier names.
            // - Raw material names.
            // - Purchased quantities.
            // - Measurement units.
            // - Purchase prices.
            // - Supplier bill uploads.
            // - Additional notes.
            // - Multiple purchase items.
            // - Purchase history.
            // - Date filtering.
            // - Daily expenditure.
            // - Monthly expenditure.
            //
            // Existing functionality unchanged.
            // ==================================

            <AdminRawMaterialManagement />

          ) : activeMenu ===
            "Bank Transfer Payments" ? (

            // ==================================
            // EXISTING BANK TRANSFER PAYMENTS
            //
            // Existing Admin bank transfer
            // verification remains unchanged.
            //
            // Bank transfers are not included
            // as physical cash settlements.
            // ==================================

            <BankTransferPayments />

          ) : activeMenu ===
            "Cheque Payments" ? (

            // ==================================
            // EXISTING CHEQUE PAYMENTS
            //
            // Existing Admin cheque verification
            // functionality remains unchanged.
            //
            // Cheque payments are not included
            // as physical cash settlements.
            // ==================================

            <ChequePayments />

          ) : activeMenu ===
            "Direct Sales Payments" ? (

            // ==================================
            // EXISTING DIRECT SALES PAYMENTS
            //
            // Existing direct sales bank transfer
            // and cheque verification remain
            // independently managed.
            //
            // Daily Cash Settlement does not
            // modify these payment records.
            // ==================================

            <AdminSalesBillPayment />

          ) : activeMenu ===
            "Salary Allocations" ? (

            // ==================================
            // EXISTING READ-ONLY SALARY SUMMARY
            //
            // Supports:
            //
            // - Approved employee salaries.
            // - Gross salary totals.
            // - Net salary totals.
            // - Lunch allowances.
            // - Allocated employee salaries.
            //
            // Factory Manager remains responsible
            // for salary calculations and approval.
            // ==================================

            <AdminSalarySummary />

          ) : (

            // ==================================
            // EXISTING FALLBACK CONTENT
            // ==================================

            <section className={`${cardClass} p-8 sm:p-10`}>

              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">

                <ActivePageIcon size={26} />

              </div>

              <h3 className="text-2xl font-extrabold text-[#17265B]">

                {activeMenu}

              </h3>

              <p className="mt-3 text-sm text-[#71809C]">

                This module will be connected
                to its Spring Boot API.

              </p>

              <button
                type="button"
                onClick={() =>
                  navigateTo("Batch Number Management")
                }
                className={`${primaryButton} mt-6`}
              >

                Return to Batch Number Management

                <ArrowRight size={16} />

              </button>

            </section>

          )}

        </div>

      </main>

    </div>
  );
}