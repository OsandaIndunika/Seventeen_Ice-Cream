
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  Truck,
  Package,
  ClipboardList,
  RefreshCw,
  LogOut,
  MapPin,
  Wallet,
  ArrowRight,
  IceCreamCone,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Store,
  ShieldCheck,
  Navigation,
  Clock3,
} from "lucide-react";

import {
  salesVehicleApi,
} from "../services/salesVehicleApi";

// ==========================================
// UPDATED: HOMEPAGE THEME CONFIGURATION
//
// Same brand palette as Home.jsx.
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Only visual styling is modified.
// Existing API functionality remains unchanged.
// ==========================================

const primaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full bg-gradient-to-r " +
  "from-[#3654FF] to-[#233BC8] " +
  "px-6 py-3 text-sm font-bold text-white " +
  "shadow-[0_8px_24px_rgba(54,84,255,0.20)] " +
  "transition duration-300 " +
  "hover:from-[#233BC8] hover:to-[#17265B] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full border border-[#D4DFFF] " +
  "bg-white px-5 py-3 text-sm font-bold " +
  "text-[#3654FF] shadow-sm transition " +
  "hover:border-[#3654FF] hover:bg-[#EDF1FF] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// EXISTING HELPERS
//
// Existing money formatting, Google Maps
// route generation and payment labels
// remain unchanged.
// ==========================================

