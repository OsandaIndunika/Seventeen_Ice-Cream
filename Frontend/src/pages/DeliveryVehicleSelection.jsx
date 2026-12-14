
import { useState } from "react";

import { useNavigate } from "react-router-dom";

import {
  Truck,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  Loader2,
  LogOut,
  MapPin,
  IceCreamCone,
  Sparkles,
  ShieldCheck,
  Navigation,
  Users,
  Snowflake,
} from "lucide-react";

// ==========================================
// EXISTING API CONFIGURATION
//
// Existing backend URL remains unchanged.
// ==========================================

const API_BASE_URL = "http://localhost:8080";

const AUTH_STORAGE_KEY = "seventeen_auth";

const VEHICLE_STORAGE_KEY =
  "seventeen_delivery_vehicle";

const OLD_SHIFT_STORAGE_KEY =
  "seventeen_delivery_shift";

// ==========================================
// UPDATED: HOMEPAGE THEME BUTTON STYLES
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Only visual styling is modified.
// ==========================================

const primaryButtonClass =
  "group inline-flex items-center justify-center " +
  "gap-3 rounded-full bg-gradient-to-r " +
  "from-[#3654FF] to-[#233BC8] " +
  "px-7 py-4 text-sm font-bold text-white " +
  "shadow-[0_8px_24px_rgba(54,84,255,0.23)] " +
  "transition duration-300 " +
  "hover:from-[#233BC8] hover:to-[#17265B] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// EXISTING AVAILABLE DELIVERY VEHICLES
//
// Vehicle IDs, registration numbers, names
// and vehicle types remain unchanged.
//
// Multiple authorized delivery persons
// can select the same delivery vehicle.
// ==========================================

const vehicles = [
  {
    id: 1,

    vehicleNumber: "LA-2398",

    vehicleName: "Delivery Vehicle 1",

    vehicleType: "Refrigerated Delivery Van",
  },

  {
    id: 2,

    vehicleNumber: "LA-2099",

    vehicleName: "Delivery Vehicle 2",

    vehicleType: "Refrigerated Delivery Van",
  },
];

// ==========================================
// EXISTING READ STORED JSON SAFELY
// ==========================================

function readStoredJSON(key) {
  try {
    const value = sessionStorage.getItem(key);

    if (!value) {
      return null;
    }

    return JSON.parse(value);

  } catch {
    return null;
  }
}

// ==========================================
// EXISTING NORMALIZE VEHICLE NUMBER
// ==========================================

function normalizeVehicleNumber(value) {
  return String(value || "")
    .trim()
    .toUpperCase();
}

// ==========================================
// EXISTING READ BACKEND RESPONSE
// ==========================================

async function readResponseBody(response) {

  const text = await response.text();

  if (!text) {
    return {};
  }

  try {

    return JSON.parse(text);

  } catch {

    return {
      message: text,
    };
  }
}

// ==========================================
// EXISTING HANDLE API ERRORS
//
// Existing HTTP status handling unchanged.
// ==========================================

function getRequestError(response, body) {

  const backendMessage =
    body?.message ||
    body?.detail ||
    body?.error;

  if (response.status === 401) {

    return new Error(
      "Your login session has expired. Please log in again."
    );
  }

  if (response.status === 403) {

    return new Error(
      "You do not have permission to select a delivery vehicle."
    );
  }

  if (response.status === 404) {

    return new Error(
      "The selected delivery vehicle was not found."
    );
  }

  if (response.status === 409) {

    return new Error(
      backendMessage ||
        "Vehicle selection conflict. Please try again."
    );
  }

  if (response.status === 400) {

    return new Error(
      backendMessage ||
        "Invalid vehicle selection."
    );
  }

  if (response.status >= 500) {

    return new Error(
      "Backend server error. Please try again later."
    );
  }

  return new Error(
    backendMessage ||
      "Unable to select the delivery vehicle."
  );
}

