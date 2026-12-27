import { Link } from "react-router-dom";

import {
  IceCreamCone,
  ShoppingCart,
  ClipboardCheck,
  ArrowRight,
  PackageCheck,
} from "lucide-react";

// =========================================================
// UPDATED NAVIGATION CONFIGURATION
//
// /flavours
//
// Dedicated product selection and wholesale
// ordering page.
//
// Includes:
//
// - Product collection.
// - Admin-approved wholesale prices.
// - Flavour and quantity selection.
// - Add to Cart.
// - View Cart.
// - Review Cart & Continue.
//
// /cart
//
// Single shopping cart and detailed Order Summary.
//
// Includes:
//
// - Selected products and flavours.
// - Quantity adjustments.
// - Current wholesale prices.
// - Minimum quantity validation.
// - Proceed to Checkout.
//
// /checkout
//
// Existing wholesale customer authentication,
// delivery details, payment and order submission.
//
// /wholesale
//
// Existing wholesale information page.
//
// All existing application routes are preserved.
// =========================================================

const FLAVOURS_ROUTE = "/flavours";

const WHOLESALE_INFORMATION_ROUTE = "/wholesale";

// =========================================================
// WHOLESALE MINIMUM QUANTITY
//
// Existing wholesale ordering requirement:
//
// Minimum 5 units per product/flavour combination.
//
// This constant is used for informational purposes.
//
// Actual quantity validation remains in:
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
// The homepage remains a marketing page.
//
// Product selection and wholesale ordering
// start from the Flavours page.
//
// Step 01:
//
// Explore products, flavours and current prices.
//
// Step 02:
//
// Select quantities and add products directly
// to the existing shopping cart.
//
// Step 03:
//
// Review the shopping cart, adjust quantities,
// check minimum requirements and review the
// single Order Summary.
//
// Step 04:
//
// Complete authentication, delivery details,
// payment selection and order submission.
//
// REMOVED INSTRUCTIONS:
//
// - Separate Current Order Selection.
// - Add to Order Summary.
// - Order Summary on the Flavours page.
// - Separate Wholesale Checkout section.
// - Add to Cart & Continue.
//
// Existing four-card layout and icons preserved.
// =========================================================

const steps = [

  {
    number: "01",

    title: "Explore Our Flavours",

    // UPDATED: PRODUCT EXPLORATION

    description:
      "Visit our Flavours page to discover our delicious ice cream collection. Browse available products and sizes, explore your favourite flavours and view the latest company-approved wholesale prices.",

    icon: IceCreamCone,
  },

  {
    number: "02",

    title: "Add Products to Cart",

    // UPDATED: SINGLE ADD TO CART WORKFLOW
    //
    // Products are added directly to CartContext.
    //
    // No separate Order Summary selection or
    // additional cart transfer is required.

    description:
      "Choose your preferred product, flavour and quantity, then select Add to Cart. Continue browsing and add more products to the same shopping cart until you have everything you need.",

    icon: ShoppingCart,
  },

  {
    number: "03",

    title: "Review Your Shopping Cart",

    // UPDATED: SINGLE DETAILED ORDER SUMMARY
    //
    // The Order Summary now belongs to Cart.jsx.
    //
    // Existing five-unit wholesale minimum
    // requirement is explained here.

    description:
      `Select View Cart to review your saved products, flavours, quantities and current wholesale prices. Adjust quantities or remove unwanted products, ensure each product/flavour combination contains at least ${WHOLESALE_MINIMUM} units, review your Order Summary and select Proceed to Checkout.`,

    icon: ClipboardCheck,
  },

  {
    number: "04",

    title: "Complete Checkout",

    // EXISTING WHOLESALE CHECKOUT WORKFLOW

    description:
      "Sign in using your wholesale customer account if required, enter your shop information and delivery details, select an available payment method and submit your order. Review your order confirmation after successful submission.",

    icon: PackageCheck,
  },

];

// =========================================================
// HOW TO ORDER PAGE
//
// UPDATED RESPONSIBILITY:
//
// This page explains the simplified wholesale
// ordering workflow:
//
// Flavours -> Shopping Cart -> Checkout.
//
// This is an informational page only.
//
// No backend API requests.
// No product price calculations.
// No quantity modifications.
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
// OrderConfirmation.jsx
//
// Existing design and responsive layout preserved.
// =========================================================

