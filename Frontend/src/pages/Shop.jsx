
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Link } from "react-router-dom";

import {
  Search,
  ArrowRight,
  ShoppingCart,
  Plus,
  Minus,
  CheckCircle2,
  Package,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import { products } from "../data/products";
import { useCart } from "../context/CartContext";

// =====================================================
// API CONFIGURATION
// =====================================================

const API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const WHOLESALE_PRICE_URL =
  `${API_URL}/api/public/wholesale-prices`;

// Automatically retrieve Admin-controlled prices
// every 10 seconds.

const PRICE_REFRESH_INTERVAL = 10000;

// =====================================================
// PRICE AND FLAVOUR HELPERS
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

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

function displayFlavour(productId, flavour) {
  if (
    normalizeProductId(productId) === "yoghurt-drink"
  ) {
    return "Yoghurt";
  }

  return String(flavour ?? "").trim();
}

function formatMoney(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "Price unavailable";
  }

  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Price unavailable";
  }

  return `Rs. ${amount.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// =====================================================
// VALIDATE DATABASE PRICE
//
// Prices must be positive monetary values.
//
// Reject:
// - Missing prices.
// - Empty strings.
// - Boolean values.
// - Negative prices.
// - Invalid decimal precision.
//
// Do not use static product prices as a fallback.
// =====================================================

function validUnitPrice(value) {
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

  if (String(value).trim() === "") {
    return false;
  }

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    return false;
  }

  const cents = Math.round(amount * 100);

  return (
    Number.isSafeInteger(cents) &&
    Math.abs(amount * 100 - cents) < 0.0001
  );
}

// =====================================================
// CALCULATE MONETARY TOTAL
//
// Calculate using integer cents to prevent
// floating-point currency calculation errors.
// =====================================================

function calculateTotalPrice(
  unitPrice,
  quantity
) {
  if (
    !validUnitPrice(unitPrice) ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0
  ) {
    return null;
  }

  const unitPriceCents =
    Math.round(Number(unitPrice) * 100);

  const totalCents =
    unitPriceCents * quantity;

  if (!Number.isSafeInteger(totalCents)) {
    return null;
  }

  return totalCents / 100;
}

// =====================================================
// CREATE EXACT PRODUCT + FLAVOUR PRICE KEY
//
// Example:
//
// 1l-tub + vanilla
// 1l-tub + chocolate
// 1l-tub + fruit & nut
//
// Each combination has its own price.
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
// FIND EXACT WHOLESALE PRICE RECORD
//
// Matches both product ID and flavour.
//
// Returns the original catalogue record.
//
// Never returns the first product price without
// checking the selected flavour.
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

  // Prevent using ambiguous or missing prices.

  if (matchingPrices.length !== 1) {
    return null;
  }

  const record =
    matchingPrices[0];

  const rawPrice =
    record.unitPrice ??
    record.wholesalePrice;

  if (!validUnitPrice(rawPrice)) {
    return null;
  }

  return {
    ...record,

    unitPrice: Number(rawPrice),
  };
}

// =====================================================
// GET CURRENT WHOLESALE PRICE
//
// Prices are obtained from:
//
// public.wholesale_price_catalog.unit_price
//
// Product ID + flavour identifies the selling price.
//
// No fallback to products.js static prices.
// No fallback to wholesale_products.unit_price.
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
// Existing product definitions are used for images,
// descriptions and categories.
//
// Actual configured selling flavours are retrieved
// from the wholesale price catalogue.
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

    const key = normalizeFlavour(
      productId,
      record.flavour
    );

    if (!key) {
      continue;
    }

    const price = getWholesalePrice(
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
// Each flavour option contains:
//
// - Unique normalized flavour key.
// - Display flavour name.
// - Original database flavour.
// - Actual current wholesale unit price.
//
// Example:
//
// Vanilla       - Rs. 80.00
// Chocolate     - Rs. 90.00
// Fruit & Nut   - Current catalogue price
//
// All amounts are loaded from PostgreSQL.
// =====================================================

function getFlavourPriceOptions(
  wholesalePrices,
  product
) {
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

  // Preserve the original product flavour order.

  const orderedFlavours = [
    ...originalFlavours,
    ...databaseFlavours,
  ];

  for (const flavour of orderedFlavours) {

    const key = normalizeFlavour(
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
// VALIDATE WHOLESALE PRICE API RESPONSE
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

    // Inactive products must not be available
    // for wholesale ordering.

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

    const rawPrice =
      record.unitPrice ??
      record.wholesalePrice;

    if (
      !productId ||
      !flavour ||
      !validUnitPrice(rawPrice)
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
        "Duplicate wholesale price found for " +
        productId +
        " / " +
        flavour
      );
    }

    seen.add(key);

    validated.push({
      ...record,

      unitPrice:
        Number(rawPrice),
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
// PRODUCT CARD
// =====================================================

function ShopProductCard({
  product,
  wholesalePrices,
  pricesLoading,
  pricesRefreshing,
  pricesError,
  pricesLoaded,
}) {

  const { addToCart } = useCart();

  const [quantity, setQuantity] =
    useState(1);

  // =================================================
  // UPDATED: SELECTED FLAVOUR STATE
  //
  // Store the normalized flavour key.
  //
  // The selected price is always derived from
  // the matching live database price record.
  // =================================================

  const [
    selectedFlavour,
    setSelectedFlavour,
  ] = useState(() => {

    if (
      normalizeProductId(product.id) ===
      "yoghurt-drink"
    ) {
      return "yoghurt";
    }

    return normalizeFlavour(
      product.id,
      product.flavours?.[0] || ""
    );
  });

  const [added, setAdded] =
    useState(false);

  const productName =
    product.name || "Ice Cream";

  // =================================================
  // UPDATED: AVAILABLE FLAVOUR PRICE OPTIONS
  //
  // Every flavour has its individual wholesale price.
  //
  // No hardcoded selling prices.
  // =================================================

  const availableFlavourOptions =
    useMemo(() => {

      if (
        pricesLoaded &&
        !pricesError
      ) {

        return getFlavourPriceOptions(
          wholesalePrices,
          product
        );
      }

      // Existing product flavours can be displayed
      // while loading, but they cannot be purchased
      // until their prices are verified.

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

          unitPrice: null,
        });
      }

      return options;

    }, [
      wholesalePrices,
      pricesLoaded,
      pricesError,
      product,
    ]);

  // =================================================
  // UPDATED: SELECT EXACT FLAVOUR OPTION
  //
  // Example:
  //
  // selectedFlavour = "vanilla"
  // => Vanilla catalogue price.
  //
  // selectedFlavour = "chocolate"
  // => Chocolate catalogue price.
  //
  // No independent price state is used.
  // This prevents stale flavour prices.
  // =================================================

  const currentFlavourOption =
    useMemo(() => {

      return (

        availableFlavourOptions.find(
          (option) =>

            option.key ===
            normalizeFlavour(
              product.id,
              selectedFlavour
            )
        ) ??

        availableFlavourOptions[0] ??

        null
      );

    }, [
      availableFlavourOptions,
      selectedFlavour,
      product.id,
    ]);

  const currentFlavour =
    currentFlavourOption?.label || "";

  const currentFlavourKey =
    currentFlavourOption?.key || "";

  // Original catalogue flavour.
  //
  // This is sent to the shopping cart and
  // subsequently used for backend ordering.

  const databaseFlavour =
    currentFlavourOption?.flavour || "";

  // =================================================
  // KEEP THE SELECTED FLAVOUR VALID
  //
  // Do not reset the customer's selection every
  // time the price catalogue refreshes.
  //
  // Only select another flavour if the previous
  // flavour is no longer configured.
  // =================================================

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

      setAdded(false);
    }

  }, [
    currentFlavourKey,
    selectedFlavour,
    pricesLoaded,
    pricesLoading,
    pricesError,
  ]);

  // =================================================
  // UPDATED: SELECTED UNIT PRICE
  //
  // Uses the exact selected flavour option.
  //
  // Automatically recalculates when:
  //
  // 1. Customer changes the flavour.
  // 2. Admin changes the selling price.
  // 3. The catalogue refreshes.
  //
  // The same selected unit price is used for
  // the card, total and shopping cart.
  // =================================================

  const unitPrice = useMemo(() => {

    if (
      !pricesLoaded ||
      pricesError ||
      !currentFlavourOption ||
      !databaseFlavour
    ) {
      return null;
    }

    const exactPrice =
      getWholesalePrice(
        wholesalePrices,
        product.id,
        databaseFlavour
      );

    return exactPrice;

  }, [
    wholesalePrices,
    product.id,
    databaseFlavour,
    currentFlavourOption,
    pricesLoaded,
    pricesError,
  ]);

  // Reset the Added to Cart notification if
  // the selling price or flavour changes.

  useEffect(() => {

    setAdded(false);

  }, [
    unitPrice,
    currentFlavourKey,
  ]);

  // =================================================
  // UPDATED: AUTOMATIC TOTAL
  //
  // Total = selected flavour price × quantity.
  // =================================================

  const totalPrice =
    calculateTotalPrice(
      unitPrice,
      quantity
    );

  const canAddToCart =
    pricesLoaded &&
    !pricesLoading &&
    !pricesRefreshing &&
    !pricesError &&
    Boolean(currentFlavourKey) &&
    Boolean(databaseFlavour) &&
    unitPrice !== null &&
    totalPrice !== null &&
    Number.isSafeInteger(quantity) &&
    quantity > 0;

  // =================================================
  // EXISTING QUANTITY CONTROLS
  // =================================================

  const increaseQuantity = () => {

    setQuantity((previous) =>
      Math.min(
        Number.MAX_SAFE_INTEGER,
        previous + 1
      )
    );

    setAdded(false);
  };

  const decreaseQuantity = () => {

    setQuantity((previous) =>
      Math.max(
        1,
        previous - 1
      )
    );

    setAdded(false);
  };

  // =================================================
  // UPDATED: CHANGE SELECTED FLAVOUR
  //
  // Select using the exact normalized flavour key.
  //
  // The corresponding price and total are
  // recalculated automatically by React.
  //
  // Existing selected quantity is preserved.
  // =================================================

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

    setAdded(false);
  }

  // =================================================
  // UPDATED: ADD TO CART
  //
  // Existing CartContext API preserved:
  //
  // addToCart(product, quantity)
  //
  // Save the exact selected database flavour
  // and the corresponding wholesale price.
  //
  // The selected flavour price overrides
  // any original static product price.
  // =================================================

  const handleAddToCart = () => {

    if (!canAddToCart) {
      return;
    }

    // Verify the exact flavour price again using
    // the latest loaded catalogue.

    const selectedPriceRecord =
      getWholesalePriceRecord(
        wholesalePrices,
        product.id,
        databaseFlavour
      );

    if (!selectedPriceRecord) {
      return;
    }

    const latestUnitPrice =
      selectedPriceRecord.unitPrice;

    const latestTotal =
      calculateTotalPrice(
        latestUnitPrice,
        quantity
      );

    if (latestTotal === null) {
      return;
    }

    const originalDatabaseFlavour =
      String(
        selectedPriceRecord.flavour
      ).trim();

    const cartProduct = {
      ...product,

      // Existing unique product/flavour cart ID.

      id:
        `${product.id}-${normalizeFlavour(
          product.id,
          originalDatabaseFlavour
        )}`,

      // Original database product ID.

      productId:
        product.id,

      name:
        `${product.name} (${product.size})` +
        ` - ${currentFlavour}`,

      // Preserve the actual catalogue flavour.

      selectedFlavour:
        originalDatabaseFlavour,

      flavour:
        originalDatabaseFlavour,

      // Latest Admin-controlled selling price.

      price:
        latestUnitPrice,

      unitPrice:
        latestUnitPrice,
    };

    addToCart(
      cartProduct,
      quantity
    );

    setAdded(true);

    setQuantity(1);
  };

  // =================================================
  // PRODUCT CARD UI
  // =================================================

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">

      {/* PRODUCT IMAGE */}

      <Link
        to={`/product/${product.id}`}
        className="block"
      >
        <div className="h-56 overflow-hidden bg-[#EAF0FF]">

          {product.image ? (

            <img
              src={product.image}
              alt={productName}
              className="h-full w-full object-cover transition duration-300 hover:scale-105"
              loading="lazy"
            />

          ) : (

            <div className="flex h-full items-center justify-center text-6xl">
              🍦
            </div>

          )}

        </div>
      </Link>

      {/* PRODUCT DETAILS */}

      <div className="flex flex-1 flex-col p-6">

        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#3654FF]">
          {product.category || product.size}
        </p>

        <h2 className="font-serif text-xl font-bold text-[#17265B]">
          {productName}
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          {product.size}
        </p>

        <p className="mt-3 min-h-10 text-sm text-gray-500">

          {product.description ||
            "Delicious ice cream from Sathutu Sina Dairies."}

        </p>

        {/* =====================================
            UPDATED: CURRENT WHOLESALE UNIT PRICE

            Always displays the price belonging
            to the currently selected flavour.
            ===================================== */}

        <div className="mt-4 flex items-center justify-between gap-2">

          <p
            className="text-xl font-bold text-[#3654FF]"
            aria-live="polite"
          >

            {pricesLoading

              ? "Loading..."

              : unitPrice === null

                ? "Price unavailable"

                : formatMoney(unitPrice)}

          </p>

          <span className="text-xs text-gray-400">

            Per {product.unit || "unit"}

          </span>

        </div>

        {/* =====================================
            NEW: SELECTED FLAVOUR PRICE LABEL
            ===================================== */}

        {currentFlavour &&
          unitPrice !== null &&
          !pricesError && (

            <p className="mt-1 text-xs text-gray-500">

              Wholesale price for{" "}

              <span className="font-semibold text-[#17265B]">

                {currentFlavour}

              </span>

            </p>

          )}

        {/* =====================================
            UPDATED: FLAVOUR SELECTION

            Shows every individual flavour price.

            Example:

            Vanilla — Rs. 80.00
            Chocolate — Rs. 90.00

            Actual amounts come from the API.
            ===================================== */}

        {availableFlavourOptions.length > 0 && (

          <div className="mt-5">

            <label
              htmlFor={`flavour-${product.id}`}
              className="mb-2 block text-sm font-semibold text-[#17265B]"
            >
              Select Flavour
            </label>

            <select
              id={`flavour-${product.id}`}
              value={currentFlavourKey}
              onChange={handleFlavourChange}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#3654FF]"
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

          </div>

        )}

        {/* MISSING PRICE CONFIGURATION */}

        {!pricesLoading &&
          !pricesError &&
          pricesLoaded &&
          availableFlavourOptions.length === 0 && (

            <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-700">

              <AlertCircle
                size={16}
                className="shrink-0"
              />

              No wholesale prices are currently
              configured for this product.

            </div>

          )}

        {/* QUANTITY SELECTION */}

        <div className="mt-5 flex items-center justify-between rounded-xl bg-[#F7F8FC] p-3">

          <span className="text-sm font-semibold text-[#17265B]">

            Quantity

          </span>

          <div className="flex items-center gap-3">

            <button
              type="button"
              onClick={decreaseQuantity}
              disabled={quantity <= 1}
              aria-label={`Decrease ${productName} quantity`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40"
            >

              <Minus size={16} />

            </button>

            <span className="w-8 text-center font-bold">

              {quantity}

            </span>

            <button
              type="button"
              onClick={increaseQuantity}
              aria-label={`Increase ${productName} quantity`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-100"
            >

              <Plus size={16} />

            </button>

          </div>

        </div>

        {/* =====================================
            UPDATED: AUTOMATIC TOTAL

            Selected flavour price × quantity.

            Recalculates immediately whenever
            the selected flavour changes.
            ===================================== */}

        <div className="mt-4 flex items-center justify-between text-sm">

          <span className="text-gray-500">

            Total Price

          </span>

          <strong
            className="text-lg text-[#17265B]"
            aria-live="polite"
          >

            {pricesLoading

              ? "Loading..."

              : totalPrice === null

                ? "Unavailable"

                : formatMoney(totalPrice)}

          </strong>

        </div>

        {/* ADD TO CART */}

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!canAddToCart}
          className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
            added
              ? "bg-emerald-500 hover:bg-emerald-600"
              : "bg-[#3654FF] hover:bg-blue-700"
          }`}
        >

          {added ? (

            <>

              <CheckCircle2 size={19} />

              Added to Cart

            </>

          ) : (

            <>

              <ShoppingCart size={19} />

              {pricesLoading

                ? "Loading Price..."

                : pricesRefreshing

                  ? "Verifying Price..."

                  : "Add to Cart"}

            </>

          )}

        </button>

        {/* PRODUCT DETAILS LINK */}

        <Link
          to={`/product/${product.id}`}
          className="mt-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#3654FF] hover:underline"
        >

          View Product Details

          <ArrowRight size={16} />

        </Link>

      </div>

    </div>
  );
}