function money(value) {
  const amount = Number(value ?? 0);

  return `Rs. ${(
    Number.isFinite(amount) ? amount : 0
  ).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function mapsUrl(latitude, longitude) {
  if (
    latitude == null ||
    longitude == null ||
    latitude === "" ||
    longitude === ""
  ) {
    return "";
  }

  const lat = Number(latitude);

  const lng = Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return "";
  }

  return (
    "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent(`${lat},${lng}`)
  );
}

function labelPayment(method) {
  const labels = {
    cash: "Cash Payment",

    bank: "Bank Transfer",

    cheque: "Cheque Payment",

    credit: "Credit Payment",
  };

  return (
    labels[String(method || "").toLowerCase()] ||
    method ||
    "Not specified"
  );
}

// ==========================================
// UPDATED: HOMEPAGE STYLE SECTION LABEL
//
// Decorative component only.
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
// UPDATED: REUSABLE BRAND HEADER
//
// Replaces the previous FrostyDelights
// branding and cyan background.
//
// Existing header actions are passed through
// children without changing their handlers.
// ==========================================

function BrandHeader({
  subtitle,
  children,
}) {
  return (
    <header className="relative isolate overflow-hidden border-b border-[#DCE6FF] bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] text-white shadow-sm">

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >

        <div className="absolute -left-20 -top-32 h-64 w-64 rounded-full bg-[#8195FF]/20 blur-3xl" />

        <div className="absolute -bottom-36 -right-20 h-72 w-72 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

        <IceCreamCone
          size={140}
          strokeWidth={1}
          className="absolute -bottom-12 right-[25%] hidden rotate-12 text-white/5 lg:block"
        />

      </div>

      <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-6 lg:px-10">

        {/* SEVENTEEN ICE CREAM BRANDING */}

        <div className="flex items-center gap-4">

          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-sm backdrop-blur-sm">

            <IceCreamCone
              size={30}
              strokeWidth={1.7}
            />

          </div>

          <div>

            <h1 className="text-xl font-extrabold tracking-wide text-white sm:text-2xl">

              SEVENTEEN

            </h1>

            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#DCE6FF]">

              Ice Cream

            </p>

            <p className="mt-1 text-xs text-white/75">

              {subtitle}

            </p>

          </div>

        </div>

        {/* EXISTING HEADER ACTIONS */}

        {children && (

          <div className="flex flex-wrap items-center gap-3">

            {children}

          </div>

        )}

      </div>

    </header>
  );
}

// ==========================================
// UPDATED: REUSABLE BRAND FOOTER
//
// Decorative appearance only.
// No additional API requests.
// ==========================================

function BrandFooter() {
  return (
    <footer className="border-t border-[#E5EAF5] bg-white">

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-6 sm:px-6 lg:px-10">

        <div className="flex items-center gap-3">

          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

            <IceCreamCone
              size={24}
              strokeWidth={1.7}
            />

          </div>

          <div>

            <p className="text-sm font-extrabold text-[#17265B]">

              SEVENTEEN ICE CREAM

            </p>

            <p className="mt-1 text-xs text-gray-500">

              Sathutu Sina Dairies

            </p>

          </div>

        </div>

        <p className="font-serif text-sm italic text-[#3654FF]">

          A little happiness in every scoop.

        </p>

      </div>

    </footer>
  );
}

// ==========================================
// UPDATED: VEHICLE SELECTOR
//
// Homepage theme applied.
//
// Existing functionality preserved:
//
// 1. Display available vehicles.
// 2. Display vehicle registration numbers.
// 3. Display vehicle status.
// 4. Identify occupied vehicles.
// 5. Disable occupied vehicles.
// 6. Select a vehicle using its existing ID.
//
// No changes to vehicle availability rules.
// ==========================================

function VehicleSelector({
  vehicles,
  loading,
  onSelect,
}) {
  return (
    <section className="relative isolate overflow-hidden">

      {/* HOMEPAGE STYLE DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >

        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#DCE6FF]/70 blur-3xl" />

        <div className="absolute -right-28 top-10 h-96 w-96 rounded-full bg-[#DCE6FF]/70 blur-3xl" />

        <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[#EAF0FF]/60 blur-3xl" />

        <Sparkles
          size={28}
          className="absolute left-[10%] top-24 hidden text-[#A8B8FF] lg:block"
        />

        <IceCreamCone
          size={100}
          strokeWidth={1}
          className="absolute bottom-20 right-[7%] hidden rotate-12 text-[#A8B8FF]/40 lg:block"
        />

      </div>

      <div className="relative mx-auto max-w-5xl px-5 py-14 sm:px-6 lg:px-10 lg:py-20">

        {/* VEHICLE SELECTION HEADER */}

        <div className="mx-auto max-w-3xl text-center">

          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[30px] border border-white bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF] shadow-[0_12px_35px_rgba(23,38,91,0.10)]">

            <Truck
              size={46}
              strokeWidth={1.6}
            />

          </div>

          <div className="mt-6">

            <SectionLabel icon={Truck}>

              Sales Vehicle Management

            </SectionLabel>

          </div>

          <h2 className="mt-6 font-serif text-4xl leading-tight tracking-tight text-[#17265B] sm:text-5xl lg:text-6xl">

            Select Your

            <span className="mt-2 block bg-gradient-to-r from-[#3654FF] to-[#233BC8] bg-clip-text text-transparent">

              Delivery Vehicle

            </span>

          </h2>

          {/* DECORATIVE BRAND DIVIDER */}

          <div
            aria-hidden="true"
            className="mx-auto mt-6 flex max-w-xs items-center gap-3"
          >

            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#A8B8FF]" />

            <Truck
              size={22}
              className="text-[#3654FF]"
            />

            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#A8B8FF]" />

          </div>

          <p className="mx-auto mt-6 max-w-xl text-sm leading-7 text-gray-600 sm:text-base">

            Select the vehicle you are operating
            for this sales session.

          </p>

        </div>

        {/* VEHICLE CARDS */}

        <div className="mt-12 grid gap-6 sm:grid-cols-2">

          {vehicles.map((vehicle) => {

            // Existing occupied vehicle rule.

            const occupied =
              vehicle.selectedBy != null;

            return (

              <article
                key={vehicle.id}
                className={`group relative overflow-hidden rounded-[30px] border bg-white shadow-[0_10px_35px_rgba(23,38,91,0.07)] transition duration-300 ${
                  occupied

                    ? "border-[#E5EAF5]"

                    : "border-[#DCE6FF] hover:border-[#A8B8FF] hover:shadow-xl motion-safe:hover:-translate-y-1"
                }`}
              >

                {/* BRAND COLOUR STRIP */}

                <div
                  aria-hidden="true"
                  className="h-1.5 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
                />

                <div className="p-6 sm:p-8">

                  {/* VEHICLE ICON AND AVAILABILITY */}

                  <div className="flex items-start justify-between gap-3">

                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

                      <Truck
                        size={32}
                        strokeWidth={1.7}
                      />

                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold ${
                        occupied

                          ? "border-amber-200 bg-amber-50 text-amber-700"

                          : "border-green-200 bg-green-50 text-green-700"
                      }`}
                    >

                      {occupied ? (

                        <Clock3 size={14} />

                      ) : (

                        <CheckCircle2 size={14} />

                      )}

                      {occupied
                        ? "Occupied"
                        : "Available"}

                    </span>

                  </div>

                  {/* EXISTING VEHICLE NUMBER */}

                  <p className="mt-6 text-[10px] font-extrabold uppercase tracking-[0.18em] text-gray-500">

                    Delivery Vehicle

                  </p>

                  <h3 className="mt-2 font-serif text-3xl text-[#17265B] sm:text-4xl">

                    {vehicle.vehicleNumber}

                  </h3>

                  {/* EXISTING VEHICLE STATUS */}

                  <div className="mt-5 rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-4">

                    <p className="flex flex-wrap items-center justify-between gap-2 text-sm">

                      <span className="text-gray-500">

                        Vehicle status

                      </span>

                      <strong className="text-[#3654FF]">

                        {vehicle.status || "Unknown"}

                      </strong>

                    </p>

                  </div>

                  {/* EXISTING AVAILABILITY MESSAGE */}

                  <div className="mt-5 flex items-start gap-3">

                    {occupied ? (

                      <AlertCircle
                        size={18}
                        className="mt-0.5 shrink-0 text-amber-600"
                      />

                    ) : (

                      <CheckCircle2
                        size={18}
                        className="mt-0.5 shrink-0 text-green-600"
                      />

                    )}

                    <p className="text-sm leading-6 text-gray-600">

                      {occupied

                        ? "Vehicle already selected by a representative"

                        : "Vehicle available for selection"}

                    </p>

                  </div>

                  {/* EXISTING SELECT VEHICLE ACTION */}

                  <button
                    type="button"
                    disabled={loading || occupied}
                    onClick={() => onSelect(vehicle.id)}
                    className={`${primaryButtonClass} mt-7 w-full`}
                  >

                    Select Vehicle

                    <ArrowRight size={18} />

                  </button>

                </div>

              </article>

            );
          })}

        </div>

        {/* EXISTING EMPTY VEHICLE STATE */}

        {vehicles.length === 0 && (

          <div className="mt-8 rounded-[28px] border border-dashed border-[#DCE6FF] bg-white p-10 text-center shadow-sm">

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#EAF0FF]">

              <Truck
                size={32}
                className="text-[#3654FF]"
              />

            </div>

            <h3 className="mt-5 font-serif text-2xl text-[#17265B]">

              No Delivery Vehicles

            </h3>

            <p className="mt-3 text-sm text-gray-500">

              No delivery vehicles were found.

            </p>

          </div>

        )}

        {/* DECORATIVE INFORMATION CARD */}

        <div className="mt-9 flex items-start gap-4 rounded-2xl border border-[#DCE6FF] bg-white/80 p-5 shadow-sm sm:p-6">

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

            <ShieldCheck size={25} />

          </div>

          <div>

            <h4 className="font-bold text-[#17265B]">

              Your Sales Vehicle Session

            </h4>

            <p className="mt-2 text-sm leading-7 text-gray-600">

              Select an available vehicle to view its
              existing inventory and assigned wholesale
              delivery orders.

            </p>

            <p className="mt-1 text-xs leading-6 text-gray-500">

              Vehicle availability is controlled by the
              existing sales vehicle management service.

            </p>

          </div>

        </div>

      </div>

    </section>
  );
}

