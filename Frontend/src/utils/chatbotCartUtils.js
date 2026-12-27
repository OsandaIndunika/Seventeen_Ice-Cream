// =====================================================
// CHATBOT CART UTILITIES
//
// Seventeen Ice Cream
//
// Handles conversational wholesale product selections.
//
// This file does not:
//
// - Fetch product prices.
// - Create orders.
// - Process payments.
// - Authenticate customers.
// - Modify the normal website shopping cart.
// =====================================================

// =====================================================
// CART LIMITS
// =====================================================

export const MAX_CART_ITEMS = 100;

export const MAX_ORDER_ITEM_QUANTITY = 100000;

// =====================================================
// SUPPORTED CART OPERATIONS
// =====================================================

export const CHATBOT_CART_OPERATIONS = Object.freeze({
  ADD:
    "ADD",

  REPLACE:
    "REPLACE",

  VIEW:
    "VIEW",

  CLEAR:
    "CLEAR",

  EDIT:
    "EDIT",
});

// =====================================================
// VALIDATE PRODUCT QUANTITY
// =====================================================

export function isValidCartQuantity(
  quantity,

  allowZero = false
) {
  if (
    quantity === null ||
    quantity === undefined ||
    quantity === "" ||

    (
      typeof quantity !== "number" &&
      typeof quantity !== "string"
    )
  ) {
    return false;
  }

  const value =
    Number(quantity);

  if (
    !Number.isSafeInteger(value)
  ) {
    return false;
  }

  return (
    value >= (
      allowZero
        ? 0
        : 1
    ) &&

    value <= MAX_ORDER_ITEM_QUANTITY
  );
}

// =====================================================
// NORMALIZE PRODUCT IDENTIFIER
// =====================================================

export function normalizeProductId(value) {
  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return "";
  }

  return String(value).trim();
}

// =====================================================
// NORMALIZE PRODUCT FLAVOUR
// =====================================================

export function normalizeCartFlavour(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .trim()
    .replace(/\s+/g, " ");
}

// =====================================================
// GET PRODUCT / FLAVOUR KEY
//
// Examples:
//
// 2l-tub + Vanilla
// 2l-tub + Chocolate
//
// These remain separate cart entries.
//
// Vanilla and vanilla use the same key.
// =====================================================

export function getSelectionItemKey(item) {
  if (
    !item ||
    typeof item !== "object"
  ) {
    return "";
  }

  const productId =
    normalizeProductId(
      item.productId
    );

  const flavour =
    normalizeCartFlavour(
      item.selectedFlavour ||
      item.flavour
    );

  if (
    !productId ||
    !flavour
  ) {
    return "";
  }

  return JSON.stringify([
    productId,

    flavour.toLowerCase(),
  ]);
}

// =====================================================
// NORMALIZE SINGLE CART ITEM
//
// Only product identifier, flavour and quantity are
// retained.
//
// Do not trust prices supplied by the client.
// =====================================================

export function normalizeSelectionItem(item) {
  if (
    !item ||
    typeof item !== "object"
  ) {
    return null;
  }

  const productId =
    normalizeProductId(
      item.productId
    );

  const flavour =
    normalizeCartFlavour(
      item.selectedFlavour ||
      item.flavour
    );

  const quantity =
    item.quantity;

  if (
    !productId ||
    !flavour ||
    !isValidCartQuantity(quantity)
  ) {
    return null;
  }

  return {
    productId,

    flavour,

    quantity:
      Number(quantity),
  };
}

// =====================================================
// NORMALIZE COMPLETE PRODUCT SELECTION
//
// Invalid items are rejected instead of silently
// disappearing from the requested order.
// =====================================================

