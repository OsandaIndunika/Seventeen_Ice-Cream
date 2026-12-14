import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  ArrowRight,
  Heart,
  IceCreamCone,
  Plus,
  Minus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ShoppingCart,
  ShieldCheck,
  Truck,
  Sparkles,
  Star,
  Snowflake,
  Package,
  Gift,
  ChevronDown,
  HelpCircle,
  Store,
} from "lucide-react";

import { products } from "../data/products";
import { useCart } from "../context/CartContext";

// ==========================================
// HOMEPAGE SECTION COMPONENTS
// ==========================================

import HomepageBannerCarousel from
  "../components/HomepageBannerCarousel";

import BulkOrderSection from
  "../components/BulkOrderSection";

import WholesaleBusinessSection from
  "../components/WholesaleBusinessSection";

import HowToOrderSection from
  "../components/HowToOrderSection";

// ==========================================
// EXISTING API CONFIGURATION
// ==========================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const PRICE_ENDPOINT =
  `${API_BASE}/api/public/wholesale-prices`;

const PRICE_REFRESH_INTERVAL = 10000;

const PRICE_REQUEST_TIMEOUT = 15000;

const WHOLESALE_MINIMUM = 5;

// ==========================================
// EXISTING PRODUCT DEFINITIONS
//
// Actual selling prices and flavours
// are retrieved from the database.
// ==========================================

const WHOLESALE_PRODUCTS = [
  {
    id: "ice-cream-cup",
    name: "Ice Cream Cup",
    size: "80ml",
    unit: "cup",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800",
  },
  {
    id: "popsicle",
    name: "Popsicle",
    size: "1 piece",
    unit: "popsicle",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1488900128323-21503983a07e?w=800",
  },
  {
    id: "ice-packet",
    name: "Ice Packet",
    size: "1 packet",
    unit: "packet",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1501446529957-6226bd447c46?w=800",
  },
  {
    id: "yoghurt-drink",
    name: "Yoghurt Drink",
    size: "1 bottle",
    unit: "bottle",
    flavours: ["Yoghurt"],
    image:
      "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=800",
  },
  {
    id: "500ml-tub",
    name: "Ice Cream Tub",
    size: "500ml",
    unit: "tub",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1560008581-09826d1de69e?w=800",
  },
  {
    id: "1l-tub",
    name: "Ice Cream Tub",
    size: "1 Litre",
    unit: "tub",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800",
  },
  {
    id: "2l-tub",
    name: "Ice Cream Tub",
    size: "2 Litres",
    unit: "tub",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1505394033641-40c6ad1178d7?w=800",
  },
  {
    id: "4l-bag",
    name: "Ice Cream Bag",
    size: "4 Litres",
    unit: "bag",
    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],
    image:
      "https://images.unsplash.com/photo-1516559828984-fb3b99548b21?w=800",
  },
];

// ==========================================
// EXISTING STATIC PAGE DATA
// ==========================================

const faqs = [
  {
    question:
      "Do you offer wholesale ice cream orders?",
    answer:
      "Yes! We welcome bulk orders from shops, cafes, restaurants and event organizers.",
  },
  {
    question:
      "Can I order ice cream for special events?",
    answer:
      "Yes. Contact our team to discuss larger orders for parties and celebrations.",
  },
  {
    question:
      "How can I see your ice cream prices?",
    answer:
      "The wholesale product collection on this homepage displays the current prices provided by our company.",
  },
  {
    question:
      "Can the Sales Representative change prices?",
    answer:
      "No. Product prices are managed by authorized company administrators.",
  },
  {
    question: "How do I place an order?",
    answer:
      "Select products, flavours and quantities, enter your shop details, and submit the order using a wholesale customer account.",
  },
];

const orderingSteps = [
  {
    number: "01",
    title: "Choose your favourites",
    description:
      "Browse the collection, see current wholesale prices, and select your required flavours.",
  },
  {
    number: "02",
    title: "Review your cart",
    description:
      "Check each product quantity and its calculated total.",
  },
  {
    number: "03",
    title: "Complete checkout",
    description:
      "Enter your shop and delivery details to submit your order.",
  },
];

// ==========================================
// UPDATED: BRAND-COLOURED OCCASIONS
//
// Pink and gold decorative colours removed.
// ==========================================

const occasions = [
  {
    title: "Everyday Treats",
    description:
      "Little treats for your sweetest moments.",
    image:
      "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800",
    icon: IceCreamCone,
    colour:
      "bg-[#EAF0FF] text-[#3654FF]",
    label: "A little everyday happiness",
  },
  {
    title: "Office Celebrations",
    description:
      "Make workdays a little sweeter.",
    image:
      "https://images.unsplash.com/photo-1557142046-c704a3adf364?w=800",
    icon: Store,
    colour:
      "bg-[#DCE6FF] text-[#233BC8]",
    label: "Share something sweet",
  },
  {
    title: "Parties & Events",
    description:
      "More scoops for special occasions.",
    image:
      "https://images.unsplash.com/photo-1570197788417-0e82375c9371?w=800",
    icon: Gift,
    colour:
      "bg-[#F5F7FF] text-[#17265B]",
    label: "Celebrate with every scoop",
  },
];

// ==========================================
// UPDATED: BRAND-COLOURED BENEFIT CARDS
// ==========================================

const benefits = [
  {
    icon: Heart,
    title: "Made with Care",
    description: "Happiness in every scoop",
    colour:
      "bg-[#EAF0FF] text-[#3654FF]",
  },
  {
    icon: IceCreamCone,
    title: "Delicious Flavours",
    description: "Something for every taste",
    colour:
      "bg-[#DCE6FF] text-[#233BC8]",
  },
  {
    icon: Gift,
    title: "Every Occasion",
    description: "Little treats and big celebrations",
    colour:
      "bg-[#F5F7FF] text-[#3654FF]",
  },
  {
    icon: Package,
    title: "Wholesale Available",
    description: "Sweet solutions for your business",
    colour:
      "bg-[#EAF0FF] text-[#17265B]",
  },
];

// ==========================================
// UPDATED: REUSABLE BRAND BUTTON STYLES
//
// Blue gradients only.
// ==========================================

const primaryButtonClass =
  "group inline-flex items-center justify-center " +
  "gap-3 rounded-full bg-gradient-to-r " +
  "from-[#3654FF] to-[#233BC8] " +
  "px-7 py-3.5 text-sm font-bold text-white " +
  "shadow-[0_8px_24px_rgba(54,84,255,0.23)] " +
  "transition duration-300 " +
  "hover:from-[#233BC8] hover:to-[#17265B] " +
  "motion-safe:hover:-translate-y-0.5 " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full border border-[#D4DFFF] " +
  "bg-white px-6 py-3.5 text-sm font-bold " +
  "text-[#3654FF] shadow-sm transition " +
  "hover:border-[#3654FF] hover:bg-[#EDF1FF] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF]";

// ==========================================
// UPDATED: REUSABLE SECTION LABEL
// ==========================================

function SectionLabel({
  children,
  icon: Icon = Sparkles,
}) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE6FF] bg-white/90 px-4 py-2 shadow-sm">

      <Icon
        size={15}
        className="text-[#3654FF]"
      />

      <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#3654FF] sm:text-xs">
        {children}
      </span>

    </div>
  );
}

// ==========================================
// EXISTING FORMAT MONEY
// ==========================================

