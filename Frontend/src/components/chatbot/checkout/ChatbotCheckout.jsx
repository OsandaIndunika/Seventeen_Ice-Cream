import {
  Loader2,
  AlertCircle,
} from "lucide-react";

import ChatbotQuickReplies from "./ChatbotQuickReplies";

import ChatbotLocationMessage from "./ChatbotLocationMessage";

import ChatbotRegistrationSummary from "./ChatbotRegistrationSummary";

import ChatbotPaymentOptions from "./ChatbotPaymentOptions";

import ChatbotOrderReview from "./ChatbotOrderReview";

import ChatbotOrderConfirmation from "./ChatbotOrderConfirmation";

import {
  CHATBOT_STEPS,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// NORMALIZE AVAILABLE PAYMENT METHODS
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Only payment methods supplied by the authenticated
// backend are accepted.
//
// This component does not grant payment eligibility.
// =====================================================

function getAvailablePaymentMethods(methods) {
  if (!Array.isArray(methods)) {
    return [];
  }

  const result = [];

  const seen = new Set();

  for (const method of methods) {
    if (
      !method ||
      method.available === false ||
      method.eligible === false ||
      method.disabled === true
    ) {
      continue;
    }

    const rawCode =
      typeof method === "string"
        ? method
        : method.code;

    const code =
      normalizePaymentMethod(rawCode);

    if (
      !isSupportedPaymentMethod(code) ||
      seen.has(code)
    ) {
      continue;
    }

    seen.add(code);

    result.push({
      ...(
        typeof method === "object"
          ? method
          : {}
      ),

      code,

      label:
        getPaymentMethodLabel(code),

      requiresDetails:
        method.requiresDetails === true,

      detailsPrompt:
        method.detailsPrompt || "",
    });
  }

  return result;
}

// =====================================================
// BUILD FINAL ORDER REVIEW
//
// Uses the existing checkout controller and the
// authoritative backend quote.
//
// No new prices are calculated or supplied.
// =====================================================

function buildOrderReviewSummary(checkout) {
  const quote =
    checkout?.quote;

  const selection =
    checkout?.selection;

  if (
    !quote ||
    !selection ||
    !Array.isArray(quote.items)
  ) {
    return null;
  }

  const paymentCode =
    normalizePaymentMethod(
      checkout.paymentMethod
    );

  const paymentMethod =
    getAvailablePaymentMethods(
      checkout.paymentMethods
    ).find(
      (method) =>
        method.code === paymentCode
    );

  return {
    items:
      quote.items,

    totalQuantity:
      selection.totalQuantity,

    productSubtotal:
      quote.productSubtotal,

    deliveryCharge:
      quote.deliveryCharge ?? null,

    totalAmount:
      quote.totalAmount,

    currency:
      quote.currency,

    delivery:
      checkout.delivery,

    paymentMethod:
      paymentMethod?.label ||
      (
        isSupportedPaymentMethod(paymentCode)

          ? getPaymentMethodLabel(paymentCode)

          : "Unavailable"
      ),
  };
}

// =====================================================
// CHECKOUT PROCESSING MESSAGE
// =====================================================

function CheckoutProcessingMessage() {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl border border-[#DCE6FF] bg-[#F5F8FF] p-4"
    >

      <Loader2
        size={23}
        className="shrink-0 animate-spin text-[#3654FF]"
      />

      <div>

        <p className="text-sm font-bold text-[#17265B]">
          Processing Your Order
        </p>

        <p className="mt-1 text-xs leading-5 text-gray-500">
          Please wait while your order submission
          is being processed.
        </p>

      </div>

    </div>
  );
}

// =====================================================
// PAYMENT WARNING MESSAGE
// =====================================================

function PaymentWarning({ message }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3"
    >

      <AlertCircle
        size={17}
        className="shrink-0 text-amber-700"
      />

      <p className="text-xs leading-5 text-amber-800">
        {message}
      </p>

    </div>
  );
}

// =====================================================
// MAIN CHATBOT CHECKOUT COMPONENT
//
// Existing checkout controller:
//
// const checkout = useChatbotCheckout(...);
//
// <ChatbotCheckout checkout={checkout} />
//
// This component:
//
// - Does not create another checkout hook.
// - Does not call Ollama.
// - Does not create orders directly.
// - Does not access localStorage.
// - Does not collect registration details in a form.
//
// All transactional operations are handled by the
// existing hooks and API adapters.
// =====================================================

