package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.client.FactoryBackendClient;
import com.seventeen.chatbot_service.client.FactoryBackendClient.FactoryBackendException;
import com.seventeen.chatbot_service.client.FactoryBackendClient.WholesalePriceRecord;

import com.seventeen.chatbot_service.dto.ChatbotOrderItem;
import com.seventeen.chatbot_service.dto.OrderSelectionRequest;
import com.seventeen.chatbot_service.dto.OrderSelectionResponse;

import java.math.BigDecimal;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

// =====================================================
// CHATBOT ORDER SERVICE
//
// Responsibilities:
//
// - Natural-language wholesale product selections.
// - Additional product quantity recognition.
// - Natural-language price calculation questions.
// - Product category recognition.
// - Product size recognition.
// - Product and flavour matching.
// - Multiple products in one customer message.
// - Payment preference recognition.
// - Verified wholesale catalogue prices.
// - Duplicate product/flavour quantity merging.
// - Wholesale minimum quantity validation.
// - Recognized event-purpose suffix removal.
// - Celebration and guest-count context.
// - Informational stock enquiry normalization.
//
// IMPORTANT:
//
// This service processes only the supplied product
// selection or current customer message.
//
// It does not automatically merge previous conversational
// cart items with newly requested products.
//
// The frontend conversational cart remains responsible
// for combining previous and newly requested selections.
//
// The complete combined selection can then be verified
// through the existing validate-selection endpoint.
//
// No actual order creation.
// No customer authentication.
// No payment processing.
// No direct PostgreSQL connection.
//
// The authenticated factory backend remains responsible
// for final order creation, physical stock validation,
// delivery charges and payment eligibility.
// =====================================================

@Service
public class ChatbotOrderService {

    // =====================================================
    // EXISTING ORDER VALIDATION LIMITS
    // =====================================================

    private static final int MAX_ORDER_ITEMS = 100;

    private static final int MAX_ITEM_QUANTITY = 100000;

    private static final int MAX_ORDER_MESSAGE_LENGTH = 500;

    private static final int MAX_PRODUCT_FIELD_LENGTH = 150;

    // =====================================================
    // NATURAL-LANGUAGE ORDER LINE
    //
    // Examples:
    //
    // 20 vanilla cups
    // 15 chocolate 1 litre tubs
    // 10 fruit and nut 500ml tubs
    // =====================================================

    private static final Pattern ORDER_LINE_PATTERN =
            Pattern.compile(
                    "^([0-9]+)\\s+(.+)$"
            );

    // =====================================================
    // NEW: NATURAL-LANGUAGE PRICE QUESTION NORMALIZATION
    //
    // Examples:
    //
    // How much would 10 vanilla 2L tubs cost?
    // How much will 10 vanilla 2L tubs cost me?
    // How much do 10 vanilla cups cost?
    // How much would 10 vanilla cups cost in total?
    // How much would 10 vanilla cups be?
    //
    // Extracts only the quantified product description.
    //
    // The word "cost" is removed only when it belongs
    // to a recognized price-question structure.
    //
    // Actual product descriptions remain strict.
    // =====================================================

    private static final Pattern PRICE_QUESTION_PATTERN =
            Pattern.compile(
                    "^how\\s+much\\s+"
                            + "(?:"
                            + "would|will|do|does|did|"
                            + "could|should"
                            + ")\\s+"
                            + "([0-9]+\\s+.+?)"
                            + "\\s+"
                            + "(?:"
                            + "cost(?:\\s+me)?|"
                            + "be"
                            + ")"
                            + "(?:\\s+in\\s+total)?"
                            + "\\s*$",

                    Pattern.DOTALL
            );

    // =====================================================
    // NEW: ADDITIONAL PRODUCT QUANTITY EXPRESSIONS
    //
    // Examples:
    //
    // Add another 2 chocolate 2L tubs.
    // Add 2 more chocolate 2L tubs.
    // Add 3 additional vanilla cups.
    // Could you add another 5 vanilla cups?
    //
    // Only the newly requested quantity is extracted.
    //
    // Existing conversational cart quantities are not
    // accessed or modified here.
    // =====================================================

    private static final Pattern ADDITIONAL_ORDER_PATTERN =
            Pattern.compile(
                    "^(?:(?:can|could|would)\\s+you\\s+)?"
                            + "add\\s+"
                            + "(?:another\\s+)?"
                            + "([0-9]+)"
                            + "\\s+"
                            + "(?:(?:more|additional|extra)\\s+)?"
                            + "(.+)$",

                    Pattern.DOTALL
            );

    // =====================================================
    // MULTIPLE PRODUCT SEPARATORS
    //
    // Supports commas, semicolons, newlines and
    // "and" followed by another quantity.
    //
    // Preserves Fruit and Nut as a flavour name.
    // =====================================================

    private static final Pattern ORDER_SEPARATOR_PATTERN =
            Pattern.compile(
                    "[;\\r\\n]+|"
                            + "(?<!\\d),|,(?!\\d)|"
                            + "\\band\\s+(?=\\d+\\s)"
            );

    // =====================================================
    // RECOGNIZED EVENT PURPOSES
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
    // RECOGNIZED GUEST CONTEXT
    //
    // Guest counts are contextual information.
    // They are not wholesale product quantities.
    // =====================================================

    private static final String GUEST_CONTEXT_EXPRESSION =
            "(?:about\\s+|around\\s+|approximately\\s+)?"
                    + "[0-9]+"
                    + "\\s+"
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
    // TRAILING EVENT AND GUEST PURPOSE PATTERN
    // =====================================================

    private static final Pattern TRAILING_EVENT_PURPOSE_PATTERN =
            Pattern.compile(
                    "(?:\\s*,\\s*|\\s+)"
                            + "for\\s+"
                            + "(?:"

                            // Recognized event purpose.

                            + "(?:(?:"
                            + "a|an|the|my|our|your|"
                            + "his|her|their|this|next"
                            + ")\\s+)?"

                            + EVENT_PURPOSE_EXPRESSION

                            // Optional guest count.

                            + "(?:\\s+(?:for|with)\\s+"
                            + GUEST_CONTEXT_EXPRESSION
                            + ")?"

                            + "|"

                            // Guest count without event name.

                            + GUEST_CONTEXT_EXPRESSION

                            + ")"
                            + "[.!?]*\\s*$"
            );

    // =====================================================
    // INFORMATIONAL STOCK QUESTION NORMALIZATION
    //
    // Applies only to catalogue searches.
    // Physical stock is not verified here.
    // =====================================================

    private static final Pattern STOCK_CONTEXT_PATTERN =
            Pattern.compile(
                    "(?<!\\S)"
                            + "(?:"
                            + "not\\s+(?:currently\\s+)?available|"
                            + "not\\s+(?:currently\\s+)?in\\s+stock|"
                            + "no\\s+longer\\s+available|"
                            + "no\\s+longer\\s+in\\s+stock|"
                            + "out\\s+of\\s+stock|"
                            + "sold\\s+out|"
                            + "in\\s+stock"
                            + ")"
                            + "(?!\\S)"
            );

    // =====================================================
    // GENERIC PRODUCT CATEGORIES
    // =====================================================

    private static final Set<String> PRODUCT_CATEGORIES =
            Set.of(
                    "cup",
                    "tub",
                    "bag",
                    "packet",
                    "popsicle",
                    "cone",
                    "stick",
                    "bar",
                    "pack",
                    "drink",
                    "bottle"
            );

    // =====================================================
    // RECOGNIZED FLAVOUR SEARCH TERMS
    //
    // Recognition does not establish availability.
    // =====================================================

