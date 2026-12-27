// =========================================================
// useAdminVehicleTracking.js
//
// SEVENTEEN ICE CREAM
// Admin Live Vehicle Tracking Hook
//
// Existing functionality preserved:
//
// 1. Automatic GPS location retrieval.
// 2. Manual refresh.
// 3. Previous and current GPS positions.
// 4. Apparent vehicle movement detection.
// 5. Frontend route history.
// 6. Observed travel distance.
// 7. Vehicle selection.
// 8. Follow-vehicle state.
// 9. Live, delayed and offline status.
// 10. Network failure recovery.
// 11. Request cancellation.
// 12. Authentication failure handling.
//
// Updated:
//
// - Stronger GPS timestamp validation.
// - Out-of-order response protection.
// - Duplicate GPS measurement protection.
// - GPS accuracy validation.
// - Unrealistic movement detection.
// - Reliable route segment separation.
// - Retention of last known vehicle positions.
//
// No database modifications.
// No additional GPS watcher.
// No additional backend polling process.
// =========================================================

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  getVehicleLocations,
  hasValidLocation,
  TRACKING_STATUS,
  VEHICLE_TRACKING_REFRESH_INTERVAL,
  LIVE_THRESHOLD_SECONDS,
  OFFLINE_THRESHOLD_SECONDS,
  MAX_ROUTE_POINTS,
} from "../services/adminVehicleTrackingApi";

// =========================================================
// EXISTING TRACKING SETTINGS
// =========================================================

// Minimum displacement for apparent movement.

const MIN_MOVEMENT_METERS = 8;

// Maximum accuracy uncertainty accepted for
// movement and observed route calculations.

const MAX_REASONABLE_ACCURACY_METERS = 100;

// Movement information becomes unavailable when
// GPS information is no longer sufficiently recent.

const MOVEMENT_TIMEOUT_SECONDS = 45;

// Existing Admin route gap threshold.

const MAX_ROUTE_GAP_SECONDS = 180;

// NEW:
// Maximum plausible observed speed used to filter
// unreliable movement calculations.
//
// Does not modify actual stored GPS coordinates.

const MAX_REASONABLE_SPEED_KMH = 180;

// Existing status refresh interval.

const STATUS_REFRESH_INTERVAL = 1000;

// Existing polling interval restrictions.

const MIN_POLL_INTERVAL = 1000;

const MAX_POLL_INTERVAL = 60000;

// =========================================================
// EXISTING ERROR MESSAGE HELPER
// =========================================================

function errorMessage(
  error,
  fallback
) {

  return error?.message || fallback;
}

// =========================================================
// EXISTING POLLING INTERVAL NORMALIZATION
// =========================================================

function normalizeInterval(value) {

  const interval =
    Number(value);

  if (!Number.isFinite(interval)) {

    return VEHICLE_TRACKING_REFRESH_INTERVAL;
  }

  return Math.min(

    MAX_POLL_INTERVAL,

    Math.max(

      MIN_POLL_INTERVAL,

      Math.floor(interval)
    )
  );
}

// =========================================================
// EXISTING VEHICLE ID NORMALIZATION
// =========================================================

function normalizeId(value) {

  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const id =
    String(value).trim();

  return /^[1-9]\d*$/.test(id)

    ? id

    : null;
}

// =========================================================
// UPDATED: GPS TIMESTAMP IN MILLISECONDS
//
// Supports:
//
// - ISO datetime strings.
// - JavaScript Date objects.
// - Millisecond epoch timestamps.
//
// Missing timestamps remain unavailable.
//
// No timestamp is artificially generated.
// =========================================================

function timestampMilliseconds(value) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  let timestamp;

  if (value instanceof Date) {

    timestamp =
      value.getTime();

  } else if (typeof value === "number") {

    timestamp = value;

  } else if (typeof value === "string") {

    timestamp =
      Date.parse(value);

  } else {

    return null;
  }

  return (
    Number.isFinite(timestamp) &&

    Number.isFinite(
      new Date(timestamp).getTime()
    )
  )

    ? timestamp

    : null;
}

// =========================================================
// GPS LOCATION VALIDATION
//
// Existing API helper remains authoritative.
//
// Additional checks ensure coordinates are
// finite numeric values suitable for Leaflet.
// =========================================================

function hasUsableLocation(vehicle) {

  return (

    hasValidLocation(vehicle) &&

    typeof vehicle?.latitude === "number" &&

    typeof vehicle?.longitude === "number" &&

    Number.isFinite(vehicle.latitude) &&

    Number.isFinite(vehicle.longitude) &&

    vehicle.latitude >= -90 &&

    vehicle.latitude <= 90 &&

    vehicle.longitude >= -180 &&

    vehicle.longitude <= 180

  );
}

// =========================================================
// EXISTING CONVERT DEGREES TO RADIANS
// =========================================================

function toRadians(value) {

  return value * Math.PI / 180;
}

// =========================================================
// EXISTING CALCULATE GPS DISTANCE
//
// Haversine formula.
//
// Straight-line geographical distance in metres.
//
// Does not represent exact road-routing distance.
// =========================================================

export function calculateDistanceMeters(
  first,
  second
) {

  if (
    !hasUsableLocation(first) ||
    !hasUsableLocation(second)
  ) {
    return 0;
  }

  const EARTH_RADIUS_METERS =
    6371000;

  const firstLatitude =
    toRadians(
      first.latitude
    );

  const secondLatitude =
    toRadians(
      second.latitude
    );

  const latitudeDifference =
    toRadians(

      second.latitude -
      first.latitude

    );

  const longitudeDifference =
    toRadians(

      second.longitude -
      first.longitude

    );

  const a =

    Math.sin(
      latitudeDifference / 2
    ) ** 2 +

    Math.cos(firstLatitude) *

    Math.cos(secondLatitude) *

    Math.sin(
      longitudeDifference / 2
    ) ** 2;

  const normalizedA =
    Math.min(
      1,
      Math.max(0, a)
    );

  const centralAngle =
    2 * Math.atan2(

      Math.sqrt(normalizedA),

      Math.sqrt(
        1 - normalizedA
      )
    );

  return (
    EARTH_RADIUS_METERS *
    centralAngle
  );
}

// =========================================================
// EXISTING CALCULATE VEHICLE MOVEMENT DIRECTION
//
// Approximate bearing derived from consecutive
// GPS positions.
//
// North = 0
// East  = 90
// South = 180
// West  = 270
//
// Not a measurement of physical vehicle heading.
// =========================================================

