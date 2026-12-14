
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Warehouse,
  Package,
  PackagePlus,
  Boxes,
  Plus,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ClipboardList,
  CalendarDays,
  Layers,
  ArrowRight,
  Snowflake,
} from "lucide-react";

import {
  getCoolrooms,
  createCoolroom,
  getCoolroomInventory,
  getCoolroomProducts,
  getProductionBatches,
  addCoolroomStock,
  getCoolroomStockHistory,
} from "../services/factoryCoolroomApi";

// =====================================================
// CONFIGURATION
// =====================================================

const REFRESH_INTERVAL = 5000;

const MAX_INTEGER = 2147483647;

const inputClass =
  "w-full rounded-xl border border-[#E5EAF5] " +
  "bg-white px-4 py-3 text-sm text-[#17265B] " +
  "outline-none transition focus:border-[#3654FF] " +
  "focus:ring-2 focus:ring-[#3654FF]/15 " +
  "disabled:cursor-not-allowed disabled:bg-slate-50";

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] " +
  "bg-white p-5 shadow-sm";

const buttonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "text-sm font-bold text-white transition " +
  "hover:bg-[#2845E5] disabled:cursor-not-allowed " +
  "disabled:opacity-50";

// =====================================================
// HELPER FUNCTIONS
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

function formatQuantity(value) {
  return validStockQuantity(value)
    ? Number(value).toLocaleString("en-LK")
    : "—";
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

function requireArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(
      `Invalid ${label} response received from server.`
    );
  }

  return value;
}

