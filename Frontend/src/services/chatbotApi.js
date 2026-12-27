import {
    chatbotCheckoutRequest,
  } from "./chatbotCheckoutApi";
  
  import {
    normalizeSelectionItems,
    selectionItemsMatch,
    prepareSelectionDisplay,
    isUsableSelection,
  } from "../utils/chatbotCartUtils";
  
  // =====================================================
  // CHATBOT API CONFIGURATION
  //
  // Independent chatbot microservice:
  // http://localhost:8091
  //
  // Reuse existing chatbotCheckoutRequest configuration.
  // =====================================================
  
  export const CHATBOT_ENDPOINTS = Object.freeze({
    MESSAGE:
      "/api/public/chatbot/message",
  
    VALIDATE_SELECTION:
      "/api/public/chatbot/validate-selection",
  });
  
  export const CHATBOT_REQUEST_TIMEOUT = 60000;
  
  export const MAX_MESSAGE_LENGTH = 500;
  
  export const MAX_HISTORY_MESSAGES = 2;
  
  export const MAX_HISTORY_CONTENT_LENGTH = 250;
  
  // =====================================================
  // CREATE API ERROR
  // =====================================================
  
  function createApiError(message, code) {
    const error =
      new Error(message);
  
    error.code = code;
  
    return error;
  }
  
  // =====================================================
  // NORMALIZE LANGUAGE
  //
  // Supported backend languages:
  //
  // en - English
  // si - Sinhala
  // ta - Tamil
  // =====================================================
  
  export function normalizeChatbotLanguage(language) {
    const value = String(language ?? "")
      .trim()
      .toLowerCase()
      .replaceAll("_", "-");
  
    if (
      value === "si" ||
      value === "sinhala" ||
      value.startsWith("si-")
    ) {
      return "si";
    }
  
    if (
      value === "ta" ||
      value === "tamil" ||
      value.startsWith("ta-")
    ) {
      return "ta";
    }
  
    return "en";
  }
  
  // =====================================================
  // LIMIT CONVERSATION HISTORY CONTENT
  //
  // Avoid splitting Unicode surrogate pairs.
  //
  // Assistant messages retain their ending to preserve
  // conversational follow-up questions.
  // =====================================================
  
  function limitHistoryContent(content, role) {
    if (typeof content !== "string") {
      return "";
    }
  
    const text =
      content.trim();
  
    if (
      text.length <= MAX_HISTORY_CONTENT_LENGTH
    ) {
      return text;
    }
  
    if (role === "assistant") {
      let start =
        text.length -
        MAX_HISTORY_CONTENT_LENGTH;
  
      const code =
        text.charCodeAt(start);
  
      if (
        code >= 0xDC00 &&
        code <= 0xDFFF
      ) {
        start += 1;
      }
  
      return text.slice(start).trim();
    }
  
    let end =
      MAX_HISTORY_CONTENT_LENGTH;
  
    const code =
      text.charCodeAt(end - 1);
  
    if (
      code >= 0xD800 &&
      code <= 0xDBFF
    ) {
      end -= 1;
    }
  
    return text.slice(0, end).trim();
  }
  
  // =====================================================
  // PREPARE GENERAL CHATBOT HISTORY
  //
  // Only public general conversation messages.
  //
  // Never pass the complete checkout transcript.
  // =====================================================
  
  export function prepareChatbotHistory(history) {
    if (!Array.isArray(history)) {
      return [];
    }
  
    return history
      .filter(
        (item) =>
          item &&
  
          ["user", "assistant"].includes(
            item.role
          ) &&
  
          typeof item.content === "string" &&
  
          item.content.trim()
      )
      .slice(-MAX_HISTORY_MESSAGES)
      .map((item) => ({
        role:
          item.role,
  
        content:
          limitHistoryContent(
            item.content,
            item.role
          ),
      }))
      .filter(
        (item) =>
          item.content
      );
  }
  
  // =====================================================
  // PREPARE CHATBOT MESSAGE REQUEST
  //
  // Existing ChatbotRequest.java fields:
  //
  // message
  // history
  // cartItems
  // language
  //
  // Only product IDs, flavours and quantities are sent
  // as cart information.
  //
  // No private registration or payment data is included.
  // =====================================================
  
  export function prepareChatbotRequest({
    message,
  
    history = [],
  
    cartItems = [],
  
    language = "en",
  } = {}) {
    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      throw createApiError(
        "Please enter a valid chatbot message.",
  
        "INVALID_MESSAGE"
      );
    }
  
    const normalizedMessage =
      message.trim();
  
    if (
      normalizedMessage.length >
        MAX_MESSAGE_LENGTH
    ) {
      throw createApiError(
        `The message must contain no more than ${MAX_MESSAGE_LENGTH} characters.`,
  
        "MESSAGE_TOO_LONG"
      );
    }
  
    const normalizedCart =
      normalizeSelectionItems(
        cartItems,
        true
      );
  
    if (!normalizedCart) {
      throw createApiError(
        "The current chatbot cart contains invalid products or quantities.",
  
        "INVALID_CART"
      );
    }
  
    return {
      message:
        normalizedMessage,
  
      history:
        prepareChatbotHistory(history),
  
      cartItems:
        normalizedCart,
  
      language:
        normalizeChatbotLanguage(language),
    };
  }
  
  // =====================================================
  // SEND GENERAL CHATBOT MESSAGE
  //
  // POST /api/public/chatbot/message
  //
  // Only general conversation is handled here.
  //
  // Authentication, registration, delivery, payment and
  // order submission remain in the existing checkout API.
  // =====================================================
  
  export async function sendChatbotMessage(
    payload,
  
    {
      signal,
  
      timeout =
        CHATBOT_REQUEST_TIMEOUT,
    } = {}
  ) {
    const request =
      prepareChatbotRequest(payload);
  
    const response =
      await chatbotCheckoutRequest(
        CHATBOT_ENDPOINTS.MESSAGE,
  
        {
          method:
            "POST",
  
          body:
            request,
  
          signal,
  
          timeout,
        }
      );
  
    // ===============================================
    // VALIDATE GENERAL RESPONSE
    // ===============================================
  
    if (
      !response ||
      typeof response !== "object" ||
      response.success !== true
    ) {
      throw createApiError(
        "The chatbot returned an unsuccessful response.",
  
        "INVALID_CHATBOT_RESPONSE"
      );
    }
  
    if (
      typeof response.reply !== "string" ||
      !response.reply.trim()
    ) {
      throw createApiError(
        "The chatbot returned an empty reply.",
  
        "EMPTY_CHATBOT_REPLY"
      );
    }
  
    return {
      success:
        true,
  
      reply:
        response.reply.trim(),
  
      intent:
        response.intent || "",
  
      source:
        response.source || "",
  
      aiUsed:
        response.aiUsed === true,
  
      fallbackUsed:
        response.fallbackUsed === true,
  
      model:
        response.model ?? null,
  
      orderSelection:
        response.orderSelection ?? null,
  
      actions:
        Array.isArray(response.actions)
  
          ? response.actions.filter(
              (action) =>
                action &&
                typeof action.type === "string"
            )
  
          : [],
  
      suggestedQuestions:
        Array.isArray(
          response.suggestedQuestions
        )
  
          ? response.suggestedQuestions.filter(
              (question) =>
                typeof question === "string" &&
  
                question.trim() &&
  
                question.trim().length <=
                  MAX_MESSAGE_LENGTH
            )
  
          : [],
  
      timestamp:
        response.timestamp ?? null,
    };
  }
  
  // =====================================================
  // VALIDATE COMPLETE CHATBOT PRODUCT SELECTION
  //
  // POST /api/public/chatbot/validate-selection
  //
  // Verified request structure:
  //
  // {
  //   items: [
  //     {
  //       productId: "2l-tub",
  //       flavour: "Vanilla",
  //       quantity: 5
  //     }
  //   ]
  // }
  //
  // Verified response fields:
  //
  // valid
  // minimumsMet
  // minimumQuantity
  // items
  // itemCount
  // totalQuantity
  // totalAmount
  // currency
  // message
  // errors
  // warnings
  //
  // A selection may be valid while minimumsMet is false.
  // Such a selection must be retained in the cart.
  // =====================================================
  
  export async function validateChatbotSelection(
    items,
  
    {
      signal,
  
      timeout =
        CHATBOT_REQUEST_TIMEOUT,
    } = {}
  ) {
    const normalizedItems =
      normalizeSelectionItems(items);
  
    if (!normalizedItems) {
      throw createApiError(
        "The product selection contains invalid items.",
  
        "INVALID_SELECTION"
      );
    }
  
    const response =
      await chatbotCheckoutRequest(
        CHATBOT_ENDPOINTS.VALIDATE_SELECTION,
  
        {
          method:
            "POST",
  
          body: {
            items:
              normalizedItems,
          },
  
          signal,
  
          timeout,
        }
      );
  
    // ===============================================
    // VERIFY DIRECT BACKEND RESPONSE
    //
    // The actual tested endpoint returns the selection
    // directly, without a success wrapper.
    // ===============================================
  
    if (
      !response ||
      typeof response !== "object" ||
      !Array.isArray(response.items)
    ) {
      throw createApiError(
        "The backend returned an invalid selection response.",
  
        "INVALID_SELECTION_RESPONSE"
      );
    }
  
    if (
      !isUsableSelection(response)
    ) {
      const backendErrors =
        Array.isArray(response.errors)
  
          ? response.errors.filter(
              (error) =>
                typeof error === "string" &&
                error.trim()
            )
  
          : [];
  
      throw createApiError(
        backendErrors[0] ||
  
        "The requested product selection could not be validated.",
  
        "SELECTION_VALIDATION_FAILED"
      );
    }
  
    // ===============================================
    // VERIFY EVERY REQUESTED PRODUCT IS PRESENT
    //
    // Prevent accepting a partially validated cart.
    // ===============================================
  
    if (
      !selectionItemsMatch(
        normalizedItems,
        response.items
      )
    ) {
      throw createApiError(
        "The validated cart does not match the requested product selection.",
  
        "SELECTION_MISMATCH"
      );
    }
  
    // ===============================================
    // PREPARE SAFE DISPLAY RESPONSE
    // ===============================================
  
    const selection =
      prepareSelectionDisplay(response);
  
    if (!isUsableSelection(selection)) {
      throw createApiError(
        "Unable to prepare the validated product selection.",
  
        "INVALID_SELECTION_DISPLAY"
      );
    }
  
    return selection;
  }
  
  // =====================================================
  // CREATE API INSTANCE
  //
  // Allows useChatbot to use the real API or a test API.
  // =====================================================
  
  export function createChatbotApi() {
    return {
      sendMessage:
        sendChatbotMessage,
  
      validateSelection:
        validateChatbotSelection,
    };
  }
  
  // =====================================================
  // DEFAULT API EXPORT
  // =====================================================
  
  const chatbotApi =
    createChatbotApi();
  
  export default chatbotApi;