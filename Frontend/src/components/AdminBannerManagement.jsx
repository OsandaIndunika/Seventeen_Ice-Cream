import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Images,
  ImagePlus,
  Eye,
  EyeOff,
  CalendarClock,
  CalendarX,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Globe,
  ChevronLeft,
  ChevronRight,
  Info,
  ShieldCheck,
  Plus,
} from "lucide-react";

// =========================================================
// EXISTING BANNER MANAGEMENT COMPONENTS
// =========================================================

import BannerPreview, {
  getBannerStatus,
} from "./BannerPreview";

import BannerUploadForm from "./BannerUploadForm";

import BannerManagementTable from "./BannerManagementTable";

// =========================================================
// FACTORY MANAGER BANNER MANAGEMENT API
//
// Existing API filename and function names preserved.
//
// API:
//
// /api/admin/banners
//
// Updated authorized role:
//
// FACTORY_MANAGER
//
// Authorization is enforced by Spring Boot.
// =========================================================

import {
  getBanners,
  getNextDisplayOrder,
  createBanner,
  updateBanner,
  updateBannerStatus,
  updateBannerOrder,
  removeBanner,
} from "../services/adminBannerApi";

// =========================================================
// EXISTING PUBLIC BANNER API
//
// Used by the Homepage Preview tab.
//
// Retrieves currently published banners without
// requiring Factory Manager authentication.
//
// Public homepage functionality remains unchanged.
// =========================================================

import {
  getActiveBanners,
  BANNER_REFRESH_INTERVAL,
} from "../services/publicBannerApi";

// =========================================================
// SEVENTEEN ICE CREAM THEME
//
// Existing styling preserved.
// =========================================================

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] " +
  "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";

const primaryButton =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 text-xs " +
  "font-bold text-white transition hover:bg-[#2845E5] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl border border-[#E5EAF5] bg-white " +
  "px-4 py-3 text-xs font-bold text-[#17265B] " +
  "transition hover:bg-[#EDF1FF] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// =========================================================
// MANAGEMENT TABS
// =========================================================

const TABS = [
  {
    id: "ADD",
    label: "Add Banner",
    icon: ImagePlus,
  },

  {
    id: "MANAGE",
    label: "Manage Banners",
    icon: ClipboardList,
  },

  {
    id: "PREVIEW",
    label: "Homepage Preview",
    icon: Globe,
  },
];

// =========================================================
// FORMAT COUNTS
// =========================================================

function formatCount(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    return "—";
  }

  return value.toLocaleString("en-GB");
}

// =========================================================
// FORMAT LAST REFRESH TIME
// =========================================================

function formatRefreshTime(value) {
  if (!value) {
    return "Not refreshed";
  }

  return new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: "Asia/Colombo",

      day: "2-digit",

      month: "short",

      hour: "2-digit",

      minute: "2-digit",

      second: "2-digit",
    }
  ).format(value);
}

// =========================================================
// ERROR MESSAGE HELPER
// =========================================================

function errorMessage(
  error,
  fallback
) {
  return error?.message || fallback;
}

// =========================================================
// VALID BANNER ID
// =========================================================

function validBannerId(value) {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return false;
  }

  if (
    typeof value === "number" &&
    !Number.isSafeInteger(value)
  ) {
    return false;
  }

  return /^[1-9]\d*$/.test(
    String(value)
  );
}

// =========================================================
// NORMALIZE FACTORY MANAGER BANNER LIST
//
// Existing response validation preserved.
//
// Do not silently create artificial banner records.
// Do not replace invalid quantities with fake values.
// =========================================================

function requireBannerList(value) {
  if (!Array.isArray(value)) {
    throw new Error(
      "Invalid offer banner list received from server."
    );
  }

  const seenIds =
    new Set();

  const result = [];

  for (const banner of value) {
    if (
      !banner ||
      !validBannerId(banner.id) ||
      typeof banner.title !== "string" ||
      typeof banner.active !== "boolean" ||
      !Number.isInteger(banner.displayOrder) ||
      banner.displayOrder < 0 ||
      banner.displayOrder > 2147483647
    ) {
      throw new Error(
        "The server returned an invalid offer banner record."
      );
    }

    const id =
      String(banner.id);

    if (seenIds.has(id)) {
      throw new Error(
        "The server returned duplicate banner records."
      );
    }

    seenIds.add(id);

    if (
      banner.removedAt ||
      banner.removed_at ||
      banner.status === "REMOVED"
    ) {
      continue;
    }

    result.push(banner);
  }

  return result;
}

// =========================================================
// CALCULATE SUMMARY FROM CURRENT BANNER LIST
//
// Uses the same status classification as the table.
//
// Existing summary calculation preserved.
// =========================================================

function calculateSummary(banners) {
  const summary = {
    totalBanners: 0,

    activeBanners: 0,

    inactiveBanners: 0,

    scheduledBanners: 0,

    expiredBanners: 0,
  };

  for (const banner of banners) {
    const status =
      getBannerStatus(banner);

    if (status === "REMOVED") {
      continue;
    }

    summary.totalBanners += 1;

    switch (status) {
      case "ACTIVE":
        summary.activeBanners += 1;
        break;

      case "SCHEDULED":
        summary.scheduledBanners += 1;
        break;

      case "EXPIRED":
        summary.expiredBanners += 1;
        break;

      default:
        summary.inactiveBanners += 1;
    }
  }

  return summary;
}