export function calculateBearing(
  first,
  second
) {

  if (
    !hasUsableLocation(first) ||
    !hasUsableLocation(second)
  ) {
    return null;
  }

  if (
    first.latitude === second.latitude &&
    first.longitude === second.longitude
  ) {
    return null;
  }

  const firstLatitude =
    toRadians(first.latitude);

  const secondLatitude =
    toRadians(second.latitude);

  const longitudeDifference =
    toRadians(

      second.longitude -
      first.longitude

    );

  const y =

    Math.sin(longitudeDifference) *

    Math.cos(secondLatitude);

  const x =

    Math.cos(firstLatitude) *

    Math.sin(secondLatitude) -

    Math.sin(firstLatitude) *

    Math.cos(secondLatitude) *

    Math.cos(longitudeDifference);

  const angle =

    Math.atan2(y, x) *

    180 /

    Math.PI;

  return (
    angle + 360
  ) % 360;
}

// =========================================================
// NEW: VALIDATE REPORTED VEHICLE HEADING
//
// Missing or invalid headings are not interpreted
// as zero degrees.
// =========================================================

function validHeading(value) {

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value >= 360
  ) {
    return null;
  }

  return value;
}

// =========================================================
// EXISTING MOVEMENT DETECTION THRESHOLD
//
// Use known GPS accuracy to avoid incorrectly
// identifying GPS noise as vehicle movement.
// =========================================================

function getMovementThreshold(
  first,
  second
) {

  const accuracies = [

    first?.accuracy,

    second?.accuracy,

  ].filter(

    (value) =>

      typeof value === "number" &&

      Number.isFinite(value) &&

      value >= 0

  );

  if (accuracies.length === 0) {

    return MIN_MOVEMENT_METERS;
  }

  return Math.max(

    MIN_MOVEMENT_METERS,

    ...accuracies
  );
}

// =========================================================
// EXISTING GPS ACCURACY VALIDATION
//
// Missing accuracy does not invalidate otherwise
// valid GPS coordinates.
//
// However, known accuracy uncertainty greater
// than 100 metres is not used to calculate
// observed movement distance.
// =========================================================

function hasAcceptableAccuracy(vehicle) {

  return (

    vehicle?.accuracy === null ||

    vehicle?.accuracy === undefined ||

    (

      typeof vehicle.accuracy === "number" &&

      Number.isFinite(vehicle.accuracy) &&

      vehicle.accuracy >= 0 &&

      vehicle.accuracy <=
        MAX_REASONABLE_ACCURACY_METERS
    )

  );
}

// =========================================================
// NEW: CALCULATE APPROXIMATE SAMPLE SPEED
//
// Used internally to detect implausible GPS jumps.
//
// Missing or invalid elapsed time produces null.
//
// Not a measured speedometer reading.
// =========================================================

function calculateSampleSpeedKmh(
  distance,
  elapsedSeconds
) {

  if (
    !Number.isFinite(distance) ||

    distance < 0 ||

    !Number.isFinite(elapsedSeconds) ||

    elapsedSeconds <= 0
  ) {
    return null;
  }

  const speed =
    (distance / elapsedSeconds) * 3.6;

  return Number.isFinite(speed)

    ? speed

    : null;
}

// =========================================================
// EXISTING CALCULATE LOCATION AGE
//
// Uses the last server-reported age plus elapsed
// frontend time since receiving that response.
//
// Avoids relying entirely on synchronization
// between frontend and backend clocks.
// =========================================================

function calculateLocationAge(
  vehicle,
  now
) {

  if (
    !hasUsableLocation(vehicle) ||

    timestampMilliseconds(
      vehicle.lastUpdated
    ) === null
  ) {

    return null;
  }

  const serverAge =
    vehicle.serverSecondsSinceUpdate;

  const receivedAt =
    vehicle.receivedAt;

  if (

    Number.isFinite(serverAge) &&

    serverAge >= 0 &&

    Number.isFinite(receivedAt)

  ) {

    const elapsed =
      Math.max(

        0,

        Math.floor(

          (now - receivedAt) / 1000

        )
      );

    return serverAge + elapsed;
  }

  return null;
}

// =========================================================
// EXISTING CALCULATE CURRENT TRACKING STATUS
//
// Existing API configured thresholds preserved.
//
// GPS tracking status continues to age during
// temporary backend failures.
//
// No fake LIVE status.
// =========================================================

export function calculateTrackingStatus(
  vehicle,
  secondsSinceUpdate
) {

  if (

    !hasUsableLocation(vehicle) ||

    timestampMilliseconds(
      vehicle.lastUpdated
    ) === null ||

    secondsSinceUpdate === null ||

    !Number.isFinite(secondsSinceUpdate) ||

    secondsSinceUpdate < 0

  ) {

    return TRACKING_STATUS.NO_LOCATION;
  }

  if (

    secondsSinceUpdate <=
    LIVE_THRESHOLD_SECONDS

  ) {

    return TRACKING_STATUS.LIVE;
  }

  if (

    secondsSinceUpdate <=
    OFFLINE_THRESHOLD_SECONDS

  ) {

    return TRACKING_STATUS.DELAYED;
  }

  return TRACKING_STATUS.OFFLINE;
}

// =========================================================
// NEW: NORMALIZE SERVER-REPORTED GPS AGE
// =========================================================

function normalizeServerAge(value) {

  if (

    typeof value !== "number" ||

    !Number.isFinite(value) ||

    value < 0

  ) {

    return null;
  }

  return value;
}

// =========================================================
// NEW: MERGE INCOMING GPS RESPONSE
//
// Prevent stale GPS responses from replacing a newer
// position already accepted by the frontend.
//
// Reject:
//
// - Older GPS timestamps.
// - Missing timestamps replacing known timestamped
//   GPS measurements.
// - Conflicting positions with identical timestamps.
//
// Repeated samples may update non-GPS vehicle
// metadata without creating another route point.
//
// The age of a repeated GPS sample must not become
// younger simply because it was polled again.
// =========================================================

