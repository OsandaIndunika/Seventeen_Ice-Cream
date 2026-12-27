import {
    useEffect,
    useMemo,
    useState,
  } from "react";
  
  import L from "leaflet";
  
  import {
    Polyline,
  } from "react-leaflet";
  
  import {
    normalizeDeliveryVehicleNumber,
    readDeliveryVehicleLocation,
  } from "./LiveDeliveryVehicleMarker";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  // Prevent unbounded growth of the in-memory
  // vehicle route.
  
  const MAX_TRAIL_POINTS = 2000;
  
  // Ignore small coordinate changes that may
  // originate from GPS jitter.
  
  const MIN_MOVEMENT_METRES = 8;
  
  // Ignore GPS fixes with very poor reported
  // horizontal accuracy.
  
  const MAX_ACCEPTABLE_ACCURACY_METRES = 100;
  
  // Break the trail after a long interruption.
  
  const MAX_GPS_GAP_MS = 60000;
  
  // Avoid displaying an unrealistic straight line
  // between consecutive distant GPS readings.
  
  const MAX_OBSERVED_SPEED_KMH = 180;
  
  // =====================================================
  // CREATE EMPTY TRAIL
  // =====================================================
  
  function emptyTrail() {
    return {
      segments: [],
  
      lastFix: null,
    };
  }
  
  // =====================================================
  // CALCULATE GEOGRAPHIC DISTANCE
  // =====================================================
  
  function distanceBetween(first, second) {
    return L.latLng(
      first.latitude,
      first.longitude
    ).distanceTo(
      L.latLng(
        second.latitude,
        second.longitude
      )
    );
  }
  
  // =====================================================
  // COUNT ALL RECORDED TRAIL POINTS
  // =====================================================
  
  function countPoints(segments) {
    return segments.reduce(
      (total, segment) =>
        total + segment.length,
      0
    );
  }
  
  // =====================================================
  // LIMIT TRAIL SIZE
  //
  // Remove the oldest points first.
  //
  // Separate path segments remain separate,
  // preventing a false connection across GPS gaps.
  // =====================================================
  
  function trimTrail(
    segments,
    maxPoints
  ) {
    const total =
      countPoints(segments);
  
    if (total <= maxPoints) {
      return segments;
    }
  
    let remainingToRemove =
      total - maxPoints;
  
    const result = [];
  
    for (const segment of segments) {
      if (
        remainingToRemove >=
        segment.length
      ) {
        remainingToRemove -=
          segment.length;
  
        continue;
      }
  
      if (remainingToRemove > 0) {
        result.push(
          segment.slice(
            remainingToRemove
          )
        );
  
        remainingToRemove = 0;
      } else {
        result.push(segment);
      }
    }
  
    return result;
  }
  
  // =====================================================
  // VALIDATE FIX FOR ROUTE RECORDING
  //
  // The vehicle marker may show its latest
  // available location even when GPS accuracy
  // is poor.
  //
  // The observed route applies stricter filtering
  // to avoid misleading path segments.
  // =====================================================
  
  function acceptableTrailFix(
    fix,
    maxAccuracy
  ) {
    if (!fix) {
      return false;
    }
  
    // Timestamps are required to detect GPS gaps
    // and reject out-of-order readings.
  
    if (fix.timestamp === null) {
      return false;
    }
  
    // Do not record a reading with a timestamp
    // substantially ahead of the device clock.
  
    if (
      fix.timestamp >
      Date.now() + 60000
    ) {
      return false;
    }
  
    // Accuracy may be unavailable.
    // Never substitute an artificial accuracy.
  
    if (
      fix.accuracy !== null &&
      fix.accuracy > maxAccuracy
    ) {
      return false;
    }
  
    return true;
  }
  
  // =====================================================
  // CREATE NEW PATH SEGMENT
  //
  // Used for:
  //
  // - First GPS reading.
  // - Long GPS interruption.
  // - Large coordinate jump.
  // - New independently observed path.
  // =====================================================
  
  function startSegment(
    segments,
    fix
  ) {
    return [
      ...segments,
  
      [
        [
          fix.latitude,
          fix.longitude,
        ],
      ],
    ];
  }
  
  // =====================================================
  // APPEND GPS FIX
  // =====================================================
  
  function appendGpsFix(
    previous,
    fix,
    options
  ) {
    const {
      minMovementMetres,
  
      maxGapMs,
  
      maxObservedSpeedKmh,
  
      maxPoints,
    } = options;
  
    // ==========================================
    // FIRST ACCEPTED GPS READING
    // ==========================================
  
    if (
      !previous.lastFix ||
      previous.segments.length === 0
    ) {
      return {
        segments: startSegment(
          [],
          fix
        ),
  
        lastFix: fix,
      };
    }
  
    const lastFix =
      previous.lastFix;
  
    // ==========================================
    // IGNORE DUPLICATE OR OUTDATED GPS READINGS
    // ==========================================
  
    if (
      fix.timestamp <=
      lastFix.timestamp
    ) {
      return previous;
    }
  
    const elapsedMs =
      fix.timestamp -
      lastFix.timestamp;
  
    // ==========================================
    // MEASURE MOVEMENT BETWEEN GPS OBSERVATIONS
    // ==========================================
  
    const observedDistance =
      distanceBetween(
        lastFix,
        fix
      );
  
    const elapsedSeconds =
      elapsedMs / 1000;
  
    const apparentSpeedKmh =
      elapsedSeconds > 0
        ? (
            observedDistance /
            elapsedSeconds
          ) * 3.6
        : 0;
  
    // ==========================================
    // SPLIT TRAIL WHEN GPS SIGNAL WAS INTERRUPTED
    //
    // Also separate unrealistic position jumps.
    //
    // No artificial route is drawn across a
    // period without reliable observations.
    // ==========================================
  
    const longGap =
      elapsedMs > maxGapMs;
  
    const unrealisticJump =
      observedDistance >
        minMovementMetres &&
      apparentSpeedKmh >
        maxObservedSpeedKmh;
  
    const longitudeBoundaryCrossing =
      Math.abs(
        fix.longitude -
        lastFix.longitude
      ) > 180;
  
    if (
      longGap ||
      unrealisticJump ||
      longitudeBoundaryCrossing
    ) {
      return {
        segments: trimTrail(
          startSegment(
            previous.segments,
            fix
          ),
          maxPoints
        ),
  
        lastFix: fix,
      };
    }
  
    // ==========================================
    // FIND LAST DRAWN POSITION
    //
    // Compare against the last displayed point
    // rather than only the latest GPS reading.
    //
    // Small continuous movements can therefore
    // accumulate until the movement threshold
    // is reached.
    // ==========================================
  
    const lastSegment =
      previous.segments[
        previous.segments.length - 1
      ];
  
    const lastDrawnPosition =
      lastSegment[
        lastSegment.length - 1
      ];
  
    const distanceFromLastDrawn =
      L.latLng(
        lastDrawnPosition
      ).distanceTo(
        L.latLng(
          fix.latitude,
          fix.longitude
        )
      );
  
    // ==========================================
    // FILTER SMALL MOVEMENTS
    //
    // The most recent observation is retained
    // even when no new line point is necessary.
    // ==========================================
  
    if (
      distanceFromLastDrawn <
      minMovementMetres
    ) {
      return {
        segments: previous.segments,
  
        lastFix: fix,
      };
    }
  
    // ==========================================
    // APPEND ACCEPTED ROUTE POSITION
    // ==========================================
  
    const nextSegment = [
      ...lastSegment,
  
      [
        fix.latitude,
  
        fix.longitude,
      ],
    ];
  
    const nextSegments = [
      ...previous.segments.slice(0, -1),
  
      nextSegment,
    ];
  
    return {
      segments: trimTrail(
        nextSegments,
        maxPoints
      ),
  
      lastFix: fix,
    };
  }
  
  // =====================================================
  // INTERNAL TRAIL RECORDER
  //
  // This component remains mounted when the trail
  // is hidden so that GPS observations continue
  // to be collected.
  //
  // It is remounted when the vehicle or tracking
  // session changes.
  // =====================================================
  
  function TrailRecorder({
  
    location,
  
    vehicleNumber,
  
    visible,
  
    color,
  
    weight,
  
    opacity,
  
    minMovementMetres,
  
    maxAccuracyMetres,
  
    maxGapMs,
  
    maxObservedSpeedKmh,
  
    maxPoints,
  
  }) {
    const [trail, setTrail] =
      useState(emptyTrail);
  
    const fix = useMemo(
      () =>
        readDeliveryVehicleLocation(
          location,
          vehicleNumber
        ),
      [location, vehicleNumber]
    );
  
    // ===================================================
    // RECORD EACH ACCEPTED GPS OBSERVATION
    // ===================================================
  
    useEffect(() => {
      if (
        !acceptableTrailFix(
          fix,
          maxAccuracyMetres
        )
      ) {
        return;
      }
  
      setTrail((previous) =>
        appendGpsFix(
          previous,
          fix,
          {
            minMovementMetres,
  
            maxGapMs,
  
            maxObservedSpeedKmh,
  
            maxPoints,
          }
        )
      );
    }, [
  
      fix,
  
      minMovementMetres,
  
      maxAccuracyMetres,
  
      maxGapMs,
  
      maxObservedSpeedKmh,
  
      maxPoints,
  
    ]);
  
    // ===================================================
    // RENDER OPTIONS
    // ===================================================
  
    const pathOptions = useMemo(
      () => ({
        color,
  
        weight,
  
        opacity,
  
        lineCap: "round",
  
        lineJoin: "round",
      }),
      [color, weight, opacity]
    );
  
    // ===================================================
    // ONLY RENDER COMPLETE LINE SEGMENTS
    //
    // A single point does not establish a travelled
    // route and therefore should not display a line.
    // ===================================================
  
    const drawableSegments = useMemo(
      () =>
        trail.segments.filter(
          (segment) =>
            segment.length >= 2
        ),
  
      [trail.segments]
    );
  
    if (
      !visible ||
      drawableSegments.length === 0
    ) {
      return null;
    }
  
    return (
  
      <Polyline
  
        positions={drawableSegments}
  
        pathOptions={pathOptions}
  
        interactive={false}
  
        bubblingMouseEvents={false}
  
        smoothFactor={1}
  
      />
  
    );
  }
  
  // =====================================================
  // MAIN DELIVERY VEHICLE TRAIL COMPONENT
  //
  // Mount inside the existing Shop Visit Location Map.
  //
  // No additional GPS watcher.
  //
  // No backend API call.
  //
  // No database writes.
  //
  // This component maintains its trail in memory.
  // =====================================================
  
  export default function DeliveryVehicleTrail({
  
    location = null,
  
    vehicleNumber = "",
  
    trackingActive = false,
  
    trackingSessionKey = "",
  
    visible = true,
  
    color = "#17A778",
  
    weight = 5,
  
    opacity = 0.85,
  
    minMovementMetres = MIN_MOVEMENT_METRES,
  
    maxAccuracyMetres =
      MAX_ACCEPTABLE_ACCURACY_METRES,
  
    maxGapMs = MAX_GPS_GAP_MS,
  
    maxObservedSpeedKmh =
      MAX_OBSERVED_SPEED_KMH,
  
    maxPoints = MAX_TRAIL_POINTS,
  
  }) {
    const normalizedVehicle =
      normalizeDeliveryVehicleNumber(
        vehicleNumber
      );
  
    // Stopping tracking unmounts the recorder
    // and clears the local trail.
  
    if (
      !trackingActive ||
      !normalizedVehicle
    ) {
      return null;
    }
  
    const safeMaxPoints =
      Number.isFinite(maxPoints)
        ? Math.max(
            2,
            Math.floor(maxPoints)
          )
        : MAX_TRAIL_POINTS;
  
    return (
  
      <TrailRecorder
  
        key={`${normalizedVehicle}:${trackingSessionKey}`}
  
        location={location}
  
        vehicleNumber={normalizedVehicle}
  
        visible={visible}
  
        color={color}
  
        weight={weight}
  
        opacity={opacity}
  
        minMovementMetres={minMovementMetres}
  
        maxAccuracyMetres={maxAccuracyMetres}
  
        maxGapMs={maxGapMs}
  
        maxObservedSpeedKmh={
          maxObservedSpeedKmh
        }
  
        maxPoints={safeMaxPoints}
  
      />
  
    );
  }