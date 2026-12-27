import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";

import {
  Truck,
  Package,
  MapPin,
  Navigation,
  RefreshCw,
  CheckCircle2,
  Clock3,
  LogOut,
  ArrowLeft,
  Phone,
  AlertCircle,
  UserRound,
  CreditCard,
  Store,
  IceCreamCone,
  Sparkles,
} from "lucide-react";

// ==========================================
// UPDATED MANUAL SHOP VISITS COMPONENT
//
// Supports existing shop registration,
// saved shop pins and live vehicle tracking.
// ==========================================

import DeliveryShopVisits from
  "../components/DeliveryShopVisits";

// ==========================================
// UPDATED SHARED GPS AND GOOGLE MAPS UTILITY
// ==========================================

import {
  hasValidGps,
  buildDeliveryRouteUrl,
} from "../utils/googleMapsRoute";

// ==========================================
// EXISTING API CONFIGURATION
// ==========================================

const API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const VEHICLE_API =
  `${API_URL}/api/delivery/vehicles`;

const CLAIM_API =
  `${API_URL}/api/delivery/claims`;

const AUTH_KEY =
  "seventeen_auth";

const VEHICLE_KEY =
  "seventeen_delivery_vehicle";

// Existing wholesale order refresh interval.

const REFRESH_INTERVAL = 5000;

// ==========================================
// NEW LIVE VEHICLE GPS CONFIGURATION
//
// Continuous device GPS readings are received
// through one geolocation watcher.
//
// Backend uploads are limited to approximately
// one request every five seconds.
//
// Only actual new GPS measurements are uploaded.
// ==========================================

const GPS_UPLOAD_INTERVAL = 5000;

// A GPS fix older than this is considered delayed.

const GPS_STALE_AFTER_MS = 30000;

// Reject substantially future-dated GPS samples.

const GPS_FUTURE_TOLERANCE_MS = 5000;

// Allow a limited time for backend GPS uploads.

const GPS_UPLOAD_TIMEOUT_MS = 15000;

// Browser GPS acquisition settings.

const GPS_OPTIONS = {
  enableHighAccuracy: true,

  maximumAge: 0,

  timeout: 20000,
};

// ==========================================
// EXISTING HOMEPAGE THEME BUTTON STYLES
// ==========================================

const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full bg-gradient-to-r " +
  "from-[#3654FF] to-[#233BC8] " +
  "px-5 py-3 text-sm font-bold text-white " +
  "shadow-[0_8px_24px_rgba(54,84,255,0.18)] " +
  "transition duration-300 " +
  "hover:from-[#233BC8] hover:to-[#17265B] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full border border-[#D4DFFF] " +
  "bg-white px-5 py-3 text-sm font-bold " +
  "text-[#3654FF] shadow-sm transition " +
  "hover:border-[#3654FF] hover:bg-[#EDF1FF] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// EXISTING PRODUCT SIZE FALLBACK
//
// Backend product size receives priority.
// ==========================================

const PRODUCT_SIZE_FALLBACK = Object.freeze({
  "500ml-tub": "500ml",

  "1l-tub": "1 Litre",

  "2l-tub": "2 Litres",

  "4l-bag": "4 Litres",

  "ice-cream-cup": "80ml",

  "80ml-cup": "80ml",

  "popsicle": "1 piece",

  "ice-packet": "1 packet",

  "yoghurt-drink": "1 bottle",
});

// ==========================================
// EXISTING SESSION HELPERS
// ==========================================

function readSession(key) {

  try {

    return JSON.parse(
      sessionStorage.getItem(key) || "null"
    );

  } catch {

    return null;
  }
}

function getToken() {

  const auth =
    readSession(AUTH_KEY);

  return (
    auth?.token ||
    auth?.accessToken ||
    auth?.jwt ||
    auth?.user?.token ||
    null
  );
}

function currentUser() {

  const auth =
    readSession(AUTH_KEY);

  return (
    auth?.fullName ||
    auth?.name ||
    auth?.user?.fullName ||
    auth?.email ||
    auth?.user?.email ||
    "Delivery Person"
  );
}

// ==========================================
// UPDATED API REQUEST HELPER
//
// Existing JWT and JSON behaviour preserved.
//
// HTTP error status is retained so GPS tracking
// can stop if authorization is lost.
// ==========================================

async function request(
  url,
  method = "GET",
  body = null,
  signal
) {

  const jwt = getToken();

  if (!jwt) {

    const error = new Error(
      "Session expired. Please log in again."
    );

    error.status = 401;

    throw error;
  }

  let response;

  try {

    response = await fetch(url, {

      method,

      signal,

      headers: {

        Authorization: `Bearer ${jwt}`,

        Accept: "application/json",

        ...(body !== null

          ? {
              "Content-Type": "application/json",
            }

          : {}),
      },

      ...(body !== null

        ? {
            body: JSON.stringify(body),
          }

        : {}),
    });

  } catch (err) {

    if (err.name === "AbortError") {

      throw err;
    }

    throw new Error(
      "Cannot connect to Spring Boot on port 8080."
    );
  }

  const responseText =
    await response.text();

  let data = null;

  try {

    data = responseText

      ? JSON.parse(responseText)

      : null;

  } catch {

    if (response.ok) {

      throw new Error(
        "Spring Boot returned invalid JSON."
      );
    }
  }

  if (!response.ok) {

    let message;

    if (response.status === 401) {

      message =
        "Your login session has expired.";

    } else if (response.status === 403) {

      message =
        "You do not have permission to access this delivery service.";

    } else {

      message =
        data?.message ||
        data?.detail ||
        (
          typeof data?.error === "string"

            ? data.error

            : null
        ) ||
        `Backend returned HTTP ${response.status}.`;
    }

    const error =
      new Error(message);

    error.status =
      response.status;

    throw error;
  }

  return data;
}

// ==========================================
// EXISTING FORMATTING HELPERS
// ==========================================

function money(value) {

  if (value == null) {
    return "—";
  }

  const amount =
    Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return `Rs. ${amount.toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,

      maximumFractionDigits: 2,
    }
  )}`;
}

function formatDate(value) {

  if (!value) {
    return "—";
  }

  const date =
    new Date(value);

  return Number.isNaN(date.getTime())

    ? "—"

    : date.toLocaleString("en-LK");
}

function normalizeStatus(value) {

  const status = String(
    value || "WAITING"
  )
    .trim()
    .toUpperCase();

  if (status === "ASSIGNED") {
    return "PROCESSING";
  }

  if (status === "IN_TRANSIT") {
    return "ON_THE_WAY";
  }

  if (status === "PLACED") {
    return "WAITING";
  }

  return status;
}

// ==========================================
// EXISTING PRODUCT SIZE HELPER
// ==========================================

function getProductSize(item) {

  if (
    !item ||
    typeof item !== "object"
  ) {
    return "Not available";
  }

  const possibleSizes = [

    item.size,

    item.productSize,

    item.product_size,

    item.product?.size,

  ];

  for (const value of possibleSizes) {

    if (
      typeof value === "string" &&
      value.trim() !== ""
    ) {

      return value.trim();
    }
  }

  const productId = String(

    item.productId ??

    item.product_id ??

    item.product?.id ??

    ""

  )
    .trim()
    .toLowerCase();

  if (

    Object.prototype.hasOwnProperty.call(
      PRODUCT_SIZE_FALLBACK,
      productId
    )

  ) {

    return PRODUCT_SIZE_FALLBACK[
      productId
    ];
  }

  return "Not available";
}

// ==========================================
// NEW GPS NUMBER VALIDATION
//
// Missing speed, heading and accuracy remain null.
//
// Missing information is never converted to zero.
// ==========================================

function nonNegativeGpsNumber(value) {

  return (

    typeof value === "number" &&

    Number.isFinite(value) &&

    value >= 0

  )

    ? value

    : null;
}

// ==========================================
// NEW NORMALIZE DEVICE GPS POSITION
//
// Converts actual browser GPS measurements
// into the structure required by:
//
// DeliveryShopVisits.jsx
// LiveDeliveryVehicleMarker.jsx
// DeliveryVehicleTrail.jsx
// DeliveryMapControls.jsx
//
// Browser speed is provided in metres/second.
// Convert it to kilometres/hour.
//
// No artificial speed or heading is generated.
// ==========================================