function mergeVehicleSnapshot(
  incoming,
  previous,
  receivedAt
) {

  const incomingTimestamp =
    timestampMilliseconds(
      incoming.lastUpdated
    );

  const previousTimestamp =
    timestampMilliseconds(
      previous?.lastUpdated
    );

  // ==============================================
  // Reject older or unversioned replacements
  // when a timestamped previous sample exists.
  // ==============================================

  if (

    previous &&

    previousTimestamp !== null &&

    (

      incomingTimestamp === null ||

      incomingTimestamp < previousTimestamp

    )

  ) {

    return previous;
  }

  const incomingAge =
    normalizeServerAge(
      incoming.secondsSinceUpdate
    );

  // ==============================================
  // Handle duplicate GPS timestamps.
  // ==============================================

  if (

    previous &&

    incomingTimestamp !== null &&

    incomingTimestamp === previousTimestamp

  ) {

    const previousHasLocation =
      hasUsableLocation(previous);

    const incomingHasLocation =
      hasUsableLocation(incoming);

    const previousAge =
      calculateLocationAge(
        previous,
        receivedAt
      );

    const knownAges = [
      previousAge,
      incomingAge,
    ].filter(
      (age) =>

        typeof age === "number" &&

        Number.isFinite(age) &&

        age >= 0
    );

    const mergedAge =
      knownAges.length > 0

        ? Math.max(...knownAges)

        : null;

    // Preserve the already accepted coordinates
    // for this exact GPS timestamp.
    //
    // A conflicting duplicate must not relocate
    // an animated vehicle marker.

    if (previousHasLocation) {

      return {

        ...incoming,

        latitude:
          previous.latitude,

        longitude:
          previous.longitude,

        accuracy:
          previous.accuracy,

        heading:
          previous.heading,

        lastUpdated:
          previous.lastUpdated,

        receivedAt,

        secondsSinceUpdate:
          mergedAge,

        serverSecondsSinceUpdate:
          mergedAge,

      };
    }

    // Allow recovery if the same timestamp now
    // contains valid coordinates that were
    // previously unavailable.

    if (incomingHasLocation) {

      return {

        ...incoming,

        receivedAt,

        secondsSinceUpdate:
          mergedAge,

        serverSecondsSinceUpdate:
          mergedAge,

      };
    }

    return {

      ...incoming,

      receivedAt,

      secondsSinceUpdate:
        mergedAge,

      serverSecondsSinceUpdate:
        mergedAge,

    };
  }

  // ==============================================
  // Accept a new GPS measurement.
  // ==============================================

  return {

    ...incoming,

    receivedAt,

    serverSecondsSinceUpdate:
      incomingAge,

    secondsSinceUpdate:
      incomingAge,

  };
}

// =========================================================
// EXISTING CREATE GPS ROUTE POINT
//
// Stores actual received backend measurements.
//
// No predicted GPS positions.
//
// No artificial intermediate route coordinates.
// =========================================================

function createRoutePoint(vehicle) {

  return {

    latitude:
      vehicle.latitude,

    longitude:
      vehicle.longitude,

    accuracy:
      vehicle.accuracy ?? null,

    timestamp:
      vehicle.lastUpdated,

  };
}

// =========================================================
// UPDATED: EMPTY VEHICLE TRACKING RECORD
//
// New routeBreakPending flag prevents route lines
// crossing missing or unreliable GPS intervals.
// =========================================================

function createEmptyTrackingRecord() {

  return {

    previousPosition: null,

    currentPosition: null,

    movementDetected: null,

    lastMovementAt: null,

    heading: null,

    estimatedSpeedKmh: null,

    lastDistanceMeters: 0,

    observedDistanceMeters: 0,

    routePoints: [],

    routeSegments: [],

    routeTruncated: false,

    routeBreakPending: false,

  };
}

// =========================================================
// EXISTING APPEND GPS ROUTE POINT
//
// Keep independent route segments.
//
// Retain the existing configured MAX_ROUTE_POINTS
// restriction per delivery vehicle.
//
// Older route points are removed from frontend
// memory when the configured limit is exceeded.
//
// Total observed distance remains accumulated
// until the route is manually cleared.
// =========================================================

function appendRoutePoint(
  tracking,
  point,
  startNewSegment = false
) {

  const routeSegments =
    tracking.routeSegments.map(

      (segment) => [...segment]

    );

  if (

    startNewSegment ||

    routeSegments.length === 0

  ) {

    routeSegments.push([
      point,
    ]);

  } else {

    routeSegments[
      routeSegments.length - 1
    ].push(point);
  }

  let totalPoints =
    routeSegments.reduce(

      (total, segment) =>
        total + segment.length,

      0
    );

  let routeTruncated =
    tracking.routeTruncated;

  while (

    totalPoints > MAX_ROUTE_POINTS &&

    routeSegments.length > 0

  ) {

    routeSegments[0].shift();

    totalPoints -= 1;

    routeTruncated = true;

    if (
      routeSegments[0].length === 0
    ) {

      routeSegments.shift();
    }
  }

  return {

    routeSegments,

    routePoints:
      routeSegments.flat(),

    routeTruncated,

  };
}

// =========================================================
// UPDATED: PROCESS NEW GPS MEASUREMENT
//
// Existing tracking calculations preserved.
//
// Improved handling:
//
// 1. Duplicate timestamps.
// 2. Out-of-order samples.
// 3. GPS accuracy uncertainty.
// 4. Long GPS gaps.
// 5. Implausible GPS displacement.
// 6. Separate route segments after unreliable data.
//
// Actual vehicle location remains independent from
// movement and route-distance filtering.
// =========================================================

