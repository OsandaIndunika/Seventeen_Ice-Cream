import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Warehouse,
  Snowflake,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ArrowRightLeft,
  ClipboardList,
  ShieldCheck,
  Boxes,
  PackageOpen,
  History,
  Info,
} from "lucide-react";

// =====================================================
// EXISTING SHARED COOLROOM STOCK OVERVIEW
//
// Retained for operational inventory management.
//
// The dedicated Admin Coolroom Stock Overview
// remains separate.
// =====================================================

import CoolroomStockOverview from
  "./CoolroomStockOverview";

// =====================================================
// EXISTING COOLROOM MANAGEMENT COMPONENTS
// =====================================================

import CreateCoolroomModal from
  "./CreateCoolroomModal";

import DeleteCoolroomModal from
  "./DeleteCoolroomModal";

import CoolroomTransferHistory from
  "./CoolroomTransferHistory";

// =====================================================
// FACTORY MANAGER COOLROOM MANAGEMENT API
//
// Existing API filename and exported function
// names are preserved.
//
// Backend authorization:
//
// FACTORY_MANAGER
//
// API:
//
// /api/admin/coolrooms
// =====================================================

import {
  getAdminCoolrooms,
  createCoolroom,
  getCoolroomRemovalPreview,
  removeCoolroom,
  getCoolroomTransferHistory,
  getCoolroomRemovalHistory,
} from "../services/adminCoolroomApi";

// =====================================================
// IMPORTANT: ADMIN PRODUCT ALLOCATION API REMOVED
//
// Previously:
//
// import {
//   getCoolroomStock,
// } from "../services/productAllocationApi";
//
// That API remains restricted to ADMIN.
//
// Factory Manager operational stock information
// is now retrieved through the existing authorized
// coolroom removal preview endpoints.
//
// No additional backend permissions are granted.
// =====================================================

// =====================================================
// THEME
//
// Existing visual styling preserved.
// =====================================================

const CARD_CLASS =
  "rounded-2xl border border-gray-200 " +
  "bg-white shadow-sm";

const PRIMARY_BUTTON =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-lg bg-blue-600 px-4 py-2.5 " +
  "text-sm font-semibold text-white shadow-sm " +
  "transition hover:bg-blue-700 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-lg border border-gray-300 bg-white " +
  "px-4 py-2.5 text-sm font-semibold text-gray-700 " +
  "transition hover:bg-gray-50 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// =====================================================
// HELPERS
// =====================================================

function requireArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(
      `Invalid ${label} response received from the backend.`
    );
  }

  return value;
}

function numberValue(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : 0;
}

function formatQuantity(value) {
  return numberValue(value).toLocaleString(
    "en-LK"
  );
}

function errorMessage(error, fallback) {
  return error?.message || fallback;
}

function isActiveCoolroom(room) {
  return (
    room.active !== false &&
    room.active !== "false"
  );
}

function roomName(room) {
  return (
    room?.coolroomName ||
    `Coolroom ${room?.coolroomId}`
  );
}

function formatDateTime(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",

    year: "numeric",

    month: "short",

    day: "2-digit",

    hour: "2-digit",

    minute: "2-digit",
  });
}

// =====================================================
// NEW: LOAD FACTORY MANAGER OPERATIONAL STOCK
//
// Uses:
//
// GET /api/admin/coolrooms/{id}/removal-preview
//
// This is an existing read-only endpoint authorized
// for FACTORY_MANAGER.
//
// The response contains:
//
// - Source coolroom details.
// - Existing positive batch stock.
// - Product names.
// - Product flavours.
// - Batch numbers.
// - Manufacturing dates.
// - Expiry dates.
// - Current quantities.
// - Expiry status.
//
// No stock modifications are performed.
//
// This avoids using:
//
// /api/admin/sorting/**
//
// /api/admin/coolroom-stock/**
//
// Both of those APIs remain restricted to ADMIN.
//
// Only registered active coolrooms are requested.
// Empty active coolrooms remain available.
//
// No manufactured or unallocated quantities are
// treated as physical coolroom inventory.
// =====================================================

async function loadManagementStock(coolrooms) {
  const rooms = requireArray(
    coolrooms,
    "coolroom list"
  ).filter(isActiveCoolroom);

  if (rooms.length === 0) {
    return [];
  }

  const stockGroups = await Promise.all(
    rooms.map(async (room) => {
      const coolroomId = Number(
        room.coolroomId
      );

      if (
        !Number.isSafeInteger(coolroomId) ||
        coolroomId <= 0
      ) {
        throw new Error(
          "The backend returned an invalid coolroom ID."
        );
      }

      const preview =
        await getCoolroomRemovalPreview(
          coolroomId
        );

      const sourceStock = requireArray(
        preview.stock,
        "source coolroom stock"
      );

      return sourceStock.map((item) => ({
        ...item,

        coolroomId:
          item.coolroomId ??
          coolroomId,

        coolroomName:
          item.coolroomName ||
          roomName(room),

        coolroomActive:
          item.coolroomActive ??
          true,
      }));
    })
  );

  return stockGroups.flat();
}

// =====================================================
// UPDATED: FACTORY MANAGER COOLROOM MANAGEMENT
//
// Existing component filename:
//
// AdminCoolroomManagement.jsx
//
// Existing component function name:
//
// AdminCoolroomManagement
//
// Both are preserved for frontend compatibility.
//
// NEW DASHBOARD:
//
// FactoryManagerDashboard.jsx
//
// AUTHORIZED ROLE:
//
// FACTORY_MANAGER
//
// =====================================================
// OPTIONAL PARENT PROPS
// =====================================================
//
// onChanged:
//
// Called after successful coolroom creation
// or removal.
//
// The Factory Manager Dashboard may use this
// callback to refresh related operational data.
//
// The callback remains optional.
//
// Admin Product Allocation retrieves its own
// updated coolroom list independently.
//
// This component does not modify production
// registration or manual product allocation.
// =====================================================

