
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

// =====================================================
// CART CONTEXT
// =====================================================

const CartContext = createContext(null);

const CART_KEY = "seventeen_cart";

// =====================================================
// NORMALIZE PRODUCT ID
//
// Matches the product ID normalization used in:
//
// Shop.jsx
// ProductDetails.jsx
// Cart.jsx
//
// The original database product ID is preserved
// separately when storing cart items.
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// NORMALIZE PRODUCT FLAVOUR
//
// Prevent duplicate cart items caused by differences
// in capitalization or unnecessary spaces.
//
// Example:
//
// Vanilla
// vanilla
// VANILLA
//
// All identify the same product flavour.
//
// Existing yoghurt compatibility preserved:
//
// Original / Plain / Yoghurt
//
// These identify the same yoghurt flavour.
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
// Prices are supplied by the existing components
// that retrieve current wholesale catalogue prices.
//
// Authoritative database price source:
//
// public.wholesale_price_catalog.unit_price
//
// No hardcoded product prices.
//
// Reject:
// - Missing prices.
// - Zero prices.
// - Negative prices.
// - Invalid numbers.
// - More than two decimal places.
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
    Math.abs(
      amount * 100 - cents
    ) < 0.0001
  );
}

// =====================================================
// CONVERT PRICE TO INTEGER CENTS
//
// Example:
//
// Rs. 80.00 -> 8000 cents
// Rs. 90.50 -> 9050 cents
//
// Used for accurate cart total calculations.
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
// CALCULATE LINE TOTAL IN CENTS
// =====================================================

function calculateLineTotalCents(
  price,
  quantity
) {
  const cents = priceToCents(price);

  const amount = Number(quantity);

  if (
    cents === null ||
    !Number.isSafeInteger(amount) ||
    amount < 1
  ) {
    return null;
  }

  const total = cents * amount;

  return Number.isSafeInteger(total)
    ? total
    : null;
}

// =====================================================
// CREATE UNIQUE CART ITEM ID
//
// Each product and flavour combination must have
// its own separate cart item.
//
// Examples:
//
// ice-cream-cup-vanilla
// ice-cream-cup-chocolate
// ice-cream-cup-fruit & nut
//
// 1l-tub-vanilla
// 1l-tub-chocolate
//
// Different product sizes also remain separate
// because they have different database product IDs.
//
// Existing IDs supplied by Shop.jsx or ProductCard
// are normalized to the same format.
// =====================================================

function getCartItemId(product) {
  if (
    !product ||
    typeof product !== "object"
  ) {
    return null;
  }

  const productId =
    product.productId ??
    product.id;

  const normalizedProductId =
    normalizeProductId(productId);

  if (!normalizedProductId) {
    return null;
  }

  const flavour =
    product.selectedFlavour ??
    product.flavour ??
    "";

  const normalizedFlavour =
    normalizeFlavour(
      productId,
      flavour
    );

  // Every product and flavour combination
  // receives the same consistent cart ID.

  if (normalizedFlavour) {
    return (
      `${normalizedProductId}-` +
      `${normalizedFlavour}`
    );
  }

  // Preserve support for existing products
  // without a separate flavour selection.

  if (
    product.productId != null &&
    product.id != null &&
    normalizeProductId(product.id) !==
      normalizedProductId
  ) {
    return normalizeProductId(
      product.id
    );
  }

  return normalizedProductId;
}

// =====================================================
// NORMALIZE SAVED CART ITEMS AND NEW PRODUCTS
//
// Preserves:
//
// - Unique product/flavour cart ID.
// - Original database product ID.
// - Product name.
// - Product size.
// - Measurement unit.
// - Selected flavour.
// - Current supplied wholesale price.
// - Product image.
// - Quantity.
//
// Both price and unitPrice are stored to support
// existing and updated frontend components.
// =====================================================