// ==========================================
// UPDATED: HOMEPAGE STYLE SECTION LABEL
//
// Decorative component only.
// Does not perform any API requests.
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
// UPDATED: SEVENTEEN ICE CREAM BRAND HEADER
//
// Replaces:
//
// - FrostyDelights branding.
// - Cyan header background.
// - Pink decorative text.
//
// Existing logout handler is preserved.
// ==========================================

function BrandHeader({
  onLogout,
  loading,
}) {

  return (

    <header className="relative isolate overflow-hidden border-b border-[#DCE6FF] bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] text-white shadow-sm">

      {/* DECORATIVE BACKGROUND */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >

        <div className="absolute -left-24 -top-28 h-72 w-72 rounded-full bg-[#8195FF]/20 blur-3xl" />

        <div className="absolute -bottom-32 -right-20 h-80 w-80 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

        <IceCreamCone
          size={145}
          strokeWidth={1}
          className="absolute -bottom-12 right-[25%] hidden rotate-12 text-white/10 lg:block"
        />

        <Sparkles
          size={28}
          className="absolute right-[35%] top-5 hidden text-[#DCE6FF]/30 lg:block"
        />

      </div>

      {/* HEADER CONTENT */}

      <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-6 lg:px-10">

        {/* SEVENTEEN BRAND */}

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

            <p className="mt-1 text-xs text-white/75 sm:text-sm">

              Delivery Management

            </p>

          </div>

        </div>

        {/* EXISTING LOGOUT BUTTON */}

        <button
          type="button"
          onClick={onLogout}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 bg-white px-5 py-3 text-sm font-bold text-red-600 shadow-sm transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#233BC8] disabled:cursor-not-allowed disabled:opacity-50"
        >

          <LogOut size={18} />

          Logout

        </button>

      </div>

    </header>

  );
}

// ==========================================
// UPDATED: COMPANY BRAND FOOTER
//
// Matches the existing homepage branding.
//
// Decorative only.
// No additional functionality.
// ==========================================

function BrandFooter() {

  return (

    <footer className="border-t border-[#E5EAF5] bg-white">

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-6 sm:px-6 lg:px-10">

        <div className="flex items-center gap-3">

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF0FF] text-[#3654FF]">

            <IceCreamCone
              size={25}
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
// MAIN COMPONENT
//
// Existing vehicle selection functionality
// is preserved.
//
// Changes are limited to the visual theme,
// company branding and decorative layout.
// ==========================================

export default function DeliveryVehicleSelection({
  onLogout,
}) {

  const navigate = useNavigate();

  // ========================================
  // EXISTING STATE
  // ========================================

  const [
    selectedVehicle,
    setSelectedVehicle,
  ] = useState(null);

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  // ========================================
  // EXISTING SELECT DELIVERY VEHICLE
  //
  // Backend endpoint, authentication,
  // validation and navigation unchanged.
  // ========================================

  const handleVehicleSelection = async () => {

    if (!selectedVehicle) {

      setError(
        "Please select your delivery vehicle."
      );

      return;
    }

    if (loading) {

      return;
    }

    setLoading(true);

    setError("");

    try {

      // ====================================
      // STEP 1: READ LOGIN DETAILS
      // ====================================

      const auth =
        readStoredJSON(AUTH_STORAGE_KEY);

      if (!auth?.token) {

        throw new Error(
          "Authentication token is missing. Please log in again."
        );
      }

      // ====================================
      // STEP 2: GET SELECTED VEHICLE
      // ====================================

      const vehicleNumber =
        normalizeVehicleNumber(
          selectedVehicle.vehicleNumber
        );

      // ====================================
      // STEP 3: SEND SELECTION TO BACKEND
      //
      // No shift token or resume endpoint.
      //
      // Existing POST endpoint preserved.
      // ====================================

      const response = await fetch(

        `${API_BASE_URL}/api/delivery/vehicles/select`,

        {
          method: "POST",

          headers: {

            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${auth.token}`,

            Accept:
              "application/json",
          },

          body: JSON.stringify({

            vehicleNumber,

          }),
        }

      );

      const data =
        await readResponseBody(response);

      // ====================================
      // STEP 4: HANDLE BACKEND ERRORS
      // ====================================

      if (!response.ok) {

        throw getRequestError(
          response,
          data
        );
      }

      // ====================================
      // STEP 5: VALIDATE BACKEND RESPONSE
      // ====================================

      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
      ) {

        throw new Error(
          "The backend returned an invalid vehicle response."
        );
      }

      const returnedVehicleNumber =
        normalizeVehicleNumber(
          data.vehicleNumber
        );

      const returnedVehicleId =
        data.vehicleId;

      if (!returnedVehicleNumber) {

        throw new Error(
          "The backend did not return the selected vehicle number."
        );
      }

      if (returnedVehicleId == null) {

        throw new Error(
          "The backend did not return the selected vehicle ID."
        );
      }

      if (
        returnedVehicleNumber !==
        vehicleNumber
      ) {

        throw new Error(
          "The backend returned a different vehicle than the one selected."
        );
      }

      // ====================================
      // STEP 6: SAVE VEHICLE INFORMATION
      //
      // Existing session storage key and
      // stored vehicle fields preserved.
      // ====================================

      sessionStorage.setItem(

        VEHICLE_STORAGE_KEY,

        JSON.stringify({

          vehicleId:
            returnedVehicleId,

          vehicleNumber:
            returnedVehicleNumber,

          vehicleName:
            selectedVehicle.vehicleName,

          vehicleType:
            selectedVehicle.vehicleType,

        })

      );

      // Remove obsolete shift data from this browser.
      // This does not end any old backend shift.

      sessionStorage.removeItem(
        OLD_SHIFT_STORAGE_KEY
      );

      // ====================================
      // STEP 7: OPEN DELIVERY DASHBOARD
      //
      // Existing route remains unchanged.
      // ====================================

      navigate(
        "/delivery/dashboard",

        {
          replace: true,
        }
      );

    } catch (err) {

      console.error(

        "Delivery vehicle selection failed:",

        err?.message
      );

      setError(

        err?.message ||

          "Vehicle selection failed. Please try again."

      );

    } finally {

      setLoading(false);
    }
  };

  // ========================================
  // EXISTING LOGOUT DELIVERY PERSON
  //
  // Existing logout callback and navigation
  // behaviour remain unchanged.
  // ========================================

  const handleLogout = () => {

    sessionStorage.removeItem(
      VEHICLE_STORAGE_KEY
    );

    if (typeof onLogout === "function") {

      onLogout();

    } else {

      sessionStorage.removeItem(
        AUTH_STORAGE_KEY
      );

      navigate(
        "/login",

        {
          replace: true,
        }
      );
    }
  };

  // ========================================
  // UPDATED: MAIN USER INTERFACE
  //
  // Same homepage colour palette.
  //
  // Existing vehicle selection, error
  // handling, loading state and navigation
  // are preserved.
  // ========================================

  return (

    <div className="flex min-h-screen flex-col bg-gradient-to-br from-[#EAF0FF] via-[#FFF9F3] to-[#DCE6FF] text-[#17265B]">

      {/* ==================================
          UPDATED BRAND HEADER
      ================================== */}

      <BrandHeader

        onLogout={handleLogout}

        loading={loading}

      />

      {/* ==================================
          UPDATED MAIN CONTENT
      ================================== */}

      <main className="relative isolate flex-1 overflow-hidden">

        {/* ==================================
            HOMEPAGE DECORATIVE BACKGROUND
        ================================== */}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >

          <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#DCE6FF]/70 blur-3xl" />

          <div className="absolute -right-28 top-10 h-[450px] w-[450px] rounded-full bg-[#DCE6FF]/80 blur-3xl" />

          <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-[#EAF0FF]/60 blur-3xl" />

          <Sparkles
            size={32}
            strokeWidth={1.5}
            className="absolute left-[8%] top-24 hidden text-[#A8B8FF] lg:block"
          />

          <Snowflake
            size={35}
            strokeWidth={1.5}
            className="absolute right-[10%] top-32 hidden rotate-12 text-[#A8B8FF] lg:block"
          />

          <IceCreamCone
            size={130}
            strokeWidth={1}
            className="absolute bottom-24 right-[4%] hidden rotate-12 text-[#A8B8FF]/40 lg:block"
          />

          <Truck
            size={120}
            strokeWidth={1}
            className="absolute bottom-24 left-[4%] hidden -rotate-12 text-[#A8B8FF]/35 lg:block"
          />

        </div>

        <div className="relative mx-auto max-w-5xl px-5 py-12 sm:px-6 lg:px-10 lg:py-16">

          {/* ==================================
              UPDATED PAGE TITLE
          ================================== */}

          <div className="mx-auto mb-12 max-w-3xl text-center">

            {/* DELIVERY ICON */}

            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-[30px] border border-white bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF] shadow-[0_12px_35px_rgba(23,38,91,0.10)]">

              <Truck

                size={46}

                strokeWidth={1.6}

              />

            </div>

            {/* HOMEPAGE STYLE LABEL */}

            <div className="mt-6">

              <SectionLabel icon={Truck}>

                Seventeen Delivery Management

              </SectionLabel>

            </div>

            {/* UPDATED SERIF PAGE HEADING */}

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
                size={23}
                className="text-[#3654FF]"
              />

              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#A8B8FF]" />

            </div>

            {/* EXISTING DESCRIPTION */}

            <p className="mx-auto mt-6 max-w-xl text-sm leading-7 text-gray-600 sm:text-base">

              Choose the vehicle you will be using
              for deliveries.

            </p>

            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-gray-500">

              Multiple delivery persons can select
              the same vehicle and view its assigned
              wholesale orders.

            </p>

          </div>

          {/* ==================================
              UPDATED VEHICLE SELECTION CARDS

              Existing selection rules preserved.

              Both vehicles remain selectable.

              No exclusive vehicle ownership or
              occupied vehicle restrictions added.
          ================================== */}

          <div className="grid gap-6 md:grid-cols-2">

            {vehicles.map((vehicle) => {

              const isSelected =

                selectedVehicle?.vehicleNumber ===

                vehicle.vehicleNumber;

              return (

                <button

                  key={vehicle.vehicleNumber}

                  type="button"

                  disabled={loading}

                  aria-pressed={isSelected}

                  onClick={() => {

                    setSelectedVehicle(vehicle);

                    setError("");

                  }}

                  className={`group relative overflow-hidden rounded-[30px] border-2 bg-white text-left shadow-[0_10px_35px_rgba(23,38,91,0.07)] transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSelected

                      ? "border-[#3654FF] shadow-[0_12px_35px_rgba(54,84,255,0.15)]"

                      : "border-[#E5EAF5] hover:border-[#A8B8FF] hover:shadow-xl motion-safe:hover:-translate-y-1"
                  }`}

                >

                  {/* BRAND COLOUR STRIP */}

                  <div

                    aria-hidden="true"

                    className={`h-1.5 ${
                      isSelected

                        ? "bg-gradient-to-r from-[#3654FF] via-[#233BC8] to-[#3654FF]"

                        : "bg-gradient-to-r from-[#A8B8FF] via-[#DCE6FF] to-[#EAF0FF]"
                    }`}

                  />

                  <div className="relative p-6 sm:p-8">

                    {/* DECORATIVE CARD BACKGROUND */}

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#EAF0FF]/65"
                    />

                    {/* ==================================
                        VEHICLE ICON AND SELECTED STATUS
                    ================================== */}

                    <div className="relative flex items-start justify-between gap-4">

                      <div

                        className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-[25px] transition duration-300 ${
                          isSelected

                            ? "bg-gradient-to-br from-[#3654FF] to-[#233BC8] text-white shadow-[0_8px_24px_rgba(54,84,255,0.22)]"

                            : "bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]"
                        }`}

                      >

                        <Truck

                          size={38}

                          strokeWidth={1.7}

                        />

                      </div>

                      {isSelected ? (

                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#3654FF] text-white">

                          <CheckCircle2

                            size={24}

                            strokeWidth={2}

                          />

                        </div>

                      ) : (

                        <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#DCE6FF] bg-white transition group-hover:border-[#A8B8FF]">

                          <div className="h-3 w-3 rounded-full bg-[#EAF0FF]" />

                        </div>

                      )}

                    </div>

                    {/* ==================================
                        EXISTING VEHICLE DETAILS
                    ================================== */}

                    <div className="relative mt-6">

                      <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#3654FF]">

                        Seventeen Delivery Fleet

                      </p>

                      <h3 className="mt-3 text-xl font-bold text-[#17265B]">

                        {vehicle.vehicleName}

                      </h3>

                      {/* VEHICLE REGISTRATION NUMBER */}

                      <p className="mt-3 font-serif text-4xl leading-tight text-[#3654FF] sm:text-5xl">

                        {vehicle.vehicleNumber}

                      </p>

                      <p className="mt-3 text-sm leading-6 text-gray-500">

                        {vehicle.vehicleType}

                      </p>

                    </div>

                    {/* ==================================
                        UPDATED VEHICLE FEATURES

                        GPS support information preserved.
                    ================================== */}

                    <div className="mt-6 space-y-3 rounded-2xl border border-[#E5EAF5] bg-[#FAFBFF] p-4">

                      <div className="flex items-center gap-3">

                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                          <MapPin size={18} />

                        </div>

                        <span className="text-sm font-medium text-gray-600">

                          GPS tracking supported

                        </span>

                      </div>

                      <div className="flex items-center gap-3 border-t border-[#E5EAF5] pt-3">

                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                          <Snowflake size={18} />

                        </div>

                        <span className="text-sm font-medium text-gray-600">

                          Refrigerated delivery vehicle

                        </span>

                      </div>

                    </div>

                    {/* ==================================
                        EXISTING SELECTION STATUS

                        Display-only element.

                        The outer card remains the
                        actual selection button.
                    ================================== */}

                    <div

                      className={`mt-6 flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-center text-sm font-bold transition duration-300 ${
                        isSelected

                          ? "bg-gradient-to-r from-[#3654FF] to-[#233BC8] text-white shadow-[0_8px_24px_rgba(54,84,255,0.20)]"

                          : "border border-[#DCE6FF] bg-[#F5F7FF] text-[#3654FF] group-hover:border-[#A8B8FF] group-hover:bg-[#EAF0FF]"
                      }`}

                    >

                      {isSelected ? (

                        <>

                          <CheckCircle2 size={18} />

                          Selected Vehicle

                        </>

                      ) : (

                        <>

                          Select This Vehicle

                          <ArrowRight size={18} />

                        </>

                      )}

                    </div>

                  </div>

                </button>

              );
            })}

          </div>

          {/* ==================================
              EXISTING ERROR MESSAGE

              Error handling remains unchanged.
              Only visual presentation updated.
          ================================== */}

          {error && (

            <div

              role="alert"

              className="mt-8 flex items-start gap-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-700 shadow-sm"

            >

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white">

                <AlertCircle size={23} />

              </div>

              <div>

                <p className="font-bold">

                  Unable to complete vehicle selection

                </p>

                <p className="mt-2 text-sm leading-6">

                  {error}

                </p>

              </div>

            </div>

          )}

          {/* ==================================
              UPDATED SELECTED VEHICLE SUMMARY

              Uses the existing selectedVehicle
              state without changing its data.

              Displayed only after a vehicle
              has been selected.
          ================================== */}

          {selectedVehicle && (

            <section className="mt-8 overflow-hidden rounded-[28px] border border-[#DCE6FF] bg-white shadow-[0_10px_35px_rgba(23,38,91,0.08)]">

              {/* SELECTED VEHICLE HEADER */}

              <div className="relative isolate overflow-hidden bg-gradient-to-r from-[#17265B] via-[#233BC8] to-[#3654FF] p-5 text-white sm:p-6">

                {/* DECORATIVE BACKGROUND */}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >

                  <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#DCE6FF]/20 blur-3xl" />

                  <Truck
                    size={130}
                    strokeWidth={1}
                    className="absolute -bottom-12 right-[5%] hidden -rotate-12 text-white/10 sm:block"
                  />

                </div>

                <div className="relative flex items-center gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10">

                    <CheckCircle2

                      size={29}

                      strokeWidth={1.7}

                    />

                  </div>

                  <div>

                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DCE6FF]">

                      Your Vehicle Selection

                    </p>

                    <h3 className="mt-2 font-serif text-2xl text-white sm:text-3xl">

                      Selected Vehicle

                    </h3>

                  </div>

                </div>

              </div>

              {/* SELECTED VEHICLE INFORMATION */}

              <div className="p-5 sm:p-6">

                <div className="flex flex-wrap items-center justify-between gap-5">

                  <div className="flex items-center gap-4">

                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EAF0FF] to-[#DCE6FF] text-[#3654FF]">

                      <Truck

                        size={30}

                        strokeWidth={1.7}

                      />

                    </div>

                    <div>

                      <p className="text-sm font-bold text-[#17265B]">

                        {selectedVehicle.vehicleName}

                      </p>

                      <p className="mt-2 text-sm text-gray-500">

                        {selectedVehicle.vehicleType}

                      </p>

                    </div>

                  </div>

                  <div className="rounded-2xl border border-[#DCE6FF] bg-[#F5F7FF] px-5 py-4">

                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">

                      Vehicle Number

                    </p>

                    <p className="mt-2 font-serif text-3xl text-[#3654FF]">

                      {selectedVehicle.vehicleNumber}

                    </p>

                  </div>

                </div>

                {/* EXISTING CONTINUATION INFORMATION */}

                <div className="mt-5 flex items-start gap-3 border-t border-[#E5EAF5] pt-5">

                  <Navigation
                    size={19}
                    className="mt-0.5 shrink-0 text-[#3654FF]"
                  />

                  <p className="text-sm leading-7 text-gray-600">

                    Continue to view the wholesale orders
                    assigned to this vehicle.

                  </p>

                </div>

              </div>

            </section>

          )}

          {/* ==================================
              UPDATED CONTINUE BUTTON

              Existing backend vehicle selection
              handler remains unchanged.

              Disabled when:

              1. No vehicle is selected.
              2. A selection request is processing.
          ================================== */}

          <button

            type="button"

            onClick={handleVehicleSelection}

            disabled={
              !selectedVehicle ||
              loading
            }

            className={`${primaryButtonClass} mt-8 w-full py-4 sm:text-base`}

          >

            {loading ? (

              <>

                <Loader2

                  size={22}

                  className="motion-safe:animate-spin"

                />

                Connecting to Vehicle...

              </>

            ) : (

              <>

                <Truck size={21} />

                Continue to Delivery Dashboard

                <ArrowRight

                  size={21}

                  className="transition-transform motion-safe:group-hover:translate-x-1"

                />

              </>

            )}

          </button>

          {/* ==================================
              UPDATED VEHICLE SHARING INFORMATION

              Existing sharing policy unchanged.

              Multiple authorized delivery persons
              may use the same vehicle.

              No new vehicle availability
              restrictions are introduced.
          ================================== */}

          <div className="mt-7 rounded-[26px] border border-[#DCE6FF] bg-white/80 p-5 shadow-sm sm:p-6">

            <div className="flex items-start gap-4">

              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                <Users size={25} />

              </div>

              <div>

                <h4 className="font-bold text-[#17265B]">

                  Shared Delivery Vehicles

                </h4>

                <p className="mt-2 text-sm leading-7 text-gray-600">

                  Both delivery vehicles remain available
                  for selection. Multiple authorized
                  delivery persons may use the same
                  vehicle.

                </p>

              </div>

            </div>

            <div className="mt-5 flex items-start gap-3 border-t border-[#E5EAF5] pt-5">

              <ShieldCheck
                size={20}
                className="mt-0.5 shrink-0 text-[#3654FF]"
              />

              <p className="text-xs leading-6 text-gray-500">

                Your vehicle selection is verified
                through the existing authenticated
                delivery management service.

              </p>

            </div>

          </div>

        </div>

      </main>

      {/* ==================================
          UPDATED COMPANY BRAND FOOTER
      ================================== */}

      <BrandFooter />

    </div>

  );
}
