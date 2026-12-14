import {
    Truck,
    MapPin,
    Navigation,
    Clock3,
    Radio,
    Route,
    Gauge,
    Crosshair,
    UserRound,
    ExternalLink,
    Trash2,
    X,
    Info,
    CirclePause,
    Compass,
  } from "lucide-react";
  
  import {
    hasValidLocation,
    TRACKING_STATUS,
  } from "../services/adminVehicleTrackingApi";
  
  // =====================================================
  // THEME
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
  
  // =====================================================
  // FORMAT HELPERS
  // =====================================================
  
  function formatDateTime(value) {
    if (!value) {
      return "Not available";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "Not available";
    }
  
    return date.toLocaleString("en-LK", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }
  
  function formatAge(seconds) {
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
  
  function formatNumber(
    value,
    decimals = 1,
    suffix = ""
  ) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value)
    ) {
      return "Not available";
    }
  
    return `${value.toFixed(decimals)}${suffix}`;
  }
  
  function formatHeading(value) {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < 0 ||
      value >= 360
    ) {
      return "Not available";
    }
  
    const directions = [
      "N",
      "NE",
      "E",
      "SE",
      "S",
      "SW",
      "W",
      "NW",
    ];
  
    const index =
      Math.round(value / 45) % 8;
  
    return `${directions[index]} (${value.toFixed(0)}°)`;
  }
  
  function statusConfig(status) {
    switch (status) {
      case TRACKING_STATUS.LIVE:
        return {
          label: "Live",
          className:
            "bg-emerald-50 text-emerald-700 border-emerald-200",
        };
  
      case TRACKING_STATUS.DELAYED:
        return {
          label: "Delayed",
          className:
            "bg-amber-50 text-amber-700 border-amber-200",
        };
  
      case TRACKING_STATUS.OFFLINE:
        return {
          label: "Offline",
          className:
            "bg-slate-100 text-slate-600 border-slate-200",
        };
  
      default:
        return {
          label: "No Location",
          className:
            "bg-red-50 text-red-700 border-red-200",
        };
    }
  }
  
  // =====================================================
  // DETAIL ITEM
  // =====================================================
  
  function DetailItem({
    icon: Icon,
    label,
    value,
  }) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-[#F8FAFF] p-3">
  
        <div className="rounded-lg bg-white p-2 text-[#3654FF]">
  
          <Icon size={17} />
  
        </div>
  
        <div className="min-w-0">
  
          <p className="text-[10px] font-medium text-[#71809C]">
  
            {label}
  
          </p>
  
          <p className="mt-1 break-words text-xs font-bold text-[#17265B]">
  
            {value}
  
          </p>
  
        </div>
  
      </div>
    );
  }
  
  // =====================================================
  // MAIN VEHICLE TRACKING DETAILS
  // =====================================================
  
  export default function VehicleTrackingDetails({
    vehicle = null,
  
    followVehicle = false,
  
    onFollowVehicle,
  
    onStopFollowing,
  
    onClearSelection,
  
    onClearRoute,
  
    isStale = false,
  }) {
    // ===================================================
    // NO SELECTED VEHICLE
    // ===================================================
  
    if (!vehicle) {
      return (
        <section className={`${CARD_CLASS} p-6`}>
  
          <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
  
            <div className="mb-4 rounded-2xl bg-[#EDF1FF] p-5 text-[#3654FF]">
  
              <Truck size={35} />
  
            </div>
  
            <h3 className="text-base font-extrabold text-[#17265B]">
  
              Select a Delivery Vehicle
  
            </h3>
  
            <p className="mt-3 max-w-xs text-xs leading-6 text-[#71809C]">
  
              Select a truck marker on the map or
              a vehicle from the tracking table
              to view its GPS information.
  
            </p>
  
          </div>
  
        </section>
      );
    }
  
    // ===================================================
    // SELECTED VEHICLE DATA
    // ===================================================
  
    const located =
      hasValidLocation(vehicle);
  
    const status =
      statusConfig(
        vehicle.trackingStatus
      );
  
    const routePointCount =
      Number.isSafeInteger(
        vehicle.routePointCount
      )
        ? vehicle.routePointCount
        : 0;
  
    const movement =
      vehicle.isMoving === true
        ? "Moving"
        : vehicle.isMoving === false
          ? "No significant movement"
          : "Unknown";
  
    // ===================================================
    // GOOGLE MAPS LOCATION LINK
    //
    // Uses the actual recorded coordinates.
    //
    // No Google Maps API key is required for opening
    // this external map link.
    // ===================================================
  
    const googleMapsUrl =
      located
        ? (
            "https://www.google.com/maps/search/" +
            "?api=1&query=" +
            encodeURIComponent(
              `${vehicle.latitude},${vehicle.longitude}`
            )
          )
        : null;
  
    // ===================================================
    // FOLLOW VEHICLE
    // ===================================================
  
    function handleFollow() {
      if (followVehicle) {
        onStopFollowing?.();
  
        return;
      }
  
      if (located) {
        onFollowVehicle?.(
          vehicle.vehicleId
        );
      }
    }
  
    // ===================================================
    // CLEAR LOCAL ROUTE
    //
    // Does not delete any PostgreSQL data.
    // ===================================================
  
    function handleClearRoute() {
      if (
        typeof onClearRoute !== "function" ||
        routePointCount <= 1
      ) {
        return;
      }
  
      const confirmed =
        window.confirm(
          `Clear the locally observed route for ${vehicle.vehicleNumber}? ` +
          "The latest GPS position will remain available."
        );
  
      if (!confirmed) {
        return;
      }
  
      onClearRoute(
        vehicle.vehicleId
      );
    }
  
    // ===================================================
    // RENDER
    // ===================================================
  
    return (
      <section className={`${CARD_CLASS} overflow-hidden`}>
  
        {/* SELECTED VEHICLE HEADER */}
  
        <div className="bg-[#17265B] p-5 text-white">
  
          <div className="flex items-start justify-between gap-3">
  
            <div className="flex items-start gap-3">
  
              <div className="rounded-2xl bg-[#3654FF] p-3">
  
                <Truck size={27} />
  
              </div>
  
              <div>
  
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200">
  
                  Selected Vehicle
  
                </p>
  
                <h3 className="mt-2 text-xl font-extrabold">
  
                  {vehicle.vehicleNumber}
  
                </h3>
  
                <p className="mt-1 text-xs text-blue-200">
  
                  Vehicle ID: {vehicle.vehicleId}
  
                </p>
  
              </div>
  
            </div>
  
            {typeof onClearSelection === "function" && (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Clear selected vehicle"
                className="rounded-lg p-2 text-white/80 hover:bg-white/10"
              >
                <X size={18} />
              </button>
            )}
  
          </div>
  
          <div className="mt-4 flex flex-wrap items-center gap-2">
  
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${status.className}`}>
  
              <Radio size={13} />
  
              {status.label}
  
            </span>
  
            {vehicle.isMoving === true && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
  
                <Navigation size={13} />
  
                Moving
  
              </span>
            )}
  
            {vehicle.isMoving === false && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-amber-200">
  
                <CirclePause size={13} />
  
                No Significant Movement
  
              </span>
            )}
  
          </div>
  
        </div>
  
        {/* DETAILS */}
  
        <div className="space-y-5 p-5">
  
          {isStale && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
  
              This information may be outdated because
              automatic tracking data is not current.
  
            </div>
          )}
  
          {/* DELIVERY PERSON */}
  
          <DetailItem
            icon={UserRound}
            label="Delivery Person"
            value={
              vehicle.deliveryPersonName ||
              "Not available"
            }
          />
  
          {/* OPERATIONAL STATUS */}
  
          {vehicle.vehicleStatus && (
            <DetailItem
              icon={Truck}
              label="Vehicle Operational Status"
              value={
                vehicle.vehicleStatus
              }
            />
          )}
  
          {/* MOVEMENT AND SPEED */}
  
          <div className="grid grid-cols-2 gap-3">
  
            <DetailItem
              icon={Navigation}
              label="Movement Status"
              value={movement}
            />
  
            <DetailItem
              icon={Gauge}
              label="Estimated Speed"
              value={formatNumber(
                vehicle.estimatedSpeedKmh,
                1,
                " km/h"
              )}
            />
  
            <DetailItem
              icon={Compass}
              label="Movement Direction"
              value={formatHeading(
                vehicle.heading
              )}
            />
  
            <DetailItem
              icon={Crosshair}
              label="GPS Accuracy"
              value={formatNumber(
                vehicle.accuracy,
                1,
                " m"
              )}
            />
  
          </div>
  
          {/* LAST LOCATION UPDATE */}
  
          <div className="space-y-3">
  
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#17265B]">
  
              <Clock3
                size={16}
                className="text-[#3654FF]"
              />
  
              Location Information
  
            </h4>
  
            <DetailItem
              icon={Clock3}
              label="Last GPS Update"
              value={formatDateTime(
                vehicle.lastUpdated
              )}
            />
  
            <DetailItem
              icon={Radio}
              label="Time Since GPS Update"
              value={formatAge(
                vehicle.secondsSinceUpdate
              )}
            />
  
            <div className="grid grid-cols-2 gap-3">
  
              <DetailItem
                icon={MapPin}
                label="Latitude"
                value={
                  located
                    ? vehicle.latitude.toFixed(6)
                    : "Not available"
                }
              />
  
              <DetailItem
                icon={MapPin}
                label="Longitude"
                value={
                  located
                    ? vehicle.longitude.toFixed(6)
                    : "Not available"
                }
              />
  
            </div>
  
          </div>
  
          {/* OBSERVED TRAVEL ROUTE */}
  
          <div className="rounded-2xl border border-[#E5EAF5] p-4">
  
            <div className="flex items-center gap-2">
  
              <Route
                size={19}
                className="text-[#3654FF]"
              />
  
              <h4 className="text-sm font-bold text-[#17265B]">
  
                Observed Delivery Route
  
              </h4>
  
            </div>
  
            <div className="mt-4 grid grid-cols-2 gap-3">
  
              <div className="rounded-xl bg-[#EDF1FF] p-3">
  
                <p className="text-[10px] font-medium text-[#71809C]">
  
                  Observed Distance
  
                </p>
  
                <p className="mt-2 text-lg font-extrabold text-[#3654FF]">
  
                  {formatNumber(
                    vehicle.observedDistanceKm,
                    2,
                    " km"
                  )}
  
                </p>
  
              </div>
  
              <div className="rounded-xl bg-[#F8FAFF] p-3">
  
                <p className="text-[10px] font-medium text-[#71809C]">
  
                  Route GPS Points
  
                </p>
  
                <p className="mt-2 text-lg font-extrabold text-[#17265B]">
  
                  {routePointCount.toLocaleString(
                    "en-LK"
                  )}
  
                </p>
  
              </div>
  
            </div>
  
            <p className="mt-3 text-[11px] leading-5 text-[#71809C]">
  
              Distance is estimated from GPS samples
              observed during the current tracking
              session.
  
            </p>
  
            {vehicle.routeTruncated && (
              <p className="mt-2 text-xs text-amber-700">
  
                Older displayed route points have
                been removed to limit browser memory.
  
              </p>
            )}
  
          </div>
  
          {/* ACTION BUTTONS */}
  
          <div className="space-y-2">
  
            <button
              type="button"
              onClick={handleFollow}
              disabled={!located}
              className={`${PRIMARY_BUTTON} w-full`}
            >
              <Navigation size={16} />
  
              {followVehicle
                ? "Stop Following Vehicle"
                : "Follow This Vehicle"}
            </button>
  
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${SECONDARY_BUTTON} w-full`}
              >
  
                <ExternalLink size={16} />
  
                Open Location in Google Maps
  
              </a>
            )}
  
            <button
              type="button"
              disabled={routePointCount <= 1}
              onClick={handleClearRoute}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={15} />
  
              Clear Observed Route
  
            </button>
  
          </div>
  
          {/* INFORMATION */}
  
          <div className="flex items-start gap-2">
  
            <Info
              size={16}
              className="shrink-0 text-[#3654FF]"
            />
  
            <p className="text-[11px] leading-5 text-[#71809C]">
  
              Tracking information represents the
              latest recorded GPS measurements.
              Clearing the observed route affects only
              the current browser session and does not
              modify database records.
  
            </p>
  
          </div>
  
        </div>
  
      </section>
    );
  }