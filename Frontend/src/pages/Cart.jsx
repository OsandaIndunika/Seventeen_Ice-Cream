import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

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

const PRICE_REQUEST_TIMEOUT = 15000;

const WHOLESALE_MINIMUM = 5;

// =====================================================
// PRODUCT DISPLAY NAME FALLBACKS
//
// Used only when a product name is not supplied by
// the chatbot, CartContext or wholesale catalogue.
//
// No hardcoded prices are introduced.
// =====================================================

const PRODUCT_NAMES = Object.freeze({
  "ice-cream-cup": "Ice Cream Cup",

  "ice-packet": "Ice Packet",

  popsicle: "Popsicle",

  "500ml-tub": "500ml Ice Cream Tub",

  "1l-tub": "1L Ice Cream Tub",

  "2l-tub": "2L Ice Cream Tub",

  "4l-bag": "4L Ice Cream Bag",

  "yoghurt-drink": "Yoghurt Drink",
});

// =====================================================
// EXISTING PRICE FORMATTER
// =====================================================

function formatPrice(amount) {
  if (
    amount === null ||
    amount === undefined ||
    (
      typeof amount !== "number" &&
      typeof amount !== "string"
    ) ||
    String(amount).trim() === "" ||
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
// EXISTING NORMALIZE PRODUCT ID
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// EXISTING NORMALIZE FLAVOUR
//
// Compatible with:
//
// Shop.jsx
// ProductDetails.jsx
// CartContext.jsx
// ChatbotWidget.jsx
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
// NEW: SAFE DISPLAY TEXT HELPER
// =====================================================

function getDisplayText(...values) {
  for (const value of values) {
    if (
      typeof value === "string" &&
      value.trim()
    ) {
      return value.trim();
    }
  }

  return "";
}

// =====================================================
// NEW: RESOLVE PRODUCT DISPLAY NAME
//
// Normal website products may use item.name.
//
// Chatbot products may use item.productName.
//
// Catalogue information is used as a display fallback.
// =====================================================

function getProductDisplayName(item, record = null) {
  const productId =
    normalizeProductId(
      record?.productId ??
      item.productId
    );

  const name = getDisplayText(
    item.name,
    item.productName
  );

  // Replace the generic fallback only when more
  // specific product information is available.

  if (
    name &&
    name.toLowerCase() !== "ice cream"
  ) {
    return name;
  }

  return (
    getDisplayText(
      record?.productName,
      record?.name,
      PRODUCT_NAMES[productId],
      name
    ) ||
    "Ice Cream"
  );
}

// =====================================================
// EXISTING NORMALIZE CART QUANTITY
// =====================================================

function normalizeQuantity(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const quantity =
    Number(value);

  return Number.isSafeInteger(quantity)
    ? quantity
    : null;
}

// =====================================================
// EXISTING WHOLESALE PRICE VALIDATION
// =====================================================

function validPrice(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    String(value).trim() === ""
  ) {
    return false;
  }

  const amount =
    Number(value);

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
// EXISTING CONVERT PRICE TO INTEGER CENTS
// =====================================================

function priceToCents(value) {
  if (!validPrice(value)) {
    return null;
  }

  return Math.round(
    Number(value) * 100
  );
}

// =====================================================
// EXISTING MONEY CALCULATION
// =====================================================

function calculateLineTotalCents(
  price,
  quantity
) {
  const priceCents =
    priceToCents(price);

  const count =
    normalizeQuantity(quantity);

  if (
    priceCents === null ||
    count === null ||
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
// EXISTING AUTHENTICATION TOKEN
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
// EXISTING AUTHENTICATION ROLE
// =====================================================

function getAuthRole(auth) {
  return String(
    auth?.user?.role ||
    auth?.role ||
    ""
  )
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, "");
}

// =====================================================
// EXISTING WHOLESALE MINIMUM REQUIREMENT
// =====================================================

function requiresWholesaleMinimum(auth) {
  return (
    !getAuthToken(auth) ||
    getAuthRole(auth) === "WHOLESALE"
  );
}

// =====================================================
// EXISTING WHOLESALE PRICE RESPONSE VALIDATION
//
// All selling prices originate from the current
// wholesale price catalogue.
//
// Product display metadata is preserved if available.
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

    const productId =
      normalizeProductId(record.productId);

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
        "The wholesale catalogue contains an invalid price."
      );
    }

    const key =
      JSON.stringify([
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

      productId:
        String(record.productId).trim(),

      flavour:
        String(record.flavour).trim(),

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
// UPDATED: FIND CURRENT CART ITEM PRICE
//
// Supports normal website cart items and products
// transferred from the AI chatbot.
//
// Match using original product ID and flavour.
//
// Existing legacy and yoghurt compatibility retained.
// =====================================================

function findCurrentPrice(
  item,
  wholesalePrices
) {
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
    getDisplayText(
      item.selectedFlavour,
      item.flavour
    );

  const hasKnownProductId =
    Boolean(originalProductId) &&
    wholesalePrices.some(
      (record) =>
        normalizeProductId(
          record.productId
        ) === originalProductId
    );

  const matchingPrices =
    wholesalePrices.filter((record) => {
      if (record.active === false) {
        return false;
      }

      const productId =
        normalizeProductId(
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
      // STANDARD WEBSITE OR CHATBOT CART RECORD
      // =============================================

      if (hasKnownProductId) {
        if (originalProductId !== productId) {
          return false;
        }

        if (cartFlavour) {
          return (
            cartFlavour ===
            catalogueFlavour
          );
        }

        return (
          cartId === expectedCartId ||
          yoghurtLegacyId
        );
      }

      // =============================================
      // EXISTING LEGACY CART RECORD VALIDATION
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

      if (cartId === productId) {
        return (
          Boolean(cartFlavour) &&
          cartFlavour === catalogueFlavour
        );
      }

      if (cartId === expectedCartId) {
        return (
          !cartFlavour ||
          cartFlavour === catalogueFlavour
        );
      }

      if (yoghurtLegacyId) {
        return (
          !cartFlavour ||
          cartFlavour === "yoghurt"
        );
      }

      return false;
    });

  // Reject ambiguous or unavailable prices.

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
    productId:
      record.productId,

    flavour:
      record.flavour,

    unitPrice:
      Number(rawPrice),

    // NEW: Optional display information.
    //
    // These values are not required for pricing.

    productName:
      getDisplayText(
        record.productName,
        record.name
      ),

    size:
      getDisplayText(record.size),

    unit:
      getDisplayText(record.unit),

    image:
      getDisplayText(
        record.image,
        record.imageUrl
      ),
  };
}

// =====================================================
// UPDATED: REPRICE CART ITEMS
//
// IMPORTANT:
//
// CartContext is the single source of cart information.
//
// ChatbotWidget transfers the products into CartContext.
//
// Cart.jsx does not import, merge or add the same
// chatbot selection again.
//
// All products remain visible even when their latest
// prices cannot temporarily be retrieved.
// =====================================================

function repriceCartItems(
  cart,
  wholesalePrices
) {
  return cart.map((item) => {
    const currentPriceRecord =
      findCurrentPrice(
        item,
        wholesalePrices
      );

    // Support both chatbot and website price fields.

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

    // ===============================================
    // NORMALIZED DISPLAY INFORMATION
    //
    // The original CartContext item ID is preserved.
    //
    // Existing chatbotQuantity tracking is also
    // preserved through the object spread.
    //
    // This does not change the stored cart.
    // ===============================================

    return {
      ...item,

      name:
        getProductDisplayName(
          item,
          currentPriceRecord
        ),

      size:
        getDisplayText(
          item.size,
          currentPriceRecord?.size
        ),

      unit:
        getDisplayText(
          item.unit,
          currentPriceRecord?.unit
        ),

      image:
        getDisplayText(
          item.image,
          item.imageUrl,
          currentPriceRecord?.image
        ),

      selectedFlavour:
        getDisplayText(
          item.selectedFlavour,
          item.flavour,
          currentPriceRecord?.flavour
        ),

      flavour:
        getDisplayText(
          item.flavour,
          item.selectedFlavour,
          currentPriceRecord?.flavour
        ),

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
// EXISTING CALCULATE CURRENT CART TOTAL
// =====================================================

function calculateCurrentCartTotal(items) {
  let totalCents = 0;

  for (const item of items) {
    if (
      !item.priceAvailable ||
      !Number.isSafeInteger(
        item.lineTotalCents
      )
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

    totalCents +=
      item.lineTotalCents;
  }

  return totalCents / 100;
}

// =====================================================
// EXISTING PRICE SNAPSHOT
//
// Compare individual product/flavour prices.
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

          priceToCents(item.currentPrice),
        ])
      )
      .sort()
  );
}

// =====================================================
// EXISTING CART CONTENT SNAPSHOT
//
// Detect normal website or chatbot cart updates
// during checkout verification.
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
// NEW: PRODUCT IMAGE DISPLAY
//
// Chatbot selections may not contain an image.
//
// Use the original image, catalogue image or the
// existing ice cream icon.
//
// Broken image URLs also use the existing icon.
// =====================================================

function CartProductImage({
  image,
  name,
}) {
  const [
    failedImage,
    setFailedImage,
  ] = useState(null);

  const imageSource =
    getDisplayText(image);

  const canDisplayImage =
    Boolean(imageSource) &&
    failedImage !== imageSource;

  return (
    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#EAF0FF]">

      {canDisplayImage ? (
        <img
          src={imageSource}
          alt={name}
          loading="lazy"
          onError={() =>
            setFailedImage(imageSource)
          }
          className="h-full w-full object-cover"
        />
      ) : (
        <IceCreamCone
          size={32}
          className="text-[#3654FF]"
        />
      )}

    </div>
  );
}

// =====================================================
// UPDATED INDIVIDUAL CART ITEM
//
// Supports products selected through:
//
// Shop.jsx
// ProductDetails.jsx
// AI Chatbot
//
// All quantity updates and removals are performed
// through the same global CartContext.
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
  const [
    quantityInput,
    setQuantityInput,
  ] = useState(null);

  const currentQuantity =
    normalizeQuantity(item.quantity);

  const remaining =
    Math.max(
      0,
      WHOLESALE_MINIMUM -
        Number(item.quantity)
    );

  const displayFlavour =
    item.resolvedFlavour ||
    item.selectedFlavour ||
    item.flavour;

  const displayName =
    getProductDisplayName(item);

  // ===================================================
  // EXISTING DIRECT QUANTITY INPUT
  // ===================================================

  function handleQuantityInput(value) {
    if (checkoutChecking) {
      return;
    }

    if (value === "") {
      setQuantityInput("");

      return;
    }

    const quantity =
      normalizeQuantity(value);

    if (
      quantity === null ||
      quantity < 1
    ) {
      return;
    }

    setQuantityInput(null);

    updateQuantity(
      item.id,
      quantity
    );
  }

  // ===================================================
  // RESET EMPTY OR INVALID INPUT
  // ===================================================

  function handleQuantityBlur() {
    setQuantityInput(null);
  }

  // ===================================================
  // EXISTING DECREASE QUANTITY
  // ===================================================

  function handleDecrease() {
    if (
      checkoutChecking ||
      currentQuantity === null
    ) {
      return;
    }

    setQuantityInput(null);

    updateQuantity(
      item.id,
      currentQuantity - 1
    );
  }

  // ===================================================
  // EXISTING INCREASE QUANTITY
  // ===================================================

  function handleIncrease() {
    if (
      checkoutChecking ||
      currentQuantity === null ||
      currentQuantity >=
        Number.MAX_SAFE_INTEGER
    ) {
      return;
    }

    setQuantityInput(null);

    updateQuantity(
      item.id,
      currentQuantity + 1
    );
  }

  // ===================================================
  // CART ITEM RENDER
  // ===================================================

  return (
    <div className="grid gap-4 rounded-3xl border border-[#E5E9F5] bg-white p-4 transition hover:shadow-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:grid-cols-[minmax(0,1fr)_120px_180px_130px_36px]">

      {/* PRODUCT INFORMATION */}

      <div className="flex min-w-0 items-center gap-4">

        <CartProductImage
          image={item.image}
          name={displayName}
        />

        <div className="min-w-0">

          <h3 className="break-words font-bold text-[#17265B]">
            {displayName}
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

          {/* EXISTING PRICE CHANGE NOTIFICATION */}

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

        <div className="flex items-center overflow-hidden rounded-full border border-[#E5E9F5] bg-white">

          {/* DECREASE QUANTITY */}

          <button
            type="button"
            onClick={handleDecrease}
            disabled={
              checkoutChecking ||
              currentQuantity === null
            }
            aria-label={`Decrease ${displayName} quantity`}
            className="rounded-l-full px-3 py-2 text-[#3654FF] hover:bg-[#EAF0FF] disabled:cursor-not-allowed disabled:opacity-50"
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

            value={
              quantityInput === null
                ? item.quantity
                : quantityInput
            }

            onChange={(event) =>
              handleQuantityInput(
                event.target.value
              )
            }

            onBlur={handleQuantityBlur}

            onKeyDown={(event) => {
              if (
                event.key === "Enter" ||
                event.key === "Escape"
              ) {
                event.preventDefault();

                event.currentTarget.blur();
              }
            }}

            disabled={checkoutChecking}

            aria-label={`${displayName} quantity`}

            className="h-9 w-20 border-x border-[#E5E9F5] bg-white text-center text-sm font-bold text-[#17265B] outline-none focus:bg-[#F5F7FF] disabled:opacity-50"
          />

          {/* INCREASE QUANTITY */}

          <button
            type="button"
            onClick={handleIncrease}
            disabled={
              checkoutChecking ||
              currentQuantity === null ||
              currentQuantity >=
                Number.MAX_SAFE_INTEGER
            }
            aria-label={`Increase ${displayName} quantity`}
            className="rounded-r-full px-3 py-2 text-[#3654FF] hover:bg-[#EAF0FF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={16} />
          </button>

        </div>

        {/* WHOLESALE MINIMUM REMINDER */}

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

        <strong
          className="break-words text-base text-[#3654FF]"
          aria-live="polite"
        >

          {pricesLoading
            ? "Loading..."
            : pricesError ||
              !item.priceAvailable
              ? "Unavailable"
              : formatPrice(item.lineTotal)}

        </strong>

      </div>

      {/* REMOVE PRODUCT */}

      <button
        type="button"
        onClick={() =>
          removeFromCart(item.id)
        }
        disabled={checkoutChecking}
        aria-label={`Remove ${displayName}`}
        className="flex h-9 w-9 items-center justify-center rounded-full text-red-500 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Trash2 size={18} />
      </button>

    </div>
  );
}

// =====================================================
// MAIN CART PAGE
//
// The entire shopping cart is obtained from CartContext.
//
// No independent chatbot cart is created in this page.
//
// Products synchronized by ChatbotWidget.jsx appear
// through the same React context used by website items.
// =====================================================

export default function Cart() {
  const navigate =
    useNavigate();

  // ===================================================
  // EXISTING GLOBAL CART CONTEXT
  //
  // IMPORTANT:
  //
  // Do not maintain another local copy of cart items.
  //
  // Do not call addToCart() inside this component
  // to import chatbot products.
  //
  // The transfer is already handled by ChatbotWidget
  // and CartContext before navigating to /cart.
  // ===================================================

  const {
    cart,
    cartCount,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();

  // ===================================================
  // EXISTING CLEAR CART CONFIRMATION STATE
  // ===================================================

  const [
    showClearConfirmation,
    setShowClearConfirmation,
  ] = useState(false);

  // ===================================================
  // EXISTING WHOLESALE PRICE STATES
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
  // EXISTING REQUEST REFERENCES
  // ===================================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const checkoutRef =
    useRef(false);

  const latestCartRef =
    useRef(cart);

  // ===================================================
  // UPDATED LATEST CART REFERENCE
  //
  // Automatically receives normal website changes
  // and newly synchronized chatbot products.
  // ===================================================

  useLayoutEffect(() => {
    latestCartRef.current =
      cart;
  }, [cart]);

  // ===================================================
  // EXISTING AUTHENTICATION AND ROLE
  // ===================================================

  const auth =
    getStoredAuth();

  const showWholesaleMinimum =
    requiresWholesaleMinimum(auth);

  const hasCartItems =
    cart.length > 0;

  // ===================================================
  // EXISTING LOAD CURRENT WHOLESALE PRICES
  //
  // GET /api/public/wholesale-prices
  //
  // Includes:
  //
  // - Initial loading.
  // - Automatic refresh.
  // - Manual refresh.
  // - Checkout verification.
  // - Request cancellation.
  // - Request timeout.
  // ===================================================

  const loadWholesalePrices =
    useCallback(
      ({
        initial = false,
        forceFresh = false,
      } = {}) => {
        if (!mountedRef.current) {
          return Promise.resolve(null);
        }

        // Reuse an existing background request.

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

        // REQUEST TIMEOUT

        let timedOut = false;

        const timeout =
          window.setTimeout(() => {
            timedOut = true;

            controller.abort();
          }, PRICE_REQUEST_TIMEOUT);

        const runRequest =
          async () => {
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

              // Ignore stale requests.

              if (
                !mountedRef.current ||
                requestRef.current !==
                  currentRequest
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

              // Save only the current catalogue.
              //
              // Do not overwrite the selected cart
              // products or their quantities.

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
                requestRef.current ===
                  currentRequest
              ) {
                // Keep all website and chatbot cart items.
                //
                // Only invalidate unavailable prices.

                setWholesalePrices([]);

                setPricesLoaded(false);

                setLastUpdated(null);

                setPricesError(
                  timedOut
                    ? "Price verification timed out. Please refresh and try again."
                    : error?.message ||
                      "Unable to retrieve current wholesale prices."
                );
              }

              return null;

            } finally {
              window.clearTimeout(timeout);

              if (
                requestRef.current ===
                currentRequest
              ) {
                requestRef.current = null;

                if (mountedRef.current) {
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
  // EXISTING AUTOMATIC PRICE REFRESH
  //
  // If the cart was empty and chatbot products are
  // synchronized, hasCartItems changes to true.
  //
  // Current wholesale prices are then loaded.
  //
  // If an existing cart receives additional products,
  // the updated cart automatically causes repricing.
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

      setShowClearConfirmation(false);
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
  // UPDATED BUILD CART WITH CURRENT WHOLESALE PRICES
  //
  // This derived view updates whenever CartContext
  // receives new products, including chatbot products.
  //
  // No product is filtered out because its image,
  // name or current wholesale price is unavailable.
  // ===================================================

  const pricedCart =
    useMemo(() => {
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
  // EXISTING DETECT UPDATED PRICES
  // ===================================================

  const changedPriceItems =
    useMemo(() => {
      return pricedCart.filter(
        (item) =>
          item.priceChanged
      );
    }, [pricedCart]);

  // ===================================================
  // EXISTING DETECT UNAVAILABLE PRICES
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
  // EXISTING CURRENT WHOLESALE CART SUBTOTAL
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
  // EXISTING ORIGINAL SAVED CART TOTAL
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

        totalCents +=
          lineTotalCents;
      }

      return totalCents / 100;
    }, [pricedCart]);

  // ===================================================
  // EXISTING PRICE DIFFERENCE
  // ===================================================

  const totalPriceDifference =
    currentCartTotal !== null &&
    originalCartTotal !== null
      ? (
          Math.round(
            currentCartTotal * 100
          ) -
          Math.round(
            originalCartTotal * 100
          )
        ) / 100
      : null;

  // ===================================================
  // EXISTING WHOLESALE MINIMUM VALIDATION
  //
  // Five units per product/flavour combination.
  //
  // Applies to both normal and chatbot products.
  // ===================================================

  const belowMinimum =
    cart.filter(
      (item) =>
        Number(item.quantity) <
        WHOLESALE_MINIMUM
    );

  const minimumsMet =
    belowMinimum.length === 0;

  // ===================================================
  // EXISTING QUANTITY VALIDATION
  // ===================================================

  const validQuantities =
    cart.every((item) => {
      const quantity =
        normalizeQuantity(
          item.quantity
        );

      return (
        quantity !== null &&
        quantity > 0
      );
    });

  const validTotalQuantity =
    Number.isSafeInteger(cartCount) &&
    cartCount > 0;

  // ===================================================
  // EXISTING CHECKOUT VALIDATION
  // ===================================================

  const canCheckout =
    hasCartItems &&
    validQuantities &&
    validTotalQuantity &&
    (
      !showWholesaleMinimum ||
      minimumsMet
    ) &&
    !pricesLoading &&
    !pricesRefreshing &&
    !checkoutChecking &&
    !showClearConfirmation &&
    allPricesAvailable &&
    currentCartTotal !== null;

  // ===================================================
  // EXISTING VERIFY PRICES BEFORE CHECKOUT
  //
  // No distinction between products added normally
  // and products transferred from the chatbot.
  //
  // No order is created in Cart.jsx.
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

    // Save the reviewed cart contents and prices.

    const reviewedPriceSnapshot =
      priceSnapshot(pricedCart);

    const reviewedCartSnapshot =
      cartContentSnapshot(cart);

    try {
      // =============================================
      // FRESH PRICE VERIFICATION
      // =============================================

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

      // =============================================
      // VERIFY CART CONTENTS HAVE NOT CHANGED
      //
      // Detect changes made through the website
      // or chatbot during price verification.
      // =============================================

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

      // =============================================
      // BUILD CURRENT VERIFIED CART
      // =============================================

      const latestCart =
        repriceCartItems(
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

      // =============================================
      // VERIFY CURRENT CART TOTAL
      // =============================================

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
      // VERIFY INDIVIDUAL PRICE CHANGES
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
      // RECHECK CURRENT QUANTITIES
      // =============================================

      let latestTotalQuantity = 0;

      const latestQuantitiesValid =
        currentCart.every((item) => {
          const quantity =
            normalizeQuantity(
              item.quantity
            );

          if (
            quantity === null ||
            quantity < 1 ||
            !Number.isSafeInteger(
              latestTotalQuantity + quantity
            )
          ) {
            return false;
          }

          latestTotalQuantity +=
            quantity;

          return true;
        });

      if (
        !latestQuantitiesValid ||
        latestTotalQuantity < 1
      ) {
        setCheckoutMessage(
          "Your shopping cart contains an invalid " +
          "product quantity."
        );

        return;
      }

      // =============================================
      // RECHECK AUTHENTICATION AND MINIMUM QUANTITIES
      // =============================================

      const currentAuth =
        getStoredAuth();

      if (
        requiresWholesaleMinimum(currentAuth) &&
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
      // EXISTING LOGIN REDIRECTION
      // =============================================

      if (!getAuthToken(currentAuth)) {
        navigate("/login", {
          state: {
            message:
              "Please sign in to continue with checkout.",

            from:
              "/checkout",
          },
        });

        return;
      }

      // =============================================
      // EXISTING CHECKOUT ROUTE
      //
      // All selected products already exist in
      // CartContext.
      //
      // No temporary selection transfer is needed.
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
  //
  // Clears all products in the website shopping cart,
  // including products transferred from the chatbot.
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
  // UPDATED QUANTITY UPDATE
  //
  // All changes use the existing CartContext API.
  //
  // CartContext remains responsible for preserving
  // its internal chatbotQuantity tracking.
  // ===================================================

  function handleUpdateQuantity(
    id,
    quantity
  ) {
    if (checkoutRef.current) {
      return;
    }

    const amount =
      normalizeQuantity(quantity);

    if (amount === null) {
      return;
    }

    const existing =
      pricedCart.find(
        (item) =>
          String(item.id) ===
          String(id)
      );

    if (!existing) {
      return;
    }

    // Preserve the existing removal behaviour.

    if (amount <= 0) {
      updateQuantity(
        id,
        amount
      );

      setCheckoutMessage("");

      return;
    }

    // Validate current selling price if available.

    if (
      existing.currentPrice !== null &&
      calculateLineTotalCents(
        existing.currentPrice,
        amount
      ) === null
    ) {
      setCheckoutMessage(
        "The selected quantity or product total is too large."
      );

      return;
    }

    // Verify combined current cart total.

    if (allPricesAvailable) {
      const updatedPricedCart =
        pricedCart.map((item) => {
          if (
            String(item.id) !==
            String(id)
          ) {
            return item;
          }

          const lineTotalCents =
            calculateLineTotalCents(
              item.currentPrice,
              amount
            );

          return {
            ...item,

            quantity:
              amount,

            lineTotalCents,

            priceAvailable:
              lineTotalCents !== null,
          };
        });

      if (
        calculateCurrentCartTotal(
          updatedPricedCart
        ) === null
      ) {
        setCheckoutMessage(
          "The selected quantities would produce an invalid cart total."
        );

        return;
      }
    }

    // ===============================================
    // VERIFY SAVED CART PRICES AND QUANTITIES
    //
    // Normal products and chatbot products may use
    // either price or unitPrice.
    // ===============================================

    let nextSavedTotalCents = 0;

    let nextQuantityTotal = 0;

    for (const item of latestCartRef.current) {
      const nextQuantity =
        String(item.id) === String(id)
          ? amount
          : normalizeQuantity(item.quantity);

      const savedPrice =
        item.unitPrice ??
        item.price;

      const nextLineTotal =
        calculateLineTotalCents(
          savedPrice,
          nextQuantity
        );

      if (
        nextQuantity === null ||
        nextQuantity < 1 ||
        nextLineTotal === null ||
        !Number.isSafeInteger(
          nextQuantityTotal + nextQuantity
        ) ||
        !Number.isSafeInteger(
          nextSavedTotalCents + nextLineTotal
        )
      ) {
        setCheckoutMessage(
          "The selected quantity or shopping cart total is too large."
        );

        return;
      }

      nextQuantityTotal +=
        nextQuantity;

      nextSavedTotalCents +=
        nextLineTotal;
    }

    // Use CartContext to update the actual cart.

    updateQuantity(
      id,
      amount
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
  // EXISTING MANUAL PRICE REFRESH
  // ===================================================

  function refreshWholesalePrices() {
    if (checkoutRef.current) {
      return;
    }

    setCheckoutMessage("");

    loadWholesalePrices({
      forceFresh: true,
    });
  }

  // ===================================================
  // EXISTING LAST PRICE REFRESH TIME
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
  // MAIN CART RENDER
  //
  // Existing design, colours and layout preserved.
  // ===================================================

  return (
    <main className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* =============================================
          EXISTING PAGE HEADER
          ============================================= */}

      <section className="bg-[#EAF0FF] px-6 py-16 text-center sm:py-20">

        <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#3654FF]">

          Sathutu Sina Dairies

        </p>

        <h1 className="mt-4 font-serif text-5xl font-bold sm:text-6xl">

          My Cart

        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-slate-600">

          Review your selected ice cream products,
          adjust quantities and confirm your
          wholesale order before checkout.

        </p>

        <p className="mt-5 text-sm font-semibold text-[#3654FF]">

          {cart.length}

          {" "}

          {cart.length === 1
            ? "product/flavour combination"
            : "product/flavour combinations"}

          {" · "}

          {cartCount} total units

        </p>

      </section>

      {/* =============================================
          EXISTING MAIN CART CONTENT
          ============================================= */}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">

        {!hasCartItems ? (

          /* EMPTY CART */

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

              You haven't selected any ice cream
              products yet. Explore our flavours
              and add your favourites directly
              to your shopping cart.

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

            {/* =======================================
                EXISTING CART HEADING
                ======================================= */}

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>

                <h2 className="font-serif text-3xl font-bold">

                  Selected Products

                </h2>

                <p className="mt-2 text-sm text-slate-500">

                  Review your products, flavours
                  and quantities.

                </p>

              </div>

              {/* CLEAR CART BUTTON */}

              <button
                type="button"

                onClick={() =>
                  setShowClearConfirmation(true)
                }

                disabled={checkoutChecking}

                className="flex items-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >

                <Trash2 size={17} />

                Clear Cart

              </button>

            </div>

            {/* =======================================
                CURRENT WHOLESALE PRICE STATUS
                ======================================= */}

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

              {/* REFRESH PRICES */}

              <button
                type="button"
                onClick={refreshWholesalePrices}
                disabled={
                  pricesLoading ||
                  pricesRefreshing ||
                  checkoutChecking
                }
                className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-[#EAF0FF] px-4 py-2.5 text-sm font-semibold text-[#3654FF] transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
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

            {/* =======================================
                EXISTING PRICE API ERROR
                ======================================= */}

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
                    have been preserved. Checkout is
                    temporarily disabled until current
                    selling prices can be verified.

                  </p>

                </div>

              </div>

            )}

            {/* =======================================
                EXISTING PRICE CHANGE NOTICE
                ======================================= */}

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

                      {changedPriceItems.length}

                      {" "}selected product/flavour
                      combination(s) differ from
                      their saved cart prices.

                    </p>

                    <p className="mt-2 text-sm">

                      Your displayed cart totals have
                      been recalculated using the latest
                      wholesale prices. Please review
                      the updated amounts before continuing.

                    </p>

                  </div>

                </div>

              )}

            {/* =======================================
                EXISTING MISSING PRICE CONFIGURATION
                ======================================= */}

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

                        Refresh prices or remove the
                        following unavailable products
                        before checking out:

                      </p>

                      <ul className="mt-3 list-disc space-y-1 pl-5">

                        {unavailablePriceItems.map(
                          (item) => (

                            <li
                              key={item.id}
                              className="text-sm font-medium"
                            >

                              {getProductDisplayName(item)}

                              {item.selectedFlavour
                                ? ` - ${item.selectedFlavour}`
                                : ""}

                            </li>

                          )
                        )}

                      </ul>

                    </div>

                  </div>

                </div>

              )}

            {/* =======================================
                EXISTING DESKTOP TABLE HEADINGS
                ======================================= */}

            <div className="hidden grid-cols-[minmax(0,1fr)_120px_180px_130px_36px] gap-4 px-5 text-xs font-bold uppercase tracking-wider text-slate-500 lg:grid">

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

            {/* =======================================
                UPDATED CART PRODUCT LIST

                All products are rendered directly
                from the CartContext-derived view.

                Normal website products and chatbot
                products use the same CartItem.
                ======================================= */}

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
                    showWholesaleMinimum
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

            {/* =======================================
                EXISTING WHOLESALE MINIMUM MESSAGE
                ======================================= */}

            {showWholesaleMinimum && (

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

                        Every selected product/flavour
                        has at least{" "}

                        {WHOLESALE_MINIMUM}

                        {" "}units.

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

                        {belowMinimum.length}

                        {" "}product/flavour combination(s)
                        contain fewer than{" "}

                        {WHOLESALE_MINIMUM}

                        {" "}units.

                      </p>

                      <p className="mt-2 text-sm">

                        Increase the quantities of
                        these products before
                        proceeding to checkout.

                      </p>

                    </div>

                  </div>

                )}

              </div>

            )}

            {/* =======================================
                EXISTING ORDER SUMMARY LAYOUT
                ======================================= */}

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

                    You have selected{" "}

                    {cartCount}

                    {" "}units across{" "}

                    {cart.length}

                    {" "}different product/flavour
                    combinations.

                  </p>

                  <p className="mt-3 text-xs leading-6 text-slate-500">

                    Product prices are retrieved from
                    the current wholesale price catalogue.

                    Selling prices may change before
                    an order is confirmed.

                  </p>

                  <p className="mt-2 text-xs leading-6 text-slate-500">

                    Final pricing, availability,
                    delivery charges and eligibility
                    must be verified at checkout.

                  </p>

                </div>

                {/* CONTINUE SHOPPING LINK */}

                {checkoutChecking ? (

                  <span className="inline-flex items-center gap-3 font-semibold text-[#3654FF] opacity-50">

                    <ArrowLeft size={19} />

                    Continue Shopping

                  </span>

                ) : (

                  <Link
                    to="/flavours"
                    className="inline-flex items-center gap-3 font-semibold text-[#3654FF] hover:underline"
                  >

                    <ArrowLeft size={19} />

                    Continue Shopping

                  </Link>

                )}

              </div>

              {/* =====================================
                  SINGLE CURRENT ORDER SUMMARY
                  ===================================== */}

              <div className="h-fit rounded-3xl border border-[#E5E9F5] bg-white p-7 shadow-sm">

                <h3 className="font-serif text-2xl font-bold">

                  Order Summary

                </h3>

                <div className="mt-7 space-y-5 text-sm">

                  <div className="flex justify-between gap-3">

                    <span className="text-slate-500">

                      Product / Flavour Entries

                    </span>

                    <strong>

                      {cart.length}

                    </strong>

                  </div>

                  <div className="flex justify-between gap-3">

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

                  {/* DELIVERY INFORMATION */}

                  <div className="flex justify-between gap-3">

                    <span className="text-slate-500">

                      Delivery

                    </span>

                    <span className="text-right">

                      Calculated at checkout

                    </span>

                  </div>

                  {/* CURRENT WHOLESALE SUBTOTAL */}

                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5">

                    <span className="text-lg font-bold">

                      Subtotal

                    </span>

                    <strong
                      className="break-words text-xl text-[#3654FF] sm:text-2xl"
                      aria-live="polite"
                    >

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

                {/* CHECKOUT VERIFICATION MESSAGE */}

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

                {/* ===================================
                    EXISTING PROCEED TO CHECKOUT
                    =================================== */}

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

                {/* WHOLESALE MINIMUM CHECKOUT MESSAGE */}

                {showWholesaleMinimum &&
                  !minimumsMet && (

                    <p className="mt-3 text-center text-xs font-medium text-amber-700">

                      Each product/flavour requires
                      at least {WHOLESALE_MINIMUM} units
                      before checkout.

                    </p>

                  )}

                {/* INVALID QUANTITY MESSAGE */}

                {(
                  !validQuantities ||
                  !validTotalQuantity
                ) && (

                  <p className="mt-3 text-center text-xs font-medium text-red-600">

                    Review your selected product
                    quantities before checkout.

                  </p>

                )}

                {/* UNAVAILABLE PRICE MESSAGE */}

                {!pricesLoading &&
                  !allPricesAvailable && (

                    <p className="mt-3 text-center text-xs font-medium text-red-600">

                      Current prices must be available
                      before proceeding to checkout.

                    </p>

                  )}

                {/* INVALID TOTAL MESSAGE */}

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

      {/* =============================================
          EXISTING CLEAR CART CONFIRMATION
          ============================================= */}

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

              {/* CANCEL BUTTON */}

              <button
                type="button"
                onClick={() =>
                  setShowClearConfirmation(false)
                }
                className="rounded-xl border border-slate-200 px-5 py-3 font-semibold"
              >

                Cancel

              </button>

              {/* CONFIRM CLEAR CART */}

              <button
                type="button"
                onClick={handleClearCart}
                disabled={checkoutChecking}
                className="rounded-xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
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