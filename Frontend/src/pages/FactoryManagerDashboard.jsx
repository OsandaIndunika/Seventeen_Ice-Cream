import { useState } from "react";

import {
  LayoutDashboard,
  Warehouse,
  Truck,
  LogOut,
  X,
  ShieldCheck,
  Fingerprint,
  IceCreamCone,
  CalendarCheck2,
  ArrowRight,
  Menu,
  ChevronRight,
  UtensilsCrossed,
  Wallet,
  Images,
} from "lucide-react";

// =====================================================
// EXISTING EMPLOYEE MANAGEMENT COMPONENTS
//
// All existing employee management functionality
// remains unchanged.
// =====================================================

import FingerprintManagement from
  "../components/FingerprintManagement";

import FactoryLunchManagement from
  "../components/FactoryLunchManagement";

import PayrollManagement from
  "../components/PayrollManagement";

import FactoryLeaveManagement from
  "../components/FactoryLeaveManagement";

// =====================================================
// UPDATED: FACTORY MANAGER COOLROOM MANAGEMENT
//
// Previously available inside:
//
// AdminDashboard.jsx
//
// Now available inside:
//
// FactoryManagerDashboard.jsx
//
// Existing component filename:
//
// AdminCoolroomManagement.jsx
//
// Existing component name is intentionally preserved
// for compatibility with existing frontend imports.
//
// Factory Manager can:
//
// 1. View registered factory coolrooms.
// 2. Create new empty coolrooms.
// 3. View operational coolroom inventory.
// 4. Retrieve coolroom removal previews.
// 5. View existing production batch stock.
// 6. Relocate products between active coolrooms.
// 7. Confirm completed physical stock relocation.
// 8. Safely remove existing coolrooms.
// 9. View coolroom transfer history.
// 10. View coolroom removal history.
//
// Existing backend:
//
// AdminCoolroomManagementController.java
// AdminCoolroomManagementService.java
//
// Existing API service:
//
// adminCoolroomApi.js
//
// Existing API endpoints:
//
// /api/admin/coolrooms
// /api/admin/coolrooms/**
//
// Updated authorized role:
//
// FACTORY_MANAGER
//
// IMPORTANT:
//
// Factory Manager does not register production
// batches or allocate newly manufactured products.
//
// Production batch registration and manual product
// allocation remain Administrator responsibilities.
//
// Existing stock quantities and production batch
// identities are preserved during relocation.
//
// Coolroom removal uses soft deletion.
//
// The dedicated Coolroom Stock Overview is now
// available in AdminDashboard.jsx.
// =====================================================

import AdminCoolroomManagement from
  "../components/AdminCoolroomManagement";

// =====================================================
// UPDATED: FACTORY MANAGER OFFER BANNER MANAGEMENT
//
// Previously available inside:
//
// AdminDashboard.jsx
//
// Now available inside:
//
// FactoryManagerDashboard.jsx
//
// Existing component filename:
//
// AdminBannerManagement.jsx
//
// Existing component name is intentionally preserved.
//
// Factory Manager can:
//
// 1. Upload new promotional banners.
// 2. Enter banner titles and descriptions.
// 3. Configure image alternative text.
// 4. Configure promotional start and end dates.
// 5. Configure promotional buttons.
// 6. Configure homepage display order.
// 7. Activate or deactivate promotional banners.
// 8. Edit existing banner information.
// 9. Replace existing promotional images.
// 10. Remove offer banners.
// 11. View banner summary statistics.
// 12. Preview currently published homepage banners.
//
// Existing supporting components:
//
// BannerPreview.jsx
// BannerUploadForm.jsx
// BannerManagementTable.jsx
//
// Existing API service:
//
// adminBannerApi.js
//
// Existing backend:
//
// AdminOfferBannerController.java
// OfferBannerService.java
// OfferBannerRepository.java
//
// Existing management API:
//
// /api/admin/banners
// /api/admin/banners/**
//
// Updated authorized role:
//
// FACTORY_MANAGER
//
// Public homepage API:
//
// /api/public/banners
// /api/public/banners/{bannerId}/image
//
// Public banner viewing remains unchanged.
//
// Publishing an offer banner does not independently
// modify wholesale prices, retail prices, production
// quantities, stock or customer payment information.
// =====================================================

