import {
  Bot,
  UserRound,
  Store,
  AlertCircle,
  ShieldCheck,
  Loader2,
} from "lucide-react";

import ChatbotOrderSummary from "./ChatbotOrderSummary";

import ChatbotActions from "./ChatbotActions";

// =====================================================
// EXISTING CORRECTED IMPORT PATH
// =====================================================

import ChatbotOrderConfirmation from "./checkout/ChatbotOrderConfirmation";

// =====================================================
// NEW: PAYMENT METHOD UTILITIES
// =====================================================

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// NEW: VERIFIED MONETARY VALIDATION
//
// Used only to validate display-level credit amounts.
//
// Actual payment validation remains controlled by
// the authenticated Spring Boot backend.
// =====================================================

import {
  moneyToCents,
} from "../../utils/chatbotValidation";

// =====================================================
// REGISTRATION SUMMARY FIELD
//
// Existing read-only registration information.
// =====================================================

function RegistrationField({
  label,

  value,
}) {
  return (
    <div className="border-b border-[#E5EAF5] py-2.5 last:border-b-0">

      <p className="text-[11px] text-gray-500">

        {label}

      </p>

      <p className="mt-1 break-words text-xs font-semibold leading-5 text-[#17265B]">

        {value || "Not provided"}

      </p>

    </div>
  );
}

// =====================================================
// REGISTRATION REVIEW
//
// Existing read-only registration summary.
//
// This is not a traditional registration form.
//
// Customer information is collected conversationally
// through the existing registration hook.
//
// Password values must never be displayed.
// =====================================================

function RegistrationReview({
  summary,
}) {
  if (
    !summary ||

    typeof summary !== "object" ||

    Array.isArray(summary)
  ) {
    return null;
  }

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#DFE6FA] bg-white">

      {/* =============================================
          REGISTRATION REVIEW HEADER
          ============================================= */}

      <div className="flex items-center gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] p-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Store size={22} />

        </div>

        <div>

          <h3 className="text-sm font-bold text-[#17265B]">

            Review Your Registration

          </h3>

          <p className="mt-0.5 text-[11px] text-gray-500">

            Confirm your wholesale account details.

          </p>

        </div>

      </div>

      {/* =============================================
          CUSTOMER REGISTRATION INFORMATION
          ============================================= */}

      <div className="px-4 py-2">

        {/* OWNER'S FULL NAME */}

        <RegistrationField
          label="Owner's Full Name"

          value={summary.fullName}
        />

        {/* SHOP / BUSINESS NAME */}

        <RegistrationField
          label="Shop / Business Name"

          value={summary.shopName}
        />

        {/* EMAIL ADDRESS */}

        <RegistrationField
          label="Email Address"

          value={summary.email}
        />

        {/* CONTACT NUMBER */}

        <RegistrationField
          label="Contact Number"

          value={summary.phone}
        />

        {/* SHOP ADDRESS */}

        <RegistrationField
          label="Shop Address"

          value={summary.address}
        />

        {/* GPS LOCATION STATUS */}

        <RegistrationField
          label="GPS Location"

          value={
            summary.location

              ? "Location selected"

              : "Not selected"
          }
        />

        {/* ===========================================
            PASSWORD STATUS ONLY

            Never display:

            - Password.
            - Confirm password.
            - Password hashes.
            - Authentication tokens.
            =========================================== */}

        <div
          className={`my-3 flex items-start gap-2 rounded-xl p-3 ${
            summary.passwordConfirmed === true

              ? "bg-emerald-50"

              : "bg-amber-50"
          }`}
        >

          <ShieldCheck
            size={17}

            className={`shrink-0 ${
              summary.passwordConfirmed === true

                ? "text-emerald-600"

                : "text-amber-600"
            }`}
          />

          <p
            className={`text-xs leading-5 ${
              summary.passwordConfirmed === true

                ? "text-emerald-700"

                : "text-amber-700"
            }`}
          >

            {
              summary.passwordConfirmed === true

                ? "Password entered and confirmed."

                : "Password confirmation is incomplete."
            }

          </p>

        </div>

      </div>

    </div>
  );
}

// =====================================================
// VALIDATE SUCCESSFUL ORDER MESSAGE
//
// An order confirmation must only be displayed when
// an actual backend order has been created.
//
// Never display order success solely because the
// customer selected Confirm & Place Order.
//
// This is display-level validation only.
//
// The checkout controller and backend remain
// responsible for actual order creation.
// =====================================================