function normalizeDeviceGpsPosition(
  position,
  vehicleId,
  vehicleNumber
) {

  const coordinates =
    position?.coords;

  if (!coordinates) {
    return null;
  }

  if (

    !hasValidGps(
      coordinates.latitude,
      coordinates.longitude
    )

  ) {

    return null;
  }

  const timestamp =
    position.timestamp;

  if (

    typeof timestamp !== "number" ||

    !Number.isFinite(timestamp) ||

    !Number.isFinite(
      new Date(timestamp).getTime()
    )

  ) {

    return null;
  }

  const now =
    Date.now();

  if (

    timestamp > now +
      GPS_FUTURE_TOLERANCE_MS ||

    now - timestamp >
      GPS_STALE_AFTER_MS

  ) {

    return null;
  }

  const accuracy =
    nonNegativeGpsNumber(
      coordinates.accuracy
    );

  const speedMetresPerSecond =
    nonNegativeGpsNumber(
      coordinates.speed
    );

  const speedKmh =

    speedMetresPerSecond !== null

      ? speedMetresPerSecond * 3.6

      : null;

  const heading =

    typeof coordinates.heading === "number" &&

    Number.isFinite(
      coordinates.heading
    ) &&

    coordinates.heading >= 0 &&

    coordinates.heading < 360

      ? coordinates.heading

      : null;

  return {

    vehicleId,

    vehicleNumber,

    latitude:
      Number(coordinates.latitude),

    longitude:
      Number(coordinates.longitude),

    accuracy,

    speedKmh,

    heading,

    timestamp:
      new Date(timestamp).toISOString(),

  };
}

// ==========================================
// NEW CHECK GPS LOCATION FRESHNESS
//
// Used before backend uploads and before
// opening Google Maps navigation.
//
// Do not substitute an old vehicle position
// as the current starting location.
// ==========================================

function hasRecentGpsLocation(location) {

  if (

    !location ||

    !hasValidGps(
      location.latitude,
      location.longitude
    )

  ) {

    return false;
  }

  const timestamp =
    Date.parse(
      location.timestamp || ""
    );

  if (!Number.isFinite(timestamp)) {
    return false;
  }

  const age =
    Date.now() - timestamp;

  return (

    age >= -GPS_FUTURE_TOLERANCE_MS &&

    age <= GPS_STALE_AFTER_MS

  );
}

// ==========================================
// NEW DISPLAY GPS SPEED
// ==========================================

function formatGpsSpeed(value) {

  if (

    typeof value !== "number" ||

    !Number.isFinite(value) ||

    value < 0

  ) {

    return "Not available";
  }

  return `${value.toFixed(1)} km/h`;
}

// ==========================================
// NEW DISPLAY GPS ACCURACY
// ==========================================

function formatGpsAccuracy(value) {

  if (

    typeof value !== "number" ||

    !Number.isFinite(value) ||

    value < 0

  ) {

    return "Not available";
  }

  return `±${Math.round(value)} m`;
}

// ==========================================
// EXISTING ORDER LOCATION HELPERS
// ==========================================

function getOrderId(order) {

  return (
    order?.orderId ??
    order?.wholesaleOrderId ??
    order?.id
  );
}

function getShopGps(order) {

  const nested =
    order?.deliveryLocation || {};

  const latitude =

    order?.deliveryLatitude ??

    order?.delivery_latitude ??

    nested.latitude ??

    order?.latitude ??

    null;

  const longitude =

    order?.deliveryLongitude ??

    order?.delivery_longitude ??

    nested.longitude ??

    order?.longitude ??

    null;

  return {
    latitude,
    longitude,
  };
}

function getDeliveryAddress(order) {

  const nested =
    order?.deliveryLocation || {};

  const explicit =

    order?.deliveryAddress ||

    order?.address ||

    "";

  if (String(explicit).trim()) {

    return String(explicit).trim();
  }

  const parts = [

    order?.deliveryStreetAddress ??
      nested.streetAddress,

    order?.deliveryCity ??
      nested.city,

    order?.deliveryProvince ??
      nested.province,

    order?.deliveryPostalCode ??
      nested.postalCode,

  ].filter(

    (value) =>

      value != null &&

      String(value).trim() !== ""

  );

  return parts.join(", ");
}

function hasDestination(order) {

  const {
    latitude,
    longitude,
  } = getShopGps(order);

  return (

    hasValidGps(latitude, longitude) ||

    Boolean(getDeliveryAddress(order))

  );
}

// ==========================================
// EXISTING MERGE DELIVERY ORDERS
// WITH SHOP LOCATIONS
//
// Product items, quantities, prices and
// subtotals remain unchanged.
// ==========================================

function mergeOrdersWithLocations(
  ordersData,
  locationsData
) {

  const locationsById =
    new Map();

  for (const location of locationsData) {

    const id =
      getOrderId(location);

    if (id != null) {

      locationsById.set(
        String(id),
        location
      );
    }
  }

  return ordersData.map((order) => {

    const orderId =
      getOrderId(order);

    const location =
      locationsById.get(
        String(orderId)
      ) || {};

    return {

      ...order,

      orderId,

      shopName:

        location.shopName ||

        order.shopName ||

        "Wholesale Shop",

      phone:

        location.phone ||

        order.phone ||

        null,

      deliveryAddress:

        getDeliveryAddress(location) ||

        getDeliveryAddress(order) ||

        null,

      deliveryLatitude:

        getShopGps(location).latitude ??

        getShopGps(order).latitude,

      deliveryLongitude:

        getShopGps(location).longitude ??

        getShopGps(order).longitude,

      items:

        Array.isArray(order.items)

          ? order.items

          : [],

    };
  });
}

// ==========================================
// EXISTING HOMEPAGE STYLE SECTION LABEL
// ==========================================

function SectionLabel({
  children,
  icon: Icon = Sparkles,
}) {

  return (

    <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE6FF] bg-white/90 px-4 py-2 shadow-sm">

      <Icon
        size={15}
        className="text-[#3654FF]"
      />

      <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#3654FF] sm:text-xs">

        {children}

      </span>

    </div>
  );
}

// ==========================================
// EXISTING STATUS BADGE
// ==========================================

function StatusBadge({ status }) {

  const displayStatus =
    normalizeStatus(status);

  const styles = {

    WAITING:
      "border-slate-200 bg-slate-100 text-slate-700",

    PROCESSING:
      "border-[#DCE6FF] bg-[#EAF0FF] text-[#233BC8]",

    ON_THE_WAY:
      "border-amber-200 bg-amber-50 text-amber-700",

    DELIVERED:
      "border-green-200 bg-green-50 text-green-700",

    CANCELLED:
      "border-red-200 bg-red-50 text-red-700",
  };

  return (

    <span

      className={
        "inline-flex items-center rounded-full " +
        "border px-3.5 py-1.5 text-xs font-bold " +
        (

          styles[displayStatus] ||

          "border-slate-200 bg-slate-100 text-slate-700"

        )
      }

    >

      {displayStatus.replaceAll(
        "_",
        " "
      )}

    </span>
  );
}

// ==========================================
// EXISTING STATISTICS CARD
// ==========================================

function StatCard({
  icon: Icon,
  title,
  count,
}) {

  return (

    <div className="group relative overflow-hidden rounded-[26px] border border-[#E5EAF5] bg-white p-5 shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition duration-300 hover:border-[#B8C6FF] hover:shadow-md sm:p-6">

      <div

        aria-hidden="true"

        className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#EAF0FF]/70"

      />

      <div className="relative">

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF] sm:h-14 sm:w-14">

          <Icon

            size={25}

            strokeWidth={1.8}

          />

        </div>

        <p className="mt-5 text-xs font-semibold text-gray-500 sm:text-sm">

          {title}

        </p>

        <h3 className="mt-2 text-3xl font-extrabold text-[#17265B] sm:text-4xl">

          {count}

        </h3>

        <div

          aria-hidden="true"

          className="mt-4 h-1 w-12 rounded-full bg-gradient-to-r from-[#3654FF] to-[#DCE6FF]"

        />

      </div>

    </div>
  );
}

// ==========================================
// MAIN DELIVERY PERSON DASHBOARD
// ==========================================