export function normalizeSelectionItems(
  items,

  allowEmpty = false
) {
  if (
    !Array.isArray(items)
  ) {
    return null;
  }

  if (
    items.length === 0 &&
    !allowEmpty
  ) {
    return null;
  }

  if (
    items.length > MAX_CART_ITEMS
  ) {
    return null;
  }

  const normalized = [];

  for (const item of items) {
    const result =
      normalizeSelectionItem(item);

    if (!result) {
      return null;
    }

    normalized.push(result);
  }

  return normalized;
}

// =====================================================
// PREPARE CART ITEMS FOR API REQUEST
// =====================================================

export function prepareCartItems(cart) {
  const items =
    normalizeSelectionItems(
      cart,
      true
    );

  if (!items) {
    throw new Error(
      "The cart contains invalid product information."
    );
  }

  return items;
}

// =====================================================
// NEW: MERGE EXISTING AND INCOMING PRODUCT SELECTIONS
//
// Example:
//
// Existing:
// Vanilla 2L x 5
//
// Incoming:
// Chocolate 2L x 3
//
// Result:
// Vanilla 2L x 5
// Chocolate 2L x 3
//
// Adding another Chocolate 2L x 2:
//
// Result:
// Vanilla 2L x 5
// Chocolate 2L x 5
//
// Only quantities are merged.
//
// Prices must be verified again by the backend.
// =====================================================

export function mergeSelectionItems(
  existingItems = [],

  incomingItems = []
) {
  const existing =
    normalizeSelectionItems(
      existingItems,
      true
    );

  const incoming =
    normalizeSelectionItems(
      incomingItems,
      true
    );

  if (
    !existing ||
    !incoming
  ) {
    throw new Error(
      "Invalid product selection."
    );
  }

  const merged =
    new Map();

  for (const item of [
    ...existing,

    ...incoming,
  ]) {
    const key =
      getSelectionItemKey(item);

    if (!key) {
      throw new Error(
        "Unable to identify the selected product."
      );
    }

    const previous =
      merged.get(key);

    const quantity =
      (
        previous?.quantity ?? 0
      ) +

      item.quantity;

    if (
      !isValidCartQuantity(quantity)
    ) {
      throw new Error(
        "The requested quantity exceeds the maximum allowed quantity."
      );
    }

    merged.set(
      key,

      {
        productId:
          previous?.productId ??
          item.productId,

        flavour:
          previous?.flavour ??
          item.flavour,

        quantity,
      }
    );
  }

  const result =
    Array.from(
      merged.values()
    );

  if (
    result.length > MAX_CART_ITEMS
  ) {
    throw new Error(
      "The cart contains too many product/flavour combinations."
    );
  }

  return result;
}

// =====================================================
// UPDATE AN EXISTING PRODUCT QUANTITY
//
// Explicit replacement, not an additive operation.
//
// Intended for future dedicated cart editing controls.
//
// Example:
//
// Chocolate quantity 5 -> 10
//
// This does not automatically validate prices.
// =====================================================

export function updateSelectionItemQuantity(
  items,

  productId,

  flavour,

  quantity
) {
  const normalized =
    normalizeSelectionItems(
      items,
      true
    );

  if (!normalized) {
    throw new Error(
      "Invalid current cart."
    );
  }

  if (
    !isValidCartQuantity(
      quantity,
      true
    )
  ) {
    throw new Error(
      "Invalid product quantity."
    );
  }

  const targetKey =
    getSelectionItemKey({
      productId,

      flavour,
    });

  if (!targetKey) {
    throw new Error(
      "Invalid product or flavour."
    );
  }

  const exists =
    normalized.some(
      (item) =>
        getSelectionItemKey(item) ===
          targetKey
    );

  if (!exists) {
    throw new Error(
      "The selected product was not found in the cart."
    );
  }

  if (Number(quantity) === 0) {
    return normalized.filter(
      (item) =>
        getSelectionItemKey(item) !==
          targetKey
    );
  }

  return normalized.map((item) => {
    if (
      getSelectionItemKey(item) !==
        targetKey
    ) {
      return item;
    }

    return {
      ...item,

      quantity:
        Number(quantity),
    };
  });
}