function money(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean" ||
    typeof value === "object"
  ) {
    return "Price unavailable";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "Price unavailable";
  }

  return `Rs. ${number.toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// ==========================================
// EXISTING NORMALIZE PRODUCT ID
// ==========================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// ==========================================
// EXISTING NORMALIZE FLAVOUR
// ==========================================

function normalizeFlavour(productId, flavour) {
  const normalized = String(flavour ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (
    normalizeProductId(productId) ===
      "yoghurt-drink" &&
    [
      "yoghurt",
      "plain",
      "original",
    ].includes(normalized)
  ) {
    return "yoghurt";
  }

  return normalized;
}

// ==========================================
// EXISTING DISPLAY FLAVOUR
// ==========================================

function displayFlavour(productId, flavour) {
  if (
    normalizeProductId(productId) ===
      "yoghurt-drink" &&
    normalizeFlavour(
      productId,
      flavour
    ) === "yoghurt"
  ) {
    return "Yoghurt";
  }

  return String(flavour ?? "").trim();
}

// ==========================================
// EXISTING PRODUCT + FLAVOUR PRICE KEY
// ==========================================

function priceKey(productId, flavour) {
  return JSON.stringify([
    normalizeProductId(productId),
    normalizeFlavour(productId, flavour),
  ]);
}

// ==========================================
// EXISTING SELLING PRICE VALIDATION
// ==========================================

function validSellingPrice(value) {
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

  if (!String(value).trim()) {
    return false;
  }

  const price = Number(value);

  if (
    !Number.isFinite(price) ||
    price <= 0
  ) {
    return false;
  }

  const cents =
    Math.round(price * 100);

  return (
    Number.isSafeInteger(cents) &&
    cents > 0 &&
    Math.abs(
      price * 100 - cents
    ) < 0.0001
  );
}

// ==========================================
// EXISTING MONEY CALCULATION HELPERS
// ==========================================

function priceToCents(value) {
  if (!validSellingPrice(value)) {
    return null;
  }

  return Math.round(
    Number(value) * 100
  );
}

function calculateSubtotalCents(
  price,
  quantity
) {
  const priceCents =
    priceToCents(price);

  const count =
    Number(quantity);

  if (
    priceCents === null ||
    !Number.isSafeInteger(count) ||
    count < 0
  ) {
    return null;
  }

  const subtotal =
    priceCents * count;

  return Number.isSafeInteger(subtotal)
    ? subtotal
    : null;
}

function calculateSubtotal(
  price,
  quantity
) {
  const cents =
    calculateSubtotalCents(
      price,
      quantity
    );

  return cents === null
    ? null
    : cents / 100;
}

function calculateItemsTotal(items) {
  let totalCents = 0;

  for (const item of items) {
    const subtotal =
      calculateSubtotalCents(
        item.price,
        item.quantity
      );

    if (
      subtotal === null ||
      !Number.isSafeInteger(
        totalCents + subtotal
      )
    ) {
      return null;
    }

    totalCents += subtotal;
  }

  return totalCents / 100;
}

// ==========================================
// EXISTING NORMALIZE PRICE CATALOGUE
//
// Reject missing, invalid and duplicate
// flavour-specific prices.
//
// No static price fallback.
// ==========================================

function normalizePriceCatalog(response) {
  if (
    !Array.isArray(response) ||
    response.length === 0
  ) {
    throw new Error(
      "No valid wholesale price catalogue is available."
    );
  }

  const catalog = {};

  for (const row of response) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row)
    ) {
      throw new Error(
        "Invalid wholesale price record."
      );
    }

    if (row.active === false) {
      continue;
    }

    const productId =
      String(
        row.productId ?? ""
      ).trim();

    const flavour =
      String(
        row.flavour ?? ""
      ).trim();

    const rawPrice =
      row.unitPrice ??
      row.wholesalePrice;

    if (
      !productId ||
      !normalizeFlavour(
        productId,
        flavour
      ) ||
      !validSellingPrice(rawPrice)
    ) {
      throw new Error(
        `Invalid wholesale price for ${productId} / ${flavour}.`
      );
    }

    const key =
      priceKey(
        productId,
        flavour
      );

    if (
      Object.prototype.hasOwnProperty.call(
        catalog,
        key
      )
    ) {
      throw new Error(
        `Duplicate wholesale price found for ${productId} / ${flavour}.`
      );
    }

    catalog[key] = {
      ...row,
      productId,
      flavour,
      unitPrice: Number(rawPrice),
    };
  }

  if (
    Object.keys(catalog).length === 0
  ) {
    throw new Error(
      "No active wholesale prices are available."
    );
  }

  return catalog;
}

// ==========================================
// EXISTING EXACT PRICE LOOKUP
// ==========================================

function getCatalogRecord(
  catalog,
  productId,
  flavour
) {
  const key =
    priceKey(
      productId,
      flavour
    );

  const record =
    catalog[key];

  if (
    !record ||
    !validSellingPrice(
      record.unitPrice
    )
  ) {
    return null;
  }

  return record;
}

function getCatalogPrice(
  catalog,
  productId,
  flavour
) {
  const record =
    getCatalogRecord(
      catalog,
      productId,
      flavour
    );

  return record
    ? record.unitPrice
    : null;
}

// ==========================================
// EXISTING GET DATABASE FLAVOURS
// ==========================================

function getDatabaseFlavours(
  catalog,
  product
) {
  const available = new Map();

  for (
    const record of
    Object.values(catalog)
  ) {
    if (
      normalizeProductId(
        record.productId
      ) !==
      normalizeProductId(
        product.id
      )
    ) {
      continue;
    }

    const key =
      normalizeFlavour(
        product.id,
        record.flavour
      );

    if (
      !key ||
      !validSellingPrice(
        record.unitPrice
      )
    ) {
      continue;
    }

    available.set(
      key,
      displayFlavour(
        product.id,
        record.flavour
      )
    );
  }

  const ordered = [];
  const added = new Set();

  for (
    const flavour of
    product.flavours || []
  ) {
    const key =
      normalizeFlavour(
        product.id,
        flavour
      );

    if (
      available.has(key) &&
      !added.has(key)
    ) {
      ordered.push(
        available.get(key)
      );

      added.add(key);
    }
  }

  for (
    const [key, flavour] of
    available.entries()
  ) {
    if (!added.has(key)) {
      ordered.push(flavour);
      added.add(key);
    }
  }

  return ordered;
}

// ==========================================
// EXISTING INITIAL QUANTITIES
// ==========================================

function createInitialQuantities() {
  return {};
}

// ==========================================
// EXISTING GET SELECTED QUANTITY
// ==========================================

function getSelectedQuantity(
  quantities,
  productId,
  flavour
) {
  const key =
    priceKey(
      productId,
      flavour
    );

  return Number(
    quantities[key]?.quantity || 0
  );
}

// ==========================================
// EXISTING BUILD SELECTED ORDER ITEMS
// ==========================================

function buildSelectedOrderItems(
  quantities,
  catalog
) {
  return Object.values(quantities)
    .filter(
      (selection) =>
        Number.isSafeInteger(
          selection.quantity
        ) &&
        selection.quantity > 0
    )
    .map((selection) => {
      const product =
        WHOLESALE_PRODUCTS.find(
          (item) =>
            normalizeProductId(
              item.id
            ) ===
            normalizeProductId(
              selection.productId
            )
        );

      if (!product) {
        return null;
      }

      const record =
        getCatalogRecord(
          catalog,
          product.id,
          selection.flavour
        );

      const price =
        record?.unitPrice ?? null;

      const flavour =
        record
          ? displayFlavour(
              product.id,
              record.flavour
            )
          : selection.flavour;

      const subtotal =
        calculateSubtotal(
          price,
          selection.quantity
        );

      return {
        id:
          priceKey(
            product.id,
            selection.flavour
          ),

        productId:
          record?.productId ??
          product.id,

        name: product.name,

        size: product.size,

        image: product.image,

        unit: product.unit,

        flavour,

        selectedFlavour:
          record?.flavour ??
          selection.flavour,

        unitLabel:
          `Per ${product.unit}`,

        quantity:
          selection.quantity,

        price,

        unitPrice: price,

        subtotal,

        priceAvailable:
          Boolean(record) &&
          subtotal !== null,
      };
    })
    .filter(Boolean);
}

// ==========================================
// EXISTING SELECTION SIGNATURE
// ==========================================

function selectionSignature(items) {
  return JSON.stringify(
    items
      .map((item) =>
        JSON.stringify([
          normalizeProductId(
            item.productId
          ),

          normalizeFlavour(
            item.productId,
            item.selectedFlavour
          ),

          Number(item.quantity),

          priceToCents(
            item.price
          ),
        ])
      )
      .sort()
  );
}

function quantitySignature(quantities) {
  return JSON.stringify(
    Object.entries(quantities)
      .filter(
        ([, item]) =>
          item.quantity > 0
      )
      .map(([key, item]) =>
        JSON.stringify([
          key,
          item.quantity,
        ])
      )
      .sort()
  );
}

// ==========================================
// UPDATED: CREATIVE HERO SECTION
//
// Brand palette:
// Navy Blue, Royal Blue, Light Blue,
// Cream and White.
//
// All pink, purple and gold decorative
// colours have been removed.
//
// Existing layout and navigation preserved.
// ==========================================

function HeroSection() {
  return (

    <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#EAF0FF] via-[#FFF9F3] to-[#DCE6FF]">

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >

        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#DCE6FF]/70 blur-3xl" />

        <div className="absolute -right-28 top-10 h-[450px] w-[450px] rounded-full bg-[#DCE6FF]/80 blur-3xl" />

        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[#EAF0FF]/60 blur-3xl" />

        <Sparkles
          size={32}
          className="absolute left-[8%] top-20 hidden text-[#A8B8FF] lg:block"
        />

        <Star
          size={22}
          className="absolute right-[8%] top-20 hidden rotate-12 text-[#3654FF]/60 lg:block"
        />

        <Heart
          size={25}
          className="absolute bottom-20 left-[7%] hidden -rotate-12 text-[#A8B8FF] lg:block"
        />

      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-6 py-16 md:grid-cols-2 lg:gap-20 lg:px-10 lg:py-24">

        {/* HERO CONTENT */}

        <div>

          <SectionLabel icon={IceCreamCone}>
            Sathutu Sina Dairies
          </SectionLabel>

          <h1 className="mt-7 font-serif text-5xl leading-[1.08] tracking-tight text-[#17265B] sm:text-6xl lg:text-7xl">

            Good things,

            <br />

            by the scoop.

            <span className="mt-3 block bg-gradient-to-r from-[#3654FF] to-[#233BC8] bg-clip-text text-transparent">

              Great things,

              <br />

              by the batch.

            </span>

          </h1>

          <div
            aria-hidden="true"
            className="mt-6 h-1.5 w-28 rounded-full bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
          />

          <p className="mt-6 font-serif text-xl italic text-[#3654FF] sm:text-2xl">

            A little happiness in every scoop.

          </p>

          <p className="mt-5 max-w-lg text-sm leading-8 text-gray-600 sm:text-base">

            From everyday sweet cravings to big
            celebrations, discover delicious ice
            cream made to bring happiness to every
            moment.

          </p>

          {/* HERO BUTTONS */}

          <div className="mt-8 flex flex-wrap gap-4">

            <Link
              to="/flavours"
              className={primaryButtonClass}
            >

              <IceCreamCone size={20} />

              Shop Ice Cream

              <ArrowRight
                size={18}
                className="transition-transform motion-safe:group-hover:translate-x-1"
              />

            </Link>

            <Link
              to="/wholesale"
              className={secondaryButtonClass}
            >

              <Package size={19} />

              Explore Wholesale

            </Link>

          </div>

          {/* HERO BRAND VALUES */}

          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-4">

            <div className="flex items-center gap-2 text-xs font-medium text-gray-600">

              <Heart
                size={17}
                className="text-[#3654FF]"
              />

              Made with love

            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-gray-600">

              <Sparkles
                size={17}
                className="text-[#3654FF]"
              />

              Delicious flavours

            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-gray-600">

              <Gift
                size={17}
                className="text-[#3654FF]"
              />

              Sweet celebrations

            </div>

          </div>

        </div>

        {/* HERO IMAGE */}

        <div className="relative mx-auto w-full max-w-xl">

          <div
            aria-hidden="true"
            className="absolute -left-5 -top-6 h-36 w-36 rounded-full bg-[#DCE6FF]"
          />

          <div
            aria-hidden="true"
            className="absolute -bottom-5 -right-5 h-44 w-44 rounded-full bg-[#C8D7FF]"
          />

          <div className="relative rounded-t-full rounded-b-[48px] border border-white bg-white/60 p-2 shadow-[0_25px_70px_rgba(23,38,91,0.15)] sm:p-3">

            <img
              src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=1200"
              alt="Delicious ice cream"
              className="h-[380px] w-full rounded-t-full rounded-b-[40px] object-cover sm:h-[480px] lg:h-[560px]"
            />

          </div>

          {/* FLOATING BRAND CARD */}

          <div className="absolute -bottom-6 left-0 rounded-3xl border border-white/90 bg-white/95 p-4 shadow-xl backdrop-blur-sm sm:-left-7 sm:p-5">

            <div className="flex items-center gap-3">

              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF0FF] sm:h-14 sm:w-14">

                <IceCreamCone
                  size={28}
                  strokeWidth={1.7}
                  className="text-[#3654FF]"
                />

              </div>

              <div>

                <p className="font-serif text-lg text-[#17265B] sm:text-xl">
                  A little joy
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  In every scoop
                </p>

              </div>

            </div>

          </div>

          {/* FLOATING DECORATIVE ICON */}

          <div
            aria-hidden="true"
            className="absolute -right-3 top-16 hidden h-20 w-20 rotate-12 items-center justify-center rounded-[26px] border border-white bg-white/90 shadow-lg sm:flex"
          >

            <Sparkles
              size={36}
              strokeWidth={1.5}
              className="text-[#3654FF]"
            />

          </div>

        </div>

      </div>

      {/* DECORATIVE SECTION TRANSITION */}

      <svg
        aria-hidden="true"
        viewBox="0 0 1440 65"
        preserveAspectRatio="none"
        className="block h-8 w-full sm:h-12"
      >

        <path
          d="M0,35 C240,85 480,0 720,30 C960,60 1200,0 1440,25 L1440,65 L0,65 Z"
          fill="#FFFFFF"
        />

      </svg>

    </section>
  );
}

// ==========================================
// UPDATED: CREATIVE BENEFITS SECTION
// ==========================================

function BenefitsSection() {
  return (

    <section className="relative border-b border-[#E5EAF5] bg-white">

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-6 py-8 sm:grid-cols-2 lg:grid-cols-4 lg:px-10 lg:py-10">

        {benefits.map((benefit) => {

          const Icon = benefit.icon;

          return (

            <div
              key={benefit.title}
              className="flex items-center gap-4"
            >

              <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${benefit.colour}`}>

                <Icon
                  size={25}
                  strokeWidth={1.8}
                />

              </div>

              <div>

                <h3 className="text-sm font-extrabold text-[#17265B]">
                  {benefit.title}
                </h3>

                <p className="mt-1 text-xs leading-5 text-gray-500">
                  {benefit.description}
                </p>

              </div>

            </div>

          );
        })}

      </div>

    </section>

  );
}

