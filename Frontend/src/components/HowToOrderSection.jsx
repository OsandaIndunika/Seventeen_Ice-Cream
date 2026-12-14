import { Link } from "react-router-dom";

import {
  IceCreamCone,
  ShoppingCart,
  Truck,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";

// =========================================================
// UPDATED SEVENTEEN ICE CREAM BRAND COLOURS
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #DCE6FF
// Soft Blue:  #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Pink, peach, orange and green decorative
// colours have been removed.
//
// Existing ordering functionality preserved.
// =========================================================


// =========================================================
// ORDERING STEPS
//
// Existing wholesale ordering workflow preserved.
//
// Step 1:
// Browse products, flavours and prices.
//
// Step 2:
// Add products to the shopping cart.
//
// Step 3:
// Complete delivery and payment information
// through the existing checkout process.
//
// Only decorative colours have been updated.
// =========================================================

const orderingSteps = [

  {
    number: "01",

    label: "Choose",

    title: "Pick Your Favourites",

    description:
      "Explore our delicious ice cream collection, choose your preferred flavours and select the quantities you need.",

    icon: IceCreamCone,

    image:
      "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800&auto=format&fit=crop&q=85",

    imageAlt:
      "Delicious ice cream cone from our product collection",

    // UPDATED: BLUE AND WHITE THEME

    background:
      "bg-[#F5F8FF]",

    iconBackground:
      "bg-[#DCE6FF]",

    textColor:
      "text-[#3654FF]",

    borderColor:
      "border-[#DCE6FF]",

    features: [
      "Browse available products",
      "Select flavours and quantities",
      "View current wholesale prices",
    ],
  },

  {
    number: "02",

    label: "Review",

    title: "Fill Your Cart",

    description:
      "Add your selected products to the shopping cart and review your quantities, flavours and current wholesale prices.",

    icon: ShoppingCart,

    image:
      "https://images.unsplash.com/photo-1560008581-09826d1de69e?w=800&auto=format&fit=crop&q=85",

    imageAlt:
      "Ice cream products ready to be selected for an order",

    // EXISTING BLUE THEME

    background:
      "bg-[#EDF1FF]",

    iconBackground:
      "bg-[#DCE6FF]",

    textColor:
      "text-[#3654FF]",

    borderColor:
      "border-[#DCE6FF]",

    features: [
      "Review selected products",
      "Adjust order quantities",
      "Check your order subtotal",
    ],
  },

  {
    number: "03",

    label: "Checkout",

    title: "Order & Enjoy",

    description:
      "Sign in as a wholesale customer, enter your delivery information, choose a payment method and submit your order.",

    icon: Truck,

    image:
      "https://images.unsplash.com/photo-1570197788417-0e82375c9371?w=800&auto=format&fit=crop&q=85",

    imageAlt:
      "Delicious ice cream to enjoy after ordering",

    // UPDATED: CREAM AND NAVY BLUE THEME

    background:
      "bg-[#FFF9F3]",

    iconBackground:
      "bg-[#EAF0FF]",

    textColor:
      "text-[#17265B]",

    borderColor:
      "border-[#DCE6FF]",

    features: [
      "Enter your delivery details",
      "Choose a payment method",
      "Submit your wholesale order",
    ],
  },

];

// =========================================================
// HOW TO ORDER SECTION
//
// Existing routes:
//
// /how-to-order
// /flavours
//
// This component explains the existing
// ordering workflow.
//
// It does not create orders, process payments
// or modify shopping cart information.
//
// Updated colour styling matches:
//
// Home.jsx
// HomepageBannerCarousel.jsx
// BulkOrderSection.jsx
// WholesaleBusinessSection.jsx
//
// Existing layout, content and navigation
// remain unchanged.
// =========================================================

export default function HowToOrderSection() {

  return (

    <section
      id="how-to-order"
      aria-labelledby="how-to-order-heading"
      className="relative overflow-hidden bg-white px-5 py-16 sm:px-6 lg:px-10 lg:py-24"
    >

      {/* ============================================= */}
      {/* UPDATED DECORATIVE BACKGROUND */}
      {/* ============================================= */}

      {/* SOFT BLUE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-[#DCE6FF]/40 blur-3xl"
      />

      {/* LIGHT BLUE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[#DCE6FF]/40 blur-3xl"
      />

      {/* EXISTING DECORATIVE ICE CREAM ICON */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[10%] top-16 hidden rotate-12 text-[#3654FF]/10 lg:block"
      >

        <IceCreamCone
          size={95}
          strokeWidth={1}
        />

      </div>

      <div className="relative mx-auto max-w-7xl">

        {/* =========================================== */}
        {/* CENTERED SECTION HEADING */}
        {/* =========================================== */}

        <div className="mx-auto max-w-3xl text-center">

          {/* SECTION LABEL */}

          <div className="inline-flex items-center gap-2 rounded-full bg-[#EDF1FF] px-4 py-2">

            <Sparkles
              size={15}
              className="text-[#3654FF]"
            />

            <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF] sm:text-xs">

              Simple. Sweet. Convenient.

            </span>

          </div>

          {/* ========================================= */}
          {/* EXISTING MAIN TITLE */}
          {/* ========================================= */}

          <h2
            id="how-to-order-heading"
            className="mt-6 font-serif text-4xl leading-[1.15] text-[#17265B] sm:text-5xl lg:text-6xl"
          >

            From our factory

            <span className="block italic text-[#3654FF]">

              to your freezer.

            </span>

          </h2>

          {/* EXISTING DESCRIPTION */}

          <p className="mx-auto mt-5 max-w-xl text-sm leading-8 text-[#71809C] sm:text-base">

            Your next ice cream order is just three
            simple steps away. Discover an easy
            way to order your favourite products
            for your business or special occasion.

          </p>

        </div>

        {/* ===========================================
            THREE ORDERING STEP CARDS

            UPDATED COLOURS:

            Step 01:
            Soft blue background.

            Step 02:
            Light blue background.

            Step 03:
            Cream background.

            Existing images, descriptions,
            icons and features preserved.
            =========================================== */}

        <div className="relative mt-12 grid gap-8 md:grid-cols-3 lg:mt-16 lg:gap-9">

          {orderingSteps.map((step, index) => {

            const Icon = step.icon;

            const isLast =
              index === orderingSteps.length - 1;

            return (

              <div
                key={step.number}
                className="relative flex"
              >

                {/* ===================================== */}
                {/* INDIVIDUAL ORDERING STEP CARD */}
                {/* ===================================== */}

                <article
                  className={`group relative flex w-full flex-col overflow-hidden rounded-[28px] border ${step.borderColor} ${step.background} p-5 shadow-[0_10px_30px_rgba(23,38,91,0.04)] transition duration-300 hover:-translate-y-2 hover:shadow-xl sm:p-6`}
                >

                  {/* ===================================
                      BACKGROUND DECORATIVE NUMBER

                      Uses the updated brand colour
                      configured for each step.
                      =================================== */}

                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -right-2 -top-6 select-none font-serif text-[110px] leading-none opacity-[0.07] ${step.textColor}`}
                  >

                    {step.number}

                  </span>

                  {/* =================================== */}
                  {/* STEP ICON AND NUMBER */}
                  {/* =================================== */}

                  <div className="relative mb-5 flex items-center justify-between">

                    {/* UPDATED STEP ICON */}

                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl border border-white/80 ${step.iconBackground} ${step.textColor} shadow-sm transition duration-300 group-hover:rotate-6 group-hover:scale-105`}
                    >

                      <Icon
                        size={29}
                        strokeWidth={1.7}
                      />

                    </div>

                    {/* STEP NUMBER AND LABEL */}

                    <div className="text-right">

                      <p
                        className={`text-[10px] font-extrabold uppercase tracking-[0.15em] ${step.textColor}`}
                      >

                        Step {step.number}

                      </p>

                      <p className="mt-1 text-xs font-semibold text-[#71809C]">

                        {step.label}

                      </p>

                    </div>

                  </div>

                  {/* ===================================
                      EXISTING STEP IMAGE

                      Image URLs, alternative text,
                      lazy loading, image dimensions
                      and hover animations preserved.
                      =================================== */}

                  <div className="relative overflow-hidden rounded-[20px] border-4 border-white/90 bg-white shadow-sm">

                    <img
                      src={step.image}
                      alt={step.imageAlt}
                      loading="lazy"
                      decoding="async"
                      className="h-[210px] w-full object-cover transition duration-700 group-hover:scale-110 sm:h-[230px] md:h-[190px] lg:h-[235px]"
                    />

                    {/* EXISTING IMAGE OVERLAY */}

                    <div className="absolute inset-0 bg-gradient-to-t from-[#17265B]/10 to-transparent" />

                  </div>

                  {/* =================================== */}
                  {/* EXISTING STEP HEADING */}
                  {/* =================================== */}

                  <h3 className="mt-6 font-serif text-2xl leading-tight text-[#17265B] lg:text-3xl">

                    {step.title}

                  </h3>

                  {/* EXISTING STEP DESCRIPTION */}

                  <p className="mt-3 text-sm leading-7 text-[#596680]">

                    {step.description}

                  </p>

                  {/* ===================================
                      EXISTING STEP FEATURE LIST

                      Check icons now follow
                      the blue brand colour theme.
                      =================================== */}

                  <div className="mt-auto pt-6">

                    <div className="space-y-3 border-t border-[#17265B]/10 pt-5">

                      {step.features.map((feature) => (

                        <div
                          key={feature}
                          className="flex items-start gap-2.5"
                        >

                          <CheckCircle2
                            size={16}
                            className={`mt-0.5 shrink-0 ${step.textColor}`}
                          />

                          <span className="text-xs font-medium leading-5 text-[#596680]">

                            {feature}

                          </span>

                        </div>

                      ))}

                    </div>

                  </div>

                </article>

                {/* =====================================
                    EXISTING CONNECTING ARROW

                    Connects the three ordering
                    steps on larger screens.

                    Existing blue styling preserved.
                    ===================================== */}

                {!isLast && (

                  <div
                    aria-hidden="true"
                    className="absolute -right-[29px] top-[46%] z-10 hidden h-11 w-11 items-center justify-center rounded-full border-4 border-white bg-[#3654FF] text-white shadow-lg lg:flex"
                  >

                    <ArrowRight
                      size={20}
                      strokeWidth={2.5}
                    />

                  </div>

                )}

              </div>

            );
          })}

        </div>

        {/* ===========================================
            EXISTING ORDERING INFORMATION STRIP

            Existing blue colour styling preserved.
            =========================================== */}

        <div className="mx-auto mt-10 flex max-w-4xl flex-col items-center justify-center gap-4 rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] px-6 py-5 sm:flex-row sm:gap-8">

          {/* ACCOUNT-BASED CHECKOUT */}

          <div className="flex items-center gap-2 text-xs font-semibold text-[#596680]">

            <ShieldCheck
              size={18}
              className="text-[#3654FF]"
            />

            Account-based Checkout

          </div>

          {/* DIVIDER */}

          <div className="hidden h-5 w-px bg-[#DCE5FF] sm:block" />

          {/* CART MANAGEMENT */}

          <div className="flex items-center gap-2 text-xs font-semibold text-[#596680]">

            <ShoppingCart
              size={18}
              className="text-[#3654FF]"
            />

            Easy Cart Management

          </div>

          {/* DIVIDER */}

          <div className="hidden h-5 w-px bg-[#DCE5FF] sm:block" />

          {/* CONVENIENT ORDERING */}

          <div className="flex items-center gap-2 text-xs font-semibold text-[#596680]">

            <Truck
              size={18}
              className="text-[#3654FF]"
            />

            Convenient Ordering

          </div>

        </div>

        {/* ===========================================
            EXISTING MAIN CALL TO ACTION

            Existing navigation routes:

            Learn How to Order:
            /how-to-order

            Browse Ice Cream:
            /flavours

            No changes to navigation functionality.
            =========================================== */}

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">

          {/* LEARN HOW TO ORDER BUTTON */}

          <Link
            to="/how-to-order"
            className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#3654FF] px-8 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(54,84,255,0.2)] transition duration-300 hover:-translate-y-1 hover:bg-[#2845E5] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
          >

            Learn How to Order

            <ArrowRight
              size={18}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />

          </Link>

          {/* BROWSE ICE CREAM BUTTON */}

          <Link
            to="/flavours"
            className="group inline-flex items-center justify-center gap-2 rounded-full border border-[#3654FF]/30 bg-white px-7 py-4 text-sm font-bold text-[#3654FF] transition duration-300 hover:-translate-y-1 hover:border-[#3654FF] hover:bg-[#EDF1FF]"
          >

            <IceCreamCone size={18} />

            Browse Ice Cream

          </Link>

        </div>

        {/* =========================================== */}
        {/* EXISTING FINAL BRAND MESSAGE */}
        {/* =========================================== */}

        <p className="mt-6 text-center text-xs leading-6 text-[#71809C]">

          A little happiness for your customers.

          {" "}

          A sweeter experience for your business.

        </p>

      </div>

    </section>

  );
}