// =====================================================
// REMOVE PRODUCT / FLAVOUR FROM CART
//
// Intended for an explicitly selected product.
//
// Does not automatically remove other flavours of
// the same product.
// =====================================================

export function removeSelectionItem(
  items,

  productId,

  flavour
) {
  return updateSelectionItemQuantity(
    items,

    productId,

    flavour,

    0
  );
}

// =====================================================
// COMPARE COMPLETE PRODUCT SELECTIONS
//
// Product ordering does not affect comparison.
//
// Product ID, flavour and quantity must match.
// =====================================================

export function selectionItemsMatch(
  first,

  second
) {
  const firstItems =
    normalizeSelectionItems(
      first,
      true
    );

  const secondItems =
    normalizeSelectionItems(
      second,
      true
    );

  if (
    !firstItems ||
    !secondItems ||

    firstItems.length !==
      secondItems.length
  ) {
    return false;
  }

  function comparisonKey(item) {
    return JSON.stringify([
      getSelectionItemKey(item),

      item.quantity,
    ]);
  }

  const firstKeys =
    firstItems
      .map(comparisonKey)
      .sort();

  const secondKeys =
    secondItems
      .map(comparisonKey)
      .sort();

  return firstKeys.every(
    (key, index) =>
      key === secondKeys[index]
  );
}

// =====================================================
// CHECK FOR DUPLICATE PRODUCT / FLAVOUR ENTRIES
// =====================================================

export function hasDuplicateSelectionItems(items) {
  const normalized =
    normalizeSelectionItems(
      items,
      true
    );

  if (!normalized) {
    return true;
  }

  const keys =
    normalized.map(
      getSelectionItemKey
    );

  return (
    new Set(keys).size !==
      keys.length
  );
}

// =====================================================
// CHECK WHETHER SELECTION CAN REMAIN IN CART
//
// valid = true
// minimumsMet = false
//
// This is still an acceptable cart.
//
// Checkout is checked separately.
// =====================================================

export function isUsableSelection(selection) {
  if (
    !selection ||
    typeof selection !== "object" ||
    selection.valid !== true
  ) {
    return false;
  }

  if (
    !normalizeSelectionItems(
      selection.items
    )
  ) {
    return false;
  }

  if (
    hasDuplicateSelectionItems(
      selection.items
    )
  ) {
    return false;
  }

  if (
    selection.errors != null &&

    (
      !Array.isArray(selection.errors) ||

      selection.errors.length > 0
    )
  ) {
    return false;
  }

  return true;
}

// =====================================================
// CHECK WHETHER SELECTION CAN START CHECKOUT
//
// Both backend requirements must be satisfied:
//
// valid = true
// minimumsMet = true
// =====================================================

export function canConfirmSelection(selection) {
  return (
    isUsableSelection(selection) &&

    selection.minimumsMet === true
  );
}

// =====================================================
// PREPARE SAFE PRODUCT SELECTION DISPLAY
//
// Preserve backend-verified monetary values.
//
// Do not calculate replacement prices or totals.
// =====================================================

export function prepareSelectionDisplay(selection) {
  if (
    !selection ||
    typeof selection !== "object" ||

    !normalizeSelectionItems(
      selection.items,
      true
    )
  ) {
    return null;
  }

  return {
    valid:
      selection.valid === true,

    minimumsMet:
      selection.minimumsMet === true,

    minimumQuantity:
      selection.minimumQuantity ?? null,

    items:
      selection.items.map((item) => ({
        productId:
          normalizeProductId(
            item.productId
          ),

        productName:
          item.productName,

        size:
          item.size,

        flavour:
          normalizeCartFlavour(
            item.flavour ||
            item.selectedFlavour
          ),

        selectedFlavour:
          normalizeCartFlavour(
            item.selectedFlavour ||
            item.flavour
          ),

        quantity:
          Number(item.quantity),

        unitPrice:
          item.unitPrice ?? null,

        subtotal:
          item.subtotal ??
          item.lineTotal ??
          null,
      })),

    itemCount:
      selection.itemCount ??
      selection.items.length,

    totalQuantity:
      selection.totalQuantity ?? null,

    totalAmount:
      selection.totalAmount ??
      selection.productSubtotal ??
      null,

    currency:
      selection.currency ?? null,

    message:
      typeof selection.message === "string"

        ? selection.message

        : "",

    errors:
      Array.isArray(selection.errors)

        ? selection.errors.filter(
            (error) =>
              typeof error === "string"
          )

        : [],

    warnings:
      Array.isArray(selection.warnings)

        ? selection.warnings.filter(
            (warning) =>
              typeof warning === "string"
          )

        : [],
  };
}