function hasConfirmedOrder(message) {
  if (
    !message ||

    message.orderPlaced !== true ||

    message.error === true ||

    !message.order ||

    typeof message.order !== "object" ||

    Array.isArray(message.order)
  ) {
    return false;
  }

  const order =
    message.order;

  // ===================================================
  // REQUIRE ACTUAL BACKEND ORDER CONFIRMATION
  //
  // The updated checkout hook and widget supply
  // placed: true only after actual order creation.
  // ===================================================

  if (
    order.success === false ||

    order.placed !== true
  ) {
    return false;
  }

  const orderId =
    order.orderId;

  if (
    orderId === null ||

    orderId === undefined ||

    (
      typeof orderId !== "string" &&

      typeof orderId !== "number"
    ) ||

    String(orderId).trim() === ""
  ) {
    return false;
  }

  if (
    typeof orderId === "number" &&

    (
      !Number.isSafeInteger(orderId) ||

      orderId <= 0
    )
  ) {
    return false;
  }

  return true;
}

// =====================================================
// NEW: NORMALIZE CONFIRMED PAYMENT METHOD
//
// Supports:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Also supports the payment method labels returned
// by the existing checkout display code.
//
// Historical payment values remain available for
// presentation, even when they are unsupported by
// the current checkout workflow.
// =====================================================

function getConfirmedPaymentMethod(
  order,

  message
) {
  const paymentMethod =
    order.paymentMethod ||

    message.paymentMethod ||

    order.paymentMethodCode ||

    message.paymentMethodCode ||

    "";

  const paymentCode =
    normalizePaymentMethod(
      order.paymentMethodCode ||

      order.paymentMethod ||

      message.paymentMethodCode ||

      message.paymentMethod ||

      ""
    );

  return {
    paymentMethod,

    paymentMethodCode:

      isSupportedPaymentMethod(
        paymentCode
      )

        ? paymentCode

        : "",
  };
}

// =====================================================
// NEW: SAFE CONFIRMED CREDIT BREAKDOWN
//
// Expected confirmed order example:
//
// {
//   orderId: 25,
//   placed: true,
//   paymentMethod: "CREDIT",
//   totalAmount: 8370,
//   creditCashAmount: 3000,
//   requestedCredit: 5370
// }
//
// Full credit:
//
// {
//   totalAmount: 8370,
//   creditCashAmount: 0,
//   requestedCredit: 8370
// }
//
// The intended cash amount must not be interpreted
// as actual payment received.
//
// Both credit amounts must originate from the
// verified checkout result.
//
// Never calculate a missing requested credit amount
// from an unverified customer answer.
// =====================================================

function getConfirmedCreditBreakdown(
  order,

  message,

  paymentMethodCode,

  totalAmount
) {
  // ===================================================
  // CREDIT PAYMENT ONLY
  // ===================================================

  if (
    paymentMethodCode !== "CREDIT"
  ) {
    return null;
  }

  // ===================================================
  // PRESERVE VERIFIED CREDIT AMOUNTS
  //
  // Prefer the actual confirmed order fields.
  //
  // The top-level message fields are supported as a
  // compatibility fallback because the updated widget
  // also preserves verified credit information there.
  //
  // Use nullish coalescing because zero is a valid
  // intended cash amount.
  // ===================================================

  const creditCashAmount =
    order.creditCashAmount ??

    message.creditCashAmount;

  const requestedCredit =
    order.requestedCredit ??

    message.requestedCredit;

  // ===================================================
  // VALIDATE FINAL ORDER TOTAL
  // ===================================================

  const totalCents =
    moneyToCents(
      totalAmount,

      false
    );

  // ===================================================
  // VALIDATE INTENDED CASH AMOUNT
  // ===================================================

  const cashCents =
    moneyToCents(
      creditCashAmount,

      true
    );

  // ===================================================
  // VALIDATE REQUESTED CREDIT AMOUNT
  // ===================================================

  const creditCents =
    moneyToCents(
      requestedCredit,

      true
    );

  // ===================================================
  // REJECT MISSING OR INVALID MONETARY VALUES
  // ===================================================

  if (
    totalCents === null ||

    cashCents === null ||

    creditCents === null
  ) {
    return null;
  }

  // ===================================================
  // VERIFY CREDIT PAYMENT BREAKDOWN
  //
  // Intended Cash + Requested Credit = Order Total
  //
  // Integer cents prevent floating-point errors.
  // ===================================================

  const combinedCents =
    cashCents + creditCents;

  if (
    cashCents > totalCents ||

    creditCents > totalCents ||

    !Number.isSafeInteger(
      combinedCents
    ) ||

    combinedCents !== totalCents
  ) {
    return null;
  }

  // ===================================================
  // RETURN VERIFIED DISPLAY VALUES
  //
  // These are planned payment arrangement amounts.
  //
  // They do not represent actual received payments.
  // ===================================================

  return {
    creditCashAmount:
      cashCents / 100,

    requestedCredit:
      creditCents / 100,
  };
}

