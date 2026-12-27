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
  useMap,
  useMapEvents,
} from "react-leaflet";

import L from "leaflet";

import {
  MapPin,
  Crosshair,
  Save,
  RefreshCw,
  Store,
  AlertTriangle,
  Truck,
} from "lucide-react";

import "leaflet/dist/leaflet.css";

import markerIconUrl from
  "leaflet/dist/images/marker-icon.png";

import markerShadowUrl from
  "leaflet/dist/images/marker-shadow.png";

// ========================================
// NEW: LIVE DELIVERY VEHICLE TRACKING
//
// Reuses GPS coordinates received from
// DeliveryPersonDashboard.jsx.
//
// No additional continuous GPS watcher.
// No duplicate vehicle location API calls.
// ========================================

import LiveDeliveryVehicleMarker from
  "./LiveDeliveryVehicleMarker";

import DeliveryVehicleTrail from
  "./DeliveryVehicleTrail";

import DeliveryMapControls, {
  DeliveryVehicleMapViewport,
} from "./DeliveryMapControls";

// ========================================
// EXISTING LEAFLET SAVED SHOP MARKER
// ========================================

const shopIcon = L.icon({
  iconUrl: markerIconUrl,
  shadowUrl: markerShadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// ========================================
// EXISTING UNSAVED SHOP LOCATION MARKER
// ========================================

const draftShopIcon = L.divIcon({
  className: "delivery-draft-shop-marker",

  html: `
    <div style="
      width: 28px;
      height: 28px;
      background: #F59E0B;
      border: 3px solid white;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 3px 8px rgba(0,0,0,0.25);
      display: flex;
      align-items: center;
      justify-content: center;
    ">
      <div style="
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: white;
      "></div>
    </div>
  `,

  iconSize: [28, 38],
  iconAnchor: [14, 33],
  popupAnchor: [0, -32],
});

// ========================================
// EXISTING API CONFIGURATION
// ========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const SHOP_VISITS_API =
  `${BASE_URL}/api/delivery/shop-visits`;

const DEFAULT_CENTER = [
  7.8731,
  80.7718,
];

const DEFAULT_ZOOM = 8;

// ========================================
// NEW: VEHICLE TRACKING CONFIGURATION
// ========================================

const VEHICLE_ANIMATION_DURATION = 1500;

const GPS_STALE_AFTER_MS = 30000;

const VEHICLE_TRAIL_COLOR = "#17A778";

// ========================================
// EXISTING AUTHENTICATION
// ========================================

function getToken() {
  try {
    const auth = JSON.parse(
      sessionStorage.getItem(
        "seventeen_auth"
      ) || "null"
    );

    return (
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      null
    );

  } catch {
    return null;
  }
}

// ========================================
// EXISTING API REQUEST HELPER
// ========================================

async function visitApi(
  path = "",
  options = {}
) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Please log in again."
    );
  }

  let response;

  try {
    response = await fetch(
      `${SHOP_VISITS_API}${path}`,
      {
        ...options,

        cache: "no-store",

        headers: {
          Authorization: `Bearer ${token}`,

          Accept: "application/json",

          ...(options.body
            ? {
                "Content-Type":
                  "application/json",
              }
            : {}),

          ...options.headers,
        },
      }
    );

  } catch (err) {

    if (err?.name === "AbortError") {
      throw err;
    }

    throw new Error(
      "Cannot connect to the shop visits API."
    );
  }

  const raw =
    await response.text();

  let data = null;

  try {
    data = raw
      ? JSON.parse(raw)
      : null;

  } catch {
    data = raw;
  }

  if (response.status === 401) {
    throw new Error(
      "Your login session has expired. Please log in again."
    );
  }

  if (response.status === 403) {
    throw new Error(
      "You do not have permission to access saved shop visits."
    );
  }

  if (!response.ok) {
    throw new Error(
      data?.message ||
      data?.detail ||
      (
        typeof data === "string"
          ? data
          : null
      ) ||
      `Shop visit request failed (${response.status}).`
    );
  }

  return data;
}

// ========================================
// EXISTING STYLES
// ========================================

const inputClass =
  "w-full rounded-xl border border-slate-200 " +
  "bg-white px-4 py-3 text-sm outline-none " +
  "focus:border-[#3654FF]";

const buttonClass =
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "text-sm font-bold text-white " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ========================================
// EXISTING GPS COORDINATE VALIDATION
//
// Missing GPS coordinates must not be
// interpreted as zero.
// ========================================

function validCoordinates(
  latitude,
  longitude
) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    typeof latitude === "boolean" ||
    typeof longitude === "boolean" ||
    typeof latitude === "object" ||
    typeof longitude === "object" ||
    String(latitude).trim() === "" ||
    String(longitude).trim() === ""
  ) {
    return false;
  }

  const lat = Number(latitude);

  const lng = Number(longitude);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// ========================================
// EXISTING SAVED SHOP NORMALIZATION
//
// Supports Java DTO field names and
// PostgreSQL-style response fields.
// ========================================

function normalizeShop(shop) {
  if (
    !shop ||
    typeof shop !== "object" ||
    Array.isArray(shop)
  ) {
    throw new Error(
      "Invalid saved shop record received."
    );
  }

  const latitude =
    shop.latitude ??
    shop.deliveryLatitude ??
    shop.delivery_latitude ??
    shop.location?.latitude ??
    null;

  const longitude =
    shop.longitude ??
    shop.deliveryLongitude ??
    shop.delivery_longitude ??
    shop.location?.longitude ??
    null;

  const hasValidLocation =
    validCoordinates(
      latitude,
      longitude
    );

  return {
    ...shop,

    id:
      shop.id ??
      shop.visitId ??
      shop.visit_id ??
      null,

    shopName:
      shop.shopName ??
      shop.shop_name ??
      "Unnamed Shop",

    shopAddress:
      shop.shopAddress ??
      shop.shop_address ??
      shop.address ??
      "",

    contactPerson:
      shop.contactPerson ??
      shop.contact_person ??
      "",

    phone:
      shop.phone ??
      shop.phoneNumber ??
      shop.phone_number ??
      "",

    vehicleNumber:
      shop.vehicleNumber ??
      shop.vehicle_number ??
      "",

    deliveryPersonUserId:
      shop.deliveryPersonUserId ??
      shop.delivery_person_user_id ??
      null,

    deliveryPersonName:
      shop.deliveryPersonName ??
      shop.delivery_person_name ??
      shop.fullName ??
      shop.full_name ??
      "",

    visitedAt:
      shop.visitedAt ??
      shop.visited_at ??
      shop.createdAt ??
      shop.created_at ??
      null,

    visitNotes:
      shop.visitNotes ??
      shop.visit_notes ??
      shop.notes ??
      "",

    latitude:
      hasValidLocation
        ? Number(latitude)
        : null,

    longitude:
      hasValidLocation
        ? Number(longitude)
        : null,
  };
}