// =====================================================
// CREATE EMPTY CONVERSATIONAL CART
// =====================================================

export function createEmptySelection(
  previous = null
) {
  return {
    valid:
      true,

    minimumsMet:
      false,

    minimumQuantity:
      previous?.minimumQuantity ?? null,

    items:
      [],

    itemCount:
      0,

    totalQuantity:
      0,

    totalAmount:
      0,

    currency:
      previous?.currency ?? null,

    message:
      "Your conversational cart is empty.",

    errors:
      [],

    warnings:
      [],
  };
}

// =====================================================
// GET TOTAL CART QUANTITY
//
// This utility may be used for a cart quantity badge.
//
// Official order totals still come from the backend.
// =====================================================

export function getCartTotalQuantity(items) {
  const normalized =
    normalizeSelectionItems(
      items,
      true
    );

  if (!normalized) {
    return null;
  }

  return normalized.reduce(
    (total, item) =>
      total + item.quantity,

    0
  );
}

// =====================================================
// GET INDIVIDUAL WHOLESALE MINIMUM STATUS
//
// Display-level calculation only.
// =====================================================

export function getItemMinimumStatus(
  item,

  minimumQuantity
) {
  if (
    !isValidCartQuantity(item?.quantity) ||

    !isValidCartQuantity(minimumQuantity)
  ) {
    return null;
  }

  const quantity =
    Number(item.quantity);

  const minimum =
    Number(minimumQuantity);

  const remaining =
    Math.max(
      0,

      minimum - quantity
    );

  return {
    quantity,

    minimumQuantity:
      minimum,

    minimumMet:
      remaining === 0,

    remaining,
  };
}

// =====================================================
// GET ALL BELOW-MINIMUM PRODUCT ENTRIES
// =====================================================

export function getBelowMinimumItems(selection) {
  if (
    !selection ||
    !Array.isArray(selection.items)
  ) {
    return [];
  }

  return selection.items
    .map((item) => {
      const status =
        getItemMinimumStatus(
          item,

          selection.minimumQuantity
        );

      if (
        !status ||
        status.minimumMet
      ) {
        return null;
      }

      return {
        productId:
          item.productId,

        flavour:
          item.selectedFlavour ||
          item.flavour,

        quantity:
          status.quantity,

        minimumQuantity:
          status.minimumQuantity,

        remaining:
          status.remaining,
      };
    })
    .filter(Boolean);
}

// =====================================================
// IDENTIFY BASIC CONVERSATIONAL CART COMMANDS
//
// Local English commands only.
//
// Other general messages continue through the
// existing multilingual backend.
//
// Individual natural-language editing requires
// explicit product identification by the backend.
// =====================================================

