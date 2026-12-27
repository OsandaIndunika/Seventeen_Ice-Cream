import {
  CheckCircle2,
  ArrowRight,
  UserRound,
  Store,
  XCircle,
  MapPin,
  RotateCcw,
  Wallet,
  Truck,
  ArrowLeft,
  MessageCircle,
  Banknote,
  Landmark,
  ReceiptText,
} from "lucide-react";

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// SUPPORTED PAYMENT METHOD ICONS
//
// Only four payment methods are supported.
//
// No Cash on Delivery.
// =====================================================

const PAYMENT_ICONS = Object.freeze({
  CASH: Banknote,

  BANK_TRANSFER: Landmark,

  CHEQUE: ReceiptText,

  CREDIT: Wallet,
});

// =====================================================
// GET ICON FOR CONVERSATIONAL CHOICE
//
// Existing conversational icons preserved.
//
// Individual payment icons are now provided.
// =====================================================

function getChoiceIcon(value) {
  const paymentCode =
    normalizePaymentMethod(value);

  // ================================================
  // SUPPORTED PAYMENT METHODS
  // ================================================

  if (
    isSupportedPaymentMethod(
      paymentCode
    )
  ) {
    return (
      PAYMENT_ICONS[paymentCode] ||
      Wallet
    );
  }

  // ================================================
  // EXISTING CONVERSATIONAL CHOICES
  // ================================================

  const choice = String(value ?? "")
    .trim()
    .toLowerCase();

  switch (choice) {

    case "login":

    case "existing":

      return UserRound;

    case "register":

    case "new":

      return Store;

    case "yes":

    case "confirm":

      return CheckCircle2;

    case "no":

    case "cancel":

      return XCircle;

    case "restart":

      return RotateCcw;

    case "back":

      return ArrowLeft;

    case "location":

    case "use saved":

      return MapPin;

    case "delivery":

      return Truck;

    case "payment":

      return Wallet;

    default:

      return ArrowRight;
  }
}

// =====================================================
// NORMALIZE QUICK REPLIES
//
// Choices are supplied by the active checkout hook.
//
// Never create arbitrary payment choices.
//
// Existing non-payment quick replies remain supported.
// =====================================================

