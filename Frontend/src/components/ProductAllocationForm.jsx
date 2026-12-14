
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  PackagePlus,
  PackageCheck,
  Snowflake,
  CalendarDays,
  AlertCircle,
  Info,
  Loader2,
  RotateCcw,
} from "lucide-react";

// =====================================================
// CONSTANTS
// =====================================================

const MAX_QUANTITY = 10000;

const EMPTY_ARRAY = [];

const INPUT_CLASS =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-3 text-sm text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-gray-100";

// =====================================================
// HELPERS
// =====================================================

function formatQuantity(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "—";
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString("en-LK")
    : "—";
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = String(value).slice(0, 10);

  const match = date.match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (!match) {
    return String(value);
  }

  return `${match[3]}/${match[2]}/${match[1]}`;
}

function validId(value) {
  const id = Number(value);

  return (
    Number.isSafeInteger(id) &&
    id > 0
  );
}

// =====================================================
// COOLROOM HELPERS
//
// Supports both existing Product Allocation API
// responses and Admin Coolroom Management responses.
// =====================================================

function getRoomId(room) {
  return (
    room?.coolroomId ??
    room?.id ??
    null
  );
}

function getRoomName(room) {
  return (
    room?.coolroomName ||
    room?.name ||
    (
      getRoomId(room) != null
        ? `Coolroom ${getRoomId(room)}`
        : "Unknown Coolroom"
    )
  );
}

// =====================================================
// CHECK WHETHER COOLROOM HAS BEEN REMOVED
// =====================================================

function isRemovedRoom(room) {
  if (!room) {
    return false;
  }

  const status = String(
    room.status || ""
  )
    .trim()
    .toUpperCase();

  return (
    room.removedAt != null ||
    room.removed_at != null ||
    room.deletedAt != null ||
    room.deleted_at != null ||

    room.removed === true ||
    room.removed === "true" ||

    room.deleted === true ||
    room.deleted === "true" ||

    status === "REMOVED" ||
    status === "DELETED"
  );
}

// =====================================================
// CHECK ACTIVE DESTINATION COOLROOM
//
// Removed, deleted, disabled and inactive rooms
// cannot be selected for new product allocations.
//
// Existing allocation endpoints may return only
// active rooms without an explicit status field.
// =====================================================

function isActiveRoom(room) {
  if (
    !room ||
    !validId(getRoomId(room)) ||
    isRemovedRoom(room)
  ) {
    return false;
  }

  const status = String(
    room.status || ""
  )
    .trim()
    .toUpperCase();

  if (
    room.active === false ||
    room.active === "false" ||

    room.isActive === false ||
    room.isActive === "false" ||

    room.is_active === false ||
    room.is_active === "false" ||

    room.enabled === false ||
    room.enabled === "false"
  ) {
    return false;
  }

  if (
    status === "INACTIVE" ||
    status === "DISABLED" ||
    status === "CLOSED" ||
    status === "REMOVED" ||
    status === "DELETED"
  ) {
    return false;
  }

  return true;
}

// =====================================================
// GET CURRENT COOLROOM STOCK QUANTITY
//
// Missing quantities remain unknown.
//
// Do not assume that a missing total means an empty
// coolroom.
// =====================================================