    private static final Set<String> KNOWN_FLAVOUR_TERMS =
            Set.of(
                    "vanilla",
                    "chocolate",
                    "strawberry",
                    "fruit and nut",
                    "mango",
                    "pineapple",
                    "banana",
                    "blueberry",
                    "raspberry",
                    "blackcurrant",
                    "butterscotch",
                    "caramel",
                    "coffee",
                    "mint",
                    "coconut",
                    "orange",
                    "lemon",
                    "pistachio",
                    "cookies and cream",
                    "cookie and cream",
                    "mixed fruit",
                    "original",
                    "plain",
                    "yoghurt"
            );

    // =====================================================
    // PRODUCT SIZE NORMALIZATION
    //
    // 1 litre   -> 1000ml
    // 2 litres  -> 2000ml
    // 0.5 litre -> 500ml
    //
    // Original catalogue IDs remain unchanged.
    // =====================================================

    private static final Pattern VOLUME_EXPRESSION_PATTERN =
            Pattern.compile(
                    "(?<![\\p{L}\\p{N}.,])"
                            + "([0-9]+(?:\\.[0-9]+)?)"
                            + "\\s*"
                            + "(millilitres?|milliliters?|ml|"
                            + "litres?|liters?|l)"
                            + "(?![\\p{L}\\p{N}])"
            );

    // =====================================================
    // NORMALIZED PRODUCT SIZE
    // =====================================================

    private static final Pattern NORMALIZED_VOLUME_PATTERN =
            Pattern.compile(
                    "(?<!\\S)"
                            + "[0-9]+(?:\\.[0-9]+)?ml"
                            + "(?!\\S)"
            );

    // =====================================================
    // CONFIRMED SIZE ALIASES FOR PRODUCT IDS
    // =====================================================

    private static final Map<String, String> PRODUCT_SIZE_ALIASES =
            Map.of(
                    "ice-cream-cup",
                    "80ml"
            );

    // =====================================================
    // INFORMATIONAL SEARCH FILLER WORDS
    //
    // Used only for catalogue information enquiries.
    //
    // Actual order descriptions do not use this
    // conversational filler-word whitelist.
    // =====================================================

    private static final Set<String> SEARCH_FILLER_WORDS =
            Set.of(
                    "a", "an", "the",
                    "i", "me", "my",
                    "you", "your", "we", "our",

                    "is", "are", "was", "were",
                    "do", "does", "did",

                    "can", "could", "would", "will",
                    "should", "may", "might",

                    "what", "which", "how", "where",
                    "why",

                    "have", "has", "had",
                    "got", "there",

                    "be", "been", "being",

                    "show", "find", "list", "display",
                    "tell", "give", "get",

                    "please", "kindly",

                    "want", "need", "like", "know",
                    "buy", "purchase", "order",

                    "available", "availability",
                    "currently", "current", "today",
                    "still",

                    "stock", "sold", "out",
                    "inventory", "stocked",

                    "sale", "sell", "selling",

                    "price", "prices",
                    "cost", "costs",
                    "much", "many",

                    "wholesale", "retail",

                    "catalogue", "catalog",
                    "collection", "range",

                    "product", "products",
                    "item", "items",

                    "flavour", "flavours",
                    "flavor", "flavors",

                    "size", "sizes",
                    "option", "options",

                    "ice", "cream", "creams",

                    "unit", "units",
                    "piece", "pieces",

                    "quantity", "quantities",
                    "amount", "total",

                    "for", "of", "in", "on",
                    "at", "to", "from", "with",
                    "by", "about", "as", "per",

                    "and", "or",
                    "any", "all", "some",

                    "other", "different",
                    "each", "every", "both",
                    "also", "only",

                    "recommend", "suggest",
                    "best", "suitable",

                    "information", "details",
                    "check", "confirm",

                    "minimum", "maximum",

                    "birthday", "party",
                    "celebration", "event",
                    "guest", "guests",

                    "seventeen"
            );

    // =====================================================
    // SUPPORTED PAYMENT EXPRESSIONS
    // =====================================================

    private static final String SUPPORTED_PAYMENT_PATTERN =
            "(?:"
                    + "cash(?:\\s+payment)?|"
                    + "bank[\\s_-]+transfer(?:\\s+payment)?|"
                    + "(?:cheque|check)(?:\\s+payment)?|"
                    + "credit(?:\\s+payment)?"
                    + ")";

    // =====================================================
    // UNSUPPORTED PAYMENT EXPRESSIONS
    // =====================================================

    private static final String UNSUPPORTED_PAYMENT_PATTERN =
            "(?:"
                    + "cash[\\s_-]+on[\\s_-]+delivery|"
                    + "cod|"
                    + "credit[\\s_-]+cards?|"
                    + "debit[\\s_-]+cards?|"
                    + "cards?(?:\\s+payment)?|"
                    + "paypal|"
                    + "stripe|"
                    + "google[\\s_-]+pay|"
                    + "apple[\\s_-]+pay|"
                    + "cryptocurrency|"
                    + "bitcoin"
                    + ")";

    // =====================================================
    // PAYMENT INSTRUCTION SEPARATOR
    // =====================================================

    private static final String PAYMENT_SEPARATOR_PATTERN =
            "(?:"
                    + "\\s+(?:and|then)\\s+|"
                    + "\\s*[,;\\r\\n]\\s*"
                    + "(?:(?:and|then)\\s+)?|"
                    + "\\s+"
                    + ")";

    // =====================================================
    // PAYMENT INSTRUCTION PREFIX
    // =====================================================

    private static final String PAYMENT_INTRODUCTION_PATTERN =
            "(?:"
                    + "(?:i\\s+(?:"
                    + "will|"
                    + "would\\s+like\\s+to|"
                    + "want\\s+to|"
                    + "prefer\\s+to|"
                    + "can"
                    + ")\\s+)?"

                    + "pay\\s+"
                    + "(?:(?:by|with|using|via|in)\\s+)?"

                    + "|"

                    + "(?:with\\s+)?payment\\s+"
                    + "(?:by|with|using|via|in)\\s+"

                    + "|"

                    + "payment\\s+(?:method|option)"
                    + "(?:\\s*[:=]\\s*|\\s+is\\s+)"
                    + ")";

    // =====================================================
    // TRAILING PAYMENT INSTRUCTION
    // =====================================================

    private static final Pattern TRAILING_PAYMENT_PATTERN =
            Pattern.compile(
                    PAYMENT_SEPARATOR_PATTERN

                            + PAYMENT_INTRODUCTION_PATTERN

                            + "(?:"
                            + "(?<unsupported>"
                            + UNSUPPORTED_PAYMENT_PATTERN
                            + ")"

                            + "|"

                            + "(?<supported>"
                            + SUPPORTED_PAYMENT_PATTERN
                            + ")"

                            + ")"
                            + "\\s*$"
            );

    // =====================================================
    // EXISTING DEPENDENCIES
    // =====================================================

    private final FactoryBackendClient factoryBackendClient;

    private final int minimumQuantity;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection and configuration
    // properties remain unchanged.
    // =====================================================

    public ChatbotOrderService(
            FactoryBackendClient factoryBackendClient,

            @Value("${chatbot.wholesale-minimum:5}")
            int minimumQuantity
    ) {

        if (
                minimumQuantity < 1
                        || minimumQuantity > MAX_ITEM_QUANTITY
        ) {

            throw new IllegalArgumentException(
                    "Invalid wholesale minimum quantity."
            );
        }

        this.factoryBackendClient =
                factoryBackendClient;

        this.minimumQuantity =
                minimumQuantity;
    }

    // =====================================================
    // UNIQUE VERIFIED PRODUCT/FLAVOUR KEY
    // =====================================================

    private record ProductKey(
            String productId,
            String flavour
    ) {
    }

    // =====================================================
    // PRIVATE PAYMENT EXTRACTION RESULT
    // =====================================================

    private record ParsedOrderMessage(
            String productText,
            String paymentMethod,
            boolean unsupportedPayment
    ) {
    }

    // =====================================================
    // PRIVATE SEARCH PHRASE EXTRACTION RESULT
    // =====================================================

