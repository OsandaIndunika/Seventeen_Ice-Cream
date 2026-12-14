import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  RotateCcw,
  Package,
  Truck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";

import { salesBillingApi } from "../../services/salesBillingApi";

import SalesReturnDetails from "./SalesReturnDetails";

// ==========================================
// API CONFIGURATION
// ==========================================

const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const BUSINESS_ZONE = "Asia/Colombo";

const RETURN_DETAILS_TIMEOUT = 15000;

// ==========================================
// TAILWIND STYLES
// ==========================================

const inputClass =
  "w-full rounded-xl border border-slate-200 " +
  "bg-white px-4 py-3 text-sm outline-none " +
  "focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";

const buttonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "font-bold text-white hover:bg-[#2943D9] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// JWT AUTHENTICATION
// ==========================================

function getToken() {
  try {
    const auth = JSON.parse(
      sessionStorage.getItem("seventeen_auth") ||
      "null"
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

// ==========================================
// RETURNS API REQUEST HELPER
//
// UPDATED:
//
// Preserve intentionally cancelled requests.
//
// Used when:
// - Another return is selected.
// - Return details are closed.
// - The component is unmounted.
//
// Existing authentication and request
// behaviour remain unchanged.
// ==========================================

async function request(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Please log in again.");
  }

  let response;

  try {
    response = await fetch(
      `${BASE_URL}${path}`,
      {
        ...options,

        cache: "no-store",

        headers: {
          Accept: "application/json",

          Authorization: `Bearer ${token}`,

          ...(options.body
            ? {
                "Content-Type": "application/json",
              }
            : {}),

          ...options.headers,
        },
      }
    );

  } catch (err) {

    // Preserve request cancellation.

    if (err?.name === "AbortError") {
      throw err;
    }

    throw new Error(
      "Cannot connect to the Spring Boot server."
    );
  }

  const text = await response.text();

  let result;

  try {
    result = text ? JSON.parse(text) : null;
  } catch {
    result = text;
  }

  if (!response.ok) {
    const detail =
      result && typeof result === "object"
        ? (
            result.message ||
            result.detail ||
            result.error
          )
        : typeof result === "string"
          ? result
          : null;

    const error = new Error(
      detail ||
      `Request failed: ${response.status}`
    );

    error.status = response.status;

    throw error;
  }

  return result;
}

// ==========================================
// SRI LANKA CURRENT DATE
// ==========================================

function sriLankaDate() {
  const parts = new Intl.DateTimeFormat(
    "en-GB",
    {
      timeZone: BUSINESS_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).formatToParts(new Date());

  const part = (type) =>
    parts.find(
      (item) => item.type === type
    )?.value;

  return [
    part("year"),
    part("month"),
    part("day"),
  ].join("-");
}

// ==========================================
// FORMAT HISTORICAL RETURN DATE
//
// Supports PostgreSQL DATE and timestamp
// values without changing saved dates.
// ==========================================

function formatReturnDate(value) {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return "N/A";
  }

  const text = String(value).trim();

  // Preserve database DATE values.

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(
      `${text}T00:00:00Z`
    );

    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== text
    ) {
      return text;
    }

    return date.toLocaleDateString(
      "en-GB",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }
    );
  }

  const date = new Date(text);

  if (!Number.isFinite(date.getTime())) {
    return text;
  }

  return date.toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: BUSINESS_ZONE,
    }
  );
}

// ==========================================
// RETURN RECORD ID VALIDATION
// ==========================================

function validReturnId(value) {
  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === ""
  ) {
    return false;
  }

  const id = Number(value);

  return (
    Number.isSafeInteger(id) &&
    id > 0
  );
}

// ==========================================
// NEW: OPTIONAL QUANTITY VALIDATION
//
// Missing historical quantities must
// remain unavailable.
//
// Do not automatically convert NULL
// values to zero.
// ==========================================

function optionalQuantity(value) {
  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const quantity = Number(value);

  return (
    Number.isSafeInteger(quantity) &&
    quantity >= 0
  )
    ? quantity
    : null;
}

// ==========================================
// NEW: BOOLEAN NORMALIZATION
// ==========================================

function booleanValue(value) {
  return (
    value === true ||
    value === 1 ||
    String(value ?? "")
      .trim()
      .toLowerCase() === "true" ||
    String(value ?? "").trim() === "1"
  );
}

// ==========================================
// RETURN STATUS HELPERS
//
// Display actual saved return status.
//
// Do not assume a missing status means
// a replacement has been completed.
// ==========================================

function returnStatusLabel(value) {
  const status = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  return status
    ? status.replaceAll("_", " ")
    : "Unavailable";
}

function returnStatusClass(value) {
  const status = String(
    value ?? ""
  )
    .trim()
    .toUpperCase();

  if (status === "REPLACED") {
    return "bg-green-50 text-green-700";
  }

  if (
    [
      "PENDING",
      "RECORDED",
      "PENDING_REPLACEMENT",
    ].includes(status)
  ) {
    return "bg-amber-50 text-amber-700";
  }

  if (
    [
      "REJECTED",
      "CANCELLED",
      "VOIDED",
    ].includes(status)
  ) {
    return "bg-red-50 text-red-700";
  }

  return "bg-slate-100 text-slate-600";
}

// ==========================================
// NORMALIZE SAVED RETURN RECORD
//
// Supports camelCase API response fields
// and PostgreSQL snake_case aliases.
//
// Main database table:
//
// public.sales_product_returns
//
// Missing historical information remains
// unavailable.
//
// Never obtain historical replacement
// details from current lorry inventory.
// ==========================================

function normalizeReturnRecord(record) {
  return {
    ...record,

    id:
      record.id ??
      record.returnId ??
      record.return_id ??
      null,

    receiptKey:
      record.receiptKey ??
      record.receipt_key ??
      null,

    originalBillId:
      record.originalBillId ??
      record.original_bill_id ??
      null,

    salesManagerUserId:
      record.salesManagerUserId ??
      record.sales_manager_user_id ??
      null,

    vehicleId:
      record.vehicleId ??
      record.vehicle_id ??
      null,

    vehicleNumber:
      record.vehicleNumber ??
      record.vehicle_number ??
      null,

    shopName:
      record.shopName ??
      record.shop_name ??
      null,

    shopPhone:
      record.shopPhone ??
      record.shop_phone ??
      null,

    productId:
      record.productId ??
      record.product_id ??
      null,

    productName:
      record.productName ??
      record.product_name ??
      null,

    flavour:
      record.flavour ??
      null,

    size:
      record.size ??
      null,

    batchNumber:
      record.batchNumber ??
      record.batch_number ??
      null,

    returnedQuantity:
      record.returnedQuantity ??
      record.returned_quantity ??
      null,

    returnDate:
      record.returnDate ??
      record.return_date ??
      null,

    returnReason:
      record.returnReason ??
      record.return_reason ??
      null,

    stockCondition:
      record.stockCondition ??
      record.stock_condition ??
      null,

    status:
      record.status ??
      null,

    createdAt:
      record.createdAt ??
      record.created_at ??
      null,

    replacementStockId:
      record.replacementStockId ??
      record.replacement_stock_id ??
      null,

    replacementProductId:
      record.replacementProductId ??
      record.replacement_product_id ??
      null,

    replacementProductName:
      record.replacementProductName ??
      record.replacement_product_name ??
      null,

    replacementQuantity:
      record.replacementQuantity ??
      record.replacement_quantity ??
      null,

    replacementFlavour:
      record.replacementFlavour ??
      record.replacement_flavour ??
      null,

    replacementBatchNumber:
      record.replacementBatchNumber ??
      record.replacement_batch_number ??
      null,
  };
}