// ========================================
// EXISTING SHOP VISITS RESPONSE
// NORMALIZATION
// ========================================

function normalizeShopResponse(response) {
  const data =
    response?.data ??
    response;

  let records;

  if (Array.isArray(data)) {

    records = data;

  } else if (
    Array.isArray(data?.content)
  ) {

    records = data.content;

  } else if (
    Array.isArray(data?.shops)
  ) {

    records = data.shops;

  } else if (
    Array.isArray(data?.visits)
  ) {

    records = data.visits;

  } else if (
    Array.isArray(data?.shopVisits)
  ) {

    records = data.shopVisits;

  } else {

    throw new Error(
      "Shop visits API returned an invalid response. " +
      "Expected an array of saved shop visits."
    );
  }

  return records.map(normalizeShop);
}

// ========================================
// EXISTING DATE FORMATTING
// ========================================

function formatVisitDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString(
    "en-LK",
    {
      timeZone: "Asia/Colombo",
    }
  );
}

// ========================================
// EXISTING SAVED SHOP REACT KEY
// ========================================

function shopKey(shop, index) {
  return (
    shop.id ??
    `${shop.shopName}-${shop.latitude}-${shop.longitude}-${index}`
  );
}

// ========================================
// EXISTING MAP CLICK SELECTOR
//
// Clicking the map selects the draft
// shop location.
//
// Live vehicle GPS coordinates do not
// modify this draft location.
// ========================================

function MapClickSelector({
  onChoose,
  disabled = false,
}) {
  useMapEvents({
    click(event) {

      if (disabled) {
        return;
      }

      onChoose({
        latitude: event.latlng.lat,

        longitude: event.latlng.lng,
      });
    },
  });

  return null;
}

// ========================================
// EXISTING MAP FOCUS
//
// Focuses on a manually selected location
// or an existing saved shop location.
// ========================================

function MapFocus({ location }) {
  const map = useMap();

  useEffect(() => {
    if (
      location &&
      validCoordinates(
        location.latitude,
        location.longitude
      )
    ) {

      map.invalidateSize({
        pan: false,
      });

      map.flyTo(
        [
          Number(location.latitude),
          Number(location.longitude),
        ],
        15,
        {
          duration: 0.8,
        }
      );
    }

  }, [map, location]);

  return null;
}

// ========================================
// EXISTING AUTOMATIC SAVED SHOP MAP BOUNDS
//
// One shop:
// Focus on its location.
//
// Multiple shops:
// Fit all returned saved pins.
//
// Disabled while following or centering
// the current delivery vehicle.
// ========================================

function SavedShopMapBounds({
  shops,
  enabled = true,
  refreshKey = 0,
}) {
  const map = useMap();

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const positions = shops
      .filter((shop) =>
        validCoordinates(
          shop.latitude,
          shop.longitude
        )
      )
      .map((shop) => [
        Number(shop.latitude),
        Number(shop.longitude),
      ]);

    if (positions.length === 0) {
      return;
    }

    const frame =
      window.requestAnimationFrame(() => {

        map.invalidateSize({
          pan: false,
        });

        if (positions.length === 1) {

          map.setView(
            positions[0],
            14,
            {
              animate: false,
            }
          );

        } else {

          const bounds =
            L.latLngBounds(positions);

          map.fitBounds(
            bounds,
            {
              padding: [45, 45],

              maxZoom: 15,

              animate: false,
            }
          );
        }
      });

    return () => {
      window.cancelAnimationFrame(frame);
    };

  }, [
    map,
    shops,
    enabled,
    refreshKey,
  ]);

  return null;
}

// ========================================
// EXISTING MAP RESIZE HANDLER
// ========================================

function MapResizeHandler() {
  const map = useMap();

  useEffect(() => {

    let frame = null;

    function resizeMap() {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }

      frame =
        window.requestAnimationFrame(() => {

          frame = null;

          map.invalidateSize({
            pan: false,
          });
        });
    }

    resizeMap();

    window.addEventListener(
      "resize",
      resizeMap
    );

    document.addEventListener(
      "visibilitychange",
      resizeMap
    );

    let observer = null;

    if (
      typeof ResizeObserver !==
      "undefined"
    ) {

      observer =
        new ResizeObserver(resizeMap);

      observer.observe(
        map.getContainer()
      );
    }

    return () => {

      window.removeEventListener(
        "resize",
        resizeMap
      );

      document.removeEventListener(
        "visibilitychange",
        resizeMap
      );

      observer?.disconnect();

      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
    };

  }, [map]);

  return null;
}

// ========================================
// MAIN COMPONENT
//
// Existing prop:
//
// vehicleNumber
//
// New props:
//
// vehicleLocation:
// Actual GPS coordinates received from
// the Delivery Person Dashboard.
//
// trackingActive:
// Whether vehicle GPS tracking is active.
//
// trackingSessionKey:
// Identifies the current tracking session
// so old vehicle trails can be discarded.
//
// This component does not upload vehicle
// GPS coordinates to the backend.
// ========================================

