import {
    MapPin,
    LocateFixed,
    Map,
    CheckCircle2,
    Loader2,
    AlertCircle,
    Navigation,
  } from "lucide-react";
  
  import {
    validateLocation,
  } from "../../utils/chatbotValidation";
  
  // =====================================================
  // CHATBOT LOCATION MESSAGE
  //
  // The checkout hook handles:
  //
  // navigator.geolocation
  // GPS validation
  // Registration draft updates
  // Delivery draft updates
  //
  // This component only renders location controls.
  // =====================================================
  
  export default function ChatbotLocationMessage({
    mode = "registration",
  
    location = null,
  
    locationConfirmed = false,
  
    onUseCurrentLocation,
  
    onConfirmSavedLocation,
  
    onSelectMap,
  
    error = "",
  
    disabled = false,
  
    busy = false,
  }) {
  
    const isDelivery =
      mode === "delivery";
  
    const validation =
      validateLocation(
        location
      );
  
    const hasLocation =
      validation.valid;
  
    const locked =
      disabled || busy;
  
    // ===================================================
    // CURRENT TITLE
    // ===================================================
  
    const title = isDelivery
  
      ? "Confirm Delivery Location"
  
      : "Set Your Shop Location";
  
    // ===================================================
    // LOCATION CARD
    // ===================================================
  
    return (
      <div className="overflow-hidden rounded-2xl border border-[#DCE6FF] bg-white shadow-sm">
  
        {/* LOCATION HEADER */}
  
        <div className="flex items-start gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] px-4 py-4">
  
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">
  
            <MapPin size={23} />
  
          </div>
  
          <div className="min-w-0">
  
            <h3 className="text-sm font-bold text-[#17265B]">
  
              {title}
  
            </h3>
  
            <p className="mt-1 text-xs leading-5 text-gray-500">
  
              {isDelivery
  
                ? "Confirm where your ice cream order should be delivered."
  
                : "Select the physical location of your shop or business."}
  
            </p>
  
          </div>
  
        </div>
  
        {/* LOCATION CONTENT */}
  
        <div className="space-y-3 p-4">
  
          {/* SAVED OR CONFIRMED LOCATION */}
  
          {hasLocation && (
  
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
  
              <CheckCircle2
                size={18}
                className="shrink-0 text-emerald-600"
              />
  
              <div>
  
                <p className="text-xs font-bold text-emerald-700">
  
                  {locationConfirmed
  
                    ? "Location Confirmed"
  
                    : "Saved Location Available"}
  
                </p>
  
                <p className="mt-1 text-[11px] leading-5 text-emerald-700">
  
                  {locationConfirmed
  
                    ? "Your selected GPS location has been recorded."
  
                    : "You can use your saved location or select a new one."}
  
                </p>
  
              </div>
  
            </div>
  
          )}
  
          {/* CONFIRM PREVIOUSLY SAVED LOCATION */}
  
          {hasLocation &&
  
            !locationConfirmed &&
  
            typeof onConfirmSavedLocation === "function" && (
  
              <button
                type="button"
  
                onClick={
                  onConfirmSavedLocation
                }
  
                disabled={
                  locked
                }
  
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
  
                <CheckCircle2 size={18} />
  
                Use Saved Location
  
              </button>
  
            )}
  
          {/* CURRENT DEVICE GPS LOCATION */}
  
          {typeof onUseCurrentLocation === "function" && (
  
            <button
              type="button"
  
              onClick={
                onUseCurrentLocation
              }
  
              disabled={
                locked
              }
  
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#233BC8] disabled:cursor-not-allowed disabled:opacity-50"
            >
  
              {busy ? (
  
                <Loader2
                  size={19}
                  className="animate-spin"
                />
  
              ) : (
  
                <LocateFixed size={19} />
  
              )}
  
              {busy
  
                ? "Processing Location..."
  
                : "Use My Current Location"}
  
            </button>
  
          )}
  
          {/* OPTIONAL EXISTING MAP LOCATION SELECTOR */}
  
          {typeof onSelectMap === "function" && (
  
            <button
              type="button"
  
              onClick={
                onSelectMap
              }
  
              disabled={
                locked
              }
  
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE6FF] bg-white px-4 py-3 text-sm font-semibold text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-50"
            >
  
              <Map size={18} />
  
              Select Location on Map
  
            </button>
  
          )}
  
          {/* LOCATION VALIDATION ERROR */}
  
          {error && (
  
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800"
            >
  
              <AlertCircle
                size={17}
                className="shrink-0"
              />
  
              {error}
  
            </div>
  
          )}
  
          {/* LOCATION GUIDANCE */}
  
          <div className="flex items-start gap-2 rounded-xl bg-[#F5F8FF] p-3">
  
            <Navigation
              size={16}
              className="shrink-0 text-[#3654FF]"
            />
  
            <p className="text-[11px] leading-5 text-gray-500">
  
              Only use your current GPS location if
              you are at the shop or intended delivery
              address. Your browser may request
              permission to access your location.
  
            </p>
  
          </div>
  
        </div>
  
      </div>
    );
  }