// ==========================================
// NORMALIZE RETURN HISTORY
//
// Preserve the backend's existing record
// ordering and saved stock information.
// ==========================================

function normalizeReturnHistory(records) {
  if (!Array.isArray(records)) {
    throw new Error(
      "Invalid return history response."
    );
  }

  const seenIds = new Set();

  return records.map((record) => {
    if (
      !record ||
      typeof record !== "object" ||
      Array.isArray(record)
    ) {
      throw new Error(
        "Invalid product return record."
      );
    }

    const normalized =
      normalizeReturnRecord(record);

    if (!validReturnId(normalized.id)) {
      throw new Error(
        "Return history contains an invalid return ID."
      );
    }

    const id = Number(normalized.id);

    if (seenIds.has(id)) {
      throw new Error(
        `Duplicate return record #${id} received from Spring Boot.`
      );
    }

    seenIds.add(id);

    return {
      ...normalized,
      id,
    };
  });
}

// ==========================================
// NEW: NORMALIZE REPLACEMENT BATCH RECORD
//
// Database source:
//
// public.sales_return_replacements
//
// Confirmed database columns:
//
// id
// return_id
// vehicle_stock_id
// product_id
// product_name
// flavour
// replacement_batch_number
// quantity
// issued_at
//
// Each replacement record belongs to
// one saved product return.
//
// Multiple production batches can be
// used to fulfil the same replacement.
// ==========================================

function normalizeReplacementRecord(
  record,
  expectedReturnId
) {
  if (
    !record ||
    typeof record !== "object" ||
    Array.isArray(record)
  ) {
    throw new Error(
      "Invalid replacement batch record."
    );
  }

  const id =
    record.id ??
    record.replacementId ??
    record.replacement_id ??
    null;

  const returnId =
    record.returnId ??
    record.return_id ??
    null;

  const vehicleStockId =
    record.vehicleStockId ??
    record.vehicle_stock_id ??
    null;

  const quantity =
    optionalQuantity(
      record.quantity ??
      record.replacementQuantity ??
      record.replacement_quantity
    );

  if (!validReturnId(id)) {
    throw new Error(
      "A replacement record contains an invalid ID."
    );
  }

  if (
    !validReturnId(returnId) ||
    Number(returnId) !== Number(expectedReturnId)
  ) {
    throw new Error(
      "Replacement batch information does not belong " +
      "to the selected product return."
    );
  }

  if (
    !validReturnId(vehicleStockId)
  ) {
    throw new Error(
      "Invalid replacement vehicle stock ID."
    );
  }

  if (
    quantity === null ||
    quantity <= 0
  ) {
    throw new Error(
      "Invalid recorded replacement quantity."
    );
  }

  return {
    ...record,

    id: Number(id),

    returnId: Number(returnId),

    vehicleStockId: Number(vehicleStockId),

    productId:
      record.productId ??
      record.product_id ??
      null,

    productName:
      record.productName ??
      record.product_name ??
      null,

    flavour:
      record.flavour ??
      null,

    replacementBatchNumber:
      record.replacementBatchNumber ??
      record.replacement_batch_number ??
      null,

    quantity,

    issuedAt:
      record.issuedAt ??
      record.issued_at ??
      null,
  };
}

// ==========================================
// NEW: NORMALIZE COMPLETE RETURN DETAILS
//
// GET /api/sales/returns/{returnId}
//
// Main return information is retrieved
// from sales_product_returns.
//
// Replacement allocations are retrieved
// from sales_return_replacements.
//
// Historical returns created before
// replacement batch recording was added
// may contain:
//
// replacements = []
//
// replacementQuantity > 0
//
// This is a valid historical response.
//
// Missing replacement records do not
// mean that no replacements were issued.
//
// Never fabricate a batch number.
// Never use the original returned batch
// as an assumed replacement batch.
// ==========================================

function normalizeReturnDetails(
  response,
  expectedReturnId
) {
  if (
    !response ||
    typeof response !== "object" ||
    Array.isArray(response)
  ) {
    throw new Error(
      "Invalid product return details response."
    );
  }

  const result =
    normalizeReturnRecord(response);

  if (
    !validReturnId(result.id) ||
    Number(result.id) !== Number(expectedReturnId)
  ) {
    throw new Error(
      "The server returned details for a different return."
    );
  }

  const rawReplacements =
    response.replacements ??
    response.replacementRecords ??
    response.replacement_records;

  // An empty array is valid.
  // A missing or invalid array is not
  // silently treated as historical data.

  if (!Array.isArray(rawReplacements)) {
    throw new Error(
      "Replacement batch information is missing from " +
      "the return details API. Check SalesReturnService.java."
    );
  }

  const seenReplacementIds = new Set();

  const replacements =
    rawReplacements.map((record) => {
      const replacement =
        normalizeReplacementRecord(
          record,
          expectedReturnId
        );

      if (
        seenReplacementIds.has(
          replacement.id
        )
      ) {
        throw new Error(
          "Duplicate replacement records received from Spring Boot."
        );
      }

      seenReplacementIds.add(
        replacement.id
      );

      return replacement;
    });

  // ========================================
  // REPLACEMENT HISTORY AVAILABILITY
  // ========================================

  const hasReplacementRecords =
    replacements.length > 0;

  // Sum only actual saved replacement rows.
  //
  // Historical returns with no replacement
  // rows retain a NULL recorded quantity.

  const recordedReplacementQuantity =
    hasReplacementRecords
      ? replacements.reduce(
          (sum, replacement) =>
            sum + replacement.quantity,
          0
        )
      : null;

  const expectedReplacementQuantity =
    optionalQuantity(
      result.replacementQuantity
    );

  // ========================================
  // BATCH TRACEABILITY
  //
  // Every saved replacement record must
  // have an actual recorded batch number
  // before the batch details are complete.
  // ========================================

  const allBatchNumbersAvailable =
    hasReplacementRecords &&
    replacements.every(
      (replacement) =>
        replacement.replacementBatchNumber != null &&
        String(
          replacement.replacementBatchNumber
        ).trim() !== ""
    );

  const quantityMatched =
    hasReplacementRecords &&
    expectedReplacementQuantity !== null &&
    recordedReplacementQuantity ===
      expectedReplacementQuantity;

  // ========================================
  // PRESERVE BACKEND VERIFICATION FLAGS
  //
  // If the backend reports incomplete
  // records, do not override that result.
  // ========================================

  const backendRecordsAvailable =
    response.replacementRecordsAvailable ??
    response.replacement_records_available;

  const backendBatchDetailsAvailable =
    response.replacementBatchDetailsAvailable ??
    response.replacement_batch_details_available;

  const backendRecordsComplete =
    response.replacementRecordsComplete ??
    response.replacement_records_complete;

  const replacementRecordsAvailable =
    hasReplacementRecords &&
    (
      backendRecordsAvailable == null ||
      booleanValue(backendRecordsAvailable)
    );

  const replacementBatchDetailsAvailable =
    allBatchNumbersAvailable &&
    (
      backendBatchDetailsAvailable == null ||
      booleanValue(
        backendBatchDetailsAvailable
      )
    );

  const replacementRecordsComplete =
    replacementRecordsAvailable &&
    replacementBatchDetailsAvailable &&
    quantityMatched &&
    (
      backendRecordsComplete == null ||
      booleanValue(backendRecordsComplete)
    );

  // ========================================
  // VERIFY OPTIONAL SERVER TOTALS
  //
  // Do not silently accept a mismatch
  // between saved detail rows and the
  // totals provided by the backend.
  // ========================================

  const backendRecordCount =
    response.replacementRecordCount ??
    response.replacement_record_count;

  if (
    backendRecordCount != null &&
    optionalQuantity(backendRecordCount) !==
      replacements.length
  ) {
    throw new Error(
      "Replacement record count does not match " +
      "the returned replacement details."
    );
  }

  const backendRecordedQuantity =
    response.recordedReplacementQuantity ??
    response.recorded_replacement_quantity;

  if (
    hasReplacementRecords &&
    backendRecordedQuantity != null &&
    optionalQuantity(backendRecordedQuantity) !==
      recordedReplacementQuantity
  ) {
    throw new Error(
      "Recorded replacement quantity does not match " +
      "the saved replacement batch records."
    );
  }

  return {
    ...result,

    id: Number(result.id),

    replacements,

    replacementRecordsAvailable,

    replacementRecordCount:
      replacements.length,

    recordedReplacementQuantity,

    replacementBatchDetailsAvailable,

    replacementRecordsComplete,
  };
}

