package com.seventeen.chatbot_service.enums;

// =====================================================
// CHATBOT ACTION TYPE
//
// Defines supported actions returned from the
// chatbot microservice to the React frontend.
//
// The frontend must explicitly handle each
// supported action.
//
// No AI-generated arbitrary URLs or executable
// frontend code are required.
// =====================================================

public enum ChatbotActionType {

    // =================================================
    // PRODUCT NAVIGATION
    // =================================================

    BROWSE_FLAVOURS,

    VIEW_PRODUCT_DETAILS,

    VIEW_WHOLESALE_INFORMATION,

    VIEW_HOW_TO_ORDER,

    // =================================================
    // ORDER SELECTION
    // =================================================

    REVIEW_ORDER_SELECTION,

    VALIDATE_ORDER_SELECTION,

    // =================================================
    // SHOPPING CART
    //
    // Actual cart modifications must occur through
    // the existing frontend CartContext.
    // =====================================================

    ADD_TO_CART,

    UPDATE_CART_QUANTITY,

    REMOVE_FROM_CART,

    VIEW_CART,

    CLEAR_CART,

    // =================================================
    // AUTHENTICATION
    // =================================================

    LOGIN,

    REGISTER_WHOLESALE,

    // =================================================
    // CHECKOUT
    //
    // Checkout must preserve the existing customer
    // authentication, price verification, delivery
    // and payment workflow.
    // =====================================================

    PROCEED_TO_CHECKOUT,

    // =================================================
    // CUSTOMER SUPPORT
    // =================================================

    CONTACT_SUPPORT,

    // =================================================
    // CHATBOT INTERACTION
    // =================================================

    ASK_FOR_CLARIFICATION,

    RETRY,

    NONE
}