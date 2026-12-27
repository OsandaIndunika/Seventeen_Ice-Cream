import {
  ClipboardCheck,
  ShieldCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
  Banknote,
  Landmark,
  ReceiptText,
  Wallet,
} from "lucide-react";

import ChatbotOrderSummary from "./ChatbotOrderSummary";

import ChatbotQuickReplies from "./ChatbotQuickReplies";

import {
  moneyToCents,
} from "../../utils/chatbotValidation";

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// SUPPORTED PAYMENT METHOD CONFIGURATION
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// This configuration is used for presentation only.
//
// Payment eligibility and verification remain under
// the control of the existing factory backend.
// =====================================================

const PAYMENT_CONFIG = Object.freeze({

  CASH: {
    icon: Banknote,

    description:
      "Your order will use the cash payment arrangement confirmed by the company. Payment completion will be recorded separately.",
  },

  BANK_TRANSFER: {
    icon: Landmark,

    description:
      "Follow the company's bank transfer instructions. A payment reference or bank slip may be required. Payment remains subject to administrator verification.",
  },

  CHEQUE: {
    icon: ReceiptText,

    description:
      "Your order will use the company's accepted cheque payment arrangement. Cheque details may be required, and payment remains subject to the applicable verification and clearance process.",
  },

  CREDIT: {
    icon: Wallet,

    description:
      "Your order will use the approved credit arrangement for your wholesale account. Credit eligibility and payment terms are verified by the backend.",
  },

});

// =====================================================
// GET PAYMENT METHOD INFORMATION
//
// Supports both backend codes and display labels.
//
// Examples:
//
// BANK_TRANSFER
// Bank Transfer
//
// Both identify the same payment method.
// =====================================================

function getPaymentInformation(value) {

  const code =
    normalizePaymentMethod(value);

  if (
    !isSupportedPaymentMethod(code) ||
    !Object.prototype.hasOwnProperty.call(
      PAYMENT_CONFIG,
      code
    )
  ) {
    return null;
  }

  return {
    code,

    label:
      getPaymentMethodLabel(code),

    ...PAYMENT_CONFIG[code],
  };
}

// =====================================================
// ORDER REVIEW VALIDATION
//
// Display-level validation only.
//
// The backend remains responsible for:
//
// - Authoritative product prices.
// - Current stock availability.
// - Customer authentication.
// - Wholesale minimum quantities.
// - Payment eligibility.
// - Final delivery charges.
// - Order quotation validity.
// - Order creation.
//
// No new prices are calculated for order submission.
// =====================================================

function validReview(summary) {

  if (
    !summary ||
    !Array.isArray(summary.items) ||
    summary.items.length === 0
  ) {
    return false;
  }

  // ===================================================
  // VALIDATE CURRENCY AND MONETARY VALUES
  // ===================================================

  const totalAmountCents =
    moneyToCents(
      summary.totalAmount,
      false
    );

  const productSubtotalCents =
    moneyToCents(
      summary.productSubtotal,
      false
    );

  if (
    summary.currency !== "LKR" ||
    totalAmountCents === null ||
    productSubtotalCents === null
  ) {
    return false;
  }

  // ===================================================
  // VALIDATE DELIVERY CHARGE IF PROVIDED
  //
  // Zero is permitted for free delivery.
  //
  // Existing backend quotation remains authoritative.
  // ===================================================

  if (
    summary.deliveryCharge !== null &&
    summary.deliveryCharge !== undefined &&
    moneyToCents(
      summary.deliveryCharge
    ) === null
  ) {
    return false;
  }

  // ===================================================
  // UPDATED PAYMENT METHOD VALIDATION
  //
  // Only Cash, Bank Transfer, Cheque and Credit
  // can be used for a new order.
  //
  // Cash on Delivery is not supported.
  // ===================================================

  const paymentInformation =
    getPaymentInformation(
      summary.paymentMethod
    );

  if (!paymentInformation) {
    return false;
  }

  // ===================================================
  // EXISTING DELIVERY INFORMATION VALIDATION
  // ===================================================

  if (
    !summary.delivery?.address ||
    !summary.delivery?.phone ||
    !summary.delivery?.location
  ) {
    return false;
  }

  // ===================================================
  // VALIDATE PRODUCT QUANTITIES AND SUBTOTALS
  // ===================================================

  let quantity = 0;

  let subtotalCents = 0;

  for (const item of summary.items) {

    if (
      !item ||
      typeof item !== "object"
    ) {
      return false;
    }

    const amount = Number(
      item.quantity
    );

    const unitPriceCents =
      moneyToCents(
        item.unitPrice,
        false
      );

    const lineTotal =
      moneyToCents(
        item.subtotal,
        false
      );

    if (
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      unitPriceCents === null ||
      lineTotal === null
    ) {
      return false;
    }

    // Calculate in integer cents to prevent
    // floating-point calculation errors.

    const calculated =
      unitPriceCents * amount;

    if (
      !Number.isSafeInteger(calculated) ||
      calculated !== lineTotal
    ) {
      return false;
    }

    subtotalCents += calculated;

    quantity += amount;

    if (
      !Number.isSafeInteger(subtotalCents) ||
      !Number.isSafeInteger(quantity)
    ) {
      return false;
    }
  }

  // ===================================================
  // VERIFY PRODUCT SUBTOTAL AND TOTAL QUANTITY
  //
  // The backend is responsible for confirming the
  // final amount, including any applicable charges
  // or adjustments.
  // ===================================================

  return (
    subtotalCents === productSubtotalCents &&

    quantity === Number(
      summary.totalQuantity
    )
  );
}

