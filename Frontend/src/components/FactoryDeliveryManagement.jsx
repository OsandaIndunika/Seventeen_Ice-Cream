
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Truck,
  Package,
  AlertTriangle,
  RefreshCw,
  ArrowRightLeft,
  Warehouse,
  ClipboardList,
  Search,
  CheckCircle2,
  Loader2,
  CalendarDays,
} from "lucide-react";

import {
  getDeliveryVehicles,
  getVehicleInventory,
  getCoolroomInventory,
  getVehicleLowStockAlerts,
  getVehicleTransferHistory,
  transferStockToVehicle,
} from "../services/factoryDeliveryApi";

// =====================================================
// CONFIGURATION
// =====================================================

const REFRESH_INTERVAL = 5000;

const LOW_STOCK_THRESHOLD = 15;

const ALLOWED_VEHICLES = new Set([
  "LA-2398",
  "LA-2099",
]);

const inputClass =
  "w-full rounded-xl border border-[#E5EAF5] " +
  "bg-white px-4 py-3 text-sm outline-none " +
  "focus:border-[#3654FF] " +
  "disabled:cursor-not-allowed disabled:bg-slate-100";

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] " +
  "bg-white p-5 shadow-sm";

const buttonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "text-sm font-bold text-white " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// =====================================================
// QUANTITY HELPERS
// =====================================================

function quantityOf(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : 0;
}

function validStockQuantity(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return false;
  }

  const number = Number(value);

  return (
    Number.isSafeInteger(number) &&
    number >= 0
  );
}

function validId(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return false;
  }

  const number = Number(value);

  return (
    Number.isSafeInteger(number) &&
    number > 0
  );
}

// =====================================================
// NORMALIZE PRODUCT FLAVOUR
//
// Used only for grouping and comparison.
// Database flavour values are not changed.
// =====================================================

function normalizeFlavour(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// UNIQUE PRODUCT / FLAVOUR KEY
// =====================================================

function productKey(product) {
  return JSON.stringify([
    String(product.productId ?? ""),
    normalizeFlavour(product.flavour),
  ]);
}

function vehicleProductKey(product) {
  return JSON.stringify([
    String(product.vehicleId ?? ""),
    String(product.productId ?? ""),
    normalizeFlavour(product.flavour),
  ]);
}

// =====================================================
// PRODUCT SIZE
// =====================================================

function productSizeOf(product) {
  if (!product) return "";

  const size = String(
    product.size ?? ""
  ).trim();

  if (size) {
    return size;
  }

  const sizes = {
    "500ml-tub": "500 ml",
    "1l-tub": "1 Litre",
    "2l-tub": "2 Litres",
    "4l-bag": "4 Litres",
    "ice-cream-cup": "80 ml",
  };

  return sizes[product.productId] || "";
}

// =====================================================
// PRODUCT DISPLAY HELPERS
// =====================================================

function productNameWithSize(product) {
  if (!product) return "Product";

  const name =
    product.productName ||
    product.productId ||
    "Product";

  const size = productSizeOf(product);

  return size
    ? `${name} (${size})`
    : name;
}

function productLabel(product) {
  if (!product) return "Product";

  return [
    productNameWithSize(product),
    product.flavour || "",
  ]
    .filter(Boolean)
    .join(" ");
}

// =====================================================
// COOLROOM MANAGEMENT HELPERS
//
// Supports dynamically registered factory coolrooms.
//
// Supports explicit coolroom fields and nested
// coolroom information returned by the backend.
//
// Stock record IDs must not be mistaken for
// registered coolroom IDs.
// =====================================================

function getCoolroomId(row) {
  return (
    row?.coolroomId ??
    row?.coolroom_id ??
    row?.coolroom?.coolroomId ??
    row?.coolroom?.id ??
    null
  );
}

function getCoolroomName(row) {
  return (
    row?.coolroomName ||
    row?.coolroom_name ||
    row?.coolroom?.coolroomName ||
    row?.coolroom?.name ||
    (
      getCoolroomId(row) != null
        ? `Coolroom ${getCoolroomId(row)}`
        : "Unknown Coolroom"
    )
  );
}

function getCoolroomStockId(row) {
  return (
    row?.coolroomStockId ??
    row?.coolroom_stock_id ??
    row?.coolroomBatchStockId ??
    null
  );
}

function isTrueValue(value) {
  return (
    value === true ||
    String(value ?? "")
      .trim()
      .toLowerCase() === "true"
  );
}

function isFalseValue(value) {
  return (
    value === false ||
    String(value ?? "")
      .trim()
      .toLowerCase() === "false"
  );
}

// =====================================================
// CHECK REMOVED COOLROOM
//
// Do not use generic stock-record status fields
// as registered coolroom status fields.
// =====================================================

function isRemovedCoolroom(row) {
  if (!row) {
    return false;
  }

  const statuses = [
    row.coolroomStatus,
    row.coolroom_status,
    row.coolroom?.status,
  ].map((value) =>
    String(value ?? "")
      .trim()
      .toUpperCase()
  );

  return (
    row.coolroomRemovedAt != null ||
    row.coolroom_removed_at != null ||
    row.coolroomDeletedAt != null ||
    row.coolroom_deleted_at != null ||

    row.coolroom?.removedAt != null ||
    row.coolroom?.removed_at != null ||
    row.coolroom?.deletedAt != null ||
    row.coolroom?.deleted_at != null ||

    isTrueValue(row.coolroomRemoved) ||
    isTrueValue(row.coolroomDeleted) ||
    isTrueValue(row.coolroom?.removed) ||
    isTrueValue(row.coolroom?.deleted) ||

    statuses.includes("REMOVED") ||
    statuses.includes("DELETED")
  );
}

// =====================================================
// CHECK ACTIVE COOLROOM
//
// Existing inventory endpoints may return only
// eligible coolrooms without explicit status fields.
//
// Missing status is supported for compatibility.
//
// The backend must enforce active coolroom status.
// =====================================================

function isActiveCoolroom(row) {
  if (
    !row ||
    !validId(getCoolroomId(row)) ||
    isRemovedCoolroom(row)
  ) {
    return false;
  }

  const activeValues = [
    row.coolroomActive,
    row.coolroomIsActive,
    row.coolroom_active,
    row.coolroom_is_active,
    row.coolroomEnabled,

    row.coolroom?.active,
    row.coolroom?.isActive,
    row.coolroom?.is_active,
    row.coolroom?.enabled,
  ];

  if (activeValues.some(isFalseValue)) {
    return false;
  }

  const statuses = [
    row.coolroomStatus,
    row.coolroom_status,
    row.coolroom?.status,
  ].map((value) =>
    String(value ?? "")
      .trim()
      .toUpperCase()
  );

  const unavailableStatuses = [
    "INACTIVE",
    "DISABLED",
    "CLOSED",
    "REMOVED",
    "DELETED",
  ];

  if (
    statuses.some((status) =>
      unavailableStatuses.includes(status)
    )
  ) {
    return false;
  }

  return true;
}

// =====================================================
// NORMALIZE CURRENT COOLROOM STOCK
//
// Does not modify quantities or production batch IDs.
//
// Supports newly registered rooms and stock relocated
// from another factory coolroom.
// =====================================================

function normalizeCoolroomStock(rows) {
  const normalized = rows
    .filter(Boolean)
    .map((row) => ({
      ...row,

      coolroomId:
        getCoolroomId(row),

      coolroomName:
        getCoolroomName(row),

      coolroomStockId:
        getCoolroomStockId(row),

      manufacturedDate:
        row.manufacturedDate ??
        row.manufacturingDate ??
        null,

      expiryDate:
        row.expiryDate ?? null,
    }));

  // If any stock record explicitly identifies a room
  // as unavailable, exclude that room from all new
  // replenishment selections.

  const unavailableRoomIds = new Set(
    normalized
      .filter(
        (row) =>
          validId(row.coolroomId) &&
          !isActiveCoolroom(row)
      )
      .map((row) =>
        String(row.coolroomId)
      )
  );

  return normalized.map((row) => ({
    ...row,

    sourceCoolroomAvailable:
      isActiveCoolroom(row) &&
      !unavailableRoomIds.has(
        String(row.coolroomId)
      ),
  }));
}

// =====================================================
// ORIGINAL VEHICLE BATCH STOCK ID
//
// vehicleBatchStockId:
// public.vehicle_batch_stock.id
//
// vehicleStockId:
// public.vehicle_stock.id
//
// batchId:
// public.product_batches.id
// =====================================================

function batchStockKey(row) {
  return JSON.stringify([
    String(row.vehicleId ?? ""),

    String(
      row.vehicleBatchStockId ??
      row.stockId ??
      row.batchId ??
      ""
    ),

    String(row.vehicleStockId ?? ""),

    String(row.productId ?? ""),

    normalizeFlavour(row.flavour),
  ]);
}

// =====================================================
// INDIVIDUAL BATCH QUANTITIES
// =====================================================

function batchQuantityOf(row) {
  return quantityOf(
    row?.batchQuantity ??
    row?.quantity ??
    row?.remainingQuantity
  );
}

function batchReservedQuantityOf(row) {
  return quantityOf(
    row?.batchReservedQuantity ??
    row?.reservedQuantity
  );
}

function batchAvailableQuantityOf(row) {
  if (!row) return 0;

  return Math.max(
    0,

    batchQuantityOf(row) -
      batchReservedQuantityOf(row)
  );
}

// =====================================================
// COOLROOM AVAILABLE QUANTITY
//
// Use only current available coolroom stock.
//
// Never use original manufactured quantities.
// =====================================================

function availableQuantityOf(row) {
  return quantityOf(
    row?.availableQuantity ??
    row?.quantity
  );
}

// =====================================================
// AGGREGATE VEHICLE STOCK
//
// Aggregate quantities are repeated per batch.
// Count them only once per product / flavour.
// =====================================================

function productTotalValue(row) {
  return (
    row?.productTotalQuantity ??
    row?.totalQuantity
  );
}

function productReservedValue(row) {
  return row?.productReservedQuantity;
}

function alertQuantityOf(row) {
  return quantityOf(
    row?.productTotalQuantity ??
    row?.totalQuantity ??
    row?.remainingQuantity
  );
}

// =====================================================
// EXISTING STOCK STATUS
//
// 0 units    : OUT OF STOCK
// 1-14 units : LOW STOCK
// 15+ units  : NORMAL
// =====================================================

function stockStatusOf(quantity) {
  if (quantity === 0) {
    return "OUT OF STOCK";
  }

  if (quantity < LOW_STOCK_THRESHOLD) {
    return "LOW STOCK";
  }

  return "NORMAL";
}

// =====================================================
// CURRENT FACTORY DATE
//
// Uses Asia/Colombo instead of UTC.
// =====================================================

function factoryToday() {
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
// FORMAT PRODUCTION BATCH DATE
// =====================================================

function formatDate(value) {
  if (!value) {
    return "Not recorded";
  }

  const text = String(value);

  const match = text.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  return text;
}

// =====================================================
// CHECK VALID PRODUCTION DATE
// =====================================================

function validBatchDate(value) {
  if (!value) {
    return false;
  }

  const text = String(value).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }

  const date = new Date(
    `${text}T00:00:00Z`
  );

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === text
  );
}

// =====================================================
// CHECK PRODUCTION BATCH EXPIRY
//
// Known expired batches are not transferable.
//
// Historical batches with missing expiry dates
// retain the existing compatibility behaviour.
//
// The expiry date itself is considered valid
// through that day, matching the existing policy.
// =====================================================