function normalizeCartItem(
  product,
  quantity
) {
  if (
    !product ||
    typeof product !== "object" ||
    Array.isArray(product)
  ) {
    return null;
  }

  const id = getCartItemId(product);

  const originalProductId =
    product.productId ??
    product.id;

  const amount =
    Math.floor(Number(quantity));

  // Prefer the explicitly supplied wholesale
  // unit price from the current catalogue.
  //
  // Preserve compatibility with existing
  // components that supply product.price.

  const rawPrice =
    product.unitPrice ??
    product.price;

  if (
    id === null ||
    !normalizeProductId(
      originalProductId
    ) ||
    !Number.isSafeInteger(amount) ||
    amount < 1 ||
    !validPrice(rawPrice)
  ) {
    return null;
  }

  const price = Number(rawPrice);

  // Ensure the requested quantity and price
  // can be calculated safely.

  if (
    calculateLineTotalCents(
      price,
      amount
    ) === null
  ) {
    return null;
  }

  const originalFlavour =
    String(
      product.selectedFlavour ??
      product.flavour ??
      ""
    ).trim();

  // Existing yoghurt flavour compatibility.

  const selectedFlavour =
    normalizeProductId(
      originalProductId
    ) === "yoghurt-drink" &&
    normalizeFlavour(
      originalProductId,
      originalFlavour
    ) === "yoghurt"

      ? "Yoghurt"

      : originalFlavour;

  return {
    id,

    // Original product ID used by Spring Boot.

    productId: String(
      originalProductId
    ).trim(),

    // Existing product display name.

    name:
      product.name ??
      product.productName ??
      "Ice Cream",

    size:
      product.size ?? "",

    unit:
      product.unit ?? "unit",

    // Preserve both flavour fields for
    // compatibility with existing components.

    selectedFlavour,

    flavour: selectedFlavour,

    // Store the price supplied by the
    // component that adds the product.

    price,

    unitPrice: price,

    image:
      product.image ??
      product.imageUrl ??
      "",

    quantity: amount,
  };
}

// =====================================================
// READ PREVIOUSLY SAVED CART
//
// Existing localStorage key preserved:
//
// seventeen_cart
//
// Previously saved cart items are normalized.
//
// Duplicate product/flavour combinations are merged.
//
// Different flavours remain separate cart items.
//
// Previously saved valid prices are retained until
// current prices are supplied or verified by the
// existing cart and checkout components.
// =====================================================

function readCart() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(CART_KEY) ||
      "[]"
    );

    if (!Array.isArray(saved)) {
      return [];
    }

    const normalized = [];

    for (const item of saved) {
      if (
        !item ||
        typeof item !== "object"
      ) {
        continue;
      }

      const cartItem =
        normalizeCartItem(
          item,
          item.quantity
        );

      if (!cartItem) {
        continue;
      }

      const existingIndex =
        normalized.findIndex(
          (entry) =>
            entry.id === cartItem.id
        );

      if (existingIndex >= 0) {
        const existing =
          normalized[existingIndex];

        const combinedQuantity =
          existing.quantity +
          cartItem.quantity;

        if (
          !Number.isSafeInteger(
            combinedQuantity
          ) ||
          calculateLineTotalCents(
            cartItem.price,
            combinedQuantity
          ) === null
        ) {
          continue;
        }

        // Merge duplicate entries belonging
        // to the same product and flavour.
        //
        // Keep the last stored price record.

        normalized[existingIndex] = {
          ...existing,

          ...cartItem,

          quantity:
            combinedQuantity,
        };

      } else {
        normalized.push(cartItem);
      }
    }

    return normalized;

  } catch (error) {
    console.error(
      "Failed to read saved cart:",
      error
    );

    return [];
  }
}

// =====================================================
// MAIN CART PROVIDER
// =====================================================

