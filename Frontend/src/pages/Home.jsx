import { useState } from "react";

import { Link } from "react-router-dom";

import {
  ArrowRight,
  Heart,
  IceCreamCone,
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

// ==========================================
// EXISTING HOMEPAGE SECTION COMPONENTS
//
// All existing components preserved.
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
// UPDATED: HOMEPAGE PRODUCT DEFINITIONS
//
// Marketing and product display purposes only.
//
// Actual wholesale prices, flavour availability,
// quantity selection and checkout are handled
// by Shop.jsx.
//
// No wholesale prices are hardcoded here.
// ==========================================

const HOMEPAGE_PRODUCTS = [
  {
    id: "ice-cream-cup",

    name: "Ice Cream Cup",

    size: "80ml",

    unit: "cup",

    category: "Ice Cream Cup",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "A little cup of creamy happiness, perfect for enjoying your favourite flavour anytime.",

    image:
      "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800",

    colour:
      "bg-[#EAF0FF]",

    icon: IceCreamCone,
  },

  {
    id: "popsicle",

    name: "Popsicle",

    size: "1 piece",

    unit: "popsicle",

    category: "Popsicle",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "A delightful frozen treat to make warm days cooler and everyday moments sweeter.",

    image:
      "https://images.unsplash.com/photo-1488900128323-21503983a07e?w=800",

    colour:
      "bg-[#DCE6FF]",

    icon: Snowflake,
  },

  {
    id: "ice-packet",

    name: "Ice Packet",

    size: "1 packet",

    unit: "packet",

    category: "Ice Packet",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "A refreshing little frozen delight, perfect for a quick and enjoyable sweet treat.",

    // The previous mountain landscape was
    // unrelated to the actual ice packet.
    //
    // An existing matching product photograph
    // will be used from products.js if available.
    //
    // Otherwise, the product image component
    // displays a branded placeholder.

    image: null,

    colour:
      "bg-[#F5F7FF]",

    icon: Snowflake,
  },

  {
    id: "yoghurt-drink",

    name: "Yoghurt Drink",

    size: "1 bottle",

    unit: "bottle",

    category: "Yoghurt Drink",

    flavours: ["Yoghurt"],

    description:
      "A smooth and refreshing yoghurt drink to enjoy throughout your day.",

    image:
      "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=800",

    colour:
      "bg-[#EAF0FF]",

    icon: Package,
  },

  {
    id: "500ml-tub",

    name: "Ice Cream Tub",

    size: "500ml",

    unit: "tub",

    category: "Ice Cream Tub",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "The perfect size for a small gathering, a relaxing evening or a delicious treat at home.",

    image:
      "https://images.unsplash.com/photo-1560008581-09826d1de69e?w=800",

    colour:
      "bg-[#DCE6FF]",

    icon: IceCreamCone,
  },

  {
    id: "1l-tub",

    name: "Ice Cream Tub",

    size: "1 Litre",

    unit: "tub",

    category: "Ice Cream Tub",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "Bring the family together over generous scoops of delicious ice cream.",

    image:
      "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800",

    colour:
      "bg-[#FFF9F3]",

    icon: IceCreamCone,
  },

  {
    id: "2l-tub",

    name: "Ice Cream Tub",

    size: "2 Litres",

    unit: "tub",

    category: "Ice Cream Tub",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "More scoops to share with friends and family during your favourite celebrations.",

    image:
      "https://images.unsplash.com/photo-1505394033641-40c6ad1178d7?w=800",

    colour:
      "bg-[#F5F7FF]",

    icon: Gift,
  },

  {
    id: "4l-bag",

    name: "Ice Cream Bag",

    size: "4 Litres",

    unit: "bag",

    category: "Ice Cream Bag",

    flavours: [
      "Vanilla",
      "Chocolate",
      "Fruit & Nut",
    ],

    description:
      "A larger ice cream option for businesses, parties and occasions that deserve more happiness.",

    image:
      "https://images.unsplash.com/photo-1516559828984-fb3b99548b21?w=800",

    colour:
      "bg-[#EAF0FF]",

    icon: Package,
  },
];

// ==========================================
// NEW: HOMEPAGE PRODUCT CATEGORIES
//
// Used only for browsing marketing cards.
//
// These categories do not modify shopping cart
// quantities or wholesale product selections.
// ==========================================

const PRODUCT_CATEGORIES = [
  "All",
  "Ice Cream Cup",
  "Popsicle",
  "Ice Packet",
  "Yoghurt Drink",
  "Ice Cream Tub",
  "Ice Cream Bag",
];

// ==========================================
// UPDATED: STATIC FAQ DATA
//
// Ordering information now directs customers
// to the Flavours page.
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
      "Visit our Flavours page to explore our product collection and view the current wholesale prices provided by our company.",

    link: "/flavours",

    linkLabel: "Explore Our Flavours",
  },

  {
    question:
      "Can the Sales Representative change prices?",

    answer:
      "No. Product prices are managed by authorized company administrators.",
  },

  {
    question:
      "How do I place an order?",

    answer:
      "Visit the Flavours page, select your favourite products, flavours and quantities, review your shopping cart and complete the existing wholesale checkout process.",

    link: "/flavours",

    linkLabel: "Start Shopping",
  },
];

