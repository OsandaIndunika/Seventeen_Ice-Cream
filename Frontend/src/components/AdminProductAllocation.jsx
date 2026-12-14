
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Boxes,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  PackageCheck,
  Snowflake,
  ClipboardList,
  Info,
} from "lucide-react";

import ProductAllocationForm from "./ProductAllocationForm";

import ProductAllocationHistory from "./ProductAllocationHistory";

// =====================================================
// PRODUCT ALLOCATION API
//
// Coolroom creation, removal and stock relocation
// are handled separately by the Factory Manager.
//
// Administrators retain access to:
//
// 1. Registered production batches.
// 2. Active destination coolrooms.
// 3. Manual product allocation.
// 4. Existing allocation history.
// 5. Current stock information through the
//    separate Coolroom Stock Overview page.
// =====================================================

import {
  getAllocationProducts,
  getProductionBatches,
  getCoolrooms,
  createProductAllocation,
  getAllocationHistory,
  getCoolroomStock,
} from "../services/productAllocationApi";

// =====================================================
// HELPERS
// =====================================================

function requireArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(
      `Invalid ${label} response received from server.`
    );
  }

  return value;
}

function errorMessage(error, fallback) {
  return error?.message || fallback;
}

// =====================================================
// FORMAT QUANTITIES
//
// Missing historical quantities remain unknown.
// Do not convert NULL quantities into zero.
// =====================================================

function formatQuantity(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString("en-LK")
    : "—";
}

// =====================================================
// MAIN ADMIN PRODUCT ALLOCATION COMPONENT
//
// Batch registration is handled separately through:
//
// AdminBatchNumberManagement.jsx
// BatchRegistrationForm.jsx
// BatchNumberHistory.jsx
//
// This component handles:
//
// 1. Loading available registered production batches.
// 2. Manual product allocation.
// 3. Loading active destination coolrooms.
// 4. Refreshing current coolroom stock information.
// 5. Completed allocation history.
//
// Coolroom creation, removal and stock relocation
// are assigned exclusively to the Factory Manager.
//
// The Administrator's separate read-only
// Coolroom Stock Overview remains unchanged.
//
// No batch numbers, manufacturing dates or expiry
// dates are entered again in this component.
// =====================================================