function normalizeFlavour(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function productLabel(product) {
  if (!product) return "Product";

  return [
    product.productName ||
      product.productId ||
      "Product",

    product.size
      ? `(${product.size})`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function productKey(product) {
  return JSON.stringify([
    String(product.productId ?? ""),
    normalizeFlavour(product.flavour),
  ]);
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
// COOLROOM MANAGEMENT HELPERS
//
// Supports both Factory Coolroom Management and
// Admin Coolroom Management response formats.
// =====================================================

function getRoomId(room) {
  return (
    room?.coolroomId ??
    room?.coolroom_id ??
    room?.id ??
    null
  );
}

function getRoomName(room) {
  return String(
    room?.coolroomName ||
    room?.coolroom_name ||
    room?.name ||
    (
      getRoomId(room) != null
        ? `Coolroom ${getRoomId(room)}`
        : "Unknown Coolroom"
    )
  );
}

// =====================================================
// CHECK REMOVED COOLROOM
// =====================================================

function isRemovedRoom(room) {
  if (!room) return false;

  const statuses = [
    room.status,
    room.coolroomStatus,
    room.coolroom_status,
  ].map((value) =>
    String(value ?? "")
      .trim()
      .toUpperCase()
  );

  return (
    room.removedAt != null ||
    room.removed_at != null ||
    room.deletedAt != null ||
    room.deleted_at != null ||

    room.coolroomRemovedAt != null ||
    room.coolroomDeletedAt != null ||

    isTrueValue(room.removed) ||
    isTrueValue(room.deleted) ||
    isTrueValue(room.coolroomRemoved) ||
    isTrueValue(room.coolroomDeleted) ||

    statuses.includes("REMOVED") ||
    statuses.includes("DELETED")
  );
}

// =====================================================
// CHECK ACTIVE COOLROOM
//
// Existing APIs may return only active coolrooms
// without explicitly returning a status field.
//
// Removed or inactive rooms cannot receive new
// finished product stock.
// =====================================================

function isActiveRoom(room) {
  if (
    !room ||
    !validId(getRoomId(room)) ||
    isRemovedRoom(room)
  ) {
    return false;
  }

  const activeValues = [
    room.active,
    room.isActive,
    room.is_active,
    room.enabled,
    room.coolroomActive,
    room.coolroomIsActive,
    room.coolroom_active,
    room.coolroomEnabled,
  ];

  if (activeValues.some(isFalseValue)) {
    return false;
  }

  const statuses = [
    room.status,
    room.coolroomStatus,
    room.coolroom_status,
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

  return !statuses.some((status) =>
    unavailableStatuses.includes(status)
  );
}

function roomStatusOf(room) {
  if (isRemovedRoom(room)) {
    return "REMOVED";
  }

  return isActiveRoom(room)
    ? "ACTIVE"
    : "INACTIVE";
}

// =====================================================
// NORMALIZE REGISTERED COOLROOMS
//
// Do not hardcode coolroom IDs or names.
//
// Current registered data replaces previous data
// after every successful refresh.
// =====================================================

function normalizeCoolrooms(rows) {
  const unique = new Map();

  for (const room of rows) {
    if (
      !room ||
      !validId(getRoomId(room))
    ) {
      continue;
    }

    const id = Number(getRoomId(room));

    const normalized = {
      ...room,

      coolroomId: id,

      coolroomName:
        getRoomName(room),

      totalQuantity:
        room.totalQuantity ??
        room.currentQuantity ??
        room.stockQuantity ??
        null,
    };

    const previous = unique.get(String(id));

    // Prefer an explicit unavailable status
    // if duplicate room records are returned.

    if (
      previous &&
      !isActiveRoom(previous) &&
      isActiveRoom(normalized)
    ) {
      continue;
    }

    unique.set(
      String(id),
      normalized
    );
  }

  return Array.from(unique.values()).sort(
    (a, b) =>
      a.coolroomName.localeCompare(
        b.coolroomName,
        undefined,
        { numeric: true }
      )
  );
}

// =====================================================
// NORMALIZE COOLROOM INVENTORY
//
// Stock IDs are not treated as coolroom IDs.
//
// Actual stock quantity remains unchanged.
// =====================================================

function normalizeInventory(rows, room) {
  return rows
    .filter(Boolean)
    .map((row) => {
      const suppliedRoomId =
        row.coolroomId ??
        row.coolroom_id ??
        row.coolroom?.coolroomId ??
        row.coolroom?.id;

      if (
        suppliedRoomId != null &&
        String(suppliedRoomId) !==
          String(room.coolroomId)
      ) {
        throw new Error(
          "Inventory contains a mismatched coolroom reference."
        );
      }

      return {
        ...row,

        coolroomId:
          room.coolroomId,

        coolroomName:
          room.coolroomName,

        coolroomStockId:
          row.coolroomStockId ??
          row.coolroom_stock_id ??
          row.coolroomBatchStockId ??
          row.stockId ??
          null,

        manufacturedDate:
          row.manufacturedDate ??
          row.manufacturingDate ??
          null,

        expiryDate:
          row.expiryDate ?? null,
      };
    });
}

// =====================================================
// CURRENT FACTORY DATE
//
// Uses Sri Lanka time rather than UTC.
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
// FORMAT DATABASE DATE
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

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",
  });
}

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
// BATCH EXPIRY VALIDATION
//
// Existing historical batches with missing dates
// retain their warning-based compatibility behaviour.
//
// Known expired batches cannot receive new stock.
// =====================================================

function isExpired(batch) {
  if (!batch) return false;

  return (
    isTrueValue(batch.expired) ||

    String(batch.stockStatus ?? "")
      .trim()
      .toUpperCase() === "EXPIRED" ||

    String(batch.expiryStatus ?? "")
      .trim()
      .toUpperCase() === "EXPIRED" ||

    (
      validBatchDate(batch.expiryDate) &&

      String(batch.expiryDate).slice(0, 10) <
        factoryToday()
    )
  );
}

function isInvalidBatchDate(batch) {
  if (!batch) return false;

  const manufacturedValue =
    batch.manufacturedDate ??
    batch.manufacturingDate;

  const expiryValue =
    batch.expiryDate;

  if (
    (manufacturedValue &&
      !validBatchDate(manufacturedValue)) ||

    (expiryValue &&
      !validBatchDate(expiryValue))
  ) {
    return true;
  }

  const manufactured = manufacturedValue
    ? String(manufacturedValue).slice(0, 10)
    : "";

  const expiry = expiryValue
    ? String(expiryValue).slice(0, 10)
    : "";

  return Boolean(
    (
      manufactured &&
      manufactured > factoryToday()
    ) ||

    (
      manufactured &&
      expiry &&
      expiry <= manufactured
    )
  );
}

function hasIncompleteBatchDates(batch) {
  return (
    !validBatchDate(
      batch?.manufacturedDate ??
      batch?.manufacturingDate
    ) ||

    !validBatchDate(batch?.expiryDate)
  );
}

// =====================================================
// STOCK STATUS
// =====================================================

function getStockStatus(row) {
  if (!validStockQuantity(row.quantity)) {
    return "UNKNOWN QUANTITY";
  }

  if (quantityOf(row.quantity) === 0) {
    return "OUT OF STOCK";
  }

  if (isExpired(row)) {
    return "EXPIRED";
  }

  if (isInvalidBatchDate(row)) {
    return "INVALID DATES";
  }

  if (hasIncompleteBatchDates(row)) {
    return "DATE NOT RECORDED";
  }

  return "AVAILABLE";
}

function stockStatusClass(status) {
  if (
    status === "EXPIRED" ||
    status === "OUT OF STOCK" ||
    status === "INVALID DATES"
  ) {
    return "bg-red-100 text-red-700";
  }

  if (
    status === "DATE NOT RECORDED" ||
    status === "UNKNOWN QUANTITY"
  ) {
    return "bg-amber-100 text-amber-800";
  }

  return "bg-green-100 text-green-700";
}

function isAuthError(error) {
  return (
    Number(error?.status) === 401 ||
    Number(error?.status) === 403
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
  label,
  value,
  description,
  icon: Icon,
  tone = "blue",
}) {
  const tones = {
    blue: "bg-[#EDF1FF] text-[#3654FF]",

    green: "bg-[#E9F8F1] text-[#17A778]",

    navy: "bg-[#E9ECF4] text-[#17265B]",
  };

  return (
    <div className={cardClass}>
      <div className="flex items-start justify-between gap-3">

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </p>

          <p className="mt-3 text-3xl font-extrabold">
            {value}
          </p>
        </div>

        <div
          className={
            "rounded-xl p-3 " +
            (tones[tone] || tones.blue)
          }
        >
          <Icon size={24} />
        </div>

      </div>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
  );
}

// =====================================================
// PREVIEW QUANTITY CARD
// =====================================================

function QuantityCard({
  label,
  value,
  green = false,
}) {
  return (
    <div className="rounded-xl border border-[#E5EAF5] bg-white p-4">

      <p className="text-xs text-slate-500">
        {label}
      </p>

      <p
        className={
          "mt-2 text-xl font-bold " +
          (
            green
              ? "text-green-700"
              : "text-[#17265B]"
          )
        }
      >
        {value}
      </p>

    </div>
  );
}

// =====================================================
// REUSABLE WARNING
// =====================================================

function Warning({
  title,
  children,
  red = false,
  icon: Icon = AlertTriangle,
}) {
  return (
    <div
      role="alert"
      className={
        "flex items-start gap-3 rounded-xl border p-4 text-sm " +
        (
          red
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-amber-200 bg-amber-50 text-amber-800"
        )
      }
    >
      <Icon
        size={21}
        className="shrink-0"
      />

      <div className="min-w-0 space-y-2">
        {title && (
          <p className="font-bold">
            {title}
          </p>
        )}

        {children}
      </div>
    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function FactoryCoolroomManagement() {

  // ===================================================
  // DATABASE STATES
  // ===================================================

  const [coolrooms, setCoolrooms] =
    useState([]);

  const [inventoryByRoom, setInventoryByRoom] =
    useState({});

  const [products, setProducts] =
    useState([]);

  const [batches, setBatches] =
    useState([]);

  const [history, setHistory] =
    useState([]);

  // ===================================================
  // INVENTORY FILTER STATES
  // ===================================================

  const [selectedCoolroom, setSelectedCoolroom] =
    useState("ALL");

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("ALL");

  // ===================================================
  // CREATE COOLROOM FORM
  // ===================================================

  const [coolroomName, setCoolroomName] =
    useState("");

  const [creatingRoom, setCreatingRoom] =
    useState(false);

  // ===================================================
  // ADD STOCK FORM
  // ===================================================

  const [stockCoolroom, setStockCoolroom] =
    useState("");

  const [selectedProduct, setSelectedProduct] =
    useState("");

  const [selectedFlavour, setSelectedFlavour] =
    useState("");

  const [batchMode, setBatchMode] =
    useState("EXISTING");

  const [selectedBatch, setSelectedBatch] =
    useState("");

  const [newBatchNumber, setNewBatchNumber] =
    useState("");

  const [manufacturedDate, setManufacturedDate] =
    useState(factoryToday);

  const [expiryDate, setExpiryDate] =
    useState("");

  const [quantity, setQuantity] =
    useState("1");

  // ===================================================
  // LOADING STATES
  // ===================================================

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [batchLoading, setBatchLoading] =
    useState(false);

  const [addingStock, setAddingStock] =
    useState(false);

  // ===================================================
  // ERROR STATES
  // ===================================================

  const [roomError, setRoomError] =
    useState("");

  const [inventoryError, setInventoryError] =
    useState("");

  const [productError, setProductError] =
    useState("");

  const [batchError, setBatchError] =
    useState("");

  const [historyError, setHistoryError] =
    useState("");

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);

  // ===================================================
  // PENDING STOCK ADDITION
  //
  // Preserve the original UUID and request payload
  // if a stock addition response is uncertain.
  // ===================================================

  const [pendingAddition, setPendingAddition] =
    useState(null);

  const [pendingDetails, setPendingDetails] =
    useState(null);

  // ===================================================
  // REQUEST LOCKS
  // ===================================================

  const loadingRef = useRef(false);

  const savingRef = useRef(false);

  const activeLoadRef = useRef(null);

  const batchRequestRef = useRef(0);

  const mountedRef = useRef(true);

  const pendingAdditionRef = useRef(null);

  const lastSelectedRoomRef = useRef(null);

  // ===================================================
  // COMPONENT LIFECYCLE
  // ===================================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      batchRequestRef.current += 1;
    };
  }, []);

  // ===================================================
  // LOAD EXISTING COOLROOM DATA
  //
  // Retrieves:
  //
  // 1. All registered coolrooms.
  // 2. Current inventory of each relevant coolroom.
  // 3. Active product catalogue.
  // 4. Historical stock additions.
  //
  // Newly created rooms and relocated stock become
  // visible through the existing APIs.
  //
  // Never append refreshed inventory to old stock.
  // ===================================================

  const load = useCallback(async (options = {}) => {
    const force =
      options.force === true;

    if (
      savingRef.current &&
      !force
    ) {
      return;
    }

    if (loadingRef.current) {
      if (
        force &&
        activeLoadRef.current
      ) {
        await activeLoadRef.current;

        if (mountedRef.current) {
          return load({ force: true });
        }
      }

      return;
    }

    loadingRef.current = true;

    setRefreshing(true);

    const runLoad = async () => {

      function clearUnauthorizedData(authMessage) {
        batchRequestRef.current += 1;

        setCoolrooms([]);
        setInventoryByRoom({});
        setProducts([]);
        setBatches([]);
        setHistory([]);

        setRoomError(authMessage);
        setInventoryError(authMessage);
        setProductError(authMessage);
        setHistoryError(authMessage);
        setBatchError(authMessage);

        setBatchLoading(false);
        setLastUpdated(null);
      }

      try {
        const results =
          await Promise.allSettled([
            getCoolrooms(),

            getCoolroomProducts(),

            getCoolroomStockHistory(),
          ]);

        if (!mountedRef.current) {
          return;
        }

        const authFailure = results.find(
          (result) =>
            result.status === "rejected" &&
            isAuthError(result.reason)
        );

        // =============================================
        // AUTHENTICATION FAILURE
        // =============================================

        if (authFailure) {
          clearUnauthorizedData(
            "Factory Manager authentication or authorization required. Please verify your login."
          );

          return;
        }

        let allSuccessful = true;

        let loadedRooms = [];

        let roomsLoaded = false;

        // =============================================
        // COOLROOM LIST
        // =============================================

        try {
          if (results[0].status !== "fulfilled") {
            throw results[0].reason;
          }

          loadedRooms = normalizeCoolrooms(
            requireArray(
              results[0].value,
              "coolroom list"
            )
          );

          roomsLoaded = true;

          setRoomError("");

        } catch (err) {
          allSuccessful = false;

          setCoolrooms([]);

          setInventoryByRoom({});

          setRoomError(
            err?.message ||
            "Unable to load registered coolrooms."
          );

          setInventoryError(
            "Coolroom inventory is unavailable."
          );
        }

        // =============================================
        // PRODUCT CATALOGUE
        // =============================================

        try {
          if (results[1].status !== "fulfilled") {
            throw results[1].reason;
          }

          const loadedProducts =
            requireArray(
              results[1].value,
              "product catalogue"
            ).filter(Boolean);

          setProducts(loadedProducts);

          setProductError("");

        } catch (err) {
          allSuccessful = false;

          setProducts([]);

          setProductError(
            err?.message ||
            "Unable to load the product catalogue."
          );
        }

        // =============================================
        // ADDITION HISTORY
        //
        // Do not filter history by active room status.
        //
        // Removed coolrooms must remain visible
        // in historical stock addition records.
        // =============================================

        try {
          if (results[2].status !== "fulfilled") {
            throw results[2].reason;
          }

          const loadedHistory =
            requireArray(
              results[2].value,
              "stock addition history"
            ).filter(Boolean);

          setHistory(loadedHistory);

          setHistoryError("");

        } catch (err) {
          allSuccessful = false;

          setHistory([]);

          setHistoryError(
            err?.message ||
            "Unable to load stock addition history."
          );
        }

        // =============================================
        // LOAD CURRENT COOLROOM INVENTORY
        //
        // Active rooms are always loaded.
        //
        // Non-active rooms with remaining stock
        // or unknown quantities are also checked.
        //
        // Removed rooms explicitly reporting zero
        // stock do not require another inventory call.
        // =============================================

        if (roomsLoaded) {

          const roomsToLoad = loadedRooms.filter(
            (room) =>
              isActiveRoom(room) ||

              !validStockQuantity(
                room.totalQuantity
              ) ||

              quantityOf(
                room.totalQuantity
              ) > 0
          );

          const inventoryResults =
            await Promise.allSettled(
              roomsToLoad.map((room) =>
                getCoolroomInventory(
                  room.coolroomId
                )
              )
            );

          if (!mountedRef.current) {
            return;
          }

          const inventoryAuthFailure =
            inventoryResults.find(
              (result) =>
                result.status === "rejected" &&
                isAuthError(result.reason)
            );

          if (inventoryAuthFailure) {
            clearUnauthorizedData(
              "Authentication or authorization required to view coolroom stock."
            );

            return;
          }

          const nextInventory = {};

          const inventoryErrors = [];

          inventoryResults.forEach(
            (result, index) => {
              const room =
                roomsToLoad[index];

              const roomId =
                String(room.coolroomId);

              try {
                if (result.status !== "fulfilled") {
                  throw result.reason;
                }

                nextInventory[roomId] =
                  normalizeInventory(
                    requireArray(
                      result.value,
                      `${room.coolroomName} inventory`
                    ),
                    room
                  );

              } catch (err) {
                allSuccessful = false;

                inventoryErrors.push(
                  `${room.coolroomName}: ` +

                  (
                    err?.message ||
                    "Unable to load inventory."
                  )
                );
              }
            }
          );

          // Replace both the room list and the
          // inventory snapshot from the same refresh.

          setCoolrooms(loadedRooms);

          setInventoryByRoom(nextInventory);

          setInventoryError(
            inventoryErrors.join(" | ")
          );
        }

        setLastUpdated(
          allSuccessful
            ? new Date().toISOString()
            : null
        );

      } catch (err) {
        if (mountedRef.current) {
          setRoomError(
            err?.message ||
            "Unable to load coolroom management data."
          );

          setLastUpdated(null);
        }

      } finally {
        loadingRef.current = false;

        activeLoadRef.current = null;

        if (mountedRef.current) {
          setLoading(false);

          setRefreshing(false);
        }
      }
    };

    const promise = runLoad();

    activeLoadRef.current = promise;

    return promise;

  }, []);

  // ===================================================
  // AUTOMATIC STOCK REFRESH
  //
  // Reflects:
  //
  // - Newly registered coolrooms.
  // - Product allocations.
  // - Coolroom-to-coolroom relocations.
  // - Coolroom removals.
  // - Delivery vehicle replenishment.
  //
  // Existing five-second interval preserved.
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
  // LOAD EXISTING PRODUCTION BATCHES
  //
  // Prevent stale responses when product or flavour
  // selections are changed rapidly.
  // ===================================================

  const loadBatches = useCallback(
    async (
      productId,
      flavour,
      options = {}
    ) => {

      const requestId =
        ++batchRequestRef.current;

      if (!options.background) {
        setBatches([]);
      }

      setBatchError("");

      if (!productId || !flavour) {
        setBatches([]);

        setBatchLoading(false);

        return;
      }

      setBatchLoading(true);

      try {
        const result =
          await getProductionBatches(
            productId,
            flavour
          );

        const normalized =
          requireArray(
            result,
            "production batches"
          )
            .filter(Boolean)
            .map((batch) => ({
              ...batch,

              manufacturedDate:
                batch.manufacturedDate ??
                batch.manufacturingDate ??
                null,
            }));

        if (
          mountedRef.current &&
          requestId === batchRequestRef.current
        ) {
          setBatches(normalized);
        }

      } catch (err) {
        if (
          mountedRef.current &&
          requestId === batchRequestRef.current
        ) {
          setBatches([]);

          setBatchError(
            err?.message ||
            "Unable to load production batches."
          );
        }

      } finally {
        if (
          mountedRef.current &&
          requestId === batchRequestRef.current
        ) {
          setBatchLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    loadBatches(
      selectedProduct,
      selectedFlavour
    );

    const interval = setInterval(() => {
      if (
        !savingRef.current &&
        selectedProduct &&
        selectedFlavour
      ) {
        loadBatches(
          selectedProduct,
          selectedFlavour,
          { background: true }
        );
      }
    }, REFRESH_INTERVAL);

    return () => {
      clearInterval(interval);

      batchRequestRef.current += 1;
    };

  }, [
    selectedProduct,
    selectedFlavour,
    loadBatches,
  ]);

  // ===================================================
  // ALL COOLROOM INVENTORY
  // ===================================================

  const allInventory = useMemo(() => {
    return Object.values(
      inventoryByRoom
    ).flat();

  }, [inventoryByRoom]);

  // ===================================================
  // CURRENT REGISTERED COOLROOM SUMMARIES
  //
  // Prefer actual batch inventory quantities when
  // the current room inventory has been loaded.
  //
  // No manufactured quantities are added to
  // current physical coolroom inventory.
  // ===================================================

  const roomSummaries = useMemo(() => {
    return coolrooms.map((room) => {

      const id =
        String(room.coolroomId);

      const inventoryLoaded =
        Object.prototype.hasOwnProperty.call(
          inventoryByRoom,
          id
        );

      const rows =
        inventoryByRoom[id] || [];

      const quantitiesKnown =
        inventoryLoaded &&
        rows.every((row) =>
          validStockQuantity(row.quantity)
        );

      const positiveRows = rows.filter(
        (row) =>
          quantityOf(row.quantity) > 0
      );

      const totalQuantity =
        quantitiesKnown

          ? rows.reduce(
              (sum, row) =>
                sum + quantityOf(row.quantity),
              0
            )

          : (
              !inventoryLoaded &&
              validStockQuantity(room.totalQuantity)

                ? Number(room.totalQuantity)

                : null
            );

      const productCount =
        quantitiesKnown

          ? new Set(
              positiveRows.map(productKey)
            ).size

          : room.productCount ?? null;

      const batchCount =
        inventoryLoaded
          ? rows.length
          : room.batchCount ?? null;

      const availableBatchCount =
        quantitiesKnown
          ? positiveRows.length
          : room.availableBatchCount ?? null;

      return {
        ...room,

        inventoryLoaded,

        quantitiesKnown,

        totalQuantity,

        productCount,

        batchCount,

        availableBatchCount,

        registeredActive:
          isActiveRoom(room),

        registeredRemoved:
          isRemovedRoom(room),
      };
    });

  }, [
    coolrooms,
    inventoryByRoom,
  ]);

  // ===================================================
  // ACTIVE COOLROOM OPTIONS
  //
  // Only active registered rooms are selectable
  // for new finished product stock additions.
  //
  // Empty active rooms remain available.
  // ===================================================

  const activeCoolrooms = useMemo(() => {
    return roomSummaries.filter(
      (room) => room.registeredActive
    );

  }, [roomSummaries]);

  // ===================================================
  // COOLROOMS DISPLAYED IN INVENTORY
  //
  // Active rooms remain visible even when empty.
  //
  // Inactive/removed rooms remain visible if they
  // still contain stock or their stock is unknown.
  //
  // Successfully removed empty rooms are excluded.
  // ===================================================

  const displayedCoolrooms = useMemo(() => {
    return roomSummaries.filter(
      (room) =>
        room.registeredActive ||

        room.totalQuantity === null ||

        quantityOf(room.totalQuantity) > 0
    );

  }, [roomSummaries]);

  // ===================================================
  // RESET INVALID INVENTORY FILTER
  //
  // If the selected room has been removed and
  // no longer appears, return to All Coolrooms.
  // ===================================================

  useEffect(() => {
    if (
      loading ||
      refreshing ||
      roomError ||
      selectedCoolroom === "ALL"
    ) {
      return;
    }

    const exists =
      displayedCoolrooms.some(
        (room) =>
          String(room.coolroomId) ===
          selectedCoolroom
      );

    if (!exists) {
      setSelectedCoolroom("ALL");
    }

  }, [
    loading,
    refreshing,
    roomError,
    selectedCoolroom,
    displayedCoolrooms,
  ]);

  // ===================================================
  // FACTORY STOCK SUMMARY
  //
  // Physical inventory includes expired stock
  // until it is properly removed or disposed of.
  // ===================================================

  const currentFactoryDate =
    factoryToday();

  const summary = useMemo(() => {
    const unknownTotal =
      displayedCoolrooms.some(
        (room) =>
          !validStockQuantity(
            room.totalQuantity
          )
      );

    const unknownBatchCount =
      displayedCoolrooms.some(
        (room) =>
          !validStockQuantity(
            room.batchCount
          )
      );

    return {
      coolroomCount:
        activeCoolrooms.length,

      totalQuantity:
        unknownTotal

          ? null

          : displayedCoolrooms.reduce(
              (sum, room) =>
                sum + quantityOf(room.totalQuantity),
              0
            ),

      batchCount:
        unknownBatchCount

          ? null

          : displayedCoolrooms.reduce(
              (sum, room) =>
                sum + quantityOf(room.batchCount),
              0
            ),

      productCount:
        new Set(
          allInventory
            .filter(
              (row) =>
                quantityOf(row.quantity) > 0
            )
            .map(productKey)
        ).size,

      expiredQuantity:
        allInventory
          .filter(isExpired)
          .reduce(
            (sum, row) =>
              sum + quantityOf(row.quantity),
            0
          ),

      unknownDateQuantity:
        allInventory
          .filter(
            (row) =>
              !isExpired(row) &&
              hasIncompleteBatchDates(row)
          )
          .reduce(
            (sum, row) =>
              sum + quantityOf(row.quantity),
            0
          ),

      unavailableRoomQuantity:
        displayedCoolrooms
          .filter(
            (room) =>
              !room.registeredActive
          )
          .reduce(
            (sum, room) =>
              sum + quantityOf(room.totalQuantity),
            0
          ),
    };

  }, [
    activeCoolrooms,
    displayedCoolrooms,
    allInventory,
    currentFactoryDate,
  ]);

  // ===================================================
  // FILTER COOLROOM INVENTORY
  // ===================================================

  const visibleRooms = useMemo(() => {
    return displayedCoolrooms.filter(
      (room) =>
        selectedCoolroom === "ALL" ||

        String(room.coolroomId) ===
          selectedCoolroom
    );

  }, [
    displayedCoolrooms,
    selectedCoolroom,
  ]);

  const filteredInventory = useMemo(() => {
    const searchText =
      search.trim().toLowerCase();

    return allInventory.filter((row) => {

      if (
        selectedCoolroom !== "ALL" &&

        String(row.coolroomId) !==
          selectedCoolroom
      ) {
        return false;
      }

      const searchable = [
        row.coolroomName,
        row.productId,
        row.productName,
        row.size,
        row.flavour,
        row.batchNumber,
        row.batchId,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!searchable.includes(searchText)) {
        return false;
      }

      if (
        statusFilter !== "ALL" &&

        getStockStatus(row) !== statusFilter
      ) {
        return false;
      }

      return true;
    });

  }, [
    allInventory,
    selectedCoolroom,
    search,
    statusFilter,
    currentFactoryDate,
  ]);

  // ===================================================
  // SELECTED ACTIVE STOCK DESTINATION
  // ===================================================

  const selectedRoomData =
    activeCoolrooms.find(
      (room) =>
        String(room.coolroomId) ===
          stockCoolroom
    );

  const unavailableDestination =
    Boolean(stockCoolroom) &&
    !selectedRoomData;

  useEffect(() => {
    if (selectedRoomData) {
      lastSelectedRoomRef.current = {
        id: String(
          selectedRoomData.coolroomId
        ),

        name:
          selectedRoomData.coolroomName,
      };
    }
  }, [selectedRoomData]);

  function unavailableRoomName() {
    if (pendingDetails?.coolroomName) {
      return pendingDetails.coolroomName;
    }

    const registeredRoom =
      roomSummaries.find(
        (room) =>
          String(room.coolroomId) ===
          stockCoolroom
      );

    if (registeredRoom) {
      return registeredRoom.coolroomName;
    }

    const previous =
      lastSelectedRoomRef.current;

    if (
      previous &&
      previous.id === stockCoolroom
    ) {
      return previous.name;
    }

    return `Coolroom ${stockCoolroom}`;
  }

  // ===================================================
  // SELECTED PRODUCT AND ALLOWED FLAVOURS
  // ===================================================

  const selectedProductData = products.find(
    (product) =>
      String(product.productId) ===
        selectedProduct
  );

  const availableFlavours =
    Array.isArray(
      selectedProductData?.flavours
    )
      ? selectedProductData.flavours
      : [];

  // ===================================================
  // AVAILABLE EXISTING PRODUCTION BATCHES
  // ===================================================

  const availableBatches = useMemo(() => {
    return batches.filter(
      (batch) =>
        validId(batch.batchId) &&

        String(batch.productId) ===
          selectedProduct &&

        normalizeFlavour(batch.flavour) ===
          normalizeFlavour(selectedFlavour) &&

        !isExpired(batch) &&

        !isInvalidBatchDate(batch)
    );

  }, [
    batches,
    selectedProduct,
    selectedFlavour,
    currentFactoryDate,
  ]);

  const selectedBatchData =
    availableBatches.find(
      (batch) =>
        String(batch.batchId) ===
          selectedBatch
    );

  // ===================================================
  // CHECK NEW BATCH DUPLICATION
  //
  // Product ID + flavour + batch number.
  // ===================================================

  const duplicateNewBatch = useMemo(() => {
    if (
      batchMode !== "NEW" ||
      !newBatchNumber.trim()
    ) {
      return null;
    }

    return batches.find(
      (batch) =>
        String(batch.productId) ===
          selectedProduct &&

        normalizeFlavour(batch.flavour) ===
          normalizeFlavour(selectedFlavour) &&

        String(batch.batchNumber) ===
          newBatchNumber.trim()
    ) || null;

  }, [
    batches,
    batchMode,
    newBatchNumber,
    selectedProduct,
    selectedFlavour,
  ]);

  // ===================================================
  // EXISTING COOLROOM BATCH QUANTITY
  // ===================================================

  const destinationInventoryLoaded =
    Boolean(selectedRoomData) &&

    Object.prototype.hasOwnProperty.call(
      inventoryByRoom,
      stockCoolroom
    );

  const matchingStockRows = useMemo(() => {
    if (
      !stockCoolroom ||
      !selectedBatchData ||
      batchMode !== "EXISTING"
    ) {
      return [];
    }

    const rows =
      inventoryByRoom[stockCoolroom] || [];

    return rows.filter(
      (row) =>
        String(row.batchId) ===
          String(selectedBatchData.batchId)
    );

  }, [
    inventoryByRoom,
    stockCoolroom,
    selectedBatchData,
    batchMode,
  ]);

  const existingStockRow =
    matchingStockRows[0] || null;

  const destinationStockMismatch =
    matchingStockRows.length > 1 ||

    (
      Boolean(existingStockRow) &&
      !validStockQuantity(
        existingStockRow.quantity
      )
    );

  const existingQuantity =
    quantityOf(existingStockRow?.quantity);

  const additionQuantity =
    Number(quantity);

  // ===================================================
  // VALIDATE STOCK ADDITION
  // ===================================================

  const validQuantity =
    /^\d+$/.test(quantity.trim()) &&

    Number.isSafeInteger(additionQuantity) &&

    additionQuantity > 0 &&

    additionQuantity <= MAX_INTEGER &&

    existingQuantity + additionQuantity <=
      MAX_INTEGER;

  const validNewBatch =
    Boolean(newBatchNumber.trim()) &&

    newBatchNumber.trim().length <= 100 &&

    validBatchDate(manufacturedDate) &&

    validBatchDate(expiryDate) &&

    manufacturedDate <= currentFactoryDate &&

    expiryDate > manufacturedDate &&

    expiryDate >= currentFactoryDate &&

    !duplicateNewBatch;

  const validBatch =
    batchMode === "EXISTING"

      ? Boolean(selectedBatchData)

      : validNewBatch;

  const validStockForm =
    validId(stockCoolroom) &&

    Boolean(selectedRoomData) &&

    isActiveRoom(selectedRoomData) &&

    Boolean(selectedProductData) &&

    availableFlavours.includes(
      selectedFlavour
    ) &&

    validBatch &&

    validQuantity &&

    destinationInventoryLoaded &&

    !destinationStockMismatch &&

    !roomError &&

    !productError &&

    !batchError &&

    !batchLoading;

  const stockFormLocked =
    addingStock ||

    creatingRoom ||

    Boolean(pendingAddition);

  // ===================================================
  // REGISTER A NEW COOLROOM
  //
  // Existing functionality preserved.
  //
  // New rooms start with zero stock.
  // ===================================================

  async function handleCreateCoolroom(event) {
    event.preventDefault();

    if (
      savingRef.current ||
      pendingAdditionRef.current
    ) {
      return;
    }

    setError("");

    setMessage("");

    if (
      loading ||
      refreshing ||
      loadingRef.current ||
      roomError
    ) {
      setError(
        "Refresh the current registered coolrooms before creating a new coolroom."
      );

      return;
    }

    const name =
      coolroomName.trim();

    if (
      !name ||
      name.length > 100
    ) {
      setError(
        "Enter a valid coolroom name."
      );

      return;
    }

    // Preserve unique-name validation.
    //
    // Do not silently reuse names of removed rooms.
    // Backend uniqueness rules remain authoritative.

    if (
      coolrooms.some(
        (room) =>
          getRoomName(room)
            .trim()
            .toLowerCase() ===
          name.toLowerCase()
      )
    ) {
      setError(
        "A coolroom with this name already exists."
      );

      return;
    }

    if (
      !window.confirm(
        `Register ${name} as a new factory coolroom?\n\n` +

        "The coolroom will initially contain zero stock."
      )
    ) {
      return;
    }

    savingRef.current = true;

    setCreatingRoom(true);

    try {
      const result =
        await createCoolroom({
          coolroomName: name,
        });

      const newRoomId =
        getRoomId(result);

      if (
        result?.success === false ||
        !validId(newRoomId)
      ) {
        throw new Error(
          "The server did not return a valid registered coolroom reference. Refresh and verify the coolroom list."
        );
      }

      setCoolroomName("");

      setSelectedCoolroom(
        String(newRoomId)
      );

      setStockCoolroom(
        String(newRoomId)
      );

      setMessage(
        `${getRoomName({
          ...result,
          coolroomName:
            result.coolroomName ||
            result.name ||
            name,
        })} registered successfully. ` +

        "You can now add finished product stock."
      );

      await load({ force: true });

    } catch (err) {
      setError(
        err?.message ||
        "Unable to register the coolroom."
      );

      // Room creation may have completed before
      // a connection failure occurred.

      await load({ force: true });

    } finally {
      savingRef.current = false;

      setCreatingRoom(false);
    }
  }

  // ===================================================
  // RESET BATCH FORM FIELDS
  // ===================================================

  function resetBatchFields() {
    setSelectedBatch("");

    setNewBatchNumber("");

    setManufacturedDate(
      factoryToday()
    );

    setExpiryDate("");

    setQuantity("1");

    setError("");

    setMessage("");
  }

  // ===================================================
  // VERIFY PENDING OPERATION USING ADDITION HISTORY
  //
  // Match UUID and original request identity.
  //
  // Historical records are independent of
  // the current registered coolroom list.
  // ===================================================

  const confirmedPendingAddition = useMemo(() => {
    if (
      !pendingAddition ||
      historyError
    ) {
      return null;
    }

    const payload =
      pendingAddition.payload;

    return history.find(
      (row) =>
        String(row.operationKey ?? "")
          .toLowerCase() ===

        String(payload.operationKey)
          .toLowerCase() &&

        String(row.coolroomId) ===
          String(pendingAddition.coolroomId) &&

        String(row.productId) ===
          String(payload.productId) &&

        normalizeFlavour(row.flavour) ===
          normalizeFlavour(payload.flavour) &&

        String(row.batchNumber) ===
          String(payload.batchNumber) &&

        (
          payload.batchId === null ||

          String(row.batchId) ===
            String(payload.batchId)
        ) &&

        quantityOf(
          row.addedQuantity ??
          row.quantity
        ) === payload.quantity
    ) || null;

  }, [
    history,
    pendingAddition,
    historyError,
  ]);

  // ===================================================
  // ADD FINISHED PRODUCT STOCK
  //
  // Existing backend payload is preserved.
  //
  // New additions require an active destination.
  //
  // Pending retries preserve the original room,
  // batch, quantity and operation UUID.
  //
  // No local inventory modifications.
  // ===================================================

  async function handleAddStock(event) {
    event.preventDefault();

    if (savingRef.current) {
      return;
    }

    setError("");

    setMessage("");

    const originalPending =
      pendingAdditionRef.current;

    const isRetry =
      Boolean(originalPending);

    // Prevent resubmission after history verification.

    if (
      isRetry &&
      confirmedPendingAddition
    ) {
      setError(
        "The previous stock addition is already recorded. Acknowledge the completed addition."
      );

      return;
    }

    // =============================================
    // VALIDATE CURRENT DESTINATION
    // =============================================

    if (
      !isRetry &&
      unavailableDestination
    ) {
      setError(
        "The selected destination coolroom is no longer active. " +

        "It may have been removed or disabled. " +

        "Verify the physical product location and select another active coolroom."
      );

      return;
    }

    if (
      !isRetry &&
      destinationStockMismatch
    ) {
      setError(
        "The selected batch contains inconsistent coolroom inventory records. Verify the stock before adding more products."
      );

      return;
    }

    if (
      !isRetry &&

      (
        loading ||
        refreshing ||
        loadingRef.current ||
        !validStockForm
      )
    ) {
      setError(
        "Complete the active coolroom, product, flavour, " +

        "production batch and quantity fields using current inventory information."
      );

      return;
    }

    // =============================================
    // CURRENT PRODUCTION BATCH
    // =============================================

    const currentBatchNumber =
      batchMode === "EXISTING"

        ? selectedBatchData?.batchNumber

        : newBatchNumber.trim();

    // =============================================
    // PHYSICAL STOCK CONFIRMATION
    // =============================================

    const confirmation = isRetry

      ? (
          "Retry the previous stock addition?\n\n" +

          `Coolroom: ${
            pendingDetails?.coolroomName ||
            originalPending.coolroomId
          }\n` +

          `Product: ${
            originalPending.payload.productId
          }\n` +

          `Flavour: ${
            originalPending.payload.flavour
          }\n` +

          `Batch: ${
            originalPending.payload.batchNumber
          }\n` +

          `Quantity: ${
            originalPending.payload.quantity
          }\n\n` +

          "The original operation key and destination will be reused."
        )

      : (
          `Add ${additionQuantity} finished products?\n\n` +

          `Coolroom: ${
            selectedRoomData?.coolroomName
          }\n` +

          `Product: ${
            productLabel(selectedProductData)
          }\n` +

          `Flavour: ${selectedFlavour}\n` +

          `Batch: ${currentBatchNumber}\n\n` +

          (
            batchMode === "EXISTING" &&
            hasIncompleteBatchDates(selectedBatchData)

              ? (
                  "WARNING: Historical batch dates are incomplete. " +

                  "Verify the actual production dates and shelf life before adding stock.\n\n"
                )

              : ""
          ) +

          `Existing quantity: ${existingQuantity}\n` +

          `Additional quantity: ${additionQuantity}\n` +

          `Expected quantity: ${
            existingQuantity + additionQuantity
          }\n\n` +

          "Confirm that these products are physically present " +

          "in the selected active coolroom.\n\n" +

          "Do not use stock addition to record products that are already " +

          "allocated to another coolroom. Use the authorized relocation operation instead."
        );

    if (!window.confirm(confirmation)) {
      return;
    }

    let operation;

    try {
      if (
        !isRetry &&
        typeof globalThis.crypto
          ?.randomUUID !== "function"
      ) {
        throw new Error(
          "Secure operation generation is unavailable. Use localhost or HTTPS."
        );
      }

      operation = originalPending || {
        coolroomId:
          Number(stockCoolroom),

        payload: {
          operationKey:
            globalThis.crypto.randomUUID(),

          productId:
            selectedProduct,

          flavour:
            selectedFlavour,

          batchId:
            batchMode === "EXISTING"

              ? Number(
                  selectedBatchData.batchId
                )

              : null,

          batchNumber:
            String(currentBatchNumber),

          manufacturedDate:
            batchMode === "NEW"
              ? manufacturedDate
              : null,

          expiryDate:
            batchMode === "NEW"
              ? expiryDate
              : null,

          quantity:
            additionQuantity,
        },
      };

      if (
        !validId(operation.coolroomId) ||

        !Number.isSafeInteger(
          operation.payload.quantity
        ) ||

        operation.payload.quantity <= 0 ||

        operation.payload.quantity > MAX_INTEGER ||

        !operation.payload.operationKey
      ) {
        throw new Error(
          "Invalid stock addition request."
        );
      }

    } catch (err) {
      setError(
        err?.message ||
        "Unable to prepare a unique stock addition request."
      );

      return;
    }

    // Preserve original display details even
    // if a selected coolroom disappears.

    const operationDetails = isRetry

      ? pendingDetails

      : {
          coolroomName:
            selectedRoomData.coolroomName,

          productName:
            productLabel(selectedProductData),

          flavour:
            selectedFlavour,

          batchNumber:
            currentBatchNumber,
        };

    savingRef.current = true;

    setAddingStock(true);

    pendingAdditionRef.current =
      operation;

    setPendingAddition(operation);

    setPendingDetails(
      operationDetails
    );

    try {
      const result =
        await addCoolroomStock(
          operation.coolroomId,
          operation.payload
        );

      if (result?.success !== true) {
        throw new Error(
          "Stock addition was not confirmed."
        );
      }

      pendingAdditionRef.current = null;

      setPendingAddition(null);

      setPendingDetails(null);

      resetBatchFields();

      setMessage(
        result.alreadyAdded

          ? (
              "The previous stock addition was already recorded. " +

              "No duplicate stock was added."
            )

          : (
              `${
                result.addedQuantity ??
                operation.payload.quantity
              } units of ` +

              `${
                result.productName ??
                operationDetails?.productName ??
                operation.payload.productId
              } ` +

              `(${
                result.flavour ??
                operation.payload.flavour
              }), ` +

              `Batch ${
                result.batchNumber ??
                operation.payload.batchNumber
              }, ` +

              `added successfully to ` +

              `${
                result.coolroomName ||
                operationDetails?.coolroomName ||
                "the selected coolroom"
              }.`
            )
      );

      // Refresh actual committed stock.

      await load({ force: true });

      await loadBatches(
        operation.payload.productId,
        operation.payload.flavour
      );

    } catch (err) {
      const status =
        Number(err?.status);

      // Preserve existing rejected-request handling.
      //
      // Initial validation errors are assumed
      // to have made no committed database changes.
      //
      // An uncertain retry retains its original UUID.

      if (
        !isRetry &&

        (
          status === 400 ||
          status === 404 ||
          status === 409
        )
      ) {
        pendingAdditionRef.current = null;

        setPendingAddition(null);

        setPendingDetails(null);

        setError(
          (
            err?.message ||
            "Stock addition was rejected."
          ) +

          " Refresh and verify the selected destination and production batch."
        );

        await load({ force: true });

        await loadBatches(
          operation.payload.productId,
          operation.payload.flavour
        );

      } else {
        setError(
          (
            err?.message ||
            "Stock addition could not be confirmed."
          ) +

          " The original operation key has been retained. " +

          "Verify stock addition history before retrying."
        );
      }

    } finally {
      savingRef.current = false;

      setAddingStock(false);
    }
  }

  // ===================================================
  // ACKNOWLEDGE COMPLETED PENDING ADDITION
  // ===================================================

  async function acknowledgePendingAddition() {
    if (
      !confirmedPendingAddition ||
      savingRef.current
    ) {
      return;
    }

    savingRef.current = true;

    setAddingStock(true);

    const operation =
      pendingAdditionRef.current;

    try {
      pendingAdditionRef.current = null;

      setPendingAddition(null);

      setPendingDetails(null);

      resetBatchFields();

      setMessage(
        "The previous stock addition was confirmed " +

        "in the addition history. No additional " +

        "stock has been inserted."
      );

      await load({ force: true });

      if (operation) {
        await loadBatches(
          operation.payload.productId,
          operation.payload.flavour
        );
      }

    } finally {
      savingRef.current = false;

      setAddingStock(false);
    }
  }

  // ===================================================
  // COMBINE LOADING ERRORS
  // ===================================================

  const loadingErrors = [
    roomError,
    inventoryError,
    productError,
    historyError,
  ].filter(Boolean);

  const uniqueLoadingErrors = [
    ...new Set(loadingErrors),
  ];

  const unavailableSummary =
    loading || Boolean(roomError);

  const incompleteInventory =
    Boolean(inventoryError) ||

    displayedCoolrooms.some(
      (room) =>
        !room.inventoryLoaded ||
        !room.quantitiesKnown
    );

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <section className="space-y-6 text-[#17265B]">

      {/* =================================================
          PAGE HEADER
          ================================================= */}

      <div className="overflow-hidden rounded-[24px] bg-[#17265B] px-6 py-7 text-white sm:px-8">

        <div className="flex flex-wrap items-center justify-between gap-5">

          <div>

            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-blue-100">

              <Snowflake size={15} />

              Seventeen Ice Cream Factory

            </div>

            <h2 className="flex items-center gap-3 text-2xl font-extrabold sm:text-3xl">

              <Warehouse size={30} />

              Coolroom Management

            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/80">

              Monitor finished products, production batches
              and available factory inventory. Register new
              coolrooms and add finished product stock.

            </p>

            <p className="mt-2 max-w-2xl text-xs leading-5 text-blue-100/70">

              Coolroom registrations, stock relocations
              and removals are synchronized with the
              shared factory inventory.

            </p>

          </div>

          <button
            type="button"
            onClick={() => load()}
            disabled={
              refreshing ||
              creatingRoom ||
              addingStock
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
          >

            <RefreshCw
              size={18}
              className={
                refreshing
                  ? "animate-spin"
                  : ""
              }
            />

            Refresh Stock

          </button>

        </div>

      </div>

      {lastUpdated && (
        <p className="text-xs text-slate-500">

          Last updated: {formatDateTime(lastUpdated)}

          {" — Auto-refresh every 5 seconds"}

        </p>
      )}

      {/* =================================================
          LOADING ERRORS
          ================================================= */}

      {uniqueLoadingErrors.length > 0 && (

        <Warning
          title="Some coolroom information could not be loaded."
          red
        >

          {uniqueLoadingErrors.map(
            (item, index) => (
              <p key={`${index}-${item}`}>
                {item}
              </p>
            )
          )}

        </Warning>

      )}

      {error && (
        <Warning red>
          <p>{error}</p>
        </Warning>
      )}

      {message && (

        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >

          <CheckCircle2
            size={20}
            className="shrink-0"
          />

          {message}

        </div>

      )}

      {loading && (

        <div className="flex items-center gap-2 text-sm text-slate-500">

          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading existing factory coolrooms...

        </div>

      )}

      {/* =================================================
          SUMMARY CARDS
          ================================================= */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <SummaryCard
          icon={Warehouse}
          label="Registered Coolrooms"
          value={
            unavailableSummary
              ? "—"
              : summary.coolroomCount
          }
          description="Active registered factory coolrooms"
          tone="blue"
        />

        <SummaryCard
          icon={Boxes}
          label="Total Stored Units"
          value={
            unavailableSummary
              ? "—"
              : formatQuantity(
                  summary.totalQuantity
                )
          }
          description="Physical stock stored across all displayed coolrooms"
          tone="green"
        />

        <SummaryCard
          icon={Layers}
          label="Batch Allocations"
          value={
            unavailableSummary
              ? "—"
              : formatQuantity(
                  summary.batchCount
                )
          }
          description="Production batch allocations across coolrooms"
          tone="navy"
        />

        <SummaryCard
          icon={Package}
          label="Product Variants"
          value={
            unavailableSummary ||
            incompleteInventory

              ? "—"

              : summary.productCount
          }
          description="Distinct stocked products and flavours"
          tone="blue"
        />

      </div>

      {/* =================================================
          STOCK IN UNAVAILABLE COOLROOMS
          ================================================= */}

      {!loading &&
        summary.unavailableRoomQuantity > 0 && (

          <Warning title="Stock in unavailable coolrooms">

            <p>
              {formatQuantity(
                summary.unavailableRoomQuantity
              )}{" "}
              stored units remain recorded in inactive
              or removed coolrooms.
            </p>

            <p>
              These quantities remain visible for
              inventory verification. New stock additions
              to these coolrooms are disabled.
            </p>

            <p className="text-xs">
              Verify the remaining stock through the
              authorized coolroom relocation and
              removal functionality.
            </p>

          </Warning>

      )}

      {/* =================================================
          EXPIRED STOCK WARNING
          ================================================= */}

      {!loading &&
        summary.expiredQuantity > 0 && (

          <Warning
            title="Expired production stock detected"
            red
          >

            <p>

              {formatQuantity(
                summary.expiredQuantity
              )}{" "}

              stored units belong to expired production
              batches in the loaded inventory.

              Known expired batches cannot be transferred
              to delivery vehicles.

            </p>

          </Warning>

      )}

      {!loading &&
        summary.unknownDateQuantity > 0 && (

          <Warning
            title="Historical production batches"
            icon={CalendarDays}
          >

            <p>

              {formatQuantity(
                summary.unknownDateQuantity
              )}{" "}

              stored units belong to batches with
              missing or invalid manufacturing or
              expiry dates.

              Verify their shelf life before distribution.

            </p>

          </Warning>

      )}

      {/* =================================================
          EXISTING COOLROOM CARDS
          ================================================= */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">

          <Warehouse
            size={23}
            className="text-[#3654FF]"
          />

          Factory Coolrooms

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Select a coolroom to view its products,
          production batches and remaining quantities.

        </p>

        <p className="mt-1 text-xs text-slate-500">

          Active empty coolrooms remain visible.
          Removed empty coolrooms are excluded.

        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">

          {displayedCoolrooms.map((room) => {

            const roomId =
              String(room.coolroomId);

            const active =
              selectedCoolroom === roomId;

            const status =
              roomStatusOf(room);

            return (

              <div
                key={roomId}
                className={
                  "rounded-2xl border p-5 transition " +

                  (
                    active

                      ? "border-[#3654FF] bg-[#F5F7FF] ring-1 ring-[#3654FF]"

                      : "border-[#E5EAF5] bg-white"
                  )
                }
              >

                <div className="flex flex-wrap items-center justify-between gap-3">

                  <div className="flex items-center gap-3">

                    <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

                      <Snowflake size={24} />

                    </div>

                    <div>

                      <p className="text-xs text-slate-500">

                        Factory Coolroom

                      </p>

                      <h4 className="mt-1 text-lg font-extrabold">

                        {room.coolroomName}

                      </h4>

                    </div>

                  </div>

                  <span
                    className={
                      "rounded-full px-3 py-1.5 text-[10px] font-bold " +

                      (
                        status === "ACTIVE"

                          ? "bg-green-100 text-green-700"

                          : status === "REMOVED"

                            ? "bg-red-100 text-red-700"

                            : "bg-amber-100 text-amber-800"
                      )
                    }
                  >
                    {status}
                  </span>

                </div>

                {/* NON-ACTIVE ROOM WARNING */}

                {!room.registeredActive && (

                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">

                    {room.registeredRemoved

                      ? "This coolroom is marked as removed, but remaining stock or unresolved inventory information requires verification."

                      : "This coolroom is inactive. Existing inventory is visible, but new stock additions are disabled."}

                  </div>

                )}

                <div className="mt-5 grid grid-cols-2 gap-3">

                  <QuantityCard
                    label="Stored Units"
                    value={
                      formatQuantity(
                        room.totalQuantity
                      )
                    }
                  />

                  <QuantityCard
                    label="Product Variants"
                    value={
                      formatQuantity(
                        room.productCount
                      )
                    }
                  />

                  <QuantityCard
                    label="Batch Allocations"
                    value={
                      formatQuantity(
                        room.batchCount
                      )
                    }
                  />

                  <QuantityCard
                    label="Nonempty Batches"
                    value={
                      formatQuantity(
                        room.availableBatchCount
                      )
                    }
                    green
                  />

                </div>

                {validStockQuantity(
                  room.totalQuantity
                ) &&

                  quantityOf(
                    room.totalQuantity
                  ) === 0 && (

                    <p className="mt-3 text-xs font-semibold text-amber-700">

                      This coolroom currently contains no stock.

                    </p>

                )}

                {!room.inventoryLoaded && (

                  <p className="mt-3 text-xs font-semibold text-amber-700">

                    Detailed inventory is currently unavailable.

                  </p>

                )}

                <button
                  type="button"
                  onClick={() =>
                    setSelectedCoolroom(roomId)
                  }
                  className={
                    buttonClass + " mt-4 w-full"
                  }
                >

                  View Inventory

                  <ArrowRight size={17} />

                </button>

                <button
                  type="button"
                  disabled={
                    stockFormLocked ||
                    !room.registeredActive ||
                    Boolean(roomError) ||
                    !room.inventoryLoaded
                  }
                  onClick={() => {
                    if (
                      !room.registeredActive ||
                      stockFormLocked
                    ) {
                      return;
                    }

                    setStockCoolroom(roomId);

                    setError("");

                    setMessage("");

                    document
                      .getElementById(
                        "factory-coolroom-add-stock"
                      )
                      ?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                  }}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE5FF] bg-[#EDF1FF] px-4 py-3 text-sm font-bold text-[#3654FF] disabled:cursor-not-allowed disabled:opacity-50"
                >

                  <PackagePlus size={17} />

                  {room.registeredActive
                    ? "Add Stock"
                    : "Stock Addition Disabled"}

                </button>

              </div>

            );
          })}

        </div>

        {!loading &&
          !roomError &&
          displayedCoolrooms.length === 0 && (

            <p className="py-8 text-center text-sm text-slate-500">

              No active coolrooms or remaining
              coolroom stock records are available.

            </p>

        )}

      </section>

      {/* =================================================
          COOLROOM INVENTORY TABLE
          ================================================= */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">

          <Package
            size={23}
            className="text-[#3654FF]"
          />

          Existing Coolroom Inventory

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Actual finished product quantities and production
          batches currently recorded in PostgreSQL.

        </p>

        {/* INVENTORY FILTERS */}

        <div className="mt-5 grid gap-3 md:grid-cols-3">

          <select
            value={selectedCoolroom}
            aria-label="Filter inventory by coolroom"
            onChange={(event) =>
              setSelectedCoolroom(
                event.target.value
              )
            }
            className={inputClass}
          >

            <option value="ALL">

              All Coolrooms

            </option>

            {displayedCoolrooms.map((room) => (

              <option
                key={room.coolroomId}
                value={room.coolroomId}
              >

                {room.coolroomName}

                {!room.registeredActive

                  ? ` (${roomStatusOf(room)})`

                  : ""}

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
              aria-label="Search coolroom inventory"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search product, flavour or batch"
              className={inputClass + " pl-10"}
            />

          </div>

          <select
            value={statusFilter}
            aria-label="Filter inventory by stock status"
            onChange={(event) =>
              setStatusFilter(
                event.target.value
              )
            }
            className={inputClass}
          >

            <option value="ALL">
              All Stock Statuses
            </option>

            <option value="AVAILABLE">
              Available
            </option>

            <option value="OUT OF STOCK">
              Out of Stock
            </option>

            <option value="EXPIRED">
              Expired
            </option>

            <option value="DATE NOT RECORDED">
              Date Not Recorded
            </option>

            <option value="INVALID DATES">
              Invalid Dates
            </option>

            <option value="UNKNOWN QUANTITY">
              Unknown Quantity
            </option>

          </select>

        </div>

        {/* SEPARATE INVENTORY TABLE FOR EACH ROOM */}

        <div className="mt-5 space-y-6">

          {visibleRooms.map((room) => {

            const roomId =
              String(room.coolroomId);

            const inventoryLoaded =
              Object.prototype.hasOwnProperty.call(
                inventoryByRoom,
                roomId
              );

            const rows =
              filteredInventory.filter(
                (row) =>
                  String(row.coolroomId) ===
                    roomId
              );

            return (

              <div
                key={roomId}
                className="rounded-xl border border-[#E5EAF5] p-4"
              >

                <div className="flex flex-wrap items-center justify-between gap-3">

                  <h4 className="flex items-center gap-2 text-lg font-bold">

                    <Warehouse
                      size={20}
                      className="text-[#3654FF]"
                    />

                    {room.coolroomName}

                  </h4>

                  <span className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-xs font-bold text-[#3654FF]">

                    {formatQuantity(
                      room.totalQuantity
                    )}

                    {" "}stored units

                  </span>

                </div>

                {!room.registeredActive && (

                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">

                    {roomStatusOf(room)} — Inventory
                    verification only. New allocations
                    are not permitted.

                  </p>

                )}

                {!inventoryLoaded ? (

                  <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">

                    {loading || refreshing

                      ? "Loading coolroom inventory..."

                      : "Current inventory for this coolroom is unavailable."}

                  </p>

                ) : (

                  <div className="mt-4 overflow-x-auto">

                    <table className="w-full min-w-[1050px] text-left text-sm">

                      <thead className="bg-[#EDF1FF] text-xs text-[#526589]">

                        <tr>

                          <th className="p-4">
                            Product
                          </th>

                          <th className="p-4">
                            Size
                          </th>

                          <th className="p-4">
                            Flavour
                          </th>

                          <th className="p-4">
                            Batch Number
                          </th>

                          <th className="p-4">
                            Manufacturing Date
                          </th>

                          <th className="p-4">
                            Expiry Date
                          </th>

                          <th className="p-4">
                            Quantity
                          </th>

                          <th className="p-4">
                            Status
                          </th>

                        </tr>

                      </thead>

                      <tbody>

                        {rows.map((row, index) => {

                          const status =
                            getStockStatus(row);

                          return (

                            <tr
                              key={
                                row.coolroomStockId ??

                                `${roomId}-${row.batchId}-${index}`
                              }
                              className={
                                "border-t border-slate-100 " +

                                (
                                  status === "EXPIRED"

                                    ? "bg-red-50"

                                    : ""
                                )
                              }
                            >

                              <td className="p-4 font-semibold">

                                {row.productName ||
                                  row.productId}

                              </td>

                              <td className="p-4">

                                {row.size || "—"}

                              </td>

                              <td className="p-4">

                                {row.flavour || "—"}

                              </td>

                              <td className="p-4 font-bold text-[#3654FF]">

                                {row.batchNumber ?? "—"}

                              </td>

                              <td className="whitespace-nowrap p-4 text-xs">

                                {formatDate(
                                  row.manufacturedDate
                                )}

                              </td>

                              <td className="whitespace-nowrap p-4 text-xs">

                                {formatDate(
                                  row.expiryDate
                                )}

                              </td>

                              <td
                                className={
                                  "p-4 text-lg font-bold " +

                                  (
                                    status === "EXPIRED" ||

                                    status === "OUT OF STOCK"

                                      ? "text-red-700"

                                      : "text-[#17265B]"
                                  )
                                }
                              >

                                {formatQuantity(
                                  row.quantity
                                )}

                              </td>

                              <td className="p-4">

                                <span
                                  className={
                                    "whitespace-nowrap rounded-full px-3 py-2 text-[10px] font-bold " +

                                    stockStatusClass(status)
                                  }
                                >

                                  {status}

                                </span>

                              </td>

                            </tr>

                          );
                        })}

                        {rows.length === 0 && (

                          <tr>

                            <td
                              colSpan={8}
                              className="p-8 text-center text-slate-500"
                            >

                              {
                                (
                                  inventoryByRoom[roomId] ||
                                  []
                                ).length === 0

                                  ? "No products or production batches have been allocated to this coolroom."

                                  : "No inventory records match the selected filters."
                              }

                            </td>

                          </tr>

                        )}

                      </tbody>

                    </table>

                  </div>

                )}

              </div>

            );
          })}

          {!loading &&
            visibleRooms.length === 0 && (

              <p className="p-6 text-center text-sm text-slate-500">

                No coolroom inventory is available for
                the selected filters.

              </p>

          )}

        </div>

      </section>

      {/* =================================================
          CREATE NEW COOLROOM
          ================================================= */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">

          <Plus
            size={24}
            className="text-[#3654FF]"
          />

          Add New Coolroom

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Register additional factory coolrooms.
          New coolrooms initially contain zero stock.

        </p>

        <form
          onSubmit={handleCreateCoolroom}
          className="mt-5 space-y-4"
        >

          <label className="block space-y-2 text-sm font-semibold">

            <span>Coolroom Name</span>

            <input
              type="text"
              value={coolroomName}
              onChange={(event) => {

                setCoolroomName(
                  event.target.value
                );

                setError("");

                setMessage("");

              }}
              placeholder="e.g. Coolroom 4"
              maxLength={100}
              required
              disabled={
                creatingRoom ||
                addingStock ||
                Boolean(pendingAddition)
              }
              className={inputClass}
            />

          </label>

          <p className="text-xs text-slate-500">

            Each coolroom must have a unique name.
            Existing coolrooms and stock quantities
            will not be modified.

          </p>

          <button
            type="submit"
            disabled={
              creatingRoom ||

              addingStock ||

              Boolean(pendingAddition) ||

              !coolroomName.trim() ||

              Boolean(roomError) ||

              loading ||

              refreshing
            }
            className={buttonClass}
          >

            {creatingRoom ? (

              <Loader2
                size={18}
                className="animate-spin"
              />

            ) : (

              <Plus size={18} />

            )}

            {creatingRoom

              ? "Registering Coolroom..."

              : "Create Coolroom"}

          </button>

        </form>

      </section>

      {/* =================================================
          ADD FINISHED PRODUCT STOCK
          ================================================= */}

      <section
        id="factory-coolroom-add-stock"
        className={
          cardClass + " scroll-mt-28"
        }
      >

        <h3 className="flex items-center gap-2 text-xl font-bold">

          <PackagePlus
            size={25}
            className="text-[#3654FF]"
          />

          Add Finished Product Stock

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Allocate finished products to an existing
          or newly registered active factory coolroom.

        </p>

        <p className="mt-1 text-xs text-slate-500">

          Existing quantities are increased,
          not overwritten. Vehicle stock is not
          modified by this operation.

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

                Shared Factory Coolroom Inventory

              </p>

              <p className="mt-2 text-xs leading-6 text-slate-600">

                Newly created coolrooms appear after
                refreshing the registered coolroom list.
                Removed and inactive coolrooms cannot
                receive new finished product stock.

              </p>

              <p className="mt-2 text-xs leading-6 text-slate-600">

                Stock already allocated to another
                coolroom must be relocated using the
                authorized coolroom relocation operation,
                not added again through this form.

              </p>

              <p className="mt-2 text-xs font-bold text-[#3654FF]">

                {loading

                  ? "Loading active coolrooms..."

                  : roomError

                    ? "Coolroom information unavailable"

                    : `${activeCoolrooms.length} active coolroom(s) available`}

              </p>

            </div>

          </div>

        </div>

        {!loading &&
          !roomError &&
          !pendingAddition &&
          activeCoolrooms.length === 0 && (

            <div className="mt-4">

              <Warning title="No active destination coolrooms">

                <p>

                  Register or activate a coolroom before
                  adding finished product stock.

                </p>

              </Warning>

            </div>

        )}

        <form
          onSubmit={handleAddStock}
          noValidate={
            Boolean(pendingAddition)
          }
          className="mt-5 space-y-5"
        >

          {/* DESTINATION COOLROOM */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Select Destination Coolroom</span>

            <select
              value={stockCoolroom}
              onChange={(event) => {

                setStockCoolroom(
                  event.target.value
                );

                setError("");

                setMessage("");

              }}
              required
              disabled={
                stockFormLocked ||
                Boolean(roomError)
              }
              className={inputClass}
            >

              <option value="">

                Select coolroom

              </option>

              {/* PRESERVE UNAVAILABLE SELECTION */}

              {unavailableDestination && (

                <option
                  value={stockCoolroom}
                  disabled
                >

                  {unavailableRoomName()}

                  {" — Unavailable"}

                </option>

              )}

              {/* ACTIVE COOLROOM OPTIONS ONLY */}

              {activeCoolrooms.map((room) => (

                <option
                  key={room.coolroomId}
                  value={room.coolroomId}
                >

                  {room.coolroomName}

                  {" — "}

                  {formatQuantity(
                    room.totalQuantity
                  )}

                  {" stored units"}

                </option>

              ))}

            </select>

            <p className="text-xs font-normal text-slate-500">

              Only active registered coolrooms
              are available for new stock additions.

            </p>

          </label>

          {/* SELECTED COOLROOM NO LONGER AVAILABLE */}

          {unavailableDestination &&
            !loading &&
            !refreshing &&
            !roomError &&
            !pendingAddition && (

              <Warning title="Selected destination is unavailable">

                <p>

                  {unavailableRoomName()} may have been
                  removed, disabled or made inactive
                  after the latest stock refresh.

                </p>

                <p>

                  Verify the physical product location
                  and select another active destination
                  before adding stock.

                </p>

              </Warning>

          )}

          {selectedRoomData &&
            !destinationInventoryLoaded &&
            !loading &&
            !refreshing &&
            !pendingAddition && (

              <Warning title="Destination inventory unavailable">

                <p>

                  Refresh the selected coolroom inventory
                  before adding more finished products.

                </p>

              </Warning>

          )}

          {/* PRODUCT AND FLAVOUR */}

          <div className="grid gap-4 md:grid-cols-2">

            <label className="block space-y-2 text-sm font-semibold">

              <span>Select Product</span>

              <select
                value={selectedProduct}
                onChange={(event) => {

                  const productId =
                    event.target.value;

                  const product =
                    products.find(
                      (item) =>
                        String(item.productId) ===
                          productId
                    );

                  const flavours =
                    Array.isArray(product?.flavours)

                      ? product.flavours

                      : [];

                  batchRequestRef.current += 1;

                  setSelectedProduct(productId);

                  setSelectedFlavour(
                    flavours.length === 1

                      ? flavours[0]

                      : ""
                  );

                  setBatches([]);

                  resetBatchFields();

                }}
                disabled={
                  stockFormLocked ||
                  Boolean(productError)
                }
                required
                className={inputClass}
              >

                <option value="">

                  Select product

                </option>

                {products.map((product) => (

                  <option
                    key={product.productId}
                    value={product.productId}
                  >

                    {productLabel(product)}

                  </option>

                ))}

              </select>

            </label>

            <label className="block space-y-2 text-sm font-semibold">

              <span>Select Flavour</span>

              <select
                value={selectedFlavour}
                onChange={(event) => {

                  batchRequestRef.current += 1;

                  setSelectedFlavour(
                    event.target.value
                  );

                  setBatches([]);

                  resetBatchFields();

                }}
                disabled={
                  stockFormLocked ||
                  !selectedProduct ||
                  Boolean(productError)
                }
                required
                className={inputClass}
              >

                <option value="">

                  Select flavour

                </option>

                {availableFlavours.map(
                  (flavour) => (

                    <option
                      key={flavour}
                      value={flavour}
                    >

                      {flavour}

                    </option>

                  )
                )}

              </select>

            </label>

          </div>

          {/* BATCH TYPE */}

          <div>

            <p className="mb-3 text-sm font-semibold">

              Production Batch Type

            </p>

            <div className="grid gap-3 md:grid-cols-2">

              <button
                type="button"
                onClick={() => {

                  setBatchMode("EXISTING");

                  resetBatchFields();

                }}
                disabled={stockFormLocked}
                className={
                  "rounded-xl border p-4 text-left transition disabled:opacity-50 " +

                  (
                    batchMode === "EXISTING"

                      ? "border-[#3654FF] bg-[#EDF1FF]"

                      : "border-[#E5EAF5] bg-white"
                  )
                }
              >

                <p className="flex items-center gap-2 font-bold">

                  <Layers size={19} />

                  Existing Production Batch

                </p>

                <p className="mt-2 text-xs leading-5 text-slate-500">

                  Add finished products using an already
                  registered production batch number.

                </p>

              </button>

              <button
                type="button"
                onClick={() => {

                  setBatchMode("NEW");

                  resetBatchFields();

                }}
                disabled={stockFormLocked}
                className={
                  "rounded-xl border p-4 text-left transition disabled:opacity-50 " +

                  (
                    batchMode === "NEW"

                      ? "border-[#3654FF] bg-[#EDF1FF]"

                      : "border-[#E5EAF5] bg-white"
                  )
                }
              >

                <p className="flex items-center gap-2 font-bold">

                  <PackagePlus size={19} />

                  New Production Batch

                </p>

                <p className="mt-2 text-xs leading-5 text-slate-500">

                  Register a newly manufactured production
                  batch and allocate its finished products.

                </p>

              </button>

            </div>

          </div>

          {/* BATCH LOADING */}

          {batchLoading && (

            <p className="flex items-center gap-2 text-sm text-slate-500">

              <Loader2
                size={17}
                className="animate-spin"
              />

              Loading existing production batches...

            </p>

          )}

          {batchError && (

            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">

              <p>{batchError}</p>

              <button
                type="button"
                onClick={() =>
                  loadBatches(
                    selectedProduct,
                    selectedFlavour
                  )
                }
                disabled={
                  batchLoading ||
                  stockFormLocked
                }
                className="mt-3 inline-flex items-center gap-2 font-bold"
              >

                <RefreshCw size={16} />

                Reload Batches

              </button>

            </div>

          )}

          {/* =================================================
              EXISTING PRODUCTION BATCH SELECTION
              ================================================= */}

          {batchMode === "EXISTING" && (

            <div className="space-y-4">

              <label className="block space-y-2 text-sm font-semibold">

                <span>

                  Select Existing Production Batch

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
                  disabled={
                    stockFormLocked ||

                    batchLoading ||

                    !selectedProduct ||

                    !selectedFlavour ||

                    Boolean(batchError)
                  }
                  required
                  className={inputClass}
                >

                  <option value="">

                    Select production batch

                  </option>

                  {selectedBatch &&
                    !selectedBatchData && (

                      <option
                        value={selectedBatch}
                        disabled
                      >

                        {pendingDetails?.batchNumber

                          ? `Batch ${pendingDetails.batchNumber}`

                          : `Batch ID ${selectedBatch}`}

                        {" — Unavailable"}

                      </option>

                  )}

                  {availableBatches.map(
                    (batch) => (

                      <option
                        key={batch.batchId}
                        value={batch.batchId}
                      >

                        Batch {batch.batchNumber}

                        {" — "}

                        {batch.flavour}

                        {
                          !validBatchDate(batch.expiryDate)

                            ? " — Expiry not recorded"

                            : ` — Expiry: ${
                                formatDate(
                                  batch.expiryDate
                                )
                              }`
                        }

                      </option>

                    )
                  )}

                </select>

              </label>

              {!batchLoading &&
                !batchError &&
                !pendingAddition &&
                selectedBatch &&
                !selectedBatchData && (

                  <Warning title="Selected production batch unavailable">

                    <p>

                      The previously selected batch
                      may have expired or become invalid.
                      Select another eligible batch.

                    </p>

                  </Warning>

              )}

              {!batchLoading &&

                !batchError &&

                !pendingAddition &&

                selectedProduct &&

                selectedFlavour &&

                availableBatches.length === 0 && (

                  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">

                    No eligible existing production batches
                    were found for this product and flavour.
                    Select New Production Batch to register
                    newly manufactured stock.

                  </p>

              )}

              {selectedBatchData && (

                <div className="rounded-xl border border-[#DCE5FF] bg-[#EDF1FF] p-4">

                  <h4 className="font-bold">

                    Existing Batch {selectedBatchData.batchNumber}

                  </h4>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">

                    <QuantityCard
                      label="Manufacturing Date"
                      value={
                        formatDate(
                          selectedBatchData.manufacturedDate
                        )
                      }
                    />

                    <QuantityCard
                      label="Expiry Date"
                      value={
                        formatDate(
                          selectedBatchData.expiryDate
                        )
                      }
                    />

                  </div>

                  <p className="mt-3 text-xs leading-5 text-slate-600">

                    Existing production batch dates
                    will remain unchanged.

                  </p>

                  {hasIncompleteBatchDates(
                    selectedBatchData
                  ) && (

                      <p className="mt-2 text-xs font-semibold text-amber-800">

                        Historical batch dates are incomplete.
                        Verify the actual product shelf life
                        before adding or distributing stock.

                      </p>

                  )}

                </div>

              )}

            </div>

          )}

          {/* =================================================
              NEW PRODUCTION BATCH FORM
              ================================================= */}

          {batchMode === "NEW" && (

            <div className="space-y-4 rounded-xl border border-[#E5EAF5] bg-slate-50 p-4">

              <label className="block space-y-2 text-sm font-semibold">

                <span>New Production Batch Number</span>

                <input
                  type="text"
                  value={newBatchNumber}
                  onChange={(event) => {

                    setNewBatchNumber(
                      event.target.value
                    );

                    setError("");

                  }}
                  placeholder="e.g. 088 or 088-K"
                  maxLength={100}
                  required
                  disabled={stockFormLocked}
                  className={inputClass}
                />

              </label>

              <div className="grid gap-4 md:grid-cols-2">

                <label className="block space-y-2 text-sm font-semibold">

                  <span>Manufacturing Date</span>

                  <input
                    type="date"
                    value={manufacturedDate}
                    onChange={(event) => {

                      setManufacturedDate(
                        event.target.value
                      );

                      setError("");

                    }}
                    max={currentFactoryDate}
                    required
                    disabled={stockFormLocked}
                    className={inputClass}
                  />

                </label>

                <label className="block space-y-2 text-sm font-semibold">

                  <span>Expiry Date</span>

                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(event) => {

                      setExpiryDate(
                        event.target.value
                      );

                      setError("");

                    }}
                    min={currentFactoryDate}
                    required
                    disabled={stockFormLocked}
                    className={inputClass}
                  />

                </label>

              </div>

              {duplicateNewBatch && (

                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

                  <p className="font-bold">

                    This production batch already exists.

                  </p>

                  <p>

                    Use the original batch record instead
                    of registering a duplicate batch.

                  </p>

                  {!isExpired(duplicateNewBatch) &&

                    !isInvalidBatchDate(duplicateNewBatch) && (

                      <button
                        type="button"
                        disabled={stockFormLocked}
                        onClick={() => {

                          setBatchMode("EXISTING");

                          setSelectedBatch(
                            String(
                              duplicateNewBatch.batchId
                            )
                          );

                          setNewBatchNumber("");

                          setError("");

                        }}
                        className="font-bold text-[#3654FF]"
                      >

                        Use Existing Batch

                      </button>

                  )}

                </div>

              )}

              {manufacturedDate &&

                expiryDate &&

                expiryDate <= manufacturedDate && (

                  <p className="text-xs font-semibold text-red-700">

                    Expiry date must be after the
                    manufacturing date.

                  </p>

              )}

              {expiryDate &&
                expiryDate < currentFactoryDate && (

                  <p className="text-xs font-semibold text-red-700">

                    Expired production batches cannot
                    be registered for new stock additions.

                  </p>

              )}

              <p className="text-xs text-slate-500">

                Use verified manufacturing and expiry dates.
                The system will preserve the batch number
                exactly as entered, including leading zeros.

              </p>

            </div>

          )}

          {/* DESTINATION STOCK MISMATCH */}

          {destinationStockMismatch &&
            !pendingAddition && (

              <Warning title="Coolroom stock verification required">

                <p>

                  The selected batch has duplicate stock
                  records or an invalid recorded quantity.

                  Verify the existing database inventory
                  before adding more products.

                </p>

              </Warning>

          )}

          {/* QUANTITY */}

          <label className="block space-y-2 text-sm font-semibold">

            <span>Finished Product Quantity</span>

            <input
              type="number"
              min="1"
              max={
                Math.max(
                  0,
                  MAX_INTEGER - existingQuantity
                )
              }
              step="1"
              value={quantity}
              onChange={(event) => {

                setQuantity(
                  event.target.value
                );

                setError("");

              }}
              required
              disabled={
                stockFormLocked ||
                destinationStockMismatch
              }
              className={inputClass}
            />

            <p className="text-xs font-normal text-slate-500">

              Enter the actual additional quantity
              physically received into this coolroom.

            </p>

          </label>

          {!validQuantity &&
            !pendingAddition && (

              <p className="text-sm font-semibold text-red-700">

                Enter a valid positive whole-number quantity.

              </p>

          )}

          {/* =================================================
              STOCK ADDITION PREVIEW
              ================================================= */}

          {selectedRoomData &&

            selectedProductData &&

            selectedFlavour &&

            !pendingAddition && (

              <div className="space-y-4 rounded-xl border border-[#DCE5FF] bg-[#EDF1FF] p-5">

                <h4 className="flex items-center gap-2 font-bold">

                  <ClipboardList
                    size={20}
                    className="text-[#3654FF]"
                  />

                  Stock Addition Preview

                </h4>

                <div className="rounded-xl bg-white p-4">

                  <p className="text-lg font-bold">

                    {productLabel(
                      selectedProductData
                    )}

                  </p>

                  <p className="mt-2 text-sm text-slate-600">

                    {selectedRoomData.coolroomName}

                    {" · "}

                    {selectedFlavour}

                  </p>

                  <p className="mt-1 text-sm font-semibold text-[#3654FF]">

                    Batch {

                      batchMode === "EXISTING"

                        ? (
                            selectedBatchData?.batchNumber ||
                            "Not selected"
                          )

                        : (
                            newBatchNumber ||
                            "Not entered"
                          )

                    }

                  </p>

                </div>

                <div className="grid gap-3 sm:grid-cols-3">

                  <QuantityCard
                    label="Existing Batch Quantity"
                    value={
                      destinationInventoryLoaded &&

                      validBatch &&

                      !destinationStockMismatch

                        ? formatQuantity(
                            existingQuantity
                          )

                        : "—"
                    }
                  />

                  <QuantityCard
                    label="Additional Quantity"
                    value={
                      validQuantity

                        ? `+${formatQuantity(additionQuantity)}`

                        : "—"
                    }
                    green
                  />

                  <QuantityCard
                    label="Expected Updated Quantity"
                    value={
                      destinationInventoryLoaded &&

                      validBatch &&

                      validQuantity &&

                      !destinationStockMismatch

                        ? formatQuantity(
                            existingQuantity +
                            additionQuantity
                          )

                        : "—"
                    }
                    green
                  />

                </div>

                {batchMode === "EXISTING" &&

                  selectedBatchData &&

                  destinationInventoryLoaded &&

                  !destinationStockMismatch && (

                    <p className="text-sm font-semibold">

                      {existingStockRow

                        ? "This batch already exists in the selected coolroom. Its quantity will be increased."

                        : "This batch is not currently allocated to the selected coolroom. A new stock allocation will be created."}

                    </p>

                )}

                {batchMode === "NEW" && validNewBatch && (

                  <p className="text-sm font-semibold">

                    A new production batch will be registered
                    and allocated to the selected coolroom.

                  </p>

                )}

                <p className="text-xs leading-5 text-slate-600">

                  Preview only. The backend must verify
                  the latest stock quantities, active
                  destination coolroom status and
                  production batch details before
                  committing the stock addition.

                </p>

              </div>

          )}

          {/* SUBMIT BUTTON */}

          <button
            type="submit"
            disabled={
              addingStock ||

              creatingRoom ||

              Boolean(confirmedPendingAddition) ||

              (
                !pendingAddition &&

                (
                  loading ||

                  refreshing ||

                  unavailableDestination ||

                  destinationStockMismatch ||

                  !validStockForm
                )
              )
            }
            className={buttonClass + " w-full"}
          >

            {addingStock ? (

              <Loader2
                size={19}
                className="animate-spin"
              />

            ) : (

              <PackagePlus size={19} />

            )}

            {addingStock

              ? "Adding Finished Product Stock..."

              : pendingAddition

                ? "Retry Previous Stock Addition"

                : "Add Stock to Coolroom"}

          </button>

          {/* =================================================
              UNCERTAIN STOCK ADDITION
              ================================================= */}

          {pendingAddition && !addingStock && (

            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

              <p className="font-bold">

                Previous stock addition awaiting confirmation.

              </p>

              <p>

                Verify the operation in stock addition history.
                If you retry, the original UUID will be reused
                to prevent duplicate stock additions.

              </p>

              {/* ORIGINAL PENDING REQUEST DETAILS */}

              <div className="grid gap-3 rounded-xl bg-white/70 p-4 sm:grid-cols-2">

                <div>

                  <p className="text-xs">

                    Original Destination Coolroom

                  </p>

                  <p className="font-bold">

                    {pendingDetails?.coolroomName ||

                      `Coolroom ${pendingAddition.coolroomId}`}

                  </p>

                </div>

                <div>

                  <p className="text-xs">

                    Product

                  </p>

                  <p className="font-bold">

                    {pendingDetails?.productName ||

                      pendingAddition.payload.productId}

                  </p>

                </div>

                <div>

                  <p className="text-xs">

                    Flavour

                  </p>

                  <p className="font-bold">

                    {pendingAddition.payload.flavour}

                  </p>

                </div>

                <div>

                  <p className="text-xs">

                    Production Batch

                  </p>

                  <p className="font-bold">

                    {pendingAddition.payload.batchNumber}

                  </p>

                </div>

                <div>

                  <p className="text-xs">

                    Original Addition Quantity

                  </p>

                  <p className="font-bold">

                    {formatQuantity(
                      pendingAddition.payload.quantity
                    )}{" "}

                    units

                  </p>

                </div>

                <div>

                  <p className="text-xs">

                    Original Coolroom ID

                  </p>

                  <p className="font-bold">

                    {pendingAddition.coolroomId}

                  </p>

                </div>

              </div>

              {/* ORIGINAL DESTINATION NO LONGER ACTIVE */}

              {!loading &&
                !refreshing &&
                !roomError &&

                !activeCoolrooms.some(
                  (room) =>
                    String(room.coolroomId) ===

                    String(
                      pendingAddition.coolroomId
                    )
                ) && (

                  <div className="rounded-lg border border-amber-300 bg-white/70 p-3">

                    <p className="flex items-center gap-2 font-bold">

                      <AlertTriangle size={17} />

                      Original destination unavailable

                    </p>

                    <p className="mt-2 text-xs leading-6">

                      The original destination coolroom
                      may have been removed or made inactive.

                      The previous addition may already
                      have been recorded before that change.

                      Retrying preserves the original
                      operation UUID and destination.

                    </p>

                  </div>

              )}

              <p className="break-all text-xs">

                Operation UUID:{" "}

                {pendingAddition.payload.operationKey}

              </p>

              {confirmedPendingAddition ? (

                <>

                  <p className="font-semibold text-green-700">

                    The matching stock addition was found
                    in the recorded history.

                  </p>

                  <button
                    type="button"
                    onClick={
                      acknowledgePendingAddition
                    }
                    className={buttonClass}
                  >

                    <CheckCircle2 size={18} />

                    Acknowledge Completed Addition

                  </button>

                </>

              ) : (

                <p className="text-xs">

                  Avoid reloading or leaving the dashboard
                  until this pending operation is resolved.
                  Pending request details are retained
                  in the current component only.

                </p>

              )}

            </div>

          )}

        </form>

      </section>

      {/* =================================================
          STOCK ADDITION HISTORY
          ================================================= */}

      <section className={cardClass}>

        <h3 className="flex items-center gap-2 text-xl font-bold">

          <ClipboardList
            size={24}
            className="text-[#3654FF]"
          />

          Coolroom Stock Addition History

        </h3>

        <p className="mt-2 text-sm text-slate-500">

          Previously completed finished product stock
          additions, quantities and responsible managers.

        </p>

        <p className="mt-1 text-xs text-slate-500">

          Displays the latest 200 stock addition records.

        </p>

        <p className="mt-1 text-xs text-slate-500">

          Historical additions remain visible even
          when their original destination coolroom
          has been removed or made inactive.

        </p>

        {historyError ? (

          <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">

            {historyError}

          </div>

        ) : (

          <div className="mt-5 overflow-x-auto">

            <table className="w-full min-w-[1350px] text-left text-sm">

              <thead className="bg-[#EDF1FF] text-xs text-[#526589]">

                <tr>

                  <th className="p-4">

                    Addition ID

                  </th>

                  <th className="p-4">

                    Coolroom

                  </th>

                  <th className="p-4">

                    Product

                  </th>

                  <th className="p-4">

                    Flavour

                  </th>

                  <th className="p-4">

                    Batch

                  </th>

                  <th className="p-4">

                    Previous Quantity

                  </th>

                  <th className="p-4">

                    Added Quantity

                  </th>

                  <th className="p-4">

                    Updated Quantity

                  </th>

                  <th className="p-4">

                    Added By

                  </th>

                  <th className="p-4">

                    Date & Time

                  </th>

                </tr>

              </thead>

              <tbody>

                {history.map((row) => {

                  const currentRoom =
                    coolrooms.find(
                      (room) =>
                        String(room.coolroomId) ===

                        String(row.coolroomId)
                    );

                  const historicalRoomName =
                    row.coolroomNameAtAddition ||

                    row.destinationCoolroomName ||

                    row.coolroomName ||

                    currentRoom?.coolroomName ||

                    (
                      row.coolroomId != null

                        ? `Coolroom ${row.coolroomId}`

                        : "Unknown Coolroom"
                    );

                  return (

                    <tr
                      key={
                        row.additionId ??
                        row.operationKey
                      }
                      className="border-t border-slate-100"
                    >

                      <td className="p-4 font-bold text-[#3654FF]">

                        #{row.additionId}

                      </td>

                      <td className="p-4 font-semibold">

                        {historicalRoomName}

                        {currentRoom &&
                          !isActiveRoom(currentRoom) && (

                            <p className="mt-1 text-xs font-normal text-slate-500">

                              {isRemovedRoom(currentRoom)

                                ? "Removed coolroom"

                                : "Inactive coolroom"}

                            </p>

                        )}

                        {!loading &&
                          !refreshing &&
                          !roomError &&
                          !currentRoom && (

                            <p className="mt-1 text-xs font-normal text-slate-500">

                              Historical destination

                            </p>

                        )}

                      </td>

                      <td className="p-4">

                        <p className="font-medium">

                          {row.productName ||
                            row.productId}

                        </p>

                        {row.size && (

                          <p className="mt-1 text-xs text-slate-500">

                            {row.size}

                          </p>

                        )}

                      </td>

                      <td className="p-4">

                        {row.flavour || "—"}

                      </td>

                      <td className="p-4 font-semibold text-[#3654FF]">

                        {row.batchNumber ?? "—"}

                      </td>

                      <td className="p-4">

                        {formatQuantity(
                          row.previousQuantity
                        )}

                      </td>

                      <td className="p-4 font-bold text-green-700">

                        {validStockQuantity(
                          row.addedQuantity ??
                          row.quantity
                        )

                          ? `+${formatQuantity(
                              row.addedQuantity ??
                              row.quantity
                            )}`

                          : "—"}

                      </td>

                      <td className="p-4 font-bold">

                        {formatQuantity(
                          row.updatedQuantity
                        )}

                      </td>

                      <td className="p-4">

                        {row.addedBy || "Factory Manager"}

                      </td>

                      <td className="whitespace-nowrap p-4 text-xs">

                        {formatDateTime(
                          row.addedAt
                        )}

                      </td>

                    </tr>

                  );
                })}

                {history.length === 0 && (

                  <tr>

                    <td
                      colSpan={10}
                      className="p-8 text-center text-slate-500"
                    >

                      {loading

                        ? "Loading stock addition history..."

                        : "No finished product stock additions have been recorded through Coolroom Management yet."}

                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        )}

      </section>

      {/* =================================================
          INVENTORY MANAGEMENT FOOTER
          ================================================= */}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-5">

        <div className="max-w-3xl space-y-2">

          <p className="text-xs leading-6 text-slate-500">

            Coolroom stock and delivery vehicle replenishment
            use the same original PostgreSQL inventory.
            All stock changes must be validated and recorded
            by the backend.

          </p>

          <p className="text-xs leading-6 text-slate-500">

            Newly registered coolrooms, completed stock
            relocations and coolroom removals are reflected
            through the latest database inventory refresh.

            Historical stock addition records are maintained
            separately from current physical inventory.

          </p>

          <p className="text-xs leading-6 text-slate-500">

            Coolroom-to-coolroom relocation must not be
            recorded as a new finished product addition,
            because this would duplicate physical inventory.

          </p>

        </div>

        <p className="text-xs font-semibold text-[#3654FF]">

          Seventeen Ice Cream Factory

        </p>

      </div>

    </section>
  );
}