export function CartProvider({
  children,
}) {
  const [cart, setCart] =
    useState(readCart);

  // ===================================================
  // SAVE CART TO LOCAL STORAGE
  //
  // Existing storage behavior preserved.
  //
  // Cart remains available after refreshing
  // or reopening the webpage.
  // ===================================================

  useEffect(() => {
    try {
      localStorage.setItem(
        CART_KEY,
        JSON.stringify(cart)
      );

    } catch (error) {
      console.error(
        "Failed to save cart:",
        error
      );
    }
  }, [cart]);

  // ===================================================
  // UPDATED: ADD PRODUCT TO CART
  //
  // Existing function signature preserved:
  //
  // addToCart(product, quantity)
  //
  // If the same product and flavour already
  // exist in the cart:
  //
  // 1. Increase the existing quantity.
  // 2. Update the stored selling price using
  //    the latest supplied wholesale price.
  //
  // If another flavour is selected:
  //
  // Create a separate cart item.
  //
  // Existing product quantities belonging to
  // other flavours are not modified.
  // ===================================================

  const addToCart = useCallback(
    (product, quantity = 1) => {

      if (
        !product ||
        typeof product !== "object"
      ) {
        return;
      }

      const newItem =
        normalizeCartItem(
          product,
          quantity
        );

      if (!newItem) {
        return;
      }

      setCart((previous) => {
        const existing =
          previous.find(
            (item) =>
              item.id === newItem.id
          );

        // =============================================
        // SAME PRODUCT AND SAME FLAVOUR
        // =============================================

        if (existing) {
          const combinedQuantity =
            existing.quantity +
            newItem.quantity;

          if (
            !Number.isSafeInteger(
              combinedQuantity
            ) ||
            calculateLineTotalCents(
              newItem.price,
              combinedQuantity
            ) === null
          ) {
            return previous;
          }

          return previous.map(
            (item) =>

              item.id === newItem.id

                ? {
                    ...item,

                    // Preserve latest product
                    // and flavour information.

                    ...newItem,

                    // Combine existing and
                    // newly selected quantities.

                    quantity:
                      combinedQuantity,

                    // IMPORTANT:
                    //
                    // Replace the previous
                    // stored selling price.
                    //
                    // This avoids retaining an
                    // outdated Admin price.

                    price:
                      newItem.price,

                    unitPrice:
                      newItem.unitPrice,
                  }

                : item
          );
        }

        // =============================================
        // DIFFERENT PRODUCT OR DIFFERENT FLAVOUR
        //
        // Create a separate cart line.
        // =============================================

        return [
          ...previous,
          newItem,
        ];
      });
    },
    []
  );

  // ===================================================
  // UPDATE QUANTITY OF A SPECIFIC CART ITEM
  //
  // Existing functionality preserved.
  //
  // Only the selected product/flavour line
  // is modified.
  //
  // A quantity of zero or less removes
  // that specific cart item.
  // ===================================================

  const updateQuantity = useCallback(
    (id, quantity) => {

      const amount =
        Math.floor(Number(quantity));

      if (
        !Number.isSafeInteger(amount)
      ) {
        return;
      }

      setCart((previous) =>
        previous
          .map((item) => {

            if (
              String(item.id) !==
              String(id)
            ) {
              return item;
            }

            if (amount <= 0) {
              return {
                ...item,
                quantity: 0,
              };
            }

            if (
              calculateLineTotalCents(
                item.price,
                amount
              ) === null
            ) {
              return item;
            }

            return {
              ...item,

              quantity: amount,
            };
          })
          .filter(
            (item) =>
              item.quantity > 0
          )
      );
    },
    []
  );

  // ===================================================
  // INCREASE QUANTITY BY ONE
  //
  // Existing functionality preserved.
  // ===================================================

  const increaseQuantity = useCallback(
    (id) => {

      setCart((previous) =>
        previous.map((item) => {

          if (
            String(item.id) !==
            String(id)
          ) {
            return item;
          }

          const amount =
            item.quantity + 1;

          if (
            !Number.isSafeInteger(amount) ||
            calculateLineTotalCents(
              item.price,
              amount
            ) === null
          ) {
            return item;
          }

          return {
            ...item,

            quantity: amount,
          };
        })
      );
    },
    []
  );

  // ===================================================
  // DECREASE QUANTITY BY ONE
  //
  // Remove the cart item if its quantity
  // becomes zero.
  //
  // Other product/flavour combinations
  // remain unchanged.
  // ===================================================

  const decreaseQuantity = useCallback(
    (id) => {

      setCart((previous) =>
        previous
          .map((item) =>

            String(item.id) ===
            String(id)

              ? {
                  ...item,

                  quantity:
                    item.quantity - 1,
                }

              : item
          )
          .filter(
            (item) =>
              item.quantity > 0
          )
      );
    },
    []
  );

  // ===================================================
  // REMOVE ONE PRODUCT / FLAVOUR COMBINATION
  //
  // Existing functionality preserved.
  //
  // Removing Chocolate does not remove
  // Vanilla or Fruit & Nut.
  // ===================================================

  const removeFromCart = useCallback(
    (id) => {

      setCart((previous) =>
        previous.filter(
          (item) =>
            String(item.id) !==
            String(id)
        )
      );
    },
    []
  );

  // ===================================================
  // CLEAR ALL CART ITEMS
  //
  // Existing functionality preserved.
  //
  // Used when:
  //
  // - Customer clears the cart.
  // - Wholesale order is successfully saved.
  //
  // The localStorage value is automatically
  // updated through the existing useEffect.
  // ===================================================

  const clearCart = useCallback(
    () => {

      setCart([]);
    },
    []
  );

  // ===================================================
  // TOTAL QUANTITY ACROSS ALL PRODUCTS
  //
  // Example:
  //
  // Vanilla: 5
  // Chocolate: 10
  //
  // cartCount = 15
  //
  // Existing navbar cart count preserved.
  // ===================================================

  const cartCount = useMemo(() => {

    return cart.reduce(
      (total, item) =>

        total +
        Number(item.quantity),

      0
    );

  }, [cart]);

  // ===================================================
  // UPDATED: TOTAL PRICE ACROSS ALL PRODUCTS
  //
  // Calculate using the stored flavour-specific
  // selling price for each cart line.
  //
  // Integer cents prevent common floating-point
  // rounding errors.
  //
  // Formula:
  //
  // Quantity x Individual Flavour Unit Price
  //
  // Do not use a shared price for all flavours.
  //
  // Cart.jsx and Checkout.jsx remain responsible
  // for verifying the latest catalogue prices.
  // ===================================================

  const cartTotal = useMemo(() => {

    let totalCents = 0;

    for (const item of cart) {
      const lineTotal =
        calculateLineTotalCents(
          item.price,
          item.quantity
        );

      if (
        lineTotal === null ||
        !Number.isSafeInteger(
          totalCents + lineTotal
        )
      ) {
        return NaN;
      }

      totalCents += lineTotal;
    }

    return totalCents / 100;

  }, [cart]);

  // ===================================================
  // NUMBER OF DISTINCT CART LINES
  //
  // Example:
  //
  // Ice Cream Cup - Vanilla
  // Ice Cream Cup - Chocolate
  // Ice Cream Cup - Fruit & Nut
  //
  // cartItemCount = 3
  //
  // Regardless of the selected quantities.
  // ===================================================

  const cartItemCount = useMemo(() => {

    return cart.length;

  }, [cart]);

  // ===================================================
  // DETERMINE WHETHER CART IS EMPTY
  // ===================================================

  const isCartEmpty =
    cart.length === 0;

  // ===================================================
  // CART CONTEXT VALUE
  //
  // All existing exports are preserved.
  //
  // Existing components can continue using:
  //
  // cart
  // items
  // addToCart
  // updateQuantity
  // increaseQuantity
  // decreaseQuantity
  // removeFromCart
  // clearCart
  // cartCount
  // cartTotal
  // cartItemCount
  // isCartEmpty
  //
  // No existing context methods removed.
  // ===================================================

  const value = useMemo(
    () => ({

      cart,

      // Alternative name for existing components.

      items: cart,

      addToCart,

      updateQuantity,

      increaseQuantity,

      decreaseQuantity,

      removeFromCart,

      clearCart,

      cartCount,

      cartTotal,

      cartItemCount,

      isCartEmpty,
    }),

    [
      cart,

      addToCart,

      updateQuantity,

      increaseQuantity,

      decreaseQuantity,

      removeFromCart,

      clearCart,

      cartCount,

      cartTotal,

      cartItemCount,

      isCartEmpty,
    ]
  );

  // ===================================================
  // CART CONTEXT PROVIDER
  //
  // Only one Context Provider is required.
  //
  // The unnecessary provider previously placed
  // after clearCart() has been removed.
  // ===================================================

  return (
    <CartContext.Provider value={value}>

      {children}

    </CartContext.Provider>
  );
}

// =====================================================
// CUSTOM HOOK TO ACCESS THE CART
//
// Existing functionality preserved.
//
// Can be used in:
//
// Home.jsx
// Shop.jsx
// ProductDetails.jsx
// Navbar.jsx
// Cart.jsx
// Checkout.jsx
//
// Example:
//
// const {
//   cart,
//   addToCart,
//   cartCount,
//   cartTotal
// } = useCart();
// =====================================================

export function useCart() {
  const context =
    useContext(CartContext);

  if (context === null) {
    throw new Error(
      "useCart must be used inside CartProvider"
    );
  }

  return context;
}
