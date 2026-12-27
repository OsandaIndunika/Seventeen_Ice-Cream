// =========================================================
// googleMapsRoute.js
//
// SEVENTEEN ICE CREAM
//
// Delivery vehicle navigation utility.
//
// Supports:
//
// 1. Wholesale customer shop navigation.
// 2. Manually registered shop navigation.
// 3. Current delivery vehicle starting location.
// 4. Driving directions using Google Maps.
// 5. Device location fallback.
//
// Existing function signatures preserved.
//
// No API key required for opening the existing
// Google Maps directions URL.
//
// No additional GPS watcher.
// No backend location update.
// No database modifications.
// =========================================================

// =========================================================
// NEW: VALIDATE INDIVIDUAL COORDINATE
//
// Reject missing or invalid coordinate values.
//
// Prevents JavaScript Number() conversion from
// incorrectly interpreting:
//
// null       -> 0
// ""         -> 0
// "   "      -> 0
// false      -> 0
// true       -> 1
//
// Actual numeric zero remains a valid coordinate.
// =========================================================

function normalizeCoordinate(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  if (
    typeof value === "string" &&
    value.trim() === ""
  ) {
    return null;
  }

  const coordinate =
    Number(value);

  if (!Number.isFinite(coordinate)) {
    return null;
  }

  return coordinate;
}

// =========================================================
// UPDATED: VALIDATE GPS COORDINATES
//
// Existing exported function preserved.
//
// Latitude:
// -90 to 90.
//
// Longitude:
// -180 to 180.
//
// Supports valid numeric strings returned by
// Java DTOs and PostgreSQL API responses.
// =========================================================

export function hasValidGps(
  latitude,
  longitude
) {

  const lat =
    normalizeCoordinate(latitude);

  const lng =
    normalizeCoordinate(longitude);

  if (
    lat === null ||
    lng === null
  ) {
    return false;
  }

  return (
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// =========================================================
// NEW: PREPARE GPS COORDINATE STRING
//
// Returns the format used by Google Maps:
//
// latitude,longitude
//
// Invalid coordinates return null.
// =========================================================

function coordinateString(
  latitude,
  longitude
) {

  if (
    !hasValidGps(
      latitude,
      longitude
    )
  ) {
    return null;
  }

  return (
    `${Number(latitude)},` +
    `${Number(longitude)}`
  );
}

// =========================================================
// NEW: BUILD GOOGLE MAPS DELIVERY ROUTE URL
//
// Destination:
//
// Saved wholesale customer shop.
// Saved manually registered shop.
//
// Origin:
//
// Latest valid delivery vehicle GPS location
// supplied by the calling component.
//
// If origin coordinates are unavailable,
// the origin is omitted.
//
// Google Maps may then use the driver's current
// device location, subject to its permissions.
//
// This function does not open a browser window.
// It can also be used to create navigation links.
// =========================================================

export function buildDeliveryRouteUrl(
  latitude,
  longitude,
  originLatitude = null,
  originLongitude = null
) {

  // ==============================================
  // VALIDATE REQUIRED DESTINATION
  // ==============================================

  const destination =
    coordinateString(
      latitude,
      longitude
    );

  if (!destination) {

    throw new Error(
      "The customer shop GPS location is unavailable."
    );
  }

  // ==============================================
  // EXISTING GOOGLE MAPS DIRECTIONS PARAMETERS
  // ==============================================

  const params =
    new URLSearchParams({

      api: "1",

      destination,

      travelmode: "driving",

    });

  // ==============================================
  // OPTIONAL CURRENT VEHICLE STARTING LOCATION
  //
  // Uses coordinates supplied by the caller.
  //
  // Does not start its own GPS tracking watcher.
  // ==============================================

  const origin =
    coordinateString(
      originLatitude,
      originLongitude
    );

  if (origin) {

    params.set(
      "origin",
      origin
    );
  }

  // ==============================================
  // RETURN NAVIGATION URL
  // ==============================================

  return (
    "https://www.google.com/maps/dir/?" +
    params.toString()
  );
}

// =========================================================
// UPDATED: OPEN DELIVERY ROUTE
//
// Existing function signature preserved:
//
// openDeliveryRoute(
//   latitude,
//   longitude,
//   originLatitude,
//   originLongitude
// );
//
// Existing callers do not require any modifications.
//
// Supports opening directions from the current
// vehicle GPS position to a saved shop.
//
// No modification of:
// - Delivery orders.
// - Delivery status.
// - Vehicle inventory.
// - Shop visit history.
// - Vehicle GPS database records.
// =========================================================

export function openDeliveryRoute(
  latitude,
  longitude,
  originLatitude = null,
  originLongitude = null
) {

  const routeUrl =
    buildDeliveryRouteUrl(
      latitude,
      longitude,
      originLatitude,
      originLongitude
    );

  // ==============================================
  // BROWSER ENVIRONMENT VALIDATION
  // ==============================================

  if (typeof window === "undefined") {

    throw new Error(
      "Google Maps navigation requires a browser."
    );
  }

  // ==============================================
  // OPEN EXISTING GOOGLE MAPS DIRECTIONS
  //
  // Use a separate tab or the associated maps app
  // according to the device/browser configuration.
  //
  // noopener and noreferrer protect the original
  // Seventeen Ice Cream browser page.
  // ==============================================

  window.open(
    routeUrl,
    "_blank",
    "noopener,noreferrer"
  );
}