// ==========================================
// UPDATED: EXISTING ORDERING STEPS
// ==========================================

const orderingSteps = [
  {
    number: "01",

    title: "Choose your favourites",

    description:
      "Visit the Flavours page to browse our collection, view current wholesale prices and select your required products.",
  },

  {
    number: "02",

    title: "Review your cart",

    description:
      "Check each selected product, flavour, quantity and its calculated total in your shopping cart.",
  },

  {
    number: "03",

    title: "Complete checkout",

    description:
      "Enter your shop and delivery details, select your payment method and submit your order.",
  },
];

// ==========================================
// EXISTING BRAND-COLOURED OCCASIONS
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
// EXISTING BRAND-COLOURED BENEFITS
// ==========================================

const benefits = [
  {
    icon: Heart,

    title: "Made with Care",

    description:
      "Happiness in every scoop",

    colour:
      "bg-[#EAF0FF] text-[#3654FF]",
  },

  {
    icon: IceCreamCone,

    title: "Delicious Flavours",

    description:
      "Something for every taste",

    colour:
      "bg-[#DCE6FF] text-[#233BC8]",
  },

  {
    icon: Gift,

    title: "Every Occasion",

    description:
      "Little treats and big celebrations",

    colour:
      "bg-[#F5F7FF] text-[#3654FF]",
  },

  {
    icon: Package,

    title: "Wholesale Available",

    description:
      "Sweet solutions for your business",

    colour:
      "bg-[#EAF0FF] text-[#17265B]",
  },
];

// ==========================================
// NEW: FLAVOUR DISPLAY STYLES
//
// Decorative display labels only.
//
// These are not flavour selection controls.
// ==========================================

const FLAVOUR_STYLES = {
  vanilla: {
    container:
      "border-[#E5EAF5] bg-[#FFF9F3] text-[#17265B]",

    dot:
      "bg-[#D6C7AA]",
  },

  chocolate: {
    container:
      "border-[#E5EAF5] bg-[#F5F2EF] text-[#17265B]",

    dot:
      "bg-[#795548]",
  },

  "fruit & nut": {
    container:
      "border-[#DCE6FF] bg-[#EDF1FF] text-[#17265B]",

    dot:
      "bg-[#3654FF]",
  },

  yoghurt: {
    container:
      "border-[#E5EAF5] bg-white text-[#17265B]",

    dot:
      "bg-[#B8C6FF]",
  },
};

// ==========================================
// EXISTING BRAND BUTTON STYLES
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
// EXISTING REUSABLE SECTION LABEL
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
// NEW: NORMALIZE PRODUCT IDENTIFIERS
//
// Used only for matching existing product
// images from products.js.
// ==========================================