// ==========================================
// UPDATED: INVENTORY PANEL
//
// Existing inventory calculations unchanged.
//
// Physical Stock:
// Sum of quantity.
//
// Reserved Units:
// Sum of reservedQuantity.
//
// Available Units:
// Physical Stock - Reserved Units.
//
// Existing item stock quantities and prices
// are not modified.
// ==========================================

function InventoryPanel({ inventory }) {

  const totalPhysical = inventory.reduce(
    (sum, item) =>
      sum + Number(item.quantity || 0),
    0
  );

  const totalReserved = inventory.reduce(
    (sum, item) =>
      sum + Number(item.reservedQuantity || 0),
    0
  );

  return (
    <section className="space-y-7">

      {/* UPDATED INVENTORY SUMMARY CARDS */}

      <div className="grid gap-4 sm:grid-cols-3">

        <SummaryCard
          label="Physical Stock"
          value={totalPhysical}
          icon={Package}
        />

        <SummaryCard
          label="Reserved Units"
          value={totalReserved}
          icon={ClipboardList}
        />

        <SummaryCard
          label="Available Units"
          value={totalPhysical - totalReserved}
          icon={Package}
        />

      </div>

      {/* INVENTORY HEADER */}

      <div className="flex items-start gap-4">

        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

          <Package size={27} />

        </div>

        <div>

          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

            Vehicle Stock Management

          </p>

          <h2 className="mt-1 font-serif text-3xl text-[#17265B]">

            Lorry Inventory

          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-500">

            View physical stock, reserved units and
            available products in your selected vehicle.

          </p>

        </div>

      </div>

      {/* EXISTING INVENTORY ITEMS */}

      <div className="grid gap-5 md:grid-cols-2">

        {inventory.map((item) => (

          <article
            key={item.id}
            className="group overflow-hidden rounded-[26px] border border-[#E5EAF5] bg-white shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition duration-300 hover:border-[#B8C6FF] hover:shadow-md"
          >

            {/* BRAND COLOUR STRIP */}

            <div
              aria-hidden="true"
              className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
            />

            <div className="p-5 sm:p-6">

              {/* PRODUCT DETAILS */}

              <div className="flex items-start justify-between gap-4">

                <div className="min-w-0">

                  <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#3654FF]">

                    {item.flavour}

                  </p>

                  <h3 className="mt-2 font-serif text-2xl leading-tight text-[#17265B]">

                    {item.productName}

                    {item.size
                      ? ` (${item.size})`
                      : ""}

                  </h3>

                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF0FF] text-[#3654FF]">

                  <IceCreamCone
                    size={25}
                    strokeWidth={1.7}
                  />

                </div>

              </div>

              {/* EXISTING PHYSICAL STOCK */}

              <div className="mt-6 rounded-2xl border border-[#DCE6FF] bg-gradient-to-br from-[#EAF0FF] to-[#F5F7FF] p-4">

                <p className="text-xs font-semibold text-gray-500">

                  Physical Stock

                </p>

                <p className="mt-2 text-3xl font-extrabold text-[#3654FF]">

                  {item.quantity}

                  <span className="ml-2 text-sm font-semibold">

                    units

                  </span>

                </p>

              </div>

              {/* EXISTING RESERVED AND AVAILABLE QUANTITIES */}

              <div className="mt-5 grid grid-cols-2 gap-3">

                <div className="rounded-xl border border-[#E5EAF5] bg-[#FAFBFF] p-4">

                  <p className="text-xs text-gray-500">

                    Reserved

                  </p>

                  <p className="mt-2 text-xl font-bold text-[#17265B]">

                    {item.reservedQuantity}

                  </p>

                </div>

                <div className="rounded-xl border border-[#E5EAF5] bg-[#FAFBFF] p-4">

                  <p className="text-xs text-gray-500">

                    Available

                  </p>

                  <p className="mt-2 text-xl font-bold text-[#3654FF]">

                    {item.availableQuantity}

                  </p>

                </div>

              </div>

              {/* EXISTING AVAILABLE STOCK PROGRESS BAR */}

              <div className="mt-5">

                <div className="mb-2 flex items-center justify-between gap-2">

                  <p className="text-xs font-semibold text-gray-500">

                    Available Stock

                  </p>

                  <span className="text-xs font-bold text-[#3654FF]">

                    {item.availableQuantity} / {item.quantity}

                  </span>

                </div>

                <div className="h-2.5 overflow-hidden rounded-full bg-[#EAF0FF]">

                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#3654FF] to-[#233BC8] transition-all duration-300"
                    style={{
                      width: `${
                        item.quantity > 0

                          ? Math.min(
                              100,
                              (
                                item.availableQuantity /
                                item.quantity
                              ) * 100
                            )

                          : 0
                      }%`,
                    }}
                  />

                </div>

              </div>

              {/* EXISTING UNIT PRICE */}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-4">

                <div className="flex items-center gap-2">

                  <Wallet
                    size={17}
                    className="text-[#3654FF]"
                  />

                  <p className="text-xs font-semibold text-gray-500">

                    Unit Price

                  </p>

                </div>

                <p className="text-base font-extrabold text-[#3654FF]">

                  {money(item.unitPrice)}

                </p>

              </div>

            </div>

          </article>

        ))}

      </div>

      {/* EXISTING EMPTY INVENTORY STATE */}

      {inventory.length === 0 && (

        <div className="rounded-[28px] border border-dashed border-[#DCE6FF] bg-white px-6 py-14 text-center shadow-sm">

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF]">

            <Package
              size={38}
              strokeWidth={1.5}
              className="text-[#3654FF]"
            />

          </div>

          <h3 className="mt-6 font-serif text-3xl text-[#17265B]">

            No Vehicle Stock

          </h3>

          <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-gray-500">

            No stock has been added to this vehicle yet.

          </p>

        </div>

      )}

    </section>
  );
}