    private record SearchTerms(
            Set<String> matchedTerms,
            String remainingText
    ) {
    }

    // =====================================================
    // GET CONFIGURED WHOLESALE MINIMUM
    // =====================================================

    public int getMinimumQuantity() {

        return minimumQuantity;
    }

    // =====================================================
    // GET CURRENT WHOLESALE PRICE CATALOGUE
    // =====================================================

    public List<WholesalePriceRecord> getWholesalePrices() {

        return factoryBackendClient.getWholesalePrices();
    }

    // =====================================================
    // VALIDATE EXISTING ORDER SELECTION
    //
    // Can validate:
    //
    // - An individual newly requested selection.
    // - The complete combined conversational cart.
    // - An existing website shopping cart.
    //
    // No customer-provided price is trusted.
    // =====================================================

    public OrderSelectionResponse validateSelection(
            OrderSelectionRequest request
    ) {

        if (
                request == null
                        || request.items() == null
                        || request.items().isEmpty()
        ) {

            return failure(
                    "Please select at least one product.",
                    List.of(
                            "No products were selected."
                    )
            );
        }

        if (request.items().size() > MAX_ORDER_ITEMS) {

            return failure(
                    "Invalid number of selected products.",

                    List.of(
                            "Please select between 1 and "
                                    + MAX_ORDER_ITEMS
                                    + " product/flavour entries."
                    )
            );
        }

        try {

            List<WholesalePriceRecord> catalogue =
                    getWholesalePrices();

            return validateAgainstCatalogue(
                    request,
                    catalogue
            );

        } catch (FactoryBackendException exception) {

            return failure(
                    "Current wholesale prices are temporarily unavailable.",

                    List.of(
                            "Unable to verify the wholesale catalogue."
                    )
            );
        }
    }

    // =====================================================
    // VALIDATE SELECTION AGAINST CURRENT CATALOGUE
    //
    // Loads the catalogue only once for the complete
    // validation request.
    //
    // Duplicate product/flavour entries are combined.
    //
    // Below-minimum quantities remain valid selections,
    // but cannot proceed to wholesale checkout until
    // all minimum requirements have been satisfied.
    // =====================================================

    private OrderSelectionResponse validateAgainstCatalogue(
            OrderSelectionRequest request,
            List<WholesalePriceRecord> catalogue
    ) {

        List<OrderSelectionRequest.SelectionItem> requestedItems =
                request.items();

        if (
                requestedItems == null
                        || requestedItems.isEmpty()
                        || requestedItems.size() > MAX_ORDER_ITEMS
        ) {

            return failure(
                    "Invalid number of selected products.",

                    List.of(
                            "Please select between 1 and "
                                    + MAX_ORDER_ITEMS
                                    + " product/flavour entries."
                    )
            );
        }

        if (
                catalogue == null
                        || catalogue.isEmpty()
        ) {

            return failure(
                    "No verified wholesale products are currently available.",

                    List.of(
                            "The wholesale catalogue is unavailable or empty."
                    )
            );
        }

        Map<ProductKey, ChatbotOrderItem> verifiedItems =
                new LinkedHashMap<>();

        List<String> errors =
                new ArrayList<>();

        // =============================================
        // VALIDATE EVERY REQUESTED PRODUCT
        // =============================================

        for (
                int index = 0;
                index < requestedItems.size();
                index++
        ) {

            OrderSelectionRequest.SelectionItem requested =
                    requestedItems.get(index);

            if (requested == null) {

                errors.add(
                        "Invalid item at position "
                                + (index + 1)
                                + "."
                );

                continue;
            }

            String productId =
                    requested.productId();

            String flavour =
                    requested.flavour();

            Integer quantity =
                    requested.quantity();

            // =========================================
            // VALIDATE REQUIRED PRODUCT FIELDS
            // =========================================

            if (
                    productId == null
                            || productId.isBlank()
                            || productId.length() >
                                    MAX_PRODUCT_FIELD_LENGTH
                            || flavour == null
                            || flavour.isBlank()
                            || flavour.length() >
                                    MAX_PRODUCT_FIELD_LENGTH
            ) {

                errors.add(
                        "Product ID and flavour are required for item "
                                + (index + 1)
                                + "."
                );

                continue;
            }

            productId =
                    productId.trim();

            flavour =
                    flavour.trim();

            // =========================================
            // VALIDATE QUANTITY
            // =========================================

            if (
                    quantity == null
                            || quantity < 1
                            || quantity > MAX_ITEM_QUANTITY
            ) {

                errors.add(
                        "Invalid quantity for "
                                + productId
                                + " / "
                                + flavour
                                + "."
                );

                continue;
            }

            // =========================================
            // FIND EXACT CURRENT WHOLESALE PRICE
            // =========================================

            Optional<WholesalePriceRecord> matchedPrice =
                    factoryBackendClient.findWholesalePrice(
                            catalogue,
                            productId,
                            flavour
                    );

            if (matchedPrice.isEmpty()) {

                errors.add(
                        "No active wholesale price was found for "
                                + productId
                                + " / "
                                + flavour
                                + "."
                );

                continue;
            }

            WholesalePriceRecord record =
                    matchedPrice.get();

            // =========================================
            // VALIDATE AUTHORITATIVE CATALOGUE RECORD
            // =========================================

            if (
                    record.productId() == null
                            || record.productId().isBlank()
                            || record.flavour() == null
                            || record.flavour().isBlank()
                            || Boolean.FALSE.equals(record.active())
            ) {

                errors.add(
                        "The wholesale catalogue contains invalid product information for "
                                + productId
                                + " / "
                                + flavour
                                + "."
                );

                continue;
            }

            BigDecimal unitPrice =
                    record.unitPrice();

            if (
                    unitPrice == null
                            || unitPrice.signum() <= 0
            ) {

                errors.add(
                        "A valid wholesale price is unavailable for "
                                + record.productId()
                                + " / "
                                + record.flavour()
                                + "."
                );

                continue;
            }

            // =========================================
            // AUTHORITATIVE PRODUCT IDENTIFIERS
            // =========================================

            ProductKey key =
                    new ProductKey(
                            record.productId(),
                            record.flavour()
                    );

            // =========================================
            // MERGE DUPLICATE PRODUCT/FLAVOUR ITEMS
            //
            // Only duplicates within this supplied
            // selection are merged.
            // =========================================

            ChatbotOrderItem existing =
                    verifiedItems.get(key);

            long combinedQuantity =
                    existing == null

                            ? quantity

                            : (long) existing.quantity()
                                    + quantity;

            if (
                    combinedQuantity < 1
                            || combinedQuantity > MAX_ITEM_QUANTITY
            ) {

                errors.add(
                        "Combined quantity is too large for "
                                + record.productId()
                                + " / "
                                + record.flavour()
                                + "."
                );

                continue;
            }

            // =========================================
            // CREATE VERIFIED ORDER ITEM
            //
            // Uses authoritative catalogue prices only.
            // =========================================

            ChatbotOrderItem verifiedItem =
                    ChatbotOrderItem.of(
                            record.productId(),
                            record.flavour(),
                            (int) combinedQuantity,
                            unitPrice
                    );

            verifiedItems.put(
                    key,
                    verifiedItem
            );
        }

        // =============================================
        // REJECT PARTIALLY INVALID SELECTIONS
        // =============================================

        if (!errors.isEmpty()) {

            return failure(
                    "Some selected products could not be validated.",
                    errors
            );
        }

        if (verifiedItems.isEmpty()) {

            return failure(
                    "No valid products were selected.",

                    List.of(
                            "Please select a valid product and flavour."
                    )
            );
        }

        // =============================================
        // CALCULATE VERIFIED TOTALS
        //
        // Existing DTO remains responsible for:
        //
        // - Line subtotals.
        // - Total quantity.
        // - Overall product subtotal.
        // - Wholesale minimum warnings.
        //
        // A below-minimum selection must not become
        // invalid merely because it needs more units.
        // =============================================

        return OrderSelectionResponse.success(
                new ArrayList<>(
                        verifiedItems.values()
                ),

                minimumQuantity
        );
    }

