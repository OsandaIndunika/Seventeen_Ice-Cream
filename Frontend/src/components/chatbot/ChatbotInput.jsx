import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Send,
  Loader2,
  Eye,
  EyeOff,
  MapPin,
  ShieldCheck,
  ArrowLeft,
  XCircle,
  AlertCircle,
  Wallet,
  Banknote,
  Landmark,
  ReceiptText,
} from "lucide-react";

import {
  CHATBOT_STEPS,
  CHATBOT_INPUT_TYPES,
  CREDIT_PAYMENT_CONFIG,
  getPaymentDetailsDefinition,
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
  isCreditPaymentMethod,
} from "../../utils/chatbotCheckoutSteps";

import {
  validateCreditPaymentDetails,
  validateCreditCashAmount,
  calculateCreditBreakdown,
  formatChatbotMoney,
} from "../../utils/chatbotValidation";

// =====================================================
// INPUT CONFIGURATION
//
// Existing input limits preserved.
// =====================================================

const MAX_MESSAGE_LENGTH = 1000;

const MAX_PASSWORD_LENGTH = 128;

// =====================================================
// PAYMENT METHOD CONFIGURATION
//
// Supported payment methods only:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Payment eligibility remains controlled by the
// authenticated backend.
// =====================================================

const PAYMENT_CONFIG = Object.freeze({

  CASH: {
    icon: Banknote,

    description:
      "Provide only the cash payment information required by the company.",
  },

  BANK_TRANSFER: {
    icon: Landmark,

    description:
      "Provide the required bank transfer reference or document using the secure payment control.",
  },

  CHEQUE: {
    icon: ReceiptText,

    description:
      "Provide the required cheque information using the secure payment control.",
  },

  CREDIT: {
    icon: Wallet,

    description:
      "Enter the amount you intend to pay in cash. The remaining bill amount will be requested as credit.",
  },

});

// =====================================================
// NORMALIZE AVAILABLE PAYMENT METHODS
//
// Optional paymentMethods prop allows this component
// to validate against actual customer eligibility.
//
// Existing callers may omit the prop.
//
// Final eligibility validation remains controlled
// by useChatbotCheckout.js and the backend.
// =====================================================

function getEligiblePaymentCodes(methods) {

  if (!Array.isArray(methods)) {

    return null;
  }

  const result =
    new Set();

  for (const method of methods) {

    if (
      !method ||

      method.available === false ||

      method.eligible === false ||

      method.disabled === true
    ) {

      continue;
    }

    const code =
      normalizePaymentMethod(

        typeof method === "string"

          ? method

          : method.code
      );

    if (
      isSupportedPaymentMethod(code)
    ) {

      result.add(code);
    }
  }

  return result;
}

// =====================================================
// CLEAN PAYMENT VALUE
//
// Distinguishes an omitted payment prop from an
// explicitly supplied unsupported payment method.
// =====================================================

function cleanPaymentValue(value) {

  return typeof value === "string"

    ? value.trim()

    : "";
}

// =====================================================
// GENERAL OBJECT VALIDATION
// =====================================================

function isRecord(value) {

  return Boolean(

    value &&

    typeof value === "object" &&

    !Array.isArray(value)
  );
}

// =====================================================
// NEW: GET CREDIT NUMERICAL INPUT CONFIGURATION
//
// Uses the existing Credit payment configuration
// from chatbotCheckoutSteps.js.
//
// Optional inputProps from useChatbotCheckout.js
// are supported.
//
// Do not permit arbitrary props to overwrite
// controlled input handlers or validation rules.
// =====================================================

function getCreditInputConfig(inputProps) {

  const definition =
    getPaymentDetailsDefinition("CREDIT");

  const defaults =
    definition.inputProps || {};

  const configuredProps =

    isRecord(inputProps)

      ? inputProps

      : {};

  const configuredMaximum =
    validateCreditCashAmount(

      configuredProps.max ??

      defaults.max ??

      CREDIT_PAYMENT_CONFIG.maximumAmount
    );

  return {

    type:
      "number",

    inputMode:
      "decimal",

    min:
      CREDIT_PAYMENT_CONFIG.minimumAmount,

    max:

      configuredMaximum.valid

        ? configuredMaximum.value

        : CREDIT_PAYMENT_CONFIG.maximumAmount,

    step:
      "0.01",

    autoComplete:
      "off",

    required:
      true,
  };
}

// =====================================================
// MAIN CHATBOT INPUT
//
// All existing props preserved.
//
// Existing optional props:
//
// paymentMethod
// paymentMethods
//
// NEW optional props:
//
// creditAmountInput
// inputProps
// inputField
// verifiedOrderTotal
//
// These allow the updated checkout controller to
// configure the Credit numerical input.
//
// verifiedOrderTotal must only contain an actual
// backend-verified final bill total.
//
// Do not pass a preliminary product subtotal as
// the final verified bill total.
// =====================================================

