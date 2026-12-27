import { Link } from "react-router-dom";

import {
  ArrowRight,
  IceCreamCone,
  PartyPopper,
  Store,
  Package,
  Sparkles,
  Heart,
} from "lucide-react";

// =========================================================
// SEVENTEEN ICE CREAM BRAND COLOURS
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #DCE6FF
// Soft Blue:  #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Existing brand colours, responsive layout,
// photography and animations are preserved.
// =========================================================


// =========================================================
// BULK ORDER CUSTOMER CATEGORIES
//
// Existing customer categories preserved.
//
// This information is promotional only.
// =========================================================

const bulkCategories = [

  {
    title: "Special Events",

    icon: PartyPopper,

    color: "text-[#3654FF]",

    background: "bg-[#EAF0FF]",
  },

  {
    title: "Retail Shops",

    icon: Store,

    color: "text-[#3654FF]",

    background: "bg-[#DCE6FF]",
  },

  {
    title: "Bulk Orders",

    icon: Package,

    color: "text-[#17265B]",

    background: "bg-[#EDF1FF]",
  },

];

// =========================================================
// NEW: WHOLESALE ORDERING PAGE
//
// Previous destination:
//
// /wholesale
//
// Updated destination:
//
// /flavours
//
// The Flavours page now contains:
//
// - Product collection.
// - Current Admin-approved wholesale prices.
// - Flavour and quantity selection.
// - Order Summary.
// - Wholesale Checkout.
// - Shopping cart continuation.
//
// The homepage remains a marketing page.
// =========================================================

const WHOLESALE_ORDER_ROUTE = "/flavours";

// =========================================================
// BULK ORDER PROMOTIONAL SECTION
//
// This component is responsible only for promoting
// ice cream products and wholesale opportunities.
//
// No backend API requests.
// No price calculations.
// No quantity selection.
// No shopping cart modifications.
// No order submission.
// No payment processing.
// No database modifications.
//
// Existing component appearance is preserved.
//
// Customers are redirected to the Flavours page
// to begin the existing wholesale ordering process.
// =========================================================