// ==========================================
// UPDATED: WHOLESALE ORDERS PANEL
//
// Existing wholesale functionality preserved.
//
// Includes:
//
// - Claimed wholesale orders.
// - Shop name.
// - Phone number.
// - Delivery address.
// - Ordered products.
// - Ordered quantities.
// - Order total.
// - Payment method.
// - Planned cash payment.
// - Requested credit balance.
// - Credit approval status.
// - Payment status.
// - Google Maps delivery route.
//
// No payment collection or order mutation
// functionality is introduced.
// ==========================================

function WholesaleOrdersPanel({ orders }) {

  return (

    <section className="space-y-6">

      {/* UPDATED ORDERS HEADER */}

      <div className="flex items-start gap-4">

        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

          <ClipboardList size={27} />

        </div>

        <div>

          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

            Assigned Deliveries

          </p>

          <h2 className="mt-1 font-serif text-3xl text-[#17265B]">

            Wholesale Delivery Orders

          </h2>

          <p className="mt-2 text-sm leading-6 text-gray-500">

            Orders claimed by the delivery person
            for your selected vehicle.

          </p>

        </div>

      </div>

      {/* EXISTING ORDERS LIST */}

      <div className="space-y-6">

        {orders.map((order) => {

          // ==================================
          // EXISTING PAYMENT CALCULATIONS
          // ==================================

          const paymentMethod =
            String(order.paymentMethod || "")
              .toLowerCase();

          const total = Number(
            order.orderTotal || 0
          );

          const plannedCash = Number(
            order.creditCashAmount || 0
          );

          const requestedCredit =
            Math.max(
              0,
              total - plannedCash
            );

          // ==================================
          // EXISTING GOOGLE MAPS ROUTE
          // ==================================

          const route = mapsUrl(
            order.latitude,
            order.longitude
          );

          return (

            <article
              key={order.orderId}
              className="overflow-hidden rounded-[28px] border border-[#E5EAF5] bg-white shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition hover:shadow-md"
            >

              {/* BRAND COLOUR STRIP */}

              <div
                aria-hidden="true"
                className="h-1 bg-gradient-to-r from-[#3654FF] via-[#A8B8FF] to-[#DCE6FF]"
              />

              {/* ==================================
                  UPDATED ORDER HEADER
              ================================== */}

              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5EAF5] bg-gradient-to-r from-[#EAF0FF] via-[#F5F7FF] to-white p-5 sm:p-6">

                <div className="flex items-center gap-4">

                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#DCE6FF] bg-white text-[#3654FF] shadow-sm">

                    <Package size={24} />

                  </div>

                  <div>

                    <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#3654FF]">

                      Wholesale Order

                    </p>

                    <h3 className="mt-1 font-serif text-2xl text-[#17265B]">

                      Order #{order.orderId}

                    </h3>

                    <p className="mt-1 text-sm text-gray-500">

                      {order.shopName}

                    </p>

                  </div>

                </div>

                {/* EXISTING DELIVERY STATUS */}

                <span className="rounded-full border border-[#DCE6FF] bg-white px-3.5 py-1.5 text-xs font-bold text-[#233BC8]">

                  {order.deliveryStatus}

                </span>

              </div>

              {/* ORDER CONTENT */}

              <div className="space-y-6 p-5 sm:p-6">

                {/* ==================================
                    UPDATED SHOP DETAILS
                ================================== */}

                <div className="rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-5">

                  <div className="flex items-center gap-3">

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                      <Store size={21} />

                    </div>

                    <h4 className="font-bold text-[#17265B]">

                      Wholesale Shop Details

                    </h4>

                  </div>

                  <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">

                    {/* EXISTING PHONE */}

                    <div>

                      <p className="text-xs font-semibold text-gray-500">

                        Phone

                      </p>

                      <p className="mt-2 font-semibold text-[#17265B]">

                        {order.phone ||
                          "Not provided"}

                      </p>

                    </div>

                    {/* EXISTING PAYMENT METHOD */}

                    <div>

                      <p className="text-xs font-semibold text-gray-500">

                        Payment Method

                      </p>

                      <p className="mt-2 font-semibold text-[#17265B]">

                        {labelPayment(
                          order.paymentMethod
                        )}

                      </p>

                    </div>

                    {/* EXISTING ADDRESS */}

                    <div className="border-t border-[#E5EAF5] pt-4 sm:col-span-2">

                      <div className="flex items-start gap-3">

                        <MapPin
                          size={18}
                          className="mt-0.5 shrink-0 text-[#3654FF]"
                        />

                        <div>

                          <p className="text-xs font-semibold text-gray-500">

                            Delivery Address

                          </p>

                          <p className="mt-2 text-sm leading-6 text-[#17265B]">

                            {order.address ||
                              "Not provided"}

                          </p>

                        </div>

                      </div>

                    </div>

                  </div>

                </div>

                {/* ==================================
                    EXISTING ORDER ITEMS
                ================================== */}

                <div>

                  <div className="mb-4 flex items-center gap-3">

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                      <IceCreamCone size={21} />

                    </div>

                    <h4 className="font-bold text-[#17265B]">

                      Ordered Products

                    </h4>

                  </div>

                  <div className="overflow-hidden rounded-2xl border border-[#E5EAF5]">

                    <div className="flex justify-between gap-3 bg-[#F5F7FF] px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#17265B]">

                      <span>

                        Product / Flavour

                      </span>

                      <span>

                        Quantity

                      </span>

                    </div>

                    <div className="divide-y divide-[#E5EAF5] bg-white px-4">

                      {(order.items || []).map(
                        (item, index) => (

                          <div
                            key={`${item.productId}-${item.flavour}-${index}`}
                            className="flex items-center justify-between gap-3 py-4 text-sm"
                          >

                            <div className="flex min-w-0 items-center gap-3">

                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                                <IceCreamCone size={18} />

                              </div>

                              <span className="font-medium text-[#17265B]">

                                {item.flavour}

                                {" "}

                                {item.productName ||
                                  item.productId}

                              </span>

                            </div>

                            <strong className="shrink-0 rounded-lg bg-[#EDF1FF] px-3 py-1.5 text-xs text-[#3654FF]">

                              {item.quantity} units

                            </strong>

                          </div>

                        )
                      )}

                    </div>

                  </div>

                </div>

                {/* ==================================
                    UPDATED PAYMENT SUMMARY

                    Existing credit calculations and
                    payment information unchanged.
                ================================== */}

                <div className="overflow-hidden rounded-[24px] border border-[#DCE6FF]">

                  {/* PAYMENT HEADER */}

                  <div className="bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] p-5 text-white">

                    <div className="flex flex-wrap items-center justify-between gap-4">

                      <div className="flex items-center gap-3">

                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10">

                          <Wallet size={24} />

                        </div>

                        <div>

                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#DCE6FF]">

                            Order Payment

                          </p>

                          <h4 className="mt-1 font-serif text-2xl">

                            Payment Summary

                          </h4>

                        </div>

                      </div>

                      <div>

                        <p className="text-xs text-white/75">

                          Order Total

                        </p>

                        <p className="mt-1 text-2xl font-extrabold sm:text-3xl">

                          {money(total)}

                        </p>

                      </div>

                    </div>

                  </div>

                  {/* EXISTING PAYMENT SUMMARY CONTENT */}

                  <div className="space-y-4 bg-gradient-to-br from-[#F5F7FF] to-white p-5 sm:p-6">

                    {/* EXISTING ORDER TOTAL */}

                    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">

                      <span className="text-gray-600">

                        Order Total

                      </span>

                      <strong className="text-[#3654FF]">

                        {money(total)}

                      </strong>

                    </div>

                    {/* EXISTING PAYMENT METHOD */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-4 text-sm">

                      <span className="text-gray-600">

                        Payment Method

                      </span>

                      <strong className="text-[#17265B]">

                        {labelPayment(
                          order.paymentMethod
                        )}

                      </strong>

                    </div>

                    {/* ==================================
                        EXISTING CREDIT PAYMENT DETAILS
                    ================================== */}

                    {paymentMethod === "credit" && (

                      <>

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-100 bg-green-50 p-4 text-sm">

                          <span className="font-medium text-green-800">

                            Planned Cash Payment

                          </span>

                          <strong className="text-green-700">

                            {money(plannedCash)}

                          </strong>

                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE6FF] bg-[#EAF0FF] p-4 text-sm">

                          <span className="font-medium text-[#17265B]">

                            Requested Credit Balance

                          </span>

                          <strong className="text-[#3654FF]">

                            {money(requestedCredit)}

                          </strong>

                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-4 text-sm">

                          <span className="text-gray-600">

                            Credit Approval

                          </span>

                          <strong className="text-[#17265B]">

                            {order.creditApprovalStatus ||
                              "PENDING"}

                          </strong>

                        </div>

                      </>

                    )}

                    {/* EXISTING PAYMENT STATUS */}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-4 text-sm">

                      <span className="text-gray-600">

                        Payment Status

                      </span>

                      <strong className="rounded-full border border-[#DCE6FF] bg-white px-3 py-1.5 text-xs text-[#233BC8]">

                        {order.paymentStatus ||
                          "PENDING"}

                      </strong>

                    </div>

                  </div>

                </div>

                {/* EXISTING PAYMENT INFORMATION NOTICE */}

                <div className="flex items-start gap-3 rounded-xl border border-[#DCE6FF] bg-[#F5F7FF] p-4">

                  <ShieldCheck
                    size={20}
                    className="mt-0.5 shrink-0 text-[#3654FF]"
                  />

                  <p className="text-xs leading-6 text-gray-600">

                    Planned cash is not a confirmed
                    collection. Record actual payments
                    through a separate authorized workflow.

                  </p>

                </div>

                {/* ==================================
                    EXISTING GOOGLE MAPS DELIVERY ROUTE
                ================================== */}

                {route && (

                  <div className="flex flex-wrap justify-end gap-3 border-t border-[#E5EAF5] pt-5">

                    <a
                      href={route}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={primaryButtonClass}
                    >

                      <MapPin size={18} />

                      Show Delivery Route

                      <ArrowRight size={17} />

                    </a>

                  </div>

                )}

              </div>

            </article>

          );
        })}

        {/* EXISTING EMPTY ORDER STATE */}

        {orders.length === 0 && (

          <div className="rounded-[28px] border border-dashed border-[#DCE6FF] bg-white px-6 py-14 text-center shadow-sm">

            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF]">

              <ClipboardList
                size={38}
                strokeWidth={1.5}
                className="text-[#3654FF]"
              />

            </div>

            <h3 className="mt-6 font-serif text-3xl text-[#17265B]">

              No Wholesale Orders

            </h3>

            <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-gray-500">

              No wholesale orders are currently
              associated with this vehicle.

            </p>

          </div>

        )}

      </div>

    </section>

  );
}

