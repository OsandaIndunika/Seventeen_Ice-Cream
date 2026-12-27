package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.enums.ChatbotIntent;

import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

// =====================================================
// CHATBOT INTENT SERVICE
//
// Deterministic intent detection for the hybrid chatbot.
//
// Responsibilities:
//
// - Product catalogue information.
// - Product availability and wholesale prices.
// - Product and flavour listings.
// - New wholesale product selections.
// - Additional conversational cart quantities.
// - Read-only cart calculations.
// - Combined product and payment requests.
// - Shopping cart management.
// - Wholesale minimum quantities.
// - Customer registration and authentication.
// - Private order and payment status enquiries.
// - Conversational checkout guidance.
// - General educational questions.
// - Creative writing requests.
// - Celebration and event planning assistance.
// - Guest-count conversational follow-ups.
//
// IMPORTANT:
//
// Intent detection never creates an order, calculates
// authoritative prices or changes cart quantities.
//
// The existing frontend maintains the conversational cart.
//
// ChatbotOrderService remains authoritative for product,
// flavour, quantity and price validation.
// =====================================================

@Service
public class ChatbotIntentService {

    // =====================================================
    // UPDATED QUANTITY EXPRESSION
    //
    // Supports explicit numeric quantities and some
    // written-number expressions.
    //
    // Recognition only. Actual quantity extraction and
    // validation remain in ChatbotOrderService.
    // =====================================================

    private static final String QUANTITY_EXPRESSION =

            "(?:"

                    + "[0-9]+|"

                    + "one|"

                    + "two|"

                    + "three|"

                    + "four|"

                    + "five|"

                    + "six|"

                    + "seven|"

                    + "eight|"

                    + "nine|"

                    + "ten|"

                    + "eleven|"

                    + "twelve|"

                    + "twenty|"

                    + "thirty|"

                    + "forty|"

                    + "fifty|"

                    + "hundred"

                    + ")";

    // =====================================================
    // UPDATED QUANTITY DETECTION
    //
    // Examples:
    //
    // 5 Vanilla tubs
    // 3 Chocolate ice creams
    // 5 2L ice cream tubs
    // two Chocolate tubs
    //
    // Do not automatically treat a product volume such as
    // 2L as the requested number of units.
    // =====================================================

