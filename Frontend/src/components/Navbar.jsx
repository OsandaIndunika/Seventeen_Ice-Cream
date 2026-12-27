import { useState } from "react";

import {
  Link,
  NavLink,
  useLocation,
} from "react-router-dom";

import {
  Menu,
  X,
  ShoppingBag,
  UserRound,
} from "lucide-react";

import { useCart } from "../context/CartContext";

// =========================================================
// NAVIGATION LINKS
//
// UPDATED:
//
// Home:
// Marketing-focused homepage.
//
// Flavours:
// Product collection, wholesale prices, flavour
// selection, quantity selection, Order Summary
// and Wholesale Checkout.
//
// How to Order:
// Existing detailed ordering instructions.
//
// Our Story:
// Existing company information page.
//
// Existing application routes are preserved.
// =========================================================

const links = [

  {
    name: "Home",
    path: "/",
    end: true,
  },

  {
    name: "Flavours",
    path: "/flavours",
    aliases: ["/shop"],
  },

  {
    name: "How to Order",
    path: "/how-to-order",
  },

  {
    name: "Our Story",
    path: "/our-story",
  },

];

// =========================================================
// NAVBAR COMPONENT
//
// UPDATED HOMEPAGE RESPONSIBILITY:
//
// The homepage is now a marketing page.
//
// Customers navigate to the Flavours page to:
//
// - Browse products.
// - View Admin-approved wholesale prices.
// - Select flavours and quantities.
// - Review the Order Summary.
// - Continue through Wholesale Checkout.
//
// Existing shopping cart and login routes
// remain unchanged.
//
// No backend API requests.
// No price calculations.
// No shopping cart modifications.
// No order creation.
// No database modifications.
// =========================================================