// ==========================================
// UPDATED: SUMMARY CARD
//
// Existing summary values remain unchanged.
//
// Homepage-style cards, decorative accents
// and brand-coloured icons added.
// ==========================================

function SummaryCard({
  label,
  value,
  icon: Icon,
}) {

  return (

    <div className="relative overflow-hidden rounded-[26px] border border-[#E5EAF5] bg-white p-5 shadow-[0_8px_28px_rgba(23,38,91,0.06)] transition duration-300 hover:border-[#B8C6FF] hover:shadow-md sm:p-6">

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#EAF0FF]/70"
      />

      <div className="relative">

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF] sm:h-14 sm:w-14">

          <Icon
            size={25}
            strokeWidth={1.8}
          />

        </div>

        <p className="mt-5 text-sm font-semibold text-gray-500">

          {label}

        </p>

        <p className="mt-2 text-3xl font-extrabold text-[#17265B] sm:text-4xl">

          {value}

        </p>

        <div
          aria-hidden="true"
          className="mt-4 h-1 w-12 rounded-full bg-gradient-to-r from-[#3654FF] to-[#DCE6FF]"
        />

      </div>

    </div>

  );
}

// ==========================================
// MAIN SALES VEHICLE DASHBOARD
//
// Existing functional logic preserved.
//
// Visual modifications:
//
// 1. Seventeen Ice Cream branding.
// 2. Homepage blue gradient header.
// 3. Cream and light-blue background.
// 4. Updated vehicle selection cards.
// 5. Updated vehicle information panel.
// 6. Updated inventory summary cards.
// 7. Updated inventory product cards.
// 8. Updated wholesale order cards.
// 9. Updated payment summaries.
// 10. Updated navigation tabs.
// 11. Updated action button styling.
// 12. Decorative company footer.
//
// API functions remain unchanged.
// ==========================================