// ==========================================
// NEW: LOAD COMPLETE RETURN FROM BACKEND
//
// Uses the new read-only endpoint:
//
// GET /api/sales/returns/{returnId}
//
// No Sales Manager ID or vehicle ID is
// supplied by the frontend.
//
// Spring Boot independently validates:
// - Authenticated Sales Manager.
// - Enabled account.
// - Return ownership.
// - Selected vehicle authorization.
// ==========================================

async function getReturnDetails(
  returnId,
  signal
) {
  if (!validReturnId(returnId)) {
    throw new Error(
      "Invalid product return ID."
    );
  }

  const id = Number(returnId);

  const result = await request(
    `/api/sales/returns/${id}`,
    {
      method: "GET",
      signal,
    }
  );

  return normalizeReturnDetails(
    result,
    id
  );
}

// ==========================================
// PRODUCT LABEL
// ==========================================

function productLabel(product) {
  return [
    product?.productName,

    product?.flavour,

    product?.size
      ? `(${product.size})`
      : "",
  ]
    .filter(Boolean)
    .join(" - ");
}

// ==========================================
// PRODUCT ID AND FLAVOUR HELPERS
// ==========================================

function sameProduct(first, second) {
  return (
    first &&
    second &&

    String(first.productId) ===
      String(second.productId) &&

    String(first.flavour || "")
      .trim()
      .toLowerCase() ===

      String(second.flavour || "")
        .trim()
        .toLowerCase()
  );
}

// ==========================================
// NORMALIZE RETURNABLE PRODUCT CATALOG
//
// Existing catalogue behaviour preserved.
// ==========================================

function normalizeReturnableProducts(products) {
  if (!Array.isArray(products)) {
    throw new Error(
      "Invalid returnable products response."
    );
  }

  return products.map((product, index) => ({
    ...product,

    selectionKey: String(index),

    productId: String(
      product.productId ?? ""
    ),

    productName:
      product.productName ||
      "Unknown Product",

    flavour:
      product.flavour || "",

    size:
      product.size || "",
  }));
}

// ==========================================
// NORMALIZE LORRY INVENTORY
// ==========================================

function normalizeLorryProducts(products) {
  if (!Array.isArray(products)) {
    throw new Error(
      "Invalid lorry inventory response."
    );
  }

  return products.map((product) => ({
    ...product,

    stockId:
      product.stockId,

    productId:
      String(product.productId ?? ""),

    availableQuantity:
      Number(product.availableQuantity ?? 0),
  }));
}

// ==========================================
// SALES RETURNS PANEL
// ==========================================

