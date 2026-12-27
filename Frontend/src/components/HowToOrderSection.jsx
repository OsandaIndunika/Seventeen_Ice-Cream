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
// Existing brand colours, images, animations
// and responsive layout are preserved.
// =========================================================


// =========================================================
// UPDATED ORDERING NAVIGATION CONFIGURATION
//
// /flavours
//
// Dedicated product selection page.
//
// Includes:
//
// - Product collection.
// - Current approved wholesale prices.
// - Flavour selection.
// - Quantity selection.
// - Add to Cart.
// - View Cart.
// - Review Cart & Continue.
//
// /cart
//
// Single shopping cart and detailed Order Summary.
//
// /checkout
//
// Existing wholesale authentication, delivery
// information, payment and order submission.
//
// /how-to-order
//
// Detailed ordering instructions.
//
// Existing application routes are preserved.
// =========================================================

const FLAVOURS_ROUTE = "/flavours";

const HOW_TO_ORDER_ROUTE = "/how-to-order";

// =========================================================
// WHOLESALE MINIMUM QUANTITY
//
// Existing wholesale requirement:
//
// Minimum 5 units per product/flavour combination.
//
// Information displayed in the ordering instructions.
//
// Actual validation remains in:
//
// Cart.jsx
// Checkout.jsx
// Backend order validation.
// =========================================================

const WHOLESALE_MINIMUM = 5;

// =========================================================
// UPDATED ORDERING STEPS
//
// SINGLE SHOPPING CART WORKFLOW.
//
// Step 1:
//
// Browse the Flavours page and add selected
// products directly to the shopping cart.
//
// Step 2:
//
// Open the shopping cart, review products,
// quantities, current prices and Order Summary.
//
// Step 3:
//
// Proceed to checkout, sign in as a wholesale
// customer, enter delivery details, select a
// payment method and submit the order.
//
// REMOVED INSTRUCTIONS:
//
// - Separate Current Order Selection.
// - Separate Order Summary on Flavours page.
// - Add to Order Summary.
// - Add to Cart & Continue.
// - Duplicate Wholesale Checkout section.
//
// Existing card design, images, icons and
// brand colours remain unchanged.
// =========================================================