function getRoomStockQuantity(room) {
  if (!room) {
    return null;
  }

  const value =
    room.totalQuantity ??
    room.currentQuantity ??
    room.stockQuantity ??
    null;

  if (
    value === null ||
    value === undefined ||
    value === ""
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

// =====================================================
// GET AVAILABLE PRODUCTION QUANTITY
//
// Supports the existing availableQuantity field
// and the new unallocatedQuantity field.
//
// Missing quantities are not initialized using
// original manufactured quantities.
// =====================================================

function getAvailableQuantity(batch) {
  if (!batch) {
    return 0;
  }

  const value =
    batch.availableQuantity ??
    batch.unallocatedQuantity;

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return 0;
  }

  const quantity = Number(value);

  return (
    Number.isSafeInteger(quantity) &&
    quantity > 0
  )
    ? quantity
    : 0;
}

// =====================================================
// INITIAL FORM
//
// Batch numbers and production dates are registered
// separately under Batch Number Management.
//
// This form only references an existing batch ID.
// =====================================================

const INITIAL_FORM = {
  productId: "",
  flavour: "",
  batchId: "",
  quantity: "",
  coolroomId: "",
  physicallyConfirmed: false,
};

// =====================================================
// MAIN PRODUCT ALLOCATION FORM
// =====================================================

export default function ProductAllocationForm({
  products = EMPTY_ARRAY,
  batches = EMPTY_ARRAY,
  coolrooms = EMPTY_ARRAY,
  submitting = false,
  disabled = false,
  error = "",
  onSubmit,
}) {
  const [form, setForm] =
    useState(INITIAL_FORM);

  const [validationError, setValidationError] =
    useState("");

  const [localSubmitting, setLocalSubmitting] =
    useState(false);

  // ===================================================
  // SAFE REQUEST RETRY MANAGEMENT
  //
  // Preserve the exact request and UUID if the
  // response is unsuccessful or interrupted.
  // ===================================================

  const pendingRequestRef = useRef(null);

  const localSubmitLock = useRef(false);

  const [pendingRequest, setPendingRequest] =
    useState(null);

  // Retain display information for a pending request
  // even if a refresh removes the batch or coolroom
  // from the available options.

  const [pendingDetails, setPendingDetails] =
    useState(null);

  // ===================================================
  // VALIDATE INCOMING COLLECTIONS
  // ===================================================

  const validProducts = Array.isArray(products)
    ? products
    : EMPTY_ARRAY;

  const validBatches = Array.isArray(batches)
    ? batches
    : EMPTY_ARRAY;

  const validCoolrooms = Array.isArray(coolrooms)
    ? coolrooms
    : EMPTY_ARRAY;

  const isSubmitting =
    submitting || localSubmitting;

  // ===================================================
  // ACTIVE DESTINATION COOLROOM OPTIONS
  //
  // Newly created active coolrooms appear after
  // receiving the updated coolroom list.
  //
  // Removed or inactive rooms are excluded.
  //
  // Existing inventory in removed/inactive rooms
  // remains visible through CoolroomStockOverview,
  // but these rooms cannot receive new allocations.
  // ===================================================

  const activeCoolroomOptions = useMemo(() => {
    const unique = new Map();

    for (const room of validCoolrooms) {
      if (
        !room ||
        !validId(getRoomId(room))
      ) {
        continue;
      }

      const id = String(
        Number(getRoomId(room))
      );

      unique.set(id, {
        ...room,

        coolroomId: Number(id),

        coolroomName:
          getRoomName(room),

        totalQuantity:
          getRoomStockQuantity(room),
      });
    }

    return Array.from(unique.values())
      .filter(isActiveRoom)
      .sort((a, b) =>
        a.coolroomName.localeCompare(
          b.coolroomName,
          undefined,
          { numeric: true }
        )
      );
  }, [validCoolrooms]);

  // ===================================================
  // UNIQUE PRODUCT OPTIONS
  // ===================================================

  const productOptions = useMemo(() => {
    const unique = new Map();

    for (const item of validProducts) {
      if (!item) {
        continue;
      }

      const id = String(
        item.productId ?? ""
      );

      if (!id || unique.has(id)) {
        continue;
      }

      unique.set(id, {
        id,

        name: String(
          item.productName || id
        ),

        size: item.size || "",
      });
    }

    return Array.from(unique.values()).sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id)
    );
  }, [validProducts]);

  // ===================================================
  // AVAILABLE FLAVOURS FOR SELECTED PRODUCT
  // ===================================================

  const flavourOptions = useMemo(() => {
    return Array.from(
      new Set(
        validProducts
          .filter(
            (item) =>
              item &&
              String(item.productId) ===
                form.productId
          )
          .map((item) => item.flavour)
          .filter(Boolean)
      )
    ).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [
    validProducts,
    form.productId,
  ]);

  // ===================================================
  // AVAILABLE REGISTERED PRODUCTION BATCHES
  //
  // Only matching product/flavour combinations
  // with positive available quantities are shown.
  //
  // The backend performs expiry, manufacturing
  // date and production eligibility validation.
  // ===================================================

  const batchOptions = useMemo(() => {
    return validBatches.filter(
      (batch) =>
        batch &&
        String(batch.productId) ===
          form.productId &&
        batch.flavour === form.flavour &&
        getAvailableQuantity(batch) > 0
    );
  }, [
    validBatches,
    form.productId,
    form.flavour,
  ]);

  // ===================================================
  // CURRENTLY SELECTED PRODUCT
  // ===================================================

  const selectedProduct = useMemo(() => {
    return productOptions.find(
      (product) =>
        product.id === form.productId
    );
  }, [
    productOptions,
    form.productId,
  ]);

  // ===================================================
  // CURRENTLY SELECTED BATCH
  // ===================================================

  const selectedBatch = useMemo(() => {
    return batchOptions.find(
      (batch) =>
        String(batch.batchId) ===
        form.batchId
    );
  }, [
    batchOptions,
    form.batchId,
  ]);

  // ===================================================
  // CURRENTLY SELECTED ACTIVE COOLROOM
  //
  // Selection must exist in the current active
  // destination list.
  //
  // Removed or inactive coolrooms are not considered
  // valid selections.
  // ===================================================

  const selectedCoolroom = useMemo(() => {
    return activeCoolroomOptions.find(
      (room) =>
        String(room.coolroomId) ===
        form.coolroomId
    );
  }, [
    activeCoolroomOptions,
    form.coolroomId,
  ]);

  // ===================================================
  // PREVIOUSLY SELECTED COOLROOM INFORMATION
  //
  // Used to display the original room name when
  // the selected destination becomes unavailable.
  // ===================================================

  const previousCoolroom = useMemo(() => {
    return validCoolrooms.find(
      (room) =>
        room &&
        getRoomId(room) != null &&
        String(
          Number(getRoomId(room))
        ) === form.coolroomId
    );
  }, [
    validCoolrooms,
    form.coolroomId,
  ]);

  const lastSelectedCoolroomNameRef =
    useRef(null);

  useEffect(() => {
    if (selectedCoolroom) {
      lastSelectedCoolroomNameRef.current = {
        id: String(
          selectedCoolroom.coolroomId
        ),

        name:
          selectedCoolroom.coolroomName,
      };
    }
  }, [selectedCoolroom]);

  // ===================================================
  // CHECK UNAVAILABLE COOLROOM SELECTION
  // ===================================================

  const unavailableCoolroomSelected =
    Boolean(form.coolroomId) &&
    !selectedCoolroom;

  // ===================================================
  // INVALIDATE PHYSICAL CONFIRMATION
  //
  // If a selected room is removed, disabled or
  // otherwise unavailable after a data refresh,
  // the previous physical confirmation is cleared.
  //
  // A new destination must be selected and
  // physically confirmed again.
  //
  // Pending requests are never modified.
  // ===================================================

  useEffect(() => {
    if (
      disabled ||
      isSubmitting ||
      pendingRequest ||
      !unavailableCoolroomSelected
    ) {
      return;
    }

    setForm((previous) => {
      if (!previous.physicallyConfirmed) {
        return previous;
      }

      return {
        ...previous,

        physicallyConfirmed: false,
      };
    });
  }, [
    disabled,
    isSubmitting,
    pendingRequest,
    unavailableCoolroomSelected,
  ]);

  // ===================================================
  // ORIGINAL MANUFACTURED QUANTITY
  //
  // This value remains unchanged during allocation.
  // Historical missing quantities remain unknown.
  // ===================================================

  const manufacturedQuantity =
    selectedBatch?.manufacturedQuantity ??
    null;

  // ===================================================
  // AVAILABLE UNALLOCATED QUANTITY
  // ===================================================

  const availableQuantity =
    getAvailableQuantity(selectedBatch);

  const requestedQuantity = Number(
    form.quantity
  );

  const remainingQuantity = Math.max(
    0,

    availableQuantity -
      (
        Number.isFinite(requestedQuantity)
          ? requestedQuantity
          : 0
      )
  );

  const maximumAllowed = Math.min(
    availableQuantity,
    MAX_QUANTITY
  );

  // ===================================================
  // CURRENT DESTINATION STOCK
  //
  // Unknown stock quantities remain unknown.
  // ===================================================

  const currentCoolroomQuantity =
    getRoomStockQuantity(selectedCoolroom);

  const formLocked =
    disabled ||
    isSubmitting ||
    Boolean(pendingRequest);

  // ===================================================
  // PRODUCT CHANGE
  // ===================================================

  function handleProductChange(event) {
    if (formLocked) {
      return;
    }

    const productId = event.target.value;

    setForm((previous) => ({
      ...previous,

      productId,

      flavour: "",

      batchId: "",

      quantity: "",

      physicallyConfirmed: false,
    }));

    setValidationError("");
  }

  // ===================================================
  // FLAVOUR CHANGE
  // ===================================================

  function handleFlavourChange(event) {
    if (formLocked) {
      return;
    }

    const flavour = event.target.value;

    setForm((previous) => ({
      ...previous,

      flavour,

      batchId: "",

      quantity: "",

      physicallyConfirmed: false,
    }));

    setValidationError("");
  }

  // ===================================================
  // BATCH CHANGE
  // ===================================================

  function handleBatchChange(event) {
    if (formLocked) {
      return;
    }

    const batchId = event.target.value;

    setForm((previous) => ({
      ...previous,

      batchId,

      quantity: "",

      physicallyConfirmed: false,
    }));

    setValidationError("");
  }

  // ===================================================
  // QUANTITY CHANGE
  // ===================================================

  function handleQuantityChange(event) {
    if (formLocked) {
      return;
    }

    setForm((previous) => ({
      ...previous,

      quantity: event.target.value,

      physicallyConfirmed: false,
    }));

    setValidationError("");
  }

  // ===================================================
  // COOLROOM CHANGE
  //
  // A new destination requires a new physical
  // transfer confirmation.
  // ===================================================

  function handleCoolroomChange(event) {
    if (formLocked) {
      return;
    }

    const coolroomId =
      event.target.value;

    if (
      coolroomId &&
      !activeCoolroomOptions.some(
        (room) =>
          String(room.coolroomId) ===
          coolroomId
      )
    ) {
      setValidationError(
        "The selected coolroom is no longer available for new allocations."
      );

      return;
    }

    setForm((previous) => ({
      ...previous,

      coolroomId,

      physicallyConfirmed: false,
    }));

    setValidationError("");
  }

  // ===================================================
  // VALIDATE MANUAL ALLOCATION
  // ===================================================

  function validateForm() {
    if (
      !form.productId ||
      !selectedProduct
    ) {
      return "Please select a valid product.";
    }

    if (
      !form.flavour ||
      !flavourOptions.includes(
        form.flavour
      )
    ) {
      return "Please select a valid product flavour.";
    }

    if (
      !validId(form.batchId) ||
      !selectedBatch
    ) {
      return (
        "Please select an available registered production batch. " +
        "New batches must be registered through Batch Number Management."
      );
    }

    if (
      !Number.isSafeInteger(
        availableQuantity
      ) ||
      availableQuantity <= 0
    ) {
      return "No unallocated production stock is available.";
    }

    if (
      !/^\d+$/.test(
        form.quantity.trim()
      ) ||
      !Number.isSafeInteger(
        requestedQuantity
      ) ||
      requestedQuantity <= 0
    ) {
      return "Please enter a valid positive whole number.";
    }

    if (
      requestedQuantity > MAX_QUANTITY
    ) {
      return `Quantity cannot exceed ${MAX_QUANTITY} units.`;
    }

    if (
      requestedQuantity >
      availableQuantity
    ) {
      return (
        `Insufficient available stock. Only ` +
        `${availableQuantity} units are available.`
      );
    }

    // Check whether any active coolrooms exist.

    if (activeCoolroomOptions.length === 0) {
      return (
        "No active destination coolrooms are available. " +
        "Register or activate a coolroom before allocating products."
      );
    }

    // Reject unavailable or removed destinations.

    if (
      !validId(form.coolroomId) ||
      !selectedCoolroom ||
      !isActiveRoom(selectedCoolroom)
    ) {
      return (
        "Please select a valid active destination coolroom. " +
        "Removed or inactive coolrooms cannot receive new allocations."
      );
    }

    if (!form.physicallyConfirmed) {
      return (
        "Confirm that the products have physically " +
        "been placed in the selected coolroom."
      );
    }

    return "";
  }

  // ===================================================
  // FORM VALIDITY
  // ===================================================

  const canSubmit =
    !formLocked &&
    typeof onSubmit === "function" &&
    validateForm() === "";

  // ===================================================
  // CONFIRM ALLOCATION
  //
  // Existing backend request structure preserved.
  //
  // No batch number or dates are submitted again.
  //
  // Every new allocation receives a unique UUID.
  // ===================================================

  async function handleSubmit(event) {
    event.preventDefault();

    if (
      isSubmitting ||
      localSubmitLock.current
    ) {
      return;
    }

    setValidationError("");

    if (
      typeof onSubmit !== "function"
    ) {
      setValidationError(
        "Allocation submission is unavailable."
      );

      return;
    }

    let payload =
      pendingRequestRef.current;

    // -------------------------------------------------
    // NEW ALLOCATION REQUEST
    // -------------------------------------------------

    if (!payload) {
      if (disabled) {
        setValidationError(
          "Refresh the latest production and coolroom data first."
        );

        return;
      }

      const message = validateForm();

      if (message) {
        setValidationError(message);

        return;
      }

      if (
        typeof globalThis.crypto
          ?.randomUUID !== "function"
      ) {
        setValidationError(
          "Secure request generation is unavailable. Open the application using localhost or HTTPS."
        );

        return;
      }

      // Existing backend payload remains unchanged.

      payload = {
        requestKey:
          globalThis.crypto.randomUUID(),

        batchId: Number(form.batchId),

        productId: form.productId,

        flavour: form.flavour,

        quantity: requestedQuantity,

        coolroomId: Number(
          form.coolroomId
        ),

        physicallyConfirmed: true,
      };

      pendingRequestRef.current = payload;

      setPendingRequest(payload);

      // Preserve original display details for retries.
      //
      // The batch or destination room may no longer
      // appear in the available dropdowns following
      // a successful allocation or management change.

      setPendingDetails({
        productName:
          selectedProduct?.name ||
          form.productId,

        batchNumber:
          selectedBatch?.batchNumber ??
          form.batchId,

        coolroomName:
          getRoomName(selectedCoolroom),
      });
    }

    // -------------------------------------------------
    // SEND ORIGINAL OR NEW REQUEST
    //
    // Pending requests retain their original UUID
    // and payload regardless of refreshed stock.
    //
    // An existing request may already have succeeded.
    // Do not change its destination or generate
    // another UUID.
    //
    // The backend must recognize existing request
    // keys before validating a new stock mutation.
    // -------------------------------------------------

    localSubmitLock.current = true;

    setLocalSubmitting(true);

    try {
      const completed =
        await onSubmit(payload);

      if (completed === true) {
        pendingRequestRef.current = null;

        setPendingRequest(null);

        setPendingDetails(null);

        lastSelectedCoolroomNameRef.current =
          null;

        setForm(INITIAL_FORM);

        setValidationError("");
      }

      // If unsuccessful, retain the same request.
      // Never generate a new UUID for an automatic retry.

    } catch (err) {
      setValidationError(
        err?.message ||
          "Unable to confirm allocation. Retry the same request."
      );
    } finally {
      localSubmitLock.current = false;

      setLocalSubmitting(false);
    }
  }

  // ===================================================
  // RESET FORM
  // ===================================================

  function handleReset() {
    if (
      isSubmitting ||
      localSubmitLock.current
    ) {
      return;
    }

    if (pendingRequestRef.current) {
      const confirmed = window.confirm(
        "This allocation may already have been recorded. " +
          "Only reset after checking the allocation history " +
          "and verifying that the request was rejected " +
          "or has been fully accounted for. " +
          "Do you want to clear this pending request?"
      );

      if (!confirmed) {
        return;
      }
    }

    pendingRequestRef.current = null;

    setPendingRequest(null);

    setPendingDetails(null);

    lastSelectedCoolroomNameRef.current =
      null;

    setForm(INITIAL_FORM);

    setValidationError("");
  }

  // ===================================================
  // GET UNAVAILABLE DESTINATION DISPLAY NAME
  // ===================================================

  function unavailableCoolroomName() {
    if (pendingDetails?.coolroomName) {
      return pendingDetails.coolroomName;
    }

    if (previousCoolroom) {
      return getRoomName(previousCoolroom);
    }

    const previous =
      lastSelectedCoolroomNameRef.current;

    if (
      previous &&
      previous.id === form.coolroomId
    ) {
      return previous.name;
    }

    return `Coolroom ${form.coolroomId}`;
  }

  // ===================================================
  // RENDER FORM
  // ===================================================

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">

      {/* FORM HEADER */}

      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
          <PackagePlus size={25} />
        </div>

        <div>
          <h3 className="text-xl font-bold text-gray-900">
            Allocate Manufactured Products
          </h3>

          <p className="mt-1 text-sm text-gray-500">
            Select a registered production batch and
            record its physical transfer to a coolroom.
          </p>
        </div>
      </div>

      {/* INFORMATION */}

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">
        <Info
          size={20}
          className="mt-0.5 shrink-0"
        />

        <div className="space-y-2 text-sm">
          <p>
            Production batch numbers, manufacturing
            dates, expiry dates and manufactured
            quantities are registered separately
            under Batch Number Management.
          </p>

          <p>
            Confirm an allocation only after the
            selected products have physically been
            placed in the destination coolroom.
            Available production stock and coolroom
            inventory will then be updated.
          </p>

          <p>
            Only active coolrooms registered through
            Coolroom Management are available as
            allocation destinations. Newly registered
            coolrooms appear after refreshing the
            latest coolroom information.
          </p>
        </div>
      </div>

      {/* VALIDATION / SERVER ERROR */}

      {(validationError || error) && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
        >
          <AlertCircle
            size={20}
            className="mt-0.5 shrink-0"
          />

          <p className="text-sm">
            {validationError || error}
          </p>
        </div>
      )}

      {/* NO ACTIVE COOLROOMS WARNING */}

      {!disabled &&
        !isSubmitting &&
        !pendingRequest &&
        activeCoolroomOptions.length === 0 && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800"
          >
            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0"
            />

            <div>
              <p className="font-semibold">
                No active destination coolrooms
              </p>

              <p className="mt-1 text-sm">
                Register or activate a coolroom
                through Coolroom Management and
                refresh the latest information
                before allocating manufactured
                products.
              </p>
            </div>
          </div>
        )}

      {/* PENDING REQUEST INFORMATION */}

      {pendingRequest && !isSubmitting && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <p className="font-semibold">
            Previous allocation requires verification
          </p>

          <p className="mt-1 text-sm">
            Retry the same request to avoid adding the
            products twice. If you need to change its
            details, first verify the previous request
            in the allocation history.
          </p>

          {/* Original pending allocation details */}

          <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-white/70 p-3 text-sm sm:grid-cols-2">

            <div>
              <p className="text-xs text-amber-700">
                Product
              </p>

              <p className="font-semibold">
                {pendingDetails?.productName ||
                  pendingRequest.productId}
              </p>
            </div>

            <div>
              <p className="text-xs text-amber-700">
                Flavour
              </p>

              <p className="font-semibold">
                {pendingRequest.flavour}
              </p>
            </div>

            <div>
              <p className="text-xs text-amber-700">
                Batch Number
              </p>

              <p className="font-semibold">
                {pendingDetails?.batchNumber ??
                  pendingRequest.batchId}
              </p>
            </div>

            <div>
              <p className="text-xs text-amber-700">
                Original Transfer Quantity
              </p>

              <p className="font-semibold">
                {formatQuantity(
                  pendingRequest.quantity
                )}{" "}
                units
              </p>
            </div>

            <div>
              <p className="text-xs text-amber-700">
                Destination
              </p>

              <p className="font-semibold">
                {pendingDetails?.coolroomName ||
                  `Coolroom ${pendingRequest.coolroomId}`}
              </p>
            </div>

          </div>

          {/* PENDING DESTINATION NO LONGER ACTIVE */}

          {!disabled &&
            !activeCoolroomOptions.some(
              (room) =>
                Number(room.coolroomId) ===
                Number(
                  pendingRequest.coolroomId
                )
            ) && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-white/70 p-3">
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <div className="text-sm">
                  <p className="font-semibold">
                    Original destination is no longer active
                  </p>

                  <p className="mt-1">
                    This allocation may already have
                    been recorded before the coolroom
                    became unavailable. Verify the
                    original allocation history.
                    Retrying will use the same request
                    reference and destination.
                  </p>
                </div>
              </div>
            )}

          <p className="mt-3 break-all text-xs">
            Request reference:{" "}
            {pendingRequest.requestKey}
          </p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6"
      >

        {/* PRODUCT AND FLAVOUR */}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="allocation-product"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Product Type *
            </label>

            <select
              id="allocation-product"
              value={form.productId}
              onChange={handleProductChange}
              disabled={formLocked}
              className={INPUT_CLASS}
            >
              <option value="">
                Select product
              </option>

              {productOptions.map(
                (product) => (
                  <option
                    key={product.id}
                    value={product.id}
                  >
                    {product.name}

                    {product.size
                      ? ` (${product.size})`
                      : ` (${product.id})`}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="allocation-flavour"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Product Flavour *
            </label>

            <select
              id="allocation-flavour"
              value={form.flavour}
              onChange={handleFlavourChange}
              disabled={
                formLocked ||
                !form.productId
              }
              className={INPUT_CLASS}
            >
              <option value="">
                Select flavour
              </option>

              {flavourOptions.map(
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
          </div>
        </div>

        {/* REGISTERED PRODUCTION BATCH */}

        <div>
          <label
            htmlFor="allocation-batch"
            className="mb-2 block text-sm font-semibold text-gray-700"
          >
            Production Batch *
          </label>

          <select
            id="allocation-batch"
            value={form.batchId}
            onChange={handleBatchChange}
            disabled={
              formLocked ||
              !form.productId ||
              !form.flavour
            }
            className={INPUT_CLASS}
          >
            <option value="">
              Select production batch
            </option>

            {/* Preserve an unavailable selected reference */}

            {form.batchId && !selectedBatch && (
              <option
                value={form.batchId}
                disabled
              >
                {pendingDetails?.batchNumber
                  ? `Batch ${pendingDetails.batchNumber}`
                  : `Batch ID ${form.batchId}`}

                {" — No longer available"}
              </option>
            )}

            {batchOptions.map(
              (batch) => (
                <option
                  key={batch.batchId}
                  value={String(
                    batch.batchId
                  )}
                >
                  {batch.batchNumber}
                  {" — "}
                  {formatQuantity(
                    getAvailableQuantity(batch)
                  )}{" "}
                  units available
                  {" — Exp: "}
                  {formatDate(
                    batch.expiryDate
                  )}
                </option>
              )
            )}
          </select>

          {/* MATCHING BATCH COUNT */}

          {!disabled &&
            !pendingRequest &&
            form.productId &&
            form.flavour &&
            batchOptions.length > 0 && (
              <p className="mt-2 text-xs text-gray-500">
                {batchOptions.length}{" "}
                available production{" "}
                {batchOptions.length === 1
                  ? "batch"
                  : "batches"}{" "}
                for the selected product and flavour.
              </p>
            )}

          {/* NO MATCHING AVAILABLE BATCHES */}

          {!disabled &&
            !pendingRequest &&
            form.productId &&
            form.flavour &&
            batchOptions.length === 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <AlertCircle
                  size={19}
                  className="mt-0.5 shrink-0"
                />

                <div>
                  <p className="font-semibold">
                    No valid unallocated production
                    batches are available for this
                    product and flavour.
                  </p>

                  <p className="mt-2">
                    Register the newly manufactured
                    products under Batch Number Management.
                    Then return here and refresh the data.
                  </p>

                  <p className="mt-2 text-xs">
                    Fully allocated, expired or incomplete
                    historical batches cannot be selected
                    for new allocations.
                  </p>
                </div>
              </div>
            )}

          {/* SELECTED BATCH NO LONGER AVAILABLE */}

          {!disabled &&
            !pendingRequest &&
            form.batchId &&
            !selectedBatch &&
            batchOptions.length > 0 && (
              <p className="mt-2 flex items-center gap-2 text-sm text-amber-700">
                <AlertCircle
                  size={16}
                  className="shrink-0"
                />

                The previously selected batch is no
                longer available. Select another batch.
              </p>
            )}
        </div>

        {/* SELECTED BATCH DETAILS */}

        {selectedBatch && !pendingRequest && (
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <div className="mb-4 flex items-center gap-2">
              <CalendarDays
                size={19}
                className="text-blue-600"
              />

              <h4 className="font-semibold text-gray-800">
                Selected Production Batch
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

              <div>
                <p className="text-xs text-gray-500">
                  Batch Number
                </p>

                <p className="mt-1 font-semibold text-gray-900">
                  {selectedBatch.batchNumber}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Manufacturing Date
                </p>

                <p className="mt-1 font-semibold text-gray-900">
                  {formatDate(
                    selectedBatch.manufacturingDate
                  )}
                </p>
              </div>

              <div>
                <p className="text-xs text-gray-500">
                  Expiry Date
                </p>

                <p className="mt-1 font-semibold text-gray-900">
                  {formatDate(
                    selectedBatch.expiryDate
                  )}
                </p>
              </div>

            </div>

            {/* ORIGINAL AND REMAINING QUANTITIES */}

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-gray-200 pt-4 sm:grid-cols-2">

              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <p className="text-xs text-gray-500">
                  Original Manufactured Quantity
                </p>

                <p className="mt-1 text-xl font-bold text-gray-900">
                  {formatQuantity(
                    manufacturedQuantity
                  )}

                  {manufacturedQuantity != null &&
                    " units"}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  Quantity recorded during batch registration.
                </p>
              </div>

              <div className="rounded-lg border border-green-200 bg-green-50 p-4">
                <p className="text-xs text-green-700">
                  Available Unallocated Quantity
                </p>

                <p className="mt-1 text-xl font-bold text-green-700">
                  {formatQuantity(
                    availableQuantity
                  )}{" "}
                  units
                </p>

                <p className="mt-1 text-xs text-green-700">
                  Remaining quantity available to transfer.
                </p>
              </div>

            </div>

            <p className="mt-3 text-xs text-gray-500">
              Batch information is retrieved from
              existing production records and cannot
              be edited through Product Allocation.
            </p>

          </div>
        )}

        {/* QUANTITY AND COOLROOM */}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="allocation-quantity"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Quantity to Allocate *
            </label>

            <input
              id="allocation-quantity"
              type="number"
              min="1"
              max={
                maximumAllowed > 0
                  ? maximumAllowed
                  : undefined
              }
              step="1"
              placeholder="Enter number of products"
              value={form.quantity}
              onChange={handleQuantityChange}
              disabled={
                formLocked ||
                !selectedBatch
              }
              className={INPUT_CLASS}
            />

            {selectedBatch && !pendingRequest && (
              <p className="mt-2 text-xs text-gray-500">
                Maximum allowed:{" "}
                {formatQuantity(
                  maximumAllowed
                )}{" "}
                units
              </p>
            )}

            {!pendingRequest &&
              selectedBatch &&
              requestedQuantity >
                maximumAllowed && (
                <p className="mt-2 text-sm font-medium text-red-600">
                  Quantity exceeds the allowed
                  amount.
                </p>
              )}
          </div>

          <div>
            <label
              htmlFor="allocation-coolroom"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Destination Coolroom *
            </label>

            {/* ACTIVE COOLROOM DROPDOWN */}

            <select
              id="allocation-coolroom"
              value={form.coolroomId}
              onChange={handleCoolroomChange}
              disabled={
                formLocked ||
                (
                  activeCoolroomOptions.length === 0 &&
                  !form.coolroomId
                )
              }
              className={INPUT_CLASS}
            >
              <option value="">
                Select destination coolroom
              </option>

              {/* Preserve unavailable room reference */}

              {form.coolroomId && !selectedCoolroom && (
                <option
                  value={form.coolroomId}
                  disabled
                >
                  {unavailableCoolroomName()}

                  {" — Unavailable"}
                </option>
              )}

              {/* Only active registered coolrooms */}

              {activeCoolroomOptions.map((room) => (
                <option
                  key={room.coolroomId}
                  value={String(
                    room.coolroomId
                  )}
                >
                  {room.coolroomName}
                </option>
              ))}
            </select>

            {/* CURRENT DESTINATION STOCK */}

            {selectedCoolroom && (
              <p className="mt-2 text-xs text-gray-500">
                Current recorded stock:{" "}
                {formatQuantity(
                  currentCoolroomQuantity
                )}

                {currentCoolroomQuantity != null &&
                  " units"}
              </p>
            )}

            {/* ACTIVE COOLROOM COUNT */}

            {!disabled &&
              !pendingRequest &&
              activeCoolroomOptions.length > 0 && (
                <p className="mt-2 text-xs text-gray-500">
                  {activeCoolroomOptions.length}{" "}
                  active destination{" "}
                  {activeCoolroomOptions.length === 1
                    ? "coolroom"
                    : "coolrooms"}{" "}
                  available.
                </p>
              )}

            {/* NO ACTIVE COOLROOMS */}

            {!disabled &&
              activeCoolroomOptions.length === 0 &&
              !pendingRequest && (
                <p className="mt-2 text-xs text-amber-700">
                  No active destination coolrooms
                  are currently available.
                </p>
              )}

            {/* SELECTED COOLROOM NO LONGER AVAILABLE */}

            {!disabled &&
              !pendingRequest &&
              unavailableCoolroomSelected && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
                >
                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0"
                  />

                  <div>
                    <p className="font-semibold">
                      Selected coolroom is unavailable
                    </p>

                    <p className="mt-1">
                      The previously selected coolroom
                      may have been removed, disabled
                      or made inactive. Verify the
                      physical product location and
                      select another active coolroom
                      before confirming the allocation.
                    </p>
                  </div>
                </div>
              )}
          </div>
        </div>

        {/* ALLOCATION SUMMARY */}

        {!pendingRequest &&
          selectedBatch &&
          selectedCoolroom &&
          Number.isSafeInteger(
            requestedQuantity
          ) &&
          requestedQuantity > 0 &&
          requestedQuantity <= maximumAllowed && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">

              <div className="mb-4 flex items-center gap-2">
                <Snowflake
                  size={20}
                  className="text-blue-600"
                />

                <h4 className="font-bold text-blue-900">
                  Allocation Summary
                </h4>
              </div>

              <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">

                <div>
                  <p className="text-blue-700">
                    Product
                  </p>

                  <p className="mt-1 font-semibold text-blue-950">
                    {selectedProduct?.name}
                    {" — "}
                    {form.productId}
                  </p>
                </div>

                <div>
                  <p className="text-blue-700">
                    Flavour
                  </p>

                  <p className="mt-1 font-semibold text-blue-950">
                    {form.flavour}
                  </p>
                </div>

                <div>
                  <p className="text-blue-700">
                    Production Batch
                  </p>

                  <p className="mt-1 font-bold text-blue-950">
                    {selectedBatch.batchNumber}
                  </p>
                </div>

                <div>
                  <p className="text-blue-700">
                    Original Manufactured Quantity
                  </p>

                  <p className="mt-1 font-bold text-blue-950">
                    {formatQuantity(
                      manufacturedQuantity
                    )}

                    {manufacturedQuantity != null &&
                      " units"}
                  </p>
                </div>

                <div>
                  <p className="text-blue-700">
                    Quantity to Transfer
                  </p>

                  <p className="mt-1 font-bold text-blue-950">
                    {formatQuantity(
                      requestedQuantity
                    )}{" "}
                    units
                  </p>
                </div>

                <div>
                  <p className="text-blue-700">
                    Destination
                  </p>

                  <p className="mt-1 font-bold text-blue-950">
                    {getRoomName(
                      selectedCoolroom
                    )}
                  </p>
                </div>
              </div>

              {/* EXPECTED QUANTITY CHANGES */}

              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-blue-200 pt-4 sm:grid-cols-2">

                <div>
                  <p className="text-sm text-blue-800">
                    Expected remaining production
                    quantity:
                  </p>

                  <p className="mt-1 text-xl font-bold text-blue-950">
                    {formatQuantity(
                      remainingQuantity
                    )}{" "}
                    units
                  </p>
                </div>

                <div>
                  <p className="text-sm text-blue-800">
                    Destination coolroom stock increase:
                  </p>

                  <p className="mt-1 text-xl font-bold text-green-700">
                    +{formatQuantity(
                      requestedQuantity
                    )}{" "}
                    units
                  </p>
                </div>

              </div>

              {remainingQuantity === 0 && (
                <p className="mt-4 rounded-lg bg-white p-3 text-sm font-medium text-blue-800">
                  This transfer will allocate all
                  remaining units of this production batch.
                  The batch will no longer appear in the
                  available production batch dropdown.
                </p>
              )}

              <p className="mt-3 text-xs text-blue-700">
                These are expected quantities based on
                the latest loaded stock. The backend
                verifies actual availability and
                destination coolroom status when the
                allocation is submitted.
              </p>

            </div>
          )}

        {/* PHYSICAL TRANSFER CONFIRMATION */}

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <input
            type="checkbox"
            checked={
              form.physicallyConfirmed
            }
            disabled={
              formLocked ||
              !selectedCoolroom
            }
            onChange={(event) => {
              if (
                formLocked ||
                !selectedCoolroom
              ) {
                return;
              }

              setForm((previous) => ({
                ...previous,

                physicallyConfirmed:
                  event.target.checked,
              }));

              setValidationError("");
            }}
            className="mt-1 h-5 w-5 shrink-0 rounded border-gray-300 accent-blue-600"
          />

          <div>
            <p className="text-sm font-semibold text-gray-800">
              Confirm Physical Product Transfer
            </p>

            <p className="mt-1 text-sm text-gray-600">
              I confirm that the selected quantity of
              products from the selected batch has
              physically been placed in the selected
              destination coolroom.
            </p>

            {!pendingRequest &&
              unavailableCoolroomSelected && (
                <p className="mt-2 text-xs font-medium text-amber-700">
                  Select an active destination coolroom
                  and confirm the physical transfer again.
                </p>
              )}
          </div>
        </label>

        {/* FORM ACTIONS */}

        <div className="flex flex-col gap-3 border-t border-gray-200 pt-5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleReset}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw size={17} />

            Reset Form
          </button>

          <button
            type="submit"
            disabled={
              isSubmitting ||
              typeof onSubmit !== "function" ||
              (
                !pendingRequest &&
                !canSubmit
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2
                  size={18}
                  className="animate-spin"
                />

                Recording Allocation...
              </>
            ) : (
              <>
                <PackageCheck size={18} />

                {pendingRequest
                  ? "Retry Same Allocation"
                  : "Confirm Allocation"}
              </>
            )}
          </button>
        </div>

      </form>
    </div>
  );
}
