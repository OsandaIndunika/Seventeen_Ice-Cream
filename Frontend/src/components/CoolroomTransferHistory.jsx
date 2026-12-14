
import {
    useMemo,
    useState,
  } from "react";
  
  import {
    ArrowRightLeft,
    History,
    ClipboardList,
    Search,
    RefreshCw,
    CheckCircle2,
    PackageOpen,
    Snowflake,
    Trash2,
    Boxes,
    Filter,
    X,
    ArrowRight,
    Warehouse,
    Info,
  } from "lucide-react";
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const CARD_CLASS =
    "rounded-2xl border border-gray-200 " +
    "bg-white shadow-sm";
  
  const FILTER_CLASS =
    "w-full rounded-lg border border-gray-300 " +
    "bg-white px-3 py-2.5 text-sm text-gray-700 " +
    "outline-none focus:border-blue-500 " +
    "focus:ring-2 focus:ring-blue-100";
  
  const TABLE_HEADER_CLASS =
    "whitespace-nowrap px-4 py-4 " +
    "text-xs font-semibold uppercase " +
    "tracking-wide text-gray-600";
  
  const TABLE_CELL_CLASS =
    "px-4 py-4 align-top text-gray-700";
  
  // =====================================================
  // HELPERS
  // =====================================================
  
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
  
  // =====================================================
  // TRANSFER RESPONSE HELPERS
  //
  // Supports the existing camelCase JSON aliases
  // and common compatibility field names.
  //
  // These helpers do not calculate or modify
  // actual database inventory.
  // =====================================================
  
  function transferId(item) {
    return (
      item.transferId ??
      item.relocationId ??
      item.id ??
      null
    );
  }
  
  function removalId(item) {
    return (
      item.removalId ??
      item.operationId ??
      item.id ??
      null
    );
  }
  
  function operationReference(item) {
    return (
      item.operationKey ??
      item.requestKey ??
      item.removalKey ??
      item.transferKey ??
      null
    );
  }
  
  function sourceRoomId(item) {
    return (
      item.sourceCoolroomId ??
      item.fromCoolroomId ??
      item.coolroomId ??
      null
    );
  }
  
  function sourceRoomName(item) {
    const id = sourceRoomId(item);
  
    return (
      item.sourceCoolroomName ||
      item.fromCoolroomName ||
      item.coolroomName ||
      (
        id != null
          ? `Coolroom ${id}`
          : "—"
      )
    );
  }
  
  function destinationRoomId(item) {
    return (
      item.destinationCoolroomId ??
      item.targetCoolroomId ??
      item.toCoolroomId ??
      null
    );
  }
  
  function destinationRoomName(item) {
    const id =
      destinationRoomId(item);
  
    return (
      item.destinationCoolroomName ||
      item.targetCoolroomName ||
      item.toCoolroomName ||
      (
        id != null
          ? `Coolroom ${id}`
          : "—"
      )
    );
  }
  
  function transferredQuantity(item) {
    return (
      item.quantity ??
      item.transferredQuantity ??
      item.relocatedQuantity ??
      null
    );
  }
  
  function removedStockQuantity(item) {
    return (
      item.totalRelocatedQuantity ??
      item.totalTransferredQuantity ??
      item.relocatedQuantity ??
      item.transferredQuantity ??
      item.totalQuantity ??
      item.quantity ??
      null
    );
  }
  
  function transferDate(item) {
    return (
      item.transferredAt ??
      item.relocatedAt ??
      item.createdAt ??
      item.removedAt ??
      null
    );
  }
  
  function removalDate(item) {
    return (
      item.removedAt ??
      item.deactivatedAt ??
      item.completedAt ??
      item.createdAt ??
      null
    );
  }
  
  function transferAdministrator(item) {
    return (
      item.transferredBy ??
      item.relocatedBy ??
      item.performedBy ??
      item.adminEmail ??
      item.removedBy ??
      "—"
    );
  }
  
  function removalAdministrator(item) {
    return (
      item.removedBy ??
      item.deactivatedBy ??
      item.performedBy ??
      item.adminEmail ??
      "—"
    );
  }
  
  function manufacturingDate(item) {
    return (
      item.manufacturingDate ??
      item.manufacturedDate ??
      null
    );
  }
  
  // =====================================================
  // SEARCHABLE TRANSFER TEXT
  // =====================================================
  
  function transferSearchText(item) {
    return [
      transferId(item),
  
      removalId(item),
  
      operationReference(item),
  
      item.productId,
  
      item.productName,
  
      item.flavour,
  
      item.batchId,
  
      item.batchNumber,
  
      sourceRoomId(item),
  
      sourceRoomName(item),
  
      destinationRoomId(item),
  
      destinationRoomName(item),
  
      transferAdministrator(item),
  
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
  // SEARCHABLE REMOVAL TEXT
  // =====================================================
  
  function removalSearchText(item) {
    return [
      removalId(item),
  
      operationReference(item),
  
      sourceRoomId(item),
  
      sourceRoomName(item),
  
      item.coolroomCode,
  
      removalAdministrator(item),
  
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
  // STATUS DISPLAY
  //
  // A missing explicit status uses the fact that
  // the backend history endpoint returns completed
  // historical operations.
  //
  // Unknown explicit statuses remain visible.
  // =====================================================
  
  function HistoryStatus({
    status,
    removal = false,
  }) {
    const normalized =
      String(status ?? "")
        .trim()
        .toUpperCase();
  
    const completed =
      !normalized ||
      normalized === "COMPLETED" ||
      normalized === "SUCCESS" ||
      normalized === "REMOVED" ||
      normalized === "DEACTIVATED";
  
    if (completed) {
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
  
          <CheckCircle2 size={14} />
  
          {removal
            ? "Removed"
            : "Completed"}
  
        </span>
      );
    }
  
    return (
      <span className="inline-block rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
  
        {normalized.replaceAll("_", " ")}
  
      </span>
    );
  }
  
  // =====================================================
  // OPERATION REFERENCE DISPLAY
  // =====================================================
  
  function OperationReference({
    value,
  }) {
    if (!value) {
      return null;
    }
  
    return (
      <details className="mt-2">
  
        <summary className="cursor-pointer text-xs font-medium text-blue-600 hover:text-blue-800">
  
          Operation reference
  
        </summary>
  
        <p className="mt-2 max-w-[180px] break-all rounded-md bg-gray-50 p-2 text-xs text-gray-500">
  
          {String(value)}
  
        </p>
  
      </details>
    );
  }
  
  // =====================================================
  // EMPTY HISTORY COMPONENT
  // =====================================================
  
  function EmptyHistory({
    filtered = false,
    removal = false,
    onClear,
  }) {
    return (
      <div className="px-5 py-16 text-center">
  
        <PackageOpen
          size={45}
          className="mx-auto mb-4 text-gray-300"
        />
  
        <p className="font-semibold text-gray-700">
  
          {filtered
            ? "No matching history records"
            : removal
            ? "No coolroom removal records"
            : "No stock relocation records"}
  
        </p>
  
        <p className="mt-2 text-sm text-gray-500">
  
          {filtered
            ? "Try another search or clear the filters."
            : removal
            ? "Successfully removed coolrooms will appear here."
            : "Completed coolroom stock relocations will appear here."}
  
        </p>
  
        {filtered && (
          <button
            type="button"
            onClick={onClear}
            className="mt-4 text-sm font-semibold text-blue-600 hover:underline"
          >
  
            Clear Filters
  
          </button>
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // MAIN COOLROOM TRANSFER HISTORY COMPONENT
  //
  // Props supplied by AdminCoolroomManagement.jsx:
  //
  // transfers
  // removals
  // refreshing
  // onRefresh
  //
  // All records are obtained through:
  //
  // adminCoolroomApi.js
  //
  // GET /api/admin/coolrooms/transfers
  //
  // GET /api/admin/coolrooms/removal-history
  //
  // No stock modifications are performed here.
  // =====================================================
  
  export default function CoolroomTransferHistory({
    transfers = [],
  
    removals = [],
  
    refreshing = false,
  
    onRefresh,
  }) {
    // ===================================================
    // INTERNAL HISTORY NAVIGATION
    // ===================================================
  
    const [activeTab, setActiveTab] =
      useState("transfers");
  
    // ===================================================
    // TRANSFER HISTORY FILTERS
    // ===================================================
  
    const [
      transferSearch,
      setTransferSearch,
    ] = useState("");
  
    const [
      sourceFilter,
      setSourceFilter,
    ] = useState("ALL");
  
    const [
      destinationFilter,
      setDestinationFilter,
    ] = useState("ALL");
  
    const [
      flavourFilter,
      setFlavourFilter,
    ] = useState("ALL");
  
    // ===================================================
    // REMOVAL HISTORY FILTERS
    // ===================================================
  
    const [
      removalSearch,
      setRemovalSearch,
    ] = useState("");
  
    const [
      removedRoomFilter,
      setRemovedRoomFilter,
    ] = useState("ALL");
  
    // ===================================================
    // UNIQUE SOURCE COOLROOMS
    //
    // Historical inactive coolrooms remain
    // available in the filter.
    // ===================================================
  
    const sourceRoomOptions = useMemo(() => {
      const unique = new Map();
  
      for (const item of transfers) {
        const id = sourceRoomId(item);
  
        if (id == null) {
          continue;
        }
  
        unique.set(
          String(id),
  
          sourceRoomName(item)
        );
      }
  
      return Array.from(unique.entries())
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
    }, [transfers]);
  
    // ===================================================
    // UNIQUE DESTINATION COOLROOMS
    // ===================================================
  
    const destinationRoomOptions = useMemo(() => {
      const unique = new Map();
  
      for (const item of transfers) {
        const id =
          destinationRoomId(item);
  
        if (id == null) {
          continue;
        }
  
        unique.set(
          String(id),
  
          destinationRoomName(item)
        );
      }
  
      return Array.from(unique.entries())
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
    }, [transfers]);
  
    // ===================================================
    // UNIQUE PRODUCT FLAVOURS
    // ===================================================
  
    const flavourOptions = useMemo(() => {
      return Array.from(
        new Set(
          transfers
            .map((item) => item.flavour)
            .filter(Boolean)
        )
      ).sort((a, b) =>
        a.localeCompare(b)
      );
    }, [transfers]);
  
    // ===================================================
    // UNIQUE REMOVED COOLROOMS
    // ===================================================
  
    const removedRoomOptions = useMemo(() => {
      const unique = new Map();
  
      for (const item of removals) {
        const id = sourceRoomId(item);
  
        if (id == null) {
          continue;
        }
  
        unique.set(
          String(id),
  
          sourceRoomName(item)
        );
      }
  
      return Array.from(unique.entries())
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
    }, [removals]);
  
    // ===================================================
    // FILTER STOCK RELOCATION HISTORY
    // ===================================================
  
    const filteredTransfers = useMemo(() => {
      const query = transferSearch
        .trim()
        .toLowerCase();
  
      return transfers.filter((item) => {
        const matchesSearch =
          !query ||
          transferSearchText(item).includes(
            query
          );
  
        const matchesSource =
          sourceFilter === "ALL" ||
          String(sourceRoomId(item)) ===
            sourceFilter;
  
        const matchesDestination =
          destinationFilter === "ALL" ||
          String(
            destinationRoomId(item)
          ) === destinationFilter;
  
        const matchesFlavour =
          flavourFilter === "ALL" ||
          item.flavour === flavourFilter;
  
        return (
          matchesSearch &&
          matchesSource &&
          matchesDestination &&
          matchesFlavour
        );
      });
    }, [
      transfers,
      transferSearch,
      sourceFilter,
      destinationFilter,
      flavourFilter,
    ]);
  
    // ===================================================
    // FILTER REMOVAL HISTORY
    // ===================================================
  
    const filteredRemovals = useMemo(() => {
      const query = removalSearch
        .trim()
        .toLowerCase();
  
      return removals.filter((item) => {
        const matchesSearch =
          !query ||
          removalSearchText(item).includes(
            query
          );
  
        const matchesRoom =
          removedRoomFilter === "ALL" ||
          String(sourceRoomId(item)) ===
            removedRoomFilter;
  
        return (
          matchesSearch &&
          matchesRoom
        );
      });
    }, [
      removals,
      removalSearch,
      removedRoomFilter,
    ]);
  
    // ===================================================
    // HISTORICALLY RELOCATED QUANTITY
    //
    // These totals are historical movements.
    //
    // Do not add them to current coolroom stock.
    //
    // A product may have been relocated more
    // than once during different operations.
    // ===================================================
  
    const totalRelocatedQuantity = useMemo(() => {
      return transfers.reduce(
        (total, item) =>
          total +
          numberValue(
            transferredQuantity(item)
          ),
  
        0
      );
    }, [transfers]);
  
    const filteredRelocatedQuantity =
      useMemo(() => {
        return filteredTransfers.reduce(
          (total, item) =>
            total +
            numberValue(
              transferredQuantity(item)
            ),
  
          0
        );
      }, [filteredTransfers]);
  
    const transferQuantitiesKnown =
      transfers.every(
        (item) =>
          transferredQuantity(item) != null &&
          Number.isSafeInteger(
            Number(transferredQuantity(item))
          ) &&
          Number(transferredQuantity(item)) >= 0
      );
  
    const filteredTransferQuantitiesKnown =
      filteredTransfers.every(
        (item) =>
          transferredQuantity(item) != null &&
          Number.isSafeInteger(
            Number(transferredQuantity(item))
          ) &&
          Number(transferredQuantity(item)) >= 0
      );
  
    // ===================================================
    // EMPTY COOLROOM REMOVAL COUNT
    //
    // Only count removals whose recorded quantity
    // explicitly equals zero.
    //
    // Missing quantity does not mean zero.
    // ===================================================
  
    const emptyRemovalCount = useMemo(() => {
      return removals.filter(
        (item) => {
          const quantity =
            removedStockQuantity(item);
  
          return (
            quantity != null &&
            quantity !== "" &&
            Number(quantity) === 0
          );
        }
      ).length;
    }, [removals]);
  
    // ===================================================
    // CLEAR FILTERS
    // ===================================================
  
    function clearTransferFilters() {
      setTransferSearch("");
  
      setSourceFilter("ALL");
  
      setDestinationFilter("ALL");
  
      setFlavourFilter("ALL");
    }
  
    function clearRemovalFilters() {
      setRemovalSearch("");
  
      setRemovedRoomFilter("ALL");
    }
  
    const hasTransferFilters =
      transferSearch.trim() !== "" ||
      sourceFilter !== "ALL" ||
      destinationFilter !== "ALL" ||
      flavourFilter !== "ALL";
  
    const hasRemovalFilters =
      removalSearch.trim() !== "" ||
      removedRoomFilter !== "ALL";
  
    // ===================================================
    // SUMMARY CARDS
    // ===================================================
  
    const summaryCards = [
      {
        label: "Relocation Records",
  
        value:
          transfers.length,
  
        icon: ArrowRightLeft,
  
        iconClass:
          "bg-blue-100 text-blue-700",
      },
  
      {
        label: "Historically Relocated Units",
  
        value:
          transferQuantitiesKnown
            ? totalRelocatedQuantity
            : null,
  
        icon: Boxes,
  
        iconClass:
          "bg-indigo-100 text-indigo-700",
      },
  
      {
        label: "Removal Records",
  
        value:
          removals.length,
  
        icon: Trash2,
  
        iconClass:
          "bg-red-100 text-red-700",
      },
  
      {
        label: "Empty Coolrooms Removed",
  
        value:
          emptyRemovalCount,
  
        icon: Warehouse,
  
        iconClass:
          "bg-green-100 text-green-700",
      },
    ];
  
    // ===================================================
    // HISTORY NAVIGATION TABS
    // ===================================================
  
    const tabs = [
      {
        id: "transfers",
  
        label: "Stock Relocation History",
  
        icon: ArrowRightLeft,
      },
  
      {
        id: "removals",
  
        label: "Coolroom Removal History",
  
        icon: History,
      },
    ];
  
    // ===================================================
    // RENDER
    // ===================================================
  
    return (
      <div className="space-y-6">
  
        {/* ===============================================
            HEADER
            =============================================== */}
  
        <div className={`${CARD_CLASS} p-5 sm:p-6`}>
  
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
  
            <div className="flex items-start gap-3">
  
              <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
  
                <History size={26} />
  
              </div>
  
              <div>
  
                <h3 className="text-xl font-bold text-gray-900">
                  Coolroom Relocation & Removal History
                </h3>
  
                <p className="mt-1 text-sm text-gray-500">
                  View recorded stock relocations
                  and previously removed factory
                  coolrooms.
                </p>
  
              </div>
  
            </div>
  
            <button
              type="button"
              onClick={onRefresh}
              disabled={
                refreshing ||
                typeof onRefresh !== "function"
              }
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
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
  
        {/* ===============================================
            HISTORY SUMMARY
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
  
                    <p className="mt-1 text-xs text-gray-400">
                      Loaded history records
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
            HISTORY INFORMATION
            =============================================== */}
  
        <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">
  
          <Info
            size={20}
            className="mt-0.5 shrink-0"
          />
  
          <p className="text-sm leading-relaxed">
            These records represent previously completed
            stock relocations and coolroom removals.
            Historical transferred quantities are not
            current available inventory. Original
            production batch information and removed
            coolroom references are preserved.
          </p>
  
        </div>
  
        {/* ===============================================
            HISTORY NAVIGATION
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
                onClick={() =>
                  setActiveTab(tab.id)
                }
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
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
            STOCK RELOCATION HISTORY
            =============================================== */}
  
        {activeTab === "transfers" && (
          <div className={CARD_CLASS}>
  
            {/* TRANSFER HISTORY HEADER */}
  
            <div className="border-b border-gray-200 p-5">
  
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
  
                <div className="flex items-center gap-2">
  
                  <ClipboardList
                    size={20}
                    className="text-blue-600"
                  />
  
                  <h4 className="text-lg font-bold text-gray-900">
                    Coolroom Stock Relocations
                  </h4>
  
                </div>
  
                <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800">
  
                  Displayed Quantity:{" "}
  
                  {formatQuantity(
                    filteredTransferQuantitiesKnown
                      ? filteredRelocatedQuantity
                      : null
                  )}{" "}
  
                  units
  
                </div>
  
              </div>
  
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700">
  
                <Filter size={17} />
  
                Search and Filter Relocations
  
              </div>
  
              {/* TRANSFER SEARCH AND FILTERS */}
  
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
  
                {/* SEARCH */}
  
                <div className="relative">
  
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
  
                  <input
                    type="search"
                    aria-label="Search stock relocation history"
                    placeholder="Search product, batch..."
                    value={transferSearch}
                    onChange={(event) =>
                      setTransferSearch(
                        event.target.value
                      )
                    }
                    className={`${FILTER_CLASS} pl-10`}
                  />
  
                </div>
  
                {/* SOURCE COOLROOM */}
  
                <select
                  aria-label="Filter by source coolroom"
                  value={sourceFilter}
                  onChange={(event) =>
                    setSourceFilter(
                      event.target.value
                    )
                  }
                  className={FILTER_CLASS}
                >
  
                  <option value="ALL">
                    All Source Coolrooms
                  </option>
  
                  {sourceRoomOptions.map(
                    (room) => (
                      <option
                        key={room.id}
                        value={room.id}
                      >
  
                        {room.name}
  
                      </option>
                    )
                  )}
  
                </select>
  
                {/* DESTINATION COOLROOM */}
  
                <select
                  aria-label="Filter by destination coolroom"
                  value={destinationFilter}
                  onChange={(event) =>
                    setDestinationFilter(
                      event.target.value
                    )
                  }
                  className={FILTER_CLASS}
                >
  
                  <option value="ALL">
                    All Destinations
                  </option>
  
                  {destinationRoomOptions.map(
                    (room) => (
                      <option
                        key={room.id}
                        value={room.id}
                      >
  
                        {room.name}
  
                      </option>
                    )
                  )}
  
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
                  className={FILTER_CLASS}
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
  
              {/* CLEAR TRANSFER FILTERS */}
  
              {hasTransferFilters && (
                <button
                  type="button"
                  onClick={clearTransferFilters}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800"
                >
  
                  <X size={16} />
  
                  Clear Filters
  
                </button>
              )}
  
            </div>
  
            {/* ===========================================
                RELOCATION HISTORY TABLE
                =========================================== */}
  
            {filteredTransfers.length === 0 ? (
  
              <EmptyHistory
                filtered={hasTransferFilters}
                onClear={clearTransferFilters}
              />
  
            ) : (
  
              <>
  
                <div className="overflow-x-auto">
  
                  <table className="w-full min-w-[1400px] text-left text-sm">
  
                    <thead className="border-b border-gray-200 bg-gray-50">
  
                      <tr>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Transfer ID
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Source Coolroom
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Destination Coolroom
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Product / Flavour
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Batch Number
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Manufacturing Date
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Expiry Date
                        </th>
  
                        <th className={`${TABLE_HEADER_CLASS} text-right`}>
                          Relocated Qty
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Relocated By
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Relocation Date
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Status
                        </th>
  
                      </tr>
  
                    </thead>
  
                    <tbody className="divide-y divide-gray-100">
  
                      {filteredTransfers.map(
                        (item, index) => (
                          <tr
                            key={
                              transferId(item) ??
                              `${operationReference(item)}-${item.batchId}-${destinationRoomId(item)}-${index}`
                            }
                            className="transition hover:bg-gray-50"
                          >
  
                            {/* TRANSFER ID */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <p className="font-semibold text-gray-900">
  
                                {transferId(item) != null
                                  ? `#${transferId(item)}`
                                  : "—"}
  
                              </p>
  
                              <OperationReference
                                value={
                                  operationReference(item)
                                }
                              />
  
                            </td>
  
                            {/* SOURCE COOLROOM */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <div className="flex items-start gap-2">
  
                                <Snowflake
                                  size={17}
                                  className="mt-0.5 shrink-0 text-gray-500"
                                />
  
                                <span className="font-medium">
  
                                  {sourceRoomName(item)}
  
                                </span>
  
                              </div>
  
                            </td>
  
                            {/* DESTINATION COOLROOM */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <div className="flex items-start gap-2 font-semibold text-blue-700">
  
                                <ArrowRight
                                  size={17}
                                  className="mt-0.5 shrink-0"
                                />
  
                                {destinationRoomName(item)}
  
                              </div>
  
                            </td>
  
                            {/* PRODUCT AND FLAVOUR */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <p className="font-semibold text-gray-900">
  
                                {item.productName ||
                                  item.productId ||
                                  "—"}
  
                              </p>
  
                              <p className="mt-1 text-sm text-gray-600">
  
                                {item.flavour || "—"}
  
                              </p>
  
                              {item.productId && (
                                <p className="mt-1 text-xs text-gray-400">
  
                                  {item.productId}
  
                                </p>
                              )}
  
                            </td>
  
                            {/* BATCH NUMBER */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <span className="inline-block rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">
  
                                {item.batchNumber ||
                                  "—"}
  
                              </span>
  
                            </td>
  
                            {/* MANUFACTURING DATE */}
  
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
  
                              {formatDate(
                                manufacturingDate(item)
                              )}
  
                            </td>
  
                            {/* EXPIRY DATE */}
  
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
  
                              {formatDate(
                                item.expiryDate
                              )}
  
                            </td>
  
                            {/* RELOCATED QUANTITY */}
  
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap text-right`}>
  
                              <span className="font-bold text-blue-700">
  
                                {formatQuantity(
                                  transferredQuantity(item)
                                )}
  
                              </span>
  
                              <span className="ml-1 text-xs text-gray-500">
                                units
                              </span>
  
                            </td>
  
                            {/* ADMINISTRATOR */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              {transferAdministrator(item)}
  
                            </td>
  
                            {/* TRANSFER DATE */}
  
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
  
                              {formatDateTime(
                                transferDate(item)
                              )}
  
                            </td>
  
                            {/* TRANSFER STATUS */}
  
                            <td className={TABLE_CELL_CLASS}>
  
                              <HistoryStatus
                                status={item.status}
                              />
  
                            </td>
  
                          </tr>
                        )
                      )}
  
                    </tbody>
  
                  </table>
  
                </div>
  
                {/* TABLE FOOTER */}
  
                <div className="flex flex-col justify-between gap-2 rounded-b-2xl border-t border-gray-200 bg-gray-50 px-5 py-4 text-xs text-gray-500 sm:flex-row">
  
                  <p>
  
                    Showing{" "}
  
                    {filteredTransfers.length}
  
                    {" "}of{" "}
  
                    {transfers.length}
  
                    {" "}loaded relocation records.
  
                  </p>
  
                  <p className="font-semibold text-gray-700">
  
                    Displayed relocated quantity:{" "}
  
                    {formatQuantity(
                      filteredTransferQuantitiesKnown
                        ? filteredRelocatedQuantity
                        : null
                    )}{" "}
  
                    units
  
                  </p>
  
                </div>
  
              </>
  
            )}
  
          </div>
        )}
  
        {/* ===============================================
            COOLROOM REMOVAL HISTORY
            =============================================== */}
  
        {activeTab === "removals" && (
          <div className={CARD_CLASS}>
  
            {/* REMOVAL HISTORY HEADER */}
  
            <div className="border-b border-gray-200 p-5">
  
              <div className="mb-4 flex items-center gap-2">
  
                <Trash2
                  size={20}
                  className="text-red-600"
                />
  
                <h4 className="text-lg font-bold text-gray-900">
                  Removed Factory Coolrooms
                </h4>
  
              </div>
  
              <p className="mb-4 text-sm text-gray-500">
                Previously removed coolrooms are retained
                for historical auditing and existing
                inventory references.
              </p>
  
              {/* REMOVAL FILTERS */}
  
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  
                {/* SEARCH */}
  
                <div className="relative">
  
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
  
                  <input
                    type="search"
                    aria-label="Search coolroom removal history"
                    placeholder="Search coolroom, admin or reference..."
                    value={removalSearch}
                    onChange={(event) =>
                      setRemovalSearch(
                        event.target.value
                      )
                    }
                    className={`${FILTER_CLASS} pl-10`}
                  />
  
                </div>
  
                {/* REMOVED COOLROOM FILTER */}
  
                <select
                  aria-label="Filter removed coolrooms"
                  value={removedRoomFilter}
                  onChange={(event) =>
                    setRemovedRoomFilter(
                      event.target.value
                    )
                  }
                  className={FILTER_CLASS}
                >
  
                  <option value="ALL">
                    All Removed Coolrooms
                  </option>
  
                  {removedRoomOptions.map(
                    (room) => (
                      <option
                        key={room.id}
                        value={room.id}
                      >
  
                        {room.name}
  
                      </option>
                    )
                  )}
  
                </select>
  
              </div>
  
              {/* CLEAR REMOVAL FILTERS */}
  
              {hasRemovalFilters && (
                <button
                  type="button"
                  onClick={clearRemovalFilters}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800"
                >
  
                  <X size={16} />
  
                  Clear Filters
  
                </button>
              )}
  
            </div>
  
            {/* ===========================================
                REMOVAL HISTORY TABLE
                =========================================== */}
  
            {filteredRemovals.length === 0 ? (
  
              <EmptyHistory
                removal={true}
                filtered={hasRemovalFilters}
                onClear={clearRemovalFilters}
              />
  
            ) : (
  
              <>
  
                <div className="overflow-x-auto">
  
                  <table className="w-full min-w-[1150px] text-left text-sm">
  
                    <thead className="border-b border-gray-200 bg-gray-50">
  
                      <tr>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Removal ID
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Removed Coolroom
                        </th>
  
                        <th className={`${TABLE_HEADER_CLASS} text-right`}>
                          Relocated Units
                        </th>
  
                        <th className={`${TABLE_HEADER_CLASS} text-right`}>
                          Batch Count
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Removal Type
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Removed By
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Removal Date
                        </th>
  
                        <th className={TABLE_HEADER_CLASS}>
                          Status
                        </th>
  
                      </tr>
  
                    </thead>
  
                    <tbody className="divide-y divide-gray-100">
  
                      {filteredRemovals.map(
                        (item, index) => {
                          const quantity =
                            removedStockQuantity(item);
  
                          const quantityKnown =
                            quantity != null &&
                            quantity !== "" &&
                            Number.isSafeInteger(
                              Number(quantity)
                            ) &&
                            Number(quantity) >= 0;
  
                          const wasEmpty =
                            quantityKnown &&
                            Number(quantity) === 0;
  
                          const batchCount =
                            item.relocatedBatchCount ??
                            item.transferredBatchCount ??
                            item.batchCount ??
                            null;
  
                          return (
                            <tr
                              key={
                                removalId(item) ??
                                operationReference(item) ??
                                `${sourceRoomId(item)}-${index}`
                              }
                              className="transition hover:bg-gray-50"
                            >
  
                              {/* REMOVAL ID */}
  
                              <td className={TABLE_CELL_CLASS}>
  
                                <p className="font-semibold text-gray-900">
  
                                  {removalId(item) != null
                                    ? `#${removalId(item)}`
                                    : "—"}
  
                                </p>
  
                                <OperationReference
                                  value={
                                    operationReference(item)
                                  }
                                />
  
                              </td>
  
                              {/* REMOVED COOLROOM */}
  
                              <td className={TABLE_CELL_CLASS}>
  
                                <div className="flex items-start gap-2">
  
                                  <Snowflake
                                    size={17}
                                    className="mt-0.5 shrink-0 text-gray-500"
                                  />
  
                                  <div>
  
                                    <p className="font-semibold text-gray-900">
  
                                      {sourceRoomName(item)}
  
                                    </p>
  
                                    {item.coolroomCode && (
                                      <p className="mt-1 text-xs text-gray-400">
  
                                        {item.coolroomCode}
  
                                      </p>
                                    )}
  
                                  </div>
  
                                </div>
  
                              </td>
  
                              {/* TOTAL RELOCATED UNITS */}
  
                              <td className={`${TABLE_CELL_CLASS} whitespace-nowrap text-right font-bold text-blue-700`}>
  
                                {formatQuantity(
                                  quantity
                                )}
  
                              </td>
  
                              {/* NUMBER OF BATCHES */}
  
                              <td className={`${TABLE_CELL_CLASS} text-right font-semibold`}>
  
                                {formatQuantity(
                                  batchCount
                                )}
  
                              </td>
  
                              {/* REMOVAL TYPE */}
  
                              <td className={TABLE_CELL_CLASS}>
  
                                {!quantityKnown ? (
  
                                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600">
  
                                    Not recorded
  
                                  </span>
  
                                ) : wasEmpty ? (
  
                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
  
                                    <PackageOpen size={14} />
  
                                    Empty Coolroom
  
                                  </span>
  
                                ) : (
  
                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">
  
                                    <ArrowRightLeft size={14} />
  
                                    Stock Relocated
  
                                  </span>
  
                                )}
  
                              </td>
  
                              {/* RESPONSIBLE ADMINISTRATOR */}
  
                              <td className={TABLE_CELL_CLASS}>
  
                                {removalAdministrator(item)}
  
                              </td>
  
                              {/* REMOVAL DATE */}
  
                              <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
  
                                {formatDateTime(
                                  removalDate(item)
                                )}
  
                              </td>
  
                              {/* REMOVAL STATUS */}
  
                              <td className={TABLE_CELL_CLASS}>
  
                                <HistoryStatus
                                  removal={true}
                                  status={item.status}
                                />
  
                              </td>
  
                            </tr>
                          );
                        }
                      )}
  
                    </tbody>
  
                  </table>
  
                </div>
  
                {/* REMOVAL TABLE FOOTER */}
  
                <div className="rounded-b-2xl border-t border-gray-200 bg-gray-50 px-5 py-4 text-xs text-gray-500">
  
                  Showing{" "}
  
                  {filteredRemovals.length}
  
                  {" "}of{" "}
  
                  {removals.length}
  
                  {" "}loaded removal records.
  
                </div>
  
              </>
  
            )}
  
          </div>
        )}
  
        {/* ===============================================
            HISTORICAL AUDIT FOOTNOTE
            =============================================== */}
  
        <p className="text-xs leading-relaxed text-gray-500">
  
          History records are read-only. Removing
          a coolroom does not delete previous
          production batches, allocation history
          or delivery transfer references.
          All dates and times are displayed using
          the Asia/Colombo time zone where applicable.
          Summary quantities are based on the loaded
          historical records, not lifetime inventory
          totals.
  
        </p>
  
      </div>
    );
  }
  