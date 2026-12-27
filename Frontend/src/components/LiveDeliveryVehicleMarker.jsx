import {
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import L from "leaflet";
  
  import {
    Marker,
    Popup,
    Circle,
    Tooltip,
  } from "react-leaflet";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const DEFAULT_ANIMATION_DURATION = 1500;
  
  const DEFAULT_STALE_AFTER_MS = 30000;
  
  const MAX_ANIMATION_DISTANCE_METRES = 1000;
  
  const GPS_STATUS_CHECK_INTERVAL = 5000;
  
  // =====================================================
  // NORMALIZE VEHICLE NUMBER
  // =====================================================
  
  export function normalizeDeliveryVehicleNumber(value) {
    return String(value ?? "")
      .trim()
      .toUpperCase();
  }
  
  // =====================================================
  // SAFE NUMERIC VALUE
  //
  // Missing values remain null.
  // Do not convert null or empty strings into zero.
  // =====================================================
  
  function finiteNumber(value) {
    if (
      value === null ||
      value === undefined ||
      (
        typeof value !== "number" &&
        typeof value !== "string"
      ) ||
      String(value).trim() === ""
    ) {
      return null;
    }
  
    const number = Number(value);
  
    return Number.isFinite(number)
      ? number
      : null;
  }
  
  // =====================================================
  // GPS TIMESTAMP
  //
  // Supports:
  // - ISO date-time string.
  // - JavaScript Date.
  // - Epoch milliseconds.
  //
  // Never generates a replacement timestamp
  // for a missing GPS reading.
  // =====================================================
  
  function readTimestamp(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }
  
    const timestamp =
      typeof value === "number"
        ? value
        : new Date(value).getTime();
  
    if (
      !Number.isFinite(timestamp) ||
      timestamp <= 0 ||
      Number.isNaN(new Date(timestamp).getTime())
    ) {
      return null;
    }
  
    return timestamp;
  }
  
  // =====================================================
  // READ AND VALIDATE LIVE VEHICLE LOCATION
  //
  // Expected frontend location:
  //
  // {
  //   latitude,
  //   longitude,
  //   accuracy,
  //   speedKmh,
  //   heading,
  //   timestamp,
  //   vehicleNumber
  // }
  //
  // vehicleNumber in the location object is optional,
  // but is recommended to prevent displaying an old
  // vehicle's location after changing vehicles.
  // =====================================================
  
  export function readDeliveryVehicleLocation(
    location,
    vehicleNumber
  ) {
    const selectedNumber =
      normalizeDeliveryVehicleNumber(
        vehicleNumber
      );
  
    if (!location || !selectedNumber) {
      return null;
    }
  
    const reportedVehicleNumber =
      normalizeDeliveryVehicleNumber(
        location.vehicleNumber
      );
  
    if (
      reportedVehicleNumber &&
      reportedVehicleNumber !== selectedNumber
    ) {
      return null;
    }
  
    const latitude =
      finiteNumber(location.latitude);
  
    const longitude =
      finiteNumber(location.longitude);
  
    if (
      latitude === null ||
      longitude === null ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null;
    }
  
    const rawAccuracy =
      finiteNumber(location.accuracy);
  
    const rawSpeedKmh =
      finiteNumber(location.speedKmh);
  
    const rawHeading =
      finiteNumber(location.heading);
  
    return {
      vehicleNumber: selectedNumber,
  
      latitude,
  
      longitude,
  
      accuracy:
        rawAccuracy !== null &&
        rawAccuracy >= 0
          ? rawAccuracy
          : null,
  
      speedKmh:
        rawSpeedKmh !== null &&
        rawSpeedKmh >= 0
          ? rawSpeedKmh
          : null,
  
      heading:
        rawHeading !== null &&
        rawHeading >= 0 &&
        rawHeading < 360
          ? rawHeading
          : null,
  
      timestamp: readTimestamp(
        location.timestamp
      ),
    };
  }
  
  // =====================================================
  // GPS STATUS
  //
  // LIVE means a recent GPS observation exists.
  // It does not mean the vehicle is moving.
  //
  // DELAYED means the latest observation is old.
  //
  // UNKNOWN means its capture time is unavailable.
  // =====================================================
  
  export function getDeliveryGpsStatus(
    fix,
    trackingActive,
    now,
    staleAfterMs = DEFAULT_STALE_AFTER_MS
  ) {
    if (!trackingActive) {
      return "STOPPED";
    }
  
    if (!fix) {
      return "WAITING";
    }
  
    if (
      fix.timestamp === null ||
      fix.timestamp > now + 60000
    ) {
      return "UNKNOWN";
    }
  
    return now - fix.timestamp > staleAfterMs
      ? "DELAYED"
      : "LIVE";
  }
  
  // =====================================================
  // LOCAL GPS STATUS CLOCK
  //
  // This timer does not request GPS positions,
  // call the backend or upload location information.
  //
  // It only updates the age of the latest GPS fix.
  // =====================================================
  
  export function useDeliveryGpsStatus(
    fix,
    trackingActive,
    staleAfterMs = DEFAULT_STALE_AFTER_MS
  ) {
    const [now, setNow] = useState(
      () => Date.now()
    );
  
    useEffect(() => {
      if (!trackingActive) {
        return undefined;
      }
  
      setNow(Date.now());
  
      const intervalId = window.setInterval(
        () => setNow(Date.now()),
        GPS_STATUS_CHECK_INTERVAL
      );
  
      return () => {
        window.clearInterval(intervalId);
      };
    }, [trackingActive]);
  
    return {
      now,
  
      status: getDeliveryGpsStatus(
        fix,
        trackingActive,
        now,
        staleAfterMs
      ),
    };
  }
  
  // =====================================================
  // CREATE DELIVERY VEHICLE ICON
  //
  // Static HTML only.
  // No customer-supplied information is inserted
  // into the Leaflet icon HTML.
  // =====================================================
  
  function createDeliveryVehicleIcon(status) {
    const live = status === "LIVE";
  
    const background =
      live ? "#17A778" : "#D97706";
  
    const shadow =
      live
        ? "rgba(23,167,120,0.28)"
        : "rgba(217,119,6,0.25)";
  
    return L.divIcon({
      className: "live-delivery-vehicle-marker",
  
      html: `
        <div style="
          position: relative;
          width: 46px;
          height: 46px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: ${background};
          border: 3px solid #FFFFFF;
          box-shadow:
            0 0 0 6px ${shadow},
            0 5px 15px rgba(15,23,42,0.22);
        ">
          <span
            aria-hidden="true"
            style="
              font-size: 25px;
              line-height: 1;
            "
          >
            🚚
          </span>
        </div>
      `,
  
      iconSize: [46, 46],
  
      iconAnchor: [23, 23],
  
      popupAnchor: [0, -25],
  
      tooltipAnchor: [0, 28],
    });
  }
  
  // =====================================================
  // FORMAT GPS INFORMATION
  // =====================================================
  
  function formatGpsTime(timestamp) {
    if (timestamp === null) {
      return "Unavailable";
    }
  
    return new Date(timestamp).toLocaleString(
      "en-GB",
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
  
  function formatGpsAge(timestamp, now) {
    if (timestamp === null) {
      return "Unavailable";
    }
  
    const seconds = Math.max(
      0,
      Math.floor((now - timestamp) / 1000)
    );
  
    if (seconds < 60) {
      return `${seconds} seconds ago`;
    }
  
    const minutes = Math.floor(
      seconds / 60
    );
  
    if (minutes < 60) {
      return `${minutes} minute${
        minutes === 1 ? "" : "s"
      } ago`;
    }
  
    const hours = Math.floor(minutes / 60);
  
    return `${hours} hour${
      hours === 1 ? "" : "s"
    } ago`;
  }
  
  function gpsStatusLabel(status) {
    switch (status) {
      case "LIVE":
        return "Live GPS";
  
      case "DELAYED":
        return "Delayed GPS";
  
      case "STOPPED":
        return "Tracking stopped";
  
      case "WAITING":
        return "Waiting for GPS";
  
      default:
        return "GPS time unavailable";
    }
  }
  
  function formatHeading(heading) {
    if (heading === null) {
      return "Unavailable";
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
      Math.round(heading / 45) % 8;
  
    return `${Math.round(heading)}° (${directions[index]})`;
  }
  
  // =====================================================
  // ANIMATE EXISTING LEAFLET MARKER
  //
  // Animate only between actual received GPS positions.
  //
  // Does not predict future movement.
  //
  // Does not generate artificial vehicle coordinates
  // for upload to the backend.
  // =====================================================
  
  function animateMarker(
    marker,
    destination,
    duration
  ) {
    const initial =
      marker.getLatLng();
  
    const target = L.latLng(
      destination[0],
      destination[1]
    );
  
    const distance =
      initial.distanceTo(target);
  
    // Do not animate a large GPS jump or a
    // coordinate crossing the longitude boundary.
  
    if (
      distance < 0.5 ||
      distance > MAX_ANIMATION_DISTANCE_METRES ||
      Math.abs(
        initial.lng - target.lng
      ) > 180 ||
      duration <= 0
    ) {
      marker.setLatLng(target);
  
      return () => {};
    }
  
    let startTime = null;
  
    let frameId = null;
  
    let cancelled = false;
  
    function frame(time) {
      if (cancelled) {
        return;
      }
  
      if (startTime === null) {
        startTime = time;
      }
  
      const progress = Math.min(
        (time - startTime) / duration,
        1
      );
  
      // Smooth ease-in / ease-out interpolation.
  
      const eased =
        progress *
        progress *
        (3 - 2 * progress);
  
      const nextLatitude =
        initial.lat +
        (target.lat - initial.lat) * eased;
  
      const nextLongitude =
        initial.lng +
        (target.lng - initial.lng) * eased;
  
      marker.setLatLng([
        nextLatitude,
        nextLongitude,
      ]);
  
      if (progress < 1) {
        frameId =
          window.requestAnimationFrame(frame);
      } else {
        marker.setLatLng(target);
  
        frameId = null;
      }
    }
  
    frameId =
      window.requestAnimationFrame(frame);
  
    return () => {
      cancelled = true;
  
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }
  
  // =====================================================
  // VEHICLE MARKER INSTANCE
  //
  // The initial Marker position remains stable.
  //
  // Subsequent position updates are applied directly
  // to the Leaflet marker instance so React Leaflet
  // does not jump to the destination before animation.
  // =====================================================
  
  function AnimatedDeliveryMarker({
    fix,
    status,
    now,
    animationDuration,
    staleAfterMs,
    showAccuracy,
    showLabel,
  }) {
    const markerRef = useRef(null);
  
    const cancelAnimationRef =
      useRef(null);
  
    const previousTimestampRef =
      useRef(fix.timestamp);
  
    const initialPosition = useRef([
      fix.latitude,
      fix.longitude,
    ]);
  
    const icon = useMemo(
      () => createDeliveryVehicleIcon(status),
      [status]
    );
  
    const actualPosition = useMemo(
      () => [
        fix.latitude,
        fix.longitude,
      ],
      [fix.latitude, fix.longitude]
    );
  
    // ===================================================
    // MOVE THE EXISTING MARKER
    // ===================================================
  
    useEffect(() => {
      const marker = markerRef.current;
  
      if (!marker) {
        return undefined;
      }
  
      cancelAnimationRef.current?.();
  
      cancelAnimationRef.current = null;
  
      const previousTimestamp =
        previousTimestampRef.current;
  
      const timestamp = fix.timestamp;
  
      // Ignore an outdated GPS observation.
  
      if (
        timestamp !== null &&
        previousTimestamp !== null &&
        timestamp < previousTimestamp
      ) {
        return undefined;
      }
  
      const receivedRecently =
        timestamp !== null &&
        Date.now() - timestamp <= staleAfterMs;
  
      const continuousReading =
        timestamp !== null &&
        previousTimestamp !== null &&
        timestamp >= previousTimestamp &&
        timestamp - previousTimestamp <= staleAfterMs;
  
      const reducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
  
      previousTimestampRef.current =
        timestamp;
  
      const destination = [
        fix.latitude,
        fix.longitude,
      ];
  
      if (
        receivedRecently &&
        continuousReading &&
        !reducedMotion
      ) {
        cancelAnimationRef.current =
          animateMarker(
            marker,
            destination,
            animationDuration
          );
      } else {
        // For old readings or long GPS gaps,
        // display the received position directly.
  
        marker.setLatLng(destination);
      }
  
      return () => {
        cancelAnimationRef.current?.();
  
        cancelAnimationRef.current = null;
      };
    }, [
      fix.latitude,
      fix.longitude,
      fix.timestamp,
      animationDuration,
      staleAfterMs,
    ]);
  
    // ===================================================
    // MARKER DISPLAY
    // ===================================================
  
    const live = status === "LIVE";
  
    return (
      <>
  
        {/* GPS ACCURACY CIRCLE */}
  
        {showAccuracy &&
          fix.accuracy !== null &&
          fix.accuracy > 0 &&
          fix.accuracy <= 5000 && (
  
            <Circle
  
              center={actualPosition}
  
              radius={fix.accuracy}
  
              interactive={false}
  
              pathOptions={{
  
                color: live
                  ? "#17A778"
                  : "#D97706",
  
                fillColor: live
                  ? "#17A778"
                  : "#D97706",
  
                fillOpacity: 0.12,
  
                opacity: 0.6,
  
                weight: 1,
  
              }}
  
            />
  
          )}
  
        {/* CURRENT DELIVERY VEHICLE */}
  
        <Marker
  
          ref={markerRef}
  
          position={initialPosition.current}
  
          icon={icon}
  
          zIndexOffset={1500}
  
          bubblingMouseEvents={false}
  
          keyboard={true}
  
          title={`Delivery vehicle ${fix.vehicleNumber}`}
  
        >
  
          {/* VEHICLE NUMBER LABEL */}
  
          {showLabel && (
  
            <Tooltip
  
              direction="bottom"
  
              offset={[0, 20]}
  
              permanent={true}
  
              opacity={0.95}
  
            >
  
              <span className="font-semibold text-slate-800">
  
                {fix.vehicleNumber}
  
                {" · "}
  
                {live ? "Live" : "Last known"}
  
              </span>
  
            </Tooltip>
  
          )}
  
          {/* VEHICLE INFORMATION POPUP */}
  
          <Popup maxWidth={300}>
  
            <div className="min-w-[210px] space-y-2">
  
              <div className="border-b border-slate-200 pb-2">
  
                <p className="text-base font-bold text-[#17265B]">
  
                  Current Delivery Vehicle
  
                </p>
  
                <p className="font-semibold text-slate-700">
  
                  {fix.vehicleNumber}
  
                </p>
  
                <span
  
                  className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                    live
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
  
                >
  
                  {gpsStatusLabel(status)}
  
                </span>
  
              </div>
  
              <p>
  
                <strong>Speed:</strong>{" "}
  
                {fix.speedKmh !== null
                  ? `${fix.speedKmh.toFixed(1)} km/h`
                  : "Unavailable"}
  
              </p>
  
              <p>
  
                <strong>Direction:</strong>{" "}
  
                {formatHeading(fix.heading)}
  
              </p>
  
              <p>
  
                <strong>GPS accuracy:</strong>{" "}
  
                {fix.accuracy !== null
                  ? `${Math.round(fix.accuracy)} m`
                  : "Unavailable"}
  
              </p>
  
              <p>
  
                <strong>Latitude:</strong>{" "}
  
                {fix.latitude.toFixed(6)}
  
              </p>
  
              <p>
  
                <strong>Longitude:</strong>{" "}
  
                {fix.longitude.toFixed(6)}
  
              </p>
  
              <div className="border-t border-slate-200 pt-2">
  
                <p>
  
                  <strong>Last GPS reading:</strong>
  
                </p>
  
                <p>
  
                  {formatGpsTime(
                    fix.timestamp
                  )}
  
                </p>
  
                <p className="text-xs text-slate-500">
  
                  {formatGpsAge(
                    fix.timestamp,
                    now
                  )}
  
                </p>
  
              </div>
  
              {!live && (
  
                <div className="rounded-lg bg-amber-50 p-2 text-xs text-amber-700">
  
                  The marker displays the last available
                  GPS location. A current live position
                  has not been confirmed.
  
                </div>
  
              )}
  
            </div>
  
          </Popup>
  
        </Marker>
  
      </>
    );
  }
  
  // =====================================================
  // MAIN LIVE DELIVERY VEHICLE MARKER
  //
  // Mount inside the existing MapContainer.
  //
  // No GPS watcher or backend API request is
  // created by this component.
  // =====================================================
  
  export default function LiveDeliveryVehicleMarker({
  
    location = null,
  
    vehicleNumber = "",
  
    trackingActive = false,
  
    trackingSessionKey = "",
  
    animationDuration = DEFAULT_ANIMATION_DURATION,
  
    staleAfterMs = DEFAULT_STALE_AFTER_MS,
  
    showAccuracy = true,
  
    showLabel = true,
  
  }) {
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
  
    if (!trackingActive || !fix) {
      return null;
    }
  
    return (
  
      <AnimatedDeliveryMarker
  
        key={`${fix.vehicleNumber}:${trackingSessionKey}`}
  
        fix={fix}
  
        status={status}
  
        now={now}
  
        animationDuration={animationDuration}
  
        staleAfterMs={staleAfterMs}
  
        showAccuracy={showAccuracy}
  
        showLabel={showLabel}
  
      />
  
    );
  }