export default function HowToOrder() {

  return (

    <main className="min-h-screen bg-[#FFF9F3] text-[#17265B]">

      {/* =============================================== */}
      {/* EXISTING HERO SECTION */}
      {/* =============================================== */}

      <section className="bg-[#EAF0FF] px-6 py-20 text-center">

        <p className="text-sm font-semibold uppercase tracking-widest text-[#3654FF]">

          Sathutu Sina Dairies

        </p>

        {/* ============================================= */}
        {/* EXISTING MAIN PAGE HEADING */}
        {/* ============================================= */}

        <h1 className="mt-4 font-serif text-5xl font-bold md:text-6xl">

          How to Order

        </h1>

        {/* =============================================
            UPDATED HERO DESCRIPTION

            Explains the single shopping cart workflow.

            No separate selection transfer.
            No duplicate Order Summary.
            ============================================= */}

        <p className="mx-auto mt-6 max-w-2xl text-gray-600">

          Ordering your favourite ice cream is simple.

          Visit our Flavours page, choose your
          favourite products, add them directly
          to your shopping cart and follow these
          four easy steps to complete your
          wholesale order.

        </p>

      </section>

      {/* ===============================================
          UPDATED ORDERING STEPS

          Step 01:

          Explore Our Flavours.

          Step 02:

          Add Products to Cart.

          Step 03:

          Review Your Shopping Cart.

          Step 04:

          Complete Checkout.

          Existing four-card layout, backgrounds,
          icons and typography remain unchanged.
          =============================================== */}

      <section className="mx-auto max-w-7xl px-6 py-20">

        <div className="grid gap-8 md:grid-cols-2">

          {steps.map((step) => {

            const Icon = step.icon;

            return (

              <div
                key={step.number}
                className="rounded-3xl bg-white p-8 shadow-sm"
              >

                {/* ===================================== */}
                {/* EXISTING STEP ICON AND NUMBER */}
                {/* ===================================== */}

                <div className="mb-6 flex items-center justify-between">

                  <Icon
                    size={36}
                    className="text-[#3654FF]"
                  />

                  <span className="font-serif text-4xl text-[#DCE6FF]">

                    {step.number}

                  </span>

                </div>

                {/* ===================================== */}
                {/* UPDATED STEP TITLE */}
                {/* ===================================== */}

                <h2 className="font-serif text-2xl font-bold">

                  {step.title}

                </h2>

                {/* ===================================== */}
                {/* UPDATED STEP DESCRIPTION */}
                {/* ===================================== */}

                <p className="mt-4 leading-7 text-gray-600">

                  {step.description}

                </p>

              </div>

            );
          })}

        </div>

      </section>

      {/* ===============================================
          UPDATED WHOLESALE BUSINESS SECTION

          Customers placing wholesale orders are
          directed to the Flavours page.

          Products are added directly to the same
          shopping cart.

          Existing wholesale information remains
          accessible through the secondary button.

          Existing background and layout preserved.
          =============================================== */}

      <section className="bg-[#EAF0FF] px-6 py-16">

        <div className="mx-auto max-w-5xl text-center">

          {/* =========================================== */}
          {/* EXISTING WHOLESALE HEADING */}
          {/* =========================================== */}

          <h2 className="font-serif text-4xl font-bold">

            Ordering for Your Business?

          </h2>

          {/* =============================================
              UPDATED WHOLESALE DESCRIPTION
              ============================================= */}

          <p className="mx-auto mt-5 max-w-2xl text-gray-600">

            Discover our wholesale ice cream collection
            for shops, restaurants, cafes, special
            events and other businesses.

            Browse our Flavours page to view current
            wholesale prices, select the quantities
            you need and add products directly to
            your shopping cart.

            Review your selection before completing
            your wholesale order at checkout.

          </p>

          {/* =============================================
              EXISTING WHOLESALE NAVIGATION BUTTONS
              ============================================= */}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">

            {/* ===========================================
                EXISTING PRIMARY WHOLESALE ORDER BUTTON

                Navigation:

                /flavours

                Directs customers to the dedicated
                product selection page.

                Products can be added directly to
                the existing shopping cart.
                =========================================== */}

            <Link
              to={FLAVOURS_ROUTE}
              aria-label="Explore wholesale ice cream products and start ordering"
              className="inline-flex items-center gap-2 rounded-full bg-[#3654FF] px-8 py-3 font-semibold text-white transition hover:bg-[#233BC8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
            >

              Explore Wholesale Products

              <ArrowRight size={18} />

            </Link>

            {/* ===========================================
                EXISTING SECONDARY WHOLESALE
                INFORMATION BUTTON

                Navigation:

                /wholesale

                Preserves access to the existing
                wholesale information page.
                =========================================== */}

            <Link
              to={WHOLESALE_INFORMATION_ROUTE}
              className="inline-flex items-center gap-2 rounded-full border border-[#3654FF]/30 bg-white px-8 py-3 font-semibold text-[#3654FF] transition hover:border-[#3654FF] hover:bg-[#F5F7FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF]"
            >

              Learn About Wholesale

            </Link>

          </div>

        </div>

      </section>

      {/* ===============================================
          EXISTING FINAL CALL TO ACTION

          Customers are directed to:

          /flavours

          Actual products are added to CartContext
          from the Flavours page.

          No order is created from this page.
          =============================================== */}

      <section className="px-6 py-20 text-center">

        {/* ============================================= */}
        {/* EXISTING CTA HEADING */}
        {/* ============================================= */}

        <h2 className="font-serif text-4xl font-bold">

          Ready for Something Sweet?

        </h2>

        {/* ============================================= */}
        {/* UPDATED CTA DESCRIPTION */}
        {/* ============================================= */}

        <p className="mt-5 text-gray-600">

          Explore our ice cream collection, choose
          your favourite flavours and add them
          directly to your shopping cart.

        </p>

        {/* =============================================
            EXISTING BROWSE FLAVOURS BUTTON

            Opens Shop.jsx through the existing
            /flavours route.
            ============================================= */}

        <Link
          to={FLAVOURS_ROUTE}
          aria-label="Browse ice cream flavours and select products"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#3654FF] px-8 py-3 font-semibold text-white transition hover:bg-[#233BC8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2"
        >

          Browse Flavours

          <ArrowRight size={18} />

        </Link>

      </section>

    </main>

  );
}