    // =====================================================
    // UPDATED: PREPARE ORDER FROM CUSTOMER MESSAGE
    //
    // Supports:
    //
    // I want 20 vanilla cups.
    //
    // I want 20 vanilla cups and 15 chocolate cups.
    //
    // I want 10 chocolate 1L tubs.
    //
    // I want 10 fruit and nut 2 litre tubs.
    //
    // I want 20 vanilla cups and pay by cheque.
    //
    // I want 30 vanilla cups for a birthday party.
    //
    // I want 30 vanilla cups for 40 guests.
    //
    // Add another 2 chocolate 2L tubs.
    //
    // Add 2 more chocolate 2L tubs.
    //
    // How much would 10 vanilla 2L tubs cost?
    //
    // IMPORTANT:
    //
    // This method validates and calculates the products
    // described in the supplied message only.
    //
    // Whether the result is a read-only price calculation
    // or an actual product selection is determined by
    // ChatbotIntentService and RuleBasedChatbotService.
    //
    // This method itself does not modify a shopping cart.
    // =====================================================

    public OrderSelectionResponse prepareOrderFromMessage(
            String message
    ) {

        if (
                message == null
                        || message.isBlank()
                        || message.length() > MAX_ORDER_MESSAGE_LENGTH
        ) {

            return clarificationRequired();
        }

        // =============================================
        // NORMALIZE PRODUCT, PRICE, PAYMENT AND EVENT
        // CONTEXT
        // =============================================

        ParsedOrderMessage parsedMessage =
                parseOrderMessage(message);

        if (parsedMessage.unsupportedPayment()) {

            return unsupportedPaymentResponse();
        }

        String orderText =
                parsedMessage.productText();

        if (orderText.isBlank()) {

            return clarificationRequired();
        }

        // =============================================
        // SPLIT MULTIPLE PRODUCT SELECTIONS
        // =============================================

        String[] segments =
                ORDER_SEPARATOR_PATTERN.split(
                        orderText,
                        -1
                );

        if (
                segments.length < 1
                        || segments.length > MAX_ORDER_ITEMS
        ) {

            return clarificationRequired();
        }

        try {

            // =========================================
            // LOAD CURRENT WHOLESALE CATALOGUE ONCE
            // =========================================

            List<WholesalePriceRecord> catalogue =
                    getWholesalePrices();

            if (
                    catalogue == null
                            || catalogue.isEmpty()
            ) {

                return failure(
                        "No verified wholesale products are currently available.",

                        List.of(
                                "The wholesale catalogue is unavailable or empty."
                        )
                );
            }

            List<OrderSelectionRequest.SelectionItem> selection =
                    new ArrayList<>();

            List<String> errors =
                    new ArrayList<>();

            // =========================================
            // PROCESS EVERY REQUESTED PRODUCT
            // =========================================

            for (String segment : segments) {

                String line =
                        segment.trim();

                if (line.isBlank()) {

                    errors.add(
                            "An order product description is incomplete."
                    );

                    continue;
                }

                // =====================================
                // MATCH ORDER QUANTITY AND DESCRIPTION
                // =====================================

                Matcher matcher =
                        ORDER_LINE_PATTERN.matcher(line);

                if (!matcher.matches()) {

                    errors.add(
                            "Please specify a whole-number quantity, flavour and product for: "
                                    + line
                    );

                    continue;
                }

                // =====================================
                // EXTRACT PRODUCT QUANTITY
                // =====================================

                int quantity;

                try {

                    quantity =
                            Integer.parseInt(
                                    matcher.group(1)
                            );

                } catch (NumberFormatException exception) {

                    errors.add(
                            "The requested quantity is too large."
                    );

                    continue;
                }

                if (
                        quantity < 1
                                || quantity > MAX_ITEM_QUANTITY
                ) {

                    errors.add(
                            "Invalid quantity: "
                                    + quantity
                    );

                    continue;
                }

                // =====================================
                // EXTRACT ORIGINAL PRODUCT DESCRIPTION
                //
                // Price-question expressions have
                // already been normalized.
                //
                // Unknown product words are not removed.
                // =====================================

                String rawDescription =
                        matcher.group(2)
                                .trim()
                                .replaceFirst(
                                        "^(?:units?|pieces?)\\s+of\\s+",
                                        ""
                                );

                // =====================================
                // REMOVE RECOGNIZED EVENT PURPOSE
                //
                // Product quantity stays unchanged.
                // Guest quantities remain contextual.
                // =====================================

                String description =
                        removeRecognizedEventPurpose(
                                rawDescription
                        );

                if (description.isBlank()) {

                    errors.add(
                            "The product and flavour are required for quantity "
                                    + quantity
                                    + "."
                    );

                    continue;
                }

                // =====================================
                // MATCH ACTUAL PRODUCT AND FLAVOUR
                //
                // Supports flexible size positioning.
                //
                // chocolate 1L tub
                // 1L chocolate tub
                // chocolate tub 1L
                // 1 litre tub chocolate
                // =====================================

                List<WholesalePriceRecord> matches =
                        catalogue.stream()

                                .filter(
                                        this::isSearchableRecord
                                )

                                .filter(record ->
                                        matchesOrderDescription(
                                                description,
                                                record
                                        )
                                )

                                .toList();

                // =====================================
                // NO MATCHING PRODUCT / FLAVOUR
                // =====================================

                if (matches.isEmpty()) {

                    errors.add(
                            "No matching wholesale catalogue product was found for: "
                                    + description
                                    + ". Please check the product name, flavour and size."
                    );

                    continue;
                }

                // =====================================
                // REQUIRE SIZE DISAMBIGUATION
                //
                // Never select a product size
                // automatically when several match.
                // =====================================

                if (matches.size() > 1) {

                    String availableProducts =
                            String.join(
                                    ", ",

                                    matches.stream()

                                            .map(
                                                    WholesalePriceRecord::productId
                                            )

                                            .distinct()

                                            .toList()
                            );

                    errors.add(
                            "More than one product matches "
                                    + description
                                    + ". Please specify the product size or exact product ID. "
                                    + "Matching catalogue products: "
                                    + availableProducts
                                    + "."
                    );

                    continue;
                }

                WholesalePriceRecord record =
                        matches.get(0);

                // =====================================
                // ADD AUTHORITATIVE PRODUCT SELECTION
                //
                // Only the supplied product quantity
                // is added to this validation request.
                // =====================================

                selection.add(
                        new OrderSelectionRequest.SelectionItem(
                                record.productId(),
                                record.flavour(),
                                quantity
                        )
                );
            }

            // =========================================
            // REQUIRE ALL REQUESTED PRODUCTS TO MATCH
            // =========================================

            if (!errors.isEmpty()) {

                return failure(
                        "Please clarify your requested products before continuing.",
                        errors
                );
            }

            if (selection.isEmpty()) {

                return clarificationRequired();
            }

            // =========================================
            // VALIDATE AND CALCULATE ALL PRODUCTS
            // =========================================

            return validateAgainstCatalogue(
                    new OrderSelectionRequest(
                            selection
                    ),

                    catalogue
            );

        } catch (FactoryBackendException exception) {

            return failure(
                    "Current wholesale prices are temporarily unavailable.",

                    List.of(
                            "Unable to retrieve the wholesale catalogue."
                    )
            );
        }
    }

    // =====================================================
    // PARSE ORDER MESSAGE
    //
    // Recognized event context can appear before or
    // after an explicit trailing payment instruction.
    //
    // Existing payment validation remains unchanged.
    // =====================================================