// =====================================================
// UPDATED: SUCCESSFUL ORDER CONFIRMATION
//
// Reuses:
//
// checkout/ChatbotOrderConfirmation.jsx
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Preserves:
//
// - Actual order ID.
// - Actual order number.
// - Actual order status.
// - Actual payment method.
// - Actual payment status.
// - Actual order total.
//
// NEW:
//
// - Canonical payment method code.
// - Intended cash payment.
// - Remaining requested credit.
//
// No duplicate payment presentation logic is
// introduced here.
// =====================================================

function OrderConfirmation({
  message,
}) {
  if (!hasConfirmedOrder(message)) {
    return null;
  }

  const order =
    message.order;

  // ===================================================
  // ACTUAL ORDER AMOUNT
  //
  // Prefer the confirmed backend order amount.
  //
  // Preserve the verified message amount as a
  // compatibility fallback.
  // ===================================================

  const totalAmount =
    order.totalAmount ??

    message.totalAmount ??

    null;

  // ===================================================
  // UPDATED: ACTUAL PAYMENT METHOD
  //
  // Preserve both the original backend payment value
  // and normalized supported payment code.
  // ===================================================

  const {
    paymentMethod,

    paymentMethodCode,
  } = getConfirmedPaymentMethod(
    order,

    message
  );

  // ===================================================
  // ACTUAL PAYMENT STATUS
  //
  // Never assume PAID or APPROVED.
  //
  // Successful order creation and payment completion
  // are separate operations.
  // ===================================================

  const paymentStatus =
    order.paymentStatus ??

    message.paymentStatus ??

    "";

  // ===================================================
  // NEW: VERIFIED CREDIT PAYMENT INFORMATION
  //
  // Only available when the payment method is Credit.
  //
  // Never automatically substitute zero for missing
  // values returned by the backend.
  // ===================================================

  const creditBreakdown =
    getConfirmedCreditBreakdown(
      order,

      message,

      paymentMethodCode,

      totalAmount
    );

  const creditCashAmount =
    creditBreakdown?.creditCashAmount;

  const requestedCredit =
    creditBreakdown?.requestedCredit;

  // ===================================================
  // NORMALIZED CONFIRMED ORDER DISPLAY
  //
  // Copy only fields required for order presentation.
  //
  // Do not copy authentication tokens, payment
  // credentials or other private backend information.
  // ===================================================

  const confirmedOrder = {

    orderId:
      order.orderId,

    orderNumber:
      order.orderNumber ??

      order.orderId,

    orderStatus:
      order.orderStatus ||

      order.status ||

      "",

    paymentStatus,

    paymentMethod,

    paymentMethodCode,

    totalAmount,

    currency:
      order.currency ??

      message.currency ??

      null,

    // ===============================================
    // NEW: VERIFIED CREDIT AMOUNTS
    //
    // These fields are added only when the complete
    // credit breakdown has been successfully verified.
    //
    // Cash, Bank Transfer and Cheque orders remain
    // unchanged.
    // ===============================================

    ...(
      creditBreakdown

        ? {
            creditCashAmount,

            requestedCredit,
          }

        : {}
    ),

    // Actual order creation has already been
    // confirmed by the checkout controller.

    placed: true,
  };

  // ===================================================
  // REUSE EXISTING ORDER CONFIRMATION COMPONENT
  //
  // showActions={false}
  //
  // The main ChatbotWidget already displays:
  //
  // - View My Orders.
  // - Start New Conversation.
  // - Close Assistant.
  //
  // Disable duplicate navigation buttons inside
  // the confirmation message.
  // ===================================================

  return (
    <div className="mt-3">

      <ChatbotOrderConfirmation

        order={
          confirmedOrder
        }

        orderPlaced={true}

        totalAmount={
          totalAmount
        }

        paymentMethod={
          paymentMethod
        }

        paymentMethodCode={
          paymentMethodCode
        }

        paymentStatus={
          paymentStatus
        }

        // NEW: CREDIT PAYMENT INFORMATION

        creditCashAmount={
          creditCashAmount
        }

        requestedCredit={
          requestedCredit
        }

        showActions={false}

      />

    </div>
  );
}

