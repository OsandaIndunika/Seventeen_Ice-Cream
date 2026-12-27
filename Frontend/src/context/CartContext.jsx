import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

// =====================================================
// CART CONTEXT
//
// CartContext remains the single source of normal
// website shopping cart information.
//
// NEW:
//
// Verified conversational chatbot selections can
// now be synchronized with the website cart.
//
// Existing website shopping cart operations remain
// unchanged.
// =====================================================

const CartContext = createContext(null);

const CART_KEY = "seventeen_cart";

// =====================================================
// EXISTING NORMALIZE PRODUCT ID
// =====================================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// =====================================================
// EXISTING NORMALIZE PRODUCT FLAVOUR
//
// Existing yoghurt compatibility preserved:
//
// Original / Plain / Yoghurt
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
// EXISTING NORMALIZE CART QUANTITY
//
// Only valid whole numbers are accepted.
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

  const amount =
    Number(value);

  return Number.isSafeInteger(amount)

    ? amount

    : null;
}

// =====================================================
// EXISTING WHOLESALE PRICE VALIDATION
//
// Prices are supplied by components that retrieve
// current approved wholesale catalogue prices.
//
// Authoritative database price source:
//
// public.wholesale_price_catalog.unit_price
//
// No hardcoded product prices.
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

    Math.abs(
      amount * 100 - cents
    ) < 0.0001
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
// EXISTING CALCULATE LINE TOTAL IN CENTS
// =====================================================

function calculateLineTotalCents(
  price,

  quantity
) {
  const cents =
    priceToCents(price);

  const amount =
    normalizeQuantity(quantity);

  if (
    cents === null ||

    amount === null ||

    amount < 1
  ) {
    return null;
  }

  const total =
    cents * amount;

  return Number.isSafeInteger(total)

    ? total

    : null;
}

// =====================================================
// EXISTING CALCULATE TOTAL CART QUANTITY
// =====================================================

function calculateCartQuantity(items) {
  if (!Array.isArray(items)) {
    return null;
  }

  let total = 0;

  for (const item of items) {
    const quantity =
      normalizeQuantity(
        item.quantity
      );

    if (
      quantity === null ||

      quantity < 1
    ) {
      return null;
    }

    const nextTotal =
      total + quantity;

    if (
      !Number.isSafeInteger(nextTotal)
    ) {
      return null;
    }

    total = nextTotal;
  }

  return total;
}

// =====================================================
// EXISTING CALCULATE TOTAL CART AMOUNT
//
// Each product/flavour line uses its own price.
// All calculations use integer cents.
// =====================================================

function calculateCartTotalCents(items) {
  if (!Array.isArray(items)) {
    return null;
  }

  let totalCents = 0;

  for (const item of items) {
    const lineTotal =
      calculateLineTotalCents(
        item.price,

        item.quantity
      );

    if (lineTotal === null) {
      return null;
    }

    const nextTotal =
      totalCents + lineTotal;

    if (
      !Number.isSafeInteger(nextTotal)
    ) {
      return null;
    }

    totalCents = nextTotal;
  }

  return totalCents;
}

// =====================================================
// NEW: GET CHATBOT-SYNCHRONIZED QUANTITY
//
// Example:
//
// quantity: 15
// chatbotQuantity: 10
//
// This means:
//
// Manually added website quantity = 5
// Chatbot synchronized quantity   = 10
// Total displayed quantity        = 15
//
// Old cart items without chatbotQuantity are treated
// as normal website cart items.
// =====================================================

function getChatbotQuantity(item) {
  const totalQuantity =
    normalizeQuantity(
      item?.quantity
    );

  const chatbotQuantity =
    normalizeQuantity(
      item?.chatbotQuantity
    );

  if (
    totalQuantity === null ||

    totalQuantity < 1 ||

    chatbotQuantity === null ||

    chatbotQuantity < 0 ||

    chatbotQuantity > totalQuantity
  ) {
    return 0;
  }

  return chatbotQuantity;
}

// =====================================================
// NEW: GET MANUALLY ADDED WEBSITE QUANTITY
// =====================================================

function getManualQuantity(item) {
  const totalQuantity =
    normalizeQuantity(
      item?.quantity
    );

  if (
    totalQuantity === null ||

    totalQuantity < 1
  ) {
    return 0;
  }

  return (
    totalQuantity -

    getChatbotQuantity(item)
  );
}

// =====================================================
// NEW: SET CART QUANTITY AND SOURCE INFORMATION
//
// Preserve the existing cart item structure.
//
// chatbotQuantity is stored only when chatbot
// quantities are present.
// =====================================================

