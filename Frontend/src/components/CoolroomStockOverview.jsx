
import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Snowflake,
  Package,
  Boxes,
  Search,
  RefreshCw,
  AlertTriangle,
  CalendarDays,
  PackageOpen,
  X,
} from "lucide-react";

// =====================================================
// HELPERS
// =====================================================

const EMPTY_ARRAY = [];

function numberValue(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number
    : 0;
}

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

function isExpired(item) {
  return (
    item.expired === true ||
    item.expired === "true"
  );
}

function hasValidExpiry(item) {
  const value = String(
    item.expiryDate || ""
  ).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(
    `${value}T00:00:00Z`
  );

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function stockStatus(item) {
  if (isExpired(item)) {
    return "EXPIRED";
  }

  if (!hasValidExpiry(item)) {
    return "UNKNOWN";
  }

  if (
    item.expired === false ||
    item.expired === "false"
  ) {
    return "AVAILABLE";
  }

  return "UNKNOWN";
}

// =====================================================
// COOLROOM HELPERS
//
// Supports existing allocation coolroom responses
// and Admin Coolroom Management responses.
// =====================================================

function getRoomId(room) {
  return (
    room?.coolroomId ??
    room?.id ??
    null
  );
}

function roomName(room) {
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
    room.deleted === true ||
    status === "REMOVED" ||
    status === "DELETED"
  );
}

