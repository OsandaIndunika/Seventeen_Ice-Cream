// =====================================================
// adminCashSettlementApi.js
//
// Administrator Daily Cash Settlement API.
//
// Customer cash collection and physical cash received
// by the Administrator remain separate.
//
// Existing sales, payment and inventory APIs are
// not modified by this service.
// =====================================================

const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  const BASE_PATH = "/api/admin/cash-settlements";
  
  export const CASH_SETTLEMENT_API_BASE =
    `${API_BASE}${BASE_PATH}`;
  
  export const CASH_SETTLEMENT_REFRESH_INTERVAL = 3000;
  
  const REQUEST_TIMEOUT = 15000;
  
  const MUTATION_TIMEOUT = 30000;
  
  const AUTH_STORAGE_KEY = "seventeen_auth";
  
  const MAX_HISTORY_LIMIT = 100;
  
  const MAX_DATE_RANGE_DAYS = 366;
  
  const MAX_LONG = 9223372036854775807n;
  
  const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  // =====================================================
  // CUSTOM API ERROR
  // =====================================================
  
  export class CashSettlementApiError extends Error {
    constructor(
      message,
      {
        status = null,
        data = null,
        uncertain = false,
        code = null,
      } = {}
    ) {
      super(message);
  
      this.name = "CashSettlementApiError";
  
      this.status = status;
  
      this.data = data;
  
      this.uncertain = uncertain;
  
      this.code = code;
    }
  }
  
  // =====================================================
  // GET AUTHENTICATION TOKEN
  //
  // Supports the existing seventeen_auth storage format.
  // =====================================================
  
  function extractToken(raw) {
    if (!raw) {
      return null;
    }
  
    try {
      const auth = JSON.parse(raw);
  
      if (typeof auth === "string") {
        return auth.trim() || null;
      }
  
      const token =
        auth?.token ||
        auth?.accessToken ||
        auth?.jwt ||
        auth?.access_token ||
        auth?.data?.token ||
        auth?.data?.accessToken ||
        auth?.user?.token;
  
      return typeof token === "string"
        ? token.trim() || null
        : null;
  
    } catch {
      // Support an existing raw JWT storage format.
  
      const value = raw.trim();
  
      const jwt = value.replace(/^Bearer\s+/i, "");
  
      if (
        /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
          jwt
        )
      ) {
        return value;
      }
  
      return null;
    }
  }
  
  function getToken() {
    try {
      return (
        extractToken(
          localStorage.getItem(AUTH_STORAGE_KEY)
        ) ||
        extractToken(
          sessionStorage.getItem(AUTH_STORAGE_KEY)
        )
      );
  
    } catch {
      return null;
    }
  }
  
  // =====================================================
  // AUTHORIZATION HEADER
  // =====================================================
  
  function getAuthorizationHeader() {
    const token = getToken();
  
    if (!token) {
      throw new CashSettlementApiError(
        "Administrator authentication is required. Please log in again.",
        {
          status: 401,
          code: "AUTHENTICATION_REQUIRED",
        }
      );
    }
  
    return /^Bearer\s+/i.test(token)
      ? token
      : `Bearer ${token}`;
  }
  
  // =====================================================
  // READ HTTP RESPONSE
  // =====================================================
  
  async function readResponse(response) {
    const raw = await response.text();
  
    if (!raw.trim()) {
      return null;
    }
  
    try {
      return JSON.parse(raw);
  
    } catch {
      return null;
    }
  }
  
  // =====================================================
  // RESOLVE BACKEND ERROR MESSAGE
  // =====================================================
  
  function getErrorMessage(status, data) {
    const backendMessage =
      data?.message ||
      data?.detail ||
      data?.error;
  
    if (
      typeof backendMessage === "string" &&
      backendMessage.trim() &&
      ![
        "Bad Request",
        "Unauthorized",
        "Forbidden",
        "Internal Server Error",
      ].includes(backendMessage.trim())
    ) {
      return backendMessage.trim();
    }
  
    switch (status) {
      case 400:
        return "Invalid cash settlement information.";
  
      case 401:
        return "Your session has expired. Please log in again.";
  
      case 403:
        return "Only Administrators can manage cash settlements.";
  
      case 404:
        return "The requested cash settlement record was not found.";
  
      case 409:
        return (
          "The cash settlement information has changed. " +
          "Refresh the outstanding balance before continuing."
        );
  
      case 422:
        return "The cash settlement information could not be processed.";
  
      case 429:
        return "Too many requests. Please try again.";
  
      default:
        return `Cash settlement request failed (${status}).`;
    }
  }
  
  // =====================================================
  // COMMON AUTHENTICATED REQUEST
  //
  // GET requests are read-only.
  //
  // POST requests are financial mutations.
  //
  // Network failures, timeouts and server errors during
  // financial mutations may have an uncertain outcome.
  //
  // Never automatically retry a financial POST request.
  // =====================================================
  
  async function request(
    path,
    {
      method = "GET",
      body,
      signal,
      timeout,
    } = {}
  ) {
    const normalizedMethod = method.toUpperCase();
  
    const isMutation = normalizedMethod !== "GET";
  
    const authorization = getAuthorizationHeader();
  
    if (signal?.aborted) {
      throw new DOMException(
        "Request aborted.",
        "AbortError"
      );
    }
  
    const controller = new AbortController();
  
    let timedOut = false;
  
    const abortFromCaller = () => {
      controller.abort();
    };
  
    signal?.addEventListener(
      "abort",
      abortFromCaller,
      { once: true }
    );
  
    const timeoutId = setTimeout(() => {
      timedOut = true;
  
      controller.abort();
  
    }, timeout || (
      isMutation
        ? MUTATION_TIMEOUT
        : REQUEST_TIMEOUT
    ));
  
    try {
      const headers = {
        Accept: "application/json",
  
        Authorization: authorization,
      };
  
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }
  
      const response = await fetch(
        `${CASH_SETTLEMENT_API_BASE}${path}`,
        {
          method: normalizedMethod,
  
          headers,
  
          body:
            body === undefined
              ? undefined
              : JSON.stringify(body),
  
          signal: controller.signal,
  
          cache: "no-store",
  
          redirect: "error",
        }
      );
  
      const data = await readResponse(response);
  
      if (!response.ok) {
        throw new CashSettlementApiError(
          getErrorMessage(response.status, data),
          {
            status: response.status,
  
            data,
  
            uncertain:
              isMutation &&
              (
                response.status >= 500 ||
                response.status === 408
              ),
          }
        );
      }
  
      // Every existing settlement endpoint returns
      // a JSON response.
  
      if (data === null) {
        throw new CashSettlementApiError(
          "Invalid cash settlement response received from the server.",
          {
            status: response.status,
  
            uncertain: isMutation,
  
            code: "INVALID_RESPONSE",
          }
        );
      }
  
      return data;
  
    } catch (error) {
      if (error instanceof CashSettlementApiError) {
        throw error;
      }
  
      if (error?.name === "AbortError") {
        if (timedOut) {
          throw new CashSettlementApiError(
            isMutation
              ? (
                  "The settlement request timed out. " +
                  "The operation may already have been saved. " +
                  "Check settlement history before retrying."
                )
              : "Cash settlement data request timed out.",
            {
              uncertain: isMutation,
  
              code: "REQUEST_TIMEOUT",
            }
          );
        }
  
        if (isMutation) {
          throw new CashSettlementApiError(
            "The settlement request was interrupted. Verify its result before retrying.",
            {
              uncertain: true,
  
              code: "REQUEST_INTERRUPTED",
            }
          );
        }
  
        throw error;
      }
  
      if (error instanceof TypeError) {
        throw new CashSettlementApiError(
          isMutation
            ? (
                "Unable to verify the settlement result. " +
                "Check your connection and settlement history " +
                "before retrying."
              )
            : "Unable to connect to the cash settlement backend.",
          {
            uncertain: isMutation,
  
            code: "NETWORK_ERROR",
          }
        );
      }
  
      throw error;
  
    } finally {
      clearTimeout(timeoutId);
  
      signal?.removeEventListener(
        "abort",
        abortFromCaller
      );
    }
  }
  
  // =====================================================
  // RESPONSE VALIDATION
  //
  // Missing financial responses are not replaced with
  // misleading empty lists or zero-value summaries.
  // =====================================================
  
  function requireObject(
    value,
    label,
    isMutation = false
  ) {
    if (
      value === null ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new CashSettlementApiError(
        `Invalid ${label} response received from the server.`,
        {
          uncertain: isMutation,
  
          code: "INVALID_RESPONSE",
        }
      );
    }
  
    return value;
  }
  
  function requireArray(value, label) {
    if (!Array.isArray(value)) {
      throw new CashSettlementApiError(
        `Invalid ${label} response received from the server.`,
        {
          code: "INVALID_RESPONSE",
        }
      );
    }
  
    return value;
  }
  
  // =====================================================
  // FACTORY BUSINESS DATE
  //
  // Sri Lankan date.
  // Does not depend on the browser's configured timezone.
  //
  // The backend remains authoritative when validating
  // business dates and future dates.
  // =====================================================
  
  export function getFactoryBusinessDate() {
    const parts = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
  
        year: "numeric",
  
        month: "2-digit",
  
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const year = parts.find(
      (part) => part.type === "year"
    )?.value;
  
    const month = parts.find(
      (part) => part.type === "month"
    )?.value;
  
    const day = parts.find(
      (part) => part.type === "day"
    )?.value;
  
    return `${year}-${month}-${day}`;
  }
  
  // =====================================================
  // VALIDATE BUSINESS DATE
  // =====================================================
  
  export function validateBusinessDate(
    value,
    label = "Business date"
  ) {
    if (typeof value !== "string") {
      throw new CashSettlementApiError(
        `${label} is required.`
      );
    }
  
    const date = value.trim();
  
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new CashSettlementApiError(
        `${label} must use YYYY-MM-DD format.`
      );
    }
  
    const parsed = new Date(
      `${date}T00:00:00.000Z`
    );
  
    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date ||
      date.startsWith("0000")
    ) {
      throw new CashSettlementApiError(
        `${label} is invalid.`
      );
    }
  
    return date;
  }
  
  // =====================================================
  // VALIDATE POSITIVE BIGINT ID
  //
  // Preserve BIGINT identifiers as strings to avoid
  // unnecessary JavaScript numeric precision loss.
  // =====================================================
  
  function normalizeId(
    value,
    label,
    required = true
  ) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      if (!required) {
        return null;
      }
  
      throw new CashSettlementApiError(
        `${label} is required.`
      );
    }
  
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      throw new CashSettlementApiError(
        `${label} is invalid.`
      );
    }
  
    const id = String(value).trim();
  
    if (!/^[1-9]\d{0,18}$/.test(id)) {
      throw new CashSettlementApiError(
        `${label} must be a positive ID.`
      );
    }
  
    if (BigInt(id) > MAX_LONG) {
      throw new CashSettlementApiError(
        `${label} exceeds the supported ID range.`
      );
    }
  
    return id;
  }
  
  // =====================================================
  // VALIDATE SOURCE TYPE
  // =====================================================
  
  function normalizeSourceType(value) {
    const type = String(value ?? "")
      .trim()
      .toUpperCase();
  
    if (
      type !== "OUTLET" &&
      type !== "VEHICLE"
    ) {
      throw new CashSettlementApiError(
        "Cash settlement source must be OUTLET or VEHICLE."
      );
    }
  
    return type;
  }
  
  // =====================================================
  // VALIDATE MONEY
  //
  // PostgreSQL settlement amounts use NUMERIC(14,2).
  //
  // Monetary values are normalized into decimal strings.
  //
  // Examples:
  //
  // 4600     -> "4600.00"
  // 4600.5   -> "4600.50"
  // 4600.25  -> "4600.25"
  //
  // Negative amounts and more than two decimal places
  // are rejected.
  //
  // BigInt cents are used when comparing amounts.
  // =====================================================
  
  export function normalizeMoneyAmount(
    value,
    label = "Amount"
  ) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      (
        typeof value !== "string" &&
        typeof value !== "number"
      )
    ) {
      throw new CashSettlementApiError(
        `${label} is required.`
      );
    }
  
    const amount = String(value).trim();
  
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) {
      throw new CashSettlementApiError(
        `${label} must be a non-negative amount with at most two decimal places.`
      );
    }
  
    const [
      integerPart,
      decimalPart = "",
    ] = amount.split(".");
  
    const normalizedInteger =
      BigInt(integerPart).toString();
  
    return (
      normalizedInteger +
      "." +
      decimalPart.padEnd(2, "0")
    );
  }
  
  function moneyToCents(value) {
    return BigInt(
      normalizeMoneyAmount(value).replace(".", "")
    );
  }
  
  // =====================================================
  // REQUEST UUID
  //
  // Generate a UUID only for a new financial operation.
  //
  // An uncertain request must reuse its existing UUID.
  // =====================================================
  
  export function createSettlementRequestKey() {
    if (
      typeof globalThis.crypto?.randomUUID ===
      "function"
    ) {
      return globalThis.crypto.randomUUID();
    }
  
    if (
      typeof globalThis.crypto?.getRandomValues !==
      "function"
    ) {
      throw new CashSettlementApiError(
        "Secure settlement request generation is unavailable."
      );
    }
  
    const bytes = new Uint8Array(16);
  
    globalThis.crypto.getRandomValues(bytes);
  
    bytes[6] =
      (bytes[6] & 0x0f) | 0x40;
  
    bytes[8] =
      (bytes[8] & 0x3f) | 0x80;
  
    const hex = Array.from(
      bytes,
      (byte) => byte.toString(16).padStart(2, "0")
    ).join("");
  
    return [
      hex.slice(0, 8),
  
      hex.slice(8, 12),
  
      hex.slice(12, 16),
  
      hex.slice(16, 20),
  
      hex.slice(20),
    ].join("-");
  }
  
  function normalizeRequestKey(value) {
    if (
      typeof value !== "string" ||
      !UUID_PATTERN.test(value.trim())
    ) {
      throw new CashSettlementApiError(
        "A valid settlement request UUID is required."
      );
    }
  
    return value.trim().toLowerCase();
  }
  
  // =====================================================
  // VALIDATE HISTORY PAGINATION
  // =====================================================
  
  function normalizeLimit(
    value,
    fallback = 25
  ) {
    const limit =
      value === null ||
      value === undefined ||
      value === ""
        ? fallback
        : Number(value);
  
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > MAX_HISTORY_LIMIT
    ) {
      throw new CashSettlementApiError(
        `History limit must be between 1 and ${MAX_HISTORY_LIMIT}.`
      );
    }
  
    return limit;
  }
  
  function normalizeOffset(value) {
    const offset =
      value === null ||
      value === undefined ||
      value === ""
        ? 0
        : Number(value);
  
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      throw new CashSettlementApiError(
        "History offset must be a non-negative integer."
      );
    }
  
    return offset;
  }
  
  // =====================================================
  // VALIDATE HISTORY DATE RANGE
  // =====================================================
  
  function normalizeDateRange(fromDate, toDate) {
    const from = fromDate
      ? validateBusinessDate(
          fromDate,
          "Start date"
        )
      : null;
  
    const to = toDate
      ? validateBusinessDate(
          toDate,
          "End date"
        )
      : null;
  
    if (from && to) {
      if (from > to) {
        throw new CashSettlementApiError(
          "Start date cannot be after end date."
        );
      }
  
      const days =
        (
          Date.parse(`${to}T00:00:00Z`) -
          Date.parse(`${from}T00:00:00Z`)
        ) / 86400000 + 1;
  
      if (days > MAX_DATE_RANGE_DAYS) {
        throw new CashSettlementApiError(
          `History date range cannot exceed ${MAX_DATE_RANGE_DAYS} days.`
        );
      }
    }
  
    return {
      fromDate: from,
  
      toDate: to,
    };
  }
  
  // =====================================================
  // BUILD QUERY STRING
  // =====================================================
  
  function buildQuery(params = {}) {
    const query = new URLSearchParams();
  
    Object.entries(params).forEach(
      ([key, value]) => {
        if (
          value !== null &&
          value !== undefined &&
          value !== ""
        ) {
          query.set(
            key,
            String(value)
          );
        }
      }
    );
  
    const result = query.toString();
  
    return result
      ? `?${result}`
      : "";
  }
  
  // =====================================================
  // NORMALIZE OPTIONAL TEXT
  // =====================================================
  
  function normalizeText(value, label) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }
  
    if (typeof value !== "string") {
      throw new CashSettlementApiError(
        `${label} must be text.`
      );
    }
  
    return value.trim() || null;
  }
  
  // =====================================================
  // NORMALIZE CONFIRM SETTLEMENT REQUEST
  //
  // Matches ConfirmSettlementRequest from:
  //
  // AdminCashSettlementDto.java
  //
  // Never supply receivedBy or Admin user ID from the
  // frontend. The backend retrieves the authenticated
  // Administrator identity from the JWT.
  // =====================================================
  
  export function normalizeConfirmSettlementRequest(
    payload
  ) {
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      throw new CashSettlementApiError(
        "Cash settlement information is required."
      );
    }
  
    const requestKey =
      normalizeRequestKey(payload.requestKey);
  
    const businessDate =
      validateBusinessDate(payload.businessDate);
  
    const sourceType =
      normalizeSourceType(payload.sourceType);
  
    const outletId = normalizeId(
      payload.outletId,
  
      "Outlet ID",
  
      sourceType === "OUTLET"
    );
  
    const vehicleId = normalizeId(
      payload.vehicleId,
  
      "Vehicle ID",
  
      sourceType === "VEHICLE"
    );
  
    if (
      sourceType === "OUTLET" &&
      vehicleId !== null
    ) {
      throw new CashSettlementApiError(
        "An outlet settlement cannot contain a vehicle ID."
      );
    }
  
    if (
      sourceType === "VEHICLE" &&
      outletId !== null
    ) {
      throw new CashSettlementApiError(
        "A vehicle settlement cannot contain an outlet ID."
      );
    }
  
    const collectorUserId = normalizeId(
      payload.collectorUserId,
  
      "Cash collector ID"
    );
  
    const expectedOutstandingAmount =
      normalizeMoneyAmount(
        payload.expectedOutstandingAmount,
  
        "Expected outstanding amount"
      );
  
    const receivedAmount =
      normalizeMoneyAmount(
        payload.receivedAmount,
  
        "Physical cash received"
      );
  
    if (
      typeof payload.finalHandover !== "boolean"
    ) {
      throw new CashSettlementApiError(
        "Specify whether this is the final cash handover."
      );
    }
  
    const finalHandover =
      payload.finalHandover;
  
    const remarks = normalizeText(
      payload.remarks,
  
      "Settlement remarks"
    );
  
    const expected =
      moneyToCents(expectedOutstandingAmount);
  
    const received =
      moneyToCents(receivedAmount);
  
    if (expected <= 0n) {
      throw new CashSettlementApiError(
        "There is no positive outstanding cash amount to settle."
      );
    }
  
    if (
      received === 0n &&
      !finalHandover
    ) {
      throw new CashSettlementApiError(
        "A partial handover must contain a positive received amount."
      );
    }
  
    const hasShortage =
      finalHandover &&
      received < expected;
  
    const hasExcess =
      received > expected;
  
    if (
      (hasShortage || hasExcess) &&
      !remarks
    ) {
      throw new CashSettlementApiError(
        "Remarks are required when recording a cash shortage or excess cash."
      );
    }
  
    return {
      requestKey,
  
      businessDate,
  
      sourceType,
  
      outletId:
        sourceType === "OUTLET"
          ? outletId
          : null,
  
      vehicleId:
        sourceType === "VEHICLE"
          ? vehicleId
          : null,
  
      collectorUserId,
  
      expectedOutstandingAmount,
  
      receivedAmount,
  
      finalHandover,
  
      remarks,
    };
  }
  
  // =====================================================
  // NORMALIZE VOID SETTLEMENT REQUEST
  // =====================================================
  
  export function normalizeVoidSettlementRequest(
    payload
  ) {
    const reason = normalizeText(
      typeof payload === "string"
        ? payload
        : payload?.reason,
  
      "Void reason"
    );
  
    if (!reason) {
      throw new CashSettlementApiError(
        "A reason is required to void a cash settlement."
      );
    }
  
    return {
      reason,
    };
  }
  
  // =====================================================
  // GET COMPLETE CASH SETTLEMENT DASHBOARD
  //
  // GET /api/admin/cash-settlements/dashboard
  // =====================================================
  
  export async function getCashSettlementDashboard(
    {
      date = null,
  
      historyLimit = 25,
  
      historyOffset = 0,
  
      signal,
    } = {}
  ) {
    const query = buildQuery({
      date: date
        ? validateBusinessDate(date)
        : null,
  
      historyLimit:
        normalizeLimit(historyLimit),
  
      historyOffset:
        normalizeOffset(historyOffset),
    });
  
    const response = requireObject(
      await request(
        `/dashboard${query}`,
        { signal }
      ),
  
      "cash settlement dashboard"
    );
  
    requireObject(
      response.summary,
  
      "cash settlement summary"
    );
  
    requireArray(
      response.sources,
  
      "cash settlement sources"
    );
  
    return response;
  }
  
  // =====================================================
  // GET DAILY CASH SETTLEMENT SUMMARY
  //
  // GET /api/admin/cash-settlements/summary
  // =====================================================
  
  export async function getCashSettlementSummary(
    date = null,
    { signal } = {}
  ) {
    const query = buildQuery({
      date: date
        ? validateBusinessDate(date)
        : null,
    });
  
    return requireObject(
      await request(
        `/summary${query}`,
        { signal }
      ),
  
      "cash settlement summary"
    );
  }
  
  // =====================================================
  // GET ALL CASH SETTLEMENT SOURCES
  //
  // GET /api/admin/cash-settlements/sources
  // =====================================================
  
  export async function getCashSettlementSources(
    date = null,
    { signal } = {}
  ) {
    const query = buildQuery({
      date: date
        ? validateBusinessDate(date)
        : null,
    });
  
    return requireArray(
      await request(
        `/sources${query}`,
        { signal }
      ),
  
      "cash settlement sources"
    );
  }
  
  // =====================================================
  // GET PENDING CASH HANDOVERS
  //
  // GET /api/admin/cash-settlements/pending
  // =====================================================
  
  export async function getPendingCashSettlements(
    date = null,
    { signal } = {}
  ) {
    const query = buildQuery({
      date: date
        ? validateBusinessDate(date)
        : null,
    });
  
    return requireArray(
      await request(
        `/pending${query}`,
        { signal }
      ),
  
      "pending cash settlements"
    );
  }
  
  // =====================================================
  // GET CASH SETTLEMENT HISTORY
  //
  // GET /api/admin/cash-settlements/history
  //
  // Includes voided receipts for audit purposes.
  // =====================================================
  
  export async function getCashSettlementHistory(
    {
      fromDate = null,
  
      toDate = null,
  
      limit = 25,
  
      offset = 0,
  
      signal,
    } = {}
  ) {
    const dateRange = normalizeDateRange(
      fromDate,
  
      toDate
    );
  
    const query = buildQuery({
      fromDate:
        dateRange.fromDate,
  
      toDate:
        dateRange.toDate,
  
      limit:
        normalizeLimit(limit),
  
      offset:
        normalizeOffset(offset),
    });
  
    return requireObject(
      await request(
        `/history${query}`,
        { signal }
      ),
  
      "cash settlement history"
    );
  }
  
  // =====================================================
  // GET INDIVIDUAL SETTLEMENT DETAILS
  //
  // GET /api/admin/cash-settlements/{settlementId}
  // =====================================================
  
  export async function getCashSettlementDetails(
    settlementId,
    { signal } = {}
  ) {
    const id = normalizeId(
      settlementId,
  
      "Cash settlement ID"
    );
  
    return requireObject(
      await request(
        `/${encodeURIComponent(id)}`,
        { signal }
      ),
  
      "cash settlement details"
    );
  }
  
  // =====================================================
  // CONFIRM PHYSICAL CASH HANDOVER
  //
  // POST /api/admin/cash-settlements/confirm
  //
  // The same request key must be retained for an
  // uncertain request retry.
  //
  // Do not generate another request key inside this
  // API method.
  // =====================================================
  
  export async function confirmCashSettlement(
    payload
  ) {
    const requestBody =
      normalizeConfirmSettlementRequest(
        payload
      );
  
    const response = await request(
      "/confirm",
      {
        method: "POST",
  
        body: requestBody,
  
        timeout: MUTATION_TIMEOUT,
      }
    );
  
    return requireObject(
      response,
  
      "cash settlement confirmation",
  
      true
    );
  }
  
  // =====================================================
  // VOID INCORRECT CASH SETTLEMENT
  //
  // POST /api/admin/cash-settlements/{settlementId}/void
  //
  // Original sales and customer payment records remain
  // unchanged.
  //
  // The backend records the reversal Administrator,
  // timestamp and reason.
  // =====================================================
  
  export async function voidCashSettlement(
    settlementId,
  
    payload
  ) {
    const id = normalizeId(
      settlementId,
  
      "Cash settlement ID"
    );
  
    const requestBody =
      normalizeVoidSettlementRequest(
        payload
      );
  
    const response = await request(
      `/${encodeURIComponent(id)}/void`,
      {
        method: "POST",
  
        body: requestBody,
  
        timeout: MUTATION_TIMEOUT,
      }
    );
  
    return requireObject(
      response,
  
      "cash settlement reversal",
  
      true
    );
  }
  
  // =====================================================
  // DEFAULT API EXPORT
  //
  // Supports both named imports and default imports.
  // =====================================================
  
  const adminCashSettlementApi = {
    getCashSettlementDashboard,
  
    getCashSettlementSummary,
  
    getCashSettlementSources,
  
    getPendingCashSettlements,
  
    getCashSettlementHistory,
  
    getCashSettlementDetails,
  
    confirmCashSettlement,
  
    voidCashSettlement,
  
    createSettlementRequestKey,
  
    normalizeConfirmSettlementRequest,
  
    normalizeVoidSettlementRequest,
  
    normalizeMoneyAmount,
  
    validateBusinessDate,
  
    getFactoryBusinessDate,
  };
  
  export default adminCashSettlementApi;