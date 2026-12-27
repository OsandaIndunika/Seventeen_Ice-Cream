import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Tooltip,
  Polyline,
  Circle,
  useMap,
  useMapEvents,
} from "react-leaflet";

import L from "leaflet";

import {
  MapPin,
  Truck,
  LocateFixed,
  Navigation,
  Maximize,
  Route,
  RefreshCw,
  AlertCircle,
  Info,
  Eye,
  EyeOff,
  Crosshair,
} from "lucide-react";

import "leaflet/dist/leaflet.css";

import {
  hasValidLocation,
  TRACKING_STATUS,
} from "../services/adminVehicleTrackingApi";

// =====================================================
// MAP CONFIGURATION
//
// Existing map configuration preserved.
//
// The GPS source remains the Admin Vehicle Tracking API.
//
// No additional geolocation watcher is introduced.
// No vehicle location update requests are made here.
// =====================================================

// Default map centre: Sri Lanka.

const DEFAULT_CENTER = [7.8731, 80.7718];

const DEFAULT_ZOOM = 8;

const FOLLOW_ZOOM = 16;

const MAX_FIT_ZOOM = 16;

const MARKER_ANIMATION_DURATION = 1500;

const MAP_HEIGHT = 560;

// =====================================================
// UPDATED: VEHICLE ANIMATION SAFETY CONFIGURATION
//
// Prevent misleading animation after a long GPS gap
// or an unusually large change in GPS coordinates.
//
// The actual latest recorded position is still shown.
//
// Existing maximum animation gap preserved.
// =====================================================

const MAX_ANIMATION_GAP_SECONDS = 180;

const MAX_ANIMATION_DISTANCE_METRES = 1000;

// =====================================================
// EXISTING TRACKING COLOURS
// =====================================================

const STATUS_COLORS = {
  LIVE: "#16A34A",

  DELAYED: "#D97706",

  OFFLINE: "#64748B",

  NO_LOCATION: "#94A3B8",
};

const ROUTE_COLORS = [
  "#3654FF",
  "#9333EA",
  "#0891B2",
  "#DB2777",
  "#EA580C",
  "#059669",
];

// =====================================================
// EXISTING STYLES
// =====================================================

const controlButton =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl border border-[#E5EAF5] bg-white " +
  "px-3 py-2.5 text-xs font-bold text-[#17265B] " +
  "transition hover:bg-[#EDF1FF] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// =====================================================
// EXISTING STATUS HELPERS
// =====================================================

function getStatusColor(status) {
  return (
    STATUS_COLORS[status] ||
    STATUS_COLORS.NO_LOCATION
  );
}

function getStatusLabel(status) {
  switch (status) {

    case TRACKING_STATUS.LIVE:
      return "Live";

    case TRACKING_STATUS.DELAYED:
      return "Delayed";

    case TRACKING_STATUS.OFFLINE:
      return "Offline";

    default:
      return "No location";
  }
}

// =====================================================
// NEW: NORMALIZE GPS TIMESTAMP
//
// Supports existing ISO datetime values,
// JavaScript Date objects and millisecond timestamps.
//
// Invalid timestamps remain unavailable.
//
// No artificial timestamp is generated.
// =====================================================

function readTimestamp(value) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  let timestamp;

  if (value instanceof Date) {

    timestamp = value.getTime();

  } else if (typeof value === "number") {

    timestamp = value;

  } else if (typeof value === "string") {

    timestamp = Date.parse(value);

  } else {

    return null;
  }

  return (
    Number.isFinite(timestamp) &&
    Number.isFinite(new Date(timestamp).getTime())

      ? timestamp

      : null
  );
}

// =====================================================
// EXISTING DATE AND TIME FORMATTING
//
// Business timezone: Asia/Colombo.
// =====================================================

function formatDateTime(value) {

  const timestamp =
    readTimestamp(value);

  if (timestamp === null) {
    return "Not available";
  }

  return new Date(timestamp).toLocaleString(
    "en-LK",
    {
      timeZone: "Asia/Colombo",

      day: "2-digit",

      month: "short",

      year: "numeric",

      hour: "2-digit",

      minute: "2-digit",

      second: "2-digit",
    }
  );
}

// =====================================================
// EXISTING GPS UPDATE AGE FORMATTING
// =====================================================