// =====================================================
// MAIN SHOP PAGE
// =====================================================

export default function Shop() {

  // =================================================
  // EXISTING SEARCH AND CATEGORY STATE
  // =================================================

  const [search, setSearch] =
    useState("");

  const [
    selectedCategory,
    setSelectedCategory,
  ] = useState("All");

  const {
    cartCount,
    cartTotal,
  } = useCart();

  const productList =
    Array.isArray(products)
      ? products
      : [];

  // =================================================
  // WHOLESALE PRICE STATES
  // =================================================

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

  const [
    lastUpdated,
    setLastUpdated,
  ] = useState(null);

  // =================================================
  // REQUEST REFERENCES
  //
  // Prevent overlapping API requests.
  //
  // Cancel pending requests when navigating away
  // from the Shop page.
  // =================================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  // =================================================
  // LOAD CURRENT WHOLESALE PRICES
  //
  // GET /api/public/wholesale-prices
  //
  // Public endpoint:
  // No JWT or customer login required.
  //
  // Backend retrieves flavour-specific prices
  // from public.wholesale_price_catalog.
  //
  // Never modify prices from this page.
  // Only Admin can update selling prices.
  // =================================================

  const loadWholesalePrices =
    useCallback(
      async ({ initial = false } = {}) => {

        if (!mountedRef.current) {
          return;
        }

        // Prevent overlapping refresh requests.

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

            // Replace old catalogue prices with
            // the latest committed database values.
            //
            // Each product and flavour price is
            // retained as a separate record.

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

            // Do not continue selling with
            // unverified or outdated prices.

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

  // =================================================
  // INITIAL PRICE LOADING
  //
  // AUTOMATIC PRICE REFRESH
  //
  // 1. Load when Shop opens.
  // 2. Refresh every 10 seconds.
  // 3. Refresh when browser gains focus.
  // 4. Refresh when returning to the tab.
  //
  // Existing product selections remain unchanged
  // during regular background refreshes.
  // =================================================

  useEffect(() => {

    mountedRef.current = true;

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

    const handleFocus = () => {

      refreshIfVisible();
    };

    const handleVisibilityChange = () => {

      refreshIfVisible();
    };

    window.addEventListener(
      "focus",
      handleFocus
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {

      mountedRef.current = false;

      window.clearInterval(interval);

      window.removeEventListener(
        "focus",
        handleFocus
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      if (requestRef.current) {

        requestRef.current.abort();

        requestRef.current = null;
      }
    };

  }, [loadWholesalePrices]);

  // =================================================
  // EXISTING MANUAL REFRESH PRICES BUTTON
  // =================================================

  const refreshWholesalePrices = () => {

    loadWholesalePrices();
  };

  // =================================================
  // LAST PRICE UPDATE TIME
  //
  // Sri Lanka timezone.
  // =================================================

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

  // =================================================
  // EXISTING CATEGORY FILTERS
  // =================================================

  const categories = useMemo(() => {

    const values = (
      Array.isArray(products)
        ? products
        : []
    ).map(
      (product) =>
        product.category ||
        product.name
    );

    return [
      "All",

      ...new Set(
        values.filter(Boolean)
      ),
    ];

  }, []);

  // =================================================
  // EXISTING SEARCH AND FILTER LOGIC
  //
  // Search additionally supports actual database
  // flavours returned by the wholesale catalogue.
  // =================================================

  const filteredProducts =
    productList.filter(
      (product) => {

        const query =
          search.trim().toLowerCase();

        const databaseFlavours =
          getDatabaseFlavours(
            wholesalePrices,
            product.id
          );

        const originalFlavours =
          Array.isArray(product.flavours)

            ? product.flavours

            : [];

        const searchableText = [
          product.name,

          product.size,

          product.category,

          ...originalFlavours,

          ...databaseFlavours,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        const matchesSearch =
          searchableText.includes(query);

        const productCategory =
          product.category ||
          product.name;

        const matchesCategory =
          selectedCategory === "All" ||
          productCategory ===
            selectedCategory;

        return (
          matchesSearch &&
          matchesCategory
        );
      }
    );

  // =================================================
  // SHOP PAGE UI
  // =================================================

  return (
    <main className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* HEADER */}

      <section className="bg-[#EAF0FF] px-6 py-16 text-center">

        <p className="text-sm font-semibold uppercase tracking-widest text-[#3654FF]">

          Sathutu Sina Dairies

        </p>

        <h1 className="mt-4 font-serif text-4xl font-bold sm:text-5xl">

          Explore Our Flavours

        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-gray-600">

          Discover our delicious ice cream collection,
          choose your favourite flavours, and select
          the quantities you want.

        </p>

      </section>

      {/* MAIN PRODUCTS SECTION */}

      <section className="mx-auto max-w-7xl px-6 py-12">

        {/* EXISTING CART SUMMARY */}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">

          <div className="flex items-center gap-4">

            <div className="rounded-xl bg-[#EAF0FF] p-3 text-[#3654FF]">

              <ShoppingCart size={24} />

            </div>

            <div>

              <p className="font-bold text-[#17265B]">

                Your Shopping Cart

              </p>

              <p className="text-sm text-gray-500">

                {cartCount} selected units

              </p>

            </div>

          </div>

          <div className="flex flex-wrap items-center gap-4">

            <div className="text-right">

              <p className="text-lg font-bold text-[#3654FF]">

                {formatMoney(
                  Number(cartTotal || 0)
                )}

              </p>

              {cartCount > 0 && (

                <p className="mt-1 text-xs text-gray-500">

                  Saved cart total

                </p>

              )}

            </div>

            <Link
              to="/cart"
              className="inline-flex items-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
            >

              View Cart

              <ArrowRight size={18} />

            </Link>

          </div>

        </div>

        {/* WHOLESALE PRICE STATUS */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

          <div className="text-sm text-gray-500">

            {pricesLoading ? (

              <span>

                Loading current wholesale prices...

              </span>

            ) : pricesError ? (

              <span className="text-red-600">

                Prices could not be verified.

              </span>

            ) : (

              <div>

                <span className="inline-flex items-center gap-2 text-emerald-700">

                  <CheckCircle2 size={16} />

                  Wholesale prices loaded from
                  the approved company catalog.

                </span>

                {lastUpdatedText && (

                  <p className="mt-1 text-xs text-gray-500">

                    Last updated: {lastUpdatedText}

                    {" · Auto-refresh every 10 seconds"}

                  </p>

                )}

                {pricesRefreshing && (

                  <p className="mt-1 text-xs text-[#3654FF]">

                    Checking for updated prices...

                  </p>

                )}

              </div>

            )}

          </div>

          <button
            type="button"
            onClick={refreshWholesalePrices}
            disabled={
              pricesLoading ||
              pricesRefreshing
            }
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-[#3654FF] transition hover:bg-blue-50 disabled:opacity-50"
          >

            <RefreshCw
              size={16}
              className={
                pricesLoading ||
                pricesRefreshing

                  ? "animate-spin"

                  : ""
              }
            />

            {pricesRefreshing

              ? "Refreshing Prices..."

              : "Refresh Prices"}

          </button>

        </div>

        {/* PRICE ERROR */}

        {pricesError && (

          <div
            role="alert"
            className="mb-8 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
          >

            <AlertCircle
              size={20}
              className="mt-0.5 shrink-0"
            />

            <div>

              <p className="font-semibold">

                Wholesale prices unavailable

              </p>

              <p className="mt-1 text-sm">

                {pricesError}

              </p>

              <p className="mt-1 text-sm">

                Adding products to the cart is
                disabled until current prices
                can be verified.

              </p>

              <p className="mt-1 text-xs">

                Prices will be checked automatically.
                You can also select Refresh Prices.

              </p>

            </div>

          </div>

        )}

        {/* EXISTING SEARCH BAR */}

        <div className="mb-8 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4">

          <Search
            size={20}
            className="text-gray-400"
          />

          <input
            type="text"
            placeholder="Search products, sizes or flavours..."
            value={search}
            onChange={(event) =>
              setSearch(
                event.target.value
              )
            }
            className="w-full bg-transparent text-[#17265B] outline-none"
          />

        </div>

        {/* EXISTING CATEGORY FILTERS */}

        <div className="mb-10 flex flex-wrap gap-3">

          {categories.map((category) => (

            <button
              key={category}
              type="button"
              onClick={() =>
                setSelectedCategory(category)
              }
              className={`rounded-full px-6 py-2 text-sm font-medium transition ${
                selectedCategory === category

                  ? "bg-[#3654FF] text-white"

                  : "bg-white text-[#17265B] hover:bg-[#EAF0FF]"
              }`}
            >

              {category}

            </button>

          ))}

        </div>

        {/* EXISTING PRODUCTS GRID */}

        {filteredProducts.length > 0 ? (

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">

            {filteredProducts.map((product) => (

              <ShopProductCard
                key={product.id}
                product={product}
                wholesalePrices={wholesalePrices}
                pricesLoading={pricesLoading}
                pricesRefreshing={pricesRefreshing}
                pricesError={pricesError}
                pricesLoaded={pricesLoaded}
              />

            ))}

          </div>

        ) : (

          <div className="py-20 text-center">

            <Package
              size={48}
              className="mx-auto text-gray-300"
            />

            <h2 className="mt-4 text-2xl font-semibold">

              No products found

            </h2>

            <p className="mt-3 text-gray-500">

              Try another search or category.

            </p>

            <button
              type="button"
              onClick={() => {

                setSearch("");

                setSelectedCategory("All");
              }}
              className="mt-5 rounded-xl bg-[#3654FF] px-6 py-3 font-semibold text-white"
            >

              Clear Filters

            </button>

          </div>

        )}

      </section>

    </main>
  );
}