export default function DeliveryShopVisits({
  vehicleNumber = "",

  vehicleLocation = null,

  trackingActive = false,

  trackingSessionKey = "",
}) {

  // ======================================
  // EXISTING SAVED SHOPS STATE
  // ======================================

  const [shops, setShops] =
    useState([]);

  // ======================================
  // EXISTING SHOP REGISTRATION FORM
  // ======================================

  const [shopName, setShopName] =
    useState("");

  const [shopAddress, setShopAddress] =
    useState("");

  const [
    contactPerson,
    setContactPerson,
  ] = useState("");

  const [phone, setPhone] =
    useState("");

  const [visitNotes, setVisitNotes] =
    useState("");

  // ======================================
  // EXISTING SHOP GPS STATE
  //
  // These coordinates belong to the
  // manually registered shop.
  //
  // They are independent from the current
  // vehicle GPS coordinates.
  // ======================================

  const [latitude, setLatitude] =
    useState("");

  const [longitude, setLongitude] =
    useState("");

  const [
    focusLocation,
    setFocusLocation,
  ] = useState(null);

  // ======================================
  // EXISTING UI STATES
  // ======================================

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [locating, setLocating] =
    useState(false);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  // ======================================
  // EXISTING SAVED SHOPS LOADING STATE
  // ======================================

  const [
    loadError,
    setLoadError,
  ] = useState("");

  const [
    shopsLoaded,
    setShopsLoaded,
  ] = useState(false);

  const [
    lastUpdated,
    setLastUpdated,
  ] = useState(null);

  // ======================================
  // EXISTING MAP VIEWPORT STATE
  // ======================================

  const [
    fitSavedShops,
    setFitSavedShops,
  ] = useState(true);

  const [
    mapRefreshKey,
    setMapRefreshKey,
  ] = useState(0);

  // ======================================
  // NEW: LIVE VEHICLE MAP CONTROL STATE
  //
  // Follow Vehicle:
  // Automatically follows received GPS.
  //
  // Show Vehicle Trail:
  // Controls trail visibility.
  //
  // Center Vehicle Request:
  // Allows repeated manual centering.
  // ======================================

  const [
    followVehicle,
    setFollowVehicle,
  ] = useState(false);

  const [
    showVehicleTrail,
    setShowVehicleTrail,
  ] = useState(true);

  const [
    centerVehicleRequest,
    setCenterVehicleRequest,
  ] = useState(0);

  // ======================================
  // EXISTING REQUEST MANAGEMENT
  // ======================================

  const mountedRef =
    useRef(false);

  const requestRef =
    useRef(null);

  const saveLockRef =
    useRef(false);

  const saveControllerRef =
    useRef(null);

  const gpsVersionRef =
    useRef(0);

  const mapSectionRef =
    useRef(null);

  // ======================================
  // EXISTING SELECTED VEHICLE NUMBER
  // ======================================

  const selectedVehicleNumber =
    String(vehicleNumber || "")
      .trim()
      .toUpperCase();

  // ======================================
  // NEW: VALIDATE LIVE VEHICLE LOCATION
  //
  // Prevents displaying GPS coordinates
  // belonging to another selected vehicle.
  //
  // No fake fallback coordinates.
  //
  // Missing or invalid locations are not
  // displayed on the map.
  // ======================================

  const currentVehicleLocation =
    useMemo(() => {

      if (
        !selectedVehicleNumber ||
        !vehicleLocation ||
        typeof vehicleLocation !== "object"
      ) {
        return null;
      }

      const locationVehicleNumber =
        String(
          vehicleLocation.vehicleNumber || ""
        )
          .trim()
          .toUpperCase();

      if (
        locationVehicleNumber &&
        locationVehicleNumber !== selectedVehicleNumber
      ) {
        return null;
      }

      if (
        !validCoordinates(
          vehicleLocation.latitude,
          vehicleLocation.longitude
        )
      ) {
        return null;
      }

      return {
        ...vehicleLocation,

        vehicleNumber:
          selectedVehicleNumber,

        latitude:
          Number(vehicleLocation.latitude),

        longitude:
          Number(vehicleLocation.longitude),
      };

    }, [
      selectedVehicleNumber,
      vehicleLocation,
    ]);

  // ======================================
  // NEW: TRACKING AVAILABILITY
  //
  // A vehicle must be selected and GPS
  // tracking must be enabled in the parent.
  // ======================================

  const vehicleTrackingEnabled =
    Boolean(
      selectedVehicleNumber &&
      trackingActive
    );

  // ======================================
  // NEW: FOLLOW VEHICLE HANDLER
  //
  // Disable automatic shop bounds and
  // existing shop focus while following.
  //
  // Prevents two map viewport controllers
  // from competing against each other.
  // ======================================

  const handleFollowVehicleChange =
    useCallback((enabled) => {

      const nextValue =
        Boolean(enabled);

      if (nextValue) {

        if (!vehicleTrackingEnabled) {
          return;
        }

        setFocusLocation(null);

        setFitSavedShops(false);
      }

      setFollowVehicle(nextValue);

    }, [vehicleTrackingEnabled]);

  // ======================================
  // NEW: CENTER CURRENT DELIVERY VEHICLE
  //
  // Manual centering is independent from
  // continuous Follow Vehicle mode.
  //
  // The shop registration form remains
  // unchanged.
  // ======================================

  const centerOnVehicle =
    useCallback(() => {

      if (
        !vehicleTrackingEnabled ||
        !currentVehicleLocation
      ) {
        return;
      }

      setFollowVehicle(false);

      setFocusLocation(null);

      setFitSavedShops(false);

      setCenterVehicleRequest(
        (previous) => previous + 1
      );

    }, [
      currentVehicleLocation,
      vehicleTrackingEnabled,
    ]);

  // ======================================
  // NEW: DISABLE FOLLOW MODE WHEN TRACKING
  // STOPS OR THE GPS SESSION CHANGES
  //
  // The original saved shop data and
  // draft registration form are retained.
  // ======================================

  useEffect(() => {

    setFollowVehicle(false);

  }, [
    selectedVehicleNumber,
    trackingSessionKey,
    vehicleTrackingEnabled,
  ]);

  // ======================================
  // EXISTING LOAD SAVED SHOPS
  //
  // GET /api/delivery/shop-visits
  //
  // All authorized shop records are
  // displayed without vehicle filtering.
  //
  // Refreshing shops exits follow mode
  // and restores the saved pins viewport.
  // ======================================

  const loadShops = useCallback(
    async () => {

      if (!mountedRef.current) {
        return false;
      }

      requestRef.current?.abort();

      const controller =
        new AbortController();

      requestRef.current =
        controller;

      setLoading(true);

      setLoadError("");

      try {

        const result =
          await visitApi(
            "",
            {
              method: "GET",

              signal: controller.signal,
            }
          );

        const normalized =
          normalizeShopResponse(result);

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestRef.current !== controller
        ) {
          return false;
        }

        // Preserve all returned shop records.

        setShops(normalized);

        setShopsLoaded(true);

        setLastUpdated(new Date());

        setLoadError("");

        // Restore saved shop viewport.

        setFollowVehicle(false);

        setFocusLocation(null);

        setFitSavedShops(true);

        setMapRefreshKey(
          (previous) => previous + 1
        );

        return true;

      } catch (err) {

        if (
          err?.name === "AbortError" ||
          controller.signal.aborted ||
          !mountedRef.current ||
          requestRef.current !== controller
        ) {
          return false;
        }

        setLoadError(
          err?.message ||
          "Unable to load saved shops."
        );

        return false;

      } finally {

        if (
          mountedRef.current &&
          requestRef.current === controller
        ) {

          requestRef.current = null;

          setLoading(false);
        }
      }
    },
    []
  );

  // ======================================
  // EXISTING INITIAL SAVED SHOP RETRIEVAL
  //
  // Reload only when the selected vehicle
  // changes or the component mounts.
  //
  // Live vehicle GPS changes do NOT
  // trigger additional shop API requests.
  // ======================================

  useEffect(() => {

    mountedRef.current = true;

    setShops([]);

    setShopsLoaded(false);

    setLastUpdated(null);

    setLoadError("");

    setFollowVehicle(false);

    setFocusLocation(null);

    setFitSavedShops(true);

    // Reset cancelled operation indicators
    // when changing the selected vehicle.

    setSaving(false);

    setLocating(false);

    void loadShops();

    return () => {

      mountedRef.current = false;

      requestRef.current?.abort();

      requestRef.current = null;

      saveControllerRef.current?.abort();

      saveControllerRef.current = null;

      gpsVersionRef.current += 1;

      saveLockRef.current = false;
    };

  }, [
    selectedVehicleNumber,
    loadShops,
  ]);

  // ======================================
  // EXISTING MANUAL REFRESH
  // ======================================

  async function handleRefresh() {
    if (saving || loading) {
      return;
    }

    setError("");

    await loadShops();
  }

  // ======================================
  // EXISTING SELECT MAP LOCATION
  //
  // Updated to disable follow mode when
  // selecting a manual shop pin.
  // ======================================

  function chooseLocation(point) {

    if (
      !validCoordinates(
        point?.latitude,
        point?.longitude
      )
    ) {

      setError(
        "The selected map location is invalid."
      );

      return;
    }

    const lat =
      Number(point.latitude);

    const lng =
      Number(point.longitude);

    setLatitude(
      lat.toFixed(6)
    );

    setLongitude(
      lng.toFixed(6)
    );

    // Stop following the vehicle when
    // manually choosing a shop location.

    setFollowVehicle(false);

    setFitSavedShops(false);

    setFocusLocation({
      latitude: lat,

      longitude: lng,
    });

    setMessage(
      "Shop pin selected. Save the shop visit " +
      "to store this location."
    );
  }

  // ======================================
  // EXISTING USE DEVICE GPS
  //
  // This existing one-time GPS operation
  // selects the location of the new shop.
  //
  // It does not start another continuous
  // vehicle GPS tracking process.
  //
  // It does not update delivery_vehicles.
  // ======================================

  function useCurrentGPS() {

    if (saving || locating) {
      return;
    }

    setError("");

    setMessage("");

    if (!navigator.geolocation) {

      setError(
        "Geolocation is not supported by this browser."
      );

      return;
    }

    setLocating(true);

    const gpsVersion =
      ++gpsVersionRef.current;

    navigator.geolocation.getCurrentPosition(

      (position) => {

        if (
          !mountedRef.current ||
          gpsVersion !== gpsVersionRef.current
        ) {
          return;
        }

        chooseLocation({
          latitude:
            position.coords.latitude,

          longitude:
            position.coords.longitude,
        });

        setLocating(false);
      },

      (err) => {

        if (
          !mountedRef.current ||
          gpsVersion !== gpsVersionRef.current
        ) {
          return;
        }

        setError(
          `Unable to obtain GPS location: ${err.message}. ` +
          "You can click the map to select the shop manually."
        );

        setLocating(false);
      },

      {
        enableHighAccuracy: true,

        timeout: 15000,

        maximumAge: 0,
      }
    );
  }

  // ======================================
  // EXISTING FOCUS ON SAVED SHOP
  //
  // View Pin temporarily exits vehicle
  // follow mode.
  //
  // Does not modify the new shop form.
  // ======================================

  function viewSavedShop(shop) {

    if (
      !validCoordinates(
        shop.latitude,
        shop.longitude
      )
    ) {

      setError(
        "This saved shop does not contain valid GPS coordinates."
      );

      return;
    }

    setError("");

    setFollowVehicle(false);

    setFitSavedShops(false);

    setFocusLocation({
      latitude:
        Number(shop.latitude),

      longitude:
        Number(shop.longitude),
    });

    mapSectionRef.current?.scrollIntoView({
      behavior: "smooth",

      block: "nearest",
    });
  }

  // ======================================
  // EXISTING SHOW ALL SAVED SHOP PINS
  //
  // Exits vehicle follow mode.
  //
  // Does not stop GPS tracking.
  //
  // The vehicle marker continues updating.
  // ======================================

  function showAllSavedShops() {

    setFollowVehicle(false);

    setFocusLocation(null);

    setFitSavedShops(true);

    setMapRefreshKey(
      (previous) => previous + 1
    );
  }

  // ======================================
  // EXISTING SAVE SHOP VISIT
  //
  // POST /api/delivery/shop-visits
  //
  // Original request payload unchanged.
  //
  // Only the manually selected shop GPS
  // coordinates are saved.
  //
  // Current vehicle location is never
  // automatically substituted into the
  // shop registration request.
  // ======================================

  async function saveVisit(event) {

    event.preventDefault();

    if (
      saving ||
      saveLockRef.current
    ) {
      return;
    }

    setError("");

    setMessage("");

    if (
      !shopName.trim() ||
      !shopAddress.trim()
    ) {

      setError(
        "Shop name and address are required."
      );

      return;
    }

    if (
      !validCoordinates(
        latitude,
        longitude
      )
    ) {

      setError(
        "Select a valid shop location using GPS " +
        "or by clicking the map."
      );

      return;
    }

    if (
      !window.confirm(
        `Save shop visit?\n\n` +
        `Shop: ${shopName.trim()}\n` +
        `Address: ${shopAddress.trim()}\n` +
        `GPS: ${latitude}, ${longitude}`
      )
    ) {
      return;
    }

    saveLockRef.current = true;

    setSaving(true);

    const controller =
      new AbortController();

    saveControllerRef.current =
      controller;

    try {

      // ==================================
      // EXISTING SAVE REQUEST
      // ==================================

      const result =
        await visitApi(
          "",
          {
            method: "POST",

            signal: controller.signal,

            body: JSON.stringify({

              shopName:
                shopName.trim(),

              shopAddress:
                shopAddress.trim(),

              contactPerson:
                contactPerson.trim(),

              phone:
                phone.trim(),

              latitude:
                Number(latitude),

              longitude:
                Number(longitude),

              vehicleNumber,

              visitNotes:
                visitNotes.trim(),

            }),
          }
        );

      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        saveControllerRef.current !== controller
      ) {
        return;
      }

      // ==================================
      // EXISTING FORM RESET
      // ==================================

      setShopName("");

      setShopAddress("");

      setContactPerson("");

      setPhone("");

      setVisitNotes("");

      setLatitude("");

      setLongitude("");

      setFollowVehicle(false);

      setFocusLocation(null);

      setFitSavedShops(true);

      const savedId =
        result?.id ??
        result?.visitId ??
        result?.visit_id ??
        null;

      setMessage(
        savedId !== null

          ? `Shop visit #${savedId} saved successfully.`

          : "Shop visit saved successfully."
      );

      // ==================================
      // EXISTING SAVED SHOP PIN REFRESH
      //
      // Failed refresh must not be treated
      // as a failed shop registration.
      // ==================================

      const refreshed =
        await loadShops();

      if (
        mountedRef.current &&
        saveControllerRef.current === controller &&
        !refreshed
      ) {

        setMessage(
          "Shop visit saved successfully. " +
          "Refresh Shops to retrieve the latest saved locations."
        );
      }

    } catch (err) {

      if (
        err?.name === "AbortError" ||
        !mountedRef.current ||
        saveControllerRef.current !== controller
      ) {
        return;
      }

      setError(
        (
          err?.message ||
          "Unable to save shop visit."
        ) +

        " If the request may have reached the server, " +

        "check Saved Shop Visits before trying again."
      );

    } finally {

      if (
        saveControllerRef.current === controller
      ) {

        saveControllerRef.current = null;

        saveLockRef.current = false;

        if (mountedRef.current) {
          setSaving(false);
        }
      }
    }
  }

  // ======================================
  // EXISTING CURRENT DRAFT PIN
  //
  // Memoized so incoming live vehicle
  // positions do not recreate the draft
  // shop marker coordinates unnecessarily.
  // ======================================

  const hasDraftLocation =
    validCoordinates(
      latitude,
      longitude
    );

  const draftPosition =
    useMemo(() => {

      if (!hasDraftLocation) {
        return null;
      }

      return [
        Number(latitude),

        Number(longitude),
      ];

    }, [
      hasDraftLocation,
      latitude,
      longitude,
    ]);

  // ======================================
  // EXISTING VALID SAVED SHOP LOCATIONS
  // ======================================

  const savedShopsWithGps =
    useMemo(() => {

      return shops.filter((shop) =>

        validCoordinates(
          shop.latitude,
          shop.longitude
        )

      );

    }, [shops]);

  const missingGpsCount =
    shops.length -
    savedShopsWithGps.length;

  // ======================================
  // MAIN COMPONENT RENDER
  // ======================================

  return (

    <section className="space-y-6 text-[#17265B]">

      {/* ==================================
          EXISTING HEADER
      ================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="flex items-center gap-2 text-2xl font-bold">

            <Store size={24} />

            Manual Shop Visits

          </h2>

          <p className="mt-2 text-sm text-slate-500">

            Record shops visited outside wholesale
            orders and save their GPS locations.

          </p>

          {selectedVehicleNumber && (

            <p className="mt-2 text-xs font-semibold text-[#3654FF]">

              Selected Delivery Vehicle:{" "}

              {selectedVehicleNumber}

            </p>

          )}

          {lastUpdated && (

            <p className="mt-1 text-xs text-slate-400">

              Last refreshed:{" "}

              {formatVisitDate(lastUpdated)}

            </p>

          )}

        </div>

        <button

          type="button"

          disabled={
            loading ||
            saving
          }

          onClick={handleRefresh}

          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"

        >

          <RefreshCw

            size={17}

            className={
              loading
                ? "animate-spin"
                : ""
            }

          />

          {loading

            ? "Refreshing Shops..."

            : "Refresh Shops"}

        </button>

      </div>

      {/* ==================================
          EXISTING OPERATION ERROR
      ================================== */}

      {error && (

        <div

          role="alert"

          className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"

        >

          <AlertTriangle

            size={18}

            className="shrink-0"

          />

          <span>{error}</span>

        </div>

      )}

      {/* ==================================
          EXISTING SAVED SHOP RETRIEVAL ERROR
      ================================== */}

      {loadError && (

        <div

          role="alert"

          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"

        >

          <AlertTriangle

            size={20}

            className="mt-0.5 shrink-0"

          />

          <div className="flex-1">

            <p className="font-bold">

              Unable to retrieve saved shop visits

            </p>

            <p className="mt-2">

              {loadError}

            </p>

            <p className="mt-2 text-xs">

              Previously loaded records may be
              outdated. Refresh Shops before
              checking saved locations.

            </p>

            <button

              type="button"

              onClick={handleRefresh}

              disabled={
                loading ||
                saving
              }

              className="mt-3 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 disabled:opacity-50"

            >

              Try Again

            </button>

          </div>

        </div>

      )}

      {/* ==================================
          EXISTING SUCCESS MESSAGE
      ================================== */}

      {message && (

        <div

          role="status"

          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"

        >

          {message}

        </div>

      )}

      {/* ==================================
          EXISTING SAVED LOCATION SUMMARY
      ================================== */}

      <div className="grid gap-4 sm:grid-cols-3">

        <div className="rounded-2xl border border-[#DCE6FF] bg-white p-4 shadow-sm">

          <div className="flex items-center gap-2 text-sm text-slate-500">

            <Store

              size={18}

              className="text-[#3654FF]"

            />

            Saved Shop Visits

          </div>

          <p className="mt-3 text-2xl font-bold text-[#17265B]">

            {shopsLoaded

              ? shops.length

              : "—"}

          </p>

        </div>

        <div className="rounded-2xl border border-[#DCE6FF] bg-white p-4 shadow-sm">

          <div className="flex items-center gap-2 text-sm text-slate-500">

            <MapPin

              size={18}

              className="text-[#3654FF]"

            />

            Saved Map Locations

          </div>

          <p className="mt-3 text-2xl font-bold text-[#3654FF]">

            {shopsLoaded

              ? savedShopsWithGps.length

              : "—"}

          </p>

        </div>

        <div className="rounded-2xl border border-[#DCE6FF] bg-white p-4 shadow-sm">

          <div className="flex items-center gap-2 text-sm text-slate-500">

            <AlertTriangle

              size={18}

              className="text-amber-600"

            />

            Missing GPS Locations

          </div>

          <p className="mt-3 text-2xl font-bold text-[#17265B]">

            {shopsLoaded

              ? missingGpsCount

              : "—"}

          </p>

        </div>

      </div>

      {/* ==================================
          EXISTING MAIN FORM AND MAP
      ================================== */}

      <div className="grid items-stretch gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">

        {/* ==================================
            EXISTING SHOP DETAILS FORM
        ================================== */}

        <form

          onSubmit={saveVisit}

          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"

        >

          <h3 className="text-lg font-bold">

            Add New Shop Visit

          </h3>

          {/* SHOP NAME */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Shop Name *</span>

            <input

              value={shopName}

              onChange={(e) =>
                setShopName(e.target.value)
              }

              maxLength={150}

              placeholder="Enter shop name"

              required

              disabled={saving}

              className={inputClass}

            />

          </label>

          {/* SHOP ADDRESS */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Shop Address *</span>

            <textarea

              value={shopAddress}

              onChange={(e) =>
                setShopAddress(e.target.value)
              }

              maxLength={2000}

              rows={3}

              placeholder="Street, area, city"

              required

              disabled={saving}

              className={inputClass}

            />

          </label>

          {/* CONTACT PERSON */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Contact Person</span>

            <input

              value={contactPerson}

              onChange={(e) =>
                setContactPerson(e.target.value)
              }

              maxLength={150}

              placeholder="Shop owner or manager"

              disabled={saving}

              className={inputClass}

            />

          </label>

          {/* PHONE NUMBER */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Phone Number</span>

            <input

              type="tel"

              value={phone}

              onChange={(e) =>
                setPhone(e.target.value)
              }

              maxLength={30}

              placeholder="07XXXXXXXX"

              disabled={saving}

              className={inputClass}

            />

          </label>

          {/* VISIT NOTES */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Visit Notes</span>

            <textarea

              value={visitNotes}

              onChange={(e) =>
                setVisitNotes(e.target.value)
              }

              maxLength={2000}

              rows={3}

              placeholder="Reason for visit or other remarks"

              disabled={saving}

              className={inputClass}

            />

          </label>

          {/* ==================================
              EXISTING SHOP GPS SECTION
          ================================== */}

          <div className="space-y-3 rounded-xl bg-slate-50 p-4">

            <p className="text-sm font-bold">

              Shop GPS Location *

            </p>

            <button

              type="button"

              onClick={useCurrentGPS}

              disabled={
                locating ||
                saving
              }

              className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-semibold text-[#3654FF] disabled:opacity-50"

            >

              <Crosshair

                size={18}

                className={
                  locating
                    ? "animate-pulse"
                    : ""
                }

              />

              {locating

                ? "Finding GPS..."

                : "Use Current GPS Location"}

            </button>

            <p className="text-xs text-slate-500">

              Or click the exact shop position
              on the map to place a pin.

            </p>

            <div className="grid grid-cols-2 gap-2">

              {/* LATITUDE */}

              <label className="block min-w-0 space-y-1 text-xs font-semibold">

                <span>Latitude</span>

                <input

                  type="number"

                  step="any"

                  min="-90"

                  max="90"

                  value={latitude}

                  onChange={(e) => {

                    setLatitude(e.target.value);

                    setFollowVehicle(false);

                    setFitSavedShops(false);

                  }}

                  disabled={saving}

                  className={inputClass}

                  placeholder="Latitude"

                />

              </label>

              {/* LONGITUDE */}

              <label className="block min-w-0 space-y-1 text-xs font-semibold">

                <span>Longitude</span>

                <input

                  type="number"

                  step="any"

                  min="-180"

                  max="180"

                  value={longitude}

                  onChange={(e) => {

                    setLongitude(e.target.value);

                    setFollowVehicle(false);

                    setFitSavedShops(false);

                  }}

                  disabled={saving}

                  className={inputClass}

                  placeholder="Longitude"

                />

              </label>

            </div>

            {hasDraftLocation && (

              <p className="text-xs font-semibold text-green-700">

                Shop pin selected.

              </p>

            )}

          </div>

          {/* EXISTING SAVE BUTTON */}

          <button

            type="submit"

            disabled={
              saving ||
              locating ||
              !hasDraftLocation
            }

            className={
              buttonClass +
              " flex w-full items-center justify-center gap-2"
            }

          >

            <Save size={18} />

            {saving

              ? "Saving Shop..."

              : "Save Shop Visit"}

          </button>

        </form>

        {/* ==================================
            UPDATED INTERACTIVE MAP

            Existing:
            - Saved shop pins.
            - Draft shop pin.
            - Manual shop selection.

            New:
            - Current delivery vehicle.
            - Animated vehicle movement.
            - Observed vehicle trail.
            - Follow Vehicle controls.
            - Center Vehicle controls.
            - GPS status.
        ================================== */}

        <div

          ref={mapSectionRef}

          className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"

        >

          {/* MAP HEADER */}

          <div className="border-b border-slate-100 p-4">

            <div className="flex flex-wrap items-center justify-between gap-3">

              <div>

                <h3 className="flex items-center gap-2 font-bold">

                  <MapPin

                    size={18}

                    className="text-[#3654FF]"

                  />

                  Shop Visit Location Map

                </h3>

                <p className="mt-1 text-xs text-slate-500">

                  Click to select a shop location.
                  Saved shops remain visible as pins.

                </p>

              </div>

              {selectedVehicleNumber && (

                <div className="inline-flex items-center gap-2 rounded-lg border border-green-100 bg-green-50 px-3 py-2 text-xs font-bold text-green-700">

                  <Truck size={16} />

                  {selectedVehicleNumber}

                </div>

              )}

            </div>

            {/* ==================================
                NEW: LIVE VEHICLE MAP CONTROLS

                Includes:
                - GPS tracking status.
                - Vehicle number.
                - Current speed when available.
                - GPS accuracy.
                - Last GPS update.
                - Follow Vehicle.
                - Center Vehicle.
                - Show All Saved Shops.
                - Show / Hide Trail.

                This replaces the previous
                standalone Show All Saved Shops
                button.
            ================================== */}

            <div className="mt-4">

              <DeliveryMapControls

                location={
                  currentVehicleLocation
                }

                vehicleNumber={
                  selectedVehicleNumber
                }

                trackingActive={
                  vehicleTrackingEnabled
                }

                followVehicle={
                  followVehicle
                }

                showTrail={
                  showVehicleTrail
                }

                savedShopCount={
                  savedShopsWithGps.length
                }

                loading={loading}

                staleAfterMs={
                  GPS_STALE_AFTER_MS
                }

                onFollowVehicleChange={
                  handleFollowVehicleChange
                }

                onCenterVehicle={
                  centerOnVehicle
                }

                onShowAllShops={
                  showAllSavedShops
                }

                onShowTrailChange={
                  setShowVehicleTrail
                }

              />

            </div>

            {/* ==================================
                UPDATED MAP LEGEND
            ================================== */}

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-slate-600">

              {/* EXISTING SAVED SHOP */}

              <div className="flex items-center gap-2">

                <span className="h-3 w-3 rounded-full bg-blue-600" />

                Saved shop

              </div>

              {/* EXISTING UNSAVED SHOP */}

              <div className="flex items-center gap-2">

                <span className="h-3 w-3 rounded-full bg-amber-500" />

                Unsaved shop location

              </div>

              {/* NEW LIVE VEHICLE */}

              <div className="flex items-center gap-2">

                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-green-600 text-white">

                  <Truck size={13} />

                </span>

                Current delivery vehicle

              </div>

              {/* NEW VEHICLE TRAIL */}

              <div className="flex items-center gap-2">

                <span

                  className="h-1 w-7 rounded-full"

                  style={{
                    backgroundColor:
                      VEHICLE_TRAIL_COLOR,
                  }}

                />

                Vehicle movement trail

              </div>

            </div>

          </div>

          {/* ==================================
              EXISTING INTERACTIVE MAP

              Original map height and
              OpenStreetMap integration
              remain unchanged.
          ================================== */}

          <div className="relative min-h-[510px] flex-1">

            <MapContainer

              center={DEFAULT_CENTER}

              zoom={DEFAULT_ZOOM}

              scrollWheelZoom={true}

              className="absolute inset-0 h-full w-full"

              style={{
                height: "100%",

                width: "100%",

                zIndex: 0,
              }}

            >

              <TileLayer

                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"

              />

              {/* EXISTING MANUAL PIN SELECTION */}

              <MapClickSelector

                onChoose={chooseLocation}

                disabled={
                  saving ||
                  locating
                }

              />

              {/* EXISTING MAP RESIZE SUPPORT */}

              <MapResizeHandler />

              {/* ==================================
                  EXISTING SAVED SHOP BOUNDS

                  Disabled while following
                  the selected vehicle.
              ================================== */}

              <SavedShopMapBounds

                shops={savedShopsWithGps}

                enabled={
                  fitSavedShops &&
                  !followVehicle
                }

                refreshKey={mapRefreshKey}

              />

              {/* ==================================
                  EXISTING SHOP LOCATION FOCUS
              ================================== */}

              <MapFocus

                location={
                  followVehicle

                    ? null

                    : focusLocation
                }

              />

              {/* ==================================
                  NEW: LIVE VEHICLE MAP VIEWPORT

                  Controls automatic vehicle
                  following and manual centering.

                  User interaction can exit
                  continuous following.
              ================================== */}

              <DeliveryVehicleMapViewport

                location={
                  currentVehicleLocation
                }

                vehicleNumber={
                  selectedVehicleNumber
                }

                trackingActive={
                  vehicleTrackingEnabled
                }

                followVehicle={
                  followVehicle
                }

                centerRequest={
                  centerVehicleRequest
                }

                onFollowVehicleChange={
                  handleFollowVehicleChange
                }

                staleAfterMs={
                  GPS_STALE_AFTER_MS
                }

              />

              {/* ==================================
                  NEW: ACTUAL VEHICLE MOVEMENT TRAIL

                  Records observed GPS positions.

                  No artificial coordinates.

                  No road route simulation.

                  Existing database stock and
                  shop records are not modified.

                  Trail resets when tracking stops
                  or a different vehicle/tracking
                  session is selected.
              ================================== */}

              <DeliveryVehicleTrail

                location={
                  currentVehicleLocation
                }

                vehicleNumber={
                  selectedVehicleNumber
                }

                trackingActive={
                  vehicleTrackingEnabled
                }

                trackingSessionKey={
                  trackingSessionKey
                }

                visible={
                  showVehicleTrail
                }

                color={
                  VEHICLE_TRAIL_COLOR
                }

                weight={5}

                opacity={0.85}

                minMovementMetres={8}

                maxAccuracyMetres={100}

                maxGapMs={60000}

                maxObservedSpeedKmh={180}

                maxPoints={2000}

              />

              {/* ==================================
                  EXISTING UNSAVED SHOP PIN
              ================================== */}

              {draftPosition && (

                <Marker

                  position={draftPosition}

                  icon={draftShopIcon}

                >

                  <Popup>

                    <div className="space-y-1">

                      <strong>

                        {shopName.trim() ||
                          "New Shop"}

                      </strong>

                      <p>

                        Unsaved shop location

                      </p>

                      <p>

                        Latitude:{" "}

                        {draftPosition[0].toFixed(6)}

                      </p>

                      <p>

                        Longitude:{" "}

                        {draftPosition[1].toFixed(6)}

                      </p>

                    </div>

                  </Popup>

                </Marker>

              )}

              {/* ==================================
                  EXISTING SAVED SHOP PINS

                  All authorized previously
                  registered shops are displayed.

                  No filtering by delivery person
                  or selected vehicle number.
              ================================== */}

              {savedShopsWithGps.map(
                (shop, index) => (

                  <Marker

                    key={shopKey(shop, index)}

                    position={[

                      Number(shop.latitude),

                      Number(shop.longitude),

                    ]}

                    icon={shopIcon}

                  >

                    <Popup>

                      <div className="min-w-[180px] space-y-2">

                        <strong className="text-base text-[#17265B]">

                          {shop.shopName}

                        </strong>

                        <p>

                          {shop.shopAddress ||
                            "Address unavailable"}

                        </p>

                        {shop.contactPerson && (

                          <p>

                            Contact:{" "}

                            {shop.contactPerson}

                          </p>

                        )}

                        {shop.phone && (

                          <p>

                            Phone:{" "}

                            {shop.phone}

                          </p>

                        )}

                        {shop.vehicleNumber && (

                          <p>

                            Vehicle:{" "}

                            {shop.vehicleNumber}

                          </p>

                        )}

                        {shop.deliveryPersonName && (

                          <p>

                            Registered By:{" "}

                            {shop.deliveryPersonName}

                          </p>

                        )}

                        {shop.visitedAt && (

                          <p>

                            Visited:{" "}

                            {formatVisitDate(
                              shop.visitedAt
                            )}

                          </p>

                        )}

                        {shop.visitNotes && (

                          <p>

                            Notes:{" "}

                            {shop.visitNotes}

                          </p>

                        )}

                        <div className="border-t border-slate-200 pt-2">

                          <p>

                            Latitude:{" "}

                            {Number(
                              shop.latitude
                            ).toFixed(6)}

                          </p>

                          <p>

                            Longitude:{" "}

                            {Number(
                              shop.longitude
                            ).toFixed(6)}

                          </p>

                        </div>

                        <p className="font-semibold text-green-700">

                          Saved shop location

                        </p>

                      </div>

                    </Popup>

                  </Marker>

                )
              )}

              {/* ==================================
                  NEW: LIVE DELIVERY VEHICLE MARKER

                  Displays the selected delivery
                  vehicle using actual received GPS.

                  Supports:
                  - Animated marker movement.
                  - Vehicle number label.
                  - GPS accuracy circle.
                  - Last updated information.
                  - GPS status.
                  - Speed when available.

                  Coordinates originate from
                  DeliveryPersonDashboard.jsx.
              ================================== */}

              <LiveDeliveryVehicleMarker

                location={
                  currentVehicleLocation
                }

                vehicleNumber={
                  selectedVehicleNumber
                }

                trackingActive={
                  vehicleTrackingEnabled
                }

                trackingSessionKey={
                  trackingSessionKey
                }

                animationDuration={
                  VEHICLE_ANIMATION_DURATION
                }

                staleAfterMs={
                  GPS_STALE_AFTER_MS
                }

                showAccuracy={true}

                showLabel={true}

              />

            </MapContainer>

          </div>

          {/* ==================================
              UPDATED MAP FOOTER
          ================================== */}

          <div className="border-t border-slate-100 bg-[#FAFBFF] p-4">

            <p className="text-xs text-slate-500">

              {loading

                ? "Retrieving saved shop locations..."

                : !shopsLoaded

                  ? "Saved shop locations are not available."

                  : `${savedShopsWithGps.length} saved shop location${
                      savedShopsWithGps.length === 1
                        ? ""
                        : "s"
                    } loaded on the map.`}

            </p>

            {missingGpsCount > 0 && (

              <p className="mt-2 text-xs text-amber-700">

                {missingGpsCount} saved shop
                record(s) have missing or invalid
                GPS coordinates and cannot be
                displayed as map pins.

              </p>

            )}

            {/* ==================================
                NEW: VEHICLE TRACKING INFORMATION
            ================================== */}

            {!vehicleTrackingEnabled ? (

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-800">

                <Truck

                  size={17}

                  className="shrink-0"

                />

                <p>

                  Vehicle GPS tracking is not active.
                  Saved shop locations remain available.

                </p>

              </div>

            ) : !currentVehicleLocation ? (

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-700">

                <Crosshair

                  size={17}

                  className="shrink-0 animate-pulse"

                />

                <p>

                  Waiting for the selected delivery
                  vehicle's GPS location.

                </p>

              </div>

            ) : (

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-green-100 bg-green-50 p-3 text-xs text-green-800">

                <Truck

                  size={17}

                  className="shrink-0"

                />

                <div>

                  <p className="font-semibold">

                    Vehicle:{" "}

                    {selectedVehicleNumber}

                  </p>

                  <p className="mt-1">

                    {followVehicle

                      ? "Follow Vehicle is enabled."

                      : "Use Center Vehicle or Follow Vehicle to locate the vehicle on the map."}

                  </p>

                </div>

              </div>

            )}

          </div>

        </div>

      </div>

      {/* ==================================
          EXISTING SAVED SHOP VISITS TABLE
      ================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h3 className="text-lg font-bold">

              Saved Shop Visits

              {" ("}

              {shopsLoaded

                ? shops.length

                : "—"}

              {")"}

            </h3>

            <p className="mt-1 text-xs text-slate-500">

              Previously registered manual shop
              visits returned by the delivery API.

            </p>

          </div>

          <button

            type="button"

            onClick={handleRefresh}

            disabled={
              loading ||
              saving
            }

            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#3654FF] disabled:opacity-50"

          >

            <RefreshCw

              size={15}

              className={
                loading
                  ? "animate-spin"
                  : ""
              }

            />

            Refresh

          </button>

        </div>

        {/* EXISTING LOADING STATE */}

        {loading ? (

          <div className="mt-5 flex items-center gap-3 text-sm text-slate-500">

            <RefreshCw

              size={18}

              className="animate-spin text-[#3654FF]"

            />

            Loading saved shops...

          </div>

        ) : loadError && !shopsLoaded ? (

          /* EXISTING RETRIEVAL ERROR */

          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">

            Saved shops could not be retrieved.
            Click Refresh Shops to try again.

          </div>

        ) : shops.length === 0 ? (

          /* EXISTING EMPTY RESPONSE MESSAGE */

          <div className="mt-5 rounded-xl border border-[#DCE6FF] bg-[#F5F7FF] p-5">

            <div className="flex items-start gap-3">

              <MapPin

                size={23}

                className="mt-0.5 shrink-0 text-[#3654FF]"

              />

              <div>

                <p className="font-bold text-[#17265B]">

                  No Saved Shop Visits Returned

                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">

                  The shop visits API did not return
                  any saved locations for your current
                  authenticated delivery session.

                </p>

                {selectedVehicleNumber && (

                  <p className="mt-2 text-sm font-semibold text-[#3654FF]">

                    Current vehicle:{" "}

                    {selectedVehicleNumber}

                  </p>

                )}

                <p className="mt-2 text-xs leading-6 text-slate-500">

                  Previously registered shops may be
                  associated with another delivery
                  person or delivery vehicle.
                  Check the backend retrieval rules
                  if existing database records
                  are missing.

                </p>

              </div>

            </div>

          </div>

        ) : (

          /* EXISTING SAVED SHOP TABLE */

          <div className="mt-4 overflow-x-auto">

            <table className="w-full min-w-[900px] text-left text-sm">

              <thead className="bg-slate-50 text-slate-500">

                <tr>

                  <th className="p-3">

                    Shop

                  </th>

                  <th className="p-3">

                    Address

                  </th>

                  <th className="p-3">

                    Phone

                  </th>

                  <th className="p-3">

                    Vehicle

                  </th>

                  <th className="p-3">

                    Visited At

                  </th>

                  <th className="p-3">

                    Location

                  </th>

                </tr>

              </thead>

              <tbody>

                {shops.map(
                  (shop, index) => {

                    const hasGps =
                      validCoordinates(
                        shop.latitude,
                        shop.longitude
                      );

                    return (

                      <tr

                        key={shopKey(shop, index)}

                        className="border-t border-slate-100 transition hover:bg-slate-50"

                      >

                        {/* SHOP NAME */}

                        <td className="p-3">

                          <p className="font-semibold">

                            {shop.shopName}

                          </p>

                          {shop.contactPerson && (

                            <p className="mt-1 text-xs text-slate-500">

                              {shop.contactPerson}

                            </p>

                          )}

                          {shop.deliveryPersonName && (

                            <p className="mt-1 text-xs text-slate-400">

                              Registered by:{" "}

                              {shop.deliveryPersonName}

                            </p>

                          )}

                        </td>

                        {/* SHOP ADDRESS */}

                        <td className="p-3">

                          {shop.shopAddress ||
                            "—"}

                        </td>

                        {/* PHONE NUMBER */}

                        <td className="whitespace-nowrap p-3">

                          {shop.phone ||
                            "—"}

                        </td>

                        {/* VEHICLE NUMBER */}

                        <td className="whitespace-nowrap p-3">

                          <span className="rounded-lg bg-[#EAF0FF] px-2.5 py-1 text-xs font-bold text-[#3654FF]">

                            {shop.vehicleNumber ||
                              "—"}

                          </span>

                        </td>

                        {/* VISITED DATE */}

                        <td className="whitespace-nowrap p-3">

                          {formatVisitDate(
                            shop.visitedAt
                          )}

                        </td>

                        {/* VIEW SAVED SHOP PIN */}

                        <td className="p-3">

                          <button

                            type="button"

                            disabled={!hasGps}

                            onClick={() =>
                              viewSavedShop(shop)
                            }

                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-[#3654FF] hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"

                          >

                            <MapPin size={15} />

                            {hasGps

                              ? "View Pin"

                              : "GPS Unavailable"}

                          </button>

                        </td>

                      </tr>

                    );
                  }
                )}

              </tbody>

            </table>

          </div>

        )}

        {/* EXISTING SAVED RECORDS FOOTER */}

        {shopsLoaded &&
          shops.length > 0 && (

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">

              <p>

                Total saved visits:{" "}

                <strong className="text-[#17265B]">

                  {shops.length}

                </strong>

              </p>

              <p>

                Available map pins:{" "}

                <strong className="text-[#3654FF]">

                  {savedShopsWithGps.length}

                </strong>

              </p>

            </div>

          )}

      </div>

    </section>

  );
}