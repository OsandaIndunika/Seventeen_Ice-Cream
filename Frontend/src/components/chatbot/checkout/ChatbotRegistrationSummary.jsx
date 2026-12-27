import {
    Store,
    UserRound,
    Mail,
    Phone,
    MapPin,
    ShieldCheck,
    CheckCircle2,
    AlertCircle,
    Loader2,
  } from "lucide-react";
  
  import ChatbotQuickReplies from "./ChatbotQuickReplies";
  
  import {
    validateLocation,
  } from "../../utils/chatbotValidation";
  
  // =====================================================
  // REGISTRATION FIELD
  //
  // Read-only. No editable registration form fields.
  // =====================================================
  
  function RegistrationField({
    icon: Icon,
  
    label,
  
    value,
  }) {
  
    return (
      <div className="flex items-start gap-3 border-b border-[#E5EAF5] py-3 last:border-b-0">
  
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F8FF] text-[#3654FF]">
  
          <Icon size={16} />
  
        </div>
  
        <div className="min-w-0 flex-1">
  
          <p className="text-[11px] text-gray-500">
  
            {label}
  
          </p>
  
          <p className="mt-1 break-words text-sm font-semibold leading-5 text-[#17265B]">
  
            {value || "Not provided"}
  
          </p>
  
        </div>
  
      </div>
    );
  }
  
  // =====================================================
  // REGISTRATION SUMMARY
  //
  // Supports the safe registration summary from:
  //
  // useChatbotRegistration.js
  //
  // Supports the location Boolean stored by:
  //
  // ChatbotWidget.jsx
  //
  // Passwords are never rendered.
  // =====================================================
  
  export default function ChatbotRegistrationSummary({
    summary,
  
    choices = [],
  
    onChoice,
  
    showActions = true,
  
    busy = false,
  
    disabled = false,
  
    error = "",
  }) {
  
    if (
      !summary ||
      typeof summary !== "object"
    ) {
      return null;
    }
  
    // ===================================================
    // SAFE LOCATION STATUS
    // ===================================================
  
    const hasLocation =
      summary.location === true ||
  
      validateLocation(
        summary.location
      ).valid;
  
    const passwordConfirmed =
      summary.passwordConfirmed === true;
  
    const requiredDetailsPresent =
      [
        summary.fullName,
  
        summary.shopName,
  
        summary.email,
  
        summary.phone,
  
        summary.address,
      ].every(
        (value) =>
          typeof value === "string" &&
          value.trim().length > 0
      ) &&
      hasLocation &&
      passwordConfirmed;
  
    // Client-side completeness check only.
    // The registration hook and backend must still
    // independently validate every submitted field.
  
    const safeChoices = (
      Array.isArray(choices)
        ? choices
        : []
    ).map(
      (choice) => ({
        ...choice,
  
        disabled:
          choice.disabled === true ||
  
          (
            choice.value === "confirm" &&
            !requiredDetailsPresent
          ),
      })
    );
  
    return (
      <div className="overflow-hidden rounded-2xl border border-[#DCE6FF] bg-white shadow-sm">
  
        {/* =============================================
            REGISTRATION SUMMARY HEADER
            ============================================= */}
  
        <div className="flex items-start gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] p-4">
  
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">
  
            <Store size={26} />
  
          </div>
  
          <div>
  
            <h3 className="text-sm font-bold text-[#17265B]">
  
              Review Your Registration
  
            </h3>
  
            <p className="mt-1 text-xs leading-5 text-gray-500">
  
              Review the details collected during
              our conversation.
  
            </p>
  
          </div>
  
        </div>
  
        {/* =============================================
            COLLECTED BUSINESS INFORMATION
            ============================================= */}
  
        <div className="px-4 pb-4">
  
          <RegistrationField
            icon={UserRound}
            label="Owner's Full Name"
            value={
              summary.fullName
            }
          />
  
          <RegistrationField
            icon={Store}
            label="Shop / Business Name"
            value={
              summary.shopName
            }
          />
  
          <RegistrationField
            icon={Mail}
            label="Email Address"
            value={
              summary.email
            }
          />
  
          <RegistrationField
            icon={Phone}
            label="Contact Number"
            value={
              summary.phone
            }
          />
  
          <RegistrationField
            icon={MapPin}
            label="Shop Address"
            value={
              summary.address
            }
          />
  
          {/* GPS STATUS */}
  
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl p-3 ${
              hasLocation
  
                ? "bg-emerald-50 text-emerald-700"
  
                : "bg-amber-50 text-amber-800"
            }`}
          >
  
            {hasLocation ? (
  
              <CheckCircle2
                size={18}
                className="shrink-0"
              />
  
            ) : (
  
              <AlertCircle
                size={18}
                className="shrink-0"
              />
  
            )}
  
            <div>
  
              <p className="text-xs font-bold">
  
                {hasLocation
  
                  ? "GPS Location Selected"
  
                  : "GPS Location Required"}
  
              </p>
  
              <p className="mt-1 text-[11px] leading-5">
  
                {hasLocation
  
                  ? "Your business location has been recorded."
  
                  : "Please select your shop location before registering."}
  
              </p>
  
            </div>
  
          </div>
  
          {/* PASSWORD CONFIRMATION STATUS */}
  
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 ${
              passwordConfirmed
  
                ? "bg-emerald-50 text-emerald-700"
  
                : "bg-amber-50 text-amber-800"
            }`}
          >
  
            <ShieldCheck
              size={18}
              className="shrink-0"
            />
  
            <div>
  
              <p className="text-xs font-bold">
  
                {passwordConfirmed
  
                  ? "Password Confirmed"
  
                  : "Password Confirmation Required"}
  
              </p>
  
              <p className="mt-1 text-[11px] leading-5">
  
                Your actual password is not displayed
                in the conversation.
  
              </p>
  
            </div>
  
          </div>
  
          {/* REGISTRATION ERROR */}
  
          {error && (
  
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
            >
  
              <AlertCircle
                size={17}
                className="shrink-0"
              />
  
              {error}
  
            </div>
  
          )}
  
          {/* REGISTRATION CONFIRMATION CHOICES */}
  
          {showActions && (
  
            <div className="mt-5">
  
              <ChatbotQuickReplies
                replies={
                  safeChoices
                }
  
                onSelect={
                  onChoice
                }
  
                disabled={
                  disabled
                }
  
                busy={
                  busy
                }
              />
  
            </div>
  
          )}
  
          {/* REGISTRATION SUBMISSION STATUS */}
  
          {busy && (
  
            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-[#3654FF]">
  
              <Loader2
                size={16}
                className="animate-spin"
              />
  
              Processing registration...
  
            </div>
  
          )}
  
          <p className="mt-4 text-center text-[10px] leading-5 text-gray-500">
  
            Your wholesale account will be created only
            after you confirm your registration.
  
          </p>
  
        </div>
  
      </div>
    );
  }