    private ParsedOrderMessage parseOrderMessage(
            String message
    ) {

        String text =
                cleanOrderMessage(message);

        if (text.isBlank()) {

            return new ParsedOrderMessage(
                    "",
                    null,
                    false
            );
        }

        // =============================================
        // REMOVE RECOGNIZED TRAILING EVENT CONTEXT
        // =============================================

        text =
                removeRecognizedEventPurpose(text);

        String paymentMethod =
                null;

        boolean unsupportedPayment =
                false;

        // =============================================
        // DETECT TRAILING PAYMENT INSTRUCTION
        // =============================================

        Matcher paymentMatcher =
                TRAILING_PAYMENT_PATTERN.matcher(text);

        if (paymentMatcher.find()) {

            String unsupportedValue =
                    paymentMatcher.group("unsupported");

            String supportedValue =
                    paymentMatcher.group("supported");

            if (unsupportedValue != null) {

                unsupportedPayment =
                        true;

                paymentMethod =
                        unsupportedValue.trim();

            } else if (supportedValue != null) {

                paymentMethod =
                        normalizePaymentMethod(
                                supportedValue
                        );
            }

            text =
                    text.substring(
                            0,
                            paymentMatcher.start()
                    ).trim();
        }

        // =============================================
        // REMOVE TRAILING CART INSTRUCTION
        // =============================================

        text =
                removeCartSuffix(text);

        text =
                trimOrderEnding(text);

        // =============================================
        // REMOVE EVENT CONTEXT THAT APPEARED BEFORE
        // THE PAYMENT INSTRUCTION
        // =============================================

        text =
                removeRecognizedEventPurpose(text);

        text =
                trimOrderEnding(text);

        return new ParsedOrderMessage(
                text.trim(),
                paymentMethod,
                unsupportedPayment
        );
    }

    // =====================================================
    // REMOVE RECOGNIZED TRAILING EVENT PURPOSE
    //
    // Does not remove arbitrary descriptions or
    // change product quantities.
    // =====================================================

    private String removeRecognizedEventPurpose(
            String text
    ) {

        if (
                text == null
                        || text.isBlank()
        ) {

            return "";
        }

        String cleaned =
                trimOrderEnding(text);

        Matcher matcher =
                TRAILING_EVENT_PURPOSE_PATTERN.matcher(
                        cleaned
                );

        if (!matcher.find()) {

            return cleaned;
        }

        String productText =
                cleaned.substring(
                        0,
                        matcher.start()
                ).trim();

        return trimOrderEnding(productText);
    }

    // =====================================================
    // NORMALIZE SUPPORTED PAYMENT METHOD
    //
    // Existing payment method identifiers preserved.
    // =====================================================

    private String normalizePaymentMethod(
            String paymentMethod
    ) {

        if (paymentMethod == null) {

            return null;
        }

        String normalized =
                paymentMethod
                        .trim()
                        .toLowerCase(Locale.ROOT)

                        .replaceAll(
                                "[\\s_-]+",
                                " "
                        )

                        .replaceFirst(
                                "\\s+payment$",
                                ""
                        );

        return switch (normalized) {

            case "cash" ->
                    "CASH";

            case "bank transfer" ->
                    "BANK_TRANSFER";

            case "cheque", "check" ->
                    "CHEQUE";

            case "credit" ->
                    "CREDIT";

            default ->
                    null;
        };
    }

    // =====================================================
    // UPDATED: CLEAN NATURAL-LANGUAGE ORDER MESSAGE
    //
    // Existing purchase expressions preserved.
    //
    // NEW:
    //
    // 1. Remove polite words and ending punctuation.
    // 2. Normalize complete price-question structures.
    // 3. Normalize additional product quantity commands.
    // 4. Apply existing order-prefix normalization.
    //
    // Original product quantities, sizes and flavours
    // remain unchanged.
    // =====================================================

    private String cleanOrderMessage(
            String message
    ) {

        if (message == null) {

            return "";
        }

        String text =
                message
                        .trim()
                        .toLowerCase(Locale.ROOT)

                        .replace(
                                '\u2019',
                                '\''
                        )

                        .replace(
                                '\u2018',
                                '\''
                        )

                        .replace(
                                '\u00A0',
                                ' '
                        )

                        .replace(
                                '\u2013',
                                '-'
                        )

                        .replace(
                                '\u2014',
                                '-'
                        );

        // =============================================
        // PRESERVE NEWLINES FOR MULTI-PRODUCT ORDERS
        // =============================================

        text =
                text.replaceAll(
                        "[\\t\\x0B\\f ]+",
                        " "
                );

        // =============================================
        // REMOVE INITIAL POLITE WORD
        // =============================================

        text =
                text.replaceFirst(
                        "^please\\s+",
                        ""
                );

        // =============================================
        // REMOVE ENDING PUNCTUATION BEFORE CHECKING
        // THE COMPLETE PRICE QUESTION PATTERN
        // =============================================

        text =
                trimOrderEnding(text);

        if (text.isBlank()) {

            return "";
        }

        // =============================================
        // NEW: NORMALIZE PRICE QUESTION FIRST
        //
        // This must happen before removing the generic
        // "how much would" prefix.
        //
        // Original:
        //
        // how much would 10 vanilla 2l ice cream tubs cost
        //
        // Result:
        //
        // 10 vanilla 2l ice cream tubs
        // =============================================

        text =
                normalizePriceQuestion(text);

        // =============================================
        // NEW: NORMALIZE ADDITIONAL QUANTITY REQUEST
        //
        // Original:
        //
        // add another 2 chocolate 2l ice cream tubs
        //
        // Result:
        //
        // 2 chocolate 2l ice cream tubs
        //
        // Does not include previously selected products.
        // =============================================

        text =
                normalizeAdditionalOrderRequest(text);

        // =============================================
        // EXISTING ORDER PREFIX NORMALIZATION
        // =============================================

        text =
                text.replaceFirst(
                        "^(?:"

                                + "i would like to order|"
                                + "i would like to buy|"
                                + "i want to order|"
                                + "i want to buy|"
                                + "i'd like to order|"
                                + "i would like|"
                                + "i'd like|"
                                + "i want|"
                                + "i need|"

                                + "can i get|"
                                + "can i order|"
                                + "can i buy|"

                                + "could i get|"
                                + "could you add|"

                                + "give me|"
                                + "add|"
                                + "order|"
                                + "buy|"

                                + "how much for|"
                                + "how much would|"

                                // Additional price question prefixes.

                                + "how much will|"
                                + "how much does|"
                                + "how much do|"
                                + "how much could|"
                                + "how much should|"
                                + "how much is|"
                                + "how much are|"

                                + "price for|"
                                + "cost for|"
                                + "cost of|"

                                + "calculate total for|"
                                + "total price for|"
                                + "total cost for"

                                + ")\\s+",

                        ""
                );

        return trimOrderEnding(text);
    }

    // =====================================================
    // NEW: NORMALIZE COMPLETE PRICE QUESTION
    //
    // Fixes:
    //
    // No matching wholesale catalogue product was found
    // for: vanilla 2l ice cream tubs cost.
    //
    // The trailing price verb is removed only if the
    // complete message matches the supported price
    // question structure.
    //
    // Never removes "cost" globally from ordinary
    // purchase requests or catalogue product IDs.
    // =====================================================

    private String normalizePriceQuestion(
            String text
    ) {

        if (
                text == null
                        || text.isBlank()
        ) {

            return "";
        }

        String cleaned =
                trimOrderEnding(text);

        Matcher matcher =
                PRICE_QUESTION_PATTERN.matcher(
                        cleaned
                );

        if (!matcher.matches()) {

            return cleaned;
        }

        String productText =
                matcher.group(1);

        return trimOrderEnding(productText);
    }

    // =====================================================
    // NEW: NORMALIZE ADDITIONAL QUANTITY REQUEST
    //
    // Examples:
    //
    // add another 2 chocolate tubs
    // -> 2 chocolate tubs
    //
    // add 2 more chocolate tubs
    // -> 2 chocolate tubs
    //
    // add 3 additional vanilla cups
    // -> 3 vanilla cups
    //
    // Product and flavour validation still occurs later.
    // =====================================================