// =====================================================
// CHATBOT TYPING INDICATOR
//
// Existing named export preserved.
//
// Used by ChatbotWidget.jsx:
//
// import ChatbotMessage, {
//   ChatbotTypingIndicator,
// } from "./ChatbotMessage";
// =====================================================

export function ChatbotTypingIndicator() {
  return (
    <div
      role="status"

      aria-label="Assistant is processing your request"

      className="flex items-start gap-2.5"
    >

      {/* ASSISTANT ICON */}

      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF0FF] text-[#3654FF]">

        <Bot size={18} />

      </div>

      {/* PROCESSING MESSAGE */}

      <div className="flex items-center gap-2 rounded-2xl rounded-tl-md border border-[#E5EAF5] bg-white px-4 py-3">

        <Loader2
          size={16}

          className="animate-spin text-[#3654FF]"
        />

        <span className="text-xs text-gray-500">

          Processing...

        </span>

      </div>

    </div>
  );
}

// =====================================================
// MESSAGE TIME
//
// Sri Lanka timezone preserved.
// =====================================================

function formatMessageTime(timestamp) {
  if (!timestamp) {
    return "";
  }

  const date =
    new Date(timestamp);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  return date.toLocaleTimeString(
    "en-LK",

    {
      timeZone:
        "Asia/Colombo",

      hour:
        "2-digit",

      minute:
        "2-digit",
    }
  );
}

// =====================================================
// MAIN CHATBOT MESSAGE
//
// Existing component interface preserved.
//
// Props:
//
// message
// onAction
// onSuggestion
// actionsDisabled
// showActions
// checkoutActive
//
// Responsibilities:
//
// 1. Display general chatbot messages.
// 2. Display customer messages.
// 3. Display verified product selections.
// 4. Display conversational registration summaries.
// 5. Display final order quotations.
// 6. Display actual successful order confirmations.
// 7. Display general chatbot actions.
//
// NEW:
//
// 8. Preserve verified Credit payment information
//    when rendering the final order confirmation.
//
// Actual registration, authentication, payment
// verification and order submission remain within
// the existing checkout hooks and backend services.
// =====================================================