function normalizeReplies(
  replies,
  paymentOnly = false
) {
  if (!Array.isArray(replies)) {
    return [];
  }

  const seen = new Set();

  const normalized = [];

  for (const reply of replies) {

    if (!reply) {
      continue;
    }

    // ===============================================
    // EXISTING CHOICE VALUE
    //
    // Preserve original values when forwarding choices
    // to the current checkout controller.
    // ===============================================

    const value =
      typeof reply === "string"

        ? reply.trim()

        : typeof reply.value === "string"

          ? reply.value

          : "";

    if (!value.trim()) {
      continue;
    }

    // ===============================================
    // EXISTING CHOICE LABEL
    // ===============================================

    const originalLabel =
      typeof reply === "string"

        ? reply.trim()

        : String(
            reply.label ??
            reply.value ??
            ""
          ).trim();

    if (!originalLabel) {
      continue;
    }

    // ===============================================
    // NORMALIZE PAYMENT CODE
    // ===============================================

    const paymentCode =
      normalizePaymentMethod(value);

    const supportedPayment =
      isSupportedPaymentMethod(
        paymentCode
      );

    // ===============================================
    // REMOVE CASH ON DELIVERY
    //
    // Ignore old checkout choices containing this
    // discontinued payment method.
    // ===============================================

    if (
      paymentCode === "CASH_ON_DELIVERY" ||
      paymentCode === "COD"
    ) {
      continue;
    }

    // ===============================================
    // PAYMENT-ONLY MODE
    //
    // When rendering payment choices, accept only:
    //
    // CASH
    // BANK_TRANSFER
    // CHEQUE
    // CREDIT
    // ===============================================

    if (
      paymentOnly &&
      !supportedPayment
    ) {
      continue;
    }

    // ===============================================
    // FILTER UNAVAILABLE PAYMENT METHODS
    // ===============================================

    if (
      supportedPayment &&
      (
        reply.available === false ||
        reply.eligible === false
      )
    ) {
      continue;
    }

    // ===============================================
    // PREVENT DUPLICATE CHOICES
    //
    // Example:
    //
    // CASH
    // cash
    // Cash
    //
    // Are treated as one payment choice.
    // ===============================================

    const key =
      supportedPayment

        ? `payment:${paymentCode}`

        : `choice:${value}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);

    // ===============================================
    // NORMALIZED CONVERSATIONAL CHOICE
    // ===============================================

    normalized.push({
      value,

      label:

        supportedPayment

          ? getPaymentMethodLabel(
              paymentCode
            )

          : originalLabel,

      primary:
        reply.primary === true,

      disabled:
        reply.disabled === true,

      isPayment:
        supportedPayment,

      paymentCode:
        supportedPayment

          ? paymentCode

          : null,
    });
  }

  return normalized;
}

// =====================================================
// MAIN CHATBOT QUICK REPLIES COMPONENT
//
// Existing props preserved:
//
// replies
// onSelect
// disabled
// busy
// layout
// title
//
// Optional new prop:
//
// paymentOnly
//
// Defaults to false so existing registrations and
// general conversational replies are unaffected.
// =====================================================

export default function ChatbotQuickReplies({
  replies = [],

  onSelect,

  disabled = false,

  busy = false,

  layout = "stack",

  title = "",

  paymentOnly = false,
}) {

  const options =
    normalizeReplies(
      replies,
      paymentOnly
    );

  if (options.length === 0) {
    return null;
  }

  const compact =
    layout === "chips";

  const locked =
    disabled || busy;

  // ===================================================
  // HANDLE CONVERSATIONAL QUICK REPLY
  // ===================================================

  function handleSelect(option) {

    if (
      !option ||
      locked ||
      option.disabled ||
      typeof onSelect !== "function"
    ) {
      return;
    }

    // Additional validation for payment options.

    if (
      paymentOnly &&
      !isSupportedPaymentMethod(
        option.paymentCode
      )
    ) {
      return;
    }

    // Send the original controller value.

    onSelect(
      option.value
    );
  }

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <div
      className="space-y-2"
      aria-label={
        title ||
        "Available conversation replies"
      }
    >

      {/* OPTIONAL CHOICE HEADING */}

      {title && (

        <p className="text-xs font-semibold text-[#17265B]">

          {title}

        </p>

      )}

      {/* CONVERSATION CHOICES */}

      <div
        className={
          compact

            ? "flex flex-wrap gap-2"

            : "grid gap-2"
        }
      >

        {options.map((option) => {

          const Icon =
            option.isPayment

              ? getChoiceIcon(
                  option.paymentCode
                )

              : compact

                ? MessageCircle

                : getChoiceIcon(
                    option.value
                  );

          const primary =
            option.primary ||
            option.value === "confirm";

          const danger =
            option.value === "cancel";

          return (
            <button
              key={option.value}

              type="button"

              onClick={() =>
                handleSelect(option)
              }

              disabled={
                locked ||
                option.disabled ||
                typeof onSelect !== "function"
              }

              className={`inline-flex items-center justify-center gap-2 border font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                compact

                  ? "rounded-full px-3 py-2 text-xs"

                  : "w-full rounded-xl px-4 py-3 text-sm"
              } ${
                primary

                  ? "border-[#3654FF] bg-[#3654FF] text-white hover:bg-[#233BC8]"

                  : danger

                    ? "border-red-200 bg-white text-red-600 hover:bg-red-50"

                    : "border-[#DCE6FF] bg-white text-[#3654FF] hover:bg-[#EDF1FF]"
              }`}
            >

              {/* CHOICE ICON */}

              <Icon
                size={
                  compact ? 14 : 17
                }

                className="shrink-0"
              />

              {/* CHOICE LABEL */}

              <span className="text-center">

                {option.label}

              </span>

            </button>
          );
        })}

      </div>

    </div>
  );
}