    private String normalizeAdditionalOrderRequest(
            String text
    ) {

        if (
                text == null
                        || text.isBlank()
        ) {

            return "";
        }

        String cleaned =
                trimOrderEnding(text);

        Matcher matcher =
                ADDITIONAL_ORDER_PATTERN.matcher(
                        cleaned
                );

        if (!matcher.matches()) {

            return cleaned;
        }

        String quantity =
                matcher.group(1);

        String productDescription =
                matcher.group(2);

        return trimOrderEnding(
                quantity
                        + " "
                        + productDescription
        );
    }

    // =====================================================
    // REMOVE TRAILING POLITE WORDS AND PUNCTUATION
    // =====================================================

    private String trimOrderEnding(
            String text
    ) {

        if (text == null) {

            return "";
        }

        String cleaned =
                text.trim();

        cleaned =
                cleaned.replaceFirst(
                        "[.!?]+$",
                        ""
                );

        cleaned =
                cleaned.replaceFirst(
                        "(?:\\s*,\\s*|\\s+)please$",
                        ""
                );

        cleaned =
                cleaned.replaceFirst(
                        "[.!?]+$",
                        ""
                );

        return cleaned.trim();
    }

    // =====================================================
    // REMOVE TRAILING CART INSTRUCTION
    // =====================================================

    private String removeCartSuffix(
            String text
    ) {

        if (text == null) {

            return "";
        }

        return text

                .replaceFirst(
                        "\\s+to\\s+"
                                + "(?:my\\s+)?"
                                + "(?:shopping\\s+)?"
                                + "cart[.!?]*$",

                        ""
                )

                .trim();
    }

    // =====================================================
    // MATCH EXACT ORDER PRODUCT AND FLAVOUR
    //
    // Strict matching is intentionally preserved.
    //
    // Normalizing price questions does not allow
    // unknown products, flavours or sizes to pass.
    // =====================================================

    private boolean matchesOrderDescription(
            String description,
            WholesalePriceRecord record
    ) {

        if (!isSearchableRecord(record)) {

            return false;
        }

        String normalizedDescription =
                normalizeSearchText(description);

        if (normalizedDescription.isBlank()) {

            return false;
        }

        Set<String> availableProductAliases =
                productAliases(
                        record.productId()
                );

        Set<String> availableFlavourAliases =
                flavourAliases(record);

        // =============================================
        // EXTRACT ONE EXACT FLAVOUR PHRASE
        // =============================================

        for (String flavourAlias : availableFlavourAliases) {

            Pattern flavourPattern =
                    completePhrasePattern(
                            flavourAlias
                    );

            Matcher flavourMatcher =
                    flavourPattern.matcher(
                            normalizedDescription
                    );

            while (flavourMatcher.find()) {

                String productDescription =
                        normalizedDescription.substring(
                                0,
                                flavourMatcher.start()
                        )

                        + " "

                        + normalizedDescription.substring(
                                flavourMatcher.end()
                        );

                productDescription =
                        productDescription

                                .replaceAll(
                                        "\\s+",
                                        " "
                                )

                                .trim();

                // =====================================
                // REQUIRE COMPLETE PRODUCT ALIAS
                // =====================================

                if (
                        !productDescription.isBlank()

                                && availableProductAliases.contains(
                                        productDescription
                                )
                ) {

                    return true;
                }
            }
        }

        return false;
    }

    // =====================================================
    // SEARCH CURRENT WHOLESALE PRICE CATALOGUE
    //
    // Existing public method signature preserved.
    // =====================================================

    public List<WholesalePriceRecord> findCatalogueMatches(
            String query
    ) {

        return findCatalogueMatches(
                query,
                getWholesalePrices()
        );
    }

    // =====================================================
    // CATALOGUE SEARCH
    //
    // Three independent filter dimensions:
    //
    // 1. Product category or product ID.
    // 2. Product size.
    // 3. Product flavour.
    //
    // Physical stock is not determined here.
    // =====================================================

    public List<WholesalePriceRecord> findCatalogueMatches(
            String query,
            List<WholesalePriceRecord> catalogue
    ) {

        if (
                query == null

                        || query.isBlank()

                        || query.length() > MAX_ORDER_MESSAGE_LENGTH

                        || catalogue == null

                        || catalogue.isEmpty()
        ) {

            return List.of();
        }

        // =============================================
        // NORMALIZE INFORMATIONAL QUERY
        // =============================================

        String text =
                normalizeCatalogueQuery(query);

        if (text.isBlank()) {

            return List.of();
        }

        // =============================================
        // EXCLUDE INVALID OR INACTIVE RECORDS
        // =============================================

        List<WholesalePriceRecord> searchableCatalogue =
                catalogue.stream()

                        .filter(
                                this::isSearchableRecord
                        )

                        .toList();

        if (searchableCatalogue.isEmpty()) {

            return List.of();
        }

        // =============================================
        // BUILD RECOGNIZED PRODUCT TERMS
        // =============================================

        Set<String> recognisedProductTerms =
                new LinkedHashSet<>(
                        PRODUCT_CATEGORIES
                );

        // =============================================
        // BUILD RECOGNIZED FLAVOUR TERMS
        // =============================================

        Set<String> recognisedFlavourTerms =
                new LinkedHashSet<>(
                        KNOWN_FLAVOUR_TERMS
                );

        for (
                WholesalePriceRecord record :
                searchableCatalogue
        ) {

            recognisedProductTerms.addAll(
                    productAliases(
                            record.productId()
                    )
            );

            recognisedFlavourTerms.addAll(
                    flavourAliases(record)
            );
        }

        // =============================================
        // EXTRACT EXPLICIT REQUESTED SIZES
        // =============================================

        Set<String> requestedSizes =
                extractProductSizes(text);

        // =============================================
        // EXTRACT PRODUCT SEARCH PHRASES
        // =============================================

        SearchTerms productSearch =
                extractSearchTerms(
                        text,
                        recognisedProductTerms
                );

        Set<String> requestedProducts =
                productSearch.matchedTerms();

        // =============================================
        // EXTRACT FLAVOUR SEARCH PHRASES
        // =============================================

        SearchTerms flavourSearch =
                extractSearchTerms(
                        productSearch.remainingText(),
                        recognisedFlavourTerms
                );

        Set<String> requestedFlavours =
                flavourSearch.matchedTerms();

        // =============================================
        // REQUIRE AT LEAST ONE SEARCH FILTER
        // =============================================

        if (
                requestedProducts.isEmpty()

                        && requestedFlavours.isEmpty()

                        && requestedSizes.isEmpty()
        ) {

            return List.of();
        }

        // =============================================
        // REJECT UNRECOGNIZED PRODUCT DESCRIPTIONS
        // =============================================

        String remainingText =
                removeSizeExpressions(
                        flavourSearch.remainingText()
                );

        if (containsUnrecognizedSearchTerms(remainingText)) {

            return List.of();
        }

        // =============================================
        // APPLY ALL REQUESTED FILTER DIMENSIONS
        // =============================================

        List<WholesalePriceRecord> matches =
                new ArrayList<>();

        for (
                WholesalePriceRecord record :
                searchableCatalogue
        ) {

            // =========================================
            // PRODUCT OR CATEGORY MATCH
            // =========================================

            Set<String> recordProductAliases =
                    productAliases(
                            record.productId()
                    );

            boolean productMatched =
                    requestedProducts.isEmpty()

                            || requestedProducts.stream()
                                    .anyMatch(
                                            recordProductAliases::contains
                                    );

            if (!productMatched) {

                continue;
            }

            // =========================================
            // EXPLICIT SIZE MATCH
            // =========================================

            Set<String> recordSizes =
                    catalogueProductSizes(
                            record.productId()
                    );

            boolean sizeMatched =
                    requestedSizes.isEmpty()

                            || requestedSizes.stream()
                                    .anyMatch(
                                            recordSizes::contains
                                    );

            if (!sizeMatched) {

                continue;
            }

            // =========================================
            // EXPLICIT FLAVOUR MATCH
            // =========================================

            Set<String> recordFlavourAliases =
                    flavourAliases(record);

            boolean flavourMatched =
                    requestedFlavours.isEmpty()

                            || requestedFlavours.stream()
                                    .anyMatch(
                                            recordFlavourAliases::contains
                                    );

            if (!flavourMatched) {

                continue;
            }

            // =========================================
            // ALL FILTER DIMENSIONS MATCHED
            // =========================================

            matches.add(record);
        }

        return List.copyOf(matches);
    }

