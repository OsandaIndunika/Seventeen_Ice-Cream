package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.client.FactoryBackendClient.FactoryBackendException;
import com.seventeen.chatbot_service.client.FactoryBackendClient.WholesalePriceRecord;

import com.seventeen.chatbot_service.dto.ChatbotAction;
import com.seventeen.chatbot_service.dto.ChatbotOrderItem;
import com.seventeen.chatbot_service.dto.ChatbotRequest;
import com.seventeen.chatbot_service.dto.ChatbotResponse;
import com.seventeen.chatbot_service.dto.OrderSelectionRequest;
import com.seventeen.chatbot_service.dto.OrderSelectionResponse;

import com.seventeen.chatbot_service.enums.ChatbotIntent;

import java.math.BigDecimal;

import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

// =====================================================
// RULE-BASED CHATBOT SERVICE
//
// Responsibilities:
//
// - Verified wholesale catalogue information.
// - Product, size and flavour enquiries.
// - Catalogue and physical stock differentiation.
// - Alternative catalogue recommendations.
// - New product selection and subtotal calculation.
// - Conversational cart addition support.
// - Read-only existing cart calculations.
// - Wholesale minimum quantity validation.
// - Event-related product selection guidance.
// - Payment preference recognition.
// - Payment method information.
// - Registration and authentication guidance.
// - Delivery information.
// - Conversational checkout guidance.
//
// IMPORTANT CART CONTRACT:
//
// CREATE_ORDER_SELECTION and ADD_TO_CART:
//
// Return only newly requested product quantities.
//
// CALCULATE_ORDER_TOTAL, VALIDATE_ORDER_SELECTION,
// VIEW_CART, CHECKOUT and PLACE_ORDER:
//
// Do not return existing items as a new orderSelection.
//
// The frontend maintains and merges the conversational
// cart and validates it through /validate-selection.
//
// This service does not invoke Ollama or create orders.
// =====================================================

@Service
public class RuleBasedChatbotService {

    // =====================================================
    // EXISTING DISPLAY LIMITS
    // =====================================================

    private static final int MAX_DISPLAYED_PRODUCTS = 12;

    private static final int MAX_DISPLAYED_ALTERNATIVES = 12;

    // =====================================================
    // NEW: CONVERSATIONAL CART COMMANDS
    //
    // These commands are processed locally by the
    // existing ChatbotWidget and useChatbot frontend.
    //
    // No new ChatbotAction types are required.
    // =====================================================

    private static final String SHOW_CHATBOT_CART =
            "Show my cart";

    private static final String CLEAR_CHATBOT_CART =
            "Clear my cart";

    // =====================================================
    // SUPPORTED WHOLESALE PAYMENT METHODS
    // =====================================================

    private enum PaymentMethod {

        CASH("Cash"),

        BANK_TRANSFER("Bank Transfer"),

        CHEQUE("Cheque"),

        CREDIT("Credit");

        private final String label;

        PaymentMethod(String label) {

            this.label = label;
        }

        public String label() {

            return label;
        }
    }

    private static final List<PaymentMethod>
            SUPPORTED_PAYMENT_METHODS =
            List.of(

                    PaymentMethod.CASH,

                    PaymentMethod.BANK_TRANSFER,

                    PaymentMethod.CHEQUE,

                    PaymentMethod.CREDIT
            );

    // =====================================================
    // UNSUPPORTED PAYMENT METHODS
    // =====================================================

    private static final Pattern UNSUPPORTED_PAYMENT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "cash\\s+on\\s+delivery|"

                            + "cod|"

                            + "credit\\s+cards?|"

                            + "debit\\s+cards?|"

                            + "cards?|"

                            + "paypal|"

                            + "stripe|"

                            + "google\\s+pay|"

                            + "apple\\s+pay|"

                            + "cryptocurrency|"

                            + "bitcoin"

