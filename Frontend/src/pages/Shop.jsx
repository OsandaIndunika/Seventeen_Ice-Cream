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
  ShieldCheck,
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

const PRICE_REFRESH_INTERVAL = 10000;

const PRICE_REQUEST_TIMEOUT = 15000;

const WHOLESALE_MINIMUM = 5;

// =====================================================
// EXISTING PRICE AND FLAVOUR HELPERS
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
    normalizeProductId(productId) === "yoghurt-drink" &&
    normalizeFlavour(productId, flavour) === "yoghurt"
  ) {
    return "Yoghurt";
  }

  return String(flavour ?? "").trim();
}

// =====================================================
// EXISTING CURRENCY FORMATTER
// =====================================================

function formatMoney(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    String(value).trim() === ""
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
// EXISTING DATABASE PRICE VALIDATION
//
// Only positive monetary values are accepted.
//
// No fallback to static prices from products.js.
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

  const cents =
    Math.round(amount * 100);

  return (
    Number.isSafeInteger(cents) &&
    cents > 0 &&
    Math.abs(amount * 100 - cents) < 0.0001
  );
}

// =====================================================
// EXISTING MONETARY TOTAL CALCULATIONS
//
// All monetary calculations use integer cents.
// =====================================================

function calculateTotalCents(
  unitPrice,
  quantity
) {
  if (
    !validUnitPrice(unitPrice) ||
    !Number.isSafeInteger(quantity) ||
    quantity < 0
  ) {
    return null;
  }

  const unitPriceCents =
    Math.round(Number(unitPrice) * 100);

  const totalCents =
    unitPriceCents * quantity;

  return Number.isSafeInteger(totalCents)
    ? totalCents
    : null;
}

function calculateTotalPrice(
  unitPrice,
  quantity
) {
  const cents =
    calculateTotalCents(
      unitPrice,
      quantity
    );

  return cents === null
    ? null
    : cents / 100;
}

// =====================================================
// EXISTING EXACT PRODUCT + FLAVOUR PRICE KEY
//
// Used to identify unique wholesale price records.
//
// No separate Order Summary state is maintained.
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
// EXISTING EXACT WHOLESALE PRICE RECORD LOOKUP
//
// Matches the product ID and selected flavour.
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

  // Missing or duplicate prices must not be used.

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

    unitPrice:
      Number(rawPrice),
  };
}

// =====================================================
// EXISTING CURRENT WHOLESALE PRICE LOOKUP
//
// No static product price fallback.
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
// EXISTING DATABASE FLAVOUR LOOKUP
// =====================================================