    // =====================================================
    // NORMALIZE INFORMATIONAL CATALOGUE QUERY
    //
    // Used for catalogue information requests only.
    // =====================================================

    private String normalizeCatalogueQuery(
            String query
    ) {

        String normalized =
                normalizeSearchText(query);

        if (normalized.isBlank()) {

            return "";
        }

        normalized =
                STOCK_CONTEXT_PATTERN

                        .matcher(normalized)

                        .replaceAll(
                                " availability "
                        );

        return normalized

                .replaceAll(
                        "\\s+",
                        " "
                )

                .trim();
    }

    // =====================================================
    // VALID SEARCHABLE CATALOGUE RECORD
    // =====================================================

    private boolean isSearchableRecord(
            WholesalePriceRecord record
    ) {

        return record != null

                && !Boolean.FALSE.equals(
                        record.active()
                )

                && record.productId() != null

                && !record.productId().isBlank()

                && record.flavour() != null

                && !record.flavour().isBlank()

                && record.unitPrice() != null

                && record.unitPrice().signum() > 0;
    }

    // =====================================================
    // BUILD PRODUCT SEARCH ALIASES
    //
    // Existing catalogue product IDs remain unchanged.
    // =====================================================

    private Set<String> productAliases(
            String productId
    ) {

        Set<String> aliases =
                new LinkedHashSet<>();

        if (
                productId == null
                        || productId.isBlank()
        ) {

            return aliases;
        }

        String original =
                normalizeSearchText(productId);

        if (original.isBlank()) {

            return aliases;
        }

        // =============================================
        // ORIGINAL NORMALIZED PRODUCT ID
        // =============================================

        aliases.add(original);

        // =============================================
        // REMOVE GENERIC ICE CREAM PREFIX
        // =============================================

        String simplified =
                original

                        .replaceAll(
                                "\\bice cream\\b",
                                " "
                        )

                        .replaceAll(
                                "\\s+",
                                " "
                        )

                        .trim();

        if (!simplified.isBlank()) {

            aliases.add(simplified);
        }

        // =============================================
        // REMOVE EXPLICIT VOLUME FROM PRODUCT ID
        // =============================================

        String baseProduct =
                removeSizeExpressions(original);

        if (!baseProduct.isBlank()) {

            aliases.add(baseProduct);
        }

        String simplifiedBase =
                removeSizeExpressions(simplified);

        if (!simplifiedBase.isBlank()) {

            aliases.add(simplifiedBase);
        }

        // =============================================
        // ADD GENERIC CATEGORY ALIASES
        // =============================================

        for (String category : PRODUCT_CATEGORIES) {

            if (containsPhrase(baseProduct, category)) {

                aliases.add(category);
            }
        }

        // =============================================
        // ADD NATURAL ICE CREAM CATEGORY EXPRESSIONS
        // =============================================

        if (
                "tub".equals(simplifiedBase)

                        || "bag".equals(simplifiedBase)
        ) {

            aliases.add(
                    "ice cream "
                            + simplifiedBase
            );
        }

        // =============================================
        // FIND AUTHORITATIVE SIZE ALIASES
        // =============================================

        Set<String> sizes =
                catalogueProductSizes(productId);

        // =============================================
        // CREATE FLEXIBLE SIZE-POSITION ALIASES
        // =============================================

        List<String> baseAliases =
                new ArrayList<>(aliases);

        for (String size : sizes) {

            for (String alias : baseAliases) {

                // Avoid adding the same size twice.

                if (!extractProductSizes(alias).isEmpty()) {

                    continue;
                }

                aliases.add(
                        size
                                + " "
                                + alias
                );

                aliases.add(
                        alias
                                + " "
                                + size
                );

                // =====================================
                // Example: ice cream 1000ml tub
                // =====================================

                if (alias.startsWith("ice cream ")) {

                    String category =
                            alias.substring(
                                    "ice cream ".length()
                            );

                    if (!category.isBlank()) {

                        aliases.add(
                                "ice cream "
                                        + size
                                        + " "
                                        + category
                        );
                    }
                }
            }
        }

        return aliases;
    }

    // =====================================================
    // EXTRACT CATALOGUE PRODUCT SIZES
    // =====================================================

    private Set<String> catalogueProductSizes(
            String productId
    ) {

        Set<String> result =
                new LinkedHashSet<>();

        if (
                productId == null
                        || productId.isBlank()
        ) {

            return result;
        }

        result.addAll(
                extractProductSizes(
                        normalizeSearchText(productId)
                )
        );

        String key =
                productId

                        .trim()

                        .toLowerCase(Locale.ROOT);

        String mappedSize =
                PRODUCT_SIZE_ALIASES.get(key);

        if (
                mappedSize != null
                        && !mappedSize.isBlank()
        ) {

            result.addAll(
                    extractProductSizes(
                            normalizeSearchText(mappedSize)
                    )
            );
        }

        return result;
    }

    // =====================================================
    // BUILD FLAVOUR SEARCH ALIASES
    //
    // Existing yoghurt compatibility preserved.
    // =====================================================

    private Set<String> flavourAliases(
            WholesalePriceRecord record
    ) {

        Set<String> aliases =
                new LinkedHashSet<>();

        if (record == null) {

            return aliases;
        }

        String flavour =
                normalizeSearchText(
                        record.flavour()
                );

        if (!flavour.isBlank()) {

            aliases.add(flavour);
        }

        // =============================================
        // EXISTING YOGHURT COMPATIBILITY
        // =============================================

        if (
                "yoghurt drink".equals(
                        normalizeSearchText(
                                record.productId()
                        )
                )

                        && Set.of(
                                "original",
                                "plain",
                                "yoghurt"
                        ).contains(flavour)
        ) {

            aliases.add("original");

            aliases.add("plain");

            aliases.add("yoghurt");
        }

        return aliases;
    }

    // =====================================================
    // EXTRACT COMPLETE SEARCH PHRASES
    //
    // Longer phrases take precedence over shorter
    // phrases contained within the same expression.
    // =====================================================

    private SearchTerms extractSearchTerms(
            String text,
            Set<String> candidates
    ) {

        if (
                text == null

                        || text.isBlank()

                        || candidates == null

                        || candidates.isEmpty()
        ) {

            return new SearchTerms(
                    Set.of(),

                    text == null
                            ? ""
                            : text
            );
        }

        List<String> orderedCandidates =
                candidates.stream()

                        .filter(candidate ->
                                candidate != null
                                        && !candidate.isBlank()
                        )

                        .sorted(
                                Comparator
                                        .comparingInt(
                                                String::length
                                        )

                                        .reversed()

                                        .thenComparing(
                                                Comparator.naturalOrder()
                                        )
                        )

                        .toList();

        Set<String> matchedTerms =
                new LinkedHashSet<>();

        String remainingText =
                text;

        for (String candidate : orderedCandidates) {

            Pattern phrasePattern =
                    completePhrasePattern(candidate);

            Matcher matcher =
                    phrasePattern.matcher(remainingText);

            if (matcher.find()) {

                matchedTerms.add(candidate);

                remainingText =
                        matcher.replaceAll(" ");
            }
        }

        remainingText =
                remainingText

                        .replaceAll(
                                "\\s+",
                                " "
                        )

                        .trim();

        return new SearchTerms(
                Set.copyOf(matchedTerms),
                remainingText
        );
    }

