
import {
    useMemo,
    useState,
  } from "react";
  
  import {
    ClipboardList,
    Search,
    Filter,
    RefreshCw,
    Loader2,
    Package,
    ChevronLeft,
    ChevronRight,
    AlertCircle,
    CalendarDays,
  } from "lucide-react";
  
  // ======================================================
  // THEME CONFIGURATION
  // ======================================================
  
  const PRIMARY = "#3654FF";
  const NAVY = "#17265B";
  
  const FACTORY_TIME_ZONE = "Asia/Colombo";
  
  const PAGE_SIZE = 10;
  
  // ======================================================
  // COMMON INPUT STYLE
  // ======================================================
  
  const INPUT_CLASS =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
  
  // ======================================================
  // BATCH STATUS CONFIGURATION
  //
  // Status values are returned by:
  //
  // ProductionManagementService.java
  // ======================================================
  
  const STATUS_OPTIONS = [
  
    {
      value: "UNALLOCATED",
      label: "Unallocated",
      className:
        "border-blue-200 bg-blue-50 text-blue-700",
    },
  
    {
      value: "PARTIALLY_ALLOCATED",
      label: "Partially Allocated",
      className:
        "border-amber-200 bg-amber-50 text-amber-700",
    },
  
    {
      value: "FULLY_ALLOCATED",
      label: "Fully Allocated",
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  
    {
      value: "EXPIRED",
      label: "Expired",
      className:
        "border-red-200 bg-red-50 text-red-700",
    },
  
    {
      value: "INCOMPLETE",
      label: "Incomplete",
      className:
        "border-slate-200 bg-slate-100 text-slate-600",
    },
  
    {
      value: "INVALID",
      label: "Invalid",
      className:
        "border-red-200 bg-red-50 text-red-700",
    },
  
  ];
  
  // ======================================================
  // FORMAT NUMERIC QUANTITIES
  //
  // NULL quantities remain unknown.
  //
  // Historical missing quantities are not
  // automatically converted into zero.
  // ======================================================
  
  function formatQuantity(value) {
  
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
  
      return "—";
    }
  
    const number =
      Number(value);
  
    return Number.isFinite(number)
  
      ? number.toLocaleString("en-LK")
  
      : "—";
  }
  
  // ======================================================
  // FORMAT DATE-ONLY VALUES
  //
  // Manufacturing and expiry dates must not
  // shift because of browser timezone conversion.
  // ======================================================
  
  function formatDate(value) {
  
    if (!value) {
  
      return "Not recorded";
    }
  
    const match = String(value).match(
      /^(\d{4})-(\d{2})-(\d{2})/
    );
  
    if (match) {
  
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  
    return "Not recorded";
  }
  
  // ======================================================
  // FORMAT REGISTRATION DATE AND TIME
  //
  // Uses Sri Lanka's factory timezone.
  // ======================================================
  
  function formatDateTime(value) {
  
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
  
      return "Not recorded";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
  
      return "Not recorded";
    }
  
    return new Intl.DateTimeFormat(
  
      "en-GB",
  
      {
        timeZone: FACTORY_TIME_ZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }
  
    ).format(date);
  }
  
  // ======================================================
  // GET BACKEND STATUS
  // ======================================================
  
  function getBatchStatus(batch) {
  
    const status = String(
      batch?.status ?? ""
    ).toUpperCase();
  
    return status || "UNKNOWN";
  }
  
  // ======================================================
  // STATUS BADGE COMPONENT
  // ======================================================
  
  function BatchStatusBadge({ status }) {
  
    const configuration =
      STATUS_OPTIONS.find(
        (item) => item.value === status
      );
  
    if (!configuration) {
  
      return (
  
        <span className="inline-flex whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
  
          Unknown
  
        </span>
  
      );
    }
  
    return (
  
      <span
  
        className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${configuration.className}`}
  
      >
  
        {configuration.label}
  
      </span>
  
    );
  }
  
  // ======================================================
  // ALLOCATION PROGRESS COMPONENT
  //
  // Shows original manufactured quantity,
  // allocated quantity and remaining quantity.
  //
  // Missing or inconsistent historical information
  // is not used to calculate an allocation percentage.
  // ======================================================
  
  function AllocationProgress({ batch }) {
  
    const manufacturedValue =
      batch.manufacturedQuantity;
  
    const allocatedValue =
      batch.allocatedQuantity;
  
    const remainingValue =
      batch.unallocatedQuantity;
  
    if (
      manufacturedValue === null ||
      manufacturedValue === undefined ||
      manufacturedValue === "" ||
  
      allocatedValue === null ||
      allocatedValue === undefined ||
      allocatedValue === "" ||
  
      remainingValue === null ||
      remainingValue === undefined ||
      remainingValue === ""
    ) {
  
      return (
  
        <span className="text-xs text-slate-400">
  
          Not available
  
        </span>
  
      );
    }
  
    const manufactured =
      Number(manufacturedValue);
  
    const allocated =
      Number(allocatedValue);
  
    const remaining =
      Number(remainingValue);
  
    const valid =
  
      Number.isSafeInteger(manufactured) &&
  
      Number.isSafeInteger(allocated) &&
  
      Number.isSafeInteger(remaining) &&
  
      manufactured > 0 &&
  
      allocated >= 0 &&
  
      remaining >= 0 &&
  
      allocated <= manufactured &&
  
      remaining <= manufactured &&
  
      allocated + remaining === manufactured;
  
    if (!valid) {
  
      return (
  
        <span className="text-xs text-red-600">
  
          Invalid quantity
  
        </span>
  
      );
    }
  
    const percentage =
      (allocated / manufactured) * 100;
  
    return (
  
      <div className="min-w-[125px] space-y-1.5">
  
        <div className="flex items-center justify-between gap-2 text-xs">
  
          <span className="text-slate-500">
  
            Allocated
  
          </span>
  
          <span className="font-semibold text-slate-700">
  
            {percentage.toFixed(1)}%
  
          </span>
  
        </div>
  
        <div
  
          role="progressbar"
  
          aria-label="Batch allocation progress"
  
          aria-valuemin={0}
  
          aria-valuemax={100}
  
          aria-valuenow={
            Number(percentage.toFixed(1))
          }
  
          className="h-2 overflow-hidden rounded-full bg-slate-100"
  
        >
  
          <div
  
            className="h-full rounded-full bg-emerald-500 transition-all"
  
            style={{
              width: `${percentage}%`,
            }}
  
          />
  
        </div>
  
        <p className="text-[11px] text-slate-500">
  
          {formatQuantity(allocated)}
  
          {" / "}
  
          {formatQuantity(manufactured)}
  
          {" units"}
  
        </p>
  
      </div>
  
    );
  }
  
  // ======================================================
  // MAIN BATCH NUMBER HISTORY COMPONENT
  // ======================================================
  
  export default function BatchNumberHistory({
  
    batches = [],
  
    loading = false,
  
    onRefresh,
  
  }) {
  
    // ====================================================
    // SEARCH AND FILTER STATES
    // ====================================================
  
    const [search, setSearch] =
      useState("");
  
    const [productFilter, setProductFilter] =
      useState("");
  
    const [flavourFilter, setFlavourFilter] =
      useState("");
  
    const [statusFilter, setStatusFilter] =
      useState("");
  
    const [page, setPage] =
      useState(1);
  
    // ====================================================
    // UNIQUE PRODUCTS FROM EXISTING BATCHES
    //
    // Includes historical products even if they
    // are no longer active in the product catalogue.
    // ====================================================
  
    const productOptions = useMemo(() => {
  
      const map = new Map();
  
      for (const batch of batches) {
  
        if (
          !batch?.productId ||
          map.has(String(batch.productId))
        ) {
  
          continue;
        }
  
        map.set(
  
          String(batch.productId),
  
          {
            productId:
              String(batch.productId),
  
            productName:
              batch.productName ||
              String(batch.productId),
          }
  
        );
      }
  
      return Array.from(map.values()).sort(
  
        (a, b) =>
          a.productName.localeCompare(
            b.productName
          )
  
      );
  
    }, [batches]);
  
    // ====================================================
    // FLAVOURS AVAILABLE FOR SELECTED PRODUCT
    // ====================================================
  
    const flavourOptions = useMemo(() => {
  
      const values = batches
  
        .filter(
  
          (batch) =>
  
            !productFilter ||
  
            String(batch.productId) ===
              productFilter
  
        )
  
        .map(
  
          (batch) =>
            String(batch.flavour ?? "")
  
        )
  
        .filter(
  
          (value) =>
            value.trim() !== ""
  
        );
  
      return Array.from(
        new Set(values)
      ).sort((a, b) => a.localeCompare(b));
  
    }, [batches, productFilter]);
  
    // ====================================================
    // FILTER REGISTERED PRODUCTION BATCHES
    //
    // Search supports:
    //
    // Batch number
    // Product name
    // Product ID
    // Flavour
    // Administrator email
    // Status
    // ====================================================
  
    const filteredBatches = useMemo(() => {
  
      const normalizedSearch =
        search.trim().toLowerCase();
  
      return batches.filter((batch) => {
  
        // ------------------------------------------------
        // PRODUCT FILTER
        // ------------------------------------------------
  
        if (
  
          productFilter &&
  
          String(batch.productId) !==
            productFilter
  
        ) {
  
          return false;
        }
  
        // ------------------------------------------------
        // FLAVOUR FILTER
        // ------------------------------------------------
  
        if (
  
          flavourFilter &&
  
          batch.flavour !== flavourFilter
  
        ) {
  
          return false;
        }
  
        // ------------------------------------------------
        // STATUS FILTER
        // ------------------------------------------------
  
        if (
  
          statusFilter &&
  
          getBatchStatus(batch) !== statusFilter
  
        ) {
  
          return false;
        }
  
        // ------------------------------------------------
        // TEXT SEARCH
        // ------------------------------------------------
  
        if (normalizedSearch) {
  
          const searchableText = [
  
            batch.batchNumber,
  
            batch.productName,
  
            batch.productId,
  
            batch.flavour,
  
            batch.recordedBy,
  
            batch.status,
  
            batch.batchId,
  
          ]
  
            .map(
  
              (value) =>
                String(value ?? "")
  
            )
  
            .join(" ")
  
            .toLowerCase();
  
          if (
            !searchableText.includes(
              normalizedSearch
            )
          ) {
  
            return false;
          }
        }
  
        return true;
  
      });
  
    }, [
      batches,
      search,
      productFilter,
      flavourFilter,
      statusFilter,
    ]);
  
    // ====================================================
    // PAGINATION
    //
    // Backend returns the latest 500 matching
    // production batches.
    //
    // Pagination is applied to loaded records.
    // ====================================================
  
    const totalPages = Math.max(
  
      1,
  
      Math.ceil(
        filteredBatches.length / PAGE_SIZE
      )
  
    );
  
    const currentPage = Math.min(
  
      page,
  
      totalPages
  
    );
  
    const startIndex =
  
      (currentPage - 1) * PAGE_SIZE;
  
    const endIndex = Math.min(
  
      startIndex + PAGE_SIZE,
  
      filteredBatches.length
  
    );
  
    const visibleBatches =
  
      filteredBatches.slice(
  
        startIndex,
  
        endIndex
  
      );
  
    // ====================================================
    // HISTORY STATUS COUNTS
    //
    // Counts are based on loaded records only.
    //
    // The parent summary cards use the separate
    // database summary endpoint.
    // ====================================================
  
    const incompleteCount = batches.filter(
  
      (batch) =>
        getBatchStatus(batch) === "INCOMPLETE"
  
    ).length;
  
    const invalidCount = batches.filter(
  
      (batch) =>
        getBatchStatus(batch) === "INVALID"
  
    ).length;
  
    // ====================================================
    // CLEAR ALL FILTERS
    // ====================================================
  
    function clearFilters() {
  
      setSearch("");
  
      setProductFilter("");
  
      setFlavourFilter("");
  
      setStatusFilter("");
  
      setPage(1);
    }
  
    // ====================================================
    // FILTER EVENT HANDLERS
    // ====================================================
  
    function handleSearchChange(event) {
  
      setSearch(event.target.value);
  
      setPage(1);
    }
  
    function handleProductChange(event) {
  
      setProductFilter(
        event.target.value
      );
  
      // Clear the previous product's flavour filter.
  
      setFlavourFilter("");
  
      setPage(1);
    }
  
    function handleFlavourChange(event) {
  
      setFlavourFilter(
        event.target.value
      );
  
      setPage(1);
    }
  
    function handleStatusChange(event) {
  
      setStatusFilter(
        event.target.value
      );
  
      setPage(1);
    }
  
    // ====================================================
    // RENDER
    // ====================================================
  
    return (
  
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* ================================================
            HISTORY HEADER
        ================================================ */}
  
        <div className="border-b border-slate-100 p-5 sm:p-6">
  
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
  
            <div className="flex items-start gap-4">
  
              <div className="rounded-2xl bg-blue-50 p-4 text-blue-600">
  
                <ClipboardList size={27} />
  
              </div>
  
              <div>
  
                <h2
  
                  className="text-xl font-bold"
  
                  style={{ color: NAVY }}
  
                >
  
                  Production Batch History
  
                </h2>
  
                <p className="mt-1 text-sm text-slate-500">
  
                  View registered production batches,
                  dates and remaining quantities.
  
                </p>
  
                <p className="mt-2 text-xs text-slate-500">
  
                  {batches.length.toLocaleString("en-LK")}
  
                  {" loaded batch records"}
  
                </p>
  
              </div>
  
            </div>
  
            <button
  
              type="button"
  
              onClick={() => onRefresh?.()}
  
              disabled={
                loading ||
                typeof onRefresh !== "function"
              }
  
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
  
            >
  
              {loading ? (
  
                <Loader2
                  size={17}
                  className="animate-spin"
                />
  
              ) : (
  
                <RefreshCw size={17} />
  
              )}
  
              {loading
                ? "Refreshing..."
                : "Refresh History"}
  
            </button>
  
          </div>
  
        </div>
  
        {/* ================================================
            HISTORICAL DATA INFORMATION
        ================================================ */}
  
        {(incompleteCount > 0 ||
          invalidCount > 0) && (
  
          <div className="px-5 pt-5 sm:px-6">
  
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
  
              <AlertCircle
                size={21}
                className="shrink-0 text-amber-700"
              />
  
              <div>
  
                <p className="font-semibold text-amber-800">
  
                  Historical Batch Information
  
                </p>
  
                <p className="mt-1 text-sm leading-relaxed text-amber-800">
  
                  {incompleteCount} incomplete and{" "}
  
                  {invalidCount} invalid batch records
  
                  are present in the loaded history.
  
                  Missing information is displayed as
                  unknown and is not automatically
                  initialized as available production stock.
  
                </p>
  
              </div>
  
            </div>
  
          </div>
  
        )}
  
        {/* ================================================
            SEARCH AND FILTER PANEL
        ================================================ */}
  
        <div className="space-y-4 p-5 sm:p-6">
  
          <div className="flex items-center gap-2">
  
            <Filter
              size={18}
              style={{ color: PRIMARY }}
            />
  
            <h3 className="font-semibold text-slate-700">
  
              Search and Filter Batches
  
            </h3>
  
          </div>
  
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
  
            {/* Search field */}
  
            <div>
  
              <label
  
                htmlFor="batch-history-search"
  
                className="mb-2 block text-xs font-semibold text-slate-500"
  
              >
  
                Search
  
              </label>
  
              <div className="relative">
  
                <Search
                  size={17}
                  className="absolute left-3 top-3 text-slate-400"
                />
  
                <input
  
                  id="batch-history-search"
  
                  type="text"
  
                  value={search}
  
                  onChange={
                    handleSearchChange
                  }
  
                  placeholder="Batch number or product..."
  
                  className={`${INPUT_CLASS} pl-9`}
  
                />
  
              </div>
  
            </div>
  
            {/* Product filter */}
  
            <div>
  
              <label
  
                htmlFor="batch-history-product"
  
                className="mb-2 block text-xs font-semibold text-slate-500"
  
              >
  
                Product Type
  
              </label>
  
              <select
  
                id="batch-history-product"
  
                value={productFilter}
  
                onChange={handleProductChange}
  
                className={INPUT_CLASS}
  
              >
  
                <option value="">
  
                  All Products
  
                </option>
  
                {productOptions.map((product) => (
  
                  <option
  
                    key={product.productId}
  
                    value={product.productId}
  
                  >
  
                    {product.productName}
  
                    {" "}
  
                    ({product.productId})
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
            {/* Flavour filter */}
  
            <div>
  
              <label
  
                htmlFor="batch-history-flavour"
  
                className="mb-2 block text-xs font-semibold text-slate-500"
  
              >
  
                Product Flavour
  
              </label>
  
              <select
  
                id="batch-history-flavour"
  
                value={flavourFilter}
  
                onChange={handleFlavourChange}
  
                className={INPUT_CLASS}
  
              >
  
                <option value="">
  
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
  
            {/* Status filter */}
  
            <div>
  
              <label
  
                htmlFor="batch-history-status"
  
                className="mb-2 block text-xs font-semibold text-slate-500"
  
              >
  
                Batch Status
  
              </label>
  
              <select
  
                id="batch-history-status"
  
                value={statusFilter}
  
                onChange={handleStatusChange}
  
                className={INPUT_CLASS}
  
              >
  
                <option value="">
  
                  All Statuses
  
                </option>
  
                {STATUS_OPTIONS.map((status) => (
  
                  <option
  
                    key={status.value}
  
                    value={status.value}
  
                  >
  
                    {status.label}
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
          </div>
  
          <div className="flex flex-wrap items-center justify-between gap-3">
  
            <p className="text-sm text-slate-500">
  
              Showing{" "}
  
              <span className="font-semibold text-slate-700">
  
                {filteredBatches.length}
  
              </span>
  
              {" of "}
  
              {batches.length}
  
              {" loaded batches"}
  
            </p>
  
            <button
  
              type="button"
  
              onClick={clearFilters}
  
              className="text-sm font-semibold text-blue-600 hover:underline"
  
            >
  
              Clear Filters
  
            </button>
  
          </div>
  
        </div>
  
        {/* ================================================
            LOADING STATUS
        ================================================ */}
  
        {loading && batches.length === 0 ? (
  
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16">
  
            <Loader2
  
              size={30}
  
              className="animate-spin text-blue-600"
  
            />
  
            <p className="text-sm text-slate-500">
  
              Loading production batch history...
  
            </p>
  
          </div>
  
        ) : filteredBatches.length === 0 ? (
  
          /* ==============================================
              EMPTY STATE
          ============================================== */
  
          <div className="flex flex-col items-center justify-center gap-3 border-t border-slate-100 px-6 py-16">
  
            <div className="rounded-2xl bg-slate-100 p-5 text-slate-400">
  
              <Package size={35} />
  
            </div>
  
            <h3 className="font-semibold text-slate-700">
  
              {batches.length === 0
  
                ? "No production batches to display"
  
                : "No matching production batches"}
  
            </h3>
  
            <p className="max-w-md text-center text-sm text-slate-500">
  
              {batches.length === 0
  
                ? "Register a new manufactured product batch or refresh the existing production records."
  
                : "Try changing the product, flavour, status or batch number search."}
  
            </p>
  
            {batches.length > 0 && (
  
              <button
  
                type="button"
  
                onClick={clearFilters}
  
                className="mt-2 text-sm font-semibold text-blue-600 hover:underline"
  
              >
  
                Reset All Filters
  
              </button>
  
            )}
  
          </div>
  
        ) : (
  
          /* ==============================================
              PRODUCTION BATCH TABLE
          ============================================== */
  
          <div className="overflow-x-auto border-t border-slate-200">
  
            <table className="w-full min-w-[1450px] border-collapse text-left">
  
              {/* TABLE HEADINGS */}
  
              <thead>
  
                <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
  
                  <th
                    scope="col"
                    className="whitespace-nowrap px-5 py-4"
                  >
  
                    Batch Number
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4"
                  >
  
                    Product Type
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4"
                  >
  
                    Flavour
  
                  </th>
  
                  <th
                    scope="col"
                    className="whitespace-nowrap px-5 py-4"
                  >
  
                    Manufactured Date
  
                  </th>
  
                  <th
                    scope="col"
                    className="whitespace-nowrap px-5 py-4"
                  >
  
                    Expiry Date
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4 text-right"
                  >
  
                    Manufactured Qty
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4 text-right"
                  >
  
                    Allocated Qty
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4 text-right"
                  >
  
                    Unallocated Qty
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4"
                  >
  
                    Progress
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4"
                  >
  
                    Status
  
                  </th>
  
                  <th
                    scope="col"
                    className="px-5 py-4"
                  >
  
                    Registered By
  
                  </th>
  
                  <th
                    scope="col"
                    className="whitespace-nowrap px-5 py-4"
                  >
  
                    Registered Date
  
                  </th>
  
                </tr>
  
              </thead>
  
              {/* TABLE BODY */}
  
              <tbody className="divide-y divide-slate-100">
  
                {visibleBatches.map((batch) => {
  
                  const status =
                    getBatchStatus(batch);
  
                  const remainingQuantity =
  
                    batch.unallocatedQuantity === null ||
                    batch.unallocatedQuantity === undefined ||
                    batch.unallocatedQuantity === ""
  
                      ? null
  
                      : Number(batch.unallocatedQuantity);
  
                  return (
  
                    <tr
  
                      key={batch.batchId}
  
                      className="transition hover:bg-slate-50/80"
  
                    >
  
                      {/* Batch Number */}
  
                      <td className="px-5 py-4">
  
                        <div className="max-w-[180px] break-all">
  
                          <p className="font-bold text-blue-600">
  
                            {batch.batchNumber ?? "—"}
  
                          </p>
  
                          <p className="mt-1 text-xs text-slate-400">
  
                            ID: {batch.batchId}
  
                          </p>
  
                        </div>
  
                      </td>
  
                      {/* Product Type */}
  
                      <td className="px-5 py-4">
  
                        <p className="min-w-[130px] text-sm font-semibold text-slate-800">
  
                          {
  
                            batch.productName ||
  
                            batch.productId ||
  
                            "Unknown Product"
  
                          }
  
                        </p>
  
                        <p className="mt-1 text-xs text-slate-400">
  
                          {batch.productId}
  
                        </p>
  
                      </td>
  
                      {/* Flavour */}
  
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-700">
  
                        {batch.flavour || "—"}
  
                      </td>
  
                      {/* Manufacturing Date */}
  
                      <td className="whitespace-nowrap px-5 py-4 text-sm">
  
                        <span
  
                          className={
  
                            batch.manufacturingDate
  
                              ? "text-slate-700"
  
                              : "text-slate-400"
  
                          }
  
                        >
  
                          {formatDate(
                            batch.manufacturingDate
                          )}
  
                        </span>
  
                      </td>
  
                      {/* Expiry Date */}
  
                      <td className="whitespace-nowrap px-5 py-4 text-sm">
  
                        <span
  
                          className={
  
                            batch.expired === true
  
                              ? "font-semibold text-red-600"
  
                              : batch.expiryDate
  
                                ? "text-slate-700"
  
                                : "text-slate-400"
  
                          }
  
                        >
  
                          {formatDate(
                            batch.expiryDate
                          )}
  
                        </span>
  
                      </td>
  
                      {/* Manufactured Quantity */}
  
                      <td className="px-5 py-4 text-right text-sm font-semibold text-slate-700">
  
                        {formatQuantity(
                          batch.manufacturedQuantity
                        )}
  
                      </td>
  
                      {/* Allocated Quantity */}
  
                      <td className="px-5 py-4 text-right text-sm font-semibold text-emerald-700">
  
                        {formatQuantity(
                          batch.allocatedQuantity
                        )}
  
                      </td>
  
                      {/* Unallocated Quantity */}
  
                      <td className="px-5 py-4 text-right text-sm">
  
                        <span
  
                          className={
  
                            remainingQuantity === null ||
                            !Number.isFinite(remainingQuantity)
  
                              ? "text-slate-400"
  
                              : remainingQuantity > 0
  
                                ? "font-bold text-blue-600"
  
                                : remainingQuantity < 0
  
                                  ? "font-bold text-red-600"
  
                                  : "font-semibold text-slate-500"
  
                          }
  
                        >
  
                          {formatQuantity(
                            batch.unallocatedQuantity
                          )}
  
                        </span>
  
                      </td>
  
                      {/* Allocation Progress */}
  
                      <td className="px-5 py-4">
  
                        <AllocationProgress
                          batch={batch}
                        />
  
                      </td>
  
                      {/* Status */}
  
                      <td className="px-5 py-4">
  
                        <BatchStatusBadge
                          status={status}
                        />
  
                      </td>
  
                      {/* Registered By */}
  
                      <td className="px-5 py-4">
  
                        <p className="max-w-[200px] break-all text-xs text-slate-600">
  
                          {
  
                            batch.recordedBy ||
  
                            "Historical record"
  
                          }
  
                        </p>
  
                      </td>
  
                      {/* Registered Date */}
  
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-600">
  
                        <div className="flex items-center gap-2">
  
                          <CalendarDays
  
                            size={14}
  
                            className="shrink-0 text-slate-400"
  
                          />
  
                          {formatDateTime(
                            batch.createdAt
                          )}
  
                        </div>
  
                      </td>
  
                    </tr>
  
                  );
                })}
  
              </tbody>
  
            </table>
  
          </div>
  
        )}
  
        {/* ================================================
            PAGINATION
        ================================================ */}
  
        {filteredBatches.length > 0 && (
  
          <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 px-5 py-4 sm:flex-row">
  
            <p className="text-sm text-slate-500">
  
              Showing{" "}
  
              <strong className="text-slate-700">
  
                {startIndex + 1}
  
              </strong>
  
              {" to "}
  
              <strong className="text-slate-700">
  
                {endIndex}
  
              </strong>
  
              {" of "}
  
              <strong className="text-slate-700">
  
                {filteredBatches.length}
  
              </strong>
  
              {" batches"}
  
            </p>
  
            <div className="flex items-center gap-3">
  
              <button
  
                type="button"
  
                onClick={() =>
                  setPage(
                    Math.max(1, currentPage - 1)
                  )
                }
  
                disabled={currentPage <= 1}
  
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
  
              >
  
                <ChevronLeft size={17} />
  
                Previous
  
              </button>
  
              <span
  
                className="whitespace-nowrap text-sm font-semibold"
  
                style={{ color: NAVY }}
  
              >
  
                {currentPage} / {totalPages}
  
              </span>
  
              <button
  
                type="button"
  
                onClick={() =>
                  setPage(
                    Math.min(
                      totalPages,
                      currentPage + 1
                    )
                  )
                }
  
                disabled={
                  currentPage >= totalPages
                }
  
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
  
              >
  
                Next
  
                <ChevronRight size={17} />
  
              </button>
  
            </div>
  
          </div>
  
        )}
  
        {/* ================================================
            HISTORY INFORMATION FOOTER
        ================================================ */}
  
        <div className="border-t border-slate-100 bg-slate-50 px-5 py-4">
  
          <p className="text-xs leading-relaxed text-slate-500">
  
            This register displays up to the latest 500
            production batches returned by the backend.
            Search, filters and pagination apply to the
            loaded records.
  
            Original manufactured quantities remain
            unchanged during product allocation.
  
            Current coolroom inventory must be viewed
            through the Product Allocation section.
  
          </p>
  
        </div>
  
      </section>
  
    );
  }
  