const orderingSteps = [

  {
    number: "01",

    label: "Choose",

    title: "Pick Your Favourites",

    // UPDATED: DIRECT ADD TO CART INSTRUCTIONS

    description:
      "Visit our Flavours page to explore our delicious ice cream collection. Choose your preferred flavours, view current wholesale prices, select the quantities you need and add products directly to your shopping cart.",

    icon: IceCreamCone,

    image:
      "https://images.unsplash.com/photo-1497034825429-c343d7c6a68f?w=800&auto=format&fit=crop&q=85",

    imageAlt:
      "Delicious ice cream cone from our product collection",

    // EXISTING BLUE AND WHITE THEME

    background:
      "bg-[#F5F8FF]",

    iconBackground:
      "bg-[#DCE6FF]",

    textColor:
      "text-[#3654FF]",

    borderColor:
      "border-[#DCE6FF]",

    // UPDATED: PRODUCT SELECTION FEATURES

    features: [
      "Browse products and current wholesale prices",

      "Select your preferred flavours and quantities",

      "Add products directly to your shopping cart",
    ],
  },

  {
    number: "02",

    label: "Review",

    title: "Fill Your Cart",

    // UPDATED: SINGLE SHOPPING CART
    //
    // The detailed Order Summary is now available
    // only through the actual shopping cart.
    //
    // No separate product selection transfer.

    description:
      `Open your shopping cart to review the selected products, flavours, quantities and current wholesale prices. Ensure each product/flavour combination contains at least ${WHOLESALE_MINIMUM} units before proceeding to checkout.`,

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

    // UPDATED: CART REVIEW FEATURES

    features: [
      "Review your shopping cart and Order Summary",

      `Adjust quantities to at least ${WHOLESALE_MINIMUM} units per product/flavour`,

      "Confirm subtotals and proceed to checkout",
    ],
  },

  {
    number: "03",

    label: "Checkout",

    title: "Order & Enjoy",

    // EXISTING WHOLESALE CHECKOUT WORKFLOW

    description:
      "Proceed to checkout, sign in as a wholesale customer if required, enter your delivery information, choose a payment method and submit your order.",

    icon: Truck,

    image:
      "https://images.unsplash.com/photo-1570197788417-0e82375c9371?w=800&auto=format&fit=crop&q=85",

    imageAlt:
      "Delicious ice cream to enjoy after ordering",

    // EXISTING CREAM AND NAVY BLUE THEME

    background:
      "bg-[#FFF9F3]",

    iconBackground:
      "bg-[#EAF0FF]",

    textColor:
      "text-[#17265B]",

    borderColor:
      "border-[#DCE6FF]",

    // EXISTING CHECKOUT FEATURES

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
// This component remains informational and promotional.
//
// UPDATED RESPONSIBILITY:
//
// Explain the simplified wholesale ordering workflow:
//
// Flavours -> Shopping Cart -> Checkout.
//
// The homepage remains a marketing page.
//
// No backend API requests.
// No price modifications.
// No product quantity modifications.
// No shopping cart modifications.
// No order creation.
// No payment processing.
// No database modifications.
//
// Actual ordering functionality remains in:
//
// Shop.jsx
// CartContext.jsx
// Cart.jsx
// Checkout.jsx
//
// Existing visual design matches:
//
// Home.jsx
// HomepageBannerCarousel.jsx
// BulkOrderSection.jsx
// WholesaleBusinessSection.jsx
//
// Existing component structure is preserved.
// =========================================================

export default function HowToOrderSection() {

  return (

    <section
      id="how-to-order"
      aria-labelledby="how-to-order-heading"
      className="relative overflow-hidden bg-white px-5 py-16 sm:px-6 lg:px-10 lg:py-24"
    >

      {/* ============================================= */}
      {/* EXISTING DECORATIVE BACKGROUND */}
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

          {/* EXISTING SECTION LABEL */}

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

          {/* =========================================
              UPDATED SECTION DESCRIPTION

              Introduces the single shopping cart
              ordering process.

              No instructions about transferring
              products from a separate selection.
              ========================================= */}

          <p className="mx-auto mt-5 max-w-xl text-sm leading-8 text-[#71809C] sm:text-base">

            Your next ice cream order is just three
            simple steps away.

            Browse our Flavours page, add your
            favourite products directly to your
            shopping cart and complete your
            wholesale order when you are ready.

          </p>

        </div>

        {/* ===========================================
            THREE ORDERING STEP CARDS

            Step 01:

            Browse products, select flavours and
            quantities, and Add to Cart.

            Step 02:

            Review your shopping cart, adjust quantities,
            check minimums and review the Order Summary.

            Step 03:

            Complete delivery, payment and order
            submission through existing checkout.

            Existing images, icons, backgrounds
            and card layouts are preserved.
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
                      EXISTING BACKGROUND STEP NUMBER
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

                    {/* EXISTING STEP ICON */}

                    <div
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl border border-white/80 ${step.iconBackground} ${step.textColor} shadow-sm transition duration-300 group-hover:rotate-6 group-hover:scale-105`}
                    >

                      <Icon
                        size={29}
                        strokeWidth={1.7}
                      />

                    </div>

                    {/* EXISTING STEP NUMBER AND LABEL */}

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

                      Original image URL.
                      Alternative text.
                      Lazy loading.
                      Responsive dimensions.
                      Existing hover animations.

                      All preserved.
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

                  {/* ===================================
                      UPDATED STEP DESCRIPTION

                      Explains the single shopping cart
                      and existing checkout workflow.
                      =================================== */}

                  <p className="mt-3 text-sm leading-7 text-[#596680]">

                    {step.description}

                  </p>

                  {/* ===================================
                      UPDATED STEP FEATURE LIST

                      Displays simplified current
                      wholesale ordering instructions.

                      Existing icons and styling
                      remain unchanged.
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

                    Connects the three ordering steps
                    on larger screens.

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

            Account-based Checkout.
            Easy Cart Management.
            Convenient Ordering.

            Existing design and content preserved.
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

            PRIMARY BUTTON:

            Browse Ice Cream -> /flavours

            Customers browse products and add
            them directly to the shopping cart.

            SECONDARY BUTTON:

            Learn How to Order -> /how-to-order

            Existing detailed ordering instructions
            remain accessible.

            Both existing navigation routes and
            button styles are preserved.
            =========================================== */}

        <div className="mt-9 flex flex-wrap items-center justify-center gap-4">

          {/* =========================================
              EXISTING PRIMARY BROWSE ICE CREAM BUTTON
              ========================================= */}

          <Link
            to={FLAVOURS_ROUTE}
            aria-label="Browse ice cream flavours and start your wholesale order"
            className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#3654FF] px-8 py-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(54,84,255,0.2)] transition duration-300 hover:-translate-y-1 hover:bg-[#2845E5] hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
          >

            <IceCreamCone size={18} />

            Browse Ice Cream

            <ArrowRight
              size={18}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />

          </Link>

          {/* =========================================
              EXISTING SECONDARY LEARN HOW TO ORDER
              BUTTON
              ========================================= */}

          <Link
            to={HOW_TO_ORDER_ROUTE}
            className="group inline-flex items-center justify-center gap-2 rounded-full border border-[#3654FF]/30 bg-white px-7 py-4 text-sm font-bold text-[#3654FF] transition duration-300 hover:-translate-y-1 hover:border-[#3654FF] hover:bg-[#EDF1FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF]"
          >

            Learn How to Order

            <ArrowRight
              size={17}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />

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