export default function ChatbotInput({

  onSend,

  onLocation,

  onBack,

  onCancel,

  onPaymentDetails,

  renderPaymentDetails,

  step = CHATBOT_STEPS.GENERAL_CHAT,

  inputType = CHATBOT_INPUT_TYPES.TEXT,

  placeholder = "Ask about products or orders...",

  disabled = false,

  busy = false,

  checkoutActive = false,

  submissionUncertain = false,

  canGoBack = false,

  hasChoices = false,

  // ===============================================
  // EXISTING PAYMENT-SPECIFIC PROPS
  // ===============================================

  paymentMethod = "",

  paymentMethods,

  // ===============================================
  // NEW: CREDIT PAYMENT INPUT PROPS
  // ===============================================

  creditAmountInput = false,

  inputProps = null,

  inputField = "",

  verifiedOrderTotal,

}) {

  // ===================================================
  // EXISTING INPUT STATE
  // ===================================================

  const [
    value,
    setValue,
  ] = useState("");

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);

  const [
    inputError,
    setInputError,
  ] = useState("");

  // ===================================================
  // NEW: PRIVATE CREDIT INPUT STATE
  //
  // Credit amount is kept separate from the regular
  // chatbot text input.
  //
  // It is never forwarded through onSend().
  // ===================================================

  const [
    creditValue,
    setCreditValue,
  ] = useState("");

  const [
    submittingCredit,
    setSubmittingCredit,
  ] = useState(false);

  // ===================================================
  // INPUT REFERENCES
  // ===================================================

  const inputRef =
    useRef(null);

  const creditInputRef =
    useRef(null);

  // Prevent duplicate Credit submissions while
  // the secure payment callback is processing.

  const creditSubmittingRef =
    useRef(false);

  // ===================================================
  // CURRENT INPUT TYPE
  // ===================================================

  const passwordInput =

    inputType ===
      CHATBOT_INPUT_TYPES.PASSWORD;

  const locationInput =

    inputType ===
      CHATBOT_INPUT_TYPES.LOCATION;

  const paymentMethodInput =

    step ===
      CHATBOT_STEPS.PAYMENT_METHOD;

  const paymentDetailsInput =

    inputType ===
      CHATBOT_INPUT_TYPES.PAYMENT_DETAILS ||

    step ===
      CHATBOT_STEPS.PAYMENT_DETAILS;

  const noInput =

    inputType ===
      CHATBOT_INPUT_TYPES.NONE;

  const confirmationInput =

    inputType ===
      CHATBOT_INPUT_TYPES.CONFIRMATION;

  const choiceInput =

    inputType ===
      CHATBOT_INPUT_TYPES.CHOICE;

  const locked =

    disabled ||

    busy ||

    submittingCredit;

  // ===================================================
  // CURRENT PAYMENT METHOD INFORMATION
  // ===================================================

  const explicitPaymentMethod =
    cleanPaymentValue(
      paymentMethod
    );

  const normalizedPaymentMethod =
    normalizePaymentMethod(
      paymentMethod
    );

  // ===============================================
  // SUPPORT BOTH EXISTING AND UPDATED WIDGETS
  //
  // Credit can be identified through:
  //
  // paymentMethod: "CREDIT"
  //
  // or the checkout hook's explicit:
  //
  // creditAmountInput: true
  //
  // Do not override a different explicitly selected
  // payment method.
  // ===============================================

  const selectedPaymentCode =

    explicitPaymentMethod

      ? normalizedPaymentMethod

      : paymentDetailsInput &&
        creditAmountInput

        ? "CREDIT"

        : "";

  const selectedPaymentSupported =
    isSupportedPaymentMethod(
      selectedPaymentCode
    );

  const availablePaymentCodes =
    getEligiblePaymentCodes(
      paymentMethods
    );

  const selectedPaymentConfig =

    selectedPaymentSupported

      ? PAYMENT_CONFIG[
          selectedPaymentCode
        ]

      : null;

  // ===================================================
  // NEW: DETECT CREDIT PAYMENT DETAILS INPUT
  // ===================================================

  const creditPaymentInput =

    paymentDetailsInput &&

    isCreditPaymentMethod(
      selectedPaymentCode
    );

  // ===================================================
  // VERIFY SELECTED PAYMENT AVAILABILITY
  //
  // An explicitly selected method must be supported
  // and available when backend eligibility is supplied.
  //
  // The Credit-specific input flag must not conflict
  // with another explicitly selected payment method.
  // ===================================================

  const conflictingCreditSelection =

    paymentDetailsInput &&

    creditAmountInput &&

    Boolean(explicitPaymentMethod) &&

    !isCreditPaymentMethod(
      selectedPaymentCode
    );

  const invalidSelectedPayment =

    conflictingCreditSelection ||

    (
      Boolean(
        explicitPaymentMethod ||
        selectedPaymentCode
      ) &&

      (
        !selectedPaymentSupported ||

        (
          availablePaymentCodes !== null &&

          !availablePaymentCodes.has(
            selectedPaymentCode
          )
        )
      )
    );

  // ===================================================
  // NEW: CREDIT INPUT CONFIGURATION
  // ===================================================

  const creditDefinition =
    creditPaymentInput

      ? getPaymentDetailsDefinition(
          "CREDIT"
        )

      : null;

  const creditInputConfig =
    creditPaymentInput

      ? getCreditInputConfig(
          inputProps
        )

      : null;

  // ===================================================
  // NEW: OPTIONAL VERIFIED FINAL ORDER TOTAL
  //
  // A final total is optional because the customer
  // normally enters the planned cash amount before
  // requesting the authoritative quotation.
  //
  // The preliminary product subtotal is not used
  // as a final bill limit.
  // ===================================================

  const hasVerifiedOrderTotal =

    verifiedOrderTotal !== undefined &&

    verifiedOrderTotal !== null;

  const verifiedTotalValidation =

    hasVerifiedOrderTotal

      ? validateCreditCashAmount(
          verifiedOrderTotal
        )

      : null;

  const validVerifiedOrderTotal =

    verifiedTotalValidation?.valid === true &&

    verifiedTotalValidation.value > 0

      ? verifiedTotalValidation.value

      : null;

  // ===================================================
  // NEW: CREDIT INPUT MAXIMUM
  //
  // Use the database-supported maximum by default.
  //
  // If a verified final bill is available, its
  // amount becomes the maximum permitted cash input.
  // ===================================================

  const creditMaximum =

    creditInputConfig

      ? (

          validVerifiedOrderTotal !== null

            ? Math.min(

                validVerifiedOrderTotal,

                creditInputConfig.max
              )

            : creditInputConfig.max
        )

      : CREDIT_PAYMENT_CONFIG.maximumAmount;

  // ===================================================
  // NEW: OPTIONAL CREDIT BREAKDOWN PREVIEW
  //
  // Only display this preview when an actual verified
  // final bill total has been supplied.
  //
  // The authoritative credit breakdown remains
  // controlled by the backend quotation.
  // ===================================================

  const creditPreview =

    creditPaymentInput &&

    creditValue.trim() !== "" &&

    validVerifiedOrderTotal !== null

      ? calculateCreditBreakdown(

          validVerifiedOrderTotal,

          creditValue
        )

      : null;

  // ===================================================
  // RESET INPUT BETWEEN QUESTIONS
  //
  // NEW:
  //
  // inputField is included because the checkout hook
  // can collect several additional customer fields
  // within the same delivery conversation step.
  //
  // This prevents a previous question's answer
  // remaining in a different input field.
  // ===================================================

  useEffect(() => {

    setValue("");

    setCreditValue("");

    setShowPassword(false);

    setInputError("");

  }, [

    step,

    inputType,

    paymentMethod,

    inputField,

    creditAmountInput,
  ]);

  // ===================================================
  // FOCUS CURRENT INPUT
  //
  // Existing focus behaviour preserved.
  //
  // Credit receives its own numerical input focus.
  // ===================================================

  useEffect(() => {

    if (locked) {

      return;
    }

    if (
      creditPaymentInput &&

      !invalidSelectedPayment
    ) {

      creditInputRef.current?.focus();

      return;
    }

    if (

      !locationInput &&

      !paymentDetailsInput &&

      !noInput &&

      !(
        confirmationInput &&
        hasChoices
      )
    ) {

      inputRef.current?.focus();
    }

  }, [

    step,

    inputField,

    locked,

    locationInput,

    paymentDetailsInput,

    creditPaymentInput,

    invalidSelectedPayment,

    noInput,

    confirmationInput,

    hasChoices,
  ]);

  // ===================================================
  // HANDLE EXISTING TEXT INPUT
  // ===================================================

  function handleChange(event) {

    const nextValue =
      event.target.value;

    const maximumLength =

      passwordInput

        ? MAX_PASSWORD_LENGTH

        : MAX_MESSAGE_LENGTH;

    if (
      nextValue.length <= maximumLength
    ) {

      setValue(
        nextValue
      );

      if (inputError) {

        setInputError("");
      }
    }
  }

  // ===================================================
  // NEW: HANDLE PRIVATE CREDIT CASH AMOUNT
  //
  // Keep the original string value while editing.
  //
  // Do not parse an empty value into zero.
  //
  // Zero must be explicitly entered by the customer.
  // ===================================================

  function handleCreditChange(event) {

    const nextValue =
      event.target.value;

    // Prevent unnecessarily large input strings.

    if (nextValue.length > 32) {

      return;
    }

    setCreditValue(
      nextValue
    );

    if (inputError) {

      setInputError("");
    }
  }

  // ===================================================
  // HANDLE PAYMENT METHOD TEXT
  //
  // Only the four supported methods are accepted.
  //
  // Final eligibility remains checked by the backend.
  // ===================================================

  function validateTypedPaymentMethod(answer) {

    const code =
      normalizePaymentMethod(
        answer
      );

    if (
      !isSupportedPaymentMethod(code)
    ) {

      return {

        valid:
          false,

        code:
          "",

        error:
          "Please enter Cash, Bank Transfer, Cheque or Credit.",
      };
    }

    if (

      availablePaymentCodes !== null &&

      !availablePaymentCodes.has(code)
    ) {

      return {

        valid:
          false,

        code:
          "",

        error:

          "This payment method is not currently available " +

          "for your wholesale account.",
      };
    }

    return {

      valid:
        true,

      code,

      error:
        "",
    };
  }

  // ===================================================
  // SUBMIT EXISTING CONVERSATIONAL ANSWER
  //
  // Passwords are not added to chat history by
  // this component.
  //
  // ChatbotWidget must route sensitive answers
  // only to the checkout controller.
  //
  // CREDIT payment details must never use onSend().
  // ===================================================

  function handleSubmit(event) {

    event.preventDefault();

    if (

      locked ||

      noInput ||

      locationInput ||

      paymentDetailsInput ||

      typeof onSend !== "function"
    ) {

      return;
    }

    // Do not trim customer passwords.

    const answer =

      passwordInput

        ? value

        : value.trim();

    if (!answer) {

      return;
    }

    let submittedAnswer =
      answer;

    // ===============================================
    // PAYMENT METHOD VALIDATION
    // ===============================================

    if (paymentMethodInput) {

      const validation =
        validateTypedPaymentMethod(
          answer
        );

      if (!validation.valid) {

        setInputError(
          validation.error
        );

        return;
      }

      submittedAnswer =
        validation.code;
    }

    // ===============================================
    // CLEAR SUBMITTED INPUT
    // ===============================================

    setValue("");

    setShowPassword(false);

    setInputError("");

    onSend(
      submittedAnswer
    );
  }

  // ===================================================
  // HANDLE SECURE PAYMENT INFORMATION
  //
  // Existing custom secure payment controls preserved
  // for non-credit payment methods.
  //
  // Payment details are sent directly through the
  // existing onPaymentDetails callback.
  // ===================================================

  function handlePaymentDetailsSubmit(details) {

    if (

      locked ||

      !paymentDetailsInput ||

      invalidSelectedPayment ||

      typeof onPaymentDetails !== "function"
    ) {

      return;
    }

    if (!isRecord(details)) {

      setInputError(

        "Please provide the required payment information " +

        "using the secure payment control."
      );

      return;
    }

    setInputError("");

    return onPaymentDetails(
      details
    );
  }

  // ===================================================
  // NEW: VALIDATE CREDIT PAYMENT INPUT
  //
  // Accepted values:
  //
  // 0
  // 100
  // 3000
  // 3000.50
  //
  // Output:
  //
  // {
  //   creditCashAmount: 3000
  // }
  //
  // Planned cash is not a confirmed cash payment.
  // ===================================================

  function validateCreditInput() {

    const validation =
      validateCreditPaymentDetails(

        creditValue,

        hasVerifiedOrderTotal

          ? verifiedOrderTotal

          : undefined
      );

    if (!validation.valid) {

      return validation;
    }

    // ===============================================
    // ENFORCE CONFIGURED INPUT RANGE
    // ===============================================

    if (
      validation.value.creditCashAmount >
        creditMaximum
    ) {

      return {

        valid:
          false,

        value:
          null,

        error:

          "The planned cash amount cannot exceed " +

          formatChatbotMoney(
            creditMaximum
          ) +

          ".",
      };
    }

    return validation;
  }

  // ===================================================
  // NEW: SUBMIT CREDIT CASH AMOUNT
  //
  // This method intentionally does NOT call onSend().
  //
  // It uses the same secure payment callback expected
  // by the existing checkout controller.
  //
  // Duplicate submissions are blocked while waiting
  // for the callback.
  // ===================================================

  async function handleCreditSubmit(event) {

    event.preventDefault();

    if (

      locked ||

      creditSubmittingRef.current ||

      !creditPaymentInput ||

      invalidSelectedPayment
    ) {

      return;
    }

    if (
      typeof onPaymentDetails !== "function"
    ) {

      setInputError(

        "The secure Credit payment service is unavailable. " +

        "Please try again or contact support."
      );

      return;
    }

    // ===============================================
    // VALIDATE EXACT ENTERED CASH AMOUNT
    // ===============================================

    const validation =
      validateCreditInput();

    if (!validation.valid) {

      setInputError(
        validation.error
      );

      return;
    }

    // ===============================================
    // LOCK PRIVATE CREDIT SUBMISSION
    // ===============================================

    creditSubmittingRef.current =
      true;

    setSubmittingCredit(true);

    setInputError("");

    try {

      // =============================================
      // SUBMIT STRUCTURED CREDIT PAYMENT DETAILS
      //
      // Example:
      //
      // {
      //   creditCashAmount: 3000.00
      // }
      //
      // The checkout hook prepares the payment details
      // and obtains the authoritative backend quotation.
      // =============================================

      await Promise.resolve(

        onPaymentDetails(
          validation.value
        )
      );

      // Keep entered amount if the checkout remains
      // on PAYMENT_DETAILS because the quotation
      // was rejected or could not be generated.
      //
      // The existing reset effect clears the amount
      // when the checkout advances to another step.

    } catch {

      // Do not expose backend exceptions, private
      // request details or credentials.

      setInputError(

        "The Credit payment information could not be submitted. " +

        "Please try again."
      );

    } finally {

      creditSubmittingRef.current =
        false;

      setSubmittingCredit(false);
    }
  }

  // ===================================================
  // NEW: REQUEST FULL CREDIT
  //
  // Set the planned amount to zero.
  //
  // This does not automatically submit the order or
  // approve credit. The customer still submits the
  // payment details and reviews the final quotation.
  // ===================================================

  function handleFullCredit() {

    if (

      locked ||

      invalidSelectedPayment
    ) {

      return;
    }

    setCreditValue("0");

    setInputError("");

    creditInputRef.current?.focus();
  }

  // ===================================================
  // DETERMINE EXISTING HTML INPUT TYPE
  // ===================================================

  const htmlInputType =

    passwordInput

      ? showPassword

        ? "text"

        : "password"

      : inputType === CHATBOT_INPUT_TYPES.EMAIL

        ? "email"

        : inputType === CHATBOT_INPUT_TYPES.PHONE

          ? "tel"

          : "text";

  // ===================================================
  // EXISTING AUTOCOMPLETE CONFIGURATION
  // ===================================================

  const autocomplete =

    passwordInput

      ? step === CHATBOT_STEPS.LOGIN_PASSWORD

        ? "current-password"

        : "new-password"

      : inputType === CHATBOT_INPUT_TYPES.EMAIL

        ? "email"

        : inputType === CHATBOT_INPUT_TYPES.PHONE

          ? "tel"

          : "off";

  // ===================================================
  // EXISTING INPUT PLACEHOLDER
  // ===================================================

  const currentPlaceholder =

    paymentMethodInput

      ? "Type your preferred payment method..."

      : placeholder ||

        (
          choiceInput

            ? "Enter your choice..."

            : "Enter your answer..."
        );

  // ===================================================
  // CREDIT INPUT PLACEHOLDER
  // ===================================================

  const creditPlaceholder =

    creditDefinition?.placeholder ||

    "Enter cash amount in LKR";

  // ===================================================
  // COMPONENT UI
  // ===================================================

  return (
    <div className="shrink-0 border-t border-[#E5EAF5] bg-[#FFF9F3] px-3 py-3 sm:px-4">

      {/* =============================================
          CHECKOUT NAVIGATION
          ============================================= */}

      {checkoutActive &&

        step !== CHATBOT_STEPS.ORDER_SUCCESS &&

        !submissionUncertain && (

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

            {/* PREVIOUS QUESTION */}

            {canGoBack && (

              <button
                type="button"

                onClick={onBack}

                disabled={
                  locked ||
                  typeof onBack !== "function"
                }

                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#3654FF] hover:bg-[#EAF0FF] disabled:opacity-40"
              >

                <ArrowLeft
                  size={14}
                />

                Previous Question

              </button>

            )}

            {/* CANCEL CHECKOUT */}

            <button
              type="button"

              onClick={onCancel}

              disabled={
                locked ||
                typeof onCancel !== "function"
              }

              className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
            >

              <XCircle
                size={14}
              />

              Cancel Checkout

            </button>

          </div>

        )}

      {/* =============================================
          PASSWORD PRIVACY NOTICE
          ============================================= */}

      {passwordInput && (

        <div className="mb-3 flex items-start gap-2 rounded-xl border border-blue-100 bg-[#EDF1FF] p-3">

          <ShieldCheck
            size={18}
            className="shrink-0 text-[#3654FF]"
          />

          <p className="text-xs leading-5 text-[#17265B]">

            Your password will be submitted only
            to the account service. It must not
            appear in general chatbot messages.

          </p>

        </div>

      )}

      {/* =============================================
          PAYMENT METHOD NOTICE
          ============================================= */}

      {paymentMethodInput && (

        <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-3">

          <Wallet
            size={18}
            className="shrink-0 text-[#3654FF]"
          />

          <div>

            <p className="text-xs font-semibold text-[#17265B]">

              Choose Your Payment Method

            </p>

            <p className="mt-1 text-[11px] leading-5 text-gray-500">

              Select one of the available payment
              buttons or type your preferred
              payment method below.

            </p>

            {/* DISPLAY ONLY ELIGIBLE METHODS */}

            {availablePaymentCodes !== null &&

              availablePaymentCodes.size > 0 && (

                <p className="mt-2 text-xs font-medium leading-5 text-[#3654FF]">

                  {Array.from(
                    availablePaymentCodes
                  )
                    .map(
                      (code) =>
                        getPaymentMethodLabel(code)
                    )
                    .join(" · ")}

                </p>

              )}

            {availablePaymentCodes !== null &&

              availablePaymentCodes.size === 0 && (

                <p className="mt-2 text-xs leading-5 text-amber-700">

                  No eligible payment methods are
                  currently available for your account.

                </p>

              )}

          </div>

        </div>

      )}

      {/* =============================================
          INPUT VALIDATION ERROR
          ============================================= */}

      {inputError && (

        <div
          role="alert"

          className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3"
        >

          <AlertCircle
            size={17}

            className="shrink-0 text-red-600"
          />

          <p className="text-xs leading-5 text-red-700">

            {inputError}

          </p>

        </div>

      )}

      {/* =============================================
          GPS LOCATION INPUT
          ============================================= */}

      {locationInput ? (

        <div className="space-y-3">

          <button
            type="button"

            onClick={onLocation}

            disabled={
              locked ||
              typeof onLocation !== "function"
            }

            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 font-semibold text-white transition hover:bg-[#233BC8] disabled:cursor-not-allowed disabled:opacity-50"
          >

            {busy ? (

              <Loader2
                size={19}
                className="animate-spin"
              />

            ) : (

              <MapPin
                size={19}
              />

            )}

            Use My Current GPS Location

          </button>

          <p className="text-center text-[11px] leading-5 text-gray-500">

            Use this option only if you are currently
            at the shop or intended delivery location.

          </p>

        </div>

      ) : paymentDetailsInput ? (

        /* ===========================================
           SECURE PAYMENT CONTROL

           CASH
           BANK_TRANSFER
           CHEQUE
           CREDIT

           Credit now has a built-in numerical input.

           Existing custom payment controls remain
           available for other supported methods.
           =========================================== */

        <div className="space-y-3">

          {/* =========================================
              SELECTED PAYMENT METHOD DESCRIPTION
              ========================================= */}

          {selectedPaymentConfig &&

            !invalidSelectedPayment && (

              <div className="flex items-start gap-3 rounded-xl border border-[#DCE6FF] bg-white p-3">

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

                  <selectedPaymentConfig.icon
                    size={22}
                  />

                </div>

                <div className="min-w-0">

                  <p className="text-xs font-bold text-[#17265B]">

                    {creditPaymentInput

                      ? "Credit Payment Details"

                      : getPaymentMethodLabel(
                          selectedPaymentCode
                        )}

                  </p>

                  <p className="mt-1 text-xs leading-5 text-gray-500">

                    {
                      selectedPaymentConfig.description
                    }

                  </p>

                </div>

              </div>

            )}

          {/* =========================================
              INVALID PAYMENT METHOD
              ========================================= */}

          {invalidSelectedPayment ? (

            <div
              role="alert"

              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3"
            >

              <AlertCircle
                size={18}

                className="shrink-0 text-red-600"
              />

              <p className="text-xs leading-5 text-red-700">

                The selected payment method is not
                currently supported or available.

                Please go back and choose an eligible
                payment method.

              </p>

            </div>

          ) : creditPaymentInput ? (

            /* =======================================
               NEW: BUILT-IN CREDIT PAYMENT INPUT

               No external renderPaymentDetails
               component is required for Credit.

               Uses:

               onPaymentDetails({
                 creditCashAmount: amount
               })
               ======================================= */

            typeof onPaymentDetails === "function" ? (

              <form
                onSubmit={handleCreditSubmit}

                noValidate

                className="space-y-3 rounded-xl border border-[#DCE6FF] bg-white p-3"
              >

                {/* ===================================
                    VERIFIED FINAL BILL TOTAL

                    Only display when an actual verified
                    final total is supplied.

                    Do not display a guessed bill total.
                    =================================== */}

                {validVerifiedOrderTotal !== null && (

                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F8FF] px-3 py-2.5">

                    <span className="text-xs text-gray-500">

                      Verified Bill Total

                    </span>

                    <span className="text-sm font-bold text-[#17265B]">

                      {formatChatbotMoney(
                        validVerifiedOrderTotal
                      )}

                    </span>

                  </div>

                )}

                {/* ===================================
                    CREDIT CASH AMOUNT LABEL
                    =================================== */}

                <label className="block">

                  <span className="mb-2 block text-xs font-semibold text-[#17265B]">

                    Planned Cash Payment

                  </span>

                  <div className="relative">

                    {/* CURRENCY PREFIX */}

                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500">

                      Rs.

                    </span>

                    {/* ===============================
                        PRIVATE NUMERICAL CREDIT INPUT
                        =============================== */}

                    <input
                      ref={creditInputRef}

                      type={
                        creditInputConfig.type
                      }

                      inputMode={
                        creditInputConfig.inputMode
                      }

                      min={
                        creditInputConfig.min
                      }

                      max={
                        creditMaximum
                      }

                      step={
                        creditInputConfig.step
                      }

                      required={
                        creditInputConfig.required
                      }

                      value={
                        creditValue
                      }

                      onChange={
                        handleCreditChange
                      }

                      placeholder={
                        creditPlaceholder
                      }

                      disabled={
                        locked
                      }

                      autoComplete={
                        creditInputConfig.autoComplete
                      }

                      aria-invalid={
                        Boolean(inputError)
                      }

                      aria-label="Private planned cash payment amount in Sri Lankan rupees"

                      className={`block w-full rounded-xl border bg-white py-3 pl-11 pr-3 text-sm font-medium text-[#17265B] outline-none transition placeholder:text-gray-400 focus:ring-2 focus:ring-[#3654FF]/10 disabled:opacity-60 ${
                        inputError

                          ? "border-red-300 focus:border-red-500"

                          : "border-[#E0E5F0] focus:border-[#3654FF]"
                      }`}
                    />

                  </div>

                </label>

                {/* ===================================
                    CREDIT PAYMENT GUIDANCE
                    =================================== */}

                <p className="text-[11px] leading-5 text-gray-500">

                  Enter the amount you intend to pay
                  in cash, with no more than two
                  decimal places.

                  Enter 0 to request credit for the
                  entire bill.

                </p>

                {/* ===================================
                    FULL CREDIT QUICK ACTION

                    Does not automatically submit.
                    =================================== */}

                <button
                  type="button"

                  onClick={
                    handleFullCredit
                  }

                  disabled={
                    locked
                  }

                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    creditValue === "0"

                      ? "border-[#3654FF] bg-[#EDF1FF] text-[#3654FF]"

                      : "border-[#DCE6FF] bg-white text-[#3654FF] hover:bg-[#F5F8FF]"
                  }`}
                >

                  <Wallet
                    size={14}
                  />

                  Full Credit — Rs. 0

                </button>

                {/* ===================================
                    OPTIONAL CREDIT BREAKDOWN PREVIEW

                    Only available when the final bill
                    total is already backend-verified.

                    The backend quotation still performs
                    final Credit validation.
                    =================================== */}

                {creditPreview?.valid && (

                  <div className="space-y-2 rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-3">

                    <div className="flex items-center justify-between gap-2">

                      <span className="text-xs text-gray-500">

                        Planned Cash

                      </span>

                      <span className="text-xs font-semibold text-[#17265B]">

                        {formatChatbotMoney(
                          creditPreview.value.creditCashAmount
                        )}

                      </span>

                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#E0E5F0] pt-2">

                      <span className="text-xs text-gray-500">

                        Requested Credit

                      </span>

                      <span className="text-sm font-bold text-[#3654FF]">

                        {formatChatbotMoney(
                          creditPreview.value.requestedCredit
                        )}

                      </span>

                    </div>

                  </div>

                )}

                {/* ===================================
                    SUBMIT PRIVATE CREDIT DETAILS
                    =================================== */}

                <button
                  type="submit"

                  disabled={

                    locked ||

                    creditValue.trim() === "" ||

                    typeof onPaymentDetails !== "function"
                  }

                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#233BC8] disabled:cursor-not-allowed disabled:opacity-40"
                >

                  {busy || submittingCredit ? (

                    <Loader2
                      size={18}

                      className="animate-spin"
                    />

                  ) : (

                    <Send
                      size={17}
                    />

                  )}

                  {busy || submittingCredit

                    ? "Verifying Credit Details..."

                    : "Continue to Order Review"}

                </button>

                {/* ===================================
                    IMPORTANT CREDIT PAYMENT NOTICE
                    =================================== */}

                <p className="text-center text-[10px] leading-4 text-gray-500">

                  This is your intended cash payment,
                  not money already received.

                  The final credit amount is verified
                  by the order quotation service.

                </p>

              </form>

            ) : (

              /* SECURE CALLBACK NOT CONFIGURED */

              <div
                role="alert"

                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800"
              >

                <AlertCircle
                  size={18}

                  className="shrink-0"
                />

                <p>

                  The secure Credit payment service
                  is not connected. Please contact
                  support or select another available
                  payment method.

                </p>

              </div>

            )

          ) : (

            /* =======================================
               EXISTING CUSTOM SECURE PAYMENT CONTROL

               Preserved for:

               Cash
               Bank Transfer
               Cheque

               and other supported backend-specified
               payment requirements.
               ======================================= */

            typeof renderPaymentDetails === "function" &&

            typeof onPaymentDetails === "function" ? (

              renderPaymentDetails({

                paymentMethod:

                  selectedPaymentSupported

                    ? selectedPaymentCode

                    : undefined,

                onSubmit:
                  handlePaymentDetailsSubmit,

                disabled:
                  locked,
              })

            ) : (

              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">

                <AlertCircle
                  size={18}

                  className="shrink-0"
                />

                The secure payment information control
                is not yet available for this method.

                Please go back and choose another
                available payment option.

              </div>

            )

          )}

          {/* =========================================
              PAYMENT PRIVACY NOTICE
              ========================================= */}

          <div className="flex items-start gap-2 rounded-xl bg-[#F5F8FF] p-3">

            <ShieldCheck
              size={17}

              className="shrink-0 text-[#3654FF]"
            />

            <p className="text-[11px] leading-5 text-gray-500">

              {creditPaymentInput ? (

                <>

                  Your planned cash amount is submitted
                  only through the secure checkout service.

                  Never enter banking passwords, card
                  security codes, PINs or OTPs.

                </>

              ) : (

                <>

                  Never enter banking passwords, card
                  security codes, PINs or OTPs into
                  chatbot messages.

                </>

              )}

            </p>

          </div>

        </div>

      ) : noInput ? (

        /* ===========================================
           ORDER SUBMISSION / SUCCESS
           =========================================== */

        busy ? (

          <div
            role="status"

            className="flex items-center justify-center gap-2 py-4 text-sm font-semibold text-[#3654FF]"
          >

            <Loader2
              size={18}

              className="animate-spin"
            />

            Processing your request...

          </div>

        ) : null

      ) : confirmationInput && hasChoices ? (

        /* ===========================================
           ORDER CONFIRMATION
           =========================================== */

        <p className="py-2 text-center text-xs text-gray-500">

          {submissionUncertain

            ? "Resolve the previous order submission before starting another order."

            : "Select one of the available confirmation actions to continue."
          }

        </p>

      ) : (

        /* ===========================================
           SINGLE CONVERSATIONAL INPUT

           Existing functionality preserved:

           General chatbot messages.
           Customer registration.
           Customer login.
           Delivery information.
           Additional mandatory order details.
           Payment method text selection.

           No traditional registration form is shown.
           =========================================== */

        <form
          onSubmit={handleSubmit}

          className="flex items-center gap-2"
        >

          <div className="relative min-w-0 flex-1">

            <input
              ref={inputRef}

              type={htmlInputType}

              value={value}

              onChange={handleChange}

              placeholder={
                currentPlaceholder
              }

              disabled={locked}

              autoComplete={
                autocomplete
              }

              maxLength={

                passwordInput

                  ? MAX_PASSWORD_LENGTH

                  : MAX_MESSAGE_LENGTH
              }

              autoCapitalize={

                passwordInput ||

                paymentMethodInput ||

                inputType === CHATBOT_INPUT_TYPES.EMAIL

                  ? "none"

                  : "sentences"
              }

              spellCheck={

                !passwordInput &&

                !paymentMethodInput
              }

              aria-invalid={
                Boolean(inputError)
              }

              aria-label={

                passwordInput

                  ? "Private password input"

                  : paymentMethodInput

                    ? "Preferred payment method"

                    : "Chatbot message"
              }

              className={`w-full rounded-2xl border bg-white px-4 py-3 text-sm text-[#17265B] outline-none transition placeholder:text-gray-400 focus:ring-2 focus:ring-[#3654FF]/10 disabled:opacity-60 ${
                inputError

                  ? "border-red-300 focus:border-red-500"

                  : "border-[#E0E5F0] focus:border-[#3654FF]"
              } ${
                passwordInput

                  ? "pr-11"

                  : ""
              }`}
            />

            {/* =====================================
                PASSWORD VISIBILITY
                ===================================== */}

            {passwordInput && (

              <button
                type="button"

                onClick={() =>
                  setShowPassword(

                    (previous) =>
                      !previous
                  )
                }

                disabled={locked}

                aria-label={

                  showPassword

                    ? "Hide password"

                    : "Show password"
                }

                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#17265B]"
              >

                {showPassword

                  ? <EyeOff size={18} />

                  : <Eye size={18} />
                }

              </button>

            )}

          </div>

          {/* =========================================
              SEND EXISTING CONVERSATIONAL ANSWER
              ========================================= */}

          <button
            type="submit"

            disabled={

              locked ||

              typeof onSend !== "function" ||

              (
                passwordInput

                  ? value.length === 0

                  : !value.trim()
              )
            }

            aria-label="Send answer"

            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#3654FF] text-white transition hover:bg-[#233BC8] disabled:cursor-not-allowed disabled:opacity-40"
          >

            {busy ? (

              <Loader2
                size={20}

                className="animate-spin"
              />

            ) : (

              <Send
                size={20}
              />

            )}

          </button>

        </form>

      )}

      {/* =============================================
          EXISTING FOOTER MESSAGE
          ============================================= */}

      <p className="mt-3 text-center text-[10px] leading-4 text-gray-400">

        {checkoutActive

          ? "Your order is created only after final confirmation."

          : "Seventeen Ice Cream · Customer Support"
        }

      </p>

    </div>
  );
}