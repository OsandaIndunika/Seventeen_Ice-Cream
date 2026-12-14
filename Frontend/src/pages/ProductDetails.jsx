
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import {
  ArrowLeft,
  ShoppingCart,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

import { products } from "../data/products";

// =====================================================
// API CONFIGURATION
//
// Same wholesale price API used by:
//
// Shop.jsx
// Cart.jsx
//
// Prices are controlled by the Administrator.
// =====================================================

const API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const WHOLESALE_PRICE_URL =
  `${API_URL}/api/public/wholesale-prices`;

const PRICE_REFRESH_INTERVAL = 10000;

// =====================================================
// NORMALIZE PRODUCT ID
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// NORMALIZE PRODUCT FLAVOUR
//
// Existing yoghurt compatibility preserved.
//
// Original / Plain / Yoghurt are treated as
// the same yoghurt flavour for price matching.
// =====================================================

function normalizeFlavour(productId, flavour) {
  const value = String(flavour ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (
    normalizeProductId(productId) === "yoghurt-drink" &&
    ["original", "plain", "yoghurt"].includes(value)
  ) {
    return "yoghurt";
  }

  return value;
}

// =====================================================
// DISPLAY FLAVOUR
// =====================================================

function displayFlavour(productId, flavour) {
  if (
    normalizeProductId(productId) === "yoghurt-drink" &&
    normalizeFlavour(productId, flavour) === "yoghurt"
  ) {
    return "Yoghurt";
  }

  return String(flavour ?? "").trim();
}

// =====================================================
// UPDATED: VALIDATE SELLING PRICE
//
// Selling prices must:
//
// - Be positive.
// - Be finite monetary values.
// - Contain a maximum of two decimal places.
//
// Reject missing, invalid or ambiguous prices.
//
// No automatic rounding of invalid selling prices.
// =====================================================

function validPrice(value) {

  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    )
  ) {
    return false;
  }

  if (
    String(value).trim() === ""
  ) {
    return false;
  }

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return false;
  }

  const cents =
    Math.round(amount * 100);

  return (
    Number.isSafeInteger(cents) &&

    Math.abs(
      amount * 100 - cents
    ) < 0.0001
  );
}

// =====================================================
// FORMAT SRI LANKAN RUPEES
// =====================================================