export default function BulkOrderSection() {

  return (

    <section
      id="bulk-orders"
      aria-labelledby="bulk-orders-heading"
      className="relative overflow-hidden bg-[#FFF9F3] px-5 py-14 sm:px-6 lg:px-10 lg:py-20"
    >

      <div className="mx-auto max-w-7xl">

        {/* ============================================= */}
        {/* MAIN PROMOTIONAL CONTAINER */}
        {/* ============================================= */}

        <div className="relative isolate overflow-hidden rounded-[32px] border border-white/80 bg-gradient-to-br from-[#DCE6FF] via-[#EDF1FF] to-[#FFF9F3] shadow-[0_20px_60px_rgba(23,38,91,0.08)] sm:rounded-[42px]">

          {/* =========================================== */}
          {/* EXISTING DECORATIVE BACKGROUND ELEMENTS */}
          {/* =========================================== */}

          {/* SOFT WHITE BACKGROUND */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-white/40 blur-2xl"
          />

          {/* SOFT BLUE BACKGROUND */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-[#DCE6FF]/60 blur-3xl"
          />

          {/* LIGHT BLUE BACKGROUND */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#C8D5FF]/60 blur-2xl"
          />

          {/* DECORATIVE SPARKLES */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[45%] top-12 hidden text-[#3654FF]/20 lg:block"
          >

            <Sparkles
              size={45}
              strokeWidth={1.3}
            />

          </div>

          {/* DECORATIVE ICE CREAM ICON */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 left-[44%] hidden rotate-12 text-[#3654FF]/25 lg:block"
          >

            <IceCreamCone
              size={65}
              strokeWidth={1.2}
            />

          </div>

          {/* =========================================== */}
          {/* EXISTING MAIN CONTENT GRID */}
          {/* =========================================== */}

          <div className="relative grid items-center gap-10 p-7 sm:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:p-16">

            {/* ========================================= */}
            {/* LEFT SIDE — PROMOTIONAL INFORMATION */}
            {/* ========================================= */}

            <div>

              {/* ===================================== */}
              {/* PROMOTIONAL LABEL */}
              {/* ===================================== */}

              <div className="inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/70 px-4 py-2 shadow-sm backdrop-blur-sm">

                <Sparkles
                  size={15}
                  className="text-[#3654FF]"
                />

                <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF] sm:text-xs">

                  More Scoops. More Smiles.

                </span>

              </div>

              {/* ===================================== */}
              {/* EXISTING MAIN HEADING */}
              {/* ===================================== */}

              <h2
                id="bulk-orders-heading"
                className="mt-7 font-serif text-4xl leading-[1.12] text-[#17265B] sm:text-5xl lg:text-6xl"
              >

                Big celebrations

                <br className="hidden sm:block" />

                {" "}deserve

                <span className="block italic text-[#3654FF]">

                  bigger scoops.

                </span>

              </h2>

              {/* ===================================== */}
              {/* EXISTING PROMOTIONAL DESCRIPTION */}
              {/* ===================================== */}

              <p className="mt-6 max-w-xl text-sm leading-8 text-[#596680] sm:text-base">

                From birthday parties and corporate
                celebrations to neighbourhood shops
                and restaurants, make every occasion
                sweeter with our delicious ice cream
                collection.

              </p>

              {/* =======================================
                  EXISTING CUSTOMER CATEGORIES

                  Special Events
                  Retail Shops
                  Bulk Orders

                  Existing icons and brand colours
                  are preserved.
                  ======================================= */}

              <div className="mt-7 flex flex-wrap gap-3">

                {bulkCategories.map((category) => {

                  const Icon = category.icon;

                  return (

                    <div
                      key={category.title}
                      className="group inline-flex items-center gap-2 rounded-full border border-white/90 bg-white/80 px-3 py-2.5 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-md"
                    >

                      {/* CATEGORY ICON */}

                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full ${category.background} ${category.color}`}
                      >

                        <Icon size={16} />

                      </div>

                      {/* CATEGORY TITLE */}

                      <span className="pr-1 text-xs font-bold text-[#17265B]">

                        {category.title}

                      </span>

                    </div>

                  );
                })}

              </div>

              {/* =======================================
                  UPDATED WHOLESALE ORDER BUTTON

                  Customers are redirected to:

                  /flavours

                  The existing Shop.jsx page handles
                  the complete product selection and
                  wholesale ordering workflow.

                  No order is created from this
                  promotional homepage component.
                  ======================================= */}

              <div className="mt-9 flex flex-wrap items-center gap-5">

                <Link
                  to={WHOLESALE_ORDER_ROUTE}
                  aria-label="Explore ice cream flavours and place a bulk order"
                  className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#3654FF] px-7 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(54,84,255,0.25)] transition duration-300 hover:-translate-y-1 hover:bg-[#2845E5] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
                >

                  Explore Bulk Orders

                  <ArrowRight
                    size={18}
                    className="transition-transform duration-300 group-hover:translate-x-1"
                  />

                </Link>

              </div>

              {/* =======================================
                  NEW: ORDERING PAGE INFORMATION

                  Direct customers to the dedicated
                  Flavours page for current prices,
                  quantities and wholesale ordering.

                  This is informational text only.
                  ======================================= */}

              <p className="mt-4 max-w-md text-xs leading-6 text-[#596680] sm:text-sm">

                Browse our flavours, view current
                wholesale prices and select the
                quantities you need on our Flavours
                page.

              </p>

              {/* =======================================
                  EXISTING ADDITIONAL BRAND MESSAGE
                  ======================================= */}

              <div className="mt-6 flex items-center gap-2 text-xs font-medium text-[#71809C]">

                <Heart
                  size={15}
                  className="shrink-0 text-[#3654FF]"
                />

                Made for sharing. Perfect for celebrating.

              </div>

            </div>

            {/* ========================================= */}
            {/* RIGHT SIDE — ICE CREAM PHOTOGRAPHY */}
            {/* ========================================= */}

            <div className="relative mx-auto w-full max-w-lg">

              {/* =======================================
                  EXISTING DECORATIVE CIRCLES

                  Existing light-blue and royal-blue
                  colour variations preserved.
                  ======================================= */}

              <div
                aria-hidden="true"
                className="absolute -right-5 -top-5 h-36 w-36 rounded-full bg-[#DCE6FF]/90 sm:h-48 sm:w-48"
              />

              <div
                aria-hidden="true"
                className="absolute -bottom-5 -left-5 h-32 w-32 rounded-full bg-[#BFCBFF]/80"
              />

              {/* =======================================
                  EXISTING MAIN ICE CREAM IMAGE

                  Original image URL, alternative text,
                  responsive dimensions, rounded border,
                  lazy loading and hover animation
                  remain unchanged.
                  ======================================= */}

              <div className="group relative overflow-hidden rounded-[28px] border-[6px] border-white bg-white shadow-2xl sm:rounded-[38px]">

                <img
                  src="https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=1000&auto=format&fit=crop&q=85"
                  alt="Delicious ice cream ready for special celebrations and bulk orders"
                  loading="lazy"
                  decoding="async"
                  className="h-[300px] w-full object-cover transition duration-700 group-hover:scale-105 sm:h-[380px] lg:h-[440px]"
                />

                {/* EXISTING IMAGE OVERLAY */}

                <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/50 via-transparent to-transparent" />

                {/* =================================== */}
                {/* EXISTING IMAGE TEXT */}
                {/* =================================== */}

                <div className="absolute bottom-6 left-6 right-6 text-white">

                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/80">

                    Seventeen Ice Cream

                  </p>

                  <p className="mt-2 font-serif text-3xl leading-tight">

                    Happiness in every scoop.

                  </p>

                </div>

              </div>

              {/* =======================================
                  EXISTING FLOATING CELEBRATION CARD
                  ======================================= */}

              <div className="absolute -bottom-4 -left-3 flex items-center gap-3 rounded-2xl border border-white bg-white p-4 shadow-xl sm:-left-7 sm:bottom-10">

                {/* CELEBRATION ICON */}

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                  <PartyPopper size={23} />

                </div>

                {/* CELEBRATION CARD CONTENT */}

                <div>

                  <p className="text-xs font-extrabold text-[#17265B]">

                    Celebrate Sweeter

                  </p>

                  <p className="mt-1 text-[10px] text-[#71809C]">

                    For every special occasion

                  </p>

                </div>

              </div>

              {/* =======================================
                  EXISTING FLOATING ICE CREAM ICON

                  Existing styling preserved.
                  ======================================= */}

              <div
                aria-hidden="true"
                className="absolute -right-3 top-8 flex h-14 w-14 rotate-12 items-center justify-center rounded-2xl border-4 border-white bg-[#3654FF] text-white shadow-xl sm:-right-6 sm:h-16 sm:w-16"
              >

                <IceCreamCone
                  size={30}
                  strokeWidth={1.8}
                />

              </div>

            </div>

          </div>

        </div>

      </div>

    </section>

  );
}