function getDatabaseFlavours(
  wholesalePrices,
  productId
) {

  const flavours = new Map();

  for (const record of wholesalePrices) {

    if (
      !record ||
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
// EXISTING INDIVIDUAL FLAVOUR PRICE OPTIONS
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
// EXISTING WHOLESALE PRICE API RESPONSE VALIDATION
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
        "The wholesale catalogue contains an invalid price record."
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
// EXISTING CART PRODUCT STRUCTURE
//
// Existing CartContext API:
//
// addToCart(product, quantity)
//
// Product/flavour identifiers remain unchanged.
//
// Selecting different flavours of the same product
// creates separate product/flavour cart entries.
//
// No order is submitted by this function.
// =====================================================

function buildCartProduct(
  product,
  priceRecord
) {

  const originalDatabaseFlavour =
    String(
      priceRecord.flavour
    ).trim();

  const flavourLabel =
    displayFlavour(
      product.id,
      originalDatabaseFlavour
    );

  return {
    ...product,

    id:
      `${product.id}-${normalizeFlavour(
        product.id,
        originalDatabaseFlavour
      )}`,

    productId:
      product.id,

    name:
      `${product.name} (${product.size})` +
      ` - ${flavourLabel}`,

    size:
      product.size,

    unit:
      product.unit || "unit",

    image:
      product.image,

    selectedFlavour:
      originalDatabaseFlavour,

    flavour:
      originalDatabaseFlavour,

    price:
      priceRecord.unitPrice,

    unitPrice:
      priceRecord.unitPrice,
  };
}

// =====================================================
// UPDATED PRODUCT CARD
//
// SINGLE ORDERING MECHANISM:
//
// Add to Cart.
//
// REMOVED:
//
// - Add to Order Summary.
// - Add Directly to Cart.
// - Pending order selection quantities.
// - Separate selection notifications.
//
// Products are added directly to the existing
// CartContext after fresh database price verification.
// =====================================================

function ShopProductCard({
  product,
  wholesalePrices,
  pricesLoading,
  pricesRefreshing,
  pricesError,
  pricesLoaded,
  actionInProgress,
  addingThisProduct,
  onAddToCart,
}) {

  // =================================================
  // EXISTING PRODUCT QUANTITY STATE
  // =================================================

  const [quantity, setQuantity] =
    useState(1);

  // =================================================
  // EXISTING FLAVOUR SELECTION STATE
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

  // =================================================
  // EXISTING PRODUCT NOTIFICATIONS
  // =================================================

  const [added, setAdded] =
    useState(false);

  const [
    localError,
    setLocalError,
  ] = useState("");

  const productName =
    product.name || "Ice Cream";

  // =================================================
  // EXISTING AVAILABLE FLAVOUR PRICE OPTIONS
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

      // Display original flavour names while loading.
      //
      // Static prices are never used for ordering.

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
  // EXISTING EXACT FLAVOUR OPTION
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

  const databaseFlavour =
    currentFlavourOption?.flavour || "";

  // =================================================
  // EXISTING SELECTED FLAVOUR VALIDATION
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
  // EXISTING SELECTED UNIT PRICE
  // =================================================

  const unitPrice =
    useMemo(() => {

      if (
        !pricesLoaded ||
        pricesError ||
        !currentFlavourOption ||
        !databaseFlavour
      ) {
        return null;
      }

      return getWholesalePrice(
        wholesalePrices,
        product.id,
        databaseFlavour
      );

    }, [
      wholesalePrices,
      product.id,
      databaseFlavour,
      currentFlavourOption,
      pricesLoaded,
      pricesError,
    ]);

  // =================================================
  // RESET SUCCESS NOTIFICATION WHEN PRICE OR
  // FLAVOUR CHANGES
  //
  // Preserve any price-change error until the
  // customer changes the selection or retries.
  // =================================================

  useEffect(() => {

    setAdded(false);

  }, [
    unitPrice,
    currentFlavourKey,
  ]);

  // =================================================
  // UPDATED QUANTITY VALIDATION
  //
  // Accept positive whole numbers only.
  //
  // An empty input is temporarily allowed while
  // the customer enters a new quantity.
  // =================================================

  const numericQuantity =
    quantity === ""
      ? null
      : Number(quantity);

  const validQuantity =
    Number.isSafeInteger(numericQuantity) &&
    numericQuantity > 0;

  // =================================================
  // EXISTING AUTOMATIC PRODUCT TOTAL
  // =================================================

  const totalPrice =
    validQuantity
      ? calculateTotalPrice(
          unitPrice,
          numericQuantity
        )
      : null;

  // =================================================
  // UPDATED SINGLE ADD TO CART PERMISSION
  //
  // No separate selection checks.
  //
  // Five-unit minimum information is displayed
  // while existing final cart/checkout validation
  // remains responsible for minimum quantities.
  // =================================================

  const canAddProduct =
    pricesLoaded &&
    !pricesLoading &&
    !pricesRefreshing &&
    !pricesError &&
    !actionInProgress &&
    Boolean(currentFlavourKey) &&
    Boolean(databaseFlavour) &&
    unitPrice !== null &&
    totalPrice !== null &&
    validQuantity;

  // =================================================
  // EXISTING QUANTITY CONTROLS
  // =================================================

  const increaseQuantity = () => {

    if (actionInProgress) {
      return;
    }

    setQuantity((previous) => {

      const current =
        Number(previous) || 0;

      return Math.min(
        Number.MAX_SAFE_INTEGER,
        current + 1
      );

    });

    setAdded(false);

    setLocalError("");
  };

  const decreaseQuantity = () => {

    if (actionInProgress) {
      return;
    }

    setQuantity((previous) => {

      const current =
        Number(previous) || 1;

      return Math.max(
        1,
        current - 1
      );

    });

    setAdded(false);

    setLocalError("");
  };

  // =================================================
  // EXISTING DIRECT QUANTITY INPUT
  //
  // Wholesale customers can enter large quantities
  // without repeatedly pressing the plus button.
  // =================================================

  function changeQuantity(value) {

    if (actionInProgress) {
      return;
    }

    if (value === "") {

      setQuantity("");

      setAdded(false);

      setLocalError("");

      return;
    }

    const parsed =
      Number(value);

    if (
      !Number.isSafeInteger(parsed) ||
      parsed < 1
    ) {
      return;
    }

    setQuantity(parsed);

    setAdded(false);

    setLocalError("");
  }

  // =================================================
  // NEW: HANDLE EMPTY QUANTITY INPUT
  // =================================================

  function handleQuantityBlur() {

    if (!validQuantity) {

      setQuantity(1);
    }
  }

  // =================================================
  // EXISTING SELECTED FLAVOUR CHANGE
  // =================================================

  function handleFlavourChange(event) {

    if (actionInProgress) {
      return;
    }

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

    setLocalError("");
  }

  // =================================================
  // UPDATED: SINGLE ADD TO CART ACTION
  //
  // Products are added directly to CartContext.
  //
  // No separate Order Summary selection exists.
  //
  // Current database price is verified by the
  // parent Shop component before adding the item.
  // =================================================

  async function handleAddToCart() {

    if (!canAddProduct) {
      return;
    }

    setLocalError("");

    setAdded(false);

    try {

      const success =
        await onAddToCart(
          product,
          databaseFlavour,
          numericQuantity,
          unitPrice
        );

      if (success) {

        setAdded(true);

        // Reset the input for the next product addition.

        setQuantity(1);
      }

    } catch (error) {

      setLocalError(
        error?.message ||
          "Unable to add this product to your shopping cart."
      );
    }
  }

  // =================================================
  // PRODUCT CARD UI
  // =================================================

  return (

    <div
      className={`group flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border bg-white shadow-sm transition duration-300 hover:shadow-lg motion-safe:hover:-translate-y-1 ${
        added

          ? "border-[#A8B8FF]"

          : "border-[#E5EAF5]"
      }`}
    >

      {/* ===================================== */}
      {/* EXISTING PRODUCT IMAGE */}
      {/* ===================================== */}

      <Link
        to={`/product/${product.id}`}
        className="relative block"
      >

        <div className="h-56 overflow-hidden bg-[#EAF0FF]">

          {product.image ? (

            <img
              src={product.image}
              alt={productName}
              className="h-full w-full object-cover transition duration-300 motion-safe:group-hover:scale-105"
              loading="lazy"
            />

          ) : (

            <div className="flex h-full items-center justify-center text-6xl">

              🍦

            </div>

          )}

        </div>

        {/* EXISTING PRODUCT SIZE */}

        {product.size && (

          <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-[#3654FF] shadow-sm">

            {product.size}

          </span>

        )}

        {/* UPDATED CART SUCCESS BADGE */}

        {added && (

          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#3654FF] px-3 py-2 text-xs font-semibold text-white shadow-sm">

            <CheckCircle2 size={14} />

            Added to Cart

          </span>

        )}

      </Link>

      {/* EXISTING BRAND COLOUR STRIP */}

      <div
        aria-hidden="true"
        className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
      />

      {/* ===================================== */}
      {/* EXISTING PRODUCT DETAILS */}
      {/* ===================================== */}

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

        {/* =================================== */}
        {/* EXISTING SELECTED FLAVOUR PRICE */}
        {/* =================================== */}

        <div className="mt-4 flex items-center justify-between gap-2">

          <p
            className="break-words text-xl font-bold text-[#3654FF]"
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

        {/* =================================== */}
        {/* EXISTING FLAVOUR SELECTION */}
        {/* =================================== */}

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
              disabled={actionInProgress}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#3654FF] disabled:cursor-not-allowed disabled:opacity-50"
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

        {/* =================================== */}
        {/* EXISTING MISSING PRICE CONFIGURATION */}
        {/* =================================== */}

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

        {/* =================================== */}
        {/* EXISTING QUANTITY SELECTION */}
        {/* =================================== */}

        <div className="mt-5 flex items-center justify-between gap-2 rounded-xl bg-[#F7F8FC] p-3">

          <span className="text-xs font-semibold text-[#17265B] sm:text-sm">

            Quantity

          </span>

          <div className="flex min-w-0 items-center gap-2">

            {/* DECREASE QUANTITY */}

            <button
              type="button"
              onClick={decreaseQuantity}
              disabled={
                !validQuantity ||
                numericQuantity <= 1 ||
                actionInProgress
              }
              aria-label={`Decrease ${productName} quantity`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            >

              <Minus size={16} />

            </button>

            {/* DIRECT QUANTITY INPUT */}

            <input
              type="number"
              min="1"
              max={Number.MAX_SAFE_INTEGER}
              step="1"
              inputMode="numeric"
              value={quantity}
              disabled={actionInProgress}
              onChange={(event) =>
                changeQuantity(
                  event.target.value
                )
              }
              onBlur={handleQuantityBlur}
              aria-label={`${productName} quantity`}
              className="h-9 w-16 min-w-0 rounded-lg border border-gray-200 bg-white text-center text-sm font-bold outline-none focus:border-[#3654FF] disabled:opacity-50"
            />

            {/* INCREASE QUANTITY */}

            <button
              type="button"
              onClick={increaseQuantity}
              disabled={
                actionInProgress ||
                numericQuantity >=
                  Number.MAX_SAFE_INTEGER
              }
              aria-label={`Increase ${productName} quantity`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
            >

              <Plus size={16} />

            </button>

          </div>

        </div>

        {/* =================================== */}
        {/* WHOLESALE MINIMUM QUANTITY REMINDER */}
        {/* =================================== */}

        <p className="mt-2 text-[11px] leading-5 text-gray-500">

          Minimum wholesale order:{" "}

          {WHOLESALE_MINIMUM}

          {" "}units per product/flavour.

        </p>

        {/* =================================== */}
        {/* EXISTING AUTOMATIC PRODUCT TOTAL */}
        {/* =================================== */}

        <div className="mt-4 flex items-center justify-between gap-3 text-sm">

          <span className="text-gray-500">

            Total Price

          </span>

          <strong
            className="break-all text-lg text-[#17265B]"
            aria-live="polite"
          >

            {pricesLoading

              ? "Loading..."

              : !validQuantity

                ? "—"

                : totalPrice === null

                  ? "Unavailable"

                  : formatMoney(totalPrice)}

          </strong>

        </div>

        {/* =================================== */}
        {/* EXISTING LOCAL PRODUCT ERROR */}
        {/* =================================== */}

        {localError && (

          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >

            <AlertCircle
              size={16}
              className="shrink-0"
            />

            {localError}

          </div>

        )}

        {/* =====================================
            UPDATED: SINGLE ADD TO CART BUTTON

            This replaces:

            - Add to Order Summary.
            - Add Directly to Cart.

            Only one ordering action is available.
            ===================================== */}

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={!canAddProduct}
          className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
            added

              ? "bg-emerald-600 hover:bg-emerald-700"

              : "bg-[#3654FF] hover:bg-blue-700"
          }`}
        >

          {addingThisProduct ? (

            <>

              <RefreshCw
                size={18}
                className="animate-spin"
              />

              Verifying Price...

            </>

          ) : added ? (

            <>

              <CheckCircle2 size={18} />

              Added to Cart

            </>

          ) : pricesLoading ? (

            <>

              <RefreshCw
                size={18}
                className="animate-spin"
              />

              Loading Price...

            </>

          ) : pricesRefreshing ? (

            <>

              <RefreshCw
                size={18}
                className="animate-spin"
              />

              Checking Price...

            </>

          ) : (

            <>

              <ShoppingCart size={18} />

              Add to Cart

            </>

          )}

        </button>

        {/* =================================== */}
        {/* UPDATED PRODUCT SUCCESS MESSAGE */}
        {/* =================================== */}

        {added && (

          <p
            role="status"
            className="mt-3 text-center text-xs font-medium text-emerald-700"
          >

            Product successfully added to your cart.

          </p>

        )}

        {/* =================================== */}
        {/* EXISTING PRODUCT DETAILS LINK */}
        {/* =================================== */}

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
// UPDATED: SINGLE SHOPPING CART SUMMARY
//
// CartContext is the only source of cart quantities
// and saved cart totals.
//
// REMOVED:
//
// Current Order Selection card.
//
// All products are already saved in the actual
// shopping cart when added from the product cards.
// =====================================================

function ShoppingCartSummary({
  cartCount,
  cartTotal,
  actionInProgress,
}) {

  return (

    <div
      id="shopping-cart-summary"
      className="mb-8 flex scroll-mt-24 flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm"
    >

      {/* CART QUANTITY INFORMATION */}

      <div className="flex items-center gap-4">

        <div className="rounded-xl bg-[#EAF0FF] p-3 text-[#3654FF]">

          <ShoppingCart size={24} />

        </div>

        <div>

          <p className="font-bold text-[#17265B]">

            Your Shopping Cart

          </p>

          <p
            className="text-sm text-gray-500"
            aria-live="polite"
          >

            {cartCount}

            {" "}

            {Number(cartCount) === 1

              ? "saved unit"

              : "saved units"}

          </p>

        </div>

      </div>

      {/* EXISTING SAVED CART TOTAL */}

      <div className="flex flex-wrap items-center gap-4">

        <div className="text-right">

          <p
            className="text-lg font-bold text-[#3654FF]"
            aria-live="polite"
          >

            {formatMoney(
              cartTotal ?? (
                cartCount === 0
                  ? 0
                  : null
              )
            )}

          </p>

          {cartCount > 0 && (

            <p className="mt-1 text-xs text-gray-500">

              Saved cart total

            </p>

          )}

        </div>

        {/* VIEW EXISTING SHOPPING CART */}

        {actionInProgress ? (

          <button
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 font-semibold text-white opacity-50"
          >

            <RefreshCw
              size={17}
              className="animate-spin"
            />

            Adding Product...

          </button>

        ) : (

          <Link
            to="/cart"
            className="inline-flex items-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 font-semibold text-white transition hover:bg-blue-700"
          >

            View Cart

            <ArrowRight size={18} />

          </Link>

        )}

      </div>

    </div>

  );
}

// =====================================================
// NEW: SIMPLIFIED CART CONTINUATION SECTION
//
// Replaces the previous Order Summary and Wholesale
// Checkout sections.
//
// Responsibilities:
//
// - Display a short checkout instruction.
// - Direct customers to the existing shopping cart.
//
// No separate order totals.
// No separate product selection states.
// No Clear Selection button.
// No Add to Cart & Continue button.
// No duplicate cart transfers.
// No order submission or payment processing.
//
// Actual order review remains in Cart.jsx.
//
// Final checkout remains in Checkout.jsx.
// =====================================================

function CartContinuationSection({
  cartCount,
  actionInProgress,
}) {

  const hasCartItems =
    Number(cartCount) > 0;

  return (

    <section
      id="wholesale-checkout"
      aria-labelledby="cart-continuation-heading"
      className="mt-14 scroll-mt-24 rounded-[30px] border border-[#DCE6FF] bg-gradient-to-br from-[#EAF0FF] via-[#F5F7FF] to-white p-6 shadow-[0_12px_40px_rgba(23,38,91,0.07)] sm:p-8"
    >

      <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">

        {/* CART CONTINUATION INFORMATION */}

        <div className="flex items-start gap-4">

          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white bg-white text-[#3654FF] shadow-sm sm:h-16 sm:w-16">

            <ShoppingCart size={29} />

          </div>

          <div>

            <h3
              id="cart-continuation-heading"
              className="font-serif text-2xl text-[#17265B] sm:text-3xl"
            >

              Ready to Complete Your Order?

            </h3>

            <p className="mt-3 max-w-2xl text-sm leading-7 text-gray-600">

              Review your shopping cart, confirm
              product quantities and continue to
              checkout to complete your delivery
              and payment details.

            </p>

            {!hasCartItems && (

              <p className="mt-2 text-sm font-medium text-[#3654FF]">

                Add your favourite products to the cart
                to get started.

              </p>

            )}

          </div>

        </div>

        {/* ===================================
            SINGLE CART CONTINUATION BUTTON

            Opens /cart for final cart review.

            Does not bypass existing wholesale
            quantity or checkout validation.
            =================================== */}

        <div className="flex shrink-0 flex-wrap gap-3">

          {hasCartItems ? (

            actionInProgress ? (

              <button
                type="button"
                disabled
                className="inline-flex cursor-not-allowed items-center justify-center gap-3 rounded-full bg-[#3654FF] px-7 py-3.5 text-sm font-bold text-white opacity-50"
              >

                <RefreshCw
                  size={18}
                  className="animate-spin"
                />

                Adding Product...

              </button>

            ) : (

              <Link
                to="/cart"
                className="group inline-flex items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#3654FF] to-[#233BC8] px-7 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(54,84,255,0.23)] transition hover:from-[#233BC8] hover:to-[#17265B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
              >

                <ShoppingCart size={19} />

                Review Cart & Continue

                <ArrowRight
                  size={18}
                  className="transition-transform motion-safe:group-hover:translate-x-1"
                />

              </Link>

            )

          ) : (

            <a
              href="#product-collection"
              className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#3654FF] px-7 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#233BC8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF]"
            >

              Browse Products

              <ArrowRight
                size={18}
                className="transition-transform motion-safe:group-hover:translate-x-1"
              />

            </a>

          )}

        </div>

      </div>

      {/* EXISTING CHECKOUT INFORMATION */}

      <div className="mt-6 flex items-start gap-2 border-t border-[#DCE6FF] pt-5">

        <ShieldCheck
          size={17}
          className="mt-0.5 shrink-0 text-[#3654FF]"
        />

        <p className="text-xs leading-6 text-gray-500">

          Adding products to your shopping cart
          does not create an order or collect
          a payment. Your order will be submitted
          after you complete the existing wholesale
          checkout process.

        </p>

      </div>

    </section>

  );
}

// =====================================================
// MAIN SHOP / FLAVOURS PAGE
//
// Existing routes:
//
// /flavours
// /shop
//
// UPDATED ARCHITECTURE:
//
// CartContext is the single source of shopping
// cart information.
//
// No temporary Order Summary selection state.
//
// Products are added directly to the shopping cart.
//
// Existing live price retrieval, filters, product
// details and checkout functionality are preserved.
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

  // =================================================
  // EXISTING SHOPPING CART CONTEXT
  //
  // SINGLE SOURCE OF CART INFORMATION.
  //
  // No changes to CartContext.jsx are required
  // for the existing interface used here.
  // =================================================

  const {
    addToCart,
    cartCount,
    cartTotal,
  } = useCart();

  const productList =
    Array.isArray(products)
      ? products
      : [];

  // =================================================
  // EXISTING WHOLESALE PRICE STATES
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
  // UPDATED CART ACTION STATE
  //
  // Only one product can be added at a time.
  //
  // Prevents multiple overlapping requests and
  // accidental duplicate clicks.
  //
  // Removed separate bulk selection submission
  // and checkout transfer states.
  // =================================================

  const [
    addingProductId,
    setAddingProductId,
  ] = useState(null);

  const actionInProgress =
    addingProductId !== null;

  // =================================================
  // EXISTING REQUEST REFERENCES
  // =================================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const submissionRef =
    useRef(false);

  // =================================================
  // EXISTING LOAD CURRENT WHOLESALE PRICES
  //
  // GET /api/public/wholesale-prices
  //
  // Supports:
  //
  // - Automatic refresh.
  // - Manual refresh.
  // - Fresh price verification.
  // - Request cancellation.
  // - Request timeout.
  //
  // Existing backend behaviour preserved.
  // =================================================

  const loadWholesalePrices =
    useCallback(
      ({
        initial = false,
        forceFresh = false,
      } = {}) => {

        if (!mountedRef.current) {

          return Promise.resolve(null);
        }

        if (requestRef.current) {

          if (!forceFresh) {

            return requestRef.current.promise;
          }

          requestRef.current.controller.abort();

          requestRef.current = null;
        }

        const controller =
          new AbortController();

        const request = {
          controller,
          promise: null,
        };

        requestRef.current = request;

        if (initial) {

          setPricesLoading(true);
        }

        setPricesRefreshing(true);

        let timedOut = false;

        const timeout =
          window.setTimeout(() => {

            timedOut = true;

            controller.abort();

          }, PRICE_REQUEST_TIMEOUT);

        request.promise =
          (async () => {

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
                  `Unable to load wholesale prices (HTTP ${response.status}).`
                );
              }

              const data =
                await response.json();

              const validatedPrices =
                validatePriceResponse(data);

              if (
                !mountedRef.current ||
                requestRef.current !== request
              ) {

                return null;
              }

              if (controller.signal.aborted) {

                if (timedOut) {

                  throw new Error(
                    "Price verification timed out. Please retry."
                  );
                }

                return null;
              }

              setWholesalePrices(
                validatedPrices
              );

              setPricesLoaded(true);

              setPricesError("");

              setLastUpdated(
                new Date().toISOString()
              );

              return validatedPrices;

            } catch (error) {

              if (
                mountedRef.current &&
                requestRef.current === request
              ) {

                // Never preserve an invalid or
                // unverifiable wholesale catalogue.

                setWholesalePrices([]);

                setPricesLoaded(false);

                setLastUpdated(null);

                setPricesError(
                  timedOut

                    ? "Price verification timed out. Please retry."

                    : error?.message ||
                      "Unable to retrieve current wholesale prices."
                );
              }

              return null;

            } finally {

              window.clearTimeout(timeout);

              if (
                requestRef.current === request
              ) {

                requestRef.current = null;

                if (mountedRef.current) {

                  setPricesLoading(false);

                  setPricesRefreshing(false);
                }
              }
            }

          })();

        return request.promise;

      },

      []
    );

  // =================================================
  // EXISTING INITIAL PRICE LOADING
  //
  // AUTOMATIC PRICE REFRESH:
  //
  // 1. When Shop opens.
  // 2. Every 10 seconds.
  // 3. When the browser gains focus.
  // 4. When returning to the browser tab.
  //
  // Background refresh is skipped while a product
  // is being added to the shopping cart.
  // =================================================

  useEffect(() => {

    mountedRef.current = true;

    loadWholesalePrices({
      initial: true,
    });

    const refreshIfVisible = () => {

      if (
        !submissionRef.current &&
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

        requestRef.current.controller.abort();

        requestRef.current = null;
      }
    };

  }, [loadWholesalePrices]);

  // =================================================
  // EXISTING MANUAL REFRESH PRICES BUTTON
  // =================================================

  const refreshWholesalePrices = () => {

    if (submissionRef.current) {
      return;
    }

    loadWholesalePrices({
      forceFresh: true,
    });
  };

  // =================================================
  // EXISTING LAST PRICE UPDATE TIME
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

  const categories =
    useMemo(() => {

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
          values.filter(
            (value) =>
              Boolean(value) &&
              value !== "All"
          )
        ),

      ];

    }, []);

  // =================================================
  // EXISTING SEARCH AND FILTER LOGIC
  //
  // Supports searching by:
  //
  // - Product name.
  // - Product size.
  // - Product category.
  // - Original flavour.
  // - Current database flavour.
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
  // EXISTING PRICE AVAILABILITY VALIDATION
  // =================================================

  const pricesUnavailable =
    !pricesLoaded ||
    pricesLoading ||
    pricesRefreshing ||
    Boolean(pricesError);

  // =================================================
  // UPDATED: ADD PRODUCT DIRECTLY TO SHOPPING CART
  //
  // SINGLE ORDERING WORKFLOW:
  //
  // 1. Validate product and quantity.
  // 2. Retrieve fresh wholesale prices.
  // 3. Verify the exact product/flavour combination.
  // 4. Detect changes to the displayed price.
  // 5. Validate the product subtotal.
  // 6. Add the product to CartContext.
  // 7. Automatically update the saved cart summary.
  //
  // No intermediate Order Summary selection.
  // No duplicate cart transfer.
  // No temporary wholesale order state.
  // No order submission.
  //
  // Existing CartContext.addToCart API preserved.
  // =================================================

  async function addProductToCart(
    product,
    flavour,
    quantity,
    reviewedUnitPrice
  ) {

    // Prevent overlapping cart submissions.

    if (submissionRef.current) {

      return false;
    }

    if (pricesUnavailable) {

      throw new Error(
        "Please wait until the current wholesale prices are available."
      );
    }

    // Validate the requested product and quantity.

    if (
      !product?.id ||
      !normalizeFlavour(
        product.id,
        flavour
      ) ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !validUnitPrice(reviewedUnitPrice)
    ) {

      throw new Error(
        "Invalid product, flavour, quantity or wholesale price."
      );
    }

    // Validate the reviewed product amount.

    if (
      calculateTotalPrice(
        reviewedUnitPrice,
        quantity
      ) === null
    ) {

      throw new Error(
        "The selected product quantity or total is invalid."
      );
    }

    if (
      typeof addToCart !== "function"
    ) {

      throw new Error(
        "Shopping cart functionality is unavailable."
      );
    }

    // Lock the submission immediately.

    submissionRef.current = true;

    setAddingProductId(
      product.id
    );

    try {

      // ===========================================
      // RETRIEVE FRESH DATABASE WHOLESALE PRICES
      // ===========================================

      const latestPrices =
        await loadWholesalePrices({
          forceFresh: true,
        });

      if (!mountedRef.current) {

        return false;
      }

      if (!latestPrices) {

        throw new Error(
          "Unable to verify the latest wholesale prices. Please try again."
        );
      }

      // ===========================================
      // VERIFY EXACT PRODUCT AND FLAVOUR
      // ===========================================

      const latestRecord =
        getWholesalePriceRecord(
          latestPrices,
          product.id,
          flavour
        );

      if (!latestRecord) {

        throw new Error(
          "The selected product flavour is no longer available."
        );
      }

      // ===========================================
      // VERIFY THAT THE PRICE HAS NOT CHANGED
      //
      // If an Admin updated the price after the
      // customer reviewed it, do not add the product.
      //
      // Display the updated price and require the
      // customer to review it before trying again.
      // ===========================================

      const reviewedCents =
        Math.round(
          Number(reviewedUnitPrice) * 100
        );

      const latestCents =
        Math.round(
          Number(latestRecord.unitPrice) * 100
        );

      if (
        reviewedCents !== latestCents
      ) {

        throw new Error(
          "Wholesale prices have been updated. Review the new price and try again."
        );
      }

      // ===========================================
      // VALIDATE THE CURRENT PRODUCT SUBTOTAL
      // ===========================================

      const latestTotal =
        calculateTotalPrice(
          latestRecord.unitPrice,
          quantity
        );

      if (latestTotal === null) {

        throw new Error(
          "The selected product total is invalid."
        );
      }

      // ===========================================
      // PREPARE EXISTING CART PRODUCT STRUCTURE
      // ===========================================

      const cartProduct =
        buildCartProduct(
          product,
          latestRecord
        );

      // ===========================================
      // ADD PRODUCT TO EXISTING CARTCONTEXT
      //
      // Existing product/flavour identifiers retained.
      //
      // CartContext remains responsible for merging
      // quantities for matching cart entries.
      // ===========================================

      const result =
        await Promise.resolve(
          addToCart(
            cartProduct,
            quantity
          )
        );

      // Support existing synchronous CartContext
      // implementations while also handling an
      // explicit failure result if provided.

      if (
        result === false ||
        result?.success === false
      ) {

        throw new Error(
          result?.message ||
            "Unable to add this product to your shopping cart."
        );
      }

      // Customer remains on the Flavours page.
      //
      // Additional products can now be added
      // without navigating away.

      return true;

    } finally {

      submissionRef.current = false;

      if (mountedRef.current) {

        setAddingProductId(null);
      }
    }
  }

  // =================================================
  // SHOP PAGE UI
  // =================================================

  return (

    <main className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* ===================================== */}
      {/* EXISTING PAGE HEADER */}
      {/* ===================================== */}

      <section className="relative overflow-hidden bg-[#EAF0FF] px-6 py-16 text-center">

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-[#DCE6FF]/70 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-16 h-80 w-80 rounded-full bg-[#DCE6FF]/70 blur-3xl"
        />

        <div className="relative mx-auto max-w-4xl">

          <p className="text-sm font-semibold uppercase tracking-widest text-[#3654FF]">

            Sathutu Sina Dairies

          </p>

          <h1 className="mt-4 font-serif text-4xl font-bold sm:text-5xl">

            Explore Our Flavours

          </h1>

          {/* UPDATED PAGE DESCRIPTION */}

          <p className="mx-auto mt-5 max-w-2xl leading-7 text-gray-600">

            Discover our delicious ice cream collection,
            choose your favourite flavours and select
            the quantities you want.

            Add products directly to your shopping
            cart and continue to checkout when
            you are ready.

          </p>

        </div>

      </section>

      {/* ===================================== */}
      {/* MAIN PRODUCTS SECTION */}
      {/* ===================================== */}

      <section className="mx-auto max-w-7xl px-6 py-12">

        {/* =====================================
            UPDATED SINGLE SHOPPING CART SUMMARY

            Only Your Shopping Cart is displayed.

            Removed:

            Current Order Selection card.
            ===================================== */}

        <ShoppingCartSummary
          cartCount={cartCount}
          cartTotal={cartTotal}
          actionInProgress={actionInProgress}
        />

        {/* ===================================== */}
        {/* EXISTING WHOLESALE PRICE STATUS */}
        {/* ===================================== */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

          <div className="text-sm text-gray-500">

            {pricesLoading ? (

              <span className="inline-flex items-center gap-2">

                <RefreshCw
                  size={16}
                  className="animate-spin text-[#3654FF]"
                />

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

          {/* EXISTING MANUAL PRICE REFRESH BUTTON */}

          <button
            type="button"
            onClick={refreshWholesalePrices}
            disabled={
              pricesLoading ||
              pricesRefreshing ||
              actionInProgress
            }
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-[#3654FF] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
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

        {/* ===================================== */}
        {/* EXISTING WHOLESALE PRICE ERROR */}
        {/* ===================================== */}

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

                Products already saved in your
                shopping cart have not been removed.

                Prices will be checked automatically.
                You can also select Refresh Prices.

              </p>

            </div>

          </div>

        )}

        {/* =====================================
            EXISTING WHOLESALE MINIMUM INFORMATION

            Previously displayed in the separate
            Order Summary.

            Now displayed before product selection.

            Customers can adjust their quantities
            in the existing shopping cart.
            ===================================== */}

        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#DCE6FF] bg-[#EDF1FF] p-4">

          <Package
            size={21}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />

          <div>

            <p className="text-sm font-bold text-[#17265B]">

              Wholesale Minimum Quantity

            </p>

            <p className="mt-1 text-xs leading-6 text-gray-600">

              Wholesale orders require at least{" "}

              <strong>

                {WHOLESALE_MINIMUM} units

              </strong>

              {" "}of each product/flavour combination.

              You can adjust your quantities in
              your shopping cart before checkout.

            </p>

          </div>

        </div>

        {/* ===================================== */}
        {/* EXISTING SEARCH BAR */}
        {/* ===================================== */}

        <div
          id="product-collection"
          className="mb-8 flex scroll-mt-24 items-center gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4"
        >

          <Search
            size={20}
            className="text-gray-400"
          />

          <input
            type="text"
            placeholder="Search products, sizes or flavours..."
            value={search}
            disabled={actionInProgress}
            onChange={(event) =>
              setSearch(
                event.target.value
              )
            }
            aria-label="Search products, sizes or flavours"
            className="w-full bg-transparent text-[#17265B] outline-none disabled:opacity-50"
          />

        </div>

        {/* ===================================== */}
        {/* EXISTING CATEGORY FILTERS */}
        {/* ===================================== */}

        <div className="mb-10 flex flex-wrap gap-3">

          {categories.map((category) => (

            <button
              key={category}
              type="button"
              disabled={actionInProgress}
              aria-pressed={
                selectedCategory === category
              }
              onClick={() =>
                setSelectedCategory(category)
              }
              className={`rounded-full px-6 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                selectedCategory === category

                  ? "bg-[#3654FF] text-white"

                  : "bg-white text-[#17265B] hover:bg-[#EAF0FF]"
              }`}
            >

              {category}

            </button>

          ))}

        </div>

        {/* ===================================== */}
        {/* EXISTING PRODUCT COLLECTION HEADER */}
        {/* ===================================== */}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

          <div>

            <h2 className="font-serif text-2xl font-bold text-[#17265B]">

              {selectedCategory === "All"

                ? "Our Product Collection"

                : selectedCategory}

            </h2>

            <p className="mt-1 text-xs text-gray-500">

              {filteredProducts.length}

              {" "}

              {filteredProducts.length === 1

                ? "product found"

                : "products found"}

            </p>

          </div>

          {/* ===================================
              UPDATED VIEW CART SHORTCUT

              Replaces Review Selection.

              Both buttons open the same
              existing shopping cart.
              =================================== */}

          {cartCount > 0 &&
            !actionInProgress && (

              <Link
                to="/cart"
                className="inline-flex items-center gap-2 rounded-full bg-[#EDF1FF] px-4 py-2.5 text-xs font-semibold text-[#3654FF] transition hover:bg-[#DCE6FF]"
              >

                <ShoppingCart size={16} />

                View Cart

                <ArrowRight size={15} />

              </Link>

            )}

        </div>

        {/* ===================================== */}
        {/* EXISTING PRODUCTS GRID */}
        {/* ===================================== */}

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
                actionInProgress={actionInProgress}
                addingThisProduct={
                  addingProductId === product.id
                }
                onAddToCart={addProductToCart}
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
              disabled={actionInProgress}
              onClick={() => {

                setSearch("");

                setSelectedCategory("All");
              }}
              className="mt-5 rounded-xl bg-[#3654FF] px-6 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >

              Clear Filters

            </button>

          </div>

        )}

        {/* =====================================
            UPDATED SINGLE CART CONTINUATION

            REMOVED:

            WholesaleOrderSummary component.

            Previous WholesaleCheckoutSection.

            REPLACED WITH:

            A simple Review Cart & Continue section.

            Actual cart review and checkout remain
            in Cart.jsx and Checkout.jsx.
            ===================================== */}

        <CartContinuationSection
          cartCount={cartCount}
          actionInProgress={actionInProgress}
        />

        {/* ===================================== */}
        {/* EXISTING BACKEND PRICE VALIDATION */}
        {/* ===================================== */}

        <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-6 text-gray-500">

          Prices are maintained by the company
          administrator. The final order total
          is calculated and verified by the backend.

        </p>

      </section>

    </main>

  );
}