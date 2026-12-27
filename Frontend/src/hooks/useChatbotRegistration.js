import {
    useRef,
    useState,
  } from "react";
  
  import {
    CHATBOT_STEPS,
    REGISTRATION_STEPS,
    createRegistrationDraft,
    getStepDefinition,
    getNextRegistrationStep,
    isRegistrationStep,
    isSensitiveStep,
  } from "../utils/chatbotCheckoutSteps";
  
  import {
    cleanText,
    validateStepAnswer,
    validateFullName,
    validateShopName,
    validateEmail,
    validatePhone,
    validateAddress,
    validateLocation,
    validatePassword,
    validateConfirmPassword,
  } from "../utils/chatbotValidation";
  
  // =====================================================
  // SAFE REGISTRATION SUMMARY
  //
  // Passwords must never appear in the displayed draft.
  // =====================================================
  
  function createSafeSummary(draft) {
    return {
      fullName: draft.fullName,
      shopName: draft.shopName,
      email: draft.email,
      phone: draft.phone,
      address: draft.address,
  
      location: draft.location
        ? { ...draft.location }
        : null,
  
      passwordProvided:
        Boolean(draft.password),
  
      passwordConfirmed:
        Boolean(draft.password) &&
        draft.password === draft.confirmPassword,
    };
  }
  
  // =====================================================
  // COMPLETE REGISTRATION VALIDATION
  // =====================================================
  
  function validateRegistrationDraft(
    draft,
    minimumPasswordLength
  ) {
    const checks = [
      validateFullName(draft.fullName),
  
      validateShopName(draft.shopName),
  
      validateEmail(draft.email),
  
      validatePhone(draft.phone),
  
      validateAddress(draft.address),
  
      validateLocation(draft.location),
  
      validatePassword(
        draft.password,
        minimumPasswordLength
      ),
  
      validateConfirmPassword(
        draft.password,
        draft.confirmPassword
      ),
    ];
  
    return checks.find(
      (result) => !result.valid
    ) || {
      valid: true,
    };
  }
  
  // =====================================================
  // REGISTRATION HOOK
  // =====================================================
  
  export default function useChatbotRegistration({
    api,
  
    minimumPasswordLength = 8,
  } = {}) {
    const [step, setStep] = useState(
      CHATBOT_STEPS.GENERAL_CHAT
    );
  
    const [summary, setSummary] = useState(
      () => createSafeSummary(
        createRegistrationDraft()
      )
    );
  
    const [busy, setBusy] = useState(false);
  
    const [error, setError] = useState("");
  
    const stepRef = useRef(
      CHATBOT_STEPS.GENERAL_CHAT
    );
  
    const draftRef = useRef(
      createRegistrationDraft()
    );
  
    const busyRef = useRef(false);
  
    // ===================================================
    // UPDATE CURRENT STEP
    // ===================================================
  
    function changeStep(nextStep) {
      stepRef.current = nextStep;
  
      setStep(nextStep);
    }
  
    // ===================================================
    // UPDATE REGISTRATION DRAFT
    // ===================================================
  
    function replaceDraft(nextDraft) {
      draftRef.current = nextDraft;
  
      setSummary(
        createSafeSummary(nextDraft)
      );
    }
  
    // ===================================================
    // STANDARD CONVERSATION RESPONSE
    // ===================================================
  
    function createResult({
      accepted = true,
      reply = "",
      displayText = null,
      ...extra
    } = {}) {
      const currentStep = stepRef.current;
  
      const definition =
        getStepDefinition(currentStep);
  
      return {
        accepted,
  
        step: currentStep,
  
        reply:
          reply ||
          definition.question ||
          "",
  
        displayText,
  
        inputType: definition.inputType,
  
        placeholder: definition.placeholder || "",
  
        choices: definition.choices || [],
  
        ...extra,
      };
    }
  
    function rejectAnswer(message) {
      setError(message);
  
      return createResult({
        accepted: false,
        reply: message,
      });
    }
  
    // ===================================================
    // START REGISTRATION
    // ===================================================
  
    function start() {
      if (busyRef.current) {
        return rejectAnswer(
          "Registration is currently in progress."
        );
      }
  
      replaceDraft(
        createRegistrationDraft()
      );
  
      setError("");
  
      changeStep(
        CHATBOT_STEPS.REGISTER_FULL_NAME
      );
  
      return createResult({
        reply:
          "Let's create your wholesale customer account. " +
          "What is your full name?",
      });
    }
  
    // ===================================================
    // CANCEL REGISTRATION
    // ===================================================
  
    function cancel() {
      if (busyRef.current) {
        return rejectAnswer(
          "Please wait until registration has completed."
        );
      }
  
      replaceDraft(
        createRegistrationDraft()
      );
  
      setError("");
  
      changeStep(
        CHATBOT_STEPS.GENERAL_CHAT
      );
  
      return createResult({
        cancelled: true,
  
        reply:
          "Registration has been cancelled.",
      });
    }
  
    // ===================================================
    // GO BACK TO PREVIOUS QUESTION
    // ===================================================
  
    function back() {
      if (busyRef.current) {
        return rejectAnswer(
          "Please wait until registration has completed."
        );
      }
  
      const currentStep = stepRef.current;
  
      if (
        currentStep === CHATBOT_STEPS.REGISTER_REVIEW
      ) {
        replaceDraft({
          ...draftRef.current,
          password: "",
          confirmPassword: "",
        });
  
        changeStep(
          CHATBOT_STEPS.REGISTER_PASSWORD
        );
  
        setError("");
  
        return createResult();
      }
  
      const index = REGISTRATION_STEPS.findIndex(
        (item) =>
          item.step === currentStep
      );
  
      if (index <= 0) {
        return cancel();
      }
  
      const previousStep =
        REGISTRATION_STEPS[index - 1];
  
      // Clear passwords when navigating backwards.
  
      replaceDraft({
        ...draftRef.current,
  
        password: "",
        confirmPassword: "",
      });
  
      changeStep(previousStep.step);
  
      setError("");
  
      return createResult();
    }
  
    // ===================================================
    // SUBMIT WHOLESALE REGISTRATION
    // ===================================================
  
    async function submitRegistration() {
      if (busyRef.current) {
        return rejectAnswer(
          "Registration is already being submitted."
        );
      }
  
      if (
        stepRef.current !==
        CHATBOT_STEPS.REGISTER_REVIEW
      ) {
        return rejectAnswer(
          "Please complete all registration questions first."
        );
      }
  
      if (typeof api?.register !== "function") {
        return rejectAnswer(
          "Registration service is unavailable."
        );
      }
  
      const validation =
        validateRegistrationDraft(
          draftRef.current,
          minimumPasswordLength
        );
  
      if (!validation.valid) {
        return rejectAnswer(validation.error);
      }
  
      busyRef.current = true;
  
      setBusy(true);
  
      setError("");
  
      let registrationResult = null;
  
      try {
        registrationResult = await api.register(
          draftRef.current
        );
  
        if (
          registrationResult?.registered !== true
        ) {
          throw new Error(
            "Registration has not been confirmed."
          );
        }
  
        replaceDraft(
          createRegistrationDraft()
        );
  
        changeStep(
          CHATBOT_STEPS.GENERAL_CHAT
        );
  
        return createResult({
          registered: true,
  
          registrationResult,
  
          reply:
            registrationResult.approvalRequired
              ? "Your registration was submitted. Your account requires approval before ordering."
              : "Your wholesale customer account has been successfully registered.",
        });
  
      } catch (requestError) {
        // Clear credentials and require re-entry
        // before any registration retry.
  
        replaceDraft({
          ...draftRef.current,
  
          password: "",
  
          confirmPassword: "",
        });
  
        // A previous request might have succeeded even
        // if the response was lost. The account can be
        // recovered by attempting login.
  
        changeStep(
          CHATBOT_STEPS.REGISTER_PASSWORD
        );
  
        const message =
          requestError?.status === 409
  
            ? "Registration could not be completed because the account information conflicts with an existing record. If you already have an account, cancel registration and sign in."
  
            : "Registration could not be confirmed. If your account was created, please cancel registration and sign in. Otherwise, enter your password again to retry.";
  
        return rejectAnswer(message);
  
      } finally {
        busyRef.current = false;
  
        setBusy(false);
      }
    }
  
    // ===================================================
    // PROCESS CUSTOMER ANSWER
    // ===================================================
  
    async function answer(value) {
      if (busyRef.current) {
        return rejectAnswer(
          "Please wait while your registration is processed."
        );
      }
  
      const currentStep = stepRef.current;
  
      if (!isRegistrationStep(currentStep)) {
        return rejectAnswer(
          "Please start registration first."
        );
      }
  
      setError("");
  
      // ===============================================
      // FINAL REGISTRATION REVIEW
      // ===============================================
  
      if (
        currentStep === CHATBOT_STEPS.REGISTER_REVIEW
      ) {
        switch (cleanText(value).toLowerCase()) {
          case "confirm":
          case "yes":
            return submitRegistration();
  
          case "restart":
            return start();
  
          case "cancel":
            return cancel();
  
          case "back":
            return back();
  
          default:
            return rejectAnswer(
              "Please confirm, restart or cancel your registration."
            );
        }
      }
  
      // ===============================================
      // VALIDATE CURRENT ANSWER
      // ===============================================
  
      const validation = validateStepAnswer(
        currentStep,
  
        value,
  
        draftRef.current,
  
        {
          minimumPasswordLength,
        }
      );
  
      if (!validation.valid) {
        return rejectAnswer(
          validation.error
        );
      }
  
      const definition =
        getStepDefinition(currentStep);
  
      const nextDraft = {
        ...draftRef.current,
  
        [definition.field]:
          validation.value,
      };
  
      if (
        currentStep ===
        CHATBOT_STEPS.REGISTER_PASSWORD
      ) {
        nextDraft.confirmPassword = "";
      }
  
      replaceDraft(nextDraft);
  
      const nextStep =
        getNextRegistrationStep(
          currentStep
        );
  
      changeStep(nextStep);
  
      // ===============================================
      // PREPARE SAFE DISPLAY VALUE
      //
      // Password answers are never returned.
      // Personal answers remain in the dedicated
      // checkout conversation, not general AI history.
      // ===============================================
  
      const displayText =
        isSensitiveStep(currentStep)
  
          ? null
  
          : currentStep ===
            CHATBOT_STEPS.REGISTER_LOCATION
  
            ? "Shop location selected"
  
            : String(validation.value);
  
      // ===============================================
      // SHOW REGISTRATION SUMMARY
      // ===============================================
  
      if (
        nextStep === CHATBOT_STEPS.REGISTER_REVIEW
      ) {
        return createResult({
          displayText,
  
          registrationSummary:
            createSafeSummary(nextDraft),
  
          reply:
            "Thank you! I have collected your registration details. Please review them and confirm that I can create your wholesale customer account.",
        });
      }
  
      if (
        currentStep ===
        CHATBOT_STEPS.REGISTER_FULL_NAME
      ) {
        return createResult({
          displayText,
  
          reply:
            `Thank you, ${nextDraft.fullName}. ` +
            getStepDefinition(nextStep).question,
        });
      }
  
      return createResult({
        displayText,
      });
    }
  
    // ===================================================
    // CURRENT INPUT CONFIGURATION
    // ===================================================
  
    const definition = getStepDefinition(step);
  
    // ===================================================
    // EXPOSE REGISTRATION CONTROLLER
    // ===================================================
  
    return {
      step,
  
      summary,
  
      busy,
  
      error,
  
      isActive: isRegistrationStep(step),
  
      isSensitive: isSensitiveStep(step),
  
      question: definition.question,
  
      inputType: definition.inputType,
  
      placeholder:
        definition.placeholder || "",
  
      choices: definition.choices || [],
  
      start,
  
      answer,
  
      back,
  
      cancel,
    };
  }
  
  export { useChatbotRegistration };