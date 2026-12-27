import {
    useEffect,
    useMemo,
    useRef,
  } from "react";
  
  import {
    MapPin,
    LocateFixed,
    Navigation,
    Route,
    Truck,
    Radio,
    Clock,
    Gauge,
    Crosshair,
    AlertCircle,
    Loader2,
    CirclePause,
  } from "lucide-react";
  
  import {
    useMap,
    useMapEvents,
  } from "react-leaflet";
  
  import {
    readDeliveryVehicleLocation,
    normalizeDeliveryVehicleNumber,
    useDeliveryGpsStatus,
  } from "./LiveDeliveryVehicleMarker";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const DEFAULT_STALE_AFTER_MS = 30000;
  
  // =====================================================
  // BUTTON STYLES
  // =====================================================
  
  const buttonClass =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-lg border px-3 py-2 text-xs font-bold " +
    "transition disabled:cursor-not-allowed " +
    "disabled:opacity-50";
  
  const primaryButtonClass =
    buttonClass +
    " border-[#DCE6FF] " +
    "bg-[#EAF0FF] text-[#3654FF] " +
    "hover:bg-blue-100";
  
  const secondaryButtonClass =
    buttonClass +
    " border-slate-200 bg-white " +
    "text-slate-600 hover:bg-slate-50";
  
  const activeButtonClass =
    buttonClass +
    " border-emerald-200 bg-emerald-50 " +
    "text-emerald-700 hover:bg-emerald-100";
  
  // =====================================================
  // FORMAT GPS TIME
  // =====================================================
  
  function formatLastUpdate(timestamp) {
    if (
      timestamp === null ||
      timestamp === undefined
    ) {
      return "Unavailable";
    }
  
    const date = new Date(timestamp);
  
    if (Number.isNaN(date.getTime())) {
      return "Unavailable";
    }
  
    return date.toLocaleTimeString(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        hour: "2-digit",
  
        minute: "2-digit",
  
        second: "2-digit",
      }
    );
  }
  
  // =====================================================
  // FORMAT GPS READING AGE
  // =====================================================
  
  function formatGpsAge(timestamp, now) {
    if (
      timestamp === null ||
      timestamp === undefined
    ) {
      return "Unavailable";
    }
  
    const seconds = Math.max(
      0,
  
      Math.floor(
        (now - timestamp) / 1000
      )
    );
  
    if (seconds < 60) {
      return `${seconds}s ago`;
    }
  
    const minutes =
      Math.floor(seconds / 60);
  
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
  
    const hours =
      Math.floor(minutes / 60);
  
    return `${hours}h ago`;
  }
  
  // =====================================================
  // GPS STATUS BADGE
  // =====================================================
  
  function GpsStatusBadge({ status }) {
    if (status === "LIVE") {
      return (
  
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
  
          <Radio size={13} />
  
          Live GPS
  
        </span>
  
      );
    }
  
    if (status === "DELAYED") {
      return (
  
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
  
          <AlertCircle size={13} />
  
          GPS Delayed
  
        </span>
  
      );
    }
  
    if (status === "WAITING") {
      return (
  
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
  
          <Loader2
  
            size={13}
  
            className="animate-spin"
  
          />
  
          Waiting for GPS
  
        </span>
  
      );
    }
  
    if (status === "STOPPED") {
      return (
  
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
  
          <CirclePause size={13} />
  
          Tracking Stopped
  
        </span>
  
      );
    }
  
    return (
  
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
  
        <AlertCircle size={13} />
  
        GPS Time Unknown
  
      </span>
  
    );
  }
  
  // =====================================================
  // GPS INFORMATION FIELD
  // =====================================================
  
  function GpsInformation({
  
    icon: Icon,
  
    label,
  
    value,
  
  }) {
    return (
  
      <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
  
        <div className="flex items-center gap-1.5">
  
          <Icon
  
            size={15}
  
            className="shrink-0 text-slate-400"
  
          />
  
          <p className="text-[11px] font-medium text-slate-500">
  
            {label}
  
          </p>
  
        </div>
  
        <p className="mt-1.5 break-words text-sm font-bold text-[#17265B]">
  
          {value}
  
        </p>
  
      </div>
  
    );
  }
  
  // =====================================================
  // DELIVERY VEHICLE MAP VIEWPORT
  //
  // IMPORTANT:
  //
  // Mount this component INSIDE the existing
  // React Leaflet MapContainer.
  //
  // This component is responsible only for
  // controlling the existing map viewport.
  //
  // It does not:
  //
  // - Create another map instance.
  // - Create another GPS watcher.
  // - Upload location data.
  // - Retrieve saved shops.
  // - Modify the shop registration form.
  // =====================================================
  
  export function DeliveryVehicleMapViewport({
  
    location = null,
  
    vehicleNumber = "",
  
    trackingActive = false,
  
    followVehicle = false,
  
    centerRequest = 0,
  
    onFollowVehicleChange,
  
    staleAfterMs = DEFAULT_STALE_AFTER_MS,
  
  }) {
    const map = useMap();
  
    // Store the last handled Center on Vehicle
    // request so that it is executed only once.
  
    const lastCenterRequestRef =
      useRef(centerRequest);
  
    const fix = useMemo(
      () =>
        readDeliveryVehicleLocation(
          location,
          vehicleNumber
        ),
      [location, vehicleNumber]
    );
  
    const { status } =
      useDeliveryGpsStatus(
        fix,
        trackingActive,
        staleAfterMs
      );
  
    const latitude =
      fix?.latitude ?? null;
  
    const longitude =
      fix?.longitude ?? null;
  
    const timestamp =
      fix?.timestamp ?? null;
  
    // ===================================================
    // DISABLE FOLLOWING WHEN USER DRAGS THE MAP
    //
    // This lets the delivery person manually
    // inspect saved shop markers and choose
    // new shop locations.
    // ===================================================
  
    useMapEvents({
  
      dragstart() {
        if (followVehicle) {
          onFollowVehicleChange?.(
            false
          );
        }
      },
  
    });
  
    // ===================================================
    // CENTER OR FOLLOW VEHICLE
    //
    // Center on Vehicle:
    //
    // A one-time manual viewport movement.
    //
    // Follow Vehicle:
    //
    // Automatic viewport movement after
    // receiving a recent GPS position.
    //
    // Existing zoom level is preserved.
    // ===================================================
  
    useEffect(() => {
  
      const manualCenterRequested =
        lastCenterRequestRef.current !==
        centerRequest;
  
      lastCenterRequestRef.current =
        centerRequest;
  
      if (
        !trackingActive ||
  
        latitude === null ||
  
        longitude === null
      ) {
        return;
      }
  
      const automaticFollowAllowed =
        followVehicle &&
        status === "LIVE";
  
      // A manual Center on Vehicle action
      // can also display the last available
      // position when GPS is delayed.
      //
      // Automatic following requires a recent
      // live GPS reading.
  
      if (
        !manualCenterRequested &&
        !automaticFollowAllowed
      ) {
        return;
      }
  
      const target = [
        latitude,
        longitude,
      ];
  
      // Avoid repeatedly moving the map
      // for practically identical positions.
  
      const distanceFromCenter =
        map.getCenter().distanceTo(
          target
        );
  
      if (
        !manualCenterRequested &&
        distanceFromCenter < 3
      ) {
        return;
      }
  
      // Respect the device's reduced-motion
      // preference where available.
  
      const reducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
  
      // Stop an outdated viewport animation.
  
      map.stop();
  
      // Recenter while keeping the current
      // map zoom level.
  
      map.panTo(
        target,
        {
          animate: !reducedMotion,
  
          duration: 0.6,
  
          easeLinearity: 0.5,
        }
      );
  
    }, [
  
      map,
  
      latitude,
  
      longitude,
  
      timestamp,
  
      trackingActive,
  
      followVehicle,
  
      centerRequest,
  
      status,
  
    ]);
  
    return null;
  }
  
  // =====================================================
  // MAIN DELIVERY MAP CONTROLS
  //
  // Mount OUTSIDE the MapContainer.
  //
  // This component renders the visible controls
  // inside the existing Shop Visit Location Map
  // header.
  //
  // State is managed by DeliveryShopVisits.jsx.
  // =====================================================
  
  export default function DeliveryMapControls({
  
    location = null,
  
    vehicleNumber = "",
  
    trackingActive = false,
  
    followVehicle = false,
  
    showTrail = true,
  
    savedShopCount = 0,
  
    loading = false,
  
    staleAfterMs = DEFAULT_STALE_AFTER_MS,
  
    onFollowVehicleChange,
  
    onCenterVehicle,
  
    onShowAllShops,
  
    onShowTrailChange,
  
  }) {
    const normalizedVehicle =
      normalizeDeliveryVehicleNumber(
        vehicleNumber
      );
  
    // ===================================================
    // LATEST VALID VEHICLE GPS INFORMATION
    // ===================================================
  
    const fix = useMemo(
      () =>
        readDeliveryVehicleLocation(
          location,
          vehicleNumber
        ),
      [location, vehicleNumber]
    );
  
    const { now, status } =
      useDeliveryGpsStatus(
        fix,
        trackingActive,
        staleAfterMs
      );
  
    const hasVehicle =
      normalizedVehicle !== "";
  
    const hasValidLocation =
      trackingActive &&
      fix !== null;
  
    const canFollowVehicle =
      hasValidLocation &&
      status === "LIVE";
  
    const visibleShopCount =
      Number.isFinite(
        Number(savedShopCount)
      )
        ? Math.max(
            0,
            Math.floor(
              Number(savedShopCount)
            )
          )
        : 0;
  
    // ===================================================
    // FOLLOW VEHICLE
    // ===================================================
  
    function toggleFollowVehicle() {
  
      // Always allow an enabled follow mode to
      // be turned off, even after GPS is delayed.
  
      if (followVehicle) {
        onFollowVehicleChange?.(
          false
        );
  
        return;
      }
  
      if (!canFollowVehicle) {
        return;
      }
  
      onFollowVehicleChange?.(
        true
      );
    }
  
    // ===================================================
    // CENTER ON VEHICLE
    // ===================================================
  
    function handleCenterVehicle() {
      if (!hasValidLocation) {
        return;
      }
  
      onCenterVehicle?.();
    }
  
    // ===================================================
    // DISPLAY ALL SAVED SHOP PINS
    //
    // Disable following before fitting the map
    // to the saved shop positions.
    //
    // This prevents automatic vehicle following
    // from immediately overriding the saved shop
    // map bounds.
    // ===================================================
  
    function handleShowAllShops() {
      if (
        loading ||
        visibleShopCount === 0
      ) {
        return;
      }
  
      onFollowVehicleChange?.(
        false
      );
  
      onShowAllShops?.();
    }
  
    // ===================================================
    // SHOW OR HIDE TRAVELLED PATH
    //
    // This changes visibility only.
    //
    // It does not delete recorded GPS observations.
    // ===================================================
  
    function toggleTrail() {
      onShowTrailChange?.(
        !showTrail
      );
    }
  
    // ===================================================
    // UI
    // ===================================================
  
    return (
  
      <div className="space-y-3">
  
        {/* ============================================= */}
        {/* CURRENT VEHICLE AND GPS STATUS */}
        {/* ============================================= */}
  
        <div className="flex flex-wrap items-center justify-between gap-3">
  
          <div className="flex items-center gap-2">
  
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
  
              <Truck size={19} />
  
            </div>
  
            <div>
  
              <p className="text-[11px] font-medium text-slate-500">
  
                Current Delivery Vehicle
  
              </p>
  
              <p className="text-sm font-bold text-[#17265B]">
  
                {hasVehicle
  
                  ? normalizedVehicle
  
                  : "No vehicle selected"}
  
              </p>
  
            </div>
  
          </div>
  
          <GpsStatusBadge
            status={status}
          />
  
        </div>
  
        {/* ============================================= */}
        {/* MAP CONTROLS */}
        {/* ============================================= */}
  
        <div className="flex flex-wrap items-center gap-2">
  
          {/* FOLLOW VEHICLE */}
  
          <button
  
            type="button"
  
            onClick={
              toggleFollowVehicle
            }
  
            disabled={
              (
                !followVehicle &&
                !canFollowVehicle
              ) ||
              !onFollowVehicleChange
            }
  
            aria-pressed={
              followVehicle
            }
  
            className={
              followVehicle &&
              status === "LIVE"
                ? activeButtonClass
                : secondaryButtonClass
            }
  
            title={
              followVehicle
                ? "Disable automatic vehicle following"
                : "Automatically follow the live vehicle"
            }
  
          >
  
            <Navigation size={15} />
  
            {followVehicle
  
              ? status === "LIVE"
  
                ? "Following Vehicle"
  
                : "Follow Paused"
  
              : "Follow Vehicle"}
  
          </button>
  
          {/* CENTER ON VEHICLE */}
  
          <button
  
            type="button"
  
            onClick={
              handleCenterVehicle
            }
  
            disabled={
              !hasValidLocation ||
              !onCenterVehicle
            }
  
            className={
              primaryButtonClass
            }
  
            title={
              status === "LIVE"
                ? "Center on the current GPS position"
                : "Center on the last available GPS position"
            }
  
          >
  
            <LocateFixed size={15} />
  
            Center on Vehicle
  
          </button>
  
          {/* SHOW ALL SAVED SHOPS */}
  
          <button
  
            type="button"
  
            onClick={
              handleShowAllShops
            }
  
            disabled={
              loading ||
              visibleShopCount === 0 ||
              !onShowAllShops
            }
  
            className={
              primaryButtonClass
            }
  
          >
  
            <MapPin size={15} />
  
            Show All Saved Shops
  
          </button>
  
          {/* TOGGLE TRAVELLED TRAIL */}
  
          <button
  
            type="button"
  
            onClick={
              toggleTrail
            }
  
            disabled={
              !trackingActive ||
              !hasVehicle ||
              !onShowTrailChange
            }
  
            aria-pressed={showTrail}
  
            className={
              showTrail
                ? activeButtonClass
                : secondaryButtonClass
            }
  
            title={
              showTrail
                ? "Hide the observed travelled path"
                : "Show the observed travelled path"
            }
  
          >
  
            <Route size={15} />
  
            {showTrail
  
              ? "Hide Trail"
  
              : "Show Trail"}
  
          </button>
  
        </div>
  
        {/* ============================================= */}
        {/* LIVE GPS INFORMATION */}
        {/* ============================================= */}
  
        {hasValidLocation && (
  
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
  
            <GpsInformation
  
              icon={Gauge}
  
              label={
                status === "LIVE"
                  ? "GPS Speed"
                  : "Last Recorded Speed"
              }
  
              value={
                fix.speedKmh !== null
  
                  ? `${fix.speedKmh.toFixed(1)} km/h`
  
                  : "Unavailable"
              }
  
            />
  
            <GpsInformation
  
              icon={Crosshair}
  
              label="GPS Accuracy"
  
              value={
                fix.accuracy !== null
  
                  ? `${Math.round(
                      fix.accuracy
                    )} m`
  
                  : "Unavailable"
              }
  
            />
  
            <GpsInformation
  
              icon={Clock}
  
              label="Last GPS Update"
  
              value={
                formatGpsTimeAndAge(
                  fix.timestamp,
                  now
                )
              }
  
            />
  
          </div>
  
        )}
  
        {/* ============================================= */}
        {/* GPS WAITING MESSAGE */}
        {/* ============================================= */}
  
        {status === "WAITING" && (
  
          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs leading-relaxed text-blue-700">
  
            <Loader2
  
              size={16}
  
              className="mt-0.5 shrink-0 animate-spin"
  
            />
  
            <p>
  
              Waiting for the latest device GPS location.
              Saved shop locations remain available
              while the vehicle position is being obtained.
  
            </p>
  
          </div>
  
        )}
  
        {/* ============================================= */}
        {/* DELAYED OR UNKNOWN GPS MESSAGE */}
        {/* ============================================= */}
  
        {(status === "DELAYED" ||
          status === "UNKNOWN") && (
  
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">
  
            <AlertCircle
  
              size={16}
  
              className="mt-0.5 shrink-0"
  
            />
  
            <p>
  
              The current vehicle position cannot be
              confirmed as live. The map displays the
              last available GPS reading. Automatic
              following pauses until a recent GPS
              reading becomes available.
  
            </p>
  
          </div>
  
        )}
  
        {/* ============================================= */}
        {/* TRACKING STOPPED MESSAGE */}
        {/* ============================================= */}
  
        {status === "STOPPED" && (
  
          <p className="text-xs leading-relaxed text-slate-500">
  
            Live vehicle tracking is not active.
            You can still view saved shop locations
            and register new shops.
  
          </p>
  
        )}
  
      </div>
  
    );
  }
  
  // =====================================================
  // FORMAT COMBINED GPS TIME AND AGE
  // =====================================================
  
  function formatGpsTimeAndAge(
    timestamp,
    now
  ) {
  
    if (
      timestamp === null ||
      timestamp === undefined
    ) {
      return "Unavailable";
    }
  
    return (
      `${formatLastUpdate(timestamp)} ` +
      `(${formatGpsAge(timestamp, now)})`
    );
  }