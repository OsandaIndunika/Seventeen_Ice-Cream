
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Link, useNavigate } from "react-router-dom";

import {
  ShoppingCart,
  ArrowLeft,
  ArrowRight,
  Plus,
  Minus,
  Trash2,
  IceCreamCone,
  CheckCircle2,
  AlertCircle,
  Package,
  RefreshCw,
} from "lucide-react";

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

const WHOLESALE_MINIMUM = 5;

// =====================================================
// PRICE HELPERS
// =====================================================

function formatPrice(amount) {
  if (
    amount === null ||
    amount === undefined ||
    amount === "" ||
    !Number.isFinite(Number(amount))
  ) {
    return "Unavailable";
  }

  return `Rs. ${Number(amount).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// NORMALIZE PRODUCT ID
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// NORMALIZE FLAVOUR
//
// Matches Shop.jsx, ProductDetails.jsx and
// CartContext.jsx.
//
// Existing yoghurt compatibility preserved.
// =====================================================

function normalizeFlavour(productId, flavour) {
  const value = String(flavour ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (
    normalizeProductId(productId) ===
      "yoghurt-drink" &&
    ["original", "plain", "yoghurt"].includes(value)
  ) {
    return "yoghurt";
  }

  return value;
}

// =====================================================
// VALIDATE WHOLESALE PRICE
//
// Prices must be positive and contain no more
// than two decimal places.
//
// Missing or invalid prices are not accepted.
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
    cents > 0 &&
    Math.abs(amount * 100 - cents) < 0.0001
  );
}

// =====================================================
// CONVERT PRICE TO INTEGER CENTS
// =====================================================

function priceToCents(value) {
  if (!validPrice(value)) {
    return null;
  }

  return Math.round(Number(value) * 100);
}

// =====================================================
// MONEY CALCULATION
//
// Calculate monetary totals using integer cents
// to reduce floating-point calculation errors.
// =====================================================

function calculateLineTotalCents(price, quantity) {
  const priceCents = priceToCents(price);

  const count = Number(quantity);

  if (
    priceCents === null ||
    !Number.isSafeInteger(count) ||
    count <= 0
  ) {
    return null;
  }

  const totalCents =
    priceCents * count;

  return Number.isSafeInteger(totalCents)
    ? totalCents
    : null;
}

function calculateLineTotal(price, quantity) {
  const totalCents =
    calculateLineTotalCents(
      price,
      quantity
    );

  return totalCents === null
    ? null
    : totalCents / 100;
}

// =====================================================
// EXISTING AUTHENTICATION
// =====================================================

function getStoredAuth() {
  try {
    return JSON.parse(
      sessionStorage.getItem("seventeen_auth") ||
      localStorage.getItem("seventeen_auth") ||
      "null"
    );
  } catch {
    return null;
  }
}

// =====================================================
// GET AUTHENTICATION TOKEN
//
// Supports existing Seventeen authentication formats.
// =====================================================

function getAuthToken(auth) {
  const token =
    auth?.token ||
    auth?.accessToken ||
    auth?.jwt ||
    auth?.user?.token ||
    auth?.user?.accessToken ||
    auth?.user?.jwt ||
    "";

  return typeof token === "string"
    ? token
        .trim()
        .replace(/^Bearer\s+/i, "")
        .trim()
    : "";
}

// =====================================================
// VALIDATE WHOLESALE PRICE RESPONSE
//
// Prices are retrieved from:
//
// public.wholesale_price_catalog
//
// Each product ID and flavour must identify
// exactly one selling price.
//
// No fallback to products.js static prices.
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

  const validatedPrices = [];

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

    // Ignore inactive catalogue records.

    if (record.active === false) {
      continue;
    }

    const productId = normalizeProductId(
      record.productId
    );

    const flavour = normalizeFlavour(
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
        "The wholesale catalogue contains an invalid price."
      );
    }

    const key = JSON.stringify([
      productId,
      flavour,
    ]);

    if (seen.has(key)) {
      throw new Error(
        `Duplicate wholesale price for ${productId} / ${flavour}.`
      );
    }

    seen.add(key);

    validatedPrices.push({
      ...record,

      // Preserve actual database product ID.

      productId:
        String(record.productId).trim(),

      // Preserve actual database flavour.

      flavour:
        String(record.flavour).trim(),

      // Normalize selling price.

      unitPrice:
        Number(price),
    });
  }

  if (validatedPrices.length === 0) {
    throw new Error(
      "No active wholesale prices are available."
    );
  }

  return validatedPrices;
}

// =====================================================
// FIND CURRENT CART ITEM PRICE
//
// Modern cart records contain:
//
// item.id:
// Unique product/flavour cart ID.
//
// item.productId:
// Original PostgreSQL product ID.
//
// item.selectedFlavour:
// Selected production flavour.
//
// item.flavour:
// Alternative flavour field.
//
// item.unitPrice / item.price:
// Previously stored selling price.
//
// Existing legacy cart items are also supported.
//
// No fallback to old static product prices.
// =====================================================

function findCurrentPrice(item, wholesalePrices) {
  if (
    !item ||
    typeof item !== "object" ||
    !Array.isArray(wholesalePrices)
  ) {
    return null;
  }

  const cartId =
    normalizeProductId(item.id);

  const originalProductId =
    normalizeProductId(item.productId);

  const selectedFlavour =
    item.selectedFlavour ||
    item.flavour ||
    "";

  // Check whether the saved product ID exists
  // in the current wholesale catalogue.

  const hasKnownProductId =
    Boolean(originalProductId) &&
    wholesalePrices.some(
      (record) =>
        normalizeProductId(record.productId) ===
        originalProductId
    );

  const matchingPrices = wholesalePrices.filter(
    (record) => {

      if (record.active === false) {
        return false;
      }

      const productId = normalizeProductId(
        record.productId
      );

      const catalogueFlavour =
        normalizeFlavour(
          productId,
          record.flavour
        );

      const cartFlavour =
        normalizeFlavour(
          productId,
          selectedFlavour
        );

      const expectedCartId =
        `${productId}-${catalogueFlavour}`;

      const yoghurtLegacyId =
        productId === "yoghurt-drink" &&
        catalogueFlavour === "yoghurt" &&
        [
          "yoghurt-drink-original",
          "yoghurt-drink-plain",
        ].includes(cartId);

      // =============================================
      // STANDARD CART RECORD
      //
      // Match both product ID and selected flavour.
      //
      // Vanilla, Chocolate and Fruit & Nut are
      // priced separately.
      // =============================================

      if (hasKnownProductId) {

        if (originalProductId !== productId) {
          return false;
        }

        if (cartFlavour) {
          return (
            cartFlavour === catalogueFlavour
          );
        }

        // Older records may store the selected
        // flavour only inside the unique cart ID.

        return (
          cartId === expectedCartId ||
          yoghurtLegacyId
        );
      }

      // =============================================
      // LEGACY CART RECORD VALIDATION
      //
      // Some previously stored cart items may use
      // a combined product/flavour ID as productId.
      //
      // Only accept it when the original identity
      // can be verified against the catalogue.
      // =============================================

      if (
        originalProductId &&
        originalProductId !== cartId &&
        originalProductId !== expectedCartId &&
        !(
          yoghurtLegacyId &&
          [
            "yoghurt-drink-original",
            "yoghurt-drink-plain",
          ].includes(originalProductId)
        )
      ) {
        return false;
      }

      // Legacy cart record using original product ID.

      if (cartId === productId) {
        return (
          Boolean(cartFlavour) &&
          cartFlavour === catalogueFlavour
        );
      }

      // Legacy cart record using product/flavour ID.

      if (cartId === expectedCartId) {
        return (
          !cartFlavour ||
          cartFlavour === catalogueFlavour
        );
      }

      // Existing yoghurt cart ID compatibility.

      if (yoghurtLegacyId) {
        return (
          !cartFlavour ||
          cartFlavour === "yoghurt"
        );
      }

      return false;
    }
  );

  // Prevent using ambiguous or missing prices.

  if (matchingPrices.length !== 1) {
    return null;
  }

  const record = matchingPrices[0];

  const rawPrice =
    record.unitPrice ??
    record.wholesalePrice;

  if (!validPrice(rawPrice)) {
    return null;
  }

  return {
    productId: record.productId,

    flavour: record.flavour,

    unitPrice: Number(rawPrice),
  };
}

// =====================================================
// REPRICE CART ITEMS
//
// This function does not modify existing CartContext
// data or saved localStorage records.
//
// It creates a current-price view of the cart.
//
// Quantities, cart IDs, product images, descriptions
// and other existing fields are preserved.
//
// Supports both price and unitPrice.
// =====================================================

function repriceCartItems(cart, wholesalePrices) {
  return cart.map((item) => {

    const currentPriceRecord =
      findCurrentPrice(
        item,
        wholesalePrices
      );

    // Prefer unitPrice when provided by
    // the updated CartContext.

    const originalPrice =
      item.unitPrice ??
      item.price;

    const previousPrice =
      validPrice(originalPrice)
        ? Number(originalPrice)
        : null;

    const currentPrice =
      currentPriceRecord?.unitPrice ??
      null;

    const lineTotalCents =
      calculateLineTotalCents(
        currentPrice,
        item.quantity
      );

    const lineTotal =
      lineTotalCents === null
        ? null
        : lineTotalCents / 100;

    const priceChanged =
      previousPrice !== null &&
      currentPrice !== null &&
      priceToCents(previousPrice) !==
        priceToCents(currentPrice);

    return {
      ...item,

      originalPrice:
        previousPrice,

      currentPrice,

      lineTotal,

      lineTotalCents,

      priceChanged,

      priceAvailable:
        currentPrice !== null &&
        lineTotalCents !== null,

      resolvedProductId:
        currentPriceRecord?.productId ??
        null,

      resolvedFlavour:
        currentPriceRecord?.flavour ??
        null,
    };
  });
}

// =====================================================
// CALCULATE CURRENT CART TOTAL
//
// Uses each individual product/flavour price.
//
// Does not use stale CartContext cartTotal values.
// =====================================================

function calculateCurrentCartTotal(items) {
  let totalCents = 0;

  for (const item of items) {

    if (
      !item.priceAvailable ||
      !Number.isSafeInteger(item.lineTotalCents)
    ) {
      return null;
    }

    if (
      !Number.isSafeInteger(
        totalCents + item.lineTotalCents
      )
    ) {
      return null;
    }

    totalCents += item.lineTotalCents;
  }

  return totalCents / 100;
}

// =====================================================
// PRICE SNAPSHOT
//
// Compare individual flavour prices before checkout.
//
// Comparing only the subtotal is insufficient because
// different price changes could cancel each other.
// =====================================================

function priceSnapshot(items) {
  return JSON.stringify(
    items
      .map((item) =>
        JSON.stringify([
          String(item.id),

          normalizeProductId(
            item.resolvedProductId
          ),

          normalizeFlavour(
            item.resolvedProductId,
            item.resolvedFlavour
          ),

          Number(item.quantity),

          priceToCents(
            item.currentPrice
          ),
        ])
      )
      .sort()
  );
}

// =====================================================
// CART CONTENT SNAPSHOT
//
// Detect changes to cart items or quantities during
// final price verification.
// =====================================================

function cartContentSnapshot(items) {
  return JSON.stringify(
    items
      .map((item) =>
        JSON.stringify([
          String(item.id),

          normalizeProductId(
            item.productId
          ),

          normalizeFlavour(
            item.productId,
            item.selectedFlavour ||
              item.flavour
          ),

          Number(item.quantity),
        ])
      )
      .sort()
  );
}

// =====================================================
// INDIVIDUAL CART ITEM
//
// Existing design and quantity controls preserved.
//
// Displays latest Admin-controlled wholesale price
// for the selected product and flavour.
// =====================================================

function CartItem({
  item,
  updateQuantity,
  removeFromCart,
  showWholesaleMinimum,
  pricesLoading,
  pricesError,
  checkoutChecking,
}) {

  const remaining = Math.max(
    0,
    WHOLESALE_MINIMUM -
      Number(item.quantity)
  );

  const displayFlavour =
    item.resolvedFlavour ||
    item.selectedFlavour ||
    item.flavour;

  return (
    <div className="grid gap-4 rounded-3xl border border-[#E5E9F5] bg-white p-4 transition hover:shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:grid-cols-[minmax(0,1fr)_120px_150px_130px_36px]">

      {/* PRODUCT INFORMATION */}

      <div className="flex min-w-0 items-center gap-4">

        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#EAF0FF]">

          {item.image ? (

            <img
              src={item.image}
              alt={item.name}
              className="h-full w-full object-cover"
            />

          ) : (

            <IceCreamCone
              size={32}
              className="text-[#3654FF]"
            />

          )}

        </div>

        <div className="min-w-0">

          <h3 className="font-bold text-[#17265B]">
            {item.name}
          </h3>

          {item.size && (

            <p className="mt-1 text-xs text-slate-500">
              Size: {item.size}
            </p>

          )}

          {displayFlavour && (

            <p className="mt-1 text-xs font-semibold text-[#3654FF]">
              Flavour: {displayFlavour}
            </p>

          )}

          {item.unit && (

            <p className="mt-1 text-xs text-slate-400">
              Unit: {item.unit}
            </p>

          )}

          {/* PRICE CHANGE NOTIFICATION */}

          {item.priceChanged &&
            !pricesLoading &&
            !pricesError && (

              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">

                <RefreshCw size={12} />

                Price Updated

              </span>

            )}

          {!pricesLoading &&
            !pricesError &&
            !item.priceAvailable && (

              <p className="mt-2 text-xs font-semibold text-red-600">
                Current wholesale price unavailable.
              </p>

            )}

        </div>

      </div>

      {/* CURRENT UNIT PRICE */}

      <div className="text-sm lg:text-center">

        <span className="mr-2 text-slate-400 lg:hidden">
          Unit Price:
        </span>

        {pricesLoading ? (

          <span className="text-xs text-slate-500">
            Loading...
          </span>

        ) : pricesError ||
          !item.priceAvailable ? (

          <span className="text-xs font-semibold text-red-600">
            Unavailable
          </span>

        ) : (

          <div>

            {item.priceChanged && (

              <p className="mb-1 text-xs text-slate-400 line-through">
                {formatPrice(
                  item.originalPrice
                )}
              </p>

            )}

            <span className="font-semibold text-[#17265B]">
              {formatPrice(
                item.currentPrice
              )}
            </span>

          </div>

        )}

      </div>

      {/* EXISTING QUANTITY CONTROLS */}

      <div className="flex flex-col items-start lg:items-center">

        <div className="flex items-center rounded-full border border-[#E5E9F5] bg-white">

          <button
            type="button"
            onClick={() =>
              updateQuantity(
                item.id,
                Number(item.quantity) - 1
              )
            }
            disabled={checkoutChecking}
            aria-label={`Decrease ${item.name}`}
            className="rounded-l-full px-3 py-2 text-[#3654FF] hover:bg-[#EAF0FF] disabled:opacity-50"
          >

            <Minus size={16} />

          </button>

          <span className="min-w-9 text-center text-sm font-bold text-[#17265B]">
            {item.quantity}
          </span>

          <button
            type="button"
            onClick={() =>
              updateQuantity(
                item.id,
                Number(item.quantity) + 1
              )
            }
            disabled={checkoutChecking}
            aria-label={`Increase ${item.name}`}
            className="rounded-r-full px-3 py-2 text-[#3654FF] hover:bg-[#EAF0FF] disabled:opacity-50"
          >

            <Plus size={16} />

          </button>

        </div>

        {showWholesaleMinimum &&
          remaining > 0 && (

            <span className="mt-2 text-xs text-amber-600">
              Add {remaining} more
            </span>

          )}

      </div>

      {/* CURRENT LINE TOTAL */}

      <div className="text-sm lg:text-right">

        <span className="mr-2 text-slate-400 lg:hidden">
          Line Total:
        </span>

        <strong className="text-base text-[#3654FF]">

          {pricesLoading
            ? "Loading..."
            : pricesError ||
              !item.priceAvailable
              ? "Unavailable"
              : formatPrice(item.lineTotal)}

        </strong>

      </div>

      {/* EXISTING REMOVE BUTTON */}

      <button
        type="button"
        onClick={() =>
          removeFromCart(item.id)
        }
        disabled={checkoutChecking}
        aria-label={`Remove ${item.name}`}
        className="flex h-9 w-9 items-center justify-center rounded-full text-red-500 transition hover:bg-red-50 disabled:opacity-50"
      >

        <Trash2 size={18} />

      </button>

    </div>
  );
}

// =====================================================
// MAIN CART PAGE
// =====================================================

export default function Cart() {

  const navigate = useNavigate();

  // ===================================================
  // EXISTING CART CONTEXT INTERFACE
  //
  // No new CartContext functions are required.
  // ===================================================

  const {
    cart,
    cartCount,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();

  // ===================================================
  // EXISTING CONFIRMATION STATE
  // ===================================================

  const [
    showClearConfirmation,
    setShowClearConfirmation,
  ] = useState(false);

  // ===================================================
  // CURRENT WHOLESALE PRICE STATES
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

  const [
    lastUpdated,
    setLastUpdated,
  ] = useState(null);

  const [
    checkoutChecking,
    setCheckoutChecking,
  ] = useState(false);

  const [
    checkoutMessage,
    setCheckoutMessage,
  ] = useState("");

  // ===================================================
  // REQUEST REFERENCES
  //
  // Prevent overlapping price requests.
  //
  // Prevent duplicate checkout operations.
  //
  // Track latest cart contents during verification.
  // ===================================================

  const requestRef = useRef(null);

  const mountedRef = useRef(false);

  const checkoutRef = useRef(false);

  const latestCartRef = useRef(cart);

  useEffect(() => {
    latestCartRef.current = cart;
  }, [cart]);

  // ===================================================
  // EXISTING AUTHENTICATION AND ROLE
  // ===================================================

  const auth = getStoredAuth();

  const role = String(
    auth?.user?.role ||
    auth?.role ||
    ""
  )
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, "");

  const isWholesale =
    role === "WHOLESALE";

  const hasCartItems =
    cart.length > 0;

  // ===================================================
  // LOAD CURRENT WHOLESALE PRICES
  //
  // Public API:
  //
  // GET /api/public/wholesale-prices
  //
  // No JWT required for reading public prices.
  //
  // PostgreSQL remains the authoritative price source.
  //
  // No cached selling prices are used.
  // ===================================================

  const loadWholesalePrices = useCallback(
    ({
      initial = false,
      forceFresh = false,
    } = {}) => {

      if (!mountedRef.current) {
        return Promise.resolve(null);
      }

      // Reuse an existing background request.
      //
      // Final checkout verification explicitly
      // requests a fresh catalogue response.

      if (requestRef.current) {

        if (!forceFresh) {
          return requestRef.current.promise;
        }

        requestRef.current.controller.abort();

        requestRef.current = null;
      }

      const controller =
        new AbortController();

      const currentRequest = {
        controller,
        promise: null,
      };

      requestRef.current =
        currentRequest;

      if (initial) {
        setPricesLoading(true);
      }

      setPricesRefreshing(true);

      const runRequest = async () => {

        try {

          const response = await fetch(
            WHOLESALE_PRICE_URL,
            {
              method: "GET",

              headers: {
                Accept: "application/json",
              },

              cache: "no-store",

              signal: controller.signal,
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
            controller.signal.aborted ||
            requestRef.current !==
              currentRequest
          ) {
            return null;
          }

          // Replace old catalogue prices with
          // the latest committed database values.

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
            error?.name !== "AbortError" &&
            mountedRef.current &&
            !controller.signal.aborted &&
            requestRef.current ===
              currentRequest
          ) {

            // Do not display obsolete prices as
            // verified current selling prices.
            //
            // Existing cart contents are preserved.

            setWholesalePrices([]);

            setPricesLoaded(false);

            setPricesError(
              error?.message ||
              "Unable to retrieve current wholesale prices."
            );

            setLastUpdated(null);
          }

          return null;

        } finally {

          if (
            requestRef.current ===
            currentRequest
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
      };

      currentRequest.promise =
        runRequest();

      return currentRequest.promise;
    },

    []
  );

  // ===================================================
  // AUTOMATIC PRICE REFRESH
  //
  // 1. Retrieve prices when opening the cart.
  // 2. Refresh every 10 seconds.
  // 3. Refresh when returning to the browser tab.
  // 4. Refresh when browser window receives focus.
  //
  // Existing selected products and quantities
  // remain unchanged.
  // ===================================================

  useEffect(() => {

    mountedRef.current = true;

    if (hasCartItems) {

      loadWholesalePrices({
        initial: true,
      });

    } else {

      setPricesLoading(false);

      setPricesRefreshing(false);

      setPricesLoaded(false);

      setWholesalePrices([]);

      setPricesError("");

      setLastUpdated(null);

      setCheckoutMessage("");
    }

    function refreshIfVisible() {

      if (
        hasCartItems &&
        !checkoutRef.current &&
        document.visibilityState ===
          "visible"
      ) {

        loadWholesalePrices();
      }
    }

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

  }, [
    hasCartItems,
    loadWholesalePrices,
  ]);

  // ===================================================
  // BUILD CART USING CURRENT WHOLESALE PRICES
  //
  // This does not overwrite stored CartContext data.
  //
  // Each selected product/flavour is priced using
  // the latest successful catalogue response.
  // ===================================================

  const pricedCart = useMemo(() => {

    return repriceCartItems(
      cart,

      pricesLoaded && !pricesError
        ? wholesalePrices
        : []
    );

  }, [
    cart,
    wholesalePrices,
    pricesLoaded,
    pricesError,
  ]);

  // ===================================================
  // DETECT UPDATED PRICES
  // ===================================================

  const changedPriceItems =
    useMemo(() => {

      return pricedCart.filter(
        (item) =>
          item.priceChanged
      );

    }, [pricedCart]);

  // ===================================================
  // DETECT MISSING OR INVALID PRICES
  // ===================================================

  const unavailablePriceItems =
    useMemo(() => {

      return pricedCart.filter(
        (item) =>
          !item.priceAvailable
      );

    }, [pricedCart]);

  const allPricesAvailable =
    pricesLoaded &&
    !pricesError &&
    unavailablePriceItems.length === 0;

  // ===================================================
  // CURRENT CART SUBTOTAL
  //
  // Do not use the original stored cartTotal
  // because it may contain previous selling prices.
  //
  // Only current PostgreSQL wholesale prices are used.
  // ===================================================

  const currentCartTotal =
    useMemo(() => {

      if (!allPricesAvailable) {
        return null;
      }

      return calculateCurrentCartTotal(
        pricedCart
      );

    }, [
      pricedCart,
      allPricesAvailable,
    ]);

  // ===================================================
  // ORIGINAL CART TOTAL
  //
  // Used only to display the effect of price changes.
  //
  // Not used as the current checkout amount.
  // ===================================================

  const originalCartTotal =
    useMemo(() => {

      let totalCents = 0;

      for (const item of pricedCart) {

        const lineTotalCents =
          calculateLineTotalCents(
            item.originalPrice,
            item.quantity
          );

        if (
          lineTotalCents === null ||
          !Number.isSafeInteger(
            totalCents + lineTotalCents
          )
        ) {
          return null;
        }

        totalCents += lineTotalCents;
      }

      return totalCents / 100;

    }, [pricedCart]);

  // ===================================================
  // PRICE DIFFERENCE
  // ===================================================

  const totalPriceDifference =
    currentCartTotal !== null &&
    originalCartTotal !== null

      ? Math.round(
          (
            currentCartTotal -
            originalCartTotal
          ) * 100
        ) / 100

      : null;

  // ===================================================
  // EXISTING WHOLESALE MINIMUM VALIDATION
  //
  // Minimum 5 units per product/flavour combination.
  // ===================================================

  const belowMinimum = cart.filter(
    (item) =>
      Number(item.quantity) <
      WHOLESALE_MINIMUM
  );

  const minimumsMet =
    belowMinimum.length === 0;

  const validQuantities = cart.every(
    (item) =>
      Number.isSafeInteger(
        Number(item.quantity)
      ) &&
      Number(item.quantity) > 0
  );

  // ===================================================
  // CHECKOUT VALIDATION
  //
  // Prevent checkout when:
  //
  // - Cart is empty.
  // - Wholesale minimum is not met.
  // - Current prices are unavailable.
  // - Prices are being verified.
  // - Cart contains invalid quantities.
  // - Total cannot be calculated safely.
  // ===================================================

  const canCheckout =
    hasCartItems &&
    validQuantities &&
    (!isWholesale || minimumsMet) &&
    !pricesLoading &&
    !pricesRefreshing &&
    !checkoutChecking &&
    allPricesAvailable &&
    currentCartTotal !== null;

  // ===================================================
  // VERIFY PRICES BEFORE CHECKOUT
  //
  // Obtain current prices immediately before
  // navigating to the checkout page.
  //
  // If prices change during verification,
  // allow the customer to review the new total.
  //
  // Existing login and checkout routes preserved.
  // ===================================================

  async function handleCheckout() {

    if (
      !canCheckout ||
      checkoutRef.current
    ) {
      return;
    }

    setCheckoutMessage("");

    checkoutRef.current = true;

    setCheckoutChecking(true);

    // Preserve the currently reviewed prices
    // and selected product/flavour quantities.

    const reviewedPriceSnapshot =
      priceSnapshot(pricedCart);

    const reviewedCartSnapshot =
      cartContentSnapshot(cart);

    try {

      const latestPrices =
        await loadWholesalePrices({
          forceFresh: true,
        });

      if (!mountedRef.current) {
        return;
      }

      if (!latestPrices) {

        setCheckoutMessage(
          "Unable to verify current prices. " +
          "Please refresh and try again."
        );

        return;
      }

      // Verify cart contents have not changed
      // unexpectedly during price verification.

      const currentCart =
        latestCartRef.current;

      if (
        cartContentSnapshot(currentCart) !==
        reviewedCartSnapshot
      ) {

        setCheckoutMessage(
          "Your cart has changed. " +
          "Please review your selected products " +
          "and quantities before continuing."
        );

        return;
      }

      const latestCart = repriceCartItems(
        currentCart,
        latestPrices
      );

      if (
        latestCart.length === 0 ||
        latestCart.some(
          (item) =>
            !item.priceAvailable
        )
      ) {

        setCheckoutMessage(
          "One or more products no longer have " +
          "an available wholesale price."
        );

        return;
      }

      // Verify the new total can be calculated safely.

      const latestTotal =
        calculateCurrentCartTotal(
          latestCart
        );

      if (latestTotal === null) {

        setCheckoutMessage(
          "The current cart total could not " +
          "be calculated safely. " +
          "Review your selected quantities."
        );

        return;
      }

      // =============================================
      // COMPARE EACH PRODUCT / FLAVOUR PRICE
      //
      // Different price changes could cancel
      // each other and produce the same subtotal.
      //
      // Therefore, compare each selected item.
      // =============================================

      const priceChangedDuringVerification =
        priceSnapshot(latestCart) !==
        reviewedPriceSnapshot;

      if (priceChangedDuringVerification) {

        setCheckoutMessage(
          "Wholesale prices have changed. " +
          "Please review your updated cart total " +
          "and select Proceed to Checkout again."
        );

        return;
      }

      // =============================================
      // EXISTING LOGIN REDIRECTION
      // =============================================

      const currentAuth =
        getStoredAuth();

      if (!getAuthToken(currentAuth)) {

        navigate("/login", {
          state: {
            message:
              "Please sign in to continue with checkout.",

            from: "/checkout",
          },
        });

        return;
      }

      // Recheck the authenticated user role.

      const currentRole = String(
        currentAuth?.user?.role ||
        currentAuth?.role ||
        ""
      )
        .trim()
        .toUpperCase()
        .replace(/^ROLE_/, "");

      if (
        currentRole === "WHOLESALE" &&
        currentCart.some(
          (item) =>
            Number(item.quantity) <
              WHOLESALE_MINIMUM
        )
      ) {

        setCheckoutMessage(
          `Each wholesale product/flavour must ` +
          `contain at least ${WHOLESALE_MINIMUM} units.`
        );

        return;
      }

      // =============================================
      // EXISTING CHECKOUT ROUTE
      //
      // Checkout.jsx must independently retrieve
      // current prices before submitting an order.
      //
      // No historical invoices or orders are modified.
      // =============================================

      navigate("/checkout");

    } catch (error) {

      if (mountedRef.current) {

        setCheckoutMessage(
          error?.message ||
          "Unable to continue to checkout."
        );
      }

    } finally {

      checkoutRef.current = false;

      if (mountedRef.current) {

        setCheckoutChecking(false);
      }
    }
  }

  // ===================================================
  // EXISTING CLEAR CART FUNCTION
  // ===================================================

  function handleClearCart() {

    if (checkoutRef.current) {
      return;
    }

    clearCart();

    setShowClearConfirmation(false);

    setCheckoutMessage("");
  }

  // ===================================================
  // EXISTING QUANTITY UPDATE
  // ===================================================

  function handleUpdateQuantity(
    id,
    quantity
  ) {

    if (checkoutRef.current) {
      return;
    }

    if (!Number.isSafeInteger(Number(quantity))) {
      return;
    }

    updateQuantity(
      id,
      quantity
    );

    setCheckoutMessage("");
  }

  // ===================================================
  // EXISTING REMOVE CART ITEM
  // ===================================================

  function handleRemoveFromCart(id) {

    if (checkoutRef.current) {
      return;
    }

    removeFromCart(id);

    setCheckoutMessage("");
  }

  // ===================================================
  // MANUAL REFRESH
  // ===================================================

  function refreshWholesalePrices() {

    if (checkoutRef.current) {
      return;
    }

    setCheckoutMessage("");

    loadWholesalePrices();
  }

  // ===================================================
  // FORMAT LAST PRICE REFRESH TIME
  //
  // Sri Lanka timezone preserved.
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
  // MAIN RENDER
  //
  // Existing page design preserved.
  // ===================================================

  return (
    <main className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* EXISTING PAGE HEADER */}

      <section className="bg-[#EAF0FF] px-6 py-16 text-center sm:py-20">

        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#3654FF]">
          Sathutu Sina Dairies
        </p>

        <h1 className="mt-4 font-serif text-5xl font-bold sm:text-6xl">
          My Cart
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-slate-600">
          Your favourite ice cream products, ready for review.
          Adjust quantities and continue when you are ready.
        </p>

        <p className="mt-5 text-sm font-semibold text-[#3654FF]">

          {cart.length} product/flavour combinations

          {" · "}

          {cartCount} total units

        </p>

      </section>

      {/* MAIN CART CONTENT */}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">

        {cart.length === 0 ? (

          /* EXISTING EMPTY CART */

          <div className="rounded-3xl border border-[#E5E9F5] bg-white px-6 py-20 text-center shadow-sm">

            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#EAF0FF]">

              <ShoppingCart
                size={42}
                className="text-[#3654FF]"
              />

            </div>

            <h2 className="mt-8 font-serif text-3xl font-bold">
              Your Shopping Cart Is Empty
            </h2>

            <p className="mx-auto mt-4 max-w-md text-slate-500">
              You haven't selected any ice cream products yet.
              Explore our flavours and add your favourites.
            </p>

            <Link
              to="/flavours"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#3654FF] px-8 py-4 font-bold text-white transition hover:bg-blue-700"
            >

              Explore Flavours

              <ArrowRight size={19} />

            </Link>

          </div>

        ) : (

          <div className="space-y-8">

            {/* EXISTING CART HEADING */}

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>

                <h2 className="font-serif text-3xl font-bold">
                  Selected Products
                </h2>

                <p className="mt-2 text-sm text-slate-500">
                  Review your products, flavours and quantities.
                </p>

              </div>

              <button
                type="button"
                onClick={() =>
                  setShowClearConfirmation(true)
                }
                disabled={checkoutChecking}
                className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >

                <Trash2 size={17} />

                Clear Cart

              </button>

            </div>

            {/* CURRENT WHOLESALE PRICE STATUS */}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E9F5] bg-white p-4">

              <div className="text-sm">

                {pricesLoading ? (

                  <p className="flex items-center gap-2 text-slate-500">

                    <RefreshCw
                      size={16}
                      className="animate-spin"
                    />

                    Loading current wholesale prices...

                  </p>

                ) : pricesError ? (

                  <p className="flex items-center gap-2 font-semibold text-red-600">

                    <AlertCircle size={17} />

                    Current prices could not be verified.

                  </p>

                ) : !pricesLoaded ? (

                  <p className="text-slate-500">
                    Waiting for wholesale prices...
                  </p>

                ) : unavailablePriceItems.length > 0 ? (

                  <p className="flex items-center gap-2 text-amber-700">

                    <AlertCircle size={17} />

                    Some selected product prices are unavailable.

                  </p>

                ) : (

                  <div>

                    <p className="flex items-center gap-2 font-semibold text-green-700">

                      <CheckCircle2 size={18} />

                      Latest wholesale prices loaded

                    </p>

                    {lastUpdatedText && (

                      <p className="mt-1 text-xs text-slate-500">

                        Last updated: {lastUpdatedText}

                        {" · Auto-refresh every 10 seconds"}

                      </p>

                    )}

                    {pricesRefreshing && (

                      <p className="mt-1 text-xs text-[#3654FF]">
                        Checking for updated selling prices...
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
                  pricesRefreshing ||
                  checkoutChecking
                }
                className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-[#EAF0FF] px-4 py-2.5 text-sm font-semibold text-[#3654FF] transition hover:bg-blue-100 disabled:opacity-50"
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
                  ? "Refreshing..."
                  : "Refresh Prices"}

              </button>

            </div>

            {/* PRICE API ERROR */}

            {pricesError && (

              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
              >

                <AlertCircle
                  size={22}
                  className="shrink-0"
                />

                <div>

                  <p className="font-semibold">
                    Wholesale Prices Unavailable
                  </p>

                  <p className="mt-2 text-sm">
                    {pricesError}
                  </p>

                  <p className="mt-2 text-sm">
                    Your selected products and quantities
                    have been preserved. Checkout is temporarily
                    disabled until current selling prices
                    can be verified.
                  </p>

                </div>

              </div>

            )}

            {/* ADMIN PRICE CHANGE NOTIFICATION */}

            {!pricesLoading &&
              !pricesError &&
              pricesLoaded &&
              changedPriceItems.length > 0 && (

                <div
                  role="status"
                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-800"
                >

                  <RefreshCw
                    size={21}
                    className="shrink-0"
                  />

                  <div>

                    <p className="font-semibold">
                      Wholesale Prices Have Been Updated
                    </p>

                    <p className="mt-2 text-sm">

                      The selling prices of{" "}

                      {changedPriceItems.length} selected
                      product/flavour combination(s) differ
                      from their saved cart prices.

                    </p>

                    <p className="mt-2 text-sm">
                      Your cart totals have been recalculated
                      using the latest wholesale prices.
                      Please review the updated amounts
                      before continuing.
                    </p>

                  </div>

                </div>

              )}

            {/* MISSING PRICE CONFIGURATION */}

            {!pricesLoading &&
              !pricesError &&
              pricesLoaded &&
              unavailablePriceItems.length > 0 && (

                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
                >

                  <div className="flex items-start gap-3">

                    <AlertCircle
                      size={22}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-semibold">
                        Some Products Cannot Be Priced
                      </p>

                      <p className="mt-2 text-sm">
                        Refresh prices or remove the following
                        unavailable products before checking out:
                      </p>

                      <div className="mt-3 space-y-1">

                        {unavailablePriceItems.map(
                          (item) => (

                            <p
                              key={item.id}
                              className="text-sm font-medium"
                            >

                              • {item.name}

                            </p>

                          )
                        )}

                      </div>

                    </div>

                  </div>

                </div>

              )}

            {/* EXISTING DESKTOP TABLE HEADINGS */}

            <div className="hidden grid-cols-[minmax(0,1fr)_120px_150px_130px_36px] gap-4 px-5 text-xs font-bold uppercase tracking-wider text-slate-500 lg:grid">

              <span>
                Product / Format
              </span>

              <span className="text-center">
                Unit Price
              </span>

              <span className="text-center">
                Quantity
              </span>

              <span className="text-right">
                Line Total
              </span>

              <span />

            </div>

            {/* CART ITEMS WITH CURRENT WHOLESALE PRICES */}

            <div className="space-y-4">

              {pricedCart.map((item) => (

                <CartItem
                  key={item.id}

                  item={item}

                  updateQuantity={
                    handleUpdateQuantity
                  }

                  removeFromCart={
                    handleRemoveFromCart
                  }

                  showWholesaleMinimum={
                    isWholesale
                  }

                  pricesLoading={
                    pricesLoading
                  }

                  pricesError={
                    pricesError
                  }

                  checkoutChecking={
                    checkoutChecking
                  }
                />

              ))}

            </div>

            {/* EXISTING WHOLESALE MINIMUM MESSAGE */}

            {isWholesale && (

              <div
                className={`rounded-2xl border p-5 ${
                  minimumsMet
                    ? "border-green-200 bg-green-50"
                    : "border-amber-200 bg-amber-50"
                }`}
              >

                {minimumsMet ? (

                  <div className="flex items-center gap-3 text-green-700">

                    <CheckCircle2 size={22} />

                    <div>

                      <p className="font-semibold">
                        Wholesale Minimums Met
                      </p>

                      <p className="mt-1 text-sm">
                        Every selected product/flavour has
                        at least {WHOLESALE_MINIMUM} units.
                      </p>

                    </div>

                  </div>

                ) : (

                  <div className="flex items-start gap-3 text-amber-700">

                    <AlertCircle
                      size={22}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-semibold">
                        Wholesale Minimum Not Met
                      </p>

                      <p className="mt-1 text-sm">

                        {belowMinimum.length} product/flavour
                        combination(s) contain fewer than{" "}

                        {WHOLESALE_MINIMUM} units.

                      </p>

                    </div>

                  </div>

                )}

              </div>

            )}

            {/* EXISTING ORDER SUMMARY LAYOUT */}

            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">

              {/* CONTINUE SHOPPING */}

              <div className="flex flex-col justify-between gap-6">

                <div className="rounded-2xl bg-[#EAF0FF] p-6">

                  <div className="flex items-center gap-3">

                    <Package
                      size={23}
                      className="text-[#3654FF]"
                    />

                    <h3 className="font-bold">
                      Your Ice Cream Selection
                    </h3>

                  </div>

                  <p className="mt-3 text-sm leading-7 text-slate-600">

                    You have selected {cartCount} units
                    across {cart.length} different
                    product/flavour combinations.

                  </p>

                  <p className="mt-3 text-xs leading-6 text-slate-500">
                    Product prices are retrieved from the
                    current wholesale price catalogue.
                    Selling prices may change before an
                    order is confirmed.
                  </p>

                  <p className="mt-2 text-xs leading-6 text-slate-500">
                    Final pricing, availability, delivery
                    charges and eligibility must be verified
                    at checkout.
                  </p>

                </div>

                <Link
                  to="/flavours"
                  className="inline-flex items-center gap-3 font-semibold text-[#3654FF] hover:underline"
                >

                  <ArrowLeft size={19} />

                  Continue Shopping

                </Link>

              </div>

              {/* CURRENT TOTAL SUMMARY */}

              <div className="h-fit rounded-3xl border border-[#E5E9F5] bg-white p-7 shadow-sm">

                <h3 className="font-serif text-2xl font-bold">
                  Order Summary
                </h3>

                <div className="mt-7 space-y-5 text-sm">

                  <div className="flex justify-between">

                    <span className="text-slate-500">
                      Product / Flavour Entries
                    </span>

                    <strong>
                      {cart.length}
                    </strong>

                  </div>

                  <div className="flex justify-between">

                    <span className="text-slate-500">
                      Total Quantity
                    </span>

                    <strong>
                      {cartCount} units
                    </strong>

                  </div>

                  {/* PRICE DIFFERENCE SUMMARY */}

                  {changedPriceItems.length > 0 &&
                    allPricesAvailable &&
                    originalCartTotal !== null &&
                    currentCartTotal !== null &&
                    totalPriceDifference !== null && (

                      <>

                        <div className="flex justify-between gap-3">

                          <span className="text-slate-500">
                            Previous Subtotal
                          </span>

                          <span className="text-slate-400 line-through">

                            {formatPrice(
                              originalCartTotal
                            )}

                          </span>

                        </div>

                        <div className="flex justify-between gap-3">

                          <span className="text-slate-500">
                            Price Adjustment
                          </span>

                          <strong
                            className={
                              totalPriceDifference > 0
                                ? "text-amber-700"
                                : totalPriceDifference < 0
                                  ? "text-green-700"
                                  : "text-slate-600"
                            }
                          >

                            {totalPriceDifference > 0

                              ? `+${formatPrice(
                                  totalPriceDifference
                                )}`

                              : totalPriceDifference < 0

                                ? `-${formatPrice(
                                    Math.abs(
                                      totalPriceDifference
                                    )
                                  )}`

                                : formatPrice(0)}

                          </strong>

                        </div>

                      </>

                    )}

                  <div className="flex justify-between">

                    <span className="text-slate-500">
                      Delivery
                    </span>

                    <span>
                      Calculated at checkout
                    </span>

                  </div>

                  {/* CURRENT WHOLESALE SUBTOTAL */}

                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5">

                    <span className="text-lg font-bold">
                      Subtotal
                    </span>

                    <strong className="text-2xl text-[#3654FF]">

                      {pricesLoading

                        ? "Loading..."

                        : currentCartTotal === null

                          ? "Unavailable"

                          : formatPrice(
                              currentCartTotal
                            )}

                    </strong>

                  </div>

                </div>

                {/* FINAL CHECKOUT VERIFICATION MESSAGE */}

                {checkoutMessage && (

                  <div
                    role="alert"
                    className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800"
                  >

                    <AlertCircle
                      size={17}
                      className="shrink-0"
                    />

                    {checkoutMessage}

                  </div>

                )}

                {/* EXISTING CHECKOUT BUTTON */}

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={!canCheckout}
                  className="mt-8 flex w-full items-center justify-center gap-3 rounded-full bg-[#3654FF] px-6 py-4 font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >

                  {checkoutChecking ? (

                    <>

                      <RefreshCw
                        size={19}
                        className="animate-spin"
                      />

                      Verifying Prices...

                    </>

                  ) : pricesLoading ||
                    pricesRefreshing ? (

                    <>

                      <RefreshCw
                        size={19}
                        className="animate-spin"
                      />

                      Checking Prices...

                    </>

                  ) : (

                    <>

                      Proceed to Checkout

                      <ArrowRight size={19} />

                    </>

                  )}

                </button>

                {!pricesLoading &&
                  !allPricesAvailable && (

                    <p className="mt-3 text-center text-xs font-medium text-red-600">
                      Current prices must be available
                      before proceeding to checkout.
                    </p>

                  )}

                {!pricesLoading &&
                  allPricesAvailable &&
                  currentCartTotal === null && (

                    <p className="mt-3 text-center text-xs font-medium text-red-600">
                      The cart total is invalid.
                      Review the selected quantities.
                    </p>

                  )}

                <p className="mt-4 text-center text-xs leading-5 text-slate-400">
                  Checkout will confirm the final amount
                  before an order is placed.
                </p>

              </div>

            </div>

          </div>

        )}

      </section>

      {/* EXISTING CLEAR CART CONFIRMATION */}

      {showClearConfirmation && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-cart-title"
            className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl"
          >

            <h3
              id="clear-cart-title"
              className="text-2xl font-bold text-[#17265B]"
            >
              Clear Shopping Cart?
            </h3>

            <p className="mt-3 text-slate-500">
              This will remove all selected ice cream
              products and flavours from your cart.
            </p>

            <div className="mt-7 flex justify-end gap-3">

              <button
                type="button"
                onClick={() =>
                  setShowClearConfirmation(false)
                }
                className="rounded-xl border border-slate-200 px-5 py-3 font-semibold"
              >

                Cancel

              </button>

              <button
                type="button"
                onClick={handleClearCart}
                disabled={checkoutChecking}
                className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >

                Clear Cart

              </button>

            </div>

          </div>

        </div>

      )}

    </main>
  );
}