function setCartItemQuantity(
  item,

  quantity,

  chatbotQuantity = 0
) {
  const amount =
    normalizeQuantity(quantity);

  const importedAmount =
    normalizeQuantity(chatbotQuantity);

  if (
    !item ||

    amount === null ||

    amount < 1 ||

    importedAmount === null ||

    importedAmount < 0 ||

    importedAmount > amount ||

    calculateLineTotalCents(
      item.price,

      amount
    ) === null
  ) {
    return null;
  }

  const nextItem = {
    ...item,

    quantity:
      amount,
  };

  if (importedAmount > 0) {
    nextItem.chatbotQuantity =
      importedAmount;

  } else {
    delete nextItem.chatbotQuantity;
  }

  return nextItem;
}

// =====================================================
// UPDATED: VALIDATE COMPLETE CART
//
// Prevent invalid cart updates.
//
// Validates:
//
// - Total quantity across all products.
// - Individual product line totals.
// - Combined cart total.
// - Chatbot-synchronized quantity.
//
// Wholesale minimum validation remains controlled
// by existing Cart.jsx, Checkout.jsx and backend.
// =====================================================

function isValidCart(items) {
  if (
    !Array.isArray(items) ||

    calculateCartQuantity(items) === null ||

    calculateCartTotalCents(items) === null
  ) {
    return false;
  }

  const seen =
    new Set();

  for (const item of items) {
    if (
      !item ||

      typeof item !== "object" ||

      !item.id ||

      seen.has(item.id)
    ) {
      return false;
    }

    seen.add(item.id);

    if (
      item.chatbotQuantity !== undefined
    ) {
      const importedAmount =
        normalizeQuantity(
          item.chatbotQuantity
        );

      if (
        importedAmount === null ||

        importedAmount < 0 ||

        importedAmount >
          item.quantity
      ) {
        return false;
      }
    }
  }

  return true;
}

// =====================================================
// EXISTING CREATE UNIQUE CART ITEM ID
//
// Each product and flavour combination has its own
// separate cart item.
//
// Existing cart ID format preserved.
//
// Examples:
//
// ice-cream-cup-vanilla
// ice-cream-cup-chocolate
// 1l-tub-vanilla
// 2l-tub-vanilla
// =====================================================