export default function DeliveryPersonDashboard() {

  const navigate =
    useNavigate();

  // ========================================
  // EXISTING STATE
  // ========================================

  const [vehicle, setVehicle] =
    useState(null);

  const [orders, setOrders] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [busyId, setBusyId] =
    useState(null);

  const [error, setError] =
    useState("");

  const [
    locationError,
    setLocationError,
  ] = useState("");

  const [gpsStatus, setGpsStatus] =
    useState("Waiting for GPS");

  const [filter, setFilter] =
    useState("ALL");

  // ========================================
  // EXISTING DASHBOARD SECTION STATE
  // ========================================

  const [
    deliveryPage,
    setDeliveryPage,
  ] = useState("ORDERS");

  // ========================================
  // NEW LIVE VEHICLE GPS STATE
  //
  // These are passed directly to
  // DeliveryShopVisits.jsx.
  //
  // Local marker updates do not wait for
  // the backend upload to finish.
  // ========================================

  const [
    currentVehicleLocation,
    setCurrentVehicleLocation,
  ] = useState(null);

  const [
    vehicleTrackingActive,
    setVehicleTrackingActive,
  ] = useState(false);

  const [
    trackingSessionKey,
    setTrackingSessionKey,
  ] = useState("");

  const [
    trackingRestartKey,
    setTrackingRestartKey,
  ] = useState(0);

  const [
    lastSuccessfulGpsUpload,
    setLastSuccessfulGpsUpload,
  ] = useState(null);

  const [
    changingVehicle,
    setChangingVehicle,
  ] = useState(false);

  // ========================================
  // EXISTING REFS
  // ========================================

  const gpsRef =
    useRef(null);

  const mounted =
    useRef(false);

  const actionBusy =
    useRef(false);

  const orderRequestRef =
    useRef(null);

  // ========================================
  // NEW GPS LIFECYCLE REFS
  //
  // Session counter prevents old GPS readings
  // from being assigned to a newly selected
  // vehicle.
  //
  // The stop callback manages the one active
  // GPS watcher and its upload process.
  // ========================================

  const gpsSessionCounterRef =
    useRef(0);

  const gpsStopRef =
    useRef(null);

  // ========================================
  // EXISTING SELECTED VEHICLE INFORMATION
  // ========================================

  const selectedVehicleId =
    vehicle?.vehicleId ?? null;

  const selectedVehicleNumber =
    vehicle?.vehicleNumber || "";

  // ========================================
  // EXISTING LOAD ORDERS AND LOCATIONS
  //
  // Original requests and response merging
  // remain unchanged.
  // ========================================

  const loadOrders = useCallback(

    async (
      manualRefresh = false,
      showError = true
    ) => {

      // Prevent overlapping polling requests.

      if (orderRequestRef.current) {

        return;
      }

      const controller =
        new AbortController();

      orderRequestRef.current =
        controller;

      if (

        manualRefresh &&

        mounted.current

      ) {

        setRefreshing(true);
      }

      try {

        const results =
          await Promise.allSettled([

            request(
              `${CLAIM_API}/orders`,
              "GET",
              null,
              controller.signal
            ),

            request(
              `${CLAIM_API}/order-locations`,
              "GET",
              null,
              controller.signal
            ),

          ]);

        if (

          !mounted.current ||

          controller.signal.aborted

        ) {

          return;
        }

        const [
          ordersResult,
          locationsResult,
        ] = results;

        if (

          ordersResult.status ===
          "rejected"

        ) {

          throw ordersResult.reason;
        }

        const ordersData =
          ordersResult.value;

        if (!Array.isArray(ordersData)) {

          throw new Error(
            "Invalid order response from Spring Boot."
          );
        }

        let locationsData = [];

        let locationWarning = "";

        if (

          locationsResult.status ===
            "fulfilled" &&

          Array.isArray(
            locationsResult.value
          )

        ) {

          locationsData =
            locationsResult.value;

        } else {

          locationWarning =

            locationsResult.status ===
              "rejected"

              ? (

                  locationsResult.reason
                    ?.message ||

                  "Unable to load shop locations."

                )

              : "Invalid shop location response.";
        }

        const mergedOrders =
          mergeOrdersWithLocations(
            ordersData,
            locationsData
          );

        setOrders(mergedOrders);

        setLocationError(
          locationWarning
        );

        if (showError) {

          setError("");
        }

      } catch (err) {

        if (

          err.name !== "AbortError" &&

          mounted.current &&

          showError

        ) {

          setError(

            err.message ||

            "Unable to load delivery orders."

          );
        }

      } finally {

        if (

          orderRequestRef.current ===
          controller

        ) {

          orderRequestRef.current =
            null;

          if (mounted.current) {

            setLoading(false);

            setRefreshing(false);
          }
        }
      }
    },

    []

  );

  // ========================================
  // EXISTING INITIALIZE SELECTED VEHICLE
  // ========================================

  useEffect(() => {

    mounted.current = true;

    let active = true;

    const controller =
      new AbortController();

    let pollingInterval = null;

    async function initialize() {

      if (!getToken()) {

        navigate("/login", {
          replace: true,
        });

        return;
      }

      try {

        const selected =
          await request(

            `${VEHICLE_API}/selected`,

            "GET",

            null,

            controller.signal

          );

        if (!active) {

          return;
        }

        if (!selected?.vehicleId) {

          sessionStorage.removeItem(
            VEHICLE_KEY
          );

          navigate(

            "/delivery/select-vehicle",

            {
              replace: true,
            }

          );

          return;
        }

        setVehicle(selected);

        sessionStorage.setItem(

          VEHICLE_KEY,

          JSON.stringify(selected)
        );

        await loadOrders();

        if (!active) {

          return;
        }

        // Existing wholesale order polling.

        pollingInterval = setInterval(

          () => {

            if (

              document.visibilityState ===
              "visible"

            ) {

              loadOrders(false, false);
            }
          },

          REFRESH_INTERVAL

        );

      } catch (err) {

        if (

          !active ||

          err.name === "AbortError"

        ) {

          return;
        }

        setError(err.message);

        setLoading(false);
      }
    }

    initialize();

    return () => {

      active = false;

      mounted.current = false;

      controller.abort();

      if (pollingInterval !== null) {

        clearInterval(
          pollingInterval
        );
      }

      if (orderRequestRef.current) {

        orderRequestRef.current.abort();

        orderRequestRef.current =
          null;
      }
    };

  }, [

    navigate,

    loadOrders,

  ]);

  // ========================================
  // NEW CONTINUOUS VEHICLE GPS TRACKING
  //
  // Replaces the old getCurrentPosition()
  // and 30-second GPS polling effect.
  //
  // Uses exactly one continuous browser
  // location watcher for the selected vehicle.
  //
  // Workflow:
  //
  // 1. Receive actual device coordinates.
  // 2. Validate the GPS measurement.
  // 3. Reject duplicate/outdated timestamps.
  // 4. Update local React vehicle location.
  // 5. Update the live shop visit map.
  // 6. Upload coordinates to the existing API.
  // 7. Admin map retrieves the latest location.
  //
  // Changing dashboard tabs does not restart
  // vehicle GPS monitoring.
  // ========================================

  useEffect(() => {

    if (

      !selectedVehicleId ||

      !selectedVehicleNumber

    ) {

      return;
    }

    // ======================================
    // RESET PREVIOUS GPS SESSION
    // ======================================

    gpsRef.current = null;

    setCurrentVehicleLocation(null);

    setLastSuccessfulGpsUpload(null);

    setVehicleTrackingActive(false);

    setGpsStatus("Waiting for GPS");

    // ======================================
    // BROWSER GPS SUPPORT
    // ======================================

    if (!navigator.geolocation) {

      setGpsStatus(
        "GPS is not supported by this browser."
      );

      return;
    }

    // ======================================
    // CREATE INDEPENDENT TRACKING SESSION
    // ======================================

    const sessionVersion =
      ++gpsSessionCounterRef.current;

    const sessionKey =

      `${selectedVehicleId}-` +

      `${sessionVersion}-` +

      `${Date.now()}`;

    setTrackingSessionKey(
      sessionKey
    );

    let active = true;

    let watchId = null;

    let uploadInterval = null;

    let uploadController = null;

    let uploadPromise = null;

    let latestLocation = null;

    let latestTimestamp = null;

    let lastUploadedTimestamp = null;

    let lastUploadAttemptAt = 0;

    let latestDeviceError = "";

    let latestUploadError = "";

    // ======================================
    // CURRENT GPS SESSION VALIDATION
    // ======================================

    function isCurrentSession() {

      return (

        active &&

        mounted.current &&

        gpsSessionCounterRef.current ===
          sessionVersion

      );
    }

    // ======================================
    // STOP CURRENT TRACKING SESSION
    //
    // Abort pending uploads on unmount/logout.
    //
    // When changing vehicles, the caller may
    // instead wait for the current request to
    // finish before clearing vehicle selection.
    // ======================================

    function stopTracking(
      abortUpload = true
    ) {

      active = false;

      if (watchId !== null) {

        navigator.geolocation.clearWatch(
          watchId
        );

        watchId = null;
      }

      if (uploadInterval !== null) {

        window.clearInterval(
          uploadInterval
        );

        uploadInterval = null;
      }

      if (abortUpload) {

        uploadController?.abort();
      }

      if (
        gpsStopRef.current === stopTracking
      ) {

        gpsStopRef.current = null;
      }

      return uploadPromise ||
        Promise.resolve(false);
    }

    gpsStopRef.current =
      stopTracking;

    // ======================================
    // NEW UPDATE GPS CONNECTION MESSAGE
    //
    // Distinguishes local device GPS problems
    // from backend upload problems.
    // ======================================

    function updateGpsStatus() {

      if (!isCurrentSession()) {
        return;
      }

      if (latestDeviceError) {

        setGpsStatus(
          latestDeviceError
        );

        return;
      }

      if (

        latestLocation &&

        !hasRecentGpsLocation(
          latestLocation
        )

      ) {

        setGpsStatus(
          "GPS location delayed. Waiting for a new reading..."
        );

        return;
      }

      if (latestUploadError) {

        setGpsStatus(
          latestUploadError
        );

        return;
      }

      if (
        lastUploadedTimestamp !== null
      ) {

        setGpsStatus(
          "GPS connected"
        );

      } else if (latestLocation) {

        setGpsStatus(
          "GPS located. Synchronizing vehicle..."
        );

      } else {

        setGpsStatus(
          "Waiting for GPS"
        );
      }
    }

    // ======================================
    // NEW SEND LATEST VEHICLE LOCATION
    //
    // POST /api/delivery/vehicles/location
    //
    // Existing backend payload preserved:
    //
    // {
    //   latitude,
    //   longitude
    // }
    //
    // Additional accuracy, speed and heading
    // information remains in local React state.
    //
    // Only one upload can be in flight.
    // ======================================

    function uploadLatestLocation() {

      if (

        !isCurrentSession() ||

        uploadPromise ||

        !latestLocation ||

        !hasRecentGpsLocation(
          latestLocation
        )

      ) {

        return;
      }

      // Stop tracking if the session was removed.

      if (!getToken()) {

        stopTracking(true);

        gpsRef.current = null;

        setCurrentVehicleLocation(null);

        setVehicleTrackingActive(false);

        setGpsStatus(
          "Login session expired."
        );

        return;
      }

      const timestamp =
        Date.parse(
          latestLocation.timestamp
        );

      if (!Number.isFinite(timestamp)) {
        return;
      }

      // Do not upload the same successful
      // GPS measurement repeatedly.

      if (

        lastUploadedTimestamp !== null &&

        timestamp <= lastUploadedTimestamp

      ) {

        return;
      }

      const now =
        Date.now();

      // Limit backend request frequency.

      if (

        lastUploadAttemptAt > 0 &&

        now - lastUploadAttemptAt <
          GPS_UPLOAD_INTERVAL

      ) {

        return;
      }

      lastUploadAttemptAt = now;

      const locationToUpload =
        latestLocation;

      const controller =
        new AbortController();

      uploadController =
        controller;

      let timedOut = false;

      const timeoutId =
        window.setTimeout(() => {

          timedOut = true;

          controller.abort();

        }, GPS_UPLOAD_TIMEOUT_MS);

      const pendingRequest =
        (async () => {

          try {

            const result =
              await request(

                `${VEHICLE_API}/location`,

                "POST",

                {

                  latitude:
                    locationToUpload.latitude,

                  longitude:
                    locationToUpload.longitude,

                },

                controller.signal

              );

            if (!isCurrentSession()) {

              return false;
            }

            // Compare the backend vehicle ID
            // when the API supplies one.

            if (

              result?.vehicleId != null &&

              String(result.vehicleId) !==
                String(selectedVehicleId)

            ) {

              stopTracking(true);

              gpsRef.current = null;

              setCurrentVehicleLocation(null);

              setVehicleTrackingActive(false);

              setGpsStatus(
                "Vehicle selection changed. Please select the vehicle again."
              );

              return false;
            }

            lastUploadedTimestamp =
              timestamp;

            latestUploadError = "";

            setLastSuccessfulGpsUpload(
              new Date()
            );

            updateGpsStatus();

            return true;

          } catch (err) {

            if (!isCurrentSession()) {

              return false;
            }

            // Authentication or authorization lost.

            if (

              err.status === 401 ||

              err.status === 403

            ) {

              stopTracking(true);

              gpsRef.current = null;

              setCurrentVehicleLocation(null);

              setVehicleTrackingActive(false);

              setGpsStatus(
                err.message ||
                "GPS tracking authorization expired."
              );

              return false;
            }

            if (timedOut) {

              latestUploadError =
                "Local GPS available. Server update timed out.";

            } else if (
              err.name !== "AbortError"
            ) {

              latestUploadError =

                "GPS update failed: " +

                (
                  err.message ||
                  "Unable to synchronize vehicle."
                );

            }

            updateGpsStatus();

            return false;

          } finally {

            window.clearTimeout(
              timeoutId
            );

            if (
              uploadController === controller
            ) {

              uploadController = null;
            }
          }

        })();

      uploadPromise =
        pendingRequest;

      void pendingRequest.finally(() => {

        if (
          uploadPromise === pendingRequest
        ) {

          uploadPromise = null;
        }
      });
    }

    // ======================================
    // NEW DEVICE GPS SUCCESS CALLBACK
    //
    // Local map updates immediately using actual
    // device GPS information, even when the
    // internet connection is temporarily lost.
    // ======================================

    function handleGpsPosition(position) {

      if (!isCurrentSession()) {
        return;
      }

      if (!getToken()) {

        stopTracking(true);

        gpsRef.current = null;

        setCurrentVehicleLocation(null);

        setVehicleTrackingActive(false);

        setGpsStatus(
          "Login session expired."
        );

        return;
      }

      const location =
        normalizeDeviceGpsPosition(

          position,

          selectedVehicleId,

          selectedVehicleNumber

        );

      if (!location) {

        latestDeviceError =
          "Waiting for a valid current GPS location.";

        updateGpsStatus();

        return;
      }

      const timestamp =
        Date.parse(
          location.timestamp
        );

      // Reject duplicate or older GPS callbacks.

      if (

        latestTimestamp !== null &&

        timestamp <= latestTimestamp

      ) {

        return;
      }

      latestTimestamp =
        timestamp;

      latestLocation =
        location;

      latestDeviceError = "";

      // ====================================
      // UPDATE ACTUAL VEHICLE LOCATION
      //
      // gpsRef:
      // Used by Google Maps navigation.
      //
      // React state:
      // Used by the live vehicle map.
      // ====================================

      gpsRef.current =
        location;

      setCurrentVehicleLocation(
        location
      );

      updateGpsStatus();

      // Send the first location immediately.
      // Later requests respect upload throttling.

      uploadLatestLocation();
    }

    // ======================================
    // NEW DEVICE GPS ERROR CALLBACK
    // ======================================

    function handleGpsError(err) {

      if (!isCurrentSession()) {
        return;
      }

      // Browser location permission denied.

      if (err.code === 1) {

        stopTracking(true);

        gpsRef.current = null;

        setVehicleTrackingActive(false);

        setCurrentVehicleLocation(null);

        setGpsStatus(
          "GPS permission denied. Allow browser location access to enable tracking."
        );

        return;
      }

      // Temporary GPS errors retain the
      // last received location.

      latestDeviceError =

        "Location unavailable: " +

        (
          err.message ||
          "Waiting for a new GPS reading."
        );

      updateGpsStatus();
    }

    // ======================================
    // START ONE CONTINUOUS GPS WATCHER
    //
    // The browser controls the GPS callback
    // frequency based on device capability.
    //
    // No artificial coordinates or simulated
    // vehicle movement are generated.
    // ======================================

    try {

      watchId =
        navigator.geolocation.watchPosition(

          handleGpsPosition,

          handleGpsError,

          GPS_OPTIONS

        );

      setVehicleTrackingActive(true);

      // ====================================
      // EXISTING BACKEND GPS UPDATE PROCESS
      // REPLACED WITH A CONTROLLED UPLOADER
      //
      // The interval reads the latest actual
      // GPS measurement from the one watcher.
      //
      // It does not call getCurrentPosition().
      // ====================================

      uploadInterval =
        window.setInterval(() => {

          if (!isCurrentSession()) {
            return;
          }

          updateGpsStatus();

          uploadLatestLocation();

        }, GPS_UPLOAD_INTERVAL);

    } catch (err) {

      stopTracking(true);

      setVehicleTrackingActive(false);

      setGpsStatus(

        err.message ||

        "Unable to start vehicle GPS tracking."

      );
    }

    // ======================================
    // CLEANUP CURRENT GPS TRACKING SESSION
    // ======================================

    return () => {

      stopTracking(true);

      if (

        gpsSessionCounterRef.current ===
        sessionVersion

      ) {

        gpsSessionCounterRef.current += 1;

        gpsRef.current = null;
      }
    };

  }, [

    selectedVehicleId,

    selectedVehicleNumber,

    trackingRestartKey,

  ]);

  // ========================================
  // UPDATED OPEN GOOGLE MAPS ROUTE
  //
  // Existing address fallback preserved.
  //
  // Uses the latest recent GPS location of
  // the currently selected delivery vehicle.
  //
  // If current vehicle GPS is unavailable,
  // Google Maps can use its own device
  // location functionality.
  // ========================================

  function openRoute(order) {

    const {
      latitude,
      longitude,
    } = getShopGps(order);

    const address =
      getDeliveryAddress(order);

    const currentLocation =
      gpsRef.current;

    const validOrigin =

      currentLocation &&

      String(currentLocation.vehicleId) ===
        String(selectedVehicleId) &&

      hasRecentGpsLocation(
        currentLocation
      );

    const originLatitude =

      validOrigin

        ? currentLocation.latitude

        : null;

    const originLongitude =

      validOrigin

        ? currentLocation.longitude

        : null;

    let mapsUrl;

    try {

      if (

        hasValidGps(
          latitude,
          longitude
        )

      ) {

        // Use the updated shared Google Maps
        // route utility for GPS destinations.

        const url =
          new URL(

            buildDeliveryRouteUrl(

              latitude,

              longitude,

              originLatitude,

              originLongitude

            )

          );

        // Preserve existing navigation parameter.

        url.searchParams.set(

          "dir_action",

          "navigate"

        );

        mapsUrl =
          url.toString();

      } else if (address) {

        // Existing address-based navigation
        // fallback remains supported.

        const params =
          new URLSearchParams({

            api: "1",

            destination: address,

            travelmode: "driving",

            dir_action: "navigate",

          });

        if (validOrigin) {

          params.set(

            "origin",

            `${originLatitude},${originLongitude}`

          );
        }

        mapsUrl =

          "https://www.google.com/maps/dir/?" +

          params.toString();

      } else {

        setError(

          `Order #${getOrderId(order)} has no saved ` +

          "delivery address or GPS coordinates."

        );

        return;
      }

    } catch (err) {

      setError(

        err.message ||

        "Unable to open Google Maps directions."

      );

      return;
    }

    setError("");

    // Preserve existing new-tab navigation and
    // same-tab fallback when a popup is blocked.

    const opened =
      window.open(

        mapsUrl,

        "_blank"

      );

    if (opened) {

      opened.opener = null;

    } else {

      window.location.assign(
        mapsUrl
      );
    }
  }

  // ========================================
  // EXISTING CLAIM / UPDATE ORDER STATUS
  //
  // No changes to backend action names.
  // ========================================

  async function updateOrder(
    orderId,
    action
  ) {

    if (actionBusy.current) {

      return;
    }

    actionBusy.current = true;

    setBusyId(orderId);

    setError("");

    try {

      await request(

        `${CLAIM_API}/orders/${orderId}/${action}`,

        "POST"

      );

      await loadOrders(true);

    } catch (err) {

      setError(err.message);

      await loadOrders(

        false,

        false

      );

    } finally {

      actionBusy.current = false;

      setBusyId(null);
    }
  }

  // ========================================
  // UPDATED CHANGE VEHICLE
  //
  // Stop old vehicle GPS monitoring before
  // removing the selected vehicle.
  //
  // Wait for any current GPS upload to settle
  // before sending the selection DELETE.
  //
  // If selection removal fails, restart GPS
  // for the previously selected vehicle.
  // ========================================

  async function changeVehicle() {

    if (actionBusy.current) {

      return;
    }

    actionBusy.current = true;

    setChangingVehicle(true);

    setError("");

    setVehicleTrackingActive(false);

    setGpsStatus(
      "Stopping vehicle GPS tracking..."
    );

    try {

      // Stop new GPS readings and wait for
      // the current backend request to settle.

      const stopCurrentGps =
        gpsStopRef.current;

      if (stopCurrentGps) {

        await stopCurrentGps(false);
      }

      if (!mounted.current) {

        return;
      }

      gpsRef.current = null;

      setCurrentVehicleLocation(null);

      setLastSuccessfulGpsUpload(null);

      // Existing selection removal endpoint.

      await request(

        `${VEHICLE_API}/selection`,

        "DELETE"

      );

      if (!mounted.current) {

        return;
      }

      sessionStorage.removeItem(
        VEHICLE_KEY
      );

      setVehicle(null);

      navigate(

        "/delivery/select-vehicle",

        {
          replace: true,
        }

      );

    } catch (err) {

      if (mounted.current) {

        setError(err.message);

        if (

          err.status !== 401 &&

          err.status !== 403

        ) {

          // Resume tracking if vehicle
          // selection removal was unsuccessful.

          setTrackingRestartKey(

            (previous) => previous + 1

          );

        } else {

          setGpsStatus(
            "GPS tracking stopped. Authorization expired."
          );
        }
      }

    } finally {

      actionBusy.current = false;

      if (mounted.current) {

        setChangingVehicle(false);
      }
    }
  }

  // ========================================
  // UPDATED LOGOUT
  //
  // Stop the continuous GPS watcher before
  // removing authentication information.
  //
  // Existing logout functionality preserved.
  // ========================================

  function logout() {

    gpsStopRef.current?.(true);

    gpsSessionCounterRef.current += 1;

    gpsRef.current = null;

    orderRequestRef.current?.abort();

    orderRequestRef.current = null;

    setVehicleTrackingActive(false);

    setCurrentVehicleLocation(null);

    setLastSuccessfulGpsUpload(null);

    sessionStorage.removeItem(
      AUTH_KEY
    );

    sessionStorage.removeItem(
      VEHICLE_KEY
    );

    sessionStorage.removeItem(
      "seventeen_delivery_shift"
    );

    navigate(

      "/login",

      {
        replace: true,
      }

    );
  }

  // ========================================
  // NEW RETRY GPS TRACKING
  //
  // Useful if location permission was
  // previously denied or tracking stopped.
  //
  // Starts a new session only after stopping
  // the previous watcher.
  // ========================================

  function retryGpsTracking() {

    if (

      !selectedVehicleId ||

      changingVehicle ||

      actionBusy.current

    ) {

      return;
    }

    gpsStopRef.current?.(true);

    gpsRef.current = null;

    setCurrentVehicleLocation(null);

    setVehicleTrackingActive(false);

    setTrackingRestartKey(

      (previous) => previous + 1

    );
  }

  // ========================================
  // EXISTING ORDER STATISTICS
  // ========================================

  const countStatus = (target) =>

    orders.filter(

      (order) =>

        normalizeStatus(
          order.status
        ) === target

    ).length;

  const stats = [

    {

      title: "Waiting",

      count: countStatus("WAITING"),

      icon: Clock3,

    },

    {

      title: "Processing",

      count: countStatus("PROCESSING"),

      icon: Package,

    },

    {

      title: "On the Way",

      count: countStatus("ON_THE_WAY"),

      icon: Truck,

    },

    {

      title: "Delivered",

      count: countStatus("DELIVERED"),

      icon: CheckCircle2,

    },

  ];

  const visibleOrders =

    orders.filter(

      (order) =>

        filter === "ALL" ||

        normalizeStatus(
          order.status
        ) === filter

    );

  // ========================================
  // MAIN DASHBOARD RENDER
  // ========================================

  return (

    <div className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* ======================================
          EXISTING BRAND HEADER
      ====================================== */}

      <header className="relative isolate overflow-hidden border-b border-[#DCE6FF] bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] text-white shadow-sm">

        <div

          aria-hidden="true"

          className="pointer-events-none absolute inset-0 overflow-hidden"

        >

          <div className="absolute -left-20 -top-32 h-64 w-64 rounded-full bg-[#8195FF]/20 blur-3xl" />

          <div className="absolute -right-20 -bottom-36 h-72 w-72 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

        </div>

        <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-6 lg:px-10">

          {/* COMPANY BRANDING */}

          <div className="flex items-center gap-4">

            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-sm backdrop-blur-sm">

              <IceCreamCone

                size={30}

                strokeWidth={1.7}

              />

            </div>

            <div>

              <h1 className="text-xl font-extrabold tracking-wide text-white sm:text-2xl">

                SEVENTEEN

              </h1>

              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#DCE6FF]">

                Ice Cream

              </p>

              <p className="mt-1 text-xs text-white/75">

                Delivery Vehicle Dashboard

              </p>

            </div>

          </div>

          {/* EXISTING USER AND HEADER ACTIONS */}

          <div className="flex flex-wrap items-center gap-3">

            {/* CURRENT USER */}

            <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5">

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15">

                <UserRound size={18} />

              </div>

              <div>

                <p className="text-sm font-bold text-white">

                  {currentUser()}

                </p>

                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[#DCE6FF]">

                  Delivery Person

                </p>

              </div>

            </div>

            {/* EXISTING CHANGE VEHICLE BUTTON */}

            <button

              type="button"

              onClick={changeVehicle}

              disabled={
                changingVehicle ||
                busyId !== null
              }

              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50"

            >

              <ArrowLeft size={17} />

              {changingVehicle

                ? "Changing Vehicle..."

                : "Change Vehicle"}

            </button>

            {/* EXISTING LOGOUT BUTTON */}

            <button

              type="button"

              onClick={logout}

              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-red-600 shadow-sm transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"

            >

              <LogOut size={17} />

              Logout

            </button>

          </div>

        </div>

      </header>

      {/* ======================================
          EXISTING MAIN BACKGROUND
      ====================================== */}

      <div className="relative isolate overflow-hidden">

        <div

          aria-hidden="true"

          className="pointer-events-none absolute inset-0 overflow-hidden"

        >

          <div className="absolute -left-32 top-10 h-96 w-96 rounded-full bg-[#DCE6FF]/55 blur-3xl" />

          <div className="absolute -right-32 top-24 h-96 w-96 rounded-full bg-[#EAF0FF]/80 blur-3xl" />

        </div>

        <main className="relative mx-auto max-w-7xl space-y-7 px-5 py-7 sm:px-6 lg:px-10 lg:py-9">

          {/* ====================================
              EXISTING DASHBOARD INTRODUCTION
          ==================================== */}

          <div className="flex flex-wrap items-center justify-between gap-5">

            <div>

              <SectionLabel icon={Truck}>

                Delivery Management

              </SectionLabel>

              <h2 className="mt-4 font-serif text-3xl leading-tight text-[#17265B] sm:text-4xl lg:text-5xl">

                Delivery Dashboard

              </h2>

              <p className="mt-3 max-w-2xl text-sm leading-7 text-gray-600">

                Manage your assigned wholesale deliveries,
                view shop locations and keep your vehicle
                connected throughout your delivery journey.

              </p>

            </div>

            <div

              aria-hidden="true"

              className="hidden h-20 w-20 items-center justify-center rounded-[26px] border border-white bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF] shadow-sm md:flex"

            >

              <Truck

                size={39}

                strokeWidth={1.5}

              />

            </div>

          </div>

          {/* ====================================
              UPDATED VEHICLE DETAILS CARD

              Existing appearance preserved.

              New:
              - Live GPS state.
              - Current device-reported speed.
              - GPS accuracy.
              - Latest received location.
              - Latest successful backend upload.
              - Retry GPS tracking.
          ==================================== */}

          <section className="relative isolate overflow-hidden rounded-[30px] bg-gradient-to-br from-[#17265B] via-[#233BC8] to-[#3654FF] p-6 text-white shadow-[0_15px_45px_rgba(23,38,91,0.15)] sm:p-8">

            <div

              aria-hidden="true"

              className="pointer-events-none absolute inset-0 overflow-hidden"

            >

              <div className="absolute -left-20 -bottom-32 h-72 w-72 rounded-full bg-[#8195FF]/20 blur-3xl" />

              <div className="absolute -right-20 -top-28 h-80 w-80 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

              <Truck

                size={180}

                strokeWidth={1}

                className="absolute -bottom-12 right-[5%] hidden -rotate-12 text-white/10 lg:block"

              />

              <Sparkles

                size={30}

                className="absolute right-[12%] top-8 hidden text-[#DCE6FF]/50 sm:block"

              />

            </div>

            <div className="relative flex flex-wrap items-center justify-between gap-7">

              <div className="flex flex-wrap items-start gap-5">

                {/* VEHICLE ICON */}

                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[22px] border border-white/20 bg-white/10 backdrop-blur-sm sm:h-20 sm:w-20">

                  <Truck

                    size={36}

                    strokeWidth={1.6}

                  />

                </div>

                {/* VEHICLE INFORMATION */}

                <div>

                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DCE6FF] sm:text-xs">

                    Selected Delivery Vehicle

                  </p>

                  <h2 className="mt-2 font-serif text-4xl text-white sm:text-5xl">

                    {selectedVehicleNumber ||
                      "Loading..."}

                  </h2>

                  {/* UPDATED GPS STATUS */}

                  <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs text-white sm:text-sm">

                    <Navigation

                      size={16}

                      className="shrink-0 text-[#DCE6FF]"

                    />

                    <span

                      className={

                        "h-2 w-2 shrink-0 rounded-full " +

                        (

                          gpsStatus === "GPS connected"

                            ? "bg-green-400"

                            : "bg-amber-300"
                        )
                      }

                    />

                    <span className="break-words">

                      {gpsStatus}

                    </span>

                  </div>

                  {/* NEW GPS TRACKING RETRY */}

                  {!vehicleTrackingActive &&
                    selectedVehicleId &&
                    !changingVehicle && (

                      <div className="mt-3">

                        <button

                          type="button"

                          onClick={retryGpsTracking}

                          className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"

                        >

                          <RefreshCw size={15} />

                          Retry GPS Tracking

                        </button>

                      </div>

                    )}

                </div>

              </div>

              {/* EXISTING VEHICLE INFORMATION */}

              <div className="max-w-md space-y-3 rounded-2xl border border-white/20 bg-white/10 p-5 text-sm text-white/85 backdrop-blur-sm">

                <p className="flex items-start gap-3">

                  <Package

                    size={18}

                    className="mt-0.5 shrink-0 text-[#DCE6FF]"

                  />

                  <span>

                    New unclaimed orders are shared
                    between delivery vehicles.

                  </span>

                </p>

                <div className="border-t border-white/15" />

                <p className="flex items-center gap-3">

                  <RefreshCw

                    size={17}

                    className="shrink-0 text-[#DCE6FF]"

                  />

                  Orders refresh every 5 seconds.

                </p>

                <div className="border-t border-white/15" />

                <p className="flex items-start gap-3">

                  <Navigation

                    size={17}

                    className="mt-0.5 shrink-0 text-[#DCE6FF]"

                  />

                  <span>

                    {vehicleTrackingActive

                      ? "Vehicle GPS tracking is active."

                      : "Vehicle GPS tracking is not active."}

                  </span>

                </p>

              </div>

            </div>

            {/* ====================================
                NEW CURRENT VEHICLE GPS DETAILS
            ==================================== */}

            {currentVehicleLocation && (

              <div className="relative mt-7 grid gap-3 border-t border-white/15 pt-6 sm:grid-cols-2 xl:grid-cols-4">

                {/* CURRENT GPS SPEED */}

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">

                  <p className="text-xs font-semibold text-[#DCE6FF]">

                    GPS Speed

                  </p>

                  <p className="mt-2 text-lg font-extrabold text-white">

                    {formatGpsSpeed(
                      currentVehicleLocation.speedKmh
                    )}

                  </p>

                </div>

                {/* GPS ACCURACY */}

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">

                  <p className="text-xs font-semibold text-[#DCE6FF]">

                    GPS Accuracy

                  </p>

                  <p className="mt-2 text-lg font-extrabold text-white">

                    {formatGpsAccuracy(
                      currentVehicleLocation.accuracy
                    )}

                  </p>

                </div>

                {/* LATEST DEVICE GPS READING */}

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">

                  <p className="text-xs font-semibold text-[#DCE6FF]">

                    Last GPS Reading

                  </p>

                  <p className="mt-2 text-sm font-bold text-white">

                    {formatDate(
                      currentVehicleLocation.timestamp
                    )}

                  </p>

                </div>

                {/* LATEST SUCCESSFUL BACKEND UPLOAD */}

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">

                  <p className="text-xs font-semibold text-[#DCE6FF]">

                    Last Server Synchronization

                  </p>

                  <p className="mt-2 text-sm font-bold text-white">

                    {lastSuccessfulGpsUpload

                      ? formatDate(
                          lastSuccessfulGpsUpload
                        )

                      : "Waiting for synchronization"}

                  </p>

                </div>

              </div>

            )}

          </section>

          {/* ====================================
              EXISTING ORDER STATISTICS
          ==================================== */}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">

            {stats.map((stat) => (

              <StatCard

                key={stat.title}

                title={stat.title}

                count={stat.count}

                icon={stat.icon}

              />

            ))}

          </div>

          {/* ====================================
              EXISTING GLOBAL ERROR
          ==================================== */}

          {error && (

            <div

              role="alert"

              className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"

            >

              <AlertCircle

                size={21}

                className="shrink-0"

              />

              <div>

                <p className="font-bold">

                  Unable to complete request

                </p>

                <p className="mt-1 text-sm leading-6">

                  {error}

                </p>

              </div>

            </div>

          )}

          {/* ====================================
              EXISTING DELIVERY DASHBOARD TABS
          ==================================== */}

          <section className="rounded-[26px] border border-[#E5EAF5] bg-white p-5 shadow-[0_8px_28px_rgba(23,38,91,0.05)] sm:p-6">

            <div className="mb-4">

              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

                Delivery Workspace

              </p>

              <h3 className="mt-2 font-serif text-2xl text-[#17265B]">

                Manage Your Deliveries

              </h3>

            </div>

            <div className="flex flex-wrap gap-3">

              {/* EXISTING WHOLESALE ORDERS TAB */}

              <button

                type="button"

                onClick={() =>
                  setDeliveryPage("ORDERS")
                }

                aria-pressed={
                  deliveryPage === "ORDERS"
                }

                className={

                  deliveryPage === "ORDERS"

                    ? primaryButtonClass

                    : secondaryButtonClass

                }

              >

                <Truck size={18} />

                Wholesale Delivery Orders

              </button>

              {/* EXISTING MANUAL SHOP VISITS TAB */}

              <button

                type="button"

                onClick={() =>
                  setDeliveryPage("SHOP_VISITS")
                }

                aria-pressed={
                  deliveryPage === "SHOP_VISITS"
                }

                className={

                  deliveryPage === "SHOP_VISITS"

                    ? primaryButtonClass

                    : secondaryButtonClass

                }

              >

                <Store size={18} />

                Manual Shop Visits & Map

              </button>

            </div>

            <p className="mt-4 border-t border-[#E5EAF5] pt-4 text-xs leading-6 text-gray-500 sm:text-sm">

              {deliveryPage === "ORDERS"

                ? (

                    "Manage wholesale customer orders, " +

                    "delivery assignments and delivery status."

                  )

                : (

                    "Register shops visited outside " +

                    "wholesale orders, view saved shop pins " +

                    "and monitor your current vehicle's " +

                    "GPS location and movement."

                  )}

            </p>

          </section>

          {/* ====================================
              EXISTING WHOLESALE DELIVERY ORDERS
          ==================================== */}

          {deliveryPage === "ORDERS" && (

            <div className="space-y-6">

              {/* EXISTING LOCATION API WARNING */}

              {locationError && (

                <div

                  role="alert"

                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-800"

                >

                  <AlertCircle

                    size={21}

                    className="shrink-0"

                  />

                  <div>

                    <p className="font-bold">

                      Shop locations could not be fully loaded

                    </p>

                    <p className="mt-1 text-sm leading-6">

                      {locationError}

                    </p>

                    <p className="mt-2 text-xs leading-6">

                      Delivery orders remain visible,
                      but addresses and Google Maps routes
                      may be unavailable.

                    </p>

                  </div>

                </div>

              )}

              {/* EXISTING ORDERS HEADER */}

              <div className="flex flex-wrap items-center justify-between gap-4">

                <div className="flex items-start gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

                    <Package size={27} />

                  </div>

                  <div>

                    <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

                      Wholesale Deliveries

                    </p>

                    <h2 className="mt-1 font-serif text-3xl text-[#17265B]">

                      Wholesale Delivery Orders

                    </h2>

                    <p className="mt-2 text-sm text-gray-500">

                      Available orders and deliveries
                      assigned to your vehicle

                    </p>

                  </div>

                </div>

                {/* EXISTING REFRESH ORDERS */}

                <button

                  type="button"

                  onClick={() =>
                    loadOrders(true)
                  }

                  disabled={refreshing}

                  className={secondaryButtonClass}

                >

                  <RefreshCw

                    size={17}

                    className={

                      refreshing

                        ? "motion-safe:animate-spin"

                        : ""

                    }

                  />

                  Refresh Orders

                </button>

              </div>

              {/* EXISTING STATUS FILTERS */}

              <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E5EAF5] bg-white p-3 shadow-sm">

                {[

                  "ALL",

                  "WAITING",

                  "PROCESSING",

                  "ON_THE_WAY",

                  "DELIVERED",

                ].map((status) => (

                  <button

                    key={status}

                    type="button"

                    onClick={() =>
                      setFilter(status)
                    }

                    className={

                      "rounded-full border px-4 py-2.5 " +

                      "text-xs font-bold transition sm:text-sm " +

                      (

                        filter === status

                          ? (

                              "border-transparent " +

                              "bg-gradient-to-r " +

                              "from-[#3654FF] to-[#233BC8] " +

                              "text-white shadow-sm"

                            )

                          : (

                              "border-[#E5EAF5] bg-[#F8FAFF] " +

                              "text-[#17265B] hover:border-[#B8C6FF] " +

                              "hover:bg-[#EDF1FF]"

                            )
                      )
                    }

                  >

                    {status.replaceAll(
                      "_",
                      " "
                    )}

                  </button>

                ))}

              </div>

              {/* ==================================
                  EXISTING ORDER LIST
              ================================== */}

              {loading ? (

                <div className="rounded-[28px] border border-[#E5EAF5] bg-white px-6 py-14 text-center shadow-sm">

                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#EAF0FF]">

                    <RefreshCw

                      size={29}

                      className="motion-safe:animate-spin text-[#3654FF]"

                    />

                  </div>

                  <h3 className="mt-5 font-serif text-2xl text-[#17265B]">

                    Loading Delivery Orders

                  </h3>

                  <p className="mt-2 text-sm text-gray-500">

                    Retrieving wholesale delivery orders...

                  </p>

                </div>

              ) : visibleOrders.length === 0 ? (

                <div className="rounded-[28px] border border-dashed border-[#DCE6FF] bg-white px-6 py-14 text-center shadow-sm">

                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF]">

                    <Package

                      size={38}

                      strokeWidth={1.5}

                      className="text-[#3654FF]"

                    />

                  </div>

                  <h3 className="mt-6 font-serif text-3xl text-[#17265B]">

                    No Orders Found

                  </h3>

                  <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-gray-500">

                    No wholesale delivery orders
                    match this filter.

                  </p>

                </div>

              ) : (

                <div className="grid gap-6">

                  {visibleOrders.map((order) => {

                    const status =
                      normalizeStatus(
                        order.status
                      );

                    const orderId =
                      getOrderId(order);

                    const shopGps =
                      getShopGps(order);

                    const routeAvailable =
                      hasDestination(order);

                    return (

                      <article

                        key={orderId}

                        className="overflow-hidden rounded-[28px] border border-[#E5EAF5] bg-white shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition hover:shadow-md"

                      >

                        {/* EXISTING BRAND COLOUR STRIP */}

                        <div

                          aria-hidden="true"

                          className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"

                        />

                        {/* EXISTING ORDER HEADER */}

                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5EAF5] bg-gradient-to-r from-[#EAF0FF] via-[#F5F7FF] to-white p-5 sm:p-6">

                          <div className="flex items-center gap-4">

                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#DCE6FF] bg-white text-[#3654FF] shadow-sm">

                              <Package size={24} />

                            </div>

                            <div>

                              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#3654FF]">

                                Wholesale Order

                              </p>

                              <h3 className="mt-1 font-serif text-2xl text-[#17265B]">

                                Order #{orderId}

                              </h3>

                              <p className="mt-1 text-sm text-gray-500">

                                {order.shopName ||
                                  "Wholesale Shop"}

                              </p>

                            </div>

                          </div>

                          <StatusBadge

                            status={order.status}

                          />

                        </div>

                        <div className="space-y-6 p-5 sm:p-6">

                          {/* EXISTING SHOP AND ASSIGNMENT */}

                          <div className="grid gap-5 md:grid-cols-2">

                            {/* WHOLESALE SHOP DETAILS */}

                            <div className="rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-5">

                              <div className="flex items-center gap-3">

                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                                  <Store size={20} />

                                </div>

                                <h4 className="font-bold text-[#17265B]">

                                  Wholesale Shop Details

                                </h4>

                              </div>

                              <p className="mt-4 flex items-start gap-3 text-sm leading-6 text-gray-600">

                                <MapPin

                                  size={18}

                                  className="mt-0.5 shrink-0 text-[#3654FF]"

                                />

                                <span>

                                  {order.deliveryAddress ||
                                    "Delivery address not provided"}

                                </span>

                              </p>

                              <p className="mt-3 flex items-center gap-3 text-sm text-gray-600">

                                <Phone

                                  size={17}

                                  className="shrink-0 text-[#3654FF]"

                                />

                                {order.phone ? (

                                  <a

                                    href={`tel:${order.phone}`}

                                    className="font-semibold text-[#3654FF] hover:underline"

                                  >

                                    {order.phone}

                                  </a>

                                ) : (

                                  "Phone not provided"

                                )}

                              </p>

                              {/* EXISTING SHOP GPS */}

                              {hasValidGps(

                                shopGps.latitude,

                                shopGps.longitude

                              ) && (

                                <div className="mt-4 rounded-xl border border-[#DCE6FF] bg-white p-3">

                                  <p className="text-xs font-bold text-[#17265B]">

                                    Shop GPS

                                  </p>

                                  <p className="mt-1 break-all text-xs leading-6 text-gray-500">

                                    {Number(
                                      shopGps.latitude
                                    ).toFixed(6)},

                                    {" "}

                                    {Number(
                                      shopGps.longitude
                                    ).toFixed(6)}

                                  </p>

                                </div>

                              )}

                              {/* EXISTING DESTINATION WARNING */}

                              {!routeAvailable && (

                                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium leading-6 text-amber-700">

                                  This order has no saved
                                  delivery destination.
                                  Confirm the shop location
                                  before travelling.

                                </p>

                              )}

                            </div>

                            {/* EXISTING DELIVERY ASSIGNMENT */}

                            <div className="rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-5">

                              <div className="flex items-center gap-3">

                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                                  <Truck size={20} />

                                </div>

                                <h4 className="font-bold text-[#17265B]">

                                  Delivery Assignment

                                </h4>

                              </div>

                              <div className="mt-4 space-y-3">

                                <p className="text-sm leading-6 text-gray-600">

                                  <strong className="text-[#17265B]">

                                    Vehicle:

                                  </strong>{" "}

                                  {order.vehicleNumber ||
                                    "Not claimed yet"}

                                </p>

                                <p className="text-sm leading-6 text-gray-600">

                                  <strong className="text-[#17265B]">

                                    Claimed By User ID:

                                  </strong>{" "}

                                  {order.claimedByUserId ??
                                    "—"}

                                </p>

                                {order.claimedAt && (

                                  <p className="text-sm leading-6 text-gray-600">

                                    <strong className="text-[#17265B]">

                                      Claimed At:

                                    </strong>{" "}

                                    {formatDate(
                                      order.claimedAt
                                    )}

                                  </p>

                                )}

                                {order.startedAt && (

                                  <p className="text-sm leading-6 text-gray-600">

                                    <strong className="text-[#17265B]">

                                      Started At:

                                    </strong>{" "}

                                    {formatDate(
                                      order.startedAt
                                    )}

                                  </p>

                                )}

                                {order.deliveredAt && (

                                  <p className="text-sm leading-6 text-gray-600">

                                    <strong className="text-[#17265B]">

                                      Delivered At:

                                    </strong>{" "}

                                    {formatDate(
                                      order.deliveredAt
                                    )}

                                  </p>

                                )}

                              </div>

                            </div>

                          </div>

                          {/* ==================================
                              EXISTING ORDER PRODUCTS
                          ================================== */}

                          <div>

                            <div className="mb-4 flex items-center gap-3">

                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                                <IceCreamCone size={20} />

                              </div>

                              <h4 className="font-bold text-[#17265B]">

                                Ordered Ice Cream Products

                              </h4>

                            </div>

                            <div className="overflow-x-auto rounded-2xl border border-[#E5EAF5]">

                              <table className="w-full min-w-[560px] text-sm">

                                <thead className="border-b border-[#E5EAF5] bg-[#F5F7FF] text-xs font-bold uppercase tracking-wider text-[#17265B]">

                                  <tr>

                                    <th
                                      scope="col"
                                      className="p-4 text-left"
                                    >

                                      Product

                                    </th>

                                    <th
                                      scope="col"
                                      className="p-4 text-left"
                                    >

                                      Size

                                    </th>

                                    <th
                                      scope="col"
                                      className="p-4 text-left"
                                    >

                                      Quantity

                                    </th>

                                    <th
                                      scope="col"
                                      className="p-4 text-right"
                                    >

                                      Subtotal

                                    </th>

                                  </tr>

                                </thead>

                                <tbody className="divide-y divide-[#E5EAF5]">

                                  {order.items.length > 0 ? (

                                    order.items.map(
                                      (item, index) => (

                                        <tr

                                          key={
                                            item.id ??
                                            index
                                          }

                                          className="transition hover:bg-[#FAFBFF]"

                                        >

                                          {/* EXISTING PRODUCT */}

                                          <td className="p-4 font-medium text-[#17265B]">

                                            {item.productName ||
                                              item.productId ||
                                              "Product"}

                                            {(item.flavour ||
                                              item.selectedFlavour)

                                              ? ` - ${
                                                  item.flavour ||
                                                  item.selectedFlavour
                                                }`

                                              : ""}

                                          </td>

                                          {/* EXISTING PRODUCT SIZE */}

                                          <td className="whitespace-nowrap p-4">

                                            <span className="inline-flex rounded-lg bg-[#EDF1FF] px-2.5 py-1.5 text-xs font-bold text-[#3654FF]">

                                              {getProductSize(item)}

                                            </span>

                                          </td>

                                          {/* EXISTING QUANTITY */}

                                          <td className="p-4 font-semibold text-[#17265B]">

                                            {item.quantity ??
                                              "—"}

                                          </td>

                                          {/* EXISTING SUBTOTAL */}

                                          <td className="whitespace-nowrap p-4 text-right font-semibold text-[#17265B]">

                                            {money(

                                              item.subtotal ??

                                              item.lineTotal

                                            )}

                                          </td>

                                        </tr>

                                      )
                                    )

                                  ) : (

                                    <tr>

                                      <td

                                        colSpan={4}

                                        className="p-6 text-center text-gray-500"

                                      >

                                        Product details
                                        are not available
                                        from the backend.

                                      </td>

                                    </tr>

                                  )}

                                </tbody>

                              </table>

                            </div>

                          </div>

                          {/* ==================================
                              EXISTING PAYMENT DETAILS
                          ================================== */}

                          <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[#DCE6FF] bg-gradient-to-r from-[#EAF0FF] to-[#F5F7FF] p-5 sm:p-6">

                            {/* EXISTING TOTAL */}

                            <div>

                              <p className="text-xs font-semibold text-gray-500">

                                Order Total

                              </p>

                              <p className="mt-2 text-2xl font-extrabold text-[#3654FF] sm:text-3xl">

                                {money(

                                  order.finalTotal ??

                                  order.totalAmount

                                )}

                              </p>

                            </div>

                            {/* EXISTING PAYMENT INFORMATION */}

                            <div className="flex items-center gap-3 rounded-2xl border border-white bg-white/80 p-4">

                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                                <CreditCard size={20} />

                              </div>

                              <div>

                                <p className="text-sm font-bold text-[#17265B]">

                                  {order.paymentMethod ||
                                    "Payment method unavailable"}

                                </p>

                                <p className="mt-1 text-xs text-gray-500">

                                  {order.paymentStatus ||
                                    "Payment status unavailable"}

                                </p>

                              </div>

                            </div>

                          </div>

                          {/* ==================================
                              EXISTING DELIVERY ACTIONS
                          ================================== */}

                          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E5EAF5] pt-5">

                            {/* UPDATED GOOGLE MAPS ROUTE */}

                            <button

                              type="button"

                              onClick={() =>
                                openRoute(order)
                              }

                              title={

                                routeAvailable

                                  ? "Open directions in Google Maps"

                                  : "Shop delivery location is missing"

                              }

                              className={secondaryButtonClass}

                            >

                              <Navigation

                                size={17}

                              />

                              Show Route

                            </button>

                            {/* EXISTING CLAIM ORDER */}

                            {status === "WAITING" && (

                              <button

                                type="button"

                                disabled={
                                  busyId !== null ||
                                  changingVehicle
                                }

                                onClick={() =>

                                  updateOrder(

                                    orderId,

                                    "claim"

                                  )

                                }

                                className={primaryButtonClass}

                              >

                                <Package size={17} />

                                {busyId === orderId

                                  ? "Claiming..."

                                  : "Claim Order"}

                              </button>

                            )}

                            {/* EXISTING PROCESSING */}

                            {status === "PROCESSING" && (

                              <button

                                type="button"

                                disabled={
                                  busyId !== null ||
                                  changingVehicle
                                }

                                onClick={() =>

                                  updateOrder(

                                    orderId,

                                    "on-the-way"

                                  )

                                }

                                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-600 to-amber-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:from-amber-700 hover:to-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50"

                              >

                                <Truck size={17} />

                                {busyId === orderId

                                  ? "Updating..."

                                  : "Mark On the Way"}

                              </button>

                            )}

                            {/* EXISTING ON THE WAY */}

                            {status === "ON_THE_WAY" && (

                              <button

                                type="button"

                                disabled={
                                  busyId !== null ||
                                  changingVehicle
                                }

                                onClick={() =>

                                  updateOrder(

                                    orderId,

                                    "delivered"

                                  )

                                }

                                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-green-600 to-green-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:from-green-700 hover:to-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50"

                              >

                                <CheckCircle2 size={18} />

                                {busyId === orderId

                                  ? "Updating..."

                                  : "Mark Delivered"}

                              </button>

                            )}

                            {/* EXISTING DELIVERED STATUS */}

                            {status === "DELIVERED" && (

                              <span className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-4 py-3 text-sm font-bold text-green-700">

                                <CheckCircle2

                                  size={19}

                                />

                                Delivery Completed

                              </span>

                            )}

                          </div>

                        </div>

                      </article>

                    );
                  })}

                </div>

              )}

            </div>

          )}

          {/* ====================================
              UPDATED MANUAL SHOP VISITS PAGE

              Existing functionality:

              - Shop registration.
              - Shop address and phone.
              - Contact person.
              - Visit notes.
              - Manual GPS selection.
              - Manual map pin placement.
              - Saved shop records.

              New functionality:

              - Current delivery vehicle marker.
              - Animated GPS movement.
              - Actual vehicle movement trail.
              - GPS accuracy circle.
              - Follow Vehicle.
              - Center Vehicle.
              - Show All Saved Shops.
              - Show / Hide Trail.

              The same GPS watcher continues
              running when switching tabs.
          ==================================== */}

          {deliveryPage === "SHOP_VISITS" && (

            <DeliveryShopVisits

              vehicleNumber={

                selectedVehicleNumber

              }

              vehicleLocation={

                currentVehicleLocation

              }

              trackingActive={

                vehicleTrackingActive

              }

              trackingSessionKey={

                trackingSessionKey

              }

            />

          )}

        </main>

      </div>

      {/* ======================================
          EXISTING BRAND FOOTER
      ====================================== */}

      <footer className="mt-6 border-t border-[#E5EAF5] bg-white">

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-6 sm:px-6 lg:px-10">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

              <IceCreamCone

                size={24}

                strokeWidth={1.7}

              />

            </div>

            <div>

              <p className="text-sm font-extrabold text-[#17265B]">

                SEVENTEEN ICE CREAM

              </p>

              <p className="mt-1 text-xs text-gray-500">

                Sathutu Sina Dairies

              </p>

            </div>

          </div>

          <p className="font-serif text-sm italic text-[#3654FF]">

            A little happiness in every scoop.

          </p>

        </div>

      </footer>

    </div>

  );
}