                            + ")\\b"
            );

    // =====================================================
    // RECOGNIZED EVENT PURPOSE EXPRESSIONS
    // =====================================================

    private static final String EVENT_PURPOSE_EXPRESSION =
            "(?:"

                    + "birthday\\s+party|"

                    + "birthday\\s+celebration|"

                    + "birthday|"

                    + "wedding\\s+reception|"

                    + "wedding\\s+ceremony|"

                    + "wedding\\s+party|"

                    + "wedding|"

                    + "anniversary\\s+celebration|"

                    + "anniversary\\s+party|"

                    + "anniversary|"

                    + "family\\s+gathering|"

                    + "family\\s+celebration|"

                    + "family\\s+party|"

                    + "family\\s+event|"

                    + "school\\s+event|"

                    + "school\\s+party|"

                    + "office\\s+event|"

                    + "office\\s+party|"

                    + "corporate\\s+event|"

                    + "corporate\\s+party|"

                    + "special\\s+occasion|"

                    + "small\\s+gathering|"

                    + "large\\s+gathering|"

                    + "festival|"

                    + "celebration|"

                    + "gathering|"

                    + "party|"

                    + "event"

                    + ")";

    // =====================================================
    // RECOGNIZED GUEST COUNT EXPRESSIONS
    // =====================================================

    private static final String GUEST_CONTEXT_EXPRESSION =
            "(?:about\\s+|around\\s+|approximately\\s+)?"

                    + "[0-9]+\\s+"

                    + "(?:"

                    + "guests?|"

                    + "people|"

                    + "persons?|"

                    + "children|"

                    + "kids|"

                    + "adults?|"

                    + "participants?|"

                    + "attendees?"

                    + ")";

    // =====================================================
    // TRAILING EVENT PURPOSE
    //
    // Used only for payment preference recognition.
    // =====================================================

    private static final Pattern TRAILING_EVENT_PURPOSE_PATTERN =
            Pattern.compile(

                    "\\s+for\\s+"

                            + "(?:"

                            + "(?:(?:"

                            + "a|an|the|my|our|your|"

                            + "his|her|their|this|next"

                            + ")\\s+)?"

                            + EVENT_PURPOSE_EXPRESSION

                            + "(?:\\s+(?:for|with)\\s+"

                            + GUEST_CONTEXT_EXPRESSION

                            + ")?"

                            + "|"

                            + GUEST_CONTEXT_EXPRESSION

                            + ")\\s*$"
            );

    // =====================================================
    // EXPLICIT ORDER PAYMENT PREFERENCE
    // =====================================================

    private static final Pattern ORDER_PAYMENT_PREFERENCE_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "pay\\s+"

                            + "(?:(?:by|with|using|via|in)\\s+)?"

                            + "|"

                            + "(?:with\\s+)?payment\\s+"

                            + "(?:by|with|using|via|in)\\s+"

                            + "|"

                            + "payment\\s+(?:method|option)\\s+"

                            + "(?:is\\s+)?"

                            + ")"

                            + "(cash|bank\\s+transfer|cheque|check|credit)"

                            + "(?:\\s+payment)?"

                            + "(?:\\s+please)?"

                            + "\\s*$"
            );

    // =====================================================
    // PHYSICAL STOCK SHORTAGE EXPRESSIONS
    // =====================================================

    private static final Pattern STOCK_SHORTAGE_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "out\\s+of\\s+stock|"

                            + "sold\\s+out|"

                            + "not\\s+"

                            + "(?:(?:currently|now)\\s+)?"

                            + "(?:available|in\\s+stock)|"

                            + "no\\s+longer\\s+"

                            + "(?:available|in\\s+stock)|"

                            + "unavailable|"

                            + "stock\\s+shortage|"

                            + "stock\\s+shortages|"

                            + "no\\s+stock"

                            + ")\\b"
            );

    // =====================================================
    // STOCK SHORTAGE REASON EXPRESSIONS
    // =====================================================

    private static final Pattern STOCK_REASON_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "why|"

                            + "reason|"

                            + "reasons|"

                            + "cause|"

                            + "caused|"

                            + "what\\s+happened|"

                            + "how\\s+come"

                            + ")\\b"
            );

    // =====================================================
    // GENERAL WHOLESALE PRICE REQUEST
    // =====================================================

    private static final Pattern GENERAL_PRICE_REQUEST_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "what are|"

                            + "what is|"

                            + "show me|"

                            + "show|"

                            + "tell me|"

                            + "give me|"

                            + "list"

                            + ")?\\s*"

                            + "(?:(?:"

                            + "the|your|all|current|"

                            + "available|wholesale|product|products"

                            + ")\\s+)*"

                            + "prices?(?:\\s+list)?"

                            + "(?:\\s+please)?$"
            );

    // =====================================================
    // GENERAL PRODUCT BROWSING
    // =====================================================

    private static final Pattern GENERAL_BROWSE_REQUEST_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "show me|"

                            + "show|"

                            + "browse|"

                            + "list|"

                            + "tell me|"

                            + "give me|"

                            + "what are|"

                            + "what|"

                            + "which"

                            + ")?\\s*"

                            + "(?:(?:"

                            + "the|your|our|all|some|"

                            + "current|available|wholesale"

                            + ")\\s+)*"

                            + "(?:"

                            + "ice cream(?:\\s+products?)?|"

                            + "products?|"

                            + "product catalogue|"

                            + "product catalog|"

                            + "catalogue|"

                            + "catalog|"

                            + "collection"

                            + ")"

                            + "(?:\\s+(?:"

                            + "are available|"

                            + "is available|"

                            + "do you have|"

                            + "available|"

                            + "please"

                            + "))*$"
            );

    // =====================================================
    // GENERAL FLAVOUR REQUEST
    // =====================================================

    private static final Pattern GENERAL_FLAVOUR_REQUEST_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "what are|"

                            + "what|"

                            + "which|"

                            + "show me|"

                            + "show|"

                            + "browse|"

                            + "list|"

                            + "tell me|"

                            + "give me"

                            + ")?\\s*"

                            + "(?:(?:"

                            + "the|your|our|all|some|"

                            + "current|available|wholesale|ice cream"

                            + ")\\s+)*"

                            + "(?:flavours?|flavors?)"

                            + "(?:\\s+(?:"

                            + "are available|"

                            + "is available|"

                            + "do you have|"

                            + "available|"

                            + "options|"

                            + "please"

                            + "))*$"
            );

    // =====================================================
    // GENERAL PRODUCT RECOMMENDATION
    // =====================================================

    private static final Pattern GENERAL_RECOMMENDATION_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can you|could you|would you)\\s+)?"

                            + "(?:"

                            + "recommend|"

                            + "suggest|"

                            + "show me|"

                            + "give me"

                            + ")\\s+"

                            + "(?:(?:"

                            + "me|some|a|an|the|your|"

                            + "best|suitable|available|current|wholesale"

                            + ")\\s+)*"

                            + "(?:"

                            + "ice cream(?:\\s+products?)?|"

                            + "products?|"

                            + "flavours?|"

                            + "flavors?|"

                            + "options"

                            + ")"

                            + "(?:\\s+please)?$"
            );

    // =====================================================
    // PRODUCT CATEGORY RECOGNITION FOR ALTERNATIVES
    // =====================================================

    private static final Pattern PRODUCT_CATEGORY_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "cups?|"

                            + "tubs?|"

                            + "bags?|"

                            + "packets?|"

                            + "popsicles?|"

                            + "cones?|"

                            + "sticks?|"

                            + "bars?|"

                            + "packs?|"

                            + "drinks?|"

                            + "bottles?"

                            + ")\\b"
            );

    // =====================================================
    // EXPLICIT PRODUCT SIZE RECOGNITION
    // =====================================================

    private static final Pattern PRODUCT_SIZE_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{N}.,])"

                            + "[0-9]+(?:\\.[0-9]+)?"

                            + "\\s*"

                            + "(?:"

                            + "millilitres?|"

                            + "milliliters?|"

                            + "ml|"

                            + "litres?|"

                            + "liters?|"

                            + "l"

                            + ")"

                            + "(?![\\p{L}\\p{N}])"
            );

    // =====================================================
    // PRODUCT ID DISPLAY SIZE
    // =====================================================

    private static final Pattern DISPLAY_VOLUME_PATTERN =
            Pattern.compile(

                    "^([0-9]+(?:\\.[0-9]+)?)(ml|l)$"
            );

    // =====================================================
    // NEW: READ-ONLY CART TOTAL REQUEST
    //
    // Examples:
    //
    // What is my cart total?
    // Calculate my current cart.
    // Show my order subtotal.
    // How much is my cart?
    //
    // These requests must not create new products.
    // =====================================================

    private static final Pattern CURRENT_CART_TOTAL_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "what\\s+is\\s+the\\s+total|"

                            + "what\\s+is\\s+my\\s+total|"

                            + "what\\s+is\\s+the\\s+subtotal|"

                            + "what\\s+is\\s+my\\s+subtotal|"

                            + "how\\s+much\\s+is\\s+the\\s+total|"

                            + "how\\s+much\\s+is\\s+my\\s+total|"

                            + "calculate\\s+the\\s+total|"

                            + "calculate\\s+my\\s+total|"

                            + "show\\s+me\\s+the\\s+total|"

                            + "show\\s+me\\s+my\\s+total|"

                            + "show\\s+the\\s+total|"

                            + "show\\s+my\\s+total|"

                            + "total|"

                            + "subtotal"

                            + ")"

                            + "(?:\\s+please)?$"
            );

    // =====================================================
    // INTERNAL ALTERNATIVE CATALOGUE RESULT
    // =====================================================

    private record CatalogueAlternatives(

            List<WholesalePriceRecord> records,

            boolean differentSize

    ) {
    }

    // =====================================================
    // EXISTING ORDER SERVICE
    // =====================================================

    private final ChatbotOrderService orderService;

    public RuleBasedChatbotService(
            ChatbotOrderService orderService
    ) {

        this.orderService = orderService;
    }

    // =====================================================
    // PROCESS RECOGNIZED CUSTOMER INTENT
    //
    // Existing public method signature preserved.
    // =====================================================

    public Optional<ChatbotResponse> handle(

            ChatbotRequest request,

            ChatbotIntent intent

    ) {

        if (

                request == null

                ||

                intent == null

                ||

                intent == ChatbotIntent.UNKNOWN

                ||

                intent == ChatbotIntent.GENERAL_QUESTION

                ||

                intent == ChatbotIntent.AI_ASSISTANCE

        ) {

            return Optional.empty();
        }

        ChatbotResponse response =
                switch (intent) {

                    // =====================================
                    // GENERAL CONVERSATION
                    // =====================================

                    case GREETING ->
                            greeting();

                    case THANK_YOU ->

                            ChatbotResponse.ruleBased(

                                    "You're welcome! Please let me know "

                                            + "if you need any assistance "

                                            + "with your ice cream order.",

                                    intent
                            );

                    case GOODBYE ->

                            ChatbotResponse.ruleBased(

                                    "Thank you for visiting Seventeen Ice Cream. "

                                            + "Have a wonderful day!",

                                    intent
                            );

                    case HELP ->
                            help();

                    // =====================================
                    // PRODUCT INFORMATION
                    // =====================================

                    case BROWSE_PRODUCTS,

                         PRODUCT_INFORMATION,

                         PRODUCT_FLAVOURS,

                         PRODUCT_PRICE,

                         PRODUCT_AVAILABILITY,

                         PRODUCT_RECOMMENDATION ->

                            catalogueResponse(

                                    request,

                                    intent
                            );

                    // =====================================
                    // WHOLESALE BUSINESS INFORMATION
                    // =====================================

                    case WHOLESALE_INFORMATION ->
                            wholesaleInformation();

                    case WHOLESALE_MINIMUM_QUANTITY ->
                            wholesaleMinimum();

                    case HOW_TO_ORDER ->
                            howToOrder();

                    // =====================================
                    // PAYMENT METHOD INFORMATION
                    // =====================================

                    case PAYMENT_METHODS ->
                            paymentMethods(request);

                    // =====================================
                    // DELIVERY AND CONTACT INFORMATION
                    // =====================================

                    case DELIVERY_INFORMATION ->
                            deliveryInformation();

                    case CONTACT_INFORMATION ->
                            contactInformation();

                    case BUSINESS_HOURS ->

                            ChatbotResponse.ruleBased(

                                    "I do not have verified company "

                                            + "opening hours available. "

                                            + "Please confirm the current "

                                            + "business hours with "

                                            + "Sathutu Sina Dairies.",

                                    intent
                            );

                    // =====================================
                    // NEW PRODUCT SELECTION
                    //
                    // Only these explicit product
                    // selection intentions return new
                    // additive orderSelection data.
                    // =====================================

                    case CREATE_ORDER_SELECTION,

                         ADD_TO_CART ->

                            prepareOrder(

                                    request,

                                    intent
                            );

                    // =====================================
                    // READ-ONLY CALCULATION AND VALIDATION
                    // =====================================

                    case CALCULATE_ORDER_TOTAL,

                         VALIDATE_ORDER_SELECTION ->

                            calculateOrValidate(

                                    request,

                                    intent
                            );

                    // =====================================
                    // CART MANAGEMENT
                    // =====================================

                    case VIEW_CART ->
                            viewCart(request);

                    case CLEAR_CART ->
                            clearCart();

                    case UPDATE_CART_QUANTITY ->

                            updateCartQuantity(request);

                    case REMOVE_FROM_CART ->

                            removeFromCart(request);

                    // =====================================
                    // CHECKOUT
                    //
                    // Existing cart verification only.
                    //
                    // Never duplicate existing items
                    // through orderSelection.
                    // =====================================

                    case CHECKOUT,

                         PLACE_ORDER ->

                            checkout(

                                    request,

                                    intent
                            );

                    // =====================================
                    // AUTHENTICATION AND REGISTRATION
                    // =====================================

                    case LOGIN_REQUIRED ->
                            login();

                    case REGISTER_WHOLESALE ->
                            registerWholesale();

                    case ORDER_STATUS ->
                            orderStatus();

                    // =====================================
                    // OUT-OF-SCOPE REQUESTS
                    // =====================================

                    case OUT_OF_SCOPE ->

                            ChatbotResponse.ruleBased(

                                    "I can assist with Seventeen Ice Cream "

                                            + "products and wholesale ordering. "

                                            + "Private factory management and "

                                            + "employee information are not available "

                                            + "through this public chatbot.",

                                    intent
                            );

                    // =====================================
                    // DEFAULT RESPONSE
                    // =====================================

                    default ->

                            ChatbotResponse.ruleBased(

                                    "Please tell me how I can help you "

                                            + "with your ice cream order.",

                                    ChatbotIntent.UNKNOWN
                            );
                };

        return Optional.of(response);
    }

    // =====================================================
    // GREETING RESPONSE
    // =====================================================

    private ChatbotResponse greeting() {

        return ChatbotResponse.ruleBased(

                """
                Hello! Welcome to Seventeen Ice Cream by Sathutu Sina Dairies. 🍦

                I can help you explore our products, check current wholesale prices, register your business and place wholesale orders.

                Tell me which products, flavours and quantities you would like to order.
                """.strip(),

                ChatbotIntent.GREETING,

                null,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.howToOrder()
                ),

                List.of(

                        "Show me available ice cream products.",

                        "What are the wholesale prices?",

                        "How do I place an order?",

                        "What payment methods are available?"
                )
        );
    }

    // =====================================================
    // UPDATED CHATBOT HELP
    // =====================================================

    private ChatbotResponse help() {

        return withActions(

                """
                I can help you with:

                • Ice cream products, sizes and flavours.
                • Current wholesale prices.
                • Finding alternative catalogue products.
                • Selecting products and quantities.
                • Adding products to your conversational cart.
                • Viewing your conversational cart.
                • Calculating your order subtotal.
                • Wholesale minimum quantities.
                • Conversational wholesale registration.
                • Signing in to your wholesale account.
                • Collecting delivery information.
                • Selecting an available payment method.
                • Reviewing and confirming your order.

                Supported payment methods are:
                """.strip()

                        + "\n\n"

                        + buildPaymentMethodList()

                        + """


                        For example, you can say:

                        Show me chocolate tubs.

                        I want 10 chocolate 1 litre tubs.

                        I want 5 Vanilla 2L ice cream tubs.

                        Add 3 Chocolate 2L ice cream tubs.

                        Add another 2 Chocolate 2L ice cream tubs.

                        Show my cart.

                        Clear my cart.

                        I want 20 vanilla cups and 15 chocolate cups and pay by cheque.

                        I want 30 vanilla cups for a birthday party.

                        I want 30 vanilla cups and pay by cash for a wedding.

                        You can continue adding products before checkout.

                        After reviewing your complete selection, choose Confirm & Continue to Order. I will guide you through the remaining checkout questions.
                        """,

                ChatbotIntent.HELP,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.howToOrder()
                )
        );
    }

    // =====================================================
    // PRODUCT CATALOGUE RESPONSE
    //
    // Existing verified catalogue processing preserved.
    // =====================================================

    private ChatbotResponse catalogueResponse(

            ChatbotRequest request,

            ChatbotIntent intent

    ) {

        String message =
                normalizeMessage(request.message());

        boolean availabilityQuestion =
                isAvailabilityQuestion(

                        message,

                        intent
                );

        List<WholesalePriceRecord> catalogue;

        try {

            catalogue =
                    orderService.getWholesalePrices();

        } catch (FactoryBackendException exception) {

            return catalogueUnavailable(intent);
        }

        if (catalogue == null) {

            return catalogueUnavailable(intent);
        }

        catalogue =
                catalogue.stream()

                        .filter(
                                this::isDisplayableCatalogueRecord
                        )

                        .toList();

        if (catalogue.isEmpty()) {

            String reply =

                    "There are currently no verified wholesale "

                            + "catalogue entries available to display. "

                            + "Please try again shortly or browse "

                            + "our Flavours page.";

            if (availabilityQuestion) {

                reply +=

                        "\n\nI cannot determine physical stock "

                                + "availability from an empty catalogue.";
            }

            return withActions(

                    reply,

                    intent,

                    List.of(
                            ChatbotAction.browseFlavours()
                    )
            );
        }

        boolean generalRequest =
                isGeneralCatalogueRequest(

                        message,

                        intent
                );

        List<WholesalePriceRecord> matches =

                generalRequest

                        ? catalogue

                        : orderService.findCatalogueMatches(

                                request.message(),

                                catalogue
                        );

        // ===============================================
        // NO EXACT MATCH
        //
        // Never return unrelated catalogue products as
        // exact matches.
        // ===============================================

        if (

                matches == null

                ||

                matches.isEmpty()

        ) {

            return noMatchingCatalogueResponse(

                    request,

                    intent,

                    catalogue,

                    availabilityQuestion
            );
        }

        StringBuilder reply =
                new StringBuilder();

        if (availabilityQuestion) {

            appendStockQuestionIntroduction(

                    reply,

                    message
            );

            reply.append(

                    "The following products are listed "

                            + "in our current wholesale catalogue:\n\n"
            );

        } else if (

                intent == ChatbotIntent.PRODUCT_RECOMMENDATION

        ) {

            reply.append(

                    "Here are some current wholesale catalogue "

                            + "options for your request:\n\n"
            );

        } else if (

                generalRequest

                &&

                intent == ChatbotIntent.PRODUCT_FLAVOURS

        ) {

            reply.append(

                    "Here are the product and flavour options "

                            + "listed in our current wholesale catalogue:\n\n"
            );

        } else if (generalRequest) {

            reply.append(

                    "Here are our current wholesale catalogue prices:\n\n"
            );

        } else {

            reply.append(

                    "Here are the matching current wholesale "

                            + "catalogue prices:\n\n"
            );
        }

        appendCatalogueEntries(

                reply,

                matches,

                MAX_DISPLAYED_PRODUCTS
        );

        if (availabilityQuestion) {

            reply.append(

                    "\n\nThese catalogue entries confirm the "

                            + "listed products and wholesale prices, "

                            + "not their current physical stock levels."
            );

            reply.append(

                    "\n\nActual physical stock and delivery "

                            + "availability must be verified "

                            + "during checkout."
            );
        }

        reply.append(

                "\n\nPlease tell me the exact product, "

                        + "size, flavour and quantity you want to order."
        );

        // ===============================================
        // Catalogue enquiries never return orderSelection.
        // ===============================================

        return withActions(

                reply.toString(),

                intent,

                List.of(
                        ChatbotAction.browseFlavours()
                )
        );
    }

    // =====================================================
    // STOCK QUESTION INTRODUCTION
    // =====================================================

    private void appendStockQuestionIntroduction(

            StringBuilder reply,

            String normalizedMessage

    ) {

        boolean shortageQuestion =
                isStockShortageQuestion(
                        normalizedMessage
                );

        boolean reasonQuestion =
                isStockReasonQuestion(
                        normalizedMessage
                );

        if (

                shortageQuestion

                &&

                reasonQuestion

        ) {

            reply.append(

                    "I can check our current wholesale catalogue, "

                            + "but I cannot confirm that the requested "

                            + "products are physically out of stock."
            );

            reply.append(

                    "\n\nI do not have verified information about "

                            + "the reason for a possible stock shortage. "

                            + "Catalogue information alone cannot "

                            + "determine the cause of a shortage.\n\n"
            );

            return;
        }

        if (shortageQuestion) {

            reply.append(

                    "I cannot confirm whether the requested "

                            + "products are currently sold out "

                            + "or physically out of stock."
            );

            reply.append(

                    "\n\nI can check whether matching products "

                            + "are listed in our wholesale catalogue.\n\n"
            );

            return;
        }

        if (reasonQuestion) {

            reply.append(

                    "I can check current wholesale catalogue "

                            + "information, but I do not have "

                            + "verified information about the "

                            + "reason for a product's physical "

                            + "stock condition.\n\n"
            );

            return;
        }

        reply.append(

                "I can check which matching products are "

                        + "listed in our wholesale catalogue. "

                        + "Current physical stock is verified "

                        + "separately during checkout.\n\n"
        );
    }

    // =====================================================
    // DETECT POSSIBLE STOCK SHORTAGE
    // =====================================================

    private boolean isStockShortageQuestion(
            String normalizedMessage
    ) {

        return normalizedMessage != null

                &&

                !normalizedMessage.isBlank()

                &&

                STOCK_SHORTAGE_PATTERN

                        .matcher(normalizedMessage)

                        .find();
    }

    // =====================================================
    // DETECT STOCK SHORTAGE REASON REQUEST
    // =====================================================

    private boolean isStockReasonQuestion(
            String normalizedMessage
    ) {

        return normalizedMessage != null

                &&

                !normalizedMessage.isBlank()

                &&

                STOCK_REASON_PATTERN

                        .matcher(normalizedMessage)

                        .find();
    }

    // =====================================================
    // CHECK DISPLAYABLE CATALOGUE RECORD
    // =====================================================

    private boolean isDisplayableCatalogueRecord(
            WholesalePriceRecord record
    ) {

        return record != null

                && !Boolean.FALSE.equals(record.active())

                && record.productId() != null

                && !record.productId().isBlank()

                && record.flavour() != null

                && !record.flavour().isBlank()

                && record.unitPrice() != null

                && record.unitPrice().signum() > 0;
    }

    // =====================================================
    // IDENTIFY GENERAL CATALOGUE REQUEST
    // =====================================================

    private boolean isGeneralCatalogueRequest(

            String message,

            ChatbotIntent intent

    ) {

        if (

                message == null

                ||

                message.isBlank()

        ) {

            return false;
        }

        if (

                GENERAL_BROWSE_REQUEST_PATTERN

                        .matcher(message)

                        .matches()

                ||

                message.equals("what do you sell")

                ||

                message.equals("what products do you sell")

                ||

                message.equals(
                        "what ice cream products do you sell"
                )

                ||

                message.equals(
                        "browse ice cream collection"
                )

        ) {

            return true;
        }

        if (

                GENERAL_PRICE_REQUEST_PATTERN

                        .matcher(message)

                        .matches()

        ) {

            return true;
        }

        if (

                GENERAL_FLAVOUR_REQUEST_PATTERN

                        .matcher(message)

                        .matches()

        ) {

            return true;
        }

        if (

                intent == ChatbotIntent.PRODUCT_RECOMMENDATION

        ) {

            return GENERAL_RECOMMENDATION_PATTERN

                            .matcher(message)

                            .matches()

                    ||

                    message.equals(
                            "what do you recommend"
                    )

                    ||

                    message.equals(
                            "what should i buy"
                    )

                    ||

                    message.equals(
                            "what products do you recommend"
                    )

                    ||

                    message.equals(
                            "which products do you recommend"
                    );
        }

        return false;
    }

    // =====================================================
    // AVAILABILITY QUESTION DETECTION
    // =====================================================

    private boolean isAvailabilityQuestion(

            String message,

            ChatbotIntent intent

    ) {

        if (

                intent == ChatbotIntent.PRODUCT_AVAILABILITY

        ) {

            return true;
        }

        if (

                intent != ChatbotIntent.PRODUCT_INFORMATION

        ) {

            return false;
        }

        return containsPhrase(message, "available")

                || containsPhrase(message, "availability")

                || containsPhrase(message, "in stock")

                || containsPhrase(message, "out of stock")

                || containsPhrase(message, "sold out")

                || containsPhrase(message, "do you have")

                || containsPhrase(message, "do you still have")

                || containsPhrase(message, "have you got")

                || containsPhrase(message, "have you still got")

                || containsPhrase(message, "currently available")

                || isStockShortageQuestion(message);
    }

    // =====================================================
    // NO MATCHING CATALOGUE RESPONSE
    // =====================================================

    private ChatbotResponse noMatchingCatalogueResponse(

            ChatbotRequest request,

            ChatbotIntent intent,

            List<WholesalePriceRecord> catalogue,

            boolean availabilityQuestion

    ) {

        String message =
                normalizeMessage(request.message());

        StringBuilder reply =
                new StringBuilder(

                        "I could not find an exact match for your "

                                + "requested product, size or flavour "

                                + "in our current wholesale catalogue."
                );

        if (availabilityQuestion) {

            if (isStockShortageQuestion(message)) {

                reply.append(

                        "\n\nThis does not establish whether the "

                                + "requested product is physically "

                                + "out of stock."
                );

            } else {

                reply.append(

                        "\n\nI cannot confirm physical stock "

                                + "availability for the requested "

                                + "product from the wholesale catalogue."
                );
            }

            if (isStockReasonQuestion(message)) {

                reply.append(

                        "\n\nI also do not have verified information "

                                + "about why the requested product "

                                + "is not listed or whether there "

                                + "is a stock shortage."
                );
            }
        }

        CatalogueAlternatives alternatives =
                findCatalogueAlternatives(

                        request.message(),

                        catalogue
                );

        if (!alternatives.records().isEmpty()) {

            if (alternatives.differentSize()) {

                reply.append(

                        "\n\nI could not find the requested size "

                                + "for this product type. "

                                + "Here are other sizes and flavours "

                                + "listed for the same product type:\n\n"
                );

            } else {

                reply.append(

                        "\n\nHere are catalogue options for the "

                                + "requested product type and size "

                                + "that you may consider instead:\n\n"
                );
            }

            appendCatalogueEntries(

                    reply,

                    alternatives.records(),

                    MAX_DISPLAYED_ALTERNATIVES
            );

            reply.append(

                    "\n\nPlease choose one of these catalogue "

                            + "options, or specify another product, "

                            + "size and flavour."
            );

            reply.append(

                    "\n\nNo alternative product has been "

                            + "automatically selected or added "

                            + "to your order."
            );

        } else {

            reply.append(

                    "\n\nPlease confirm the exact product name, "

                            + "required size and flavour. "

                            + "You can also browse our Flavours "

                            + "page to view the current catalogue."
            );
        }

        if (

                availabilityQuestion

                ||

                !alternatives.records().isEmpty()

        ) {

            reply.append(

                    "\n\nActual physical stock and delivery "

                            + "availability must be verified "

                            + "during checkout."
            );
        }

        return withActions(

                reply.toString(),

                intent,

                List.of(
                        ChatbotAction.browseFlavours()
                )
        );
    }

    // =====================================================
    // FIND VERIFIED CATALOGUE ALTERNATIVES
    // =====================================================

    private CatalogueAlternatives findCatalogueAlternatives(

            String query,

            List<WholesalePriceRecord> catalogue

    ) {

        if (

                query == null

                ||

                query.isBlank()

                ||

                catalogue == null

                ||

                catalogue.isEmpty()

        ) {

            return new CatalogueAlternatives(

                    List.of(),

                    false
            );
        }

        String normalizedQuery =
                normalizeMessage(query);

        Set<String> categories =
                new LinkedHashSet<>();

        Matcher categoryMatcher =
                PRODUCT_CATEGORY_PATTERN

                        .matcher(normalizedQuery);

        while (categoryMatcher.find()) {

            String category =
                    categoryMatcher.group();

            if (category.endsWith("s")) {

                category =
                        category.substring(

                                0,

                                category.length() - 1
                        );
            }

            categories.add(category);
        }

        if (categories.size() != 1) {

            return new CatalogueAlternatives(

                    List.of(),

                    false
            );
        }

        String category =
                categories.iterator().next();

        // ===============================================
        // Preserve decimal size expressions.
        // ===============================================

        String sizeQuery =
                query.trim()

                        .toLowerCase(Locale.ROOT)

                        .replace('\u00A0', ' ')

                        .replace('\u2013', ' ')

                        .replace('\u2014', ' ')

                        .replace('-', ' ')

                        .replace('_', ' ');

        Set<String> requestedSizes =
                new LinkedHashSet<>();

        Matcher sizeMatcher =
                PRODUCT_SIZE_PATTERN.matcher(sizeQuery);

        while (sizeMatcher.find()) {

            requestedSizes.add(

                    sizeMatcher.group()

                            .replaceAll("\\s+", " ")

                            .trim()
            );
        }

        if (requestedSizes.size() > 1) {

            return new CatalogueAlternatives(

                    List.of(),

                    false
            );
        }

        // ===============================================
        // SAME CATEGORY AND SAME SIZE
        // ===============================================

        if (!requestedSizes.isEmpty()) {

            String requestedSize =
                    requestedSizes.iterator().next();

            String relatedQuery =

                    category

                    + " "

                    + requestedSize;

            List<WholesalePriceRecord> sameSizeProducts =
                    orderService.findCatalogueMatches(

                            relatedQuery,

                            catalogue
                    );

            if (

                    sameSizeProducts != null

                    &&

                    !sameSizeProducts.isEmpty()

            ) {

                return new CatalogueAlternatives(

                        List.copyOf(sameSizeProducts),

                        false
                );
            }
        }

        // ===============================================
        // SAME CATEGORY, OTHER PRODUCT SIZES
        // ===============================================

        List<WholesalePriceRecord> relatedProducts =
                orderService.findCatalogueMatches(

                        category,

                        catalogue
                );

        if (

                relatedProducts == null

                ||

                relatedProducts.isEmpty()

        ) {

            return new CatalogueAlternatives(

                    List.of(),

                    false
            );
        }

        return new CatalogueAlternatives(

                List.copyOf(relatedProducts),

                !requestedSizes.isEmpty()
        );
    }

    // =====================================================
    // SHARED VERIFIED CATALOGUE DISPLAY
    // =====================================================

    private void appendCatalogueEntries(

            StringBuilder reply,

            List<WholesalePriceRecord> records,

            int displayLimit

    ) {

        List<WholesalePriceRecord> displayable =
                records.stream()

                        .filter(
                                this::isDisplayableCatalogueRecord
                        )

                        .distinct()

                        .toList();

        List<WholesalePriceRecord> displayed =
                displayable.stream()

                        .limit(displayLimit)

                        .toList();

        for (

                int index = 0;

                index < displayed.size();

                index++

        ) {

            WholesalePriceRecord record =
                    displayed.get(index);

            if (index > 0) {

                reply.append('\n');
            }

            reply

                    .append("• ")

                    .append(
                            displayProductName(
                                    record.productId()
                            )
                    )

                    .append(" — ")

                    .append(record.flavour())

                    .append(": ")

                    .append(
                            money(
                                    record.unitPrice()
                            )
                    )

                    .append(" per unit");
        }

        if (displayable.size() > displayLimit) {

            reply

                    .append("\n\nShowing ")

                    .append(displayLimit)

                    .append(" of ")

                    .append(displayable.size())

                    .append(

                            " catalogue entries. Browse Flavours "

                                    + "for the full collection."
                    );
        }
    }

    // =====================================================
    // WHOLESALE CATALOGUE TEMPORARILY UNAVAILABLE
    // =====================================================

    private ChatbotResponse catalogueUnavailable(
            ChatbotIntent intent
    ) {

        StringBuilder reply =
                new StringBuilder(

                        """
                        I am temporarily unable to retrieve the current wholesale prices.

                        Please try again shortly. I cannot verify your product prices or order total until the factory wholesale catalogue is available.

                        Your existing shopping cart has not been changed.
                        """.strip()
                );

        if (

                intent == ChatbotIntent.PRODUCT_AVAILABILITY

        ) {

            reply.append(

                    "\n\nI also cannot confirm physical stock "

                            + "availability or the reason for "

                            + "a possible stock shortage."
            );
        }

        return withActions(

                reply.toString(),

                intent,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.viewCart()
                )
        );
    }

    // =====================================================
    // UPDATED WHOLESALE BUSINESS INFORMATION
    // =====================================================

    private ChatbotResponse wholesaleInformation() {

        return withActions(

                """
                Our wholesale ordering service is designed for shops, restaurants, cafes and other businesses.

                You can place your order directly through this chatbot or use the existing Flavours page.

                To order through the chatbot:

                1. Tell me the products, sizes, flavours and quantities you need.
                2. Add any additional products to your conversational selection.
                3. Review the complete verified product selection.
                4. Select Confirm & Continue to Order.
                5. Sign in using your wholesale account or register a new business.
                6. Confirm delivery details.
                7. Select an available payment method.
                8. Review and confirm your order.

                If you are a new wholesale customer, the chatbot will ask the required registration questions individually.

                Account eligibility and payment arrangements are verified by the existing factory backend.
                """.strip(),

                ChatbotIntent.WHOLESALE_INFORMATION,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.wholesaleInformation(),

                        ChatbotAction.registerWholesale(),

                        ChatbotAction.howToOrder()
                )
        );
    }

    // =====================================================
    // UPDATED WHOLESALE MINIMUM QUANTITY
    //
    // Minimum quantities are required for checkout,
    // not for maintaining an incomplete cart.
    // =====================================================

    private ChatbotResponse wholesaleMinimum() {

        int minimum =
                orderService.getMinimumQuantity();

        return withActions(

                "Wholesale orders require at least "

                        + minimum

                        + " units of each product/flavour combination."

                        + "\n\nYou can add products to your conversational "

                        + "cart even when the selected quantities are "

                        + "below the wholesale minimum."

                        + "\n\nYou can then add the remaining quantities "

                        + "before continuing to checkout."

                        + "\n\nAll product/flavour combinations must "

                        + "satisfy the wholesale minimum before ordering.",

                ChatbotIntent.WHOLESALE_MINIMUM_QUANTITY,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.viewCart()
                )
        );
    }

    // =====================================================
    // UPDATED HOW TO ORDER
    // =====================================================

    private ChatbotResponse howToOrder() {

        return withActions(

                """
                You can place a wholesale order directly through this chatbot.

                1. Tell me which products, sizes, flavours and quantities you need.

                2. I will retrieve the current wholesale prices and prepare your product selection.

                3. You can continue adding more products and flavours to your conversational cart.

                4. Type Show my cart to review your complete selection.

                5. Once every product/flavour combination meets the wholesale minimum, choose Confirm & Continue to Order.

                6. If you already have a wholesale customer account, sign in using your account details.

                7. If you are a new customer, I will ask for your registration details one by one.

                8. Confirm your shop address, delivery contact number and GPS location.

                9. Select an available payment method:
                """.strip()

                        + "\n\n"

                        + buildPaymentMethodList()

                        + """


                        10. Provide any additional payment information required by the company through the secure payment control.

                        11. Review the final quotation and select Confirm & Place Order.

                        12. Once order creation is confirmed by the backend, your order reference and actual payment status will be displayed.

                        You can also use the existing Flavours page and website shopping cart.

                        Examples:

                        I want 5 Vanilla 2L ice cream tubs.

                        Add 3 Chocolate 2L ice cream tubs.

                        Add another 2 Chocolate 2L ice cream tubs.

                        Show my cart.

                        You can also select several products in one request:

                        I want 20 vanilla cups and 15 chocolate cups.

                        If a product comes in several sizes, please specify the size:

                        I want 10 chocolate 1 litre tubs.

                        You can also mention a celebration or event:

                        I want 30 vanilla cups for a birthday party.

                        You can specify a preferred payment method before or after an event description:

                        I want 30 vanilla cups for a birthday party and pay by cheque.

                        I want 30 vanilla cups and pay by cash for a birthday party.

                        Your payment preference must still be confirmed during authenticated checkout.
                        """,

                ChatbotIntent.HOW_TO_ORDER,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.viewCart()
                )
        );
    }

    // =====================================================
    // BUILD SUPPORTED PAYMENT METHOD LIST
    // =====================================================

    private String buildPaymentMethodList() {

        StringBuilder result =
                new StringBuilder();

        for (

                PaymentMethod method

                :

                SUPPORTED_PAYMENT_METHODS

        ) {

            result

                    .append("• ")

                    .append(method.label())

                    .append('\n');
        }

        return result.toString().stripTrailing();
    }

    // =====================================================
    // PAYMENT METHOD RESPONSE
    // =====================================================

    private ChatbotResponse paymentMethods(
            ChatbotRequest request
    ) {

        String message =
                normalizeMessage(request.message());

        Matcher unsupportedMatcher =
                UNSUPPORTED_PAYMENT_PATTERN

                        .matcher(message);

        if (unsupportedMatcher.find()) {

            return unsupportedPaymentResponse(message);
        }

        Set<PaymentMethod> requestedMethods =
                detectSupportedPaymentMethods(message);

        if (requestedMethods.isEmpty()) {

            return generalPaymentMethods();
        }

        if (requestedMethods.size() == 1) {

            return specificPaymentMethodResponse(

                    requestedMethods.iterator().next()
            );
        }

        StringBuilder reply =
                new StringBuilder(

                        "Here is information about the "

                                + "requested wholesale payment methods:\n\n"
                );

        for (

                PaymentMethod method

                :

                SUPPORTED_PAYMENT_METHODS

        ) {

            if (requestedMethods.contains(method)) {

                reply

                        .append(method.label())

                        .append('\n')

                        .append(
                                paymentMethodDescription(method)
                        )

                        .append("\n\n");
            }
        }

        reply.append(
                paymentCheckoutNotice()
        );

        return withActions(

                reply.toString(),

                ChatbotIntent.PAYMENT_METHODS,

                paymentActions()
        );
    }

    // =====================================================
    // DETECT SUPPORTED PAYMENT METHODS
    // =====================================================

    private Set<PaymentMethod> detectSupportedPaymentMethods(
            String normalizedMessage
    ) {

        Set<PaymentMethod> methods =
                EnumSet.noneOf(PaymentMethod.class);

        // CASH

        if (

                containsPhrase(

                        normalizedMessage,

                        "cash"
                )

        ) {

            methods.add(PaymentMethod.CASH);
        }

        // BANK TRANSFER

        if (

                containsPhrase(
                        normalizedMessage,
                        "bank transfer"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "bank transfers"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "bank slip"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "bank deposit"
                )

        ) {

            methods.add(
                    PaymentMethod.BANK_TRANSFER
            );
        }

        // CHEQUE

        if (

                containsPhrase(
                        normalizedMessage,
                        "cheque"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "cheques"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "check payment"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "pay by check"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "pay with check"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "accept checks"
                )

                ||

                containsPhrase(
                        normalizedMessage,
                        "accept check"
                )

        ) {

            methods.add(
                    PaymentMethod.CHEQUE
            );
        }

        // CREDIT

        if (

                containsPhrase(

                        normalizedMessage,

                        "credit"
                )

        ) {

            methods.add(
                    PaymentMethod.CREDIT
            );
        }

        return methods;
    }

    // =====================================================
    // GENERAL PAYMENT METHOD INFORMATION
    // =====================================================

    private ChatbotResponse generalPaymentMethods() {

        StringBuilder reply =
                new StringBuilder(

                        "Seventeen Ice Cream supports the following "

                                + "four wholesale payment methods:\n\n"
                );

        int index = 1;

        for (

                PaymentMethod method

                :

                SUPPORTED_PAYMENT_METHODS

        ) {

            reply

                    .append(index++)

                    .append(". ")

                    .append(method.label())

                    .append('\n')

                    .append(
                            paymentMethodDescription(method)
                    )

                    .append("\n\n");
        }

        reply.append(
                paymentCheckoutNotice()
        );

        return withActions(

                reply.toString(),

                ChatbotIntent.PAYMENT_METHODS,

                paymentActions()
        );
    }

    // =====================================================
    // SPECIFIC PAYMENT METHOD RESPONSE
    // =====================================================

    private ChatbotResponse specificPaymentMethodResponse(
            PaymentMethod method
    ) {

        String introduction =
                switch (method) {

                    case CASH ->

                            "Yes. Cash is a supported wholesale "

                                    + "payment method at Seventeen Ice Cream.";

                    case BANK_TRANSFER ->

                            "Yes. Bank transfer is a supported "

                                    + "wholesale payment method at "

                                    + "Seventeen Ice Cream.";

                    case CHEQUE ->

                            "Yes. Cheque payment is supported "

                                    + "for wholesale orders at "

                                    + "Seventeen Ice Cream.";

                    case CREDIT ->

                            "Yes. Credit payment is available "

                                    + "to eligible wholesale customers "

                                    + "with an approved credit arrangement.";
                };

        String reply =

                introduction

                        + "\n\n"

                        + paymentMethodDescription(method)

                        + "\n\n"

                        + paymentCheckoutNotice();

        return withActions(

                reply,

                ChatbotIntent.PAYMENT_METHODS,

                paymentActions()
        );
    }

    // =====================================================
    // VERIFIED PAYMENT METHOD DESCRIPTIONS
    // =====================================================

    private String paymentMethodDescription(
            PaymentMethod method
    ) {

        return switch (method) {

            case CASH ->

                    """
                    Pay according to the cash payment arrangement confirmed by the company.

                    Cash payment does not automatically mean Cash on Delivery. The applicable payment arrangement must be confirmed during checkout.
                    """.strip();

            case BANK_TRANSFER ->

                    """
                    Follow the company's verified bank transfer instructions.

                    A bank slip or payment reference may be required through the secure payment control.

                    Bank transfer payments remain subject to the existing administrator verification process.
                    """.strip();

            case CHEQUE ->

                    """
                    Pay according to the company's accepted cheque payment arrangement.

                    Any required cheque information must be provided through the secure payment process.

                    Cheque payments remain subject to verification and applicable clearance. Selecting this method does not mean that the cheque has cleared.
                    """.strip();

            case CREDIT ->

                    """
                    Credit payment is available only to eligible wholesale customers with an approved credit arrangement.

                    Your account and payment eligibility must be verified before this method can be used.

                    Registration does not automatically grant credit approval. Wholesale credit payment is not the same as credit card payment.
                    """.strip();
        };
    }

    // =====================================================
    // UNSUPPORTED PAYMENT METHOD RESPONSE
    // =====================================================

    private ChatbotResponse unsupportedPaymentResponse(
            String message
    ) {

        StringBuilder reply =
                new StringBuilder();

        boolean cashOnDelivery =

                containsPhrase(
                        message,
                        "cash on delivery"
                )

                ||

                containsPhrase(
                        message,
                        "cod"
                );

        boolean cardPayment =

                containsPhrase(
                        message,
                        "credit card"
                )

                ||

                containsPhrase(
                        message,
                        "credit cards"
                )

                ||

                containsPhrase(
                        message,
                        "debit card"
                )

                ||

                containsPhrase(
                        message,
                        "debit cards"
                )

                ||

                containsPhrase(
                        message,
                        "card"
                )

                ||

                containsPhrase(
                        message,
                        "cards"
                );

        if (cashOnDelivery) {

            reply.append(

                    "No. Cash on Delivery (COD) is not "

                            + "a supported wholesale payment "

                            + "method at Seventeen Ice Cream.\n\n"
            );

            reply.append(

                    "Cash is supported, but it must follow "

                            + "the company's confirmed cash "

                            + "payment arrangement.\n\n"
            );
        }

        if (cardPayment) {

            reply.append(

                    "Credit card and debit card payments are "

                            + "not supported by the current "

                            + "wholesale checkout.\n\n"
            );

            reply.append(

                    "Wholesale credit payment refers to an "

                            + "approved customer credit arrangement, "

                            + "not a credit card transaction.\n\n"
            );
        }

        if (!cashOnDelivery && !cardPayment) {

            reply.append(

                    "No. The requested payment method is not "

                            + "supported by the current wholesale "

                            + "checkout.\n\n"
            );
        }

        reply

                .append(
                        "The supported payment methods are:\n\n"
                )

                .append(
                        buildPaymentMethodList()
                )

                .append("\n\n");

        String remainingMessage =
                UNSUPPORTED_PAYMENT_PATTERN

                        .matcher(message)

                        .replaceAll(" ")

                        .replaceAll("\\s+", " ")

                        .trim();

        Set<PaymentMethod> alternatives =
                detectSupportedPaymentMethods(

                        remainingMessage
                );

        for (

                PaymentMethod alternative

                :

                SUPPORTED_PAYMENT_METHODS

        ) {

            if (alternatives.contains(alternative)) {

                reply

                        .append(alternative.label())

                        .append(":\n")

                        .append(
                                paymentMethodDescription(
                                        alternative
                                )
                        )

                        .append("\n\n");
            }
        }

        reply.append(
                paymentCheckoutNotice()
        );

        return withActions(

                reply.toString(),

                ChatbotIntent.PAYMENT_METHODS,

                paymentActions()
        );
    }

    // =====================================================
    // SHARED PAYMENT CHECKOUT NOTICE
    // =====================================================

    private String paymentCheckoutNotice() {

        return """
                Your available payment methods will be verified after you sign in during checkout.

                Selecting a payment method does not mean that payment has been completed.

                To begin ordering, tell me the products and quantities you need.

                You can continue adding products before reviewing your complete cart.

                Once your selection meets all wholesale requirements, select Confirm & Continue to Order.

                Never send banking passwords, PINs, card security codes or OTPs through general chatbot messages.
                """.strip();
    }

    // =====================================================
    // EXISTING PAYMENT NAVIGATION ACTIONS
    // =====================================================

    private List<ChatbotAction> paymentActions() {

        return List.of(

                ChatbotAction.login(),

                ChatbotAction.viewCart(),

                ChatbotAction.browseFlavours(),

                ChatbotAction.howToOrder()
        );
    }

    // =====================================================
    // REMOVE TRAILING POLITE PAYMENT WORDS
    // =====================================================

    private String trimPaymentComparisonEnding(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return "";
        }

        return text

                .trim()

                .replaceFirst(
                        "\\s+please$",
                        ""
                )

                .trim();
    }

    // =====================================================
    // REMOVE TRAILING EVENT PURPOSE FOR PAYMENT
    // =====================================================

    private String removeTrailingEventPurpose(
            String normalizedMessage
    ) {

        String cleaned =
                trimPaymentComparisonEnding(
                        normalizedMessage
                );

        if (cleaned.isBlank()) {

            return cleaned;
        }

        Matcher matcher =
                TRAILING_EVENT_PURPOSE_PATTERN

                        .matcher(cleaned);

        if (matcher.find()) {

            cleaned =
                    cleaned.substring(

                            0,

                            matcher.start()

                    ).trim();
        }

        return trimPaymentComparisonEnding(
                cleaned
        );
    }

    // =====================================================
    // EXPLICIT ORDER PAYMENT PREFERENCE
    //
    // Existing before-event and after-event payment
    // recognition preserved.
    // =====================================================

    private Optional<PaymentMethod> extractOrderPaymentPreference(
            String message
    ) {

        if (

                message == null

                ||

                message.isBlank()

        ) {

            return Optional.empty();
        }

        String normalized =
                normalizeMessage(message);

        if (

                UNSUPPORTED_PAYMENT_PATTERN

                        .matcher(normalized)

                        .find()

        ) {

            return Optional.empty();
        }

        String comparisonText =
                trimPaymentComparisonEnding(
                        normalized
                );

        Matcher matcher =
                ORDER_PAYMENT_PREFERENCE_PATTERN

                        .matcher(comparisonText);

        if (matcher.find()) {

            return resolveOrderPaymentMethod(
                    matcher.group(1)
            );
        }

        String withoutEventPurpose =
                removeTrailingEventPurpose(
                        comparisonText
                );

        if (

                withoutEventPurpose.isBlank()

                ||

                withoutEventPurpose.equals(
                        comparisonText
                )

        ) {

            return Optional.empty();
        }

        Matcher eventPaymentMatcher =
                ORDER_PAYMENT_PREFERENCE_PATTERN

                        .matcher(withoutEventPurpose);

        if (!eventPaymentMatcher.find()) {

            return Optional.empty();
        }

        return resolveOrderPaymentMethod(
                eventPaymentMatcher.group(1)
        );
    }

    // =====================================================
    // RESOLVE SUPPORTED PAYMENT METHOD
    // =====================================================

    private Optional<PaymentMethod> resolveOrderPaymentMethod(
            String payment
    ) {

        if (

                payment == null

                ||

                payment.isBlank()

        ) {

            return Optional.empty();
        }

        String normalized =
                payment.trim()

                        .toLowerCase(Locale.ROOT)

                        .replaceAll("\\s+", " ");

        return switch (normalized) {

            case "cash" ->

                    Optional.of(
                            PaymentMethod.CASH
                    );

            case "bank transfer" ->

                    Optional.of(
                            PaymentMethod.BANK_TRANSFER
                    );

            case "cheque", "check" ->

                    Optional.of(
                            PaymentMethod.CHEQUE
                    );

            case "credit" ->

                    Optional.of(
                            PaymentMethod.CREDIT
                    );

            default ->

                    Optional.empty();
        };
    }

    // =====================================================
    // ACKNOWLEDGE CUSTOMER PAYMENT PREFERENCE
    //
    // Informational only. No payment authorization.
    // =====================================================

    private void appendPaymentPreference(

            StringBuilder reply,

            ChatbotRequest request

    ) {

        extractOrderPaymentPreference(

                request.message()

        ).ifPresent(method -> {

            reply

                    .append(

                            "\n\nPreferred payment method: "
                    )

                    .append(method.label())

                    .append(".");

            if (method == PaymentMethod.CREDIT) {

                reply.append(

                        "\nCredit payment remains subject to "

                                + "wholesale account eligibility "

                                + "and an approved credit arrangement."
                );

            } else if (

                    method == PaymentMethod.BANK_TRANSFER

                    ||

                    method == PaymentMethod.CHEQUE

            ) {

                reply.append(

                        "\nPayment remains subject to the "

                                + "applicable verification process."
                );

            } else if (

                    method == PaymentMethod.CASH

            ) {

                reply.append(

                        "\nCash payment must follow the "

                                + "company's confirmed cash "

                                + "payment arrangement."
                );
            }

            reply.append(

                    "\nYou will need to select or confirm "

                            + "this payment method during "

                            + "authenticated checkout."
            );
        });
    }

    // =====================================================
    // DELIVERY INFORMATION
    // =====================================================

    private ChatbotResponse deliveryInformation() {

        return withActions(

                """
                During wholesale checkout, the chatbot will ask you to confirm:

                • Your delivery address.
                • Your delivery contact number.
                • Your shop or delivery GPS location.
                • Any special delivery instructions.

                If your wholesale account already contains delivery information, you may be able to confirm the saved details instead of entering them again.

                Delivery availability, applicable charges and delivery arrangements are verified through the existing ordering process.

                The final order quotation will be displayed before you confirm your order.
                """.strip(),

                ChatbotIntent.DELIVERY_INFORMATION,

                List.of(

                        ChatbotAction.howToOrder(),

                        ChatbotAction.viewCart()
                )
        );
    }

    // =====================================================
    // CONTACT INFORMATION
    // =====================================================

    private ChatbotResponse contactInformation() {

        return withActions(

                "For verified company contact details and "

                        + "wholesale enquiries, please refer to the "

                        + "official Sathutu Sina Dairies website "

                        + "and its wholesale information section.",

                ChatbotIntent.CONTACT_INFORMATION,

                List.of(
                        ChatbotAction.wholesaleInformation()
                )
        );
    }

    // =====================================================
    // NEW: CHECK USABLE PRODUCT SELECTION
    //
    // A valid below-minimum selection is usable.
    //
    // Wholesale minimum satisfaction is checked separately
    // before checkout.
    // =====================================================

    private boolean isUsableProductSelection(
            OrderSelectionResponse selection
    ) {

        return selection != null

                && selection.valid()

                && selection.items() != null

                && !selection.items().isEmpty()

                && (

                        selection.errors() == null

                        ||

                        selection.errors().isEmpty()
                );
    }

    // =====================================================
    // UPDATED PREPARE PRODUCT SELECTION
    //
    // CRITICAL CONVERSATIONAL CART CONTRACT:
    //
    // Parse request.message() only.
    //
    // Do not merge request.cartItems() here.
    //
    // Example:
    //
    // Existing cart:
    // Vanilla 2L x 5
    // Chocolate 2L x 3
    //
    // Newly requested message:
    // I want 2 Chocolate 2L tubs.
    //
    // Returned orderSelection:
    // Chocolate 2L x 2
    //
    // Frontend then merges and validates:
    // Vanilla 2L x 5
    // Chocolate 2L x 5
    //
    // No local price calculations are performed.
    // =====================================================

    private ChatbotResponse prepareOrder(

            ChatbotRequest request,

            ChatbotIntent intent

    ) {

        OrderSelectionResponse selection;

        try {

            // ===========================================
            // IMPORTANT:
            //
            // Do not pass existing cart items into the
            // newly requested product extraction.
            // ===========================================

            selection =
                    orderService.prepareOrderFromMessage(

                            request.message()
                    );

        } catch (FactoryBackendException exception) {

            return catalogueUnavailable(intent);
        }

        // ===============================================
        // INVALID NEW PRODUCT SELECTION
        // ===============================================

        if (!isUsableProductSelection(selection)) {

            return invalidSelectionResponse(

                    selection,

                    intent,

                    true
            );
        }

        // ===============================================
        // NEWLY REQUESTED PRODUCT SUMMARY
        // ===============================================

        StringBuilder reply =
                new StringBuilder(

                        "I have prepared your requested wholesale "

                                + "product selection.\n\n"
                );

        reply.append(
                buildOrderSummary(selection)
        );

        // ===============================================
        // EXISTING PAYMENT PREFERENCE ACKNOWLEDGEMENT
        // ===============================================

        appendPaymentPreference(

                reply,

                request
        );

        // ===============================================
        // NEW: EXPLAIN CONVERSATIONAL CART ACCUMULATION
        //
        // Do not claim the complete cart has been
        // validated when only the new items were supplied.
        // ===============================================

        reply.append(

                "\n\nThese quantities describe the products "

                        + "requested in your latest message."

                        + "\nYour complete conversational selection "

                        + "will include previously selected products "

                        + "and the newly requested quantities."
        );

        // ===============================================
        // BELOW-MINIMUM NEW PRODUCT SELECTION
        //
        // IMPORTANT:
        //
        // Retain valid products even when individual
        // newly requested quantities are below minimum.
        //
        // Do not return ADD_TO_CART for this partial
        // selection.
        //
        // The existing frontend merges it with previous
        // products and generates the checkout action
        // only after complete validation.
        // ===============================================

        if (!selection.minimumsMet()) {

            reply.append(

                    "\n\nThe newly requested quantities alone "

                            + "do not meet every wholesale minimum."

                            + "\n\nIf you already selected the same "

                            + "product and flavour, the quantities "

                            + "will be combined before checking the "

                            + "complete cart's wholesale minimums."

                            + "\n\nYou can continue adding products "

                            + "or review your current cart."
            );

            return minimumQuantityResponse(

                    reply.toString(),

                    selection,

                    intent
            );
        }

        // ===============================================
        // VALID NEW PRODUCT SELECTION
        //
        // The existing ChatbotResponse factory supplies
        // the current ADD_TO_CART action contract.
        //
        // Frontend replaces this action with the complete
        // validated conversational cart action.
        // ===============================================

        reply.append(

                "\n\nYou can continue adding products "

                        + "or review your complete selection."
        );

        reply.append(

                "\n\nIf your complete selection satisfies "

                        + "all wholesale requirements, choose "

                        + "Confirm & Continue to Order."
        );

        reply.append(

                "\n\nI will then verify your wholesale account. "

                        + "If you are a new customer, I can guide "

                        + "you through registration one question "

                        + "at a time."
        );

        reply.append(

                "\n\nAfter confirming your delivery details, "

                        + "you can choose an available payment method."
        );

        return ChatbotResponse.orderSelection(

                reply.toString(),

                intent,

                selection
        );
    }

    // =====================================================
    // NEW: IDENTIFY EXISTING CART REFERENCES
    //
    // Existing cart calculations are read-only.
    //
    // Never return their products as additive selections.
    // =====================================================

    private boolean refersToExistingCart(
            ChatbotRequest request
    ) {

        if (request == null) {

            return false;
        }

        String message =
                normalizeMessage(
                        request.message()
                );

        boolean explicitReference =

                containsPhrase(message, "my cart")

                ||

                containsPhrase(message, "the cart")

                ||

                containsPhrase(message, "current cart")

                ||

                containsPhrase(message, "chatbot cart")

                ||

                containsPhrase(message, "cart total")

                ||

                containsPhrase(message, "cart subtotal")

                ||

                containsPhrase(message, "current order")

                ||

                containsPhrase(message, "my order")

                ||

                containsPhrase(message, "my selection")

                ||

                containsPhrase(message, "current selection");

        if (explicitReference) {

            return true;
        }

        // ===============================================
        // Short total questions with existing cart context.
        //
        // Examples:
        //
        // What is the total?
        // Calculate my total.
        // ===============================================

        return request.hasCartItems()

                &&

                CURRENT_CART_TOTAL_PATTERN

                        .matcher(message)

                        .matches();
    }

    // =====================================================
    // NEW: READ-ONLY CART RESPONSE
    //
    // Critical protection:
    //
    // orderSelection = null
    //
    // Existing cart items are not returned in a field
    // interpreted by the frontend as newly added items.
    //
    // No DTO or action enum changes are required.
    // =====================================================

    private ChatbotResponse readOnlyCartResponse(

            String reply,

            ChatbotIntent intent

    ) {

        return ChatbotResponse.ruleBased(

                reply,

                intent,

                // Never merge existing cart items again.

                null,

                List.of(

                        ChatbotAction.viewCart(),

                        ChatbotAction.browseFlavours()
                ),

                List.of(

                        SHOW_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // UPDATED CALCULATE OR VALIDATE ORDER
    //
    // Both existing-cart calculations and hypothetical
    // product calculations are read-only.
    //
    // Examples:
    //
    // What is my cart total?
    //
    // How much would 10 Vanilla 2L tubs cost?
    //
    // Neither question automatically changes the cart.
    // =====================================================

    private ChatbotResponse calculateOrValidate(

            ChatbotRequest request,

            ChatbotIntent intent

    ) {

        boolean explicitCartReference =
                refersToExistingCart(request);

        OrderSelectionResponse selection;

        try {

            // ===========================================
            // EXISTING CART CALCULATION
            // ===========================================

            if (explicitCartReference) {

                if (!request.hasCartItems()) {

                    return readOnlyCartResponse(

                            "No current cart items were provided."

                                    + "\n\nPlease select some products "

                                    + "before calculating your cart total.",

                            intent
                    );
                }

                // Full cart is used only for validation
                // and calculation.

                selection =
                        orderService.validateSelection(

                                new OrderSelectionRequest(

                                        request.cartItems()
                                )
                        );

            } else {

                // =======================================
                // HYPOTHETICAL OR EXPLICIT PRICE CALCULATION
                //
                // Product quantities are verified, but
                // they are not automatically added.
                // =======================================

                selection =
                        orderService.prepareOrderFromMessage(

                                request.message()
                        );
            }

        } catch (FactoryBackendException exception) {

            return catalogueUnavailable(intent);
        }

        // ===============================================
        // INVALID CALCULATION
        //
        // Do not emit an additive selection even when
        // calculation fails.
        // ===============================================

        if (!isUsableProductSelection(selection)) {

            return invalidSelectionResponse(

                    selection,

                    intent,

                    false
            );
        }

        StringBuilder reply =
                new StringBuilder(

                        explicitCartReference

                                ? "Here is your verified current "

                                        + "wholesale cart total:\n\n"

                                : "Here is the verified wholesale "

                                        + "product calculation:\n\n"
                );

        reply.append(
                buildOrderSummary(selection)
        );

        // ===============================================
        // EXISTING CART CALCULATION RESPONSE
        // ===============================================

        if (explicitCartReference) {

            if (!selection.minimumsMet()) {

                reply.append(

                        "\n\nYour current selection is valid, "

                                + "but some product/flavour combinations "

                                + "require additional quantities."
                );

                reply.append(

                        "\n\nPlease add the required quantities "

                                + "before continuing to checkout."
                );

            } else {

                reply.append(

                        "\n\nYour current selection meets the "

                                + "wholesale minimum quantities."
                );
            }

            reply.append(

                    "\n\nThis calculation has not added any new "

                            + "products or changed your cart quantities."
            );

            reply.append(

                    "\n\nType Show my cart to review your "

                            + "current conversational product selection."
            );

            // ===========================================
            // CRITICAL FIX:
            //
            // Return null orderSelection to prevent
            // existing quantities from being doubled.
            // ===========================================

            return readOnlyCartResponse(

                    reply.toString(),

                    intent
            );
        }

        // ===============================================
        // INFORMATIONAL PRODUCT PRICE CALCULATION
        // ===============================================

        appendPaymentPreference(

                reply,

                request
        );

        if (!selection.minimumsMet()) {

            reply.append(

                    "\n\nThe calculated quantities are below "

                            + "the wholesale minimum for one or "

                            + "more product/flavour combinations."
            );
        }

        reply.append(

                "\n\nThis is a price calculation only."

                        + "\nNo products have been automatically "

                        + "added to your cart."
        );

        reply.append(

                "\n\nIf you would like to order these products, "

                        + "please send an explicit product selection "

                        + "or addition request."
        );

        // ===============================================
        // CRITICAL FIX:
        //
        // Do not use ChatbotResponse.orderSelection()
        // for informational price calculations.
        // ===============================================

        return ChatbotResponse.ruleBased(

                reply.toString(),

                intent,

                null,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.viewCart()
                ),

                List.of(

                        SHOW_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // UPDATED WHOLESALE MINIMUM NOT SATISFIED
    //
    // Called only for newly requested product selections.
    //
    // The selection is still returned to the frontend
    // so it can be merged into the conversational cart.
    //
    // A missing ADD_TO_CART action does not mean the
    // products are invalid.
    // =====================================================

    private ChatbotResponse minimumQuantityResponse(

            String reply,

            OrderSelectionResponse selection,

            ChatbotIntent intent

    ) {

        return ChatbotResponse.ruleBased(

                reply,

                intent,

                // Preserve valid below-minimum additions.

                selection,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.viewCart()
                ),

                List.of(

                        SHOW_CHATBOT_CART,

                        "What is the wholesale minimum quantity?",

                        "Show me available ice cream products."
                )
        );
    }

    // =====================================================
    // BUILD VERIFIED ORDER SUMMARY
    //
    // Prices originate from ChatbotOrderService.
    //
    // Do not calculate or invent fallback prices.
    // =====================================================

    private String buildOrderSummary(
            OrderSelectionResponse selection
    ) {

        if (

                selection == null

                ||

                selection.items() == null

                ||

                selection.items().isEmpty()

        ) {

            return "No verified products are available.";
        }

        StringBuilder reply =
                new StringBuilder();

        // ===============================================
        // VERIFIED PRODUCT LINES
        // ===============================================

        for (

                ChatbotOrderItem item

                :

                selection.items()

        ) {

            if (item == null) {

                continue;
            }

            reply

                    .append("• ")

                    .append(
                            displayProductName(
                                    item.productId()
                            )
                    )

                    .append(" — ")

                    .append(
                            item.flavour()
                    )

                    .append("\n  ")

                    .append(
                            item.quantity()
                    )

                    .append(" × ")

                    .append(
                            money(
                                    item.unitPrice()
                            )
                    )

                    .append(" = ")

                    .append(
                            money(
                                    item.subtotal()
                            )
                    )

                    .append('\n');
        }

        // ===============================================
        // VERIFIED QUANTITY AND SUBTOTAL
        // ===============================================

        reply

                .append("\nTotal quantity: ")

                .append(
                        selection.totalQuantity()
                )

                .append(" units\n")

                .append("Product subtotal: ")

                .append(
                        money(
                                selection.totalAmount()
                        )
                );

        // ===============================================
        // WHOLESALE MINIMUM STATUS
        // ===============================================

        if (selection.minimumsMet()) {

            reply.append(

                    "\n\nWholesale minimum quantities have been met "

                            + "for this verified selection."
            );

        } else {

            reply.append(

                    "\n\nSome product/flavour combinations "

                            + "in this verified selection are below "

                            + "the wholesale minimum:"
            );

            if (selection.warnings() != null) {

                for (

                        String warning

                        :

                        selection.warnings()

                ) {

                    if (

                            warning == null

                            ||

                            warning.isBlank()

                    ) {

                        continue;
                    }

                    reply

                            .append("\n• ")

                            .append(warning);
                }
            }
        }

        reply.append(

                "\n\nFinal prices, stock availability, "

                        + "delivery charges and payment "

                        + "eligibility will be verified at checkout."
        );

        return reply.toString();
    }

    // =====================================================
    // UPDATED INVALID PRODUCT SELECTION RESPONSE
    //
    // Existing two-argument helper retained.
    //
    // Explicit new product selections may return the
    // invalid selection DTO for frontend diagnostics.
    // =====================================================

    private ChatbotResponse invalidSelectionResponse(

            OrderSelectionResponse selection,

            ChatbotIntent intent

    ) {

        return invalidSelectionResponse(

                selection,

                intent,

                true
        );
    }

    // =====================================================
    // NEW: INVALID PRODUCT SELECTION RESPONSE OVERLOAD
    //
    // includeSelection = true:
    //
    // Used for explicit new product selections.
    //
    // includeSelection = false:
    //
    // Used for cart calculations, validation enquiries and
    // existing cart checkout requests.
    //
    // This prevents a failed read-only operation from
    // being interpreted as an additive cart update.
    // =====================================================

    private ChatbotResponse invalidSelectionResponse(

            OrderSelectionResponse selection,

            ChatbotIntent intent,

            boolean includeSelection

    ) {

        // ===============================================
        // NULL OR UNAVAILABLE VALIDATION RESPONSE
        // ===============================================

        if (selection == null) {

            return ChatbotResponse.ruleBased(

                    "Unable to validate the requested "

                            + "product selection at the moment."

                            + "\n\nYour existing conversational "

                            + "cart has not been changed."

                            + "\n\nPlease try again shortly.",

                    intent,

                    null,

                    List.of(

                            ChatbotAction.browseFlavours(),

                            ChatbotAction.viewCart()
                    ),

                    List.of(

                            SHOW_CHATBOT_CART
                    )
            );
        }

        // ===============================================
        // EXPOSE DIAGNOSTIC SELECTION ONLY FOR EXPLICIT
        // NEW PRODUCT SELECTION REQUESTS.
        // ===============================================

        OrderSelectionResponse responseSelection =

                includeSelection && !selection.valid()

                        ? selection

                        : null;

        String selectionMessage =
                selection.message();

        StringBuilder reply =
                new StringBuilder(

                        selectionMessage == null

                                || selectionMessage.isBlank()

                                ? "Unable to validate your product selection."

                                : selectionMessage
                );

        List<String> errors =

                selection.errors() == null

                        ? List.of()

                        : selection.errors();

        errors.stream()

                .filter(Objects::nonNull)

                .limit(5)

                .forEach(

                        error -> reply

                                .append("\n• ")

                                .append(error)
                );

        // ===============================================
        // WHOLESALE CATALOGUE FAILURE
        // ===============================================

        String normalizedMessage =
                normalizeMessage(
                        selectionMessage
                );

        boolean catalogueFailure =

                containsPhrase(

                        normalizedMessage,

                        "wholesale prices are temporarily unavailable"
                )

                ||

                containsPhrase(

                        normalizedMessage,

                        "no verified wholesale products"
                )

                ||

                errors.stream()

                        .filter(Objects::nonNull)

                        .map(this::normalizeMessage)

                        .anyMatch(error ->

                                containsPhrase(

                                        error,

                                        "unable to retrieve the wholesale catalogue"
                                )

                                ||

                                containsPhrase(

                                        error,

                                        "unable to verify the wholesale catalogue"
                                )
                        );

        if (catalogueFailure) {

            reply.append(

                    "\n\nPlease try sending the same order "

                            + "request again shortly. Your product "

                            + "selection cannot be verified until "

                            + "current wholesale prices are available."
            );

            reply.append(

                    "\n\nYour existing shopping cart "

                            + "has not been changed."
            );

            return ChatbotResponse.ruleBased(

                    reply.toString(),

                    intent,

                    responseSelection,

                    List.of(

                            ChatbotAction.browseFlavours(),

                            ChatbotAction.viewCart()
                    ),

                    List.of(

                            SHOW_CHATBOT_CART
                    )
            );
        }

        // ===============================================
        // UNSUPPORTED PAYMENT METHOD FAILURE
        // ===============================================

        if (

                containsPhrase(

                        normalizedMessage,

                        "payment method is not supported"
                )

        ) {

            reply.append(

                    "\n\nYou can submit the same products "

                            + "without a payment instruction and "

                            + "choose an available payment method "

                            + "during authenticated checkout."
            );

            return ChatbotResponse.ruleBased(

                    reply.toString(),

                    intent,

                    responseSelection,

                    List.of(

                            ChatbotAction.browseFlavours(),

                            ChatbotAction.howToOrder()
                    ),

                    List.of(

                            "What payment methods are available?",

                            "Can I pay by cheque?",

                            "Can I use bank transfer?"
                    )
            );
        }

        // ===============================================
        // AMBIGUOUS PRODUCT SIZE
        // ===============================================

        boolean ambiguousProduct =

                errors.stream()

                        .filter(Objects::nonNull)

                        .map(this::normalizeMessage)

                        .anyMatch(error ->

                                containsPhrase(

                                        error,

                                        "more than one product matches"
                                )
                        );

        if (ambiguousProduct) {

            reply.append(

                    "\n\nPlease send the requested products "

                            + "again with the intended product size "

                            + "or exact product ID."
            );

            reply.append(

                    "\nFor example: I want 10 chocolate 1 litre tubs."
            );

            reply.append(

                    "\nNo product size has been selected automatically."
            );

            return ChatbotResponse.ruleBased(

                    reply.toString(),

                    intent,

                    responseSelection,

                    List.of(

                            ChatbotAction.browseFlavours(),

                            ChatbotAction.howToOrder()
                    ),

                    List.of(

                            "Show me chocolate tubs.",

                            "Show me available ice cream products.",

                            SHOW_CHATBOT_CART
                    )
            );
        }

        // ===============================================
        // UNMATCHED PRODUCT, FLAVOUR OR SIZE
        // ===============================================

        boolean unmatchedProduct =

                errors.stream()

                        .filter(Objects::nonNull)

                        .map(this::normalizeMessage)

                        .anyMatch(error ->

                                containsPhrase(

                                        error,

                                        "no matching wholesale catalogue product was found"
                                )

                                ||

                                containsPhrase(

                                        error,

                                        "no active wholesale price was found"
                                )
                        );

        if (unmatchedProduct) {

            reply.append(

                    "\n\nPlease check the current catalogue, "

                            + "then submit the requested product "

                            + "selection again."
            );

            reply.append(

                    "\nNo alternative product has been "

                            + "automatically selected or added "

                            + "to your order."
            );
        }

        reply.append(

                "\n\nYour previous conversational product "

                        + "selection has not been changed."
        );

        return ChatbotResponse.ruleBased(

                reply.toString(),

                intent,

                responseSelection,

                List.of(

                        ChatbotAction.browseFlavours()
                ),

                List.of(

                        SHOW_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // UPDATED VIEW SHOPPING CART
    //
    // The chatbot cart and normal website cart are separate.
    //
    // Do not return existing selected items as additive
    // orderSelection data.
    //
    // The frontend handles Show my cart locally.
    // =====================================================

    private ChatbotResponse viewCart(
            ChatbotRequest request
    ) {

        String reply =

                request.hasCartItems()

                        ? "You can review your current conversational "

                                + "product selection by typing Show my cart."

                                + "\n\nTo review your separate website "

                                + "shopping cart, select View Cart."

                        : "No current cart items were supplied "

                                + "with this request."

                                + "\n\nYou can select products through "

                                + "the chatbot or browse our Flavours page."

                                + "\n\nType Show my cart to review the "

                                + "chatbot's conversational cart.";

        return ChatbotResponse.ruleBased(

                reply,

                ChatbotIntent.VIEW_CART,

                // Read-only response.

                null,

                List.of(

                        ChatbotAction.viewCart(),

                        ChatbotAction.browseFlavours()
                ),

                List.of(

                        SHOW_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // UPDATED CLEAR SHOPPING CART
    //
    // Do not claim to clear frontend cart state.
    //
    // The frontend handles the actual conversational
    // cart clearing operation.
    //
    // Existing website clear-cart actions remain available.
    // =====================================================

    private ChatbotResponse clearCart() {

        return ChatbotResponse.ruleBased(

                """
                To clear the conversational cart, use the Clear my cart command in the chatbot.

                Your separate website shopping cart can be cleared through the shopping cart page.

                No backend order has been cancelled or deleted.
                """.strip(),

                ChatbotIntent.CLEAR_CART,

                null,

                List.of(

                        ChatbotAction.clearCart(),

                        ChatbotAction.viewCart()
                ),

                List.of(

                        SHOW_CHATBOT_CART,

                        CLEAR_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // NEW: UPDATE CART QUANTITY GUIDANCE
    //
    // Current conversational cart implementation supports
    // additive quantities.
    //
    // Individual quantity replacement is not performed
    // by this backend service.
    // =====================================================

    private ChatbotResponse updateCartQuantity(
            ChatbotRequest request
    ) {

        String reply =

                """
                You can increase a product quantity by requesting the additional number of units.

                For example:

                Add another 2 Chocolate 2L ice cream tubs.

                The new quantity will be combined with the existing product/flavour quantity in your conversational cart.

                Individual quantity replacement is not currently supported in the conversational cart.

                You can clear the conversational cart and submit a new selection, or update quantities in your separate website shopping cart.
                """.strip();

        return ChatbotResponse.ruleBased(

                reply,

                ChatbotIntent.UPDATE_CART_QUANTITY,

                null,

                List.of(

                        ChatbotAction.viewCart()
                ),

                request.hasCartItems()

                        ? List.of(

                                SHOW_CHATBOT_CART,

                                CLEAR_CHATBOT_CART
                        )

                        : List.of(

                                SHOW_CHATBOT_CART
                        )
        );
    }

    // =====================================================
    // NEW: REMOVE CART PRODUCT GUIDANCE
    //
    // Do not interpret removal as an additive quantity.
    // =====================================================

    private ChatbotResponse removeFromCart(
            ChatbotRequest request
    ) {

        String reply =

                """
                Individual product removal is not currently supported in the conversational cart.

                Your current conversational selection has not been changed.

                You can clear the conversational cart and prepare a new selection.

                Alternatively, open your separate website shopping cart to remove products from that cart.
                """.strip();

        return ChatbotResponse.ruleBased(

                reply,

                ChatbotIntent.REMOVE_FROM_CART,

                null,

                List.of(

                        ChatbotAction.viewCart()
                ),

                request.hasCartItems()

                        ? List.of(

                                SHOW_CHATBOT_CART,

                                CLEAR_CHATBOT_CART
                        )

                        : List.of(

                                SHOW_CHATBOT_CART
                        )
        );
    }

    // =====================================================
    // UPDATED CHECKOUT AND PLACE ORDER
    //
    // CRITICAL FIX:
    //
    // Validate the supplied existing cart, but do not
    // return existing cart items inside orderSelection.
    //
    // Otherwise, the frontend could merge those existing
    // quantities into the cart a second time.
    //
    // The complete validated conversational selection
    // remains stored in the frontend.
    //
    // Show my cart enables the frontend to display the
    // existing Confirm & Continue to Order action.
    //
    // This method does not create or submit an order.
    // =====================================================

    private ChatbotResponse checkout(

            ChatbotRequest request,

            ChatbotIntent intent

    ) {

        // ===============================================
        // NO EXISTING CART ITEMS
        // ===============================================

        if (!request.hasCartItems()) {

            return ChatbotResponse.ruleBased(

                    """
                    You can place a wholesale order directly through this chatbot.

                    Please tell me the products, sizes, flavours and quantities you need.

                    For example:

                    I want 20 vanilla cups and 15 chocolate cups and pay by cheque.

                    You can continue adding products before reviewing the complete selection.

                    Once your products meet the wholesale minimum requirements, select Confirm & Continue to Order to complete registration or login, delivery information and payment selection.

                    You can also use the existing Flavours page and website shopping cart.
                    """.strip(),

                    intent,

                    null,

                    List.of(

                            ChatbotAction.browseFlavours(),

                            ChatbotAction.viewCart(),

                            ChatbotAction.howToOrder()
                    ),

                    List.of(

                            SHOW_CHATBOT_CART
                    )
            );
        }

        // ===============================================
        // VALIDATE EXISTING CART
        // ===============================================

        OrderSelectionResponse selection;

        try {

            selection =
                    orderService.validateSelection(

                            new OrderSelectionRequest(

                                    request.cartItems()
                            )
                    );

        } catch (FactoryBackendException exception) {

            return catalogueUnavailable(intent);
        }

        // ===============================================
        // INVALID EXISTING CART
        //
        // No additive orderSelection is returned.
        // ===============================================

        if (!isUsableProductSelection(selection)) {

            return invalidSelectionResponse(

                    selection,

                    intent,

                    false
            );
        }

        // ===============================================
        // WHOLESALE MINIMUM NOT SATISFIED
        // ===============================================

        if (!selection.minimumsMet()) {

            String reply =

                    "Your current product selection is valid, "

                            + "but some products do not meet the "

                            + "wholesale minimum quantity.\n\n"

                            + buildOrderSummary(selection)

                            + "\n\nPlease add the remaining required "

                            + "quantities before continuing."

                            + "\n\nYour existing products remain "

                            + "in your conversational cart."

                            + "\n\nType Show my cart to review "

                            + "the current selection.";

            return ChatbotResponse.ruleBased(

                    reply,

                    intent,

                    // CRITICAL: no additive selection.

                    null,

                    List.of(

                            ChatbotAction.viewCart(),

                            ChatbotAction.browseFlavours()
                    ),

                    List.of(

                            SHOW_CHATBOT_CART
                    )
            );
        }

        // ===============================================
        // VERIFIED EXISTING CART CHECKOUT
        // ===============================================

        String reply =

                "Your supplied cart selection meets "

                        + "the current wholesale product "

                        + "and quantity requirements.\n\n"

                        + buildOrderSummary(selection)

                        + "\n\nTo continue using the chatbot, "

                        + "type Show my cart and select "

                        + "Confirm & Continue to Order."

                        + "\n\nYou can then sign in using your "

                        + "existing wholesale account or register "

                        + "a new business if required."

                        + "\n\nConfirm your delivery information "

                        + "and select an available payment method:"

                        + "\n\n"

                        + buildPaymentMethodList()

                        + "\n\nIf you are using the separate website "

                        + "shopping cart, select View Cart and "

                        + "continue through the website checkout."

                        + "\n\nYour order will be created only "

                        + "after you review and confirm the final "

                        + "backend-verified quotation."

                        + "\n\nNo additional products have been "

                        + "added by this checkout enquiry.";

        // ===============================================
        // CRITICAL CORRECTION
        //
        // Previously:
        //
        // orderSelection = selection
        //
        // Now:
        //
        // orderSelection = null
        //
        // Keep existing website navigation actions.
        //
        // The frontend handles conversational checkout
        // through its existing Show my cart suggestion.
        // ===============================================

        return ChatbotResponse.ruleBased(

                reply,

                intent,

                null,

                List.of(

                        ChatbotAction.viewCart(),

                        ChatbotAction.proceedToCheckout()
                ),

                List.of(

                        SHOW_CHATBOT_CART
                )
        );
    }

    // =====================================================
    // AUTHENTICATION RESPONSE
    // =====================================================

    private ChatbotResponse login() {

        return withActions(

                """
                You can sign in using your registered wholesale customer account.

                If you are placing an order through the chatbot:

                1. Tell me the products and quantities you need.
                2. Review your complete product selection.
                3. Select Confirm & Continue to Order.
                4. Choose Yes, Sign In when asked about your wholesale account.
                5. Enter your registered email address and password using the secure checkout input.

                If you are already signed in, your existing wholesale account may be verified using your current authenticated session.

                Please do not enter your password into the general AI conversation.
                """.strip(),

                ChatbotIntent.LOGIN_REQUIRED,

                List.of(

                        ChatbotAction.login(),

                        ChatbotAction.registerWholesale(),

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.howToOrder()
                )
        );
    }

    // =====================================================
    // WHOLESALE REGISTRATION RESPONSE
    // =====================================================

    private ChatbotResponse registerWholesale() {

        return withActions(

                """
                You can register a wholesale customer account to order ice cream products for your business.

                To register through the chatbot:

                1. Tell me the products, flavours and quantities you wish to order.
                2. Review your complete product selection.
                3. Select Confirm & Continue to Order.
                4. Choose No, Register when asked whether you already have a wholesale account.

                I will then guide you through the registration questions individually:

                • Owner's full name.
                • Shop or business name.
                • Email address.
                • Contact number.
                • Shop address.
                • Shop GPS location.
                • Password.
                • Password confirmation.

                You can review the collected information before confirming registration.

                Once your account is successfully registered and eligible to place orders, you can continue with delivery details and payment selection.

                If account approval is required, you must wait for approval before placing a wholesale order.

                Registration does not automatically approve wholesale credit arrangements.

                Please enter passwords only when the secure registration input is displayed.
                """.strip(),

                ChatbotIntent.REGISTER_WHOLESALE,

                List.of(

                        ChatbotAction.registerWholesale(),

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.howToOrder()
                )
        );
    }

    // =====================================================
    // PRIVATE ORDER STATUS RESPONSE
    // =====================================================

    private ChatbotResponse orderStatus() {

        return withActions(

                """
                Order information is private to your wholesale customer account.

                Please sign in and open My Orders to check:

                • Your order reference.
                • Current order status.
                • Selected payment method.
                • Current payment status.
                • Outstanding payment information, if applicable.
                • Delivery information.

                Successful order creation does not automatically mean that payment has been completed.

                The displayed payment status is determined by the existing factory payment system.
                """.strip(),

                ChatbotIntent.ORDER_STATUS,

                List.of(

                        ChatbotAction.login()
                )
        );
    }

    // =====================================================
    // COMMON RESPONSE BUILDER
    //
    // Existing DTO factory preserved.
    //
    // Informational responses do not change the cart.
    // =====================================================

    private ChatbotResponse withActions(

            String reply,

            ChatbotIntent intent,

            List<ChatbotAction> actions

    ) {

        return ChatbotResponse.ruleBased(

                reply,

                intent,

                null,

                actions,

                List.of()
        );
    }

    // =====================================================
    // NORMALIZE CUSTOMER MESSAGE
    //
    // Comparison only.
    //
    // Original request is not modified.
    // =====================================================

    private String normalizeMessage(
            String message
    ) {

        if (message == null) {

            return "";
        }

        return message

                .trim()

                .toLowerCase(Locale.ROOT)

                .replaceAll(

                        "[^\\p{L}\\p{M}\\p{N}\\s]",

                        " "
                )

                .replaceAll(

                        "\\s+",

                        " "
                )

                .trim();
    }

    // =====================================================
    // CHECK COMPLETE PHRASE
    // =====================================================

    private boolean containsPhrase(

            String text,

            String phrase

    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                phrase == null

                ||

                phrase.isBlank()

        ) {

            return false;
        }

        return (" " + text + " ")

                .contains(

                        " " + phrase + " "
                );
    }

    // =====================================================
    // FORMAT VERIFIED WHOLESALE PRICE
    //
    // Existing BigDecimal behaviour preserved.
    // =====================================================

    private String money(
            BigDecimal amount
    ) {

        return amount == null

                ? "Price unavailable"

                : "Rs. " + amount.toPlainString();
    }

    // =====================================================
    // PRODUCT NAME AND SIZE DISPLAY
    //
    // Existing product IDs preserved.
    // No product prices are hardcoded.
    // =====================================================

    private String displayProductName(
            String productId
    ) {

        if (

                productId == null

                ||

                productId.isBlank()

        ) {

            return "Ice Cream Product";
        }

        String normalizedProductId =
                productId.trim()

                        .toLowerCase(Locale.ROOT);

        return switch (normalizedProductId) {

            case "ice-cream-cup" ->

                    "Ice Cream Cup (80 mL)";

            case "500ml-tub" ->

                    "Ice Cream Tub (500 mL)";

            case "1l-tub" ->

                    "Ice Cream Tub (1 L)";

            case "2l-tub" ->

                    "Ice Cream Tub (2 L)";

            case "4l-bag" ->

                    "Ice Cream Bag (4 L)";

            case "ice-packet" ->

                    "Ice Packet";

            case "popsicle" ->

                    "Popsicle";

            case "yoghurt-drink" ->

                    "Yoghurt Drink";

            default ->

                    formatGenericProductName(productId);
        };
    }

    // =====================================================
    // FORMAT GENERIC PRODUCT NAME
    //
    // Supports future catalogue product IDs.
    // =====================================================

    private String formatGenericProductName(
            String productId
    ) {

        String[] words =
                productId

                        .replace('-', ' ')

                        .replace('_', ' ')

                        .trim()

                        .split("\\s+");

        StringBuilder result =
                new StringBuilder();

        for (String word : words) {

            if (word.isBlank()) {

                continue;
            }

            if (!result.isEmpty()) {

                result.append(' ');
            }

            Matcher volumeMatcher =
                    DISPLAY_VOLUME_PATTERN.matcher(

                            word.toLowerCase(Locale.ROOT)
                    );

            if (volumeMatcher.matches()) {

                String quantity =
                        volumeMatcher.group(1);

                String unit =
                        volumeMatcher.group(2);

                result

                        .append(quantity)

                        .append(' ')

                        .append(

                                "l".equals(unit)

                                        ? "L"

                                        : "mL"
                        );

            } else {

                result.append(

                        Character.toUpperCase(
                                word.charAt(0)
                        )
                );

                result.append(
                        word.substring(1)
                );
            }
        }

        return result.isEmpty()

                ? "Ice Cream Product"

                : result.toString();
    }
}