function processVehicleMeasurement(
  vehicle,
  existingTracking
) {

  const previousTracking =

    existingTracking ||

    createEmptyTrackingRecord();

  // ==============================================
  // Invalid or unavailable location.
  //
  // Preserve the previous route history without
  // connecting the next valid sample across
  // the missing GPS interval.
  // ==============================================

  if (

    !hasUsableLocation(vehicle) ||

    timestampMilliseconds(
      vehicle.lastUpdated
    ) === null

  ) {

    return {

      ...previousTracking,

      movementDetected: null,

      estimatedSpeedKmh: null,

      lastDistanceMeters: 0,

      routeBreakPending: true,

    };
  }

  const currentPoint =
    createRoutePoint(vehicle);

  const currentTimestamp =
    timestampMilliseconds(
      currentPoint.timestamp
    );

  if (currentTimestamp === null) {

    return previousTracking;
  }

  const previousPoint =
    previousTracking.currentPosition;

  const previousTimestamp =
    timestampMilliseconds(
      previousPoint?.timestamp
    );

  // ==============================================
  // Ignore duplicate or older GPS measurements.
  //
  // The Admin may retrieve the same database
  // position several times before a new GPS
  // update is received from the delivery person.
  // ==============================================

  if (

    previousTimestamp !== null &&

    currentTimestamp <= previousTimestamp

  ) {

    return previousTracking;
  }

  // ==============================================
  // FIRST GPS SAMPLE FOR THIS VEHICLE
  // ==============================================

  if (!previousPoint) {

    const accurateEnough =
      hasAcceptableAccuracy(
        currentPoint
      );

    const route =
      accurateEnough

        ? appendRoutePoint(

            previousTracking,

            currentPoint,

            true

          )

        : {

            routePoints:
              previousTracking.routePoints,

            routeSegments:
              previousTracking.routeSegments,

            routeTruncated:
              previousTracking.routeTruncated,

          };

    return {

      ...previousTracking,

      ...route,

      currentPosition:
        currentPoint,

      previousPosition:
        currentPoint,

      heading:
        validHeading(vehicle.heading),

      routeBreakPending:
        !accurateEnough,

    };
  }

  // ==============================================
  // ELAPSED TIME BETWEEN GPS MEASUREMENTS
  // ==============================================

  const elapsedSeconds =

    previousTimestamp !== null

      ? (

          currentTimestamp -
          previousTimestamp

        ) / 1000

      : 0;

  // ==============================================
  // DISTANCE BETWEEN CONSECUTIVE GPS SAMPLES
  // ==============================================

  const distance =
    calculateDistanceMeters(

      previousPoint,

      currentPoint
    );

  // ==============================================
  // LAST ACCEPTED ROUTE POINT
  //
  // Used to accumulate movement that may be
  // smaller than the per-sample threshold.
  // ==============================================

  const lastRoutePoint =

    previousTracking.routePoints[
      previousTracking.routePoints.length - 1
    ] ||

    previousPoint;

  const routeDistance =
    calculateDistanceMeters(

      lastRoutePoint,

      currentPoint
    );

  // ==============================================
  // EXISTING GPS MOVEMENT THRESHOLDS
  // ==============================================

  const movementThreshold =
    getMovementThreshold(

      previousPoint,

      currentPoint
    );

  const routeThreshold =
    getMovementThreshold(

      lastRoutePoint,

      currentPoint
    );

  // ==============================================
  // GPS ACCURACY
  // ==============================================

  const currentAccuracyAcceptable =
    hasAcceptableAccuracy(
      currentPoint
    );

  const accurateEnough =

    hasAcceptableAccuracy(
      previousPoint
    ) &&

    currentAccuracyAcceptable;

  // ==============================================
  // GPS TIME CONTINUITY
  // ==============================================

  const continuousSample =

    elapsedSeconds > 0 &&

    elapsedSeconds <=
      MAX_ROUTE_GAP_SECONDS;

  // ==============================================
  // NEW: DETECT IMPLAUSIBLE GPS JUMP
  //
  // Avoid recording a large false travelled
  // distance after an unreliable GPS change.
  //
  // Small movements below the GPS noise threshold
  // are not treated as excessive-speed events.
  // ==============================================

  const sampleSpeedKmh =
    calculateSampleSpeedKmh(
      distance,
      elapsedSeconds
    );

  const unrealisticMovement =

    continuousSample &&

    accurateEnough &&

    distance >= movementThreshold &&

    sampleSpeedKmh !== null &&

    sampleSpeedKmh >
      MAX_REASONABLE_SPEED_KMH;

  // ==============================================
  // NEW: VALIDATE MOVEMENT MEASUREMENT
  // ==============================================

  const reliableMovementSample =

    accurateEnough &&

    continuousSample &&

    !unrealisticMovement &&

    !previousTracking.routeBreakPending;

  // ==============================================
  // EXISTING APPARENT MOVEMENT DETECTION
  // ==============================================

  const movementDetected =

    reliableMovementSample

      ? distance >= movementThreshold

      : null;

  // ==============================================
  // VALIDATE ROUTE MOVEMENT
  //
  // Route distance uses the previous accepted
  // trail point rather than every GPS sample.
  // ==============================================

  const routeMovementDetected =

    reliableMovementSample &&

    hasAcceptableAccuracy(lastRoutePoint) &&

    routeDistance >= routeThreshold;

  // ==============================================
  // EXISTING MOVEMENT BEARING
  // ==============================================

  const calculatedHeading =

    movementDetected === true

      ? calculateBearing(

          previousPoint,

          currentPoint

        )

      : previousTracking.heading;

  // ==============================================
  // EXISTING APPROXIMATE VEHICLE SPEED
  //
  // Zero indicates no significant detected
  // movement within the configured threshold.
  //
  // Unknown or unreliable samples remain null.
  // ==============================================

  const estimatedSpeedKmh =

    movementDetected === true

      ? sampleSpeedKmh

      : movementDetected === false

        ? 0

        : null;

  // ==============================================
  // ELAPSED TIME SINCE LAST ROUTE POINT
  // ==============================================

  const lastRouteTimestamp =
    timestampMilliseconds(
      lastRoutePoint.timestamp
    );

  const routeGapSeconds =

    lastRouteTimestamp !== null

      ? (

          currentTimestamp -
          lastRouteTimestamp

        ) / 1000

      : 0;

  // ==============================================
  // NEW: ROUTE ANCHOR SPEED VALIDATION
  //
  // Prevent accumulating an implausible segment
  // across older accepted route points.
  // ==============================================

  const routeSampleSpeedKmh =
    calculateSampleSpeedKmh(

      routeDistance,

      routeGapSeconds
    );

  const unrealisticRouteMovement =

    routeMovementDetected &&

    routeSampleSpeedKmh !== null &&

    routeSampleSpeedKmh >
      MAX_REASONABLE_SPEED_KMH;

  // ==============================================
  // UPDATED: START SEPARATE ROUTE SEGMENT
  //
  // Separate segments when:
  //
  // - GPS time gap is too long.
  // - GPS accuracy is unreliable.
  // - A previous GPS reading was missing.
  // - Apparent movement is implausible.
  // - No reliable route anchor exists.
  //
  // This prevents drawing misleading lines
  // across missing or unreliable measurements.
  // ==============================================

  const startNewSegment =

    previousTracking.routeBreakPending ||

    !continuousSample ||

    routeGapSeconds >
      MAX_ROUTE_GAP_SECONDS ||

    !accurateEnough ||

    !hasAcceptableAccuracy(lastRoutePoint) ||

    unrealisticMovement ||

    unrealisticRouteMovement ||

    previousTracking.routePoints.length === 0;

  let route = {

    routePoints:
      previousTracking.routePoints,

    routeSegments:
      previousTracking.routeSegments,

    routeTruncated:
      previousTracking.routeTruncated,

  };

  let addedDistance = 0;

  let routeBreakPending =
    previousTracking.routeBreakPending;

  // ==============================================
  // STORE ACTUAL GPS ROUTE POINT
  // ==============================================

  if (!currentAccuracyAcceptable) {

    // Do not add unreliable GPS coordinates
    // to the observed route history.

    routeBreakPending = true;

  } else if (

    startNewSegment ||

    routeMovementDetected

  ) {

    route =
      appendRoutePoint(

        previousTracking,

        currentPoint,

        startNewSegment
      );

    routeBreakPending = false;

    // ============================================
    // Calculate observed travel distance only
    // for reliable continuous route segments.
    //
    // No distance is counted across GPS gaps
    // or implausible coordinate changes.
    // ============================================

    if (

      !startNewSegment &&

      routeMovementDetected

    ) {

      addedDistance =
        routeDistance;
    }
  }

  // ==============================================
  // RETURN UPDATED VEHICLE TRACKING RECORD
  // ==============================================

  return {

    ...previousTracking,

    ...route,

    previousPosition:
      previousPoint,

    currentPosition:
      currentPoint,

    movementDetected,

    lastMovementAt:

      movementDetected === true

        ? currentTimestamp

        : previousTracking.lastMovementAt,

    heading:

      validHeading(vehicle.heading) ??

      calculatedHeading,

    estimatedSpeedKmh,

    lastDistanceMeters:

      movementDetected === true

        ? distance

        : 0,

    observedDistanceMeters:

      previousTracking.observedDistanceMeters +

      addedDistance,

    routeBreakPending,

  };
}