function isExpiredBatch(batch) {
  if (!batch) {
    return false;
  }

  if (
    isTrueValue(batch.expired) ||

    String(batch.expiryStatus ?? "")
      .trim()
      .toUpperCase() === "EXPIRED" ||

    String(batch.stockStatus ?? "")
      .trim()
      .toUpperCase() === "EXPIRED"
  ) {
    return true;
  }

  if (!validBatchDate(batch.expiryDate)) {
    return false;
  }

  return (
    String(batch.expiryDate).slice(0, 10) <
    factoryToday()
  );
}

// =====================================================
// HISTORICAL BATCH INFORMATION
// =====================================================

function hasIncompleteBatchDates(batch) {
  if (!batch) {
    return true;
  }

  return (
    !validBatchDate(
      batch.manufacturedDate ??
      batch.manufacturingDate
    ) ||
    !validBatchDate(batch.expiryDate)
  );
}

// =====================================================
// ELIGIBLE COOLROOM BATCH
//
// Supports any active registered coolroom.
//
// Removed or inactive rooms cannot be used
// for new delivery stock replenishment.
//
// Stock relocated to another room appears using
// its current coolroom stock record ID.
// =====================================================

function isTransferableCoolroomBatch(row) {
  if (!row) {
    return false;
  }

  const rawQuantity =
    row.availableQuantity ??
    row.quantity;

  return (
    validId(getCoolroomId(row)) &&

    validId(getCoolroomStockId(row)) &&

    validId(row.batchId) &&

    row.sourceCoolroomAvailable !== false &&

    isActiveCoolroom(row) &&

    validStockQuantity(rawQuantity) &&

    availableQuantityOf(row) > 0 &&

    !isExpiredBatch(row)
  );
}

// =====================================================
// EXPIRY DISPLAY LABEL
// =====================================================

function expiryLabelOf(batch) {
  if (isExpiredBatch(batch)) {
    return "Expired";
  }

  if (!validBatchDate(batch?.expiryDate)) {
    return "Expiry not recorded or invalid";
  }

  return `Expiry: ${formatDate(batch.expiryDate)}`;
}

// =====================================================
// EXISTING DATE AND TIME FORMATTING
// =====================================================

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("en-LK", {
        timeZone: "Asia/Colombo",
      });
}

// =====================================================
// VALIDATE API RESPONSE
// =====================================================

function requireArray(data) {
  if (!Array.isArray(data)) {
    throw new Error(
      "Invalid delivery stock API response."
    );
  }

  return data;
}

// =====================================================
// GROUP ORIGINAL VEHICLE INVENTORY
//
// Original tables:
//
// public.vehicle_stock
// public.vehicle_batch_stock
// public.product_batches
//
// Aggregate and batch quantities represent
// the same physical inventory.
//
// Existing reconciliation logic preserved.
// =====================================================

function groupProducts(rows) {
  const groups = new Map();

  for (const row of rows) {
    const key = vehicleProductKey(row);

    if (!groups.has(key)) {
      groups.set(key, {
        key,

        vehicleId: row.vehicleId,

        vehicleStockId: row.vehicleStockId,

        productId: row.productId,

        productName: row.productName,

        size: productSizeOf(row),

        flavour: row.flavour,

        aggregateQuantity: null,

        aggregateReservedQuantity: null,

        allocatedQuantity: 0,

        allocatedReservedQuantity: 0,

        totalQuantity: 0,

        reservedQuantity: 0,

        availableQuantity: 0,

        quantityDifference: 0,

        reservedQuantityDifference: 0,

        inventoryConsistent: true,

        batches: [],

        seenBatchIds: new Set(),
      });
    }

    const group = groups.get(key);

    // Verify original aggregate stock identity.

    if (
      group.vehicleStockId != null &&
      row.vehicleStockId != null &&
      String(group.vehicleStockId) !==
        String(row.vehicleStockId)
    ) {
      group.inventoryConsistent = false;
    }

    // Read aggregate quantity only once.

    const aggregateValue =
      productTotalValue(row);

    if (!validStockQuantity(aggregateValue)) {
      group.inventoryConsistent = false;
    } else {
      const aggregate = Number(
        aggregateValue
      );

      if (group.aggregateQuantity === null) {
        group.aggregateQuantity = aggregate;
      } else if (
        group.aggregateQuantity !== aggregate
      ) {
        group.inventoryConsistent = false;
      }
    }

    // Read aggregate reserved quantity once.

    const aggregateReservedValue =
      productReservedValue(row);

    if (
      !validStockQuantity(
        aggregateReservedValue
      )
    ) {
      group.inventoryConsistent = false;
    } else {
      const reserved =
        Number(aggregateReservedValue);

      if (
        group.aggregateReservedQuantity === null
      ) {
        group.aggregateReservedQuantity =
          reserved;
      } else if (
        group.aggregateReservedQuantity !== reserved
      ) {
        group.inventoryConsistent = false;
      }
    }

    // Prevent duplicate batch totals.

    const batchKey = batchStockKey(row);

    if (group.seenBatchIds.has(batchKey)) {
      group.inventoryConsistent = false;

      continue;
    }

    group.seenBatchIds.add(batchKey);

    const batchQuantity =
      batchQuantityOf(row);

    const batchReserved =
      batchReservedQuantityOf(row);

    const rawBatchQuantity =
      row.batchQuantity ??
      row.quantity ??
      row.remainingQuantity;

    const rawBatchReserved =
      row.batchReservedQuantity ??
      row.reservedQuantity;

    // Verify original batch allocation.

    if (
      row.batchAllocated === false ||
      row.batchId == null ||
      row.batchNumber == null ||
      String(row.batchNumber).trim() === "" ||
      !validStockQuantity(rawBatchQuantity) ||
      !validStockQuantity(rawBatchReserved) ||
      batchReserved > batchQuantity
    ) {
      group.inventoryConsistent = false;
    }

    if (
      row.batchAllocated !== false &&
      row.batchId != null
    ) {
      group.allocatedQuantity +=
        batchQuantity;

      group.allocatedReservedQuantity +=
        batchReserved;
    }

    group.batches.push(row);
  }

  // Finalize aggregate totals.

  return [...groups.values()].map((group) => {
    group.totalQuantity =
      group.aggregateQuantity ??
      group.allocatedQuantity;

    group.reservedQuantity =
      group.aggregateReservedQuantity ??
      group.allocatedReservedQuantity;

    group.availableQuantity = Math.max(
      0,

      group.totalQuantity -
        group.reservedQuantity
    );

    group.quantityDifference =
      group.totalQuantity -
      group.allocatedQuantity;

    group.reservedQuantityDifference =
      group.reservedQuantity -
      group.allocatedReservedQuantity;

    if (
      group.quantityDifference !== 0 ||
      group.reservedQuantityDifference !== 0 ||
      group.reservedQuantity >
        group.totalQuantity
    ) {
      group.inventoryConsistent = false;
    }

    group.stockStatus = stockStatusOf(
      group.totalQuantity
    );

    delete group.seenBatchIds;

    return group;
  });
}

// =====================================================
// EXISTING REUSABLE STOCK STATUS LABEL
// =====================================================

