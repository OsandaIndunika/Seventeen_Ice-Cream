import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Loader2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

import CoolroomStockOverview from
  "./CoolroomStockOverview";

import {
  getFactoryManagerCoolrooms,
  getFactoryManagerCoolroomStock,
} from "../services/factoryManagerCoolroomStockApi";

// =====================================================
// CONFIGURATION
//
// Existing automatic refresh interval preserved.
// =====================================================

const REFRESH_INTERVAL = 10000;

// =====================================================
// UPDATED: ADMIN READ-ONLY COOLROOM STOCK
//
// Previous dashboard:
//
// Factory Manager Dashboard
//
// Updated dashboard:
//
// Admin Dashboard
//
// Authorized role:
//
// ADMIN
//
// Updated backend API:
//
// GET /api/admin/coolroom-stock
//
// GET /api/admin/coolroom-stock/coolrooms
//
// Existing component filename and function name
// are intentionally preserved to avoid unnecessary
// changes to existing component imports.
//
// Existing API service filename:
//
// factoryManagerCoolroomStockApi.js
//
// Existing exported API functions:
//
// getFactoryManagerCoolrooms()
//
// getFactoryManagerCoolroomStock()
//
// These functions now communicate with the
// Administrator-authorized stock overview endpoints.
//
// =====================================================
// RESPONSIBILITY DISTRIBUTION
// =====================================================
//
// ADMINISTRATOR:
//
// - Production batch registration.
// - Manual product allocation.
// - Product allocation history.
// - Read-only Coolroom Stock Overview.
//
// FACTORY MANAGER:
//
// - Coolroom Management.
// - Create new empty coolrooms.
// - Transfer stock during coolroom removal.
// - Remove emptied coolrooms.
// - View coolroom transfer history.
// - View coolroom removal history.
// - Delivery vehicle stock replenishment.
// - Offer Banner Management.
//
// Existing inventory records are shared between
// these functionalities through PostgreSQL.
//
// This component does not modify inventory.
//
// Existing automatic refresh, manual refresh,
// stock filters, error handling, loading states
// and visual appearance remain unchanged.
// =====================================================

