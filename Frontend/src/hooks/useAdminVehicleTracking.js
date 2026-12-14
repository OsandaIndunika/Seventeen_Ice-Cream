// =========================================================
// useAdminVehicleTracking.js
//
// Seventeen Ice Cream - Admin Live Vehicle Tracking Hook
//
// Supports:
//
// 1. Automatic GPS location retrieval.
// 2. Manual refresh.
// 3. Previous and current vehicle positions.
// 4. Vehicle movement detection.
// 5. Frontend route history.
// 6. Observed travel distance.
// 7. Vehicle selection.
// 8. Follow-vehicle state.
// 9. Live, delayed and offline status.
// 10. Network failure recovery.
// 11. Request cancellation.
// 12. Authentication failure handling.
//
// No database modifications.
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
  // TRACKING SETTINGS
  // =========================================================
  
  // Minimum displacement used to identify apparent movement.
  //
  // Small coordinate changes may be caused by GPS noise.
  
  const MIN_MOVEMENT_METERS =
    8;
  
  // If accuracy is supplied by the backend, use it
  // when deciding whether apparent movement is significant.
  
  const MAX_REASONABLE_ACCURACY_METERS =
    100;
  
  // Stop showing a recent movement indication if
  // no new GPS movement has been received.
  
  const MOVEMENT_TIMEOUT_SECONDS =
    45;
  
  // Maximum gap between GPS samples before
  // beginning a separate route segment.
  
  const MAX_ROUTE_GAP_SECONDS =
    180;
  
  // Update displayed tracking age every second.
  
  const STATUS_REFRESH_INTERVAL =
    1000;
  
  // Minimum allowed polling interval.
  
  const MIN_POLL_INTERVAL =
    1000;
  
  // Maximum allowed polling interval.
  
  const MAX_POLL_INTERVAL =
    60000;
  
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
  // NORMALIZE POLLING INTERVAL
  // =========================================================
  
  function normalizeInterval(value) {
  
    const interval =
      Number(value);
  
    if (
      !Number.isFinite(interval)
    ) {
  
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
  // NORMALIZE VEHICLE ID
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
  // GET TIMESTAMP IN MILLISECONDS
  // =========================================================
  
  function timestampMilliseconds(value) {
  
    if (!value) {
  
      return null;
    }
  
    const timestamp =
      Date.parse(value);
  
    return Number.isFinite(timestamp)
  
      ? timestamp
  
      : null;
  }
  
  // =========================================================
  // CONVERT DEGREES TO RADIANS
  // =========================================================
  
  function toRadians(value) {
  
    return value * Math.PI / 180;
  }
  
  // =========================================================
  // CALCULATE DISTANCE BETWEEN GPS COORDINATES
  //
  // Haversine formula.
  //
  // Returns approximate straight-line distance
  // in metres between two GPS measurements.
  //
  // This is not a road-routing distance.
  // =========================================================
  
  export function calculateDistanceMeters(
    first,
    second
  ) {
  
    if (
      !hasValidLocation(first) ||
      !hasValidLocation(second)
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
  // CALCULATE VEHICLE MOVEMENT DIRECTION
  //
  // Returns approximate bearing in degrees.
  //
  // North = 0
  // East  = 90
  // South = 180
  // West  = 270
  //
  // This is derived from consecutive GPS positions,
  // not a measurement of the vehicle's physical heading.
  // =========================================================
  
  export function calculateBearing(
    first,
    second
  ) {
  
    if (
      !hasValidLocation(first) ||
      !hasValidLocation(second)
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
  // GET MOVEMENT DETECTION THRESHOLD
  //
  // Where GPS accuracy is known, use a more
  // conservative displacement threshold.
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
  // CHECK GPS ACCURACY
  //
  // Missing accuracy does not invalidate an otherwise
  // valid GPS coordinate.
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
  // CALCULATE CURRENT LOCATION AGE
  //
  // Uses the age supplied by the server and elapsed
  // frontend time after receiving that server response.
  //
  // This avoids relying entirely on the administrator's
  // local device clock being synchronized.
  // =========================================================
  
  function calculateLocationAge(
    vehicle,
    now
  ) {
  
    if (
      !hasValidLocation(vehicle) ||
      !vehicle.lastUpdated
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
  // CALCULATE CURRENT TRACKING STATUS
  //
  // Status continues to age even during a temporary
  // network failure.
  //
  // No fake LIVE status is maintained indefinitely.
  // =========================================================
  
  export function calculateTrackingStatus(
    vehicle,
    secondsSinceUpdate
  ) {
  
    if (
      !hasValidLocation(vehicle) ||
  
      !vehicle.lastUpdated ||
  
      secondsSinceUpdate === null ||
  
      !Number.isFinite(secondsSinceUpdate)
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
  // CREATE GPS ROUTE POINT
  //
  // Only actual backend GPS measurements are stored.
  //
  // No predicted or artificially generated route points.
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
  // CREATE EMPTY VEHICLE TRACKING RECORD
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
  
    };
  }
  
  // =========================================================
  // APPEND A GPS ROUTE POINT
  //
  // Route segments prevent drawing a continuous line
  // across a long period of missing GPS measurements.
  //
  // Retain a maximum of MAX_ROUTE_POINTS per vehicle.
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
  // PROCESS A NEW GPS MEASUREMENT
  //
  // Retains:
  //
  // - Previous position.
  // - Current position.
  // - Approximate movement direction.
  // - Observed travel distance.
  // - Frontend route history.
  //
  // Duplicate GPS timestamps are ignored.
  //
  // GPS jitter does not create significant route movement.
  // =========================================================
  
  function processVehicleMeasurement(
    vehicle,
    existingTracking
  ) {
  
    const previousTracking =
  
      existingTracking ||
  
      createEmptyTrackingRecord();
  
    if (
      !hasValidLocation(vehicle) ||
      !vehicle.lastUpdated ||
      vehicle.secondsSinceUpdate === null
    ) {
  
      return {
  
        ...previousTracking,
  
        movementDetected: null,
  
        estimatedSpeedKmh: null,
  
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
  
    // Ignore the same GPS update when the Admin polls
    // faster than the delivery person's GPS transmission.
  
    if (
      previousTimestamp !== null &&
      currentTimestamp <= previousTimestamp
    ) {
  
      return previousTracking;
    }
  
    // First valid GPS position for this vehicle.
  
    if (!previousPoint) {
  
      const route =
        appendRoutePoint(
  
          previousTracking,
  
          currentPoint,
  
          true
        );
  
      return {
  
        ...previousTracking,
  
        ...route,
  
        currentPosition:
          currentPoint,
  
        previousPosition:
          currentPoint,
  
      };
    }
  
    const elapsedSeconds =
  
      previousTimestamp !== null
  
        ? (
            currentTimestamp -
            previousTimestamp
          ) / 1000
  
        : 0;
  
    const distance =
      calculateDistanceMeters(
  
        previousPoint,
  
        currentPoint
      );
  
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
  
    const accurateEnough =
  
      hasAcceptableAccuracy(previousPoint) &&
  
      hasAcceptableAccuracy(currentPoint);
  
    const continuousSample =
  
      elapsedSeconds > 0 &&
  
      elapsedSeconds <=
        MAX_ROUTE_GAP_SECONDS;
  
    const movementDetected =
  
      accurateEnough &&
      continuousSample
  
        ? distance >= movementThreshold
  
        : null;
  
    const routeMovementDetected =
  
      accurateEnough &&
  
      routeDistance >= routeThreshold;
  
    const calculatedHeading =
  
      movementDetected === true
  
        ? calculateBearing(
  
            previousPoint,
  
            currentPoint
          )
  
        : previousTracking.heading;
  
    // Estimated speed derived from GPS displacement.
    //
    // It is not a measured speedometer reading.
  
    const estimatedSpeedKmh =
  
      movementDetected === true &&
      elapsedSeconds > 0
  
        ? (
            distance /
            elapsedSeconds
          ) * 3.6
  
        : movementDetected === false
  
          ? 0
  
          : null;
  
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
  
    const startNewSegment =
  
      !continuousSample ||
  
      routeGapSeconds >
        MAX_ROUTE_GAP_SECONDS ||
  
      !accurateEnough;
  
    let route = {
  
      routePoints:
        previousTracking.routePoints,
  
      routeSegments:
        previousTracking.routeSegments,
  
      routeTruncated:
        previousTracking.routeTruncated,
  
    };
  
    let addedDistance = 0;
  
    if (
      hasAcceptableAccuracy(currentPoint) &&
      (
        startNewSegment ||
        routeMovementDetected
      )
    ) {
  
      route =
        appendRoutePoint(
  
          previousTracking,
  
          currentPoint,
  
          startNewSegment
        );
  
      // Do not calculate distance across missing
      // GPS intervals or unreliable measurements.
  
      if (
        !startNewSegment &&
        routeMovementDetected
      ) {
  
        addedDistance =
          routeDistance;
      }
    }
  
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
  
        vehicle.heading ??
        calculatedHeading,
  
      estimatedSpeedKmh,
  
      lastDistanceMeters:
  
        movementDetected === true
  
          ? distance
  
          : 0,
  
      observedDistanceMeters:
  
        previousTracking.observedDistanceMeters +
  
        addedDistance,
  
    };
  }
  
  // =========================================================
  // CALCULATE TRACKING SUMMARY FROM VEHICLE LIST
  //
  // Avoids requesting /summary separately on every poll.
  //
  // Summary counts and map markers use the same
  // vehicle location response.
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
  
      if (hasValidLocation(vehicle)) {
  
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
  // =========================================================
  
  export default function useAdminVehicleTracking({
  
    enabled = true,
  
    refreshInterval =
      VEHICLE_TRACKING_REFRESH_INTERVAL,
  
    pauseWhenHidden = true,
  
  } = {}) {
  
    // =======================================================
    // TRACKING DATA
    // =======================================================
  
    const [rawVehicles, setRawVehicles] =
      useState([]);
  
    const [trackingByVehicle, setTrackingByVehicle] =
      useState({});
  
    // =======================================================
    // LOADING AND CONNECTION STATES
    // =======================================================
  
    const [loading, setLoading] =
      useState(Boolean(enabled));
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [errorStatus, setErrorStatus] =
      useState(null);
  
    const [lastUpdated, setLastUpdated] =
      useState(null);
  
    const [dataReady, setDataReady] =
      useState(false);
  
    const [connectionStatus, setConnectionStatus] =
      useState(
  
        enabled
  
          ? "CONNECTING"
  
          : "PAUSED"
      );
  
    // =======================================================
    // AUTOMATIC POLLING STATE
    // =======================================================
  
    const [autoRefresh, setAutoRefresh] =
      useState(true);
  
    // =======================================================
    // VEHICLE SELECTION
    // =======================================================
  
    const [selectedVehicleId, setSelectedVehicleId] =
      useState(null);
  
    const [followVehicle, setFollowVehicle] =
      useState(false);
  
    // =======================================================
    // CURRENT TIME
    //
    // Refresh location age and movement status every second.
    // =======================================================
  
    const [now, setNow] =
      useState(Date.now());
  
    // =======================================================
    // REQUEST PROTECTION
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
    // NORMALIZED POLLING INTERVAL
    // =======================================================
  
    const pollingInterval =
      normalizeInterval(
        refreshInterval
      );
  
    // =======================================================
    // CLEAR PROTECTED TRACKING DATA
    //
    // Called when authorization is lost.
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
    // LOAD CURRENT DELIVERY VEHICLE LOCATIONS
    //
    // Prevents overlapping requests.
    //
    // Returns true after a successful refresh.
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
  
          // Do not start duplicate requests.
  
          if (requestRef.current) {
  
            return false;
          }
  
          // Authentication failures stop automatic polling.
          //
          // An explicit manual refresh can retry after
          // the user restores valid authentication.
  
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
  
            const result =
              await getVehicleLocations({
  
                signal:
                  controller.signal,
  
              });
  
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
  
            const receivedAt =
              Date.now();
  
            // ===============================================
            // PREVENT OLDER GPS POSITIONS FROM REPLACING
            // A NEWER POSITION ALREADY RECEIVED
            // ===============================================
  
            const previousVehicles =
              new Map(
  
                vehiclesRef.current.map(
  
                  (vehicle) => [
  
                    String(vehicle.vehicleId),
  
                    vehicle,
  
                  ]
                )
              );
  
            const nextVehicles =
              result.map((vehicle) => {
  
                const previous =
                  previousVehicles.get(
  
                    String(vehicle.vehicleId)
  
                  );
  
                const incomingTimestamp =
                  timestampMilliseconds(
                    vehicle.lastUpdated
                  );
  
                const previousTimestamp =
                  timestampMilliseconds(
                    previous?.lastUpdated
                  );
  
                if (
  
                  previous &&
  
                  incomingTimestamp !== null &&
  
                  previousTimestamp !== null &&
  
                  incomingTimestamp <
                    previousTimestamp
  
                ) {
  
                  return previous;
                }
  
                return {
  
                  ...vehicle,
  
                  receivedAt,
  
                  serverSecondsSinceUpdate:
                    vehicle.secondsSinceUpdate,
  
                };
              });
  
            vehiclesRef.current =
              nextVehicles;
  
            // ===============================================
            // STORE PREVIOUS AND CURRENT GPS POSITIONS
            //
            // Also records travelled route points.
            // ===============================================
  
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
  
            // ===============================================
            // PRESERVE SELECTED VEHICLE
            //
            // Clear selection only if the vehicle is no
            // longer present in the returned vehicle list.
            // ===============================================
  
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
  
            const status =
              err?.status ?? 0;
  
            setError(
  
              errorMessage(
  
                err,
  
                "Unable to refresh delivery vehicle locations."
  
              )
            );
  
            setErrorStatus(status);
  
            // ===============================================
            // AUTHENTICATION / AUTHORIZATION FAILURE
            //
            // Clear protected vehicle locations and routes.
            //
            // Stop automatic polling until manual retry
            // or a new authenticated component mount.
            // ===============================================
  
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
  
              // Retain the last known positions during
              // temporary connection failures.
  
              setConnectionStatus(
                "DISCONNECTED"
              );
            }
  
            return false;
  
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
        },
  
        [
  
          enabled,
  
          clearTrackingData,
  
        ]
      );
  
    // =======================================================
    // INITIAL COMPONENT MOUNT
    //
    // Starts initial retrieval when tracking is enabled.
    //
    // Cancels pending requests on unmount.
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
    // AUTOMATIC GPS POLLING
    //
    // Default interval:
    //
    // 3000 milliseconds.
    //
    // Skip polling when the document is hidden,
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
    // REFRESH WHEN ADMIN RETURNS TO THE BROWSER TAB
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
    // UPDATE TRACKING AGE EVERY SECOND
    //
    // No additional backend request is performed here.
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
    // DERIVE CURRENT VEHICLE INFORMATION
    //
    // Includes current and previous GPS coordinates.
    //
    // Tracking ages continue to update even when
    // the backend connection fails temporarily.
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
            hasValidLocation(vehicle),
  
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
  
            hasValidLocation(vehicle)
  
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
  
            vehicle.heading ??
  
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
          // GPS ROUTE HISTORY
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
    // VEHICLES WITH VALID GPS COORDINATES
    //
    // Used by LiveVehicleMap.jsx.
    // =======================================================
  
    const locatedVehicles = useMemo(() => {
  
      return vehicles.filter(
  
        hasValidLocation
  
      );
  
    }, [vehicles]);
  
    // =======================================================
    // CURRENTLY LIVE VEHICLES
    // =======================================================
  
    const liveVehicles = useMemo(() => {
  
      return vehicles.filter(
  
        (vehicle) =>
  
          vehicle.trackingStatus ===
          TRACKING_STATUS.LIVE
  
      );
  
    }, [vehicles]);
  
    // =======================================================
    // VEHICLES WITH DETECTED MOVEMENT
    // =======================================================
  
    const movingVehicles = useMemo(() => {
  
      return vehicles.filter(
  
        (vehicle) =>
          vehicle.isMoving === true
  
      );
  
    }, [vehicles]);
  
    // =======================================================
    // TRACKING SUMMARY
    //
    // Calculated from the same current location list.
    // =======================================================
  
    const summary = useMemo(() => {
  
      return calculateSummary(
        vehicles
      );
  
    }, [vehicles]);
  
    // =======================================================
    // SELECTED VEHICLE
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
    // ROUTE HISTORY BY VEHICLE ID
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
    // SELECT VEHICLE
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
    // CLEAR SELECTED VEHICLE
    // =======================================================
  
    const clearSelection =
      useCallback(() => {
  
        setSelectedVehicleId(null);
  
        setFollowVehicle(false);
  
      }, []);
  
    // =======================================================
    // ENABLE OR DISABLE FOLLOW-VEHICLE MODE
    //
    // The actual map movement will be implemented in
    // LiveVehicleMap.jsx.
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
          !hasValidLocation(vehicle)
        ) {
  
          return false;
        }
  
        setSelectedVehicleId(id);
  
        setFollowVehicle(true);
  
        return true;
  
      }, [selectedVehicleId]);
  
    const disableFollowVehicle =
      useCallback(() => {
  
        setFollowVehicle(false);
  
      }, []);
  
    // Stop following if the selected vehicle is no longer
    // available or no longer has valid coordinates.
  
    useEffect(() => {
  
      if (
  
        followVehicle &&
  
        (
          !selectedVehicle ||
  
          !hasValidLocation(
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
    // CLEAR ROUTE HISTORY FOR ONE VEHICLE
    //
    // Only clears local frontend history.
    //
    // Does not delete or update database records.
    //
    // Retains the latest actual GPS position.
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
  
            return {
  
              ...previous,
  
              [id]: {
  
                ...tracking,
  
                observedDistanceMeters: 0,
  
                routePoints:
  
                  current
  
                    ? [current]
  
                    : [],
  
                routeSegments:
  
                  current
  
                    ? [[current]]
  
                    : [],
  
                routeTruncated: false,
  
              },
  
            };
          }
        );
  
      }, []);
  
    // =======================================================
    // CLEAR ALL FRONTEND ROUTE HISTORIES
    //
    // Database GPS records remain unchanged.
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
  
              next[id] = {
  
                ...tracking,
  
                observedDistanceMeters: 0,
  
                routePoints:
  
                  current
  
                    ? [current]
  
                    : [],
  
                routeSegments:
  
                  current
  
                    ? [[current]]
  
                    : [],
  
                routeTruncated: false,
  
              };
            }
  
            return next;
          }
        );
  
      }, []);
  
    // =======================================================
    // MANUAL REFRESH
    // =======================================================
  
    const refreshNow =
      useCallback(() => {
  
        return refresh({
  
          manual: true,
  
        });
  
      }, [refresh]);
  
    // =======================================================
    // PAUSE AUTOMATIC REFRESH
    //
    // Existing vehicle positions remain visible.
    // Location ages continue to update.
    // =======================================================
  
    const pauseTracking =
      useCallback(() => {
  
        setAutoRefresh(false);
  
      }, []);
  
    // =======================================================
    // RESUME AUTOMATIC REFRESH
    // =======================================================
  
    const resumeTracking =
      useCallback(() => {
  
        setAutoRefresh(true);
  
        return refresh({
  
          manual: true,
  
        });
  
      }, [refresh]);
  
    // =======================================================
    // TOGGLE AUTOMATIC REFRESH
    // =======================================================
  
    const toggleAutoRefresh =
      useCallback(() => {
  
        setAutoRefresh(
          (previous) => !previous
        );
  
      }, []);
  
    // =======================================================
    // CONNECTION INFORMATION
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
    // RETURN TRACKING STATE AND OPERATIONS
    //
    // Used by:
    //
    // AdminVehicleTracking.jsx
    // LiveVehicleMap.jsx
    // VehicleTrackingSummary.jsx
    // VehicleTrackingTable.jsx
    // VehicleTrackingDetails.jsx
    // =======================================================
  
    return {
  
      // Vehicle data.
  
      vehicles,
  
      locatedVehicles,
  
      liveVehicles,
  
      movingVehicles,
  
      summary,
  
      routesByVehicle,
  
      // Selected vehicle.
  
      selectedVehicleId,
  
      selectedVehicle,
  
      selectVehicle,
  
      clearSelection,
  
      // Follow vehicle.
  
      followVehicle,
  
      enableFollowVehicle,
  
      disableFollowVehicle,
  
      // Loading state.
  
      loading,
  
      refreshing,
  
      dataReady,
  
      // Error information.
  
      error,
  
      errorStatus,
  
      authorizationFailed,
  
      // Connection information.
  
      connectionStatus,
  
      isConnected,
  
      isStale: Boolean(isStale),
  
      lastUpdated,
  
      secondsSinceRefresh,
  
      // Automatic refresh.
  
      autoRefresh,
  
      refreshInterval:
        pollingInterval,
  
      refresh:
        refreshNow,
  
      refreshNow,
  
      pauseTracking,
  
      resumeTracking,
  
      toggleAutoRefresh,
  
      // Local route history operations.
  
      clearVehicleRoute,
  
      clearAllRoutes,
  
    };
  }
  
  // =========================================================
  // NAMED EXPORT
  // =========================================================
  
  export {
    useAdminVehicleTracking,
  };