// =========================================================
// SUGGEST DISPLAY ORDER FROM SERVER BANNER LIST
//
// Used only when the dedicated next-order
// endpoint is temporarily unavailable.
// =========================================================

function calculateNextOrder(banners) {
  let maximum = 0;

  for (const banner of banners) {
    if (
      Number.isInteger(banner.displayOrder) &&
      banner.displayOrder >= 0
    ) {
      maximum =
        Math.max(
          maximum,
          banner.displayOrder
        );
    }
  }

  return Math.min(
    maximum + 1,
    2147483647
  );
}

// =========================================================
// SUMMARY CARD
// =========================================================

function SummaryCard({
  label,

  value,

  description,

  icon: Icon,

  colorClass,

  backgroundClass,
}) {
  return (
    <div className={`${cardClass} p-4 sm:p-5`}>

      <div className="flex items-start justify-between gap-3">

        <div className="min-w-0">

          <p className="text-xs font-semibold text-[#71809C]">

            {label}

          </p>

          <p className={`mt-2 text-2xl font-extrabold sm:text-3xl ${colorClass}`}>

            {formatCount(value)}

          </p>

        </div>

        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${backgroundClass} ${colorClass}`}>

          <Icon size={20} />

        </div>

      </div>

      <p className="mt-3 text-[11px] leading-5 text-[#71809C]">

        {description}

      </p>

    </div>
  );
}

// =========================================================
// PUBLIC HOMEPAGE PREVIEW COMPONENT
//
// Uses actual public API responses.
//
// Scheduled, inactive, expired and removed banners
// must not appear here.
//
// Refreshes every 30 seconds while this tab is mounted.
//
// This is a Factory Manager inspection preview,
// not the final customer-facing automatic carousel.
//
// Existing public preview functionality preserved.
// =========================================================

function PublishedBannerPreview() {

  const [banners, setBanners] =
    useState([]);

  const [selectedId, setSelectedId] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [lastRefresh, setLastRefresh] =
    useState(null);

  const mountedRef =
    useRef(false);

  const requestRef =
    useRef(null);

  // =======================================================
  // LOAD ACTUAL PUBLISHED BANNERS
  // =======================================================

  const loadPublishedBanners =
    useCallback(async () => {

      // Avoid overlapping refresh requests.

      if (requestRef.current) {
        return;
      }

      const controller =
        new AbortController();

      requestRef.current =
        controller;

      if (mountedRef.current) {
        setRefreshing(true);

        setError("");
      }

      try {
        const result =
          await getActiveBanners({
            signal: controller.signal,
          });

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestRef.current !== controller
        ) {
          return;
        }

        if (!Array.isArray(result)) {
          throw new Error(
            "Invalid published banner response."
          );
        }

        setBanners(result);

        setSelectedId((previousId) => {
          const previousExists =
            result.some(
              (banner) =>
                String(banner.id) ===
                String(previousId)
            );

          return previousExists

            ? previousId

            : result[0]?.id ?? null;
        });

        setLastRefresh(
          new Date()
        );

      } catch (err) {

        if (
          mountedRef.current &&
          !controller.signal.aborted &&
          requestRef.current === controller &&
          err?.name !== "AbortError"
        ) {

          // Do not claim old public data is still live
          // when the current public request has failed.

          setBanners([]);

          setSelectedId(null);

          setError(
            errorMessage(
              err,
              "Unable to retrieve currently published banners."
            )
          );
        }

      } finally {

        if (
          requestRef.current === controller
        ) {
          requestRef.current = null;

          if (mountedRef.current) {
            setLoading(false);

            setRefreshing(false);
          }
        }
      }

    }, []);

  // =======================================================
  // INITIAL LOAD AND PERIODIC REFRESH
  // =======================================================

  useEffect(() => {

    mountedRef.current = true;

    loadPublishedBanners();

    const interval =
      window.setInterval(
        loadPublishedBanners,
        BANNER_REFRESH_INTERVAL
      );

    return () => {

      mountedRef.current = false;

      window.clearInterval(interval);

      const controller =
        requestRef.current;

      requestRef.current = null;

      controller?.abort();
    };

  }, [loadPublishedBanners]);

  // =======================================================
  // SELECTED PUBLISHED BANNER
  // =======================================================

  const selectedIndex =
    banners.findIndex(
      (banner) =>
        String(banner.id) ===
        String(selectedId)
    );

  const currentIndex =
    selectedIndex >= 0
      ? selectedIndex
      : 0;

  const selectedBanner =
    banners[currentIndex] || null;

  function previousBanner() {
    if (banners.length <= 1) {
      return;
    }

    const index =
      (
        currentIndex -
        1 +
        banners.length
      ) % banners.length;

    setSelectedId(
      banners[index].id
    );
  }

  function nextBanner() {
    if (banners.length <= 1) {
      return;
    }

    const index =
      (
        currentIndex + 1
      ) % banners.length;

    setSelectedId(
      banners[index].id
    );
  }

  // =======================================================
  // RENDER HOMEPAGE PREVIEW
  // =======================================================

  return (
    <section className={`${cardClass} p-5 sm:p-6`}>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">

        <div className="flex items-start gap-3">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">

            <Globe size={22} />

          </div>

          <div>

            <h3 className="text-lg font-extrabold text-[#17265B]">

              Public Homepage Preview

            </h3>

            <p className="mt-1 text-xs leading-5 text-[#71809C]">

              View the promotional banners currently returned by the public homepage API.

            </p>

          </div>

        </div>

        <button
          type="button"
          onClick={loadPublishedBanners}
          disabled={refreshing}
          className={secondaryButton}
        >

          <RefreshCw
            size={15}
            className={
              refreshing
                ? "animate-spin"
                : ""
            }
          />

          Refresh Preview

        </button>

      </div>

      {loading ? (

        <div className="flex flex-col items-center gap-3 rounded-2xl bg-[#F8FAFF] p-12">

          <Loader2
            size={28}
            className="animate-spin text-[#3654FF]"
          />

          <p className="text-sm text-[#71809C]">

            Loading published banners...

          </p>

        </div>

      ) : error ? (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >

          <AlertCircle
            size={19}
            className="shrink-0"
          />

          <p>{error}</p>

        </div>

      ) : !selectedBanner ? (

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#D7DEEF] bg-[#F8FAFF] p-12 text-center">

          <Images
            size={36}
            className="text-[#3654FF]"
          />

          <h4 className="text-base font-extrabold text-[#17265B]">

            No Published Banners

          </h4>

          <p className="max-w-md text-xs leading-6 text-[#71809C]">

            No promotional banners are currently available through the public API. The existing customer homepage should continue displaying normally.

          </p>

        </div>

      ) : (

        <>

          <div className="mb-4 flex items-center justify-between gap-3">

            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">

              <Eye size={14} />

              Published Banners: {banners.length}

            </span>

            <span className="text-xs font-medium text-[#71809C]">

              {currentIndex + 1} / {banners.length}

            </span>

          </div>

          <div className="mx-auto max-w-5xl">

            <BannerPreview
              key={`${selectedBanner.id}-${selectedBanner.updatedAt || ""}`}
              banner={selectedBanner}
              publicMode
              showDetails
            />

          </div>

          {banners.length > 1 && (

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">

              <button
                type="button"
                onClick={previousBanner}
                className={secondaryButton}
              >

                <ChevronLeft size={17} />

                Previous

              </button>

              <div className="flex flex-wrap items-center justify-center gap-2">

                {banners.map((banner, index) => (

                  <button
                    key={banner.id}
                    type="button"
                    onClick={() =>
                      setSelectedId(banner.id)
                    }
                    aria-label={`Preview banner ${index + 1}: ${banner.title}`}
                    aria-current={
                      index === currentIndex
                        ? "true"
                        : undefined
                    }
                    className={`h-3 rounded-full transition-all ${
                      index === currentIndex

                        ? "w-7 bg-[#3654FF]"

                        : "w-3 bg-[#D7DEEF] hover:bg-[#90A5FF]"
                    }`}
                  />

                ))}

              </div>

              <button
                type="button"
                onClick={nextBanner}
                className={secondaryButton}
              >

                Next

                <ChevronRight size={17} />

              </button>

            </div>

          )}

        </>

      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FAFF] p-4 text-[11px] leading-5 text-[#71809C]">

        <div className="flex items-center gap-2">

          <Info
            size={16}
            className="shrink-0 text-[#3654FF]"
          />

          <span>

            Only currently published banners appear here. The preview refreshes every 30 seconds while open.

          </span>

        </div>

        <span>

          Last successful refresh:{" "}

          {formatRefreshTime(lastRefresh)}

        </span>

      </div>

    </section>
  );
}

// =========================================================
// UPDATED: FACTORY MANAGER OFFER BANNER MANAGEMENT
//
// Previous dashboard:
//
// AdminDashboard.jsx
//
// Updated dashboard:
//
// FactoryManagerDashboard.jsx
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Existing filename:
//
// AdminBannerManagement.jsx
//
// Existing component name:
//
// AdminBannerManagement
//
// Both are intentionally preserved to avoid
// unnecessary changes to existing imports.
//
// =========================================================
// EXISTING FUNCTIONALITY PRESERVED
// =========================================================
//
// - Create promotional banners.
// - Upload promotional images.
// - Edit existing banners.
// - Replace existing images.
// - Schedule promotional periods.
// - Activate or deactivate banners.
// - Change display order.
// - Soft remove banners.
// - Preview currently published banners.
// - View banner summary statistics.
// - Prevent duplicate submissions.
// - Verify uncertain upload results.
//
// Public homepage banner retrieval remains unchanged.
// =========================================================

export default function AdminBannerManagement() {

  // =======================================================
  // COMPONENT STATE
  // =======================================================

  const [activeTab, setActiveTab] =
    useState("MANAGE");

  const [banners, setBanners] =
    useState([]);

  const [nextOrder, setNextOrder] =
    useState(1);

  const [editingBanner, setEditingBanner] =
    useState(null);

  const [formVersion, setFormVersion] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [dataReady, setDataReady] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [busyBannerId, setBusyBannerId] =
    useState(null);

  const [loadError, setLoadError] =
    useState("");

  const [operationError, setOperationError] =
    useState("");

  const [successMessage, setSuccessMessage] =
    useState("");

  const [uncertainCreation, setUncertainCreation] =
    useState(false);

  const [orderWarning, setOrderWarning] =
    useState("");

  const [lastRefresh, setLastRefresh] =
    useState(null);

  // =======================================================
  // CONCURRENT REQUEST PROTECTION
  // =======================================================

  const mountedRef =
    useRef(false);

  const loadControllerRef =
    useRef(null);

  const mutationLockRef =
    useRef(false);

  // =======================================================
  // LOAD FACTORY MANAGER BANNER DATA
  //
  // Existing endpoints:
  //
  // GET /api/admin/banners
  //
  // GET /api/admin/banners/next-order
  //
  // Both endpoints now authorize FACTORY_MANAGER.
  //
  // Existing list data is retained during refresh.
  //
  // Failed list retrieval disables new mutations.
  //
  // A failed suggested-order request may use the
  // latest valid list to calculate a fallback order.
  // =======================================================

  const loadData =
    useCallback(async ({ force = false } = {}) => {

      if (
        mutationLockRef.current &&
        !force
      ) {
        return false;
      }

      if (loadControllerRef.current) {

        if (!force) {
          return false;
        }

        loadControllerRef.current.abort();
      }

      const controller =
        new AbortController();

      loadControllerRef.current =
        controller;

      if (mountedRef.current) {

        setRefreshing(true);

        setLoadError("");

        setOrderWarning("");
      }

      try {

        const [
          bannerResult,

          orderResult,

        ] = await Promise.allSettled([

          getBanners({
            signal: controller.signal,
          }),

          getNextDisplayOrder({
            signal: controller.signal,
          }),

        ]);

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          loadControllerRef.current !== controller
        ) {
          return false;
        }

        // ===============================================
        // AUTHENTICATION AND AUTHORIZATION FAILURE
        //
        // Existing 401 and 403 handling preserved.
        //
        // Only Factory Managers are authorized to
        // access the protected management endpoints.
        // ===============================================

        const authFailure = [
          bannerResult,

          orderResult,

        ].find(
          (result) =>
            result.status === "rejected" &&
            [401, 403].includes(
              result.reason?.status
            )
        );

        if (authFailure) {
          throw authFailure.reason;
        }

        // ===============================================
        // REGISTERED BANNERS
        // ===============================================

        if (
          bannerResult.status !== "fulfilled"
        ) {
          throw bannerResult.reason;
        }

        const loadedBanners =
          requireBannerList(
            bannerResult.value
          );

        // ===============================================
        // SUGGESTED DISPLAY ORDER
        // ===============================================

        let suggestedOrder;

        if (
          orderResult.status === "fulfilled"
        ) {

          suggestedOrder =
            orderResult.value;

        } else {

          suggestedOrder =
            calculateNextOrder(
              loadedBanners
            );

          setOrderWarning(
            "The suggested-order endpoint is unavailable. " +
            "A suggested order has been calculated from " +
            "the currently loaded banners."
          );
        }

        setBanners(loadedBanners);

        setNextOrder(suggestedOrder);

        setDataReady(true);

        setLastRefresh(
          new Date()
        );

        return true;

      } catch (err) {

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          loadControllerRef.current !== controller ||
          err?.name === "AbortError"
        ) {
          return false;
        }

        setDataReady(false);

        setLoadError(
          errorMessage(
            err,
            "Unable to load offer banner management data."
          )
        );

        // Clear protected Factory Manager banner data
        // if the authenticated user no longer has access.

        if (
          [401, 403].includes(err?.status)
        ) {

          setBanners([]);

          setEditingBanner(null);

          setNextOrder(1);
        }

        return false;

      } finally {

        if (
          loadControllerRef.current === controller
        ) {

          loadControllerRef.current = null;

          if (mountedRef.current) {

            setLoading(false);

            setRefreshing(false);
          }
        }
      }

    }, []);

  // =======================================================
  // INITIAL DATA LOAD
  // =======================================================

  useEffect(() => {

    mountedRef.current = true;

    loadData();

    return () => {

      mountedRef.current = false;

      const controller =
        loadControllerRef.current;

      loadControllerRef.current = null;

      controller?.abort();

      // Do not automatically retry or assume an
      // in-progress mutation has been cancelled.
    };

  }, [loadData]);

  // =======================================================
  // BANNER SUMMARY
  // =======================================================

  const summary =
    calculateSummary(banners);

  const summaryAvailable =
    !loading && dataReady;

  // =======================================================
  // COMMON ACTION LOCK
  // =======================================================

  const actionsDisabled =

    loading ||

    refreshing ||

    submitting ||

    !dataReady;

  // =======================================================
  // CLEAR OPERATION NOTIFICATIONS
  // =======================================================

  function clearNotifications() {

    setOperationError("");

    setSuccessMessage("");
  }

  // =======================================================
  // OPEN NEW BANNER FORM
  // =======================================================

  function openAddForm() {

    if (
      actionsDisabled ||
      mutationLockRef.current
    ) {
      return;
    }

    if (
      activeTab === "ADD" &&
      !editingBanner
    ) {
      return;
    }

    if (editingBanner) {

      const proceed =
        window.confirm(
          "Discard the currently open banner editing form?"
        );

      if (!proceed) {
        return;
      }
    }

    clearNotifications();

    setEditingBanner(null);

    setFormVersion(
      (previous) => previous + 1
    );

    setActiveTab("ADD");
  }

  // =======================================================
  // OPEN EXISTING BANNER FORM
  // =======================================================

  function openEditForm(banner) {

    if (
      actionsDisabled ||
      mutationLockRef.current ||
      !banner ||
      !validBannerId(banner.id)
    ) {
      return;
    }

    clearNotifications();

    setEditingBanner(banner);

    setFormVersion(
      (previous) => previous + 1
    );

    setActiveTab("ADD");
  }

  // =======================================================
  // CANCEL EDITING
  // =======================================================

  function cancelEditing() {

    if (
      submitting ||
      mutationLockRef.current
    ) {
      return;
    }

    const proceed =
      window.confirm(
        "Discard unsaved changes to this banner?"
      );

    if (!proceed) {
      return;
    }

    setEditingBanner(null);

    setOperationError("");

    setActiveTab("MANAGE");
  }

  // =======================================================
  // CHANGE MANAGEMENT TAB
  //
  // Prevent navigation between internal tabs while
  // a database operation is in progress.
  // =======================================================

  function changeTab(tabId) {

    if (
      submitting ||
      mutationLockRef.current ||
      tabId === activeTab
    ) {
      return;
    }

    // Leaving the form unmounts it. Ask before
    // discarding entered but unsaved values.

    if (
      activeTab === "ADD" &&
      tabId !== "ADD"
    ) {

      const proceed =
        window.confirm(
          "Leave the banner form? Any unsaved changes will be discarded."
        );

      if (!proceed) {
        return;
      }

      setEditingBanner(null);

      setFormVersion(
        (previous) => previous + 1
      );
    }

    if (tabId === "ADD") {

      openAddForm();

      return;
    }

    setActiveTab(tabId);
  }

  // =======================================================
  // REPLACE A SINGLE BANNER IN LOCAL STATE
  //
  // Used after a confirmed successful response.
  //
  // The full list is refreshed afterwards.
  // =======================================================

  function applySavedBanner(savedBanner) {

    setBanners((previous) => {

      const existing =
        previous.some(
          (item) =>
            String(item.id) ===
            String(savedBanner.id)
        );

      const updated =
        existing

          ? previous.map(
              (item) =>
                String(item.id) ===
                String(savedBanner.id)

                  ? savedBanner

                  : item
            )

          : [...previous, savedBanner];

      // Use BigInt for ID comparisons to preserve
      // ordering when a valid ID is a string.

      return updated.sort((a, b) => {

        const orderDifference =
          a.displayOrder - b.displayOrder;

        if (orderDifference !== 0) {
          return orderDifference;
        }

        const firstId =
          BigInt(String(a.id));

        const secondId =
          BigInt(String(b.id));

        if (firstId === secondId) {
          return 0;
        }

        return firstId > secondId
          ? -1
          : 1;
      });
    });
  }

  // =======================================================
  // COMMON DATABASE MUTATION HANDLER
  //
  // Prevents overlapping create, update, remove
  // and activation requests.
  //
  // Does not automatically retry mutations.
  //
  // Uncertain creation results require manual review
  // before another creation attempt is allowed.
  //
  // Existing safeguards preserved.
  // =======================================================

  async function runMutation({

    bannerId = null,

    execute,

    successText,

    creating = false,

    removing = false,

  }) {

    if (
      mutationLockRef.current ||
      loadControllerRef.current ||
      actionsDisabled
    ) {
      return false;
    }

    if (
      creating &&
      uncertainCreation
    ) {

      setOperationError(
        "Review the existing banner list before attempting another creation."
      );

      return false;
    }

    mutationLockRef.current = true;

    setSubmitting(true);

    setBusyBannerId(bannerId);

    clearNotifications();

    let confirmedSuccess = false;

    try {

      // ===============================================
      // SEND DATABASE MUTATION REQUEST
      // ===============================================

      const result =
        await execute();

      if (!mountedRef.current) {
        return false;
      }

      // ===============================================
      // VALIDATE CONFIRMED RESULT
      // ===============================================

      if (removing) {

        if (result?.success !== true) {

          throw new Error(
            "Banner removal was not confirmed by the server."
          );
        }

      } else {

        requireBannerList([result]);
      }

      confirmedSuccess = true;

      // ===============================================
      // APPLY CONFIRMED SERVER RESULT
      // ===============================================

      if (removing) {

        setBanners((previous) =>
          previous.filter(
            (banner) =>
              String(banner.id) !==
              String(bannerId)
          )
        );

      } else {

        applySavedBanner(result);
      }

      setSuccessMessage(successText);

      // ===============================================
      // REFRESH AUTHORITATIVE SERVER DATA
      //
      // A failed refresh does not undo a confirmed
      // successful database mutation.
      // ===============================================

      await loadData({
        force: true,
      });

      return true;

    } catch (err) {

      if (!mountedRef.current) {
        return confirmedSuccess;
      }

      const status =
        err?.status;

      const definiteRejection = [

        400,

        401,

        403,

        404,

        405,

        409,

        413,

        415,

        422,

      ].includes(status);

      // ===============================================
      // UNCERTAIN CREATE RESULT
      // ===============================================

      if (
        creating &&
        !definiteRejection &&
        !confirmedSuccess
      ) {

        setUncertainCreation(true);

        setOperationError(

          errorMessage(
            err,
            "The banner creation result could not be confirmed."
          ) +

          " The banner may already have been saved. " +

          "Review Manage Banners before creating it again."
        );

      } else {

        setOperationError(
          errorMessage(
            err,
            "Unable to complete the banner operation."
          )
        );
      }

      // ===============================================
      // CLEAR DATA ON AUTHORIZATION FAILURE
      // ===============================================

      if (
        [401, 403].includes(status)
      ) {

        setBanners([]);

        setEditingBanner(null);

        setDataReady(false);

      } else {

        // Reconcile current database state before
        // permitting another mutation.

        await loadData({
          force: true,
        });
      }

      return confirmedSuccess;

    } finally {

      mutationLockRef.current = false;

      if (mountedRef.current) {

        setSubmitting(false);

        setBusyBannerId(null);
      }
    }
  }

  // =======================================================
  // CREATE OR UPDATE OFFER BANNER
  //
  // New management operations are attributed to
  // the authenticated Factory Manager by the backend.
  //
  // Existing historical banner records are preserved.
  // =======================================================

  async function handleSaveBanner(
    bannerData,
    imageFile
  ) {

    const currentEditingBanner =
      editingBanner;

    const isEditing =
      currentEditingBanner?.id != null;

    if (isEditing) {

      const stillExists =
        banners.some(
          (banner) =>
            String(banner.id) ===
            String(currentEditingBanner.id)
        );

      if (!stillExists) {

        setOperationError(
          "The selected banner is no longer available. " +
          "Cancel editing and refresh the banner list."
        );

        return false;
      }
    }

    const success =
      await runMutation({

        bannerId:
          currentEditingBanner?.id ?? null,

        creating:
          !isEditing,

        execute:
          () => isEditing

            ? updateBanner(
                currentEditingBanner.id,

                bannerData,

                imageFile
              )

            : createBanner(
                bannerData,

                imageFile
              ),

        successText:
          isEditing

            ? "Offer banner updated successfully."

            : "New offer banner created successfully.",
      });

    if (
      success &&
      mountedRef.current
    ) {

      setEditingBanner(null);

      setFormVersion(
        (previous) => previous + 1
      );

      setActiveTab("MANAGE");
    }

    return success;
  }

  // =======================================================
  // ENABLE OR DISABLE OFFER BANNER
  //
  // Existing activation and promotional date
  // restrictions remain unchanged.
  // =======================================================

  async function handleToggleStatus(
    banner,
    active
  ) {

    if (
      !banner ||
      !validBannerId(banner.id) ||
      typeof active !== "boolean"
    ) {

      setOperationError(
        "Invalid banner activation request."
      );

      return false;
    }

    return runMutation({

      bannerId:
        banner.id,

      execute:
        () =>
          updateBannerStatus(
            banner.id,
            active
          ),

      successText:
        active

          ? "Banner enabled successfully. Homepage publication depends on its promotional dates."

          : "Banner disabled successfully. It is no longer available through the public banner API.",
    });
  }

  // =======================================================
  // CHANGE BANNER DISPLAY ORDER
  // =======================================================

  async function handleUpdateOrder(
    banner,
    displayOrder
  ) {

    if (
      !banner ||
      !validBannerId(banner.id) ||
      !Number.isInteger(displayOrder) ||
      displayOrder < 0 ||
      displayOrder > 2147483647
    ) {

      setOperationError(
        "A valid non-negative display order is required."
      );

      return false;
    }

    return runMutation({

      bannerId:
        banner.id,

      execute:
        () =>
          updateBannerOrder(
            banner.id,
            displayOrder
          ),

      successText:
        "Banner display order updated successfully.",
    });
  }

  // =======================================================
  // SOFT REMOVE OFFER BANNER
  //
  // Existing promotional metadata, image and
  // historical database records remain preserved.
  // =======================================================

  async function handleRemoveBanner(banner) {

    if (
      !banner ||
      !validBannerId(banner.id)
    ) {

      setOperationError(
        "A valid banner is required for removal."
      );

      return false;
    }

    return runMutation({

      bannerId:
        banner.id,

      removing:
        true,

      execute:
        () =>
          removeBanner(
            banner.id
          ),

      successText:
        "Offer banner removed successfully. Its historical database record has been preserved.",
    });
  }

  // =======================================================
  // ACKNOWLEDGE UNCERTAIN CREATION
  //
  // This does not create another banner.
  //
  // The Factory Manager must first refresh and review
  // the registered banner list.
  //
  // Only then can the creation lock be cleared.
  // =======================================================

  async function acknowledgeCreationReview() {

    if (
      submitting ||
      refreshing ||
      activeTab !== "MANAGE"
    ) {
      return;
    }

    const proceed =
      window.confirm(

        "Have you checked the registered banners " +

        "to confirm whether the previous upload was saved? " +

        "Only continue if you are ready to allow a new upload."
      );

    if (!proceed) {
      return;
    }

    const refreshed =
      await loadData();

    if (
      refreshed &&
      mountedRef.current
    ) {

      setUncertainCreation(false);

      setOperationError("");

      setSuccessMessage(
        "Banner creation is available again. " +
        "Only submit a new banner if it does not already exist."
      );
    }
  }

  // =======================================================
  // SUMMARY CARD CONFIGURATION
  //
  // Existing summary information and styling preserved.
  // =======================================================

  const summaryCards = [

    {
      label:
        "Total Banners",

      value:
        summary.totalBanners,

      description:
        "All registered nonremoved banners.",

      icon:
        Images,

      colorClass:
        "text-[#17265B]",

      backgroundClass:
        "bg-[#EDF1FF]",
    },

    {
      label:
        "Active Banners",

      value:
        summary.activeBanners,

      description:
        "Eligible for public homepage display.",

      icon:
        Eye,

      colorClass:
        "text-emerald-600",

      backgroundClass:
        "bg-emerald-50",
    },

    {
      label:
        "Scheduled",

      value:
        summary.scheduledBanners,

      description:
        "Enabled upcoming promotions.",

      icon:
        CalendarClock,

      colorClass:
        "text-[#3654FF]",

      backgroundClass:
        "bg-[#EDF1FF]",
    },

    {
      label:
        "Inactive",

      value:
        summary.inactiveBanners,

      description:
        "Disabled promotional banners.",

      icon:
        EyeOff,

      colorClass:
        "text-slate-600",

      backgroundClass:
        "bg-slate-100",
    },

    {
      label:
        "Expired",

      value:
        summary.expiredBanners,

      description:
        "Enabled offers whose dates have ended.",

      icon:
        CalendarX,

      colorClass:
        "text-amber-600",

      backgroundClass:
        "bg-amber-50",
    },
  ];

  // =======================================================
  // MAIN RENDER
  //
  // Updated Factory Manager responsibility information.
  //
  // Existing page layout, controls, summary cards,
  // tabs and management functionality preserved.
  // =======================================================

  return (

    <div className="space-y-6 text-[#17265B]">

      {/* ===============================================
          UPDATED FACTORY MANAGER PAGE HERO
          =============================================== */}

      <section className="overflow-hidden rounded-[24px] bg-[#17265B] px-5 py-6 text-white shadow-sm sm:px-8 sm:py-8">

        <div className="flex flex-wrap items-start justify-between gap-5">

          <div className="flex items-start gap-4">

            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#3654FF] shadow-lg shadow-blue-950/20">

              <Images size={28} />

            </div>

            <div>

              {/* UPDATED DASHBOARD CATEGORY */}

              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">

                Factory Management

              </p>

              <h2 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">

                Offer Banner Management

              </h2>

              <p className="mt-2 max-w-2xl text-xs leading-6 text-blue-100/80 sm:text-sm">

                Create seasonal promotions, upload promotional images, schedule offers and manage advertisements displayed on the public Seventeen Ice Cream homepage.

              </p>

            </div>

          </div>

          <div className="flex flex-wrap gap-2">

            <button
              type="button"
              onClick={() =>
                loadData()
              }
              disabled={
                refreshing ||
                submitting
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
            >

              <RefreshCw
                size={16}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />

              Refresh Data

            </button>

            <button
              type="button"
              onClick={openAddForm}
              disabled={
                actionsDisabled ||
                uncertainCreation
              }
              className={primaryButton}
            >

              <Plus size={17} />

              Add New Banner

            </button>

          </div>

        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-white/10 pt-4 text-[11px] text-blue-100/80">

          {/* UPDATED AUTHORIZED ROLE LABEL */}

          <div className="flex items-center gap-2">

            <ShieldCheck size={15} />

            Factory Manager Access

          </div>

          <div className="flex items-center gap-2">

            <Globe size={15} />

            Public Homepage Promotions

          </div>

          <div>

            Last successful refresh:{" "}

            {formatRefreshTime(lastRefresh)}

          </div>

        </div>

      </section>

      {/* ===============================================
          DATA LOADING ERRORS
          =============================================== */}

      {loadError && (

        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4"
        >

          <div className="flex flex-1 items-start gap-3">

            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0 text-red-600"
            />

            <div>

              <p className="text-sm font-bold text-red-700">

                Unable to Load Banner Data

              </p>

              <p className="mt-1 text-xs leading-5 text-red-700">

                {loadError}

              </p>

              <p className="mt-2 text-[11px] text-red-600">

                Banner modifications are disabled until a successful refresh.

              </p>

            </div>

          </div>

          <button
            type="button"
            onClick={() =>
              loadData()
            }
            disabled={
              refreshing ||
              submitting
            }
            className={secondaryButton}
          >

            <RefreshCw
              size={14}
              className={
                refreshing
                  ? "animate-spin"
                  : ""
              }
            />

            Retry

          </button>

        </div>

      )}

      {/* ===============================================
          OPERATION ERROR
          =============================================== */}

      {operationError && (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4"
        >

          <AlertCircle
            size={20}
            className="mt-0.5 shrink-0 text-red-600"
          />

          <div>

            <p className="text-sm font-bold text-red-700">

              Banner Operation Not Completed

            </p>

            <p className="mt-1 text-xs leading-6 text-red-700">

              {operationError}

            </p>

          </div>

        </div>

      )}

      {/* ===============================================
          SUCCESS NOTIFICATION
          =============================================== */}

      {successMessage && (

        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"
        >

          <CheckCircle2
            size={20}
            className="mt-0.5 shrink-0 text-emerald-600"
          />

          <div className="flex-1">

            <p className="text-sm font-bold text-emerald-700">

              Operation Successful

            </p>

            <p className="mt-1 text-xs leading-6 text-emerald-700">

              {successMessage}

            </p>

          </div>

          <button
            type="button"
            onClick={() =>
              setSuccessMessage("")
            }
            className="text-xs font-bold text-emerald-700 underline"
          >

            Dismiss

          </button>

        </div>

      )}

      {/* ===============================================
          UNCERTAIN UPLOAD WARNING
          =============================================== */}

      {uncertainCreation && (

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">

          <div className="flex items-start gap-3">

            <AlertCircle
              size={21}
              className="shrink-0 text-amber-600"
            />

            <div className="flex-1">

              <h3 className="text-sm font-extrabold text-amber-900">

                Previous Upload Requires Verification

              </h3>

              <p className="mt-2 text-xs leading-6 text-amber-800">

                The previous upload may have reached the database even though its response could not be confirmed. Check the registered banner list to prevent creating a duplicate promotional banner.

              </p>

              <div className="mt-4 flex flex-wrap gap-2">

                {activeTab !== "MANAGE" && (

                  <button
                    type="button"
                    onClick={() =>
                      changeTab("MANAGE")
                    }
                    disabled={submitting}
                    className={secondaryButton}
                  >

                    <ClipboardList size={15} />

                    Review Registered Banners

                  </button>

                )}

                {activeTab === "MANAGE" && (

                  <button
                    type="button"
                    onClick={
                      acknowledgeCreationReview
                    }
                    disabled={

                      submitting ||

                      refreshing ||

                      !dataReady

                    }
                    className={secondaryButton}
                  >

                    <CheckCircle2 size={15} />

                    I Have Reviewed the Banner List

                  </button>

                )}

              </div>

            </div>

          </div>

        </div>

      )}

      {/* ===============================================
          SUMMARY CARDS
          =============================================== */}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">

        {summaryCards.map(
          (card) => (

            <SummaryCard
              key={card.label}
              {...card}
              value={
                summaryAvailable
                  ? card.value
                  : null
              }
            />

          )
        )}

      </div>

      {/* ===============================================
          MANAGEMENT TABS
          =============================================== */}

      <div className={`${cardClass} p-2`}>

        <div
          role="group"
          aria-label="Offer banner management sections"
          className="flex flex-wrap gap-2"
        >

          {TABS.map(
            ({
              id,
              label,
              icon: Icon,
            }) => {

              const selected =
                activeTab === id;

              const tabLabel =
                id === "ADD" &&
                editingBanner

                  ? "Edit Banner"

                  : label;

              return (

                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    changeTab(id)
                  }
                  disabled={submitting}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold transition sm:flex-none ${
                    selected

                      ? "bg-[#3654FF] text-white shadow-sm"

                      : "text-[#71809C] hover:bg-[#EDF1FF] hover:text-[#3654FF]"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >

                  <Icon size={17} />

                  {tabLabel}

                </button>
              );
            }
          )}

        </div>

      </div>

      {/* ===============================================
          SUGGESTED DISPLAY ORDER WARNING
          =============================================== */}

      {orderWarning && activeTab === "ADD" && (

        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">

          <Info
            size={17}
            className="shrink-0"
          />

          {orderWarning}

        </div>

      )}

      {/* ===============================================
          INITIAL LOADING
          =============================================== */}

      {loading && activeTab !== "PREVIEW" ? (

        <section className={`${cardClass} flex flex-col items-center justify-center gap-3 p-12`}>

          <Loader2
            size={32}
            className="animate-spin text-[#3654FF]"
          />

          <p className="text-sm font-medium text-[#71809C]">

            Loading offer banner management...

          </p>

        </section>

      ) : activeTab === "ADD" ? (

        // ===============================================
        // CREATE OR EDIT BANNER
        //
        // Existing BannerUploadForm props preserved.
        // ===============================================

        <BannerUploadForm
          key={`${editingBanner?.id ?? "NEW"}-${formVersion}`}
          initialBanner={editingBanner}
          nextDisplayOrder={nextOrder}
          submitting={submitting}
          disabled={

            actionsDisabled ||

            (
              !editingBanner &&
              uncertainCreation
            )

          }
          onSubmit={handleSaveBanner}
          onCancel={cancelEditing}
        />

      ) : activeTab === "MANAGE" ? (

        // ===============================================
        // REGISTERED BANNER MANAGEMENT
        //
        // Existing BannerManagementTable props preserved.
        // ===============================================

        <BannerManagementTable
          banners={banners}
          loading={loading}
          refreshing={refreshing}
          disabled={actionsDisabled}
          busyBannerId={busyBannerId}
          onRefresh={() => loadData()}
          onAdd={openAddForm}
          onEdit={openEditForm}
          onToggleStatus={handleToggleStatus}
          onUpdateOrder={handleUpdateOrder}
          onRemove={handleRemoveBanner}
        />

      ) : (

        // ===============================================
        // ACTUAL PUBLIC HOMEPAGE PREVIEW
        //
        // Existing public API behavior preserved.
        // ===============================================

        <PublishedBannerPreview />

      )}

      {/* ===============================================
          MANAGEMENT INFORMATION
          =============================================== */}

      <section className={`${cardClass} p-5`}>

        <div className="flex items-start gap-3">

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">

            <Info size={20} />

          </div>

          <div>

            <h3 className="text-sm font-extrabold text-[#17265B]">

              About Offer Banner Publication

            </h3>

            <p className="mt-2 text-xs leading-6 text-[#71809C]">

              Only enabled banners within their configured promotional periods are publicly available. Future promotions become eligible automatically when their start dates are reached. Expired, inactive and removed banners are excluded from the public API.

            </p>

            <p className="mt-2 text-xs leading-6 text-[#71809C]">

              Promotional dates follow the Asia/Colombo timezone. Banner images and promotional information are stored permanently in PostgreSQL through the Spring Boot backend.

            </p>

            <p className="mt-2 text-xs leading-6 text-[#71809C]">

              Publishing an offer banner does not modify existing wholesale prices, retail prices, production batches, coolroom inventory or customer payment records.

            </p>

          </div>

        </div>

      </section>

    </div>
  );
}