import AdminBannerManagement from
  "../components/AdminBannerManagement";

// =====================================================
// REMOVED FROM FACTORY MANAGER DASHBOARD
//
// FactoryManagerCoolroomStock.jsx
//
// The dedicated read-only Coolroom Stock Overview
// has been transferred into AdminDashboard.jsx.
//
// Do not delete the original component file.
//
// Factory Manager retains operational stock access
// required for Coolroom Management and Delivery
// Management through their authorized APIs.
// =====================================================

// =====================================================
// EXISTING FACTORY DELIVERY VEHICLE STOCK MANAGEMENT
//
// Original inventory tables:
//
// public.delivery_vehicles
// public.vehicle_stock
// public.vehicle_batch_stock
// public.product_batches
// public.coolroom_batch_stock
// public.factory_vehicle_stock_transfers
//
// Existing delivery vehicles:
//
// LA-2398
// LA-2099
//
// Factory Manager can:
//
// - View original remaining vehicle inventory.
// - View product names, sizes and flavours.
// - View original production batch allocations.
// - View physical, reserved and available quantities.
// - Identify inventory reconciliation errors.
// - View low-stock alerts below 15 units.
// - View available coolroom stock.
// - Replenish existing delivery vehicles.
// - View transfer history.
//
// Supports existing registered coolrooms.
//
// Backend:
//
// /api/factory-manager/delivery/**
//
// Actual inventory operations are delegated to
// FactoryDeliveryManagement and its API service.
//
// Production stock is allocated into coolrooms
// by the Administrator.
//
// Existing Factory Manager delivery functionality
// remains unchanged.
// =====================================================

import FactoryDeliveryManagement from
  "../components/FactoryDeliveryManagement";

// =====================================================
// SEVENTEEN ICE CREAM THEME
//
// Existing theme preserved.
// =====================================================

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

// =====================================================
// EXISTING SHARED STYLES
//
// Retained for existing placeholder pages.
// =====================================================

const primaryButton =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 text-xs " +
  "font-bold text-white shadow-sm transition " +
  "hover:bg-[#2845E5] disabled:cursor-not-allowed " +
  "disabled:opacity-50";

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] " +
  "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";

// =====================================================
// UPDATED FACTORY MANAGER DASHBOARD
//
// MANAGEMENT SECTIONS:
//
// 1. Coolroom Management.
// 2. Offer Banner Management.
// 3. Fingerprint Management.
// 4. Lunch Management.
// 5. Leave Management.
// 6. Payroll Management.
// 7. Delivery Management.
//
// EXISTING FUNCTIONALITY PRESERVED:
//
// - Dashboard navigation.
// - Mobile sidebar.
// - Authenticated manager information.
// - Dynamic page descriptions.
// - Dynamic page icons.
// - Delivery component state preservation.
// - Existing employee management.
// - Existing logout functionality.
//
// RESPONSIBILITY DISTRIBUTION:
//
// ADMIN:
//
// - Production batch registration.
// - Manual finished product allocation.
// - Dedicated Coolroom Stock Overview.
// - Price management.
// - Sales monitoring.
// - Payment verification.
//
// FACTORY_MANAGER:
//
// - Coolroom creation and removal.
// - Coolroom stock relocation.
// - Offer Banner Management.
// - Employee attendance.
// - Lunch Management.
// - Leave Management.
// - Payroll Management.
// - Delivery vehicle replenishment.
//
// No database operations are performed directly
// inside this dashboard.
//
// All actual database operations remain delegated
// to the corresponding management components and
// Spring Boot backend services.
// =====================================================