    // =====================================================
    // DETECT UNRECOGNIZED SEARCH TERMS
    // =====================================================

    private boolean containsUnrecognizedSearchTerms(
            String text
    ) {

        if (
                text == null
                        || text.isBlank()
        ) {

            return false;
        }

        String[] words =
                text.trim().split("\\s+");

        for (String word : words) {

            if (word.isBlank()) {

                continue;
            }

            // Product quantities are not size filters.

            if (word.matches("[0-9]+")) {

                continue;
            }

            if (SEARCH_FILLER_WORDS.contains(word)) {

                continue;
            }

            return true;
        }

        return false;
    }

    // =====================================================
    // EXTRACT NORMALIZED VOLUME EXPRESSIONS
    // =====================================================

    private Set<String> extractProductSizes(
            String normalizedText
    ) {

        Set<String> sizes =
                new LinkedHashSet<>();

        if (
                normalizedText == null
                        || normalizedText.isBlank()
        ) {

            return sizes;
        }

        Matcher matcher =
                NORMALIZED_VOLUME_PATTERN.matcher(
                        normalizedText
                );

        while (matcher.find()) {

            sizes.add(
                    matcher.group()
            );
        }

        return sizes;
    }

    // =====================================================
    // REMOVE NORMALIZED SIZE EXPRESSIONS
    // =====================================================

    private String removeSizeExpressions(
            String normalizedText
    ) {

        if (normalizedText == null) {

            return "";
        }

        return NORMALIZED_VOLUME_PATTERN

                .matcher(normalizedText)

                .replaceAll(" ")

                .replaceAll(
                        "\\s+",
                        " "
                )

                .trim();
    }

    // =====================================================
    // NORMALIZE VOLUME EXPRESSIONS
    //
    // Uses BigDecimal for exact volume conversion.
    // =====================================================

    private String normalizeVolumeExpressions(
            String value
    ) {

        Matcher matcher =
                VOLUME_EXPRESSION_PATTERN.matcher(value);

        StringBuilder result =
                new StringBuilder();

        while (matcher.find()) {

            String numericValue =
                    matcher.group(1);

            String unit =
                    matcher.group(2);

            BigDecimal volume =
                    new BigDecimal(numericValue);

            boolean millilitres =
                    "ml".equals(unit)

                            || unit.startsWith("milli");

            if (!millilitres) {

                volume =
                        volume.multiply(
                                BigDecimal.valueOf(1000)
                        );
            }

            String normalizedSize =
                    volume

                            .stripTrailingZeros()

                            .toPlainString()

                            + "ml";

            matcher.appendReplacement(
                    result,

                    Matcher.quoteReplacement(
                            normalizedSize
                    )
            );
        }

        matcher.appendTail(result);

        return result.toString();
    }

    // =====================================================
    // NORMALIZE PRODUCT SEARCH TEXT
    //
    // Price-question normalization is deliberately NOT
    // applied to catalogue IDs or strict product names.
    // =====================================================

    private String normalizeSearchText(
            String value
    ) {

        if (value == null) {

            return "";
        }

        String normalized =
                value

                        .trim()

                        .toLowerCase(Locale.ROOT)

                        .replace(
                                '\u00A0',
                                ' '
                        )

                        .replace(
                                '\u2013',
                                '-'
                        )

                        .replace(
                                '\u2014',
                                '-'
                        )

                        .replace(
                                "&",
                                " and "
                        )

                        .replace('_', ' ')

                        .replace('-', ' ');

        // =============================================
        // NORMALIZE VOLUME BEFORE PUNCTUATION REMOVAL
        // =============================================

        normalized =
                normalizeVolumeExpressions(
                        normalized
                );

        // =============================================
        // REMOVE NON-SEARCH PUNCTUATION
        // =============================================

        normalized =
                normalized

                        .replaceAll(
                                "[^\\p{L}\\p{M}\\p{N}\\s.]",
                                " "
                        )

                        .replaceAll(
                                "(?<!\\d)\\.|\\.(?!\\d)",
                                " "
                        );

        // =============================================
        // NORMALIZE GENERIC CATEGORY PLURALS
        // =============================================

        normalized =
                normalized.replaceAll(
                        "\\b("

                                + "cup|"
                                + "cone|"
                                + "tub|"
                                + "bag|"
                                + "packet|"
                                + "popsicle|"
                                + "stick|"
                                + "drink|"
                                + "bar|"
                                + "pack|"
                                + "bottle"

                                + ")s\\b",

                        "$1"
                );

        // =============================================
        // NORMALIZE YOGHURT SPELLING
        // =============================================

        normalized =
                normalized.replaceAll(
                        "\\byogurts?\\b",
                        "yoghurt"
                );

        normalized =
                normalized.replaceAll(
                        "\\byoghurts\\b",
                        "yoghurt"
                );

        // =============================================
        // NORMALIZE ICE CREAM PHRASES
        // =============================================

        normalized =
                normalized.replaceAll(
                        "\\bice creams\\b",
                        "ice cream"
                );

        return normalized

                .replaceAll(
                        "\\s+",
                        " "
                )

                .trim();
    }

    // =====================================================
    // COMPLETE SEARCH PHRASE PATTERN
    //
    // Prevents 1L from matching 11L and cup from
    // matching unrelated words.
    // =====================================================

    private Pattern completePhrasePattern(
            String phrase
    ) {

        return Pattern.compile(
                "(?<!\\S)"

                        + Pattern.quote(phrase)

                        + "(?!\\S)"
        );
    }

    // =====================================================
    // CHECK COMPLETE SEARCH PHRASE
    // =====================================================

    private boolean containsPhrase(
            String text,
            String phrase
    ) {

        if (
                text == null

                        || text.isBlank()

                        || phrase == null

                        || phrase.isBlank()
        ) {

            return false;
        }

        return completePhrasePattern(phrase)

                .matcher(text)

                .find();
    }

    // =====================================================
    // UNSUPPORTED PAYMENT RESPONSE
    // =====================================================

    private OrderSelectionResponse unsupportedPaymentResponse() {

        return failure(
                "The requested payment method is not supported for wholesale checkout.",

                List.of(
                        "The supported wholesale payment methods are Cash, Bank Transfer, Cheque and Credit.",

                        "Please submit your product selection again using a supported payment method.",

                        "Available payment methods will be verified after you sign in during checkout."
                )
        );
    }

    // =====================================================
    // UPDATED CLARIFICATION RESPONSE
    //
    // Includes an example of the newly supported
    // natural-language price calculation question.
    // =====================================================

    private OrderSelectionResponse clarificationRequired() {

        return failure(
                "Please specify the quantity, flavour and product you wish to order.",

                List.of(
                        "For example: 20 vanilla cups and 15 chocolate cups.",

                        "For products with multiple sizes, specify the required size. For example: 10 chocolate 1L tubs.",

                        "You may include recognized event context, such as: 30 vanilla cups for a birthday party.",

                        "You may also include a payment preference, such as: 20 vanilla cups and pay by cheque.",

                        "To calculate a product price, you can ask: How much would 10 vanilla 2L ice cream tubs cost?",

                        "Use the exact product ID or size if several products have the same name."
                )
        );
    }

    // =====================================================
    // COMMON VALIDATION FAILURE RESPONSE
    //
    // Existing OrderSelectionResponse DTO and
    // frontend integration remain unchanged.
    // =====================================================

    private OrderSelectionResponse failure(
            String message,
            List<String> errors
    ) {

        return OrderSelectionResponse.failure(
                message,
                errors,
                minimumQuantity
        );
    }
}