export default function SalesVehicleDashboard() {

  const navigate = useNavigate();

  // ========================================
  // EXISTING STATE
  // ========================================

  const [session, setSession] =
    useState(null);

  const [vehicles, setVehicles] =
    useState([]);

  const [inventory, setInventory] =
    useState([]);

  const [orders, setOrders] =
    useState([]);

  const [tab, setTab] =
    useState("orders");

  const [loading, setLoading] =
    useState(true);

  const [busy, setBusy] =
    useState(false);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  // ========================================
  // EXISTING ACTIVE VEHICLE ID
  // ========================================

  const vehicleId = session?.active

    ? session.vehicleId

    : null;

  // ========================================
  // EXISTING AUTHENTICATION / INITIAL LOADING
  //
  // Existing sales vehicle session retrieval
  // remains unchanged.
  // ========================================

  useEffect(() => {

    let active = true;

    async function initialize() {

      try {

        const current =
          await salesVehicleApi.getCurrentSession();

        if (!active) return;

        if (current.active) {

          setSession(current);

        } else {

          const list =
            await salesVehicleApi.getVehicles();

          if (!active) return;

          setSession({ active: false });

          setVehicles(list);
        }

      } catch (err) {

        if (active) {

          setError(err.message);
        }

      } finally {

        if (active) {

          setLoading(false);
        }
      }
    }

    initialize();

    return () => {

      active = false;
    };

  }, []);

  // ========================================
  // EXISTING LOAD VEHICLE DATA
  //
  // Existing inventory and wholesale order
  // API requests remain unchanged.
  // ========================================

  const refreshData = useCallback(

    async (showLoading = true) => {

      if (!vehicleId) return;

      if (showLoading) {

        setRefreshing(true);
      }

      try {

        const [stockData, orderData] =
          await Promise.all([

            salesVehicleApi.getInventory(
              vehicleId
            ),

            salesVehicleApi.getOrders(
              vehicleId
            ),

          ]);

        setInventory(stockData);

        setOrders(orderData);

        setError("");

      } catch (err) {

        setError(err.message);

      } finally {

        if (showLoading) {

          setRefreshing(false);
        }
      }
    },

    [vehicleId]
  );

  // ========================================
  // EXISTING AUTOMATIC DATA REFRESH
  //
  // Refreshes every 15 seconds while the
  // browser tab is visible.
  //
  // Existing interval remains unchanged.
  // ========================================

  useEffect(() => {

    if (!vehicleId) return;

    refreshData();

    const interval = window.setInterval(

      () => {

        if (
          document.visibilityState ===
          "visible"
        ) {

          refreshData(false);
        }
      },

      15000
    );

    return () =>
      window.clearInterval(interval);

  }, [
    vehicleId,
    refreshData,
  ]);

  // ========================================
  // EXISTING SELECT VEHICLE
  //
  // Vehicle availability and session
  // creation remain controlled by backend.
  // ========================================

  async function selectVehicle(id) {

    setBusy(true);

    setError("");

    try {

      const current =
        await salesVehicleApi.selectVehicle(id);

      setSession(current);

      setTab("orders");

    } catch (err) {

      setError(err.message);

      const latest =
        await salesVehicleApi.getVehicles()
          .catch(() => null);

      if (latest) {

        setVehicles(latest);
      }

    } finally {

      setBusy(false);
    }
  }

  // ========================================
  // EXISTING END VEHICLE SESSION
  //
  // Existing session termination and vehicle
  // refresh functionality preserved.
  // ========================================

  async function endVehicleSession() {

    setBusy(true);

    setError("");

    try {

      await salesVehicleApi.endSession();

      setSession({ active: false });

      setInventory([]);

      setOrders([]);

      const list =
        await salesVehicleApi.getVehicles();

      setVehicles(list);

    } catch (err) {

      setError(err.message);

    } finally {

      setBusy(false);
    }
  }

  // ========================================
  // UPDATED: LOADING SCREEN
  //
  // Homepage appearance only.
  // ========================================

  if (loading) {

    return (

      <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#EAF0FF] via-[#FFF9F3] to-[#DCE6FF] px-5 text-[#17265B]">

        {/* DECORATIVE BACKGROUND */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#DCE6FF]/80 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-[#DCE6FF]/80 blur-3xl"
        />

        <div className="relative w-full max-w-md rounded-[30px] border border-white bg-white/90 p-8 text-center shadow-[0_15px_45px_rgba(23,38,91,0.10)] sm:p-10">

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[26px] bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

            <Truck
              size={39}
              strokeWidth={1.6}
            />

          </div>

          <p className="mt-6 text-[10px] font-extrabold uppercase tracking-[0.25em] text-[#3654FF]">

            Seventeen Ice Cream

          </p>

          <h2 className="mt-3 font-serif text-3xl text-[#17265B]">

            Sales Vehicle Dashboard

          </h2>

          <div className="mt-6 flex items-center justify-center gap-3 text-sm font-semibold text-gray-500">

            <RefreshCw
              size={20}
              className="motion-safe:animate-spin text-[#3654FF]"
            />

            Loading Sales Dashboard...

          </div>

        </div>

      </main>

    );
  }

  // ========================================
  // UPDATED: VEHICLE SELECTION PAGE
  //
  // FrostyDelights branding removed.
  //
  // Homepage brand header, vehicle cards,
  // cream background and footer applied.
  //
  // Existing vehicle selection functionality
  // remains unchanged.
  // ========================================

  if (!session?.active) {

    return (

      <main className="flex min-h-screen flex-col bg-gradient-to-br from-[#EAF0FF] via-[#FFF9F3] to-[#DCE6FF] text-[#17265B]">

        {/* UPDATED BRAND HEADER */}

        <BrandHeader
          subtitle="Sales Representative Vehicle Selection"
        />

        <div className="flex-1">

          {/* EXISTING ERROR MESSAGE */}

          {error && (

            <div className="mx-auto mt-6 max-w-5xl px-5 sm:px-6 lg:px-10">

              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
              >

                <AlertCircle
                  size={21}
                  className="shrink-0"
                />

                <div>

                  <p className="font-bold">

                    Unable to complete request

                  </p>

                  <p className="mt-1 text-sm leading-6">

                    {error}

                  </p>

                </div>

              </div>

            </div>

          )}

          {/* EXISTING VEHICLE SELECTOR */}

          <VehicleSelector
            vehicles={vehicles}
            loading={busy}
            onSelect={selectVehicle}
          />

        </div>

        {/* DECORATIVE COMPANY FOOTER */}

        <BrandFooter />

      </main>

    );
  }

  // ========================================
  // UPDATED: SELECTED VEHICLE DASHBOARD
  //
  // Existing tabs and API functionality
  // are preserved.
  // ========================================

  return (

    <main className="flex min-h-screen flex-col bg-[#FFF9F3] text-[#17265B]">

      {/* ====================================
          UPDATED DASHBOARD HEADER
      ==================================== */}

      <BrandHeader
        subtitle="Sales Representative Dashboard"
      >

        {/* EXISTING SELECTED VEHICLE */}

        <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-sm">

          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">

            <Truck size={21} />

          </div>

          <div>

            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#DCE6FF]">

              Selected Vehicle

            </p>

            <p className="mt-1 text-base font-extrabold text-white">

              {session.vehicleNumber}

            </p>

          </div>

        </div>

        {/* EXISTING END VEHICLE SESSION */}

        <button
          type="button"
          disabled={busy}
          onClick={endVehicleSession}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-red-600 shadow-sm transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50"
        >

          <LogOut size={17} />

          End Vehicle Session

        </button>

      </BrandHeader>

      {/* ====================================
          UPDATED MAIN BACKGROUND
      ==================================== */}

      <div className="relative isolate flex-1 overflow-hidden">

        {/* HOMEPAGE DECORATIVE BACKGROUND */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >

          <div className="absolute -left-32 top-10 h-96 w-96 rounded-full bg-[#DCE6FF]/55 blur-3xl" />

          <div className="absolute -right-32 top-24 h-96 w-96 rounded-full bg-[#EAF0FF]/80 blur-3xl" />

        </div>

        <div className="relative mx-auto max-w-7xl space-y-7 px-5 py-8 sm:px-6 lg:px-10 lg:py-10">

          {/* ==================================
              UPDATED VEHICLE OPERATIONS HEADER
          ================================== */}

          <div className="flex flex-wrap items-center justify-between gap-5">

            <div>

              <SectionLabel icon={Truck}>

                Sales Vehicle Management

              </SectionLabel>

              <h2 className="mt-4 font-serif text-3xl leading-tight text-[#17265B] sm:text-4xl lg:text-5xl">

                Vehicle Operations

              </h2>

              <p className="mt-3 text-sm leading-7 text-gray-600">

                Inventory and wholesale orders for{" "}

                <strong className="text-[#3654FF]">

                  {session.vehicleNumber}

                </strong>

              </p>

            </div>

            {/* EXISTING REFRESH BUTTON */}

            <button
              type="button"
              onClick={() => refreshData()}
              disabled={refreshing}
              className={secondaryButtonClass}
            >

              <RefreshCw
                size={18}
                className={
                  refreshing
                    ? "motion-safe:animate-spin"
                    : ""
                }
              />

              {refreshing

                ? "Refreshing..."

                : "Refresh"}

            </button>

          </div>

          {/* ==================================
              UPDATED VEHICLE INFORMATION CARD
          ================================== */}

          <section className="relative isolate overflow-hidden rounded-[30px] bg-gradient-to-br from-[#17265B] via-[#233BC8] to-[#3654FF] p-6 text-white shadow-[0_15px_45px_rgba(23,38,91,0.15)] sm:p-8">

            {/* DECORATIVE BACKGROUND */}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >

              <div className="absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-[#8195FF]/20 blur-3xl" />

              <div className="absolute -right-20 -top-28 h-80 w-80 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

              <Truck
                size={180}
                strokeWidth={1}
                className="absolute -bottom-12 right-[5%] hidden -rotate-12 text-white/10 lg:block"
              />

              <Sparkles
                size={30}
                className="absolute right-[12%] top-8 hidden text-[#DCE6FF]/50 sm:block"
              />

            </div>

            <div className="relative flex flex-wrap items-center justify-between gap-7">

              {/* SELECTED VEHICLE DETAILS */}

              <div className="flex flex-wrap items-center gap-5">

                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[22px] border border-white/20 bg-white/10 backdrop-blur-sm sm:h-20 sm:w-20">

                  <Truck
                    size={37}
                    strokeWidth={1.6}
                  />

                </div>

                <div>

                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DCE6FF] sm:text-xs">

                    Active Sales Vehicle

                  </p>

                  <h3 className="mt-2 font-serif text-4xl text-white sm:text-5xl">

                    {session.vehicleNumber}

                  </h3>

                  <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-medium text-white">

                    <span className="h-2 w-2 rounded-full bg-green-400" />

                    Vehicle Session Active

                  </span>

                </div>

              </div>

              {/* EXISTING SESSION INFORMATION */}

              <div className="max-w-md space-y-3 rounded-2xl border border-white/20 bg-white/10 p-5 text-sm text-white/85 backdrop-blur-sm">

                <p className="flex items-start gap-3">

                  <Package
                    size={18}
                    className="mt-0.5 shrink-0 text-[#DCE6FF]"
                  />

                  <span>

                    Monitor vehicle stock and assigned
                    wholesale delivery orders.

                  </span>

                </p>

                <div className="border-t border-white/20" />

                <p className="flex items-center gap-3">

                  <RefreshCw
                    size={17}
                    className="shrink-0 text-[#DCE6FF]"
                  />

                  Data refreshes every 15 seconds
                  while the page is visible.

                </p>

              </div>

            </div>

          </section>

          {/* ==================================
              EXISTING ERROR MESSAGE
          ================================== */}

          {error && (

            <div
              role="alert"
              className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700"
            >

              <AlertCircle
                size={21}
                className="shrink-0"
              />

              <div>

                <p className="font-bold">

                  Unable to complete request

                </p>

                <p className="mt-1 text-sm leading-6">

                  {error}

                </p>

              </div>

            </div>

          )}

          {/* ==================================
              UPDATED NAVIGATION TABS

              Existing tabs:

              1. Wholesale Orders
              2. Lorry Inventory

              Existing tab values and handlers
              remain unchanged.
          ================================== */}

          <section className="rounded-[26px] border border-[#E5EAF5] bg-white p-5 shadow-[0_8px_28px_rgba(23,38,91,0.05)] sm:p-6">

            <div className="mb-4">

              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

                Sales Workspace

              </p>

              <h3 className="mt-2 font-serif text-2xl text-[#17265B]">

                Manage Your Vehicle

              </h3>

            </div>

            <div className="flex flex-wrap gap-3">

              {/* EXISTING WHOLESALE ORDERS TAB */}

              <button
                type="button"
                onClick={() => setTab("orders")}
                aria-pressed={tab === "orders"}
                className={
                  tab === "orders"

                    ? primaryButtonClass

                    : secondaryButtonClass
                }
              >

                <ClipboardList size={18} />

                Wholesale Orders ({orders.length})

              </button>

              {/* EXISTING INVENTORY TAB */}

              <button
                type="button"
                onClick={() => setTab("inventory")}
                aria-pressed={tab === "inventory"}
                className={
                  tab === "inventory"

                    ? primaryButtonClass

                    : secondaryButtonClass
                }
              >

                <Package size={18} />

                Lorry Inventory

              </button>

            </div>

            <p className="mt-4 border-t border-[#E5EAF5] pt-4 text-xs leading-6 text-gray-500 sm:text-sm">

              {tab === "orders"

                ? (
                    "View wholesale orders assigned " +
                    "to your selected sales vehicle, " +
                    "including delivery and payment information."
                  )

                : (
                    "Monitor the physical stock, reserved " +
                    "quantities and available products " +
                    "recorded for your selected vehicle."
                  )}

            </p>

          </section>

          {/* ==================================
              EXISTING WHOLESALE ORDERS PANEL
          ================================== */}

          {tab === "orders" && (

            <WholesaleOrdersPanel
              orders={orders}
            />

          )}

          {/* ==================================
              EXISTING INVENTORY PANEL
          ================================== */}

          {tab === "inventory" && (

            <InventoryPanel
              inventory={inventory}
            />

          )}

          {/* ==================================
              EXISTING RETURN TO HOME LINK

              Destination remains "/".
          ================================== */}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5EAF5] pt-6">

            <div className="flex items-center gap-3">

              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                <IceCreamCone size={21} />

              </div>

              <div>

                <p className="text-sm font-bold text-[#17265B]">

                  Seventeen Ice Cream

                </p>

                <p className="mt-1 text-xs text-gray-500">

                  Sales Vehicle Management

                </p>

              </div>

            </div>

            <Link
              to="/"
              className={secondaryButtonClass}
            >

              Return to Home

              <ArrowRight size={17} />

            </Link>

          </div>

        </div>

      </div>

      {/* ====================================
          UPDATED DECORATIVE BRAND FOOTER
      ==================================== */}

      <BrandFooter />

    </main>

  );
}