export default function FactoryManagerCoolroomStock() {

  const [coolrooms, setCoolrooms] =
    useState([]);

  const [stock, setStock] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const mountedRef = useRef(false);

  const loadingRef = useRef(false);

  const requestVersionRef = useRef(0);

  // ===================================================
  // LOAD CURRENT DATABASE INVENTORY
  //
  // Existing API function names preserved.
  //
  // Updated API requests:
  //
  // GET /api/admin/coolroom-stock/coolrooms
  //
  // GET /api/admin/coolroom-stock
  //
  // Both requests require an authenticated
  // Administrator account.
  //
  // Backend authorization remains enforced by:
  //
  // SecurityConfig.java
  //
  // FactoryManagerCoolroomStockController.java
  //
  // Existing parallel loading, duplicate request
  // prevention and stale response protection
  // remain unchanged.
  // ===================================================

  const loadData = useCallback(

    async ({ initial = false } = {}) => {

      if (
        !mountedRef.current ||
        loadingRef.current
      ) {
        return;
      }

      loadingRef.current = true;

      const version =
        ++requestVersionRef.current;

      if (initial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {

        const [
          roomData,
          stockData,
        ] = await Promise.all([

          getFactoryManagerCoolrooms(),

          getFactoryManagerCoolroomStock(),

        ]);

        if (
          !mountedRef.current ||
          version !== requestVersionRef.current
        ) {
          return;
        }

        setCoolrooms(roomData);

        setStock(stockData);

        setLastUpdated(new Date());

        setError("");

      } catch (err) {

        if (
          mountedRef.current &&
          version === requestVersionRef.current
        ) {

          setError(
            err?.message ||
            "Unable to retrieve current coolroom stock."
          );
        }

      } finally {

        if (
          mountedRef.current &&
          version === requestVersionRef.current
        ) {

          loadingRef.current = false;

          setLoading(false);

          setRefreshing(false);
        }
      }
    },

    []
  );

  // ===================================================
  // INITIAL LOADING AND AUTOMATIC REFRESH
  //
  // Existing 10-second refresh interval preserved.
  //
  // Refreshes only while the page is visible.
  //
  // Also refreshes when:
  //
  // - Browser window regains focus.
  // - Browser tab becomes visible.
  //
  // When the Factory Manager creates or removes
  // coolrooms, updated inventory information
  // becomes available after refreshing.
  //
  // When the Factory Manager transfers stock
  // between coolrooms during removal, the updated
  // storage locations become visible here.
  //
  // When products are allocated by Administrator
  // or transferred to delivery vehicles by Factory
  // Manager, the updated stock quantities are
  // retrieved through the same existing API.
  //
  // Existing cleanup and request version handling
  // remain unchanged.
  // ===================================================

  useEffect(() => {

    mountedRef.current = true;

    void loadData({ initial: true });

    function refreshWhenVisible() {

      if (
        document.visibilityState === "visible"
      ) {

        void loadData();
      }
    }

    const interval = window.setInterval(

      refreshWhenVisible,

      REFRESH_INTERVAL
    );

    window.addEventListener(
      "focus",
      refreshWhenVisible
    );

    document.addEventListener(
      "visibilitychange",
      refreshWhenVisible
    );

    return () => {

      mountedRef.current = false;

      loadingRef.current = false;

      requestVersionRef.current += 1;

      window.clearInterval(interval);

      window.removeEventListener(
        "focus",
        refreshWhenVisible
      );

      document.removeEventListener(
        "visibilitychange",
        refreshWhenVisible
      );
    };

  }, [loadData]);

  // ===================================================
  // MANUAL REFRESH
  //
  // Existing manual refresh functionality preserved.
  //
  // Used by:
  //
  // - CoolroomStockOverview refresh button.
  // - Error retry button.
  // ===================================================

  const handleRefresh = useCallback(

    async () => {

      await loadData();
    },

    [loadData]
  );

  // ===================================================
  // INITIAL LOADING SCREEN
  //
  // Existing loading animation and styling preserved.
  // ===================================================

  if (loading) {

    return (

      <div className="flex min-h-[350px] items-center justify-center rounded-2xl border border-gray-200 bg-white p-8">

        <div className="text-center">

          <Loader2
            size={36}
            className="mx-auto mb-4 animate-spin text-[#3654FF]"
          />

          <p className="font-semibold text-[#17265B]">

            Loading coolroom stock...

          </p>

          <p className="mt-2 text-sm text-gray-500">

            Retrieving current factory inventory
            and production batch details.

          </p>

        </div>

      </div>
    );
  }

  // ===================================================
  // RENDER ADMIN READ-ONLY COOLROOM STOCK
  //
  // Existing page layout and styling preserved.
  //
  // This component is now intended to be rendered
  // inside AdminDashboard.jsx.
  //
  // No stock modification controls are introduced.
  //
  // Coolroom creation, removal and relocation remain
  // inside the separate Factory Manager Coolroom
  // Management component.
  // ===================================================

  return (

    <div className="space-y-6">

      {/* UPDATED ADMIN READ-ONLY INVENTORY INFORMATION */}

      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">

        <ShieldCheck
          size={23}
          className="mt-0.5 shrink-0 text-[#3654FF]"
        />

        <div className="flex-1">

          <p className="font-bold text-[#17265B]">

            Read-only Coolroom Inventory

          </p>

          {/* UPDATED RESPONSIBILITY INFORMATION */}

          <p className="mt-1 text-sm leading-relaxed text-blue-800">

            Coolroom creation, removal and stock relocation
            during coolroom removal are managed by the
            Factory Manager. Production batch registration
            and finished product allocation remain under
            the Administrator.

          </p>

          <p className="mt-2 text-sm leading-relaxed text-blue-800">

            View current coolroom stock, product types,
            flavours, batch numbers, manufacturing
            dates, expiry dates and stored quantities.

          </p>

          <p className="mt-2 text-xs text-blue-700">

            Stock automatically refreshes every
            10 seconds while this page is visible.

          </p>

          {lastUpdated && (

            <p className="mt-2 text-xs font-medium text-blue-700">

              Last updated:{" "}

              {lastUpdated.toLocaleString(
                "en-LK",
                {
                  timeZone: "Asia/Colombo",
                }
              )}

            </p>
          )}

        </div>

      </div>

      {/* EXISTING DATA RETRIEVAL ERROR */}

      {error && (

        <div
          role="alert"
          className="flex flex-wrap items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
        >

          <AlertCircle
            size={22}
            className="mt-0.5 shrink-0"
          />

          <div className="flex-1">

            <p className="font-semibold">

              Unable to refresh coolroom stock

            </p>

            <p className="mt-1 text-sm">

              {error}

            </p>

            <p className="mt-2 text-xs">

              {lastUpdated
                ? "Displayed stock may be outdated."
                : "Current inventory has not yet been retrieved."}

            </p>

          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50"
          >

            <RefreshCw

              size={15}

              className={
                refreshing ? "animate-spin" : ""
              }

            />

            Retry

          </button>

        </div>
      )}

      {/* REUSE EXISTING COOLROOM STOCK OVERVIEW

          Existing component:

          CoolroomStockOverview.jsx

          Existing props:

          coolrooms
          stock
          refreshing
          onRefresh

          All existing stock display, product filters,
          flavour filters, coolroom filters, batch
          information and expiry status indicators
          remain unchanged.

          No changes to the existing shared
          CoolroomStockOverview component are required
          for this dashboard transfer.

      */}

      {lastUpdated && (

        <CoolroomStockOverview

          coolrooms={coolrooms}

          stock={stock}

          refreshing={refreshing}

          onRefresh={handleRefresh}

        />

      )}

    </div>
  );
}