function normalizeProductId(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

// ==========================================
// NEW: FIND EXISTING PRODUCT IMAGE
//
// Reuse a matching image from products.js
// where available.
//
// No new backend endpoint is required.
//
// Prevent the previously unrelated mountain
// landscape image from being used for the
// Ice Packet product.
// ==========================================

function resolveProductImage(product) {

  const existingProducts =
    Array.isArray(products)
      ? products
      : [];

  const existingProduct =
    existingProducts.find(
      (item) =>
        normalizeProductId(
          item?.productId ??
          item?.id
        ) ===
        normalizeProductId(
          product.id
        )
    );

  const existingImage =
    existingProduct?.image;

  if (
    typeof existingImage === "string" &&
    existingImage.trim()
  ) {

    const unrelatedIcePacketImage =
      product.id === "ice-packet" &&
      existingImage.includes(
        "photo-1501446529957-6226bd447c46"
      );

    if (!unrelatedIcePacketImage) {

      return existingImage.trim();
    }
  }

  return product.image || null;
}

// ==========================================
// NEW: SAFE PRODUCT IMAGE
//
// Display a branded placeholder if a product
// photograph is missing or fails to load.
//
// No incorrect product image is substituted.
// ==========================================

function ProductImage({
  src,
  alt,
  Icon = IceCreamCone,
  className = "",
}) {

  const [failedSource, setFailedSource] =
    useState(null);

  const imageAvailable =
    typeof src === "string" &&
    src.trim() !== "" &&
    failedSource !== src;

  if (!imageAvailable) {

    return (

      <div
        role="img"
        aria-label={`${alt} product image unavailable`}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] ${className}`}
      >

        <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/80 bg-white/60 shadow-sm">

          <Icon
            size={48}
            strokeWidth={1.3}
            className="text-[#3654FF]"
          />

        </div>

        <p className="mt-4 text-sm font-bold text-[#17265B]">

          {alt}

        </p>

      </div>

    );
  }

  return (

    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() =>
        setFailedSource(src)
      }
      className={className}
    />

  );
}

// ==========================================
// EXISTING CREATIVE HERO SECTION
//
// Brand colours and existing layout preserved.
//
// Product browsing continues under /flavours.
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
            cream and refreshing frozen treats
            made to bring happiness to every
            moment.

          </p>

          {/* HERO BUTTONS */}

          <div className="mt-8 flex flex-wrap gap-4">

            <Link
              to="/flavours"
              className={primaryButtonClass}
            >

              <IceCreamCone size={20} />

              Explore Our Flavours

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

          {/* BROWSE HOMEPAGE PRODUCTS */}

          <a
            href="#wholesale-collection"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#3654FF] hover:underline"
          >

            Discover our product range

            <ChevronDown size={17} />

          </a>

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
              alt="Delicious ice cream dessert"
              fetchPriority="high"
              decoding="async"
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

      {/* SECTION TRANSITION */}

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
// EXISTING CREATIVE BENEFITS SECTION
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
// NEW: DISPLAY-ONLY PRODUCT FLAVOUR LABEL
//
// No click or quantity selection functionality.
// ==========================================

function FlavourLabel({
  flavour,
}) {

  const style =
    FLAVOUR_STYLES[
      String(flavour)
        .trim()
        .toLowerCase()
    ] || {
      container:
        "border-[#DCE6FF] bg-[#EDF1FF] text-[#17265B]",

      dot:
        "bg-[#3654FF]",
    };

  return (

    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-semibold sm:text-xs ${style.container}`}
    >

      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`}
      />

      {flavour}

    </span>

  );
}

// ==========================================
// NEW: HOMEPAGE MARKETING PRODUCT CARD
//
// Display-only card:
//
// - Product photograph
// - Product name
// - Product size
// - Product description
// - Representative flavours
// - Explore Flavours button
//
// No price calculations.
// No quantity selection.
// No add-to-cart handlers.
// ==========================================

function HomeProductCard({
  product,
}) {

  const Icon =
    product.icon || IceCreamCone;

  const productImage =
    resolveProductImage(product);

  return (

    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-[28px] border border-[#E5EAF5] bg-white shadow-[0_8px_30px_rgba(23,38,91,0.06)] transition duration-300 hover:border-[#B8C6FF] hover:shadow-[0_18px_45px_rgba(23,38,91,0.12)] motion-safe:hover:-translate-y-2">

      {/* ================================== */}
      {/* PRODUCT PHOTOGRAPH */}
      {/* ================================== */}

      <Link
        to="/flavours"
        aria-label={`Explore ${product.name} ${product.size}`}
        className={`relative block h-64 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3654FF] ${product.colour}`}
      >

        <ProductImage
          src={productImage}
          alt={`${product.name} ${product.size}`}
          Icon={Icon}
          className="h-full w-full object-cover transition duration-700 motion-safe:group-hover:scale-105"
        />

        {/* IMAGE OVERLAY */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17265B]/20 via-transparent to-transparent"
        />

        {/* PRODUCT SIZE */}

        <span className="absolute left-4 top-4 rounded-full border border-white/80 bg-white/95 px-4 py-2 text-xs font-extrabold text-[#3654FF] shadow-sm backdrop-blur-sm">

          {product.size}

        </span>

        {/* PRODUCT LINK ICON */}

        <span className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/80 bg-white/95 text-[#3654FF] shadow-sm transition group-hover:bg-[#3654FF] group-hover:text-white">

          <ArrowRight
            size={20}
            strokeWidth={1.8}
          />

        </span>

      </Link>

      {/* BRAND COLOUR STRIP */}

      <div
        aria-hidden="true"
        className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
      />

      {/* ================================== */}
      {/* PRODUCT DETAILS */}
      {/* ================================== */}

      <div className="flex flex-1 flex-col p-5 sm:p-6">

        <div className="flex items-start justify-between gap-3">

          <div className="min-w-0">

            <h3 className="font-serif text-2xl leading-tight text-[#17265B]">

              {product.name}

            </h3>

            <p className="mt-2 text-xs font-semibold text-[#3654FF]">

              {product.size}

            </p>

          </div>

          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#3654FF] ${product.colour}`}>

            <Icon
              size={23}
              strokeWidth={1.7}
            />

          </div>

        </div>

        {/* PRODUCT DESCRIPTION */}

        <p className="mt-4 flex-1 text-sm leading-7 text-gray-600">

          {product.description}

        </p>

        {/* PRODUCT FLAVOURS */}

        <div className="mt-5 border-t border-[#E5EAF5] pt-5">

          <p className="text-xs font-bold text-[#17265B]">

            Flavours

          </p>

          <div className="mt-3 flex flex-wrap gap-2">

            {product.flavours.map(
              (flavour) => (

                <FlavourLabel
                  key={flavour}
                  flavour={flavour}
                />

              )
            )}

          </div>

        </div>

        {/* EXPLORE FLAVOURS BUTTON */}

        <Link
          to="/flavours"
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-full border border-[#DCE6FF] bg-[#F5F7FF] px-4 py-3.5 text-xs font-bold text-[#3654FF] transition hover:border-[#3654FF] hover:bg-[#3654FF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] sm:text-sm"
        >

          Explore Flavours

          <ArrowRight
            size={17}
            className="transition-transform motion-safe:group-hover:translate-x-1"
          />

        </Link>

      </div>

    </article>

  );
}