// ==========================================
// UPDATED: CREATIVE OCCASIONS SECTION
//
// Cream and light-blue background.
// ==========================================

function OccasionsSection() {
  return (

    <section className="relative overflow-hidden bg-gradient-to-br from-[#FFF9F3] via-[#FFF9F3] to-[#EAF0FF] px-6 py-20 lg:px-10 lg:py-24">

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-[#DCE6FF]/50 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl">

        <div className="mx-auto max-w-3xl text-center">

          <SectionLabel icon={Heart}>
            Sweet Moments
          </SectionLabel>

          <h2 className="mt-6 font-serif text-4xl leading-tight sm:text-5xl">

            For the everyday.

            <span className="block text-[#3654FF]">
              And the big days.
            </span>

          </h2>

          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-gray-600">

            Whether it is a quiet afternoon or a
            special celebration, make every moment
            a little sweeter with Seventeen Ice Cream.

          </p>

        </div>

        <div className="mt-12 grid gap-7 md:grid-cols-3">

          {occasions.map((item, index) => {

            const Icon = item.icon;

            return (

              <article
                key={item.title}
                className="group overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_10px_35px_rgba(23,38,91,0.07)] transition duration-300 motion-safe:hover:-translate-y-2 hover:shadow-xl"
              >

                <div className="relative h-64 overflow-hidden">

                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 motion-safe:group-hover:scale-105"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/30 to-transparent" />

                  <span className="absolute left-5 top-5 rounded-full bg-white/95 px-4 py-2 text-xs font-extrabold text-[#17265B] shadow-sm">

                    0{index + 1}

                  </span>

                </div>

                <div className="relative p-6 sm:p-7">

                  <div className={`absolute -top-7 right-6 flex h-14 w-14 items-center justify-center rounded-2xl border-4 border-white shadow-sm ${item.colour}`}>

                    <Icon size={24} />

                  </div>

                  <p className="mt-1 pr-10 text-[10px] font-bold uppercase tracking-[0.15em] text-[#3654FF]">
                    {item.label}
                  </p>

                  <h3 className="mt-3 font-serif text-2xl text-[#17265B] sm:text-3xl">
                    {item.title}
                  </h3>

                  <p className="mt-3 text-sm leading-7 text-gray-600">
                    {item.description}
                  </p>

                  <div className="mt-5 border-t border-[#E5EAF5] pt-5">

                    <Link
                      to="/flavours"
                      className="inline-flex items-center gap-2 text-sm font-bold text-[#3654FF] hover:underline"
                    >

                      Explore our flavours

                      <ArrowRight size={17} />

                    </Link>

                  </div>

                </div>

              </article>

            );
          })}

        </div>

      </div>

    </section>

  );
}

// ==========================================
// UPDATED: CREATIVE OUR STORY SECTION
//
// Pink and purple backgrounds replaced
// with the brand's blue colour palette.
// ==========================================

function OurStorySection() {
  return (

    <section className="relative isolate overflow-hidden border-y border-[#E5EAF5] bg-gradient-to-br from-[#EAF0FF] via-[#F5F7FF] to-[#DCE6FF] px-6 py-20 lg:px-10 lg:py-24">

      <div
        aria-hidden="true"
        className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#DCE6FF]/70 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 md:grid-cols-2 lg:gap-20">

        <div className="relative">

          <div className="absolute -left-4 -top-4 h-28 w-28 rounded-full bg-[#A8B8FF]/60" />

          <div className="relative rounded-[36px] border border-white bg-white/70 p-2 shadow-xl sm:p-3">

            <img
              src="https://images.unsplash.com/photo-1501446529957-6226bd447c46?w=1000"
              alt="Ice cream dessert"
              loading="lazy"
              className="h-[340px] w-full rounded-[28px] object-cover sm:h-[460px]"
            />

          </div>

          <div className="absolute -bottom-6 right-0 flex items-center gap-3 rounded-2xl border border-white bg-white p-4 shadow-lg sm:right-5">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF0FF]">

              <Heart
                size={23}
                className="text-[#3654FF]"
              />

            </div>

            <div>

              <p className="text-sm font-bold">
                Made with love
              </p>

              <p className="mt-1 text-xs text-gray-500">
                Shared with happiness
              </p>

            </div>

          </div>

        </div>

        <div>

          <SectionLabel icon={Heart}>
            Our Story
          </SectionLabel>

          <h2 className="mt-6 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">

            Little scoops.

            <span className="mt-2 block text-[#3654FF]">
              Lasting smiles.
            </span>

          </h2>

          <p className="mt-6 font-serif text-xl italic text-[#3654FF]">

            More than ice cream. A moment of joy.

          </p>

          <p className="mt-5 text-sm leading-8 text-gray-600 sm:text-base">

            At Sathutu Sina Dairies, we believe
            ice cream brings people together.
            From everyday treats to larger
            celebrations, we want to make every
            occasion a little sweeter.

          </p>

          <div className="mt-7 grid grid-cols-2 gap-4">

            <div className="rounded-2xl border border-white bg-white/75 p-4">

              <IceCreamCone
                size={24}
                className="text-[#3654FF]"
              />

              <p className="mt-3 text-sm font-bold">
                Delicious Moments
              </p>

              <p className="mt-1 text-xs leading-5 text-gray-500">
                Enjoy your favourite flavours.
              </p>

            </div>

            <div className="rounded-2xl border border-white bg-white/75 p-4">

              <Heart
                size={24}
                className="text-[#3654FF]"
              />

              <p className="mt-3 text-sm font-bold">
                Shared Happiness
              </p>

              <p className="mt-1 text-xs leading-5 text-gray-500">
                Bring people together.
              </p>

            </div>

          </div>

          <Link
            to="/our-story"
            className={`${primaryButtonClass} mt-8`}
          >

            Read Our Story

            <ArrowRight
              size={18}
              className="transition-transform motion-safe:group-hover:translate-x-1"
            />

          </Link>

        </div>

      </div>

    </section>

  );
}