    private static final Pattern QUANTITY_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{M}\\p{N}.,])"

                            + QUANTITY_EXPRESSION

                            + "\\s+"

                            + "(?=[\\p{L}\\p{N}])"
            );

    // =====================================================
    // UPDATED DIRECT ORDER QUANTITY DETECTION
    //
    // Unknown products must still reach the deterministic
    // product validation service.
    // =====================================================

    private static final Pattern DIRECT_ORDER_QUANTITY_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "i\\s+want\\s+to\\s+order|"

                            + "i\\s+want\\s+to\\s+buy|"

                            + "i\\s+would\\s+like\\s+to\\s+order|"

                            + "i\\s+would\\s+like\\s+to\\s+buy|"

                            + "i'd\\s+like\\s+to\\s+order|"

                            + "i'd\\s+like\\s+to\\s+buy|"

                            + "i\\s+want|"

                            + "i\\s+need|"

                            + "i\\s+would\\s+like|"

                            + "i'd\\s+like|"

                            + "can\\s+i\\s+get|"

                            + "can\\s+i\\s+order|"

                            + "can\\s+i\\s+buy|"

                            + "could\\s+i\\s+get|"

                            + "could\\s+i\\s+order|"

                            + "could\\s+i\\s+buy|"

                            + "give\\s+me|"

                            + "get\\s+me|"

                            + "order|"

                            + "buy|"

                            + "purchase"

                            + ")\\s+"

                            + "(?:(?:another|additional)\\s+)?"

                            + QUANTITY_EXPRESSION

                            + "\\s+"

                            + "(?=[\\p{L}\\p{N}])"
            );

    // =====================================================
    // NEW: EXPLICIT ADDITION COMMAND
    //
    // Examples:
    //
    // Add 3 Chocolate tubs.
    // Add another 2 Chocolate tubs.
    // Add 2 more Vanilla tubs.
    // Please add 5 Chocolate cups.
    // Can you add 5 ice packets?
    // I also need 10 Vanilla cups.
    //
    // The frontend merges additional quantities.
    // =====================================================

    private static final Pattern EXPLICIT_CART_ADDITION_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|would)\\s+you\\s+)?"

                            + "(?:"

                            + "add|"

                            + "also\\s+add|"

                            + "include|"

                            + "also\\s+include|"

                            + "i\\s+also\\s+(?:want|need|would\\s+like)|"

                            + "i\\s+(?:want|need|would\\s+like)\\s+another|"

                            + "give\\s+me\\s+another|"

                            + "get\\s+me\\s+another"

                            + ")\\s+"

                            + "(?:(?:another|additional|an\\s+additional)\\s+)?"

                            + QUANTITY_EXPRESSION

                            + "(?=\\s|[.!?]|$)"
            );

    // =====================================================
    // NEW: DIRECT ADD-TO-CART COMMAND
    //
    // Do not match general questions such as:
    //
    // How do I add products to my cart?
    // =====================================================

    private static final Pattern DIRECT_ADD_TO_CART_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|would)\\s+you\\s+)?"

                            + "(?:"

                            + "add\\s+(?:this|these|it|them)"

                            + "(?:\\s+to\\s+(?:(?:my|the)\\s+)?cart)?"

                            + "|"

                            + "add\\s+to\\s+(?:(?:my|the)\\s+)?cart"

                            + ")"

                            + "(?:\\s+please)?"

                            + "[.!?\\s]*$"
            );

    // =====================================================
    // NEW: EXPLICIT CART CLEAR COMMAND
    // =====================================================

    private static final Pattern CLEAR_CART_COMMAND_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|would)\\s+you\\s+)?"

                            + "(?:"

                            + "(?:clear|empty)\\s+"

                            + "(?:(?:my|the|current|existing)\\s+)?"

                            + "(?:chatbot\\s+|shopping\\s+)?cart"

                            + "|"

                            + "remove\\s+(?:everything|all\\s+products|all\\s+items)"

                            + "(?:\\s+from\\s+(?:(?:my|the)\\s+)?"

                            + "(?:chatbot\\s+|shopping\\s+)?cart)?"

                            + ")"

                            + "(?:\\s+please)?"

                            + "[.!?\\s]*$"
            );

    // =====================================================
    // NEW: EXPLICIT PRODUCT REMOVAL COMMAND
    //
    // Examples:
    //
    // Remove 2 Chocolate tubs.
    // Delete Vanilla from my cart.
    // Remove the Chocolate flavour.
    //
    // A removal must never become a positive addition.
    // =====================================================

    private static final Pattern REMOVE_PRODUCT_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|would)\\s+you\\s+)?"

                            + "(?:remove|delete|subtract|take\\s+out)"

                            + "\\s+.+$"
            );

    // =====================================================
    // NEW: EXPLICIT CART UPDATE COMMAND
    //
    // Examples:
    //
    // Change Chocolate quantity to 10.
    // Update Vanilla to 8.
    // Set Chocolate quantity to 5.
    // Reduce Vanilla quantity.
    // Increase Chocolate quantity by 2.
    //
    // These are not automatically additive requests.
    //
    // Current frontend blocks individual replacement
    // and removal operations.
    // =====================================================

    private static final Pattern UPDATE_CART_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|would)\\s+you\\s+)?"

                            + "(?:"

                            + "change|"

                            + "update|"

                            + "set|"

                            + "increase|"

                            + "decrease|"

                            + "reduce|"

                            + "replace"

                            + ")\\s+.+$"
            );

    // =====================================================
    // NEW: EXPLICIT CART REPLACEMENT
    //
    // ChatbotService normally handles these commands
    // and normalizes them to a new selection request.
    //
    // Direct unprepared replacement commands remain
    // protected against accidental additive processing.
    // =====================================================

    private static final Pattern CART_REPLACEMENT_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "replace\\s+"

                            + "(?:(?:my|the|current|existing)\\s+)?"

                            + "(?:chatbot\\s+)?"

                            + "(?:cart|selection)\\s+with"

                            + "|"

                            + "start\\s+a\\s+new\\s+cart\\s+with"

                            + ")\\b"
            );

    // =====================================================
    // NEW: DIRECT CART VIEW COMMAND
    // =====================================================

    private static final Pattern CART_VIEW_COMMAND_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "(?:show|view|display|open)"

                            + "(?:\\s+me)?"

                            + "\\s+"

                            + "(?:(?:my|the|current)\\s+)?"

                            + "(?:chatbot\\s+|shopping\\s+)?cart"

                            + "|"

                            + "my\\s+(?:chatbot\\s+|shopping\\s+)?cart"

                            + "|"

                            + "show\\s+my\\s+selection"

                            + "|"

                            + "show\\s+order\\s+selection"

                            + "|"

                            + "what\\s+is\\s+in\\s+(?:my|the)\\s+cart"

                            + "|"

                            + "what's\\s+in\\s+(?:my|the)\\s+cart"

                            + "|"

                            + "cart"

                            + ")"

                            + "(?:\\s+please)?"

                            + "[.!?\\s]*$"
            );

    // =====================================================
    // NEW: DIRECT EXISTING CART TOTAL COMMAND
    //
    // Identifies read-only calculations.
    // =====================================================

    private static final Pattern CART_TOTAL_COMMAND_PATTERN =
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

                            + "calculate\\s+cart\\s+total|"

                            + "calculate\\s+my\\s+cart\\s+total|"

                            + "show\\s+me\\s+the\\s+total|"

                            + "show\\s+me\\s+my\\s+total|"

                            + "show\\s+the\\s+total|"

                            + "show\\s+my\\s+total|"

                            + "total|"

                            + "subtotal"

                            + ")"

                            + "(?:\\s+please)?"

                            + "[.!?\\s]*$"
            );

    // =====================================================
    // NEW: INFORMATIONAL PRODUCT PRICE QUESTIONS
    //
    // Examples:
    //
    // How much would 10 Vanilla tubs cost?
    // What is the price of 5 Chocolate tubs?
    // Calculate the cost of 10 Vanilla cups.
    // I want to know the price of 5 Chocolate tubs.
    //
    // These must not modify conversational cart quantities.
    // =====================================================

    private static final Pattern PRICE_CALCULATION_QUESTION_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "how\\s+much\\b|"

                            + "what\\s+(?:is|are|would\\s+be)\\b|"

                            + "calculate\\b|"

                            + "estimate\\b|"

                            + "tell\\s+me\\b|"

                            + "show\\s+me\\b|"

                            + "i\\s+(?:want|need|would\\s+like)\\s+to\\s+know\\b"

                            + ")"
            );

    // =====================================================
    // NEW: EXPLICIT CHECKOUT COMMAND
    //
    // Must not create another product selection.
    // =====================================================

    private static final Pattern CHECKOUT_COMMAND_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:can|could|may)\\s+i\\s+)?"

                            + "(?:"

                            + "checkout|"

                            + "check\\s+out|"

                            + "proceed\\s+to\\s+checkout|"

                            + "continue\\s+to\\s+checkout|"

                            + "go\\s+to\\s+checkout|"

                            + "start\\s+checkout|"

                            + "begin\\s+checkout|"

                            + "confirm\\s*(?:&|and)\\s*continue\\s+to\\s+order"

                            + ")"

                            + "(?=\\s|[.!?]|$)"
            );

    // =====================================================
    // NEW: EXPLICIT PLACE ORDER COMMAND
    //
    // Intent detection does not authorize or submit orders.
    // =====================================================

    private static final Pattern PLACE_ORDER_COMMAND_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "place\\s+(?:(?:my|the|an)\\s+)?order|"

                            + "confirm\\s+(?:(?:my|the)\\s+)?order|"

                            + "submit\\s+(?:(?:my|the)\\s+)?order|"

                            + "complete\\s+(?:(?:my|the)\\s+)?order|"

                            + "finish\\s+(?:(?:my|the)\\s+)?order|"

                            + "confirm\\s*(?:&|and)\\s*place\\s+"

                            + "(?:(?:my|the)\\s+)?order"

                            + ")"

                            + "(?=\\s|[.!?]|$)"
            );

    // =====================================================
    // NEW: NEGATED PRODUCT OR CART COMMAND
    //
    // Examples:
    //
    // Do not add 5 Chocolate tubs.
    // Don't order 10 Vanilla cups.
    // Please don't change my cart.
    //
    // Never convert an explicitly negated request into
    // an actual product selection.
    // =====================================================

    private static final Pattern NEGATED_CART_COMMAND_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "do\\s+not|"

                            + "don't|"

                            + "never"

                            + ")\\s+"

                            + "(?:"

                            + "add|"

                            + "include|"

                            + "order|"

                            + "buy|"

                            + "purchase|"

                            + "remove|"

                            + "delete|"

                            + "clear|"

                            + "empty|"

                            + "change|"

                            + "update|"

                            + "replace|"

                            + "confirm|"

                            + "submit"

                            + ")\\b"
            );

    // =====================================================
    // PAYMENT AND PRODUCT SEPARATOR NORMALIZATION
    // =====================================================

    private static final Pattern PAYMENT_SEPARATOR_PATTERN =
            Pattern.compile("[\\s_-]+");

    // =====================================================
    // CREATIVE WRITING ACTION DETECTION
    // =====================================================

    private static final Pattern CREATIVE_ACTION_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "write|"

                            + "create|"

                            + "generate|"

                            + "compose|"

                            + "draft|"

                            + "design|"

                            + "suggest|"

                            + "recommend|"

                            + "give|"

                            + "provide|"

                            + "make|"

                            + "invent|"

                            + "rewrite|"

                            + "improve|"

                            + "tell"

                            + ")\\b"
            );

    // =====================================================
    // CREATIVE WRITING FORMAT DETECTION
    // =====================================================

    private static final Pattern CREATIVE_FORMAT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "slogans?|"

                            + "taglines?|"

                            + "catchphrases?|"

                            + "captions?|"

                            + "poems?|"

                            + "poetry|"

                            + "stories|"

                            + "story|"

                            + "jokes?|"

                            + "riddles?|"

                            + "advertisements?|"

                            + "adverts?|"

                            + "advertising\\s+copy|"

                            + "marketing\\s+copy|"

                            + "promotional\\s+text|"

                            + "social\\s+media\\s+posts?|"

                            + "social\\s+media\\s+captions?|"

                            + "instagram\\s+captions?|"

                            + "facebook\\s+posts?|"

                            + "greeting\\s+messages?|"

                            + "birthday\\s+wishes?|"

                            + "invitation\\s+messages?|"

                            + "creative\\s+descriptions?|"

                            + "creative\\s+writing"

                            + ")\\b"
            );

    // =====================================================
    // DIRECT CREATIVE REQUEST PATTERN
    // =====================================================

    private static final Pattern DIRECT_CREATIVE_REQUEST_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:(?:"

                            + "a|an|one|some|"

                            + "short|creative|catchy|"

                            + "funny|simple|beautiful|"

                            + "memorable|unique|"

                            + "[0-9]+|two|three|four|five"

                            + ")\\s+)*"

                            + "(?:"

                            + "slogans?|"

                            + "taglines?|"

                            + "catchphrases?|"

                            + "captions?|"

                            + "poems?|"

                            + "stories|"

                            + "story|"

                            + "jokes?|"

                            + "riddles?|"

                            + "advertisements?|"

                            + "social\\s+media\\s+posts?|"

                            + "social\\s+media\\s+captions?|"

                            + "birthday\\s+wishes?|"

                            + "invitation\\s+messages?|"

                            + "creative\\s+descriptions?"

                            + ")\\b"
            );

    // =====================================================
    // EDUCATIONAL QUESTION DETECTION
    // =====================================================

    private static final Pattern EDUCATIONAL_QUESTION_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "why\\b|"

                            + "how\\b|"

                            + "what\\s+happens\\b|"

                            + "what\\s+causes\\b|"

                            + "what\\s+makes\\b|"

                            + "what\\s+affects\\b|"

                            + "what\\s+does\\b|"

                            + "what\\s+are\\s+the\\s+effects\\b|"

                            + "what\\s+are\\s+the\\s+benefits\\b|"

                            + "what\\s+is\\s+the\\s+science\\b|"

                            + "what\\s+is\\s+the\\s+difference\\b|"

                            + "what\\s+are\\s+the\\s+differences\\b|"

                            + "what\\s+is\\s+the\\s+purpose\\b|"

                            + "what\\s+is\\s+the\\s+role\\b|"

                            + "what\\s+is\\s+the\\s+function\\b|"

                            + "what\\s+is\\s+the\\s+effect\\b|"

                            + "what\\s+is\\s+the\\s+reason\\b|"

                            + "what\\s+is\\s+the\\s+importance\\b|"

                            + "what\\s+is\\s+meant\\s+by\\b|"

                            + "what\\s+is\\b|"

                            + "what\\s+are\\b|"

                            + "explain\\b|"

                            + "describe\\b|"

                            + "compare\\b|"

                            + "define\\b|"

                            + "tell\\s+me\\s+why\\b|"

                            + "tell\\s+me\\s+how\\b|"

                            + "tell\\s+me\\s+about\\b|"

                            + "can\\s+you\\s+explain\\b|"

                            + "could\\s+you\\s+explain\\b|"

                            + "can\\s+you\\s+describe\\b|"

                            + "could\\s+you\\s+describe\\b|"

                            + "i\\s+want\\s+to\\s+know\\s+why\\b|"

                            + "i\\s+want\\s+to\\s+know\\s+how\\b"

                            + ")"
            );

    // =====================================================
    // EDUCATIONAL PROCESS REFERENCES
    // =====================================================

    private static final Pattern EDUCATIONAL_PROCESS_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            // Physical changes.

                            + "melts?|melted|melting|"

                            + "freezes?|freezing|frozen|"

                            + "refreezes?|refreezing|"

                            + "thaws?|thawing|"

                            + "solid|liquid|phase\\s+change|"

                            + "temperature|heat|heating|cooling|"

                            + "freezing\\s+point|melting\\s+point|"

                            + "depression|"

                            + "dissolve|dissolves|dissolved|dissolving|"

                            // General production.

                            + "made|make|making|prepared|preparation|"

                            + "produced|production|"

                            + "churn|churns|churning|churned|"

                            + "pasteurization|pasteurisation|"

                            + "pasteurized|pasteurised|"

                            + "homogenization|homogenisation|"

                            + "fermentation|fermented|"

                            // Ingredients and food science.

                            + "ingredients?|sugars?|salt|proteins?|"

                            + "protein\\s+structures?|"

                            + "fats?|fat\\s+droplets?|air|overrun|"

                            + "stabilizers?|stabilisers?|emulsifiers?|"

                            + "emulsification|emulsion|emulsions|"

                            + "pigments?|additives?|colouring|coloring|"

                            // Texture and structure.

                            + "texture|creamy|creaminess|smooth|"

                            + "smoothness|icy|grainy|density|volume|"

                            + "structure|crystals?|"

                            + "crystallization|crystallisation|"

                            + "softens?|softening|hardens?|hardening|"

                            // Storage.

                            + "storage|stored|store|preserve|"

                            + "preserved|preservation|shelf\\s+life|"

                            // Appearance and colour.

                            + "white|whiteness|colours?|colors?|"

                            + "coloured|colored|appearance|"

                            + "light\\s+scattering|scattering|"

                            + "reflects?|reflection|"

                            // Scientific explanations.

                            + "difference|differences|different|"

                            + "similarities|purpose|role|"

                            + "function|functions|effect|effects|"

                            + "affect|affects|science|scientific|"

                            + "composition|properties"

                            + ")\\b"
            );

    // =====================================================
    // EDUCATIONAL SUBJECT REFERENCES
    // =====================================================

    private static final Pattern EDUCATIONAL_SUBJECT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "ice[\\s-]*creams?|"

                            + "ice|water|milk|cream|dairy|"

                            + "frozen\\s+desserts?|desserts?|"

                            + "sorbets?|gelato|sherbet|sherbets|"

                            + "yoghurts?|yogurts?|"

                            + "popsicles?|sundaes?|"

                            + "frozen\\s+food|ice\\s+crystals?|"

                            + "freezers?|refrigerators?|"

                            + "sugars?|salt|"

                            + "stabilizers?|stabilisers?|"

                            + "emulsifiers?|proteins?|"

                            + "fat\\s+droplets?"

                            + ")\\b"
            );

    // =====================================================
    // GUEST COUNT DETECTION
    // =====================================================

    private static final Pattern GUEST_COUNT_PATTERN =
            Pattern.compile(

                    "\\b[0-9]+\\s*"

                            + "(?:"

                            + "attending\\s+|"

                            + "expected\\s+|"

                            + "invited\\s+"

                            + ")?"

                            + "(?:"

                            + "guests?|people|persons?|children|kids|"

                            + "adults?|participants?|attendees?"

                            + ")\\b"
            );

    // =====================================================
    // GUEST-COUNT-ONLY FOLLOW-UP
    // =====================================================

    private static final Pattern GUEST_COUNT_ONLY_PATTERN =
            Pattern.compile(

                    "^(?:"

                            + "there\\s+will\\s+be\\s+|"

                            + "there\\s+are\\s+|"

                            + "we\\s+are\\s+expecting\\s+|"

                            + "we're\\s+expecting\\s+|"

                            + "we\\s+expect\\s+|"

                            + "we\\s+will\\s+have\\s+|"

                            + "we\\s+have\\s+|"

                            + "i\\s+am\\s+expecting\\s+|"

                            + "i'm\\s+expecting\\s+|"

                            + "i\\s+expect\\s+|"

                            + "i\\s+will\\s+have\\s+|"

                            + "i\\s+have\\s+|"

                            + "it\\s+will\\s+be\\s+for\\s+|"

                            + "it\\s+is\\s+for\\s+|"

                            + "for\\s+"

                            + ")?"

                            + "(?:about\\s+|around\\s+|approximately\\s+)?"

                            + "[0-9]+\\s*"

                            + "(?:guests?|people|persons?|children|kids|"

                            + "adults?|participants?|attendees?)"

                            + "(?:\\s+(?:in\\s+total|will\\s+attend))?"

                            + "[.!?\\s]*$"
            );

    // =====================================================
    // GENERAL SERVING ESTIMATE REFERENCES
    // =====================================================

    private static final Pattern SERVING_ADVICE_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                            + "how\\s+many|"

                            + "how\\s+much|"

                            + "what\\s+do\\s+you\\s+suggest|"

                            + "what\\s+would\\s+you\\s+suggest|"

                            + "what\\s+do\\s+you\\s+recommend|"

                            + "what\\s+would\\s+you\\s+recommend|"

                            + "what\\s+should\\s+i\\s+serve|"

                            + "what\\s+can\\s+i\\s+serve|"

                            + "what\\s+should\\s+i\\s+prepare|"

                            + "what\\s+can\\s+i\\s+prepare|"

                            + "suggestions?|ideas?|recommendations?|"

                            + "suggest|recommend|servings?|portions?|"

                            + "enough|"

                            + "help\\s+me\\s+plan"

                            + ")\\b"
            );

    // =====================================================
    // UPDATED EXPLICIT PURCHASE LANGUAGE
    // =====================================================

    private static final Pattern EXPLICIT_PURCHASE_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                            + "(?:"

                            + "i\\s+want\\s+to\\s+order|"

                            + "i\\s+want\\s+to\\s+buy|"

                            + "i\\s+would\\s+like\\s+to\\s+order|"

                            + "i\\s+would\\s+like\\s+to\\s+buy|"

                            + "i'd\\s+like\\s+to\\s+order|"

                            + "i'd\\s+like\\s+to\\s+buy|"

                            + "can\\s+i\\s+order|"

                            + "can\\s+i\\s+buy|"

                            + "could\\s+i\\s+order|"

                            + "could\\s+i\\s+buy|"

                            + "order|"

                            + "buy|"

                            + "purchase|"

                            + "add"

                            + ")\\b"
            );

    // =====================================================
    // UPDATED CUSTOMER INTENT DETECTION
    //
    // Existing public method signature preserved.
    //
    // Key priorities:
    //
    // 1. Restricted/private information protection.
    // 2. Basic conversation.
    // 3. Negated cart command protection.
    // 4. Explicit cart clearing/removal/replacement.
    // 5. Private order/payment status.
    // 6. Wholesale minimum and ordering guidance.
    // 7. Read-only cart calculations and validation.
    // 8. Direct cart view and checkout commands.
    // 9. Payment information and combined purchase requests.
    // 10. Existing business information.
    // 11. Explicit product additions.
    // 12. Creative, educational and celebration assistance.
    // 13. Natural-language product selections.
    // 14. Product catalogue enquiries.
    // 15. Existing hybrid fallback.
    // =====================================================

    public ChatbotIntent detectIntent(
            String message
    ) {

        String text =
                normalize(message);

        if (text.isBlank()) {

            return ChatbotIntent.UNKNOWN;
        }

        boolean hasQuantity =
                QUANTITY_PATTERN

                        .matcher(text)

                        .find();

        // =================================================
        // INTERNAL FACTORY OPERATIONS
        // =================================================

        if (containsAny(

                text,

                "payroll",

                "employee salary",

                "employee salaries",

                "fingerprint attendance",

                "employee records",

                "employee passwords",

                "admin password",

                "administrator password",

                "database password",

                "database credentials"

        )) {

            return ChatbotIntent.OUT_OF_SCOPE;
        }

        // =================================================
        // GREETING
        // =================================================

        if (text.matches(

                "^(hi|hello|hey|good morning|good afternoon|"

                        + "good evening)[!?.\\s]*$"

        )) {

            return ChatbotIntent.GREETING;
        }

        // =================================================
        // THANK YOU
        // =================================================

        if (text.matches(

                "^(thanks|thank you|thank you very much|"

                        + "thanks a lot)[!?.\\s]*$"

        )) {

            return ChatbotIntent.THANK_YOU;
        }

        // =================================================
        // GOODBYE
        // =================================================

        if (text.matches(

                "^(bye|goodbye|see you|see you later)[!?.\\s]*$"

        )) {

            return ChatbotIntent.GOODBYE;
        }

        // =================================================
        // NEW: NEGATED CART COMMAND PROTECTION
        //
        // Do not interpret "Do not add 5 Chocolate tubs"
        // as an actual product addition.
        // =================================================

        if (isNegatedCartCommand(text)) {

            return ChatbotIntent.GENERAL_QUESTION;
        }

        // =================================================
        // CLEAR SHOPPING CART
        // =================================================

        if (isClearCartRequest(text)) {

            return ChatbotIntent.CLEAR_CART;
        }

        // =================================================
        // PRIVATE ORDER AND PAYMENT STATUS
        //
        // Must remain above general cart validation,
        // payment information and product enquiries.
        // =================================================

        if (isPrivateOrderStatusRequest(text)) {

            return ChatbotIntent.ORDER_STATUS;
        }

        // =================================================
        // NEW: CART REPLACEMENT PROTECTION
        //
        // In the current architecture ChatbotService
        // prepares a replacement as a new selection.
        //
        // An unprepared replacement command must not
        // accidentally become an additive request.
        // =================================================

        if (

                CART_REPLACEMENT_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return ChatbotIntent.UPDATE_CART_QUANTITY;
        }

        // =================================================
        // REMOVE PRODUCT FROM SHOPPING CART
        // =================================================

        if (isRemoveFromCartRequest(text)) {

            return ChatbotIntent.REMOVE_FROM_CART;
        }

        // =================================================
        // UPDATE SHOPPING CART QUANTITY
        // =================================================

        if (isUpdateCartQuantityRequest(text)) {

            return ChatbotIntent.UPDATE_CART_QUANTITY;
        }

        // =================================================
        // WHOLESALE MINIMUM QUANTITY
        //
        // Must precede general price calculations.
        // =================================================

        if (containsAny(

                text,

                "minimum order",

                "minimum quantity",

                "minimum quantities",

                "minimum wholesale",

                "minimum purchase",

                "minimum units",

                "minimum amount",

                "minimum number of units",

                "minimum number of products",

                "minimum number of items",

                "at least how many",

                "least number of units"

        )) {

            return ChatbotIntent.WHOLESALE_MINIMUM_QUANTITY;
        }

        // =================================================
        // ORDERING INSTRUCTIONS
        //
        // Must precede direct checkout/place-order matching.
        // =================================================

        if (containsAny(

                text,

                "how to order",

                "how do i order",

                "how can i order",

                "how to place an order",

                "how do i place an order",

                "how can i place an order",

                "how do i place my order",

                "how can i place my order",

                "how to place my order",

                "how do i complete my order",

                "how can i complete my order",

                "how to complete my order",

                "ordering process",

                "order process",

                "steps to order",

                "how to add to cart",

                "how do i add to cart",

                "how can i add to cart",

                "how do i add products to my cart",

                "how can i add products to my cart",

                "how to checkout",

                "how do i checkout",

                "how can i checkout"

        )) {

            return ChatbotIntent.HOW_TO_ORDER;
        }

        // =================================================
        // NEW: READ-ONLY EXISTING CART TOTAL
        //
        // Example:
        //
        // Calculate my cart total.
        //
        // RuleBasedChatbotService returns:
        //
        // orderSelection = null
        // =================================================

        if (isExistingCartTotalRequest(text)) {

            return ChatbotIntent.CALCULATE_ORDER_TOTAL;
        }

        // =================================================
        // VALIDATE EXISTING ORDER SELECTION
        //
        // Read-only operation.
        // =================================================

        if (isValidateSelectionRequest(text)) {

            return ChatbotIntent.VALIDATE_ORDER_SELECTION;
        }

        // =================================================
        // NEW: DIRECT CART VIEW
        //
        // Evaluated before broad product matching.
        // =================================================

        if (isViewCartRequest(text)) {

            return ChatbotIntent.VIEW_CART;
        }

        // =================================================
        // NEW: DIRECT CHECKOUT COMMAND
        //
        // Must not become a new ADD_TO_CART instruction.
        // =================================================

        if (

                CHECKOUT_COMMAND_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return ChatbotIntent.CHECKOUT;
        }

        // =================================================
        // NEW: DIRECT PLACE ORDER COMMAND
        //
        // Only routes to existing checkout guidance.
        // No authorization or order creation occurs here.
        // =================================================

        if (

                PLACE_ORDER_COMMAND_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return ChatbotIntent.PLACE_ORDER;
        }

        // =================================================
        // NEW: INFORMATIONAL PRICE CALCULATION
        //
        // Check before combined payment and product order
        // handling to prevent accidental cart additions.
        // =================================================

        if (isInformationalPriceCalculation(

                text,

                hasQuantity

        )) {

            return ChatbotIntent.CALCULATE_ORDER_TOTAL;
        }

        // =================================================
        // PAYMENT INFORMATION
        //
        // Preserve combined order and payment requests.
        // =================================================

        if (isPaymentInformationRequest(text)) {

            if (

                    hasQuantity

                    &&

                    isAddToCartRequest(

                            text,

                            hasQuantity
                    )

            ) {

                return ChatbotIntent.ADD_TO_CART;
            }

            if (

                    hasQuantity

                    &&

                    isExplicitOrderRequestWithPayment(text)

            ) {

                return ChatbotIntent.CREATE_ORDER_SELECTION;
            }

            if (isOrderTotalRequest(

                    text,

                    hasQuantity

            )) {

                return ChatbotIntent.CALCULATE_ORDER_TOTAL;
            }

            return ChatbotIntent.PAYMENT_METHODS;
        }

        // =================================================
        // WHOLESALE REGISTRATION
        // =================================================

        if (containsAny(

                text,

                "register",

                "registration",

                "sign up",

                "signup",

                "create account",

                "create an account",

                "create wholesale account",

                "create a wholesale account",

                "become a wholesale customer",

                "register my business",

                "register my shop",

                "register as a wholesale customer"

        )) {

            return ChatbotIntent.REGISTER_WHOLESALE;
        }

        // =================================================
        // AUTHENTICATION
        // =================================================

        if (containsAny(

                text,

                "login",

                "log in",

                "sign in",

                "signin",

                "sign into my account",

                "access my account"

        )) {

            return ChatbotIntent.LOGIN_REQUIRED;
        }

        // =================================================
        // DELIVERY INFORMATION
        // =================================================

        if (containsAny(

                text,

                "delivery",

                "deliver to",

                "deliver ice cream",

                "deliver products",

                "shipping",

                "delivery charge",

                "delivery charges",

                "delivery fee",

                "delivery fees",

                "delivery address",

                "delivery locations",

                "delivery areas"

        )) {

            return ChatbotIntent.DELIVERY_INFORMATION;
        }

        // =================================================
        // CONTACT INFORMATION
        // =================================================

        if (containsAny(

                text,

                "contact",

                "contact details",

                "telephone",

                "phone number",

                "contact number",

                "email address",

                "company address",

                "factory address",

                "contact information"

        )) {

            return ChatbotIntent.CONTACT_INFORMATION;
        }

        // =================================================
        // BUSINESS HOURS
        // =================================================

        if (containsAny(

                text,

                "opening hours",

                "business hours",

                "working hours",

                "closing time",

                "opening time",

                "what time do you open",

                "what time do you close",

                "when do you open",

                "when do you close"

        )) {

            return ChatbotIntent.BUSINESS_HOURS;
        }

        // =================================================
        // UPDATED EXPLICIT PRODUCT ADDITION
        //
        // Return ADD_TO_CART only for an actual addition
        // command, not an informational cart question.
        // =================================================

        if (isAddToCartRequest(

                text,

                hasQuantity

        )) {

            return ChatbotIntent.ADD_TO_CART;
        }

        // =================================================
        // ORDER TOTAL CALCULATION
        // =================================================

        if (isOrderTotalRequest(

                text,

                hasQuantity

        )) {

            return ChatbotIntent.CALCULATE_ORDER_TOTAL;
        }

        // =================================================
        // CREATIVE WRITING REQUEST
        // =================================================

        if (isCreativeRequest(text)) {

            return ChatbotIntent.GENERAL_QUESTION;
        }

        // =================================================
        // GENERAL EDUCATIONAL QUESTION
        // =================================================

        if (isGeneralEducationalRequest(text)) {

            return ChatbotIntent.GENERAL_QUESTION;
        }

        // =================================================
        // GENERAL CELEBRATION ASSISTANCE
        // =================================================

        if (isGeneralCelebrationRequest(text)) {

            return ChatbotIntent.GENERAL_QUESTION;
        }

        // =================================================
        // GUEST COUNT AND SERVING FOLLOW-UP
        // =================================================

        if (isGuestCountFollowUp(text)) {

            return ChatbotIntent.GENERAL_QUESTION;
        }

        // =================================================
        // NATURAL-LANGUAGE PRODUCT ORDER REQUEST
        // =================================================

        if (

                hasQuantity

                &&

                isExplicitProductOrderRequest(text)

        ) {

            return ChatbotIntent.CREATE_ORDER_SELECTION;
        }

        // =================================================
        // EXISTING CHECKOUT EXPRESSION FALLBACK
        // =================================================

        if (containsAny(

                text,

                "checkout",

                "check out",

                "proceed to checkout",

                "continue to checkout",

                "go to checkout"

        )) {

            return ChatbotIntent.CHECKOUT;
        }

        // =================================================
        // EXISTING PLACE ORDER EXPRESSION FALLBACK
        // =================================================

        if (containsAny(

                text,

                "place order",

                "place an order",

                "place my order",

                "confirm order",

                "confirm my order",

                "submit order",

                "submit my order",

                "complete order",

                "complete my order",

                "finish my order"

        )) {

            return ChatbotIntent.PLACE_ORDER;
        }

        // =================================================
        // PRODUCT PRICE ENQUIRIES
        // =================================================

        if (containsAny(

                text,

                "price",

                "prices",

                "pricing",

                "how much",

                "cost",

                "costs",

                "selling price",

                "selling prices",

                "unit price",

                "unit prices",

                "price list",

                "price lists",

                "wholesale price",

                "wholesale prices"

        )) {

            return ChatbotIntent.PRODUCT_PRICE;
        }

        // =================================================
        // EXPLICIT PRODUCT COLLECTION REQUEST
        // =================================================

        if (isProductCollectionRequest(text)) {

            return ChatbotIntent.BROWSE_PRODUCTS;
        }

        // =================================================
        // EXPLICIT FLAVOUR LISTING REQUEST
        // =================================================

        if (isFlavourListingRequest(text)) {

            return ChatbotIntent.PRODUCT_FLAVOURS;
        }

        // =================================================
        // PRODUCT AVAILABILITY
        // =================================================

        if (isProductAvailabilityRequest(text)) {

            return ChatbotIntent.PRODUCT_AVAILABILITY;
        }

        // =================================================
        // PRODUCT FLAVOURS
        // =================================================

        if (containsAny(

                text,

                "flavour",

                "flavor",

                "flavours",

                "flavors",

                "flavour options",

                "flavor options"

        )) {

            return ChatbotIntent.PRODUCT_FLAVOURS;
        }

        // =================================================
        // PRODUCT RECOMMENDATIONS
        // =================================================

        if (containsAny(

                text,

                "recommend",

                "recommendation",

                "recommendations",

                "suggest",

                "best product",

                "best products",

                "suitable product",

                "suitable products",

                "what should i buy"

        )) {

            return ChatbotIntent.PRODUCT_RECOMMENDATION;
        }

        // =================================================
        // WHOLESALE BUSINESS INFORMATION
        // =================================================

        if (containsAny(

                text,

                "wholesale",

                "bulk order",

                "bulk orders",

                "business order",

                "business orders",

                "bulk purchase",

                "bulk purchases"

        )) {

            return ChatbotIntent.WHOLESALE_INFORMATION;
        }

        // =================================================
        // SPECIFIC PRODUCT INFORMATION
        // =================================================

        if (containsProductReference(text)) {

            return ChatbotIntent.PRODUCT_INFORMATION;
        }

        // =================================================
        // CHATBOT HELP
        // =================================================

        if (containsAny(

                text,

                "help",

                "what can you do",

                "how can you help",

                "what can you help me with",

                "assist me"

        )) {

            return ChatbotIntent.HELP;
        }

        // =================================================
        // UNKNOWN NATURAL-LANGUAGE MESSAGE
        //
        // Existing general AI fallback remains available.
        // =================================================

        return ChatbotIntent.UNKNOWN;
    }

    // =====================================================
    // NEW: NEGATED CART COMMAND DETECTION
    // =====================================================

    private boolean isNegatedCartCommand(
            String text
    ) {

        return text != null

                && !text.isBlank()

                && NEGATED_CART_COMMAND_PATTERN

                        .matcher(text)

                        .find();
    }

    // =====================================================
    // NEW: CLEAR CART REQUEST DETECTION
    // =====================================================

    private boolean isClearCartRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

        ) {

            return false;
        }

        if (

                CLEAR_CART_COMMAND_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return true;
        }

        return containsAny(

                text,

                "clear cart",

                "clear my cart",

                "clear shopping cart",

                "clear my shopping cart",

                "clear my chatbot cart",

                "empty cart",

                "empty my cart",

                "remove everything from my cart",

                "remove all products from my cart",

                "remove all items from my cart"

        );
    }

    // =====================================================
    // NEW: REMOVE PRODUCT FROM CART DETECTION
    //
    // Must also recognize removals without the word cart.
    // =====================================================

    private boolean isRemoveFromCartRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

        ) {

            return false;
        }

        if (containsAny(

                text,

                "remove from cart",

                "remove from my cart",

                "remove item",

                "remove product",

                "delete item",

                "delete product"

        )) {

            return true;
        }

        return REMOVE_PRODUCT_PATTERN

                        .matcher(text)

                        .matches()

                &&

                (

                        containsProductReference(text)

                        ||

                        containsAny(

                                text,

                                "cart",

                                "selection",

                                "quantity",

                                "quantities",

                                "item",

                                "items",

                                "unit",

                                "units"
                        )
                );
    }

    // =====================================================
    // NEW: UPDATE CART QUANTITY DETECTION
    //
    // Replacing a quantity differs from adding a new
    // quantity.
    // =====================================================

    private boolean isUpdateCartQuantityRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

        ) {

            return false;
        }

        if (containsAny(

                text,

                "update quantity",

                "change quantity",

                "increase quantity",

                "decrease quantity",

                "reduce quantity",

                "replace quantity",

                "set quantity",

                "update cart",

                "change cart",

                "change my cart",

                "update my cart",

                "update my selection",

                "change my selection"

        )) {

            return true;
        }

        return UPDATE_CART_PATTERN

                        .matcher(text)

                        .matches()

                &&

                (

                        containsProductReference(text)

                        ||

                        containsAny(

                                text,

                                "cart",

                                "selection",

                                "quantity",

                                "quantities",

                                "units",

                                "items"
                        )
                );
    }

    // =====================================================
    // NEW: VIEW CART REQUEST DETECTION
    //
    // Cart total requests and validation requests are
    // checked separately before this method.
    // =====================================================

    private boolean isViewCartRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

        ) {

            return false;
        }

        if (

                CART_VIEW_COMMAND_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return true;
        }

        return containsAny(

                text,

                "view cart",

                "view my cart",

                "show cart",

                "show my cart",

                "my shopping cart",

                "what have i selected",

                "what is in my cart",

                "what is in the cart",

                "what's in my cart",

                "open my cart",

                "open cart",

                "show my selection",

                "show order selection"

        );
    }

    // =====================================================
    // NEW: VALIDATE SELECTION REQUEST
    //
    // Read-only.
    //
    // The response must not be treated as an addition.
    // =====================================================

    private boolean isValidateSelectionRequest(
            String text
    ) {

        return containsAny(

                text,

                "validate selection",

                "validate my selection",

                "validate current selection",

                "check my selection",

                "check my order",

                "validate my cart",

                "validate cart",

                "check my cart",

                "check cart",

                "verify my cart",

                "verify my selection",

                "verify cart",

                "is my cart valid",

                "is my selection valid",

                "does my cart meet the minimum"

        );
    }

    // =====================================================
    // NEW: EXISTING CART TOTAL REQUEST
    //
    // Read-only.
    // =====================================================

    private boolean isExistingCartTotalRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (

                CART_TOTAL_COMMAND_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return true;
        }

        return containsAny(

                text,

                "cart total",

                "cart subtotal",

                "my order total",

                "my order subtotal",

                "my selection total",

                "my selection subtotal",

                "current cart total",

                "current cart subtotal",

                "current order total",

                "total of my cart",

                "total of the cart",

                "total for my cart",

                "subtotal of my cart",

                "calculate my cart",

                "calculate current cart",

                "calculate the cart",

                "how much is my cart",

                "how much is my order",

                "how much is my selection",

                "how much does my cart cost",

                "how much does my order cost",

                "what is my cart worth",

                "what is in my cart total"

        );
    }

    // =====================================================
    // NEW: INFORMATIONAL PRODUCT PRICE CALCULATION
    //
    // Price questions mentioning product quantities
    // must remain read-only.
    //
    // An explicit purchase with an attached price
    // question remains a purchase unless it is phrased
    // as an informational request.
    // =====================================================

    private boolean isInformationalPriceCalculation(

            String text,

            boolean hasQuantity

    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                !hasQuantity

        ) {

            return false;
        }

        // =============================================
        // A direct product addition should remain an
        // addition rather than becoming a quotation.
        // =============================================

        if (

                EXPLICIT_CART_ADDITION_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return false;
        }

        boolean informationalQuestion =

                PRICE_CALCULATION_QUESTION_PATTERN

                        .matcher(text)

                        .find()

                ||

                isInformationalOrderQuestion(text);

        if (!informationalQuestion) {

            return false;
        }

        boolean priceReference =

                containsAny(

                        text,

                        "price",

                        "prices",

                        "pricing",

                        "cost",

                        "costs",

                        "price for",

                        "price of",

                        "cost of",

                        "cost for",

                        "total price",

                        "total cost",

                        "order total",

                        "subtotal",

                        "how much for",

                        "how much is",

                        "how much are",

                        "how much would",

                        "how much does",

                        "how much do",

                        "how much will",

                        "quotation",

                        "quote"

                );

        // =============================================
        // Preserve serving guidance:
        //
        // How much ice cream would I need for 40 guests?
        //
        // This is not necessarily a price calculation.
        // =============================================

        boolean guestServingQuestion =

                GUEST_COUNT_PATTERN

                        .matcher(text)

                        .find()

                &&

                SERVING_ADVICE_PATTERN

                        .matcher(text)

                        .find()

                &&

                !containsAny(

                        text,

                        "price",

                        "prices",

                        "cost",

                        "costs",

                        "total price",

                        "total cost",

                        "quotation",

                        "quote"
                );

        return priceReference

                && !guestServingQuestion

                && !isCreativeRequest(text);
    }

    // =====================================================
    // GENERAL CREATIVE WRITING REQUEST DETECTION
    //
    // Existing English, Sinhala, Tamil and mixed-language
    // creative request support preserved.
    // =====================================================

    private boolean isCreativeRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (hasExplicitBusinessReference(text)) {

            return false;
        }

        if (

                EXPLICIT_PURCHASE_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return false;
        }

        if (

                DIRECT_CREATIVE_REQUEST_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return true;
        }

        boolean englishCreativeAction =
                CREATIVE_ACTION_PATTERN

                        .matcher(text)

                        .find();

        boolean englishCreativeFormat =
                CREATIVE_FORMAT_PATTERN

                        .matcher(text)

                        .find();

        // =============================================
        // SINHALA BUSINESS REFERENCE PROTECTION
        // =============================================

        boolean sinhalaBusinessReference =
                containsAnySubstring(

                        text,

                        "මිල",

                        "තොග",

                        "ඇණවුම්",

                        "ඇනවුම්",

                        "ගෙවීම්",

                        "ගෙවීම",

                        "ලබා ගත හැකි",

                        "තිබේද"
                );

        // =============================================
        // TAMIL BUSINESS REFERENCE PROTECTION
        // =============================================

        boolean tamilBusinessReference =
                containsAnySubstring(

                        text,

                        "விலை",

                        "மொத்த விற்பனை",

                        "ஆர்டர்",

                        "கட்டணம்",

                        "பணம் செலுத்த",

                        "கிடைக்குமா"
                );

        if (

                sinhalaBusinessReference

                ||

                tamilBusinessReference

        ) {

            return false;
        }

        // =============================================
        // SINHALA CREATIVE ACTIONS
        // =============================================

        boolean sinhalaCreativeAction =
                containsAnySubstring(

                        text,

                        "ලියන්න",

                        "ලියා දෙන්න",

                        "ලියලා දෙන්න",

                        "නිර්මාණය කරන්න",

                        "නිර්මාණය කර දෙන්න",

                        "සකස් කරන්න",

                        "ලබා දෙන්න",

                        "යෝජනා කරන්න",

                        "කියන්න",

                        "කියලා දෙන්න"
                );

        // =============================================
        // SINHALA CREATIVE FORMATS
        // =============================================

        boolean sinhalaCreativeFormat =
                containsAnySubstring(

                        text,

                        "ආදර්ශ පාඨ",

                        "ප්‍රචාරක පාඨ",

                        "ප්රචාරක පාඨ",

                        "නිර්මාණාත්මක පාඨ",

                        "කෙටි පාඨයක්",

                        "කවියක්",

                        "කෙටි කතාවක්",

                        "විහිළුවක්",

                        "විහිලු",

                        "දැන්වීමක්",

                        "සුබ පැතුම්",

                        "සමාජ මාධ්‍ය සටහන",

                        "ආරාධනා පණිවිඩ"
                );

        // =============================================
        // TAMIL CREATIVE ACTIONS
        // =============================================

        boolean tamilCreativeAction =
                containsAnySubstring(

                        text,

                        "எழுதுங்கள்",

                        "எழுதவும்",

                        "எழுதித் தரவும்",

                        "உருவாக்கவும்",

                        "உருவாக்குங்கள்",

                        "தரவும்",

                        "சொல்லுங்கள்",

                        "பரிந்துரைக்கவும்"
                );

        // =============================================
        // TAMIL CREATIVE FORMATS
        // =============================================

        boolean tamilCreativeFormat =
                containsAnySubstring(

                        text,

                        "விளம்பர வாசகம்",

                        "கவர்ச்சிகரமான வாசகம்",

                        "படைப்பாற்றல் வாசகம்",

                        "கவிதை",

                        "சிறுகதை",

                        "கதை",

                        "நகைச்சுவை",

                        "விளம்பரம்",

                        "வாழ்த்து செய்தி",

                        "சமூக ஊடக பதிவு",

                        "அழைப்புச் செய்தி"
                );

        boolean hasCreativeAction =

                englishCreativeAction

                        ||

                        sinhalaCreativeAction

                        ||

                        tamilCreativeAction;

        boolean hasCreativeFormat =

                englishCreativeFormat

                        ||

                        sinhalaCreativeFormat

                        ||

                        tamilCreativeFormat;

        return hasCreativeAction

                && hasCreativeFormat;
    }

    // =====================================================
    // GENERAL EDUCATIONAL QUESTION DETECTION
    // =====================================================

    private boolean isGeneralEducationalRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (hasExplicitBusinessReference(text)) {

            return false;
        }

        // =============================================
        // PRESERVE COMPANY-SPECIFIC ENQUIRIES
        // =============================================

        if (containsAny(

                text,

                "your ice cream",

                "your ice creams",

                "your factory",

                "your products",

                "your ingredients",

                "your manufacturing process",

                "your production process",

                "your recipe",

                "your recipes",

                "your secret recipe",

                "seventeen ice cream",

                "sathutu sina dairies",

                "company recipe",

                "factory recipe"

        )) {

            return false;
        }

        if (isExplicitPurchaseRequest(text)) {

            return false;
        }

        if (containsAny(

                text,

                "how much",

                "how many",

                "how to buy",

                "how to purchase"

        )) {

            return false;
        }

        // =============================================
        // ENGLISH EDUCATIONAL QUESTION
        // =============================================

        boolean explanatoryQuestion =
                EDUCATIONAL_QUESTION_PATTERN

                        .matcher(text)

                        .find();

        boolean educationalSubject =
                EDUCATIONAL_SUBJECT_PATTERN

                        .matcher(text)

                        .find();

        boolean educationalProcess =
                EDUCATIONAL_PROCESS_PATTERN

                        .matcher(text)

                        .find();

        if (

                explanatoryQuestion

                &&

                educationalSubject

                &&

                educationalProcess

        ) {

            return true;
        }

        // =============================================
        // SINHALA EDUCATIONAL QUESTION
        // =============================================

        boolean sinhalaBusinessReference =
                containsAnySubstring(

                        text,

                        "මිල",

                        "තොග",

                        "ඇණවුම්",

                        "ඇනවුම්",

                        "ගෙවීම්",

                        "ගෙවීම",

                        "ලබා ගත හැකි",

                        "තිබේද",

                        "ඔබේ නිෂ්පාදන",

                        "ඔබගේ නිෂ්පාදන",

                        "ඔබේ අයිස්ක්‍රීම්",

                        "ඔබගේ අයිස්ක්‍රීම්"
                );

        if (!sinhalaBusinessReference) {

            boolean sinhalaSubject =
                    containsAnySubstring(

                            text,

                            "අයිස්ක්‍රීම්",

                            "අයිස්ක්රීම්",

                            "අයිස් ක්‍රීම්",

                            "අයිස් ක්රීම්",

                            "අයිස් ක්‍රිම්",

                            "අයිස්",

                            "ශීත කළ ජලය",

                            "ජලය",

                            "කිරි",

                            "ක්‍රීම්",

                            "ක්රීම්",

                            "සීනි",

                            "ලුණු",

                            "මේදය",

                            "ප්‍රෝටීන්",

                            "ප්රෝටීන්",

                            "අතුරුපස",

                            "ස්ථායීකාරක",

                            "ඉමල්සිෆයර්",

                            "සෝබේ"
                    );

            boolean sinhalaQuestion =
                    containsAnySubstring(

                            text,

                            "ඇයි",

                            "ඇයිද",

                            "කුමක් නිසා",

                            "කුමක් සිදුවේද",

                            "මොකද",

                            "කෙසේද",

                            "කොහොමද",

                            "කරන්නේ කොහොමද",

                            "පැහැදිලි කරන්න",

                            "විස්තර කරන්න",

                            "අරමුණ",

                            "කාර්යය",

                            "වෙනස",

                            "බලපෑම",

                            "යනු කුමක්ද",

                            "මොනවාද"
                    );

            boolean sinhalaProcess =
                    containsAnySubstring(

                            text,

                            "දියව",

                            "දිය වෙ",

                            "දිය ව",

                            "ශීත",

                            "මිදෙ",

                            "උෂ්ණත්ව",

                            "සාදන",

                            "හදන",

                            "හදන්න",

                            "සකස්",

                            "නිපදව",

                            "ද්‍රව",

                            "ද්රව",

                            "ඝන",

                            "ගබඩා",

                            "දියර",

                            "සුදු",

                            "වර්ණ",

                            "පාට",

                            "වයනය",

                            "ඝනත්ව",

                            "වාතය",

                            "ස්ඵටික",

                            "ස්ථායීකාරක",

                            "මිශ්‍ර",

                            "මිශ්ර",

                            "කලවම්",

                            "අරමුණ",

                            "කාර්යය",

                            "වෙනස",

                            "බලපෑම",

                            "ආලෝකය"
                    );

            if (

                    sinhalaSubject

                    &&

                    sinhalaQuestion

                    &&

                    sinhalaProcess

            ) {

                return true;
            }
        }

        // =============================================
        // TAMIL EDUCATIONAL QUESTION
        // =============================================

        boolean tamilBusinessReference =
                containsAnySubstring(

                        text,

                        "விலை",

                        "மொத்த விற்பனை",

                        "ஆர்டர்",

                        "கட்டணம்",

                        "பணம் செலுத்த",

                        "கிடைக்குமா",

                        "உங்கள் தயாரிப்பு",

                        "உங்கள் ஐஸ்கிரீம்"
                );

        if (!tamilBusinessReference) {

            boolean tamilSubject =
                    containsAnySubstring(

                            text,

                            "ஐஸ்கிரீம்",

                            "ஐஸ் கிரீம்",

                            "பனிக்கட்டி",

                            "உறைந்த நீர்",

                            "தண்ணீர்",

                            "நீர்",

                            "பால்",

                            "கிரீம்",

                            "சர்க்கரை",

                            "சீனி",

                            "உப்பு",

                            "கொழுப்பு",

                            "புரதம்",

                            "இனிப்பு",

                            "நிலைப்படுத்தி",

                            "குழம்பாக்கி",

                            "சோர்பெட்"
                    );

            boolean tamilQuestion =
                    containsAnySubstring(

                            text,

                            "ஏன்",

                            "எப்படி",

                            "எவ்வாறு",

                            "என்ன நடக்கும்",

                            "என்ன நிகழும்",

                            "விளக்க",

                            "விவரிக்க",

                            "நோக்கம்",

                            "பங்கு",

                            "வேறுபாடு",

                            "வித்தியாசம்",

                            "தாக்கம்",

                            "என்றால் என்ன",

                            "என்ன"
                    );

            boolean tamilProcess =
                    containsAnySubstring(

                            text,

                            "உருக",

                            "உறை",

                            "வெப்பநிலை",

                            "வெப்பம்",

                            "குளிர்",

                            "தயாரிக்க",

                            "தயாரிப்பு",

                            "செய்ய",

                            "திட",

                            "திரவ",

                            "சேமிக்க",

                            "வெள்ளை",

                            "நிறம்",

                            "வண்ணம்",

                            "அமைப்பு",

                            "அடர்த்தி",

                            "காற்று",

                            "படிகம்",

                            "நிலைப்படுத்தி",

                            "கலக்க",

                            "கிளற",

                            "நோக்கம்",

                            "பங்கு",

                            "வேறுபாடு",

                            "வித்தியாசம்",

                            "தாக்கம்",

                            "ஒளி"
                    );

            return tamilSubject

                    && tamilQuestion

                    && tamilProcess;
        }

        return false;
    }

    // =====================================================
    // GENERAL CELEBRATION AND EVENT ASSISTANCE
    // =====================================================

    private boolean isGeneralCelebrationRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (isCreativeRequest(text)) {

            return false;
        }

        if (hasExplicitBusinessReference(text)) {

            return false;
        }

        if (isExplicitPurchaseRequest(text)) {

            return false;
        }

        // =============================================
        // ENGLISH CELEBRATION REQUEST
        // =============================================

        boolean eventReference =
                containsAny(

                        text,

                        "birthday",

                        "birthday party",

                        "birthday celebration",

                        "celebration",

                        "celebrations",

                        "party",

                        "parties",

                        "wedding",

                        "anniversary",

                        "family gathering",

                        "special occasion",

                        "small gathering",

                        "school event",

                        "office event",

                        "dessert station"
                );

        boolean adviceReference =
                containsAny(

                        text,

                        "ideas",

                        "idea",

                        "suggest",

                        "suggestion",

                        "suggestions",

                        "recommend",

                        "recommendation",

                        "recommendations",

                        "planning",

                        "plan",

                        "organize",

                        "organise",

                        "help me plan",

                        "how can i celebrate",

                        "how to celebrate",

                        "how to serve",

                        "how should i serve",

                        "serving ideas",

                        "dessert ideas",

                        "what should i serve",

                        "what can i serve"
                );

        boolean generalPlanningReference =
                containsAny(

                        text,

                        "ideas",

                        "idea",

                        "planning",

                        "plan",

                        "help me plan",

                        "how can i celebrate",

                        "how to celebrate",

                        "how to serve",

                        "how should i serve",

                        "serving ideas",

                        "dessert ideas",

                        "what should i serve",

                        "what can i serve",

                        "dessert station"
                );

        if (

                eventReference

                &&

                adviceReference

                &&

                (

                        !containsProductReference(text)

                        ||

                        generalPlanningReference
                )

        ) {

            return true;
        }

        // =============================================
        // SINHALA CELEBRATION REQUEST
        // =============================================

        boolean sinhalaBusinessReference =
                containsAnySubstring(

                        text,

                        "මිල",

                        "තොග",

                        "ඇණවුම්",

                        "ඇනවුම්",

                        "ගෙවීම්",

                        "ගෙවීම"
                );

        if (!sinhalaBusinessReference) {

            boolean sinhalaEvent =
                    containsAnySubstring(

                            text,

                            "උපන් දින",

                            "උපන්දිනය",

                            "උපන්දිනයක්",

                            "සාදය",

                            "සාදයක්",

                            "උත්සවය",

                            "උත්සවයක්",

                            "සැමරුම",

                            "විවාහ"
                    );

            boolean sinhalaAdvice =
                    containsAnySubstring(

                            text,

                            "අදහස්",

                            "අදහස",

                            "යෝජනා",

                            "සැලසුම්",

                            "පිළිගැන්වීමට",

                            "පිළිගන්වන්න"
                    );

            if (

                    sinhalaEvent

                    &&

                    sinhalaAdvice

            ) {

                return true;
            }
        }

        // =============================================
        // TAMIL CELEBRATION REQUEST
        // =============================================

        boolean tamilBusinessReference =
                containsAnySubstring(

                        text,

                        "விலை",

                        "மொத்த விற்பனை",

                        "ஆர்டர்",

                        "கட்டணம்",

                        "பணம் செலுத்த"
                );

        if (!tamilBusinessReference) {

            boolean tamilEvent =
                    containsAnySubstring(

                            text,

                            "பிறந்தநாள்",

                            "பிறந்த நாள்",

                            "விழா",

                            "கொண்டாட்டம்",

                            "கொண்டாட்டத்திற்கு",

                            "விருந்து",

                            "திருமணம்"
                    );

            boolean tamilAdvice =
                    containsAnySubstring(

                            text,

                            "யோசனை",

                            "யோசனைகள்",

                            "பரிந்துரை",

                            "திட்டமிட",

                            "வழங்க",

                            "பரிமாற"
                    );

            return tamilEvent

                    && tamilAdvice;
        }

        return false;
    }

    // =====================================================
    // GUEST COUNT FOLLOW-UP DETECTION
    //
    // Guest quantities must never automatically become
    // product quantities.
    // =====================================================

    private boolean isGuestCountFollowUp(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (isCreativeRequest(text)) {

            return false;
        }

        if (hasExplicitBusinessReference(text)) {

            return false;
        }

        if (isExplicitPurchaseRequest(text)) {

            return false;
        }

        if (

                GUEST_COUNT_ONLY_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return true;
        }

        boolean guestCount =
                GUEST_COUNT_PATTERN

                        .matcher(text)

                        .find();

        boolean servingAdvice =
                SERVING_ADVICE_PATTERN

                        .matcher(text)

                        .find();

        if (

                guestCount

                &&

                servingAdvice

        ) {

            return true;
        }

        // =============================================
        // SINHALA GUEST FOLLOW-UP
        // =============================================

        boolean sinhalaBusinessReference =
                containsAnySubstring(

                        text,

                        "මිල",

                        "තොග",

                        "ඇණවුම්",

                        "ඇනවුම්",

                        "ගෙවීම්",

                        "ගෙවීම"
                );

        if (!sinhalaBusinessReference) {

            boolean sinhalaGuestReference =
                    containsAnySubstring(

                            text,

                            "අමුත්තන්",

                            "අමුත්තෝ",

                            "දෙනෙක්",

                            "දෙනෙකු",

                            "ළමයි",

                            "ළමුන්"
                    );

            boolean sinhalaAdvice =
                    containsAnySubstring(

                            text,

                            "යෝජනා",

                            "අදහස්",

                            "කීයක්",

                            "කොපමණ",

                            "ප්‍රමාණයක්",

                            "ප්රමාණයක්",

                            "පිළිගැන්වීමට"
                    );

            if (

                    containsDigit(text)

                    &&

                    sinhalaGuestReference

                    &&

                    sinhalaAdvice

            ) {

                return true;
            }
        }

        // =============================================
        // TAMIL GUEST FOLLOW-UP
        // =============================================

        boolean tamilBusinessReference =
                containsAnySubstring(

                        text,

                        "விலை",

                        "மொத்த விற்பனை",

                        "ஆர்டர்",

                        "கட்டணம்",

                        "பணம் செலுத்த"
                );

        if (!tamilBusinessReference) {

            boolean tamilGuestReference =
                    containsAnySubstring(

                            text,

                            "விருந்தினர்கள்",

                            "விருந்தினர்களுக்கு",

                            "விருந்தினர்களுக்காக",

                            "பேர்",

                            "நபர்கள்",

                            "குழந்தைகள்"
                    );

            boolean tamilAdvice =
                    containsAnySubstring(

                            text,

                            "யோசனை",

                            "பரிந்துரை",

                            "எத்தனை",

                            "எவ்வளவு",

                            "அளவு",

                            "பரிமாற",

                            "வழங்க"
                    );

            return containsDigit(text)

                    && tamilGuestReference

                    && tamilAdvice;
        }

        return false;
    }

    // =====================================================
    // UPDATED EXPLICIT BUSINESS REQUEST PROTECTION
    //
    // General assistance must not override recognized
    // product, cart, account or payment operations.
    // =====================================================

    private boolean hasExplicitBusinessReference(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        String businessText =
                PAYMENT_SEPARATOR_PATTERN

                        .matcher(text)

                        .replaceAll(" ")

                        .trim();

        return containsAny(

                businessText,

                // PRICING

                "price",

                "prices",

                "pricing",

                "cost",

                "costs",

                "how much is",

                "how much are",

                "how much would it cost",

                "how much does",

                "quotation",

                "quote",

                "discount",

                "discounts",

                "total amount",

                "subtotal",

                "unit price",

                "unit prices",

                "selling price",

                "selling prices",

                // AVAILABILITY

                "available",

                "availability",

                "stock",

                "in stock",

                "out of stock",

                "sold out",

                "inventory",

                "do you have",

                "have you got",

                "do you sell",

                // CATALOGUE

                "catalogue",

                "catalog",

                "browse products",

                "show products",

                "show me products",

                "show me your",

                "show me available",

                "list products",

                "product list",

                "product id",

                "what products",

                "which products",

                "recommend products",

                "recommend some products",

                "recommend your products",

                "recommend some ice cream products",

                "product recommendation",

                "product recommendations",

                "what should i buy",

                // ORDERING AND CART

                "wholesale",

                "bulk order",

                "bulk orders",

                "bulk purchase",

                "order",

                "orders",

                "buy",

                "purchase",

                "cart",

                "cart total",

                "cart subtotal",

                "current selection",

                "my selection",

                "add to cart",

                "remove from cart",

                "clear cart",

                "update cart",

                "checkout",

                "check out",

                "place order",

                "confirm order",

                "minimum quantity",

                // PAYMENT AND AUTHENTICATION

                "payment",

                "payments",

                "pay",

                "cash",

                "cheque",

                "bank transfer",

                "credit",

                "login",

                "log in",

                "sign in",

                "register",

                "registration",

                "account",

                // DELIVERY

                "delivery",

                "shipping"

        )

                ||

                isProductCollectionRequest(
                        businessText
                )

                ||

                isFlavourListingRequest(
                        businessText
                );
    }

    // =====================================================
    // UPDATED EXPLICIT PURCHASE REQUEST PROTECTION
    //
    // Distinguishes actual purchase requests from
    // educational, creative and serving guidance.
    // =====================================================

    private boolean isExplicitPurchaseRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

        ) {

            return false;
        }

        if (

                GUEST_COUNT_ONLY_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return false;
        }

        // =============================================
        // NEW: EXPLICIT ADDITION REQUEST
        // =============================================

        if (

                EXPLICIT_CART_ADDITION_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return true;
        }

        if (

                EXPLICIT_PURCHASE_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return true;
        }

        // =============================================
        // CREATIVE REQUESTS ARE NOT PURCHASES
        // =============================================

        if (isCreativeRequest(text)) {

            return false;
        }

        if (containsAny(

                text,

                "ideas",

                "idea",

                "suggestions",

                "suggestion",

                "serving ideas",

                "dessert ideas"

        )) {

            return false;
        }

        if (

                DIRECT_ORDER_QUANTITY_PATTERN

                        .matcher(text)

                        .find()

                &&

                containsProductReference(text)

        ) {

            return true;
        }

        return Character.isDigit(
                        text.charAt(0)
                )

                && containsProductReference(text)

                && !GUEST_COUNT_PATTERN

                        .matcher(text)

                        .lookingAt();
    }

    // =====================================================
    // PRIVATE ORDER AND PAYMENT STATUS DETECTION
    //
    // Existing private account protection preserved.
    // =====================================================

    private boolean isPrivateOrderStatusRequest(
            String text
    ) {

        if (containsAny(

                text,

                "order status",

                "my order status",

                "where is my order",

                "where are my orders",

                "track my order",

                "track order",

                "order tracking",

                "my orders",

                "payment status",

                "my payment status",

                "status of my payment",

                "check my payment status",

                "has my payment been approved",

                "has my payment been verified",

                "has my payment been completed",

                "was my payment approved",

                "was my payment verified",

                "is my payment approved",

                "is my payment verified",

                "is my payment completed",

                "has my cheque cleared",

                "has my cheque been cleared",

                "has my check cleared",

                "has my cheque been approved",

                "has my bank transfer been verified",

                "is my bank transfer verified",

                "my outstanding balance",

                "my outstanding payment",

                "my outstanding payments",

                "my outstanding credit balance",

                "my credit balance",

                "my credit limit",

                "my credit eligibility",

                "my payment history",

                "my order history",

                "my delivery status"

        )) {

            return true;
        }

        boolean customerPaymentReference =
                containsAny(

                        text,

                        "my payment",

                        "my cheque",

                        "my check",

                        "my bank transfer",

                        "my bank slip",

                        "my payment reference",

                        "my payment receipt"
                );

        boolean statusReference =
                containsAny(

                        text,

                        "status",

                        "approved",

                        "approval",

                        "verified",

                        "verification",

                        "cleared",

                        "clearance",

                        "completed",

                        "received",

                        "rejected",

                        "pending"
                );

        return customerPaymentReference

                && statusReference;
    }

    // =====================================================
    // PAYMENT INFORMATION DETECTION
    //
    // Existing payment methods remain:
    //
    // CASH
    // BANK_TRANSFER
    // CHEQUE
    // CREDIT
    //
    // Unsupported methods continue to be recognized
    // for deterministic rejection.
    // =====================================================

    private boolean isPaymentInformationRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        String paymentText =
                PAYMENT_SEPARATOR_PATTERN

                        .matcher(text)

                        .replaceAll(" ")

                        .trim();

        // =============================================
        // GENERAL PAYMENT ENQUIRIES
        // =============================================

        if (containsAny(

                paymentText,

                "payment method",

                "payment methods",

                "payment option",

                "payment options",

                "payment type",

                "payment types",

                "payment mode",

                "payment modes",

                "payment information",

                "payment details",

                "payment terms",

                "available payment",

                "available payments",

                "accepted payment",

                "accepted payments",

                "how can i pay",

                "how do i pay",

                "how to pay",

                "how should i pay",

                "how will i pay",

                "can i pay",

                "could i pay",

                "may i pay",

                "ways to pay",

                "way to pay",

                "methods of payment",

                "method of payment",

                "modes of payment",

                "make a payment",

                "make payment",

                "complete payment",

                "submit payment",

                "pay for my order"

        )) {

            return true;
        }

        // =============================================
        // CASH PAYMENT
        // =============================================

        if (containsAny(

                paymentText,

                "cash",

                "cash payment",

                "cash payments",

                "pay cash",

                "pay by cash",

                "pay in cash",

                "pay using cash",

                "pay with cash",

                "accept cash",

                "cash accepted",

                "cash available"

        )) {

            return true;
        }

        // =============================================
        // BANK TRANSFER
        // =============================================

        if (containsAny(

                paymentText,

                "bank transfer",

                "bank transfers",

                "bank payment",

                "bank payments",

                "bank deposit",

                "bank deposits",

                "bank slip",

                "bank slips",

                "transfer payment",

                "transfer payments",

                "payment reference",

                "payment receipt",

                "pay by bank transfer",

                "pay using bank transfer",

                "pay through bank transfer",

                "pay with bank transfer",

                "bank transfer available"

        )) {

            return true;
        }

        // =============================================
        // CHEQUE PAYMENT
        // =============================================

        if (containsAny(

                paymentText,

                "cheque",

                "cheques",

                "cheque payment",

                "cheque payments",

                "pay by cheque",

                "pay using cheque",

                "pay with cheque",

                "accept cheque",

                "accept cheques",

                "cheque accepted",

                "cheque available",

                "cheque clearance",

                "cheque verification",

                "post dated cheque",

                "check payment",

                "check payments",

                "pay by check",

                "pay with check",

                "accept checks"

        )) {

            return true;
        }

        // =============================================
        // CREDIT PAYMENT
        // =============================================

        if (containsAny(

                paymentText,

                "credit",

                "credit payment",

                "credit payments",

                "credit option",

                "credit options",

                "credit terms",

                "credit facility",

                "credit facilities",

                "credit arrangement",

                "credit limit",

                "pay by credit",

                "pay on credit",

                "buy on credit",

                "purchase on credit",

                "order on credit",

                "accept credit",

                "credit available",

                "credit eligibility"

        )) {

            return true;
        }

        // =============================================
        // UNSUPPORTED PAYMENT METHODS
        // =============================================

        if (containsAny(

                paymentText,

                "cash on delivery",

                "cod",

                "card",

                "cards",

                "card payment",

                "card payments",

                "credit card",

                "credit cards",

                "debit card",

                "debit cards",

                "online card payment",

                "mobile payment",

                "mobile wallet",

                "paypal",

                "stripe",

                "google pay",

                "apple pay",

                "visa",

                "mastercard",

                "crypto payment",

                "cryptocurrency",

                "cryptocurrency payment",

                "bitcoin",

                "bitcoin payment"

        )) {

            return true;
        }

        return containsAny(

                paymentText,

                "payment",

                "payments",

                "pay",

                "paying"
        );
    }

    // =====================================================
    // EXPLICIT PRODUCT ORDER WITH PAYMENT
    // =====================================================

    private boolean isExplicitOrderRequestWithPayment(
            String text
    ) {

        if (isInformationalOrderQuestion(text)) {

            return false;
        }

        return isExplicitProductOrderRequest(text);
    }

    // =====================================================
    // UPDATED EXPLICIT PRODUCT ORDER REQUEST
    //
    // Reject read-only calculations, removal requests,
    // replacement requests and general assistance.
    // =====================================================

    private boolean isExplicitProductOrderRequest(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

                ||

                isInformationalOrderQuestion(text)

        ) {

            return false;
        }

        // =============================================
        // NEW: PROTECT READ-ONLY CART ENQUIRIES
        // =============================================

        if (

                isExistingCartTotalRequest(text)

                ||

                isValidateSelectionRequest(text)

                ||

                isClearCartRequest(text)

                ||

                isRemoveFromCartRequest(text)

                ||

                isUpdateCartQuantityRequest(text)

                ||

                CART_REPLACEMENT_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return false;
        }

        boolean hasQuantity =
                QUANTITY_PATTERN

                        .matcher(text)

                        .find();

        if (

                isInformationalPriceCalculation(

                        text,

                        hasQuantity
                )

        ) {

            return false;
        }

        // =============================================
        // EXCLUDE GENERAL ASSISTANCE
        // =============================================

        if (

                isCreativeRequest(text)

                ||

                isGeneralEducationalRequest(text)

                ||

                isGeneralCelebrationRequest(text)

                ||

                isGuestCountFollowUp(text)

        ) {

            return false;
        }

        if (

                GUEST_COUNT_ONLY_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return false;
        }

        // =============================================
        // REQUEST STARTS WITH A QUANTITY
        // =============================================

        if (Character.isDigit(text.charAt(0))) {

            if (

                    GUEST_COUNT_PATTERN

                            .matcher(text)

                            .lookingAt()

            ) {

                return false;
            }

            return true;
        }

        // =============================================
        // DIRECT QUANTIFIED PRODUCT REQUEST
        // =============================================

        if (

                DIRECT_ORDER_QUANTITY_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return true;
        }

        // =============================================
        // EXPLICIT PRODUCT REQUEST EXPRESSIONS
        // =============================================

        boolean explicitRequest =

                text.startsWith("i want ")

                ||

                text.startsWith("i need ")

                ||

                text.startsWith("i would like ")

                ||

                text.startsWith("i'd like ")

                ||

                text.startsWith("give me ")

                ||

                text.startsWith("can i get ")

                ||

                text.startsWith("can i order ")

                ||

                text.startsWith("can i buy ")

                ||

                text.startsWith("could i get ")

                ||

                text.startsWith("please order ")

                ||

                text.startsWith("please buy ")

                ||

                text.startsWith("please add ")

                ||

                text.startsWith("order ")

                ||

                text.startsWith("buy ");

        return explicitRequest

                && containsProductReference(text);
    }

    // =====================================================
    // UPDATED INFORMATIONAL ORDER QUESTION PROTECTION
    // =====================================================

    private boolean isInformationalOrderQuestion(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        return containsAny(

                text,

                "i want to know",

                "i need to know",

                "i would like to know",

                "i'd like to know",

                "i want to ask",

                "i would like to ask",

                "how do i order",

                "how can i order",

                "how to order",

                "how do i place",

                "how can i place",

                "how to place",

                "how do i add",

                "how can i add",

                "how to add",

                "can i pay",

                "could i pay",

                "may i pay"

        )

                &&

                !DIRECT_ORDER_QUANTITY_PATTERN

                        .matcher(text)

                        .find();
    }

    // =====================================================
    // UPDATED ADD-TO-CART DETECTION
    //
    // Critical correction:
    //
    // Only actual addition requests should create
    // ADD_TO_CART intentions.
    //
    // Excludes informational questions, cart removal,
    // quantity replacement and read-only calculations.
    // =====================================================

    private boolean isAddToCartRequest(

            String text,

            boolean hasQuantity

    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                isNegatedCartCommand(text)

                ||

                isInformationalOrderQuestion(text)

        ) {

            return false;
        }

        // =============================================
        // NEVER CONVERT CART EDITS INTO ADDITIONS
        // =============================================

        if (

                isClearCartRequest(text)

                ||

                isRemoveFromCartRequest(text)

                ||

                isUpdateCartQuantityRequest(text)

                ||

                CART_REPLACEMENT_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return false;
        }

        // =============================================
        // GUEST COUNTS ARE NOT PRODUCT QUANTITIES
        // =============================================

        if (

                GUEST_COUNT_ONLY_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return false;
        }

        // =============================================
        // CREATIVE REQUEST PROTECTION
        // =============================================

        if (isCreativeRequest(text)) {

            return false;
        }

        // =============================================
        // EXPLICIT NEW PRODUCT ADDITION
        // =============================================

        if (

                EXPLICIT_CART_ADDITION_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return true;
        }

        // =============================================
        // DIRECT ADD-TO-CART ACTION
        //
        // The existing order service validates whether
        // enough product details were supplied.
        // =============================================

        if (

                DIRECT_ADD_TO_CART_PATTERN

                        .matcher(text)

                        .matches()

        ) {

            return true;
        }

        // =============================================
        // EXISTING QUANTIFIED ADDITION EXPRESSIONS
        // =============================================

        return hasQuantity

                &&

                (

                        text.startsWith("add ")

                        ||

                        text.startsWith("please add ")

                        ||

                        text.startsWith("could you add ")

                        ||

                        text.startsWith("can you add ")

                        ||

                        text.startsWith("would you add ")

                        ||

                        text.startsWith("include ")

                        ||

                        text.startsWith("please include ")

                        ||

                        text.startsWith("also add ")

                        ||

                        text.startsWith("also include ")
                );
    }

    // =====================================================
    // UPDATED ORDER TOTAL CALCULATION DETECTION
    //
    // All calculation intentions are read-only under
    // the updated RuleBasedChatbotService.
    // =====================================================

    private boolean isOrderTotalRequest(

            String text,

            boolean hasQuantity

    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        if (isExistingCartTotalRequest(text)) {

            return true;
        }

        if (

                isInformationalPriceCalculation(

                        text,

                        hasQuantity
                )

        ) {

            return true;
        }

        // =============================================
        // An explicit new product addition should remain
        // additive, even when the customer also mentions
        // a subtotal or price.
        // =============================================

        if (

                EXPLICIT_CART_ADDITION_PATTERN

                        .matcher(text)

                        .find()

                ||

                DIRECT_ORDER_QUANTITY_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return false;
        }

        return containsAny(

                text,

                "total price",

                "order total",

                "cart total",

                "total cost",

                "subtotal",

                "how much is my order",

                "how much is my cart",

                "calculate total",

                "calculate my total",

                "calculate order total",

                "calculate cart total"

        )

                ||

                (

                        hasQuantity

                        &&

                        containsAny(

                                text,

                                "how much for",

                                "price for",

                                "price of",

                                "cost of",

                                "cost for",

                                "how much would"
                        )

                        &&

                        !isGuestServingQuestionWithoutPrice(text)
                );
    }

    // =====================================================
    // NEW: GUEST SERVING PROTECTION
    //
    // Prevents broad "how much would" matching from
    // converting general serving estimates into
    // wholesale price calculations.
    // =====================================================

    private boolean isGuestServingQuestionWithoutPrice(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        return GUEST_COUNT_PATTERN

                        .matcher(text)

                        .find()

                &&

                SERVING_ADVICE_PATTERN

                        .matcher(text)

                        .find()

                &&

                !containsAny(

                        text,

                        "price",

                        "prices",

                        "pricing",

                        "cost",

                        "costs",

                        "subtotal",

                        "total price",

                        "quotation",

                        "quote"
                );
    }

    // =====================================================
    // PRODUCT COLLECTION ENQUIRIES
    //
    // Existing catalogue matching preserved.
    // =====================================================

    private boolean isProductCollectionRequest(
            String text
    ) {

        return containsAny(

                text,

                "browse products",

                "show products",

                "show me products",

                "show all products",

                "show me all products",

                "product collection",

                "product catalogue",

                "product catalog",

                "what products",

                "what do you sell",

                "all products",

                "ice cream collection",

                "show me available ice cream products",

                "show available ice cream products",

                "show me available products",

                "show available products",

                "show me ice cream products",

                "what ice cream products are available",

                "what products are available",

                "which products are available",

                "list available products",

                "list all products",

                "available product catalogue",

                "available product catalog",

                "available ice cream products",

                "what ice cream products do you have",

                "what products do you have",

                "which products do you have",

                "show me your products",

                "show me your ice creams",

                "show me your ice cream products"
        );
    }

    // =====================================================
    // FLAVOUR LISTING ENQUIRIES
    // =====================================================

    private boolean isFlavourListingRequest(
            String text
    ) {

        return containsAny(

                text,

                "what flavour",

                "what flavor",

                "what flavours",

                "what flavors",

                "which flavour",

                "which flavor",

                "which flavours",

                "which flavors",

                "available flavours",

                "available flavors",

                "show me flavours",

                "show me flavors",

                "show available flavours",

                "show available flavors",

                "list flavours",

                "list flavors",

                "flavour options",

                "flavor options",

                "what ice cream flavours",

                "what ice cream flavors",

                "which ice cream flavours",

                "which ice cream flavors",

                "flavours do you have",

                "flavors do you have"
        );
    }

    // =====================================================
    // PRODUCT AVAILABILITY DETECTION
    // =====================================================

    private boolean isProductAvailabilityRequest(
            String text
    ) {

        if (containsAny(

                text,

                "in stock",

                "out of stock",

                "stock availability",

                "stock available",

                "availability",

                "is available",

                "are available",

                "currently available",

                "still available",

                "do you have"

        )) {

            return true;
        }

        boolean productReference =
                containsProductReference(text);

        boolean availabilityWord =
                containsAny(

                        text,

                        "available",

                        "stock",

                        "stocked",

                        "sold out",

                        "in inventory"
                );

        if (

                productReference

                &&

                availabilityWord

        ) {

            return true;
        }

        return productReference

                &&

                containsAny(

                        text,

                        "have you got",

                        "have you any",

                        "do you sell",

                        "are there",

                        "is there",

                        "do you still have",

                        "can i find"
                );
    }

    // =====================================================
    // CHECK PRODUCT REFERENCE
    //
    // Recognition keywords only.
    //
    // Actual product IDs and prices continue to come
    // from the verified factory catalogue.
    // =====================================================

    private boolean containsProductReference(
            String text
    ) {

        if (

                text == null

                ||

                text.isBlank()

        ) {

            return false;
        }

        String productText =
                PAYMENT_SEPARATOR_PATTERN

                        .matcher(text)

                        .replaceAll(" ")

                        .trim();

        return containsAny(

                productText,

                "ice cream",

                "ice creams",

                "icecream",

                "icecreams",

                "ice cream cup",

                "ice cream cups",

                "ice cream cone",

                "ice cream cones",

                "ice cream tub",

                "ice cream tubs",

                "cup",

                "cups",

                "tub",

                "tubs",

                "cone",

                "cones",

                "bag",

                "bags",

                "packet",

                "packets",

                "pack",

                "packs",

                "popsicle",

                "popsicles",

                "stick",

                "sticks",

                "bar",

                "bars",

                "bottle",

                "bottles",

                "yoghurt",

                "yogurt",

                "yoghurt drink",

                "yogurt drink",

                "vanilla",

                "chocolate",

                "strawberry",

                "fruit and nut",

                "fruit & nut",

                "product",

                "products"
        );
    }

    // =====================================================
    // CHECK WHETHER TEXT CONTAINS A DIGIT
    //
    // Existing Unicode support preserved.
    // =====================================================

    private boolean containsDigit(
            String text
    ) {

        return text != null

                &&

                text.codePoints()

                        .anyMatch(
                                Character::isDigit
                        );
    }

    // =====================================================
    // LOCAL LANGUAGE SUBSTRING MATCHING
    //
    // Sinhala and Tamil grammatical suffixes remain
    // supported through substring comparison.
    // =====================================================

    private boolean containsAnySubstring(

            String text,

            String... phrases

    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                phrases == null

        ) {

            return false;
        }

        for (String phrase : phrases) {

            if (

                    phrase == null

                    ||

                    phrase.isBlank()

            ) {

                continue;
            }

            String normalizedPhrase =
                    normalize(phrase);

            if (

                    !normalizedPhrase.isBlank()

                    &&

                    text.contains(normalizedPhrase)

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // CHECK WHETHER ANY COMPLETE PHRASE EXISTS
    //
    // Existing strict Unicode-aware boundaries retained.
    //
    // cash does not match cashier.
    // pay does not match payroll.
    // cup does not match cupcake.
    // credit does not match accredited.
    // =====================================================

    private boolean containsAny(

            String text,

            String... phrases

    ) {

        if (

                text == null

                ||

                text.isBlank()

                ||

                phrases == null

        ) {

            return false;
        }

        for (String phrase : phrases) {

            if (

                    phrase == null

                    ||

                    phrase.isBlank()

            ) {

                continue;
            }

            Pattern pattern =
                    Pattern.compile(

                            "(?<![\\p{L}\\p{M}\\p{N}])"

                                    + Pattern.quote(phrase)

                                    + "(?![\\p{L}\\p{M}\\p{N}])"
                    );

            if (pattern.matcher(text).find()) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // NORMALIZE CUSTOMER MESSAGE
    //
    // Matching purposes only.
    //
    // Original customer message is not modified before
    // being supplied to the existing order services.
    //
    // Product sizes and quantity expressions remain
    // available in the original request.
    // =====================================================

    private String normalize(
            String message
    ) {

        if (message == null) {

            return "";
        }

        return message

                .trim()

                .toLowerCase(Locale.ROOT)

                // Typographic apostrophes.

                .replace('\u2019', '\'')

                .replace('\u2018', '\'')

                // Non-breaking spaces.

                .replace('\u00A0', ' ')

                .replace('\u202F', ' ')

                // Unicode dash variants.

                .replace('\u2013', '-')

                .replace('\u2014', '-')

                // Matching-only removal of invisible
                // formatting characters.

                .replace("\u200B", "")

                .replace("\u200C", "")

                .replace("\u200D", "")

                .replace("\uFEFF", "")

                // Repeated whitespace.

                .replaceAll("[\\s\\p{Z}]+", " ")

                .trim();
    }
}