export default function SalesReturnsPanel({
  vehicleNumber,
  onReturnCreated,
}) {

  // ========================================
  // PRODUCT AND HISTORY STATES
  // ========================================

  const [
    returnableProducts,
    setReturnableProducts,
  ] = useState([]);

  const [
    lorryProducts,
    setLorryProducts,
  ] = useState([]);

  const [history, setHistory] =
    useState([]);

  // ========================================
  // UPDATED: SELECTED RETURN DETAILS
  //
  // selectedReturnId:
  // ID selected from the history table.
  //
  // selectedReturnDetails:
  // Complete saved return information
  // retrieved from Spring Boot.
  //
  // Details are no longer obtained only
  // from the return history summary row.
  // ========================================

  const [
    selectedReturnId,
    setSelectedReturnId,
  ] = useState(null);

  const [
    selectedReturnDetails,
    setSelectedReturnDetails,
  ] = useState(null);

  const [
    detailsLoading,
    setDetailsLoading,
  ] = useState(false);

  const [
    detailsRefreshing,
    setDetailsRefreshing,
  ] = useState(false);

  const [
    detailsError,
    setDetailsError,
  ] = useState("");

  // ========================================
  // NEW: RETURN DETAILS REQUEST REFERENCES
  //
  // Prevent outdated responses from
  // replacing the selected return.
  //
  // Cancel outstanding requests when
  // the details popup is closed.
  // ========================================

  const mountedRef =
    useRef(false);

  const detailsRequestRef =
    useRef(null);

  const detailsRequestIdRef =
    useRef(0);

  const selectedReturnIdRef =
    useRef(null);

  // ========================================
  // SHOP DETAILS
  // ========================================

  const [shopName, setShopName] =
    useState("");

  const [shopPhone, setShopPhone] =
    useState("");

  // ========================================
  // RETURNED PRODUCT DETAILS
  // ========================================

  const [
    returnedProductKey,
    setReturnedProductKey,
  ] = useState("");

  const [batchNumber, setBatchNumber] =
    useState("");

  const [
    returnedQuantity,
    setReturnedQuantity,
  ] = useState("1");

  const [returnDate, setReturnDate] =
    useState(sriLankaDate());

  const [returnReason, setReturnReason] =
    useState("");

  const [otherReason, setOtherReason] =
    useState("");

  // ========================================
  // REPLACEMENT PRODUCT DETAILS
  // ========================================

  const [
    replacementStockId,
    setReplacementStockId,
  ] = useState("");

  // ========================================
  // LOADING AND MESSAGE STATES
  // ========================================

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // ========================================
  // DUPLICATE SUBMISSION PROTECTION
  //
  // Existing receipt key and retry
  // functionality remain unchanged.
  // ========================================

  const receiptKeyRef = useRef(
    crypto.randomUUID()
  );

  const savingRef =
    useRef(false);

  const pendingPayloadRef =
    useRef(null);

  // Prevent older history requests from
  // overwriting newer history results.

  const historyRequestIdRef =
    useRef(0);

  // ========================================
  // NEW: CLOSE RETURN DETAILS
  //
  // Cancel the current GET request.
  //
  // Clear only the frontend selection.
  //
  // Never delete or modify the saved
  // product return.
  // ========================================

  const handleCloseReturnDetails =
    useCallback(() => {

      detailsRequestIdRef.current += 1;

      detailsRequestRef.current?.abort();

      detailsRequestRef.current = null;

      selectedReturnIdRef.current = null;

      setSelectedReturnId(null);

      setSelectedReturnDetails(null);

      setDetailsLoading(false);

      setDetailsRefreshing(false);

      setDetailsError("");

    }, []);

  // ========================================
  // LOAD PRODUCTS AND RETURN HISTORY
  //
  // Existing endpoints preserved:
  //
  // GET /api/sales/returns/products
  //
  // GET /api/sales/bills/products
  //
  // GET /api/sales/returns
  //
  // The return history still contains
  // records for the authenticated Sales
  // Manager and selected lorry.
  // ========================================

  const refreshData = useCallback(async () => {
    if (!mountedRef.current) {
      return false;
    }

    const requestId =
      ++historyRequestIdRef.current;

    setRefreshing(true);

    try {
      const [
        catalog,
        stock,
        returns,
      ] = await Promise.all([

        request(
          "/api/sales/returns/products"
        ),

        salesBillingApi.getProducts(),

        request(
          "/api/sales/returns"
        ),
      ]);

      const normalizedCatalog =
        normalizeReturnableProducts(catalog);

      const normalizedStock =
        normalizeLorryProducts(stock);

      const normalizedHistory =
        normalizeReturnHistory(returns);

      if (
        !mountedRef.current ||
        requestId !== historyRequestIdRef.current
      ) {
        return false;
      }

      setReturnableProducts(
        normalizedCatalog
      );

      setLorryProducts(
        normalizedStock
      );

      setHistory(
        normalizedHistory
      );

      // ====================================
      // PRESERVE AUTHORIZED SELECTION
      //
      // If a previously selected return
      // is no longer present in the
      // refreshed history, close its details.
      // ====================================

      const currentId =
        selectedReturnIdRef.current;

      if (
        currentId != null &&
        !normalizedHistory.some(
          (record) =>
            Number(record.id) ===
            Number(currentId)
        )
      ) {
        handleCloseReturnDetails();
      }

      setError("");

      return true;

    } catch (err) {

      if (
        mountedRef.current &&
        requestId === historyRequestIdRef.current
      ) {
        setError(
          err.message ||
          "Unable to load return information."
        );
      }

      return false;

    } finally {

      if (
        mountedRef.current &&
        requestId === historyRequestIdRef.current
      ) {
        setLoading(false);

        setRefreshing(false);
      }
    }

  }, [handleCloseReturnDetails]);

  // ========================================
  // INITIAL DATA LOAD
  //
  // Cancel outstanding details requests
  // when leaving the Returns section.
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    refreshData();

    return () => {
      mountedRef.current = false;

      historyRequestIdRef.current += 1;

      detailsRequestIdRef.current += 1;

      detailsRequestRef.current?.abort();

      detailsRequestRef.current = null;

      selectedReturnIdRef.current = null;
    };

  }, [refreshData]);

  // ========================================
  // SELECTED RETURN HISTORY SUMMARY
  //
  // Only returns already provided by the
  // authenticated history endpoint can
  // be selected.
  // ========================================

  const selectedReturn = useMemo(() => {
    if (!validReturnId(selectedReturnId)) {
      return null;
    }

    return history.find(
      (record) =>
        Number(record.id) ===
        Number(selectedReturnId)
    ) || null;

  }, [
    history,
    selectedReturnId,
  ]);

  // ========================================
  // NEW: LOAD COMPLETE RETURN DETAILS
  //
  // GET /api/sales/returns/{returnId}
  //
  // Retrieve the authoritative saved
  // product return and replacement
  // allocation records.
  //
  // No write operation takes place here.
  // ========================================

  const loadReturnDetails = useCallback(
    async (
      returnId,
      { refresh = false } = {}
    ) => {

      if (!mountedRef.current) {
        return null;
      }

      if (!validReturnId(returnId)) {
        setDetailsError(
          "Invalid product return ID."
        );

        return null;
      }

      const id = Number(returnId);

      // Refresh requests must still belong
      // to the currently selected return.

      if (
        refresh &&
        selectedReturnIdRef.current !== id
      ) {
        return null;
      }

      // Cancel an earlier details request
      // before starting another request.

      detailsRequestRef.current?.abort();

      const controller =
        new AbortController();

      detailsRequestRef.current =
        controller;

      const requestId =
        ++detailsRequestIdRef.current;

      selectedReturnIdRef.current = id;

      setSelectedReturnId(id);

      setDetailsError("");

      if (refresh) {

        setDetailsRefreshing(true);

      } else {

        setSelectedReturnDetails(null);

        setDetailsLoading(true);

        setDetailsRefreshing(false);
      }

      // ====================================
      // REQUEST TIMEOUT
      // ====================================

      let timedOut = false;

      const timeout = window.setTimeout(
        () => {
          timedOut = true;
          controller.abort();
        },
        RETURN_DETAILS_TIMEOUT
      );

      try {

        const details =
          await getReturnDetails(
            id,
            controller.signal
          );

        // Ignore outdated or cancelled
        // responses.

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestId !== detailsRequestIdRef.current ||
          selectedReturnIdRef.current !== id
        ) {
          return null;
        }

        setSelectedReturnDetails(details);

        setDetailsError("");

        return details;

      } catch (err) {

        if (
          !mountedRef.current ||
          requestId !== detailsRequestIdRef.current ||
          selectedReturnIdRef.current !== id
        ) {
          return null;
        }

        if (
          err?.name === "AbortError" &&
          !timedOut
        ) {
          return null;
        }

        // Do not display previously loaded
        // sensitive details if authorization
        // or retrieval has failed.

        setSelectedReturnDetails(null);

        if (timedOut) {

          setDetailsError(
            "Loading product return details timed out. " +
            "Please try again."
          );

        } else if (err?.status === 404) {

          setDetailsError(
            "This return is unavailable or does not " +
            "belong to your selected lorry and account."
          );

        } else if (err?.status === 403) {

          setDetailsError(
            "You do not have permission to view this product return."
          );

        } else if (err?.status === 401) {

          setDetailsError(
            "Your login session has expired. " +
            "Please log in again."
          );

        } else {

          setDetailsError(
            err?.message ||
            "Unable to load complete product return details."
          );
        }

        return null;

      } finally {

        window.clearTimeout(timeout);

        if (
          requestId === detailsRequestIdRef.current
        ) {

          detailsRequestRef.current = null;

          if (mountedRef.current) {

            setDetailsLoading(false);

            setDetailsRefreshing(false);
          }
        }
      }
    },
    []
  );

  // ========================================
  // UPDATED: OPEN RETURN DETAILS
  //
  // Previously, only the return history
  // record was passed to the details popup.
  //
  // Now the full record is requested
  // directly from the backend.
  // ========================================

  const handleViewReturn = useCallback(
    async (returnRecord) => {

      if (
        !returnRecord ||
        !validReturnId(returnRecord.id)
      ) {
        return null;
      }

      const id =
        Number(returnRecord.id);

      const exists = history.some(
        (item) =>
          Number(item.id) === id
      );

      if (!exists) {
        return null;
      }

      return loadReturnDetails(id);

    },
    [
      history,
      loadReturnDetails,
    ]
  );

  // ========================================
  // NEW: REFRESH SELECTED RETURN DETAILS
  //
  // Read-only refresh.
  //
  // Does not reload replacement stock
  // or submit another return.
  // ========================================

  const handleRefreshReturnDetails =
    useCallback(async () => {

      const id =
        selectedReturnIdRef.current;

      if (
        !validReturnId(id) ||
        detailsRequestRef.current
      ) {
        return null;
      }

      return loadReturnDetails(
        id,
        {
          refresh: true,
        }
      );

    }, [loadReturnDetails]);

  // ========================================
  // SELECTED RETURNED PRODUCT
  // ========================================

  const selectedReturnedProduct = useMemo(
    () =>
      returnableProducts.find(
        (product) =>
          product.selectionKey ===
          returnedProductKey
      ),
    [
      returnableProducts,
      returnedProductKey,
    ]
  );

  // ========================================
  // MATCHING REPLACEMENT PRODUCTS
  //
  // Existing policy remains unchanged:
  //
  // - Same product.
  // - Same flavour.
  // - Equal quantity.
  //
  // No second vehicle selection.
  // ========================================

  const replacementOptions = useMemo(
    () =>
      lorryProducts.filter(
        (product) =>
          selectedReturnedProduct &&

          sameProduct(
            selectedReturnedProduct,
            product
          ) &&

          Number(
            product.availableQuantity
          ) > 0
      ),
    [
      lorryProducts,
      selectedReturnedProduct,
    ]
  );

  // ========================================
  // SELECTED REPLACEMENT STOCK
  // ========================================

  const selectedReplacement = useMemo(
    () =>
      replacementOptions.find(
        (product) =>
          String(product.stockId) ===
          String(replacementStockId)
      ),
    [
      replacementOptions,
      replacementStockId,
    ]
  );

  // ========================================
  // QUANTITY VALIDATION
  // ========================================

  const quantityNumber =
    Number(returnedQuantity);

  const availableQuantity = Number(
    selectedReplacement?.availableQuantity ??
    0
  );

  const validQuantity =
    Number.isSafeInteger(quantityNumber) &&
    quantityNumber > 0 &&
    quantityNumber <= availableQuantity;

  const stockAfterReplacement =
    availableQuantity -
    quantityNumber;

  // ========================================
  // RETURN REASON
  // ========================================

  const actualReason =
    returnReason === "Other"
      ? otherReason.trim()
      : returnReason.trim();

  // ========================================
  // CHANGE RETURNED PRODUCT
  // ========================================

  function selectReturnedProduct(value) {
    setReturnedProductKey(value);

    setReplacementStockId("");

    setSuccess("");
  }

  // ========================================
  // RESET RETURN FORM
  //
  // Existing receipt key generation
  // and form behaviour preserved.
  // ========================================

  function resetReturnForm() {
    setShopName("");

    setShopPhone("");

    setReturnedProductKey("");

    setBatchNumber("");

    setReturnedQuantity("1");

    setReturnDate(
      sriLankaDate()
    );

    setReturnReason("");

    setOtherReason("");

    setReplacementStockId("");

    pendingPayloadRef.current = null;

    receiptKeyRef.current =
      crypto.randomUUID();
  }

  // ========================================
  // SAVE RETURN AND ISSUE REPLACEMENT
  //
  // Existing functionality preserved.
  //
  // No original invoice required.
  //
  // No Admin approval required.
  //
  // No lorry ID supplied by React.
  //
  // Spring Boot performs aggregate and
  // production batch stock deductions
  // within the same transaction.
  //
  // The updated backend additionally
  // saves actual replacement batch rows.
  // ========================================

  async function submitReturn(event) {
    event.preventDefault();

    if (savingRef.current) {
      return;
    }

    setError("");

    setSuccess("");

    // ------------------------------------
    // SHOP NAME
    // ------------------------------------

    if (!shopName.trim()) {

      setError(
        "Shop or customer name is required."
      );

      return;
    }

    // ------------------------------------
    // RETURNED PRODUCT
    // ------------------------------------

    if (!selectedReturnedProduct) {

      setError(
        "Select the returned product."
      );

      return;
    }

    // ------------------------------------
    // BATCH NUMBER
    // ------------------------------------

    if (!batchNumber.trim()) {

      setError(
        "Enter the batch number printed on the returned product."
      );

      return;
    }

    // ------------------------------------
    // REPLACEMENT STOCK
    // ------------------------------------

    if (!selectedReplacement) {

      setError(
        "Select a replacement product from the active lorry."
      );

      return;
    }

    // ------------------------------------
    // PRODUCT MATCHING
    // ------------------------------------

    if (
      !sameProduct(
        selectedReturnedProduct,
        selectedReplacement
      )
    ) {

      setError(
        "Replacement must match the returned product and flavour."
      );

      return;
    }

    // ------------------------------------
    // VALIDATE QUANTITY
    // ------------------------------------

    if (!validQuantity) {

      setError(
        "Returned quantity must be a positive whole number " +
        "and cannot exceed available replacement stock."
      );

      return;
    }

    // ------------------------------------
    // RETURN DATE
    // ------------------------------------

    if (!returnDate) {

      setError(
        "Return date is required."
      );

      return;
    }

    if (returnDate > sriLankaDate()) {

      setError(
        "Return date cannot be in the future."
      );

      return;
    }

    // ------------------------------------
    // RETURN REASON
    // ------------------------------------

    if (!actualReason) {

      setError(
        "Select or enter a return reason."
      );

      return;
    }

    if (actualReason.length > 500) {

      setError(
        "Return reason cannot exceed 500 characters."
      );

      return;
    }

    // ------------------------------------
    // BUILD EXISTING REQUEST
    //
    // Existing CreateSalesReturnRequest
    // DTO remains unchanged.
    //
    // Replacement batch allocation is
    // performed automatically by Spring Boot.
    // ------------------------------------

    const payload = {

      receiptKey:
        receiptKeyRef.current,

      shopName:
        shopName.trim(),

      shopPhone:
        shopPhone.trim(),

      productId:
        String(
          selectedReturnedProduct.productId
        ),

      flavour:
        String(
          selectedReturnedProduct.flavour
        ),

      batchNumber:
        batchNumber.trim(),

      returnedQuantity:
        quantityNumber,

      returnDate,

      returnReason:
        actualReason,

      replacementStockId:
        Number(
          selectedReplacement.stockId
        ),

      replacementQuantity:
        quantityNumber,
    };

    // ------------------------------------
    // PROTECT UNCERTAIN NETWORK RETRIES
    // ------------------------------------

    const serializedPayload =
      JSON.stringify(payload);

    if (
      pendingPayloadRef.current &&

      pendingPayloadRef.current !==
        serializedPayload
    ) {

      setError(
        "A previous return submission has an uncertain result. " +
        "Check Return History before starting a different return."
      );

      return;
    }

    // ------------------------------------
    // CONFIRM PHYSICAL REPLACEMENT
    // ------------------------------------

    const confirmed = window.confirm(

      "Confirm Product Return & Replacement\n\n" +

      `Shop: ${shopName.trim()}\n` +

      `Returned Product: ${productLabel(
        selectedReturnedProduct
      )}\n` +

      `Batch Number: ${batchNumber.trim()}\n` +

      `Returned Quantity: ${quantityNumber}\n` +

      `Return Reason: ${actualReason}\n\n` +

      `Replacement Product: ${productLabel(
        selectedReplacement
      )}\n` +

      `Replacement Quantity: ${quantityNumber}\n` +

      `Active Lorry: ${
        vehicleNumber ||
        "Selected sales vehicle"
      }\n\n` +

      "The replacement quantity will be deducted " +
      "immediately from available lorry stock. " +

      "Do you want to continue?"
    );

    if (!confirmed) {
      return;
    }

    savingRef.current = true;

    setSaving(true);

    pendingPayloadRef.current =
      serializedPayload;

    let saved;

    // ------------------------------------
    // SAVE THROUGH SPRING BOOT
    // ------------------------------------

    try {

      saved = await request(
        "/api/sales/returns",
        {
          method: "POST",

          body: serializedPayload,
        }
      );

    } catch (err) {

      if (mountedRef.current) {

        setError(

          (
            err.message ||
            "Unable to save product return."
          ) +

          " If the request may have succeeded, " +
          "refresh Return History before retrying."
        );

        setSaving(false);
      }

      savingRef.current = false;

      // Preserve the original receipt key.
      //
      // Retrying must not deduct
      // replacement stock twice.

      return;
    }

    // ------------------------------------
    // SUCCESS
    //
    // Spring Boot has successfully
    // returned the saved return record.
    // ------------------------------------

    const returnedCount =
      quantityNumber;

    if (mountedRef.current) {

      resetReturnForm();

      setSuccess(

        `Return #${saved?.id ?? "saved"} recorded successfully. ` +

        `${returnedCount} replacement units were issued ` +

        "and deducted from the active lorry. " +

        "No Admin approval is required."
      );
    }

    // ------------------------------------
    // REFRESH RETURNS AND INVENTORY
    //
    // Newly saved return records appear
    // with their View Details buttons.
    //
    // Keep submission protection active
    // until the refresh completes.
    // ------------------------------------

    try {

      if (mountedRef.current) {

        const refreshed =
          await refreshData();

        if (
          refreshed &&
          mountedRef.current
        ) {

          setSuccess(

            `Return #${saved?.id ?? "saved"} recorded successfully. ` +

            `${returnedCount} replacement units were deducted ` +

            "from the active lorry."
          );
        }
      }

      // ----------------------------------
      // REFRESH MAIN DASHBOARD INVENTORY
      // ----------------------------------

      if (
        typeof onReturnCreated === "function"
      ) {

        try {

          await onReturnCreated(saved);

        } catch (callbackError) {

          console.warn(
            "Return saved, but dashboard refresh failed:",
            callbackError
          );
        }
      }

    } finally {

      savingRef.current = false;

      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }

  // ========================================
  // HANDLE MANUAL REFRESH
  //
  // Refresh existing return history and
  // lorry inventory.
  //
  // If details are currently selected,
  // refresh that saved return as well.
  // ========================================

  async function handleRefresh() {

    const loaded =
      await refreshData();

    if (
      loaded &&
      mountedRef.current
    ) {

      const currentId =
        selectedReturnIdRef.current;

      if (
        validReturnId(currentId)
      ) {

        await loadReturnDetails(
          currentId,
          {
            refresh: true,
          }
        );
      }

      if (mountedRef.current) {

        setSuccess(
          "Return history and lorry inventory refreshed."
        );
      }
    }
  }

  // ========================================
  // AUTHORITATIVE SELECTED RETURN
  //
  // Only display the complete response
  // when its ID matches the current
  // authorized history selection.
  //
  // Do not fall back to incomplete history
  // data when the details request fails.
  // ========================================

  const completeSelectedReturn =
    selectedReturn &&
    selectedReturnDetails &&
    Number(selectedReturn.id) ===
      Number(selectedReturnDetails.id)

      ? selectedReturnDetails

      : null;

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section className="space-y-6">

      {/* ================================== */}
      {/* PAGE HEADER */}
      {/* ================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h2 className="flex items-center gap-2 text-2xl font-bold text-[#17265B]">

            <RotateCcw
              size={23}
              className="text-[#3654FF]"
            />

            Product Returns & Replacements

          </h2>

          <p className="mt-2 text-sm text-slate-600">

            Record returned products and issue replacements
            directly from your selected lorry.

          </p>

        </div>

        <button
          type="button"

          onClick={handleRefresh}

          disabled={
            refreshing ||
            saving ||
            detailsRefreshing
          }

          className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-semibold text-[#3654FF] disabled:opacity-50"
        >

          <RefreshCw
            size={17}
            className={
              refreshing
                ? "animate-spin"
                : ""
            }
          />

          {refreshing
            ? "Refreshing..."
            : "Refresh"}

        </button>

      </div>

      {/* ================================== */}
      {/* RETURN POLICY INFORMATION */}
      {/* ================================== */}

      <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">

        The Sales Manager can record returns and
        issue replacement products directly.

        No original invoice or Admin approval is required.

      </div>

      {/* ================================== */}
      {/* STOCK SAFETY INFORMATION */}
      {/* ================================== */}

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">

        <div className="flex items-start gap-2">

          <AlertTriangle
            size={19}
            className="shrink-0"
          />

          <p>

            Returned ice cream is recorded as
            quarantined stock and must not be added
            to saleable inventory. Replacement products
            are deducted from the current lorry.

          </p>

        </div>

      </div>

      {/* ================================== */}
      {/* ERROR MESSAGE */}
      {/* ================================== */}

      {error && (

        <div
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >

          {error}

        </div>

      )}

      {/* ================================== */}
      {/* SUCCESS MESSAGE */}
      {/* ================================== */}

      {success && (

        <div
          role="status"
          className="rounded-xl bg-green-50 p-4 text-sm text-green-700"
        >

          {success}

        </div>

      )}

      {/* ================================== */}
      {/* EXISTING RETURN FORM */}
      {/* ================================== */}

      <form
        onSubmit={submitReturn}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >

        {/* ================================== */}
        {/* RETURNED PRODUCT DETAILS */}
        {/* ================================== */}

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <Package size={20} />

          Returned Product Details

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Enter the details of the products received
          back from the shop.

        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">

          {/* SHOP NAME */}

          <div>

            <label
              htmlFor="return-shop-name"
              className="mb-2 block text-sm font-semibold"
            >

              Shop / Customer Name

            </label>

            <input
              id="return-shop-name"

              value={shopName}

              onChange={(event) =>
                setShopName(
                  event.target.value
                )
              }

              maxLength={200}

              required

              className={inputClass}

              placeholder="Enter shop name"

              disabled={saving}
            />

          </div>

          {/* SHOP PHONE */}

          <div>

            <label
              htmlFor="return-shop-phone"
              className="mb-2 block text-sm font-semibold"
            >

              Shop Phone (Optional)

            </label>

            <input
              id="return-shop-phone"

              type="tel"

              value={shopPhone}

              onChange={(event) =>
                setShopPhone(
                  event.target.value
                )
              }

              maxLength={30}

              className={inputClass}

              placeholder="07XXXXXXXX"

              disabled={saving}
            />

          </div>

          {/* RETURNED PRODUCT */}

          <div className="sm:col-span-2">

            <label
              htmlFor="returned-product"
              className="mb-2 block text-sm font-semibold"
            >

              Returned Product

            </label>

            <select
              id="returned-product"

              value={returnedProductKey}

              onChange={(event) =>
                selectReturnedProduct(
                  event.target.value
                )
              }

              required

              disabled={
                loading ||
                saving
              }

              className={inputClass}
            >

              <option value="">

                {loading
                  ? "Loading products..."
                  : "Select returned product"}

              </option>

              {returnableProducts.map(
                (product) => (

                  <option
                    key={
                      product.selectionKey
                    }

                    value={
                      product.selectionKey
                    }
                  >

                    {productLabel(product)}

                  </option>

                )
              )}

            </select>

            <p className="mt-2 text-xs text-slate-500">

              Products are loaded from the factory
              catalog. The returned product does not
              need to be available on the lorry.

            </p>

          </div>

          {/* BATCH NUMBER */}

          <div>

            <label
              htmlFor="return-batch"
              className="mb-2 block text-sm font-semibold"
            >

              Original Batch Number

            </label>

            <input
              id="return-batch"

              value={batchNumber}

              onChange={(event) =>
                setBatchNumber(
                  event.target.value
                )
              }

              placeholder="e.g. BATCH-026"

              className={inputClass}

              maxLength={100}

              required

              disabled={saving}
            />

          </div>

          {/* RETURNED QUANTITY */}

          <div>

            <label
              htmlFor="return-quantity"
              className="mb-2 block text-sm font-semibold"
            >

              Returned Quantity

            </label>

            <input
              id="return-quantity"

              type="number"

              min="1"

              step="1"

              value={returnedQuantity}

              onChange={(event) =>
                setReturnedQuantity(
                  event.target.value
                )
              }

              className={inputClass}

              required

              disabled={saving}
            />

          </div>

          {/* RETURN DATE */}

          <div>

            <label
              htmlFor="return-date"
              className="mb-2 block text-sm font-semibold"
            >

              Date Returned

            </label>

            <input
              id="return-date"

              type="date"

              value={returnDate}

              max={sriLankaDate()}

              onChange={(event) =>
                setReturnDate(
                  event.target.value
                )
              }

              className={inputClass}

              required

              disabled={saving}
            />

          </div>

          {/* REASON */}

          <div>

            <label
              htmlFor="return-reason"
              className="mb-2 block text-sm font-semibold"
            >

              Reason for Return

            </label>

            <select
              id="return-reason"

              value={returnReason}

              onChange={(event) =>
                setReturnReason(
                  event.target.value
                )
              }

              className={inputClass}

              required

              disabled={saving}
            >

              <option value="">

                Select reason

              </option>

              <option value="Damaged packaging">

                Damaged packaging

              </option>

              <option value="Defective product">

                Defective product

              </option>

              <option value="Temperature or quality issue">

                Temperature or quality issue

              </option>

              <option value="Expired product">

                Expired product

              </option>

              <option value="Incorrect product supplied">

                Incorrect product supplied

              </option>

              <option value="Other">

                Other

              </option>

            </select>

          </div>

          {/* CUSTOM REASON */}

          {returnReason === "Other" && (

            <div className="sm:col-span-2">

              <label
                htmlFor="other-return-reason"
                className="mb-2 block text-sm font-semibold"
              >

                Specify Return Reason

              </label>

              <textarea
                id="other-return-reason"

                value={otherReason}

                onChange={(event) =>
                  setOtherReason(
                    event.target.value
                  )
                }

                maxLength={500}

                required

                rows={3}

                disabled={saving}

                placeholder="Explain why the product is being returned"

                className={inputClass}
              />

            </div>

          )}

        </div>

        {/* ================================== */}
        {/* REPLACEMENT PRODUCT DETAILS */}
        {/* ================================== */}

        <div className="my-6 border-t border-slate-200" />

        <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">

          <Truck size={20} />

          Replacement From Current Lorry

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Select the replacement stock from the lorry
          already assigned to your active sales session.

        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">

          {/* REPLACEMENT PRODUCT */}

          <div>

            <label
              htmlFor="replacement-product"
              className="mb-2 block text-sm font-semibold"
            >

              Replacement Product

            </label>

            <select
              id="replacement-product"

              value={replacementStockId}

              onChange={(event) =>
                setReplacementStockId(
                  event.target.value
                )
              }

              className={inputClass}

              required

              disabled={
                loading ||
                saving ||
                !selectedReturnedProduct
              }
            >

              <option value="">

                Select replacement product

              </option>

              {replacementOptions.map(
                (product) => (

                  <option
                    key={product.stockId}

                    value={product.stockId}
                  >

                    {productLabel(product)}

                    {" — "}

                    {product.availableQuantity} available

                  </option>

                )
              )}

            </select>

            {selectedReturnedProduct &&
              replacementOptions.length === 0 && (

                <p className="mt-2 text-xs text-amber-700">

                  No matching replacement product
                  is currently available on this lorry.

                </p>

              )}

          </div>

          {/* REPLACEMENT QUANTITY */}

          <div>

            <label
              htmlFor="replacement-quantity"
              className="mb-2 block text-sm font-semibold"
            >

              Replacement Quantity

            </label>

            <input
              id="replacement-quantity"

              readOnly

              value={returnedQuantity}

              className={
                inputClass +
                " bg-slate-100"
              }
            />

            <p className="mt-2 text-xs text-slate-500">

              One-for-one replacement:
              replacement quantity equals returned quantity.

            </p>

          </div>

        </div>

        {/* ================================== */}
        {/* LIVE LORRY STOCK SUMMARY */}
        {/* ================================== */}

        {selectedReplacement && (

          <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm">

            <div className="flex justify-between gap-3">

              <span>

                Available Lorry Quantity

              </span>

              <strong>

                {availableQuantity}

              </strong>

            </div>

            <div className="mt-3 flex justify-between gap-3">

              <span>

                Replacement Quantity

              </span>

              <strong>

                {validQuantity
                  ? quantityNumber
                  : "Invalid"}

              </strong>

            </div>

            <div className="mt-3 flex justify-between gap-3 border-t border-blue-200 pt-3">

              <span>

                Available Quantity After Replacement

              </span>

              <strong
                className={
                  stockAfterReplacement < 0
                    ? "text-red-600"
                    : "text-green-700"
                }
              >

                {Number.isFinite(
                  stockAfterReplacement
                )
                  ? stockAfterReplacement
                  : 0}

              </strong>

            </div>

          </div>

        )}

        {/* ================================== */}
        {/* SUBMIT RETURN */}
        {/* ================================== */}

        <button
          type="submit"

          disabled={
            loading ||
            refreshing ||
            saving ||
            !shopName.trim() ||
            !selectedReturnedProduct ||
            !selectedReplacement ||
            !batchNumber.trim() ||
            !validQuantity ||
            !returnDate ||
            !actualReason
          }

          className={
            buttonClass +
            " mt-6 w-full"
          }
        >

          {saving ? (

            <Loader2
              size={18}
              className="animate-spin"
            />

          ) : (

            <CheckCircle2 size={18} />

          )}

          {saving
            ? "Saving Return..."
            : "Save Return & Issue Replacement"}

        </button>

        <p className="mt-3 text-xs text-slate-500">

          Saving this return immediately records the
          returned products and deducts replacement stock
          from the active lorry. No Admin approval is required.

        </p>

      </form>

      {/* ================================== */}
      {/* PRODUCT RETURN HISTORY */}
      {/* ================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h3 className="font-bold text-[#17265B]">

              Product Return History

            </h3>

            <p className="mt-2 text-sm text-slate-500">

              Returns recorded by the Sales Manager
              for the selected lorry.

            </p>

          </div>

          <button
            type="button"

            onClick={handleRefresh}

            disabled={
              loading ||
              refreshing ||
              saving
            }

            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-[#3654FF] hover:bg-blue-50 disabled:opacity-50"
          >

            <RefreshCw
              size={15}
              className={
                refreshing
                  ? "animate-spin"
                  : ""
              }
            />

            Refresh History

          </button>

        </div>

        {/* ================================== */}
        {/* VIEW DETAILS INSTRUCTIONS */}
        {/* ================================== */}

        <p className="mt-3 text-xs leading-relaxed text-slate-500">

          Select View Details to inspect the saved
          customer information, returned product,
          original production batch, return reason,
          stock condition, replacement product and
          actual replacement production batches.

        </p>

        <p className="mt-2 text-xs leading-relaxed text-slate-500">

          Historical returns may not contain individual
          replacement batch records. These returns remain
          available without inventing missing batch information.

        </p>

        {error && history.length > 0 && (

          <p
            role="alert"
            className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800"
          >

            The latest refresh failed. Previously retrieved
            return history is displayed below.

          </p>

        )}

        <div className="mt-4 overflow-x-auto">

          <table className="w-full min-w-[1100px] text-left text-sm">

            <thead className="bg-slate-100">

              <tr>

                <th className="p-3">

                  Return ID

                </th>

                <th className="p-3">

                  Shop

                </th>

                <th className="p-3">

                  Product

                </th>

                <th className="p-3">

                  Batch

                </th>

                <th className="p-3">

                  Date

                </th>

                <th className="p-3">

                  Reason

                </th>

                <th className="p-3 text-right">

                  Returned

                </th>

                <th className="p-3 text-right">

                  Replaced

                </th>

                <th className="p-3">

                  Status

                </th>

                <th className="p-3 text-center">

                  Action

                </th>

              </tr>

            </thead>

            <tbody>

              {history.map((item) => {

                const isSelected =
                  Number(selectedReturnId) ===
                    Number(item.id);

                const isLoadingDetails =
                  isSelected &&
                  (
                    detailsLoading ||
                    detailsRefreshing
                  );

                return (

                  <tr
                    key={item.id}

                    className={
                      "border-t border-slate-200 " +

                      (
                        isSelected

                          ? "bg-blue-50"

                          : "hover:bg-slate-50"
                      )
                    }
                  >

                    {/* RETURN ID */}

                    <td className="p-3 font-semibold">

                      #{item.id}

                    </td>

                    {/* SHOP */}

                    <td className="p-3">

                      {item.shopName || "N/A"}

                    </td>

                    {/* RETURNED PRODUCT */}

                    <td className="p-3">

                      {item.productName || "N/A"}

                      {item.flavour
                        ? ` - ${item.flavour}`
                        : ""}

                    </td>

                    {/* ORIGINAL RETURNED BATCH */}

                    <td className="p-3">

                      {item.batchNumber || "N/A"}

                    </td>

                    {/* FORMATTED RETURN DATE */}

                    <td className="whitespace-nowrap p-3">

                      {formatReturnDate(
                        item.returnDate
                      )}

                    </td>

                    {/* RETURN REASON */}

                    <td className="p-3">

                      {item.returnReason || "N/A"}

                    </td>

                    {/* RETURNED QUANTITY */}

                    <td className="p-3 text-right">

                      {item.returnedQuantity ?? "N/A"}

                    </td>

                    {/* REPLACEMENT QUANTITY */}

                    <td className="p-3 text-right">

                      {item.replacementQuantity ?? "N/A"}

                    </td>

                    {/* ACTUAL SAVED STATUS */}

                    <td className="p-3">

                      <span
                        className={
                          "inline-flex whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold " +

                          returnStatusClass(
                            item.status
                          )
                        }
                      >

                        {returnStatusLabel(
                          item.status
                        )}

                      </span>

                    </td>

                    {/* ================================== */}
                    {/* UPDATED: VIEW DETAILS BUTTON */}
                    {/* ================================== */}

                    <td className="p-3 text-center">

                      <button
                        type="button"

                        onClick={() =>
                          handleViewReturn(item)
                        }

                        disabled={
                          saving ||
                          isLoadingDetails ||
                          !validReturnId(item.id)
                        }

                        aria-label={
                          `View details for product return ${item.id}`
                        }

                        aria-busy={
                          isLoadingDetails
                        }

                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-[#3654FF] hover:border-blue-200 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >

                        {isLoadingDetails ? (

                          <>

                            <Loader2
                              size={16}
                              className="animate-spin"
                            />

                            Loading...

                          </>

                        ) : (

                          <>

                            <Eye size={16} />

                            View Details

                          </>

                        )}

                      </button>

                    </td>

                  </tr>

                );
              })}

              {/* ================================== */}
              {/* EMPTY RETURN HISTORY */}
              {/* ================================== */}

              {!loading &&
                history.length === 0 && (

                  <tr>

                    <td
                      colSpan={10}

                      className="p-6 text-center text-slate-500"
                    >

                      {error
                        ? "Return history is currently unavailable."
                        : "No product returns recorded yet."}

                    </td>

                  </tr>

                )}

              {/* ================================== */}
              {/* LOADING RETURN HISTORY */}
              {/* ================================== */}

              {loading &&
                history.length === 0 && (

                  <tr>

                    <td
                      colSpan={10}

                      className="p-6 text-center text-slate-500"
                    >

                      <div className="flex items-center justify-center gap-2">

                        <Loader2
                          size={18}
                          className="animate-spin"
                        />

                        Loading return history...

                      </div>

                    </td>

                  </tr>

                )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ================================== */}
      {/* NEW: LOADING COMPLETE RETURN DETAILS */}
      {/* ================================== */}

      {selectedReturnId != null &&
        (
          detailsLoading ||
          (
            detailsRefreshing &&
            !completeSelectedReturn
          )
        ) && (

          <section
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div className="flex items-center gap-3">

                <Loader2
                  size={25}
                  className="animate-spin text-[#3654FF]"
                />

                <div>

                  <h3 className="font-bold text-[#17265B]">

                    Loading Return #{selectedReturnId}

                  </h3>

                  <p className="mt-1 text-sm text-slate-500">

                    Retrieving saved return and
                    replacement batch information.

                  </p>

                </div>

              </div>

              <button
                type="button"

                onClick={
                  handleCloseReturnDetails
                }

                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >

                <X size={16} />

                Close

              </button>

            </div>

          </section>

        )}

      {/* ================================== */}
      {/* NEW: RETURN DETAILS ERROR */}
      {/* ================================== */}

      {selectedReturnId != null &&
        detailsError && (

          <section
            role="alert"

            className="rounded-2xl border border-red-200 bg-red-50 p-5"
          >

            <div className="flex items-start gap-3">

              <AlertCircle
                size={22}

                className="shrink-0 text-red-600"
              />

              <div className="min-w-0 flex-1">

                <h3 className="font-bold text-red-800">

                  Unable to Load Return #{selectedReturnId}

                </h3>

                <p className="mt-2 text-sm text-red-700">

                  {detailsError}

                </p>

                <div className="mt-4 flex flex-wrap gap-3">

                  <button
                    type="button"

                    onClick={() =>
                      loadReturnDetails(
                        selectedReturnId
                      )
                    }

                    disabled={
                      detailsLoading ||
                      detailsRefreshing
                    }

                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >

                    <RefreshCw size={16} />

                    Retry Details

                  </button>

                  <button
                    type="button"

                    onClick={
                      handleCloseReturnDetails
                    }

                    className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50"
                  >

                    Close Details

                  </button>

                </div>

              </div>

            </div>

          </section>

        )}

      {/* ================================== */}
      {/* UPDATED: COMPLETE RETURN DETAILS */}
      {/*
        SalesReturnDetails.jsx now receives
        the complete saved backend response.

        Existing props preserved:

        returnRecord
        onClose

        Additional optional props:

        onRefresh
        refreshing

        Main record contains:

        id
        shopName
        shopPhone
        originalBillId
        vehicleId
        vehicleNumber
        productId
        productName
        flavour
        batchNumber
        returnedQuantity
        returnDate
        returnReason
        stockCondition
        status
        replacementStockId
        replacementProductId
        replacementProductName
        replacementQuantity
        createdAt

        Additional replacement fields:

        replacements[]

        replacementRecordsAvailable

        replacementRecordCount

        recordedReplacementQuantity

        replacementBatchDetailsAvailable

        replacementRecordsComplete

        Viewing this component does not
        create a return or modify stock.
      */}
      {/* ================================== */}

      {completeSelectedReturn &&
        !detailsLoading &&
        !detailsError && (

          <SalesReturnDetails
            key={completeSelectedReturn.id}

            returnRecord={
              completeSelectedReturn
            }

            onClose={
              handleCloseReturnDetails
            }

            onRefresh={
              handleRefreshReturnDetails
            }

            refreshing={
              detailsRefreshing
            }
          />

        )}

    </section>
  );
}