import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    ReceiptText,
    RefreshCw,
    Search,
    CalendarDays,
    Filter,
    X,
    Loader2,
    AlertCircle,
    Wallet,
    CreditCard,
    CheckCircle2,
  } from "lucide-react";
  
  import SalesInvoiceHistoryTable from
    "./SalesInvoiceHistoryTable";
  
  import SalesInvoiceDetails from
    "./SalesInvoiceDetails";
  
  // ==========================================
  // API CONFIGURATION
  // ==========================================
  
  const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  const PAGE_SIZE = 20;
  
  const EMPTY_FILTERS = {
    fromDate: "",
    toDate: "",
    vehicleId: "",
    paymentMethod: "",
    paymentStatus: "",
    search: "",
  };
  
  // ==========================================
  // STYLES
  // ==========================================
  
  const inputClass =
    "w-full rounded-xl border border-slate-200 " +
    "bg-slate-50 px-4 py-3 text-sm outline-none " +
    "focus:border-[#3654FF] focus:ring-2 " +
    "focus:ring-blue-100";
  
  const buttonClass =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-5 py-3 text-sm " +
    "font-bold text-white hover:bg-[#2943D9] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // ==========================================
  // AUTHENTICATION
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
  // AUTHENTICATED READ-ONLY REQUEST
  //
  // Uses existing Spring Boot APIs.
  //
  // No database modifications are performed
  // by this helper.
  // ==========================================
  
  async function getJson(path, signal) {
    const token = getToken();
  
    if (!token) {
      throw new Error(
        "Please sign in again."
      );
    }
  
    const response = await fetch(
      `${API_BASE}${path}`,
      {
        method: "GET",
  
        cache: "no-store",
  
        signal,
  
        headers: {
          Accept: "application/json",
  
          Authorization: `Bearer ${token}`,
        },
      }
    );
  
    const text = await response.text();
  
    let result;
  
    try {
      result = text
        ? JSON.parse(text)
        : null;
    } catch {
      result = text;
    }
  
    if (!response.ok) {
      const error = new Error(
        result?.detail ||
        result?.message ||
        result?.error ||
        `Request failed (${response.status}).`
      );
  
      error.status = response.status;
  
      throw error;
    }
  
    return result;
  }
  
  // ==========================================
  // MONEY FORMATTER
  // ==========================================
  
  function money(value) {
    if (
      value == null ||
      value === "" ||
      !Number.isFinite(Number(value))
    ) {
      return "Not available";
    }
  
    return new Intl.NumberFormat("en-LK", {
      style: "currency",
      currency: "LKR",
    }).format(Number(value));
  }
  
  function formatCount(value) {
    if (
      value == null ||
      value === "" ||
      !Number.isFinite(Number(value))
    ) {
      return "—";
    }
  
    return Number(value).toLocaleString(
      "en-LK"
    );
  }
  
  // ==========================================
  // SRI LANKA BUSINESS DATE
  // ==========================================
  
  function todayInSriLanka() {
    const parts = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const value = (type) =>
      parts.find(
        (part) => part.type === type
      )?.value;
  
    return (
      `${value("year")}-` +
      `${value("month")}-` +
      `${value("day")}`
    );
  }
  
  // ==========================================
  // VALIDATE FILTERS
  // ==========================================
  
  function validateFilters(filters) {
    const today = todayInSriLanka();
  
    if (
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      throw new Error(
        "Start date cannot be after end date."
      );
    }
  
    if (
      filters.fromDate > today ||
      filters.toDate > today
    ) {
      throw new Error(
        "Invoice dates cannot be in the future."
      );
    }
  
    if (
      filters.vehicleId &&
      (
        !Number.isSafeInteger(
          Number(filters.vehicleId)
        ) ||
        Number(filters.vehicleId) <= 0
      )
    ) {
      throw new Error(
        "Invalid vehicle selection."
      );
    }
  }
  
  // ==========================================
  // NORMALIZE INVOICE ROW
  //
  // Preserve original backend financial
  // values and saved invoice metadata.
  // ==========================================
  
  function normalizeInvoice(invoice) {
    const id = Number(
      invoice?.id ??
      invoice?.billId
    );
  
    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw new Error(
        "Invalid invoice ID returned by Spring Boot."
      );
    }
  
    return {
      ...invoice,
  
      id,
  
      billId: id,
  
      invoiceNumber:
        invoice.invoiceNumber ||
        `INV-${id}`,
  
      customerName:
        invoice.customerName ??
        invoice.shopName ??
        "",
  
      totalAmount:
        invoice.totalAmount ??
        invoice.billTotal,
  
      paymentMethod: String(
        invoice.paymentMethod ?? ""
      ).toUpperCase(),
  
      paymentStatus: String(
        invoice.paymentStatus ?? ""
      ).toUpperCase(),
    };
  }
  
  // ==========================================
  // NORMALIZE PAGINATED HISTORY RESPONSE
  //
  // Expected response:
  // {
  //   content: [],
  //   page: 0,
  //   size: 20,
  //   totalElements: 100,
  //   totalPages: 5,
  //   summary: {}
  // }
  //
  // Also supports alternative pagination
  // field names without changing the
  // original backend response.
  // ==========================================
  
  function normalizeHistory(
    response,
    requestedPage,
    requestedSize
  ) {
    if (!response || typeof response !== "object") {
      throw new Error(
        "Invalid invoice history response."
      );
    }
  
    const records =
      response.content ??
      response.invoices ??
      response.items ??
      response.records;
  
    if (!Array.isArray(records)) {
      throw new Error(
        "Invoice history API must return a " +
        "paginated invoice collection."
      );
    }
  
    const pagination =
      response.pagination ?? {};
  
    const rawPage =
      response.page ??
      response.number ??
      response.currentPage ??
      response.pageNumber ??
      pagination.page ??
      requestedPage;
  
    const rawSize =
      response.size ??
      response.pageSize ??
      pagination.size ??
      requestedSize;
  
    const rawTotal =
      response.totalElements ??
      response.totalRecords ??
      response.totalInvoices ??
      pagination.totalElements ??
      pagination.totalRecords;
  
    const rawPages =
      response.totalPages ??
      pagination.totalPages;
  
    const page = Number(rawPage);
    const size = Number(rawSize);
  
    if (
      rawTotal == null &&
      rawPages == null
    ) {
      throw new Error(
        "Invoice history pagination metadata " +
        "was not returned by Spring Boot."
      );
    }
  
    const totalElements =
      rawTotal == null
        ? null
        : Number(rawTotal);
  
    const totalPages =
      rawPages != null
        ? Number(rawPages)
        : Math.ceil(
            totalElements / size
          );
  
    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      !Number.isSafeInteger(totalPages) ||
      totalPages < 0 ||
      (
        totalElements !== null &&
        (
          !Number.isSafeInteger(totalElements) ||
          totalElements < 0
        )
      )
    ) {
      throw new Error(
        "Invalid invoice history pagination."
      );
    }
  
    return {
      content:
        records.map(normalizeInvoice),
  
      page,
  
      size,
  
      totalElements,
  
      totalPages,
  
      summary:
        response.summary ?? {},
    };
  }
  
  // ==========================================
  // SUMMARY CARD
  // ==========================================
  
  function HistorySummaryCard({
    label,
    value,
    icon: Icon,
    color = "text-[#17265B]",
  }) {
    return (
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
        <div className="flex items-center justify-between gap-3">
  
          <p className="text-sm font-semibold text-slate-500">
            {label}
          </p>
  
          {Icon && (
            <Icon
              size={21}
              className={color}
            />
          )}
  
        </div>
  
        <p className={`mt-3 text-2xl font-bold ${color}`}>
          {value}
        </p>
  
      </article>
    );
  }
  
  // ==========================================
  // MAIN INVOICE HISTORY COMPONENT
  // ==========================================
  
  export default function SalesInvoiceHistory({
    vehicleId,
    refreshVersion = 0,
    initialBillId = null,
  }) {
  
    // ========================================
    // STATE
    // ========================================
  
    const [draftFilters, setDraftFilters] =
      useState({
        ...EMPTY_FILTERS,
      });
  
    const [appliedFilters, setAppliedFilters] =
      useState({
        ...EMPTY_FILTERS,
      });
  
    const [page, setPage] =
      useState(0);
  
    const [pageSize, setPageSize] =
      useState(PAGE_SIZE);
  
    const [history, setHistory] =
      useState(null);
  
    const [vehicles, setVehicles] =
      useState([]);
  
    const [loading, setLoading] =
      useState(true);
  
    const [vehiclesLoading, setVehiclesLoading] =
      useState(true);
  
    const [vehicleError, setVehicleError] =
      useState("");
  
    const [error, setError] =
      useState("");
  
    const [filterError, setFilterError] =
      useState("");
  
    const [selectedBillId, setSelectedBillId] =
      useState(initialBillId);
  
    const [reloadVersion, setReloadVersion] =
      useState(0);
  
    const requestRef = useRef(0);
  
    // ========================================
    // OPTIONAL INITIAL INVOICE SELECTION
    // ========================================
  
    useEffect(() => {
      const id = Number(initialBillId);
  
      if (
        Number.isSafeInteger(id) &&
        id > 0
      ) {
        setSelectedBillId(id);
      }
  
    }, [initialBillId]);
  
    // ========================================
    // LOAD AUTHORIZED HISTORICAL VEHICLES
    //
    // Use the existing report vehicle API.
    //
    // The currently selected vehicle is not
    // used to restrict invoice history.
    //
    // Previous vehicle sessions remain
    // accessible through backend validation.
    // ========================================
  
    useEffect(() => {
      const controller =
        new AbortController();
  
      async function loadVehicles() {
        setVehiclesLoading(true);
        setVehicleError("");
  
        try {
          const result = await getJson(
            "/api/sales/reports/vehicle-options",
  
            controller.signal
          );
  
          if (!Array.isArray(result)) {
            throw new Error(
              "Invalid vehicle options response."
            );
          }
  
          const unique = new Map();
  
          for (const vehicle of result) {
            const id = Number(
              vehicle.vehicleId ??
              vehicle.id
            );
  
            if (
              Number.isSafeInteger(id) &&
              id > 0
            ) {
              unique.set(id, {
                id,
  
                vehicleNumber:
                  vehicle.vehicleNumber ||
                  `Vehicle ${id}`,
              });
            }
          }
  
          if (!controller.signal.aborted) {
            setVehicles(
              [...unique.values()].sort(
                (a, b) =>
                  a.vehicleNumber.localeCompare(
                    b.vehicleNumber
                  )
              )
            );
          }
  
        } catch (err) {
          if (!controller.signal.aborted) {
            setVehicleError(
              err?.message ||
              "Unable to load vehicle options."
            );
          }
  
        } finally {
          if (!controller.signal.aborted) {
            setVehiclesLoading(false);
          }
        }
      }
  
      loadVehicles();
  
      return () => {
        controller.abort();
      };
  
    }, [refreshVersion]);
  
    // ========================================
    // LOAD SAVED INVOICE HISTORY
    // ========================================
  
    useEffect(() => {
      const controller =
        new AbortController();
  
      const requestId =
        ++requestRef.current;
  
      async function loadHistory() {
        setLoading(true);
        setError("");
        setHistory(null);
  
        try {
          validateFilters(appliedFilters);
  
          const query =
            new URLSearchParams();
  
          for (
            const [key, value] of
            Object.entries(appliedFilters)
          ) {
            const normalized =
              String(value ?? "").trim();
  
            if (normalized) {
              query.set(
                key,
                normalized
              );
            }
          }
  
          query.set(
            "page",
            String(page)
          );
  
          query.set(
            "size",
            String(pageSize)
          );
  
          const result = await getJson(
  
            `/api/sales/bills/history?${query.toString()}`,
  
            controller.signal
          );
  
          const normalized =
            normalizeHistory(
              result,
              page,
              pageSize
            );
  
          if (
            controller.signal.aborted ||
            requestId !== requestRef.current
          ) {
            return;
          }
  
          // Recover when a requested page no
          // longer exists after data changes.
  
          if (
            normalized.totalPages > 0 &&
            page >= normalized.totalPages
          ) {
            setPage(
              normalized.totalPages - 1
            );
  
            return;
          }
  
          setHistory(normalized);
  
        } catch (err) {
          if (
            !controller.signal.aborted &&
            requestId === requestRef.current
          ) {
            setError(
              err?.message ||
              "Unable to retrieve saved invoices."
            );
          }
  
        } finally {
          if (
            !controller.signal.aborted &&
            requestId === requestRef.current
          ) {
            setLoading(false);
          }
        }
      }
  
      loadHistory();
  
      return () => {
        controller.abort();
      };
  
    }, [
      appliedFilters,
      page,
      pageSize,
      reloadVersion,
      refreshVersion,
    ]);
  
    // ========================================
    // FILTER HANDLERS
    // ========================================
  
    function updateFilter(name, value) {
      setFilterError("");
  
      setDraftFilters((previous) => ({
        ...previous,
  
        [name]: value,
      }));
    }
  
    function applyFilters(event) {
      event.preventDefault();
  
      try {
        validateFilters(draftFilters);
  
        setFilterError("");
  
        setPage(0);
  
        setAppliedFilters({
          ...draftFilters,
  
          search:
            draftFilters.search.trim(),
        });
  
      } catch (err) {
        setFilterError(err.message);
      }
    }
  
    function clearFilters() {
      setFilterError("");
  
      setDraftFilters({
        ...EMPTY_FILTERS,
      });
  
      setAppliedFilters({
        ...EMPTY_FILTERS,
      });
  
      setPage(0);
    }
  
    function filterToday() {
      const today =
        todayInSriLanka();
  
      const next = {
        ...draftFilters,
  
        fromDate: today,
  
        toDate: today,
      };
  
      setFilterError("");
      setDraftFilters(next);
      setAppliedFilters(next);
      setPage(0);
    }
  
    function filterCurrentVehicle() {
      const id = Number(vehicleId);
  
      if (
        !Number.isSafeInteger(id) ||
        id <= 0
      ) {
        return;
      }
  
      const next = {
        ...draftFilters,
  
        vehicleId: String(id),
      };
  
      try {
        validateFilters(next);
  
        setFilterError("");
        setDraftFilters(next);
        setAppliedFilters(next);
        setPage(0);
  
      } catch (err) {
        setFilterError(err.message);
      }
    }
  
    // ========================================
    // MANUAL REFRESH
    // ========================================
  
    const refreshHistory = useCallback(() => {
      setReloadVersion(
        (previous) => previous + 1
      );
    }, []);
  
    // ========================================
    // SELECT SAVED INVOICE
    // ========================================
  
    function openInvoice(invoice) {
      const id = Number(
        typeof invoice === "object"
          ? invoice.id ?? invoice.billId
          : invoice
      );
  
      if (
        Number.isSafeInteger(id) &&
        id > 0
      ) {
        setSelectedBillId(id);
      }
    }
  
    function closeInvoice() {
      setSelectedBillId(null);
  
      refreshHistory();
    }
  
    // ========================================
    // DERIVED SUMMARY
    //
    // Never calculate all-invoice totals
    // from only the current paginated page.
    // ========================================
  
    const summary =
      history?.summary ?? {};
  
    const invoiceCount =
      summary.totalInvoices ??
      summary.invoiceCount ??
      history?.totalElements;
  
    const totalSales =
      summary.totalSales ??
      summary.totalAmount ??
      summary.totalSalesAmount ??
      summary.totalInvoiceAmount;
  
    const totalConfirmedPaid =
      summary.confirmedPaid ??
      summary.totalConfirmedPaid ??
      summary.confirmedPaidAmount;
  
    const outstandingBalance =
      summary.remainingBalance ??
      summary.totalRemainingBalance ??
      summary.outstandingBalance ??
      summary.totalOutstanding;
  
    const hasFilters =
      Object.values(draftFilters).some(
        (value) => Boolean(value)
      );
  
    // ========================================
    // MAIN RENDER
    // ========================================
  
    return (
      <section className="space-y-6">
  
        {/* PAGE HEADER */}
  
        <div className="flex flex-wrap items-center justify-between gap-4">
  
          <div>
  
            <h2 className="flex items-center gap-3 font-serif text-2xl font-bold text-[#17265B]">
  
              <ReceiptText
                size={27}
                className="text-[#3654FF]"
              />
  
              Invoice History
  
            </h2>
  
            <p className="mt-2 text-sm text-slate-500">
              View previously created sales invoices,
              original batch details, confirmed payments
              and outstanding balances.
            </p>
  
          </div>
  
          <button
            type="button"
            onClick={refreshHistory}
            disabled={loading}
            className={buttonClass}
          >
  
            <RefreshCw
              size={17}
              className={
                loading
                  ? "animate-spin"
                  : ""
              }
            />
  
            Refresh Invoices
  
          </button>
  
        </div>
  
        {/* INFORMATION */}
  
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
  
          Previously saved invoices are retrieved
          from the company database. You can view
          invoices created during previous vehicle
          sessions without creating another bill
          or deducting inventory again.
  
        </div>
  
        {/* ================================== */}
        {/* FILTERS */}
        {/* ================================== */}
  
        <form
          onSubmit={applyFilters}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
  
          <h3 className="flex items-center gap-2 font-bold text-[#17265B]">
  
            <Filter
              size={19}
              className="text-[#3654FF]"
            />
  
            Invoice Filters
  
          </h3>
  
          {/* SEARCH */}
  
          <div className="relative mt-5">
  
            <Search
              size={18}
              className="absolute left-4 top-3.5 text-slate-400"
            />
  
            <input
              value={draftFilters.search}
              onChange={(event) =>
                updateFilter(
                  "search",
                  event.target.value
                )
              }
              placeholder="Search invoice number or customer name..."
              className={inputClass + " pl-11"}
              maxLength={150}
            />
  
          </div>
  
          {/* DATE AND VEHICLE FILTERS */}
  
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
  
            <div>
  
              <label
                htmlFor="invoice-from-date"
                className="mb-2 block text-sm font-semibold"
              >
                From Date
              </label>
  
              <input
                id="invoice-from-date"
                type="date"
                max={todayInSriLanka()}
                value={draftFilters.fromDate}
                onChange={(event) =>
                  updateFilter(
                    "fromDate",
                    event.target.value
                  )
                }
                className={inputClass}
              />
  
            </div>
  
            <div>
  
              <label
                htmlFor="invoice-to-date"
                className="mb-2 block text-sm font-semibold"
              >
                To Date
              </label>
  
              <input
                id="invoice-to-date"
                type="date"
                min={
                  draftFilters.fromDate ||
                  undefined
                }
                max={todayInSriLanka()}
                value={draftFilters.toDate}
                onChange={(event) =>
                  updateFilter(
                    "toDate",
                    event.target.value
                  )
                }
                className={inputClass}
              />
  
            </div>
  
            <div>
  
              <label
                htmlFor="invoice-vehicle"
                className="mb-2 block text-sm font-semibold"
              >
                Vehicle
              </label>
  
              <select
                id="invoice-vehicle"
                value={draftFilters.vehicleId}
                disabled={vehiclesLoading}
                onChange={(event) =>
                  updateFilter(
                    "vehicleId",
                    event.target.value
                  )
                }
                className={inputClass}
              >
  
                <option value="">
                  All Authorized Vehicles
                </option>
  
                {vehicles.map((vehicle) => (
                  <option
                    key={vehicle.id}
                    value={vehicle.id}
                  >
                    {vehicle.vehicleNumber}
                  </option>
                ))}
  
                {draftFilters.vehicleId &&
                  !vehicles.some(
                    (vehicle) =>
                      String(vehicle.id) ===
                      draftFilters.vehicleId
                  ) && (
                    <option
                      value={draftFilters.vehicleId}
                    >
                      Vehicle {draftFilters.vehicleId}
                    </option>
                  )}
  
              </select>
  
            </div>
  
            {/* PAYMENT METHOD */}
  
            <div>
  
              <label
                htmlFor="invoice-payment-method"
                className="mb-2 block text-sm font-semibold"
              >
                Payment Method
              </label>
  
              <select
                id="invoice-payment-method"
                value={draftFilters.paymentMethod}
                onChange={(event) =>
                  updateFilter(
                    "paymentMethod",
                    event.target.value
                  )
                }
                className={inputClass}
              >
  
                <option value="">
                  All Payment Methods
                </option>
  
                <option value="CASH">
                  Cash
                </option>
  
                <option value="CREDIT">
                  Credit
                </option>
  
                <option value="BANK_TRANSFER">
                  Bank Transfer
                </option>
  
                <option value="CHEQUE">
                  Cheque
                </option>
  
              </select>
  
            </div>
  
            {/* PAYMENT STATUS */}
  
            <div>
  
              <label
                htmlFor="invoice-payment-status"
                className="mb-2 block text-sm font-semibold"
              >
                Payment Status
              </label>
  
              <select
                id="invoice-payment-status"
                value={draftFilters.paymentStatus}
                onChange={(event) =>
                  updateFilter(
                    "paymentStatus",
                    event.target.value
                  )
                }
                className={inputClass}
              >
  
                <option value="">
                  All Payment Statuses
                </option>
  
                <option value="PAID">
                  Paid
                </option>
  
                <option value="PARTIAL">
                  Partially Paid
                </option>
  
                <option value="PENDING">
                  Pending
                </option>
  
              </select>
  
            </div>
  
            {/* PAGE SIZE */}
  
            <div>
  
              <label
                htmlFor="invoice-page-size"
                className="mb-2 block text-sm font-semibold"
              >
                Invoices Per Page
              </label>
  
              <select
                id="invoice-page-size"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(
                    Number(event.target.value)
                  );
  
                  setPage(0);
                }}
                className={inputClass}
              >
  
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
  
              </select>
  
            </div>
  
          </div>
  
          {vehicleError && (
            <p className="mt-3 text-xs text-amber-700">
              Vehicle filter unavailable: {vehicleError}
            </p>
          )}
  
          {filterError && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              {filterError}
            </p>
          )}
  
          {/* FILTER BUTTONS */}
  
          <div className="mt-5 flex flex-wrap items-center gap-3">
  
            <button
              type="submit"
              className={buttonClass}
            >
  
              <Search size={16} />
  
              Apply Filters
  
            </button>
  
            <button
              type="button"
              onClick={filterToday}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-[#17265B] hover:bg-slate-50"
            >
  
              <CalendarDays size={16} />
  
              Today
  
            </button>
  
            {vehicleId && (
              <button
                type="button"
                onClick={filterCurrentVehicle}
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-[#17265B] hover:bg-slate-50"
              >
                Current Vehicle
              </button>
            )}
  
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
  
                <X size={16} />
  
                Clear Filters
  
              </button>
            )}
  
          </div>
  
        </form>
  
        {/* ================================== */}
        {/* LOADING */}
        {/* ================================== */}
  
        {loading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl bg-white p-8 text-sm text-slate-500">
  
            <Loader2
              size={21}
              className="animate-spin text-[#3654FF]"
            />
  
            Loading saved sales invoices...
  
          </div>
        )}
  
        {/* ================================== */}
        {/* ERROR */}
        {/* ================================== */}
  
        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
          >
  
            <div className="flex items-center gap-2">
  
              <AlertCircle size={20} />
  
              <p className="font-bold">
                Unable to load invoice history
              </p>
  
            </div>
  
            <p className="mt-2 text-sm">
              {error}
            </p>
  
            <button
              type="button"
              onClick={refreshHistory}
              className="mt-3 text-sm font-bold underline"
            >
              Retry
            </button>
  
          </div>
        )}
  
        {/* ================================== */}
        {/* HISTORY SUMMARY */}
        {/* ================================== */}
  
        {!loading && !error && history && (
          <>
  
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  
              <HistorySummaryCard
                label="Total Invoices"
                value={formatCount(invoiceCount)}
                icon={ReceiptText}
              />
  
              <HistorySummaryCard
                label="Total Invoice Value"
                value={money(totalSales)}
                icon={Wallet}
                color="text-[#3654FF]"
              />
  
              <HistorySummaryCard
                label="Confirmed Payments"
                value={money(totalConfirmedPaid)}
                icon={CheckCircle2}
                color="text-emerald-700"
              />
  
              <HistorySummaryCard
                label="Outstanding Balance"
                value={money(outstandingBalance)}
                icon={CreditCard}
                color="text-rose-600"
              />
  
            </div>
  
            <p className="text-xs text-slate-500">
              Summary values are provided by the
              backend for the matching invoice
              selection, rather than calculated
              from only the currently displayed page.
            </p>
  
            {/* INVOICE TABLE */}
  
            <SalesInvoiceHistoryTable
  
              invoices={history.content}
  
              page={history.page}
  
              pageSize={history.size}
  
              totalElements={history.totalElements}
  
              totalPages={history.totalPages}
  
              onPageChange={setPage}
  
              onSelectInvoice={openInvoice}
  
              loading={loading}
  
            />
  
          </>
        )}
  
        {/* ================================== */}
        {/* SELECTED INVOICE DETAILS */}
        {/* ================================== */}
  
        {selectedBillId != null && (
          <SalesInvoiceDetails
  
            key={selectedBillId}
  
            billId={selectedBillId}
  
            onClose={closeInvoice}
  
          />
        )}
  
      </section>
    );
  }