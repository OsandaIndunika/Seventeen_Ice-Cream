// =========================================================
// adminVehicleTrackingApi.js
//
// Seventeen Ice Cream - Admin Live Vehicle Tracking
//
// Backend:
// AdminVehicleTrackingController.java
// AdminVehicleTrackingService.java
// AdminVehicleTrackingRepository.java
// AdminVehicleTrackingDto.java
//
// Authorization:
// ADMIN only.
//
// All requests are read-only.
// =========================================================

// =========================================================
// API CONFIGURATION
// =========================================================

const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const BASE_PATH =
    "/api/admin/vehicle-tracking";
  
  const AUTH_STORAGE_KEY =
    "seventeen_auth";
  
  const REQUEST_TIMEOUT =
    15000;
  
  // =========================================================
  // LIVE TRACKING CONFIGURATION
  // =========================================================
  
  // Admin retrieves current vehicle coordinates
  // approximately every three seconds.
  
  export const VEHICLE_TRACKING_REFRESH_INTERVAL =
    3000;
  
  // Vehicle tracking status thresholds.
  //
  // These match AdminVehicleTrackingService.java.
  
  export const LIVE_THRESHOLD_SECONDS =
    60;
  
  export const OFFLINE_THRESHOLD_SECONDS =
    180;
  
  // Maximum GPS points retained per vehicle
  // in the current frontend tracking session.
  
  export const MAX_ROUTE_POINTS =
    1000;
  
  // =========================================================
  // TRACKING STATUS CONSTANTS
  // =========================================================
  
  export const TRACKING_STATUS = Object.freeze({
  
    LIVE: "LIVE",
  
    DELAYED: "DELAYED",
  
    OFFLINE: "OFFLINE",
  
    NO_LOCATION: "NO_LOCATION",
  
  });
  
  // =========================================================
  // API ERROR CLASS
  // =========================================================
  
  export class VehicleTrackingApiError extends Error {
  
    constructor(
      message,
      status = 0,
      data = null
    ) {
  
      super(message);
  
      this.name =
        "VehicleTrackingApiError";
  
      this.status =
        status;
  
      this.data =
        data;
    }
  }
  
  // =========================================================
  // RETRIEVE EXISTING JWT TOKEN
  //
  // Supports the existing authentication storage.
  //
  // No new authentication system is introduced.
  // =========================================================
  
  function getToken() {
  
    const storageValues = [
  
      localStorage.getItem(
        AUTH_STORAGE_KEY
      ),
  
      sessionStorage.getItem(
        AUTH_STORAGE_KEY
      ),
  
    ];
  
    for (const raw of storageValues) {
  
      if (!raw) {
        continue;
      }
  
      try {
  
        const auth =
          JSON.parse(raw);
  
        const token =
          typeof auth === "string"
  
            ? auth
  
            : (
                auth?.token ||
                auth?.accessToken ||
                auth?.jwt ||
                auth?.jwtToken ||
                auth?.access_token ||
                auth?.data?.token ||
                auth?.data?.accessToken ||
                auth?.user?.token
              );
  
        if (
          typeof token === "string" &&
          token.trim()
        ) {
  
          const normalizedToken =
            token
              .trim()
              .replace(/^Bearer\s+/i, "")
              .trim();
  
          if (normalizedToken) {
  
            return normalizedToken;
          }
        }
  
      } catch {
  
        // Support a directly stored JWT token.
  
        const directToken =
          raw
            .trim()
            .replace(/^Bearer\s+/i, "")
            .trim();
  
        if (
          /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
            .test(directToken)
        ) {
  
          return directToken;
        }
      }
    }
  
    return null;
  }
  
  // =========================================================
  // REQUIRE AUTHENTICATION
  // =========================================================
  
  function requireToken() {
  
    const token =
      getToken();
  
    if (!token) {
  
      throw new VehicleTrackingApiError(
  
        "Administrator authentication is required. " +
        "Please log in again.",
  
        401
      );
    }
  
    return token;
  }
  
  // =========================================================
  // BUILD AUTHENTICATED REQUEST HEADERS
  // =========================================================
  
  function getHeaders() {
  
    return {
  
      Accept:
        "application/json",
  
      Authorization:
        `Bearer ${requireToken()}`,
  
    };
  }
  
  // =========================================================
  // READ BACKEND RESPONSE
  // =========================================================
  
  async function readResponse(response) {
  
    const text =
      await response.text();
  
    if (!text.trim()) {
  
      return null;
    }
  
    try {
  
      return JSON.parse(text);
  
    } catch {
  
      return text;
    }
  }
  
  // =========================================================
  // BACKEND ERROR MESSAGE
  // =========================================================
  
  function getErrorMessage(
    status,
    data,
    fallback
  ) {
  
    if (
      data &&
      typeof data === "object"
    ) {
  
      const candidates = [
  
        data.message,
  
        data.detail,
  
        data.reason,
  
        data.error,
  
      ];
  
      for (const message of candidates) {
  
        if (
          typeof message === "string" &&
          message.trim() &&
          message !== "No message available"
        ) {
  
          return message.trim();
        }
      }
    }
  
    if (
      typeof data === "string" &&
      data.trim() &&
      data.length <= 500 &&
      !data.trim().startsWith("<")
    ) {
  
      return data.trim();
    }
  
    switch (status) {
  
      case 400:
  
        return "Invalid vehicle tracking request.";
  
      case 401:
  
        return (
          "Your authentication has expired. " +
          "Please log in again."
        );
  
      case 403:
  
        return (
          "Only Administrators can access " +
          "live vehicle tracking."
        );
  
      case 404:
  
        return (
          "The requested delivery vehicle " +
          "could not be found."
        );
  
      case 429:
  
        return (
          "Too many tracking requests. " +
          "Please try again shortly."
        );
  
      case 500:
  
        return (
          "An internal server error occurred. " +
          "Check the Spring Boot backend logs."
        );
  
      case 503:
  
        return (
          "The vehicle tracking service " +
          "is temporarily unavailable."
        );
  
      default:
  
        return (
          fallback ||
          `Vehicle tracking request failed with HTTP ${status}.`
        );
    }
  }
  
  // =========================================================
  // CREATE ABORT ERROR
  // =========================================================
  
  function createAbortError() {
  
    return new DOMException(
  
      "Vehicle tracking request was cancelled.",
  
      "AbortError"
    );
  }
  
  // =========================================================
  // COMMON AUTHENTICATED GET REQUEST
  //
  // Supports:
  //
  // - JWT authentication.
  // - Request timeout.
  // - External AbortSignal.
  // - Request cancellation.
  // - No browser response caching.
  // - Backend error handling.
  //
  // No POST, PUT, PATCH or DELETE requests.
  // =========================================================
  
  async function request(
    endpoint,
    {
      signal,
      fallback =
        "Unable to retrieve vehicle tracking information.",
    } = {}
  ) {
  
    if (signal?.aborted) {
  
      throw createAbortError();
    }
  
    const headers =
      getHeaders();
  
    const controller =
      new AbortController();
  
    let timedOut = false;
  
    function cancelRequest() {
  
      controller.abort();
    }
  
    if (signal) {
  
      signal.addEventListener(
  
        "abort",
  
        cancelRequest,
  
        {
          once: true,
        }
      );
  
      if (signal.aborted) {
  
        controller.abort();
      }
    }
  
    const timeout =
      setTimeout(() => {
  
        timedOut = true;
  
        controller.abort();
  
      }, REQUEST_TIMEOUT);
  
    const url =
      `${API_BASE}${BASE_PATH}${endpoint}`;
  
    try {
  
      const response =
        await fetch(url, {
  
          method: "GET",
  
          headers,
  
          signal:
            controller.signal,
  
          cache: "no-store",
  
          redirect: "error",
  
        });
  
      const data =
        await readResponse(response);
  
      if (!response.ok) {
  
        throw new VehicleTrackingApiError(
  
          getErrorMessage(
  
            response.status,
  
            data,
  
            fallback
          ),
  
          response.status,
  
          data
        );
      }
  
      if (
        data === null ||
        typeof data !== "object"
      ) {
  
        throw new VehicleTrackingApiError(
  
          "Invalid vehicle tracking response received from the backend.",
  
          502,
  
          data
        );
      }
  
      return data;
  
    } catch (error) {
  
      // Preserve external cancellation.
  
      if (signal?.aborted) {
  
        throw createAbortError();
      }
  
      // Request timeout.
  
      if (timedOut) {
  
        throw new VehicleTrackingApiError(
  
          "The vehicle tracking server took too long to respond.",
  
          408
        );
      }
  
      // Preserve aborted requests.
  
      if (error?.name === "AbortError") {
  
        throw error;
      }
  
      // Preserve known API errors.
  
      if (
        error instanceof VehicleTrackingApiError
      ) {
  
        throw error;
      }
  
      // Connection or network failures.
  
      if (error instanceof TypeError) {
  
        throw new VehicleTrackingApiError(
  
          "Unable to connect to the vehicle tracking backend. " +
          "Make sure Spring Boot is running.",
  
          0
        );
      }
  
      throw error;
  
    } finally {
  
      clearTimeout(timeout);
  
      signal?.removeEventListener(
  
        "abort",
  
        cancelRequest
      );
    }
  }
  
  // =========================================================
  // VALIDATE VEHICLE ID
  // =========================================================
  
  export function validateVehicleId(value) {
  
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
  
      throw new VehicleTrackingApiError(
  
        "A valid delivery vehicle ID is required.",
  
        400
      );
    }
  
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
  
      throw new VehicleTrackingApiError(
  
        "Invalid delivery vehicle ID.",
  
        400
      );
    }
  
    const id =
      String(value).trim();
  
    if (!/^[1-9]\d*$/.test(id)) {
  
      throw new VehicleTrackingApiError(
  
        "A valid delivery vehicle ID is required.",
  
        400
      );
    }
  
    return id;
  }
  
  // =========================================================
  // VALIDATE GPS LATITUDE
  // =========================================================
  
  export function isValidLatitude(value) {
  
    return (
  
      typeof value === "number" &&
  
      Number.isFinite(value) &&
  
      value >= -90 &&
  
      value <= 90
  
    );
  }
  
  // =========================================================
  // VALIDATE GPS LONGITUDE
  // =========================================================
  
  export function isValidLongitude(value) {
  
    return (
  
      typeof value === "number" &&
  
      Number.isFinite(value) &&
  
      value >= -180 &&
  
      value <= 180
  
    );
  }
  
  // =========================================================
  // VALIDATE VEHICLE COORDINATES
  //
  // Missing coordinates must not be converted into 0.
  //
  // Zero itself remains a valid coordinate.
  // =========================================================
  
  export function hasValidLocation(vehicle) {
  
    return (
  
      Boolean(vehicle) &&
  
      isValidLatitude(
        vehicle.latitude
      ) &&
  
      isValidLongitude(
        vehicle.longitude
      )
  
    );
  }
  
  // =========================================================
  // NORMALIZE NULLABLE NUMBER
  // =========================================================
  
  function nullableNumber(value) {
  
    if (
      value === null ||
      value === undefined ||
      typeof value === "boolean" ||
      (
        typeof value === "string" &&
        !value.trim()
      )
    ) {
  
      return null;
    }
  
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
  
      return null;
    }
  
    const number =
      Number(value);
  
    return Number.isFinite(number)
  
      ? number
  
      : null;
  }
  
  // =========================================================
  // NORMALIZE OPTIONAL TEXT
  // =========================================================
  
  function optionalText(value) {
  
    if (typeof value !== "string") {
  
      return null;
    }
  
    return value.trim() || null;
  }
  
  // =========================================================
  // NORMALIZE GPS TIMESTAMP
  //
  // Backend returns java.time.Instant.
  //
  // Require an explicit timezone to avoid interpreting
  // an ambiguous timestamp using the browser timezone.
  // =========================================================
  
  function normalizeTimestamp(value) {
  
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
  
      return null;
    }
  
    const timestamp =
      value.trim();
  
    if (
      !/(Z|[+-]\d{2}:\d{2})$/i.test(timestamp)
    ) {
  
      return null;
    }
  
    const date =
      new Date(timestamp);
  
    if (
      Number.isNaN(date.getTime())
    ) {
  
      return null;
    }
  
    return date.toISOString();
  }
  
  // =========================================================
  // NORMALIZE TRACKING STATUS
  // =========================================================
  
  function normalizeTrackingStatus(value) {
  
    const status =
      typeof value === "string"
  
        ? value.trim().toUpperCase()
  
        : "";
  
    if (
      Object.values(
        TRACKING_STATUS
      ).includes(status)
    ) {
  
      return status;
    }
  
    return TRACKING_STATUS.NO_LOCATION;
  }
  
  // =========================================================
  // NORMALIZE VEHICLE TRACKING RECORD
  //
  // Expected backend DTO:
  //
  // vehicleId
  // vehicleNumber
  // deliveryPersonName
  // latitude
  // longitude
  // accuracy
  // lastUpdated
  // secondsSinceUpdate
  // trackingStatus
  //
  // Optional future backend fields:
  //
  // vehicleStatus
  // deliveryPersonId
  // speed
  // heading
  //
  // Optional information remains NULL when unavailable.
  // =========================================================
  
  export function normalizeVehicleLocation(vehicle) {
  
    if (
      !vehicle ||
      typeof vehicle !== "object" ||
      Array.isArray(vehicle)
    ) {
  
      throw new VehicleTrackingApiError(
  
        "Invalid vehicle location record.",
  
        502,
  
        vehicle
      );
    }
  
    let vehicleId;
  
    try {
  
      vehicleId =
        validateVehicleId(
          vehicle.vehicleId
        );
  
    } catch {
  
      throw new VehicleTrackingApiError(
  
        "The backend returned an invalid vehicle identifier.",
  
        502,
  
        vehicle
      );
    }
  
    const latitude =
      nullableNumber(
        vehicle.latitude
      );
  
    const longitude =
      nullableNumber(
        vehicle.longitude
      );
  
    const validCoordinates =
  
      isValidLatitude(latitude) &&
  
      isValidLongitude(longitude);
  
    const lastUpdated =
      normalizeTimestamp(
        vehicle.lastUpdated
      );
  
    const reportedAge =
      nullableNumber(
        vehicle.secondsSinceUpdate
      );
  
    const secondsSinceUpdate =
      reportedAge !== null &&
      reportedAge >= 0
  
        ? Math.floor(reportedAge)
  
        : null;
  
    const accuracy =
      nullableNumber(
        vehicle.accuracy
      );
  
    const speed =
      nullableNumber(
        vehicle.speed
      );
  
    const heading =
      nullableNumber(
        vehicle.heading
      );
  
    const trackingStatus =
  
      validCoordinates &&
      lastUpdated &&
      secondsSinceUpdate !== null
  
        ? normalizeTrackingStatus(
            vehicle.trackingStatus
          )
  
        : TRACKING_STATUS.NO_LOCATION;
  
    return {
  
      vehicleId,
  
      vehicleNumber:
  
        optionalText(
          vehicle.vehicleNumber
        ) ||
  
        `Vehicle #${vehicleId}`,
  
      vehicleStatus:
        optionalText(
          vehicle.vehicleStatus
        ),
  
      deliveryPersonId:
        vehicle.deliveryPersonId ?? null,
  
      deliveryPersonName:
        optionalText(
          vehicle.deliveryPersonName
        ),
  
      latitude:
  
        validCoordinates
  
          ? latitude
  
          : null,
  
      longitude:
  
        validCoordinates
  
          ? longitude
  
          : null,
  
      accuracy:
  
        accuracy !== null &&
        accuracy >= 0
  
          ? accuracy
  
          : null,
  
      speed:
  
        speed !== null &&
        speed >= 0
  
          ? speed
  
          : null,
  
      heading:
  
        heading !== null &&
        heading >= 0 &&
        heading < 360
  
          ? heading
  
          : null,
  
      lastUpdated,
  
      secondsSinceUpdate,
  
      trackingStatus,
  
    };
  }
  
  // =========================================================
  // VALIDATE VEHICLE LOCATION LIST
  //
  // Reject duplicate vehicle IDs.
  //
  // A registered vehicle without GPS information remains
  // in the list but does not require a map marker.
  // =========================================================
  
  function requireVehicleList(data) {
  
    if (!Array.isArray(data)) {
  
      throw new VehicleTrackingApiError(
  
        "Invalid vehicle location list received from the backend.",
  
        502,
  
        data
      );
    }
  
    const seenIds =
      new Set();
  
    return data.map((item) => {
  
      const vehicle =
        normalizeVehicleLocation(item);
  
      if (
        seenIds.has(
          vehicle.vehicleId
        )
      ) {
  
        throw new VehicleTrackingApiError(
  
          "The backend returned duplicate delivery vehicle records.",
  
          502,
  
          data
        );
      }
  
      seenIds.add(
        vehicle.vehicleId
      );
  
      return vehicle;
    });
  }
  
  // =========================================================
  // VALIDATE TRACKING SUMMARY
  // =========================================================
  
  function requireTrackingSummary(data) {
  
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data)
    ) {
  
      throw new VehicleTrackingApiError(
  
        "Invalid vehicle tracking summary.",
  
        502,
  
        data
      );
    }
  
    const countFields = [
  
      "totalVehicles",
  
      "liveVehicles",
  
      "delayedVehicles",
  
      "offlineVehicles",
  
      "noLocationVehicles",
  
      "locatedVehicles",
  
    ];
  
    const summary = {};
  
    for (const field of countFields) {
  
      const value =
        data[field];
  
      if (
        !Number.isSafeInteger(value) ||
        value < 0
      ) {
  
        throw new VehicleTrackingApiError(
  
          `Invalid tracking summary field: ${field}.`,
  
          502,
  
          data
        );
      }
  
      summary[field] =
        value;
    }
  
    const classifiedTotal =
  
      summary.liveVehicles +
  
      summary.delayedVehicles +
  
      summary.offlineVehicles +
  
      summary.noLocationVehicles;
  
    if (
      classifiedTotal !==
        summary.totalVehicles ||
  
      summary.locatedVehicles >
        summary.totalVehicles
    ) {
  
      throw new VehicleTrackingApiError(
  
        "Vehicle tracking summary counts are inconsistent.",
  
        502,
  
        data
      );
    }
  
    const liveThreshold =
      nullableNumber(
        data.liveThresholdSeconds
      );
  
    const offlineThreshold =
      nullableNumber(
        data.offlineThresholdSeconds
      );
  
    return {
  
      ...summary,
  
      liveThresholdSeconds:
  
        liveThreshold !== null &&
        liveThreshold > 0
  
          ? liveThreshold
  
          : LIVE_THRESHOLD_SECONDS,
  
      offlineThresholdSeconds:
  
        offlineThreshold !== null &&
        offlineThreshold >=
          (
            liveThreshold > 0
              ? liveThreshold
              : LIVE_THRESHOLD_SECONDS
          )
  
          ? offlineThreshold
  
          : OFFLINE_THRESHOLD_SECONDS,
  
      generatedAt:
        normalizeTimestamp(
          data.generatedAt
        ),
  
    };
  }
  
  // =========================================================
  // 1. GET ALL DELIVERY VEHICLE LOCATIONS
  //
  // GET /api/admin/vehicle-tracking/locations
  //
  // Used by the automatic polling hook.
  // =========================================================
  
  export async function getVehicleLocations(
    { signal } = {}
  ) {
  
    const data =
      await request(
  
        "/locations",
  
        {
  
          signal,
  
          fallback:
            "Unable to retrieve live delivery vehicle locations.",
  
        }
      );
  
    return requireVehicleList(data);
  }
  
  // =========================================================
  // 2. GET INDIVIDUAL DELIVERY VEHICLE LOCATION
  //
  // GET /api/admin/vehicle-tracking/vehicles/{vehicleId}
  // =========================================================
  
  export async function getVehicleLocation(
    vehicleId,
    { signal } = {}
  ) {
  
    const id =
      validateVehicleId(
        vehicleId
      );
  
    const data =
      await request(
  
        `/vehicles/${id}`,
  
        {
  
          signal,
  
          fallback:
            "Unable to retrieve the selected delivery vehicle.",
  
        }
      );
  
    const vehicle =
      normalizeVehicleLocation(data);
  
    if (vehicle.vehicleId !== id) {
  
      throw new VehicleTrackingApiError(
  
        "The backend returned a different delivery vehicle.",
  
        502,
  
        data
      );
    }
  
    return vehicle;
  }
  
  // =========================================================
  // 3. GET VEHICLE TRACKING SUMMARY
  //
  // GET /api/admin/vehicle-tracking/summary
  // =========================================================
  
  export async function getVehicleTrackingSummary(
    { signal } = {}
  ) {
  
    const data =
      await request(
  
        "/summary",
  
        {
  
          signal,
  
          fallback:
            "Unable to retrieve vehicle tracking summary.",
  
        }
      );
  
    return requireTrackingSummary(data);
  }
  
  // =========================================================
  // CONVENIENCE EXPORTS
  // =========================================================
  
  export const getAdminVehicleLocations =
    getVehicleLocations;
  
  export const getAdminVehicleLocation =
    getVehicleLocation;
  
  export const getTrackingSummary =
    getVehicleTrackingSummary;
  
  // =========================================================
  // API CONFIGURATION EXPORT
  // =========================================================
  
  export {
  
    API_BASE as VEHICLE_TRACKING_API_BASE,
  
  };
  
  // =========================================================
  // DEFAULT EXPORT
  // =========================================================
  
  const adminVehicleTrackingApi = {
  
    getVehicleLocations,
  
    getVehicleLocation,
  
    getVehicleTrackingSummary,
  
    getAdminVehicleLocations,
  
    getAdminVehicleLocation,
  
    getTrackingSummary,
  
    hasValidLocation,
  
    normalizeVehicleLocation,
  
  };
  
  export default adminVehicleTrackingApi;