function formatMoney(value) {

  if (!validPrice(value)) {
    return "Price unavailable";
  }

  return `Rs. ${Number(value).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// NEW: CREATE EXACT PRODUCT + FLAVOUR PRICE KEY
//
// Every product and flavour combination has
// its own unique selling price.
//
// Examples:
//
// 1l-tub + vanilla
// 1l-tub + chocolate
// 1l-tub + fruit & nut
//
// Product ID alone must not be used to
// determine the wholesale selling price.
// =====================================================

function createPriceKey(
  productId,
  flavour
) {

  return JSON.stringify([
    normalizeProductId(productId),

    normalizeFlavour(
      productId,
      flavour
    ),
  ]);
}

// =====================================================
// UPDATED: VALIDATE WHOLESALE PRICE API RESPONSE
//
// Each product and flavour must identify
// exactly one wholesale selling price.
//
// Authoritative price source:
//
// public.wholesale_price_catalog
//
// Inactive products are excluded.
//
// No fallback to static products.js prices.
// =====================================================

function validatePriceResponse(data) {

  if (!Array.isArray(data)) {

    throw new Error(
      "Invalid wholesale price response."
    );
  }

  if (data.length === 0) {

    throw new Error(
      "No wholesale prices are available."
    );
  }

  const seen = new Set();

  const validated = [];

  for (const record of data) {

    if (
      !record ||
      typeof record !== "object" ||
      Array.isArray(record)
    ) {

      throw new Error(
        "Invalid wholesale price record."
      );
    }

    // Inactive product prices must not be
    // displayed as available selling prices.

    if (record.active === false) {
      continue;
    }

    const productId =
      normalizeProductId(
        record.productId
      );

    const flavour =
      normalizeFlavour(
        record.productId,
        record.flavour
      );

    const price =
      record.unitPrice ??
      record.wholesalePrice;

    if (
      !productId ||
      !flavour ||
      !validPrice(price)
    ) {

      throw new Error(
        "The wholesale catalogue contains " +
        "an invalid price record."
      );
    }

    const key =
      createPriceKey(
        productId,
        flavour
      );

    if (seen.has(key)) {

      throw new Error(
        `Duplicate wholesale price for ` +
        `${productId} / ${flavour}.`
      );
    }

    seen.add(key);

    validated.push({
      ...record,

      unitPrice:
        Number(price),
    });
  }

  if (validated.length === 0) {

    throw new Error(
      "No active wholesale prices are available."
    );
  }

  return validated;
}

// =====================================================
// NEW: FIND EXACT WHOLESALE PRICE RECORD
//
// Matches BOTH:
//
// 1. Product ID.
// 2. Selected flavour.
//
// Returns the original database price record.
//
// Never returns another flavour's price.
// Never uses static product prices.
// =====================================================

function getWholesalePriceRecord(
  wholesalePrices,
  productId,
  selectedFlavour
) {

  if (
    !Array.isArray(wholesalePrices) ||

    !normalizeProductId(productId) ||

    !normalizeFlavour(
      productId,
      selectedFlavour
    )
  ) {
    return null;
  }

  const matchingPrices =
    wholesalePrices.filter(
      (record) =>

        record &&

        record.active !== false &&

        normalizeProductId(
          record.productId
        ) ===

        normalizeProductId(
          productId
        ) &&

        normalizeFlavour(
          record.productId,
          record.flavour
        ) ===

        normalizeFlavour(
          productId,
          selectedFlavour
        )
    );

  // Prevent ambiguous or missing prices.

  if (matchingPrices.length !== 1) {
    return null;
  }

  const record =
    matchingPrices[0];

  const rawPrice =
    record.unitPrice ??
    record.wholesalePrice;

  if (!validPrice(rawPrice)) {
    return null;
  }

  return {
    ...record,

    unitPrice:
      Number(rawPrice),
  };
}

// =====================================================
// GET CURRENT PRODUCT PRICE
//
// Product ID + selected flavour identifies
// the correct wholesale price.
//
// Authoritative database table:
//
// public.wholesale_price_catalog
//
// Static product prices are not used.
// =====================================================

function getWholesalePrice(
  wholesalePrices,
  productId,
  selectedFlavour
) {

  const record =
    getWholesalePriceRecord(
      wholesalePrices,
      productId,
      selectedFlavour
    );

  return record
    ? record.unitPrice
    : null;
}

// =====================================================
// GET AVAILABLE DATABASE FLAVOURS
//
// Existing products.js remains responsible for:
//
// - Product images.
// - Product descriptions.
// - Product names.
// - Product categories.
// - Product sizes.
//
// Actual selling flavours and prices are obtained
// from the PostgreSQL wholesale catalogue.
// =====================================================

function getDatabaseFlavours(
  wholesalePrices,
  productId
) {

  const flavours = new Map();

  for (const record of wholesalePrices) {

    if (
      normalizeProductId(
        record.productId
      ) !==

      normalizeProductId(
        productId
      )
    ) {
      continue;
    }

    if (record.active === false) {
      continue;
    }

    const key =
      normalizeFlavour(
        productId,
        record.flavour
      );

    if (!key) {
      continue;
    }

    const price =
      getWholesalePrice(
        wholesalePrices,
        productId,
        record.flavour
      );

    if (price === null) {
      continue;
    }

    flavours.set(
      key,

      displayFlavour(
        productId,
        record.flavour
      )
    );
  }

  return [...flavours.values()];
}

// =====================================================
// NEW: GET FLAVOUR OPTIONS WITH INDIVIDUAL PRICES
//
// Each option contains:
//
// key:
// Normalized unique flavour identifier.
//
// label:
// Flavour name displayed to the customer.
//
// flavour:
// Original database flavour value.
//
// unitPrice:
// Actual Admin-controlled wholesale price.
//
// Example:
//
// Vanilla — Rs. 80.00
// Chocolate — Rs. 90.00
// Fruit & Nut — Current database price
//
// Actual amounts are retrieved from PostgreSQL.
//
// Existing product flavour ordering is preserved.
// =====================================================

function getFlavourPriceOptions(
  wholesalePrices,
  product
) {

  if (!product) {
    return [];
  }

  const options = [];

  const seen = new Set();

  const originalFlavours =
    Array.isArray(product.flavours)
      ? product.flavours
      : [];

  const databaseFlavours =
    getDatabaseFlavours(
      wholesalePrices,
      product.id
    );

  // Preserve the original flavour ordering.
  //
  // Additional flavours configured in the
  // database are included automatically.

  const orderedFlavours = [
    ...originalFlavours,
    ...databaseFlavours,
  ];

  for (const flavour of orderedFlavours) {

    const key =
      normalizeFlavour(
        product.id,
        flavour
      );

    if (
      !key ||
      seen.has(key)
    ) {
      continue;
    }

    const priceRecord =
      getWholesalePriceRecord(
        wholesalePrices,
        product.id,
        flavour
      );

    if (!priceRecord) {
      continue;
    }

    seen.add(key);

    options.push({

      key,

      label:
        displayFlavour(
          product.id,
          priceRecord.flavour
        ),

      flavour:
        String(
          priceRecord.flavour
        ).trim(),

      unitPrice:
        priceRecord.unitPrice,
    });
  }

  return options;
}

// =====================================================
// MAIN PRODUCT DETAILS PAGE
// =====================================================

export default function ProductDetails() {

  const { id } = useParams();

  // ===================================================
  // EXISTING PRODUCT LOOKUP
  //
  // Existing product ID and route preserved.
  // ===================================================

  const product = products.find(
    (item) =>
      String(item.id) === String(id)
  );

  const productId =
    product?.id;

  const hasProduct =
    Boolean(product);

  // ===================================================
  // WHOLESALE PRICE STATES
  // ===================================================

  const [
    wholesalePrices,
    setWholesalePrices,
  ] = useState([]);

  const [
    pricesLoading,
    setPricesLoading,
  ] = useState(true);

  const [
    pricesRefreshing,
    setPricesRefreshing,
  ] = useState(false);

  const [
    pricesError,
    setPricesError,
  ] = useState("");

  const [
    pricesLoaded,
    setPricesLoaded,
  ] = useState(false);

  // ===================================================
  // UPDATED: SELECTED FLAVOUR
  //
  // Stores the normalized flavour key rather
  // than storing a separate selling price.
  //
  // Prevents outdated selected flavour prices.
  // ===================================================

  const [
    selectedFlavour,
    setSelectedFlavour,
  ] = useState("");

  const [
    lastUpdated,
    setLastUpdated,
  ] = useState(null);

  // ===================================================
  // REQUEST REFERENCES
  //
  // Prevent overlapping requests.
  //
  // Cancel pending requests when navigating
  // away from Product Details.
  // ===================================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  // ===================================================
  // LOAD CURRENT WHOLESALE PRICES
  //
  // GET /api/public/wholesale-prices
  //
  // Public endpoint.
  //
  // No JWT is required for reading prices.
  //
  // Only the Administrator can change prices.
  // ===================================================

  const loadWholesalePrices =
    useCallback(
      async ({ initial = false } = {}) => {

        if (!mountedRef.current) {
          return;
        }

        // Prevent overlapping price requests.

        if (requestRef.current) {
          return;
        }

        const controller =
          new AbortController();

        requestRef.current =
          controller;

        if (initial) {

          setPricesLoading(true);
        }

        setPricesRefreshing(true);

        try {

          const response =
            await fetch(
              WHOLESALE_PRICE_URL,
              {
                method: "GET",

                headers: {
                  Accept: "application/json",
                },

                cache: "no-store",

                signal:
                  controller.signal,
              }
            );

          if (!response.ok) {

            throw new Error(
              `Unable to load wholesale prices ` +
              `(HTTP ${response.status}).`
            );
          }

          const data =
            await response.json();

          const validatedPrices =
            validatePriceResponse(data);

          if (
            mountedRef.current &&
            !controller.signal.aborted &&
            requestRef.current === controller
          ) {

            // Replace existing prices with the
            // latest committed database prices.
            //
            // Every product and flavour record
            // retains its individual price.

            setWholesalePrices(
              validatedPrices
            );

            setPricesLoaded(true);

            setPricesError("");

            setLastUpdated(
              new Date().toISOString()
            );
          }

        } catch (error) {

          if (
            error?.name !== "AbortError" &&
            mountedRef.current &&
            !controller.signal.aborted &&
            requestRef.current === controller
          ) {

            // Do not display outdated static prices
            // if current prices cannot be verified.

            setWholesalePrices([]);

            setPricesLoaded(false);

            setPricesError(
              error?.message ||
              "Unable to retrieve current wholesale prices."
            );

            setLastUpdated(null);
          }

        } finally {

          if (
            requestRef.current === controller
          ) {

            requestRef.current = null;

            if (
              mountedRef.current &&
              !controller.signal.aborted
            ) {

              setPricesLoading(false);

              setPricesRefreshing(false);
            }
          }
        }
      },

      []
    );

  // ===================================================
  // INITIAL LOAD AND AUTOMATIC PRICE REFRESH
  //
  // 1. Load when Product Details opens.
  //
  // 2. Refresh every 10 seconds while visible.
  //
  // 3. Refresh when browser receives focus.
  //
  // 4. Refresh when returning to the browser tab.
  //
  // 5. Refresh when another product page opens.
  //
  // Existing automatic price refresh preserved.
  // ===================================================

  useEffect(() => {

    mountedRef.current = true;

    if (!hasProduct) {

      setPricesLoading(false);

      setPricesRefreshing(false);

      return () => {

        mountedRef.current = false;
      };
    }

    loadWholesalePrices({
      initial: true,
    });

    const refreshIfVisible = () => {

      if (
        document.visibilityState === "visible"
      ) {

        loadWholesalePrices();
      }
    };

    const interval =
      window.setInterval(
        refreshIfVisible,
        PRICE_REFRESH_INTERVAL
      );

    window.addEventListener(
      "focus",
      refreshIfVisible
    );

    document.addEventListener(
      "visibilitychange",
      refreshIfVisible
    );

    return () => {

      mountedRef.current = false;

      window.clearInterval(interval);

      window.removeEventListener(
        "focus",
        refreshIfVisible
      );

      document.removeEventListener(
        "visibilitychange",
        refreshIfVisible
      );

      if (requestRef.current) {

        requestRef.current.abort();

        requestRef.current = null;
      }
    };

  }, [
    hasProduct,
    productId,
    loadWholesalePrices,
  ]);

  // ===================================================
  // RESET FLAVOUR WHEN OPENING ANOTHER PRODUCT
  //
  // Do not retain a flavour from a different
  // product details page.
  // ===================================================

  useEffect(() => {

    setSelectedFlavour("");

  }, [productId]);

  // ===================================================
  // UPDATED: AVAILABLE FLAVOUR PRICE OPTIONS
  //
  // Actual configured flavours and corresponding
  // prices are retrieved from the wholesale catalogue.
  //
  // Existing product flavours are displayed
  // while loading.
  //
  // Static selling prices are never displayed.
  // ===================================================

  const availableFlavourOptions =
    useMemo(() => {

      if (!product) {
        return [];
      }

      if (
        pricesLoaded &&
        !pricesError
      ) {

        return getFlavourPriceOptions(
          wholesalePrices,
          product
        );
      }

      // Display existing flavour names while
      // the database prices are being verified.

      const originalFlavours =
        normalizeProductId(product.id) ===
        "yoghurt-drink"

          ? ["Yoghurt"]

          : Array.isArray(product.flavours)

            ? product.flavours

            : [];

      const options = [];

      const seen = new Set();

      for (const flavour of originalFlavours) {

        const key =
          normalizeFlavour(
            product.id,
            flavour
          );

        if (
          !key ||
          seen.has(key)
        ) {
          continue;
        }

        seen.add(key);

        options.push({

          key,

          label:
            displayFlavour(
              product.id,
              flavour
            ),

          flavour:
            String(flavour).trim(),

          // No price is assumed before
          // the backend verifies it.

          unitPrice: null,
        });
      }

      return options;

    }, [
      product,
      wholesalePrices,
      pricesLoaded,
      pricesError,
    ]);

  // ===================================================
  // UPDATED: CURRENT VALID FLAVOUR OPTION
  //
  // Uses the exact normalized flavour key.
  //
  // Preserve the selected flavour whenever
  // the Administrator changes its price.
  //
  // Another flavour is selected only when
  // the previous flavour is unavailable.
  // ===================================================

  const currentFlavourOption =
    useMemo(() => {

      if (
        availableFlavourOptions.length === 0
      ) {
        return null;
      }

      return (

        availableFlavourOptions.find(
          (option) =>

            option.key ===
            normalizeFlavour(
              productId,
              selectedFlavour
            )
        ) ??

        availableFlavourOptions[0] ??

        null
      );

    }, [
      availableFlavourOptions,
      productId,
      selectedFlavour,
    ]);

  // Displayed flavour name.

  const currentFlavour =
    currentFlavourOption?.label || "";

  // Normalized selected flavour key.

  const currentFlavourKey =
    currentFlavourOption?.key || "";

  // Original database flavour value.

  const databaseFlavour =
    currentFlavourOption?.flavour || "";

  // ===================================================
  // KEEP SELECTED FLAVOUR VALID
  //
  // A price change alone does not reset
  // the customer's selected flavour.
  // ===================================================

  useEffect(() => {

    if (
      pricesLoaded &&
      !pricesLoading &&
      !pricesError &&
      currentFlavourKey !==
        selectedFlavour
    ) {

      setSelectedFlavour(
        currentFlavourKey
      );
    }

  }, [
    currentFlavourKey,
    selectedFlavour,
    pricesLoaded,
    pricesLoading,
    pricesError,
  ]);

  // ===================================================
  // UPDATED: CURRENT ADMIN-CONTROLLED UNIT PRICE
  //
  // Automatically recalculated when:
  //
  // 1. Selected flavour changes.
  //
  // 2. Wholesale price catalogue refreshes.
  //
  // 3. Admin changes the selling price.
  //
  // Example:
  //
  // Ice Cream Cup:
  //
  // Vanilla   -> Vanilla database price.
  // Chocolate -> Chocolate database price.
  // Fruit & Nut -> Fruit & Nut database price.
  //
  // Never use product.price as a fallback.
  //
  // No separate price state is maintained.
  // ===================================================

  const unitPrice =
    useMemo(() => {

      if (
        !productId ||
        !pricesLoaded ||
        pricesError ||
        !currentFlavourOption ||
        !databaseFlavour
      ) {
        return null;
      }

      return getWholesalePrice(
        wholesalePrices,
        productId,
        databaseFlavour
      );

    }, [
      productId,
      wholesalePrices,
      currentFlavourOption,
      databaseFlavour,
      pricesLoaded,
      pricesError,
    ]);

  // ===================================================
  // NEW: HANDLE FLAVOUR CHANGE
  //
  // Selects the exact flavour option.
  //
  // React recalculates the wholesale unit
  // price immediately after selection.
  //
  // No additional API call is required
  // when changing flavours.
  // ===================================================

  function handleFlavourChange(event) {

    const selectedKey =
      event.target.value;

    const selectedOption =
      availableFlavourOptions.find(
        (option) =>
          option.key === selectedKey
      );

    if (!selectedOption) {
      return;
    }

    setSelectedFlavour(
      selectedOption.key
    );
  }

  // ===================================================
  // MANUAL PRICE REFRESH
  // ===================================================

  function refreshWholesalePrices() {

    loadWholesalePrices();
  }

  // ===================================================
  // LAST UPDATED TIME
  //
  // Sri Lanka timezone.
  // ===================================================

  const lastUpdatedText =
    lastUpdated

      ? new Date(lastUpdated).toLocaleString(
          "en-LK",
          {
            timeZone: "Asia/Colombo",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }
        )

      : "";

  // ===================================================
  // EXISTING PRODUCT NOT FOUND PAGE
  //
  // All hooks are executed before this return
  // to preserve React hook ordering.
  // ===================================================

  if (!product) {

    return (
      <main className="min-h-[70vh] bg-[#FFF9F3] px-6 py-20 text-center">

        <h1 className="text-3xl font-bold text-[#17265B]">

          Product Not Found

        </h1>

        <Link
          to="/flavours"
          className="mt-6 inline-block text-[#3654FF]"
        >

          Back to Flavours

        </Link>

      </main>
    );
  }

  // ===================================================
  // EXISTING PRODUCT DETAILS DESIGN
  // ===================================================

  return (
    <main className="min-h-screen bg-[#FFF9F3] px-6 py-16">

      <div className="mx-auto max-w-6xl">

        {/* EXISTING BACK NAVIGATION */}

        <Link
          to="/flavours"
          className="mb-8 inline-flex items-center gap-2 text-[#3654FF]"
        >

          <ArrowLeft size={18} />

          Back to Flavours

        </Link>

        {/* EXISTING PRODUCT DETAILS CARD */}

        <div className="grid gap-12 rounded-3xl bg-white p-8 shadow-sm md:grid-cols-2">

          {/* EXISTING PRODUCT IMAGE */}

          <div className="overflow-hidden rounded-2xl bg-[#EAF0FF]">

            <img
              src={product.image}
              alt={product.name}
              className="h-full max-h-[450px] w-full object-cover"
            />

          </div>

          {/* PRODUCT INFORMATION */}

          <div className="flex flex-col justify-center">

            {/* EXISTING PRODUCT CATEGORY */}

            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-[#3654FF]">

              {product.category}

            </p>

            {/* EXISTING PRODUCT NAME */}

            <h1 className="font-serif text-4xl font-bold text-[#17265B]">

              {product.name}

            </h1>

            {/* PRODUCT SIZE */}

            {product.size && (

              <p className="mt-3 text-sm font-medium text-gray-500">

                Size: {product.size}

              </p>

            )}

            {/* =====================================
                UPDATED: CURRENT WHOLESALE PRICE

                Shows the selling price of the
                currently selected flavour.

                Automatically updates when the
                selected flavour changes.
                ===================================== */}

            <div className="mt-6">

              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">

                Wholesale Unit Price

              </p>

              <p
                aria-live="polite"
                className={`mt-2 text-3xl font-bold ${
                  pricesError ||
                  (
                    !pricesLoading &&
                    unitPrice === null
                  )

                    ? "text-red-600"

                    : "text-[#3654FF]"
                }`}
              >

                {pricesLoading

                  ? "Loading Price..."

                  : unitPrice === null

                    ? "Price unavailable"

                    : formatMoney(
                        unitPrice
                      )}

              </p>

              {unitPrice !== null &&
                !pricesLoading &&
                !pricesError && (

                  <p className="mt-1 text-xs text-gray-500">

                    Per {product.unit || "unit"}

                  </p>

                )}

              {/* SELECTED FLAVOUR PRICE LABEL */}

              {currentFlavour &&
                unitPrice !== null &&
                !pricesLoading &&
                !pricesError && (

                  <p className="mt-2 text-xs text-gray-500">

                    Wholesale price for{" "}

                    <span className="font-semibold text-[#17265B]">

                      {currentFlavour}

                    </span>

                  </p>

                )}

            </div>

            {/* =====================================
                UPDATED: FLAVOUR SELECTION

                Each dropdown option displays
                the individual wholesale price.

                Example:

                Vanilla — Rs. 80.00

                Chocolate — Rs. 90.00

                Fruit & Nut — Current price.

                Actual selling prices are retrieved
                from the wholesale catalogue.
                ===================================== */}

            {availableFlavourOptions.length > 0 && (

              <div className="mt-6">

                <label
                  htmlFor={`product-flavour-${product.id}`}
                  className="mb-2 block text-sm font-semibold text-[#17265B]"
                >

                  Select Flavour

                </label>

                <select
                  id={`product-flavour-${product.id}`}
                  value={currentFlavourKey}
                  onChange={handleFlavourChange}
                  disabled={pricesLoading}
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-[#17265B] outline-none transition focus:border-[#3654FF] focus:ring-2 focus:ring-[#3654FF]/10 disabled:cursor-not-allowed disabled:opacity-60"
                >

                  {availableFlavourOptions.map(
                    (option) => (

                      <option
                        key={option.key}
                        value={option.key}
                      >

                        {option.label}

                        {" — "}

                        {option.unitPrice === null

                          ? "Price unavailable"

                          : formatMoney(
                              option.unitPrice
                            )}

                      </option>

                    )
                  )}

                </select>

                {/* SELECTED FLAVOUR INFORMATION */}

                {currentFlavour &&
                  unitPrice !== null &&
                  !pricesLoading &&
                  !pricesError && (

                    <p className="mt-2 text-xs text-gray-500">

                      Current wholesale price for{" "}

                      <span className="font-semibold text-[#17265B]">

                        {currentFlavour}

                      </span>

                      :{" "}

                      <span className="font-bold text-[#3654FF]">

                        {formatMoney(unitPrice)}

                      </span>

                    </p>

                  )}

              </div>

            )}

            {/* =====================================
                CURRENT PRICE STATUS
                ===================================== */}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-[#F7F8FC] p-3">

              <div className="min-w-0">

                {pricesLoading ? (

                  <p className="flex items-center gap-2 text-xs text-gray-500">

                    <RefreshCw
                      size={14}
                      className="animate-spin"
                    />

                    Loading current prices...

                  </p>

                ) : pricesError ? (

                  <p className="flex items-center gap-2 text-xs font-semibold text-red-600">

                    <AlertCircle size={15} />

                    Price verification failed.

                  </p>

                ) : unitPrice === null ? (

                  <p className="flex items-center gap-2 text-xs font-semibold text-amber-700">

                    <AlertCircle size={15} />

                    No configured selling price.

                  </p>

                ) : (

                  <>

                    <p className="flex items-center gap-2 text-xs font-semibold text-green-700">

                      <CheckCircle2 size={15} />

                      Current wholesale price loaded

                    </p>

                    {lastUpdatedText && (

                      <p className="mt-1 text-[11px] text-gray-500">

                        Last updated: {lastUpdatedText}

                      </p>

                    )}

                    <p className="mt-1 text-[10px] text-gray-400">

                      Auto-refresh every 10 seconds

                    </p>

                    {pricesRefreshing && (

                      <p className="mt-1 text-[10px] font-medium text-[#3654FF]">

                        Checking for updated prices...

                      </p>

                    )}

                  </>

                )}

              </div>

              {/* EXISTING MANUAL REFRESH BUTTON */}

              <button
                type="button"
                onClick={
                  refreshWholesalePrices
                }
                disabled={
                  pricesLoading ||
                  pricesRefreshing
                }
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-[#3654FF] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
              >

                <RefreshCw
                  size={14}
                  className={
                    pricesLoading ||
                    pricesRefreshing

                      ? "animate-spin"

                      : ""
                  }
                />

                {pricesRefreshing

                  ? "Refreshing..."

                  : "Refresh Prices"}

              </button>

            </div>

            {/* =====================================
                PRICE API ERROR
                ===================================== */}

            {pricesError && (

              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >

                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <div>

                  <p className="font-semibold">

                    Wholesale Prices Unavailable

                  </p>

                  <p className="mt-1 text-xs leading-5">

                    {pricesError}

                  </p>

                  <p className="mt-2 text-xs leading-5">

                    Current prices could not be verified.
                    Please refresh prices and try again.

                  </p>

                </div>

              </div>

            )}

            {/* MISSING PRODUCT PRICE CONFIGURATION */}

            {!pricesLoading &&
              !pricesError &&
              pricesLoaded &&
              unitPrice === null && (

                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"
                >

                  <AlertCircle
                    size={18}
                    className="shrink-0"
                  />

                  <p className="leading-5">

                    A wholesale selling price is not
                    currently configured for this
                    product or flavour.

                  </p>

                </div>

              )}

            {/* EXISTING PRODUCT DESCRIPTION */}

            <p className="mt-6 leading-8 text-gray-600">

              {product.description ||
                "Enjoy the delicious taste of our ice cream."}

            </p>

            {/* =====================================
                EXISTING ADD TO CART BUTTON

                Kept disabled as in the original file.

                Shopping functionality remains
                in Shop.jsx.

                No new cart functionality added.
                ===================================== */}

            <button
              type="button"
              disabled
              className="mt-8 inline-flex w-fit cursor-not-allowed items-center gap-3 rounded-full bg-[#3654FF] px-8 py-3 font-semibold text-white opacity-60"
            >

              <ShoppingCart size={20} />

              Add to Cart (Coming Soon)

            </button>

          </div>

        </div>

      </div>

    </main>
  );
}
