package com.seventeen.chatbot_service.enums;

// =====================================================
// CHATBOT INTENT
//
// Defines customer intentions supported by the
// Seventeen Ice Cream hybrid chatbot.
//
// Recognized business-related intentions should
// primarily use rule-based processing and verified
// factory backend data.
//
// Ollama is used when natural-language assistance
// is required.
// =====================================================

public enum ChatbotIntent {

    // =================================================
    // GENERAL CONVERSATION
    // =================================================

    GREETING,

    THANK_YOU,

    GOODBYE,

    HELP,

    GENERAL_QUESTION,

    // =================================================
    // PRODUCT INFORMATION
    // =================================================

    BROWSE_PRODUCTS,

    PRODUCT_INFORMATION,

    PRODUCT_FLAVOURS,

    PRODUCT_PRICE,

    PRODUCT_AVAILABILITY,

    PRODUCT_RECOMMENDATION,

    // =================================================
    // WHOLESALE INFORMATION
    // =================================================

    WHOLESALE_INFORMATION,

    WHOLESALE_MINIMUM_QUANTITY,

    HOW_TO_ORDER,

    DELIVERY_INFORMATION,

    PAYMENT_METHODS,

    CONTACT_INFORMATION,

    BUSINESS_HOURS,

    // =================================================
    // ORDER SELECTION
    // =================================================

    CREATE_ORDER_SELECTION,

    CALCULATE_ORDER_TOTAL,

    VALIDATE_ORDER_SELECTION,

    // =================================================
    // SHOPPING CART
    // =================================================

    ADD_TO_CART,

    UPDATE_CART_QUANTITY,

    REMOVE_FROM_CART,

    VIEW_CART,

    CLEAR_CART,

    // =================================================
    // CHECKOUT AND AUTHENTICATION
    // =================================================

    CHECKOUT,

    PLACE_ORDER,

    LOGIN_REQUIRED,

    REGISTER_WHOLESALE,

    ORDER_STATUS,

    // =================================================
    // AI AND FALLBACK RESPONSES
    // =================================================

    AI_ASSISTANCE,

    OUT_OF_SCOPE,

    UNKNOWN
}