// =========================================================
// EXISTING TRACKING SUMMARY
//
// Summary counts and map markers use the same
// vehicle location response.
//
// No separate summary request on every poll.
// =========================================================

function calculateSummary(vehicles) {

  const summary = {

    totalVehicles:
      vehicles.length,

    liveVehicles: 0,

    delayedVehicles: 0,

    offlineVehicles: 0,

    noLocationVehicles: 0,

    locatedVehicles: 0,

    movingVehicles: 0,

    stationaryVehicles: 0,

    unknownMovementVehicles: 0,

    liveThresholdSeconds:
      LIVE_THRESHOLD_SECONDS,

    offlineThresholdSeconds:
      OFFLINE_THRESHOLD_SECONDS,

  };

  for (const vehicle of vehicles) {

    if (hasUsableLocation(vehicle)) {

      summary.locatedVehicles += 1;
    }

    switch (vehicle.trackingStatus) {

      case TRACKING_STATUS.LIVE:

        summary.liveVehicles += 1;

        break;

      case TRACKING_STATUS.DELAYED:

        summary.delayedVehicles += 1;

        break;

      case TRACKING_STATUS.OFFLINE:

        summary.offlineVehicles += 1;

        break;

      default:

        summary.noLocationVehicles += 1;
    }

    if (

      vehicle.trackingStatus ===
        TRACKING_STATUS.LIVE &&

      vehicle.isMoving === true

    ) {

      summary.movingVehicles += 1;

    } else if (

      vehicle.trackingStatus ===
        TRACKING_STATUS.LIVE &&

      vehicle.isMoving === false

    ) {

      summary.stationaryVehicles += 1;

    } else {

      summary.unknownMovementVehicles += 1;
    }
  }

  return summary;
}

// =========================================================
// MAIN ADMIN VEHICLE TRACKING HOOK
//
// Existing options preserved.
// =========================================================