// =====================================================
// SELECTED PAYMENT METHOD MESSAGE
//
// Displays the selected payment method and its
// applicable payment information.
//
// Does not mark the order as paid.
// =====================================================

function SelectedPaymentMessage({
  payment,
}) {

  if (!payment) {
    return null;
  }

  const Icon =
    payment.icon;

  return (
    <div className="overflow-hidden rounded-xl border border-[#DCE6FF] bg-white">

      {/* PAYMENT METHOD HEADER */}

      <div className="flex items-center gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] p-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Icon
            size={22}
          />

        </div>

        <div>

          <p className="text-[11px] text-gray-500">

            Selected Payment Method

          </p>

          <p className="mt-1 text-sm font-bold text-[#17265B]">

            {payment.label}

          </p>

        </div>

      </div>

      {/* PAYMENT METHOD INFORMATION */}

      <div className="p-3">

        <p className="text-xs leading-6 text-gray-600">

          {payment.description}

        </p>

      </div>

    </div>
  );
}

// =====================================================
// CHATBOT FINAL ORDER REVIEW
//
// Existing component interface preserved.
//
// This component:
//
// - Displays the backend-verified order quotation.
// - Displays selected payment information.
// - Validates the payment method.
// - Preserves retry behavior for uncertain submissions.
// - Does not submit orders directly.
// - Does not call Ollama.
// - Does not modify backend payment status.
// =====================================================