export default function ChatbotCheckout({
  checkout,

  onChoice,

  onLocation,

  onSelectMap,

  onPaymentDetails,

  renderPaymentDetails,

  onViewOrders,

  onNewConversation,

  onClose,

  showSummaries = true,

  showLocationControls = true,

  showPaymentDetailsControls = false,

  showSuccess = true,

  showSubmissionStatus = false,

  showErrors = false,

  disabled = false,
}) {

  // ===================================================
  // ACTIVE CHECKOUT VALIDATION
  // ===================================================

  if (
    !checkout ||
    !checkout.isCheckoutActive
  ) {
    return null;
  }

  const step =
    checkout.step;

  const busy =
    checkout.busy === true;

  const locked =
    disabled || busy;

  const uncertain =
    checkout.submissionUncertain === true;

  // ===================================================
  // SUPPORTED BACKEND PAYMENT METHODS
  // ===================================================

  const paymentMethods =
    getAvailablePaymentMethods(
      checkout.paymentMethods
    );

  const selectedPaymentMethod =
    normalizePaymentMethod(
      checkout.paymentMethod
    );

  const selectedPaymentSupported =
    isSupportedPaymentMethod(
      selectedPaymentMethod
    );

  const selectedPaymentEligible =
    selectedPaymentSupported &&
    paymentMethods.some(
      (method) =>
        method.code === selectedPaymentMethod
    );

  // ===================================================
  // CURRENT CONVERSATIONAL CHOICES
  //
  // Supplied only by the active checkout controller.
  //
  // Existing registration and delivery choices remain
  // unchanged.
  // ===================================================

  const choices = (
    Array.isArray(checkout.choices)

      ? checkout.choices

      : []
  ).filter(
    (choice) => {

      if (
        !choice ||
        typeof choice.value !== "string" ||
        !choice.label
      ) {
        return false;
      }

      const code =
        normalizePaymentMethod(
          choice.value
        );

      // Remove obsolete Cash on Delivery choices.

      if (code === "CASH_ON_DELIVERY") {
        return false;
      }

      // During payment selection, accept only
      // supported and backend-authorized methods.

      if (
        step === CHATBOT_STEPS.PAYMENT_METHOD
      ) {
        return (
          isSupportedPaymentMethod(code) &&
          paymentMethods.some(
            (method) =>
              method.code === code
          )
        );
      }

      return true;
    }
  );

  const error = showErrors

    ? checkout.error || ""

    : "";

  // ===================================================
  // FINAL ORDER REVIEW CHOICES
  //
  // Unsupported or unavailable payment methods must
  // not be used to confirm a new order.
  //
  // Existing uncertain-submission behavior preserved.
  // ===================================================

  const reviewChoices = choices
    .filter(
      (choice) =>
        !uncertain ||
        choice.value === "confirm"
    )
    .map(
      (choice) => {

        if (
          choice.value === "confirm" &&
          !selectedPaymentEligible
        ) {
          return {
            ...choice,

            disabled: true,
          };
        }

        return choice;
      }
    );

  // ===================================================
  // HANDLE CURRENT CONVERSATIONAL CHOICE
  //
  // Route through ChatbotWidget so visible messages
  // and separation from general AI history are
  // preserved.
  // ===================================================

  function handleChoice(value) {
    if (
      locked ||
      typeof onChoice !== "function"
    ) {
      return;
    }

    const activeChoices =
      step === CHATBOT_STEPS.ORDER_REVIEW

        ? reviewChoices

        : choices;

    const available =
      activeChoices.some(
        (choice) =>
          choice.value === value &&
          choice.disabled !== true
      );

    if (!available) {
      return;
    }

    // Additional payment method validation.

    if (
      step === CHATBOT_STEPS.PAYMENT_METHOD
    ) {

      const code =
        normalizePaymentMethod(value);

      if (
        !isSupportedPaymentMethod(code) ||
        !paymentMethods.some(
          (method) =>
            method.code === code
        )
      ) {
        return;
      }
    }

    // Prevent confirming an order with an invalid
    // payment method.

    if (
      step === CHATBOT_STEPS.ORDER_REVIEW &&
      value === "confirm" &&
      !selectedPaymentEligible
    ) {
      return;
    }

    onChoice(value);
  }

  // ===================================================
  // HANDLE PAYMENT METHOD SELECTION
  //
  // ChatbotPaymentOptions returns a normalized code.
  //
  // Preserve the original controller choice value
  // when forwarding it to ChatbotWidget.
  // ===================================================

  function handlePaymentSelection(value) {
    if (locked) {
      return;
    }

    const code =
      normalizePaymentMethod(value);

    if (!isSupportedPaymentMethod(code)) {
      return;
    }

    const method =
      paymentMethods.find(
        (entry) =>
          entry.code === code
      );

    if (!method) {
      return;
    }

    const matchingChoice =
      choices.find(
        (choice) =>
          normalizePaymentMethod(
            choice.value
          ) === code &&
          choice.disabled !== true
      );

    if (!matchingChoice) {
      return;
    }

    handleChoice(
      matchingChoice.value
    );
  }

  // ===================================================
  // COMMON QUICK REPLIES
  // ===================================================

  function renderChoices(
    availableChoices = choices
  ) {

    if (!availableChoices.length) {
      return null;
    }

    return (
      <ChatbotQuickReplies
        replies={availableChoices}

        onSelect={handleChoice}

        disabled={locked}

        paymentOnly={
          step === CHATBOT_STEPS.PAYMENT_METHOD
        }
      />
    );
  }

  // ===================================================
  // RENDER CURRENT CHECKOUT STAGE
  // ===================================================

  switch (step) {

    // =================================================
    // REVIEW UPDATED PRODUCT SELECTION
    // =================================================

    case CHATBOT_STEPS.REVIEW_SELECTION:

      return renderChoices();

    // =================================================
    // EXISTING OR NEW WHOLESALE CUSTOMER
    // =================================================

    case CHATBOT_STEPS.ACCOUNT_CHECK:

      return renderChoices(
        choices.map(
          (choice) => ({
            ...choice,

            primary:
              choice.value === "register",
          })
        )
      );

    // =================================================
    // EXISTING CUSTOMER LOGIN
    //
    // ChatbotInput asks one question at a time.
    // =================================================

    case CHATBOT_STEPS.LOGIN_EMAIL:

    case CHATBOT_STEPS.LOGIN_PASSWORD:

      return null;

    // =================================================
    // CONVERSATIONAL REGISTRATION
    //
    // No traditional registration form is rendered.
    //
    // ChatbotInput collects the answers individually.
    // =================================================

    case CHATBOT_STEPS.REGISTER_FULL_NAME:

    case CHATBOT_STEPS.REGISTER_SHOP_NAME:

    case CHATBOT_STEPS.REGISTER_EMAIL:

    case CHATBOT_STEPS.REGISTER_PHONE:

    case CHATBOT_STEPS.REGISTER_ADDRESS:

    case CHATBOT_STEPS.REGISTER_PASSWORD:

    case CHATBOT_STEPS.REGISTER_CONFIRM_PASSWORD:

      return null;

    // =================================================
    // REGISTER SHOP GPS LOCATION
    // =================================================

    case CHATBOT_STEPS.REGISTER_LOCATION: {

      if (!showLocationControls) {
        return renderChoices();
      }

      return (
        <ChatbotLocationMessage
          mode="registration"

          location={
            checkout.registrationSummary?.location
          }

          onUseCurrentLocation={
            onLocation
          }

          onSelectMap={
            onSelectMap
          }

          disabled={
            disabled
          }

          busy={
            busy
          }

          error={
            error
          }
        />
      );
    }

    // =================================================
    // REVIEW REGISTRATION DETAILS
    // =================================================

    case CHATBOT_STEPS.REGISTER_REVIEW: {

      if (!showSummaries) {
        return renderChoices();
      }

      return (
        <ChatbotRegistrationSummary
          summary={
            checkout.registrationSummary
          }

          choices={
            choices
          }

          onChoice={
            handleChoice
          }

          busy={
            busy
          }

          disabled={
            disabled
          }

          error={
            error
          }
        />
      );
    }

    // =================================================
    // INDIVIDUAL DELIVERY QUESTIONS
    // =================================================

    case CHATBOT_STEPS.DELIVERY_ADDRESS:

    case CHATBOT_STEPS.DELIVERY_PHONE:

    case CHATBOT_STEPS.DELIVERY_NOTES:

      return renderChoices();

    // =================================================
    // DELIVERY GPS LOCATION
    // =================================================

    case CHATBOT_STEPS.DELIVERY_LOCATION: {

      if (!showLocationControls) {
        return renderChoices();
      }

      const canConfirmSavedLocation =
        choices.some(
          (choice) =>
            choice.value === "confirm" &&
            choice.disabled !== true
        );

      return (
        <ChatbotLocationMessage
          mode="delivery"

          location={
            checkout.delivery?.location
          }

          onUseCurrentLocation={
            onLocation
          }

          onConfirmSavedLocation={
            canConfirmSavedLocation

              ? () =>
                  handleChoice("confirm")

              : undefined
          }

          onSelectMap={
            onSelectMap
          }

          busy={
            busy
          }

          disabled={
            disabled
          }

          error={
            error
          }
        />
      );
    }

    // =================================================
    // UPDATED: SELECT PAYMENT METHOD
    //
    // Only the following methods are supported:
    //
    // 1. Cash
    // 2. Bank Transfer
    // 3. Cheque
    // 4. Credit
    //
    // The method must also be available for the
    // authenticated wholesale account.
    //
    // No Cash on Delivery.
    // No hardcoded payment eligibility.
    // =================================================

    case CHATBOT_STEPS.PAYMENT_METHOD: {

      const availableMethods =
        paymentMethods.filter(
          (method) =>

            choices.some(
              (choice) =>

                normalizePaymentMethod(
                  choice.value
                ) === method.code &&

                choice.disabled !== true
            )
        );

      return (
        <ChatbotPaymentOptions
          methods={
            availableMethods
          }

          selectedMethod={
            selectedPaymentEligible

              ? selectedPaymentMethod

              : ""
          }

          onSelect={
            handlePaymentSelection
          }

          busy={
            busy
          }

          disabled={
            disabled
          }

          error={
            error
          }
        />
      );
    }

    // =================================================
    // ADDITIONAL PAYMENT INFORMATION
    //
    // Bank Transfer:
    // May require a payment reference or bank slip.
    //
    // Cheque:
    // May require approved cheque information.
    //
    // Credit:
    // Subject to the backend's approved arrangement.
    //
    // Cash:
    // Uses the company's existing cash payment policy.
    //
    // Details are requested only when required by
    // the existing backend payment integration.
    // =================================================

    case CHATBOT_STEPS.PAYMENT_DETAILS: {

      if (!selectedPaymentEligible) {
        return (
          <PaymentWarning
            message={
              "The selected payment method is not " +
              "currently available for your wholesale " +
              "account. Please return to payment " +
              "selection and choose an eligible method."
            }
          />
        );
      }

      // ChatbotInput manages secure payment controls
      // unless explicitly enabled here.

      if (!showPaymentDetailsControls) {
        return null;
      }

      if (
        typeof renderPaymentDetails === "function" &&
        typeof onPaymentDetails === "function"
      ) {
        return (
          <div className="rounded-2xl border border-[#DCE6FF] bg-white p-4">

            {renderPaymentDetails({
              paymentMethod:
                selectedPaymentMethod,

              disabled:
                locked,

              onSubmit: (details) => {

                if (
                  !locked &&
                  selectedPaymentEligible
                ) {
                  onPaymentDetails(
                    details
                  );
                }
              },
            })}

          </div>
        );
      }

      return (
        <PaymentWarning
          message={
            "The required payment information control " +
            "is not configured. Please return to payment " +
            "selection and choose another eligible method."
          }
        />
      );
    }

    // =================================================
    // FINAL ORDER REVIEW
    //
    // Prevent order confirmation if the payment method
    // is unsupported or unavailable.
    // =================================================

    case CHATBOT_STEPS.ORDER_REVIEW: {

      const paymentError =
        !selectedPaymentEligible

          ? uncertain

            ? "The previous order submission could not " +
              "be confirmed and its payment method is no " +
              "longer available. Check My Orders or contact " +
              "the company before placing another order."

            : "Please choose an available payment method " +
              "before confirming your order."

          : "";

      if (!showSummaries) {

        return (
          <div className="space-y-3">

            {paymentError && (
              <PaymentWarning
                message={paymentError}
              />
            )}

            {renderChoices(
              reviewChoices
            )}

          </div>
        );
      }

      return (
        <div className="space-y-3">

          {paymentError && (
            <PaymentWarning
              message={paymentError}
            />
          )}

          <ChatbotOrderReview
            summary={
              buildOrderReviewSummary(
                checkout
              )
            }

            choices={
              reviewChoices
            }

            onChoice={
              handleChoice
            }

            busy={
              busy
            }

            disabled={
              disabled
            }

            error={
              error
            }

            submissionUncertain={
              uncertain
            }
          />

        </div>
      );
    }

    // =================================================
    // SUBMITTING ORDER
    // =================================================

    case CHATBOT_STEPS.ORDER_SUBMITTING:

      return showSubmissionStatus

        ? <CheckoutProcessingMessage />

        : null;

    // =================================================
    // SUCCESSFUL ORDER CONFIRMATION
    //
    // Display only if order creation has been
    // confirmed by the backend.
    //
    // Existing completed order data is not modified.
    // =================================================

    case CHATBOT_STEPS.ORDER_SUCCESS: {

      if (
        !showSuccess ||
        checkout.orderPlaced !== true
      ) {
        return null;
      }

      return (
        <ChatbotOrderConfirmation
          order={
            checkout.order
          }

          orderPlaced={
            checkout.orderPlaced
          }

          totalAmount={
            checkout.quote?.totalAmount
          }

          paymentMethod={
            checkout.paymentMethod
          }

          onViewOrders={
            onViewOrders
          }

          onNewConversation={
            onNewConversation
          }

          onClose={
            onClose
          }
        />
      );
    }

    // =================================================
    // GENERAL CHAT
    // =================================================

    case CHATBOT_STEPS.GENERAL_CHAT:

    default:

      return null;
  }
}