export default function FactoryManagerDashboard({
  user,
  onLogout,
}) {

  // ===================================================
  // ACTIVE MENU
  //
  // UPDATED:
  //
  // Coolroom Management replaces the previous
  // dedicated Coolroom Stock page as the default
  // Factory Manager dashboard section.
  // ===================================================

  const [activeMenu, setActiveMenu] =
    useState("Coolroom Management");

  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  // ===================================================
  // PRESERVE DELIVERY COMPONENT STATE
  //
  // Mount FactoryDeliveryManagement when the
  // manager first opens the Delivery section.
  //
  // Once mounted, keep the component mounted
  // while switching dashboard sections.
  //
  // Preserves:
  //
  // - Selected delivery vehicle.
  // - Selected source coolroom.
  // - Selected product and flavour.
  // - Selected production batch.
  // - Transfer quantity.
  // - Search filters.
  // - Inventory reconciliation information.
  // - Pending transfer UUID.
  // - Transfer notifications.
  //
  // Existing functionality preserved.
  // ===================================================

  const [deliveryMounted, setDeliveryMounted] =
    useState(false);

  // ===================================================
  // ACTIVE MANAGEMENT SECTIONS
  //
  // Coolroom Management is mounted when its
  // corresponding menu item is selected.
  //
  // Offer Banner Management is mounted when its
  // corresponding menu item is selected.
  //
  // Delivery Management remains mounted after
  // its first visit, preserving existing transfer
  // operations and component state.
  // ===================================================

  const isCoolroomActive =
    activeMenu === "Coolroom Management";

  const isBannerActive =
    activeMenu === "Offer Banner Management";

  const isDeliveryActive =
    activeMenu === "Delivery";

  // ===================================================
  // EXISTING AUTHENTICATED MANAGER INFORMATION
  // ===================================================

  const managerName =
    user?.fullName || "Factory Manager";

  // ===================================================
  // UPDATED SIDEBAR MENU
  //
  // REMOVED:
  //
  // Coolroom Stock.
  //
  // ADDED:
  //
  // Coolroom Management.
  // Offer Banner Management.
  //
  // All other existing menu items and their
  // relative ordering remain unchanged.
  // ===================================================

  const menuItems = [

    // ===============================================
    // NEW: FACTORY MANAGER COOLROOM MANAGEMENT
    // ===============================================

    {
      name: "Coolroom Management",
      icon: Warehouse,
    },

    // ===============================================
    // NEW: FACTORY MANAGER OFFER BANNER MANAGEMENT
    // ===============================================

    {
      name: "Offer Banner Management",
      icon: Images,
    },

    // ===============================================
    // EXISTING FINGERPRINT MANAGEMENT
    // ===============================================

    {
      name: "Fingerprint Management",
      icon: Fingerprint,
    },

    // ===============================================
    // EXISTING LUNCH MANAGEMENT
    // ===============================================

    {
      name: "Lunch Management",
      icon: UtensilsCrossed,
    },

    // ===============================================
    // EXISTING LEAVE MANAGEMENT
    // ===============================================

    {
      name: "Leave Management",
      icon: CalendarCheck2,
    },

    // ===============================================
    // EXISTING PAYROLL MANAGEMENT
    // ===============================================

    {
      name: "Payroll Management",
      icon: Wallet,
    },

    // ===============================================
    // EXISTING DELIVERY MANAGEMENT
    // ===============================================

    {
      name: "Delivery",
      icon: Truck,
    },
  ];

  // ===================================================
  // NAVIGATION HANDLER
  //
  // Delivery Management mounts only once
  // when first opened.
  //
  // Switching dashboard sections does not
  // destroy pending delivery inventory operations.
  //
  // Existing mobile navigation preserved.
  // ===================================================

  function navigateTo(menuName) {

    if (menuName === "Delivery") {

      setDeliveryMounted(true);
    }

    setActiveMenu(menuName);

    setMobileMenuOpen(false);
  }

  // ===================================================
  // CURRENT PAGE DESCRIPTION
  //
  // Updated descriptions:
  //
  // Coolroom Management.
  // Offer Banner Management.
  //
  // All other existing descriptions preserved.
  // ===================================================

  const pageDescription =
    activeMenu === "Fingerprint Management"

      ? "Employee attendance, fingerprint registration and sensor management"

      : activeMenu === "Lunch Management"

      ? "Daily employee lunch choices and factory meal preparation"

      : activeMenu === "Leave Management"

      ? "Employee leave requests, Factory Manager approval and upcoming absences"

      : activeMenu === "Payroll Management"

      ? "Monthly salary calculation, verification and Factory Manager approval"

      : activeMenu === "Delivery"

      ? "Monitor original vehicle stock, product sizes, production batches, reserved and available quantities, low-stock alerts, inventory reconciliation and coolroom replenishment"

      : activeMenu === "Coolroom Management"

      ? "Register factory coolrooms, monitor operational inventory, relocate existing stock between active coolrooms and safely remove coolrooms"

      : activeMenu === "Offer Banner Management"

      ? "Upload promotional banners, schedule offers, edit images, manage publication and display order, and preview public homepage promotions"

      : "Factory operations and management";

  // ===================================================
  // ACTIVE PAGE ICON
  //
  // Existing dynamic icon functionality preserved.
  //
  // Warehouse:
  // Coolroom Management.
  //
  // Images:
  // Offer Banner Management.
  // ===================================================

  const ActivePageIcon =
    menuItems.find(
      (item) => item.name === activeMenu
    )?.icon || LayoutDashboard;

  // ===================================================
  // RENDER DASHBOARD
  // ===================================================

  return (
    <div
      className="min-h-screen text-[#17265B] md:flex"
      style={{
        backgroundColor: THEME.cream,
      }}
    >

      {/* =================================================
          EXISTING MOBILE SIDEBAR OVERLAY
          ================================================= */}

      {mobileMenuOpen && (

        <div
          className="fixed inset-0 z-40 bg-[#17265B]/50 md:hidden"
          onClick={() =>
            setMobileMenuOpen(false)
          }
        />

      )}

      {/* =================================================
          EXISTING SEVENTEEN SIDEBAR
          ================================================= */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 transform flex-col bg-[#17265B] text-white shadow-xl transition-transform duration-300 md:sticky md:top-0 md:h-screen md:translate-x-0 md:shadow-none ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full"
        }`}
      >

        {/* =================================================
            EXISTING BRAND
            ================================================= */}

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
              className="rounded-lg p-2 text-white/80 hover:bg-white/10 md:hidden"
              aria-label="Close menu"
            >

              <X size={19} />

            </button>

          </div>

          <div className="mt-6 rounded-xl border border-white/10 bg-white/10 px-4 py-3">

            <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-200">

              Management Portal

            </p>

            <p className="mt-1 text-sm font-bold">

              Factory Operations

            </p>

          </div>

        </div>

        {/* =================================================
            UPDATED SIDEBAR NAVIGATION

            Coolroom Management and Offer Banner
            Management are now available.

            The dedicated Coolroom Stock menu has
            been removed.

            Existing navigation styling preserved.
            ================================================= */}

        <div className="flex-1 overflow-y-auto px-3 py-6">

          <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/70">

            Main Navigation

          </p>

          <nav className="space-y-1.5">

            {menuItems.map(
              ({ name, icon: Icon }) => {

                const isActive =
                  activeMenu === name;

                return (

                  <button
                    key={name}
                    type="button"
                    onClick={() =>
                      navigateTo(name)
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

                      {name}

                    </span>

                    {isActive && (

                      <ChevronRight
                        size={15}
                        className="text-white/80"
                      />

                    )}

                  </button>

                );
              }
            )}

          </nav>

          {/* =================================================
              EXISTING SIDEBAR FOOTER
              ================================================= */}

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
              management workspace.

            </p>

          </div>

        </div>

        {/* =================================================
            EXISTING USER ACCOUNT AND LOGOUT

            Authentication and logout functionality
            remain unchanged.
            ================================================= */}

        <div className="border-t border-white/10 p-4">

          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3654FF] font-bold text-white">

              {managerName.charAt(0).toUpperCase()}

            </div>

            <div className="min-w-0">

              <p className="truncate text-xs font-bold">

                {managerName}

              </p>

              <p className="mt-1 text-[10px] text-blue-200">

                Factory Manager

              </p>

            </div>

          </div>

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

      {/* =================================================
          MAIN WORKSPACE
          ================================================= */}

      <main className="min-w-0 flex-1">

        {/* =================================================
            EXISTING TOP NAVIGATION
            ================================================= */}

        <header className="sticky top-0 z-30 border-b border-[#E5EAF5] bg-white/95 px-4 py-4 shadow-sm backdrop-blur-md sm:px-6 lg:px-8">

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div className="flex min-w-0 items-center gap-3">

              <button
                type="button"
                onClick={() =>
                  setMobileMenuOpen(true)
                }
                className="rounded-xl border border-[#E5EAF5] p-2.5 text-[#17265B] hover:bg-[#EDF1FF] md:hidden"
                aria-label="Open navigation"
              >

                <Menu size={20} />

              </button>

              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF] sm:flex">

                <ActivePageIcon size={22} />

              </div>

              <div className="min-w-0">

                <p className="truncate text-sm font-extrabold text-[#17265B] sm:text-base">

                  {activeMenu}

                </p>

                <p className="mt-1 text-[11px] text-[#71809C]">

                  {pageDescription}

                </p>

              </div>

            </div>

            <div className="flex items-center gap-3">

              <div className="hidden text-right sm:block">

                <p className="text-xs font-bold text-[#17265B]">

                  {managerName}

                </p>

                <p className="mt-1 text-[10px] uppercase tracking-wide text-[#71809C]">

                  Factory Manager

                </p>

              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3654FF] text-sm font-bold text-white">

                {managerName.charAt(0).toUpperCase()}

              </div>

            </div>

          </div>

        </header>

        {/* =================================================
            NEW: FACTORY MANAGER COOLROOM MANAGEMENT

            Transferred from AdminDashboard.jsx.

            Existing management component:

            AdminCoolroomManagement.jsx

            Existing backend:

            AdminCoolroomManagementController.java
            AdminCoolroomManagementService.java

            Existing API service:

            adminCoolroomApi.js

            Authorized role:

            FACTORY_MANAGER

            SUPPORTED OPERATIONS:

            - View registered factory coolrooms.
            - Register new empty coolrooms.
            - View operational inventory summaries.
            - View current batch-based inventory.
            - View coolroom removal previews.
            - Select active destination coolrooms.
            - Relocate complete source stock.
            - Confirm physical stock relocation.
            - Safely remove existing coolrooms.
            - View relocation history.
            - View removal history.

            INVENTORY PRESERVATION:

            Existing production batch identities,
            manufactured quantities, manufacturing
            dates and expiry dates remain unchanged.

            Existing allocation history is preserved.

            Coolroom removal uses the existing
            transactional stock relocation and soft
            deletion functionality.

            ADMIN RESPONSIBILITIES:

            Production batch registration and manual
            finished product allocation remain under
            the Administrator.

            The dedicated Coolroom Stock Overview
            remains available in AdminDashboard.jsx.

            Factory Manager retains operational
            stock information necessary for safely
            managing and removing coolrooms.

            COMPONENT LIFECYCLE:

            This component is mounted only when the
            Coolroom Management section is selected.

            Returning to this section loads current
            management information from the backend.

            ================================================= */}

        {isCoolroomActive && (

          <div
            key="factory-manager-coolroom-management"
            className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8"
          >

            <AdminCoolroomManagement />

          </div>

        )}

        {/* =================================================
            NEW: FACTORY MANAGER OFFER BANNER MANAGEMENT

            Transferred from AdminDashboard.jsx.

            Existing management component:

            AdminBannerManagement.jsx

            Supporting components:

            BannerPreview.jsx
            BannerUploadForm.jsx
            BannerManagementTable.jsx

            Existing API service:

            adminBannerApi.js

            Existing backend:

            AdminOfferBannerController.java
            OfferBannerService.java
            OfferBannerRepository.java

            Authorized role:

            FACTORY_MANAGER

            MANAGEMENT TABS:

            1. Add Banner.

            2. Manage Banners.

            3. Homepage Preview.

            SUPPORTED OPERATIONS:

            - Upload new promotional images.
            - Create seasonal promotional banners.
            - Enter promotional titles and descriptions.
            - Configure alternative image text.
            - Configure promotional buttons.
            - Set promotional start and end dates.
            - Update homepage display order.
            - Edit existing banners.
            - Replace existing images.
            - Activate and deactivate banners.
            - Soft remove promotional banners.
            - View currently published homepage banners.
            - View banner summary statistics.

            EXISTING IMAGE VALIDATION:

            JPEG, PNG and supported WebP images.

            Maximum upload size:

            5 MB.

            Maximum image dimensions:

            4096 x 4096 pixels.

            Existing image format and decoded image
            validation remain inside the relevant
            frontend and backend components.

            PUBLIC HOMEPAGE:

            Existing public homepage API remains
            unchanged.

            Only enabled banners within their
            promotional date ranges are published.

            Promotional dates follow:

            Asia/Colombo.

            No prices, product quantities, production
            batches or payment records are modified
            by banner publication.

            COMPONENT LIFECYCLE:

            This component is mounted only when
            Offer Banner Management is selected.

            Existing public preview refresh behavior
            is handled inside the banner component.

            No duplicate polling timer is introduced
            inside FactoryManagerDashboard.jsx.

            ================================================= */}

        {isBannerActive && (

          <div
            key="factory-manager-offer-banner-management"
            className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8"
          >

            <AdminBannerManagement />

          </div>

        )}

        {/* =================================================
            EXISTING FACTORY DELIVERY STOCK MANAGEMENT

            A single FactoryDeliveryManagement component
            is mounted on the first Delivery visit.

            It remains mounted when switching between:

            - Coolroom Management.
            - Offer Banner Management.
            - Fingerprint Management.
            - Lunch Management.
            - Leave Management.
            - Payroll Management.

            Existing delivery state is preserved.

            ORIGINAL INVENTORY TABLES:

            public.delivery_vehicles

            public.vehicle_stock

            public.vehicle_batch_stock

            public.product_batches

            public.coolroom_batch_stock

            public.factory_vehicle_stock_transfers

            ORIGINAL DATABASE RELATIONSHIPS:

            delivery_vehicles.id
                =
            vehicle_stock.vehicle_id

            vehicle_stock.id
                =
            vehicle_batch_stock.vehicle_stock_id

            vehicle_batch_stock.batch_id
                =
            product_batches.id

            COOLROOM INTEGRATION:

            Stock allocated by the Administrator
            through Product Allocation becomes
            available to Delivery Management because
            both modules use the shared factory
            inventory database.

            Coolrooms created by the Factory Manager
            remain available through the existing
            delivery stock service when active.

            Removed coolrooms remain excluded from
            available stock transfer destinations
            according to backend validation.

            Delivery Management handles:

            - Original vehicle inventory.
            - Physical stock quantities.
            - Production batch quantities.
            - Reserved and available quantities.
            - Low-stock alerts.
            - Inventory reconciliation warnings.
            - Coolroom-to-vehicle transfers.
            - Pending transfer UUIDs.
            - Automatic stock refresh.
            - Transfer history.

            No independent inventory calculations
            are performed inside this dashboard.

            No daily stock reset.

            No duplicate Delivery component.

            No delivery shift token required.

            No Sales Manager vehicle session required.

            Existing delivery functionality preserved.

            ================================================= */}

        {deliveryMounted && (

          <div
            key="factory-delivery-management"
            hidden={!isDeliveryActive}
            className={`mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8 ${
              isDeliveryActive ? "" : "hidden"
            }`}
          >

            <FactoryDeliveryManagement />

          </div>

        )}

        {/* =================================================
            EXISTING EMPLOYEE MANAGEMENT SECTIONS

            Coolroom Management, Offer Banner Management
            and Delivery components are rendered
            separately above.

            All employee management components retain
            their original rendering behavior.
            ================================================= */}

        {activeMenu === "Fingerprint Management" ? (

          /* =============================================
             EXISTING FINGERPRINT MANAGEMENT

             Existing employee registration,
             fingerprint enrollment, attendance
             reporting and outlet shift reporting
             functionality remains unchanged.
             ============================================= */

          <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">

            <div className="mb-6 overflow-hidden rounded-[24px] bg-[#17265B] px-6 py-7 text-white sm:px-8">

              <div className="flex flex-wrap items-center justify-between gap-5">

                <div>

                  <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-blue-100">

                    <Fingerprint size={14} />

                    Employee Attendance System

                  </div>

                  <h2 className="text-2xl font-extrabold sm:text-3xl">

                    Fingerprint & Attendance

                  </h2>

                  <p className="mt-3 max-w-xl text-xs leading-6 text-blue-100/80 sm:text-sm">

                    Register employees, manage sensor
                    fingerprints, and monitor employee
                    check-in, checkout and working hours.

                  </p>

                </div>

                <div className="hidden h-20 w-20 items-center justify-center rounded-[24px] bg-white/10 lg:flex">

                  <Fingerprint
                    size={42}
                    className="text-blue-200"
                  />

                </div>

              </div>

            </div>

            <FingerprintManagement />

          </div>

        ) : activeMenu === "Lunch Management" ? (

          /* =============================================
             EXISTING DAILY LUNCH MANAGEMENT

             Existing employee lunch selection,
             daily meal preparation and lunch
             reporting functionality preserved.
             ============================================= */

          <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">

            <FactoryLunchManagement />

          </div>

        ) : activeMenu === "Leave Management" ? (

          /* =============================================
             EXISTING FACTORY MANAGER LEAVE MANAGEMENT

             Existing functionality:

             - View employee leave requests.
             - Approve pending leave requests.
             - Reject pending leave requests.
             - View upcoming approved leaves.

             No changes to leave authorization.
             ============================================= */

          <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">

            <FactoryLeaveManagement />

          </div>

        ) : activeMenu === "Payroll Management" ? (

          /* =============================================
             EXISTING FACTORY MANAGER PAYROLL

             Calculate -> Generate -> Verify -> Approve.

             Existing salary calculation, attendance,
             overtime, lunch allowance, EPF, ETF
             and payroll approval remain unchanged.
             ============================================= */

          <div className="mx-auto max-w-[1600px] p-4 sm:p-6 lg:p-8">

            <PayrollManagement />

          </div>

        ) : (
          isCoolroomActive ||
          isBannerActive ||
          isDeliveryActive
        ) ? (

          /* =============================================
             COOLROOM MANAGEMENT, OFFER BANNER
             MANAGEMENT AND DELIVERY MANAGEMENT

             These three management components are
             already rendered separately above.

             Return null here to prevent mounting
             duplicate copies of these components.

             Coolroom Management:

             Mounted only when its menu is active.

             Offer Banner Management:

             Mounted only when its menu is active.

             Delivery Management:

             Remains mounted after the first visit
             to preserve existing delivery state,
             pending transfers and operation UUIDs.

             No duplicate inventory components.

             No duplicate banner components.

             No additional polling instances for
             the same component.
             ============================================= */

          null

        ) : (

          /* =============================================
             EXISTING PLACEHOLDER PAGES

             Fallback functionality retained.

             UPDATED:

             Back button returns to the new
             Coolroom Management default page.
             ============================================= */

          <section className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">

            <div className={`${cardClass} p-8 sm:p-10`}>

              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">

                <LayoutDashboard size={26} />

              </div>

              <h2 className="text-2xl font-extrabold text-[#17265B]">

                {activeMenu}

              </h2>

              <p className="mt-3 text-sm text-[#71809C]">

                This section is not implemented yet.

              </p>

              <button
                type="button"
                onClick={() =>
                  navigateTo("Coolroom Management")
                }
                className={`${primaryButton} mt-6`}
              >

                Back to Coolroom Management

                <ArrowRight size={16} />

              </button>

            </div>

          </section>

        )}

      </main>

    </div>
  );
}