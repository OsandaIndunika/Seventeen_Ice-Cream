
import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    ClipboardList,
    Package,
    Boxes,
    Snowflake,
    RefreshCw,
    Loader2,
    AlertCircle,
    CheckCircle2,
    Factory,
    Info,
  } from "lucide-react";
  
  import BatchRegistrationForm from "./BatchRegistrationForm";
  import BatchNumberHistory from "./BatchNumberHistory";
  
  import {
    getProductionProducts,
    getProductionBatches,
    getProductionSummary,
    createProductionBatch,
  } from "../services/productionApi";
  
  // ======================================================
  // THEME CONFIGURATION
  // ======================================================
  
  const PRIMARY = "#3654FF";
  const NAVY = "#17265B";
  const CREAM = "#FFF9F3";
  
  // ======================================================
  // FORMAT QUANTITIES
  // ======================================================
  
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
  
  // ======================================================
  // GET API ERROR MESSAGE
  // ======================================================
  
  function getErrorMessage(error, fallback) {
    return (
      error?.response?.data?.message ||
      error?.message ||
      fallback
    );
  }
  
  // ======================================================
  // SUMMARY CARD
  // ======================================================
  
  function SummaryCard({
    icon: Icon,
    title,
    value,
    description,
    iconClass,
  }) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
  
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-500">
              {title}
            </p>
  
            <h3
              className="mt-2 text-3xl font-bold"
              style={{ color: NAVY }}
            >
              {formatQuantity(value)}
            </h3>
  
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              {description}
            </p>
          </div>
  
          <div
            className={`shrink-0 rounded-xl p-3 ${iconClass}`}
          >
            <Icon size={23} />
          </div>
  
        </div>
      </div>
    );
  }
  
  // ======================================================
  // MAIN BATCH NUMBER MANAGEMENT COMPONENT
  // ======================================================
  
  export default function AdminBatchNumberManagement() {
  
    // ====================================================
    // DATABASE DATA
    // ====================================================
  
    const [products, setProducts] = useState([]);
  
    const [batches, setBatches] = useState([]);
  
    const [summary, setSummary] = useState(null);
  
    // ====================================================
    // LOADING AND SUBMISSION STATES
    // ====================================================
  
    const [loading, setLoading] = useState(true);
  
    const [submitting, setSubmitting] = useState(false);
  
    const [catalogueReady, setCatalogueReady] =
      useState(false);
  
    // ====================================================
    // API ERRORS
    // ====================================================
  
    const [errors, setErrors] = useState({
      products: "",
      batches: "",
      summary: "",
    });
  
    // ====================================================
    // SUCCESS NOTIFICATION
    // ====================================================
  
    const [success, setSuccess] = useState("");
  
    // ====================================================
    // PREVIOUS BATCH LOOKUP REFRESH VERSION
    //
    // Incremented whenever production information
    // is refreshed.
    //
    // BatchRegistrationForm uses this value to
    // retrieve the latest registered batch again.
    // ====================================================
  
    const [lookupVersion, setLookupVersion] =
      useState(0);
  
    // ====================================================
    // REQUEST MANAGEMENT
    //
    // Prevent outdated API responses from replacing
    // newer production information.
    // ====================================================
  
    const mountedRef = useRef(false);
  
    const loadVersionRef = useRef(0);
  
    const submittingRef = useRef(false);
  
    // ====================================================
    // LOAD PRODUCTION DATA
    // ====================================================
  
    const loadData = useCallback(async () => {
  
      if (!mountedRef.current) {
        return;
      }
  
      const currentVersion =
        ++loadVersionRef.current;
  
      setLoading(true);
  
      // Load the three APIs independently.
  
      const results = await Promise.allSettled([
  
        Promise.resolve().then(async () => {
          const data = await getProductionProducts();
  
          if (!Array.isArray(data)) {
            throw new Error(
              "Invalid product catalogue response."
            );
          }
  
          return data;
        }),
  
        Promise.resolve().then(async () => {
          const data = await getProductionBatches();
  
          if (!Array.isArray(data)) {
            throw new Error(
              "Invalid production batch response."
            );
          }
  
          return data;
        }),
  
        Promise.resolve().then(async () => {
          const data = await getProductionSummary();
  
          if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
          ) {
            throw new Error(
              "Invalid production summary response."
            );
          }
  
          return data;
        }),
  
      ]);
  
      // Ignore stale responses or unmounted components.
  
      if (
        !mountedRef.current ||
        currentVersion !== loadVersionRef.current
      ) {
        return;
      }
  
      const [
        productsResult,
        batchesResult,
        summaryResult,
      ] = results;
  
      const nextErrors = {
        products: "",
        batches: "",
        summary: "",
      };
  
      // --------------------------------------------------
      // PRODUCT CATALOGUE
      // --------------------------------------------------
  
      if (productsResult.status === "fulfilled") {
  
        setProducts(productsResult.value);
  
        setCatalogueReady(true);
  
      } else {
  
        setCatalogueReady(false);
  
        nextErrors.products = getErrorMessage(
          productsResult.reason,
          "Unable to load products and flavours."
        );
      }
  
      // --------------------------------------------------
      // PRODUCTION BATCH HISTORY
      // --------------------------------------------------
  
      if (batchesResult.status === "fulfilled") {
  
        setBatches(batchesResult.value);
  
      } else {
  
        nextErrors.batches = getErrorMessage(
          batchesResult.reason,
          "Unable to load production batches."
        );
      }
  
      // --------------------------------------------------
      // PRODUCTION SUMMARY
      // --------------------------------------------------
  
      if (summaryResult.status === "fulfilled") {
  
        setSummary(summaryResult.value);
  
      } else {
  
        nextErrors.summary = getErrorMessage(
          summaryResult.reason,
          "Unable to load the production summary."
        );
      }
  
      // --------------------------------------------------
      // UPDATE FINAL LOADING STATUS
      // --------------------------------------------------
  
      setErrors(nextErrors);
  
      setLoading(false);
  
      // Refresh previous batch number information.
  
      setLookupVersion(
        (previous) => previous + 1
      );
  
    }, []);
  
    // ====================================================
    // INITIAL COMPONENT LOAD
    // ====================================================
  
    useEffect(() => {
  
      mountedRef.current = true;
  
      void loadData();
  
      return () => {
  
        mountedRef.current = false;
  
        loadVersionRef.current += 1;
  
      };
  
    }, [loadData]);
  
    // ====================================================
    // REGISTER NEW PRODUCTION BATCH
    //
    // The form generates and retains the UUID.
    //
    // This component submits the request to
    // ProductionManagementService.java.
    //
    // Original manufactured and unallocated quantities
    // are initialized by the backend.
    //
    // Coolroom stock is not changed here.
    // ====================================================
  
    const handleRegister = useCallback(
  
      async (payload) => {
  
        if (submittingRef.current) {
  
          throw new Error(
            "A production registration is already in progress."
          );
        }
  
        submittingRef.current = true;
  
        setSubmitting(true);
  
        setSuccess("");
  
        try {
  
          const response =
            await createProductionBatch(payload);
  
          if (
            !response ||
            response.success !== true
          ) {
  
            throw new Error(
              "Production registration could not be confirmed."
            );
          }
  
          if (mountedRef.current) {
  
            setSuccess(
  
              response.message ||
  
              (
                response.duplicate
  
                  ? "This production batch was already registered."
  
                  : "Production batch registered successfully."
              )
            );
  
            // Refresh all production data.
            //
            // A failed read request must not turn a
            // successful registration into a failed one.
  
            await loadData();
          }
  
          return response;
  
        } finally {
  
          submittingRef.current = false;
  
          if (mountedRef.current) {
  
            setSubmitting(false);
          }
        }
      },
  
      [loadData]
    );
  
    // ====================================================
    // COLLECT CURRENT API ERRORS
    // ====================================================
  
    const visibleErrors = [
      {
        label: "Product catalogue",
        message: errors.products,
      },
      {
        label: "Production history",
        message: errors.batches,
      },
      {
        label: "Production summary",
        message: errors.summary,
      },
    ].filter((item) => item.message);
  
    // ====================================================
    // RENDER
    // ====================================================
  
    return (
  
      <div
        className="min-h-full space-y-6 rounded-2xl p-3 sm:p-5"
        style={{ backgroundColor: CREAM }}
      >
  
        {/* ================================================
            MAIN HEADER
        ================================================ */}
  
        <div
          className="rounded-2xl p-5 text-white shadow-lg sm:p-7"
          style={{ backgroundColor: NAVY }}
        >
  
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
  
            <div className="flex items-start gap-4">
  
              <div className="rounded-2xl bg-white/10 p-4">
                <ClipboardList size={30} />
              </div>
  
              <div>
  
                <h1 className="text-2xl font-bold sm:text-3xl">
                  Batch Number Management
                </h1>
  
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-blue-100">
                  Register production batch numbers,
                  manufacturing dates, expiry dates and
                  manufactured product quantities.
                </p>
  
                <p className="mt-2 text-xs text-blue-200">
                  Seventeen Ice Cream — Factory Administration
                </p>
  
              </div>
  
            </div>
  
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading || submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
  
              {loading ? (
  
                <Loader2
                  size={18}
                  className="animate-spin"
                />
  
              ) : (
  
                <RefreshCw size={18} />
  
              )}
  
              {loading
                ? "Refreshing..."
                : "Refresh Data"}
  
            </button>
  
          </div>
  
        </div>
  
        {/* ================================================
            SUCCESS MESSAGE
        ================================================ */}
  
        {success && (
  
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800"
          >
  
            <CheckCircle2
              size={22}
              className="shrink-0"
            />
  
            <div className="flex-1">
  
              <p className="font-semibold">
                Production batch registered
              </p>
  
              <p className="mt-1 text-sm">
                {success}
              </p>
  
            </div>
  
            <button
              type="button"
              onClick={() => setSuccess("")}
              className="text-sm font-semibold hover:underline"
            >
              Dismiss
            </button>
  
          </div>
  
        )}
  
        {/* ================================================
            API ERRORS
        ================================================ */}
  
        {visibleErrors.length > 0 && (
  
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4"
          >
  
            <div className="flex items-start gap-3">
  
              <AlertCircle
                size={22}
                className="shrink-0 text-red-600"
              />
  
              <div className="flex-1">
  
                <h3 className="font-semibold text-red-800">
                  Some production information could not be refreshed
                </h3>
  
                <div className="mt-2 space-y-2">
  
                  {visibleErrors.map((item) => (
  
                    <p
                      key={item.label}
                      className="text-sm text-red-700"
                    >
                      <strong>{item.label}:</strong>{" "}
                      {item.message}
                    </p>
  
                  ))}
  
                </div>
  
                <p className="mt-2 text-xs text-red-700">
                  Previously loaded records may be outdated.
                  Refresh the page data before relying on them.
                </p>
  
              </div>
  
            </div>
  
          </div>
  
        )}
  
        {/* ================================================
            PRODUCTION SUMMARY CARDS
        ================================================ */}
  
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
  
          <SummaryCard
            icon={ClipboardList}
            title="Registered Batches"
            value={summary?.registeredBatches}
            description="Batches registered through production management."
            iconClass="bg-blue-50 text-blue-600"
          />
  
          <SummaryCard
            icon={Package}
            title="Manufactured Products"
            value={summary?.totalManufacturedQuantity}
            description="Recorded manufactured product units."
            iconClass="bg-indigo-50 text-indigo-600"
          />
  
          <SummaryCard
            icon={Boxes}
            title="Available for Allocation"
            value={summary?.availableUnallocatedQuantity}
            description="Eligible unallocated production units."
            iconClass="bg-amber-50 text-amber-600"
          />
  
          <SummaryCard
            icon={Snowflake}
            title="Allocated Products"
            value={summary?.totalAllocatedQuantity}
            description="Units deducted from recorded production stock."
            iconClass="bg-emerald-50 text-emerald-600"
          />
  
        </div>
  
        {/* ================================================
            ADDITIONAL PRODUCTION INFORMATION
        ================================================ */}
  
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
  
          <div className="rounded-xl border border-slate-200 bg-white p-4">
  
            <p className="text-sm text-slate-500">
              Total Batch Records
            </p>
  
            <p
              className="mt-1 text-xl font-bold"
              style={{ color: NAVY }}
            >
              {formatQuantity(summary?.totalBatches)}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-slate-200 bg-white p-4">
  
            <p className="text-sm text-slate-500">
              Today's Manufactured Units
            </p>
  
            <p
              className="mt-1 text-xl font-bold"
              style={{ color: NAVY }}
            >
              {formatQuantity(
                summary?.todayProducedQuantity
              )}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
  
            <p className="text-sm text-amber-700">
              Historical / Legacy Batches
            </p>
  
            <p className="mt-1 text-xl font-bold text-amber-800">
              {formatQuantity(summary?.legacyBatches)}
            </p>
  
          </div>
  
        </div>
  
        
  
        {/* ================================================
            BATCH REGISTRATION FORM
        ================================================ */}
  
        <BatchRegistrationForm
  
          products={products}
  
          catalogueLoading={
            loading && !catalogueReady
          }
  
          disabled={!catalogueReady}
  
          submitting={submitting}
  
          lookupVersion={lookupVersion}
  
          onRegister={handleRegister}
  
        />
  
        {/* ================================================
            PRODUCTION BATCH HISTORY
        ================================================ */}
  
        <BatchNumberHistory
  
          batches={batches}
  
          loading={loading}
  
          onRefresh={loadData}
  
        />
  
      
  
      </div>
  
    );
  }
  