export default function ChatbotOrderReview({
  summary = null,

  choices = [],

  onChoice,

  showActions = true,

  busy = false,

  disabled = false,

  error = "",

  submissionUncertain = false,
}) {

  // ===================================================
  // SELECTED PAYMENT METHOD
  // ===================================================

  const payment =
    getPaymentInformation(
      summary?.paymentMethod
    );

  const paymentSupported =
    payment !== null;

  // ===================================================
  // VALIDATE FINAL ORDER SUMMARY
  // ===================================================

  const reviewValid =
    validReview(summary);

  // ===================================================
  // NORMALIZED DISPLAY SUMMARY
  //
  // Preserve all backend quotation fields.
  //
  // Only normalize the payment display label.
  // ===================================================

  const displaySummary =
    summary

      ? {
          ...summary,

          paymentMethod:
            payment?.label ||
            "Unavailable",
        }

      : null;

  // ===================================================
  // FILTER CURRENT ORDER ACTIONS
  //
  // If a previous submission is uncertain, retry
  // only the original order request.
  //
  // The existing checkout hook and backend must reuse
  // the same idempotency key for that retry.
  //
  // Unsupported payment methods cannot be used to
  // confirm a new order.
  // ===================================================

  const allowedChoices = (
    Array.isArray(choices)

      ? choices

      : []
  )
    .filter(
      (choice) =>

        choice &&

        typeof choice.value === "string" &&

        Boolean(choice.label) &&

        (
          !submissionUncertain ||

          choice.value === "confirm"
        )
    )
    .map((choice) => ({

      ...choice,

      label:

        submissionUncertain &&
        choice.value === "confirm"

          ? "Retry Same Order"

          : choice.label,

      disabled:

        choice.disabled === true ||

        (
          choice.value === "confirm" &&

          (
            !paymentSupported ||

            (
              !reviewValid &&
              !submissionUncertain
            )
          )
        ),
    }));

  // ===================================================
  // CAN RETRY ORIGINAL ORDER REQUEST
  // ===================================================

  const canRetrySameOrder =
    submissionUncertain &&
    allowedChoices.some(
      (choice) =>
        choice.value === "confirm" &&
        choice.disabled !== true
    );

  // ===================================================
  // HANDLE FINAL ORDER ACTION
  //
  // Prevent unsupported payment methods from reaching
  // the confirmation callback through this component.
  //
  // The checkout hook and backend must independently
  // enforce the same restrictions.
  // ===================================================

  function handleChoice(value) {

    if (
      disabled ||
      busy ||
      typeof onChoice !== "function"
    ) {
      return;
    }

    const selectedChoice =
      allowedChoices.find(
        (choice) =>
          choice.value === value
      );

    if (
      !selectedChoice ||
      selectedChoice.disabled === true
    ) {
      return;
    }

    if (
      submissionUncertain &&
      value !== "confirm"
    ) {
      return;
    }

    if (value === "confirm") {

      if (!paymentSupported) {
        return;
      }

      if (
        !reviewValid &&
        !submissionUncertain
      ) {
        return;
      }
    }

    onChoice(value);
  }

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <div className="space-y-3">

      {/* =============================================
          ORDER REVIEW HEADER
          ============================================= */}

      <div className="flex items-start gap-3 rounded-2xl border border-[#DCE6FF] bg-[#F5F8FF] p-4">

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <ClipboardCheck
            size={24}
          />

        </div>

        <div>

          <h3 className="text-sm font-bold text-[#17265B]">

            Review & Confirm Your Order

          </h3>

          <p className="mt-1 text-xs leading-5 text-gray-500">

            Please review your products, delivery
            information, selected payment method
            and verified final amount before
            placing your wholesale order.

          </p>

        </div>

      </div>

      {/* =============================================
          EXISTING REUSABLE ORDER SUMMARY
          ============================================= */}

      {displaySummary ? (

        <ChatbotOrderSummary
          orderSummary={
            displaySummary
          }

          title="Final Wholesale Order"
        />

      ) : (

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">

          <AlertCircle
            size={17}
            className="shrink-0 text-amber-600"
          />

          <p className="text-xs leading-5 text-amber-800">

            The final order quotation is not available.

          </p>

        </div>

      )}

      {/* =============================================
          UPDATED SELECTED PAYMENT METHOD

          Cash
          Bank Transfer
          Cheque
          Credit
          ============================================= */}

      {payment && (

        <SelectedPaymentMessage
          payment={
            payment
          }
        />

      )}

      {/* =============================================
          UNSUPPORTED PAYMENT METHOD NOTIFICATION
          ============================================= */}

      {summary &&
        !paymentSupported &&
        !submissionUncertain && (

          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3"
          >

            <AlertCircle
              size={18}
              className="shrink-0 text-red-600"
            />

            <div>

              <p className="text-xs font-bold text-red-700">

                Invalid Payment Method

              </p>

              <p className="mt-1 text-xs leading-5 text-red-700">

                Please select an available payment method
                before confirming your order.

              </p>

              <p className="mt-2 text-xs leading-5 text-red-700">

                Supported methods are Cash, Bank Transfer,
                Cheque and Credit.

              </p>

            </div>

          </div>

        )}

      {/* =============================================
          INVALID REVIEW NOTIFICATION
          ============================================= */}

      {summary &&

        paymentSupported &&

        !reviewValid &&

        !submissionUncertain && (

          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3"
          >

            <AlertCircle
              size={17}
              className="shrink-0 text-red-600"
            />

            <p className="text-xs leading-5 text-red-700">

              Some order information is missing or
              invalid. Please review your selection
              before confirming the order.

            </p>

          </div>

        )}

      {/* =============================================
          UNKNOWN SUBMISSION STATUS
          ============================================= */}

      {submissionUncertain && (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
        >

          <RefreshCw
            size={19}
            className="shrink-0 text-amber-700"
          />

          <div>

            <p className="text-xs font-bold text-amber-800">

              Order Submission Not Confirmed

            </p>

            {canRetrySameOrder ? (

              <p className="mt-1 text-xs leading-5 text-amber-800">

                The previous request may already have
                created your order. Retry the same
                confirmation instead of starting a
                new order.

              </p>

            ) : (

              <p className="mt-1 text-xs leading-5 text-amber-800">

                The previous request may already have
                created your order, but it cannot
                currently be retried.

                Please check My Orders or contact the
                company before placing another order.

              </p>

            )}

          </div>

        </div>

      )}

      {/* =============================================
          CHECKOUT ERROR MESSAGE
          ============================================= */}

      {error && (

        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
        >

          <AlertCircle
            size={17}
            className="shrink-0"
          />

          {error}

        </div>

      )}

      {/* =============================================
          FINAL ORDER CONFIRMATION
          ============================================= */}

      {showActions && (

        <ChatbotQuickReplies
          replies={
            allowedChoices
          }

          onSelect={
            handleChoice
          }

          disabled={
            disabled
          }

          busy={
            busy
          }
        />

      )}

      {/* ORDER PROCESSING INDICATOR */}

      {busy && (

        <div
          role="status"
          className="flex items-center justify-center gap-2 rounded-xl bg-[#EAF0FF] p-3 text-xs font-semibold text-[#3654FF]"
        >

          <Loader2
            size={17}
            className="animate-spin"
          />

          Processing order request...

        </div>

      )}

      {/* =============================================
          FINAL VERIFICATION INFORMATION
          ============================================= */}

      <div className="flex items-start gap-2 rounded-xl border border-[#E5EAF5] bg-white p-3">

        <ShieldCheck
          size={18}
          className="shrink-0 text-[#3654FF]"
        />

        <div>

          <p className="text-[11px] leading-5 text-gray-500">

            Your final order will be created using the
            authenticated wholesale account and the
            backend-verified quotation.

          </p>

          <p className="mt-2 text-[11px] leading-5 text-gray-500">

            Confirming your order does not automatically
            mark the selected payment as completed.

          </p>

        </div>

      </div>

    </div>
  );
}