// ==========================================
// NEW: HOMEPAGE PRODUCT SHOWCASE
//
// Replaces the original homepage wholesale
// ordering collection.
//
// Supports product category browsing only.
//
// Removed from homepage:
//
// - Quantity selection
// - Wholesale price refresh
// - Product subtotals
// - Order Summary
// - Wholesale Checkout
//
// Product ordering remains under /flavours.
// ==========================================

function HomeProductShowcase() {

  const [
    selectedCategory,
    setSelectedCategory,
  ] = useState("All");

  // ========================================
  // DISPLAY MARKETING PRODUCTS ONLY
  // ========================================

  const displayedProducts =
    selectedCategory === "All"
      ? HOMEPAGE_PRODUCTS
      : HOMEPAGE_PRODUCTS.filter(
          (product) =>
            product.category ===
            selectedCategory
        );

  return (

    <section
      id="wholesale-collection"
      className="relative scroll-mt-24 overflow-hidden bg-gradient-to-b from-[#FFF9F3] via-white to-[#FFF9F3] px-6 py-20 lg:px-10 lg:py-24"
    >

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-24 h-80 w-80 rounded-full bg-[#DCE6FF]/35 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-40 h-96 w-96 rounded-full bg-[#DCE6FF]/45 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl">

        {/* ================================== */}
        {/* COLLECTION INTRODUCTION */}
        {/* ================================== */}

        <div className="mx-auto max-w-3xl text-center">

          <SectionLabel icon={IceCreamCone}>

            Our Product Collection

          </SectionLabel>

          <h2 className="mt-6 font-serif text-4xl leading-tight text-[#17265B] sm:text-5xl lg:text-6xl">

            Something sweet

            <span className="mt-2 block text-[#3654FF]">

              for everyone.

            </span>

          </h2>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-gray-600 sm:text-base">

            Discover our range of creamy ice
            creams, refreshing popsicles,
            delightful frozen treats and
            yoghurt drinks. From little
            everyday treats to big family
            celebrations, find something you love.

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

        {/* ================================== */}
        {/* PRODUCT CATEGORY FILTERS */}
        {/* ================================== */}

        <div
          aria-label="Product categories"
          className="mt-10 flex flex-wrap justify-center gap-2.5 sm:gap-3"
        >

          {PRODUCT_CATEGORIES.map(
            (category) => {

              const active =
                selectedCategory === category;

              return (

                <button
                  key={category}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedCategory(
                      category
                    )
                  }
                  className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition sm:px-5 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2 ${
                    active
                      ? "border-[#3654FF] bg-[#3654FF] text-white shadow-[0_5px_16px_rgba(54,84,255,0.2)]"
                      : "border-[#E5EAF5] bg-white text-[#17265B] hover:border-[#A8B8FF] hover:bg-[#EDF1FF] hover:text-[#3654FF]"
                  }`}
                >

                  {category}

                </button>

              );
            }
          )}

        </div>

        {/* ================================== */}
        {/* PRODUCT COLLECTION TOOLBAR */}
        {/* ================================== */}

        <div className="mb-6 mt-9 flex flex-wrap items-center justify-between gap-4">

          <div>

            <h3 className="font-serif text-2xl text-[#17265B]">

              {selectedCategory === "All"
                ? "Explore Our Products"
                : selectedCategory}

            </h3>

            <p
              aria-live="polite"
              className="mt-1 text-xs text-gray-500"
            >

              {displayedProducts.length}

              {" "}

              {displayedProducts.length === 1
                ? "product variation"
                : "product variations"}

            </p>

          </div>

          <Link
            to="/flavours"
            className="inline-flex items-center gap-2 rounded-full border border-[#DCE6FF] bg-white px-5 py-2.5 text-xs font-bold text-[#3654FF] shadow-sm transition hover:border-[#3654FF] hover:bg-[#EDF1FF] sm:text-sm"
          >

            View Full Collection

            <ArrowRight size={16} />

          </Link>

        </div>

        {/* ================================== */}
        {/* MARKETING PRODUCT GRID */}
        {/* ================================== */}

        <div className="grid gap-6 sm:grid-cols-2 lg:gap-7 xl:grid-cols-4">

          {displayedProducts.map(
            (product) => (

              <HomeProductCard
                key={product.id}
                product={product}
              />

            )
          )}

        </div>

        {/* ================================== */}
        {/* BROWSE AND ORDER CTA */}
        {/* ================================== */}

        <div className="relative mt-12 overflow-hidden rounded-[30px] border border-[#DCE6FF] bg-gradient-to-br from-[#EAF0FF] via-[#F5F7FF] to-white p-7 shadow-sm sm:p-10">

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-[#DCE6FF]/70 blur-2xl"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 left-1/3 h-52 w-52 rounded-full bg-[#DCE6FF]/50 blur-2xl"
          />

          <div className="relative flex flex-col items-start justify-between gap-7 lg:flex-row lg:items-center">

            <div className="flex max-w-2xl items-start gap-4">

              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-[#3654FF] shadow-sm sm:h-16 sm:w-16">

                <Package
                  size={29}
                  strokeWidth={1.7}
                />

              </div>

              <div>

                <h3 className="font-serif text-2xl leading-tight text-[#17265B] sm:text-3xl">

                  Found something you love?

                </h3>

                <p className="mt-3 text-sm leading-7 text-gray-600">

                  Visit our Flavours page to
                  discover currently available
                  flavours, view approved wholesale
                  prices and order products for
                  your business or next celebration.

                </p>

              </div>

            </div>

            <Link
              to="/flavours"
              className={`${primaryButtonClass} w-full shrink-0 sm:w-auto`}
            >

              <IceCreamCone size={19} />

              Explore Products & Order

              <ArrowRight
                size={18}
                className="transition-transform motion-safe:group-hover:translate-x-1"
              />

            </Link>

          </div>

        </div>

        {/* PRODUCT AVAILABILITY INFORMATION */}

        <p className="mx-auto mt-5 max-w-2xl text-center text-xs leading-6 text-gray-500">

          Product information is displayed
          for browsing purposes. Current
          flavour availability and wholesale
          prices can be viewed on the Flavours page.

        </p>

      </div>

    </section>

  );
}

// ==========================================
// EXISTING CREATIVE OCCASIONS SECTION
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

          {occasions.map((item) => {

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
                    decoding="async"
                    className="h-full w-full object-cover transition duration-700 motion-safe:group-hover:scale-105"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/30 to-transparent" />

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
// EXISTING CREATIVE OUR STORY SECTION
//
// Brand layout preserved.
//
// Previously unrelated landscape photograph
// replaced with an existing ice cream image.
// ==========================================

function OurStorySection() {

  return (

    <section className="relative isolate overflow-hidden border-y border-[#E5EAF5] bg-gradient-to-br from-[#EAF0FF] via-[#F5F7FF] to-[#DCE6FF] px-6 py-20 lg:px-10 lg:py-24">

      <div
        aria-hidden="true"
        className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#DCE6FF]/70 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 md:grid-cols-2 lg:gap-20">

        {/* STORY IMAGE */}

        <div className="relative">

          <div
            aria-hidden="true"
            className="absolute -left-4 -top-4 h-28 w-28 rounded-full bg-[#A8B8FF]/60"
          />

          <div className="relative rounded-[36px] border border-white bg-white/70 p-2 shadow-xl sm:p-3">

            <img
              src="https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=1000"
              alt="Delicious ice cream"
              loading="lazy"
              decoding="async"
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

        {/* STORY CONTENT */}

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
// UPDATED: EXISTING FAQ SECTION
//
// FAQ content now directs customers to
// the Flavours page for ordering.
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
            Discover more about our products
            and wholesale ordering process.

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
                className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#3654FF] hover:underline"
              >

                View ordering guide

                <ArrowRight size={17} />

              </Link>

            </div>

          </div>

        </div>

        {/* FAQ ACCORDION */}

        <div className="space-y-4">

          {faqs.map((faq) => (

            <details
              key={faq.question}
              className="group rounded-2xl border border-[#E5EAF5] bg-white shadow-sm transition hover:border-[#B8C6FF] open:border-[#B8C6FF] open:shadow-md"
            >

              <summary className="flex cursor-pointer list-none items-center gap-4 rounded-2xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] sm:p-6 [&::-webkit-details-marker]:hidden">

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">

                  <HelpCircle size={18} />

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

                <p className="text-sm leading-7 text-gray-600">

                  {faq.answer}

                </p>

                {faq.link && (

                  <Link
                    to={faq.link}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#3654FF] hover:underline"
                  >

                    {faq.linkLabel}

                    <ArrowRight size={16} />

                  </Link>

                )}

              </div>

            </details>

          ))}

        </div>

      </div>

    </section>

  );
}

// ==========================================
// EXISTING CREATIVE FINAL CTA
//
// Existing wholesale and flavours routes
// remain unchanged.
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
          always something delicious waiting
          for you.

          Explore our product collection and
          discover your favourite flavours.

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
// UPDATED: MAIN HOMEPAGE
//
// Homepage is now a marketing-focused page.
//
// Responsibilities:
//
// 1. Promote Sathutu Sina Dairies.
// 2. Display company products.
// 3. Display Admin-managed promotional banners.
// 4. Promote wholesale business opportunities.
// 5. Provide ordering information.
// 6. Display company story and FAQs.
// 7. Direct customers to the Flavours page.
//
// ==========================================
// REMOVED FROM HOMEPAGE
// ==========================================
//
// - Wholesale price fetching and polling.
// - Product quantity states.
// - Price calculation helpers.
// - Product subtotal calculations.
// - Order Summary.
// - Wholesale Checkout.
// - Add-to-cart submission.
// - Direct shopping cart context dependency.
//
// ==========================================
// EXISTING FUNCTIONALITY PRESERVED
// ==========================================
//
// Actual wholesale ordering remains on Shop.jsx.
//
// CartContext.jsx remains unchanged.
//
// Cart.jsx remains unchanged.
//
// Checkout.jsx remains unchanged.
//
// Existing backend controllers, payment services
// and price management remain unchanged.
//
// Existing imported marketing components remain
// mounted exactly once.
// ==========================================

export default function Home() {

  // ========================================
  // EXISTING SAMPLE PRODUCTS
  //
  // Preserve WholesaleBusinessSection props.
  // ========================================

  const sampleProducts =
    Array.isArray(products)
      ? products.slice(0, 3)
      : [];

  // ========================================
  // HOMEPAGE RENDER
  // ========================================

  return (

    <main className="bg-[#FFF9F3] text-[#17265B]">

      {/* ================================= */}
      {/* EXISTING HERO SECTION */}
      {/* ================================= */}

      <HeroSection />

      {/* ================================= */}
      {/* EXISTING BENEFITS SECTION */}
      {/* ================================= */}

      <BenefitsSection />

      {/* ================================= */}
      {/* NEW MARKETING PRODUCT SHOWCASE */}
      {/* ================================= */}

      <HomeProductShowcase />

      {/* ==========================================
          EXISTING PROMOTIONAL OFFERS

          Banner images and details remain managed
          through the existing Admin dashboard.

          Existing component preserved.

          Mounted only once.
          ========================================== */}

      <HomepageBannerCarousel />

      {/* ==========================================
          EXISTING BULK ORDER MARKETING SECTION
          ========================================== */}

      <BulkOrderSection />

      {/* ==========================================
          EXISTING WHOLESALE BUSINESS SECTION

          Existing sampleProducts prop preserved.
          ========================================== */}

      <WholesaleBusinessSection
        sampleProducts={sampleProducts}
      />

      {/* ==========================================
          EXISTING HOW TO ORDER SECTION

          Updated ordering descriptions direct
          customers to the Flavours page.
          ========================================== */}

      <HowToOrderSection
        orderingSteps={orderingSteps}
      />

      {/* ================================= */}
      {/* EXISTING OCCASIONS SECTION */}
      {/* ================================= */}

      <OccasionsSection />

      {/* ================================= */}
      {/* EXISTING OUR STORY SECTION */}
      {/* ================================= */}

      <OurStorySection />

      {/* ================================= */}
      {/* UPDATED FAQ SECTION */}
      {/* ================================= */}

      <FAQSection />

      {/* ================================= */}
      {/* EXISTING FINAL CTA */}
      {/* ================================= */}

      <FinalCTASection />

    </main>

  );
}