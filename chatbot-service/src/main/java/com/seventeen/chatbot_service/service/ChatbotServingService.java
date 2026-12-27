package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.dto.ChatMessage;
import com.seventeen.chatbot_service.dto.ChatbotRequest;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.text.Normalizer;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

// =====================================================
// CHATBOT SERVING SERVICE
//
// Deterministic ice cream serving calculation service.
//
// Responsibilities:
//
// - Celebration and event planning assistance.
// - Extracting guest counts from customer messages.
// - Understanding selected conversational follow-ups.
// - Calculating individual serving quantities.
// - Calculating optional additional servings.
// - Calculating total ice cream volume.
// - Calculating equivalent packaging quantities.
// - English, Sinhala and Tamil responses.
//
// This service does not:
//
// - Invoke Ollama.
// - Retrieve wholesale prices.
// - Verify physical stock.
// - Validate wholesale minimum quantities.
// - Modify shopping carts.
// - Create or submit customer orders.
//
// All serving calculations are planning estimates.
// Actual product ordering remains the responsibility
// of the existing deterministic order service.
// =====================================================

@Service
public class ChatbotServingService {

    // =====================================================
    // SERVING CALCULATION SETTINGS
    //
    // One 80 mL serving per guest is the default
    // planning assumption.
    //
    // This corresponds to the current ice cream cup
    // size supplied in the wholesale catalogue.
    //
    // Additional servings are optional, not mandatory.
    // =====================================================

    private static final int DEFAULT_SERVING_SIZE_ML = 80;

    private static final int DEFAULT_SERVINGS_PER_GUEST = 1;

    private static final int EXTRA_SERVING_PERCENTAGE = 10;

    private static final int MIN_GUEST_COUNT = 1;

    private static final int MAX_GUEST_COUNT = 10_000;

    private static final int MAX_HISTORY_MESSAGES = 2;

    // =====================================================
    // RECOGNIZED PACKAGING VOLUMES
    //
    // Used only for mathematical volume estimates.
    //
    // Product existence, flavour, price, availability
    // and wholesale minimums are verified separately
    // by the existing order service.
    // =====================================================

    private static final int ICE_CREAM_CUP_ML = 80;

    private static final int SMALL_TUB_ML = 500;

    private static final int ONE_LITRE_TUB_ML = 1000;

    private static final int TWO_LITRE_TUB_ML = 2000;

    private static final int FOUR_LITRE_BAG_ML = 4000;

    // =====================================================
    // SUPPORTED RESPONSE LANGUAGES
    // =====================================================

    private enum ResponseLanguage {

        ENGLISH,

        SINHALA,

        TAMIL
    }

    // =====================================================
    // INTERNAL GUEST COUNT STATUS
    //
    // MISSING:
    //     No guest count was supplied.
    //
    // VALID:
    //     One supported whole-number count was found.
    //
    // INVALID:
    //     An invalid, negative, zero, excessive,
    //     fractional or ambiguous count was supplied.
    // =====================================================

    private enum GuestCountStatus {

        MISSING,

        VALID,

        INVALID
    }

    // =====================================================
    // INTERNAL GUEST COUNT RESULT
    //
    // No existing public DTO needs modification.
    // =====================================================

    private record GuestCountResult(

            GuestCountStatus status,

            int count

    ) {

        private static GuestCountResult missing() {

            return new GuestCountResult(

                    GuestCountStatus.MISSING,

                    0
            );
        }

        private static GuestCountResult valid(int count) {

            return new GuestCountResult(

                    GuestCountStatus.VALID,

                    count
            );
        }

        private static GuestCountResult invalid() {

            return new GuestCountResult(

                    GuestCountStatus.INVALID,

                    0
            );
        }

        private boolean isValid() {

            return status == GuestCountStatus.VALID;
        }

        private boolean isInvalid() {

            return status == GuestCountStatus.INVALID;
        }

        private boolean isPresent() {

            return status != GuestCountStatus.MISSING;
        }
    }

    // =====================================================
    // INTERNAL SERVING ESTIMATE
    //
    // Contains calculated planning values only.
    // =====================================================

    private record ServingEstimate(

            int guestCount,

            int servingSizeMl,

            int baseServings,

            int extraServings,

            int recommendedServings,

            long baseVolumeMl,

            long recommendedVolumeMl,

            long cupQuantity,

            long smallTubQuantity,

            long oneLitreTubQuantity,

            long twoLitreTubQuantity,

            long fourLitreBagQuantity

    ) {
    }

    // =====================================================
    // NUMBER TOKEN
    //
    // Allows detection of:
    //
    // 30
    // 0
    // -10
    // 2.5
    // 1,000
    //
    // Invalid values are explicitly rejected later.
    //
    // Unicode decimal digits are also supported.
    // =====================================================

    private static final String NUMBER_TOKEN =

            "[+-]?\\p{Nd}+"

            + "(?:[.,]\\p{Nd}+)*";

    // =====================================================
    // ENGLISH GUEST REFERENCES
    // =====================================================

    private static final String ENGLISH_GUEST_WORDS =

            "(?:"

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
    // ENGLISH GUEST COUNT PATTERN
    //
    // Examples:
    //
    // 30 guests
    // 50 people
    // 20 children
    // 40 invited guests
    // 1,000 guests
    // =====================================================

