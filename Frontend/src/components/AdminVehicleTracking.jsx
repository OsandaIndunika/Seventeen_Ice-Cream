import {
    useCallback,
    useRef,
  } from "react";
  
  import {
    MapPinned,
    Truck,
    Radio,
    RefreshCw,
    ShieldCheck,
    Play,
    Pause,
    AlertCircle,
    AlertTriangle,
    Info,
    Clock3,
    Wifi,
    WifiOff,
    Loader2,
    Trash2,
    Route,
    Navigation,
  } from "lucide-react";
  
  // =====================================================
  // VEHICLE TRACKING COMPONENTS
  // =====================================================
  
  import LiveVehicleMap from
    "./LiveVehicleMap";
  
  import VehicleTrackingSummary from
    "./VehicleTrackingSummary";
  
  import VehicleTrackingTable from
    "./VehicleTrackingTable";
  
  import VehicleTrackingDetails from
    "./VehicleTrackingDetails";
  
  // =====================================================
  // VEHICLE TRACKING HOOK
  //
  // Handles:
  //
  // - Automatic GPS retrieval.
  // - Previous and current vehicle positions.
  // - Movement detection.
  // - Estimated speed.
  // - Observed route history.
  // - Vehicle selection.
  // - Follow vehicle state.
  // - Connection error handling.
  // - Request cancellation.
  // =====================================================
  
  import useAdminVehicleTracking from
    "../hooks/useAdminVehicleTracking";
  
  // =====================================================
  // SEVENTEEN ICE CREAM THEME
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const PRIMARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-4 py-3 text-xs " +
    "font-bold text-white transition hover:bg-[#2845E5] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const SECONDARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-4 py-3 text-xs font-bold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const HERO_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-white/20 bg-white/10 " +
    "px-4 py-3 text-xs font-bold text-white " +
    "transition hover:bg-white/20 " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // =====================================================
  // LIVE TRACKING SETTINGS
  //
  // Admin retrieves the latest GPS information
  // approximately every three seconds.
  //
  // The delivery person remains responsible
  // for transmitting actual GPS coordinates.
  //
  // No artificial GPS positions are generated.
  // =====================================================
  
  const REFRESH_INTERVAL = 3000;
  
  // =====================================================
  // FORMAT LAST REFRESH TIME
  // =====================================================
  
  function formatDateTime(value) {
    if (!value) {
      return "Not refreshed";
    }
  
    const date =
      value instanceof Date
        ? value
        : new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "Not refreshed";
    }
  
    return date.toLocaleString("en-LK", {
      timeZone: "Asia/Colombo",
  
      day: "2-digit",
  
      month: "short",
  
      year: "numeric",
  
      hour: "2-digit",
  
      minute: "2-digit",
  
      second: "2-digit",
    });
  }
  
  // =====================================================
  // FORMAT REFRESH AGE
  // =====================================================
  
  function formatRefreshAge(seconds) {
    if (
      typeof seconds !== "number" ||
      !Number.isFinite(seconds) ||
      seconds < 0
    ) {
      return "Not available";
    }
  
    if (seconds < 60) {
      return `${Math.floor(seconds)} seconds ago`;
    }
  
    if (seconds < 3600) {
      return `${Math.floor(seconds / 60)} minutes ago`;
    }
  
    if (seconds < 86400) {
      return `${Math.floor(seconds / 3600)} hours ago`;
    }
  
    return `${Math.floor(seconds / 86400)} days ago`;
  }
  
  // =====================================================
  // CONNECTION STATUS COMPONENT
  //
  // Backend connection status is separate from
  // individual vehicle GPS tracking status.
  //
  // A connected backend does not mean that every
  // registered delivery vehicle is currently live.
  // =====================================================
  
  function ConnectionStatus({
    connectionStatus,
  
    autoRefresh,
  
    isStale,
  }) {
    // Authentication or authorization failure.
  
    if (
      connectionStatus === "UNAUTHORIZED"
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
  
          <ShieldCheck size={14} />
  
          Access Denied
  
        </span>
      );
    }
  
    // Automatic refresh paused.
  
    if (
      !autoRefresh ||
      connectionStatus === "PAUSED"
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-700">
  
          <Pause size={13} />
  
          Auto Refresh Paused
  
        </span>
      );
    }
  
    // Initial connection.
  
    if (
      connectionStatus === "CONNECTING"
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
  
          <Loader2
            size={14}
            className="animate-spin"
          />
  
          Connecting
  
        </span>
      );
    }
  
    // Successful current connection.
  
    if (
      connectionStatus === "CONNECTED" &&
      !isStale
    ) {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
  
          <span className="relative flex h-2.5 w-2.5">
  
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
  
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
  
          </span>
  
          Tracking Connected
  
        </span>
      );
    }
  
    // Connection failure or outdated data.
  
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
  
        <WifiOff size={14} />
  
        Tracking Data Outdated
  
      </span>
    );
  }
  
  // =====================================================
  // MAIN ADMIN LIVE VEHICLE TRACKING COMPONENT
  //
  // This component combines:
  //
  // 1. VehicleTrackingSummary.jsx
  // 2. LiveVehicleMap.jsx
  // 3. VehicleTrackingTable.jsx
  // 4. VehicleTrackingDetails.jsx
  // 5. useAdminVehicleTracking.js
  //
  // Backend:
  //
  // GET /api/admin/vehicle-tracking/locations
  //
  // Authorization:
  //
  // ADMIN only.
  //
  // No inventory, order, sales, payment or GPS
  // database records are modified here.
  // =====================================================
  
  export default function AdminVehicleTracking() {
    // ===================================================
    // MAP SECTION REFERENCE
    //
    // Used to scroll back to the map when a vehicle
    // is selected from the tracking table.
    // ===================================================
  
    const mapSectionRef = useRef(null);
  
    // ===================================================
    // LIVE TRACKING DATA AND OPERATIONS
    //
    // All automatic request handling belongs to the hook.
    //
    // No duplicate polling interval is created inside
    // AdminVehicleTracking.jsx.
    // ===================================================
  
    const {
      // Vehicle information.
  
      vehicles,
  
      locatedVehicles,
  
      summary,
  
      // Selected vehicle.
  
      selectedVehicleId,
  
      selectedVehicle,
  
      selectVehicle,
  
      clearSelection,
  
      // Follow vehicle.
  
      followVehicle,
  
      enableFollowVehicle,
  
      disableFollowVehicle,
  
      // Loading information.
  
      loading,
  
      refreshing,
  
      dataReady,
  
      // Error information.
  
      error,
  
      errorStatus,
  
      authorizationFailed,
  
      // Backend connection.
  
      connectionStatus,
  
      isConnected,
  
      isStale,
  
      lastUpdated,
  
      secondsSinceRefresh,
  
      // Automatic refresh.
  
      autoRefresh,
  
      refreshInterval,
  
      refreshNow,
  
      pauseTracking,
  
      resumeTracking,
  
      // Local route history.
  
      clearVehicleRoute,
  
      clearAllRoutes,
  
    } = useAdminVehicleTracking({
      enabled: true,
  
      refreshInterval:
        REFRESH_INTERVAL,
  
      pauseWhenHidden: true,
    });
  
    // ===================================================
    // MANUAL REFRESH
    //
    // Retrieves the latest GPS positions immediately.
    //
    // Prevents duplicate requests while another
    // refresh is already in progress.
    // ===================================================
  
    const handleRefresh =
      useCallback(() => {
        if (refreshing) {
          return;
        }
  
        void refreshNow();
      }, [
        refreshing,
  
        refreshNow,
      ]);
  
    // ===================================================
    // PAUSE OR RESUME AUTOMATIC TRACKING
    //
    // Pausing Admin polling does not stop the Delivery
    // Person Dashboard from transmitting GPS coordinates.
    //
    // Existing stored GPS positions remain available.
    // ===================================================
  
    function handleToggleTracking() {
      if (authorizationFailed) {
        return;
      }
  
      if (autoRefresh) {
        pauseTracking();
  
        return;
      }
  
      void resumeTracking();
    }
  
    // ===================================================
    // SCROLL TO MAP
    //
    // Useful when selecting a vehicle from the
    // tracking table below the map.
    // ===================================================
  
    const scrollToMap =
      useCallback(() => {
        const reduceMotion =
          typeof window.matchMedia === "function" &&
          window.matchMedia(
            "(prefers-reduced-motion: reduce)"
          ).matches;
  
        mapSectionRef.current?.scrollIntoView({
          behavior:
            reduceMotion ? "auto" : "smooth",
  
          block: "start",
        });
      }, []);
  
    // ===================================================
    // SELECT INDIVIDUAL VEHICLE
    //
    // When a different vehicle is selected,
    // stop following the previous vehicle.
    //
    // Selection from the map does not cause the page
    // to scroll unnecessarily.
    // ===================================================
  
    const handleSelectVehicle =
      useCallback(
        (vehicleId) => {
          if (
            String(vehicleId) !==
            String(selectedVehicleId)
          ) {
            disableFollowVehicle();
          }
  
          selectVehicle(vehicleId);
        },
        [
          selectedVehicleId,
  
          selectVehicle,
  
          disableFollowVehicle,
        ]
      );
  
    // ===================================================
    // SELECT VEHICLE FROM TABLE
    //
    // Selects the vehicle and scrolls to the map.
    // ===================================================
  
    const handleTableSelectVehicle =
      useCallback(
        (vehicleId) => {
          handleSelectVehicle(vehicleId);
  
          scrollToMap();
        },
        [
          handleSelectVehicle,
  
          scrollToMap,
        ]
      );
  
    // ===================================================
    // FOLLOW INDIVIDUAL VEHICLE
    //
    // Actual map movement is handled by
    // LiveVehicleMap.jsx.
    //
    // The hook maintains the currently followed
    // vehicle selection.
    // ===================================================
  
    const handleFollowVehicle =
      useCallback(
        (vehicleId) => {
          return enableFollowVehicle(
            vehicleId
          );
        },
        [
          enableFollowVehicle,
        ]
      );
  
    // ===================================================
    // FOLLOW VEHICLE FROM TABLE
    // ===================================================
  
    const handleTableFollowVehicle =
      useCallback(
        (vehicleId) => {
          const following =
            enableFollowVehicle(
              vehicleId
            );
  
          if (following) {
            scrollToMap();
          }
  
          return following;
        },
        [
          enableFollowVehicle,
  
          scrollToMap,
        ]
      );
  
    // ===================================================
    // CLEAR ALL LOCALLY OBSERVED ROUTES
    //
    // Only clears the route points maintained by
    // the current browser session.
    //
    // Does not modify PostgreSQL records.
    //
    // Latest vehicle coordinates remain available.
    // ===================================================
  
    function handleClearAllRoutes() {
      const confirmed =
        window.confirm(
          "Clear all locally observed delivery vehicle routes? " +
          "The latest vehicle positions will remain available. " +
          "No database records will be deleted."
        );
  
      if (!confirmed) {
        return;
      }
  
      clearAllRoutes();
    }
  
    // ===================================================
    // CHECK WHETHER OBSERVED ROUTE HISTORY EXISTS
    // ===================================================
  
    const hasObservedRoutes =
      vehicles.some(
        (vehicle) =>
          Number(vehicle.routePointCount) > 1
      );
  
    // ===================================================
    // CHECK WHETHER ANY VEHICLE HAS A LOCATION
    // ===================================================
  
    const hasLocatedVehicles =
      locatedVehicles.length > 0;
  
    // ===================================================
    // MAIN RENDER
    // ===================================================
  
    return (
      <div className="space-y-6 text-[#17265B]">
  
        {/* ===============================================
            PAGE HERO
            =============================================== */}
  
        <section className="overflow-hidden rounded-[24px] bg-[#17265B] px-5 py-6 text-white shadow-sm sm:px-8 sm:py-8">
  
          <div className="flex flex-wrap items-start justify-between gap-5">
  
            <div className="flex items-start gap-4">
  
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#3654FF] shadow-lg shadow-blue-950/20">
  
                <MapPinned size={28} />
  
              </div>
  
              <div>
  
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">
  
                  Administration
  
                </p>
  
                <h2 className="mt-2 text-xl font-extrabold tracking-tight sm:text-2xl">
  
                  Live Vehicle Tracking
  
                </h2>
  
                <p className="mt-2 max-w-2xl text-xs leading-6 text-blue-100/80 sm:text-sm">
  
                  Monitor delivery vehicle locations,
                  view recorded movement routes,
                  inspect GPS tracking status and
                  follow individual delivery vehicles
                  on an interactive map.
  
                </p>
  
              </div>
  
            </div>
  
            {/* HERO ACTION BUTTONS */}
  
            <div className="flex flex-wrap items-center gap-2">
  
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className={HERO_BUTTON}
              >
  
                <RefreshCw
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                {refreshing
                  ? "Refreshing..."
                  : "Refresh Locations"}
  
              </button>
  
              <button
                type="button"
                onClick={handleToggleTracking}
                disabled={
                  authorizationFailed
                }
                className={PRIMARY_BUTTON}
              >
  
                {autoRefresh ? (
                  <Pause size={16} />
                ) : (
                  <Play size={16} />
                )}
  
                {autoRefresh
                  ? "Pause Auto Refresh"
                  : "Resume Auto Refresh"}
  
              </button>
  
            </div>
  
          </div>
  
          {/* HERO INFORMATION FOOTER */}
  
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-white/10 pt-4 text-[11px] text-blue-100/80">
  
            <div className="flex items-center gap-2">
  
              <ShieldCheck size={15} />
  
              Administrator Read-only Access
  
            </div>
  
            <div className="flex items-center gap-2">
  
              <Radio size={15} />
  
              {autoRefresh
                ? `Refresh Every ${refreshInterval / 1000} Seconds`
                : "Automatic Refresh Paused"}
  
            </div>
  
            <div className="flex items-center gap-2">
  
              <Clock3 size={15} />
  
              Asia/Colombo
  
            </div>
  
          </div>
  
        </section>
  
        {/* ===============================================
            BACKEND CONNECTION STATUS
            =============================================== */}
  
        <section className={`${CARD_CLASS} p-4 sm:p-5`}>
  
          <div className="flex flex-wrap items-center justify-between gap-4">
  
            <div className="flex flex-wrap items-center gap-3">
  
              <div className={`rounded-xl p-3 ${
                isConnected &&
                !isStale &&
                autoRefresh
  
                  ? "bg-emerald-50 text-emerald-600"
  
                  : "bg-amber-50 text-amber-600"
              }`}>
  
                {isConnected &&
                !isStale &&
                autoRefresh ? (
  
                  <Wifi size={22} />
  
                ) : (
  
                  <WifiOff size={22} />
  
                )}
  
              </div>
  
              <div>
  
                <h3 className="text-sm font-bold text-[#17265B]">
  
                  Tracking Service Connection
  
                </h3>
  
                <div className="mt-2">
  
                  <ConnectionStatus
                    connectionStatus={
                      connectionStatus
                    }
                    autoRefresh={
                      autoRefresh
                    }
                    isStale={
                      isStale
                    }
                  />
  
                </div>
  
              </div>
  
            </div>
  
            {/* LAST SUCCESSFUL REFRESH */}
  
            <div className="text-xs text-[#71809C]">
  
              <p>
                Last successful refresh
              </p>
  
              <p className="mt-1 font-bold text-[#17265B]">
  
                {formatDateTime(lastUpdated)}
  
              </p>
  
              <p className="mt-1">
  
                {formatRefreshAge(
                  secondsSinceRefresh
                )}
  
              </p>
  
            </div>
  
          </div>
  
        </section>
  
        {/* ===============================================
            AUTHENTICATION / AUTHORIZATION FAILURE
            =============================================== */}
  
        {authorizationFailed && (
  
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-5"
          >
  
            <div className="flex flex-wrap items-start justify-between gap-4">
  
              <div className="flex items-start gap-3">
  
                <ShieldCheck
                  size={24}
                  className="mt-0.5 shrink-0 text-red-600"
                />
  
                <div>
  
                  <h3 className="text-sm font-extrabold text-red-800">
  
                    {errorStatus === 401
  
                      ? "Administrator Authentication Required"
  
                      : "Vehicle Tracking Access Denied"}
  
                  </h3>
  
                  <p className="mt-2 text-xs leading-6 text-red-700">
  
                    {error ||
                      "Only authorized Administrators can retrieve live delivery vehicle locations."}
  
                  </p>
  
                  <p className="mt-2 text-xs leading-6 text-red-700">
  
                    Protected vehicle locations and
                    locally observed routes have been
                    cleared from this tracking session.
  
                  </p>
  
                  <p className="mt-2 text-xs leading-6 text-red-700">
  
                    Automatic requests are blocked
                    until authentication is restored.
  
                  </p>
  
                </div>
  
              </div>
  
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className={SECONDARY_BUTTON}
              >
  
                <RefreshCw
                  size={15}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Retry Connection
  
              </button>
  
            </div>
  
          </section>
  
        )}
  
        {/* ===============================================
            GENERAL TRACKING CONNECTION ERROR
            =============================================== */}
  
        {error && !authorizationFailed && (
  
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-5"
          >
  
            <div className="flex flex-wrap items-start justify-between gap-4">
  
              <div className="flex items-start gap-3">
  
                <AlertCircle
                  size={23}
                  className="mt-0.5 shrink-0 text-red-600"
                />
  
                <div>
  
                  <h3 className="text-sm font-extrabold text-red-800">
  
                    Unable to Refresh Vehicle Locations
  
                  </h3>
  
                  <p className="mt-2 text-xs leading-6 text-red-700">
  
                    {error}
  
                  </p>
  
                  {dataReady ? (
  
                    <p className="mt-2 text-xs leading-6 text-red-700">
  
                      The last successfully retrieved
                      vehicle positions remain available.
                      These positions may no longer
                      represent the current locations.
  
                    </p>
  
                  ) : (
  
                    <p className="mt-2 text-xs leading-6 text-red-700">
  
                      Current vehicle tracking information
                      has not yet been retrieved successfully.
  
                    </p>
  
                  )}
  
                </div>
  
              </div>
  
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className={SECONDARY_BUTTON}
              >
  
                <RefreshCw
                  size={15}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Retry
  
              </button>
  
            </div>
  
          </section>
  
        )}
  
        {/* ===============================================
            AUTOMATIC REFRESH PAUSED
            =============================================== */}
  
        {!autoRefresh && !authorizationFailed && (
  
          <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
  
            <div className="flex items-start gap-3">
  
              <Pause
                size={20}
                className="mt-0.5 shrink-0 text-amber-600"
              />
  
              <div>
  
                <p className="text-sm font-bold text-amber-800">
  
                  Automatic Tracking Refresh Is Paused
  
                </p>
  
                <p className="mt-1 text-xs leading-5 text-amber-700">
  
                  Displayed vehicle positions will not
                  automatically refresh until tracking
                  is resumed. Delivery personnel can
                  continue transmitting GPS locations.
  
                </p>
  
              </div>
  
            </div>
  
            <button
              type="button"
              onClick={handleToggleTracking}
              className={SECONDARY_BUTTON}
            >
  
              <Play size={15} />
  
              Resume Tracking
  
            </button>
  
          </div>
  
        )}
  
        {/* ===============================================
            STALE TRACKING DATA WARNING
            =============================================== */}
  
        {isStale &&
          autoRefresh &&
          !error &&
          !authorizationFailed && (
  
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
  
              <AlertTriangle
                size={21}
                className="mt-0.5 shrink-0 text-amber-600"
              />
  
              <div>
  
                <p className="text-sm font-bold text-amber-800">
  
                  Tracking Information May Be Outdated
  
                </p>
  
                <p className="mt-1 text-xs leading-5 text-amber-700">
  
                  Recent tracking responses are unavailable.
                  The map currently represents the last
                  successfully received GPS positions.
  
                </p>
  
              </div>
  
            </div>
  
          )}
  
        {/* ===============================================
            VEHICLE TRACKING SUMMARY
  
            Uses the same vehicle location response as
            the map and vehicle tracking table.
  
            No separate summary polling request.
            =============================================== */}
  
        {!authorizationFailed && (
  
          <VehicleTrackingSummary
            summary={summary}
            loading={
              loading && !dataReady
            }
            dataReady={dataReady}
            isStale={isStale}
          />
  
        )}
  
        {/* ===============================================
            INITIAL TRACKING DATA LOADING
            =============================================== */}
  
        {!authorizationFailed &&
          loading &&
          !dataReady && (
  
            <section className={`${CARD_CLASS} flex min-h-[350px] flex-col items-center justify-center gap-4 p-8 text-center`}>
  
              <div className="rounded-2xl bg-[#EDF1FF] p-5 text-[#3654FF]">
  
                <Loader2
                  size={36}
                  className="animate-spin"
                />
  
              </div>
  
              <div>
  
                <h3 className="text-base font-extrabold text-[#17265B]">
  
                  Loading Live Vehicle Tracking
  
                </h3>
  
                <p className="mt-2 max-w-md text-xs leading-6 text-[#71809C]">
  
                  Retrieving registered delivery vehicles,
                  latest GPS coordinates and current
                  tracking information from the backend.
  
                </p>
  
              </div>
  
            </section>
  
          )}
  
        {/* ===============================================
            INITIAL DATA UNAVAILABLE
            =============================================== */}
  
        {!authorizationFailed &&
          !loading &&
          !dataReady && (
  
            <section className={`${CARD_CLASS} p-10 text-center`}>
  
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                <WifiOff size={30} />
  
              </div>
  
              <h3 className="text-lg font-extrabold text-[#17265B]">
  
                Vehicle Tracking Data Unavailable
  
              </h3>
  
              <p className="mx-auto mt-3 max-w-md text-xs leading-6 text-[#71809C]">
  
                The tracking service could not retrieve
                vehicle information. Verify that the
                Spring Boot backend is running and
                the Administrator account is authenticated.
  
              </p>
  
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className={`${PRIMARY_BUTTON} mt-5`}
              >
  
                <RefreshCw
                  size={16}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Refresh Vehicle Locations
  
              </button>
  
            </section>
  
          )}
  
        {/* ===============================================
            MAIN VEHICLE TRACKING WORKSPACE
  
            Render after successful data retrieval.
  
            Existing map remains mounted during
            subsequent automatic refresh operations.
  
            This prevents unnecessary map recreation
            and preserves marker animation.
            =============================================== */}
  
        {!authorizationFailed && dataReady && (
  
          <>
  
            {/* ===========================================
                NO REGISTERED VEHICLE LOCATIONS WARNING
                =========================================== */}
  
            {!hasLocatedVehicles && (
  
              <div className="flex items-start gap-3 rounded-2xl border border-[#CBD5FF] bg-[#EDF1FF] p-4">
  
                <MapPinned
                  size={23}
                  className="mt-0.5 shrink-0 text-[#3654FF]"
                />
  
                <div>
  
                  <h3 className="text-sm font-extrabold text-[#17265B]">
  
                    Waiting for Vehicle GPS Locations
  
                  </h3>
  
                  <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                    Registered delivery vehicles will
                    appear on the map when valid GPS
                    coordinates are received from the
                    Delivery Person Dashboard.
  
                  </p>
  
                  <p className="mt-1 text-xs leading-6 text-[#71809C]">
  
                    The delivery person must select a
                    vehicle and enable location permissions
                    before GPS tracking can begin.
  
                  </p>
  
                </div>
  
              </div>
  
            )}
  
            {/* ===========================================
                MAP AND SELECTED VEHICLE DETAILS
                =========================================== */}
  
            <div
              ref={mapSectionRef}
              className="scroll-mt-28"
            >
  
              <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_360px]">
  
                {/* LIVE VEHICLE MAP */}
  
                <div className="min-w-0">
  
                  <LiveVehicleMap
                    vehicles={
                      locatedVehicles
                    }
  
                    selectedVehicleId={
                      selectedVehicleId
                    }
  
                    onSelectVehicle={
                      handleSelectVehicle
                    }
  
                    followVehicle={
                      followVehicle
                    }
  
                    onFollowVehicle={
                      handleFollowVehicle
                    }
  
                    onStopFollowing={
                      disableFollowVehicle
                    }
  
                    refreshing={
                      refreshing
                    }
  
                    isStale={
                      isStale
                    }
  
                    onRefresh={
                      handleRefresh
                    }
                  />
  
                </div>
  
                {/* SELECTED VEHICLE DETAILS */}
  
                <div className="min-w-0">
  
                  <VehicleTrackingDetails
                    vehicle={
                      selectedVehicle
                    }
  
                    followVehicle={
                      followVehicle
                    }
  
                    onFollowVehicle={
                      handleFollowVehicle
                    }
  
                    onStopFollowing={
                      disableFollowVehicle
                    }
  
                    onClearSelection={
                      clearSelection
                    }
  
                    onClearRoute={
                      clearVehicleRoute
                    }
  
                    isStale={
                      isStale
                    }
                  />
  
                </div>
  
              </div>
  
            </div>
  
            {/* ===========================================
                FOLLOW VEHICLE INFORMATION
                =========================================== */}
  
            {followVehicle && selectedVehicle && (
  
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#CBD5FF] bg-[#EDF1FF] p-4">
  
                <div className="flex items-start gap-3">
  
                  <div className="rounded-xl bg-[#3654FF] p-3 text-white">
  
                    <Navigation size={20} />
  
                  </div>
  
                  <div>
  
                    <h3 className="text-sm font-extrabold text-[#17265B]">
  
                      Following Vehicle{" "}
  
                      {selectedVehicle.vehicleNumber}
  
                    </h3>
  
                    <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                      The map automatically follows
                      the latest received position of
                      the selected delivery vehicle.
  
                    </p>
  
                    <p className="mt-1 text-[11px] text-[#71809C]">
  
                      Manually dragging the map will
                      stop automatic following.
  
                    </p>
  
                  </div>
  
                </div>
  
                <button
                  type="button"
                  onClick={
                    disableFollowVehicle
                  }
                  className={SECONDARY_BUTTON}
                >
  
                  <Pause size={15} />
  
                  Stop Following
  
                </button>
  
              </div>
  
            )}
  
            {/* ===========================================
                DELIVERY VEHICLE TABLE
  
                Supports:
  
                - Search vehicle number.
                - Search delivery person name.
                - Filter tracking status.
                - Filter movement status.
                - Sort vehicle information.
                - Locate vehicle on map.
                - Follow selected vehicle.
                =========================================== */}
  
            <VehicleTrackingTable
              vehicles={vehicles}
  
              selectedVehicleId={
                selectedVehicleId
              }
  
              followVehicle={
                followVehicle
              }
  
              loading={
                loading
              }
  
              refreshing={
                refreshing
              }
  
              dataReady={
                dataReady
              }
  
              onSelectVehicle={
                handleTableSelectVehicle
              }
  
              onFollowVehicle={
                handleTableFollowVehicle
              }
  
              onStopFollowing={
                disableFollowVehicle
              }
  
              onRefresh={
                handleRefresh
              }
            />
  
            {/* ===========================================
                OBSERVED ROUTE MANAGEMENT
                =========================================== */}
  
            <section className={`${CARD_CLASS} p-5`}>
  
              <div className="flex flex-wrap items-start justify-between gap-4">
  
                <div className="flex items-start gap-3">
  
                  <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
  
                    <Route size={23} />
  
                  </div>
  
                  <div>
  
                    <h3 className="text-sm font-extrabold text-[#17265B]">
  
                      Observed Delivery Routes
  
                    </h3>
  
                    <p className="mt-2 max-w-2xl text-xs leading-6 text-[#71809C]">
  
                      Route lines are constructed from
                      actual GPS coordinates received
                      during the current Admin tracking
                      session.
  
                    </p>
  
                    <p className="mt-1 max-w-2xl text-xs leading-6 text-[#71809C]">
  
                      Clearing observed routes removes
                      only the locally collected route
                      points. The latest vehicle
                      locations and all backend data
                      remain unchanged.
  
                    </p>
  
                  </div>
  
                </div>
  
                <button
                  type="button"
                  onClick={
                    handleClearAllRoutes
                  }
                  disabled={
                    !hasObservedRoutes
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
  
                  <Trash2 size={16} />
  
                  Clear All Observed Routes
  
                </button>
  
              </div>
  
              {!hasObservedRoutes && (
  
                <div className="mt-4 rounded-xl bg-[#F8FAFF] p-4 text-xs leading-5 text-[#71809C]">
  
                  No travelled route has been recorded
                  during this tracking session yet.
  
                  Route lines will appear as suitable
                  new GPS positions are received.
  
                </div>
  
              )}
  
            </section>
  
          </>
  
        )}
  
        {/* ===============================================
            TRACKING INFORMATION
  
            No independent GPS generation.
  
            No independent inventory calculations.
  
            No additional database writes.
            =============================================== */}
  
        <section className={`${CARD_CLASS} p-5 sm:p-6`}>
  
          <div className="flex items-start gap-3">
  
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
              <Info size={22} />
  
            </div>
  
            <div className="min-w-0 flex-1">
  
              <h3 className="text-base font-extrabold text-[#17265B]">
  
                About Live Vehicle Tracking
  
              </h3>
  
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
  
                {/* GPS SOURCE */}
  
                <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                  <div className="flex items-center gap-2">
  
                    <Radio
                      size={17}
                      className="text-[#3654FF]"
                    />
  
                    <h4 className="text-xs font-bold text-[#17265B]">
  
                      Actual GPS Locations
  
                    </h4>
  
                  </div>
  
                  <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                    Vehicle locations are retrieved
                    from the existing backend GPS
                    records transmitted by authenticated
                    delivery personnel.
  
                    No sample vehicle coordinates are
                    generated by the Admin dashboard.
  
                  </p>
  
                </div>
  
                {/* VEHICLE MOVEMENT */}
  
                <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                  <div className="flex items-center gap-2">
  
                    <Truck
                      size={17}
                      className="text-[#3654FF]"
                    />
  
                    <h4 className="text-xs font-bold text-[#17265B]">
  
                      Moving Vehicle Markers
  
                    </h4>
  
                  </div>
  
                  <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                    Vehicle markers animate between
                    previously received and newly
                    received GPS positions.
  
                    Animation does not predict future
                    vehicle movement or guarantee the
                    exact road travelled.
  
                  </p>
  
                </div>
  
                {/* GPS TRACKING STATUS */}
  
                <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                  <div className="flex items-center gap-2">
  
                    <Clock3
                      size={17}
                      className="text-[#3654FF]"
                    />
  
                    <h4 className="text-xs font-bold text-[#17265B]">
  
                      Tracking Status
  
                    </h4>
  
                  </div>
  
                  <div className="mt-3 space-y-3">
  
                    <div className="flex items-start gap-2">
  
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
  
                      <p className="text-xs leading-5 text-[#71809C]">
  
                        <strong className="text-emerald-700">
  
                          Live:
  
                        </strong>{" "}
  
                        A valid GPS update was received
                        within the last 60 seconds.
  
                      </p>
  
                    </div>
  
                    <div className="flex items-start gap-2">
  
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
  
                      <p className="text-xs leading-5 text-[#71809C]">
  
                        <strong className="text-amber-700">
  
                          Delayed:
  
                        </strong>{" "}
  
                        The latest GPS update is older
                        than 60 seconds but no older
                        than 180 seconds.
  
                      </p>
  
                    </div>
  
                    <div className="flex items-start gap-2">
  
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-slate-500" />
  
                      <p className="text-xs leading-5 text-[#71809C]">
  
                        <strong className="text-slate-700">
  
                          Offline:
  
                        </strong>{" "}
  
                        No recent GPS update has been
                        received for more than
                        180 seconds.
  
                      </p>
  
                    </div>
  
                    <div className="flex items-start gap-2">
  
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-red-400" />
  
                      <p className="text-xs leading-5 text-[#71809C]">
  
                        <strong className="text-red-700">
  
                          No Location:
  
                        </strong>{" "}
  
                        Valid GPS coordinates or
                        reliable location update
                        information are unavailable.
  
                      </p>
  
                    </div>
  
                  </div>
  
                </div>
  
                {/* OBSERVED ROUTE HISTORY */}
  
                <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                  <div className="flex items-center gap-2">
  
                    <Route
                      size={17}
                      className="text-[#3654FF]"
                    />
  
                    <h4 className="text-xs font-bold text-[#17265B]">
  
                      Route History and Distance
  
                    </h4>
  
                  </div>
  
                  <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                    Observed routes and estimated travel
                    distances are calculated using
                    received GPS samples.
  
                    These are approximate observations,
                    not complete historical delivery
                    routes or certified road distances.
  
                  </p>
  
                  <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                    Route points are retained in memory
                    during the current tracking session.
                    Leaving the tracking page or reloading
                    the application clears this local
                    route history.
  
                  </p>
  
                </div>
  
              </div>
  
              {/* SECURITY INFORMATION */}
  
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
  
                <ShieldCheck
                  size={20}
                  className="mt-0.5 shrink-0 text-blue-600"
                />
  
                <div>
  
                  <p className="text-xs font-bold text-blue-800">
  
                    Authorized Read-only Monitoring
  
                  </p>
  
                  <p className="mt-2 text-xs leading-6 text-blue-700">
  
                    This tracking page is intended for
                    authorized factory delivery operations.
  
                    The Administrator can monitor
                    recorded vehicle locations but cannot
                    modify GPS coordinates, change vehicle
                    assignments, update delivery orders
                    or modify existing inventory through
                    this tracking module.
  
                  </p>
  
                  <p className="mt-2 text-xs leading-6 text-blue-700">
  
                    Tracking should be limited to
                    authorized working sessions, with
                    delivery personnel informed about
                    location monitoring.
  
                  </p>
  
                </div>
  
              </div>
  
            </div>
  
          </div>
  
        </section>
  
      </div>
    );
  }