function isActiveRoom(room) {
  if (!room || isRemovedRoom(room)) {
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

  // Existing allocation API responses may contain
  // only active coolrooms without a status field.

  return true;
}

function searchableText(item) {
  return [
    item.productId,

    item.productName,

    item.flavour,

    item.batchNumber,

    item.batchId,

    item.coolroomName,

    item.coolroomId,
  ]
    .filter(
      (value) =>
        value !== null &&
        value !== undefined
    )
    .join(" ")
    .toLowerCase();
}

// =====================================================
// MAIN COOLROOM STOCK OVERVIEW
//
// Uses actual stock from:
//
// public.coolroom_batch_stock
//
// Related batch details from:
//
// public.product_batches
//
// Registering a production batch alone does not
// increase the quantities displayed here.
//
// Products appear after a completed allocation
// or another authorized shared inventory operation.
//
// Supports:
//
// 1. Newly registered coolrooms.
// 2. Existing active coolrooms.
// 3. Coolrooms containing relocated stock.
// 4. Inactive coolrooms with existing stock.
// 5. Updated stock after coolroom removal.
//
// This component is READ ONLY.
//
// Stock mutations are performed by the relevant
// backend services and parent management components.
// =====================================================

export default function CoolroomStockOverview({
  coolrooms = EMPTY_ARRAY,
  stock = EMPTY_ARRAY,
  refreshing = false,
  onRefresh,
}) {
  const [selectedRoom, setSelectedRoom] =
    useState("ALL");

  const [search, setSearch] =
    useState("");

  const [statusFilter, setStatusFilter] =
    useState("ALL");

  // Additional product and flavour filters.

  const [productFilter, setProductFilter] =
    useState("ALL");

  const [flavourFilter, setFlavourFilter] =
    useState("ALL");

  // ===================================================
  // VALIDATE INCOMING COLLECTIONS
  //
  // Prevent rendering failures while parent components
  // are refreshing coolroom and stock information.
  // ===================================================

  const validCoolrooms = Array.isArray(coolrooms)
    ? coolrooms
    : EMPTY_ARRAY;

  const validStock = Array.isArray(stock)
    ? stock
    : EMPTY_ARRAY;

  // ===================================================
  // REGISTERED COOLROOM LOOKUP
  //
  // Allows current room names and statuses to be
  // displayed after management operations.
  // ===================================================

  const registeredRooms = useMemo(() => {
    const rooms = new Map();

    for (const room of validCoolrooms) {
      if (!room) {
        continue;
      }

      const roomId = getRoomId(room);

      if (roomId == null) {
        continue;
      }

      rooms.set(
        String(roomId),
        room
      );
    }

    return rooms;
  }, [validCoolrooms]);

  // ===================================================
  // POSITIVE STOCK RECORDS
  //
  // Only actual positive recorded stock is displayed.
  //
  // Original manufactured quantities and remaining
  // unallocated production quantities are not used
  // as current coolroom stock.
  //
  // After relocation or coolroom removal, the parent
  // supplies updated database stock records.
  //
  // Never hide positive recorded stock solely because
  // its coolroom is inactive or removed.
  // ===================================================

  const currentStock = useMemo(() => {
    return validStock
      .filter(
        (item) =>
          item &&
          numberValue(item.quantity) > 0
      )
      .map((item) => {
        const registeredRoom =
          registeredRooms.get(
            String(item.coolroomId)
          );

        if (!registeredRoom) {
          return item;
        }

        return {
          ...item,

          coolroomName:
            roomName(registeredRoom),
        };
      });
  }, [
    validStock,
    registeredRooms,
  ]);

  // ===================================================
  // TOTAL RECORDED STOCK
  //
  // Includes expired products that still remain
  // recorded in coolroom inventory.
  // ===================================================

  const totalQuantity = useMemo(() => {
    return currentStock.reduce(
      (total, item) =>
        total + numberValue(item.quantity),
      0
    );
  }, [currentStock]);

  // ===================================================
  // EXPIRED PRODUCT QUANTITY
  // ===================================================

  const expiredQuantity = useMemo(() => {
    return currentStock.reduce(
      (total, item) =>
        total +
        (
          isExpired(item)
            ? numberValue(item.quantity)
            : 0
        ),
      0
    );
  }, [currentStock]);

  // ===================================================
  // NON-EXPIRED RECORDED QUANTITY
  // ===================================================

  const nonExpiredQuantity = useMemo(() => {
    return currentStock.reduce(
      (total, item) =>
        total +
        (
          stockStatus(item) === "AVAILABLE"
            ? numberValue(item.quantity)
            : 0
        ),
      0
    );
  }, [currentStock]);

  // ===================================================
  // QUANTITY WITH UNKNOWN EXPIRY STATUS
  // ===================================================

  const unknownQuantity = Math.max(
    0,

    totalQuantity -
      expiredQuantity -
      nonExpiredQuantity
  );

  // ===================================================
  // COOLROOM SUMMARY
  //
  // Includes active registered coolrooms even if empty.
  //
  // Newly created coolrooms appear automatically when
  // the parent supplies the updated coolroom list.
  //
  // Removed or inactive empty rooms are not displayed.
  //
  // Rooms with positive stock remain visible even if
  // inactive or removed, so inventory discrepancies
  // are not concealed.
  // ===================================================

  const roomSummaries = useMemo(() => {
    const summaries = new Map();

    // Register all active coolrooms.

    for (const room of registeredRooms.values()) {
      const roomId = getRoomId(room);

      if (
        roomId == null ||
        !isActiveRoom(room)
      ) {
        continue;
      }

      const id = String(roomId);

      summaries.set(id, {
        id,

        name: roomName(room),

        quantity: 0,

        expiredQuantity: 0,

        unknownQuantity: 0,

        batchCount: 0,

        variants: new Set(),

        registeredActive: true,

        registeredRemoved: false,
      });
    }

    // Calculate actual stock quantities per room.

    for (const item of currentStock) {
      const id = String(
        item.coolroomId
      );

      const registeredRoom =
        registeredRooms.get(id);

      if (!summaries.has(id)) {
        summaries.set(id, {
          id,

          name: registeredRoom
            ? roomName(registeredRoom)
            : roomName(item),

          quantity: 0,

          expiredQuantity: 0,

          unknownQuantity: 0,

          batchCount: 0,

          variants: new Set(),

          registeredActive:
            isActiveRoom(registeredRoom),

          registeredRemoved:
            isRemovedRoom(registeredRoom),
        });
      }

      const summary =
        summaries.get(id);

      const quantity =
        numberValue(item.quantity);

      summary.quantity += quantity;

      summary.batchCount += 1;

      summary.variants.add(
        JSON.stringify([
          item.productId,
          item.flavour,
        ])
      );

      if (isExpired(item)) {
        summary.expiredQuantity +=
          quantity;
      }

      if (
        stockStatus(item) === "UNKNOWN"
      ) {
        summary.unknownQuantity +=
          quantity;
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
        a.name.localeCompare(
          b.name,
          undefined,
          { numeric: true }
        )
      );
  }, [
    registeredRooms,
    currentStock,
  ]);

  // ===================================================
  // RESET REMOVED COOLROOM FILTER
  //
  // If a selected coolroom is removed and no stock
  // remains, automatically return to All Coolrooms.
  //
  // Do not reset filters during an active refresh.
  // ===================================================

  useEffect(() => {
    if (
      refreshing ||
      selectedRoom === "ALL"
    ) {
      return;
    }

    const roomExists =
      roomSummaries.some(
        (room) =>
          room.id === selectedRoom
      );

    if (!roomExists) {
      setSelectedRoom("ALL");
    }
  }, [
    selectedRoom,
    roomSummaries,
    refreshing,
  ]);

  // ===================================================
  // PRODUCT FILTER OPTIONS
  //
  // Includes products from actual coolroom stock,
  // even if a product is no longer in the active
  // wholesale catalogue.
  // ===================================================

  const productOptions = useMemo(() => {
    const unique = new Map();

    for (const item of currentStock) {
      if (item.productId == null) {
        continue;
      }

      const id = String(
        item.productId
      );

      if (!unique.has(id)) {
        unique.set(
          id,

          String(
            item.productName || id
          )
        );
      }
    }

    return Array.from(
      unique.entries()
    )
      .map(([id, name]) => ({
        id,
        name,
      }))
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
      );
  }, [currentStock]);

  // ===================================================
  // RESET INVALID PRODUCT FILTER
  //
  // A product may no longer be present after an
  // authorized inventory removal or distribution.
  // ===================================================

  useEffect(() => {
    if (
      refreshing ||
      productFilter === "ALL"
    ) {
      return;
    }

    const productExists =
      productOptions.some(
        (product) =>
          product.id === productFilter
      );

    if (!productExists) {
      setProductFilter("ALL");

      setFlavourFilter("ALL");
    }
  }, [
    productOptions,
    productFilter,
    refreshing,
  ]);

  // ===================================================
  // FLAVOUR FILTER OPTIONS
  // ===================================================

  const flavourOptions = useMemo(() => {
    return Array.from(
      new Set(
        currentStock
          .filter(
            (item) =>
              productFilter === "ALL" ||
              String(item.productId) ===
                productFilter
          )
          .map((item) => item.flavour)
          .filter(Boolean)
          .map((flavour) =>
            String(flavour)
          )
      )
    ).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [
    currentStock,
    productFilter,
  ]);

  // ===================================================
  // RESET INVALID FLAVOUR FILTER
  // ===================================================

  useEffect(() => {
    if (
      refreshing ||
      flavourFilter === "ALL"
    ) {
      return;
    }

    if (
      !flavourOptions.includes(
        flavourFilter
      )
    ) {
      setFlavourFilter("ALL");
    }
  }, [
    flavourOptions,
    flavourFilter,
    refreshing,
  ]);

  // ===================================================
  // FILTER STOCK RECORDS
  // ===================================================

  const filteredStock = useMemo(() => {
    const query = search
      .trim()
      .toLowerCase();

    return currentStock.filter(
      (item) => {
        const matchesRoom =
          selectedRoom === "ALL" ||
          String(item.coolroomId) ===
            selectedRoom;

        const matchesSearch =
          !query ||
          searchableText(item).includes(
            query
          );

        const matchesStatus =
          statusFilter === "ALL" ||
          stockStatus(item) ===
            statusFilter;

        const matchesProduct =
          productFilter === "ALL" ||
          String(item.productId) ===
            productFilter;

        const matchesFlavour =
          flavourFilter === "ALL" ||
          String(item.flavour) ===
            flavourFilter;

        return (
          matchesRoom &&
          matchesSearch &&
          matchesStatus &&
          matchesProduct &&
          matchesFlavour
        );
      }
    );
  }, [
    currentStock,
    selectedRoom,
    search,
    statusFilter,
    productFilter,
    flavourFilter,
  ]);

  // ===================================================
  // GROUP FILTERED STOCK BY COOLROOM
  //
  // The same batch may exist in multiple coolrooms.
  //
  // Each room retains its own current batch quantity.
  //
  // No quantities from separate rooms are merged.
  // ===================================================

  const groupedStock = useMemo(() => {
    const groups = new Map();

    for (const item of filteredStock) {
      const id = String(
        item.coolroomId
      );

      if (!groups.has(id)) {
        groups.set(id, {
          id,

          name: roomName(item),

          quantity: 0,

          records: [],
        });
      }

      const group = groups.get(id);

      group.records.push(item);

      group.quantity +=
        numberValue(item.quantity);
    }

    return Array.from(groups.values())
      .map((group) => ({
        ...group,

        records: [...group.records].sort(
          (a, b) =>
            String(
              a.productName ||
              a.productId ||
              ""
            ).localeCompare(
              String(
                b.productName ||
                b.productId ||
                ""
              )
            ) ||

            String(a.productId || "")
              .localeCompare(
                String(b.productId || "")
              ) ||

            String(a.flavour || "")
              .localeCompare(
                String(b.flavour || "")
              ) ||

            String(
              a.expiryDate ||
              "9999-12-31"
            ).localeCompare(
              String(
                b.expiryDate ||
                "9999-12-31"
              )
            ) ||

            String(a.batchNumber || "")
              .localeCompare(
                String(b.batchNumber || ""),
                undefined,
                { numeric: true }
              )
        ),
      }))
      .sort((a, b) =>
        a.name.localeCompare(
          b.name,
          undefined,
          { numeric: true }
        )
      );
  }, [filteredStock]);

  // ===================================================
  // FILTERED STOCK QUANTITY
  // ===================================================

  const filteredQuantity = useMemo(() => {
    return filteredStock.reduce(
      (total, item) =>
        total +
        numberValue(item.quantity),
      0
    );
  }, [filteredStock]);

  // ===================================================
  // STOCK IN NON-ACTIVE COOLROOMS
  //
  // Do not silently hide remaining stock if a room
  // is no longer an active allocation destination.
  // ===================================================

  const inactiveRoomQuantity = useMemo(() => {
    return roomSummaries.reduce(
      (total, room) =>
        total +
        (
          !room.registeredActive
            ? room.quantity
            : 0
        ),
      0
    );
  }, [roomSummaries]);

  // ===================================================
  // CLEAR FILTERS
  // ===================================================

  function clearFilters() {
    setSearch("");

    setSelectedRoom("ALL");

    setStatusFilter("ALL");

    setProductFilter("ALL");

    setFlavourFilter("ALL");
  }

  const hasFilters =
    search.trim() !== "" ||
    selectedRoom !== "ALL" ||
    statusFilter !== "ALL" ||
    productFilter !== "ALL" ||
    flavourFilter !== "ALL";

  // ===================================================
  // SUMMARY CARDS
  // ===================================================

  const summaryCards = [
    {
      label: "Coolrooms Displayed",

      value: roomSummaries.length,

      icon: Snowflake,

      iconClass:
        "bg-blue-100 text-blue-700",
    },

    {
      label: "Total Recorded Stock",

      value: totalQuantity,

      icon: Boxes,

      iconClass:
        "bg-indigo-100 text-indigo-700",
    },

    {
      label: "Non-expired Stock",

      value: nonExpiredQuantity,

      icon: Package,

      iconClass:
        "bg-green-100 text-green-700",
    },

    {
      label: "Expired Stock",

      value: expiredQuantity,

      icon: AlertTriangle,

      iconClass:
        "bg-red-100 text-red-700",
    },
  ];

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="space-y-6">

      {/* PAGE HEADER */}

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <Snowflake size={26} />
            </div>

            <div>
              <h3 className="text-xl font-bold text-gray-900">
                Coolroom Stock Overview
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                View current factory coolroom inventory
                by product, flavour and production batch.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (
                typeof onRefresh === "function" &&
                !refreshing
              ) {
                onRefresh();
              }
            }}
            disabled={
              refreshing ||
              typeof onRefresh !==
                "function"
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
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
              : "Refresh Stock"}
          </button>
        </div>
      </div>

      {/* INVENTORY SUMMARY */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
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

                <div
                  className={`rounded-xl p-3 ${card.iconClass}`}
                >
                  <Icon size={22} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* EXPIRED STOCK WARNING */}

      {expiredQuantity > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700"
        >
          <AlertTriangle
            size={22}
            className="mt-0.5 shrink-0"
          />

          <div>
            <p className="font-semibold">
              Expired products detected
            </p>

            <p className="mt-1 text-sm">
              {formatQuantity(
                expiredQuantity
              )}{" "}
              units of expired products remain
              recorded in coolroom inventory.
              These products should not be
              distributed to delivery vehicles,
              outlets or wholesale customers.
            </p>
          </div>
        </div>
      )}

      {/* UNKNOWN EXPIRY WARNING */}

      {unknownQuantity > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
          <AlertTriangle
            size={20}
            className="shrink-0"
          />

          <p className="text-sm">
            {formatQuantity(
              unknownQuantity
            )}{" "}
            units have incomplete or unknown expiry
            information. Verify their batch
            details before distribution.
          </p>
        </div>
      )}

      {/* NON-ACTIVE COOLROOM STOCK WARNING */}

      {inactiveRoomQuantity > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800"
        >
          <AlertTriangle
            size={22}
            className="mt-0.5 shrink-0"
          />

          <div>
            <p className="font-semibold">
              Stock in non-active coolrooms
            </p>

            <p className="mt-1 text-sm">
              {formatQuantity(
                inactiveRoomQuantity
              )}{" "}
              units remain recorded in coolrooms
              that are not listed as active
              allocation destinations.
              Verify these stock records through
              Admin Coolroom Management.
            </p>
          </div>
        </div>
      )}

      {/* INDIVIDUAL COOLROOMS */}

      <div>
        <h4 className="mb-4 text-lg font-bold text-gray-900">
          Factory Coolrooms
        </h4>

        {roomSummaries.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
            <Snowflake
              size={35}
              className="mx-auto mb-3 text-gray-300"
            />

            <p className="text-sm font-medium text-gray-500">
              {refreshing
                ? "Refreshing coolrooms..."
                : "No registered coolrooms available."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {roomSummaries.map((room) => {
              const selected =
                selectedRoom === room.id;

              const stockShare =
                totalQuantity > 0
                  ? (
                      room.quantity /
                      totalQuantity
                    ) * 100
                  : 0;

              return (
                <button
                  key={room.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setSelectedRoom(
                      selected
                        ? "ALL"
                        : room.id
                    )
                  }
                  className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:shadow-md ${
                    selected
                      ? "border-blue-500 ring-2 ring-blue-100"
                      : "border-gray-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
                        <Snowflake size={25} />
                      </div>

                      <div>
                        <p className="font-bold text-gray-900">
                          {room.name}
                        </p>

                        <p className="text-xs text-gray-500">
                          Factory storage
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        room.quantity > 0
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {room.quantity > 0
                        ? "Stock Recorded"
                        : "Empty"}
                    </span>
                  </div>

                  {/* NON-DESTINATION ROOM INFORMATION */}

                  {!room.registeredActive && (
                    <p
                      className={`mt-3 rounded-lg p-2 text-xs ${
                        room.registeredRemoved
                          ? "bg-red-50 text-red-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {room.registeredRemoved
                        ? "This coolroom is marked as removed, but positive stock remains recorded. Verify the inventory records."
                        : "Existing stock is visible, but this room is not listed as an active allocation destination."}
                    </p>
                  )}

                  {/* ROOM TOTAL QUANTITY */}

                  <div className="mt-5">
                    <p className="text-sm text-gray-500">
                      Total Stored Units
                    </p>

                    <p className="mt-1 text-3xl font-bold text-gray-900">
                      {formatQuantity(
                        room.quantity
                      )}
                    </p>
                  </div>

                  {/* PRODUCT AND BATCH COUNTS */}

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Product Variants
                      </p>

                      <p className="mt-1 font-bold text-gray-800">
                        {room.variantCount}
                      </p>
                    </div>

                    <div className="rounded-lg bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Batch Stock Records
                      </p>

                      <p className="mt-1 font-bold text-gray-800">
                        {room.batchCount}
                      </p>
                    </div>
                  </div>

                  {/* STOCK SHARE */}

                  <div className="mt-5">
                    <div className="mb-2 flex justify-between gap-2 text-xs text-gray-500">
                      <span>
                        Share of Total Stock
                      </span>

                      <span>
                        {stockShare.toFixed(
                          1
                        )}
                        %
                      </span>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${room.name} share of total stock`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={
                        Math.round(stockShare)
                      }
                      className="h-2.5 overflow-hidden rounded-full bg-gray-100"
                    >
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              stockShare
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* ROOM EXPIRED STOCK */}

                  {room.expiredQuantity >
                    0 && (
                    <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 p-2.5 text-xs font-semibold text-red-700">
                      <AlertTriangle
                        size={16}
                      />

                      {formatQuantity(
                        room.expiredQuantity
                      )}{" "}
                      expired units
                    </div>
                  )}

                  {/* UNKNOWN EXPIRY STATUS */}

                  {room.unknownQuantity > 0 && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-xs font-semibold text-amber-700">
                      <AlertTriangle
                        size={16}
                      />

                      {formatQuantity(
                        room.unknownQuantity
                      )}{" "}
                      units with unknown expiry status
                    </div>
                  )}

                  <p className="mt-4 text-xs font-medium text-blue-600">
                    {selected
                      ? "Click to show all coolrooms"
                      : "Click to view room stock"}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* STOCK DETAILS TABLE */}

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 p-5">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays
              size={20}
              className="text-blue-600"
            />

            <h4 className="text-lg font-bold text-gray-900">
              Coolroom Batch Stock
            </h4>
          </div>

          <p className="mb-4 text-sm text-gray-500">
            View each product and flavour together
            with its registered batch number and
            current quantity in the selected coolroom.
          </p>

          {/* FILTERS */}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">

            {/* SEARCH */}

            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="search"
                aria-label="Search coolroom stock"
                placeholder="Search product, flavour or batch..."
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value
                  )
                }
                className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* COOLROOM FILTER */}

            <select
              aria-label="Select coolroom"
              value={selectedRoom}
              onChange={(event) =>
                setSelectedRoom(
                  event.target.value
                )
              }
              className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">
                All Coolrooms
              </option>

              {roomSummaries.map((room) => (
                <option
                  key={room.id}
                  value={room.id}
                >
                  {room.name}

                  {room.registeredRemoved
                    ? " (Removed — stock remains)"
                    : !room.registeredActive
                      ? " (Non-active)"
                      : ""}
                </option>
              ))}
            </select>

            {/* EXPIRY STATUS FILTER */}

            <select
              aria-label="Filter expiry status"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value
                )
              }
              className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">
                All Expiry Statuses
              </option>

              <option value="AVAILABLE">
                Non-expired Products
              </option>

              <option value="EXPIRED">
                Expired Products
              </option>

              <option value="UNKNOWN">
                Unknown Expiry Status
              </option>
            </select>

            {/* PRODUCT FILTER */}

            <select
              aria-label="Filter by product type"
              value={productFilter}
              onChange={(event) => {
                setProductFilter(
                  event.target.value
                );

                setFlavourFilter("ALL");
              }}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">
                All Product Types
              </option>

              {productOptions.map((product) => (
                <option
                  key={product.id}
                  value={product.id}
                >
                  {product.name}
                  {" "}
                  ({product.id})
                </option>
              ))}
            </select>

            {/* FLAVOUR FILTER */}

            <select
              aria-label="Filter by product flavour"
              value={flavourFilter}
              onChange={(event) =>
                setFlavourFilter(
                  event.target.value
                )
              }
              className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">
                All Flavours
              </option>

              {flavourOptions.map((flavour) => (
                <option
                  key={flavour}
                  value={flavour}
                >
                  {flavour}
                </option>
              ))}
            </select>

          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              <X size={16} />

              Clear Filters
            </button>
          )}
        </div>

        {/* EMPTY STOCK */}

        {filteredStock.length === 0 ? (
          <div className="py-16 text-center">
            <PackageOpen
              size={45}
              className="mx-auto mb-4 text-gray-300"
            />

            <p className="font-semibold text-gray-700">
              {refreshing
                ? "Refreshing stock records..."
                : "No stock records found"}
            </p>

            <p className="mt-2 text-sm text-gray-500">
              {hasFilters
                ? "No products match the selected filters."
                : "Products will appear here after completed physical allocations or other authorized stock additions."}
            </p>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 text-sm font-semibold text-blue-600 hover:underline"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>

            {/* GROUPED COOLROOM STOCK TABLES */}

            <div className="space-y-5 p-3 sm:p-5">

              {groupedStock.map((group) => (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-xl border border-gray-200"
                >

                  {/* COOLROOM GROUP HEADER */}

                  <div className="flex flex-col justify-between gap-3 border-b border-blue-100 bg-blue-50 p-4 sm:flex-row sm:items-center">

                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-white p-2.5 text-blue-600">
                        <Snowflake size={23} />
                      </div>

                      <div>
                        <h5 className="font-bold text-blue-900">
                          {group.name}
                        </h5>

                        <p className="mt-1 text-xs text-blue-700">
                          {group.records.length}{" "}
                          matching batch stock records
                        </p>
                      </div>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-xs text-blue-700">
                        Displayed Stock Quantity
                      </p>

                      <p className="mt-1 text-xl font-bold text-blue-900">
                        {formatQuantity(
                          group.quantity
                        )}{" "}
                        units
                      </p>
                    </div>

                  </div>

                  {/* INDIVIDUAL COOLROOM TABLE */}

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1000px] text-left text-sm">
                      <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                        <tr>
                          <th className="px-4 py-4">
                            Coolroom
                          </th>

                          <th className="px-4 py-4">
                            Product
                          </th>

                          <th className="px-4 py-4">
                            Flavour
                          </th>

                          <th className="px-4 py-4">
                            Batch Number
                          </th>

                          <th className="px-4 py-4">
                            Manufacturing Date
                          </th>

                          <th className="px-4 py-4">
                            Expiry Date
                          </th>

                          <th className="px-4 py-4 text-right">
                            Stock Quantity
                          </th>

                          <th className="px-4 py-4">
                            Expiry Status
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-gray-100">

                        {group.records.map((item) => {
                          const status =
                            stockStatus(item);

                          const expired =
                            status === "EXPIRED";

                          return (
                            <tr
                              key={
                                item.stockId ??
                                `${item.coolroomId}-${item.batchId}`
                              }
                              className={`transition ${
                                expired
                                  ? "bg-red-50 hover:bg-red-100"
                                  : "hover:bg-gray-50"
                              }`}
                            >

                              {/* COOLROOM */}

                              <td className="px-4 py-4">
                                <div className="flex items-center gap-2 font-semibold text-gray-800">
                                  <Snowflake
                                    size={16}
                                    className="text-blue-500"
                                  />

                                  {roomName(item)}
                                </div>
                              </td>

                              {/* PRODUCT */}

                              <td className="px-4 py-4">
                                <p className="font-semibold text-gray-900">
                                  {item.productName ||
                                    item.productId ||
                                    "Unknown Product"}
                                </p>

                                <p className="mt-1 text-xs text-gray-400">
                                  {item.productId}
                                </p>
                              </td>

                              {/* FLAVOUR */}

                              <td className="px-4 py-4 text-gray-700">
                                {item.flavour ||
                                  "—"}
                              </td>

                              {/* REGISTERED BATCH NUMBER */}

                              <td className="px-4 py-4">
                                <span className="inline-block rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                  {item.batchNumber ??
                                    "—"}
                                </span>

                                {item.batchId != null && (
                                  <p className="mt-1 text-xs text-gray-400">
                                    ID: {item.batchId}
                                  </p>
                                )}
                              </td>

                              {/* MANUFACTURING DATE */}

                              <td className="whitespace-nowrap px-4 py-4 text-gray-600">
                                {formatDate(
                                  item.manufacturingDate
                                )}
                              </td>

                              {/* EXPIRY DATE */}

                              <td
                                className={`whitespace-nowrap px-4 py-4 ${
                                  expired
                                    ? "font-semibold text-red-600"
                                    : "text-gray-600"
                                }`}
                              >
                                {formatDate(
                                  item.expiryDate
                                )}
                              </td>

                              {/* CURRENT COOLROOM QUANTITY */}

                              <td className="px-4 py-4 text-right">
                                <span
                                  className={`text-base font-bold ${
                                    expired
                                      ? "text-red-600"
                                      : "text-blue-700"
                                  }`}
                                >
                                  {formatQuantity(
                                    item.quantity
                                  )}
                                </span>

                                <span className="ml-1 text-xs text-gray-500">
                                  units
                                </span>
                              </td>

                              {/* EXPIRY STATUS */}

                              <td className="px-4 py-4">
                                {status ===
                                "EXPIRED" ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                                    <AlertTriangle
                                      size={13}
                                    />

                                    Expired
                                  </span>
                                ) : status ===
                                  "AVAILABLE" ? (
                                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                                    Non-expired
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                                    Unknown
                                  </span>
                                )}
                              </td>

                            </tr>
                          );
                        })}

                      </tbody>
                    </table>
                  </div>

                  {/* INDIVIDUAL ROOM FOOTER */}

                  <div className="flex flex-wrap justify-between gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-600">

                    <p>
                      {group.records.length}{" "}
                      displayed batch stock records
                    </p>

                    <p className="font-semibold">
                      Displayed room quantity:{" "}
                      {formatQuantity(
                        group.quantity
                      )}{" "}
                      units
                    </p>

                  </div>

                </div>
              ))}

            </div>

            {/* OVERALL TABLE FOOTER */}

            <div className="flex flex-col justify-between gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4 text-sm sm:flex-row">
              <p className="text-gray-500">
                Showing{" "}
                {filteredStock.length}{" "}
                batch stock records across{" "}
                {groupedStock.length}{" "}
                {groupedStock.length === 1
                  ? "coolroom"
                  : "coolrooms"}.
              </p>

              <p className="font-semibold text-gray-800">
                Displayed Quantity:{" "}
                {formatQuantity(
                  filteredQuantity
                )}{" "}
                units
              </p>
            </div>
          </>
        )}
      </div>

      {/* INFORMATION FOOTNOTE */}

      <p className="text-xs leading-relaxed text-gray-500">
        Inventory quantities represent recorded
        database stock. Stock distribution bars
        show each coolroom's share of total
        recorded stock, not physical storage
        capacity. Non-expired status alone does
        not establish product safety or sales
        availability.
      </p>

      <p className="text-xs leading-relaxed text-gray-500">
        The same production batch can be stored
        in multiple coolrooms. Each coolroom
        displays only its own current stock
        quantity. Unallocated manufactured
        products are not included in this
        inventory overview.
      </p>

      {/* COOLROOM MANAGEMENT INFORMATION */}

      <p className="text-xs leading-relaxed text-gray-500">
        Newly created coolrooms appear after
        refreshing the registered coolroom list.
        Completed stock relocations are reflected
        using updated database stock quantities.
        Removed coolrooms no longer appear when
        no positive stock remains recorded.
        Historical allocation, transfer and
        removal records are maintained separately
        from this current inventory overview.
      </p>

    </div>
  );
}