    private static final Pattern ENGLISH_GUEST_COUNT_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{M}\\p{N}.,])"

                    + "(" + NUMBER_TOKEN + ")"

                    + "\\s*"

                    + "(?:"

                    + "attending\\s+|"

                    + "expected\\s+|"

                    + "invited\\s+"

                    + ")?"

                    + ENGLISH_GUEST_WORDS

                    + "(?![\\p{L}\\p{M}\\p{N}])"
            );

    // =====================================================
    // SINHALA GUEST COUNT AFTER NUMBER
    //
    // Examples:
    //
    // 30 අමුත්තන්
    // 30 දෙනෙක්
    // 30 දෙනෙකු
    // 30 ළමුන්
    // =====================================================

    private static final Pattern SINHALA_GUEST_COUNT_SUFFIX_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{M}\\p{N}.,])"

                    + "(" + NUMBER_TOKEN + ")"

                    + "\\s*"

                    + "(?:"

                    + "අමුත්තන්|"

                    + "අමුත්තෝ|"

                    + "දෙනෙක්|"

                    + "දෙනෙකු|"

                    + "දෙනා|"

                    + "ළමයි|"

                    + "ළමුන්|"

                    + "පුද්ගලයින්|"

                    + "පුද්ගලයන්"

                    + ")"
            );

    // =====================================================
    // SINHALA GUEST COUNT BEFORE NUMBER
    //
    // Example:
    //
    // අමුත්තන් 30 දෙනෙක්
    // =====================================================

    private static final Pattern SINHALA_GUEST_COUNT_PREFIX_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "අමුත්තන්|"

                    + "අමුත්තෝ|"

                    + "ළමුන්|"

                    + "ළමයි|"

                    + "පුද්ගලයින්|"

                    + "පුද්ගලයන්"

                    + ")"

                    + "\\s*"

                    + "(" + NUMBER_TOKEN + ")"

                    + "(?![\\p{N}.,])"
            );

    // =====================================================
    // TAMIL GUEST COUNT AFTER NUMBER
    //
    // Examples:
    //
    // 30 விருந்தினர்கள்
    // 50 பேர்
    // 20 குழந்தைகள்
    // =====================================================

    private static final Pattern TAMIL_GUEST_COUNT_SUFFIX_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{M}\\p{N}.,])"

                    + "(" + NUMBER_TOKEN + ")"

                    + "\\s*"

                    + "(?:"

                    + "விருந்தினர்கள்|"

                    + "விருந்தினர்களுக்கு|"

                    + "விருந்தினர்களுக்காக|"

                    + "பேர்|"

                    + "நபர்கள்|"

                    + "குழந்தைகள்|"

                    + "பங்கேற்பாளர்கள்"

                    + ")"
            );

    // =====================================================
    // TAMIL GUEST COUNT BEFORE NUMBER
    //
    // Example:
    //
    // விருந்தினர்கள் 30 பேர்
    // =====================================================

    private static final Pattern TAMIL_GUEST_COUNT_PREFIX_PATTERN =
            Pattern.compile(

                    "(?:"

                    + "விருந்தினர்கள்|"

                    + "நபர்கள்|"

                    + "குழந்தைகள்|"

                    + "பங்கேற்பாளர்கள்"

                    + ")"

                    + "\\s*"

                    + "(" + NUMBER_TOKEN + ")"

                    + "(?![\\p{N}.,])"
            );

    // =====================================================
    // NUMBER-ONLY CONVERSATIONAL FOLLOW-UP
    //
    // A bare number is accepted only when the latest
    // assistant history message asks for guest count.
    //
    // This prevents arbitrary numeric messages from
    // becoming serving estimates.
    // =====================================================

    private static final Pattern NUMBER_ONLY_PATTERN =
            Pattern.compile(

                    "^(?:about\\s+|around\\s+|approximately\\s+)?"

                    + "(" + NUMBER_TOKEN + ")"

                    + "[!?\\s]*$"
            );

    // =====================================================
    // AMBIGUOUS GUEST COUNT RANGE
    //
    // Examples:
    //
    // 30-40 guests
    // 30 to 40 guests
    // 30 or 40 guests
    //
    // Ask for one total count rather than silently
    // choosing one of the numbers.
    // =====================================================

    private static final Pattern GUEST_COUNT_RANGE_PATTERN =
            Pattern.compile(

                    "\\p{Nd}+\\s*"

                    + "(?:-|to|or)\\s*"

                    + "\\p{Nd}+\\s*"

                    + "(?:"

                    + ENGLISH_GUEST_WORDS

                    + "|අමුත්තන්"

                    + "|දෙනෙක්"

                    + "|දෙනෙකු"

                    + "|වிருந்தினர்கள்"

                    + "|பேர்"

                    + "|நபர்கள்"

                    + "|குழந்தைகள்"

                    + ")"
            );

    // =====================================================
    // EXPLICIT BUSINESS REQUEST PROTECTION
    //
    // Serving estimates must never replace actual
    // product price, order or payment validation.
    // =====================================================

    private static final Pattern BUSINESS_REQUEST_PATTERN =
            Pattern.compile(

                    "(?<![\\p{L}\\p{M}\\p{N}])"

                    + "(?:"

                    + "prices?|"

                    + "pricing|"

                    + "costs?|"

                    + "quotation|"

                    + "quote|"

                    + "wholesale|"

                    + "orders?|"

                    + "buy|"

                    + "purchase|"

                    + "cart|"

                    + "checkout|"

                    + "stock|"

                    + "inventory|"

                    + "available|"

                    + "availability|"

                    + "payments?|"

                    + "pay|"

                    + "paying|"

                    + "cash|"

                    + "cheque|"

                    + "credit|"

                    + "bank\\s+transfer|"

                    + "registration|"

                    + "register|"

                    + "login|"

                    + "delivery|"

                    + "shipping|"

                    + "catalogue|"

                    + "catalog"

                    + ")"

                    + "(?![\\p{L}\\p{M}\\p{N}])"
            );

    // =====================================================
    // EXPLICIT QUANTIFIED PRODUCT REQUEST
    //
    // Examples:
    //
    // I want 30 vanilla cups for a birthday party.
    // I need 20 chocolate tubs for a wedding.
    // 15 vanilla cups for 15 guests.
    //
    // These requests belong to ChatbotOrderService.
    // =====================================================

    private static final Pattern DIRECT_PRODUCT_REQUEST_PATTERN =
            Pattern.compile(

                    "^(?:please\\s+)?"

                    + "(?:"

                    + "i\\s+want\\s+|"

                    + "i\\s+need\\s+|"

                    + "i\\s+would\\s+like\\s+|"

                    + "i'd\\s+like\\s+|"

                    + "can\\s+i\\s+get\\s+|"

                    + "could\\s+i\\s+get\\s+|"

                    + "give\\s+me\\s+|"

                    + "add\\s+"

                    + ")?"

                    + NUMBER_TOKEN

                    + "\\s+"

                    + "(?:"

                    + "vanilla|"

                    + "chocolate|"

                    + "strawberry|"

                    + "fruit\\s+and\\s+nut|"

                    + "fruit\\s*&\\s*nut|"

                    + "ice\\s*cream|"

                    + "cups?|"

                    + "tubs?|"

                    + "bags?|"

                    + "packets?|"

                    + "popsicles?|"

                    + "yoghurts?|"

                    + "yogurts?"

                    + ")"

                    + "\\b"
            );

    // =====================================================
    // PUBLIC SERVING RESPONSE METHOD
    //
    // Integration:
    //
    // servingService.answer(request)
    //
    // Optional.of(reply):
    //     A deterministic serving response was created.
    //
    // Optional.empty():
    //     Continue with existing general AI assistance.
    // =====================================================

    public Optional<String> answer(ChatbotRequest request) {

        // =============================================
        // VALIDATE CUSTOMER REQUEST
        // =============================================

        if (

                request == null

                ||

                request.message() == null

                ||

                request.message().isBlank()

        ) {

            return Optional.empty();
        }

        String text =
                normalize(request.message());

        if (text.isBlank()) {

            return Optional.empty();
        }

        // =============================================
        // PROTECT EXISTING BUSINESS OPERATIONS
        // =============================================

        if (isBusinessRequest(text)) {

            return Optional.empty();
        }

        if (

                DIRECT_PRODUCT_REQUEST_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return Optional.empty();
        }

        ResponseLanguage language =
                resolveLanguage(request.language());

        // =============================================
        // READ LIMITED CONVERSATION CONTEXT
        // =============================================

        List<ChatMessage> history =
                request.history();

        boolean assistantAskedForGuestCount =
                previousAssistantAskedForGuestCount(history);

        // =============================================
        // EXTRACT GUEST COUNT FROM CURRENT MESSAGE
        //
        // Current user input takes priority over
        // any previous guest count.
        // =============================================

        GuestCountResult guestCount =
                extractGuestCount(text);

        // =============================================
        // SUPPORT NUMBER-ONLY FOLLOW-UP
        //
        // Previous assistant:
        // How many guests are you expecting?
        //
        // Current customer:
        // 30
        // =============================================

        if (

                !guestCount.isPresent()

                &&

                assistantAskedForGuestCount

        ) {

            guestCount =
                    extractNumberOnlyGuestCount(text);
        }

        // =============================================
        // RECOGNIZE GENERAL SERVING ASSISTANCE
        // =============================================

        boolean servingRequest =
                isServingRequest(

                        text,

                        guestCount
                );

        // =============================================
        // CHECK WHETHER THE CURRENT MESSAGE IS
        // A RELEVANT CONVERSATIONAL FOLLOW-UP
        // =============================================

        boolean servingFollowUp =

                isServingFollowUp(text)

                &&

                hasRecentServingContext(history);

        if (

                !servingRequest

                &&

                !servingFollowUp

                &&

                !(

                        assistantAskedForGuestCount

                        &&

                        guestCount.isPresent()
                )

        ) {

            return Optional.empty();
        }

        // =============================================
        // INVALID OR AMBIGUOUS COUNT
        //
        // Never substitute an earlier guest count
        // when the current count is invalid.
        // =============================================

        if (guestCount.isInvalid()) {

            return Optional.of(

                    invalidGuestCountMessage(language)
            );
        }

        // =============================================
        // RECOVER GUEST COUNT FROM RECENT USER HISTORY
        //
        // Only use history for recognizable follow-up
        // questions, not unrelated new event requests.
        // =============================================

        if (

                !guestCount.isPresent()

                &&

                servingFollowUp

                &&

                !isNewEventPlanningRequest(text)

        ) {

            guestCount =
                    extractGuestCountFromHistory(history);
        }

        if (guestCount.isInvalid()) {

            return Optional.of(

                    invalidGuestCountMessage(language)
            );
        }

        // =============================================
        // REQUEST MISSING GUEST COUNT
        //
        // Do not invent serving quantities.
        // =============================================

        if (!guestCount.isValid()) {

            return Optional.of(

                    guestCountRequiredMessage(language)
            );
        }

        // =============================================
        // PERFORM DETERMINISTIC JAVA CALCULATION
        // =============================================

        ServingEstimate estimate =
                calculateServingEstimate(

                        guestCount.count(),

                        DEFAULT_SERVING_SIZE_ML
                );

        // =============================================
        // RETURN LOCALIZED SERVING ESTIMATE
        //
        // No AI request.
        // No authoritative product price.
        // No order selection or cart modification.
        // =============================================

        return Optional.of(

                buildServingResponse(

                        estimate,

                        language
                )
        );
    }

    // =====================================================
    // EXTRACT GUEST COUNT FROM MESSAGE
    //
    // Multiple different numeric references are not
    // automatically added together.
    //
    // Example:
    //
    // 20 adults and 10 children
    //
    // The service asks the customer to confirm the
    // total guest count.
    // =====================================================

    private GuestCountResult extractGuestCount(String text) {

        if (text == null || text.isBlank()) {

            return GuestCountResult.missing();
        }

        if (

                GUEST_COUNT_RANGE_PATTERN

                        .matcher(text)

                        .find()

        ) {

            return GuestCountResult.invalid();
        }

        // =============================================
        // Preserve numeric match positions.
        //
        // A number may be detected by both a localized
        // prefix pattern and a suffix pattern.
        //
        // Match positions prevent counting the same
        // numeric occurrence twice.
        // =============================================

        Map<Integer, String> matches =
                new LinkedHashMap<>();

        collectGuestCountMatches(

                text,

                ENGLISH_GUEST_COUNT_PATTERN,

                matches
        );

        collectGuestCountMatches(

                text,

                SINHALA_GUEST_COUNT_SUFFIX_PATTERN,

                matches
        );

        collectGuestCountMatches(

                text,

                SINHALA_GUEST_COUNT_PREFIX_PATTERN,

                matches
        );

        collectGuestCountMatches(

                text,

                TAMIL_GUEST_COUNT_SUFFIX_PATTERN,

                matches
        );

        collectGuestCountMatches(

                text,

                TAMIL_GUEST_COUNT_PREFIX_PATTERN,

                matches
        );

        if (matches.isEmpty()) {

            return GuestCountResult.missing();
        }

        // =============================================
        // Do not assume whether multiple counts refer
        // to separate groups or duplicated information.
        // =============================================

        if (matches.size() != 1) {

            return GuestCountResult.invalid();
        }

        String rawCount =
                matches.values()

                        .iterator()

                        .next();

        return parseGuestCount(rawCount);
    }

    // =====================================================
    // COLLECT GUEST COUNT MATCHES
    // =====================================================

    private void collectGuestCountMatches(

            String text,

            Pattern pattern,

            Map<Integer, String> matches

    ) {

        Matcher matcher =
                pattern.matcher(text);

        while (matcher.find()) {

            matches.putIfAbsent(

                    matcher.start(1),

                    matcher.group(1)
            );
        }
    }

    // =====================================================
    // EXTRACT NUMBER-ONLY FOLLOW-UP
    // =====================================================

    private GuestCountResult extractNumberOnlyGuestCount(

            String text

    ) {

        Matcher matcher =
                NUMBER_ONLY_PATTERN.matcher(text);

        if (!matcher.matches()) {

            return GuestCountResult.missing();
        }

        return parseGuestCount(

                matcher.group(1)
        );
    }

    // =====================================================
    // PARSE AND VALIDATE GUEST COUNT
    //
    // Only whole numbers from 1 to 10,000 are accepted.
    //
    // Valid examples:
    //
    // 30
    // 100
    // 1,000
    //
    // Invalid examples:
    //
    // 0
    // -30
    // 2.5
    // 10,001
    //
    // No integer overflow or unrestricted calculation.
    // =====================================================

    private GuestCountResult parseGuestCount(String value) {

        if (value == null || value.isBlank()) {

            return GuestCountResult.invalid();
        }

        String candidate =
                value.trim();

        // =============================================
        // REJECT NEGATIVE COUNTS
        // =============================================

        if (candidate.startsWith("-")) {

            return GuestCountResult.invalid();
        }

        // =============================================
        // ALLOW OPTIONAL POSITIVE SIGN
        // =============================================

        if (candidate.startsWith("+")) {

            candidate =
                    candidate.substring(1);
        }

        // =============================================
        // REJECT FRACTIONAL COUNTS
        // =============================================

        if (candidate.contains(".")) {

            return GuestCountResult.invalid();
        }

        // =============================================
        // VALIDATE OPTIONAL THOUSANDS SEPARATORS
        // =============================================

        if (candidate.contains(",")) {

            if (

                    !candidate.matches(

                            "\\p{Nd}{1,3}"

                            + "(?:,\\p{Nd}{3})+"
                    )

            ) {

                return GuestCountResult.invalid();
            }

            candidate =
                    candidate.replace(",", "");
        }

        // =============================================
        // REQUIRE WHOLE DECIMAL DIGITS
        // =============================================

        if (!candidate.matches("\\p{Nd}+")) {

            return GuestCountResult.invalid();
        }

        // =============================================
        // REMOVE UNNECESSARY LEADING ASCII ZEROES
        // =============================================

        candidate =
                candidate.replaceFirst("^0+(?!$)", "");

        // =============================================
        // PROTECT AGAINST EXCESSIVELY LARGE INPUT
        // =============================================

        if (candidate.length() > 5) {

            return GuestCountResult.invalid();
        }

        try {

            int count =
                    Integer.parseInt(candidate);

            if (

                    count < MIN_GUEST_COUNT

                    ||

                    count > MAX_GUEST_COUNT

            ) {

                return GuestCountResult.invalid();
            }

            return GuestCountResult.valid(count);

        } catch (NumberFormatException exception) {

            return GuestCountResult.invalid();
        }
    }

    // =====================================================
    // IDENTIFY SERVING OR CELEBRATION REQUEST
    //
    // Recognizes:
    //
    // - Explicit guest counts.
    // - General event ideas.
    // - Ice cream serving quantities.
    // - Localized celebration questions.
    // =====================================================

    private boolean isServingRequest(

            String text,

            GuestCountResult guestCount

    ) {

        if (guestCount.isPresent()) {

            return true;
        }

        boolean eventReference =
                containsEventReference(text);

        boolean adviceReference =
                containsAdviceReference(text);

        if (eventReference && adviceReference) {

            return true;
        }

        boolean iceCreamReference =
                containsIceCreamReference(text);

        boolean servingQuantityReference =
                containsServingQuantityReference(text);

        return

                iceCreamReference

                &&

                servingQuantityReference;
    }

    // =====================================================
    // IDENTIFY GENERAL EVENT REFERENCE
    // =====================================================

    private boolean containsEventReference(String text) {

        if (containsAny(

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
                "school event",
                "office event",
                "dessert station"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                // Sinhala

                "උපන් දින",
                "උපන්දිනය",
                "සාදය",
                "සාදයක්",
                "උත්සවය",
                "උත්සවයක්",
                "සැමරුම",
                "විවාහ",

                // Tamil

                "பிறந்தநாள்",
                "பிறந்த நாள்",
                "விழா",
                "கொண்டாட்டம்",
                "விருந்து",
                "திருமணம்"

        );
    }

    // =====================================================
    // IDENTIFY ADVICE OR PLANNING REFERENCE
    // =====================================================

    private boolean containsAdviceReference(String text) {

        if (containsAny(

                text,

                "idea",
                "ideas",
                "suggest",
                "suggestion",
                "suggestions",
                "recommend",
                "recommendation",
                "recommendations",
                "plan",
                "planning",
                "organize",
                "organise",
                "serve",
                "serving",
                "servings",
                "portion",
                "portions",
                "prepare",
                "how many",
                "how much"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                // Sinhala

                "අදහස්",
                "අදහස",
                "යෝජනා",
                "සැලසුම්",
                "පිළිගැන්වීමට",
                "පිළිගන්වන්න",
                "කොපමණ",
                "කීයක්",
                "ප්‍රමාණය",

                // Tamil

                "யோசனை",
                "யோசனைகள்",
                "பரிந்துரை",
                "திட்டமிட",
                "வழங்க",
                "பரிமாற",
                "எத்தனை",
                "எவ்வளவு",
                "அளவு"

        );
    }

    // =====================================================
    // IDENTIFY ICE CREAM SERVING REFERENCE
    // =====================================================

    private boolean containsIceCreamReference(String text) {

        if (containsAny(

                text,

                "ice cream",
                "ice creams",
                "icecream",
                "icecreams",
                "ice cream cups",
                "ice cream tubs",
                "dessert",
                "desserts"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                "අයිස්ක්‍රීම්",
                "අයිස් ක්‍රීම්",
                "අයිස්ක්රීම්",
                "අතුරුපස",
                "ஐஸ்கிரீம்",
                "ஐஸ் கிரீம்",
                "இனிப்பு"

        );
    }

    // =====================================================
    // IDENTIFY SERVING QUANTITY QUESTION
    //
    // Do not treat "how much is a cup" as a
    // serving quantity question.
    // =====================================================

    private boolean containsServingQuantityReference(

            String text

    ) {

        if (containsAny(

                text,

                "how much ice cream do i need",
                "how much ice cream should i serve",
                "how much ice cream should i prepare",
                "how many cups should i serve",
                "how many ice cream cups",
                "how many servings",
                "how many portions",
                "how much ice cream for",
                "how much ice cream is needed",
                "how much ice cream will i need",
                "enough ice cream for",
                "serving quantity",
                "serving quantities",
                "serving estimate"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                "අයිස්ක්‍රීම් කොපමණ",
                "අයිස්ක්‍රීම් ප්‍රමාණය",
                "අයිස්ක්‍රීම් කීයක්",
                "කෝප්ප කීයක්",
                "අයිස්ක්‍රීම් ප්‍රමාණයක්",
                "எவ்வளவு ஐஸ்கிரீம்",
                "ஐஸ்கிரீம் அளவு",
                "ஐஸ்கிரீம் எவ்வளவு",
                "எத்தனை கோப்பைகள்",
                "ஐஸ்கிரீம் எத்தனை"

        );
    }

    // =====================================================
    // IDENTIFY RECOGNIZABLE SERVING FOLLOW-UP
    //
    // These phrases are used with recent conversation
    // context rather than on their own.
    // =====================================================

    private boolean isServingFollowUp(String text) {

        if (containsAny(

                text,

                "what do you suggest",
                "what would you suggest",
                "what do you recommend",
                "what would you recommend",
                "what should i serve",
                "what can i serve",
                "how many servings",
                "how many portions",
                "how many cups",
                "how many tubs",
                "how much ice cream",
                "how much do i need",
                "how many do i need",
                "will that be enough",
                "is that enough",
                "serving estimate",
                "serving quantities"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                "ඔබ යෝජනා කරන්නේ",
                "කොපමණ අවශ්‍ය",
                "කීයක් අවශ්‍ය",
                "එය ප්‍රමාණවත්",
                "என்ன பரிந்துரை",
                "எவ்வளவு தேவை",
                "எத்தனை வேண்டும்",
                "அது போதுமா"

        );
    }

    // =====================================================
    // IDENTIFY A NEW EVENT PLANNING REQUEST
    //
    // A new event should not automatically reuse a
    // guest count from a previous event.
    // =====================================================

    private boolean isNewEventPlanningRequest(String text) {

        return

                containsEventReference(text)

                &&

                containsAny(

                        text,

                        "new party",
                        "another party",
                        "new event",
                        "another event",
                        "another birthday",
                        "different event",
                        "next birthday",
                        "next party",
                        "give me ideas",
                        "give me some ideas",
                        "plan a",
                        "plan another"

                );
    }

    // =====================================================
    // CHECK MOST RECENT ASSISTANT MESSAGE
    //
    // Only accept a bare numeric follow-up if the
    // immediately preceding history entry is an
    // assistant question requesting a guest count.
    //
    // No system-role history messages are trusted.
    // =====================================================

    private boolean previousAssistantAskedForGuestCount(

            List<ChatMessage> history

    ) {

        if (history == null || history.isEmpty()) {

            return false;
        }

        ChatMessage previous =
                history.get(history.size() - 1);

        if (

                previous == null

                ||

                !previous.isAssistantMessage()

                ||

                previous.content() == null

                ||

                previous.content().isBlank()

        ) {

            return false;
        }

        String text =
                normalize(previous.content());

        if (containsAny(

                text,

                "how many guests",
                "how many people",
                "how many children",
                "how many adults",
                "how many attendees",
                "tell me the number of guests",
                "please tell me the number of guests",
                "please provide the number of guests",
                "please confirm the total guest count",
                "what is your guest count",
                "how many guests are you expecting"

        )) {

            return true;
        }

        return containsAnySubstring(

                text,

                // Sinhala

                "අමුත්තන් කී දෙනෙකු",
                "අමුත්තන් කී දෙනෙක්",
                "අමුත්තන් ගණන",
                "අමුත්තන්ගේ ගණන",
                "සහභාගී වන අමුත්තන්",

                // Tamil

                "எத்தனை விருந்தினர்கள்",
                "எத்தனை பேர்",
                "விருந்தினர்களின் எண்ணிக்கை",
                "மொத்த விருந்தினர் எண்ணிக்கை"

        );
    }

    // =====================================================
    // CHECK RECENT SERVING CONVERSATION CONTEXT
    //
    // This does not use conversation history as
    // authoritative business information.
    //
    // It is used only for general planning assistance.
    // =====================================================

    private boolean hasRecentServingContext(

            List<ChatMessage> history

    ) {

        if (history == null || history.isEmpty()) {

            return false;
        }

        if (previousAssistantAskedForGuestCount(history)) {

            return true;
        }

        int start =
                Math.max(

                        0,

                        history.size() - MAX_HISTORY_MESSAGES
                );

        for (

                int index = history.size() - 1;

                index >= start;

                index--

        ) {

            ChatMessage message =
                    history.get(index);

            if (!isValidHistoryMessage(message)) {

                continue;
            }

            String content =
                    normalize(message.content());

            // Ignore business-related history when
            // establishing general serving context.

            if (

                    message.isUserMessage()

                    &&

                    isBusinessRequest(content)

            ) {

                return false;
            }

            GuestCountResult previousCount =
                    extractGuestCount(content);

            if (

                    previousCount.isPresent()

                    ||

                    containsEventReference(content)

                    ||

                    (

                            containsIceCreamReference(content)

                            &&

                            containsAdviceReference(content)
                    )

            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // EXTRACT GUEST COUNT FROM RECENT USER HISTORY
    //
    // IMPORTANT:
    //
    // Only counts supplied by previous USER messages
    // are reused.
    //
    // AI-generated quantities from assistant messages
    // must not become authoritative guest counts.
    // =====================================================

    private GuestCountResult extractGuestCountFromHistory(

            List<ChatMessage> history

    ) {

        if (history == null || history.isEmpty()) {

            return GuestCountResult.missing();
        }

        int start =
                Math.max(

                        0,

                        history.size() - MAX_HISTORY_MESSAGES
                );

        for (

                int index = history.size() - 1;

                index >= start;

                index--

        ) {

            ChatMessage message =
                    history.get(index);

            if (

                    !isValidHistoryMessage(message)

                    ||

                    !message.isUserMessage()

            ) {

                continue;
            }

            String content =
                    normalize(message.content());

            if (isBusinessRequest(content)) {

                return GuestCountResult.missing();
            }

            if (

                    DIRECT_PRODUCT_REQUEST_PATTERN

                            .matcher(content)

                            .find()

            ) {

                return GuestCountResult.missing();
            }

            GuestCountResult result =
                    extractGuestCount(content);

            if (result.isPresent()) {

                return result;
            }

            // Only reuse the most recent relevant
            // user message. Do not search indefinitely.

            return GuestCountResult.missing();
        }

        return GuestCountResult.missing();
    }

    // =====================================================
    // VALIDATE HISTORY ENTRY
    // =====================================================

    private boolean isValidHistoryMessage(

            ChatMessage message

    ) {

        return

                message != null

                &&

                message.content() != null

                &&

                !message.content().isBlank()

                &&

                (

                        message.isUserMessage()

                        ||

                        message.isAssistantMessage()
                );
    }

    // =====================================================
    // CALCULATE SERVING ESTIMATE
    //
    // Example:
    //
    // Guests: 30
    // Serving size: 80 mL
    //
    // Base servings:
    // 30 × 1 = 30
    //
    // Extra servings:
    // ceil(30 × 10 / 100) = 3
    //
    // Recommended servings with optional extra:
    // 30 + 3 = 33
    //
    // Base volume:
    // 30 × 80 = 2,400 mL
    //
    // Volume with extra servings:
    // 33 × 80 = 2,640 mL
    //
    // Each packaging requirement is rounded upwards.
    // =====================================================

    private ServingEstimate calculateServingEstimate(

            int guestCount,

            int servingSizeMl

    ) {

        if (

                guestCount < MIN_GUEST_COUNT

                ||

                guestCount > MAX_GUEST_COUNT

        ) {

            throw new IllegalArgumentException(

                    "Guest count is outside the supported range."
            );
        }

        if (servingSizeMl <= 0) {

            throw new IllegalArgumentException(

                    "Serving size must be greater than zero."
            );
        }

        // =============================================
        // BASE SERVINGS
        // =============================================

        int baseServings =
                Math.multiplyExact(

                        guestCount,

                        DEFAULT_SERVINGS_PER_GUEST
                );

        // =============================================
        // OPTIONAL EXTRA SERVINGS
        //
        // Integer calculation avoids floating-point
        // rounding errors.
        // =============================================

        int extraServings =
                Math.toIntExact(

                        divideRoundUp(

                                (long) baseServings

                                        * EXTRA_SERVING_PERCENTAGE,

                                100
                        )
                );

        // =============================================
        // RECOMMENDED SERVINGS WITH OPTIONAL EXTRA
        // =============================================

        int recommendedServings =
                Math.addExact(

                        baseServings,

                        extraServings
                );

        // =============================================
        // TOTAL ICE CREAM VOLUMES
        // =============================================

        long baseVolumeMl =
                Math.multiplyExact(

                        (long) baseServings,

                        servingSizeMl
                );

        long recommendedVolumeMl =
                Math.multiplyExact(

                        (long) recommendedServings,

                        servingSizeMl
                );

        // =============================================
        // PACKAGING ESTIMATES
        //
        // Each packaging format is an independent
        // alternative based on the total volume.
        // =============================================

        long cupQuantity =
                divideRoundUp(

                        recommendedVolumeMl,

                        ICE_CREAM_CUP_ML
                );

        long smallTubQuantity =
                divideRoundUp(

                        recommendedVolumeMl,

                        SMALL_TUB_ML
                );

        long oneLitreTubQuantity =
                divideRoundUp(

                        recommendedVolumeMl,

                        ONE_LITRE_TUB_ML
                );

        long twoLitreTubQuantity =
                divideRoundUp(

                        recommendedVolumeMl,

                        TWO_LITRE_TUB_ML
                );

        long fourLitreBagQuantity =
                divideRoundUp(

                        recommendedVolumeMl,

                        FOUR_LITRE_BAG_ML
                );

        return new ServingEstimate(

                guestCount,

                servingSizeMl,

                baseServings,

                extraServings,

                recommendedServings,

                baseVolumeMl,

                recommendedVolumeMl,

                cupQuantity,

                smallTubQuantity,

                oneLitreTubQuantity,

                twoLitreTubQuantity,

                fourLitreBagQuantity
        );
    }

    // =====================================================
    // INTEGER CEILING DIVISION
    //
    // Example:
    //
    // 2640 mL / 1000 mL
    //
    // Result: 3 tubs
    //
    // Avoids rounding down or returning fractional
    // packaging quantities.
    // =====================================================

    private long divideRoundUp(

            long numerator,

            long denominator

    ) {

        if (

                numerator < 0

                ||

                denominator <= 0

        ) {

            throw new IllegalArgumentException(

                    "Invalid serving calculation values."
            );
        }

        return

                numerator / denominator

                +

                (

                        numerator % denominator == 0

                                ? 0

                                : 1
                );
    }

    // =====================================================
    // BUILD LOCALIZED SERVING RESPONSE
    // =====================================================

    private String buildServingResponse(

            ServingEstimate estimate,

            ResponseLanguage language

    ) {

        return switch (language) {

            case ENGLISH ->
                    englishServingResponse(estimate);

            case SINHALA ->
                    sinhalaServingResponse(estimate);

            case TAMIL ->
                    tamilServingResponse(estimate);
        };
    }

    // =====================================================
    // ENGLISH SERVING ESTIMATE RESPONSE
    // =====================================================

    private String englishServingResponse(

            ServingEstimate estimate

    ) {

        return """

                Here is an ice cream serving estimate for %d guests.

                Assuming one %d mL serving per guest:

                Base serving requirement:

                • Number of guests: %d
                • Individual servings: %d
                • Total ice cream volume: %s litres

                Optional additional servings:

                • Additional servings (approximately %d%%): %d
                • Total servings including the allowance: %d
                • Total ice cream volume including the allowance: %s litres

                Alternative packaging estimates:

                • %d individual 80 mL cups, or
                • %d × 500 mL tubs, or
                • %d × 1 litre tubs, or
                • %d × 2 litre tubs, or
                • %d × 4 litre bags.

                Each packaging option is a separate alternative calculated using the volume including additional servings. You do not need to purchase all five options.

                Serving suggestions:

                • Offer a selection of flavours according to your guests' preferences.
                • Arrange an ice cream dessert station with optional toppings.
                • Consider fruit toppings or other suitable accompaniments.
                • Keep the ice cream frozen according to its packaging instructions until serving.

                This is a general planning estimate. Product availability, wholesale minimum quantities and current prices must be verified separately.

                No products have been automatically selected or added to your cart.

                """.formatted(

                estimate.guestCount(),

                estimate.servingSizeMl(),

                estimate.guestCount(),

                estimate.baseServings(),

                formatLitres(estimate.baseVolumeMl()),

                EXTRA_SERVING_PERCENTAGE,

                estimate.extraServings(),

                estimate.recommendedServings(),

                formatLitres(estimate.recommendedVolumeMl()),

                estimate.cupQuantity(),

                estimate.smallTubQuantity(),

                estimate.oneLitreTubQuantity(),

                estimate.twoLitreTubQuantity(),

                estimate.fourLitreBagQuantity()

        ).strip();
    }

    // =====================================================
    // SINHALA SERVING ESTIMATE RESPONSE
    // =====================================================

    private String sinhalaServingResponse(

            ServingEstimate estimate

    ) {

        return """

                අමුත්තන් %d දෙනෙකු සඳහා අයිස්ක්‍රීම් පිළිගැන්වීමේ ඇස්තමේන්තුව මෙන්න.

                එක් අමුත්තෙකු සඳහා %d mL අයිස්ක්‍රීම් කොටසක් යන උපකල්පනය අනුව:

                මූලික අවශ්‍යතාව:

                • අමුත්තන් ගණන: %d
                • අවශ්‍ය අයිස්ක්‍රීම් කොටස්: %d
                • මුළු අයිස්ක්‍රීම් ප්‍රමාණය: ලීටර් %s

                විකල්ප අමතර කොටස්:

                • අමතර කොටස් (ආසන්න වශයෙන් %d%%): %d
                • අමතර කොටස් ඇතුළුව මුළු කොටස්: %d
                • අමතර කොටස් ඇතුළුව මුළු ප්‍රමාණය: ලීටර් %s

                විකල්ප ඇසුරුම් ප්‍රමාණ:

                • 80 mL කෝප්ප %d ක්, හෝ
                • 500 mL ටබ් %d ක්, හෝ
                • ලීටර් 1 ටබ් %d ක්, හෝ
                • ලීටර් 2 ටබ් %d ක්, හෝ
                • ලීටර් 4 බෑග් %d ක්.

                ඉහත එක් එක් ඇසුරුම් ප්‍රමාණය අමතර කොටස්ද ඇතුළත් වෙන වෙනම විකල්පයකි. සියලු විකල්ප එකවර මිලදී ගැනීම අවශ්‍ය නොවේ.

                පිළිගැන්වීම සඳහා යෝජනා:

                • අමුත්තන්ගේ කැමැත්ත අනුව විවිධ අයිස්ක්‍රීම් රස ලබා දෙන්න.
                • අයිස්ක්‍රීම් සහ අමතර රසකාරක සඳහා අතුරුපස මේසයක් සකස් කරන්න.
                • පලතුරු වැනි අමතර අතුරුපස ද එක් කළ හැකිය.
                • පිළිගැන්වීම දක්වා නිෂ්පාදන ඇසුරුමේ උපදෙස් අනුව අයිස්ක්‍රීම් ශීත කළ තත්ත්වයේ තබන්න.

                මෙය සාමාන්‍ය සැලසුම් ඇස්තමේන්තුවකි. නිෂ්පාදන ලබා ගත හැකි බව, අවම තොග ප්‍රමාණය සහ වර්තමාන මිල වෙනම තහවුරු කළ යුතුය.

                ඔබගේ සාප්පු කරත්තයට කිසිදු නිෂ්පාදනයක් ස්වයංක්‍රීයව එක් කර නොමැත.

                """.formatted(

                estimate.guestCount(),

                estimate.servingSizeMl(),

                estimate.guestCount(),

                estimate.baseServings(),

                formatLitres(estimate.baseVolumeMl()),

                EXTRA_SERVING_PERCENTAGE,

                estimate.extraServings(),

                estimate.recommendedServings(),

                formatLitres(estimate.recommendedVolumeMl()),

                estimate.cupQuantity(),

                estimate.smallTubQuantity(),

                estimate.oneLitreTubQuantity(),

                estimate.twoLitreTubQuantity(),

                estimate.fourLitreBagQuantity()

        ).strip();
    }

    // =====================================================
    // TAMIL SERVING ESTIMATE RESPONSE
    // =====================================================

    private String tamilServingResponse(

            ServingEstimate estimate

    ) {

        return """

                %d விருந்தினர்களுக்கான ஐஸ்கிரீம் பரிமாறும் அளவு மதிப்பீடு இதோ.

                ஒவ்வொரு விருந்தினருக்கும் ஒரு %d mL ஐஸ்கிரீம் அளவு என்ற அனுமானத்தின் அடிப்படையில்:

                அடிப்படைத் தேவை:

                • விருந்தினர்களின் எண்ணிக்கை: %d
                • தேவையான தனித்தனி பரிமாறல்கள்: %d
                • மொத்த ஐஸ்கிரீம் அளவு: %s லிட்டர்

                விருப்பத்திற்குரிய கூடுதல் அளவு:

                • கூடுதல் பரிமாறல்கள் (சுமார் %d%%): %d
                • கூடுதல் அளவுடன் மொத்த பரிமாறல்கள்: %d
                • கூடுதல் அளவுடன் மொத்த ஐஸ்கிரீம்: %s லிட்டர்

                மாற்றுப் பொதி அளவுகள்:

                • %d தனித்தனி 80 mL கோப்பைகள், அல்லது
                • %d × 500 mL தொட்டிகள், அல்லது
                • %d × 1 லிட்டர் தொட்டிகள், அல்லது
                • %d × 2 லிட்டர் தொட்டிகள், அல்லது
                • %d × 4 லிட்டர் பைகள்.

                ஒவ்வொரு பொதி அளவும் கூடுதல் பரிமாறல்களையும் உள்ளடக்கிய தனித்தனி மாற்றுத் தெரிவாகும். அனைத்து வகைகளையும் ஒரே நேரத்தில் வாங்க வேண்டியதில்லை.

                பரிமாறுவதற்கான யோசனைகள்:

                • விருந்தினர்களின் விருப்பத்திற்கு ஏற்ப பல்வேறு சுவைகளை வழங்கவும்.
                • ஐஸ்கிரீம் மற்றும் விருப்பமான மேலதிக சேர்க்கைகளுடன் இனிப்பு மேசையை அமைக்கவும்.
                • பழங்கள் போன்ற பொருத்தமான சேர்க்கைகளையும் வழங்கலாம்.
                • பரிமாறும் வரை தயாரிப்புப் பொதியின் வழிமுறைகளின்படி ஐஸ்கிரீமை உறைநிலையில் வைத்திருக்கவும்.

                இது பொதுவான திட்டமிடல் மதிப்பீடு மட்டுமே. தயாரிப்புகளின் கிடைக்கும் நிலை, குறைந்தபட்ச மொத்த விற்பனை அளவு மற்றும் தற்போதைய விலைகள் தனியாக உறுதிப்படுத்தப்பட வேண்டும்.

                எந்தத் தயாரிப்பும் தானாக உங்கள் கொள்முதல் கூடையில் சேர்க்கப்படவில்லை.

                """.formatted(

                estimate.guestCount(),

                estimate.servingSizeMl(),

                estimate.guestCount(),

                estimate.baseServings(),

                formatLitres(estimate.baseVolumeMl()),

                EXTRA_SERVING_PERCENTAGE,

                estimate.extraServings(),

                estimate.recommendedServings(),

                formatLitres(estimate.recommendedVolumeMl()),

                estimate.cupQuantity(),

                estimate.smallTubQuantity(),

                estimate.oneLitreTubQuantity(),

                estimate.twoLitreTubQuantity(),

                estimate.fourLitreBagQuantity()

        ).strip();
    }

    // =====================================================
    // MISSING GUEST COUNT RESPONSE
    //
    // Provide useful general ideas without inventing
    // a total serving quantity.
    // =====================================================

    private String guestCountRequiredMessage(

            ResponseLanguage language

    ) {

        return switch (language) {

            case ENGLISH ->

                    """
                    Here are a few ice cream serving ideas for your celebration:

                    • Serve individual ice cream portions for your guests.
                    • Arrange a dessert station with optional fruit and toppings.
                    • Offer a selection of flavours.
                    • Keep the ice cream frozen according to its packaging instructions until serving.

                    For a simple planning estimate, we can start with one 80 mL serving per guest.

                    How many guests are you expecting?

                    Once you provide the guest count, I can calculate the number of servings, total ice cream volume and alternative packaging quantities.
                    """.strip();

            case SINHALA ->

                    """
                    ඔබගේ උත්සවය සඳහා අයිස්ක්‍රීම් පිළිගැන්වීමේ අදහස් කිහිපයක් මෙන්න:

                    • අමුත්තන්ට වෙන වෙනම අයිස්ක්‍රීම් කොටස් ලබා දෙන්න.
                    • පලතුරු සහ අමතර රසකාරක සමඟ අතුරුපස මේසයක් සකස් කරන්න.
                    • අමුත්තන්ට විවිධ රස තෝරා ගැනීමට අවස්ථාව ලබා දෙන්න.
                    • පිළිගැන්වීම දක්වා ඇසුරුමේ උපදෙස් අනුව අයිස්ක්‍රීම් ශීත කළ තත්ත්වයේ තබන්න.

                    මූලික සැලසුමක් සඳහා එක් අමුත්තෙකුට 80 mL අයිස්ක්‍රීම් කොටසක් ලෙස ඇස්තමේන්තු කළ හැකිය.

                    ඔබගේ උත්සවයට අමුත්තන් කී දෙනෙකු සහභාගී වීමට බලාපොරොත්තු වෙනවාද?

                    අමුත්තන් ගණන ලබා දුන් පසු අවශ්‍ය කොටස්, මුළු අයිස්ක්‍රීම් ප්‍රමාණය සහ විකල්ප ඇසුරුම් ප්‍රමාණ ගණනය කළ හැකිය.
                    """.strip();

            case TAMIL ->

                    """
                    உங்கள் விழாவிற்கான சில ஐஸ்கிரீம் பரிமாறும் யோசனைகள்:

                    • விருந்தினர்களுக்குத் தனித்தனி ஐஸ்கிரீம் அளவுகளை வழங்கவும்.
                    • பழங்கள் மற்றும் விருப்பமான சேர்க்கைகளுடன் இனிப்பு மேசையை அமைக்கவும்.
                    • பல்வேறு ஐஸ்கிரீம் சுவைகளை வழங்கவும்.
                    • பரிமாறும் வரை தயாரிப்புப் பொதியின் வழிமுறைகளின்படி உறைநிலையில் வைத்திருக்கவும்.

                    ஆரம்பத் திட்டமிடலுக்காக ஒவ்வொரு விருந்தினருக்கும் ஒரு 80 mL அளவைக் கணக்கிடலாம்.

                    உங்கள் விழாவில் எத்தனை விருந்தினர்கள் கலந்துகொள்வார்கள்?

                    விருந்தினர்களின் எண்ணிக்கையை வழங்கிய பின்னர் தேவையான பரிமாறல்கள், மொத்த ஐஸ்கிரீம் அளவு மற்றும் மாற்றுப் பொதி அளவுகளைக் கணக்கிட முடியும்.
                    """.strip();
        };
    }

    // =====================================================
    // INVALID GUEST COUNT RESPONSE
    // =====================================================

    private String invalidGuestCountMessage(

            ResponseLanguage language

    ) {

        return switch (language) {

            case ENGLISH ->

                    """
                    Please confirm the total number of guests as one whole number between %d and %d.

                    For example:

                    • 30 guests
                    • 50 people
                    • 100 guests

                    If you have several groups of guests, please provide their combined total.

                    I will then calculate the serving estimate using the confirmed guest count.

                    No products have been selected or added to your cart.
                    """.formatted(

                            MIN_GUEST_COUNT,

                            MAX_GUEST_COUNT

                    ).strip();

            case SINHALA ->

                    """
                    කරුණාකර මුළු අමුත්තන් ගණන %d සහ %d අතර එක් පූර්ණ සංඛ්‍යාවක් ලෙස සඳහන් කරන්න.

                    උදාහරණයක් ලෙස:

                    • අමුත්තන් 30 දෙනෙක්
                    • අමුත්තන් 50 දෙනෙක්
                    • අමුත්තන් 100 දෙනෙක්

                    අමුත්තන් කණ්ඩායම් කිහිපයක් සිටී නම් ඒ සියල්ලේ එකතුව ලබා දෙන්න.

                    එවිට තහවුරු කරන ලද අමුත්තන් ගණන අනුව අයිස්ක්‍රීම් ප්‍රමාණය ගණනය කළ හැකිය.
                    """.formatted(

                            MIN_GUEST_COUNT,

                            MAX_GUEST_COUNT

                    ).strip();

            case TAMIL ->

                    """
                    மொத்த விருந்தினர்களின் எண்ணிக்கையை %d முதல் %d வரையிலான ஒரு முழு எண்ணாகக் குறிப்பிடவும்.

                    உதாரணமாக:

                    • 30 விருந்தினர்கள்
                    • 50 பேர்
                    • 100 விருந்தினர்கள்

                    பல விருந்தினர் குழுக்கள் இருந்தால் அவற்றின் மொத்த எண்ணிக்கையை வழங்கவும்.

                    உறுதிப்படுத்தப்பட்ட விருந்தினர் எண்ணிக்கையின் அடிப்படையில் தேவையான ஐஸ்கிரீம் அளவைக் கணக்கிட முடியும்.
                    """.formatted(

                            MIN_GUEST_COUNT,

                            MAX_GUEST_COUNT

                    ).strip();
        };
    }

    // =====================================================
    // BUSINESS REQUEST PROTECTION
    //
    // Important:
    //
    // "How much ice cream do I need for 30 guests?"
    // is a serving estimate.
    //
    // "How much would ice cream cost for 30 guests?"
    // is a business enquiry.
    // =====================================================

    private boolean isBusinessRequest(String text) {

        String businessText =
                text.replace('-', ' ')

                        .replace('_', ' ')

                        .replaceAll("\\s+", " ")

                        .trim();

        if (

                BUSINESS_REQUEST_PATTERN

                        .matcher(businessText)

                        .find()

        ) {

            return true;
        }

        if (containsAny(

                businessText,

                "how much is",
                "how much are",
                "how much does",
                "show me your products",
                "show me products",
                "show me available",
                "recommend products",
                "recommend your products",
                "what products",
                "which products",
                "product recommendations",
                "product recommendation",
                "do you have",
                "do you sell",
                "minimum quantity",
                "minimum order"

        )) {

            return true;
        }

        return containsAnySubstring(

                businessText,

                // Sinhala business expressions

                "මිල",
                "තොග",
                "ඇණවුම්",
                "ඇනවුම්",
                "ගෙවීම්",
                "ගෙවීම",

                // Tamil business expressions

                "விலை",
                "மொத்த விற்பனை",
                "ஆர்டர்",
                "கட்டணம்",
                "பணம் செலுத்த",
                "கிடைக்குமா"

        );
    }

    // =====================================================
    // FORMAT VOLUME IN LITRES
    //
    // Uses BigDecimal instead of floating-point
    // formatting.
    //
    // Examples:
    //
    // 2400 mL -> 2.40 litres
    // 2640 mL -> 2.64 litres
    // =====================================================

    private String formatLitres(long millilitres) {

        return BigDecimal.valueOf(millilitres)

                .divide(

                        BigDecimal.valueOf(1000),

                        2,

                        RoundingMode.HALF_UP
                )

                .toPlainString();
    }

    // =====================================================
    // RESOLVE RESPONSE LANGUAGE
    // =====================================================

    private ResponseLanguage resolveLanguage(String language) {

        if (language == null || language.isBlank()) {

            return ResponseLanguage.ENGLISH;
        }

        String normalized =
                language.trim()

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
    // COMPLETE PHRASE MATCHING
    //
    // Unicode-aware word boundaries prevent
    // accidental partial matches.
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

            if (phrase == null || phrase.isBlank()) {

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
    // LOCALIZED SUBSTRING MATCHING
    //
    // Both the customer message and matching phrases
    // use the same Unicode normalization.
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
    // NORMALIZE CUSTOMER MESSAGE FOR MATCHING
    //
    // Does not modify the original request.
    //
    // Preserves Unicode text in generated responses.
    // =====================================================

    private String normalize(String value) {

        if (value == null) {

            return "";
        }

        return Normalizer.normalize(

                        value,

                        Normalizer.Form.NFKC
                )

                .toLowerCase(Locale.ROOT)

                .replace('\u2019', '\'')

                .replace('\u2018', '\'')

                .replace('\u2013', '-')

                .replace('\u2014', '-')

                .replace('\u2212', '-')

                .replace("\u200B", "")

                .replace("\u200C", "")

                .replace("\u200D", "")

                .replace("\uFEFF", "")

                .replaceAll("[\\s\\p{Z}]+", " ")

                .trim();
    }
}