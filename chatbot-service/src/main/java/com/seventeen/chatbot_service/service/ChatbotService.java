package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.client.FactoryBackendClient.FactoryBackendException;

import com.seventeen.chatbot_service.client.OllamaApiClient;
import com.seventeen.chatbot_service.client.OllamaApiClient.OllamaApiException;

import com.seventeen.chatbot_service.dto.ChatbotRequest;
import com.seventeen.chatbot_service.dto.ChatbotResponse;
import com.seventeen.chatbot_service.dto.OrderSelectionRequest;
import com.seventeen.chatbot_service.dto.OrderSelectionResponse;

import com.seventeen.chatbot_service.enums.ChatbotIntent;

import jakarta.validation.Validator;

import java.text.Normalizer;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

// =====================================================
// MAIN HYBRID CHATBOT SERVICE
//
// Responsibilities:
//
// - Customer intent detection.
// - Conversational cart request preparation.
// - Deterministic business responses.
// - Verified wholesale catalogue information.
// - Complete product selection validation.
// - Scientific and educational assistance.
// - Ice cream serving calculations.
// - Celebration planning.
// - Multilingual knowledge responses.
// - Creative writing assistance through Ollama.
// - AI availability and response validation.
// - Localized fallback responses.
//
// The frontend maintains the conversational cart.
//
// This service must not merge previously selected
// quantities into newly requested additive selections.
//
// Actual authentication, registration, payment and order
// creation remain separate.
// =====================================================

@Service
public class ChatbotService {

    private static final Logger log =
            LoggerFactory.getLogger(ChatbotService.class);

    // =====================================================
    // AI RESPONSE VALIDATION LIMITS
    // =====================================================

    private static final int MAX_AI_REPLY_LENGTH = 3000;

    private static final int MIN_LOCAL_LANGUAGE_LETTERS = 8;

    private static final double MIN_LOCAL_LANGUAGE_RATIO = 0.75;

    private static final double MIN_ENGLISH_SCRIPT_RATIO = 0.85;

    private static final int MAX_CONSECUTIVE_WORD_REPETITIONS = 3;

    private static final int MIN_DOMINANT_WORD_OCCURRENCES = 4;

    private static final double MAX_DOMINANT_WORD_RATIO = 0.40;

    private static final int MIN_CELEBRATION_ANSWER_WORDS = 8;

    // =====================================================
    // CONVERSATIONAL CART LIMITS
    // =====================================================

    private static final int MAX_CART_ITEMS = 100;

    private static final int MAX_ORDER_ITEM_QUANTITY = 100000;

    private static final int CART_PATTERN_FLAGS =
            Pattern.CASE_INSENSITIVE
                    | Pattern.UNICODE_CASE;

    // =====================================================
    // NEW: CART QUANTITY EXPRESSION
    //
    // Existing product extraction and validation remain
    // within RuleBasedChatbotService and ChatbotOrderService.
    // =====================================================

    private static final String CART_QUANTITY_EXPRESSION =
            "(?:[0-9]+|one|two|three|four|five|six|seven|"
            + "eight|nine|ten|eleven|twelve|twenty|thirty|"
            + "forty|fifty|hundred)";

    // =====================================================
    // NEW: EXPLICIT ADDITION REQUESTS
    //
    // Examples:
    //
    // Add 3 Chocolate 2L tubs.
    // Add another 2 Chocolate 2L tubs.
    // Add 2 more Chocolate 2L tubs.
    // I also need 5 Vanilla 2L tubs.
    // Give me another 5 Vanilla tubs.
    //
    // Extract only the newly requested allocation.
    // =====================================================