export default function AdminProductAllocation() {

  // ===================================================
  // DATABASE DATA
  // ===================================================

  const [products, setProducts] = useState([]);

  const [batches, setBatches] = useState([]);

  const [coolrooms, setCoolrooms] = useState([]);

  const [allocations, setAllocations] = useState([]);

  // Retain existing stock response storage without
  // displaying a separate Coolroom Stock tab.

  const [, setStock] = useState([]);

  // ===================================================
  // UI STATES
  // ===================================================

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const [dataReady, setDataReady] = useState(false);

  const [activeTab, setActiveTab] =
    useState("allocation");

  const [error, setError] = useState("");

  const [allocationError, setAllocationError] =
    useState("");

  const [success, setSuccess] = useState(null);

  const [lastUpdated, setLastUpdated] =
    useState(null);

  // ===================================================
  // REQUEST MANAGEMENT
  // ===================================================

  const mountedRef = useRef(false);

  const loadVersionRef = useRef(0);

  const submitLockRef = useRef(false);

  const loadingRef = useRef(false);

  // ===================================================
  // LOAD ALL PRODUCT ALLOCATION DATA
  //
  // Production batches are registered separately
  // through Batch Number Management.
  //
  // Existing API:
  //
  // GET /api/admin/sorting/batches
  //
  // Returns eligible batches containing:
  //
  // batchId
  // batchNumber
  // productId
  // productName
  // flavour
  // manufacturingDate
  // expiryDate
  // manufacturedQuantity
  // unallocatedQuantity
  // availableQuantity
  //
  // The availableQuantity field remains compatible
  // with the existing ProductAllocationForm.
  //
  // The backend excludes expired batches and batches
  // without valid dates or available production stock.
  //
  // Active destination coolrooms are retrieved from
  // the existing Product Allocation API.
  //
  // Newly created coolrooms become available after
  // refreshing this data.
  //
  // Removed or deactivated coolrooms must not appear
  // in the destination coolroom dropdown.
  //
  // No Factory Manager-only coolroom management
  // API is called by this component.
  // ===================================================

  const loadData = useCallback(
    async ({ initial = false } = {}) => {

      if (!mountedRef.current) {
        return false;
      }

      const version = ++loadVersionRef.current;

      loadingRef.current = true;

      if (initial) {

        setLoading(true);

      } else {

        setRefreshing(true);
      }

      setError("");

      try {

        // ===============================================
        // RETRIEVE EXISTING DATABASE INFORMATION
        // ===============================================

        const [
          productData,
          batchData,
          coolroomData,
          allocationData,
          stockData,
        ] = await Promise.all([

          getAllocationProducts(),

          getProductionBatches(),

          getCoolrooms(),

          getAllocationHistory(),

          getCoolroomStock(),

        ]);

        // ===============================================
        // VALIDATE PRODUCT CATALOGUE
        // ===============================================

        const nextProducts = requireArray(
          productData,
          "product catalogue"
        );

        // ===============================================
        // VALIDATE REGISTERED PRODUCTION BATCHES
        //
        // Keep existing response fields.
        //
        // Support unallocatedQuantity without
        // breaking availableQuantity.
        //
        // Missing historical manufactured quantities
        // remain NULL.
        // ===============================================

        const nextBatches = requireArray(
          batchData,
          "production batch"
        ).map((batch) => ({

          ...batch,

          manufacturedQuantity:
            batch.manufacturedQuantity ?? null,

          unallocatedQuantity:
            batch.unallocatedQuantity ??
            batch.availableQuantity ??
            null,

          availableQuantity:
            batch.availableQuantity ??
            batch.unallocatedQuantity ??
            null,

        }));

        // ===============================================
        // VALIDATE ACTIVE COOLROOM DATA
        //
        // The backend already returns active rooms.
        //
        // This additional frontend filter prevents
        // explicitly inactive rooms from appearing
        // in the Product Allocation dropdown.
        //
        // Existing response compatibility preserved
        // when the active property is not supplied.
        //
        // Historical allocation records are not
        // filtered using this list.
        //
        // Coolrooms are managed by the Factory Manager.
        // ===============================================

        const nextCoolrooms = requireArray(
          coolroomData,
          "coolroom"
        ).filter(
          (room) =>
            room.active !== false &&
            room.active !== "false"
        );

        // ===============================================
        // VALIDATE ALLOCATION HISTORY
        //
        // Historical allocations remain visible,
        // including allocations to removed coolrooms.
        // ===============================================

        const nextAllocations = requireArray(
          allocationData,
          "allocation history"
        );

        // ===============================================
        // VALIDATE CURRENT COOLROOM STOCK
        //
        // Existing stock retrieval preserved.
        //
        // Each stock record includes the existing
        // product, flavour, batch number and quantity.
        //
        // Stock data is not rendered in a separate
        // Product Allocation tab.
        // ===============================================

        const nextStock = requireArray(
          stockData,
          "coolroom stock"
        );

        // ===============================================
        // IGNORE OUTDATED API RESPONSES
        // ===============================================

        if (
          !mountedRef.current ||
          version !== loadVersionRef.current
        ) {

          return false;
        }

        // ===============================================
        // UPDATE CURRENT DATABASE DATA
        // ===============================================

        setProducts(nextProducts);

        setBatches(nextBatches);

        setCoolrooms(nextCoolrooms);

        setAllocations(nextAllocations);

        setStock(nextStock);

        setLastUpdated(new Date());

        setDataReady(true);

        return true;

      } catch (err) {

        if (
          mountedRef.current &&
          version === loadVersionRef.current
        ) {

          // Prevent new allocations using potentially
          // outdated production stock information.

          setDataReady(false);

          setError(
            errorMessage(
              err,
              "Unable to load product allocation data."
            )
          );
        }

        return false;

      } finally {

        if (
          mountedRef.current &&
          version === loadVersionRef.current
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
  // INITIAL DATA LOADING
  //
  // Whenever Product Allocation is opened, retrieve
  // the latest registered production batches.
  //
  // Newly registered batches from Batch Number
  // Management will therefore become available
  // when this component is mounted.
  //
  // Active coolrooms created by the Factory Manager
  // are also retrieved.
  // ===================================================

  useEffect(() => {

    mountedRef.current = true;

    void loadData({ initial: true });

    return () => {

      mountedRef.current = false;

      loadingRef.current = false;

      loadVersionRef.current += 1;
    };

  }, [loadData]);

  // ===================================================
  // REFRESH DATA
  //
  // Existing refresh functionality preserved.
  // ===================================================

  const handleRefresh = useCallback(async () => {

    if (
      submitLockRef.current ||
      loadingRef.current
    ) {

      return false;
    }

    return await loadData();

  }, [loadData]);

  // ===================================================
  // UPDATED INTERNAL TAB NAVIGATION
  //
  // The Administrator has only two tabs:
  //
  // 1. Allocate Products.
  // 2. Allocation History.
  //
  // Coolroom Stock management has been removed.
  //
  // The existing allocation form remains mounted
  // while switching between the remaining tabs.
  //
  // This preserves pending allocation information
  // and the existing duplicate request protection.
  // ===================================================

  function handleTabChange(tabId) {

    if (
      submitting ||
      submitLockRef.current
    ) {

      return;
    }

    if (tabId === activeTab) {

      return;
    }

    // Only allow the remaining Administrator tabs.

    if (
      tabId !== "allocation" &&
      tabId !== "history"
    ) {

      return;
    }

    setActiveTab(tabId);
  }

  // ===================================================
  // AUTOMATIC REFRESH WHEN PAGE BECOMES ACTIVE
  //
  // Useful when the Administrator registers a new
  // production batch in another browser tab.
  //
  // Also retrieves current inventory and the latest
  // active destination coolrooms after authorized
  // operations performed by the Factory Manager.
  //
  // Do not refresh while an allocation request
  // is being submitted.
  //
  // No continuous background polling is required.
  // ===================================================

  useEffect(() => {

    function refreshWhenActive() {

      if (
        document.visibilityState !== "visible" ||

        !mountedRef.current ||

        submitLockRef.current ||

        loadingRef.current
      ) {

        return;
      }

      void handleRefresh();
    }

    window.addEventListener(
      "focus",
      refreshWhenActive
    );

    document.addEventListener(
      "visibilitychange",
      refreshWhenActive
    );

    return () => {

      window.removeEventListener(
        "focus",
        refreshWhenActive
      );

      document.removeEventListener(
        "visibilitychange",
        refreshWhenActive
      );
    };

  }, [handleRefresh]);

  // ===================================================
  // CONFIRM MANUAL PRODUCT ALLOCATION
  //
  // Existing functionality preserved.
  //
  // The form submits:
  //
  // requestKey
  // batchId
  // productId
  // flavour
  // quantity
  // coolroomId
  // physicallyConfirmed
  //
  // Batch numbers, manufacturing dates and expiry
  // dates are retrieved by the backend.
  //
  // No new production batch is created here.
  //
  // Backend operations:
  //
  // 1. Validate existing production batch.
  //
  // 2. Validate available unallocated quantity.
  //
  // 3. Validate active destination coolroom.
  //
  // 4. Validate physical transfer confirmation.
  //
  // 5. Record manual allocation history.
  //
  // 6. Deduct unallocated production quantity.
  //
  // 7. Increase destination coolroom stock.
  //
  // Original manufactured quantity remains unchanged.
  //
  // All stock updates occur in a backend transaction.
  // ===================================================

  const handleAllocation = useCallback(

    async (payload) => {

      if (submitLockRef.current) {

        return false;
      }

      submitLockRef.current = true;

      setSubmitting(true);

      setAllocationError("");

      setSuccess(null);

      try {

        const result =
          await createProductAllocation(payload);

        if (
          !result ||
          result.success !== true
        ) {

          throw new Error(
            result?.message ||
              "Product allocation could not be confirmed."
          );
        }

        // ===============================================
        // SUCCESSFUL OR PREVIOUSLY RECORDED ALLOCATION
        // ===============================================

        if (mountedRef.current) {

          setSuccess(result);

          // Prevent new allocations until the latest
          // stock information has been retrieved.

          setDataReady(false);

          // =============================================
          // REFRESH ALL PRODUCTION AND COOLROOM DATA
          //
          // Reload:
          //
          // 1. Available production batches.
          // 2. Remaining unallocated quantities.
          // 3. Active destination coolrooms.
          // 4. Current batch-based coolroom inventory.
          // 5. Allocation history.
          //
          // Fully allocated batches will no longer
          // appear in the available batch dropdown.
          //
          // The allocation has already been committed.
          //
          // A refresh failure must not be treated
          // as a failed allocation.
          // =============================================

          await loadData();
        }

        return true;

      } catch (err) {

        if (mountedRef.current) {

          setAllocationError(
            errorMessage(
              err,
              "Unable to confirm product allocation."
            )
          );
        }

        return false;

      } finally {

        submitLockRef.current = false;

        if (mountedRef.current) {

          setSubmitting(false);
        }
      }
    },

    [loadData]
  );

  // ===================================================
  // AVAILABLE PRODUCTION BATCH INFORMATION
  //
  // Counts only eligible batches loaded from the
  // existing Product Allocation API.
  //
  // Historical incomplete batches are not
  // initialized automatically.
  // ===================================================

  const availableBatchCount = batches.filter(
    (batch) => {

      const quantity = Number(
        batch.availableQuantity ??
        batch.unallocatedQuantity ??
        0
      );

      return (
        Number.isFinite(quantity) &&
        quantity > 0
      );
    }
  ).length;

  // ===================================================
  // INITIAL LOADING SCREEN
  // ===================================================

  if (loading) {

    return (

      <div className="flex min-h-[350px] items-center justify-center rounded-2xl border border-gray-200 bg-white p-8">

        <div className="text-center">

          <Loader2

            className="mx-auto mb-4 animate-spin text-blue-600"

            size={36}

          />

          <p className="font-semibold text-gray-700">

            Loading product allocation management...

          </p>

          <p className="mt-2 text-sm text-gray-500">

            Retrieving registered production batches
            and active destination coolrooms.

          </p>

        </div>

      </div>

    );
  }

  // ===================================================
  // UPDATED PAGE TABS
  //
  // Coolroom Stock has been removed from the
  // Administrator's Product Allocation page.
  //
  // Existing Allocate Products and Allocation History
  // tabs remain unchanged.
  //
  // Batch Number Management and Coolroom Stock
  // Overview remain separate Administrator sections.
  // ===================================================

  const tabs = [

    {
      id: "allocation",
      label: "Allocate Products",
      icon: PackageCheck,
    },

    {
      id: "history",
      label: "Allocation History",
      icon: ClipboardList,
    },

  ];

  // ===================================================
  // SUCCESS RESPONSE QUANTITIES
  //
  // New allocation responses include:
  //
  // manufacturedQuantity
  // unallocatedQuantity
  // remainingQuantity
  // coolroomBatchQuantity
  //
  // Duplicate responses may not include all the
  // supplementary fields.
  //
  // Preserve compatibility with existing responses.
  // ===================================================

  const remainingAfterAllocation =

    success?.remainingQuantity ??

    success?.unallocatedQuantity ??

    null;

  // ===================================================
  // RENDER MAIN PAGE
  // ===================================================

  return (

    <div className="space-y-6">

      {/* ================================================
          PAGE HEADER
      ================================================ */}

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

          <div className="flex items-start gap-4">

            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">

              <Boxes size={28} />

            </div>

            <div>

              <h2 className="text-2xl font-bold text-gray-900">

                Product Allocation Management

              </h2>

              <p className="mt-1 text-sm text-gray-500">

                Manually allocate manufactured ice cream
                products from registered production
                batches to active factory coolrooms
                and view allocation history.

              </p>

              {lastUpdated && (

                <p className="mt-2 text-xs text-gray-400">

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

          {/* REFRESH BUTTON */}

          <button

            type="button"

            onClick={handleRefresh}

            disabled={
              refreshing ||
              submitting
            }

            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"

          >

            <RefreshCw

              size={17}

              className={
                refreshing
                  ? "animate-spin"
                  : ""
              }

            />

            {refreshing

              ? "Refreshing..."

              : "Refresh Data"}

          </button>

        </div>

      </div>

      {/* ================================================
          DATA LOADING ERROR
      ================================================ */}

      {error && (

        <div

          role="alert"

          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"

        >

          <AlertCircle

            size={20}

            className="mt-0.5 shrink-0"

          />

          <div>

            <p className="font-semibold">

              Unable to refresh allocation data

            </p>

            <p className="mt-1 text-sm">

              {error}

            </p>

            <p className="mt-1 text-sm">

              Displayed inventory may be outdated.
              Refresh the data before making another
              allocation.

            </p>

          </div>

        </div>

      )}

      {/* ================================================
          SUCCESS MESSAGE
      ================================================ */}

      {success && (

        <div

          role="status"

          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800"

        >

          <CheckCircle2

            size={22}

            className="mt-0.5 shrink-0"

          />

          <div className="flex-1">

            {/* SUCCESS TITLE */}

            <p className="font-semibold">

              {success.duplicate

                ? "Allocation already recorded"

                : "Product allocation successful"}

            </p>

            {/* PRODUCT DETAILS */}

            <p className="mt-1 text-sm">

              {formatQuantity(
                success.quantity
              )}

              {" units of "}

              {success.productName ||
                success.productId}

              {" — "}

              {success.flavour}

              {" — "}

              {success.coolroomName ||
                `Coolroom ${success.coolroomId}`}

            </p>

            {/* PRODUCTION BATCH NUMBER */}

            <p className="mt-1 text-sm">

              Batch:{" "}

              {success.batchNumber ||
                success.batchId}

            </p>

            {/* ORIGINAL MANUFACTURED QUANTITY */}

            {success.manufacturedQuantity != null && (

              <p className="mt-1 text-sm">

                Original manufactured quantity:{" "}

                {formatQuantity(
                  success.manufacturedQuantity
                )}

                {" units"}

              </p>

            )}

            {/* TRANSFERRED QUANTITY */}

            {success.quantity != null && (

              <p className="mt-1 text-sm">

                Transferred quantity:{" "}

                {formatQuantity(
                  success.quantity
                )}

                {" units"}

              </p>

            )}

            {/* REMAINING UNALLOCATED QUANTITY */}

            {remainingAfterAllocation != null && (

              <p className="mt-1 text-sm">

                Unallocated quantity after allocation:{" "}

                {formatQuantity(
                  remainingAfterAllocation
                )}

                {" units"}

              </p>

            )}

            {/* UPDATED COOLROOM BATCH QUANTITY */}

            {!success.duplicate &&

              success.coolroomBatchQuantity != null && (

                <p className="mt-1 text-sm">

                  Coolroom quantity for this batch
                  immediately after allocation:{" "}

                  {formatQuantity(
                    success.coolroomBatchQuantity
                  )}

                  {" units"}

                </p>

              )}

            {/* FULLY ALLOCATED PRODUCTION BATCH */}

            {remainingAfterAllocation != null &&

              Number(remainingAfterAllocation) === 0 && (

                <p className="mt-2 text-sm font-semibold">

                  This production batch was fully
                  allocated at the time of this transfer.

                </p>

              )}

            {/* DUPLICATE REQUEST INFORMATION */}

            {success.duplicate && (

              <p className="mt-2 text-xs">

                No additional stock was recorded for
                this repeated request. The remaining
                quantity shown is from the original
                completed allocation.

              </p>

            )}

          </div>

          {/* DISMISS SUCCESS MESSAGE */}

          <button

            type="button"

            onClick={() => setSuccess(null)}

            className="text-sm font-semibold hover:underline"

          >

            Dismiss

          </button>

        </div>

      )}

      {/* ================================================
          UPDATED NAVIGATION TABS

          Existing styling preserved.

          Only Allocate Products and Allocation History
          are displayed.

          Coolroom Stock management has been removed.
      ================================================ */}

      <div className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm">

        {tabs.map((tab) => {

          const Icon = tab.icon;

          const selected =
            activeTab === tab.id;

          return (

            <button

              key={tab.id}

              type="button"

              aria-pressed={selected}

              disabled={submitting}

              onClick={() =>
                handleTabChange(tab.id)
              }

              className={`inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                selected

                  ? "bg-blue-600 text-white shadow-sm"

                  : "text-gray-600 hover:bg-gray-100"
              }`}

            >

              <Icon size={18} />

              {tab.label}

            </button>

          );
        })}

      </div>

      {/* ================================================
          PRODUCT ALLOCATION FORM

          Kept mounted while switching tabs so that
          an unresolved submission retains its UUID.

          Batch registration is handled separately
          through Batch Number Management.
      ================================================ */}

      <div hidden={activeTab !== "allocation"}>

        <div className="space-y-4">

          {/* ============================================
              BATCH NUMBER MANAGEMENT INFORMATION
          ============================================ */}

          <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">

            <Info

              size={21}

              className="mt-0.5 shrink-0 text-blue-600"

            />

            <div className="flex-1">

              <p className="font-semibold text-blue-900">

                Production Batch Information

              </p>

              <p className="mt-1 text-sm leading-relaxed text-blue-800">

                Production batch numbers, manufacturing
                dates, expiry dates and manufactured
                quantities are registered separately
                under Batch Number Management.

              </p>

              <p className="mt-2 text-sm leading-relaxed text-blue-800">

                Select the product type and flavour below
                to load its available production batches.
                Then select the quantity and destination
                coolroom for the manual physical transfer.

              </p>

              {dataReady && !refreshing && (

                <p className="mt-2 text-sm font-semibold text-blue-900">

                  Available production batches
                  across all products:{" "}

                  {formatQuantity(
                    availableBatchCount
                  )}

                </p>

              )}

            </div>

          </div>

          {/* ============================================
              NO AVAILABLE PRODUCTION BATCHES

              Existing warning preserved.
          ============================================ */}

          {dataReady &&

            !refreshing &&

            availableBatchCount === 0 && (

              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">

                <AlertCircle

                  size={21}

                  className="mt-0.5 shrink-0 text-amber-600"

                />

                <div className="flex-1">

                  <p className="font-semibold text-amber-800">

                    No Available Production Batches

                  </p>

                  <p className="mt-1 text-sm leading-relaxed text-amber-800">

                    There are currently no eligible
                    production batches containing
                    available unallocated stock.

                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-amber-800">

                    Open Batch Number Management and
                    register a newly manufactured batch
                    with its actual batch number,
                    manufacturing date, expiry date
                    and manufactured quantity.

                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-amber-800">

                    Return to Product Allocation and
                    click Refresh Data to retrieve
                    the newly registered batch.

                  </p>

                  <p className="mt-2 text-xs text-amber-700">

                    Historical batches with missing
                    dates or unallocated quantities
                    are not automatically made available
                    for physical product allocation.

                  </p>

                </div>

              </div>

            )}

          {/* ============================================
              UPDATED: NO ACTIVE DESTINATION COOLROOMS

              Coolroom creation is now assigned
              exclusively to the Factory Manager.

              The Administrator cannot navigate to
              Factory Manager-only coolroom management.

              The previous Open Coolroom Stock button
              has been removed.
          ============================================ */}

          {dataReady &&

            !refreshing &&

            coolrooms.length === 0 && (

              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">

                <Snowflake

                  size={22}

                  className="mt-0.5 shrink-0 text-amber-600"

                />

                <div className="flex-1">

                  <p className="font-semibold text-amber-800">

                    No Active Destination Coolrooms

                  </p>

                  <p className="mt-1 text-sm leading-relaxed text-amber-800">

                    There are currently no active coolrooms
                    available for product allocation.

                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-amber-800">

                    Please contact the Factory Manager
                    to register or activate a suitable
                    destination coolroom before allocating
                    manufactured products.

                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-amber-800">

                    Coolroom creation, removal and stock
                    relocation are managed exclusively
                    by the Factory Manager.

                  </p>

                  <p className="mt-2 text-xs text-amber-700">

                    Once an active coolroom is available,
                    click Refresh Data to retrieve the
                    updated destination coolroom list.

                  </p>

                  <button

                    type="button"

                    onClick={handleRefresh}

                    disabled={
                      submitting ||
                      refreshing
                    }

                    className="mt-3 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"

                  >

                    <RefreshCw

                      size={16}

                      className={
                        refreshing
                          ? "animate-spin"
                          : ""
                      }

                    />

                    Refresh Available Coolrooms

                  </button>

                </div>

              </div>

            )}

          {/* ============================================
              EXISTING PRODUCT ALLOCATION FORM

              Existing props are preserved.

              Production batches include both original
              manufactured quantities and remaining
              unallocated quantities.

              Destination coolrooms contain only
              currently active coolrooms.

              Newly registered coolrooms appear after
              the existing data refresh.

              No new batch registration fields are
              introduced into this form.

              Backend validation remains authoritative
              if the selected coolroom is removed
              before an allocation is confirmed.
          ============================================ */}

          <ProductAllocationForm

            products={products}

            batches={batches}

            coolrooms={coolrooms}

            submitting={submitting}

            disabled={
              !dataReady ||
              refreshing
            }

            error={allocationError}

            onSubmit={handleAllocation}

          />

        </div>

      </div>

      {/* ================================================
          ALLOCATION HISTORY

          Existing completed physical transfers
          remain available.

          Historical quantities represent the
          quantities at the time of allocation,
          not necessarily current coolroom stock.

          Existing allocations into coolrooms
          that have subsequently been removed
          remain visible.

          Coolroom relocation and removal history
          is handled separately by the Factory Manager.

          No changes to ProductAllocationHistory.
      ================================================ */}

      {activeTab === "history" && (

        <ProductAllocationHistory

          allocations={allocations}

          refreshing={refreshing}

          onRefresh={handleRefresh}

        />

      )}

    </div>

  );
}