function formatAge(seconds) {

  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return "Unknown";
  }

  if (seconds < 60) {
    return `${Math.floor(seconds)}s ago`;
  }

  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m ago`;
  }

  if (seconds < 86400) {
    return `${Math.floor(seconds / 3600)}h ago`;
  }

  return `${Math.floor(seconds / 86400)}d ago`;
}

// =====================================================
// EXISTING SPEED FORMATTING
//
// Estimated speed is supplied by the existing
// Admin Vehicle Tracking hook.
//
// Unknown speed is not displayed as zero.
// =====================================================

function formatSpeed(value) {

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return "Not available";
  }

  return `${value.toFixed(1)} km/h`;
}

// =====================================================
// EXISTING MOVEMENT FORMATTING
// =====================================================

function formatMovement(vehicle) {

  if (vehicle.isMoving === true) {
    return "Moving";
  }

  if (vehicle.isMoving === false) {
    return "No significant movement";
  }

  return "Unknown";
}

// =====================================================
// EXISTING GPS POSITION VALIDATION
// =====================================================

function validPosition(position) {

  return (
    Array.isArray(position) &&

    position.length === 2 &&

    typeof position[0] === "number" &&

    typeof position[1] === "number" &&

    Number.isFinite(position[0]) &&

    Number.isFinite(position[1]) &&

    Math.abs(position[0]) <= 90 &&

    Math.abs(position[1]) <= 180
  );
}

// =====================================================
// NEW: DISTANCE BETWEEN ACTUAL GPS POSITIONS
//
// Leaflet distanceTo returns geographical distance
// in metres.
//
// Used only to decide whether smooth animation
// is appropriate.
//
// Does not modify coordinates, calculate a road
// route or generate predicted GPS positions.
// =====================================================

function positionDistanceMetres(
  start,
  destination
) {

  if (
    !validPosition(start) ||
    !validPosition(destination)
  ) {
    return null;
  }

  const distance =
    L.latLng(start).distanceTo(
      L.latLng(destination)
    );

  return Number.isFinite(distance)
    ? distance
    : null;
}

// =====================================================
// EXISTING VEHICLE ROUTE COLOUR
//
// Each delivery vehicle retains a consistent
// route colour based on its original vehicle ID.
// =====================================================

function getRouteColor(vehicleId) {

  const value =
    String(vehicleId);

  let hash = 0;

  for (
    let index = 0;
    index < value.length;
    index++
  ) {

    hash =
      (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return ROUTE_COLORS[
    hash % ROUTE_COLORS.length
  ];
}

// =====================================================
// EXISTING CUSTOM DELIVERY TRUCK MARKER
//
// No external marker image is required.
//
// Green:
// Live GPS.
//
// Amber:
// Delayed GPS.
//
// Grey:
// Offline vehicle.
//
// Selected vehicle receives a blue outline.
//
// The movement indicator is based on apparent
// movement detected by useAdminVehicleTracking.js.
// =====================================================

function createVehicleIcon(
  trackingStatus,
  selected,
  isMoving
) {

  const color =
    getStatusColor(trackingStatus);

  const size =
    selected ? 48 : 40;

  const pulse =
    isMoving === true &&
    trackingStatus === TRACKING_STATUS.LIVE;

  return L.divIcon({

    className: "seventeen-vehicle-marker",

    html: `
      <div style="
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: ${size}px;
        height: ${size}px;
      ">

        ${
          pulse
            ? `
              <div style="
                position: absolute;
                inset: -7px;
                border: 3px solid ${color};
                border-radius: 50%;
                opacity: 0.22;
                background: ${color}22;
              "></div>
            `
            : ""
        }

        <div style="
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: ${size}px;
          height: ${size}px;
          border-radius: 50%;
          background: ${color};
          border: 3px solid white;
          box-shadow: ${
            selected
              ? "0 0 0 4px #3654FF55, 0 4px 12px #00000040"
              : "0 4px 10px #00000040"
          };
        ">

          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="23"
            height="23"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M1 3h15v13H1z"></path>
            <path d="M16 8h4l3 3v5h-7z"></path>
            <circle cx="5.5" cy="18.5" r="2.5"></circle>
            <circle cx="18.5" cy="18.5" r="2.5"></circle>
          </svg>

        </div>

      </div>
    `,

    iconSize: [
      size,
      size,
    ],

    iconAnchor: [
      size / 2,
      size / 2,
    ],

    popupAnchor: [0, -24],

    tooltipAnchor: [0, -24],
  });
}

// =====================================================
// UPDATED: ANIMATE VEHICLE MARKER
//
// Smoothly interpolates between the current marker
// position and the latest actual GPS coordinates.
//
// Does not predict future vehicle positions.
//
// No simulated vehicle movement.
//
// Respects reduced-motion preferences.
//
// The animation can be cancelled when a newer
// GPS position is received.
// =====================================================

function animateMarker(
  marker,
  destination,
  duration = MARKER_ANIMATION_DURATION
) {

  if (
    !marker ||
    !validPosition(destination)
  ) {
    return () => {};
  }

  const start =
    marker.getLatLng();

  const target =
    L.latLng(destination);

  if (
    start.lat === target.lat &&
    start.lng === target.lng
  ) {
    return () => {};
  }

  // ==============================================
  // Respect browser reduced-motion preferences.
  // ==============================================

  const reduceMotion =
    typeof window.matchMedia === "function" &&

    window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

  if (
    reduceMotion ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {

    marker.setLatLng(target);

    return () => {};
  }

  const startTime =
    performance.now();

  let frameId = null;

  let cancelled = false;

  function frame(currentTime) {

    if (cancelled) {
      return;
    }

    const progress =
      Math.max(
        0,
        Math.min(
          (currentTime - startTime) / duration,
          1
        )
      );

    // Existing ease-in-out movement.

    const eased =
      progress < 0.5

        ? 2 * progress * progress

        : 1 -
          Math.pow(
            -2 * progress + 2,
            2
          ) / 2;

    const latitude =
      start.lat +
      (target.lat - start.lat) * eased;

    const longitude =
      start.lng +
      (target.lng - start.lng) * eased;

    marker.setLatLng([
      latitude,
      longitude,
    ]);

    if (progress < 1) {

      frameId =
        requestAnimationFrame(frame);

    } else {

      // Always finish on the exact recorded GPS point.

      marker.setLatLng(target);

      frameId = null;
    }
  }

  frameId =
    requestAnimationFrame(frame);

  return () => {

    cancelled = true;

    if (frameId !== null) {

      cancelAnimationFrame(frameId);

      frameId = null;
    }
  };
}

// =====================================================
// UPDATED: INDIVIDUAL ANIMATED VEHICLE MARKER
//
// Compatible with the existing normalized vehicle
// objects received from useAdminVehicleTracking.js.
//
// Important:
//
// Repeated API responses containing the same GPS
// location must not restart a marker animation.
//
// Status-only changes must not create artificial
// vehicle movement.
//
// Offline and delayed vehicles retain their last
// known recorded positions.
// =====================================================

function AnimatedVehicleMarker({
  vehicle,
  selected,
  onSelectVehicle,
  showLabels,
}) {

  const markerRef =
    useRef(null);

  const cancelAnimationRef =
    useRef(null);

  const latitude =
    vehicle.latitude;

  const longitude =
    vehicle.longitude;

  // ==============================================
  // Maintain previous received GPS sample.
  //
  // Used for animation gap and distance validation.
  // ==============================================

  const previousSampleRef =
    useRef({
      latitude,

      longitude,

      timestamp:
        readTimestamp(
          vehicle.lastUpdated
        ),
    });

  // ==============================================
  // Keep initial React Leaflet position stable.
  //
  // Later GPS updates are applied directly to the
  // Leaflet Marker instance.
  //
  // This prevents React Leaflet from repositioning
  // the marker before the animation starts.
  // ==============================================

  const [initialPosition] =
    useState(() => [
      latitude,
      longitude,
    ]);

  // ==============================================
  // EXISTING CUSTOM ICON
  // ==============================================

  const icon = useMemo(() => {

    return createVehicleIcon(
      vehicle.trackingStatus,
      selected,
      vehicle.isMoving
    );

  }, [
    vehicle.trackingStatus,
    selected,
    vehicle.isMoving,
  ]);

  // ==============================================
  // NEW: SAFE ANIMATION CLEANUP
  //
  // Cancel animation when the vehicle marker
  // is removed or the Admin map is unmounted.
  // ==============================================

  useEffect(() => {

    return () => {

      cancelAnimationRef.current?.();

      cancelAnimationRef.current =
        null;
    };

  }, []);

  // ==============================================
  // UPDATED: PROCESS NEW GPS POSITION
  // ==============================================

  useEffect(() => {

    const marker =
      markerRef.current;

    if (!marker) {
      return;
    }

    const destination = [
      latitude,
      longitude,
    ];

    if (!validPosition(destination)) {
      return;
    }

    const currentTimestamp =
      readTimestamp(
        vehicle.lastUpdated
      );

    const previousSample =
      previousSampleRef.current;

    const previousPosition = [
      previousSample.latitude,

      previousSample.longitude,
    ];

    const samePosition =
      previousSample.latitude === latitude &&

      previousSample.longitude === longitude;

    const sameTimestamp =
      previousSample.timestamp === currentTimestamp;

    // ============================================
    // Ignore repeated identical GPS samples.
    //
    // Existing animation can finish normally.
    // ============================================

    if (
      samePosition &&
      sameTimestamp
    ) {
      return;
    }

    // ============================================
    // Calculate elapsed time between recorded
    // GPS samples.
    // ============================================

    const elapsedSeconds =
      currentTimestamp !== null &&
      previousSample.timestamp !== null

        ? (
            currentTimestamp -
            previousSample.timestamp
          ) / 1000

        : null;

    // ============================================
    // Store the latest received GPS sample.
    // ============================================

    previousSampleRef.current = {
      latitude,

      longitude,

      timestamp: currentTimestamp,
    };

    // ============================================
    // A newer timestamp with identical coordinates
    // indicates another reading at the same point.
    //
    // Do not restart the marker animation.
    // ============================================

    if (samePosition) {
      return;
    }

    // ============================================
    // Calculate actual distance between samples.
    // ============================================

    const distanceMetres =
      positionDistanceMetres(
        previousPosition,
        destination
      );

    // ============================================
    // Cancel the previous animation only when
    // a different GPS position is received.
    // ============================================

    cancelAnimationRef.current?.();

    cancelAnimationRef.current =
      null;

    // ============================================
    // Allow animation only when:
    //
    // - Vehicle GPS status is LIVE.
    // - Both timestamps are valid.
    // - New GPS timestamp is later.
    // - GPS gap is within the configured limit.
    // - GPS position change is within the
    //   configured animation distance.
    //
    // Otherwise show the recorded location
    // immediately without interpolation.
    // ============================================

    const shouldAnimate =
      vehicle.trackingStatus ===
        TRACKING_STATUS.LIVE &&

      elapsedSeconds !== null &&

      elapsedSeconds > 0 &&

      elapsedSeconds <=
        MAX_ANIMATION_GAP_SECONDS &&

      distanceMetres !== null &&

      distanceMetres <=
        MAX_ANIMATION_DISTANCE_METRES;

    if (shouldAnimate) {

      cancelAnimationRef.current =
        animateMarker(
          marker,
          destination,
          MARKER_ANIMATION_DURATION
        );

    } else {

      marker.setLatLng(destination);
    }

  }, [
    latitude,
    longitude,
    vehicle.lastUpdated,
    vehicle.trackingStatus,
  ]);

  // ==============================================
  // EXISTING VEHICLE SELECTION EVENT
  // ==============================================

  const eventHandlers = useMemo(() => {

    return {

      click: () => {

        onSelectVehicle?.(
          vehicle.vehicleId
        );
      },
    };

  }, [
    vehicle.vehicleId,
    onSelectVehicle,
  ]);

  // ==============================================
  // EXISTING VEHICLE MARKER RENDER
  // ==============================================

  return (

    <Marker

      ref={markerRef}

      position={initialPosition}

      icon={icon}

      eventHandlers={eventHandlers}

      zIndexOffset={
        selected ? 1000 : 0
      }

    >

      {/* EXISTING VEHICLE NUMBER LABEL */}

      {showLabels && (

        <Tooltip

          permanent

          direction="top"

          offset={[0, -4]}

          opacity={1}

        >

          <span className="text-xs font-bold text-[#17265B]">

            {vehicle.vehicleNumber}

          </span>

        </Tooltip>

      )}

      {/* EXISTING VEHICLE INFORMATION POPUP */}

      <Popup>

        <div className="min-w-[210px] space-y-3">

          <div>

            <p className="!m-0 text-[10px] font-bold uppercase tracking-wider text-gray-500">

              Delivery Vehicle

            </p>

            <h3 className="!my-1 text-lg font-extrabold text-[#17265B]">

              {vehicle.vehicleNumber}

            </h3>

            <span

              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-white"

              style={{
                backgroundColor:
                  getStatusColor(
                    vehicle.trackingStatus
                  ),
              }}

            >

              {getStatusLabel(
                vehicle.trackingStatus
              )}

            </span>

          </div>

          <div className="space-y-2 border-t border-gray-200 pt-3 text-xs">

            {/* DELIVERY PERSON */}

            <div>

              <strong>

                Delivery Person:

              </strong>{" "}

              {vehicle.deliveryPersonName ||
                "Not available"}

            </div>

            {/* MOVEMENT STATUS */}

            <div>

              <strong>

                Movement:

              </strong>{" "}

              {formatMovement(vehicle)}

            </div>

            {/* ESTIMATED SPEED */}

            <div>

              <strong>

                Estimated speed:

              </strong>{" "}

              {formatSpeed(
                vehicle.estimatedSpeedKmh
              )}

            </div>

            {/* GPS UPDATE AGE */}

            <div>

              <strong>

                Last GPS update:

              </strong>{" "}

              {formatAge(
                vehicle.secondsSinceUpdate
              )}

            </div>

            {/* ACTUAL RECORDED LATITUDE */}

            <div>

              <strong>

                Latitude:

              </strong>{" "}

              {latitude.toFixed(6)}

            </div>

            {/* ACTUAL RECORDED LONGITUDE */}

            <div>

              <strong>

                Longitude:

              </strong>{" "}

              {longitude.toFixed(6)}

            </div>

            {/* GPS UPDATE DATE AND TIME */}

            <div className="text-[10px] text-gray-500">

              {formatDateTime(
                vehicle.lastUpdated
              )}

            </div>

          </div>

        </div>

      </Popup>

    </Marker>

  );
}

// =====================================================
// UPDATED MAP VIEW CONTROLLER
//
// Existing features preserved:
//
// - Initial automatic fit.
// - Fit all vehicle positions.
// - Centre on selected vehicle.
// - Follow selected vehicle.
// - Stop following on manual dragging.
// - Leaflet map resize support.
//
// No continuous map reset when new GPS updates arrive.
// =====================================================

function MapViewController({
  vehicles,
  selectedVehicleId,
  followVehicle,
  onStopFollowing,
  fitRequest,
  focusRequest,
}) {

  const map =
    useMap();

  const initialFitRef =
    useRef(false);

  const lastFitRequestRef =
    useRef(fitRequest);

  const lastFocusRequestRef =
    useRef(focusRequest);

  const lastCentredVehicleRef =
    useRef(null);

  // ==============================================
  // EXISTING SELECTED VEHICLE
  // ==============================================

  const selectedVehicle =
    vehicles.find(
      (vehicle) =>

        String(vehicle.vehicleId) ===
        String(selectedVehicleId)

    ) || null;

  const selectedLatitude =
    selectedVehicle?.latitude ?? null;

  const selectedLongitude =
    selectedVehicle?.longitude ?? null;

  const selectedId =
    selectedVehicle?.vehicleId ?? null;

  // ==============================================
  // EXISTING FIT ALL VEHICLES
  // ==============================================

  const fitAllVehicles =
    useCallback(() => {

      const positions = vehicles
        .filter(hasValidLocation)
        .map((vehicle) => [
          vehicle.latitude,
          vehicle.longitude,
        ])
        .filter(validPosition);

      // No valid positions.

      if (positions.length === 0) {

        map.setView(
          DEFAULT_CENTER,
          DEFAULT_ZOOM
        );

        return;
      }

      // One vehicle.

      if (positions.length === 1) {

        map.setView(
          positions[0],
          14,
          {
            animate: true,
          }
        );

        return;
      }

      // Multiple vehicles.

      map.fitBounds(
        L.latLngBounds(positions),
        {
          padding: [55, 55],

          maxZoom: MAX_FIT_ZOOM,

          animate: true,
        }
      );

    }, [
      map,
      vehicles,
    ]);

  // ==============================================
  // UPDATED INITIAL AUTOMATIC FIT
  //
  // Wait until actual valid GPS coordinates exist.
  //
  // Do not mark initial fitting as completed
  // before valid positions become available.
  // ==============================================

  useEffect(() => {

    if (initialFitRef.current) {
      return;
    }

    const hasLocatedVehicle =
      vehicles.some(
        (vehicle) =>

          hasValidLocation(vehicle) &&

          validPosition([
            vehicle.latitude,
            vehicle.longitude,
          ])
      );

    if (!hasLocatedVehicle) {
      return;
    }

    initialFitRef.current = true;

    fitAllVehicles();

  }, [
    vehicles,
    fitAllVehicles,
  ]);

  // ==============================================
  // EXISTING MANUAL FIT-ALL REQUEST
  // ==============================================

  useEffect(() => {

    if (
      lastFitRequestRef.current ===
      fitRequest
    ) {
      return;
    }

    lastFitRequestRef.current =
      fitRequest;

    fitAllVehicles();

  }, [
    fitRequest,
    fitAllVehicles,
  ]);

  // ==============================================
  // UPDATED: CENTRE ON SELECTED VEHICLE
  //
  // Centre when:
  // - Another vehicle is selected.
  // - The selected vehicle first receives
  //   valid GPS coordinates.
  //
  // Do not centre repeatedly when coordinates
  // change unless Follow Vehicle is enabled.
  // ==============================================

  useEffect(() => {

    if (
      selectedId === null
    ) {

      lastCentredVehicleRef.current =
        null;

      return;
    }

    const position = [
      selectedLatitude,
      selectedLongitude,
    ];

    if (!validPosition(position)) {
      return;
    }

    const currentId =
      String(selectedId);

    if (
      lastCentredVehicleRef.current ===
      currentId
    ) {
      return;
    }

    lastCentredVehicleRef.current =
      currentId;

    map.setView(
      position,
      Math.max(
        map.getZoom(),
        14
      ),
      {
        animate: true,
      }
    );

  }, [
    map,
    selectedId,
    selectedLatitude,
    selectedLongitude,
  ]);

  // ==============================================
  // EXISTING MANUAL FOCUS REQUEST
  // ==============================================

  useEffect(() => {

    if (
      lastFocusRequestRef.current ===
      focusRequest
    ) {
      return;
    }

    lastFocusRequestRef.current =
      focusRequest;

    const position = [
      selectedLatitude,
      selectedLongitude,
    ];

    if (!validPosition(position)) {
      return;
    }

    map.setView(
      position,
      Math.max(
        map.getZoom(),
        FOLLOW_ZOOM
      ),
      {
        animate: true,
      }
    );

  }, [
    map,
    focusRequest,
    selectedLatitude,
    selectedLongitude,
  ]);

  // ==============================================
  // EXISTING FOLLOW VEHICLE FUNCTIONALITY
  //
  // Follows the latest actual received GPS point.
  //
  // No movement is fabricated when a new
  // GPS sample has not been received.
  // ==============================================

  useEffect(() => {

    if (!followVehicle) {
      return;
    }

    const position = [
      selectedLatitude,
      selectedLongitude,
    ];

    if (!validPosition(position)) {
      return;
    }

    if (
      map.getZoom() < FOLLOW_ZOOM
    ) {

      map.setView(
        position,
        FOLLOW_ZOOM,
        {
          animate: true,
        }
      );

    } else {

      map.panTo(
        position,
        {
          animate: true,

          duration: 0.8,
        }
      );
    }

  }, [
    map,
    followVehicle,
    selectedId,
    selectedLatitude,
    selectedLongitude,
  ]);

  // ==============================================
  // EXISTING MANUAL MAP DRAGGING
  //
  // Dragging the Admin map stops following.
  //
  // GPS updates and route recording continue.
  // ==============================================

  useMapEvents({

    dragstart() {

      if (followVehicle) {

        onStopFollowing?.();
      }
    },
  });

  // ==============================================
  // EXISTING MAP RESIZE SUPPORT
  // ==============================================

  useEffect(() => {

    const container =
      map.getContainer();

    if (
      typeof ResizeObserver !== "function"
    ) {
      return;
    }

    const observer =
      new ResizeObserver(() => {

        map.invalidateSize({
          pan: false,
        });
      });

    observer.observe(container);

    return () => {

      observer.disconnect();
    };

  }, [map]);

  return null;
}

// =====================================================
// MAIN LIVE VEHICLE MAP
//
// Existing component props preserved.
//
// vehicles:
// Vehicle objects retrieved by the Admin hook.
//
// selectedVehicleId:
// Currently selected delivery vehicle.
//
// onSelectVehicle:
// Select an individual vehicle.
//
// followVehicle:
// Existing follow mode.
//
// onFollowVehicle:
// Start following a selected vehicle.
//
// onStopFollowing:
// Stop following.
//
// refreshing:
// Existing API refresh state.
//
// isStale:
// Existing API data warning.
//
// onRefresh:
// Manual API refresh callback.
//
// No new required props.
// =====================================================

export default function LiveVehicleMap({
  vehicles = [],

  selectedVehicleId = null,

  onSelectVehicle,

  followVehicle = false,

  onFollowVehicle,

  onStopFollowing,

  refreshing = false,

  isStale = false,

  onRefresh,
}) {

  // ===================================================
  // EXISTING MAP DISPLAY SETTINGS
  // ===================================================

  const [
    showRoutes,
    setShowRoutes,
  ] = useState(true);

  const [
    showLabels,
    setShowLabels,
  ] = useState(true);

  const [
    showAccuracy,
    setShowAccuracy,
  ] = useState(false);

  const [
    fitRequest,
    setFitRequest,
  ] = useState(0);

  const [
    focusRequest,
    setFocusRequest,
  ] = useState(0);

  const [
    tileError,
    setTileError,
  ] = useState(false);

  // ===================================================
  // EXISTING VALID VEHICLE LOCATIONS
  //
  // Vehicles without valid GPS positions
  // are not placed on the map.
  //
  // Existing normalized vehicle objects
  // are otherwise preserved.
  // ===================================================

  const locatedVehicles = useMemo(() => {

    if (!Array.isArray(vehicles)) {
      return [];
    }

    return vehicles.filter(
      (vehicle) =>

        hasValidLocation(vehicle) &&

        validPosition([
          vehicle.latitude,
          vehicle.longitude,
        ])
    );

  }, [vehicles]);

  // ===================================================
  // EXISTING SELECTED VEHICLE
  // ===================================================

  const selectedVehicle =
    locatedVehicles.find(
      (vehicle) =>

        String(vehicle.vehicleId) ===
        String(selectedVehicleId)

    ) || null;

  // ===================================================
  // EXISTING LIVE VEHICLE COUNT
  //
  // Status is supplied by Admin tracking logic.
  // ===================================================

  const liveCount =
    locatedVehicles.filter(
      (vehicle) =>

        vehicle.trackingStatus ===
        TRACKING_STATUS.LIVE

    ).length;

  // ===================================================
  // EXISTING MAP CONTROLS
  // ===================================================

  function handleFitAll() {

    onStopFollowing?.();

    setFitRequest(
      (previous) => previous + 1
    );
  }

  function handleFocusSelected() {

    if (!selectedVehicle) {
      return;
    }

    setFocusRequest(
      (previous) => previous + 1
    );
  }

  function handleToggleFollow() {

    if (followVehicle) {

      onStopFollowing?.();

      return;
    }

    if (selectedVehicle) {

      onFollowVehicle?.(
        selectedVehicle.vehicleId
      );
    }
  }

  // ===================================================
  // EXISTING MAP TILE EVENT HANDLERS
  // ===================================================

  const tileEvents = useMemo(() => {

    return {

      tileerror: () => {

        setTileError(true);
      },

      load: () => {

        setTileError(false);
      },
    };

  }, []);

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (

    <section className="overflow-hidden rounded-[22px] border border-[#E5EAF5] bg-white shadow-sm">

      {/* =============================================
          EXISTING MAP HEADER
      ============================================= */}

      <div className="border-b border-[#E5EAF5] p-4 sm:p-5">

        <div className="flex flex-wrap items-start justify-between gap-4">

          <div className="flex items-start gap-3">

            <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

              <MapPin size={23} />

            </div>

            <div>

              <h3 className="text-lg font-extrabold text-[#17265B]">

                Live Delivery Vehicle Map

              </h3>

              <p className="mt-1 text-xs leading-5 text-[#71809C]">

                Monitor the latest recorded vehicle
                positions and observed delivery routes.

              </p>

            </div>

          </div>

          {/* EXISTING TRACKING SUMMARY */}

          <div className="flex flex-wrap items-center gap-2">

            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">

              <span className="h-2 w-2 rounded-full bg-emerald-500" />

              {liveCount} Live

            </span>

            <span className="rounded-full bg-[#EDF1FF] px-3 py-1.5 text-xs font-bold text-[#3654FF]">

              {locatedVehicles.length} Located

            </span>

            {/* EXISTING MANUAL REFRESH */}

            {typeof onRefresh === "function" && (

              <button

                type="button"

                onClick={onRefresh}

                disabled={refreshing}

                className={controlButton}

              >

                <RefreshCw

                  size={15}

                  className={
                    refreshing

                      ? "animate-spin"

                      : ""
                  }

                />

                Refresh

              </button>

            )}

          </div>

        </div>

        {/* =============================================
            EXISTING MAP CONTROL BUTTONS
        ============================================= */}

        <div className="mt-4 flex flex-wrap gap-2">

          {/* VIEW ALL VEHICLES */}

          <button

            type="button"

            onClick={handleFitAll}

            className={controlButton}

          >

            <Maximize size={15} />

            View All Vehicles

          </button>

          {/* LOCATE SELECTED VEHICLE */}

          <button

            type="button"

            onClick={handleFocusSelected}

            disabled={!selectedVehicle}

            className={controlButton}

          >

            <LocateFixed size={15} />

            Locate Selected

          </button>

          {/* FOLLOW VEHICLE */}

          <button

            type="button"

            onClick={handleToggleFollow}

            disabled={
              !selectedVehicle &&
              !followVehicle
            }

            aria-pressed={followVehicle}

            className={`${controlButton} ${
              followVehicle

                ? "!border-[#3654FF] !bg-[#3654FF] !text-white"

                : ""
            }`}

          >

            <Navigation size={15} />

            {followVehicle

              ? "Stop Following"

              : "Follow Vehicle"}

          </button>

          {/* SHOW OR HIDE VEHICLE ROUTES */}

          <button

            type="button"

            aria-pressed={showRoutes}

            onClick={() =>

              setShowRoutes(
                (previous) => !previous
              )

            }

            className={`${controlButton} ${
              showRoutes

                ? "!border-[#CBD5FF] !bg-[#EDF1FF]"

                : ""
            }`}

          >

            <Route size={15} />

            {showRoutes

              ? "Hide Routes"

              : "Show Routes"}

          </button>

          {/* SHOW OR HIDE VEHICLE LABELS */}

          <button

            type="button"

            aria-pressed={showLabels}

            onClick={() =>

              setShowLabels(
                (previous) => !previous
              )

            }

            className={controlButton}

          >

            {showLabels ? (

              <EyeOff size={15} />

            ) : (

              <Eye size={15} />

            )}

            {showLabels

              ? "Hide Labels"

              : "Show Labels"}

          </button>

          {/* SHOW OR HIDE GPS ACCURACY */}

          <button

            type="button"

            aria-pressed={showAccuracy}

            onClick={() =>

              setShowAccuracy(
                (previous) => !previous
              )

            }

            className={`${controlButton} ${
              showAccuracy

                ? "!border-[#CBD5FF] !bg-[#EDF1FF]"

                : ""
            }`}

          >

            <Crosshair size={15} />

            GPS Accuracy

          </button>

        </div>

      </div>

      {/* =============================================
          EXISTING STALE DATA WARNING
      ============================================= */}

      {isStale && (

        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">

          <AlertCircle

            size={17}

            className="shrink-0"

          />

          Current tracking information may be
          outdated. Markers represent the last
          successfully retrieved vehicle positions.

        </div>

      )}

      {/* =============================================
          EXISTING MAP TILE ERROR
      ============================================= */}

      {tileError && (

        <div className="flex items-start gap-2 bg-red-50 px-4 py-3 text-xs text-red-700">

          <AlertCircle

            size={17}

            className="shrink-0"

          />

          Some map tiles could not be loaded.
          Check your internet connection.

        </div>

      )}

      {/* =============================================
          EXISTING INTERACTIVE VEHICLE MAP
      ============================================= */}

      <div className="relative isolate">

        <MapContainer

          center={DEFAULT_CENTER}

          zoom={DEFAULT_ZOOM}

          minZoom={3}

          maxZoom={19}

          scrollWheelZoom={true}

          style={{

            height: `${MAP_HEIGHT}px`,

            width: "100%",

            zIndex: 0,

          }}

        >

          {/* =========================================
              EXISTING OPENSTREETMAP TILE LAYER
          ========================================= */}

          <TileLayer

            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"

            maxZoom={19}

            eventHandlers={tileEvents}

          />

          {/* =========================================
              UPDATED MAP VIEW CONTROLLER
          ========================================= */}

          <MapViewController

            vehicles={locatedVehicles}

            selectedVehicleId={
              selectedVehicleId
            }

            followVehicle={
              followVehicle
            }

            onStopFollowing={
              onStopFollowing
            }

            fitRequest={
              fitRequest
            }

            focusRequest={
              focusRequest
            }

          />

          {/* =========================================
              EXISTING OBSERVED VEHICLE ROUTES

              Route segments are retrieved from
              useAdminVehicleTracking.js.

              Do not create another independent
              history recorder in this component.

              The Delivery Person Dashboard's
              local trail is independent.

              Original vehicle route colours and
              segment structures are preserved.

              No artificial road routing.
          ========================================= */}

          {showRoutes &&
            locatedVehicles.map(
              (vehicle) => {

                const selected =
                  String(vehicle.vehicleId) ===
                  String(selectedVehicleId);

                const segments =
                  Array.isArray(
                    vehicle.routeSegments
                  )

                    ? vehicle.routeSegments

                    : [];

                return segments.map(
                  (segment, index) => {

                    const positions =
                      Array.isArray(segment)

                        ? segment.filter(
                            validPosition
                          )

                        : [];

                    if (positions.length < 2) {
                      return null;
                    }

                    return (

                      <Polyline

                        key={`${vehicle.vehicleId}-route-${index}`}

                        positions={positions}

                        pathOptions={{

                          color:
                            getRouteColor(
                              vehicle.vehicleId
                            ),

                          weight:
                            selected ? 5 : 3,

                          opacity:
                            selected ? 0.9 : 0.65,

                          lineCap: "round",

                          lineJoin: "round",

                        }}

                        interactive={false}

                      />

                    );
                  }
                );
              }
            )}

          {/* =========================================
              EXISTING OPTIONAL GPS ACCURACY CIRCLES

              Display only when valid recorded
              GPS accuracy is available.

              No estimated or fabricated
              accuracy values.
          ========================================= */}

          {showAccuracy &&
            locatedVehicles.map(
              (vehicle) => {

                if (

                  typeof vehicle.accuracy !==
                    "number" ||

                  !Number.isFinite(
                    vehicle.accuracy
                  ) ||

                  vehicle.accuracy <= 0

                ) {
                  return null;
                }

                return (

                  <Circle

                    key={`${vehicle.vehicleId}-accuracy`}

                    center={[

                      vehicle.latitude,

                      vehicle.longitude,

                    ]}

                    radius={
                      vehicle.accuracy
                    }

                    pathOptions={{

                      color:
                        getStatusColor(
                          vehicle.trackingStatus
                        ),

                      fillOpacity: 0.08,

                      weight: 1,

                    }}

                    interactive={false}

                  />

                );
              }
            )}

          {/* =========================================
              UPDATED ANIMATED DELIVERY VEHICLES

              Supports the existing original vehicles:

              LA-2398
              LA-2099

              Additional authorized vehicle records
              are also supported automatically.

              Each vehicle retains its own marker,
              route history and GPS tracking status.
          ========================================= */}

          {locatedVehicles.map(
            (vehicle) => (

              <AnimatedVehicleMarker

                key={
                  vehicle.vehicleId
                }

                vehicle={
                  vehicle
                }

                selected={
                  String(vehicle.vehicleId) ===
                  String(selectedVehicleId)
                }

                onSelectVehicle={
                  onSelectVehicle
                }

                showLabels={
                  showLabels
                }

              />

            )
          )}

        </MapContainer>

        {/* =============================================
            EXISTING NO LOCATION INFORMATION
        ============================================= */}

        {locatedVehicles.length === 0 && (

          <div className="pointer-events-none absolute left-1/2 top-5 z-[500] w-[90%] max-w-sm -translate-x-1/2">

            <div className="rounded-xl border border-[#E5EAF5] bg-white/95 p-4 text-center shadow-lg">

              <Truck

                size={27}

                className="mx-auto mb-2 text-[#3654FF]"

              />

              <p className="text-sm font-bold text-[#17265B]">

                No Vehicle Locations Available

              </p>

              <p className="mt-2 text-xs leading-5 text-[#71809C]">

                Vehicle markers will appear after
                valid GPS coordinates are received
                from the delivery dashboard.

              </p>

            </div>

          </div>

        )}

        {/* =============================================
            EXISTING FOLLOWING INDICATOR
        ============================================= */}

        {followVehicle && selectedVehicle && (

          <div className="pointer-events-none absolute right-3 top-3 z-[500] rounded-xl bg-[#17265B] px-3 py-2 text-xs font-bold text-white shadow-lg">

            <div className="flex items-center gap-2">

              <Navigation size={14} />

              Following{" "}

              {selectedVehicle.vehicleNumber}

            </div>

          </div>

        )}

      </div>

      {/* =============================================
          EXISTING MAP LEGEND
      ============================================= */}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#E5EAF5] px-4 py-4">

        {[

          ["Live", STATUS_COLORS.LIVE],

          ["Delayed", STATUS_COLORS.DELAYED],

          ["Offline", STATUS_COLORS.OFFLINE],

        ].map(([label, color]) => (

          <div

            key={label}

            className="flex items-center gap-2"

          >

            <span

              className="h-3 w-3 rounded-full"

              style={{
                backgroundColor: color,
              }}

            />

            <span className="text-xs font-medium text-[#71809C]">

              {label}

            </span>

          </div>

        ))}

        <div className="flex items-center gap-2">

          <span className="h-1 w-6 rounded-full bg-[#3654FF]" />

          <span className="text-xs font-medium text-[#71809C]">

            Observed Route

          </span>

        </div>

      </div>

      {/* =============================================
          EXISTING MAP INFORMATION
      ============================================= */}

      <div className="flex items-start gap-2 border-t border-[#E5EAF5] bg-[#F8FAFF] p-4">

        <Info

          size={17}

          className="shrink-0 text-[#3654FF]"

        />

        <p className="text-[11px] leading-5 text-[#71809C]">

          Vehicle markers animate between received
          GPS positions. Route lines connect sampled
          locations and may not follow the exact road
          travelled. Offline vehicles display their
          last known positions. Vehicles without valid
          coordinates are not placed on the map.
          Large GPS position changes are displayed
          directly without misleading animations.

        </p>

      </div>

    </section>

  );
}