export default function useAdminVehicleTracking({

  enabled = true,

  refreshInterval =
    VEHICLE_TRACKING_REFRESH_INTERVAL,

  pauseWhenHidden = true,

} = {}) {

  // =======================================================
  // EXISTING TRACKING DATA
  // =======================================================

  const [
    rawVehicles,
    setRawVehicles,
  ] = useState([]);

  const [
    trackingByVehicle,
    setTrackingByVehicle,
  ] = useState({});

  // =======================================================
  // EXISTING LOADING AND CONNECTION STATES
  // =======================================================

  const [
    loading,
    setLoading,
  ] = useState(Boolean(enabled));

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  const [
    errorStatus,
    setErrorStatus,
  ] = useState(null);

  const [
    lastUpdated,
    setLastUpdated,
  ] = useState(null);

  const [
    dataReady,
    setDataReady,
  ] = useState(false);

  const [
    connectionStatus,
    setConnectionStatus,
  ] = useState(

    enabled

      ? "CONNECTING"

      : "PAUSED"

  );

  // =======================================================
  // EXISTING AUTOMATIC POLLING STATE
  // =======================================================

  const [
    autoRefresh,
    setAutoRefresh,
  ] = useState(true);

  // =======================================================
  // EXISTING VEHICLE SELECTION
  // =======================================================

  const [
    selectedVehicleId,
    setSelectedVehicleId,
  ] = useState(null);

  const [
    followVehicle,
    setFollowVehicle,
  ] = useState(false);

  // =======================================================
  // EXISTING CURRENT TIME
  //
  // Updates tracking age without making another
  // backend request.
  // =======================================================

  const [
    now,
    setNow,
  ] = useState(() => Date.now());

  // =======================================================
  // EXISTING REQUEST PROTECTION
  // =======================================================

  const mountedRef =
    useRef(false);

  const requestRef =
    useRef(null);

  const requestVersionRef =
    useRef(0);

  const authorizationBlockedRef =
    useRef(false);

  const dataReadyRef =
    useRef(false);

  const vehiclesRef =
    useRef([]);

  // =======================================================
  // EXISTING NORMALIZED POLLING INTERVAL
  // =======================================================

  const pollingInterval =
    normalizeInterval(
      refreshInterval
    );

  // =======================================================
  // EXISTING CLEAR PROTECTED TRACKING DATA
  //
  // Called when authentication or authorization
  // is lost.
  // =======================================================

  const clearTrackingData =
    useCallback(() => {

      vehiclesRef.current = [];

      dataReadyRef.current = false;

      setRawVehicles([]);

      setTrackingByVehicle({});

      setSelectedVehicleId(null);

      setFollowVehicle(false);

      setLastUpdated(null);

      setDataReady(false);

    }, []);

  // =======================================================
  // UPDATED LOAD CURRENT DELIVERY VEHICLE LOCATIONS
  //
  // Existing API service preserved.
  //
  // Prevents overlapping and stale requests.
  //
  // The newest accepted GPS sample for each vehicle
  // is preserved independently.
  //
  // No new polling process.
  // =======================================================

  const refresh =
    useCallback(

      async ({
        manual = false,
      } = {}) => {

        if (

          !mountedRef.current ||

          !enabled

        ) {

          return false;
        }

        // ==============================================
        // Prevent overlapping API requests.
        // ==============================================

        if (requestRef.current) {

          return false;
        }

        // ==============================================
        // Authorization failures stop automatic polling.
        // ==============================================

        if (

          authorizationBlockedRef.current &&

          !manual

        ) {

          return false;
        }

        if (manual) {

          authorizationBlockedRef.current =
            false;
        }

        const controller =
          new AbortController();

        requestRef.current =
          controller;

        const version =
          ++requestVersionRef.current;

        setRefreshing(true);

        if (!dataReadyRef.current) {

          setLoading(true);

          setConnectionStatus(
            "CONNECTING"
          );
        }

        try {

          // ============================================
          // EXISTING ADMIN TRACKING API REQUEST
          // ============================================

          const result =
            await getVehicleLocations({

              signal:
                controller.signal,

            });

          // ============================================
          // Reject cancelled or outdated requests.
          // ============================================

          if (

            !mountedRef.current ||

            controller.signal.aborted ||

            requestRef.current !==
              controller ||

            requestVersionRef.current !==
              version

          ) {

            return false;
          }

          // ============================================
          // Validate returned vehicle list.
          //
          // An invalid response must not silently
          // clear all existing vehicle locations.
          // ============================================

          if (!Array.isArray(result)) {

            throw new Error(
              "Invalid delivery vehicle tracking response."
            );
          }

          const receivedAt =
            Date.now();

          // ============================================
          // EXISTING PREVIOUS VEHICLE SNAPSHOTS
          // ============================================

          const previousVehicles =
            new Map(

              vehiclesRef.current.map(

                (vehicle) => [

                  String(vehicle.vehicleId),

                  vehicle,

                ]
              )
            );

          // ============================================
          // UPDATED ACCEPT LATEST GPS SNAPSHOTS
          //
          // Retain latest valid timestamped position.
          //
          // Repeated GPS samples do not create new
          // movement or duplicate route history.
          // ============================================

          const nextVehicles =
            result.map((vehicle) => {

              const previous =
                previousVehicles.get(

                  String(vehicle.vehicleId)

                );

              return mergeVehicleSnapshot(

                vehicle,

                previous,

                receivedAt

              );
            });

          vehiclesRef.current =
            nextVehicles;

          // ============================================
          // UPDATED GPS TRACKING HISTORY
          // ============================================

          setTrackingByVehicle(

            (previousTracking) => {

              const nextTracking = {};

              for (const vehicle of nextVehicles) {

                const id =
                  String(vehicle.vehicleId);

                nextTracking[id] =

                  processVehicleMeasurement(

                    vehicle,

                    previousTracking[id]

                  );
              }

              return nextTracking;
            }
          );

          setRawVehicles(nextVehicles);

          // ============================================
          // EXISTING PRESERVE SELECTED VEHICLE
          // ============================================

          setSelectedVehicleId(

            (previousId) => {

              if (previousId === null) {

                return null;
              }

              const stillExists =
                nextVehicles.some(

                  (vehicle) =>

                    String(vehicle.vehicleId) ===
                    String(previousId)

                );

              return stillExists

                ? previousId

                : null;
            }
          );

          // ============================================
          // EXISTING SUCCESSFUL RESPONSE STATE
          // ============================================

          setError("");

          setErrorStatus(null);

          setLastUpdated(
            new Date(receivedAt)
          );

          setNow(receivedAt);

          setDataReady(true);

          dataReadyRef.current =
            true;

          setConnectionStatus(
            "CONNECTED"
          );

          return true;

        } catch (err) {

          // ============================================
          // EXISTING CANCELLED REQUEST PROTECTION
          // ============================================

          if (

            !mountedRef.current ||

            controller.signal.aborted ||

            requestRef.current !==
              controller ||

            requestVersionRef.current !==
              version ||

            err?.name === "AbortError"

          ) {

            return false;
          }

          // Support numeric or string HTTP status.

          const status =
            Number(
              err?.status ?? 0
            ) || 0;

          setError(

            errorMessage(

              err,

              "Unable to refresh delivery vehicle locations."

            )
          );

          setErrorStatus(status);

          // ============================================
          // EXISTING AUTHENTICATION FAILURE HANDLING
          //
          // Clear protected vehicle location data.
          //
          // Automatic polling stops until a manual
          // retry or a new authenticated mount.
          // ============================================

          if (

            status === 401 ||

            status === 403

          ) {

            authorizationBlockedRef.current =
              true;

            clearTrackingData();

            setConnectionStatus(
              "UNAUTHORIZED"
            );

          } else {

            // Preserve last known locations during
            // temporary network failures.

            setConnectionStatus(
              "DISCONNECTED"
            );
          }

          return false;

        } finally {

          if (

            requestRef.current ===
            controller

          ) {

            requestRef.current = null;

            if (mountedRef.current) {

              setLoading(false);

              setRefreshing(false);
            }
          }
        }
      },

      [

        enabled,

        clearTrackingData,

      ]
    );

  // =======================================================
  // EXISTING INITIAL COMPONENT MOUNT
  //
  // Cancel pending requests when the component
  // is unmounted or tracking is disabled.
  // =======================================================

  useEffect(() => {

    mountedRef.current =
      true;

    authorizationBlockedRef.current =
      false;

    if (enabled) {

      void refresh();

    } else {

      setLoading(false);

      setRefreshing(false);

      setConnectionStatus(
        "PAUSED"
      );
    }

    return () => {

      mountedRef.current =
        false;

      requestVersionRef.current += 1;

      const controller =
        requestRef.current;

      requestRef.current =
        null;

      controller?.abort();
    };

  }, [

    enabled,

    refresh,

  ]);

  // =======================================================
  // EXISTING AUTOMATIC GPS POLLING
  //
  // Uses VEHICLE_TRACKING_REFRESH_INTERVAL from
  // the existing API configuration.
  //
  // Original default polling interval retained.
  //
  // Skip polling when the browser tab is hidden,
  // if pauseWhenHidden is enabled.
  // =======================================================

  useEffect(() => {

    if (

      !enabled ||

      !autoRefresh

    ) {

      return;
    }

    const interval =
      window.setInterval(() => {

        if (
          authorizationBlockedRef.current
        ) {

          return;
        }

        if (

          pauseWhenHidden &&

          document.visibilityState === "hidden"

        ) {

          return;
        }

        void refresh();

      }, pollingInterval);

    return () => {

      window.clearInterval(
        interval
      );
    };

  }, [

    enabled,

    autoRefresh,

    pollingInterval,

    pauseWhenHidden,

    refresh,

  ]);

  // =======================================================
  // EXISTING REFRESH ON BROWSER TAB RETURN
  // =======================================================

  useEffect(() => {

    if (

      !enabled ||

      !autoRefresh

    ) {

      return;
    }

    function refreshWhenVisible() {

      if (

        document.visibilityState ===
          "visible" &&

        !authorizationBlockedRef.current

      ) {

        void refresh();
      }
    }

    window.addEventListener(

      "focus",

      refreshWhenVisible
    );

    document.addEventListener(

      "visibilitychange",

      refreshWhenVisible
    );

    return () => {

      window.removeEventListener(

        "focus",

        refreshWhenVisible
      );

      document.removeEventListener(

        "visibilitychange",

        refreshWhenVisible
      );
    };

  }, [

    enabled,

    autoRefresh,

    refresh,

  ]);

  // =======================================================
  // EXISTING UPDATE TRACKING AGE EVERY SECOND
  //
  // No backend request is performed here.
  // =======================================================

  useEffect(() => {

    if (!enabled) {

      return;
    }

    const interval =
      window.setInterval(() => {

        setNow(Date.now());

      }, STATUS_REFRESH_INTERVAL);

    return () => {

      window.clearInterval(interval);
    };

  }, [enabled]);

  // =======================================================
  // EXISTING DERIVE CURRENT VEHICLE INFORMATION
  //
  // Existing return field names preserved.
  //
  // Compatible with:
  //
  // - LiveVehicleMap.jsx
  // - VehicleTrackingTable.jsx
  // - VehicleTrackingSummary.jsx
  // - VehicleTrackingDetails.jsx
  // =======================================================

  const vehicles = useMemo(() => {

    return rawVehicles.map((vehicle) => {

      const id =
        String(vehicle.vehicleId);

      const tracking =

        trackingByVehicle[id] ||

        createEmptyTrackingRecord();

      const secondsSinceUpdate =
        calculateLocationAge(

          vehicle,

          now
        );

      const trackingStatus =
        calculateTrackingStatus(

          vehicle,

          secondsSinceUpdate
        );

      const liveMovementSample =

        trackingStatus ===
          TRACKING_STATUS.LIVE &&

        secondsSinceUpdate !== null &&

        secondsSinceUpdate <=
          MOVEMENT_TIMEOUT_SECONDS;

      const isMoving =

        liveMovementSample

          ? tracking.movementDetected

          : null;

      return {

        ...vehicle,

        secondsSinceUpdate,

        trackingStatus,

        hasLocation:
          hasUsableLocation(vehicle),

        // =============================================
        // PREVIOUS AND CURRENT GPS POSITIONS
        // =============================================

        previousPosition:

          tracking.previousPosition

            ? [

                tracking.previousPosition.latitude,

                tracking.previousPosition.longitude,

              ]

            : null,

        currentPosition:

          hasUsableLocation(vehicle)

            ? [

                vehicle.latitude,

                vehicle.longitude,

              ]

            : null,

        // =============================================
        // MOVEMENT INFORMATION
        // =============================================

        isMoving,

        movementStatus:

          isMoving === true

            ? "MOVING"

            : isMoving === false

              ? "NO_SIGNIFICANT_MOVEMENT"

              : "UNKNOWN",

        heading:

          validHeading(vehicle.heading) ??

          tracking.heading,

        estimatedSpeedKmh:

          liveMovementSample

            ? tracking.estimatedSpeedKmh

            : null,

        lastMovementAt:

          tracking.lastMovementAt !== null

            ? new Date(
                tracking.lastMovementAt
              ).toISOString()

            : null,

        lastDistanceMeters:
          tracking.lastDistanceMeters,

        observedDistanceMeters:
          tracking.observedDistanceMeters,

        observedDistanceKm:

          tracking.observedDistanceMeters /
          1000,

        // =============================================
        // EXISTING GPS ROUTE HISTORY
        //
        // LiveVehicleMap.jsx consumes routeSegments.
        //
        // Route positions remain actual GPS points.
        // =============================================

        routeHistory:
          tracking.routePoints,

        routePositions:
          tracking.routePoints.map(

            (point) => [

              point.latitude,

              point.longitude,

            ]
          ),

        routeSegments:
          tracking.routeSegments.map(

            (segment) =>

              segment.map(

                (point) => [

                  point.latitude,

                  point.longitude,

                ]
              )
          ),

        routePointCount:
          tracking.routePoints.length,

        routeTruncated:
          tracking.routeTruncated,

      };
    });

  }, [

    rawVehicles,

    trackingByVehicle,

    now,

  ]);

  // =======================================================
  // EXISTING VEHICLES WITH VALID GPS COORDINATES
  // =======================================================

  const locatedVehicles = useMemo(() => {

    return vehicles.filter(
      hasUsableLocation
    );

  }, [vehicles]);

  // =======================================================
  // EXISTING CURRENTLY LIVE VEHICLES
  // =======================================================

  const liveVehicles = useMemo(() => {

    return vehicles.filter(

      (vehicle) =>

        vehicle.trackingStatus ===
        TRACKING_STATUS.LIVE

    );

  }, [vehicles]);

  // =======================================================
  // EXISTING VEHICLES WITH DETECTED MOVEMENT
  // =======================================================

  const movingVehicles = useMemo(() => {

    return vehicles.filter(

      (vehicle) =>

        vehicle.isMoving === true

    );

  }, [vehicles]);

  // =======================================================
  // EXISTING TRACKING SUMMARY
  // =======================================================

  const summary = useMemo(() => {

    return calculateSummary(
      vehicles
    );

  }, [vehicles]);

  // =======================================================
  // EXISTING SELECTED VEHICLE
  // =======================================================

  const selectedVehicle = useMemo(() => {

    if (selectedVehicleId === null) {

      return null;
    }

    return (

      vehicles.find(

        (vehicle) =>

          String(vehicle.vehicleId) ===
          String(selectedVehicleId)

      ) ||

      null

    );

  }, [

    vehicles,

    selectedVehicleId,

  ]);

  // =======================================================
  // EXISTING ROUTE HISTORY BY VEHICLE ID
  // =======================================================

  const routesByVehicle = useMemo(() => {

    const routes = {};

    for (const vehicle of vehicles) {

      routes[
        String(vehicle.vehicleId)
      ] = vehicle.routePositions;
    }

    return routes;

  }, [vehicles]);

  // =======================================================
  // EXISTING SELECT VEHICLE
  //
  // Can be called from the map marker or vehicle table.
  // =======================================================

  const selectVehicle =
    useCallback((vehicleOrId) => {

      const value =

        vehicleOrId &&
        typeof vehicleOrId === "object"

          ? vehicleOrId.vehicleId

          : vehicleOrId;

      const id =
        normalizeId(value);

      if (id === null) {

        setSelectedVehicleId(null);

        setFollowVehicle(false);

        return;
      }

      const exists =
        vehiclesRef.current.some(

          (vehicle) =>

            String(vehicle.vehicleId) === id

        );

      if (!exists) {

        return;
      }

      setSelectedVehicleId(id);

    }, []);

  // =======================================================
  // EXISTING CLEAR SELECTED VEHICLE
  // =======================================================

  const clearSelection =
    useCallback(() => {

      setSelectedVehicleId(null);

      setFollowVehicle(false);

    }, []);

  // =======================================================
  // EXISTING ENABLE FOLLOW-VEHICLE MODE
  //
  // Actual viewport movement is handled by
  // LiveVehicleMap.jsx.
  //
  // This hook only manages selected vehicle and
  // follow-mode state.
  // =======================================================

  const enableFollowVehicle =
    useCallback((vehicleOrId) => {

      const value =

        vehicleOrId &&
        typeof vehicleOrId === "object"

          ? vehicleOrId.vehicleId

          : vehicleOrId;

      const id =

        normalizeId(value) ||

        selectedVehicleId;

      if (!id) {

        return false;
      }

      const vehicle =
        vehiclesRef.current.find(

          (item) =>

            String(item.vehicleId) ===
            String(id)

        );

      if (

        !vehicle ||

        !hasUsableLocation(vehicle)

      ) {

        return false;
      }

      setSelectedVehicleId(id);

      setFollowVehicle(true);

      return true;

    }, [selectedVehicleId]);

  // =======================================================
  // EXISTING DISABLE FOLLOW-VEHICLE MODE
  // =======================================================

  const disableFollowVehicle =
    useCallback(() => {

      setFollowVehicle(false);

    }, []);

  // =======================================================
  // EXISTING STOP FOLLOWING UNAVAILABLE VEHICLE
  //
  // Stop follow mode if the vehicle is removed
  // or no longer has valid GPS coordinates.
  // =======================================================

  useEffect(() => {

    if (

      followVehicle &&

      (

        !selectedVehicle ||

        !hasUsableLocation(
          selectedVehicle
        )

      )

    ) {

      setFollowVehicle(false);
    }

  }, [

    followVehicle,

    selectedVehicle,

  ]);

  // =======================================================
  // UPDATED CLEAR ROUTE HISTORY FOR ONE VEHICLE
  //
  // Only clears local route history.
  //
  // Retains the latest actual vehicle position.
  //
  // An unreliable current GPS point is not used
  // as the starting point of a new route.
  //
  // No database changes.
  // =======================================================

  const clearVehicleRoute =
    useCallback((vehicleId) => {

      const id =
        normalizeId(vehicleId);

      if (!id) {

        return;
      }

      setTrackingByVehicle(

        (previous) => {

          const tracking =
            previous[id];

          if (!tracking) {

            return previous;
          }

          const current =
            tracking.currentPosition;

          const usableStartingPoint =

            current &&

            hasUsableLocation(current) &&

            hasAcceptableAccuracy(current) &&

            !tracking.routeBreakPending &&

            timestampMilliseconds(
              current.timestamp
            ) !== null;

          const startingPoint =
            usableStartingPoint

              ? current

              : null;

          return {

            ...previous,

            [id]: {

              ...tracking,

              observedDistanceMeters: 0,

              routePoints:

                startingPoint

                  ? [startingPoint]

                  : [],

              routeSegments:

                startingPoint

                  ? [[startingPoint]]

                  : [],

              routeTruncated: false,

              routeBreakPending:
                !startingPoint,

            },

          };
        }
      );

    }, []);

  // =======================================================
  // UPDATED CLEAR ALL FRONTEND ROUTE HISTORIES
  //
  // Preserves current vehicle locations.
  //
  // No GPS database records are deleted.
  // =======================================================

  const clearAllRoutes =
    useCallback(() => {

      setTrackingByVehicle(

        (previous) => {

          const next = {};

          for (const [
            id,
            tracking,
          ] of Object.entries(previous)) {

            const current =
              tracking.currentPosition;

            const usableStartingPoint =

              current &&

              hasUsableLocation(current) &&

              hasAcceptableAccuracy(current) &&

              !tracking.routeBreakPending &&

              timestampMilliseconds(
                current.timestamp
              ) !== null;

            const startingPoint =
              usableStartingPoint

                ? current

                : null;

            next[id] = {

              ...tracking,

              observedDistanceMeters: 0,

              routePoints:

                startingPoint

                  ? [startingPoint]

                  : [],

              routeSegments:

                startingPoint

                  ? [[startingPoint]]

                  : [],

              routeTruncated: false,

              routeBreakPending:
                !startingPoint,

            };
          }

          return next;
        }
      );

    }, []);

  // =======================================================
  // EXISTING MANUAL REFRESH
  // =======================================================

  const refreshNow =
    useCallback(() => {

      return refresh({

        manual: true,

      });

    }, [refresh]);

  // =======================================================
  // EXISTING PAUSE AUTOMATIC REFRESH
  //
  // Vehicle positions remain visible.
  //
  // Location ages continue to update while
  // the component remains enabled.
  // =======================================================

  const pauseTracking =
    useCallback(() => {

      setAutoRefresh(false);

    }, []);

  // =======================================================
  // EXISTING RESUME AUTOMATIC REFRESH
  // =======================================================

  const resumeTracking =
    useCallback(() => {

      setAutoRefresh(true);

      return refresh({

        manual: true,

      });

    }, [refresh]);

  // =======================================================
  // EXISTING TOGGLE AUTOMATIC REFRESH
  // =======================================================

  const toggleAutoRefresh =
    useCallback(() => {

      setAutoRefresh(
        (previous) => !previous
      );

    }, []);

  // =======================================================
  // EXISTING CONNECTION INFORMATION
  // =======================================================

  const authorizationFailed =

    errorStatus === 401 ||

    errorStatus === 403;

  const isConnected =

    connectionStatus ===
    "CONNECTED";

  const isStale =

    dataReady &&

    (

      connectionStatus === "DISCONNECTED" ||

      !autoRefresh ||

      !enabled ||

      (

        lastUpdated &&

        now - lastUpdated.getTime() >

          Math.max(

            pollingInterval * 3,

            15000

          )
      )
    );

  const secondsSinceRefresh =

    lastUpdated

      ? Math.max(

          0,

          Math.floor(

            (

              now -
              lastUpdated.getTime()

            ) / 1000

          )
        )

      : null;

  // =======================================================
  // EXISTING RETURN TRACKING STATE AND OPERATIONS
  //
  // All existing public property names preserved.
  //
  // Existing Admin Dashboard consumers do not
  // require changes to their hook integration.
  // =======================================================

  return {

    // ===============================================
    // VEHICLE DATA
    // ===============================================

    vehicles,

    locatedVehicles,

    liveVehicles,

    movingVehicles,

    summary,

    routesByVehicle,

    // ===============================================
    // SELECTED VEHICLE
    // ===============================================

    selectedVehicleId,

    selectedVehicle,

    selectVehicle,

    clearSelection,

    // ===============================================
    // FOLLOW VEHICLE
    // ===============================================

    followVehicle,

    enableFollowVehicle,

    disableFollowVehicle,

    // ===============================================
    // LOADING STATE
    // ===============================================

    loading,

    refreshing,

    dataReady,

    // ===============================================
    // ERROR INFORMATION
    // ===============================================

    error,

    errorStatus,

    authorizationFailed,

    // ===============================================
    // CONNECTION INFORMATION
    // ===============================================

    connectionStatus,

    isConnected,

    isStale: Boolean(isStale),

    lastUpdated,

    secondsSinceRefresh,

    // ===============================================
    // AUTOMATIC REFRESH
    // ===============================================

    autoRefresh,

    refreshInterval:
      pollingInterval,

    refresh:
      refreshNow,

    refreshNow,

    pauseTracking,

    resumeTracking,

    toggleAutoRefresh,

    // ===============================================
    // LOCAL ROUTE HISTORY OPERATIONS
    // ===============================================

    clearVehicleRoute,

    clearAllRoutes,

  };
}

// =========================================================
// EXISTING NAMED EXPORT
// =========================================================

export {
  useAdminVehicleTracking,
};