function getCartItemId(product) {
  if (
    !product ||

    typeof product !== "object" ||

    Array.isArray(product)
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

  if (normalizedFlavour) {
    return (
      `${normalizedProductId}-` +

      `${normalizedFlavour}`
    );
  }

  // Preserve compatibility with existing products
  // without a separate flavour.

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
// UPDATED: NORMALIZE SAVED CART ITEMS AND NEW PRODUCTS
//
// Existing product structure preserved:
//
// id
// productId
// name
// size
// unit
// selectedFlavour
// flavour
// price
// unitPrice
// image
// quantity
//
// NEW OPTIONAL FIELD:
//
// chatbotQuantity
//
// Existing normal Add to Cart operations do not
// automatically import chatbot source information.
// =====================================================

function normalizeCartItem(
  product,

  quantity,

  {
    preserveChatbotQuantity = false,
  } = {}
) {
  if (
    !product ||

    typeof product !== "object" ||

    Array.isArray(product)
  ) {
    return null;
  }

  const id =
    getCartItemId(product);

  const originalProductId =
    product.productId ??

    product.id;

  const amount =
    normalizeQuantity(quantity);

  // Prefer the current catalogue wholesale unit price.

  const rawPrice =
    product.unitPrice ??

    product.price;

  if (
    id === null ||

    !normalizeProductId(
      originalProductId
    ) ||

    amount === null ||

    amount < 1 ||

    !validPrice(rawPrice)
  ) {
    return null;
  }

  const price =
    Number(rawPrice);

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

  const normalizedItem = {

    // Existing unique cart item ID.

    id,

    // Original product ID used by Spring Boot.

    productId:
      String(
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

    // Preserve both flavour fields.

    selectedFlavour,

    flavour:
      selectedFlavour,

    // Preserve both selling price fields.

    price,

    unitPrice:
      price,

    // Preserve image compatibility.

    image:
      product.image ??

      product.imageUrl ??

      "",

    quantity:
      amount,
  };

  // ===================================================
  // NEW: RESTORE PREVIOUSLY SYNCHRONIZED QUANTITY
  //
  // Used when restoring the saved website cart.
  // ===================================================

  if (
    preserveChatbotQuantity
  ) {
    const importedAmount =
      getChatbotQuantity({
        ...product,

        quantity:
          amount,
      });

    if (importedAmount > 0) {
      normalizedItem.chatbotQuantity =
        importedAmount;
    }
  }

  return normalizedItem;
}

// =====================================================
// UPDATED: MERGE PRODUCT INTO EXISTING CART
//
// Used by:
//
// - Previously saved cart normalization.
// - Normal Add to Cart.
//
// Same product and flavour:
//
// Increase quantity and use the latest supplied price.
//
// Different product or flavour:
//
// Create a separate cart entry.
//
// NEW:
//
// Preserve separately tracked chatbot quantities.
// =====================================================

function mergeCartItem(
  existingCart,

  newItem
) {
  if (
    !Array.isArray(existingCart) ||

    !newItem
  ) {
    return null;
  }

  const existing =
    existingCart.find(
      (item) =>
        item.id === newItem.id
    );

  // ===================================================
  // DIFFERENT PRODUCT OR FLAVOUR
  // ===================================================

  if (!existing) {
    const nextCart = [
      ...existingCart,

      newItem,
    ];

    return isValidCart(nextCart)

      ? nextCart

      : null;
  }

  // ===================================================
  // SAME PRODUCT AND SAME FLAVOUR
  // ===================================================

  const combinedQuantity =
    existing.quantity +

    newItem.quantity;

  const combinedChatbotQuantity =
    getChatbotQuantity(existing) +

    getChatbotQuantity(newItem);

  if (
    !Number.isSafeInteger(
      combinedQuantity
    ) ||

    !Number.isSafeInteger(
      combinedChatbotQuantity
    ) ||

    combinedQuantity < 1 ||

    calculateLineTotalCents(
      newItem.price,

      combinedQuantity
    ) === null
  ) {
    return null;
  }

  const mergedItem =
    setCartItemQuantity(

      {
        ...existing,

        ...newItem,

        price:
          newItem.price,

        unitPrice:
          newItem.unitPrice,
      },

      combinedQuantity,

      combinedChatbotQuantity
    );

  if (!mergedItem) {
    return null;
  }

  const nextCart =
    existingCart.map(
      (item) =>

        item.id === newItem.id

          ? mergedItem

          : item
    );

  return isValidCart(nextCart)

    ? nextCart

    : null;
}

// =====================================================
// NEW: VALIDATE AND NORMALIZE CHATBOT SELECTION
//
// Expected chatbot product:
//
// {
//   productId: "2l-tub",
//   productName: "2L Ice Cream Tub",
//   flavour: "Vanilla",
//   quantity: 10,
//   unitPrice: 824,
//   subtotal: 8240
// }
//
// Converts the verified chatbot selection into the
// existing website cart item format.
//
// IMPORTANT:
//
// Duplicate product/flavour entries are rejected
// because useChatbot.js has already merged them.
//
// Do not merge the chatbot selection a second time.
// =====================================================

function normalizeChatbotSelection(items) {
  if (!Array.isArray(items)) {
    return null;
  }

  const seen =
    new Set();

  const normalized =
    [];

  for (const item of items) {
    if (
      !item ||

      typeof item !== "object" ||

      Array.isArray(item)
    ) {
      return null;
    }

    const productId =
      item.productId;

    const flavour =
      String(
        item.selectedFlavour ??

        item.flavour ??

        ""
      ).trim();

    const quantity =
      normalizeQuantity(
        item.quantity
      );

    const rawPrice =
      item.unitPrice ??

      item.price;

    // ===============================================
    // REQUIRE VERIFIED PRODUCT ID
    // ===============================================

    if (
      (
        typeof productId !== "string" &&

        typeof productId !== "number"
      ) ||

      (
        typeof productId === "number" &&

        !Number.isFinite(productId)
      ) ||

      !normalizeProductId(productId)
    ) {
      return null;
    }

    // ===============================================
    // REQUIRE VALID FLAVOUR AND QUANTITY
    // ===============================================

    if (
      !flavour ||

      quantity === null ||

      quantity < 1
    ) {
      return null;
    }

    // ===============================================
    // REQUIRE VALID WHOLESALE UNIT PRICE
    // ===============================================

    if (!validPrice(rawPrice)) {
      return null;
    }

    // ===============================================
    // VERIFY BACKEND PRODUCT SUBTOTAL WHEN PROVIDED
    // ===============================================

    const expectedSubtotal =
      calculateLineTotalCents(
        rawPrice,

        quantity
      );

    if (
      expectedSubtotal === null
    ) {
      return null;
    }

    const suppliedSubtotal =
      item.subtotal ??

      item.lineTotal;

    if (
      suppliedSubtotal !== null &&

      suppliedSubtotal !== undefined
    ) {
      const subtotalCents =
        priceToCents(
          suppliedSubtotal
        );

      if (
        subtotalCents === null ||

        subtotalCents !==
          expectedSubtotal
      ) {
        return null;
      }
    }

    // ===============================================
    // CONVERT TO EXISTING WEBSITE CART STRUCTURE
    // ===============================================

    const normalizedItem =
      normalizeCartItem(

        {
          productId,

          name:
            item.productName ??

            item.name ??

            "Ice Cream",

          size:
            item.size ?? "",

          unit:
            item.unit ?? "unit",

          selectedFlavour:
            flavour,

          flavour,

          price:
            rawPrice,

          unitPrice:
            rawPrice,

          image:
            item.image ??

            item.imageUrl ??

            "",
        },

        quantity
      );

    if (!normalizedItem) {
      return null;
    }

    // ===============================================
    // STRICT DUPLICATE PROTECTION
    // ===============================================

    if (
      seen.has(
        normalizedItem.id
      )
    ) {
      return null;
    }

    seen.add(
      normalizedItem.id
    );

    normalized.push(
      normalizedItem
    );
  }

  return isValidCart(normalized)

    ? normalized

    : null;
}

// =====================================================
// NEW: PREPARE BASE WEBSITE CART QUANTITIES
//
// useChatbot.js may receive existing website cart
// products when a conversational cart is first started.
//
// These products must not be counted twice when
// synchronizing the chatbot selection back into
// CartContext.
//
// Example:
//
// Initial website cart: 5 Vanilla tubs.
//
// Chatbot complete selection: 10 Vanilla tubs.
//
// Base website quantity: 5
// Newly contributed chatbot quantity: 5
// Final website quantity: 10
//
// Only product IDs, flavours and quantities are
// required for the initial website cart snapshot.
// =====================================================

function prepareBaseQuantityMap(items) {
  if (!Array.isArray(items)) {
    return null;
  }

  const result =
    new Map();

  for (const item of items) {
    if (
      !item ||

      typeof item !== "object" ||

      Array.isArray(item)
    ) {
      return null;
    }

    const id =
      getCartItemId(item);

    const quantity =
      normalizeQuantity(
        item.quantity
      );

    if (
      !id ||

      quantity === null ||

      quantity < 1
    ) {
      return null;
    }

    const combinedQuantity =
      (
        result.get(id) ?? 0
      ) +

      quantity;

    if (
      !Number.isSafeInteger(
        combinedQuantity
      )
    ) {
      return null;
    }

    result.set(
      id,

      combinedQuantity
    );
  }

  return result;
}

// =====================================================
// NEW: PRESERVE PRODUCT DISPLAY INFORMATION
//
// Chatbot validation responses may not contain
// product images or every normal catalogue field.
//
// Preserve existing website product information
// when the chatbot does not supply it.
// =====================================================

function combineChatbotProductInformation(
  existingItem,

  chatbotItem
) {
  if (!existingItem) {
    return {
      ...chatbotItem,
    };
  }

  return {
    ...existingItem,

    ...chatbotItem,

    name:

      chatbotItem.name &&
      chatbotItem.name !== "Ice Cream"

        ? chatbotItem.name

        : existingItem.name ||
          chatbotItem.name,

    size:
      chatbotItem.size ||

      existingItem.size ||

      "",

    unit:
      existingItem.unit ||

      chatbotItem.unit ||

      "unit",

    image:
      chatbotItem.image ||

      existingItem.image ||

      "",

    // Latest supplied verified wholesale price.

    price:
      chatbotItem.price,

    unitPrice:
      chatbotItem.unitPrice,
  };
}

// =====================================================
// NEW: BUILD SYNCHRONIZED WEBSITE CART
//
// Synchronization is based on a complete snapshot.
//
// Do not add the entire same chatbot quantity again
// whenever View Cart is clicked.
//
// Existing imported quantities are replaced with the
// current verified conversational quantities.
//
// Existing manually added website quantities are
// preserved.
//
// Optional baseQuantityMap prevents rebuilding the
// website cart from double-counting products that
// were originally supplied as chatbot context.
// =====================================================

function buildSynchronizedCart(
  currentCart,

  chatbotItems,

  baseQuantityMap = null
) {
  if (
    !Array.isArray(currentCart) ||

    !Array.isArray(chatbotItems)
  ) {
    return null;
  }

  const chatbotItemMap =
    new Map(
      chatbotItems.map(
        (item) => [
          item.id,

          item,
        ]
      )
    );

  const nextCart =
    [];

  // ===================================================
  // UPDATE EXISTING WEBSITE CART ENTRIES
  // ===================================================

  for (const existingItem of currentCart) {

    const manualQuantity =
      getManualQuantity(
        existingItem
      );

    const matchingChatbotItem =
      chatbotItemMap.get(
        existingItem.id
      );

    // ===============================================
    // PRODUCT NO LONGER IN CHATBOT SELECTION
    //
    // Preserve manually added quantities.
    //
    // Remove only the previously synchronized
    // chatbot contribution.
    // ===============================================

    if (!matchingChatbotItem) {
      if (manualQuantity > 0) {
        const updatedItem =
          setCartItemQuantity(
            existingItem,

            manualQuantity,

            0
          );

        if (!updatedItem) {
          return null;
        }

        nextCart.push(
          updatedItem
        );
      }

      continue;
    }

    // ===============================================
    // DETERMINE CHATBOT CONTRIBUTION
    //
    // With a supplied baseline:
    //
    // Subtract only the initial website quantity
    // already represented in the chatbot snapshot.
    //
    // Without a baseline:
    //
    // Conservatively treat overlapping manual
    // quantities as represented in the chatbot's
    // complete selection.
    //
    // This avoids blindly doubling overlapping
    // product quantities.
    // ===============================================

    const representedWebsiteQuantity =

      baseQuantityMap !== null

        ? (
            baseQuantityMap.get(
              existingItem.id
            ) ?? 0
          )

        : manualQuantity;

    const importedQuantity =
      Math.max(
        0,

        matchingChatbotItem.quantity -

          representedWebsiteQuantity
      );

    const combinedQuantity =
      manualQuantity +

      importedQuantity;

    if (
      !Number.isSafeInteger(
        combinedQuantity
      )
    ) {
      return null;
    }

    // ===============================================
    // UPDATE EXISTING PRODUCT
    // ===============================================

    if (combinedQuantity > 0) {
      const combinedProduct =
        combineChatbotProductInformation(
          existingItem,

          matchingChatbotItem
        );

      const synchronizedItem =
        setCartItemQuantity(

          combinedProduct,

          combinedQuantity,

          importedQuantity
        );

      if (!synchronizedItem) {
        return null;
      }

      nextCart.push(
        synchronizedItem
      );
    }

    // This product has already been handled.

    chatbotItemMap.delete(
      existingItem.id
    );
  }

  // ===================================================
  // ADD NEW CHATBOT PRODUCT / FLAVOUR ENTRIES
  // ===================================================

  for (
    const chatbotItem of chatbotItemMap.values()
  ) {
    const representedWebsiteQuantity =

      baseQuantityMap !== null

        ? (
            baseQuantityMap.get(
              chatbotItem.id
            ) ?? 0
          )

        : 0;

    const importedQuantity =
      Math.max(
        0,

        chatbotItem.quantity -

          representedWebsiteQuantity
      );

    if (importedQuantity === 0) {
      continue;
    }

    const synchronizedItem =
      setCartItemQuantity(

        chatbotItem,

        importedQuantity,

        importedQuantity
      );

    if (!synchronizedItem) {
      return null;
    }

    nextCart.push(
      synchronizedItem
    );
  }

  // ===================================================
  // VALIDATE COMPLETE SYNCHRONIZED CART
  //
  // Do not commit partially synchronized results.
  // ===================================================

  return isValidCart(nextCart)

    ? nextCart

    : null;
}

// =====================================================
// UPDATED: READ PREVIOUSLY SAVED CART
//
// Existing localStorage key preserved:
//
// seventeen_cart
//
// Previously saved normal cart items remain compatible.
//
// NEW:
//
// Restore chatbotQuantity so that refreshing the
// webpage does not lose synchronization information.
//
// Duplicate product/flavour entries are still merged.
// =====================================================

function readCart() {
  try {

    const saved =
      JSON.parse(
        localStorage.getItem(CART_KEY) ||

        "[]"
      );

    if (!Array.isArray(saved)) {
      return [];
    }

    let normalized =
      [];

    for (const item of saved) {
      if (
        !item ||

        typeof item !== "object" ||

        Array.isArray(item)
      ) {
        continue;
      }

      const cartItem =
        normalizeCartItem(

          item,

          item.quantity,

          {
            preserveChatbotQuantity:
              true,
          }
        );

      if (!cartItem) {
        continue;
      }

      // Apply existing product/flavour merging rules.

      const nextCart =
        mergeCartItem(
          normalized,

          cartItem
        );

      if (nextCart === null) {

        // Skip invalid entries that would cause
        // unsafe quantities or cart totals.

        continue;
      }

      normalized =
        nextCart;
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
//
// Existing website shopping cart provider.
//
// Shop.jsx
// ProductDetails.jsx
// Navbar.jsx
// Cart.jsx
// Checkout.jsx
//
// NEW:
//
// ChatbotWidget.jsx can now synchronize its verified
// conversational product selection into this provider.
// =====================================================

export function CartProvider({
  children,
}) {

  // ===================================================
  // EXISTING CART STATE
  // ===================================================

  const [cart, setCart] =
    useState(readCart);

  // ===================================================
  // CURRENT CART REFERENCE
  //
  // Maintain the latest cart immediately.
  //
  // React state updates may be batched.
  // ===================================================

  const cartRef =
    useRef(cart);

  // ===================================================
  // COMMIT CART UPDATE
  //
  // All cart changes pass through this function.
  // ===================================================

  const commitCart =
    useCallback(

      (nextCart) => {

        if (!isValidCart(nextCart)) {
          return false;
        }

        // Update reference immediately.

        cartRef.current =
          nextCart;

        // Update React state and all cart consumers.

        setCart(nextCart);

        return true;
      },

      []
    );

  // ===================================================
  // EXISTING SAVE CART TO LOCAL STORAGE
  //
  // Existing persistence behavior preserved.
  //
  // Chatbot synchronization information is saved
  // together with the existing cart items.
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
  // EXISTING ADD PRODUCT TO CART
  //
  // Existing signature preserved:
  //
  // addToCart(product, quantity)
  //
  // Normal website additions remain independent
  // from previously synchronized chatbot quantities.
  // ===================================================

  const addToCart =
    useCallback(

      (product, quantity = 1) => {

        // =============================================
        // VALIDATE PRODUCT
        // =============================================

        if (
          !product ||

          typeof product !== "object" ||

          Array.isArray(product)
        ) {
          return {
            success: false,

            message:
              "Invalid product information.",
          };
        }

        // =============================================
        // VALIDATE QUANTITY
        // =============================================

        const amount =
          normalizeQuantity(quantity);

        if (
          amount === null ||

          amount < 1
        ) {
          return {
            success: false,

            message:
              "Please enter a valid positive whole-number quantity.",
          };
        }

        // =============================================
        // VALIDATE WHOLESALE PRICE
        // =============================================

        const rawPrice =
          product.unitPrice ??

          product.price;

        if (!validPrice(rawPrice)) {
          return {
            success: false,

            message:
              "The current wholesale price is unavailable or invalid.",
          };
        }

        // =============================================
        // NORMALIZE CART ITEM
        //
        // Normal website additions do not receive
        // chatbotQuantity.
        // =============================================

        const newItem =
          normalizeCartItem(
            product,

            amount
          );

        if (!newItem) {
          return {
            success: false,

            message:
              "The selected product, quantity or price could not be validated.",
          };
        }

        // =============================================
        // RETRIEVE LATEST CART
        // =============================================

        const currentCart =
          cartRef.current;

        // =============================================
        // MERGE OR ADD PRODUCT / FLAVOUR
        // =============================================

        const nextCart =
          mergeCartItem(
            currentCart,

            newItem
          );

        if (nextCart === null) {
          return {
            success: false,

            message:
              "The selected quantity or total shopping cart amount is too large.",
          };
        }

        // =============================================
        // COMMIT UPDATED CART
        // =============================================

        const committed =
          commitCart(nextCart);

        if (!committed) {
          return {
            success: false,

            message:
              "Unable to update the shopping cart.",
          };
        }

        return {
          success: true,
        };
      },

      [commitCart]
    );

  // ===================================================
  // NEW: SYNCHRONIZE VERIFIED CHATBOT CART
  //
  // Called by ChatbotWidget.jsx when the customer
  // clicks View Cart.
  //
  // Usage:
  //
  // syncChatbotCart(verifiedSelection.items)
  //
  // Optional:
  //
  // syncChatbotCart(verifiedSelection.items, {
  //   baseItems: initialWebsiteCartItems
  // })
  //
  // Features:
  //
  // 1. Accepts the complete verified chatbot selection.
  // 2. Converts chatbot fields to website cart fields.
  // 3. Uses the existing product/flavour cart IDs.
  // 4. Prevents repeated synchronization from
  //    doubling product quantities.
  // 5. Preserves manually selected website products.
  // 6. Uses verified wholesale unit prices.
  // 7. Updates React state and localStorage.
  //
  // Does not create or submit wholesale orders.
  // ===================================================

  const syncChatbotCart =
    useCallback(

      (
        items,

        {
          baseItems,
        } = {}
      ) => {

        // =============================================
        // VALIDATE COMPLETE CHATBOT SELECTION
        // =============================================

        const normalizedItems =
          normalizeChatbotSelection(
            items
          );

        if (normalizedItems === null) {
          return {
            success: false,

            message:
              "The chatbot product selection contains invalid products, quantities, prices or duplicate entries.",
          };
        }

        // =============================================
        // VALIDATE OPTIONAL WEBSITE CART BASELINE
        //
        // An empty array explicitly indicates that the
        // chatbot started without website cart items.
        //
        // Undefined retains conservative overlap
        // protection for existing callers.
        // =============================================

        let baseQuantityMap =
          null;

        if (
          baseItems !== undefined
        ) {
          baseQuantityMap =
            prepareBaseQuantityMap(
              baseItems
            );

          if (
            baseQuantityMap === null
          ) {
            return {
              success: false,

              message:
                "The initial website cart information is invalid.",
            };
          }
        }

        // =============================================
        // GET LATEST WEBSITE CART
        // =============================================

        const currentCart =
          cartRef.current;

        // =============================================
        // BUILD COMPLETE SYNCHRONIZED CART
        //
        // Never call addToCart repeatedly for the
        // complete chatbot selection.
        //
        // This would cause quantity duplication.
        // =============================================

        const nextCart =
          buildSynchronizedCart(

            currentCart,

            normalizedItems,

            baseQuantityMap
          );

        if (
          nextCart === null
        ) {
          return {
            success: false,

            message:
              "Unable to synchronize the selected products because the resulting cart is invalid or too large.",
          };
        }

        // =============================================
        // COMMIT COMPLETE CART
        // =============================================

        const committed =
          commitCart(nextCart);

        if (!committed) {
          return {
            success: false,

            message:
              "Unable to update the website shopping cart.",
          };
        }

        // =============================================
        // RETURN SYNCHRONIZATION SUCCESS
        //
        // ChatbotWidget.jsx can navigate to /cart
        // after receiving this success response.
        // =============================================

        return {
          success: true,

          cart:
            nextCart,

          cartItemCount:
            nextCart.length,

          cartCount:
            calculateCartQuantity(
              nextCart
            ),

          cartTotal:
            calculateCartTotalCents(
              nextCart
            ) / 100,
        };
      },

      [commitCart]
    );

  // ===================================================
  // NEW: REMOVE SYNCHRONIZED CHATBOT QUANTITIES
  //
  // Removes only the chatbot contribution to the
  // normal website cart.
  //
  // Existing manually added website quantities remain.
  //
  // Example:
  //
  // Manual website quantity: 5
  // Chatbot quantity:        10
  // Total cart quantity:     15
  //
  // After removeSyncedChatbotItems():
  //
  // Remaining website quantity: 5
  //
  // Intended for coordinated cleanup after a verified
  // order or explicit chatbot cart removal.
  //
  // This does not itself confirm that an order
  // has been created.
  // ===================================================

  const removeSyncedChatbotItems =
    useCallback(

      () => {

        const currentCart =
          cartRef.current;

        const nextCart =
          [];

        for (const item of currentCart) {

          const manualQuantity =
            getManualQuantity(
              item
            );

          if (manualQuantity <= 0) {
            continue;
          }

          const remainingItem =
            setCartItemQuantity(

              item,

              manualQuantity,

              0
            );

          if (!remainingItem) {
            return {
              success: false,

              message:
                "Unable to remove synchronized chatbot products.",
            };
          }

          nextCart.push(
            remainingItem
          );
        }

        const committed =
          commitCart(nextCart);

        if (!committed) {
          return {
            success: false,

            message:
              "Unable to update the shopping cart.",
          };
        }

        return {
          success: true,

          cart:
            nextCart,
        };
      },

      [commitCart]
    );

  // ===================================================
  // UPDATED: UPDATE QUANTITY OF SPECIFIC CART ITEM
  //
  // Existing signature preserved:
  //
  // updateQuantity(id, quantity)
  //
  // Zero or negative quantities remove the item.
  //
  // NEW:
  //
  // Increasing a quantity through the website adds
  // manual website units.
  //
  // Decreasing a quantity removes previously imported
  // chatbot units first, then manually added units.
  //
  // This keeps source quantities consistent.
  // ===================================================

  const updateQuantity =
    useCallback(

      (id, quantity) => {

        const amount =
          normalizeQuantity(quantity);

        if (amount === null) {
          return;
        }

        const currentCart =
          cartRef.current;

        const existing =
          currentCart.find(
            (item) =>

              String(item.id) ===

              String(id)
          );

        if (!existing) {
          return;
        }

        // =============================================
        // REMOVE ITEM IF QUANTITY IS ZERO OR NEGATIVE
        // =============================================

        if (amount <= 0) {
          const nextCart =
            currentCart.filter(
              (item) =>

                String(item.id) !==

                String(id)
            );

          commitCart(nextCart);

          return;
        }

        // =============================================
        // VALIDATE NEW LINE TOTAL
        // =============================================

        if (
          calculateLineTotalCents(
            existing.price,

            amount
          ) === null
        ) {
          return;
        }

        // =============================================
        // PRESERVE SOURCE QUANTITY INFORMATION
        // =============================================

        const previousChatbotQuantity =
          getChatbotQuantity(existing);

        const previousQuantity =
          existing.quantity;

        const decreasedQuantity =
          Math.max(
            0,

            previousQuantity -

              amount
          );

        const nextChatbotQuantity =
          Math.max(
            0,

            previousChatbotQuantity -

              decreasedQuantity
          );

        const updatedItem =
          setCartItemQuantity(

            existing,

            amount,

            nextChatbotQuantity
          );

        if (!updatedItem) {
          return;
        }

        // =============================================
        // UPDATE SELECTED CART ITEM
        // =============================================

        const nextCart =
          currentCart.map(
            (item) =>

              String(item.id) ===
                String(id)

                ? updatedItem

                : item
          );

        // Validate complete cart before updating.

        commitCart(nextCart);
      },

      [commitCart]
    );

  // ===================================================
  // EXISTING INCREASE QUANTITY BY ONE
  //
  // Existing signature preserved:
  //
  // increaseQuantity(id)
  // ===================================================

  const increaseQuantity =
    useCallback(

      (id) => {

        const currentCart =
          cartRef.current;

        const existing =
          currentCart.find(
            (item) =>

              String(item.id) ===

              String(id)
          );

        if (!existing) {
          return;
        }

        const amount =
          existing.quantity + 1;

        if (
          !Number.isSafeInteger(amount) ||

          calculateLineTotalCents(
            existing.price,

            amount
          ) === null
        ) {
          return;
        }

        // Reuse existing quantity update logic.

        updateQuantity(
          id,

          amount
        );
      },

      [updateQuantity]
    );

  // ===================================================
  // EXISTING DECREASE QUANTITY BY ONE
  //
  // Existing signature preserved:
  //
  // decreaseQuantity(id)
  //
  // Automatically removes the cart item when its
  // quantity becomes zero.
  // ===================================================

  const decreaseQuantity =
    useCallback(

      (id) => {

        const currentCart =
          cartRef.current;

        const existing =
          currentCart.find(
            (item) =>

              String(item.id) ===

              String(id)
          );

        if (!existing) {
          return;
        }

        const amount =
          existing.quantity - 1;

        updateQuantity(
          id,

          amount
        );
      },

      [updateQuantity]
    );

  // ===================================================
  // EXISTING REMOVE ONE PRODUCT / FLAVOUR COMBINATION
  //
  // Existing function signature preserved:
  //
  // removeFromCart(id)
  //
  // Removing Chocolate does not remove Vanilla
  // or Fruit & Nut.
  //
  // Both manual and synchronized quantities for
  // that particular product/flavour are removed.
  // ===================================================

  const removeFromCart =
    useCallback(

      (id) => {

        const currentCart =
          cartRef.current;

        const nextCart =
          currentCart.filter(
            (item) =>

              String(item.id) !==

              String(id)
          );

        if (
          nextCart.length ===
            currentCart.length
        ) {
          return;
        }

        commitCart(nextCart);
      },

      [commitCart]
    );

  // ===================================================
  // EXISTING CLEAR ALL CART ITEMS
  //
  // Existing signature preserved:
  //
  // clearCart()
  //
  // Used when:
  //
  // - Customer clears the normal website shopping cart.
  // - Existing website checkout successfully creates
  //   an order.
  //
  // NEW:
  //
  // Clearing the cart also removes chatbot source
  // tracking because it is stored on the cart items.
  // ===================================================

  const clearCart =
    useCallback(

      () => {

        commitCart([]);

      },

      [commitCart]
    );

  // ===================================================
  // EXISTING TOTAL QUANTITY ACROSS ALL PRODUCTS
  //
  // Includes manual and synchronized chatbot units.
  //
  // Existing Navbar badge behavior preserved.
  // ===================================================

  const cartCount =
    useMemo(() => {

      const quantity =
        calculateCartQuantity(cart);

      return quantity === null

        ? NaN

        : quantity;

    }, [cart]);

  // ===================================================
  // EXISTING TOTAL PRICE ACROSS ALL PRODUCTS
  //
  // Quantity x Individual Flavour Unit Price
  //
  // Uses integer cents.
  //
  // Cart.jsx and Checkout.jsx remain responsible
  // for verifying the latest catalogue prices.
  //
  // The backend validates the final order amount.
  // ===================================================

  const cartTotal =
    useMemo(() => {

      const totalCents =
        calculateCartTotalCents(cart);

      return totalCents === null

        ? NaN

        : totalCents / 100;

    }, [cart]);

  // ===================================================
  // EXISTING NUMBER OF DISTINCT CART LINES
  // ===================================================

  const cartItemCount =
    useMemo(() => {

      return cart.length;

    }, [cart]);

  // ===================================================
  // EXISTING DETERMINE WHETHER CART IS EMPTY
  // ===================================================

  const isCartEmpty =
    cart.length === 0;

  // ===================================================
  // UPDATED CART CONTEXT VALUE
  //
  // ALL EXISTING METHODS PRESERVED:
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
  // NEW METHODS:
  //
  // syncChatbotCart
  // removeSyncedChatbotItems
  //
  // No existing context methods removed.
  // ===================================================

  const value =
    useMemo(

      () => ({

        // =============================================
        // EXISTING CART ITEMS
        // =============================================

        cart,

        // Existing alias.

        items: cart,

        // =============================================
        // EXISTING ADD TO CART
        // =============================================

        addToCart,

        // =============================================
        // NEW CHATBOT CART SYNCHRONIZATION
        // =============================================

        syncChatbotCart,

        removeSyncedChatbotItems,

        // =============================================
        // EXISTING QUANTITY MANAGEMENT
        // =============================================

        updateQuantity,

        increaseQuantity,

        decreaseQuantity,

        // =============================================
        // EXISTING CART REMOVAL
        // =============================================

        removeFromCart,

        clearCart,

        // =============================================
        // EXISTING CART INFORMATION
        // =============================================

        cartCount,

        cartTotal,

        cartItemCount,

        isCartEmpty,
      }),

      [
        cart,

        addToCart,

        syncChatbotCart,

        removeSyncedChatbotItems,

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
  // EXISTING CART CONTEXT PROVIDER
  //
  // Only one global CartProvider is required.
  //
  // All normal website pages continue sharing the
  // same website shopping cart.
  // ===================================================

  return (

    <CartContext.Provider value={value}>

      {children}

    </CartContext.Provider>

  );
}

// =====================================================
// EXISTING CUSTOM HOOK TO ACCESS CART
//
// Can be used in:
//
// Home.jsx
// Shop.jsx
// ProductDetails.jsx
// Navbar.jsx
// Cart.jsx
// Checkout.jsx
// ChatbotWidget.jsx
//
// Example:
//
// const {
//   cart,
//   addToCart,
//   syncChatbotCart,
//   removeSyncedChatbotItems,
//   cartCount,
//   cartTotal,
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