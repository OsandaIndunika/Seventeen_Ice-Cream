
import {
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    PackagePlus,
    Package,
    History,
    CalendarDays,
    Save,
    Loader2,
    AlertCircle,
    Info,
    RefreshCw,
    ArrowRight,
    Hash,
    CheckCircle2,
    XCircle,
  } from "lucide-react";
  
  import {
    getLatestBatch,
  } from "../services/productionApi";
  
  // ======================================================
  // THEME AND VALIDATION CONFIGURATION
  // ======================================================
  
  const PRIMARY = "#3654FF";
  const NAVY = "#17265B";
  
  const FACTORY_TIME_ZONE = "Asia/Colombo";
  
  const MAX_QUANTITY = 1000000;
  
  // ======================================================
  // COMMON INPUT STYLE
  // ======================================================
  
  const INPUT_CLASS =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
  
  // ======================================================
  // GET CURRENT DATE IN SRI LANKA
  //
  // Avoid UTC-based date changes when the
  // Administrator uses the application near midnight.
  // ======================================================
  
  function getFactoryDate() {
  
    const parts = new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone: FACTORY_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const values = Object.fromEntries(
  
      parts
        .filter((part) => part.type !== "literal")
        .map((part) => [
          part.type,
          part.value,
        ])
  
    );
  
    return (
      `${values.year}-${values.month}-${values.day}`
    );
  }
  
  // ======================================================
  // FORMAT DATE WITHOUT TIMEZONE SHIFT
  // ======================================================
  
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
  
    return "Not recorded";
  }
  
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
  // ERROR MESSAGE HELPER
  // ======================================================
  
  function getErrorMessage(error, fallback) {
  
    return (
      error?.response?.data?.message ||
      error?.message ||
      fallback
    );
  }
  
  // ======================================================
  // MAIN BATCH REGISTRATION FORM
  // ======================================================
  
  export default function BatchRegistrationForm({
  
    products = [],
  
    catalogueLoading = false,
  
    disabled = false,
  
    submitting = false,
  
    lookupVersion = 0,
  
    onRegister,
  
  }) {
  
    // ====================================================
    // FORM STATES
    // ====================================================
  
    const [productId, setProductId] =
      useState("");
  
    const [flavour, setFlavour] =
      useState("");
  
    const [batchNumber, setBatchNumber] =
      useState("");
  
    const [
      manufacturingDate,
      setManufacturingDate,
    ] = useState(getFactoryDate);
  
    const [expiryDate, setExpiryDate] =
      useState("");
  
    const [quantity, setQuantity] =
      useState("");
  
    // ====================================================
    // REGISTRATION ERROR
    // ====================================================
  
    const [formError, setFormError] =
      useState("");
  
    // ====================================================
    // PREVIOUS BATCH LOOKUP
    //
    // Result is associated with a particular
    // product/flavour combination and refresh version.
    // ====================================================
  
    const [lookup, setLookup] = useState({
  
      key: "",
  
      status: "idle",
  
      data: null,
  
      error: "",
  
    });
  
    const [lookupRetry, setLookupRetry] =
      useState(0);
  
    // ====================================================
    // SAFE REGISTRATION RETRY MANAGEMENT
    //
    // If a request times out, the backend may
    // already have registered the batch.
    //
    // Retain the same request UUID and payload.
    //
    // The form is locked until the pending request
    // succeeds or the Administrator explicitly
    // discards it.
    // ====================================================
  
    const [pendingRequest, setPendingRequest] =
      useState(null);
  
    const pendingRequestRef = useRef(null);
  
    const submitLockRef = useRef(false);
  
    // ====================================================
    // CURRENT FACTORY DATE
    // ====================================================
  
    const today = getFactoryDate();
  
    // ====================================================
    // UNIQUE PRODUCT DROPDOWN
    //
    // Backend catalogue response:
    //
    // productId
    // productName
    // flavour
    //
    // Multiple catalogue entries may contain
    // the same product with different flavours.
    // ====================================================
  
    const productOptions = useMemo(() => {
  
      const map = new Map();
  
      for (const product of products) {
  
        if (
          !product?.productId ||
          map.has(String(product.productId))
        ) {
          continue;
        }
  
        map.set(
          String(product.productId),
          {
            productId: String(product.productId),
  
            productName:
              product.productName ||
              String(product.productId),
          }
        );
      }
  
      return Array.from(map.values()).sort(
        (a, b) =>
          a.productName.localeCompare(
            b.productName
          )
      );
  
    }, [products]);
  
    // ====================================================
    // LOAD FLAVOURS FOR SELECTED PRODUCT
    // ====================================================
  
    const flavourOptions = useMemo(() => {
  
      if (!productId) {
        return [];
      }
  
      const values = products
  
        .filter(
  
          (item) =>
            String(item?.productId) === productId
  
        )
  
        .map(
  
          (item) =>
            String(item.flavour ?? "")
  
        )
  
        .filter(
  
          (value) => value.trim() !== ""
  
        );
  
      return Array.from(
        new Set(values)
      ).sort((a, b) => a.localeCompare(b));
  
    }, [products, productId]);
  
    // ====================================================
    // SELECTED PRODUCT INFORMATION
    // ====================================================
  
    const selectedProduct = productOptions.find(
      (item) => item.productId === productId
    );
  
    const validSelection = Boolean(
  
      selectedProduct &&
  
      flavour &&
  
      flavourOptions.includes(flavour)
  
    );
  
    // ====================================================
    // UNIQUE LOOKUP KEY
    //
    // Prevent previous batch information for one
    // product/flavour appearing under another.
    // ====================================================
  
    const currentLookupKey = validSelection
  
      ? JSON.stringify([
          productId,
          flavour,
          lookupVersion,
          lookupRetry,
        ])
  
      : "";
  
    // ====================================================
    // AUTOMATIC PREVIOUS BATCH NUMBER RETRIEVAL
    //
    // API:
    //
    // GET /api/admin/production/batches/latest
    //
    // Query parameters:
    //
    // productId
    // flavour
    //
    // Runs whenever either selection changes.
    //
    // Also runs after successful registration
    // and manual refresh.
    // ====================================================
  
    useEffect(() => {
  
      if (!currentLookupKey) {
  
        setLookup({
          key: "",
          status: "idle",
          data: null,
          error: "",
        });
  
        return;
      }
  
      let cancelled = false;
  
      setLookup({
  
        key: currentLookupKey,
  
        status: "loading",
  
        data: null,
  
        error: "",
  
      });
  
      async function loadPreviousBatch() {
  
        try {
  
          const response = await getLatestBatch(
  
            productId,
  
            flavour
  
          );
  
          if (
            !response ||
            typeof response.found !== "boolean"
          ) {
  
            throw new Error(
              "Invalid previous batch response."
            );
          }
  
          // Prevent unrelated or outdated results
          // from being displayed.
  
          if (
            String(response.productId) !== productId ||
            response.flavour !== flavour
          ) {
  
            throw new Error(
              "Previous batch response does not match the selected product and flavour."
            );
          }
  
          if (!cancelled) {
  
            setLookup({
  
              key: currentLookupKey,
  
              status: "success",
  
              data: response,
  
              error: "",
  
            });
          }
  
        } catch (error) {
  
          if (!cancelled) {
  
            setLookup({
  
              key: currentLookupKey,
  
              status: "error",
  
              data: null,
  
              error: getErrorMessage(
  
                error,
  
                "Unable to retrieve the previous batch number."
  
              ),
  
            });
          }
        }
      }
  
      void loadPreviousBatch();
  
      return () => {
  
        cancelled = true;
  
      };
  
    }, [
      currentLookupKey,
      productId,
      flavour,
    ]);
  
    // ====================================================
    // DISPLAY ONLY THE CURRENT LOOKUP RESULT
    // ====================================================
  
    const currentLookup =
  
      currentLookupKey &&
      lookup.key === currentLookupKey
  
        ? lookup
  
        : null;
  
    const latestBatch =
  
      currentLookup?.status === "success"
  
        ? currentLookup.data
  
        : null;
  
    const lookupLoading = Boolean(
  
      currentLookupKey &&
  
      (
        !currentLookup ||
        currentLookup.status === "loading"
      )
  
    );
  
    const lookupError =
  
      currentLookup?.status === "error"
  
        ? currentLookup.error
  
        : "";
  
    // ====================================================
    // OPTIONAL NEXT BATCH NUMBER SUGGESTION
    //
    // Suggested numbers are returned by the backend.
    //
    // The frontend must not assume that a number
    // is available simply by adding 1.
    // ====================================================
  
    const suggestedBatchNumber =
  
      latestBatch?.suggestedBatchNumber ?? null;
  
    // ====================================================
    // FORM LOCK
    // ====================================================
  
    const fieldsLocked =
  
      disabled ||
  
      submitting ||
  
      Boolean(pendingRequest);
  
    // ====================================================
    // HANDLE PRODUCT CHANGE
    // ====================================================
  
    function handleProductChange(event) {
  
      if (fieldsLocked) {
        return;
      }
  
      setProductId(event.target.value);
  
      // Clear information belonging to the
      // previous product selection.
  
      setFlavour("");
  
      setBatchNumber("");
  
      setQuantity("");
  
      setExpiryDate("");
  
      setFormError("");
    }
  
    // ====================================================
    // HANDLE FLAVOUR CHANGE
    // ====================================================
  
    function handleFlavourChange(event) {
  
      if (fieldsLocked) {
        return;
      }
  
      setFlavour(event.target.value);
  
      // Do not reuse a previous product/flavour's
      // entered batch number or quantity.
  
      setBatchNumber("");
  
      setQuantity("");
  
      setExpiryDate("");
  
      setFormError("");
    }
  
    // ====================================================
    // USE SUGGESTED BATCH NUMBER
    //
    // Administrator explicitly chooses to use it.
    // The value remains manually editable.
    // ====================================================
  
    function useSuggestedBatchNumber() {
  
      if (
        fieldsLocked ||
        !suggestedBatchNumber
      ) {
        return;
      }
  
      setBatchNumber(
        String(suggestedBatchNumber)
      );
  
      setFormError("");
    }
  
    // ====================================================
    // VALIDATE REGISTRATION FORM
    // ====================================================
  
    function validateForm() {
  
      if (!validSelection) {
  
        return "Select a valid product and flavour.";
      }
  
      const normalizedBatchNumber =
        batchNumber.trim();
  
      if (!normalizedBatchNumber) {
  
        return "Enter the new production batch number.";
      }
  
      if (normalizedBatchNumber.length > 100) {
  
        return "Batch number cannot exceed 100 characters.";
      }
  
      if (
        latestBatch?.found === true &&
  
        normalizedBatchNumber ===
          latestBatch.previousBatchNumber
      ) {
  
        return "The new batch number must be different from the previous batch number.";
      }
  
      if (!manufacturingDate) {
  
        return "Select the manufacturing date.";
      }
  
      if (manufacturingDate > today) {
  
        return "Manufacturing date cannot be in the future.";
      }
  
      if (!expiryDate) {
  
        return "Select the expiry date.";
      }
  
      if (expiryDate < manufacturingDate) {
  
        return "Expiry date cannot be before the manufacturing date.";
      }
  
      if (expiryDate < today) {
  
        return "Expired products cannot be registered as newly available production stock.";
      }
  
      if (
        !quantity.trim() ||
        !/^\d+$/.test(quantity.trim())
      ) {
  
        return "Enter a valid whole-number manufactured quantity.";
      }
  
      const numericQuantity =
        Number(quantity);
  
      if (
        !Number.isSafeInteger(numericQuantity) ||
  
        numericQuantity < 1 ||
  
        numericQuantity > MAX_QUANTITY
      ) {
  
        return `Manufactured quantity must be between 1 and ${MAX_QUANTITY.toLocaleString("en-LK")} units.`;
      }
  
      return "";
    }
  
    // ====================================================
    // SUBMIT NEW PRODUCTION BATCH
    //
    // Request format matches:
    //
    // ProductionManagementService
    // .CreateProductionBatchRequest
    //
    // The same request key and payload are reused
    // for retries after a failed registration.
    // ====================================================
  
    async function handleSubmit(event) {
  
      event.preventDefault();
  
      if (
        submitLockRef.current ||
        submitting
      ) {
        return;
      }
  
      if (typeof onRegister !== "function") {
  
        setFormError(
          "Production registration is not configured."
        );
  
        return;
      }
  
      let payload =
        pendingRequestRef.current;
  
      // --------------------------------------------------
      // CREATE A NEW REQUEST ONLY IF THERE IS
      // NO PREVIOUS PENDING REGISTRATION
      // --------------------------------------------------
  
      if (!payload) {
  
        if (disabled) {
          return;
        }
  
        const validationError =
          validateForm();
  
        if (validationError) {
  
          setFormError(validationError);
  
          return;
        }
  
        if (
          typeof globalThis.crypto?.randomUUID !==
          "function"
        ) {
  
          setFormError(
            "Secure request key generation is unavailable. Use localhost or an HTTPS connection."
          );
  
          return;
        }
  
        payload = {
  
          requestKey:
            globalThis.crypto.randomUUID(),
  
          productId:
            productId,
  
          flavour:
            flavour,
  
          batchNumber:
            batchNumber.trim(),
  
          manufacturingDate:
            manufacturingDate,
  
          expiryDate:
            expiryDate,
  
          quantity:
            Number(quantity),
  
        };
  
        // Keep the request before contacting the backend.
  
        pendingRequestRef.current =
          payload;
  
        setPendingRequest(payload);
      }
  
      // --------------------------------------------------
      // SUBMIT EXISTING OR NEW REQUEST
      // --------------------------------------------------
  
      submitLockRef.current = true;
  
      setFormError("");
  
      try {
  
        const response =
          await onRegister(payload);
  
        if (response?.success !== true) {
  
          throw new Error(
            "Production registration was not confirmed."
          );
        }
  
        // ------------------------------------------------
        // SUCCESS
        //
        // Clear the completed request.
        //
        // Keep the selected product/flavour so
        // the Administrator can register another
        // batch easily.
        // ------------------------------------------------
  
        pendingRequestRef.current = null;
  
        setPendingRequest(null);
  
        setBatchNumber("");
  
        setQuantity("");
  
        setExpiryDate("");
  
        setManufacturingDate(
          getFactoryDate()
        );
  
        setFormError("");
  
        // Refresh the previous batch number.
  
        setLookupRetry(
          (previous) => previous + 1
        );
  
      } catch (error) {
  
        // Do not generate a different UUID automatically.
        //
        // The original request may have succeeded
        // before a network failure occurred.
  
        setFormError(
  
          getErrorMessage(
  
            error,
  
            "Unable to register the production batch."
  
          )
  
        );
  
      } finally {
  
        submitLockRef.current = false;
  
      }
    }
  
    // ====================================================
    // DISCARD PENDING REQUEST
    //
    // Administrator must verify production history
    // before discarding an uncertain registration.
    // ====================================================
  
    function discardPendingRequest() {
  
      if (
        submitting ||
        submitLockRef.current
      ) {
        return;
      }
  
      const confirmed = window.confirm(
  
        "The previous registration may already exist in the database. Check the production batch history before starting another registration. Discard this pending request?"
  
      );
  
      if (!confirmed) {
        return;
      }
  
      pendingRequestRef.current = null;
  
      setPendingRequest(null);
  
      setFormError("");
  
      // Retrieve the current latest batch again.
  
      setLookupRetry(
        (previous) => previous + 1
      );
    }
  
    // ====================================================
    // CLEAR FORM
    // ====================================================
  
    function resetForm() {
  
      if (fieldsLocked) {
        return;
      }
  
      setProductId("");
  
      setFlavour("");
  
      setBatchNumber("");
  
      setManufacturingDate(
        getFactoryDate()
      );
  
      setExpiryDate("");
  
      setQuantity("");
  
      setFormError("");
    }
  
    // ====================================================
    // INITIAL UNALLOCATED QUANTITY PREVIEW
    // ====================================================
  
    const previewQuantity =
  
      /^\d+$/.test(quantity) &&
  
      Number.isSafeInteger(Number(quantity)) &&
  
      Number(quantity) > 0 &&
  
      Number(quantity) <= MAX_QUANTITY
  
        ? Number(quantity)
  
        : null;
  
    // ====================================================
    // MINIMUM EXPIRY DATE
    //
    // Expiry date must be today or later,
    // and cannot precede the manufacturing date.
    // ====================================================
  
    const minimumExpiryDate =
  
      manufacturingDate &&
      manufacturingDate > today
  
        ? manufacturingDate
  
        : today;
  
    // ====================================================
    // RENDER
    // ====================================================
  
    return (
  
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* ================================================
            FORM HEADER
        ================================================ */}
  
        <div className="border-b border-slate-100 p-5 sm:p-6">
  
          <div className="flex items-start gap-4">
  
            <div className="rounded-2xl bg-blue-50 p-4 text-blue-600">
  
              <PackagePlus size={27} />
  
            </div>
  
            <div>
  
              <h2
                className="text-xl font-bold"
                style={{ color: NAVY }}
              >
                Register New Production Batch
              </h2>
  
              <p className="mt-1 text-sm text-slate-500">
                Select the product and flavour to retrieve
                its previous batch number.
              </p>
  
            </div>
  
          </div>
  
        </div>
  
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-6 p-5 sm:p-6"
        >
  
          {/* ==============================================
              CATALOGUE LOADING STATUS
          ============================================== */}
  
          {catalogueLoading && (
  
            <div className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">
  
              <Loader2
                size={18}
                className="animate-spin"
              />
  
              Loading products and flavours...
  
            </div>
  
          )}
  
          {/* ==============================================
              CATALOGUE EMPTY STATUS
          ============================================== */}
  
          {!catalogueLoading &&
            !disabled &&
            productOptions.length === 0 && (
  
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
  
                <AlertCircle
                  size={20}
                  className="shrink-0"
                />
  
                <p className="text-sm">
                  No active product and flavour combinations
                  are available in the catalogue.
                </p>
  
              </div>
  
            )}
  
          {/* ==============================================
              PRODUCT AND FLAVOUR SELECTION
          ============================================== */}
  
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
  
            <div>
  
              <label
                htmlFor="production-product"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Product Type
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>
  
              <select
  
                id="production-product"
  
                value={productId}
  
                onChange={handleProductChange}
  
                disabled={
                  fieldsLocked ||
                  catalogueLoading
                }
  
                className={INPUT_CLASS}
  
                required
  
              >
  
                <option value="">
                  Select product type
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
  
            <div>
  
              <label
                htmlFor="production-flavour"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Product Flavour
                <span className="ml-1 text-red-500">
                  *
                </span>
              </label>
  
              <select
  
                id="production-flavour"
  
                value={flavour}
  
                onChange={handleFlavourChange}
  
                disabled={
                  fieldsLocked ||
                  !productId ||
                  flavourOptions.length === 0
                }
  
                className={INPUT_CLASS}
  
                required
  
              >
  
                <option value="">
                  Select product flavour
                </option>
  
                {flavourOptions.map((value) => (
  
                  <option
                    key={value}
                    value={value}
                  >
  
                    {value}
  
                  </option>
  
                ))}
  
              </select>
  
            </div>
  
          </div>
  
          {/* ==============================================
              PREVIOUS BATCH NUMBER SECTION
          ============================================== */}
  
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5">
  
            <div className="mb-4 flex items-center gap-3">
  
              <div className="rounded-xl bg-white p-3 text-blue-600 shadow-sm">
  
                <History size={23} />
  
              </div>
  
              <div className="flex-1">
  
                <h3
                  className="font-bold"
                  style={{ color: NAVY }}
                >
                  Previous Batch Information
                </h3>
  
                <p className="mt-1 text-xs text-slate-500">
                  Most recently registered batch for
                  the selected product and flavour.
                </p>
  
              </div>
  
              {validSelection && (
  
                <button
  
                  type="button"
  
                  onClick={() =>
                    setLookupRetry(
                      (previous) => previous + 1
                    )
                  }
  
                  disabled={
                    lookupLoading ||
                    submitting
                  }
  
                  title="Refresh previous batch number"
  
                  aria-label="Refresh previous batch number"
  
                  className="rounded-lg border border-blue-100 bg-white p-2 text-blue-600 hover:bg-blue-100 disabled:opacity-50"
  
                >
  
                  <RefreshCw
  
                    size={17}
  
                    className={
                      lookupLoading
                        ? "animate-spin"
                        : ""
                    }
  
                  />
  
                </button>
  
              )}
  
            </div>
  
            {/* No selected product or flavour */}
  
            {!validSelection && (
  
              <div className="rounded-xl border border-dashed border-blue-200 bg-white/70 p-4 text-sm text-slate-500">
  
                Select both product type and flavour
                to view the previous batch number.
  
              </div>
  
            )}
  
            {/* Previous batch lookup loading */}
  
            {validSelection && lookupLoading && (
  
              <div className="flex items-center gap-3 rounded-xl bg-white p-4 text-sm text-blue-700">
  
                <Loader2
                  size={20}
                  className="animate-spin"
                />
  
                Retrieving previous batch number...
  
              </div>
  
            )}
  
            {/* Previous batch API error */}
  
            {validSelection && lookupError && (
  
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4"
              >
  
                <div className="flex items-start gap-2">
  
                  <AlertCircle
                    size={18}
                    className="shrink-0 text-red-600"
                  />
  
                  <div>
  
                    <p className="text-sm text-red-700">
                      {lookupError}
                    </p>
  
                    <p className="mt-2 text-xs text-red-600">
                      Refresh this information or enter a
                      verified unused batch number manually.
                    </p>
  
                  </div>
  
                </div>
  
              </div>
  
            )}
  
            {/* No previous batch exists */}
  
            {latestBatch?.found === false && (
  
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
  
                <div className="flex items-start gap-3">
  
                  <Info
                    size={20}
                    className="shrink-0 text-emerald-700"
                  />
  
                  <div>
  
                    <p className="font-semibold text-emerald-800">
                      No previous batch found
                    </p>
  
                    <p className="mt-1 text-sm text-emerald-700">
                      This product and flavour does not
                      have a registered batch yet.
                      Enter the first batch number manually.
                    </p>
  
                  </div>
  
                </div>
  
              </div>
  
            )}
  
            {/* Previous batch exists */}
  
            {latestBatch?.found === true && (
  
              <div className="space-y-4">
  
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  
                  <div className="rounded-xl border border-blue-100 bg-white p-4">
  
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Previous Batch Number
                    </p>
  
                    <p
                      className="mt-2 break-all text-3xl font-bold"
                      style={{ color: NAVY }}
                    >
                      {latestBatch.previousBatchNumber}
                    </p>
  
                    <p className="mt-2 text-xs text-slate-500">
  
                      {
                        latestBatch.productName ||
                        selectedProduct?.productName
                      }
  
                      {" — "}
  
                      {flavour}
  
                    </p>
  
                  </div>
  
                  <div className="rounded-xl border border-blue-100 bg-white p-4">
  
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Suggested Next Batch
                    </p>
  
                    <p
                      className="mt-2 break-all text-3xl font-bold"
                      style={{ color: PRIMARY }}
                    >
  
                      {suggestedBatchNumber ?? "—"}
  
                    </p>
  
                    {suggestedBatchNumber ? (
  
                      <button
  
                        type="button"
  
                        onClick={
                          useSuggestedBatchNumber
                        }
  
                        disabled={fieldsLocked}
  
                        className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
  
                      >
  
                        Use Suggested Number
  
                        <ArrowRight size={14} />
  
                      </button>
  
                    ) : (
  
                      <p className="mt-2 text-xs text-slate-500">
  
                        Enter the next unused batch
                        number manually.
  
                      </p>
  
                    )}
  
                  </div>
  
                </div>
  
                {/* Previous batch date and quantity details */}
  
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-white p-4 md:grid-cols-4">
  
                  <div>
  
                    <p className="text-xs text-slate-500">
                      Manufactured Date
                    </p>
  
                    <p className="mt-1 text-sm font-semibold text-slate-700">
  
                      {formatDate(
                        latestBatch.manufacturingDate
                      )}
  
                    </p>
  
                  </div>
  
                  <div>
  
                    <p className="text-xs text-slate-500">
                      Expiry Date
                    </p>
  
                    <p className="mt-1 text-sm font-semibold text-slate-700">
  
                      {formatDate(
                        latestBatch.expiryDate
                      )}
  
                    </p>
  
                  </div>
  
                  <div>
  
                    <p className="text-xs text-slate-500">
                      Manufactured Units
                    </p>
  
                    <p className="mt-1 text-sm font-semibold text-slate-700">
  
                      {formatQuantity(
                        latestBatch.manufacturedQuantity
                      )}
  
                    </p>
  
                  </div>
  
                  <div>
  
                    <p className="text-xs text-slate-500">
                      Unallocated Units
                    </p>
  
                    <p className="mt-1 text-sm font-semibold text-slate-700">
  
                      {formatQuantity(
                        latestBatch.unallocatedQuantity
                      )}
  
                    </p>
  
                  </div>
  
                </div>
  
                <p className="text-xs leading-relaxed text-blue-800">
                  The suggested batch number is only a
                  reference. It is not reserved until
                  registration succeeds.
                </p>
  
              </div>
  
            )}
  
          </div>
  
          {/* ==============================================
              NEW BATCH NUMBER
          ============================================== */}
  
          <div>
  
            <label
  
              htmlFor="production-batch-number"
  
              className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"
  
            >
  
              <Hash size={17} />
  
              New Batch Number
  
              <span className="text-red-500">
                *
              </span>
  
            </label>
  
            <input
  
              id="production-batch-number"
  
              type="text"
  
              value={batchNumber}
  
              onChange={(event) =>
                setBatchNumber(event.target.value)
              }
  
              placeholder={
  
                suggestedBatchNumber
  
                  ? `e.g. ${suggestedBatchNumber}`
  
                  : "Enter the new batch number"
  
              }
  
              maxLength={100}
  
              autoComplete="off"
  
              disabled={
                fieldsLocked ||
                !validSelection
              }
  
              className={INPUT_CLASS}
  
              required
  
            />
  
            <p className="mt-2 text-xs text-slate-500">
  
              Enter the actual factory batch number.
              Leading zeros and alphanumeric batch numbers
              are supported.
  
            </p>
  
          </div>
  
          {/* ==============================================
              MANUFACTURING AND EXPIRY DATES
          ============================================== */}
  
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
  
            <div>
  
              <label
  
                htmlFor="production-manufacturing-date"
  
                className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"
  
              >
  
                <CalendarDays size={17} />
  
                Manufacturing Date
  
                <span className="text-red-500">
                  *
                </span>
  
              </label>
  
              <input
  
                id="production-manufacturing-date"
  
                type="date"
  
                value={manufacturingDate}
  
                max={today}
  
                onChange={(event) => {
  
                  const newDate =
                    event.target.value;
  
                  setManufacturingDate(newDate);
  
                  if (
                    expiryDate &&
                    newDate &&
                    expiryDate < newDate
                  ) {
  
                    setExpiryDate("");
                  }
  
                }}
  
                disabled={fieldsLocked}
  
                className={INPUT_CLASS}
  
                required
  
              />
  
              <p className="mt-2 text-xs text-slate-500">
  
                Enter the actual date of manufacture.
  
              </p>
  
            </div>
  
            <div>
  
              <label
  
                htmlFor="production-expiry-date"
  
                className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"
  
              >
  
                <CalendarDays size={17} />
  
                Expiry Date
  
                <span className="text-red-500">
                  *
                </span>
  
              </label>
  
              <input
  
                id="production-expiry-date"
  
                type="date"
  
                value={expiryDate}
  
                min={minimumExpiryDate}
  
                onChange={(event) =>
                  setExpiryDate(event.target.value)
                }
  
                disabled={fieldsLocked}
  
                className={INPUT_CLASS}
  
                required
  
              />
  
              <p className="mt-2 text-xs text-slate-500">
  
                Enter the approved product expiry date.
  
              </p>
  
            </div>
  
          </div>
  
          {/* ==============================================
              MANUFACTURED QUANTITY
          ============================================== */}
  
          <div>
  
            <label
  
              htmlFor="production-quantity"
  
              className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700"
  
            >
  
              <Package size={18} />
  
              Manufactured Quantity (Units)
  
              <span className="text-red-500">
                *
              </span>
  
            </label>
  
            <input
  
              id="production-quantity"
  
              type="number"
  
              value={quantity}
  
              min={1}
  
              max={MAX_QUANTITY}
  
              step={1}
  
              onChange={(event) =>
                setQuantity(event.target.value)
              }
  
              placeholder="Enter number of manufactured products"
  
              disabled={fieldsLocked}
  
              className={INPUT_CLASS}
  
              required
  
            />
  
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
  
              Enter individual packaged product units,
              not the total volume in litres.
  
              For example, 200 manufactured 4L bags
              should be entered as 200 units.
  
            </p>
  
          </div>
  
          {/* ==============================================
              INITIAL UNALLOCATED STOCK PREVIEW
          ============================================== */}
  
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
  
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
  
              <div>
  
                <p className="text-sm text-slate-500">
                  Manufactured Quantity
                </p>
  
                <h3
  
                  className="mt-1 text-2xl font-bold"
  
                  style={{ color: NAVY }}
  
                >
  
                  {formatQuantity(previewQuantity)}
  
                  {previewQuantity !== null && " units"}
  
                </h3>
  
              </div>
  
              <div>
  
                <p className="text-sm text-slate-500">
                  Initial Unallocated Quantity
                </p>
  
                <h3 className="mt-1 text-2xl font-bold text-blue-600">
  
                  {formatQuantity(previewQuantity)}
  
                  {previewQuantity !== null && " units"}
  
                </h3>
  
              </div>
  
            </div>
  
            <div className="mt-4 flex items-start gap-2 border-t border-slate-200 pt-4">
  
              <CheckCircle2
                size={18}
                className="shrink-0 text-emerald-600"
              />
  
              <p className="text-sm leading-relaxed text-slate-600">
  
                After successful registration, these units
                become available in Product Allocation.
                They are not added directly to coolroom stock.
  
              </p>
  
            </div>
  
          </div>
  
          {/* ==============================================
              FORM VALIDATION AND API ERRORS
          ============================================== */}
  
          {formError && (
  
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
            >
  
              <AlertCircle
                size={21}
                className="shrink-0 text-red-600"
              />
  
              <div>
  
                <p className="font-semibold text-red-800">
                  Registration could not be completed
                </p>
  
                <p className="mt-1 text-sm text-red-700">
                  {formError}
                </p>
  
              </div>
  
            </div>
  
          )}
  
          {/* ==============================================
              SAFE RETRY INFORMATION
          ============================================== */}
  
          {pendingRequest && !submitting && (
  
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
  
              <div className="flex items-start gap-3">
  
                <Info
                  size={20}
                  className="shrink-0 text-amber-700"
                />
  
                <div className="min-w-0">
  
                  <p className="font-semibold text-amber-800">
                    Pending registration request
                  </p>
  
                  <p className="mt-2 text-sm leading-relaxed text-amber-800">
  
                    Retry the same request to avoid registering
                    the manufactured products twice.
                    Check the production history before
                    discarding an uncertain request.
  
                  </p>
  
                  <p className="mt-2 break-all text-xs text-amber-700">
  
                    Request key:{" "}
  
                    {pendingRequest.requestKey}
  
                  </p>
  
                  <button
  
                    type="button"
  
                    onClick={discardPendingRequest}
  
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-amber-800 hover:underline"
  
                  >
  
                    <XCircle size={16} />
  
                    Discard Pending Request
  
                  </button>
  
                </div>
  
              </div>
  
            </div>
  
          )}
  
          {/* ==============================================
              FORM ACTION BUTTONS
          ============================================== */}
  
          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
  
            <button
  
              type="button"
  
              onClick={resetForm}
  
              disabled={fieldsLocked}
  
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
  
            >
  
              Clear Form
  
            </button>
  
            <button
  
              type="submit"
  
              disabled={
  
                submitting ||
  
                (
                  !pendingRequest &&
  
                  (
                    disabled ||
                    !validSelection
                  )
                )
  
              }
  
              className="inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
  
              style={{
                backgroundColor: PRIMARY,
              }}
  
            >
  
              {submitting ? (
  
                <Loader2
                  size={19}
                  className="animate-spin"
                />
  
              ) : pendingRequest ? (
  
                <RefreshCw size={19} />
  
              ) : (
  
                <Save size={19} />
  
              )}
  
              {submitting
  
                ? "Registering Batch..."
  
                : pendingRequest
  
                  ? "Retry Registration"
  
                  : "Register Production Batch"}
  
            </button>
  
          </div>
  
        </form>
  
      </section>
  
    );
  }
  