// ==========================================
// UPDATED: CREATIVE FAQ SECTION
// ==========================================

function FAQSection() {
  return (

    <section className="bg-[#FFF9F3] px-6 py-20 lg:px-10 lg:py-24">

      <div className="mx-auto grid max-w-7xl items-start gap-12 md:grid-cols-[0.8fr_1.2fr] lg:gap-20">

        {/* FAQ INTRODUCTION */}

        <div>

          <SectionLabel icon={HelpCircle}>
            Frequently Asked Questions
          </SectionLabel>

          <h2 className="mt-6 font-serif text-4xl leading-tight sm:text-5xl">

            Before you

            <span className="block text-[#3654FF]">
              fill the freezer.
            </span>

          </h2>

          <p className="mt-5 max-w-md text-sm leading-7 text-gray-600">

            A few helpful answers before you order.
            Everything you need to know about our
            products and wholesale ordering process.

          </p>

          <div className="relative mt-8 overflow-hidden rounded-[28px] border border-[#DCE6FF] bg-gradient-to-br from-[#EAF0FF] to-[#F5F7FF] p-6">

            <IceCreamCone
              aria-hidden="true"
              size={110}
              strokeWidth={1}
              className="absolute -bottom-7 -right-5 rotate-12 text-[#A8B8FF]/50"
            />

            <div className="relative">

              <HelpCircle
                size={30}
                className="text-[#3654FF]"
              />

              <h3 className="mt-4 font-serif text-2xl">
                Ready to order?
              </h3>

              <p className="mt-2 max-w-xs text-sm leading-6 text-gray-600">

                Discover how easy it is to choose
                your favourite ice cream products.

              </p>

              <Link
                to="/how-to-order"
                className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#3654FF]"
              >

                View ordering guide

                <ArrowRight size={17} />

              </Link>

            </div>

          </div>

        </div>

        {/* FAQ ACCORDION */}

        <div className="space-y-4">

          {faqs.map((faq, index) => (

            <details
              key={faq.question}
              className="group rounded-2xl border border-[#E5EAF5] bg-white shadow-sm transition hover:border-[#B8C6FF] open:border-[#B8C6FF] open:shadow-md"
            >

              <summary className="flex cursor-pointer list-none items-center gap-4 rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] sm:p-6 [&::-webkit-details-marker]:hidden">

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-xs font-bold text-[#3654FF]">

                  {String(index + 1).padStart(2, "0")}

                </span>

                <span className="flex-1 text-sm font-bold leading-6 text-[#17265B] sm:text-base">

                  {faq.question}

                </span>

                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F7FF] text-[#3654FF]">

                  <ChevronDown
                    size={18}
                    className="transition-transform group-open:rotate-180"
                  />

                </span>

              </summary>

              <div className="mx-5 border-t border-[#E5EAF5] pb-6 pt-4 sm:mx-6">

                <p className="text-sm leading-7 text-gray-600 sm:pl-13">

                  {faq.answer}

                </p>

              </div>

            </details>

          ))}

        </div>

      </div>

    </section>

  );
}

// ==========================================
// UPDATED: CREATIVE FINAL CTA
//
// Navy and royal-blue background.
//
// Pink text, purple gradients and gold
// decorations removed.
// ==========================================

function FinalCTASection() {
  return (

    <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#17265B] via-[#233BC8] to-[#3654FF] px-6 py-20 text-center text-white lg:py-24">

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >

        <div className="absolute -left-28 -top-28 h-96 w-96 rounded-full bg-[#8195FF]/20 blur-3xl" />

        <div className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

        <IceCreamCone
          size={160}
          strokeWidth={1}
          className="absolute -bottom-4 left-[5%] hidden -rotate-12 text-white/10 md:block"
        />

        <Gift
          size={120}
          strokeWidth={1}
          className="absolute right-[8%] top-16 hidden rotate-12 text-white/10 md:block"
        />

        <Sparkles
          size={40}
          className="absolute left-[18%] top-16 hidden text-[#DCE6FF]/70 md:block"
        />

        <Star
          size={28}
          className="absolute bottom-20 right-[20%] hidden text-[#A8B8FF]/80 md:block"
        />

      </div>

      <div className="relative mx-auto max-w-4xl">

        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[24px] border border-white/20 bg-white/10 backdrop-blur-sm">

          <Heart
            size={30}
            className="text-[#DCE6FF]"
          />

        </div>

        <p className="mt-6 text-xs font-bold uppercase tracking-[0.3em] text-[#D6DFFF]">

          Happiness in every scoop

        </p>

        <h2 className="mt-5 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">

          Let's make it

          <span className="mt-2 block text-[#DCE6FF]">

            a sweet occasion.

          </span>

        </h2>

        <p className="mx-auto mt-6 max-w-xl text-sm leading-8 text-white/80 sm:text-base">

          Big plans or small cravings, there's
          always something delicious waiting for you.

        </p>

        <div className="mt-9 flex flex-wrap justify-center gap-4">

          <Link
            to="/flavours"
            className="group inline-flex items-center justify-center gap-3 rounded-full bg-white px-8 py-4 text-sm font-bold text-[#3654FF] shadow-lg transition hover:bg-[#EAF0FF] motion-safe:hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#233BC8]"
          >

            <IceCreamCone size={20} />

            Shop Our Collection

            <ArrowRight
              size={18}
              className="transition-transform motion-safe:group-hover:translate-x-1"
            />

          </Link>

          <Link
            to="/wholesale"
            className="inline-flex items-center justify-center gap-3 rounded-full border border-white/40 bg-white/10 px-7 py-4 text-sm font-bold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >

            <Package size={19} />

            Explore Wholesale

          </Link>

        </div>

        <div className="mt-10 flex flex-wrap justify-center gap-x-7 gap-y-3 text-xs text-white/75">

          <span className="inline-flex items-center gap-2">

            <Heart size={15} />

            Made with care

          </span>

          <span className="inline-flex items-center gap-2">

            <Sparkles size={15} />

            Delicious flavours

          </span>

          <span className="inline-flex items-center gap-2">

            <Gift size={15} />

            Sweet celebrations

          </span>

        </div>

      </div>

    </section>

  );
}

// ==========================================
// MAIN HOMEPAGE
//
// Existing wholesale shopping functionality
// is preserved.
//
// Only decorative colour styling changed.
// ==========================================

export default function Home() {

  const navigate =
    useNavigate();

  // ========================================
  // EXISTING SHOPPING CART CONTEXT
  // ========================================

  const {
    addToCart,
    cartCount,
  } = useCart();

  // ========================================
  // EXISTING ADMIN-MANAGED PRICE STATES
  // ========================================

  const [
    priceCatalog,
    setPriceCatalog,
  ] = useState({});

  const [
    pricesLoading,
    setPricesLoading,
  ] = useState(true);

  const [
    pricesRefreshing,
    setPricesRefreshing,
  ] = useState(false);

  const [
    pricesLoaded,
    setPricesLoaded,
  ] = useState(false);

  const [
    pricesError,
    setPricesError,
  ] = useState("");

  const [
    pricesUpdatedAt,
    setPricesUpdatedAt,
  ] = useState(null);

  // ========================================
  // EXISTING ORDER QUANTITIES
  // ========================================

  const [
    quantities,
    setQuantities,
  ] = useState(
    createInitialQuantities
  );

  // ========================================
  // EXISTING CART CONTINUATION STATES
  // ========================================

  const [
    addingToCart,
    setAddingToCart,
  ] = useState(false);

  const [
    checkoutError,
    setCheckoutError,
  ] = useState("");

  const [
    checkoutSuccess,
    setCheckoutSuccess,
  ] = useState("");

  // ========================================
  // EXISTING REQUEST REFERENCES
  // ========================================

  const requestRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const submissionRef =
    useRef(false);

  const quantitiesRef =
    useRef(quantities);

  useEffect(() => {

    quantitiesRef.current =
      quantities;

  }, [quantities]);

  // ========================================
  // EXISTING LOAD CURRENT WHOLESALE PRICES
  // ========================================

  const loadPrices = useCallback(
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

      requestRef.current =
        request;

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
                PRICE_ENDPOINT,
                {
                  method: "GET",

                  headers: {
                    Accept:
                      "application/json",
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

            const normalized =
              normalizePriceCatalog(data);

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

            setPriceCatalog(
              normalized
            );

            setPricesLoaded(true);

            setPricesError("");

            setPricesUpdatedAt(
              new Date()
            );

            return normalized;

          } catch (error) {

            if (
              mountedRef.current &&
              requestRef.current === request
            ) {
              setPriceCatalog({});

              setPricesLoaded(false);

              setPricesUpdatedAt(null);

              setPricesError(
                timedOut
                  ? "Price verification timed out. Please retry."
                  : error?.message ||
                    "Unable to load wholesale prices."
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

  // ========================================
  // EXISTING AUTOMATIC PRICE REFRESH
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    loadPrices({
      initial: true,
    });

    function refreshIfVisible() {

      if (
        !submissionRef.current &&
        document.visibilityState ===
          "visible"
      ) {
        loadPrices();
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

  }, [loadPrices]);

  // ========================================
  // EXISTING MANUAL PRICE REFRESH
  // ========================================

  function refreshPrices() {

    if (submissionRef.current) {
      return;
    }

    setCheckoutError("");

    loadPrices({
      forceFresh: true,
    });
  }

  // ========================================
  // EXISTING AVAILABLE PRODUCT FLAVOURS
  // ========================================

  const displayProducts = useMemo(() => {

    return WHOLESALE_PRODUCTS.map(
      (product) => {

        const databaseFlavours =
          getDatabaseFlavours(
            priceCatalog,
            product
          );

        const initialFlavours =
          pricesLoaded
            ? databaseFlavours
            : product.flavours || [];

        const merged =
          new Map();

        for (
          const flavour of initialFlavours
        ) {

          merged.set(
            normalizeFlavour(
              product.id,
              flavour
            ),

            displayFlavour(
              product.id,
              flavour
            )
          );
        }

        // Preserve previously selected
        // unavailable flavours.

        for (
          const selection of
          Object.values(quantities)
        ) {

          if (
            normalizeProductId(
              selection.productId
            ) !==
              normalizeProductId(
                product.id
              ) ||
            selection.quantity <= 0
          ) {
            continue;
          }

          const key =
            normalizeFlavour(
              product.id,
              selection.flavour
            );

          if (!merged.has(key)) {

            merged.set(
              key,
              selection.flavour
            );
          }
        }

        return {
          ...product,

          flavours:
            [...merged.values()],
        };
      }
    );

  }, [
    priceCatalog,
    pricesLoaded,
    quantities,
  ]);

  // ========================================
  // EXISTING QUANTITY CONTROLS
  // ========================================

  function updateQuantity(
    productId,
    flavour,
    value
  ) {

    if (submissionRef.current) {
      return;
    }

    const parsed =
      Number(value);

    const quantity =
      value !== "" &&
      Number.isSafeInteger(parsed) &&
      parsed >= 0
        ? parsed
        : 0;

    const key =
      priceKey(
        productId,
        flavour
      );

    setQuantities((previous) => {

      const next = {
        ...previous,
      };

      if (quantity === 0) {

        delete next[key];

        return next;
      }

      next[key] = {
        productId,
        flavour,
        quantity,
      };

      return next;
    });

    setCheckoutError("");

    setCheckoutSuccess("");
  }

  function increaseQuantity(
    productId,
    flavour
  ) {

    if (
      submissionRef.current ||
      pricesLoading ||
      pricesRefreshing ||
      pricesError ||
      getCatalogPrice(
        priceCatalog,
        productId,
        flavour
      ) === null
    ) {
      return;
    }

    const key =
      priceKey(
        productId,
        flavour
      );

    setQuantities((previous) => {

      const current =
        Number(
          previous[key]?.quantity || 0
        );

      const next =
        Math.min(
          Number.MAX_SAFE_INTEGER,
          current + 1
        );

      return {
        ...previous,

        [key]: {
          productId,
          flavour,
          quantity: next,
        },
      };
    });

    setCheckoutError("");

    setCheckoutSuccess("");
  }

  function decreaseQuantity(
    productId,
    flavour
  ) {

    if (submissionRef.current) {
      return;
    }

    const key =
      priceKey(
        productId,
        flavour
      );

    setQuantities((previous) => {

      const current =
        Number(
          previous[key]?.quantity || 0
        );

      const nextQuantity =
        Math.max(
          0,
          current - 1
        );

      const next = {
        ...previous,
      };

      if (nextQuantity === 0) {

        delete next[key];

        return next;
      }

      next[key] = {
        productId,
        flavour,
        quantity: nextQuantity,
      };

      return next;
    });

    setCheckoutError("");

    setCheckoutSuccess("");
  }

  // ========================================
  // EXISTING EXACT PRICE LOOKUP
  // ========================================

  const getPrice = useCallback(
    (productId, flavour) => {

      if (
        !pricesLoaded ||
        pricesError
      ) {
        return null;
      }

      return getCatalogPrice(
        priceCatalog,
        productId,
        flavour
      );
    },

    [
      priceCatalog,
      pricesLoaded,
      pricesError,
    ]
  );

  // ========================================
  // EXISTING SELECTED ORDER ITEMS
  // ========================================

  const selectedOrderItems =
    useMemo(() => {

      return buildSelectedOrderItems(
        quantities,

        pricesLoaded && !pricesError
          ? priceCatalog
          : {}
      );

    }, [
      quantities,
      priceCatalog,
      pricesLoaded,
      pricesError,
    ]);

  const totalQuantity =
    useMemo(() => {

      return selectedOrderItems.reduce(
        (sum, item) =>
          sum + item.quantity,

        0
      );

    }, [selectedOrderItems]);

  const hasMissingPrices =
    selectedOrderItems.some(
      (item) =>
        !item.priceAvailable
    );

  // ========================================
  // EXISTING CURRENT ORDER TOTAL
  //
  // Promotional banners do not modify
  // wholesale selling prices.
  // ========================================

  const totalOrderAmount =
    useMemo(() => {

      if (hasMissingPrices) {
        return null;
      }

      return calculateItemsTotal(
        selectedOrderItems
      );

    }, [
      selectedOrderItems,
      hasMissingPrices,
    ]);

  const belowMinimum =
    selectedOrderItems.filter(
      (item) =>
        item.quantity <
          WHOLESALE_MINIMUM
    );

  // ========================================
  // EXISTING CART CONTINUATION VALIDATION
  // ========================================

  const canAddToCart =
    pricesLoaded &&
    !pricesLoading &&
    !pricesRefreshing &&
    !pricesError &&
    !addingToCart &&
    selectedOrderItems.length > 0 &&
    Number.isSafeInteger(totalQuantity) &&
    totalQuantity > 0 &&
    !hasMissingPrices &&
    totalOrderAmount !== null;

  // ========================================
  // EXISTING ADD HOMEPAGE SELECTION TO CART
  // ========================================

  async function submitWholesaleOrder(
    event
  ) {

    event.preventDefault();

    if (submissionRef.current) {
      return;
    }

    setCheckoutError("");

    setCheckoutSuccess("");

    if (!canAddToCart) {

      setCheckoutError(
        "Select products with available wholesale prices before continuing."
      );

      return;
    }

    submissionRef.current = true;

    setAddingToCart(true);

    const reviewedSelection =
      selectionSignature(
        selectedOrderItems
      );

    const quantitiesAtSubmission =
      quantitiesRef.current;

    const reviewedQuantities =
      quantitySignature(
        quantitiesAtSubmission
      );

    try {

      // Verify current wholesale prices.

      const latestCatalog =
        await loadPrices({
          forceFresh: true,
        });

      if (!mountedRef.current) {
        return;
      }

      if (!latestCatalog) {
        throw new Error(
          "Unable to verify the latest wholesale prices. Please refresh and try again."
        );
      }

      if (
        quantitySignature(
          quantitiesRef.current
        ) !== reviewedQuantities
      ) {
        throw new Error(
          "Your selected quantities have changed. Please review your selection again."
        );
      }

      const latestItems =
        buildSelectedOrderItems(
          quantitiesAtSubmission,
          latestCatalog
        );

      if (
        latestItems.length === 0 ||
        latestItems.some(
          (item) =>
            !item.priceAvailable
        )
      ) {
        throw new Error(
          "One or more selected product flavours are no longer available. Please update your selection."
        );
      }

      const latestTotal =
        calculateItemsTotal(
          latestItems
        );

      if (latestTotal === null) {
        throw new Error(
          "The selected order total could not be calculated safely."
        );
      }

      // Require review if a price changed.

      if (
        selectionSignature(
          latestItems
        ) !== reviewedSelection
      ) {
        throw new Error(
          "Wholesale prices were updated. Please review the new prices and continue again."
        );
      }

      if (
        typeof addToCart !== "function"
      ) {
        throw new Error(
          "Shopping cart functionality is unavailable."
        );
      }

      // Add each selected product/flavour.

      for (const item of latestItems) {

        const cartProduct = {

          id:
            `${item.productId}-${normalizeFlavour(
              item.productId,
              item.selectedFlavour
            )}`,

          productId:
            item.productId,

          name:
            `${item.name} (${item.size}) - ${item.flavour}`,

          size:
            item.size,

          unit:
            item.unit,

          image:
            item.image,

          selectedFlavour:
            item.selectedFlavour,

          flavour:
            item.selectedFlavour,

          price:
            item.price,

          unitPrice:
            item.unitPrice,
        };

        addToCart(
          cartProduct,
          item.quantity
        );
      }

      // Clear homepage selections only.

      setQuantities(
        createInitialQuantities()
      );

      setCheckoutSuccess(
        "Your selected products have been added to the shopping cart."
      );

      navigate("/cart");

    } catch (error) {

      if (mountedRef.current) {

        setCheckoutError(
          error?.message ||
          "Unable to add selected products to the cart."
        );
      }

    } finally {

      submissionRef.current = false;

      if (mountedRef.current) {

        setAddingToCart(false);
      }
    }
  }

  // ========================================
  // EXISTING SAMPLE PRODUCTS
  // ========================================

  const sampleProducts =
    Array.isArray(products)
      ? products.slice(0, 3)
      : [];

  // ========================================
  // EXISTING LAST PRICE UPDATE TIME
  // ========================================

  const lastUpdatedText =
    pricesUpdatedAt
      ? pricesUpdatedAt.toLocaleTimeString(
          "en-LK",
          {
            timeZone:
              "Asia/Colombo",

            hour:
              "2-digit",

            minute:
              "2-digit",

            second:
              "2-digit",
          }
        )
      : "";

  // ========================================
  // MAIN HOMEPAGE RENDER
  // ========================================

  return (

    <main className="bg-[#FFF9F3] text-[#17265B]">

      {/* ================================= */}
      {/* UPDATED HERO */}
      {/* ================================= */}

      <HeroSection />

      {/* ================================= */}
      {/* UPDATED BENEFITS */}
      {/* ================================= */}

      <BenefitsSection />

      {/* ================================= */}
      {/* UPDATED WHOLESALE COLLECTION */}
      {/* ================================= */}

      <section
        id="wholesale-collection"
        className="relative overflow-hidden bg-gradient-to-b from-[#FFF9F3] via-white to-[#FFF9F3] px-6 py-20 lg:px-10 lg:py-24"
      >

        {/* BRAND-COLOURED DECORATIVE BACKGROUND */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-24 h-80 w-80 rounded-full bg-[#DCE6FF]/35 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-40 h-96 w-96 rounded-full bg-[#DCE6FF]/45 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl">

          {/* COLLECTION HEADER */}

          <div className="mb-12">

            <div className="mx-auto max-w-3xl text-center">

              <SectionLabel icon={IceCreamCone}>
                Our Wholesale Collection
              </SectionLabel>

              <h2 className="mt-6 font-serif text-4xl leading-tight sm:text-5xl lg:text-6xl">

                Something sweet

                <span className="mt-2 block text-[#3654FF]">

                  for everyone.

                </span>

              </h2>

              <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-gray-600 sm:text-base">

                Select your favourite flavours and
                individual quantities. Wholesale
                prices are loaded directly from
                our approved company catalogue.

              </p>

              <div
                aria-hidden="true"
                className="mx-auto mt-6 flex max-w-xs items-center gap-3"
              >

                <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#A8B8FF]" />

                <IceCreamCone
                  size={24}
                  className="text-[#3654FF]"
                />

                <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#A8B8FF]" />

              </div>

            </div>

            {/* COLLECTION TOOLBAR */}

            <div className="mt-9 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF5] bg-white p-4 shadow-sm sm:p-5">

              <div className="flex items-center gap-3">

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF]">

                  <Snowflake
                    size={24}
                    className="text-[#3654FF]"
                  />

                </div>

                <div>

                  <p className="text-sm font-bold">
                    Explore Our Products
                  </p>

                  <p className="mt-1 text-xs text-gray-500">

                    {displayProducts.length} product types

                    {" · "}

                    Flavour-specific pricing

                  </p>

                </div>

              </div>

              <div className="flex flex-wrap items-center gap-3">

                <button
                  type="button"
                  onClick={refreshPrices}
                  disabled={
                    pricesLoading ||
                    pricesRefreshing ||
                    addingToCart
                  }
                  className="inline-flex items-center gap-2 rounded-full border border-[#DCE4FF] bg-[#F8FAFF] px-4 py-2.5 text-xs font-bold text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:opacity-50 sm:text-sm"
                >

                  <RefreshCw
                    size={16}
                    className={
                      pricesLoading ||
                      pricesRefreshing
                        ? "motion-safe:animate-spin"
                        : ""
                    }
                  />

                  {pricesRefreshing
                    ? "Refreshing Prices..."
                    : "Refresh Prices"}

                </button>

                <Link
                  to="/flavours"
                  className="inline-flex items-center gap-2 rounded-full bg-[#3654FF] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#2845E5] sm:text-sm"
                >

                  View All Products

                  <ArrowRight size={16} />

                </Link>

              </div>

            </div>

          </div>

          {/* ================================= */}
          {/* EXISTING PRICE STATUS */}
          {/* ================================= */}

          {pricesLoading && (

            <div
              role="status"
              className="mb-7 flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm text-blue-700"
            >

              <RefreshCw
                size={19}
                className="shrink-0 motion-safe:animate-spin"
              />

              Loading current wholesale prices...

            </div>

          )}

          {pricesError && (

            <div
              role="alert"
              className="mb-7 flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
            >

              <AlertCircle
                size={22}
                className="shrink-0"
              />

              <div>

                <p className="font-bold">
                  Wholesale prices are unavailable
                </p>

                <p className="mt-2">
                  {pricesError}
                </p>

                <p className="mt-2">

                  Ordering is disabled until current
                  prices can be verified.

                </p>

                <p className="mt-2 text-xs leading-6">

                  Your selected quantities have been
                  preserved. Prices will be checked
                  automatically.

                </p>

              </div>

            </div>

          )}

          {!pricesLoading &&
            !pricesError &&
            pricesLoaded &&
            pricesUpdatedAt && (

              <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D6EFE4] bg-[#F2FAF6] p-4 sm:p-5">

                <div className="flex items-center gap-3">

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">

                    <CheckCircle2
                      size={21}
                      className="text-green-700"
                    />

                  </div>

                  <div>

                    <p className="text-xs font-bold text-green-800 sm:text-sm">

                      Current approved wholesale prices loaded

                    </p>

                    {lastUpdatedText && (

                      <p className="mt-1 text-xs text-gray-500">

                        Last updated: {lastUpdatedText}

                        {" · Auto-refresh every 10 seconds"}

                      </p>

                    )}

                  </div>

                </div>

                {pricesRefreshing && (

                  <p className="flex items-center gap-2 text-xs font-medium text-[#3654FF]">

                    <RefreshCw
                      size={15}
                      className="motion-safe:animate-spin"
                    />

                    Checking for updated selling prices...

                  </p>

                )}

              </div>

            )}

          {/* ================================= */}
          {/* UPDATED PRODUCT GRID */}
          {/* ================================= */}

          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">

            {displayProducts.map(
              (product, productIndex) => {

                const productSelections =
                  selectedOrderItems.filter(
                    (item) =>
                      normalizeProductId(
                        item.productId
                      ) ===
                      normalizeProductId(
                        product.id
                      )
                  );

                const quantity =
                  productSelections.reduce(
                    (sum, item) =>
                      sum + item.quantity,

                    0
                  );

                const flavourPrices =
                  product.flavours.map(
                    (flavour) =>
                      getPrice(
                        product.id,
                        flavour
                      )
                  );

                const validPrices =
                  flavourPrices.filter(
                    (price) =>
                      price !== null
                  );

                const uniquePrices = [
                  ...new Set(validPrices),
                ];

                const productSubtotal =
                  calculateItemsTotal(
                    productSelections
                  );

                const productHasMissingPrice =
                  productSelections.some(
                    (item) =>
                      !item.priceAvailable
                  );

                // =================================
                // UPDATED PRODUCT COLOURS
                //
                // Use blue and cream variations.
                // No pink, gold or green accents.
                // =================================

                const productColours = [
                  "bg-[#EAF0FF]",
                  "bg-[#DCE6FF]",
                  "bg-[#FFF9F3]",
                  "bg-[#F5F7FF]",
                ];

                const imageBackground =
                  productColours[
                    productIndex %
                    productColours.length
                  ];

                return (

                  <article
                    key={product.id}
                    className={`group flex h-full min-w-0 flex-col overflow-hidden rounded-[26px] border bg-white shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition duration-300 motion-safe:hover:-translate-y-1 hover:shadow-xl ${
                      quantity > 0
                        ? "border-[#A8B8FF]"
                        : "border-[#E8EAF3]"
                    }`}
                  >

                    {/* PRODUCT IMAGE */}

                    <div className={`relative h-56 overflow-hidden ${imageBackground}`}>

                      <img
                        src={product.image}
                        alt={product.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 motion-safe:group-hover:scale-105"
                      />

                      <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/20 to-transparent" />

                      {/* PRODUCT SIZE */}

                      <span className="absolute left-4 top-4 rounded-full border border-white bg-white/95 px-3.5 py-2 text-xs font-extrabold text-[#3654FF] shadow-sm">

                        {product.size}

                      </span>

                      {/* SELECTED QUANTITY */}

                      {quantity > 0 && (

                        <span className="absolute right-3 top-4 inline-flex max-w-[50%] items-center gap-1.5 break-all rounded-full bg-[#3654FF] px-3 py-2 text-xs font-bold text-white shadow">

                          <CheckCircle2
                            size={14}
                            className="shrink-0"
                          />

                          {quantity} selected

                        </span>

                      )}

                    </div>

                    {/* UPDATED BRAND COLOUR STRIP */}

                    <div
                      aria-hidden="true"
                      className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
                    />

                    <div className="flex flex-1 flex-col p-5">

                      <div className="flex items-start justify-between gap-3">

                        <div className="min-w-0">

                          <h3 className="font-serif text-2xl leading-tight text-[#17265B]">

                            {product.name}

                          </h3>

                          <p className="mt-2 text-xs font-semibold text-[#3654FF]">

                            Per {product.unit}

                          </p>

                        </div>

                        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${imageBackground}`}>

                          <IceCreamCone
                            size={21}
                            strokeWidth={1.7}
                            className="text-[#3654FF]"
                          />

                        </div>

                      </div>

                      {/* EXISTING FLAVOUR SELECTION */}

                      <div className="mt-6 flex-1">

                        <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-gray-500">

                          Select Flavour & Quantity

                        </p>

                        {product.flavours.length === 0 && (

                          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-700">

                            <AlertCircle
                              size={16}
                              className="shrink-0"
                            />

                            No wholesale flavours are
                            currently configured for
                            this product.

                          </div>

                        )}

                        <div className="space-y-3">

                          {product.flavours.map(
                            (flavour) => {

                              const price =
                                getPrice(
                                  product.id,
                                  flavour
                                );

                              const currentQuantity =
                                getSelectedQuantity(
                                  quantities,
                                  product.id,
                                  flavour
                                );

                              const increaseDisabled =
                                pricesLoading ||
                                pricesRefreshing ||
                                Boolean(pricesError) ||
                                addingToCart ||
                                price === null;

                              const unavailable =
                                !pricesLoading &&
                                price === null;

                              const flavourSubtotal =
                                calculateSubtotal(
                                  price,
                                  currentQuantity
                                );

                              return (

                                <div
                                  key={
                                    priceKey(
                                      product.id,
                                      flavour
                                    )
                                  }
                                  className={`rounded-2xl border p-3 transition ${
                                    currentQuantity > 0
                                      ? "border-[#A8B8FF] bg-[#F0F3FF]"
                                      : "border-[#E5EAF5] bg-[#FAFBFF]"
                                  }`}
                                >

                                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

                                    <span className="break-words text-sm font-bold">

                                      {flavour}

                                    </span>

                                    <span
                                      className={`rounded-lg px-2 py-1 text-[11px] font-extrabold ${
                                        unavailable
                                          ? "bg-red-50 text-red-600"
                                          : "bg-white text-[#3654FF]"
                                      }`}
                                    >

                                      {pricesLoading
                                        ? "Loading..."
                                        : money(price)}

                                    </span>

                                  </div>

                                  {/* QUANTITY CONTROLS */}

                                  <div className="flex items-center gap-2">

                                    <button
                                      type="button"
                                      disabled={
                                        addingToCart ||
                                        currentQuantity === 0
                                      }
                                      onClick={() =>
                                        decreaseQuantity(
                                          product.id,
                                          flavour
                                        )
                                      }
                                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE4FF] bg-white text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-40"
                                      aria-label={`Decrease ${flavour}`}
                                    >

                                      <Minus size={16} />

                                    </button>

                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      disabled={
                                        increaseDisabled
                                      }
                                      value={
                                        currentQuantity
                                      }
                                      onChange={(event) =>
                                        updateQuantity(
                                          product.id,
                                          flavour,
                                          event.target.value
                                        )
                                      }
                                      className="h-10 w-full min-w-0 flex-1 rounded-xl border border-[#DCE4FF] bg-white text-center text-sm font-bold outline-none transition focus:border-[#3654FF] focus:ring-2 focus:ring-[#3654FF]/10 disabled:opacity-50"
                                      aria-label={`${product.name} ${flavour} quantity`}
                                    />

                                    <button
                                      type="button"
                                      disabled={
                                        increaseDisabled ||
                                        currentQuantity >=
                                          Number.MAX_SAFE_INTEGER
                                      }
                                      onClick={() =>
                                        increaseQuantity(
                                          product.id,
                                          flavour
                                        )
                                      }
                                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3654FF] text-white shadow-sm transition hover:bg-[#2845E5] disabled:cursor-not-allowed disabled:opacity-40"
                                      aria-label={`Increase ${flavour}`}
                                    >

                                      <Plus size={16} />

                                    </button>

                                  </div>

                                  {/* FLAVOUR SUBTOTAL */}

                                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">

                                    <span className="text-xs text-gray-500">

                                      Subtotal

                                    </span>

                                    <strong className="break-all text-sm text-[#3654FF]">

                                      {pricesLoading
                                        ? "Loading..."
                                        : money(
                                            flavourSubtotal
                                          )}

                                    </strong>

                                  </div>

                                  {unavailable &&
                                    currentQuantity > 0 && (

                                      <div className="mt-3 border-t border-red-100 pt-3">

                                        <p className="text-xs leading-5 text-red-600">

                                          This flavour is currently unavailable.

                                        </p>

                                        <button
                                          type="button"
                                          disabled={
                                            addingToCart
                                          }
                                          onClick={() =>
                                            updateQuantity(
                                              product.id,
                                              flavour,
                                              0
                                            )
                                          }
                                          className="mt-2 text-xs font-bold text-red-600 hover:underline disabled:opacity-50"
                                        >

                                          Remove selection

                                        </button>

                                      </div>

                                    )}

                                </div>

                              );
                            }
                          )}

                        </div>

                      </div>

                      {/* EXISTING APPROVED PRICE */}

                      <div className="mt-6 border-t border-[#E5EAF5] pt-5">

                        <div className="flex items-center gap-2">

                          <ShieldCheck
                            size={15}
                            className="text-[#3654FF]"
                          />

                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">

                            Approved Wholesale Price

                          </p>

                        </div>

                        <p className="mt-3 text-xl font-extrabold text-[#3654FF]">

                          {pricesLoading

                            ? "Loading..."

                            : uniquePrices.length === 1 &&
                              validPrices.length ===
                                product.flavours.length

                              ? money(
                                  uniquePrices[0]
                                )

                              : validPrices.length === 0

                                ? "Price unavailable"

                                : uniquePrices.length > 1

                                  ? "Varies by flavour"

                                  : "See flavour prices"}

                        </p>

                        <p className="mt-2 text-xs leading-5 text-gray-500">

                          Admin-controlled price per
                          individual item

                        </p>

                      </div>

                      {/* UPDATED PRODUCT TOTAL COLOURS */}

                      <div className="mt-5 rounded-2xl border border-[#E3E8FF] bg-gradient-to-br from-[#EAF0FF] to-[#F5F7FF] p-4">

                        <div className="flex flex-wrap items-center justify-between gap-2">

                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500">

                            Product Total

                          </p>

                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#3654FF]">

                            {quantity} selected

                          </span>

                        </div>

                        <p className="mt-3 break-all text-xl font-extrabold text-[#3654FF]">

                          {productHasMissingPrice ||
                            productSubtotal === null

                            ? "Price unavailable"

                            : money(
                                productSubtotal
                              )}

                        </p>

                      </div>

                    </div>

                  </article>

                );
              }
            )}

          </div>

          {/* ================================= */}
          {/* UPDATED ORDER SUMMARY */}
          {/* ================================= */}

          <section className="mt-14 overflow-hidden rounded-[30px] border border-[#E5EAF5] bg-white shadow-[0_12px_40px_rgba(23,38,91,0.08)]">

            {/* UPDATED BLUE ORDER SUMMARY HEADER */}

            <div className="bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] p-6 text-white sm:p-8">

              <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">

                <div className="flex items-start gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10">

                    <ShoppingCart size={27} />

                  </div>

                  <div>

                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#CBD6FF]">

                      Your Wholesale Order

                    </p>

                    <h3 className="mt-2 font-serif text-3xl sm:text-4xl">

                      Order Summary

                    </h3>

                    <p className="mt-2 text-sm leading-6 text-white/75">

                      Review selected items and approved prices.

                    </p>

                  </div>

                </div>

                <div className="grid gap-3 sm:grid-cols-2">

                  <div className="min-w-0 rounded-2xl border border-white/20 bg-white/10 p-4 sm:min-w-[130px]">

                    <p className="text-xs text-white/70">

                      Total Items

                    </p>

                    <p className="mt-2 break-all text-3xl font-bold">

                      {totalQuantity}

                    </p>

                  </div>

                  <div className="min-w-0 rounded-2xl border border-white/20 bg-white/10 p-4 sm:min-w-[190px]">

                    <p className="text-xs text-white/70">

                      Estimated Total

                    </p>

                    <p className="mt-2 break-words text-2xl font-bold text-[#DCE6FF]">

                      {money(
                        totalOrderAmount
                      )}

                    </p>

                  </div>

                </div>

              </div>

            </div>

            {/* ORDER SUMMARY CONTENT */}

            <div className="p-6 sm:p-8">

              {selectedOrderItems.length > 0 ? (

                <div>

                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

                    <h4 className="text-sm font-extrabold">

                      Selected Products

                    </h4>

                    <span className="rounded-full bg-[#EDF1FF] px-3 py-1.5 text-xs font-bold text-[#3654FF]">

                      {selectedOrderItems.length}

                      {" "}product/flavour entries

                    </span>

                  </div>

                  <div className="space-y-3">

                    {selectedOrderItems.map(
                      (item) => (

                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-4"
                        >

                          <div className="flex min-w-0 items-center gap-4">

                            <img
                              src={item.image}
                              alt={item.name}
                              loading="lazy"
                              className="h-16 w-16 shrink-0 rounded-xl object-cover"
                            />

                            <div className="min-w-0">

                              <p className="text-sm font-bold">

                                {item.name}

                              </p>

                              <p className="mt-1 text-xs text-gray-500">

                                {item.size}

                                {" · "}

                                {item.flavour}

                              </p>

                              {!item.priceAvailable && (

                                <p className="mt-2 text-xs font-semibold text-red-600">

                                  Current price unavailable

                                </p>

                              )}

                            </div>

                          </div>

                          <div className="text-right">

                            <p className="text-xs font-medium text-gray-500 sm:text-sm">

                              {item.quantity}

                              {" × "}

                              {money(item.price)}

                            </p>

                            <p className="mt-2 break-all text-sm font-extrabold text-[#3654FF] sm:text-base">

                              {money(
                                item.subtotal
                              )}

                            </p>

                          </div>

                        </div>

                      )
                    )}

                  </div>

                </div>

              ) : (

                <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#DCE4FF] bg-[#FAFBFF] px-5 py-10 text-center">

                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#EDF1FF]">

                    <ShoppingCart
                      size={30}
                      strokeWidth={1.6}
                      className="text-[#3654FF]"
                    />

                  </div>

                  <h4 className="mt-5 font-serif text-2xl">

                    Your sweet selection awaits.

                  </h4>

                  <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">

                    No products selected yet.
                    Choose your favourite flavours
                    from the collection above.

                  </p>

                </div>

              )}

              {/* EXISTING WHOLESALE MINIMUM INFORMATION */}

              {selectedOrderItems.length > 0 &&
                belowMinimum.length > 0 && (

                  <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">

                    <AlertCircle
                      size={21}
                      className="shrink-0 text-amber-700"
                    />

                    <div>

                      <p className="text-sm font-bold text-amber-800">

                        Wholesale Minimum Quantity

                      </p>

                      <p className="mt-2 text-xs leading-6 text-amber-700">

                        Wholesale orders require at least{" "}

                        {WHOLESALE_MINIMUM}

                        {" "}units of each product/flavour
                        combination. You can adjust
                        quantities in your shopping cart
                        before checkout.

                      </p>

                    </div>

                  </div>

                )}

            </div>

          </section>

          {/* ================================= */}
          {/* UPDATED WHOLESALE CHECKOUT */}
          {/* ================================= */}

          <form
            onSubmit={submitWholesaleOrder}
            className="mt-9 rounded-[30px] border border-[#E5EAF5] bg-white p-6 shadow-[0_12px_40px_rgba(23,38,91,0.07)] sm:p-8"
          >

            <div className="flex items-start gap-4">

              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

                <ShoppingCart size={29} />

              </div>

              <div>

                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#3654FF]">

                  Complete Your Selection

                </p>

                <h3 className="mt-2 font-serif text-3xl sm:text-4xl">

                  Wholesale Checkout

                </h3>

                <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-600">

                  Add your selected products to the
                  shopping cart. Review quantities,
                  sign in as a wholesale customer
                  and complete your delivery and
                  payment details at checkout.

                </p>

              </div>

            </div>

            {/* =====================================
                UPDATED CHECKOUT WORKFLOW CARDS

                All decorative checkout cards use
                the existing company blue palette.
                ===================================== */}

            <div className="mt-8 grid gap-5 md:grid-cols-3">

              {/* STEP 01 */}

              <div className="rounded-2xl border border-[#DCE6FF] bg-gradient-to-br from-[#EAF0FF] to-white p-5">

                <div className="flex items-center justify-between">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm">

                    <ShoppingCart
                      size={22}
                      className="text-[#3654FF]"
                    />

                  </div>

                  <span className="font-serif text-3xl text-[#3654FF]">

                    01

                  </span>

                </div>

                <p className="mt-4 text-sm font-extrabold">

                  Review Your Cart

                </p>

                <p className="mt-2 text-xs leading-6 text-gray-600">

                  Review selected flavours,
                  quantities and the latest
                  wholesale prices.

                </p>

              </div>

              {/* STEP 02 */}

              <div className="rounded-2xl border border-[#DFE6FF] bg-gradient-to-br from-[#EDF1FF] to-white p-5">

                <div className="flex items-center justify-between">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm">

                    <Truck
                      size={22}
                      className="text-[#3654FF]"
                    />

                  </div>

                  <span className="font-serif text-3xl text-[#3654FF]">

                    02

                  </span>

                </div>

                <p className="mt-4 text-sm font-extrabold">

                  Delivery Details

                </p>

                <p className="mt-2 text-xs leading-6 text-gray-600">

                  Enter your shop information,
                  delivery address and GPS
                  location at checkout.

                </p>

              </div>

              {/* STEP 03 */}

              <div className="rounded-2xl border border-[#DCE6FF] bg-gradient-to-br from-[#F5F7FF] to-white p-5">

                <div className="flex items-center justify-between">

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm">

                    <ShieldCheck
                      size={22}
                      className="text-[#233BC8]"
                    />

                  </div>

                  <span className="font-serif text-3xl text-[#3654FF]">

                    03

                  </span>

                </div>

                <p className="mt-4 text-sm font-extrabold">

                  Choose Payment

                </p>

                <p className="mt-2 text-xs leading-6 text-gray-600">

                  Select cash, bank transfer,
                  cheque or credit payment
                  before confirming your order.

                </p>

              </div>

            </div>

            {/* EXISTING CART INFORMATION */}

            {cartCount > 0 && (

              <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#DFE6FF] bg-[#EDF1FF] p-5">

                <div className="flex items-center gap-3">

                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white">

                    <ShoppingCart
                      size={22}
                      className="text-[#3654FF]"
                    />

                  </div>

                  <div>

                    <p className="text-sm font-extrabold">

                      Existing Shopping Cart

                    </p>

                    <p className="mt-1 text-xs leading-5 text-gray-500">

                      {cartCount}

                      {" "}units are already saved
                      in your shopping cart.

                    </p>

                  </div>

                </div>

                <Link
                  to="/cart"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#3654FF] shadow-sm transition hover:bg-[#F8FAFF]"
                >

                  View Cart

                  <ArrowRight size={16} />

                </Link>

              </div>

            )}

            {/* EXISTING ERROR MESSAGE */}

            {checkoutError && (

              <div
                role="alert"
                className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
              >

                <AlertCircle
                  size={20}
                  className="shrink-0"
                />

                <p>

                  {checkoutError}

                </p>

              </div>

            )}

            {/* EXISTING SUCCESS MESSAGE */}

            {checkoutSuccess && (

              <div
                role="status"
                className="mt-6 flex items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-5 text-sm text-green-700"
              >

                <CheckCircle2
                  size={20}
                  className="shrink-0"
                />

                <p>

                  {checkoutSuccess}

                </p>

              </div>

            )}

            {/* UPDATED SELECTED TOTAL BACKGROUND */}

            <div className="mt-8 rounded-2xl border border-[#E3E8FF] bg-gradient-to-r from-[#EAF0FF] to-[#F5F7FF] p-5 sm:p-6">

              <div className="flex flex-wrap items-center justify-between gap-6">

                <div className="min-w-0">

                  <p className="text-xs font-medium text-gray-500">

                    Selected Product Subtotal

                  </p>

                  <p className="mt-2 break-words text-3xl font-extrabold text-[#3654FF]">

                    {money(
                      totalOrderAmount
                    )}

                  </p>

                  <p className="mt-2 text-xs text-gray-500">

                    {selectedOrderItems.length}

                    {" "}product/flavour entries

                    {" · "}

                    {totalQuantity}

                    {" "}units

                  </p>

                </div>

                <div className="flex w-full flex-wrap gap-3 lg:w-auto">

                  {/* EXISTING CLEAR SELECTION */}

                  <button
                    type="button"
                    disabled={
                      addingToCart ||
                      selectedOrderItems.length === 0
                    }
                    onClick={() => {

                      if (submissionRef.current) {
                        return;
                      }

                      setQuantities(
                        createInitialQuantities()
                      );

                      setCheckoutError("");

                      setCheckoutSuccess("");
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#DCE4FF] bg-white px-6 py-3.5 text-sm font-bold text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-40"
                  >

                    Clear Selection

                  </button>

                  {/* EXISTING ADD TO CART */}

                  <button
                    type="submit"
                    disabled={!canAddToCart}
                    className={`${primaryButtonClass} flex-1 disabled:cursor-not-allowed disabled:opacity-50 disabled:transform-none lg:flex-none`}
                  >

                    {addingToCart ? (

                      <>

                        <RefreshCw
                          size={18}
                          className="motion-safe:animate-spin"
                        />

                        Verifying Prices...

                      </>

                    ) : pricesLoading ||
                      pricesRefreshing ? (

                      <>

                        <RefreshCw
                          size={18}
                          className="motion-safe:animate-spin"
                        />

                        Checking Prices...

                      </>

                    ) : (

                      <>

                        <ShoppingCart size={19} />

                        Add to Cart & Continue

                        <ArrowRight
                          size={18}
                          className="transition-transform motion-safe:group-hover:translate-x-1"
                        />

                      </>

                    )}

                  </button>

                </div>

              </div>

            </div>

            <div className="mt-5 flex items-start gap-2">

              <ShieldCheck
                size={17}
                className="mt-0.5 shrink-0 text-[#3654FF]"
              />

              <p className="text-xs leading-6 text-gray-500">

                Adding products to your shopping cart
                does not create an order or collect
                a payment. Your order will be submitted
                after completing the existing wholesale
                checkout process.

              </p>

            </div>

          </form>

          <p className="mx-auto mt-6 max-w-2xl text-center text-xs leading-6 text-gray-500">

            Prices are maintained by the company
            administrator. The final order total
            is calculated and verified by the backend.

          </p>

        </div>

      </section>

      {/* ==========================================
          EXISTING PROMOTIONAL OFFERS

          Remains in the middle of the homepage.

          Banner images and details are managed
          through the existing Admin dashboard.

          Automatically hides when no currently
          published banners are available.

          Mounted only once.

          Existing functionality unchanged.
          ========================================== */}

      <HomepageBannerCarousel />

      {/* ==========================================
          EXISTING CREATIVE BULK ORDER SECTION
          ========================================== */}

      <BulkOrderSection />

      {/* ==========================================
          EXISTING WHOLESALE BUSINESS SECTION
          ========================================== */}

      <WholesaleBusinessSection
        sampleProducts={sampleProducts}
      />

      {/* ==========================================
          EXISTING HOW TO ORDER SECTION
          ========================================== */}

      <HowToOrderSection
        orderingSteps={orderingSteps}
      />

      {/* ================================= */}
      {/* UPDATED OCCASIONS */}
      {/* ================================= */}

      <OccasionsSection />

      {/* ================================= */}
      {/* UPDATED OUR STORY */}
      {/* ================================= */}

      <OurStorySection />

      {/* ================================= */}
      {/* UPDATED FAQ */}
      {/* ================================= */}

      <FAQSection />

      {/* ================================= */}
      {/* UPDATED FINAL CTA */}
      {/* ================================= */}

      <FinalCTASection />

    </main>

  );
}