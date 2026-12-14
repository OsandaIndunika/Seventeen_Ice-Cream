import { Link } from "react-router-dom";

import {
  ArrowRight,
  IceCreamCone,
  Tags,
  Truck,
  Store,
  Handshake,
  ShoppingBag,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

// =========================================================
// WHOLESALE BUSINESS BENEFITS
//
// UPDATED:
//
// All decorative colours follow the existing
// Seventeen Ice Cream brand colour palette.
//
// Pink, green and orange accents removed.
//
// Existing titles, descriptions and icons
// remain unchanged.
// =========================================================

const wholesaleBenefits = [

  {
    title: "Delicious Product Variety",

    description:
      "Explore ice cream cups, tubs, popsicles, ice packets and more.",

    icon: IceCreamCone,

    background: "bg-[#EAF0FF]",

    color: "text-[#3654FF]",
  },

  {
    title: "Transparent Wholesale Prices",

    description:
      "View the latest company-approved prices for each product and flavour.",

    icon: Tags,

    background: "bg-[#DCE6FF]",

    color: "text-[#3654FF]",
  },

  {
    title: "Convenient Delivery",

    description:
      "Submit your shop information and delivery requirements through our online ordering system.",

    icon: Truck,

    background: "bg-[#F5F7FF]",

    color: "text-[#233BC8]",
  },

  {
    title: "Made for Your Business",

    description:
      "Explore wholesale ordering for retail shops, cafes, restaurants and special events.",

    icon: Store,

    background: "bg-[#EAF0FF]",

    color: "text-[#17265B]",
  },
];

// =========================================================
// WHOLESALE PRODUCT CATEGORIES
//
// Existing display information only.
//
// Does not contain hardcoded selling prices.
// =========================================================

const productCategories = [

  "Ice Cream Cups",

  "Ice Cream Tubs",

  "Popsicles",

  "Ice Cream Bags",

  "Yoghurt Drinks",

  "Ice Packets",
];

// =========================================================
// WHOLESALE BUSINESS SECTION
//
// BRAND COLOUR PALETTE:
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #DCE6FF
// Soft Blue:  #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Existing navigation routes:
//
// /wholesale
// /flavours
//
// All price management and ordering functionality
// remain in the existing application.
//
// No direct API requests are made here.
//
// Only decorative colour styling has changed.
// =========================================================

export default function WholesaleBusinessSection() {

  return (

    <section

      id="wholesale-business"

      aria-labelledby="wholesale-business-heading"

      className="relative overflow-hidden bg-[#FFF9F3] px-5 py-16 sm:px-6 lg:px-10 lg:py-24"

    >

      {/* ============================================= */}
      {/* UPDATED DECORATIVE BACKGROUND */}
      {/* ============================================= */}

      {/* Pink background replaced with soft blue. */}

      <div

        aria-hidden="true"

        className="pointer-events-none absolute -left-36 top-20 h-80 w-80 rounded-full bg-[#DCE6FF]/40 blur-3xl"

      />

      <div

        aria-hidden="true"

        className="pointer-events-none absolute -right-36 bottom-0 h-96 w-96 rounded-full bg-[#DCE6FF]/50 blur-3xl"

      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2 lg:gap-20">

        {/* ============================================= */}
        {/* LEFT SIDE — VISUAL PRODUCT SHOWCASE */}
        {/* ============================================= */}

        <div className="relative mx-auto w-full max-w-xl">

          {/* =========================================== */}
          {/* UPDATED BACKGROUND DECORATIONS */}
          {/* =========================================== */}

          <div

            aria-hidden="true"

            className="absolute -left-5 -top-5 h-40 w-40 rounded-full bg-[#DCE6FF]"

          />

          {/* Previous pink circle replaced with blue. */}

          <div

            aria-hidden="true"

            className="absolute -bottom-6 -right-5 h-48 w-48 rounded-full bg-[#C8D7FF]"

          />

          {/* =========================================== */}
          {/* EXISTING MAIN IMAGE */}
          {/* =========================================== */}

          <div className="group relative overflow-hidden rounded-[32px] border-[6px] border-white bg-white shadow-[0_20px_50px_rgba(23,38,91,0.12)]">

            <img

              src="https://images.unsplash.com/photo-1560008581-09826d1de69e?w=1100&auto=format&fit=crop&q=85"

              alt="Ice cream product collection for wholesale customers"

              loading="lazy"

              decoding="async"

              className="h-[350px] w-full object-cover transition duration-700 group-hover:scale-105 sm:h-[440px] lg:h-[510px]"

            />

            {/* EXISTING IMAGE OVERLAY */}

            <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/80 via-[#17265B]/10 to-transparent" />

            <div className="absolute bottom-7 left-7 right-7 text-white">

              <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/20 px-3 py-2 backdrop-blur-sm">

                <IceCreamCone size={15} />

                <span className="text-[10px] font-bold uppercase tracking-widest">

                  Seventeen Ice Cream

                </span>

              </div>

              <h3 className="mt-4 font-serif text-3xl leading-tight sm:text-4xl">

                Delicious possibilities.

                <br />

                Sweeter partnerships.

              </h3>

            </div>

          </div>

          {/* =========================================== */}
          {/* FLOATING WHOLESALE PARTNERSHIP CARD */}
          {/* =========================================== */}

          <div className="absolute -left-3 top-7 flex items-center gap-3 rounded-2xl border border-white bg-white p-4 shadow-xl sm:-left-7 sm:p-5">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

              <Handshake size={26} />

            </div>

            <div>

              <p className="text-xs font-extrabold text-[#17265B]">

                Wholesale Partnership

              </p>

              <p className="mt-1 text-[10px] text-[#71809C]">

                Your business. Our ice cream.

              </p>

            </div>

          </div>

          {/* =========================================== */}
          {/* UPDATED PRODUCT CATEGORY CARD */}
          {/* =========================================== */}

          <div className="relative -mt-4 ml-auto mr-2 w-[92%] rounded-[24px] border border-[#E5EAF5] bg-white p-5 shadow-xl sm:mr-5 sm:w-[86%] sm:p-6">

            <div className="flex items-center gap-3">

              {/* Pink shopping icon replaced with blue. */}

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                <ShoppingBag size={22} />

              </div>

              <div>

                <h4 className="font-serif text-xl text-[#17265B]">

                  Your Sweet Selection

                </h4>

                <p className="mt-1 text-xs text-[#71809C]">

                  Explore our product categories.

                </p>

              </div>

            </div>

            {/* ========================================= */}
            {/* EXISTING PRODUCT CATEGORY LIST */}
            {/* ========================================= */}

            <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-3">

              {productCategories.map((category) => (

                <div

                  key={category}

                  className="flex items-center gap-2 text-xs font-medium text-[#596680]"

                >

                  {/* Green decorative checkmark replaced with blue. */}

                  <CheckCircle2

                    size={15}

                    className="shrink-0 text-[#3654FF]"

                  />

                  <span>

                    {category}

                  </span>

                </div>

              ))}

            </div>

            {/* ========================================= */}
            {/* EXISTING START SHOPPING BUTTON */}
            {/* ========================================= */}

            <Link

              to="/flavours"

              className="group mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#EDF1FF] px-5 py-3 text-sm font-bold text-[#3654FF] transition hover:bg-[#3654FF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF]"

            >

              Start Shopping

              <ArrowRight

                size={17}

                className="transition-transform group-hover:translate-x-1"

              />

            </Link>

          </div>

        </div>

        {/* ============================================= */}
        {/* RIGHT SIDE — WHOLESALE INFORMATION */}
        {/* ============================================= */}

        <div>

          {/* =========================================== */}
          {/* EXISTING SECTION LABEL */}
          {/* =========================================== */}

          <div className="inline-flex items-center gap-2 rounded-full bg-[#EDF1FF] px-4 py-2">

            <Sparkles

              size={15}

              className="text-[#3654FF]"

            />

            <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF] sm:text-xs">

              Your Partner in Sweet Success

            </span>

          </div>

          {/* =========================================== */}
          {/* EXISTING MAIN HEADING */}
          {/* =========================================== */}

          <h2

            id="wholesale-business-heading"

            className="mt-6 font-serif text-4xl leading-[1.12] text-[#17265B] sm:text-5xl lg:text-[54px]"

          >

            Let's grow a

            <span className="block italic text-[#3654FF]">

              sweeter business

            </span>

            together.

          </h2>

          {/* =========================================== */}
          {/* EXISTING DESCRIPTION */}
          {/* =========================================== */}

          <p className="mt-6 max-w-lg text-sm leading-8 text-[#596680] sm:text-base">

            Bring happiness to your customers with
            Seventeen Ice Cream. Discover our range
            of delicious products and a convenient
            wholesale ordering experience designed
            for your business.

          </p>

          {/* =========================================== */}
          {/* UPDATED WHOLESALE BENEFIT CARDS */}
          {/* =========================================== */}

          <div className="mt-8 space-y-3">

            {wholesaleBenefits.map((benefit) => {

              const Icon =
                benefit.icon;

              return (

                <div

                  key={benefit.title}

                  className="group flex items-start gap-4 rounded-2xl border border-[#E5EAF5] bg-white/80 p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-[#CBD5FF] hover:bg-white hover:shadow-lg sm:p-5"

                >

                  {/* ===================================== */}
                  {/* BRAND-COLOURED BENEFIT ICON */}
                  {/* ===================================== */}

                  <div

                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition duration-300 group-hover:scale-110 ${benefit.background} ${benefit.color}`}

                  >

                    <Icon

                      size={24}

                      strokeWidth={1.8}

                    />

                  </div>

                  {/* ===================================== */}
                  {/* EXISTING BENEFIT INFORMATION */}
                  {/* ===================================== */}

                  <div className="min-w-0 flex-1">

                    <h3 className="text-sm font-extrabold text-[#17265B] sm:text-base">

                      {benefit.title}

                    </h3>

                    <p className="mt-1.5 text-xs leading-6 text-[#71809C] sm:text-sm">

                      {benefit.description}

                    </p>

                  </div>

                </div>

              );
            })}

          </div>

          {/* =========================================== */}
          {/* EXISTING WHOLESALE ACTION BUTTONS */}
          {/* =========================================== */}

          <div className="mt-8 flex flex-wrap items-center gap-4">

            {/* LEARN ABOUT WHOLESALE */}

            <Link

              to="/wholesale"

              className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#3654FF] px-7 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(54,84,255,0.2)] transition duration-300 hover:-translate-y-1 hover:bg-[#2845E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"

            >

              Learn About Wholesale

              <ArrowRight

                size={18}

                className="transition-transform group-hover:translate-x-1"

              />

            </Link>

            {/* EXPLORE PRODUCTS */}

            <Link

              to="/flavours"

              className="inline-flex items-center gap-2 rounded-full border border-[#3654FF]/30 px-6 py-4 text-sm font-bold text-[#3654FF] transition hover:border-[#3654FF] hover:bg-[#EDF1FF]"

            >

              Explore Products

            </Link>

          </div>

          {/* =========================================== */}
          {/* EXISTING ADDITIONAL BUSINESS MESSAGE */}
          {/* =========================================== */}

          <div className="mt-6 flex items-center gap-2 text-xs font-medium text-[#71809C]">

            <Handshake

              size={17}

              className="text-[#3654FF]"

            />

            Building sweeter business relationships.

          </div>

        </div>

      </div>

    </section>

  );
}