export default function Navbar() {

  // =======================================================
  // EXISTING MOBILE MENU STATE
  // =======================================================

  const [open, setOpen] =
    useState(false);

  // =======================================================
  // EXISTING SHOPPING CART CONTEXT
  //
  // Displays the number of units already added
  // to the shopping cart.
  //
  // Temporary Order Summary selections are not
  // counted until added to CartContext.
  // =======================================================

  const { cartCount } =
    useCart();

  // =======================================================
  // NEW: CURRENT NAVIGATION LOCATION
  //
  // Supports both:
  //
  // /flavours
  // /shop
  //
  // Both routes display the existing Shop.jsx page.
  // =======================================================

  const location =
    useLocation();

  // =======================================================
  // NEW: CLOSE MOBILE MENU
  //
  // Close when navigating through:
  //
  // - Company logo.
  // - Navigation links.
  // - Login icon.
  // - Shopping cart icon.
  // =======================================================

  function closeMenu() {
    setOpen(false);
  }

  // =======================================================
  // NEW: ACTIVE NAVIGATION LINK CHECK
  //
  // The Home link is active only at "/".
  //
  // The Flavours link is also active at "/shop".
  // =======================================================

  function isCurrentLink(item, isActive) {

    return (
      isActive ||
      Boolean(
        item.aliases?.includes(
          location.pathname
        )
      )
    );
  }

  // =======================================================
  // MAIN NAVBAR RENDER
  // =======================================================

  return (

    <header className="sticky top-0 z-50 bg-white shadow-sm">

      {/* =============================================== */}
      {/* EXISTING ANNOUNCEMENT BAR */}
      {/* =============================================== */}

      <div className="bg-[#3654FF] py-2 text-center text-xs font-medium text-white">

        Welcome to Sathutu Sina Dairies — Happiness in Every Scoop!

      </div>

      {/* =============================================== */}
      {/* EXISTING MAIN NAVBAR */}
      {/* =============================================== */}

      <nav
        aria-label="Main navigation"
        className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3 lg:px-10"
      >

        {/* ============================================= */}
        {/* EXISTING COMPANY LOGO */}
        {/* ============================================= */}

        <Link
          to="/"
          onClick={closeMenu}
          aria-label="Sathutu Sina Dairies home page"
          className="flex shrink-0 items-center gap-3"
        >

          <img
            src="/sathutu-sina-logo.png"
            alt="Sathutu Sina Dairies"
            className="h-16 w-16 object-contain md:h-20 md:w-20"
          />

          <div className="hidden sm:block">

            <h1 className="text-lg font-bold text-[#3654FF]">

              Sathutu Sina

            </h1>

            <p className="text-xs font-semibold tracking-[0.25em] text-gray-500">

              DAIRIES

            </p>

          </div>

        </Link>

        {/* =============================================
            UPDATED DESKTOP NAVIGATION

            Home
            Flavours
            How to Order
            Our Story

            Existing active link styling preserved.
            ============================================= */}

        <div className="hidden items-center gap-8 md:flex">

          {links.map((item) => (

            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={closeMenu}
              className={({ isActive }) =>
                `text-sm font-medium transition-colors duration-200
                hover:text-[#3654FF] ${
                  isCurrentLink(
                    item,
                    isActive
                  )

                    ? "text-[#3654FF] font-semibold"

                    : "text-gray-700"
                }`
              }
            >

              {item.name}

            </NavLink>

          ))}

        </div>

        {/* =============================================
            EXISTING LOGIN, SHOPPING CART
            AND MOBILE MENU CONTROLS
            ============================================= */}

        <div className="flex items-center gap-5">

          {/* ===========================================
              EXISTING LOGIN BUTTON

              Existing route:

              /login

              Authentication functionality is not
              modified by this component.
              =========================================== */}

          <Link
            to="/login"
            onClick={closeMenu}
            aria-label="Login"
            className="transition-transform hover:scale-110"
          >

            <UserRound
              size={22}
              className="text-[#3654FF]"
            />

          </Link>

          {/* ===========================================
              EXISTING SHOPPING CART BUTTON

              Existing route:

              /cart

              Shopping cart data is obtained from
              the existing CartContext.

              The cart remains accessible from all
              public pages, including the homepage.
              =========================================== */}

          <Link
            to="/cart"
            onClick={closeMenu}
            className="relative transition-transform hover:scale-110"
            aria-label={
              cartCount > 0

                ? `Shopping cart, ${cartCount} units`

                : "Shopping cart"
            }
          >

            <ShoppingBag
              size={23}
              className="text-[#3654FF]"
            />

            {/* ========================================= */}
            {/* EXISTING SHOPPING CART QUANTITY BADGE */}
            {/* ========================================= */}

            {cartCount > 0 && (

              <span className="absolute -right-3 -top-3 rounded-full bg-[#3654FF] px-1.5 py-0.5 text-[10px] text-white">

                {cartCount}

              </span>

            )}

          </Link>

          {/* ===========================================
              UPDATED MOBILE MENU BUTTON

              Existing menu and close icons are preserved.

              Functional state update prevents stale
              state when toggling the menu.
              =========================================== */}

          <button
            type="button"
            onClick={() =>
              setOpen((previous) => !previous)
            }
            className="text-[#3654FF] md:hidden"
            aria-label={
              open

                ? "Close navigation menu"

                : "Open navigation menu"
            }
            aria-expanded={open}
            aria-controls="mobile-navigation"
          >

            {open ? (

              <X size={25} />

            ) : (

              <Menu size={25} />

            )}

          </button>

        </div>

      </nav>

      {/* ===============================================
          UPDATED MOBILE NAVIGATION

          Includes the same links as desktop:

          Home
          Flavours
          How to Order
          Our Story

          The menu closes after selecting a page.

          Existing responsive design and brand
          colours remain unchanged.
          =============================================== */}

      <div
        id="mobile-navigation"
        hidden={!open}
        className="border-t border-gray-100 bg-white px-6 py-4 md:hidden"
      >

        {links.map((item) => (

          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            onClick={closeMenu}
            className={({ isActive }) =>
              `block rounded-lg px-3 py-3 text-sm font-medium ${
                isCurrentLink(
                  item,
                  isActive
                )

                  ? "bg-blue-50 text-[#3654FF]"

                  : "text-gray-700 hover:bg-blue-50 hover:text-[#3654FF]"
              }`
            }
          >

            {item.name}

          </NavLink>

        ))}

      </div>

    </header>

  );
}