export default function ChatbotMessage({

  message,

  onAction,

  onSuggestion,

  actionsDisabled = false,

  showActions = true,

  checkoutActive = false,

}) {

  // ===================================================
  // VALIDATE MESSAGE
  // ===================================================

  if (
    !message ||

    typeof message !== "object" ||

    Array.isArray(message)
  ) {
    return null;
  }

  // ===================================================
  // IDENTIFY MESSAGE ROLE
  // ===================================================

  const isUser =
    message.role === "user";

  const isError =
    message.error === true;

  // ===================================================
  // FORMAT MESSAGE TIME
  // ===================================================

  const time =
    formatMessageTime(
      message.timestamp
    );

  // ===================================================
  // MESSAGE TEXT
  //
  // Render as plain React text.
  //
  // Do not execute HTML or code returned by Ollama.
  // ===================================================

  const text =

    typeof message.text === "string"

      ? message.text

      : "";

  // ===================================================
  // CONFIRMED ORDER STATE
  // ===================================================

  const confirmedOrder =
    hasConfirmedOrder(message);

  // ===================================================
  // GENERAL CHATBOT ACTIONS
  //
  // General product and AI actions must not appear
  // during active checkout.
  //
  // Existing successful order actions are managed
  // by ChatbotWidget.jsx.
  // ===================================================

  const canShowGeneralActions =
    showActions &&

    !checkoutActive &&

    !confirmedOrder &&

    message.orderPlaced !== true &&

    message.source !== "CHECKOUT";

  // ===================================================
  // CUSTOMER MESSAGE
  //
  // Existing blue customer message design preserved.
  //
  // Private password and payment answers are masked
  // by the existing ChatbotWidget before reaching
  // this component.
  // ===================================================

  if (isUser) {
    return (
      <div className="flex items-start justify-end gap-2">

        <div className="max-w-[85%]">

          {/* CUSTOMER MESSAGE BUBBLE */}

          <div className="whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-[#3654FF] px-4 py-3 text-sm leading-6 text-white shadow-sm">

            {text}

          </div>

          {/* CUSTOMER MESSAGE TIME */}

          {time && (

            <p className="mt-1 text-right text-[10px] text-gray-400">

              {time}

            </p>

          )}

        </div>

        {/* CUSTOMER AVATAR */}

        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#DCE6FF] text-[#3654FF]">

          <UserRound size={17} />

        </div>

      </div>
    );
  }

  // ===================================================
  // CHATBOT RESPONSE
  //
  // Existing assistant message layout preserved.
  // ===================================================

  return (
    <div className="flex items-start gap-2.5">

      {/* =============================================
          ASSISTANT / ERROR AVATAR
          ============================================= */}

      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isError

            ? "bg-amber-50 text-amber-600"

            : "bg-[#EAF0FF] text-[#3654FF]"
        }`}
      >

        {
          isError

            ? <AlertCircle size={18} />

            : <Bot size={18} />
        }

      </div>

      {/* =============================================
          MESSAGE CONTENT
          ============================================= */}

      <div className="min-w-0 max-w-[calc(100%-42px)] flex-1">

        <div
          className={`rounded-2xl rounded-tl-md border px-3 py-3 shadow-sm sm:px-4 ${
            isError

              ? "border-amber-200 bg-amber-50"

              : "border-[#E5EAF5] bg-white"
          }`}
        >

          {/* =========================================
              EXISTING MESSAGE TEXT
              ========================================= */}

          {text && (

            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#17265B]">

              {text}

            </p>

          )}

          {/* =========================================
              INITIAL PRODUCT SELECTION

              Displays:

              Selected products.
              Selected flavours.
              Current wholesale unit prices.
              Product quantities.
              Product subtotal.
              Wholesale minimum status.
              ========================================= */}

          {message.selection &&

            !message.orderSummary &&

            !confirmedOrder && (

              <ChatbotOrderSummary

                selection={
                  message.selection
                }

              />

            )}

          {/* =========================================
              CONVERSATIONAL REGISTRATION REVIEW

              Read-only customer registration summary.

              No traditional registration form.
              No password values.
              ========================================= */}

          {message.registrationSummary &&

            !confirmedOrder && (

              <RegistrationReview

                summary={
                  message.registrationSummary
                }

              />

            )}

          {/* =========================================
              UPDATED FINAL ORDER QUOTATION

              Uses ChatbotOrderSummary.jsx.

              Existing:

              Product quantities.
              Product prices.
              Delivery address.
              Contact number.
              GPS selection status.
              Delivery instructions.
              Supported payment methods.
              Verified final order amount.

              NEW:

              City.
              Province.
              Postal code.
              Tax amount.
              Intended cash payment.
              Requested credit.

              The complete verified summary is passed
              without filtering out the new fields.
              ========================================= */}

          {message.orderSummary &&

            !confirmedOrder && (

              <ChatbotOrderSummary

                orderSummary={
                  message.orderSummary
                }

              />

            )}

          {/* =========================================
              UPDATED SUCCESSFUL ORDER CONFIRMATION

              Reuses:

              checkout/ChatbotOrderConfirmation.jsx

              Uses actual backend:

              Order number.
              Order status.
              Payment method.
              Payment status.
              Order total.

              NEW CREDIT INFORMATION:

              Intended cash payment.
              Remaining requested credit.

              Only rendered after actual backend
              order creation has been confirmed.
              ========================================= */}

          {confirmedOrder && (

            <OrderConfirmation

              message={message}

            />

          )}

          {/* =========================================
              UNCONFIRMED ORDER INFORMATION

              Do not display a successful order card
              when required confirmation data is
              missing.
              ========================================= */}

          {message.orderPlaced === true &&

            !confirmedOrder && (

              <div
                role="alert"

                className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3"
              >

                <AlertCircle
                  size={18}

                  className="shrink-0 text-amber-700"
                />

                <p className="text-xs leading-5 text-amber-800">

                  The order confirmation information
                  is incomplete.

                  Please check My Orders or contact
                  the company before placing another
                  order.

                </p>

              </div>

            )}

          {/* =========================================
              GENERAL CHATBOT ACTIONS

              Existing supported product navigation
              and suggested question functionality.

              Hidden during active checkout.

              Checkout choices are handled by
              ChatbotWidget.jsx.
              ========================================= */}

          {canShowGeneralActions && (

            <ChatbotActions

              actions={
                message.actions || []
              }

              suggestedQuestions={
                message.suggestedQuestions || []
              }

              onAction={
                onAction
              }

              onSuggestion={
                onSuggestion
              }

              disabled={
                actionsDisabled
              }

            />

          )}

        </div>

        {/* ===========================================
            ASSISTANT MESSAGE TIME
            =========================================== */}

        {time && (

          <p className="mt-1 pl-1 text-[10px] text-gray-400">

            {time}

          </p>

        )}

      </div>

    </div>
  );
}