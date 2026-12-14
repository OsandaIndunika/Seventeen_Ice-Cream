
import {
  useMemo,
  useState,
} from "react";

import {
  ClipboardList,
  Search,
  RefreshCw,
  CheckCircle2,
  PackageOpen,
  Filter,
  X,
} from "lucide-react";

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

function formatDateTime(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (
    Number.isNaN(date.getTime())
  ) {
    return String(value);
  }

  return date.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",

    year: "numeric",

    month: "short",

    day: "2-digit",

    hour: "2-digit",

    minute: "2-digit",

    second: "2-digit",
  });
}

function coolroomName(item) {
  return (
    item.coolroomName ||
    `Coolroom ${item.coolroomId}`
  );
}

function searchableText(item) {
  return [
    item.allocationId,

    item.requestKey,

    item.productId,

    item.productName,

    item.flavour,

    item.batchNumber,

    item.batchId,

    item.coolroomName,

    item.coolroomId,

    item.allocatedBy,

    item.status,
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
// MAIN ALLOCATION HISTORY COMPONENT
//
// Displays confirmed manual product transfers.
//
// Batch registration is handled separately through:
//
// AdminBatchNumberManagement.jsx
// BatchRegistrationForm.jsx
// BatchNumberHistory.jsx
//
// This component retrieves existing allocation
// records from the parent component.
//
// Database sources:
//
// public.manual_product_allocations
// public.product_batches
// public.coolrooms
// public.wholesale_products
//
// Existing API:
//
// GET /api/admin/sorting/allocations
//
// No inventory modifications are performed here.
// =====================================================

export default function ProductAllocationHistory({
  allocations = [],
  refreshing = false,
  onRefresh,
}) {
  const [search, setSearch] =
    useState("");

  const [roomFilter, setRoomFilter] =
    useState("ALL");

  const [flavourFilter, setFlavourFilter] =
    useState("ALL");

  // New product type filter.

  const [productFilter, setProductFilter] =
    useState("ALL");

  // ===================================================
  // UNIQUE COOLROOM FILTER OPTIONS
  //
  // Historical allocations remain visible even if
  // the destination coolroom becomes inactive.
  // ===================================================

  const roomOptions = useMemo(() => {
    const unique = new Map();

    for (const item of allocations) {
      if (
        item.coolroomId == null
      ) {
        continue;
      }

      const id = String(
        item.coolroomId
      );

      unique.set(
        id,
        coolroomName(item)
      );
    }

    return Array.from(
      unique.entries()
    )
      .map(([id, name]) => ({
        id,
        name,
      }))
      .sort((a, b) =>
        a.name.localeCompare(
          b.name,
          undefined,
          { numeric: true }
        )
      );
  }, [allocations]);

  // ===================================================
  // UNIQUE PRODUCT FILTER OPTIONS
  //
  // Uses historical allocation records instead
  // of the currently active product catalogue.
  // ===================================================

  const productOptions = useMemo(() => {
    const unique = new Map();

    for (const item of allocations) {
      if (item.productId == null) {
        continue;
      }

      const id = String(item.productId);

      if (!unique.has(id)) {
        unique.set(
          id,
          item.productName || id
        );
      }
    }

    return Array.from(unique.entries())
      .map(([id, name]) => ({
        id,
        name,
      }))
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
      );
  }, [allocations]);

  // ===================================================
  // UNIQUE FLAVOUR FILTER OPTIONS
  //
  // When a product is selected, only flavours
  // belonging to that product are displayed.
  // ===================================================

  const flavourOptions = useMemo(() => {
    return Array.from(
      new Set(
        allocations
          .filter(
            (item) =>
              productFilter === "ALL" ||
              String(item.productId) ===
                productFilter
          )
          .map((item) => item.flavour)
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
  }, [
    allocations,
    productFilter,
  ]);

  // ===================================================
  // SEARCH AND FILTER HISTORY
  //
  // Search supports:
  //
  // Allocation ID
  // Request reference
  // Product type
  // Product ID
  // Flavour
  // Production batch number
  // Production batch ID
  // Destination coolroom
  // Administrator
  // Allocation status
  // ===================================================

  const filteredAllocations = useMemo(() => {
    const query = search
      .trim()
      .toLowerCase();

    return allocations.filter(
      (item) => {
        const matchesSearch =
          !query ||
          searchableText(item).includes(
            query
          );

        const matchesRoom =
          roomFilter === "ALL" ||
          String(item.coolroomId) ===
            roomFilter;

        const matchesFlavour =
          flavourFilter === "ALL" ||
          item.flavour ===
            flavourFilter;

        const matchesProduct =
          productFilter === "ALL" ||
          String(item.productId) ===
            productFilter;

        return (
          matchesSearch &&
          matchesRoom &&
          matchesFlavour &&
          matchesProduct
        );
      }
    );
  }, [
    allocations,
    search,
    roomFilter,
    flavourFilter,
    productFilter,
  ]);

  // ===================================================
  // TOTAL QUANTITY OF DISPLAYED RECORDS
  //
  // This is historical allocation quantity.
  //
  // It is NOT:
  //
  // Current available coolroom stock.
  // Current manufactured quantity.
  // Current unallocated production quantity.
  // ===================================================

  const filteredQuantity = useMemo(() => {
    return filteredAllocations.reduce(
      (total, item) => {
        const quantity = Number(
          item.quantity
        );

        return (
          total +
          (Number.isFinite(quantity)
            ? quantity
            : 0)
        );
      },
      0
    );
  }, [filteredAllocations]);

  // ===================================================
  // UNIQUE PRODUCTION BATCH COUNT
  //
  // The same production batch can have multiple
  // completed allocations to different coolrooms.
  //
  // Count unique batch IDs rather than counting
  // each allocation as a new production batch.
  // ===================================================

  const uniqueBatchCount = useMemo(() => {
    const batchIds = new Set();

    for (const item of filteredAllocations) {
      if (item.batchId != null) {
        batchIds.add(
          String(item.batchId)
        );
      }
    }

    return batchIds.size;
  }, [filteredAllocations]);

  // ===================================================
  // DESTINATION COOLROOM COUNT
  // ===================================================

  const uniqueCoolroomCount = useMemo(() => {
    const roomIds = new Set();

    for (const item of filteredAllocations) {
      if (item.coolroomId != null) {
        roomIds.add(
          String(item.coolroomId)
        );
      }
    }

    return roomIds.size;
  }, [filteredAllocations]);

  // ===================================================
  // CLEAR FILTERS
  // ===================================================

  function clearFilters() {
    setSearch("");

    setRoomFilter("ALL");

    setFlavourFilter("ALL");

    setProductFilter("ALL");
  }

  const hasFilters =
    search.trim() !== "" ||
    roomFilter !== "ALL" ||
    flavourFilter !== "ALL" ||
    productFilter !== "ALL";

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="space-y-5">

      {/* HEADER */}

      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <ClipboardList size={25} />
            </div>

            <div>
              <h3 className="text-xl font-bold text-gray-900">
                Product Allocation History
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                View previously confirmed manual
                product allocations, production batch
                numbers and destination coolrooms.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRefresh}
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
              : "Refresh History"}
          </button>
        </div>
      </div>

      {/* SUMMARY */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        {/* ALLOCATION RECORD COUNT */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">
            Matching Allocation Records
          </p>

          <p className="mt-2 text-3xl font-bold text-gray-900">
            {formatQuantity(
              filteredAllocations.length
            )}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Completed transfer records
          </p>
        </div>

        {/* TOTAL ALLOCATED QUANTITY */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">
            Historically Allocated Quantity
          </p>

          <p className="mt-2 text-3xl font-bold text-blue-700">
            {formatQuantity(
              filteredQuantity
            )}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Total units in displayed records
          </p>
        </div>

        {/* UNIQUE PRODUCTION BATCHES */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">
            Unique Production Batches
          </p>

          <p className="mt-2 text-3xl font-bold text-gray-900">
            {formatQuantity(
              uniqueBatchCount
            )}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Distinct batches in matching transfers
          </p>
        </div>

        {/* DESTINATION COOLROOMS */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-gray-500">
            Destination Coolrooms
          </p>

          <p className="mt-2 text-3xl font-bold text-gray-900">
            {formatQuantity(
              uniqueCoolroomCount
            )}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            Rooms in matching allocation records
          </p>
        </div>

      </div>

      {/* HISTORICAL QUANTITY INFORMATION */}

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">

        <p className="font-semibold">
          Allocation History Information
        </p>

        <p className="mt-1 leading-relaxed">
          Each record represents a previously
          completed physical product transfer.
          The remaining quantity is the unallocated
          production quantity immediately after
          that transfer.
        </p>

        <p className="mt-2 leading-relaxed">
          The same registered production batch may
          appear in several allocation records when
          it is distributed across multiple coolrooms.
          Use Coolroom Stock to view actual current
          inventory quantities.
        </p>

      </div>

      {/* SEARCH AND FILTERS */}

      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Filter
              size={18}
              className="text-gray-600"
            />

            <h4 className="font-semibold text-gray-800">
              Search and Filter Allocations
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

            {/* SEARCH */}

            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                type="search"
                aria-label="Search allocation history"
                placeholder="Search product, batch or reference..."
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
              aria-label="Filter by coolroom"
              value={roomFilter}
              onChange={(event) =>
                setRoomFilter(
                  event.target.value
                )
              }
              className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="ALL">
                All Coolrooms
              </option>

              {roomOptions.map((room) => (
                <option
                  key={room.id}
                  value={room.id}
                >
                  {room.name}
                </option>
              ))}
            </select>

            {/* PRODUCT FILTER */}

            <select
              aria-label="Filter by product type"
              value={productFilter}
              onChange={(event) => {
                setProductFilter(
                  event.target.value
                );

                // Reset the previous product's
                // flavour filter.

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
              aria-label="Filter by flavour"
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

        {/* EMPTY HISTORY */}

        {filteredAllocations.length === 0 ? (
          <div className="py-16 text-center">
            <PackageOpen
              size={45}
              className="mx-auto mb-4 text-gray-300"
            />

            <p className="font-semibold text-gray-700">
              {refreshing
                ? "Refreshing allocation history..."
                : hasFilters
                  ? "No matching allocations found"
                  : "No allocation records available"}
            </p>

            <p className="mt-2 text-sm text-gray-500">
              {hasFilters
                ? "Try another search or clear the filters."
                : "Confirmed physical product transfers will appear here."}
            </p>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 text-sm font-semibold text-blue-600 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>

            {/* ALLOCATION HISTORY TABLE */}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                  <tr>
                    <th className="px-4 py-4">
                      Allocation ID
                    </th>

                    <th className="px-4 py-4">
                      Product / Flavour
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
                      Transferred Qty
                    </th>

                    <th className="px-4 py-4">
                      Destination
                    </th>

                    <th className="px-4 py-4 text-right">
                      Remaining at Allocation
                    </th>

                    <th className="px-4 py-4">
                      Allocated By
                    </th>

                    <th className="px-4 py-4">
                      Allocation Date
                    </th>

                    <th className="px-4 py-4">
                      Status
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredAllocations.map(
                    (item) => (
                      <tr
                        key={
                          item.allocationId ||
                          item.requestKey
                        }
                        className="transition hover:bg-gray-50"
                      >

                        {/* ALLOCATION ID */}

                        <td className="px-4 py-4 align-top">
                          <p className="font-semibold text-gray-800">
                            #{item.allocationId}
                          </p>

                          {item.requestKey && (
                            <details className="mt-1">
                              <summary className="cursor-pointer text-xs text-blue-600">
                                Request reference
                              </summary>

                              <p className="mt-2 max-w-[160px] break-all text-xs text-gray-500">
                                {item.requestKey}
                              </p>
                            </details>
                          )}
                        </td>

                        {/* PRODUCT AND FLAVOUR */}

                        <td className="px-4 py-4 align-top">
                          <p className="font-semibold text-gray-900">
                            {item.productName ||
                              item.productId ||
                              "Unknown Product"}
                          </p>

                          <p className="mt-1 text-sm text-gray-600">
                            {item.flavour || "—"}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {item.productId}
                          </p>
                        </td>

                        {/* REGISTERED PRODUCTION BATCH */}

                        <td className="px-4 py-4 align-top">
                          <span className="inline-block rounded-md bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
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

                        <td className="whitespace-nowrap px-4 py-4 align-top text-gray-600">
                          {formatDate(
                            item.manufacturingDate
                          )}
                        </td>

                        {/* EXPIRY DATE */}

                        <td className="whitespace-nowrap px-4 py-4 align-top text-gray-600">
                          {formatDate(
                            item.expiryDate
                          )}
                        </td>

                        {/* HISTORICAL TRANSFER QUANTITY */}

                        <td className="whitespace-nowrap px-4 py-4 text-right align-top">
                          <p className="font-bold text-blue-700">
                            {formatQuantity(
                              item.quantity
                            )}
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            units
                          </p>
                        </td>

                        {/* DESTINATION COOLROOM */}

                        <td className="px-4 py-4 align-top font-medium text-gray-800">
                          {coolroomName(item)}
                        </td>

                        {/* HISTORICAL REMAINING QUANTITY */}

                        <td className="px-4 py-4 text-right align-top">
                          <p
                            className={`font-medium ${
                              item.remainingQuantity != null &&
                              Number(
                                item.remainingQuantity
                              ) === 0
                                ? "text-green-700"
                                : "text-gray-700"
                            }`}
                          >
                            {formatQuantity(
                              item.remainingQuantity
                            )}
                          </p>

                          {item.remainingQuantity != null &&
                            item.remainingQuantity !== "" &&
                            Number(
                              item.remainingQuantity
                            ) === 0 && (
                              <p className="mt-1 text-xs text-green-700">
                                Fully allocated at transfer
                              </p>
                            )}
                        </td>

                        {/* ALLOCATED BY */}

                        <td className="px-4 py-4 align-top text-gray-600">
                          {item.allocatedBy ||
                            "—"}
                        </td>

                        {/* DATE AND TIME */}

                        <td className="whitespace-nowrap px-4 py-4 align-top text-gray-600">
                          {formatDateTime(
                            item.allocatedAt
                          )}
                        </td>

                        {/* STATUS */}

                        <td className="px-4 py-4 align-top">
                          {item.status ===
                          "COMPLETED" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                              <CheckCircle2
                                size={14}
                              />

                              Completed
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-gray-600">
                              {item.status ||
                                "Unknown"}
                            </span>
                          )}
                        </td>

                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            {/* TABLE FOOTER */}

            <div className="flex flex-col justify-between gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4 text-xs text-gray-500 sm:flex-row">
              <p>
                Showing{" "}
                {filteredAllocations.length}{" "}
                of {allocations.length} loaded
                allocation records.
              </p>

              <p>
                The backend returns the latest
                200 allocation records.
              </p>
            </div>

          </>
        )}
      </div>

      {/* INFORMATION FOOTNOTE */}

      <p className="text-xs leading-relaxed text-gray-500">
        Allocation history records previously
        completed physical transfers. Products
        may subsequently be transferred out of
        coolrooms to delivery vehicles or other
        authorized destinations. Historical
        allocation quantities therefore do not
        necessarily represent current stock.
      </p>

    </div>
  );
}