export default function AdminCoolroomManagement({
  onChanged,
}) {
  // ===================================================
  // DATABASE DATA
  // ===================================================

  const [coolrooms, setCoolrooms] =
    useState([]);

  const [stock, setStock] =
    useState([]);

  const [transferHistory, setTransferHistory] =
    useState([]);

  const [removalHistory, setRemovalHistory] =
    useState([]);

  // ===================================================
  // LOADING AND MANAGEMENT STATES
  // ===================================================

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [dataReady, setDataReady] =
    useState(false);

  const [error, setError] =
    useState("");

  const [operationError, setOperationError] =
    useState("");

  const [success, setSuccess] =
    useState(null);

  const [lastUpdated, setLastUpdated] =
    useState(null);

  // ===================================================
  // INTERNAL NAVIGATION
  //
  // stock:
  //   Operational coolroom stock information.
  //
  // management:
  //   Create and remove coolrooms.
  //
  // history:
  //   Relocation and removal history.
  //
  // UPDATED:
  //
  // Manage Coolrooms is the initial tab because
  // this component now belongs to Factory Manager.
  // ===================================================

  const [activeTab, setActiveTab] =
    useState("management");

  // ===================================================
  // CREATE COOLROOM MODAL
  // ===================================================

  const [createModalOpen, setCreateModalOpen] =
    useState(false);

  // ===================================================
  // REMOVE COOLROOM MODAL
  // ===================================================

  const [deleteModalOpen, setDeleteModalOpen] =
    useState(false);

  const [selectedCoolroom, setSelectedCoolroom] =
    useState(null);

  const [removalPreview, setRemovalPreview] =
    useState(null);

  const [previewLoading, setPreviewLoading] =
    useState(false);

  // ===================================================
  // REQUEST PROTECTION
  //
  // Existing stale-response protection,
  // duplicate submission protection and
  // unresolved removal handling preserved.
  // ===================================================

  const mountedRef =
    useRef(false);

  const loadVersionRef =
    useRef(0);

  const previewVersionRef =
    useRef(0);

  const submitLockRef =
    useRef(false);

  const pendingRemovalRef =
    useRef(null);

  const [pendingRemoval, setPendingRemoval] =
    useState(null);

  // ===================================================
  // UPDATED: LOAD FACTORY MANAGER MANAGEMENT DATA
  //
  // Retrieves:
  //
  // 1. Registered coolrooms.
  // 2. Current operational batch stock.
  // 3. Coolroom transfer history.
  // 4. Coolroom removal history.
  //
  // All requests now use existing endpoints
  // authorized for FACTORY_MANAGER.
  //
  // No ADMIN-only Product Allocation API is called.
  //
  // Stock retrieval depends on the registered
  // coolroom list.
  // ===================================================

  const loadData = useCallback(
    async ({ initial = false } = {}) => {
      const version =
        ++loadVersionRef.current;

      if (initial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        // =============================================
        // LOAD REGISTERED COOLROOMS AND HISTORY
        // =============================================

        const [
          roomData,
          transferData,
          removalData,
        ] = await Promise.all([
          getAdminCoolrooms(),

          getCoolroomTransferHistory(),

          getCoolroomRemovalHistory(),
        ]);

        const nextCoolrooms =
          requireArray(
            roomData,
            "coolroom list"
          );

        const nextTransferHistory =
          requireArray(
            transferData,
            "coolroom transfer history"
          );

        const nextRemovalHistory =
          requireArray(
            removalData,
            "coolroom removal history"
          );

        // =============================================
        // CHECK REQUEST IS STILL CURRENT
        // =============================================

        if (
          !mountedRef.current ||
          version !== loadVersionRef.current
        ) {
          return false;
        }

        // =============================================
        // LOAD AUTHORIZED OPERATIONAL STOCK
        //
        // Previously:
        //
        // getCoolroomStock()
        //
        // Updated:
        //
        // loadManagementStock(nextCoolrooms)
        // =============================================

        const stockData =
          await loadManagementStock(
            nextCoolrooms
          );

        const nextStock =
          requireArray(
            stockData,
            "coolroom stock"
          );

        if (
          !mountedRef.current ||
          version !== loadVersionRef.current
        ) {
          return false;
        }

        // =============================================
        // UPDATE CURRENT DATABASE INFORMATION
        // =============================================

        setCoolrooms(nextCoolrooms);

        setStock(nextStock);

        setTransferHistory(
          nextTransferHistory
        );

        setRemovalHistory(
          nextRemovalHistory
        );

        setDataReady(true);

        setLastUpdated(new Date());

        return true;

      } catch (err) {
        if (
          mountedRef.current &&
          version === loadVersionRef.current
        ) {
          setDataReady(false);

          setError(
            errorMessage(
              err,
              "Unable to load coolroom management data."
            )
          );
        }

        return false;

      } finally {
        if (
          mountedRef.current &&
          version === loadVersionRef.current
        ) {
          setLoading(false);

          setRefreshing(false);
        }
      }
    },
    []
  );

  // ===================================================
  // INITIAL DATA LOADING
  // ===================================================

  useEffect(() => {
    mountedRef.current = true;

    void loadData({
      initial: true,
    });

    return () => {
      mountedRef.current = false;

      loadVersionRef.current += 1;

      previewVersionRef.current += 1;
    };
  }, [loadData]);

  // ===================================================
  // REFRESH DATA
  // ===================================================

  const handleRefresh = useCallback(
    async () => {
      if (submitLockRef.current) {
        return false;
      }

      return loadData();
    },
    [loadData]
  );

  // ===================================================
  // REFRESH AFTER SUCCESSFUL MANAGEMENT OPERATION
  //
  // Refresh this component and notify the optional
  // Factory Manager Dashboard parent callback.
  //
  // A refresh failure must not be treated as
  // a failed creation or removal operation.
  // ===================================================

  const refreshAfterChange = useCallback(
    async () => {
      if (mountedRef.current) {
        setDataReady(false);
      }

      const refreshed =
        await loadData();

      if (
        typeof onChanged === "function"
      ) {
        try {
          const parentRefreshed =
            await onChanged();

          if (parentRefreshed === false) {
            throw new Error(
              "Related coolroom data could not be refreshed."
            );
          }

        } catch (err) {
          if (mountedRef.current) {
            setError(
              errorMessage(
                err,
                "Operation completed, but related coolroom data could not be refreshed."
              )
            );
          }
        }
      }

      return refreshed;
    },
    [
      loadData,
      onChanged,
    ]
  );

  // ===================================================
  // ACTIVE COOLROOMS
  // ===================================================

  const activeCoolrooms = useMemo(() => {
    return coolrooms.filter(
      isActiveCoolroom
    );
  }, [coolrooms]);

  // ===================================================
  // INACTIVE COOLROOMS
  //
  // Historical records remain preserved.
  //
  // If only active rooms are returned, historical
  // removals remain available through removal history.
  // ===================================================

  const inactiveCoolrooms = useMemo(() => {
    return coolrooms.filter(
      (room) => !isActiveCoolroom(room)
    );
  }, [coolrooms]);

  // ===================================================
  // ACTIVE COOLROOM STOCK
  // ===================================================

  const activeStock = useMemo(() => {
    const activeIds = new Set(
      activeCoolrooms.map(
        (room) =>
          String(room.coolroomId)
      )
    );

    return stock.filter(
      (item) =>
        activeIds.has(
          String(item.coolroomId)
        ) &&
        numberValue(item.quantity) > 0
    );
  }, [
    activeCoolrooms,
    stock,
  ]);

  // ===================================================
  // STOCK SUMMARY BY COOLROOM
  //
  // Existing summary calculation preserved.
  // ===================================================

  const roomSummaries = useMemo(() => {
    const summaries = new Map();

    for (const room of activeCoolrooms) {
      const id =
        String(room.coolroomId);

      summaries.set(id, {
        ...room,

        quantity: 0,

        batchCount: 0,

        expiredQuantity: 0,

        variants: new Set(),
      });
    }

    for (const item of activeStock) {
      const id =
        String(item.coolroomId);

      const summary =
        summaries.get(id);

      if (!summary) {
        continue;
      }

      summary.quantity +=
        numberValue(item.quantity);

      summary.batchCount += 1;

      summary.variants.add(
        JSON.stringify([
          item.productId,
          item.flavour,
        ])
      );

      if (
        item.expired === true ||
        item.expired === "true"
      ) {
        summary.expiredQuantity +=
          numberValue(item.quantity);
      }
    }

    return Array.from(
      summaries.values()
    )
      .map((room) => ({
        ...room,

        variantCount:
          room.variants.size,
      }))
      .sort((a, b) =>
        roomName(a).localeCompare(
          roomName(b),
          undefined,
          {
            numeric: true,
          }
        )
      );
  }, [
    activeCoolrooms,
    activeStock,
  ]);

  // ===================================================
  // TOTAL STOCK QUANTITY
  // ===================================================

  const totalQuantity = useMemo(() => {
    return activeStock.reduce(
      (total, item) =>
        total +
        numberValue(item.quantity),

      0
    );
  }, [activeStock]);

  const emptyCoolroomCount =
    roomSummaries.filter(
      (room) => room.quantity === 0
    ).length;

  // ===================================================
  // DETECT UNEXPECTED RETURNED STOCK
  //
  // Existing inventory consistency check retained.
  //
  // Operational stock requests are scoped to
  // registered active coolrooms.
  //
  // Unexpected room IDs returned by these requests
  // still generate an inventory warning.
  //
  // Full inventory reconciliation, including
  // positive stock in inactive coolrooms, remains
  // available in Admin Coolroom Stock Overview.
  // ===================================================

  const unexpectedStock = useMemo(() => {
    const activeIds = new Set(
      activeCoolrooms.map(
        (room) =>
          String(room.coolroomId)
      )
    );

    return stock.filter(
      (item) =>
        !activeIds.has(
          String(item.coolroomId)
        ) &&
        numberValue(item.quantity) !== 0
    );
  }, [
    activeCoolrooms,
    stock,
  ]);

  // ===================================================
  // OPEN CREATE COOLROOM MODAL
  // ===================================================

  function handleOpenCreateModal() {
    if (
      submitting ||
      submitLockRef.current ||
      !dataReady ||
      refreshing ||
      pendingRemovalRef.current
    ) {
      return;
    }

    setOperationError("");

    setSuccess(null);

    setCreateModalOpen(true);
  }

  // ===================================================
  // CLOSE CREATE COOLROOM MODAL
  // ===================================================

  function handleCloseCreateModal() {
    if (
      submitting ||
      submitLockRef.current
    ) {
      return;
    }

    setCreateModalOpen(false);

    setOperationError("");
  }

  // ===================================================
  // CREATE NEW EMPTY COOLROOM
  //
  // Factory Manager registers a new coolroom.
  //
  // No initial stock is added.
  //
  // Admin can subsequently allocate manufactured
  // products through the existing Product Allocation
  // functionality.
  // ===================================================

  async function handleCreateCoolroom(payload) {
    if (
      submitLockRef.current ||
      !dataReady
    ) {
      return false;
    }

    submitLockRef.current = true;

    setSubmitting(true);

    setOperationError("");

    setSuccess(null);

    try {
      const result =
        await createCoolroom(payload);

      if (mountedRef.current) {
        setCreateModalOpen(false);

        setActiveTab("management");

        setSuccess({
          type: "created",

          title:
            "Coolroom created successfully",

          message:
            `${result.coolroomName || payload.coolroomName} ` +
            "has been registered with zero initial stock.",

          result,
        });

        await refreshAfterChange();
      }

      return true;

    } catch (err) {
      if (mountedRef.current) {
        setOperationError(
          errorMessage(
            err,
            "Unable to create the coolroom."
          )
        );
      }

      return false;

    } finally {
      submitLockRef.current = false;

      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  }

  // ===================================================
  // LOAD COOLROOM REMOVAL PREVIEW
  //
  // Always retrieves current stock from the backend.
  //
  // Previously displayed stock is not treated
  // as authoritative removal information.
  // ===================================================

  const loadRemovalPreview = useCallback(
    async (coolroomId) => {
      const version =
        ++previewVersionRef.current;

      setPreviewLoading(true);

      setOperationError("");

      setRemovalPreview(null);

      try {
        const preview =
          await getCoolroomRemovalPreview(
            coolroomId
          );

        if (
          !mountedRef.current ||
          version !== previewVersionRef.current
        ) {
          return false;
        }

        setRemovalPreview(preview);

        return true;

      } catch (err) {
        if (
          mountedRef.current &&
          version === previewVersionRef.current
        ) {
          setOperationError(
            errorMessage(
              err,
              "Unable to retrieve the coolroom removal preview."
            )
          );
        }

        return false;

      } finally {
        if (
          mountedRef.current &&
          version === previewVersionRef.current
        ) {
          setPreviewLoading(false);
        }
      }
    },
    []
  );

  // ===================================================
  // OPEN REMOVE COOLROOM MODAL
  // ===================================================

  async function handleOpenDeleteModal(room) {
    if (
      submitting ||
      submitLockRef.current ||
      !dataReady ||
      refreshing ||
      pendingRemovalRef.current
    ) {
      return;
    }

    setSuccess(null);

    setOperationError("");

    setSelectedCoolroom(room);

    setRemovalPreview(null);

    setDeleteModalOpen(true);

    await loadRemovalPreview(
      room.coolroomId
    );
  }

  // ===================================================
  // REFRESH REMOVAL PREVIEW
  //
  // Existing unresolved request information
  // must not be replaced during a retry.
  // ===================================================

  async function handleRefreshPreview() {
    if (
      !selectedCoolroom ||
      submitting ||
      submitLockRef.current ||
      pendingRemovalRef.current
    ) {
      return false;
    }

    return loadRemovalPreview(
      selectedCoolroom.coolroomId
    );
  }

  // ===================================================
  // CLOSE REMOVE COOLROOM MODAL
  // ===================================================

  function handleCloseDeleteModal() {
    if (
      submitting ||
      submitLockRef.current
    ) {
      return;
    }

    if (pendingRemovalRef.current) {
      const confirmed = window.confirm(
        "The previous removal operation may already have completed. " +
        "Check the coolroom removal history and actual inventory before abandoning it. " +
        "Do you want to close this unresolved operation?"
      );

      if (!confirmed) {
        return;
      }

      // Retain the pending payload even when
      // the modal is closed.

      setDeleteModalOpen(false);

      return;
    }

    previewVersionRef.current += 1;

    setDeleteModalOpen(false);

    setSelectedCoolroom(null);

    setRemovalPreview(null);

    setPreviewLoading(false);

    setOperationError("");
  }

  // ===================================================
  // RESUME UNRESOLVED REMOVAL
  // ===================================================

  function handleResumeRemoval() {
    if (
      !pendingRemovalRef.current ||
      submitting
    ) {
      return;
    }

    setDeleteModalOpen(true);
  }

  // ===================================================
  // DISCARD UNRESOLVED REMOVAL
  //
  // Only after verifying previous operations
  // and physical stock movements.
  // ===================================================

  function handleDiscardPendingRemoval() {
    if (
      submitting ||
      submitLockRef.current ||
      !pendingRemovalRef.current
    ) {
      return;
    }

    const confirmed = window.confirm(
      "Only discard this request after verifying the removal history, " +
      "current database stock and physical inventory. " +
      "Discarding it does not cancel a removal that the server has already completed. Continue?"
    );

    if (!confirmed) {
      return;
    }

    pendingRemovalRef.current = null;

    setPendingRemoval(null);

    setDeleteModalOpen(false);

    setSelectedCoolroom(null);

    setRemovalPreview(null);

    setOperationError("");

    setDataReady(false);

    void loadData();
  }

  // ===================================================
  // VALIDATE REMOVAL TRANSFER PLAN
  //
  // Existing validation preserved.
  //
  // Every positive source batch quantity must
  // be completely distributed.
  //
  // Backend performs final authoritative
  // validation within its transaction.
  // ===================================================

  function validateRemovalPlan(
    preview,
    transfers,
    sourceCoolroomId
  ) {
    if (
      !preview ||
      !Array.isArray(preview.stock) ||
      !Array.isArray(
        preview.destinationCoolrooms
      )
    ) {
      throw new Error(
        "Load the latest coolroom removal preview first."
      );
    }

    if (preview.canRemove === false) {
      throw new Error(
        preview.message ||
        "This coolroom cannot currently be removed."
      );
    }

    if (!Array.isArray(transfers)) {
      throw new Error(
        "Invalid stock relocation details."
      );
    }

    const requiredByBatch =
      new Map();

    // ===============================================
    // VALIDATE SOURCE BATCH QUANTITIES
    // ===============================================

    for (const item of preview.stock) {
      const batchId =
        Number(item.batchId);

      const quantity =
        Number(item.quantity);

      if (
        !Number.isSafeInteger(batchId) ||
        batchId <= 0 ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0
      ) {
        throw new Error(
          "The source coolroom contains invalid batch stock records."
        );
      }

      if (quantity === 0) {
        continue;
      }

      requiredByBatch.set(
        batchId,

        (
          requiredByBatch.get(batchId) ||
          0
        ) + quantity
      );
    }

    // ===============================================
    // VERIFY TOTAL SOURCE QUANTITY
    // ===============================================

    const requiredTotal =
      Array.from(
        requiredByBatch.values()
      ).reduce(
        (total, quantity) =>
          total + quantity,
        0
      );

    if (
      preview.totalQuantity != null &&
      Number(preview.totalQuantity) !==
        requiredTotal
    ) {
      throw new Error(
        "Coolroom stock totals do not match. Refresh the removal preview."
      );
    }

    // ===============================================
    // VALIDATE DESTINATION COOLROOMS
    // ===============================================

    const destinationIds = new Set(
      preview.destinationCoolrooms
        .filter(isActiveCoolroom)
        .map(
          (room) =>
            Number(room.coolroomId)
        )
    );

    destinationIds.delete(
      Number(sourceCoolroomId)
    );

    const assignedByBatch =
      new Map();

    const mergedTransfers =
      new Map();

    // ===============================================
    // VALIDATE INDIVIDUAL STOCK RELOCATIONS
    // ===============================================

    for (const item of transfers) {
      const batchId =
        Number(item.batchId);

      const destinationCoolroomId =
        Number(item.destinationCoolroomId);

      const quantity =
        Number(item.quantity);

      if (
        !requiredByBatch.has(batchId)
      ) {
        throw new Error(
          "A selected production batch does not belong to the source coolroom."
        );
      }

      if (
        !destinationIds.has(
          destinationCoolroomId
        )
      ) {
        throw new Error(
          "Select a valid active destination coolroom."
        );
      }

      if (
        !Number.isSafeInteger(quantity) ||
        quantity <= 0 ||
        quantity > 2147483647
      ) {
        throw new Error(
          "Each relocation quantity must be a positive whole number."
        );
      }

      const assigned =
        (
          assignedByBatch.get(batchId) ||
          0
        ) + quantity;

      if (
        assigned >
        requiredByBatch.get(batchId)
      ) {
        throw new Error(
          "The relocation plan exceeds the available quantity for a production batch."
        );
      }

      assignedByBatch.set(
        batchId,
        assigned
      );

      const key =
        `${batchId}:${destinationCoolroomId}`;

      const previous =
        mergedTransfers.get(key);

      mergedTransfers.set(key, {
        batchId,

        destinationCoolroomId,

        quantity:
          (previous?.quantity || 0) +
          quantity,
      });
    }

    // ===============================================
    // ENSURE EVERY BATCH IS COMPLETELY RELOCATED
    // ===============================================

    for (const [
      batchId,
      requiredQuantity,
    ] of requiredByBatch) {
      const assignedQuantity =
        assignedByBatch.get(batchId) ||
        0;

      if (
        assignedQuantity !==
        requiredQuantity
      ) {
        throw new Error(
          `All stock must be relocated before removal. ` +
          `Batch ID ${batchId} still has ` +
          `${requiredQuantity - assignedQuantity} unassigned units.`
        );
      }
    }

    return Array.from(
      mergedTransfers.values()
    );
  }

  // ===================================================
  // CONFIRM COOLROOM REMOVAL
  //
  // Factory Manager confirms physical relocation.
  //
  // All existing transactional safeguards,
  // operation UUIDs and retry behavior preserved.
  // ===================================================

  async function handleRemoveCoolroom(payload) {
    if (
      submitLockRef.current ||
      submitting
    ) {
      return false;
    }

    setOperationError("");

    let pending =
      pendingRemovalRef.current;

    // =================================================
    // PREPARE NEW REMOVAL REQUEST
    // =================================================

    if (!pending) {
      try {
        if (
          !selectedCoolroom ||
          !removalPreview ||
          previewLoading
        ) {
          throw new Error(
            "Select a coolroom and load its current stock first."
          );
        }

        if (
          payload?.physicallyConfirmed !== true
        ) {
          throw new Error(
            "Confirm the physical stock relocation before removing the coolroom."
          );
        }

        const coolroomId =
          Number(
            selectedCoolroom.coolroomId
          );

        if (
          !Number.isSafeInteger(coolroomId) ||
          coolroomId <= 0
        ) {
          throw new Error(
            "Invalid source coolroom."
          );
        }

        const transfers =
          validateRemovalPlan(
            removalPreview,

            payload.transfers,

            coolroomId
          );

        if (
          typeof globalThis.crypto
            ?.randomUUID !== "function"
        ) {
          throw new Error(
            "Secure operation key generation is unavailable. Use localhost or HTTPS."
          );
        }

        pending = {
          coolroomId,

          coolroomName:
            roomName(selectedCoolroom),

          payload: {
            operationKey:
              globalThis.crypto.randomUUID(),

            physicallyConfirmed: true,

            transfers,
          },
        };

        pendingRemovalRef.current =
          pending;

        setPendingRemoval(pending);

      } catch (err) {
        setOperationError(
          errorMessage(
            err,
            "Invalid coolroom removal request."
          )
        );

        return false;
      }
    }

    // =================================================
    // SUBMIT OR RETRY ORIGINAL REMOVAL REQUEST
    // =================================================

    submitLockRef.current = true;

    setSubmitting(true);

    setSuccess(null);

    try {
      const result =
        await removeCoolroom(
          pending.coolroomId,

          pending.payload
        );

      if (mountedRef.current) {
        const relocatedQuantity =
          pending.payload.transfers.reduce(
            (total, item) =>
              total + item.quantity,
            0
          );

        setSuccess({
          type: "removed",

          title:
            "Coolroom removed successfully",

          message:
            relocatedQuantity > 0
              ? `${pending.coolroomName} has been removed after relocating ${formatQuantity(relocatedQuantity)} units of stock.`
              : `${pending.coolroomName} has been removed. No stock relocation was required.`,

          result,
        });

        pendingRemovalRef.current =
          null;

        setPendingRemoval(null);

        setDeleteModalOpen(false);

        setSelectedCoolroom(null);

        setRemovalPreview(null);

        setActiveTab("management");

        await refreshAfterChange();
      }

      return true;

    } catch (err) {
      if (mountedRef.current) {
        setOperationError(
          errorMessage(
            err,
            "Unable to confirm coolroom removal."
          )
        );
      }

      // Preserve the same operation key and
      // payload for a safe retry.

      return false;

    } finally {
      submitLockRef.current = false;

      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  }

  // ===================================================
  // MAIN LOADING SCREEN
  // ===================================================

  if (loading) {
    return (
      <div
        className={`${CARD_CLASS} flex min-h-[350px] items-center justify-center p-8`}
      >
        <div className="text-center">

          <Loader2
            size={36}
            className="mx-auto mb-4 animate-spin text-blue-600"
          />

          <p className="font-semibold text-gray-800">
            Loading coolroom management...
          </p>

          <p className="mt-2 text-sm text-gray-500">
            Retrieving registered coolrooms and
            current batch-based inventory.
          </p>

        </div>
      </div>
    );
  }

  // ===================================================
  // SUMMARY CARDS
  //
  // Existing summary cards and styling preserved.
  // ===================================================

  const summaryCards = [
    {
      label: "Active Coolrooms",

      value: activeCoolrooms.length,

      icon: Warehouse,

      iconClass:
        "bg-blue-100 text-blue-700",
    },

    {
      label: "Total Stored Units",

      value: totalQuantity,

      icon: Boxes,

      iconClass:
        "bg-indigo-100 text-indigo-700",
    },

    {
      label: "Empty Coolrooms",

      value: emptyCoolroomCount,

      icon: PackageOpen,

      iconClass:
        "bg-green-100 text-green-700",
    },

    {
      label: "Loaded Removal Records",

      value: removalHistory.length,

      icon: History,

      iconClass:
        "bg-gray-100 text-gray-700",
    },
  ];

  // ===================================================
  // MANAGEMENT TABS
  //
  // Manage Coolrooms is presented first.
  //
  // Operational stock information remains available
  // inside this management component.
  //
  // The separate Coolroom Stock Overview dashboard
  // section belongs to Administrator.
  // ===================================================

  const tabs = [
    {
      id: "management",

      label: "Manage Coolrooms",

      icon: Warehouse,
    },

    {
      id: "stock",

      label: "Stock Overview",

      icon: Snowflake,
    },

    {
      id: "history",

      label: "Relocation & Removal History",

      icon: ClipboardList,
    },
  ];

  const managementDisabled =
    !dataReady ||
    refreshing ||
    submitting ||
    Boolean(pendingRemoval);

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <div className="space-y-6">

      {/* ===============================================
          FACTORY MANAGER COOLROOM MANAGEMENT HEADER
          =============================================== */}

      <div className={`${CARD_CLASS} p-5 sm:p-6`}>

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

          <div className="flex items-start gap-3">

            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">

              <Warehouse size={28} />

            </div>

            <div>

              <h3 className="text-xl font-bold text-gray-900">
                Factory Coolroom Management
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Manage factory coolrooms, monitor
                existing inventory and relocate
                stock safely when removing coolrooms.
              </p>

              {lastUpdated && (
                <p className="mt-2 text-xs text-gray-400">

                  Last updated:{" "}

                  {formatDateTime(
                    lastUpdated
                  )}

                </p>
              )}

            </div>

          </div>

          <div className="flex flex-wrap items-center gap-3">

            <button
              type="button"
              onClick={handleRefresh}
              disabled={
                refreshing ||
                submitting
              }
              className={SECONDARY_BUTTON}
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
                : "Refresh Data"}

            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              disabled={managementDisabled}
              className={PRIMARY_BUTTON}
            >

              <Plus size={18} />

              Create Coolroom

            </button>

          </div>

        </div>

      </div>

      {/* ===============================================
          UPDATED FACTORY MANAGER PERMISSION INFORMATION
          =============================================== */}

      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">

        <ShieldCheck
          size={22}
          className="mt-0.5 shrink-0"
        />

        <div>

          <p className="text-sm font-semibold">
            Factory Manager Coolroom Management
          </p>

          <p className="mt-1 text-sm">
            Only Factory Managers can create or remove
            coolrooms and relocate existing stock
            between coolrooms during removal.
          </p>

          <p className="mt-2 text-sm">
            Administrators retain responsibility for
            production batch registration, finished
            product allocation and the dedicated
            read-only Coolroom Stock Overview.
          </p>

          <p className="mt-2 text-xs">
            Operational stock information remains
            available here for safe coolroom management.
            Existing delivery vehicle replenishment
            functionality remains unchanged.
          </p>

        </div>

      </div>

      {/* ===============================================
          DATA LOADING ERROR
          =============================================== */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
        >

          <AlertCircle
            size={21}
            className="mt-0.5 shrink-0"
          />

          <div>

            <p className="font-semibold">
              Unable to refresh coolroom data
            </p>

            <p className="mt-1 text-sm">
              {error}
            </p>

            <p className="mt-1 text-sm">
              Displayed inventory may be outdated.
              Refresh the data before creating or
              removing coolrooms.
            </p>

          </div>

        </div>
      )}

      {/* ===============================================
          UNEXPECTED INVENTORY WARNING
          =============================================== */}

      {unexpectedStock.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"
        >

          <AlertTriangle
            size={21}
            className="shrink-0"
          />

          <div>

            <p className="font-semibold">
              Inventory verification required
            </p>

            <p className="mt-1 text-sm">
              Stock records were returned for an
              inactive or unknown coolroom.
              Verify these records in the backend
              before performing further removals.
            </p>

          </div>

        </div>
      )}

      {/* ===============================================
          SUCCESS MESSAGE
          =============================================== */}

      {success && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800"
        >

          <CheckCircle2
            size={23}
            className="mt-0.5 shrink-0"
          />

          <div className="flex-1">

            <p className="font-semibold">
              {success.title}
            </p>

            <p className="mt-1 text-sm">
              {success.message}
            </p>

            {success.type === "removed" && (
              <p className="mt-2 text-xs">
                Original batch identities,
                manufacturing dates, expiry dates
                and historical records are preserved.
              </p>
            )}

          </div>

          <button
            type="button"
            onClick={() =>
              setSuccess(null)
            }
            className="text-sm font-semibold hover:underline"
          >
            Dismiss
          </button>

        </div>
      )}

      {/* ===============================================
          UNRESOLVED REMOVAL REQUEST
          =============================================== */}

      {pendingRemoval && !submitting && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">

          <div className="flex items-start gap-3">

            <AlertTriangle
              size={22}
              className="shrink-0"
            />

            <div className="min-w-0 flex-1">

              <p className="font-semibold">
                Previous coolroom removal requires verification
              </p>

              <p className="mt-1 text-sm">

                The removal of{" "}

                {pendingRemoval.coolroomName}

                {" "}has an unresolved response.
                Retry the same operation or verify
                the removal history before abandoning it.

              </p>

              <p className="mt-2 break-all text-xs">

                Operation reference:{" "}

                {pendingRemoval.payload.operationKey}

              </p>

              <div className="mt-4 flex flex-wrap gap-2">

                <button
                  type="button"
                  onClick={handleResumeRemoval}
                  className={PRIMARY_BUTTON}
                >
                  Resume Removal
                </button>

                <button
                  type="button"
                  onClick={
                    handleDiscardPendingRemoval
                  }
                  className={SECONDARY_BUTTON}
                >
                  Discard After Verification
                </button>

              </div>

            </div>

          </div>

        </div>
      )}

      {/* ===============================================
          SUMMARY CARDS
          =============================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className={`${CARD_CLASS} p-5`}
            >

              <div className="flex items-start justify-between gap-3">

                <div>

                  <p className="text-sm font-medium text-gray-500">
                    {card.label}
                  </p>

                  <p className="mt-2 text-3xl font-bold text-gray-900">

                    {formatQuantity(
                      card.value
                    )}

                  </p>

                </div>

                <div className={`rounded-xl p-3 ${card.iconClass}`}>

                  <Icon size={22} />

                </div>

              </div>

            </div>
          );
        })}

      </div>

      {/* ===============================================
          COOLROOM MANAGEMENT NAVIGATION
          =============================================== */}

      <div className="flex flex-wrap gap-2 rounded-xl border border-gray-200 bg-white p-2 shadow-sm">

        {tabs.map((tab) => {
          const Icon = tab.icon;

          const selected =
            activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={selected}
              disabled={submitting}
              onClick={() =>
                setActiveTab(tab.id)
              }
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                selected
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >

              <Icon size={18} />

              {tab.label}

            </button>
          );
        })}

      </div>

      {/* ===============================================
          OPERATIONAL COOLROOM STOCK

          Existing shared component retained.

          Stock is supplied by authorized Factory Manager
          operational endpoints rather than the Admin
          Product Allocation API.
          =============================================== */}

      {activeTab === "stock" && (
        <CoolroomStockOverview
          coolrooms={activeCoolrooms}
          stock={activeStock}
          refreshing={
            refreshing ||
            submitting
          }
          onRefresh={handleRefresh}
        />
      )}

      {/* ===============================================
          MANAGE COOLROOMS
          =============================================== */}

      {activeTab === "management" && (
        <div className="space-y-6">

          {/* MANAGEMENT INFORMATION */}

          <div className={`${CARD_CLASS} p-5`}>

            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

              <div className="flex items-start gap-3">

                <div className="rounded-xl bg-blue-100 p-3 text-blue-700">

                  <Warehouse size={23} />

                </div>

                <div>

                  <h4 className="text-lg font-bold text-gray-900">
                    Registered Factory Coolrooms
                  </h4>

                  <p className="mt-1 text-sm text-gray-500">
                    Create new empty coolrooms or
                    remove existing coolrooms after
                    accounting for their entire stock.
                  </p>

                </div>

              </div>

              <button
                type="button"
                onClick={handleOpenCreateModal}
                disabled={managementDisabled}
                className={PRIMARY_BUTTON}
              >

                <Plus size={18} />

                Add New Coolroom

              </button>

            </div>

          </div>

          {/* ACTIVE COOLROOMS */}

          {roomSummaries.length === 0 ? (

            <div className={`${CARD_CLASS} p-12 text-center`}>

              <Warehouse
                size={42}
                className="mx-auto mb-4 text-gray-300"
              />

              <p className="font-semibold text-gray-700">
                No active coolrooms available
              </p>

              <p className="mt-2 text-sm text-gray-500">
                Create a coolroom before allocating
                manufactured products.
              </p>

              <button
                type="button"
                onClick={handleOpenCreateModal}
                disabled={managementDisabled}
                className={`${PRIMARY_BUTTON} mt-5`}
              >

                <Plus size={17} />

                Create Coolroom

              </button>

            </div>

          ) : (

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">

              {roomSummaries.map((room) => (
                <div
                  key={room.coolroomId}
                  className={`${CARD_CLASS} flex flex-col p-5`}
                >

                  {/* COOLROOM HEADER */}

                  <div className="flex items-start justify-between gap-3">

                    <div className="flex min-w-0 items-center gap-3">

                      <div className="rounded-xl bg-blue-100 p-3 text-blue-700">

                        <Snowflake size={26} />

                      </div>

                      <div className="min-w-0">

                        <h4 className="break-words font-bold text-gray-900">

                          {roomName(room)}

                        </h4>

                        <p className="mt-1 text-xs text-gray-500">

                          {room.coolroomCode ||
                            `ID: ${room.coolroomId}`}

                        </p>

                      </div>

                    </div>

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        room.quantity > 0
                          ? "bg-blue-100 text-blue-700"
                          : "bg-green-100 text-green-700"
                      }`}
                    >

                      {room.quantity > 0
                        ? "Stock Stored"
                        : "Empty"}

                    </span>

                  </div>

                  {/* OPTIONAL DESCRIPTION */}

                  {room.description && (
                    <p className="mt-4 break-words text-sm text-gray-500">

                      {room.description}

                    </p>
                  )}

                  {/* CURRENT QUANTITY */}

                  <div className="mt-5">

                    <p className="text-sm text-gray-500">
                      Current Stock Quantity
                    </p>

                    <p className="mt-1 text-3xl font-bold text-gray-900">

                      {formatQuantity(
                        room.quantity
                      )}

                      <span className="ml-2 text-sm font-medium text-gray-500">
                        units
                      </span>

                    </p>

                  </div>

                  {/* PRODUCT VARIANT AND BATCH COUNTS */}

                  <div className="mt-4 grid grid-cols-2 gap-3">

                    <div className="rounded-lg bg-gray-50 p-3">

                      <p className="text-xs text-gray-500">
                        Product Variants
                      </p>

                      <p className="mt-1 font-bold text-gray-800">

                        {formatQuantity(
                          room.variantCount
                        )}

                      </p>

                    </div>

                    <div className="rounded-lg bg-gray-50 p-3">

                      <p className="text-xs text-gray-500">
                        Batch Stock Records
                      </p>

                      <p className="mt-1 font-bold text-gray-800">

                        {formatQuantity(
                          room.batchCount
                        )}

                      </p>

                    </div>

                  </div>

                  {/* EXPIRED STOCK WARNING */}

                  {room.expiredQuantity > 0 && (
                    <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700">

                      <AlertTriangle
                        size={16}
                        className="shrink-0"
                      />

                      {formatQuantity(
                        room.expiredQuantity
                      )}

                      {" "}expired units

                    </div>
                  )}

                  {/* CREATED DATE */}

                  {room.createdAt && (
                    <p className="mt-4 text-xs text-gray-500">

                      Registered:{" "}

                      {formatDateTime(
                        room.createdAt
                      )}

                    </p>
                  )}

                  {/* REMOVAL INFORMATION */}

                  <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-3">

                    {room.quantity > 0 ? (

                      <div className="flex items-start gap-2">

                        <ArrowRightLeft
                          size={17}
                          className="mt-0.5 shrink-0 text-blue-600"
                        />

                        <p className="text-xs leading-relaxed text-gray-600">
                          All stored products must be
                          relocated to other active
                          coolrooms before this
                          coolroom can be removed.
                        </p>

                      </div>

                    ) : (

                      <div className="flex items-start gap-2">

                        <CheckCircle2
                          size={17}
                          className="mt-0.5 shrink-0 text-green-600"
                        />

                        <p className="text-xs leading-relaxed text-gray-600">
                          This coolroom is empty.
                          No stock relocation is
                          currently required.
                        </p>

                      </div>

                    )}

                  </div>

                  {/* REMOVE COOLROOM BUTTON */}

                  <div className="mt-auto pt-5">

                    <button
                      type="button"
                      disabled={
                        managementDisabled ||
                        unexpectedStock.length > 0
                      }
                      onClick={() =>
                        handleOpenDeleteModal(
                          room
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >

                      <Trash2 size={17} />

                      {room.quantity > 0
                        ? "Relocate Stock & Remove"
                        : "Remove Empty Coolroom"}

                    </button>

                  </div>

                </div>
              ))}

            </div>

          )}

          {/* INACTIVE COOLROOM RECORDS */}

          {inactiveCoolrooms.length > 0 && (
            <div className={`${CARD_CLASS} overflow-hidden`}>

              <div className="border-b border-gray-200 p-5">

                <div className="flex items-center gap-2">

                  <History
                    size={20}
                    className="text-gray-600"
                  />

                  <h4 className="font-bold text-gray-900">
                    Removed Coolrooms
                  </h4>

                </div>

                <p className="mt-2 text-sm text-gray-500">
                  Historical coolroom records are
                  preserved for auditing and existing
                  inventory references.
                </p>

              </div>

              <div className="overflow-x-auto">

                <table className="w-full min-w-[650px] text-left text-sm">

                  <thead className="bg-gray-50 text-xs uppercase text-gray-600">

                    <tr>

                      <th className="px-4 py-4">
                        Coolroom
                      </th>

                      <th className="px-4 py-4">
                        Coolroom Code
                      </th>

                      <th className="px-4 py-4">
                        Removed At
                      </th>

                      <th className="px-4 py-4">
                        Removed By
                      </th>

                      <th className="px-4 py-4">
                        Status
                      </th>

                    </tr>

                  </thead>

                  <tbody className="divide-y divide-gray-100">

                    {inactiveCoolrooms.map(
                      (room) => (
                        <tr
                          key={room.coolroomId}
                          className="hover:bg-gray-50"
                        >

                          <td className="px-4 py-4 font-semibold text-gray-800">

                            {roomName(room)}

                          </td>

                          <td className="px-4 py-4 text-gray-600">

                            {room.coolroomCode ||
                              "—"}

                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-gray-600">

                            {formatDateTime(
                              room.deactivatedAt
                            )}

                          </td>

                          <td className="px-4 py-4 text-gray-600">

                            {room.deactivatedBy ||
                              "—"}

                          </td>

                          <td className="px-4 py-4">

                            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
                              Removed
                            </span>

                          </td>

                        </tr>
                      )
                    )}

                  </tbody>

                </table>

              </div>

            </div>
          )}

          {/* INVENTORY PRESERVATION INFORMATION */}

          <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 text-gray-600">

            <Info
              size={20}
              className="shrink-0 text-blue-600"
            />

            <p className="text-sm leading-relaxed">
              Coolroom removal uses soft deletion.
              Existing production batches and
              historical allocation records are
              preserved. Relocating products
              between coolrooms does not manufacture
              additional products or change their
              original batch quantities.
            </p>

          </div>

        </div>
      )}

      {/* ===============================================
          RELOCATION AND REMOVAL HISTORY
          =============================================== */}

      {activeTab === "history" && (
        <CoolroomTransferHistory
          transfers={transferHistory}
          removals={removalHistory}
          refreshing={
            refreshing ||
            submitting
          }
          onRefresh={handleRefresh}
        />
      )}

      {/* ===============================================
          CREATE COOLROOM MODAL
          =============================================== */}

      {createModalOpen && (
        <CreateCoolroomModal
          open={createModalOpen}
          coolrooms={coolrooms}
          submitting={submitting}
          error={operationError}
          onClose={handleCloseCreateModal}
          onSubmit={handleCreateCoolroom}
        />
      )}

      {/* ===============================================
          REMOVE COOLROOM MODAL

          Existing stock relocation interface and
          pending removal retry support preserved.
          =============================================== */}

      {deleteModalOpen && selectedCoolroom && (
        <DeleteCoolroomModal
          open={deleteModalOpen}
          coolroom={selectedCoolroom}
          preview={removalPreview}
          loading={previewLoading}
          submitting={submitting}
          error={operationError}
          pendingRequest={
            pendingRemoval?.payload ||
            null
          }
          onRefreshPreview={
            handleRefreshPreview
          }
          onClose={
            handleCloseDeleteModal
          }
          onSubmit={
            handleRemoveCoolroom
          }
        />
      )}

    </div>
  );
}