export function getCartCommand(message) {
  const text =
    String(message ?? "")

      .trim()

      .toLowerCase()

      .replace(/[.!?]+$/, "")

      .replace(/\s+/g, " ");

  if (
    /^(?:please )?(?:show|view|display|check)(?: me)? (?:my |the |current )?(?:chatbot )?cart$/.test(text) ||

    /^(?:my cart|show my selection|show order selection|what is in my cart|what's in my cart)$/.test(text)
  ) {
    return CHATBOT_CART_OPERATIONS.VIEW;
  }

  if (
    /^(?:please )?(?:clear|empty)(?: my| the| current)?(?: chatbot)? cart$/.test(text) ||

    /^(?:remove everything from my cart|remove all products from my cart)$/.test(text)
  ) {
    return CHATBOT_CART_OPERATIONS.CLEAR;
  }

  if (
    /^(?:please )?replace (?:my |the |current )?(?:chatbot )?(?:cart|selection) with\b/.test(text)
  ) {
    return CHATBOT_CART_OPERATIONS.REPLACE;
  }

  if (
    /^(?:please )?(?:remove|delete|subtract|reduce|change|update|set|replace)\b/.test(text)
  ) {
    return CHATBOT_CART_OPERATIONS.EDIT;
  }

  return CHATBOT_CART_OPERATIONS.ADD;
}

// =====================================================
// CREATE COMPLETE CHECKOUT ACTION
//
// The ADD_TO_CART action is retained for compatibility
// with the existing conversational checkout.
// =====================================================

export function createSelectionCheckoutAction(
  selection,

  originalAction = null
) {
  if (!canConfirmSelection(selection)) {
    return null;
  }

  if (
    originalAction &&

    selectionItemsMatch(
      originalAction.items,

      selection.items
    )
  ) {
    return {
      ...originalAction,

      type:
        "ADD_TO_CART",

      label:
        "Confirm & Continue to Order",
    };
  }

  return {
    type:
      "ADD_TO_CART",

    label:
      "Confirm & Continue to Order",

    items:
      selection.items.map((item) => ({
        productId:
          item.productId,

        productName:
          item.productName,

        size:
          item.size,

        flavour:
          item.flavour ||
          item.selectedFlavour,

        selectedFlavour:
          item.selectedFlavour ||
          item.flavour,

        quantity:
          item.quantity,

        unitPrice:
          item.unitPrice,

        subtotal:
          item.subtotal,
      })),
  };
}

// =====================================================
// PREPARE GENERAL ACTIONS FOR CURRENT SELECTION
//
// Remove stale ADD_TO_CART actions.
//
// Create a new action using the full validated cart.
// =====================================================

export function prepareSelectionActions(
  actions,

  selection
) {
  const originalActions =
    Array.isArray(actions)

      ? actions.filter(
          (action) =>
            action &&

            typeof action.type === "string"
        )

      : [];

  const originalCheckoutAction =
    originalActions.find(
      (action) =>
        action.type === "ADD_TO_CART"
    );

  const result =
    originalActions.filter(
      (action) =>
        action.type !== "ADD_TO_CART"
    );

  const completeCheckoutAction =
    createSelectionCheckoutAction(
      selection,

      originalCheckoutAction
    );

  if (completeCheckoutAction) {
    result.unshift(
      completeCheckoutAction
    );
  }

  return result;
}

// =====================================================
// CREATE COMPLETE CART RESPONSE TEXT
//
// The summary component displays verified amounts.
// =====================================================

export function createCombinedSelectionReply(
  selection,

  {
    updated = false,

    viewing = false,
  } = {}
) {
  if (
    !selection?.items?.length
  ) {
    return "Your conversational cart is currently empty.";
  }

  let reply;

  if (viewing) {
    reply =
      "Here is your current wholesale product selection.";

  } else if (updated) {
    reply =
      "I have updated your existing wholesale product selection. " +

      "Your previous products and newly requested products are included below.";

  } else {
    reply =
      "I have prepared your wholesale product selection.";
  }

  reply += "\n\n";

  if (canConfirmSelection(selection)) {
    reply +=
      "Wholesale minimum quantities have been met.\n\n" +

      "You can add more products or select Confirm & Continue to Order.";

  } else {
    reply +=
      "Some wholesale checkout requirements have not yet been met.\n\n" +

      "Please add the required quantities before continuing to checkout.";
  }

  return reply;
}