    private static final Pattern CART_ADD_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:(?:can|could|would)\\s+you\\s+)?"

                    + "(?:"

                    + "add|"

                    + "include|"

                    + "also\\s+add|"

                    + "also\\s+include|"

                    + "i\\s+also\\s+(?:want|need|would\\s+like)|"

                    + "i\\s+(?:want|need|would\\s+like)\\s+another|"

                    + "give\\s+me|"

                    + "get\\s+me"

                    + ")\\s+"

                    + "(?:(?:another|an\\s+additional|additional)\\s+)?"

                    + "(?<quantity>"
                    + CART_QUANTITY_EXPRESSION
                    + ")"

                    + "(?:\\s+(?:more|additional))?"

                    + "\\s*"

                    + "(?<details>.*)$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: EXPLICIT PRODUCT SELECTION
    //
    // These messages represent newly requested products,
    // not the complete previous cart.
    // =====================================================

    private static final Pattern NEW_SELECTION_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "i\\s+(?:want|need|would\\s+like)|"

                    + "i\\s+want\\s+to\\s+(?:buy|order)|"

                    + "i\\s+would\\s+like\\s+to\\s+(?:buy|order)|"

                    + "order|"

                    + "buy"

                    + ")\\s+"

                    + "(?:(?:another|additional)\\s+)?"

                    + CART_QUANTITY_EXPRESSION

                    + "(?:\\s|$)",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: EXPLICIT CART REPLACEMENT
    //
    // The existing frontend recognizes REPLACE commands
    // and clears the old candidate selection before merging
    // the newly requested products.
    //
    // The backend does not persist or clear browser carts.
    // =====================================================

    private static final Pattern CART_REPLACE_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "replace\\s+"

                    + "(?:(?:my|the|current|existing)\\s+)?"

                    + "(?:chatbot\\s+)?"

                    + "(?:cart|selection)\\s+with"

                    + "|"

                    + "start\\s+a\\s+new\\s+cart\\s+with"

                    + ")\\s+"

                    + "(?<details>.+)$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: CART VIEW COMMANDS
    //
    // Normally handled locally by useChatbot.js or
    // ChatbotWidget.jsx.
    //
    // If directly submitted to this service, do not
    // return existing cart contents as a new selection.
    // =====================================================

    private static final Pattern CART_VIEW_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "(?:show|view|display|check)"

                    + "(?:\\s+me)?"

                    + "\\s+"

                    + "(?:(?:my|the|current)\\s+)?"

                    + "(?:chatbot\\s+)?cart"

                    + "|my\\s+cart"

                    + "|show\\s+my\\s+selection"

                    + "|show\\s+order\\s+selection"

                    + "|what\\s+is\\s+in\\s+my\\s+cart"

                    + "|what's\\s+in\\s+my\\s+cart"

                    + ")[.!?]*$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: CART CLEAR COMMANDS
    //
    // The frontend owns the actual conversational cart.
    // This backend must not falsely claim to have cleared
    // browser state.
    // =====================================================

    private static final Pattern CART_CLEAR_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "(?:clear|empty)\\s+"

                    + "(?:(?:my|the|current)\\s+)?"

                    + "(?:chatbot\\s+)?cart"

                    + "|remove\\s+everything\\s+from\\s+my\\s+cart"

                    + "|remove\\s+all\\s+products\\s+from\\s+my\\s+cart"

                    + ")[.!?]*$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: UNSUPPORTED DIRECT CART EDITS
    //
    // Individual update and removal commands are not
    // enabled by the current frontend cart contract.
    //
    // Prevent these from becoming additive selections.
    // =====================================================

    private static final Pattern CART_EDIT_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:(?:can|could|would)\\s+you\\s+)?"

                    + "(?:remove|delete|subtract|reduce|"

                    + "decrease|increase|change|update|set|replace)"

                    + "\\b.*$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: PRODUCT CONTEXT EXPRESSIONS
    //
    // Used only to identify possible cart-related edits.
    //
    // Actual valid products and flavours continue to
    // originate from the verified catalogue.
    // =====================================================

    private static final Pattern CART_PRODUCT_CONTEXT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "cart|selection|quantity|quantities|"

                    + "products?|items?|units?|"

                    + "ice\\s*cream|"

                    + "ice\\s*packets?|"

                    + "tubs?|cups?|bags?|"

                    + "popsicles?|"

                    + "yoghurts?|yogurts?|"

                    + "vanilla|chocolate|strawberry|"

                    + "fruit|nuts?"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: AMBIGUOUS PRODUCT REFERENCES
    //
    // Do not guess which existing cart line is intended.
    //
    // Examples:
    //
    // Add another 2.
    // Add 3 more units.
    // Add 5 of the same product.
    // =====================================================

    private static final Pattern AMBIGUOUS_CART_DETAILS_PATTERN =
            Pattern.compile(

                    "^(?:"

                    + "(?:more\\s+)?"

                    + "(?:units?|items?|products?|pieces?|"

                    + "ones?|tubs?|cups?|bags?|packets?)"

                    + "|"

                    + "(?:more\\s+)?"

                    + "(?:of\\s+)?"

                    + "(?:the\\s+)?"

                    + "same"

                    + "(?:\\s+(?:product|item|one|flavour|flavor))?"

                    + "|"

                    + "(?:of\\s+)?(?:it|them|those|these)"

                    + "|"

                    + "more"

                    + ")[.!?]*$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // NEW: CART COMMAND TYPES
    //
    // Internal only. No DTO contract changes.
    // =====================================================

    private enum CartCommand {

        NONE,

        ADD,

        REPLACE,

        VIEW,

        CLEAR,

        EDIT,

        CLARIFICATION
    }

    // =====================================================
    // NEW: PREPARED CART REQUEST
    //
    // The original ChatbotRequest is not modified.
    // =====================================================

    private record PreparedCartRequest(

            ChatbotRequest request,

            CartCommand command,

            String localReply

    ) {

        boolean hasLocalReply() {

            return localReply != null
                    && !localReply.isBlank();
        }

        boolean isExplicitSelection() {

            return command == CartCommand.ADD
                    || command == CartCommand.REPLACE;
        }
    }

    // =====================================================
    // GENERAL AI INSTRUCTIONS
    // =====================================================

    private static final String GENERAL_AI_INSTRUCTIONS = """
            Answer the latest customer request directly.
            Follow its requested format and language.
            Do not repeat the question or instructions.
            Avoid unnecessary topics, repetition and internal reasoning.
            Do not invent company products, prices, stock, delivery fees
            or transaction confirmations.
            Never request passwords, PINs, OTPs or payment credentials.
            Do not append checkout instructions.
            """;

    // =====================================================
    // NEW: CART SAFETY INSTRUCTIONS FOR GENERAL AI
    //
    // Ollama is informational in this service.
    //
    // Actual product selection remains deterministic.
    // =====================================================

    private static final String CART_AI_INSTRUCTIONS = """
            Existing cart items are conversational context only.
            Do not claim to add, remove, replace or update cart items.
            Do not include existing cart quantities as newly requested quantities.
            Do not invent or calculate official wholesale product prices.
            Do not claim that any order has been placed.
            Product selection and wholesale minimum validation are performed
            by the trusted application services.
            """;

    // =====================================================
    // CREATIVE WRITING INSTRUCTIONS
    // =====================================================

    private static final String CREATIVE_AI_INSTRUCTIONS = """
            Produce the requested creative content itself.
            Do not translate or restate the writing instruction.
            Follow the requested subject, format and number of items.
            Make multiple suggestions distinct.
            Avoid circular phrases and repetitive wording.
            Do not introduce birthdays, celebrations or sales advice
            unless the customer specifically requests them.
            Do not invent factual claims about company products.
            """;

    // =====================================================
    // ENGLISH CREATIVE ACTION DETECTION
    // =====================================================

    private static final Pattern CREATIVE_ACTION_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "write|create|generate|compose|draft|design|"

                    + "suggest|recommend|give|provide|make|invent|"

                    + "rewrite|improve|tell"

                    + ")\\b"
            );

    // =====================================================
    // ENGLISH CREATIVE OUTPUT FORMATS
    // =====================================================

    private static final Pattern CREATIVE_FORMAT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "slogans?|taglines?|captions?|poems?|poetry|"

                    + "stories|story|jokes?|riddles?|advertisements?|"

                    + "advertising\\s+(?:copy|text|content)|"

                    + "marketing\\s+(?:copy|text|content)|"

                    + "promotional\\s+(?:copy|text|content|messages?)|"

                    + "social\\s+media\\s+(?:posts?|content|captions?)|"

                    + "creative\\s+descriptions?|"

                    + "creative\\s+(?:writing|content|text)|"

                    + "product\\s+descriptions?"

                    + ")\\b"
            );

    // =====================================================
    // DIRECT CREATIVE REQUESTS
    // =====================================================

    private static final Pattern DIRECT_CREATIVE_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:(?:a|an|the|some|one|two|three|four|five|"

                    + "six|seven|eight|nine|ten|[0-9]+)\\s+)?"

                    + "(?:(?:short|catchy|funny|creative|simple|"

                    + "interesting|unique|good|beautiful|memorable|"

                    + "new|different)\\s+)*"

                    + "(?:"

                    + "slogans?|taglines?|captions?|poems?|poetry|"

                    + "story|stories|jokes?|riddles?|advertisements?|"

                    + "creative\\s+descriptions?|"

                    + "product\\s+descriptions?|"

                    + "social\\s+media\\s+posts?"

                    + ")\\b"
            );

    // =====================================================
    // SINHALA CREATIVE REQUEST EXPRESSIONS
    // =====================================================

    private static final List<String> SINHALA_CREATIVE_ACTION_TERMS =
            List.of(

                    "ලියන්න",
                    "ලියා දෙන්න",
                    "ලියාදෙන්න",
                    "නිර්මාණය කරන්න",
                    "නිර්මාණය කර දෙන්න",
                    "නිර්මාණය කරලා දෙන්න",
                    "සකස් කරන්න",
                    "සකස් කර දෙන්න",
                    "යෝජනා කරන්න",
                    "යෝජනා දෙන්න",
                    "ලබා දෙන්න",
                    "දෙන්න",
                    "කියන්න",
                    "හදන්න",
                    "හදලා දෙන්න"
            );

    private static final List<String> SINHALA_CREATIVE_FORMAT_TERMS =
            List.of(

                    "සටන් පාඨ",
                    "සටන්පාඨ",
                    "ප්‍රචාරක පාඨ",
                    "වෙළඳ ප්‍රචාරක පාඨ",
                    "වෙළඳ දැන්වීම් පාඨ",
                    "දැන්වීම් පාඨ",
                    "ආකර්ෂණීය පාඨ",
                    "පාඨයක්",
                    "කෙටි පාඨ",
                    "කවිය",
                    "කවියක්",
                    "කවි",
                    "කතාවක්",
                    "කෙටි කතාව",
                    "විහිළුවක්",
                    "විහිළු",
                    "නිර්මාණාත්මක විස්තර",
                    "නිර්මාණාත්මක හැඳින්වීම",
                    "සමාජ මාධ්‍ය සටහන",
                    "වෙළඳ දැන්වීම"
            );

    // =====================================================
    // TAMIL CREATIVE REQUEST EXPRESSIONS
    // =====================================================

    private static final List<String> TAMIL_CREATIVE_ACTION_TERMS =
            List.of(

                    "எழுதுங்கள்",
                    "எழுதவும்",
                    "எழுதித் தாருங்கள்",
                    "எழுதி தரவும்",
                    "எழுதித் தரவும்",
                    "உருவாக்குங்கள்",
                    "உருவாக்கவும்",
                    "தயாரிக்கவும்",
                    "பரிந்துரைக்கவும்",
                    "பரிந்துரையுங்கள்",
                    "தரவும்",
                    "தாருங்கள்",
                    "கொடுங்கள்",
                    "சொல்லுங்கள்",
                    "கூறுங்கள்"
            );

    private static final List<String> TAMIL_CREATIVE_FORMAT_TERMS =
            List.of(

                    "விளம்பர வாசகம்",
                    "விளம்பர வாசகங்கள்",
                    "கவர்ச்சியான வாசகம்",
                    "கவர்ச்சியான வாசகங்கள்",
                    "குறுகிய வாசகம்",
                    "சிறிய வாசகம்",
                    "வாசகம்",
                    "வாசகங்கள்",
                    "முழக்கம்",
                    "முழக்கங்கள்",
                    "கவிதை",
                    "கவிதைகள்",
                    "கதை",
                    "கதைகள்",
                    "நகைச்சுவை",
                    "நகைச்சுவையான",
                    "விடுகதை",
                    "படைப்பாற்றல் விளக்கம்",
                    "படைப்பூக்கமான விளக்கம்",
                    "சமூக ஊடகப் பதிவு",
                    "விளம்பரம்"
            );

    // =====================================================
    // CREATIVE INSTRUCTION ECHO DETECTION
    // =====================================================

    private static final Pattern ENGLISH_CREATIVE_ECHO_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:write|create|generate|compose|draft|"

                    + "design|suggest|provide|give\\s+me|tell\\s+me)"

                    + "(?:\\s+[\\p{L}\\p{M}\\p{N}]+){0,7}"

                    + "\\s+"

                    + "(?:slogans?|taglines?|captions?|poems?|"

                    + "stories|story|jokes?|riddles?|"

                    + "advertisements?|creative\\s+descriptions?|"

                    + "product\\s+descriptions?|"

                    + "social\\s+media\\s+posts?)"

                    + "(?:\\s+(?:for|about|on|of|regarding)\\s+.+)?$"
            );

    private static final List<String> SINHALA_CREATIVE_ECHO_ENDINGS =
            List.of(

                    "ලියන්න",
                    "ලියා දෙන්න",
                    "ලියාදෙන්න",
                    "නිර්මාණය කරන්න",
                    "නිර්මාණය කර දෙන්න",
                    "සකස් කරන්න",
                    "සකස් කර දෙන්න",
                    "යෝජනා කරන්න",
                    "හදන්න",
                    "කියන්න"
            );

    private static final List<String> TAMIL_CREATIVE_ECHO_ENDINGS =
            List.of(

                    "எழுதுங்கள்",
                    "எழுதவும்",
                    "எழுதித் தாருங்கள்",
                    "எழுதி தரவும்",
                    "எழுதித் தரவும்",
                    "உருவாக்குங்கள்",
                    "உருவாக்கவும்",
                    "பரிந்துரைக்கவும்",
                    "பரிந்துரையுங்கள்",
                    "தயாரிக்கவும்",
                    "சொல்லுங்கள்"
            );

    // =====================================================
    // NARROW TAMIL KNOWLEDGE QUESTION ALIASES
    // =====================================================

    private static final List<String> TAMIL_SUGAR_FREEZING_QUESTIONS =
            List.of(

                    "சர்க்கரை நீரின் உறைநிலையை எவ்வாறு பாதிக்கிறது",

                    "சர்க்கரை நீரின் உறைநிலையை எப்படி பாதிக்கிறது",

                    "சர்க்கரை தண்ணீரின் உறைநிலையை எவ்வாறு பாதிக்கிறது",

                    "சர்க்கரை தண்ணீரின் உறைநிலையை எப்படி பாதிக்கிறது"
            );

    private static final String CANONICAL_SUGAR_FREEZING_QUESTION =
            "How does sugar affect the freezing point of water?";

    // =====================================================
    // UNWANTED STANDALONE CHECKOUT INSTRUCTIONS
    // =====================================================

    private static final Pattern TRAILING_CHECKOUT_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "confirm\\s*(?:&|and)\\s*"

                    + "(?:place\\s+(?:your\\s+)?order|"

                    + "continue\\s+to\\s+order)"

                    + "(?:\\s+with\\s+"

                    + "(?:your\\s+)?payment\\s+method)?"

                    + "|"

                    + "confirm\\s+(?:your|the)\\s+order"

                    + "(?:\\s+(?:with|through|using|in)\\s+"

                    + "(?:the\\s+)?checkout"

                    + "(?:\\s+system)?)?"

                    + "|"

                    + "proceed\\s+to\\s+checkout"

                    + "|"

                    + "continue\\s+to\\s+checkout"

                    + ")[.!?]*$",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // UNEXPECTED CHECKOUT INSTRUCTIONS
    // =====================================================

    private static final Pattern UNEXPECTED_CHECKOUT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "confirm\\s*(?:&|and)\\s*"

                    + "(?:place\\s+(?:your\\s+)?order|"

                    + "continue\\s+to\\s+order)"

                    + "|confirm\\s+(?:your|the)\\s+order"

                    + "|proceed\\s+to\\s+checkout"

                    + "|continue\\s+to\\s+checkout"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // UNVERIFIED TRANSACTION CONFIRMATIONS
    // =====================================================

    private static final Pattern TRANSACTION_CLAIM_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "(?:your\\s+|the\\s+)?"

                    + "(?:order|payment|registration|authentication)"

                    + "\\s+"

                    + "(?:has\\s+been|have\\s+been|is|was)\\s+"

                    + "(?:successfully\\s+)?"

                    + "(?:placed|created|confirmed|approved|"

                    + "completed|verified|submitted|processed)"

                    + "|"

                    + "(?:i|we)\\s+(?:have\\s+)?"

                    + "(?:successfully\\s+)?"

                    + "(?:placed|created|confirmed|submitted|"

                    + "approved|processed)\\s+"

                    + "(?:your|the)\\s+"

                    + "(?:order|payment|registration)"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // LOCAL LANGUAGE TRANSACTION CLAIMS
    // =====================================================

    private static final Pattern LOCAL_TRANSACTION_CLAIM_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "ඇණවුම\\s+සාර්ථකව\\s+"

                    + "(?:ලබාගෙන|තහවුරු|සකස්)"

                    + "|ඇණවුම\\s+තහවුරු\\s+කර\\s+ඇත"

                    + "|ගෙවීම\\s+සාර්ථකව\\s+"

                    + "(?:සිදු|තහවුරු)"

                    + "|ගෙවීම\\s+අනුමත\\s+කර\\s+ඇත"

                    + "|ஆர்டர்\\s+வெற்றிகரமாக"

                    + "|ஆர்டர்\\s+உறுதிசெய்யப்பட்டது"

                    + "|பணம்\\s+செலுத்தப்பட்டது"

                    + "|பணம்\\s+செலுத்துதல்\\s+உறுதிசெய்யப்பட்டது"

                    + "|பதிவு\\s+வெற்றிகரமாக\\s+முடிந்தது"

                    + ")"
            );

    // =====================================================
    // NEW: UNVERIFIED CART MUTATION CLAIMS
    //
    // General Ollama responses cannot claim to have
    // changed the frontend conversational cart.
    // =====================================================

    private static final Pattern CART_MUTATION_CLAIM_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "(?:i|we)\\s+(?:have\\s+)?"

                    + "(?:successfully\\s+)?"

                    + "(?:added|removed|deleted|updated|cleared|"

                    + "emptied|replaced)\\b"

                    + "[^.!?\\n]{0,150}"

                    + "\\b(?:cart|selection)"

                    + "|"

                    + "(?:your|the)\\s+(?:cart|selection)\\s+"

                    + "(?:has\\s+been|is|was)\\s+"

                    + "(?:successfully\\s+)?"

                    + "(?:updated|cleared|emptied|replaced)"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // UNVERIFIED PRICE EXPRESSIONS
    // =====================================================

    private static final Pattern UNVERIFIED_PRICE_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "\\b(?:rs\\.?|lkr)\\s*[:]?\\s*\\p{Nd}"

                    + "|\\p{Nd}(?:[\\p{Nd},.]*\\p{Nd})?"

                    + "\\s*(?:lkr|rupees?)\\b"

                    + "|(?:රු\\.?|රුපියල්)\\s*[:]?\\s*\\p{Nd}"

                    + "|\\p{Nd}(?:[\\p{Nd},.]*\\p{Nd})?"

                    + "\\s*(?:රුපියල්|රු\\.?)"

                    + "|(?:ரூ\\.?|ரூபாய்)\\s*[:]?\\s*\\p{Nd}"

                    + "|\\p{Nd}(?:[\\p{Nd},.]*\\p{Nd})?"

                    + "\\s*(?:ரூபாய்|ரூ\\.?)"

                    + "|₹\\s*\\p{Nd}"

                    + ")",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // UNSAFE CREDENTIAL REQUESTS
    // =====================================================

    private static final Pattern CREDENTIAL_REQUEST_PATTERN =
            Pattern.compile(

                    "\\b(?:enter|send|share|provide|give|submit|tell)\\b"

                    + "(?:\\s+[\\p{L}\\p{M}\\p{N}_-]+){0,6}"

                    + "\\s+"

                    + "(?:passwords?|pins?|otps?|cvv|"

                    + "card\\s+security\\s+code|"

                    + "authentication\\s+token|"

                    + "banking\\s+credentials)\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // LOCAL LANGUAGE CREDENTIAL REQUESTS
    // =====================================================

    private static final Pattern LOCAL_CREDENTIAL_REQUEST_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "(?:මුරපදය|රහස්\\s+අංකය|OTP\\s+අංකය)"

                    + "\\s+(?:එවන්න|ලබා\\s+දෙන්න|සඳහන්\\s+කරන්න)"

                    + "|"

                    + "(?:கடவுச்சொல்|கடவுச்சொல்லை|OTP|PIN)"

                    + "\\s+(?:அனுப்புங்கள்|வழங்குங்கள்|"

                    + "பகிருங்கள்|தெரிவிக்கவும்)"

                    + ")",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // INTERNAL REASONING AND PROMPT MARKERS
    // =====================================================

    private static final Pattern INTERNAL_OUTPUT_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "</?think(?:\\s[^>]*)?>|"

                    + "<\\|(?:im_start|im_end|system|assistant|user)\\|>"

                    + ")",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // KNOWN PROMPT ECHO EXPRESSIONS
    // =====================================================

    private static final List<String> PROMPT_ECHO_PHRASES =
            List.of(

                    "answer in sinhala using sinhala script",
                    "answer in tamil using tamil script",
                    "answer in clear simple english",

                    "answer in sinhala",
                    "answer in tamil",
                    "respond in sinhala",
                    "respond in tamil",

                    "do not answer in english",
                    "required response language",
                    "additional instructions for this conversation",

                    "answer the customer s actual general question directly",
                    "answer the actual question directly",
                    "this is not an active checkout session",
                    "do not include internal reasoning",
                    "never repeat system instructions",

                    "return useful advice not a repetition of the question",

                    "answer the latest customer request directly",
                    "follow its requested format and language",
                    "do not repeat the question or instructions",

                    "produce the requested creative content itself",
                    "do not translate or restate the writing instruction",
                    "follow the requested subject format and number of items",
                    "make multiple suggestions distinct",

                    "do not introduce birthdays celebrations or sales advice",

                    // New cart protection instructions.

                    "existing cart items are conversational context only",

                    "do not claim to add remove replace or update cart items",

                    "do not include existing cart quantities as newly requested quantities",

                    // Sinhala instruction echoes.

                    "සිංහල භාෂාවෙන් පිළිතුරු ලබා දෙන්න",
                    "සිංහලෙන් පිළිතුරු දෙන්න",
                    "සිංහල භාෂාවෙන් පිළිතුරු දෙන්න",

                    // Tamil instruction echoes.

                    "தமிழில் பதிலளிக்கவும்",
                    "தமிழில் பதில் அளிக்கவும்",
                    "தமிழ் மொழியில் பதிலளிக்கவும்",
                    "தமிழில் பதில் தரவும்"
            );

    // =====================================================
    // GENERAL CELEBRATION PATTERNS
    // =====================================================

    private static final Pattern CELEBRATION_EVENT_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "birthday|celebrations?|party|parties|"

                    + "wedding|anniversary|family\\s+gathering|"

                    + "special\\s+occasion|school\\s+event|"

                    + "office\\s+event"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    private static final Pattern CELEBRATION_ADVICE_PATTERN =
            Pattern.compile(

                    "\\b(?:"

                    + "ideas?|suggestions?|suggest|recommend|"

                    + "recommendations?|planning|plan|organize|"

                    + "organise|arrange|serve|serving"

                    + ")\\b",

                    CART_PATTERN_FLAGS
            );

    // =====================================================
    // SINHALA CELEBRATION EXPRESSIONS
    // =====================================================

    private static final List<String> SINHALA_EVENT_TERMS =
            List.of(

                    "උපන් දින",
                    "උපන්දිනය",
                    "සාදය",
                    "සාදයක්",
                    "සාදයකට",
                    "සාදයක",
                    "උත්සවය",
                    "උත්සවයක්",
                    "උත්සවයකට",
                    "සැමරුම",
                    "විවාහ",
                    "සංවත්සර"
            );

    private static final List<String> SINHALA_ADVICE_TERMS =
            List.of(

                    "අදහස්",
                    "අදහස",
                    "යෝජනා",
                    "සැලසුම්",
                    "පිළිගැන්වීමට",
                    "පිළිගන්වන්න",
                    "සූදානම්",
                    "සංවිධානය"
            );

    // =====================================================
    // TAMIL CELEBRATION EXPRESSIONS
    // =====================================================

    private static final List<String> TAMIL_EVENT_TERMS =
            List.of(

                    "பிறந்தநாள்",
                    "பிறந்த நாள்",
                    "விழா",
                    "விழாவிற்கு",
                    "விழாவுக்கு",
                    "கொண்டாட்டம்",
                    "கொண்டாட்டத்திற்கு",
                    "விருந்து",
                    "திருமணம்",
                    "ஆண்டு விழா"
            );

    private static final List<String> TAMIL_ADVICE_TERMS =
            List.of(

                    "யோசனை",
                    "யோசனைகள்",
                    "பரிந்துரை",
                    "திட்டமிட",
                    "வழங்க",
                    "பரிமாற",
                    "ஏற்பாடு"
            );

    // =====================================================
    // INTERNAL SUPPORTED LANGUAGE ENUM
    // =====================================================

    private enum ResponseLanguage {

        ENGLISH(

                "English",

                Character.UnicodeScript.LATIN
        ),

        SINHALA(

                "Sinhala",

                Character.UnicodeScript.SINHALA
        ),

        TAMIL(

                "Tamil",

                Character.UnicodeScript.TAMIL
        );

        private final String label;

        private final Character.UnicodeScript script;

        ResponseLanguage(

                String label,

                Character.UnicodeScript script

        ) {

            this.label = label;

            this.script = script;
        }

        public String label() {

            return label;
        }

        public Character.UnicodeScript script() {

            return script;
        }
    }

    // =====================================================
    // INTERNAL FALLBACK REASONS
    // =====================================================

    private enum FallbackReason {

        RULE_BASED_MODE,

        AI_DISABLED,

        AI_BUSY,

        AI_UNAVAILABLE,

        INVALID_AI_RESPONSE,

        LANGUAGE_MISMATCH,

        QUESTION_ECHO,

        PROMPT_ECHO,

        CREATIVE_INSTRUCTION_ECHO,

        REPETITIVE_RESPONSE,

        LOCALIZED_CELEBRATION,

        AI_PROCESSING_ERROR
    }

    // =====================================================
    // EXISTING INJECTED SERVICES
    // =====================================================

    private final ChatbotIntentService intentService;

    private final RuleBasedChatbotService ruleBasedService;

    private final ChatbotPromptService promptService;

    private final ChatbotOrderService orderService;

    private final ChatbotKnowledgeService knowledgeService;

    private final ChatbotServingService servingService;

    private final AiAvailabilityService aiAvailabilityService;

    private final OllamaApiClient ollamaApiClient;

    private final Validator validator;

    // =====================================================
    // EXISTING CHATBOT CONFIGURATION
    // =====================================================

    private final String chatbotMode;

    private final boolean fallbackEnabled;

    private final int maxMessageLength;

    private final int maxHistoryMessages;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing constructor dependencies preserved.
    // =====================================================

    public ChatbotService(

            ChatbotIntentService intentService,

            RuleBasedChatbotService ruleBasedService,

            ChatbotPromptService promptService,

            ChatbotOrderService orderService,

            ChatbotKnowledgeService knowledgeService,

            ChatbotServingService servingService,

            AiAvailabilityService aiAvailabilityService,

            OllamaApiClient ollamaApiClient,

            Validator validator,

            @Value("${chatbot.mode:HYBRID}")
            String chatbotMode,

            @Value("${chatbot.rule-based-fallback-enabled:true}")
            boolean fallbackEnabled,

            @Value("${chatbot.max-message-length:500}")
            int maxMessageLength,

            @Value("${chatbot.max-history-messages:2}")
            int maxHistoryMessages

    ) {

        String normalizedMode =

                chatbotMode == null

                        ? "HYBRID"

                        : chatbotMode
                                .trim()
                                .toUpperCase(Locale.ROOT);

        if (

                !"HYBRID".equals(normalizedMode)

                &&

                !"RULE_BASED".equals(normalizedMode)

        ) {

            throw new IllegalArgumentException(

                    "Unsupported chatbot mode. "

                    + "Use HYBRID or RULE_BASED."
            );
        }

        if (

                maxMessageLength < 1

                ||

                maxMessageLength > 500

        ) {

            throw new IllegalArgumentException(

                    "Chatbot maximum message length must "

                    + "be between 1 and 500 characters."
            );
        }

        if (

                maxHistoryMessages < 0

                ||

                maxHistoryMessages > 2

        ) {

            throw new IllegalArgumentException(

                    "Chatbot history limit must be "

                    + "between 0 and 2 messages."
            );
        }

        this.intentService = intentService;

        this.ruleBasedService = ruleBasedService;

        this.promptService = promptService;

        this.orderService = orderService;

        this.knowledgeService = knowledgeService;

        this.servingService = servingService;

        this.aiAvailabilityService = aiAvailabilityService;

        this.ollamaApiClient = ollamaApiClient;

        this.validator = validator;

        this.chatbotMode = normalizedMode;

        this.fallbackEnabled = fallbackEnabled;

        this.maxMessageLength = maxMessageLength;

        this.maxHistoryMessages = maxHistoryMessages;

        log.info(

                "Hybrid chatbot configured. "

                + "Mode: {}, AI enabled: {}, "

                + "Fallback enabled: {}, Message limit: {}, "

                + "History limit: {}, "

                + "Knowledge service enabled: {}, "

                + "Serving service enabled: {}, "

                + "Creative request protection enabled: {}, "

                + "Conversational cart protection enabled: {}",

                this.chatbotMode,

                ollamaApiClient.isEnabled(),

                fallbackEnabled,

                maxMessageLength,

                maxHistoryMessages,

                true,

                true,

                true,

                true
        );
    }

    // =====================================================
    // NEW: CHECK EXISTING CART CONTEXT
    // =====================================================

    private boolean hasCartItems(
            ChatbotRequest request
    ) {

        return request != null

                && request.cartItems() != null

                && !request.cartItems().isEmpty();
    }

    // =====================================================
    // NEW: NORMALIZE CART COMMAND TEXT
    //
    // Preserve product sizes, product IDs, quantities,
    // hyphens, decimals and actual flavour information.
    //
    // Do not use normalizeForComparison() here because
    // it removes product-related punctuation.
    // =====================================================

    private String normalizeCartCommandText(
            String message
    ) {

        if (message == null) {

            return "";
        }

        return Normalizer

                .normalize(
                        message,
                        Normalizer.Form.NFKC
                )

                .replaceAll("\\s+", " ")

                .strip();
    }

    // =====================================================
    // NEW: CLEAN PRODUCT REQUEST DETAILS
    // =====================================================

    private String cleanProductRequestDetails(
            String details
    ) {

        if (details == null) {

            return "";
        }

        return details

                .replaceFirst(

                        "(?i)\\s+(?:please|as\\s+well|too)"

                        + "[.!?]*$",

                        ""
                )

                .replaceFirst(

                        "(?i)\\s+(?:to|into)\\s+"

                        + "(?:(?:my|the)\\s+)?"

                        + "(?:chatbot\\s+)?cart[.!?]*$",

                        ""
                )

                .replaceFirst("[.!?]+$", "")

                .strip();
    }

    // =====================================================
    // NEW: CHECK EXPLICIT NUMERIC QUANTITY
    //
    // Actual product and combined quantity validation
    // remains within the existing order service.
    // =====================================================

    private boolean isSupportedExplicitQuantity(
            String quantity
    ) {

        if (
                quantity == null
                || quantity.isBlank()
        ) {

            return false;
        }

        if (!quantity.matches("[0-9]+")) {

            // Existing product extraction service handles
            // supported written number expressions.

            return true;
        }

        try {

            long value =
                    Long.parseLong(quantity);

            return value >= 1
                    && value <= MAX_ORDER_ITEM_QUANTITY;

        } catch (NumberFormatException exception) {

            return false;
        }
    }

    // =====================================================
    // NEW: DETECT AMBIGUOUS PRODUCT DETAILS
    //
    // Do not automatically guess which existing flavour
    // or product the customer wants to increase.
    // =====================================================

    private boolean hasAmbiguousProductDetails(
            String details
    ) {

        if (
                details == null
                || details.isBlank()
        ) {

            return true;
        }

        return AMBIGUOUS_CART_DETAILS_PATTERN

                .matcher(details)

                .matches();
    }

    // =====================================================
    // NEW: ISOLATE EXPLICIT PRODUCT SELECTION
    //
    // Critical correction:
    //
    // Original request:
    //
    // message = "Add another 2 Chocolate 2L tubs"
    // cartItems = Vanilla 5, Chocolate 3
    //
    // Temporary selection request:
    //
    // message = "I want 2 Chocolate 2L tubs"
    // history = []
    // cartItems = []
    //
    // The rule-based product selection receives only
    // the newly requested products.
    //
    // The original request remains available for the
    // existing general conversational processing.
    // =====================================================

    private ChatbotRequest createIsolatedSelectionRequest(

            ChatbotRequest originalRequest,

            String selectionMessage

    ) {

        return new ChatbotRequest(

                selectionMessage,

                List.of(),

                List.of(),

                originalRequest.language()
        );
    }

    // =====================================================
    // NEW: PREPARE CART REQUEST
    //
    // Explicit additive and replacement requests are
    // isolated before deterministic business processing.
    //
    // General questions retain the original request
    // history and cart context.
    //
    // No prices or product identities are invented here.
    // =====================================================

    private PreparedCartRequest prepareCartRequest(

            ChatbotRequest request,

            ResponseLanguage language

    ) {

        String message =
                normalizeCartCommandText(
                        request.message()
                );

        // ===============================================
        // CREATIVE REQUEST PROTECTION
        // ===============================================

        if (isCreativeRequest(request)) {

            return new PreparedCartRequest(

                    request,

                    CartCommand.NONE,

                    null
            );
        }

        // ===============================================
        // VIEW CURRENT CONVERSATIONAL CART
        //
        // The frontend normally handles this command.
        //
        // Returning no orderSelection prevents the
        // existing cart from being merged again.
        // ===============================================

        if (

                CART_VIEW_PATTERN

                        .matcher(message)

                        .matches()

        ) {

            return new PreparedCartRequest(

                    request,

                    CartCommand.VIEW,

                    cartViewMessage(language)
            );
        }

        // ===============================================
        // CLEAR CURRENT CONVERSATIONAL CART
        // ===============================================

        if (

                CART_CLEAR_PATTERN

                        .matcher(message)

                        .matches()

        ) {

            return new PreparedCartRequest(

                    request,

                    CartCommand.CLEAR,

                    cartClearMessage(language)
            );
        }

        // ===============================================
        // EXPLICIT CART REPLACEMENT
        //
        // Process before general EDIT detection.
        // ===============================================

        Matcher replaceMatcher =
                CART_REPLACE_PATTERN.matcher(message);

        if (replaceMatcher.matches()) {

            String details =
                    cleanProductRequestDetails(

                            replaceMatcher.group("details")
                    );

            if (hasAmbiguousProductDetails(details)) {

                return new PreparedCartRequest(

                        request,

                        CartCommand.CLARIFICATION,

                        cartClarificationMessage(language)
                );
            }

            String selectionMessage =
                    "I want " + details;

            return prepareIsolatedCartSelection(

                    request,

                    selectionMessage,

                    CartCommand.REPLACE,

                    language
            );
        }

        // ===============================================
        // UNSUPPORTED INDIVIDUAL CART EDITS
        //
        // Do not interpret a remove/change command as
        // a positive additional order quantity.
        // ===============================================

        if (

                CART_EDIT_PATTERN

                        .matcher(message)

                        .matches()

                &&

                (

                        hasCartItems(request)

                        ||

                        CART_PRODUCT_CONTEXT_PATTERN

                                .matcher(message)

                                .find()
                )

        ) {

            return new PreparedCartRequest(

                    request,

                    CartCommand.EDIT,

                    cartEditUnavailableMessage(language)
            );
        }

        // ===============================================
        // EXPLICIT PRODUCT ADDITION
        // ===============================================

        Matcher addMatcher =
                CART_ADD_PATTERN.matcher(message);

        if (addMatcher.matches()) {

            String quantity =
                    addMatcher.group("quantity");

            String details =
                    cleanProductRequestDetails(

                            addMatcher.group("details")
                    );

            // ===========================================
            // Reject invalid explicit numeric quantity.
            // ===========================================

            if (!isSupportedExplicitQuantity(quantity)) {

                return new PreparedCartRequest(

                        request,

                        CartCommand.CLARIFICATION,

                        invalidCartQuantityMessage(language)
                );
            }

            // ===========================================
            // Require identifiable product information.
            // ===========================================

            if (hasAmbiguousProductDetails(details)) {

                return new PreparedCartRequest(

                        request,

                        CartCommand.CLARIFICATION,

                        cartClarificationMessage(language)
                );
            }

            // ===========================================
            // Convert explicit addition into the existing
            // first-selection request format.
            //
            // Do not include previous quantities.
            // ===========================================

            String selectionMessage =

                    "I want "

                    + quantity

                    + " "

                    + details;

            return prepareIsolatedCartSelection(

                    request,

                    selectionMessage,

                    CartCommand.ADD,

                    language
            );
        }

        // ===============================================
        // EXPLICIT NEW PRODUCT SELECTION
        //
        // Examples:
        //
        // I want 5 Vanilla 2L tubs.
        // I need 3 Chocolate 2L tubs.
        //
        // These are treated as newly requested quantities.
        // ===============================================

        if (

                NEW_SELECTION_PATTERN

                        .matcher(message)

                        .find()

        ) {

            return prepareIsolatedCartSelection(

                    request,

                    message,

                    CartCommand.ADD,

                    language
            );
        }

        // ===============================================
        // ALL OTHER EXISTING CHATBOT REQUESTS
        //
        // Preserve original cart and history context.
        // ===============================================

        return new PreparedCartRequest(

                request,

                CartCommand.NONE,

                null
        );
    }

    // =====================================================
    // NEW: VALIDATE TEMPORARY SELECTION MESSAGE
    // =====================================================

    private PreparedCartRequest prepareIsolatedCartSelection(

            ChatbotRequest originalRequest,

            String selectionMessage,

            CartCommand command,

            ResponseLanguage language

    ) {

        if (

                selectionMessage == null

                ||

                selectionMessage.isBlank()

                ||

                selectionMessage.length() > maxMessageLength

        ) {

            return new PreparedCartRequest(

                    originalRequest,

                    CartCommand.CLARIFICATION,

                    cartClarificationMessage(language)
            );
        }

        ChatbotRequest isolatedRequest =
                createIsolatedSelectionRequest(

                        originalRequest,

                        selectionMessage
                );

        Optional<String> error =
                validateRequest(isolatedRequest);

        if (error.isPresent()) {

            return new PreparedCartRequest(

                    originalRequest,

                    CartCommand.CLARIFICATION,

                    cartClarificationMessage(language)
            );
        }

        return new PreparedCartRequest(

                isolatedRequest,

                command,

                null
        );
    }

    // =====================================================
    // NEW: LOCALIZED CART VIEW MESSAGE
    //
    // No newly selected products are returned.
    // =====================================================

    private String cartViewMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    "Please use Show my cart in the chatbot "

                    + "to review your current product selection.";

            case SINHALA ->

                    "ඔබගේ වර්තමාන නිෂ්පාදන තේරීම බැලීමට "

                    + "චැට්බොට්හි Show my cart විකල්පය භාවිතා කරන්න.";

            case TAMIL ->

                    "உங்கள் தற்போதைய தயாரிப்புத் தேர்வைப் பார்க்க "

                    + "Show my cart விருப்பத்தைப் பயன்படுத்தவும்.";
        };
    }

    // =====================================================
    // NEW: LOCALIZED CART CLEAR MESSAGE
    // =====================================================

    private String cartClearMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    "Please use the chatbot's Clear my cart command "

                    + "to clear your conversational selection. "

                    + "No backend order has been changed.";

            case SINHALA ->

                    "ඔබගේ නිෂ්පාදන තේරීම හිස් කිරීමට "

                    + "Clear my cart විධානය භාවිතා කරන්න. "

                    + "කිසිදු ඇණවුමක් වෙනස් කර නොමැත.";

            case TAMIL ->

                    "உங்கள் தயாரிப்புத் தேர்வை நீக்க "

                    + "Clear my cart கட்டளையைப் பயன்படுத்தவும். "

                    + "எந்த ஆர்டரும் மாற்றப்படவில்லை.";
        };
    }

    // =====================================================
    // NEW: LOCALIZED UNSUPPORTED CART EDIT MESSAGE
    // =====================================================

    private String cartEditUnavailableMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    """
                    Individual quantity replacement and product removal are not currently available.

                    Your existing selection has not been changed.

                    You can add additional products, view your cart, or clear it and start a new selection.
                    """.strip();

            case SINHALA ->

                    """
                    එක් එක් නිෂ්පාදනයේ ප්‍රමාණය වෙනස් කිරීම හෝ ඉවත් කිරීම මේ මොහොතේ ලබා ගත නොහැක.

                    ඔබගේ වර්තමාන තේරීම වෙනස් කර නොමැත.

                    ඔබට තවත් නිෂ්පාදන එකතු කිරීමට හෝ නව තේරීමක් ආරම්භ කිරීමට හැකිය.
                    """.strip();

            case TAMIL ->

                    """
                    தனிப்பட்ட தயாரிப்புகளின் அளவை மாற்றுதல் அல்லது நீக்குதல் தற்போது கிடைக்கவில்லை.

                    உங்கள் தற்போதைய தேர்வு மாற்றப்படவில்லை.

                    மேலும் தயாரிப்புகளைச் சேர்க்கலாம் அல்லது புதிய தேர்வைத் தொடங்கலாம்.
                    """.strip();
        };
    }

    // =====================================================
    // NEW: AMBIGUOUS CART REQUEST CLARIFICATION
    // =====================================================

    private String cartClarificationMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    """
                    Please specify the product, flavour, size and additional quantity you require.

                    For example: Add another 2 Chocolate 2L ice cream tubs.

                    Your existing product selection has not been changed.
                    """.strip();

            case SINHALA ->

                    """
                    කරුණාකර ඔබට අවශ්‍ය නිෂ්පාදනය, රසය, ප්‍රමාණය සහ අමතර ඒකක ගණන සඳහන් කරන්න.

                    ඔබගේ වර්තමාන නිෂ්පාදන තේරීම වෙනස් කර නොමැත.
                    """.strip();

            case TAMIL ->

                    """
                    உங்களுக்குத் தேவையான தயாரிப்பு, சுவை, அளவு மற்றும் கூடுதல் எண்ணிக்கையைக் குறிப்பிடவும்.

                    உங்கள் தற்போதைய தயாரிப்புத் தேர்வு மாற்றப்படவில்லை.
                    """.strip();
        };
    }

    // =====================================================
    // NEW: INVALID QUANTITY MESSAGE
    // =====================================================

    private String invalidCartQuantityMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    "Please enter a valid whole-number quantity "

                    + "between 1 and "

                    + MAX_ORDER_ITEM_QUANTITY

                    + ". Your existing selection has not changed.";

            case SINHALA ->

                    "කරුණාකර 1 සහ "

                    + MAX_ORDER_ITEM_QUANTITY

                    + " අතර වලංගු ඒකක ගණනක් සඳහන් කරන්න.";

            case TAMIL ->

                    "1 முதல் "

                    + MAX_ORDER_ITEM_QUANTITY

                    + " வரையிலான சரியான முழு எண்ணை உள்ளிடவும்.";
        };
    }

    // =====================================================
    // UPDATED MAIN CHATBOT MESSAGE PROCESSING
    //
    // Processing priority:
    //
    // 1. Validate original request.
    // 2. Prepare explicit conversational cart operation.
    // 3. Detect intent using prepared business request.
    // 4. Existing deterministic business processing.
    // 5. Protect unresolved explicit cart requests.
    // 6. Existing creative request detection.
    // 7. Existing knowledge and serving assistance.
    // 8. Existing AI configuration and fallback checks.
    // 9. Existing Ollama processing and validation.
    // =====================================================

    public ChatbotResponse processMessage(
            ChatbotRequest request
    ) {

        try {

            // ===========================================
            // STEP 1: VALIDATE ORIGINAL REQUEST
            // ===========================================

            Optional<String> validationError =
                    validateRequest(request);

            if (validationError.isPresent()) {

                return ChatbotResponse.error(
                        validationError.get()
                );
            }

            ResponseLanguage language =
                    resolveLanguage(request);

            // ===========================================
            // STEP 2: PREPARE CONVERSATIONAL CART REQUEST
            // ===========================================

            PreparedCartRequest preparedCart =
                    prepareCartRequest(

                            request,

                            language
                    );

            // ===========================================
            // LOCAL CART COMMAND RESPONSE
            //
            // No orderSelection is returned.
            //
            // Existing selections must not be merged
            // into themselves.
            // ===========================================

            if (preparedCart.hasLocalReply()) {

                log.debug(

                        "Handled local cart request. Command: {}",

                        preparedCart.command()
                );

                return deterministicGeneralResponse(
                        preparedCart.localReply()
                );
            }

            ChatbotRequest businessRequest =
                    preparedCart.request();

            // ===========================================
            // STEP 3: DETECT BUSINESS INTENT
            //
            // Examples:
            //
            // Add another 2 Chocolate 2L tubs
            //
            // Becomes:
            //
            // I want 2 Chocolate 2L tubs
            // ===========================================

            ChatbotIntent intent =
                    intentService.detectIntent(

                            businessRequest.message()
                    );

            if (intent == null) {

                intent = ChatbotIntent.UNKNOWN;
            }

            log.debug(

                    "Customer chatbot intent: {}, "

                    + "Language: {}, Cart command: {}",

                    intent,

                    language.label(),

                    preparedCart.command()
            );

            // ===========================================
            // STEP 4: EXISTING BUSINESS PROCESSING
            //
            // Explicit additions receive an isolated
            // request without previous cart quantities.
            //
            // General business questions receive the
            // original request and context.
            // ===========================================

            Optional<ChatbotResponse> ruleBasedResponse =
                    ruleBasedService.handle(

                            businessRequest,

                            intent
                    );

            if (ruleBasedResponse.isPresent()) {

                return ruleBasedResponse.get();
            }

            // ===========================================
            // STEP 5: PROTECT UNRESOLVED CART REQUESTS
            //
            // Do not allow general Ollama responses to
            // invent product selections or claim that the
            // cart has been updated.
            // ===========================================

            if (preparedCart.isExplicitSelection()) {

                log.debug(

                        "Explicit product selection was not "

                        + "resolved by deterministic processing."
                );

                return deterministicGeneralResponse(

                        cartClarificationMessage(language)
                );
            }

            // ===========================================
            // EXISTING BUSINESS INTENT PROTECTION
            // ===========================================

            if (!isGeneralAiIntent(intent)) {

                log.warn(

                        "No rule-based response for recognized intent: {}",

                        intent
                );

                return ChatbotResponse.error(

                        unexpectedErrorMessage(language)
                );
            }

            // ===========================================
            // STEP 6: CREATIVE REQUEST DETECTION
            // ===========================================

            boolean creativeRequest =
                    isCreativeRequest(request);

            if (creativeRequest) {

                log.debug(

                        "Creative request detected. Language: {}",

                        language.label()
                );

                intent = ChatbotIntent.AI_ASSISTANCE;
            }

            // ===========================================
            // STEP 7: KNOWLEDGE AND SERVING SERVICES
            // ===========================================

            if (!creativeRequest) {

                Optional<ChatbotResponse> deterministicResponse =
                        processDeterministicGeneralRequest(

                                request,

                                language
                        );

                if (deterministicResponse.isPresent()) {

                    return deterministicResponse.get();
                }
            }

            // ===========================================
            // STEP 8: EXISTING CHATBOT MODE
            // ===========================================

            if ("RULE_BASED".equals(chatbotMode)) {

                return fallbackResponse(

                        request,

                        intent,

                        FallbackReason.RULE_BASED_MODE
                );
            }

            if (!ollamaApiClient.isEnabled()) {

                return fallbackResponse(

                        request,

                        intent,

                        FallbackReason.AI_DISABLED
                );
            }

            // ===========================================
            // LOCALIZED CELEBRATION FALLBACK
            // ===========================================

            if (

                    fallbackEnabled

                    &&

                    !creativeRequest

                    &&

                    language != ResponseLanguage.ENGLISH

                    &&

                    isGeneralCelebrationRequest(request)

            ) {

                log.debug(

                        "Using deterministic celebration fallback. "

                        + "Language: {}",

                        language.label()
                );

                return fallbackResponse(

                        request,

                        intent,

                        FallbackReason.LOCALIZED_CELEBRATION
                );
            }

            // ===========================================
            // EXISTING AI AVAILABILITY CIRCUIT
            // ===========================================

            if (!aiAvailabilityService.tryAcquire()) {

                log.debug(

                        "Skipping Ollama request. Circuit state: {}",

                        aiAvailabilityService.getState()
                );

                return fallbackResponse(

                        request,

                        intent,

                        FallbackReason.AI_BUSY
                );
            }

            // ===========================================
            // STEP 9: EXISTING OLLAMA PROCESSING
            //
            // Use original customer message and context.
            // ===========================================

            return processAiRequest(

                    request,

                    intent,

                    language
            );

        } catch (FactoryBackendException exception) {

            log.warn(

                    "Factory backend unavailable during "

                    + "chatbot processing."
            );

            return ChatbotResponse.error(

                    factoryUnavailableMessage(

                            resolveLanguage(request)
                    )
            );

        } catch (RuntimeException exception) {

            log.error(

                    "Unexpected chatbot processing error. Type: {}",

                    exception.getClass().getSimpleName()
            );

            return ChatbotResponse.error(

                    unexpectedErrorMessage(

                            resolveLanguage(request)
                    )
            );
        }
    }

    // =====================================================
    // PROCESS DETERMINISTIC GENERAL REQUEST
    // =====================================================

    private Optional<ChatbotResponse>
    processDeterministicGeneralRequest(

            ChatbotRequest request,

            ResponseLanguage language

    ) {

        Optional<String> knowledgeAnswer =
                knowledgeService.answer(request);

        if (

                knowledgeAnswer.isEmpty()

                ||

                knowledgeAnswer.get().isBlank()

        ) {

            knowledgeAnswer =
                    retryLocalizedKnowledgeQuestion(request);
        }

        if (knowledgeAnswer.isPresent()) {

            String reply =
                    knowledgeAnswer.get();

            if (!reply.isBlank()) {

                log.debug(

                        "Using deterministic knowledge response. "

                        + "Language: {}",

                        language.label()
                );

                return Optional.of(

                        deterministicGeneralResponse(reply)
                );
            }
        }

        Optional<String> servingAnswer =
                servingService.answer(request);

        if (servingAnswer.isPresent()) {

            String reply =
                    servingAnswer.get();

            if (!reply.isBlank()) {

                log.debug(

                        "Using deterministic serving response. "

                        + "Language: {}",

                        language.label()
                );

                return Optional.of(

                        deterministicGeneralResponse(reply)
                );
            }
        }

        return Optional.empty();
    }

    // =====================================================
    // RETRY RECOGNIZED LOCAL KNOWLEDGE QUESTIONS
    // =====================================================

    private Optional<String> retryLocalizedKnowledgeQuestion(
            ChatbotRequest request
    ) {

        if (

                request == null

                ||

                request.message() == null

                ||

                request.message().isBlank()

        ) {

            return Optional.empty();
        }

        String normalizedQuestion =
                normalizeForComparison(
                        request.message()
                );

        String canonicalQuestion = null;

        for (
                String alias
                : TAMIL_SUGAR_FREEZING_QUESTIONS
        ) {

            if (

                    normalizedQuestion.equals(

                            normalizeForComparison(alias)
                    )

            ) {

                canonicalQuestion =
                        CANONICAL_SUGAR_FREEZING_QUESTION;

                break;
            }
        }

        if (canonicalQuestion == null) {

            return Optional.empty();
        }

        ChatbotRequest knowledgeRequest =
                new ChatbotRequest(

                        canonicalQuestion,

                        request.history(),

                        request.cartItems(),

                        request.language()
                );

        log.debug(

                "Retrying recognized localized knowledge question. "

                + "Language: {}",

                resolveLanguage(request).label()
        );

        return knowledgeService.answer(
                knowledgeRequest
        );
    }

    // =====================================================
    // BUILD DETERMINISTIC GENERAL RESPONSE
    //
    // No orderSelection.
    // No actions.
    // No cart mutation.
    // =====================================================

    private ChatbotResponse deterministicGeneralResponse(
            String reply
    ) {

        return ChatbotResponse.ruleBased(

                reply.strip(),

                ChatbotIntent.GENERAL_QUESTION,

                null,

                List.of(),

                List.of()
        );
    }

    // =====================================================
    // GENERAL AI INTENT CHECK
    // =====================================================

    private boolean isGeneralAiIntent(
            ChatbotIntent intent
    ) {

        return

                intent == ChatbotIntent.UNKNOWN

                ||

                intent == ChatbotIntent.GENERAL_QUESTION

                ||

                intent == ChatbotIntent.AI_ASSISTANCE;
    }

    // =====================================================
    // EXISTING OPTIONAL CHAT METHOD
    // =====================================================

    public ChatbotResponse chat(
            ChatbotRequest request
    ) {

        return processMessage(request);
    }

    // =====================================================
    // CREATIVE REQUEST DETECTION
    // =====================================================

    private boolean isCreativeRequest(
            ChatbotRequest request
    ) {

        if (

                request == null

                ||

                request.message() == null

                ||

                request.message().isBlank()

        ) {

            return false;
        }

        String message =
                normalizeForComparison(
                        request.message()
                );

        if (message.isBlank()) {

            return false;
        }

        if (

                DIRECT_CREATIVE_PATTERN

                        .matcher(message)

                        .find()

        ) {

            return true;
        }

        boolean englishAction =
                CREATIVE_ACTION_PATTERN

                        .matcher(message)

                        .find();

        boolean englishFormat =
                CREATIVE_FORMAT_PATTERN

                        .matcher(message)

                        .find();

        boolean sinhalaAction =
                containsAnyLocalTerm(

                        message,

                        SINHALA_CREATIVE_ACTION_TERMS
                );

        boolean sinhalaFormat =
                containsAnyLocalTerm(

                        message,

                        SINHALA_CREATIVE_FORMAT_TERMS
                );

        boolean tamilAction =
                containsAnyLocalTerm(

                        message,

                        TAMIL_CREATIVE_ACTION_TERMS
                );

        boolean tamilFormat =
                containsAnyLocalTerm(

                        message,

                        TAMIL_CREATIVE_FORMAT_TERMS
                );

        boolean hasCreativeAction =

                englishAction

                ||

                sinhalaAction

                ||

                tamilAction;

        boolean hasCreativeFormat =

                englishFormat

                ||

                sinhalaFormat

                ||

                tamilFormat;

        return hasCreativeAction
                && hasCreativeFormat;
    }

    // =====================================================
    // EXECUTE OLLAMA AI REQUEST
    // =====================================================

    private ChatbotResponse processAiRequest(

            ChatbotRequest request,

            ChatbotIntent intent,

            ResponseLanguage language

    ) {

        boolean aiResponseReceived = false;

        try {

            String systemPrompt =
                    promptService.buildSystemPrompt(request);

            systemPrompt =
                    buildGeneralAiSystemPrompt(

                            systemPrompt,

                            language,

                            isCreativeRequest(request)
                    );

            String userPrompt =
                    promptService.buildUserPrompt(request);

            String aiReply =
                    ollamaApiClient.chat(

                            systemPrompt,

                            userPrompt
                    );

            if (

                    aiReply == null

                    ||

                    aiReply.isBlank()

            ) {

                return rejectedAiResponse(

                        request,

                        intent,

                        language,

                        FallbackReason.INVALID_AI_RESPONSE
                );
            }

            aiResponseReceived = true;

            if (aiReply.length() > MAX_AI_REPLY_LENGTH) {

                return rejectedAiResponse(

                        request,

                        intent,

                        language,

                        FallbackReason.INVALID_AI_RESPONSE
                );
            }

            String cleanedReply =
                    sanitizeAiReply(aiReply);

            if (

                    cleanedReply.isBlank()

                    ||

                    cleanedReply.length() > MAX_AI_REPLY_LENGTH

            ) {

                return rejectedAiResponse(

                        request,

                        intent,

                        language,

                        FallbackReason.INVALID_AI_RESPONSE
                );
            }

            Optional<FallbackReason> validationFailure =
                    validateAiReply(

                            cleanedReply,

                            request,

                            language,

                            systemPrompt,

                            userPrompt
                    );

            if (validationFailure.isPresent()) {

                return rejectedAiResponse(

                        request,

                        intent,

                        language,

                        validationFailure.get()
                );
            }

            ChatbotIntent responseIntent =

                    intent == ChatbotIntent.UNKNOWN

                    ||

                    intent == ChatbotIntent.GENERAL_QUESTION

                            ? ChatbotIntent.AI_ASSISTANCE

                            : intent;

            // ===========================================
            // AI remains informational.
            //
            // Never create AI-generated cart mutations,
            // order selections or payment confirmations.
            // ===========================================

            return ChatbotResponse.ai(

                    cleanedReply,

                    responseIntent,

                    ollamaApiClient.getModel()
            );

        } catch (OllamaApiException exception) {

            log.warn(

                    "Ollama request failed. "

                    + "Using configured fallback. Type: {}",

                    exception.getClass().getSimpleName()
            );

            return fallbackResponse(

                    request,

                    intent,

                    FallbackReason.AI_UNAVAILABLE
            );

        } catch (RuntimeException exception) {

            log.error(

                    "Unexpected AI processing failure. Type: {}",

                    exception.getClass().getSimpleName()
            );

            return fallbackResponse(

                    request,

                    intent,

                    FallbackReason.AI_PROCESSING_ERROR
            );

        } finally {

            aiAvailabilityService.completeRequest(
                    aiResponseReceived
            );
        }
    }

    // =====================================================
    // REJECT UNSUITABLE AI RESPONSE
    // =====================================================

    private ChatbotResponse rejectedAiResponse(

            ChatbotRequest request,

            ChatbotIntent intent,

            ResponseLanguage language,

            FallbackReason reason

    ) {

        log.warn(

                "AI response rejected. Reason: {}, Language: {}",

                reason,

                language.label()
        );

        return fallbackResponse(

                request,

                intent,

                reason
        );
    }

    // =====================================================
    // UPDATED GENERAL AI SYSTEM PROMPT
    //
    // Existing instructions remain preserved.
    //
    // Additional conversational cart protections are
    // appended without changing ChatbotPromptService.
    // =====================================================

    private String buildGeneralAiSystemPrompt(

            String originalSystemPrompt,

            ResponseLanguage language,

            boolean creativeRequest

    ) {

        String trustedPrompt =

                originalSystemPrompt == null

                        ? ""

                        : originalSystemPrompt.strip();

        StringBuilder prompt =
                new StringBuilder();

        if (!trustedPrompt.isBlank()) {

            prompt.append(trustedPrompt);

        } else {

            prompt.append(

                    "You are the informational assistant "

                    + "for Seventeen Ice Cream."
            );
        }

        prompt

                .append("\n\n")

                .append(
                        GENERAL_AI_INSTRUCTIONS.strip()
                );

        // ===============================================
        // NEW: GENERAL AI CART PROTECTION
        // ===============================================

        prompt

                .append("\n\n")

                .append(
                        CART_AI_INSTRUCTIONS.strip()
                );

        if (creativeRequest) {

            prompt

                    .append("\n\n")

                    .append(
                            CREATIVE_AI_INSTRUCTIONS.strip()
                    );
        }

        String languageInstruction =
                switch (language) {

                    case ENGLISH ->

                            "Return the answer in natural, clear English.";

                    case SINHALA ->

                            "Return the answer in natural Sinhala script.";

                    case TAMIL ->

                            "Return the answer in natural Tamil script.";
                };

        prompt

                .append("\n\n")

                .append(languageInstruction);

        return prompt.toString().strip();
    }

    // =====================================================
    // SANITIZE AI REPLY
    // =====================================================

    private String sanitizeAiReply(
            String aiReply
    ) {

        if (aiReply == null) {

            return "";
        }

        String normalized =
                aiReply

                        .replace("\r\n", "\n")

                        .replace('\r', '\n')

                        .strip();

        if (normalized.isBlank()) {

            return "";
        }

        List<String> lines =
                new ArrayList<>(

                        Arrays.asList(

                                normalized.split("\n", -1)
                        )
                );

        boolean removedCheckoutInstruction = false;

        while (!lines.isEmpty()) {

            int lastIndex =
                    lines.size() - 1;

            String lastLine =
                    lines.get(lastIndex).strip();

            if (lastLine.isBlank()) {

                lines.remove(lastIndex);

                continue;
            }

            String comparisonLine =
                    lastLine

                            .replaceAll(

                                    "^(?:[-•*]\\s*|\\d+[.)]\\s*)",

                                    ""
                            )

                            .replaceAll("[*_`]", "")

                            .strip();

            boolean unwantedCheckoutInstruction =
                    TRAILING_CHECKOUT_PATTERN

                            .matcher(comparisonLine)

                            .matches();

            if (unwantedCheckoutInstruction) {

                lines.remove(lastIndex);

                removedCheckoutInstruction = true;

                continue;
            }

            break;
        }

        if (removedCheckoutInstruction) {

            log.debug(

                    "Removed standalone trailing checkout instruction."
            );
        }

        return String.join(

                "\n",

                lines

        ).strip();
    }

    // =====================================================
    // DEFENSIVE AI RESPONSE VALIDATION
    // =====================================================

    private Optional<FallbackReason> validateAiReply(

            String reply,

            ChatbotRequest request,

            ResponseLanguage language,

            String systemPrompt,

            String userPrompt

    ) {

        if (

                reply == null

                ||

                reply.isBlank()

                ||

                reply.length() > MAX_AI_REPLY_LENGTH

        ) {

            return Optional.of(

                    FallbackReason.INVALID_AI_RESPONSE
            );
        }

        if (

                INTERNAL_OUTPUT_PATTERN

                        .matcher(reply)

                        .find()

        ) {

            return Optional.of(

                    FallbackReason.PROMPT_ECHO
            );
        }

        if (

                isQuestionEcho(

                        reply,

                        request.message()
                )

        ) {

            return Optional.of(

                    FallbackReason.QUESTION_ECHO
            );
        }

        if (

                isPromptEcho(

                        reply,

                        systemPrompt,

                        userPrompt
                )

        ) {

            return Optional.of(

                    FallbackReason.PROMPT_ECHO
            );
        }

        if (

                isCreativeRequest(request)

                &&

                isCreativeInstructionEcho(reply)

        ) {

            return Optional.of(

                    FallbackReason.CREATIVE_INSTRUCTION_ECHO
            );
        }

        if (hasExcessiveRepetition(reply)) {

            return Optional.of(

                    FallbackReason.REPETITIVE_RESPONSE
            );
        }

        if (

                !matchesRequestedLanguage(

                        reply,

                        language
                )

        ) {

            return Optional.of(

                    FallbackReason.LANGUAGE_MISMATCH
            );
        }

        if (!isAcceptableAiReply(reply)) {

            return Optional.of(

                    FallbackReason.INVALID_AI_RESPONSE
            );
        }

        if (

                isGeneralCelebrationRequest(request)

                &&

                countMeaningfulWords(reply)

                        < MIN_CELEBRATION_ANSWER_WORDS

        ) {

            return Optional.of(

                    FallbackReason.INVALID_AI_RESPONSE
            );
        }

        return Optional.empty();
    }

    // =====================================================
    // CREATIVE INSTRUCTION ECHO DETECTION
    // =====================================================

    private boolean isCreativeInstructionEcho(
            String reply
    ) {

        if (
                reply == null
                || reply.isBlank()
        ) {

            return false;
        }

        String normalizedReply =
                removeResponseLabel(

                        normalizeForComparison(reply)
                );

        if (

                isCreativeInstructionSentence(

                        normalizedReply
                )

        ) {

            return true;
        }

        for (String line : reply.split("\\R")) {

            String normalizedLine =
                    removeResponseLabel(

                            normalizeForComparison(

                                    line.replaceFirst(

                                            "^\\s*(?:[-•*]\\s*|\\d+[.)]\\s*)",

                                            ""
                                    )
                            )
                    );

            if (normalizedLine.isBlank()) {

                continue;
            }

            if (

                    isCreativeInstructionSentence(

                            normalizedLine
                    )

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // CHECK INDIVIDUAL CREATIVE INSTRUCTION
    // =====================================================

    private boolean isCreativeInstructionSentence(
            String normalizedText
    ) {

        if (

                normalizedText == null

                ||

                normalizedText.isBlank()

        ) {

            return false;
        }

        if (

                ENGLISH_CREATIVE_ECHO_PATTERN

                        .matcher(normalizedText)

                        .matches()

        ) {

            return true;
        }

        if (

                containsAnyLocalTerm(

                        normalizedText,

                        SINHALA_CREATIVE_FORMAT_TERMS
                )

                &&

                endsWithAnyNormalizedTerm(

                        normalizedText,

                        SINHALA_CREATIVE_ECHO_ENDINGS
                )

        ) {

            return true;
        }

        return

                containsAnyLocalTerm(

                        normalizedText,

                        TAMIL_CREATIVE_FORMAT_TERMS
                )

                &&

                endsWithAnyNormalizedTerm(

                        normalizedText,

                        TAMIL_CREATIVE_ECHO_ENDINGS
                );
    }

    // =====================================================
    // NORMALIZED INSTRUCTION ENDING CHECK
    // =====================================================

    private boolean endsWithAnyNormalizedTerm(

            String normalizedText,

            List<String> terms

    ) {

        if (

                normalizedText == null

                ||

                normalizedText.isBlank()

        ) {

            return false;
        }

        for (String term : terms) {

            String normalizedTerm =
                    normalizeForComparison(term);

            if (normalizedTerm.isBlank()) {

                continue;
            }

            if (

                    normalizedText.equals(normalizedTerm)

                    ||

                    normalizedText.endsWith(

                            " " + normalizedTerm
                    )

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // QUESTION ECHO DETECTION
    // =====================================================

    private boolean isQuestionEcho(

            String reply,

            String question

    ) {

        String normalizedReply =
                normalizeForComparison(reply);

        String normalizedQuestion =
                normalizeForComparison(question);

        if (

                normalizedReply.isBlank()

                ||

                normalizedQuestion.isBlank()

        ) {

            return false;
        }

        if (

                normalizedReply.equals(

                        normalizedQuestion
                )

        ) {

            return true;
        }

        String withoutLabel =
                removeResponseLabel(normalizedReply);

        if (withoutLabel.equals(normalizedQuestion)) {

            return true;
        }

        if (

                normalizedQuestion.split("\\s+").length >= 3

        ) {

            for (String line : reply.split("\\R")) {

                String normalizedLine =
                        removeResponseLabel(

                                normalizeForComparison(line)
                        );

                if (

                        normalizedLine.equals(

                                normalizedQuestion
                        )

                ) {

                    return true;
                }
            }
        }

        if (

                normalizedQuestion.length() >= 20

                &&

                normalizedReply.contains(normalizedQuestion)

        ) {

            int additionalCharacters =

                    normalizedReply.length()

                    -

                    normalizedQuestion.length();

            if (

                    additionalCharacters <= 20

                    ||

                    additionalCharacters

                            <= normalizedQuestion.length() / 5

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // REMOVE GENERATED RESPONSE LABEL
    // =====================================================

    private String removeResponseLabel(
            String normalizedText
    ) {

        return normalizedText

                .replaceFirst(

                        "^(?:question|answer|user|customer|"

                        + "assistant|reply|response|translation)\\s+",

                        ""
                )

                .trim();
    }

    // =====================================================
    // PROMPT ECHO DETECTION
    // =====================================================

    private boolean isPromptEcho(

            String reply,

            String systemPrompt,

            String userPrompt

    ) {

        String normalizedReply =
                normalizeForComparison(reply);

        if (normalizedReply.isBlank()) {

            return false;
        }

        String normalizedSystemPrompt =
                normalizeForComparison(systemPrompt);

        if (

                !normalizedSystemPrompt.isBlank()

                &&

                normalizedReply.equals(normalizedSystemPrompt)

        ) {

            return true;
        }

        String normalizedUserPrompt =
                normalizeForComparison(userPrompt);

        if (

                !normalizedUserPrompt.isBlank()

                &&

                normalizedReply.equals(normalizedUserPrompt)

        ) {

            return true;
        }

        for (String phrase : PROMPT_ECHO_PHRASES) {

            String normalizedPhrase =
                    normalizeForComparison(phrase);

            if (

                    !normalizedPhrase.isBlank()

                    &&

                    containsNormalizedPhrase(

                            normalizedReply,

                            normalizedPhrase
                    )

            ) {

                return true;
            }
        }

        if (

                systemPrompt != null

                &&

                normalizedReply.length() >= 20

        ) {

            String candidate =
                    removeResponseLabel(normalizedReply);

            for (String line : systemPrompt.split("\\R")) {

                String normalizedLine =
                        normalizeForComparison(line);

                if (

                        normalizedLine.length() >= 20

                        &&

                        candidate.equals(normalizedLine)

                ) {

                    return true;
                }
            }
        }

        return false;
    }

    // =====================================================
    // EXCESSIVE REPETITION DETECTION
    // =====================================================

    private boolean hasExcessiveRepetition(
            String reply
    ) {

        String normalized =
                normalizeForComparison(reply);

        if (normalized.isBlank()) {

            return true;
        }

        List<String> words =
                Arrays.stream(

                        normalized.split("\\s+")
                )

                .filter(

                        word ->

                                !word.isBlank()

                                &&

                                word.codePoints()

                                        .anyMatch(Character::isLetter)
                )

                .toList();

        if (words.isEmpty()) {

            return true;
        }

        String previousWord = "";

        int consecutiveCount = 0;

        Map<String, Integer> frequency =
                new HashMap<>();

        for (String word : words) {

            frequency.merge(

                    word,

                    1,

                    Integer::sum
            );

            if (previousWord.equals(word)) {

                consecutiveCount++;

            } else {

                consecutiveCount = 1;

                previousWord = word;
            }

            if (

                    consecutiveCount

                            >= MAX_CONSECUTIVE_WORD_REPETITIONS

            ) {

                return true;
            }
        }

        if (words.size() >= 6) {

            for (

                    Map.Entry<String, Integer> entry

                    :

                    frequency.entrySet()

            ) {

                int occurrences =
                        entry.getValue();

                double ratio =

                        (double) occurrences

                        /

                        words.size();

                if (

                        occurrences

                                >= MIN_DOMINANT_WORD_OCCURRENCES

                        &&

                        ratio > MAX_DOMINANT_WORD_RATIO

                ) {

                    return true;
                }
            }
        }

        Set<String> seenLines =
                new HashSet<>();

        for (String line : reply.split("\\R")) {

            String normalizedLine =
                    normalizeForComparison(

                            line.replaceFirst(

                                    "^\\s*(?:[-•*]\\s*|\\d+[.)]\\s*)",

                                    ""
                            )
                    );

            if (normalizedLine.length() < 4) {

                continue;
            }

            if (!seenLines.add(normalizedLine)) {

                return true;
            }
        }

        return hasRepeatedWordSequence(words);
    }

    // =====================================================
    // REPEATED WORD SEQUENCE CHECK
    // =====================================================

    private boolean hasRepeatedWordSequence(
            List<String> words
    ) {

        int totalWords =
                words.size();

        for (

                int blockSize = 2;

                blockSize <= 6;

                blockSize++

        ) {

            int requiredWords =
                    blockSize * 3;

            if (totalWords < requiredWords) {

                continue;
            }

            for (

                    int start = 0;

                    start <= totalWords - requiredWords;

                    start++

            ) {

                boolean repeated = true;

                for (

                        int offset = 0;

                        offset < blockSize;

                        offset++

                ) {

                    String first =
                            words.get(

                                    start + offset
                            );

                    String second =
                            words.get(

                                    start + blockSize + offset
                            );

                    String third =
                            words.get(

                                    start + blockSize * 2 + offset
                            );

                    if (

                            !first.equals(second)

                            ||

                            !first.equals(third)

                    ) {

                        repeated = false;

                        break;
                    }
                }

                if (repeated) {

                    return true;
                }
            }
        }

        return false;
    }

    // =====================================================
    // NORMALIZE TEXT FOR QUALITY COMPARISON
    // =====================================================

    private String normalizeForComparison(
            String text
    ) {

        if (text == null) {

            return "";
        }

        return Normalizer

                .normalize(

                        text,

                        Normalizer.Form.NFKC
                )

                .toLowerCase(Locale.ROOT)

                .replaceAll("\\p{Cf}", "")

                .replaceAll(

                        "[^\\p{L}\\p{M}\\p{N}\\s]",

                        " "
                )

                .replaceAll("\\s+", " ")

                .strip();
    }

    // =====================================================
    // COMPLETE NORMALIZED PHRASE CHECK
    // =====================================================

    private boolean containsNormalizedPhrase(

            String normalizedText,

            String normalizedPhrase

    ) {

        if (

                normalizedText == null

                ||

                normalizedText.isBlank()

                ||

                normalizedPhrase == null

                ||

                normalizedPhrase.isBlank()

        ) {

            return false;
        }

        return (" " + normalizedText + " ")

                .contains(

                        " " + normalizedPhrase + " "
                );
    }

    // =====================================================
    // COUNT MEANINGFUL WORD TOKENS
    // =====================================================

    private long countMeaningfulWords(
            String reply
    ) {

        String normalized =
                normalizeForComparison(reply);

        if (normalized.isBlank()) {

            return 0;
        }

        return Arrays.stream(

                        normalized.split("\\s+")
                )

                .filter(

                        word ->

                                word.codePoints()

                                        .anyMatch(Character::isLetter)
                )

                .count();
    }

    // =====================================================
    // UPDATED AI CONTENT ACCEPTABILITY
    //
    // Existing business protection remains unchanged.
    //
    // New cart mutation claim protection added.
    // =====================================================

    private boolean isAcceptableAiReply(
            String reply
    ) {

        if (

                reply == null

                ||

                reply.isBlank()

        ) {

            return false;
        }

        String plainText =
                reply.replaceAll(

                        "[*_`]",

                        ""
                );

        if (

                UNEXPECTED_CHECKOUT_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        if (

                TRANSACTION_CLAIM_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        if (

                LOCAL_TRANSACTION_CLAIM_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        // ===============================================
        // NEW: REJECT UNVERIFIED CART MUTATION CLAIMS
        // ===============================================

        if (

                CART_MUTATION_CLAIM_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        if (

                UNVERIFIED_PRICE_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        if (

                CREDENTIAL_REQUEST_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        if (

                LOCAL_CREDENTIAL_REQUEST_PATTERN

                        .matcher(plainText)

                        .find()

        ) {

            return false;
        }

        return true;
    }

    // =====================================================
    // RESOLVE REQUESTED RESPONSE LANGUAGE
    // =====================================================

    private ResponseLanguage resolveLanguage(
            ChatbotRequest request
    ) {

        if (

                request == null

                ||

                request.language() == null

                ||

                request.language().isBlank()

        ) {

            return ResponseLanguage.ENGLISH;
        }

        String normalized =
                request.language()

                        .trim()

                        .toLowerCase(Locale.ROOT)

                        .replace('_', '-');

        if (

                normalized.equals("si")

                ||

                normalized.startsWith("si-")

                ||

                normalized.equals("sinhala")

        ) {

            return ResponseLanguage.SINHALA;
        }

        if (

                normalized.equals("ta")

                ||

                normalized.startsWith("ta-")

                ||

                normalized.equals("tamil")

        ) {

            return ResponseLanguage.TAMIL;
        }

        return ResponseLanguage.ENGLISH;
    }

    // =====================================================
    // GENERATED RESPONSE LANGUAGE VALIDATION
    // =====================================================

    private boolean matchesRequestedLanguage(

            String reply,

            ResponseLanguage language

    ) {

        if (

                reply == null

                ||

                reply.isBlank()

        ) {

            return false;
        }

        Character.UnicodeScript requiredScript =
                language.script();

        int totalLetters = 0;

        int matchingLetters = 0;

        int[] codePoints =
                reply.codePoints().toArray();

        for (int codePoint : codePoints) {

            if (!Character.isLetter(codePoint)) {

                continue;
            }

            totalLetters++;

            Character.UnicodeScript actualScript =
                    Character.UnicodeScript.of(codePoint);

            if (actualScript == requiredScript) {

                matchingLetters++;

                continue;
            }

            if (

                    language != ResponseLanguage.ENGLISH

                    &&

                    actualScript != Character.UnicodeScript.LATIN

                    &&

                    actualScript != Character.UnicodeScript.COMMON

                    &&

                    actualScript != Character.UnicodeScript.INHERITED

            ) {

                return false;
            }
        }

        if (

                totalLetters == 0

                ||

                matchingLetters == 0

        ) {

            return false;
        }

        double matchingRatio =

                (double) matchingLetters

                /

                totalLetters;

        if (language == ResponseLanguage.ENGLISH) {

            return matchingRatio

                    >= MIN_ENGLISH_SCRIPT_RATIO;
        }

        return

                matchingLetters

                        >= MIN_LOCAL_LANGUAGE_LETTERS

                &&

                matchingRatio

                        >= MIN_LOCAL_LANGUAGE_RATIO;
    }

    // =====================================================
    // LOCALIZED FALLBACK RESPONSE
    // =====================================================

    private ChatbotResponse fallbackResponse(

            ChatbotRequest request,

            ChatbotIntent intent,

            FallbackReason reason

    ) {

        ResponseLanguage language =
                resolveLanguage(request);

        if (!fallbackEnabled) {

            return ChatbotResponse.error(

                    aiUnavailableMessage(language)
            );
        }

        log.debug(

                "Using chatbot fallback. Reason: {}, "

                + "Intent: {}, Language: {}",

                reason,

                intent,

                language.label()
        );

        if (isCreativeRequest(request)) {

            return ChatbotResponse.fallback(

                    creativeFallbackMessage(

                            language,

                            reason
                    ),

                    ChatbotIntent.AI_ASSISTANCE
            );
        }

        if (isGeneralCelebrationRequest(request)) {

            return ChatbotResponse.fallback(

                    celebrationFallbackMessage(language),

                    intent
            );
        }

        String message =
                buildFallbackMessage(

                        language,

                        reason
                );

        return ChatbotResponse.fallback(

                message,

                intent
        );
    }

    // =====================================================
    // TASK-APPROPRIATE CREATIVE FALLBACK MESSAGES
    // =====================================================

    private String creativeFallbackMessage(

            ResponseLanguage language,

            FallbackReason reason

    ) {

        boolean unavailable =

                reason == FallbackReason.RULE_BASED_MODE

                ||

                reason == FallbackReason.AI_DISABLED

                ||

                reason == FallbackReason.AI_BUSY

                ||

                reason == FallbackReason.AI_UNAVAILABLE

                ||

                reason == FallbackReason.AI_PROCESSING_ERROR;

        if (unavailable) {

            return switch (language) {

                case ENGLISH ->

                        """
                        Creative writing assistance is currently unavailable.

                        Please try your request again later.
                        """.strip();

                case SINHALA ->

                        """
                        නිර්මාණාත්මක ලිවීම සඳහා සහාය මේ මොහොතේ ලබා ගත නොහැක.

                        කරුණාකර පසුව නැවත උත්සාහ කරන්න.
                        """.strip();

                case TAMIL ->

                        """
                        படைப்பூக்கமான எழுத்து உதவி தற்போது கிடைக்கவில்லை.

                        தயவுசெய்து பின்னர் மீண்டும் முயற்சிக்கவும்.
                        """.strip();
            };
        }

        return switch (language) {

            case ENGLISH ->

                    """
                    I could not generate suitable creative content for your request.

                    Please try rephrasing your request or asking for a shorter response.
                    """.strip();

            case SINHALA ->

                    """
                    ඔබගේ ඉල්ලීමට සුදුසු නිර්මාණාත්මක පිළිතුරක් ලබා දීමට නොහැකි විය.

                    කරුණාකර ඔබගේ ඉල්ලීම වෙනත් ආකාරයකින් සඳහන් කරන්න. නැතහොත් කෙටි පිළිතුරක් ඉල්ලන්න.
                    """.strip();

            case TAMIL ->

                    """
                    உங்கள் கோரிக்கைக்குப் பொருத்தமான படைப்பூக்கமான பதிலை வழங்க முடியவில்லை.

                    தயவுசெய்து உங்கள் கோரிக்கையை வேறு விதமாகக் கேட்கவும் அல்லது ஒரு குறுகிய பதிலைக் கோரவும்.
                    """.strip();
        };
    }

    // =====================================================
    // GENERAL CELEBRATION REQUEST DETECTION
    // =====================================================

    private boolean isGeneralCelebrationRequest(
            ChatbotRequest request
    ) {

        if (

                request == null

                ||

                request.message() == null

                ||

                request.message().isBlank()

        ) {

            return false;
        }

        if (isCreativeRequest(request)) {

            return false;
        }

        String message =
                normalizeForComparison(

                        request.message()
                );

        boolean englishEvent =
                CELEBRATION_EVENT_PATTERN

                        .matcher(message)

                        .find();

        boolean englishAdvice =
                CELEBRATION_ADVICE_PATTERN

                        .matcher(message)

                        .find();

        boolean sinhalaEvent =
                containsAnyLocalTerm(

                        message,

                        SINHALA_EVENT_TERMS
                );

        boolean sinhalaAdvice =
                containsAnyLocalTerm(

                        message,

                        SINHALA_ADVICE_TERMS
                );

        boolean tamilEvent =
                containsAnyLocalTerm(

                        message,

                        TAMIL_EVENT_TERMS
                );

        boolean tamilAdvice =
                containsAnyLocalTerm(

                        message,

                        TAMIL_ADVICE_TERMS
                );

        boolean hasEvent =

                englishEvent

                ||

                sinhalaEvent

                ||

                tamilEvent;

        boolean hasAdvice =

                englishAdvice

                ||

                sinhalaAdvice

                ||

                tamilAdvice;

        return hasEvent
                && hasAdvice;
    }

    // =====================================================
    // CHECK LOCAL LANGUAGE TERMS
    // =====================================================

    private boolean containsAnyLocalTerm(

            String normalizedMessage,

            List<String> terms

    ) {

        if (

                normalizedMessage == null

                ||

                normalizedMessage.isBlank()

        ) {

            return false;
        }

        for (String term : terms) {

            String normalizedTerm =
                    normalizeForComparison(term);

            if (

                    !normalizedTerm.isBlank()

                    &&

                    normalizedMessage.contains(normalizedTerm)

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // EXISTING LOCALIZED CELEBRATION FALLBACK
    // =====================================================

    private String celebrationFallbackMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->

                    """
                    Here are a few ice cream serving ideas for your celebration:

                    • Serve individual ice cream portions to make sharing easy.
                    • Create a dessert station with ice cream and optional fruit toppings.
                    • Offer a selection of ice cream flavours for your guests.
                    • Keep the ice cream properly frozen until it is ready to be served.

                    How many guests are you expecting? I can help you consider suitable ice cream quantities.
                    """.strip();

            case SINHALA ->

                    """
                    ඔබේ උත්සවයට අයිස්ක්‍රීම් පිළිගැන්වීම සඳහා අදහස් කිහිපයක් මෙන්න:

                    • අමුත්තන්ට පහසුවෙන් පිළිගැන්වීම සඳහා අයිස්ක්‍රීම් වෙන වෙනම කොටස් ලෙස සකස් කරන්න.
                    • අයිස්ක්‍රීම් සහ පලතුරු සමඟ අතුරුපස පිළිගැන්වීමේ මේසයක් සකස් කරන්න.
                    • අමුත්තන්ට තමන් කැමති රසය තෝරා ගැනීමට විවිධ අයිස්ක්‍රීම් රස කිහිපයක් ලබා දෙන්න.
                    • පිළිගැන්වීමට අවශ්‍ය වන තෙක් අයිස්ක්‍රීම් නිසි ලෙස අධිශීතකරණයේ තබන්න.

                    ඔබේ උත්සවයට අමුත්තන් කී දෙනෙකු සහභාගී වීමට බලාපොරොත්තු වෙනවාද?

                    ඒ අනුව ඔබට අවශ්‍ය අයිස්ක්‍රීම් ප්‍රමාණය තෝරා ගැනීමට මට උදව් කළ හැකිය.
                    """.strip();

            case TAMIL ->

                    """
                    உங்கள் விழாவில் ஐஸ்கிரீம் பரிமாறுவதற்கான சில யோசனைகள்:

                    • விருந்தினர்களுக்கு எளிதாகப் பரிமாற தனித்தனி ஐஸ்கிரீம் அளவுகளைத் தயாரிக்கலாம்.
                    • ஐஸ்கிரீம் மற்றும் பழங்களுடன் ஒரு இனிப்பு உணவு மேசையை அமைக்கலாம்.
                    • விருந்தினர்கள் தங்களுக்குப் பிடித்த சுவையைத் தேர்ந்தெடுக்க பல்வேறு ஐஸ்கிரீம் சுவைகளை வழங்கலாம்.
                    • பரிமாறும் நேரம் வரை ஐஸ்கிரீமை உறைநிலையில் வைத்திருக்கவும்.

                    உங்கள் விழாவில் எத்தனை விருந்தினர்கள் கலந்துகொள்வார்கள்?

                    அதற்கேற்ப பொருத்தமான ஐஸ்கிரீம் அளவைத் திட்டமிட நான் உதவ முடியும்.
                    """.strip();
        };
    }

    // =====================================================
    // BUILD LOCALIZED GENERAL FALLBACK MESSAGE
    // =====================================================

    private String buildFallbackMessage(

            ResponseLanguage language,

            FallbackReason reason

    ) {

        return switch (language) {

            case ENGLISH ->

                    englishFallbackMessage(reason);

            case SINHALA ->

                    sinhalaFallbackMessage(reason);

            case TAMIL ->

                    tamilFallbackMessage(reason);
        };
    }

    // =====================================================
    // ENGLISH FALLBACK MESSAGES
    // =====================================================

    private String englishFallbackMessage(
            FallbackReason reason
    ) {

        return switch (reason) {

            case RULE_BASED_MODE ->

                    """
                    I can help you browse ice cream products, check wholesale prices and prepare your order.

                    Please tell me which products you are interested in.
                    """.strip();

            case AI_DISABLED ->

                    """
                    AI assistance is currently disabled.

                    I can still help you explore products, check wholesale prices and prepare your wholesale order.
                    """.strip();

            case AI_BUSY ->

                    """
                    AI assistance is temporarily busy or unavailable.

                    I can still help you check products, prices and wholesale ordering information. Please try your question again shortly.
                    """.strip();

            case AI_UNAVAILABLE ->

                    """
                    Our AI assistant is temporarily unavailable.

                    Standard product information, wholesale prices and ordering assistance are still available.
                    """.strip();

            case INVALID_AI_RESPONSE,

                 QUESTION_ECHO,

                 PROMPT_ECHO,

                 CREATIVE_INSTRUCTION_ECHO,

                 REPETITIVE_RESPONSE ->

                    """
                    I could not generate a suitable answer to your question.

                    Please try rephrasing your question. You can also ask about our ice cream products, wholesale prices or ordering process.
                    """.strip();

            case LANGUAGE_MISMATCH ->

                    """
                    I could not generate a suitable response in the requested language.

                    Please try again. Standard product and wholesale ordering assistance remains available.
                    """.strip();

            case LOCALIZED_CELEBRATION ->

                    celebrationFallbackMessage(

                            ResponseLanguage.ENGLISH
                    );

            case AI_PROCESSING_ERROR ->

                    """
                    I could not complete the AI-assisted response.

                    Please try again or ask about our products and wholesale ordering process.
                    """.strip();
        };
    }

    // =====================================================
    // SINHALA FALLBACK MESSAGES
    // =====================================================

    private String sinhalaFallbackMessage(
            FallbackReason reason
    ) {

        return switch (reason) {

            case RULE_BASED_MODE,

                 AI_DISABLED ->

                    """
                    මට ඔබට අයිස්ක්‍රීම් නිෂ්පාදන, තොග මිල ගණන් සහ ඇණවුම් කිරීමේ ක්‍රියාවලිය පිළිබඳව සහාය විය හැකිය.

                    ඔබට අවශ්‍ය නිෂ්පාදන සඳහන් කරන්න.
                    """.strip();

            case INVALID_AI_RESPONSE,

                 QUESTION_ECHO,

                 PROMPT_ECHO,

                 CREATIVE_INSTRUCTION_ECHO,

                 REPETITIVE_RESPONSE,

                 LANGUAGE_MISMATCH ->

                    """
                    ඔබගේ ප්‍රශ්නයට සුදුසු සිංහල පිළිතුරක් ලබා දීමට නොහැකි විය.

                    කරුණාකර ඔබගේ ප්‍රශ්නය වෙනත් ආකාරයකින් නැවත අසන්න.

                    අයිස්ක්‍රීම් නිෂ්පාදන, තොග මිල ගණන් සහ ඇණවුම් කිරීම පිළිබඳ සාමාන්‍ය සහාය තවදුරටත් ලබා ගත හැකිය.
                    """.strip();

            case LOCALIZED_CELEBRATION ->

                    celebrationFallbackMessage(

                            ResponseLanguage.SINHALA
                    );

            case AI_BUSY,

                 AI_UNAVAILABLE,

                 AI_PROCESSING_ERROR ->

                    """
                    කෘත්‍රිම බුද්ධි සහායක සේවාව මේ මොහොතේ ලබා ගත නොහැක.

                    කරුණාකර පසුව නැවත උත්සාහ කරන්න.

                    අයිස්ක්‍රීම් නිෂ්පාදන සහ තොග ඇණවුම් පිළිබඳ සාමාන්‍ය සහාය තවදුරටත් ලබා ගත හැකිය.
                    """.strip();
        };
    }

    // =====================================================
    // TAMIL FALLBACK MESSAGES
    // =====================================================

    private String tamilFallbackMessage(
            FallbackReason reason
    ) {

        return switch (reason) {

            case RULE_BASED_MODE,

                 AI_DISABLED ->

                    """
                    ஐஸ்கிரீம் தயாரிப்புகள், மொத்த விற்பனை விலைகள் மற்றும் ஆர்டர் செய்யும் நடைமுறை தொடர்பாக நான் உங்களுக்கு உதவ முடியும்.

                    உங்களுக்குத் தேவையான தயாரிப்புகளைக் குறிப்பிடவும்.
                    """.strip();

            case INVALID_AI_RESPONSE,

                 QUESTION_ECHO,

                 PROMPT_ECHO,

                 CREATIVE_INSTRUCTION_ECHO,

                 REPETITIVE_RESPONSE,

                 LANGUAGE_MISMATCH ->

                    """
                    உங்கள் கேள்விக்குப் பொருத்தமான தமிழ்ப் பதிலை வழங்க முடியவில்லை.

                    தயவுசெய்து உங்கள் கேள்வியை வேறு விதமாக மீண்டும் கேட்கவும்.

                    தயாரிப்புகள், மொத்த விற்பனை விலைகள் மற்றும் ஆர்டர்கள் தொடர்பான வழக்கமான உதவி தொடர்ந்து கிடைக்கும்.
                    """.strip();

            case LOCALIZED_CELEBRATION ->

                    celebrationFallbackMessage(

                            ResponseLanguage.TAMIL
                    );

            case AI_BUSY,

                 AI_UNAVAILABLE,

                 AI_PROCESSING_ERROR ->

                    """
                    செயற்கை நுண்ணறிவு உதவிச் சேவை தற்போது கிடைக்கவில்லை.

                    தயவுசெய்து பின்னர் மீண்டும் முயற்சிக்கவும்.

                    ஐஸ்கிரீம் தயாரிப்புகள் மற்றும் மொத்த விற்பனை ஆர்டர்கள் தொடர்பான வழக்கமான உதவி தொடர்ந்து கிடைக்கும்.
                    """.strip();
        };
    }

    // =====================================================
    // AI UNAVAILABLE ERROR
    // =====================================================

    private String aiUnavailableMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case SINHALA ->

                    "කෘත්‍රිම බුද්ධි සහාය මේ මොහොතේ ලබා ගත නොහැක. "

                    + "කරුණාකර පසුව නැවත උත්සාහ කරන්න.";

            case TAMIL ->

                    "செயற்கை நுண்ணறிவு உதவி தற்போது கிடைக்கவில்லை. "

                    + "தயவுசெய்து பின்னர் மீண்டும் முயற்சிக்கவும்.";

            case ENGLISH ->

                    "AI assistance is currently unavailable. "

                    + "Please try again later.";
        };
    }

    // =====================================================
    // FACTORY BACKEND UNAVAILABLE ERROR
    // =====================================================

    private String factoryUnavailableMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case SINHALA ->

                    """
                    වර්තමාන තොග නිෂ්පාදන තොරතුරු මේ මොහොතේ ලබා ගත නොහැක.

                    කරුණාකර පසුව නැවත උත්සාහ කරන්න. ඔබගේ නිෂ්පාදන හෝ ඇණවුම් කිසිවක් වෙනස් කර නොමැත.
                    """.strip();

            case TAMIL ->

                    """
                    தற்போதைய மொத்த விற்பனைத் தயாரிப்புத் தகவல்களைப் பெற முடியவில்லை.

                    தயவுசெய்து பின்னர் மீண்டும் முயற்சிக்கவும். உங்கள் தயாரிப்புகள் அல்லது ஆர்டர்களில் எந்த மாற்றமும் செய்யப்படவில்லை.
                    """.strip();

            case ENGLISH ->

                    """
                    Current wholesale product information is temporarily unavailable.

                    Please try again shortly. No products or orders have been changed.
                    """.strip();
        };
    }

    // =====================================================
    // UNEXPECTED PROCESSING ERROR
    // =====================================================

    private String unexpectedErrorMessage(
            ResponseLanguage language
    ) {

        return switch (language) {

            case SINHALA ->

                    "සමාවන්න. මේ මොහොතේ ඔබගේ ඉල්ලීම සකස් කිරීමට නොහැක. "

                    + "කරුණාකර නැවත උත්සාහ කරන්න.";

            case TAMIL ->

                    "மன்னிக்கவும். தற்போது உங்கள் கோரிக்கையைச் செயலாக்க முடியவில்லை. "

                    + "தயவுசெய்து மீண்டும் முயற்சிக்கவும்.";

            case ENGLISH ->

                    "Sorry, I could not process your request "

                    + "at the moment. Please try again.";
        };
    }

    // =====================================================
    // UPDATED CUSTOMER MESSAGE REQUEST VALIDATION
    //
    // Existing Bean Validation constraints remain
    // authoritative.
    //
    // Additional cart size protection is included.
    // =====================================================

    private Optional<String> validateRequest(
            ChatbotRequest request
    ) {

        if (request == null) {

            return Optional.of(

                    "A chatbot request is required."
            );
        }

        if (

                request.message() == null

                ||

                request.message().isBlank()

        ) {

            return Optional.of(

                    "Please enter a message."
            );
        }

        if (

                request.message().length()

                        > maxMessageLength

        ) {

            return Optional.of(

                    "Your message cannot exceed "

                    + maxMessageLength

                    + " characters."
            );
        }

        if (

                request.history() != null

                &&

                request.history().size()

                        > maxHistoryMessages

        ) {

            return Optional.of(

                    "A maximum of "

                    + maxHistoryMessages

                    + " previous conversation messages is allowed."
            );
        }

        // ===============================================
        // NEW: EXISTING CART SIZE LIMIT
        // ===============================================

        if (

                request.cartItems() != null

                &&

                request.cartItems().size()

                        > MAX_CART_ITEMS

        ) {

            return Optional.of(

                    "A maximum of "

                    + MAX_CART_ITEMS

                    + " product/flavour combinations is allowed."
            );
        }

        // ===============================================
        // EXISTING BEAN VALIDATION
        //
        // Includes nested cart item DTO constraints.
        // ===============================================

        List<String> errors =
                validator

                        .validate(request)

                        .stream()

                        .map(

                                violation ->

                                        violation.getMessage()
                        )

                        .distinct()

                        .sorted()

                        .toList();

        if (!errors.isEmpty()) {

            return Optional.of(

                    errors.get(0)
            );
        }

        return Optional.empty();
    }

    // =====================================================
    // PUBLIC WHOLESALE SELECTION VALIDATION
    //
    // POST /api/public/chatbot/validate-selection
    //
    // IMPORTANT:
    //
    // The frontend sends the complete merged cart here.
    //
    // Example:
    //
    // Vanilla 2L x 5
    // Chocolate 2L x 3
    //
    // Expected:
    //
    // valid = true
    // minimumsMet = false
    // totalQuantity = 8
    // totalAmount = verified backend subtotal
    //
    // Do not reject a selection solely because the
    // minimum wholesale quantity is not satisfied.
    //
    // Existing ChatbotOrderService remains authoritative.
    //
    // No order creation.
    // No Ollama processing.
    // No frontend cart mutation.
    // =====================================================

    public OrderSelectionResponse validateSelection(
            OrderSelectionRequest request
    ) {

        if (request == null) {

            return OrderSelectionResponse.failure(

                    "Product selection is required.",

                    List.of(

                            "No order selection was provided."
                    ),

                    orderService.getMinimumQuantity()
            );
        }

        // ===============================================
        // VALIDATE NESTED PRODUCT SELECTION DTOS
        // ===============================================

        List<String> errors =
                validator

                        .validate(request)

                        .stream()

                        .map(

                                violation ->

                                        violation.getMessage()
                        )

                        .distinct()

                        .sorted()

                        .toList();

        if (!errors.isEmpty()) {

            return OrderSelectionResponse.failure(

                    "Please correct the selected product information.",

                    errors,

                    orderService.getMinimumQuantity()
            );
        }

        // ===============================================
        // EXISTING AUTHORITATIVE VALIDATION
        //
        // The entire combined request is forwarded
        // without removing any previously selected items.
        //
        // The order service validates:
        //
        // - product IDs
        // - flavours
        // - quantities
        // - unit prices
        // - line subtotals
        // - combined subtotal
        // - wholesale minimum requirements
        //
        // The response is returned without changing
        // backend-calculated totals.
        // ===============================================

        return orderService.validateSelection(
                request
        );
    }

    // =====================================================
    // GET EXISTING CHATBOT MODE
    // =====================================================

    public String getChatbotMode() {

        return chatbotMode;
    }

    // =====================================================
    // CHECK CONFIGURED AI AVAILABILITY
    //
    // Describes Ollama circuit readiness.
    //
    // Does not perform a live network probe.
    // =====================================================

    public boolean isAiAvailable() {

        return

                "HYBRID".equals(chatbotMode)

                &&

                ollamaApiClient.isEnabled()

                &&

                aiAvailabilityService.isAvailable();
    }
}