function StockStatus({ quantity }) {
  return (
    <span
      className={
        "whitespace-nowrap rounded-full px-3 py-2 " +
        "text-xs font-bold " +
        (
          quantity < LOW_STOCK_THRESHOLD
            ? "bg-red-100 text-red-700"
            : "bg-green-100 text-green-700"
        )
      }
    >
      {stockStatusOf(quantity)}
    </span>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function FactoryDeliveryManagement() {

  const [vehicles, setVehicles] =
    useState([]);

  const [inventory, setInventory] =
    useState([]);

  const [coolroomStock, setCoolroomStock] =
    useState([]);

  const [alerts, setAlerts] =
    useState([]);

  const [history, setHistory] =
    useState([]);

  const [selectedVehicle, setSelectedVehicle] =
    useState("ALL");

  const [destinationVehicle, setDestinationVehicle] =
    useState("");

  const [selectedCoolroom, setSelectedCoolroom] =
    useState("");

  const [selectedProduct, setSelectedProduct] =
    useState("");

  const [selectedBatch, setSelectedBatch] =
    useState("");

  const [quantity, setQuantity] =
    useState("1");

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  // Existing separate endpoint loading errors.

  const [vehicleError, setVehicleError] =
    useState("");

  const [inventoryError, setInventoryError] =
    useState("");

  const [coolroomError, setCoolroomError] =
    useState("");

  const [alertError, setAlertError] =
    useState("");

  const [historyError, setHistoryError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const [pendingTransfer, setPendingTransfer] =
    useState(null);

  // Preserve original transfer display details.

  const [pendingTransferDetails, setPendingTransferDetails] =
    useState(null);

  const loadingRef = useRef(false);

  const savingRef = useRef(false);

  const activeLoadRef = useRef(null);

  const pendingTransferRef = useRef(null);

  const lastCoolroomRef = useRef(null);

  const lastProductRef = useRef(null);

  const lastBatchRef = useRef(null);

  // ===================================================
  // LOAD ORIGINAL DELIVERY VEHICLE STOCK
  //
  // Actual PostgreSQL inventory.
  //
  // Newly created coolrooms, removed coolrooms
  // and relocated stock are retrieved through
  // the existing backend inventory endpoint.
  //
  // No hardcoded coolroom IDs.
  // No frontend sample stock.
  // No daily stock reset.
  // ===================================================

  const load = useCallback(async (options = {}) => {
    const force = options?.force === true;

    if (savingRef.current && !force) {
      return;
    }

    // Prevent overlapping inventory requests.

    if (loadingRef.current) {
      if (force && activeLoadRef.current) {
        await activeLoadRef.current;

        return load({ force: true });
      }

      return;
    }

    loadingRef.current = true;

    setRefreshing(true);

    const runLoad = async () => {
      try {
        const results =
          await Promise.allSettled([
            getDeliveryVehicles(),

            getVehicleInventory(),

            getCoolroomInventory(),

            getVehicleLowStockAlerts(),

            getVehicleTransferHistory(),
          ]);

        // Existing authentication handling.

        const authFailure = results.find(
          (result) =>
            result.status === "rejected" &&
            (
              Number(result.reason?.status) === 401 ||
              Number(result.reason?.status) === 403
            )
        );

        if (authFailure) {
          setVehicles([]);
          setInventory([]);
          setCoolroomStock([]);
          setAlerts([]);
          setHistory([]);
          setLastUpdated(null);

          const status = Number(
            authFailure.reason?.status
          );

          const authMessage =
            status === 401
              ? "Authentication required. Please verify your login."
              : "You do not have permission to access one or more delivery stock endpoints.";

          setVehicleError(authMessage);
          setInventoryError(authMessage);
          setCoolroomError(authMessage);
          setAlertError(authMessage);
          setHistoryError(authMessage);

          return;
        }

        let allSuccessful = true;

        function applyResult(
          result,
          setter,
          errorSetter,
          fallback,
          transform = (data) => data
        ) {
          try {
            if (result.status !== "fulfilled") {
              throw result.reason;
            }

            const data = requireArray(
              result.value
            );

            setter(transform(data));

            errorSetter("");

          } catch (err) {
            allSuccessful = false;

            errorSetter(
              err?.message || fallback
            );

            setter([]);
          }
        }

        // =============================================
        // EXISTING DELIVERY VEHICLES
        // =============================================

        applyResult(
          results[0],

          setVehicles,

          setVehicleError,

          "Unable to load delivery vehicles.",

          (rows) =>
            rows.filter((row) =>
              ALLOWED_VEHICLES.has(
                String(row.vehicleNumber ?? "")
                  .trim()
                  .toUpperCase()
              )
            )
        );

        // =============================================
        // ORIGINAL VEHICLE INVENTORY
        // =============================================

        applyResult(
          results[1],

          setInventory,

          setInventoryError,

          "Unable to load existing vehicle inventory.",

          (rows) =>
            rows.filter((row) =>
              ALLOWED_VEHICLES.has(
                String(row.vehicleNumber ?? "")
                  .trim()
                  .toUpperCase()
              )
            )
        );

        // =============================================
        // UPDATED COOLROOM INVENTORY
        //
        // Always replace the previous stock list.
        //
        // Do not append refreshed rows to existing
        // stock because relocated stock would be
        // counted twice.
        // =============================================

        applyResult(
          results[2],

          setCoolroomStock,

          setCoolroomError,

          "Unable to load factory coolroom stock.",

          normalizeCoolroomStock
        );

        // =============================================
        // AGGREGATE LOW STOCK ALERTS
        // =============================================

        applyResult(
          results[3],

          setAlerts,

          setAlertError,

          "Unable to load vehicle low-stock alerts.",

          (rows) =>
            rows.filter(
              (row) =>
                ALLOWED_VEHICLES.has(
                  String(row.vehicleNumber ?? "")
                    .trim()
                    .toUpperCase()
                ) &&
                alertQuantityOf(row) <
                  LOW_STOCK_THRESHOLD
            )
        );

        // =============================================
        // EXISTING TRANSFER HISTORY
        //
        // Do not filter history using active
        // coolroom status.
        //
        // Removed coolrooms must remain visible
        // in previous transfer records.
        // =============================================

        applyResult(
          results[4],

          setHistory,

          setHistoryError,

          "Unable to load delivery stock transfer history."
        );

        if (allSuccessful) {
          setLastUpdated(
            new Date().toISOString()
          );
        } else {
          setLastUpdated(null);
        }

      } catch (err) {
        setVehicleError(
          err?.message ||
          "Unable to load delivery stock."
        );

        setLastUpdated(null);

      } finally {
        loadingRef.current = false;

        activeLoadRef.current = null;

        setLoading(false);

        setRefreshing(false);
      }
    };

    const request = runLoad();

    activeLoadRef.current = request;

    return request;

  }, []);

  // ===================================================
  // AUTOMATIC STOCK REFRESH
  //
  // Existing five-second interval preserved.
  //
  // New coolrooms, completed relocations and
  // removals are reflected after each refresh.
  // ===================================================

  useEffect(() => {
    load();

    const interval = setInterval(() => {
      if (!savingRef.current) {
        load();
      }
    }, REFRESH_INTERVAL);

    return () => clearInterval(interval);

  }, [load]);

  // ===================================================
  // GROUP ORIGINAL VEHICLE INVENTORY
  // ===================================================

  const groupedInventory = useMemo(() => {
    return groupProducts(inventory);
  }, [inventory]);

  // ===================================================
  // INVENTORY RECONCILIATION WARNINGS
  // ===================================================

  const inconsistentProducts = useMemo(() => {
    return groupedInventory.filter(
      (product) =>
        !product.inventoryConsistent
    );
  }, [groupedInventory]);

  // ===================================================
  // EXISTING VEHICLE STOCK SUMMARY
  // ===================================================

  const vehicleSummaries = useMemo(() => {
    return vehicles.map((vehicle) => {
      const products =
        groupedInventory.filter(
          (product) =>
            String(product.vehicleId) ===
            String(vehicle.vehicleId)
        );

      const totalQuantity = products.reduce(
        (sum, product) =>
          sum + product.totalQuantity,
        0
      );

      const reservedQuantity = products.reduce(
        (sum, product) =>
          sum + product.reservedQuantity,
        0
      );

      const availableQuantity = products.reduce(
        (sum, product) =>
          sum + product.availableQuantity,
        0
      );

      const batches = products.flatMap(
        (product) => product.batches
      );

      const vehicleAlerts = alerts.filter(
        (row) =>
          String(row.vehicleId) ===
          String(vehicle.vehicleId)
      );

      return {
        ...vehicle,

        totalQuantity,

        reservedQuantity,

        availableQuantity,

        productCount: products.length,

        batchCount: batches.filter(
          (row) =>
            row.batchAllocated !== false &&
            row.batchId != null &&
            batchAvailableQuantityOf(row) > 0
        ).length,

        totalBatchCount: batches.filter(
          (row) =>
            row.batchAllocated !== false &&
            row.batchId != null
        ).length,

        lowStockCount: vehicleAlerts.length,

        mismatchCount: products.filter(
          (product) =>
            !product.inventoryConsistent
        ).length,

        products,
      };
    });
  }, [
    vehicles,
    groupedInventory,
    alerts,
  ]);

  // ===================================================
  // VEHICLE FILTER
  // ===================================================

  const visibleVehicles = useMemo(() => {
    return vehicleSummaries.filter(
      (vehicle) =>
        selectedVehicle === "ALL" ||
        String(vehicle.vehicleId) ===
          selectedVehicle
    );
  }, [
    vehicleSummaries,
    selectedVehicle,
  ]);

  // ===================================================
  // FILTER ELIGIBLE COOLROOM STOCK
  //
  // Excludes:
  //
  // - Removed coolrooms
  // - Inactive coolrooms
  // - Disabled coolrooms
  // - Empty production batches
  // - Known expired batches
  // - Invalid stock references
  //
  // Historical batches with missing dates retain
  // the existing warning-based behaviour.
  // ===================================================

  const currentFactoryDate = factoryToday();

  const transferableCoolroomStock = useMemo(() => {
    return coolroomStock.filter(
      isTransferableCoolroomBatch
    );
  }, [
    coolroomStock,
    currentFactoryDate,
  ]);

  // ===================================================
  // STOCK IN UNAVAILABLE COOLROOMS
  //
  // Do not use this stock for vehicle transfers.
  //
  // Display a warning if the backend still returns
  // positive stock in removed or inactive rooms.
  // ===================================================

  const unavailableCoolroomStock = useMemo(() => {
    return coolroomStock.filter(
      (row) =>
        availableQuantityOf(row) > 0 &&
        (
          row.sourceCoolroomAvailable === false ||
          !isActiveCoolroom(row)
        )
    );
  }, [coolroomStock]);

  const unavailableCoolroomQuantity = useMemo(() => {
    return unavailableCoolroomStock.reduce(
      (sum, row) =>
        sum + availableQuantityOf(row),
      0
    );
  }, [unavailableCoolroomStock]);

  // ===================================================
  // DYNAMIC AVAILABLE COOLROOMS
  //
  // Only active registered rooms containing
  // transferable stock appear.
  //
  // Empty rooms remain visible separately
  // through Coolroom Stock Overview.
  // ===================================================

  const availableCoolrooms = useMemo(() => {
    const rooms = new Map();

    for (const row of transferableCoolroomStock) {
      const id = String(row.coolroomId);

      if (!rooms.has(id)) {
        rooms.set(id, {
          id,

          name:
            getCoolroomName(row),

          quantity: 0,

          batchCount: 0,
        });
      }

      const room = rooms.get(id);

      room.quantity +=
        availableQuantityOf(row);

      room.batchCount += 1;
    }

    return [...rooms.values()].sort(
      (a, b) =>
        a.name.localeCompare(
          b.name,
          undefined,
          { numeric: true }
        )
    );

  }, [
    transferableCoolroomStock,
  ]);

  // ===================================================
  // CURRENTLY SELECTED SOURCE COOLROOM
  // ===================================================

  const selectedCoolroomData =
    availableCoolrooms.find(
      (room) =>
        room.id === selectedCoolroom
    );

  const sourceCoolroomUnavailable =
    Boolean(selectedCoolroom) &&
    !selectedCoolroomData;

  // Preserve the previously selected room name
  // when it disappears during automatic refresh.

  useEffect(() => {
    if (selectedCoolroomData) {
      lastCoolroomRef.current = {
        id: selectedCoolroomData.id,

        name: selectedCoolroomData.name,
      };
    }
  }, [selectedCoolroomData]);

  // ===================================================
  // PRODUCTS AND FLAVOURS
  //
  // Retrieved dynamically from current coolroom
  // inventory, including relocated stock.
  // ===================================================

  const coolroomProducts = useMemo(() => {
    const products = new Map();

    for (const row of transferableCoolroomStock) {
      if (
        String(row.coolroomId) !==
          selectedCoolroom
      ) {
        continue;
      }

      const key = productKey(row);

      if (!products.has(key)) {
        products.set(key, {
          ...row,
          key,
        });
      }
    }

    return [...products.values()];

  }, [
    transferableCoolroomStock,
    selectedCoolroom,
  ]);

  const selectedProductData =
    coolroomProducts.find(
      (product) =>
        product.key === selectedProduct
    );

  const sourceProductUnavailable =
    Boolean(selectedProduct) &&
    !selectedProductData;

  useEffect(() => {
    if (selectedProductData) {
      lastProductRef.current = {
        key: selectedProductData.key,

        name: productLabel(
          selectedProductData
        ),
      };
    }
  }, [selectedProductData]);

  // ===================================================
  // AVAILABLE PRODUCTION BATCHES
  //
  // Stock is selected using coolroomStockId.
  //
  // The same production batch in multiple
  // coolrooms remains a separate stock record.
  // ===================================================

  const availableBatches = useMemo(() => {
    return transferableCoolroomStock.filter(
      (row) =>
        String(row.coolroomId) ===
          selectedCoolroom &&
        productKey(row) === selectedProduct
    );
  }, [
    transferableCoolroomStock,
    selectedCoolroom,
    selectedProduct,
  ]);

  // ===================================================
  // SELECTED SOURCE BATCH
  // ===================================================

  const sourceBatch = availableBatches.find(
    (row) =>
      String(row.coolroomStockId) ===
        selectedBatch
  );

  const sourceBatchUnavailable =
    Boolean(selectedBatch) &&
    !sourceBatch;

  useEffect(() => {
    if (sourceBatch) {
      lastBatchRef.current = {
        id: String(
          sourceBatch.coolroomStockId
        ),

        batchNumber:
          sourceBatch.batchNumber,
      };
    }
  }, [sourceBatch]);

  // ===================================================
  // SELECTED DESTINATION VEHICLE
  // ===================================================

  const destinationVehicleData = vehicles.find(
    (row) =>
      String(row.vehicleId) ===
        destinationVehicle
  );

  // ===================================================
  // ORIGINAL DESTINATION PRODUCT / FLAVOUR
  // ===================================================

  const existingVehicleProduct = useMemo(() => {
    if (!sourceBatch || !destinationVehicle) {
      return null;
    }

    return (
      groupedInventory.find(
        (product) =>
          String(product.vehicleId) ===
            destinationVehicle &&
          productKey(product) ===
            productKey(sourceBatch)
      ) || null
    );

  }, [
    groupedInventory,
    sourceBatch,
    destinationVehicle,
  ]);

  // ===================================================
  // EXISTING VEHICLE PRODUCTION BATCH
  //
  // Match using the actual production batch ID,
  // not the displayed batch number.
  // ===================================================

  const existingVehicleBatch =
    existingVehicleProduct?.batches.find(
      (row) =>
        sourceBatch &&
        row.batchAllocated !== false &&
        row.batchId != null &&
        String(row.batchId) ===
          String(sourceBatch.batchId)
    );

  const existingQuantity =
    batchQuantityOf(existingVehicleBatch);

  const existingBatchReservedQuantity =
    batchReservedQuantityOf(
      existingVehicleBatch
    );

  const existingBatchAvailableQuantity =
    batchAvailableQuantityOf(
      existingVehicleBatch
    );

  // ===================================================
  // ORIGINAL AGGREGATE PRODUCT QUANTITY
  // ===================================================

  const existingProductQuantity =
    existingVehicleProduct?.totalQuantity ?? 0;

  const existingProductReservedQuantity =
    existingVehicleProduct?.reservedQuantity ?? 0;

  const existingProductAvailableQuantity =
    existingVehicleProduct?.availableQuantity ?? 0;

  // ===================================================
  // EXISTING STOCK CONSISTENCY CHECK
  // ===================================================

  const destinationStockMismatch =
    Boolean(existingVehicleProduct) &&
    !existingVehicleProduct.inventoryConsistent;

  // ===================================================
  // VALIDATE TRANSFER QUANTITY
  // ===================================================

  const sourceAvailable =
    availableQuantityOf(sourceBatch);

  const transferQuantity =
    Number(quantity);

  const validQuantity =
    Boolean(sourceBatch) &&

    Boolean(selectedCoolroomData) &&

    isTransferableCoolroomBatch(sourceBatch) &&

    Number.isSafeInteger(transferQuantity) &&

    transferQuantity > 0 &&

    transferQuantity <= 2147483647 &&

    transferQuantity <= sourceAvailable;

  const afterCoolroomQuantity =
    validQuantity
      ? sourceAvailable - transferQuantity
      : null;

  const afterVehicleBatchQuantity =
    validQuantity
      ? existingQuantity + transferQuantity
      : null;

  const afterVehicleProductQuantity =
    validQuantity
      ? existingProductQuantity +
        transferQuantity
      : null;

  const afterVehicleAvailableQuantity =
    validQuantity
      ? existingProductAvailableQuantity +
        transferQuantity
      : null;

  // ===================================================
  // TRANSFER AVAILABILITY
  // ===================================================

  const stockDataUnavailable =
    Boolean(vehicleError) ||
    Boolean(inventoryError) ||
    Boolean(coolroomError);

  // ===================================================
  // GET PREVIOUSLY SELECTED COOLROOM NAME
  // ===================================================

  function unavailableCoolroomName() {
    if (
      pendingTransferDetails?.coolroomName
    ) {
      return pendingTransferDetails.coolroomName;
    }

    const previous =
      lastCoolroomRef.current;

    if (
      previous &&
      previous.id === selectedCoolroom
    ) {
      return previous.name;
    }

    return `Coolroom ${selectedCoolroom}`;
  }

  // ===================================================
  // GET PREVIOUSLY SELECTED PRODUCT NAME
  // ===================================================

  function unavailableProductName() {
    if (
      pendingTransferDetails?.productName
    ) {
      return pendingTransferDetails.productName;
    }

    const previous =
      lastProductRef.current;

    if (
      previous &&
      previous.key === selectedProduct
    ) {
      return previous.name;
    }

    return "Previously selected product";
  }

  // ===================================================
  // GET PREVIOUSLY SELECTED BATCH NUMBER
  // ===================================================

  function unavailableBatchName() {
    if (
      pendingTransferDetails?.batchNumber != null
    ) {
      return `Batch ${pendingTransferDetails.batchNumber}`;
    }

    const previous =
      lastBatchRef.current;

    if (
      previous &&
      previous.id === selectedBatch &&
      previous.batchNumber != null
    ) {
      return `Batch ${previous.batchNumber}`;
    }

    return `Stock ID ${selectedBatch}`;
  }

  // ===================================================
  // TRANSFER STOCK TO ORIGINAL DELIVERY INVENTORY
  //
  // Backend updates atomically:
  //
  // 1. public.coolroom_batch_stock
  // 2. public.vehicle_stock
  // 3. public.vehicle_batch_stock
  // 4. public.factory_vehicle_stock_transfers
  //
  // Coolroom-to-coolroom relocation is handled
  // separately through Coolroom Management.
  //
  // Existing reservations and transfer UUID
  // handling are preserved.
  //
  // No local inventory modifications.
  // ===================================================

  async function replenishStock(event) {
    event.preventDefault();

    if (savingRef.current) {
      return;
    }

    setError("");

    setMessage("");

    const originalPendingTransfer =
      pendingTransferRef.current;

    const isRetry =
      Boolean(originalPendingTransfer);

    // Existing stock reconciliation protection.

    if (
      !isRetry &&
      destinationStockMismatch
    ) {
      setError(
        "The selected vehicle product has an " +
        "aggregate and batch stock mismatch. " +
        "Reconcile the original inventory before replenishing."
      );

      return;
    }

    // Check whether the selected source room
    // is still an eligible active coolroom.

    if (
      !isRetry &&
      sourceCoolroomUnavailable
    ) {
      setError(
        "The selected source coolroom is no longer " +
        "available. It may have been removed, made inactive " +
        "or its stock may have been relocated. " +
        "Refresh and select the current source coolroom."
      );

      return;
    }

    // Check the previously selected product.

    if (
      !isRetry &&
      sourceProductUnavailable
    ) {
      setError(
        "The selected product and flavour are no longer " +
        "available in this coolroom. Select the current " +
        "product and stock location."
      );

      return;
    }

    // Expiry protection.
    //
    // Pending retries are not blocked because
    // the original transfer may already be committed.

    if (
      !isRetry &&
      sourceBatch &&
      isExpiredBatch(sourceBatch)
    ) {
      setError(
        "The selected production batch has expired. " +
        "Select another production batch."
      );

      return;
    }

    if (
      !isRetry &&
      sourceBatchUnavailable
    ) {
      setError(
        "The selected production batch is no longer " +
        "available for replenishment. It may have been " +
        "relocated, depleted or expired. Refresh the stock " +
        "and select another available batch."
      );

      return;
    }

    // Existing validation preserved.

    if (
      !isRetry &&
      (
        loading ||
        refreshing ||
        loadingRef.current ||
        stockDataUnavailable ||
        !destinationVehicleData ||
        !selectedCoolroomData ||
        !sourceBatch ||
        !validQuantity
      )
    ) {
      setError(
        "Select a valid vehicle, active coolroom, product, " +
        "flavour, production batch and quantity. " +
        "Current stock information must be available."
      );

      return;
    }

    // =============================================
    // TRANSFER CONFIRMATION
    // =============================================

    const confirmation = isRetry
      ? (
          "Retry the previous stock transfer?\n\n" +

          `Vehicle: ${
            pendingTransferDetails?.vehicleNumber ||
            originalPendingTransfer.vehicleId
          }\n` +

          `Source: ${
            pendingTransferDetails?.coolroomName ||
            originalPendingTransfer.coolroomStockId
          }\n` +

          `Coolroom stock ID: ${
            originalPendingTransfer.coolroomStockId
          }\n` +

          `Quantity: ${
            originalPendingTransfer.quantity
          }\n\n` +

          "The original transfer key and source " +

          "stock record will be reused to prevent " +

          "duplicate stock additions."
        )
      : (
          `Transfer ${transferQuantity} units?\n\n` +

          `Vehicle: ${
            destinationVehicleData?.vehicleNumber
          }\n` +

          `Coolroom: ${
            getCoolroomName(sourceBatch)
          }\n` +

          `Product: ${
            productLabel(sourceBatch)
          }\n` +

          `Batch: ${sourceBatch.batchNumber}\n` +

          `Manufacturing date: ${
            formatDate(sourceBatch.manufacturedDate)
          }\n` +

          `Expiry date: ${
            formatDate(sourceBatch.expiryDate)
          }\n\n` +

          (
            hasIncompleteBatchDates(sourceBatch)
              ? (
                  "WARNING: This historical batch has " +
                  "incomplete or invalid production dates. " +
                  "Verify its actual shelf life before " +
                  "transferring.\n\n"
                )
              : ""
          ) +

          `Coolroom available quantity after transfer: ${
            afterCoolroomQuantity
          }\n` +

          `Vehicle batch quantity after transfer: ${
            afterVehicleBatchQuantity
          }\n` +

          `Vehicle product total after transfer: ${
            afterVehicleProductQuantity
          }\n\n` +

          "Factory coolroom stock will be deducted " +

          "and existing vehicle stock will be increased. " +

          "Existing reserved quantities will remain unchanged."
        );

    if (!window.confirm(confirmation)) {
      return;
    }

    let payload;

    try {
      if (
        !isRetry &&
        typeof globalThis.crypto
          ?.randomUUID !== "function"
      ) {
        throw new Error(
          "Secure transfer reference generation is unavailable. " +
          "Open the application using localhost or HTTPS."
        );
      }

      // Original backend request structure preserved.

      payload =
        originalPendingTransfer || {
          transferKey:
            globalThis.crypto.randomUUID(),

          vehicleId:
            Number(destinationVehicle),

          coolroomStockId:
            Number(selectedBatch),

          quantity:
            transferQuantity,
        };

      if (
        !Number.isSafeInteger(payload.vehicleId) ||
        payload.vehicleId <= 0 ||

        !Number.isSafeInteger(
          payload.coolroomStockId
        ) ||
        payload.coolroomStockId <= 0 ||

        !Number.isSafeInteger(
          payload.quantity
        ) ||
        payload.quantity <= 0 ||
        payload.quantity > 2147483647
      ) {
        throw new Error(
          "Invalid vehicle, coolroom stock ID or transfer quantity."
        );
      }

    } catch (err) {
      setError(
        err?.message ||
        "Unable to prepare stock transfer."
      );

      return;
    }

    // Preserve original display information even
    // if the source coolroom is subsequently removed.

    const transferDetails = isRetry
      ? pendingTransferDetails
      : {
          vehicleNumber:
            destinationVehicleData?.vehicleNumber,

          coolroomId:
            sourceBatch?.coolroomId,

          coolroomName:
            getCoolroomName(sourceBatch),

          productName:
            productLabel(sourceBatch),

          batchNumber:
            sourceBatch?.batchNumber,

          batchId:
            sourceBatch?.batchId,
        };

    savingRef.current = true;

    setSaving(true);

    pendingTransferRef.current = payload;

    setPendingTransfer(payload);

    setPendingTransferDetails(
      transferDetails
    );

    try {
      const result =
        await transferStockToVehicle(payload);

      if (result?.success !== true) {
        throw new Error(
          "The server did not confirm the stock transfer."
        );
      }

      pendingTransferRef.current = null;

      setPendingTransfer(null);

      setPendingTransferDetails(null);

      setSelectedBatch("");

      lastBatchRef.current = null;

      setQuantity("1");

      const transferredQuantity =
        result.transferredQuantity ??
        payload.quantity;

      const batchNumber =
        result.batchNumber ??
        transferDetails?.batchNumber ??
        sourceBatch?.batchNumber;

      const vehicleNumber =
        result.vehicleNumber ??
        result.transfer?.vehicleNumber ??
        transferDetails?.vehicleNumber ??
        destinationVehicleData?.vehicleNumber ??
        "the selected delivery vehicle";

      setMessage(
        result.alreadyTransferred
          ? (
              "The previous stock transfer was already recorded. " +
              "No duplicate quantity was added."
            )
          : (
              `${transferredQuantity} units` +

              (
                batchNumber
                  ? ` from Batch ${batchNumber}`
                  : ""
              ) +

              ` transferred successfully to ${vehicleNumber}.`
            )
      );

      // Refresh committed database quantities.

      await load({ force: true });

    } catch (err) {
      const status = Number(err?.status);

      // Existing rejected-request handling.
      //
      // A new request rejected with 400 or 409
      // is assumed to have made no stock changes.
      //
      // Retried requests retain the original UUID.

      if (
        !isRetry &&
        (status === 400 || status === 409)
      ) {
        pendingTransferRef.current = null;

        setPendingTransfer(null);

        setPendingTransferDetails(null);

        setError(
          (
            err?.message ||
            "Stock transfer was rejected."
          ) +

          " Refresh the source coolroom and production " +

          "batch before submitting another transfer."
        );

        await load({ force: true });

      } else {
        setError(
          (
            err?.message ||
            "Stock transfer failed."
          ) +

          " Verify transfer history before retrying. " +

          "The original transfer key has been retained."
        );
      }

    } finally {
      savingRef.current = false;

      setSaving(false);
    }
  }

  // ===================================================
  // FORM LOCKING
  // ===================================================

  const formLocked =
    saving || Boolean(pendingTransfer);

  const loadingErrors = [
    vehicleError,
    inventoryError,
    coolroomError,
    alertError,
    historyError,
  ].filter(Boolean);

  const uniqueLoadingErrors = [
    ...new Set(loadingErrors),
  ];

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <section className="space-y-6 text-[#17265B]">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h2 className="flex items-center gap-3 text-2xl font-bold">
            <Truck
              size={28}
              className="text-[#3654FF]"
            />

            Delivery Vehicle Stock Management
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Monitor existing delivery vehicle stock,
            production batches and replenish products
            from registered factory coolrooms.
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Previous day's remaining quantities are
            retained automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={() => load()}
          disabled={refreshing || saving}
          className={buttonClass}
        >
          <RefreshCw
            size={17}
            className={
              refreshing ? "animate-spin" : ""
            }
          />

          Refresh Stock
        </button>

      </div>

      {lastUpdated && (
        <p className="text-xs text-slate-500">
          Last updated: {formatDateTime(lastUpdated)}

          {" — Auto-refresh every 5 seconds"}
        </p>
      )}

      {/* API LOADING ERRORS */}

      {uniqueLoadingErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <div className="flex items-start gap-3">

            <AlertTriangle
              size={20}
              className="shrink-0"
            />

            <div className="space-y-2">
              <p className="font-bold">
                Some delivery stock information
                could not be loaded.
              </p>

              {uniqueLoadingErrors.map(
                (item, index) => (
                  <p key={`${index}-${item}`}>
                    {item}
                  </p>
                )
              )}

              {stockDataUnavailable && (
                <p className="font-semibold">
                  New stock transfers are disabled
                  until current inventory is available.
                </p>
              )}
            </div>

          </div>
        </div>
      )}

      {/* TRANSFER ERROR */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertTriangle
            size={20}
            className="shrink-0"
          />

          <span>{error}</span>
        </div>
      )}

      {/* SUCCESS NOTIFICATION */}

      {message && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          <CheckCircle2
            size={20}
            className="shrink-0"
          />

          {message}
        </div>
      )}

      {loading && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2
            size={17}
            className="animate-spin"
          />

          Loading existing delivery vehicle stocks...
        </p>
      )}

      {/* INVENTORY RECONCILIATION WARNINGS */}

      {!inventoryError &&
        inconsistentProducts.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            <div className="flex items-start gap-3">

              <AlertTriangle
                size={21}
                className="shrink-0"
              />

              <div className="space-y-2">
                <p className="font-bold">
                  Vehicle stock reconciliation required
                </p>

                <p>
                  {inconsistentProducts.length} product
                  variants contain inconsistent aggregate,
                  batch or reserved quantities.
                </p>

                <p>
                  Existing database quantities have not
                  been modified. Replenishment is disabled
                  for the affected product variants.
                </p>

                {inconsistentProducts.map((product) => {
                  const vehicle = vehicles.find(
                    (row) =>
                      String(row.vehicleId) ===
                      String(product.vehicleId)
                  );

                  return (
                    <p
                      key={product.key}
                      className="font-medium"
                    >
                      {vehicle?.vehicleNumber ||
                        `Vehicle ${product.vehicleId}`}

                      {" — "}

                      {productLabel(product)}

                      {`: Aggregate ${product.totalQuantity}, `}

                      {`allocated ${product.allocatedQuantity}, `}

                      {`reserved ${product.reservedQuantity}, `}

                      {`batch reserved ${product.allocatedReservedQuantity}`}
                    </p>
                  );
                })}
              </div>

            </div>
          </div>
        )}

      {/* VEHICLE SUMMARY CARDS */}

      <div className="grid gap-4 md:grid-cols-2">

        {vehicleSummaries.map((vehicle) => (
          <div
            key={vehicle.vehicleId}
            className={cardClass}
          >
            <div className="flex items-center justify-between">

              <div>
                <p className="text-sm text-slate-500">
                  Delivery Vehicle
                </p>

                <h3 className="mt-1 text-xl font-bold">
                  {vehicle.vehicleNumber}
                </h3>
              </div>

              <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
                <Truck size={25} />
              </div>

            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">

              {/* REMAINING PHYSICAL STOCK */}

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">
                  Remaining Units
                </p>

                <p className="mt-2 text-2xl font-bold">
                  {loading ||
                  inventoryError ||
                  vehicle.productCount === 0
                    ? "—"
                    : vehicle.totalQuantity}
                </p>
              </div>

              {/* AVAILABLE PRODUCTION BATCHES */}

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">
                  Available Batches
                </p>

                <p className="mt-2 text-2xl font-bold">
                  {loading || inventoryError
                    ? "—"
                    : vehicle.batchCount}
                </p>

                {!loading && !inventoryError && (
                  <p className="mt-1 text-xs text-slate-400">
                    {vehicle.totalBatchCount} total batch records
                  </p>
                )}
              </div>

              {/* PRODUCT VARIANTS */}

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">
                  Product Variants
                </p>

                <p className="mt-2 text-2xl font-bold">
                  {loading || inventoryError
                    ? "—"
                    : vehicle.productCount}
                </p>
              </div>

              {/* LOW STOCK ALERTS */}

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">
                  Low Stock Alerts
                </p>

                <p
                  className={
                    "mt-2 text-2xl font-bold " +
                    (
                      vehicle.lowStockCount > 0
                        ? "text-red-700"
                        : "text-[#17265B]"
                    )
                  }
                >
                  {loading || alertError
                    ? "—"
                    : vehicle.lowStockCount}
                </p>
              </div>

              {/* RESERVED UNITS */}

              <div className="rounded-xl bg-amber-50 p-4">
                <p className="text-xs text-amber-700">
                  Reserved Units
                </p>

                <p className="mt-2 text-2xl font-bold text-amber-700">
                  {loading ||
                  inventoryError ||
                  vehicle.productCount === 0
                    ? "—"
                    : vehicle.reservedQuantity}
                </p>
              </div>

              {/* AVAILABLE UNRESERVED UNITS */}

              <div className="rounded-xl bg-green-50 p-4">
                <p className="text-xs text-green-700">
                  Available Units
                </p>

                <p className="mt-2 text-2xl font-bold text-green-700">
                  {loading ||
                  inventoryError ||
                  vehicle.productCount === 0 ||
                  vehicle.mismatchCount > 0
                    ? "—"
                    : vehicle.availableQuantity}
                </p>
              </div>

            </div>

            {!alertError &&
              vehicle.lowStockCount > 0 && (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">
                  <AlertTriangle size={18} />

                  {vehicle.lowStockCount} product variants
                  require replenishment
                </div>
              )}

            {!loading &&
              !inventoryError &&
              !alertError &&
              vehicle.productCount > 0 &&
              vehicle.lowStockCount === 0 &&
              vehicle.mismatchCount === 0 && (
                <p className="mt-4 text-sm font-semibold text-green-700">
                  No recorded products below the
                  stock threshold.
                </p>
              )}

            {!loading &&
              !inventoryError &&
              vehicle.productCount === 0 && (
                <p className="mt-4 text-sm font-semibold text-amber-700">
                  No existing batch stock records
                  were returned for this vehicle.
                </p>
              )}

            {vehicle.mismatchCount > 0 && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-700">
                <AlertTriangle size={18} />

                {vehicle.mismatchCount} inventory
                discrepancies require reconciliation.
              </div>
            )}

          </div>
        ))}

      </div>

      {!loading &&
        !vehicleError &&
        vehicles.length === 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No existing delivery vehicle records
            were returned for LA-2398 and LA-2099.
          </div>
        )}

      {/* LOW STOCK ALERTS */}

      {!alertError && alerts.length > 0 && (
        <section className="rounded-[22px] border border-red-300 bg-red-50 p-5">

          <h3 className="flex items-center gap-2 text-xl font-bold text-red-700">
            <AlertTriangle size={23} />

            Delivery Vehicle Low Stock Alerts
          </h3>

          <p className="mt-2 text-sm text-red-700">
            Products and flavours with fewer than{" "}

            {LOW_STOCK_THRESHOLD}

            {" "}remaining units require replenishment.
          </p>

          <div className="mt-4 overflow-x-auto rounded-xl bg-white">

            <table className="w-full min-w-[900px] text-left text-sm">

              <thead className="bg-red-100 text-red-800">
                <tr>
                  <th className="p-4">Vehicle</th>
                  <th className="p-4">Product</th>
                  <th className="p-4">Flavour</th>
                  <th className="p-4">Remaining</th>
                  <th className="p-4">Reserved</th>
                  <th className="p-4">Available</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {alerts.map((alert) => (
                  <tr
                    key={
                      alert.vehicleStockId ??
                      vehicleProductKey(alert)
                    }
                    className="border-t border-red-100"
                  >

                    <td className="p-4 font-semibold">
                      {alert.vehicleNumber}
                    </td>

                    <td className="p-4">
                      {alert.productName ||
                        alert.productId}

                      {productSizeOf(alert) && (
                        <p className="mt-1 text-xs text-slate-500">
                          {productSizeOf(alert)}
                        </p>
                      )}
                    </td>

                    <td className="p-4">
                      {alert.flavour || "—"}
                    </td>

                    <td className="p-4 text-lg font-bold text-red-700">
                      {alertQuantityOf(alert)}
                    </td>

                    <td className="p-4 font-semibold text-amber-700">
                      {alert.reservedQuantity ?? "—"}
                    </td>

                    <td className="p-4 font-semibold">
                      {alert.availableQuantity ?? "—"}
                    </td>

                    <td className="p-4">
                      <StockStatus
                        quantity={alertQuantityOf(alert)}
                      />
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

          </div>

        </section>
      )}

      {/* ORIGINAL VEHICLE INVENTORY */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">
          <Package size={22} />

          Remaining Delivery Vehicle Stock
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          Existing products, flavours and production
          batches remaining in both delivery vehicles.
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Product totals represent the combined physical
          stock of all production batches. Reserved units
          are included in remaining stock but excluded
          from available stock.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">

          <select
            value={selectedVehicle}
            onChange={(event) =>
              setSelectedVehicle(event.target.value)
            }
            className={inputClass}
          >
            <option value="ALL">
              Both Delivery Vehicles
            </option>

            {vehicles.map((vehicle) => (
              <option
                key={vehicle.vehicleId}
                value={vehicle.vehicleId}
              >
                {vehicle.vehicleNumber}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />

            <input
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search product, flavour or batch number"
              className={inputClass + " pl-10"}
            />
          </div>

        </div>

        {inventoryError ? (
          <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            Current vehicle inventory is unavailable.

            {" "}

            {inventoryError}
          </div>
        ) : (
          <div className="mt-5 space-y-6">

            {visibleVehicles.map((vehicle) => {
              const groups = vehicle.products.filter(
                (product) => {
                  const text = [
                    productLabel(product),

                    product.productId,

                    vehicle.vehicleNumber,

                    ...product.batches.map(
                      (batch) => batch.batchNumber
                    ),
                  ]
                    .join(" ")
                    .toLowerCase();

                  return text.includes(
                    search.trim().toLowerCase()
                  );
                }
              );

              return (
                <div
                  key={vehicle.vehicleId}
                  className="rounded-xl border border-slate-200 p-4"
                >

                  <div className="flex flex-wrap items-center justify-between gap-3">

                    <h4 className="flex items-center gap-2 text-lg font-bold">
                      <Truck size={20} />

                      {vehicle.vehicleNumber}
                    </h4>

                    <span className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-xs font-bold text-[#3654FF]">
                      {vehicle.productCount > 0
                        ? `${vehicle.totalQuantity} remaining units`
                        : "Inventory records unavailable"}
                    </span>

                  </div>

                  <div className="mt-4 overflow-x-auto">

                    <table className="w-full min-w-[1100px] text-left text-sm">

                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="p-3">
                            Product
                          </th>

                          <th className="p-3">
                            Flavour
                          </th>

                          <th className="p-3">
                            Production Batch
                          </th>

                          <th className="p-3">
                            Batch Quantity
                          </th>

                          <th className="p-3">
                            Reserved
                          </th>

                          <th className="p-3">
                            Available
                          </th>

                          <th className="p-3">
                            Total Product / Flavour Stock
                          </th>

                          <th className="p-3">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody>

                        {groups.flatMap((product) =>
                          product.batches.map(
                            (batch, index) => (
                              <tr
                                key={batchStockKey(batch)}
                                className={
                                  "border-t border-slate-100 " +
                                  (
                                    product.totalQuantity <
                                      LOW_STOCK_THRESHOLD
                                      ? "bg-red-50"
                                      : !product.inventoryConsistent
                                        ? "bg-amber-50"
                                        : ""
                                  )
                                }
                              >

                                {index === 0 && (
                                  <>
                                    <td
                                      rowSpan={
                                        product.batches.length
                                      }
                                      className="p-3 align-top font-semibold"
                                    >
                                      {product.productName ||
                                        product.productId}

                                      {product.size && (
                                        <p className="mt-1 text-xs font-normal text-slate-500">
                                          {product.size}
                                        </p>
                                      )}

                                      <p className="mt-1 text-xs font-normal text-slate-400">
                                        {product.productId}
                                      </p>
                                    </td>

                                    <td
                                      rowSpan={
                                        product.batches.length
                                      }
                                      className="p-3 align-top font-medium"
                                    >
                                      {product.flavour || "—"}
                                    </td>
                                  </>
                                )}

                                <td className="p-3 font-semibold text-[#3654FF]">
                                  {batch.batchAllocated === false ||
                                  batch.batchId == null
                                    ? "Not allocated"
                                    : `Batch ${batch.batchNumber}`}
                                </td>

                                <td
                                  className={
                                    "p-3 font-semibold " +
                                    (
                                      batchQuantityOf(batch) === 0
                                        ? "text-red-700"
                                        : ""
                                    )
                                  }
                                >
                                  {batchQuantityOf(batch)}
                                </td>

                                <td className="p-3 font-semibold text-amber-700">
                                  {batchReservedQuantityOf(batch)}
                                </td>

                                <td className="p-3 font-semibold text-green-700">
                                  {batchAvailableQuantityOf(batch)}
                                </td>

                                {index === 0 && (
                                  <>
                                    <td
                                      rowSpan={
                                        product.batches.length
                                      }
                                      className="p-3 align-top"
                                    >

                                      <p
                                        className={
                                          "text-lg font-bold " +
                                          (
                                            product.totalQuantity <
                                              LOW_STOCK_THRESHOLD
                                              ? "text-red-700"
                                              : ""
                                          )
                                        }
                                      >
                                        {product.totalQuantity}
                                      </p>

                                      <p className="mt-1 text-xs text-amber-700">
                                        Reserved:{" "}
                                        {product.reservedQuantity}
                                      </p>

                                      <p className="mt-1 text-xs text-green-700">
                                        Available:{" "}
                                        {product.inventoryConsistent
                                          ? product.availableQuantity
                                          : "—"}
                                      </p>

                                      {!product.inventoryConsistent && (
                                        <p className="mt-2 text-xs font-semibold text-amber-700">
                                          Batch total:{" "}
                                          {product.allocatedQuantity}

                                          {" — Difference: "}

                                          {product.quantityDifference}
                                        </p>
                                      )}

                                    </td>

                                    <td
                                      rowSpan={
                                        product.batches.length
                                      }
                                      className="p-3 align-top"
                                    >
                                      <StockStatus
                                        quantity={
                                          product.totalQuantity
                                        }
                                      />

                                      {!product.inventoryConsistent && (
                                        <p className="mt-3 flex items-center gap-1 text-xs font-bold text-amber-700">
                                          <AlertTriangle size={14} />

                                          STOCK MISMATCH
                                        </p>
                                      )}
                                    </td>
                                  </>
                                )}

                              </tr>
                            )
                          )
                        )}

                        {groups.length === 0 && (
                          <tr>
                            <td
                              colSpan={8}
                              className="p-6 text-center text-slate-500"
                            >
                              {loading
                                ? "Loading existing batch stock..."
                                : vehicle.products.length === 0
                                  ? "No existing batch stock records were returned."
                                  : "No matching product or batch stock found."}
                            </td>
                          </tr>
                        )}

                      </tbody>

                    </table>

                  </div>

                </div>
              );
            })}

            {!loading &&
              visibleVehicles.length === 0 && (
                <p className="p-6 text-center text-sm text-slate-500">
                  No delivery vehicles available.
                </p>
              )}

          </div>
        )}

      </section>

      {/* =================================================
          UPDATED COOLROOM STOCK TRANSFER
          ================================================= */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">
          <Warehouse
            size={23}
            className="text-[#3654FF]"
          />

          Replenish Delivery Vehicle Stock
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          Transfer existing products and production batches
          from available factory coolrooms into either
          delivery vehicle.
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Existing vehicle quantities are increased,
          not replaced. Reserved stock remains unchanged.
        </p>

        {/* COOLROOM MANAGEMENT INTEGRATION */}

        <div className="mt-4 rounded-xl border border-[#DCE5FF] bg-[#EDF1FF] p-4">

          <div className="flex items-start gap-3">

            <Warehouse
              size={21}
              className="shrink-0 text-[#3654FF]"
            />

            <div>

              <p className="text-sm font-bold">
                Connected to Factory Coolroom Management
              </p>

              <p className="mt-1 text-xs leading-6 text-slate-600">
                Newly registered coolrooms and finished
                product batches become available here
                automatically when eligible stock is added.
              </p>

              <p className="mt-2 text-xs leading-6 text-slate-600">
                When products are relocated between
                coolrooms, the latest source location
                and available quantity are retrieved
                during automatic stock refresh.
              </p>

              <p className="mt-2 text-xs font-semibold text-[#3654FF]">
                {loading
                  ? "Loading available coolrooms..."
                  : coolroomError
                    ? "Coolroom inventory unavailable"
                    : `${availableCoolrooms.length} coolroom(s) containing transferable stock`}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Empty, removed, inactive and disabled
                coolrooms, together with known expired
                production batches, are excluded from
                replenishment selections.
              </p>

            </div>

          </div>

        </div>

        {/* UNAVAILABLE COOLROOM STOCK WARNING */}

        {!loading &&
          !coolroomError &&
          unavailableCoolroomStock.length > 0 && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              <AlertTriangle
                size={20}
                className="shrink-0"
              />

              <div>
                <p className="font-bold">
                  Stock in unavailable coolrooms
                </p>

                <p className="mt-1">
                  {unavailableCoolroomQuantity} available units
                  remain recorded in coolrooms that cannot
                  currently be used for replenishment.
                </p>

                <p className="mt-2 text-xs">
                  Verify these inventory records through
                  Coolroom Management. This stock has not
                  been deleted or modified by this page.
                </p>
              </div>
            </div>
          )}

        {coolroomError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p className="font-semibold">
              Coolroom stock is currently unavailable.
            </p>

            <p className="mt-1">
              {coolroomError}
            </p>
          </div>
        )}

        {!loading &&
          !coolroomError &&
          availableCoolrooms.length === 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              No eligible production batches were
              returned from active factory coolrooms.

              Add finished product stock through
              Product Allocation or verify the current
              stock locations through Coolroom Management.
            </div>
          )}

        <form
          onSubmit={replenishStock}
          noValidate={Boolean(pendingTransfer)}
          className="mt-5 space-y-5"
        >

          <div className="grid gap-4 md:grid-cols-2">

            {/* DESTINATION VEHICLE */}

            <label className="block space-y-2 text-sm font-semibold">

              <span>
                Destination Delivery Vehicle
              </span>

              <select
                value={destinationVehicle}
                onChange={(event) => {
                  setDestinationVehicle(
                    event.target.value
                  );

                  setError("");
                  setMessage("");
                }}
                disabled={
                  formLocked ||
                  Boolean(vehicleError)
                }
                required
                className={inputClass}
              >
                <option value="">
                  Select delivery vehicle
                </option>

                {destinationVehicle &&
                  !destinationVehicleData && (
                    <option
                      value={destinationVehicle}
                      disabled
                    >
                      {pendingTransferDetails?.vehicleNumber ||
                        `Vehicle ${destinationVehicle}`}

                      {" — Unavailable"}
                    </option>
                  )}

                {vehicles.map((vehicle) => (
                  <option
                    key={vehicle.vehicleId}
                    value={vehicle.vehicleId}
                  >
                    {vehicle.vehicleNumber}
                  </option>
                ))}
              </select>

            </label>

            {/* DYNAMIC SOURCE COOLROOM */}

            <label className="block space-y-2 text-sm font-semibold">

              <span>
                Source Coolroom
              </span>

              <select
                value={selectedCoolroom}
                onChange={(event) => {
                  setSelectedCoolroom(
                    event.target.value
                  );

                  setSelectedProduct("");
                  setSelectedBatch("");
                  setQuantity("1");

                  lastProductRef.current = null;
                  lastBatchRef.current = null;

                  setError("");
                  setMessage("");
                }}
                required
                disabled={
                  formLocked ||
                  Boolean(coolroomError)
                }
                className={inputClass}
              >
                <option value="">
                  Select coolroom
                </option>

                {/* Preserve original unavailable selection */}

                {sourceCoolroomUnavailable && (
                  <option
                    value={selectedCoolroom}
                    disabled
                  >
                    {unavailableCoolroomName()}

                    {" — Unavailable"}
                  </option>
                )}

                {availableCoolrooms.map((room) => (
                  <option
                    key={room.id}
                    value={room.id}
                  >
                    {room.name}
                  </option>
                ))}
              </select>

              <p className="text-xs font-normal text-slate-500">
                Shows active registered coolrooms with
                transferable finished product stock.
              </p>

              {selectedCoolroomData &&
                !pendingTransfer && (
                  <p className="text-xs font-semibold text-[#3654FF]">
                    {selectedCoolroomData.quantity} transferable units
                    {" — "}
                    {selectedCoolroomData.batchCount} batch records
                  </p>
                )}

            </label>

            {/* PRODUCT AND FLAVOUR */}

            <label className="block space-y-2 text-sm font-semibold">

              <span>
                Select Product and Flavour
              </span>

              <select
                value={selectedProduct}
                onChange={(event) => {
                  setSelectedProduct(
                    event.target.value
                  );

                  setSelectedBatch("");
                  setQuantity("1");

                  lastBatchRef.current = null;

                  setError("");
                  setMessage("");
                }}
                required
                disabled={
                  formLocked ||
                  !selectedCoolroomData ||
                  Boolean(coolroomError)
                }
                className={inputClass}
              >
                <option value="">
                  Select product and flavour
                </option>

                {sourceProductUnavailable && (
                  <option
                    value={selectedProduct}
                    disabled
                  >
                    {unavailableProductName()}

                    {" — Unavailable"}
                  </option>
                )}

                {coolroomProducts.map((product) => (
                  <option
                    key={product.key}
                    value={product.key}
                  >
                    {productLabel(product)}
                  </option>
                ))}
              </select>

              {!loading &&
                !coolroomError &&
                selectedCoolroomData &&
                coolroomProducts.length === 0 && (
                  <p className="text-xs font-normal text-amber-700">
                    No transferable products are currently
                    available in this coolroom.
                  </p>
                )}

            </label>

            {/* PRODUCTION BATCH WITH EXPIRY */}

            <label className="block space-y-2 text-sm font-semibold">

              <span>
                Select Production Batch Number
              </span>

              <select
                value={selectedBatch}
                onChange={(event) => {
                  setSelectedBatch(
                    event.target.value
                  );

                  setQuantity("1");
                  setError("");
                  setMessage("");
                }}
                required
                disabled={
                  formLocked ||
                  !selectedCoolroomData ||
                  !selectedProductData ||
                  Boolean(coolroomError)
                }
                className={inputClass}
              >
                <option value="">
                  Select production batch
                </option>

                {sourceBatchUnavailable && (
                  <option
                    value={selectedBatch}
                    disabled
                  >
                    {unavailableBatchName()}

                    {" — Unavailable"}
                  </option>
                )}

                {availableBatches.map((batch) => (
                  <option
                    key={batch.coolroomStockId}
                    value={batch.coolroomStockId}
                  >
                    Batch {batch.batchNumber}

                    {" — "}

                    {batch.flavour || "Product"}

                    {" — "}

                    {availableQuantityOf(batch)}

                    {" available — "}

                    {expiryLabelOf(batch)}
                  </option>
                ))}

              </select>

              {!loading &&
                !coolroomError &&
                selectedProductData &&
                availableBatches.length === 0 && (
                  <p className="text-xs font-normal text-amber-700">
                    No eligible production batches
                    are currently available for this
                    product and flavour.
                  </p>
                )}

            </label>

          </div>

          {/* SOURCE COOLROOM NO LONGER AVAILABLE */}

          {sourceCoolroomUnavailable &&
            !loading &&
            !refreshing &&
            !coolroomError &&
            !pendingTransfer && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
              >
                <AlertTriangle
                  size={20}
                  className="shrink-0"
                />

                <div>
                  <p className="font-bold">
                    Selected source coolroom unavailable
                  </p>

                  <p className="mt-1">
                    {unavailableCoolroomName()} is no longer
                    available as a replenishment source.
                    It may have been removed, made inactive
                    or its stock may have been relocated
                    to another coolroom.
                  </p>

                  <p className="mt-2">
                    Verify the current physical product
                    location and select another available
                    source coolroom.
                  </p>
                </div>

              </div>
            )}

          {/* SOURCE PRODUCT NO LONGER AVAILABLE */}

          {!sourceCoolroomUnavailable &&
            sourceProductUnavailable &&
            !loading &&
            !refreshing &&
            !coolroomError &&
            !pendingTransfer && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
              >
                <AlertTriangle
                  size={20}
                  className="shrink-0"
                />

                <div>
                  <p className="font-bold">
                    Selected product unavailable
                  </p>

                  <p className="mt-1">
                    The selected product and flavour may
                    have been depleted or relocated to
                    another factory coolroom.
                  </p>

                  <p className="mt-2">
                    Select a product from the latest
                    available coolroom inventory.
                  </p>
                </div>

              </div>
            )}

          {/* SOURCE BATCH NO LONGER AVAILABLE */}

          {!sourceCoolroomUnavailable &&
            !sourceProductUnavailable &&
            sourceBatchUnavailable &&
            !loading &&
            !refreshing &&
            !coolroomError &&
            !pendingTransfer && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
              >
                <AlertTriangle
                  size={20}
                  className="shrink-0"
                />

                <div>
                  <p className="font-bold">
                    Selected production batch unavailable
                  </p>

                  <p className="mt-1">
                    The selected batch may have been
                    depleted, relocated, expired or become
                    unavailable after the latest stock refresh.
                    Select another available batch.
                  </p>
                </div>

              </div>
            )}

          {/* SELECTED PRODUCT DETAILS */}

          {sourceBatch && !pendingTransfer && (
            <div className="rounded-xl border border-[#DCE5FF] bg-[#EDF1FF] p-4">

              <div className="flex flex-wrap items-center justify-between gap-3">

                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Selected Production Batch
                  </p>

                  <h4 className="mt-1 text-lg font-bold">
                    {productLabel(sourceBatch)}
                  </h4>

                  <p className="mt-1 text-sm text-slate-600">
                    {getCoolroomName(sourceBatch)}

                    {" — Batch "}

                    {sourceBatch.batchNumber}
                  </p>
                </div>

                <div className="rounded-xl bg-white px-4 py-3">
                  <p className="text-xs text-slate-500">
                    Available in Coolroom
                  </p>

                  <p className="mt-1 text-xl font-bold text-green-700">
                    {sourceAvailable}

                    {" units"}
                  </p>
                </div>

              </div>

              {/* PRODUCTION DATE INFORMATION */}

              <div className="mt-4 grid gap-3 sm:grid-cols-3">

                <div className="rounded-xl bg-white p-4">

                  <p className="flex items-center gap-2 text-xs text-slate-500">

                    <CalendarDays
                      size={15}
                      className="text-[#3654FF]"
                    />

                    Manufacturing Date

                  </p>

                  <p className="mt-2 text-sm font-bold">
                    {formatDate(
                      sourceBatch.manufacturedDate
                    )}
                  </p>

                </div>

                <div className="rounded-xl bg-white p-4">

                  <p className="flex items-center gap-2 text-xs text-slate-500">

                    <CalendarDays
                      size={15}
                      className="text-[#3654FF]"
                    />

                    Expiry Date

                  </p>

                  <p
                    className={
                      "mt-2 text-sm font-bold " +
                      (
                        isExpiredBatch(sourceBatch)
                          ? "text-red-700"
                          : !validBatchDate(
                              sourceBatch.expiryDate
                            )
                            ? "text-amber-700"
                            : "text-[#17265B]"
                      )
                    }
                  >
                    {formatDate(
                      sourceBatch.expiryDate
                    )}
                  </p>

                </div>

                <div className="rounded-xl bg-white p-4">

                  <p className="text-xs text-slate-500">
                    Expiry Status
                  </p>

                  <div className="mt-2">

                    {isExpiredBatch(sourceBatch) ? (

                      <span className="rounded-full bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700">
                        EXPIRED
                      </span>

                    ) : !validBatchDate(
                      sourceBatch.expiryDate
                    ) ? (

                      <span className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">
                        UNKNOWN
                      </span>

                    ) : (

                      <span className="rounded-full bg-green-100 px-3 py-1.5 text-xs font-bold text-green-700">
                        NOT EXPIRED
                      </span>

                    )}

                  </div>

                </div>

              </div>

              {/* HISTORICAL BATCH WARNING */}

              {hasIncompleteBatchDates(sourceBatch) && (

                <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

                  <AlertTriangle
                    size={19}
                    className="shrink-0"
                  />

                  <div>

                    <p className="font-bold">
                      Historical production batch
                    </p>

                    <p className="mt-1 text-xs leading-6">
                      Manufacturing or expiry information
                      is missing or invalid for this batch.

                      Verify the actual product shelf life
                      before transferring these products
                      to a delivery vehicle.
                    </p>

                  </div>

                </div>

              )}

            </div>
          )}

          {/* EXISTING DESTINATION INVENTORY MISMATCH */}

          {destinationStockMismatch &&
            !pendingTransfer && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
              >
                <p className="flex items-center gap-2 font-bold">
                  <AlertTriangle size={18} />

                  Selected vehicle stock is inconsistent
                </p>

                <p className="mt-2">
                  Aggregate quantity:{" "}
                  {existingVehicleProduct.totalQuantity}

                  {" — Allocated batch quantity: "}

                  {existingVehicleProduct.allocatedQuantity}
                </p>

                <p className="mt-1">
                  Aggregate reserved:{" "}
                  {existingVehicleProduct.reservedQuantity}

                  {" — Batch reserved: "}

                  {existingVehicleProduct.allocatedReservedQuantity}
                </p>

                <p className="mt-2 font-semibold">
                  Reconcile this product's existing
                  vehicle stock before replenishing it.
                </p>
              </div>
            )}

          {/* TRANSFER QUANTITY */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>
              Transfer Quantity
            </span>

            <input
              type="number"
              min="1"
              step="1"
              max={
                sourceBatch
                  ? Math.min(
                      sourceAvailable,
                      2147483647
                    )
                  : undefined
              }
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);

                setError("");
              }}
              required
              disabled={
                formLocked ||
                !sourceBatch ||
                !selectedCoolroomData ||
                destinationStockMismatch
              }
              className={inputClass}
            />

            {sourceBatch && !pendingTransfer && (
              <p className="text-xs font-normal text-slate-500">
                Maximum transferable quantity:{" "}

                {Math.min(
                  sourceAvailable,
                  2147483647
                )}

                {" units"}
              </p>
            )}

          </label>

          {sourceBatch &&
            !validQuantity &&
            !pendingTransfer && (
              <p className="text-sm font-semibold text-red-700">
                Enter a whole-number quantity
                between 1 and{" "}

                {Math.min(
                  sourceAvailable,
                  2147483647
                )}.
              </p>
            )}

          {/* EXISTING STOCK TRANSFER PREVIEW */}

          {sourceBatch &&
            destinationVehicleData &&
            !stockDataUnavailable &&
            !destinationStockMismatch &&
            !pendingTransfer && (
              <div className="space-y-4 rounded-xl border border-[#E5EAF5] bg-slate-50 p-4">

                <h4 className="flex items-center gap-2 font-bold">
                  <ArrowRightLeft
                    size={19}
                    className="text-[#3654FF]"
                  />

                  Stock Transfer Preview
                </h4>

                <div className="grid gap-4 md:grid-cols-2">

                  {/* COOLROOM STOCK PREVIEW */}

                  <div className="rounded-xl border border-slate-200 bg-white p-4">

                    <div className="flex items-center gap-2">
                      <Warehouse
                        size={20}
                        className="text-[#3654FF]"
                      />

                      <h5 className="font-bold">
                        {getCoolroomName(sourceBatch)}
                      </h5>
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      Batch {sourceBatch.batchNumber}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {expiryLabelOf(sourceBatch)}
                    </p>

                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Current Available Quantity
                      </span>

                      <span className="font-bold">
                        {sourceAvailable}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Transfer Quantity
                      </span>

                      <span className="font-bold text-red-700">
                        {validQuantity
                          ? `-${transferQuantity}`
                          : "—"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-sm font-semibold">
                        Available After Transfer
                      </span>

                      <span className="text-xl font-bold">
                        {afterCoolroomQuantity ?? "—"}
                      </span>
                    </div>

                  </div>

                  {/* VEHICLE STOCK PREVIEW */}

                  <div className="rounded-xl border border-slate-200 bg-white p-4">

                    <div className="flex items-center gap-2">
                      <Truck
                        size={20}
                        className="text-[#3654FF]"
                      />

                      <h5 className="font-bold">
                        {destinationVehicleData.vehicleNumber}
                      </h5>
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      Batch {sourceBatch.batchNumber}
                    </p>

                    <div className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Existing Batch Quantity
                      </span>

                      <span className="font-bold">
                        {existingQuantity}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Reserved Batch Quantity
                      </span>

                      <span className="font-bold text-amber-700">
                        {existingBatchReservedQuantity}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Available Batch Quantity
                      </span>

                      <span className="font-bold text-green-700">
                        {existingBatchAvailableQuantity}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-sm">
                      <span className="text-slate-500">
                        Transfer Quantity
                      </span>

                      <span className="font-bold text-green-700">
                        {validQuantity
                          ? `+${transferQuantity}`
                          : "—"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-sm font-semibold">
                        Batch Quantity After Transfer
                      </span>

                      <span className="text-xl font-bold text-green-700">
                        {afterVehicleBatchQuantity ?? "—"}
                      </span>
                    </div>

                  </div>

                </div>

                {/* AGGREGATE PRODUCT / FLAVOUR PREVIEW */}

                <div className="grid gap-4 rounded-xl bg-[#EDF1FF] p-4 sm:grid-cols-3">

                  <div>
                    <p className="text-xs text-slate-500">
                      Existing Product / Flavour Total
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {existingProductQuantity}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Total After Replenishment
                    </p>

                    <p className="mt-2 text-xl font-bold text-green-700">
                      {afterVehicleProductQuantity ?? "—"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Expected Stock Status
                    </p>

                    {validQuantity ? (
                      <div className="mt-2">
                        <StockStatus
                          quantity={
                            afterVehicleProductQuantity
                          }
                        />
                      </div>
                    ) : (
                      <p className="mt-2 font-semibold">
                        —
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Existing Reserved Quantity
                    </p>

                    <p className="mt-2 text-xl font-bold text-amber-700">
                      {existingProductReservedQuantity}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Existing Available Quantity
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {existingProductAvailableQuantity}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Available After Replenishment
                    </p>

                    <p className="mt-2 text-xl font-bold text-green-700">
                      {afterVehicleAvailableQuantity ?? "—"}
                    </p>
                  </div>

                </div>

                <p className="text-xs text-slate-500">
                  Preview based on the latest loaded
                  quantities. The backend validates
                  current source stock, coolroom status
                  and production batch expiry again
                  when the transfer is submitted.
                </p>

              </div>
            )}

          {/* EXISTING OR NEW BATCH INFORMATION */}

          {sourceBatch &&
            destinationVehicleData &&
            !stockDataUnavailable &&
            !destinationStockMismatch &&
            !pendingTransfer && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm">

                {existingVehicleBatch ? (
                  <>
                    <strong>
                      Existing production batch detected.
                    </strong>

                    <p className="mt-1">
                      The remaining quantity of Batch{" "}

                      {sourceBatch.batchNumber}

                      {" "}will be increased in{" "}

                      {destinationVehicleData.vehicleNumber}.
                    </p>

                    <p className="mt-1">
                      Existing reserved quantities and
                      production batch allocations
                      will be preserved.
                    </p>
                  </>
                ) : (
                  <>
                    <strong>
                      New vehicle production batch allocation.
                    </strong>

                    <p className="mt-1">
                      Batch {sourceBatch.batchNumber}

                      {" "}will be added as a separate
                      batch allocation in the existing
                      vehicle inventory.
                    </p>

                    <p className="mt-1">
                      Other production batches and
                      their quantities will remain unchanged.
                    </p>
                  </>
                )}

              </div>
            )}

          {/* TRANSFER BUTTON */}

          <button
            type="submit"
            disabled={
              saving ||
              (
                !pendingTransfer &&
                (
                  loading ||
                  refreshing ||
                  stockDataUnavailable ||
                  destinationStockMismatch ||
                  sourceCoolroomUnavailable ||
                  sourceProductUnavailable ||
                  sourceBatchUnavailable ||
                  !destinationVehicleData ||
                  !selectedCoolroomData ||
                  !validQuantity
                )
              )
            }
            className={buttonClass + " w-full"}
          >

            {saving ? (
              <Loader2
                size={18}
                className="animate-spin"
              />
            ) : (
              <ArrowRightLeft size={18} />
            )}

            {saving
              ? "Transferring Stock..."
              : pendingTransfer
                ? "Retry Previous Transfer"
                : "Transfer Stock to Delivery Vehicle"}

          </button>

          {/* PENDING TRANSFER RETRY */}

          {pendingTransfer && !saving && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

              <p className="font-bold">
                Previous transfer awaiting confirmation.
              </p>

              <p>
                Verify the previous transfer in transfer
                history. Retrying will use the same
                transfer key to prevent duplicate
                stock additions.
              </p>

              <div className="mt-3 grid gap-3 rounded-xl bg-white/70 p-4 sm:grid-cols-2">

                <div>
                  <p className="text-xs">
                    Destination Vehicle
                  </p>

                  <p className="font-bold">
                    {pendingTransferDetails?.vehicleNumber ||
                      `Vehicle ${pendingTransfer.vehicleId}`}
                  </p>
                </div>

                <div>
                  <p className="text-xs">
                    Original Source Coolroom
                  </p>

                  <p className="font-bold">
                    {pendingTransferDetails?.coolroomName ||
                      "Original source coolroom"}
                  </p>
                </div>

                <div>
                  <p className="text-xs">
                    Product
                  </p>

                  <p className="font-bold">
                    {pendingTransferDetails?.productName ||
                      "Original product"}
                  </p>
                </div>

                <div>
                  <p className="text-xs">
                    Production Batch
                  </p>

                  <p className="font-bold">
                    {pendingTransferDetails?.batchNumber ??
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs">
                    Original Transfer Quantity
                  </p>

                  <p className="font-bold">
                    {pendingTransfer.quantity} units
                  </p>
                </div>

                <div>
                  <p className="text-xs">
                    Coolroom Stock ID
                  </p>

                  <p className="font-bold">
                    {pendingTransfer.coolroomStockId}
                  </p>
                </div>

              </div>

              {!loading &&
                !refreshing &&
                !coolroomError &&
                (
                  sourceCoolroomUnavailable ||
                  sourceBatchUnavailable
                ) && (
                  <div className="mt-3 rounded-lg border border-amber-300 bg-white/70 p-3">

                    <p className="flex items-center gap-2 font-bold">
                      <AlertTriangle size={17} />

                      Original stock source unavailable
                    </p>

                    <p className="mt-2 text-xs leading-6">
                      The original source may have been
                      depleted, relocated or removed after
                      the previous transfer.

                      The transfer may already be recorded.
                      Retrying will preserve the original
                      transfer key and stock record ID.
                    </p>

                  </div>
                )}

              <p className="break-all text-xs">
                Transfer key: {pendingTransfer.transferKey}
              </p>

              {history.some(
                (row) =>
                  String(row.transferKey ?? "") ===
                  String(pendingTransfer.transferKey)
              ) && (
                <p className="font-semibold text-green-700">
                  A matching transfer record is visible
                  in history. Retry using the original
                  key to confirm the recorded transfer.
                </p>
              )}

              <p className="text-xs">
                Avoid reloading or leaving the dashboard
                until the pending transfer is resolved.
              </p>

            </div>
          )}

        </form>

      </section>

      {/* EXISTING STOCK TRANSFER HISTORY */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">
          <ClipboardList size={22} />

          Delivery Vehicle Stock Transfer History
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          Recorded replenishment transactions from
          all registered factory coolrooms to delivery
          vehicles.
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Previous transfer records remain visible even
          when their original source coolroom has been
          removed or made inactive.
        </p>

        {historyError ? (
          <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            Unable to retrieve transfer history.

            {" "}

            {historyError}
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">

            <table className="w-full min-w-[1050px] text-left text-sm">

              <thead className="bg-slate-50 text-slate-500">

                <tr>
                  <th className="p-3">
                    Transfer ID
                  </th>

                  <th className="p-3">
                    Source
                  </th>

                  <th className="p-3">
                    Vehicle
                  </th>

                  <th className="p-3">
                    Product
                  </th>

                  <th className="p-3">
                    Flavour
                  </th>

                  <th className="p-3">
                    Batch
                  </th>

                  <th className="p-3">
                    Quantity
                  </th>

                  <th className="p-3">
                    Transferred By
                  </th>

                  <th className="p-3">
                    Date & Time
                  </th>
                </tr>

              </thead>

              <tbody>

                {history.map((row) => (
                  <tr
                    key={row.transferId}
                    className="border-t border-slate-100"
                  >

                    <td className="p-3 font-bold text-[#3654FF]">
                      #{row.transferId}
                    </td>

                    <td className="p-3">

                      {/* Prefer historical source name */}

                      {row.sourceCoolroomName ||
                        row.coolroomNameAtTransfer ||
                        getCoolroomName(row)}

                      {isRemovedCoolroom(row) && (
                        <p className="mt-1 text-xs text-slate-500">
                          Removed coolroom
                        </p>
                      )}

                    </td>

                    <td className="p-3 font-semibold">
                      {row.vehicleNumber}
                    </td>

                    <td className="p-3">
                      {row.productName ||
                        row.productId}

                      {productSizeOf(row) && (
                        <p className="mt-1 text-xs text-slate-500">
                          {productSizeOf(row)}
                        </p>
                      )}
                    </td>

                    <td className="p-3">
                      {row.flavour || "—"}
                    </td>

                    <td className="p-3 font-semibold text-[#3654FF]">
                      {row.batchNumber}
                    </td>

                    <td className="p-3 font-bold text-green-700">
                      +{quantityOf(
                        row.quantity ??
                        row.transferredQuantity
                      )}
                    </td>

                    <td className="p-3">
                      {row.transferredBy}
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      {formatDateTime(
                        row.transferredAt
                      )}
                    </td>

                  </tr>
                ))}

                {history.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="p-8 text-center text-slate-500"
                    >
                      {loading
                        ? "Loading delivery stock transfers..."
                        : "No delivery stock transfers recorded yet."}
                    </td>
                  </tr>
                )}

              </tbody>

            </table>

          </div>
        )}

      </section>

    </section>
  );
}
