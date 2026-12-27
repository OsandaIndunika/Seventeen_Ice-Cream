package com.seventeen.chatbot_service.service;

import com.seventeen.chatbot_service.dto.ChatbotRequest;

import java.text.Normalizer;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

// =====================================================
// CHATBOT KNOWLEDGE SERVICE
//
// Provides deterministic educational answers for
// frequently asked ice cream and food science questions.
//
// Responsibilities:
//
// - Ice cream melting and preparation.
// - Freezing and melting processes.
// - Ice crystal formation.
// - Ice cream storage and texture.
// - Why milk appears white.
// - Sugar and freezing-point depression.
// - Salt and freezing-point depression.
// - Ice cream churning.
// - Ice cream and sorbet differences.
// - Air incorporation.
// - Ice cream colours.
// - Stabilizers and emulsifiers.
// - Sugar functionality in ice cream.
// - English, Sinhala and Tamil responses.
//
// Specific educational topics are evaluated before
// broader educational topics.
//
// This service does not:
//
// - Retrieve wholesale prices.
// - Verify physical stock.
// - Reveal company-specific manufacturing information.
// - Validate payment eligibility.
// - Create orders.
// - Generate creative writing.
// - Call Ollama.
//
// Unsupported questions return Optional.empty()
// so the existing hybrid chatbot can continue
// processing the request.
// =====================================================

@Service
public class ChatbotKnowledgeService {

    // =====================================================
    // SUPPORTED RESPONSE LANGUAGES
    // =====================================================

    private enum ResponseLanguage {

        ENGLISH,

        SINHALA,

        TAMIL
    }

    // =====================================================
    // SUPPORTED EDUCATIONAL TOPICS
    //
    // Existing educational topics preserved.
    //
    // Additional food science topics are introduced
    // as internal values only.
    //
    // No external chatbot intent changes.
    // =====================================================

    private enum KnowledgeTopic {

        // Existing knowledge topics

        ICE_CREAM_MELTING,

        ICE_CREAM_PREPARATION,

        ICE_CREAM_KEEP_FROZEN,

        WATER_MELTING,

        WATER_FREEZING,

        ICE_CRYSTAL_FORMATION,

        ICE_CREAM_STORAGE,

        ICE_CREAM_TEXTURE,

        MELTING_VS_FREEZING,

        // New specific knowledge topics

        MILK_WHITE,

        SUGAR_FREEZING_POINT,

        SALT_FREEZING_POINT,

        SUGAR_AND_SALT_FREEZING_POINT,

        ICE_CREAM_CHURNING,

        ICE_CREAM_VS_SORBET,

        ICE_CREAM_AIR,

        ICE_CREAM_COLOURS,

        ICE_CREAM_STABILIZERS,

        ICE_CREAM_EMULSIFIERS,

        ICE_CREAM_SUGAR
    }

    // =====================================================
    // UPDATED GENERAL EDUCATIONAL QUESTION PATTERN
    //
    // Ordinary product descriptions must not become
    // educational questions.
    //
    // Supports explanations, comparisons and general
    // scientific definitions.
    // =====================================================

    private static final Pattern EDUCATIONAL_QUESTION_PATTERN =
            Pattern.compile(
                    "^(?:please\\s+)?"

                            + "(?:"

                            + "why\\b|"

                            + "how\\b|"

                            + "what\\b|"

                            + "explain\\b|"

                            + "describe\\b|"

                            + "compare\\b|"

                            + "define\\b|"

                            + "tell\\s+me\\b|"

                            + "can\\s+you\\s+explain\\b|"

                            + "could\\s+you\\s+explain\\b|"

                            + "can\\s+you\\s+describe\\b|"

                            + "could\\s+you\\s+describe\\b|"

                            + "i\\s+want\\s+to\\s+know\\b"

                            + ")"
            );

    // =====================================================
    // BUSINESS REQUEST PROTECTION
    //
    // Existing business requests remain controlled
    // by deterministic business services.
    // =====================================================

    private static final Pattern BUSINESS_REQUEST_PATTERN =
            Pattern.compile(
                    "(?<![\\p{L}\\p{M}\\p{N}])"

                            + "(?:"

                            + "prices?|"

                            + "pricing|"

                            + "costs?|"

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

                            + "credit|"

                            + "cheque|"

                            + "cash|"

                            + "bank\\s+transfer|"

                            + "delivery|"

                            + "shipping|"

                            + "registration|"

                            + "register|"

                            + "login|"

                            + "catalogue|"

                            + "catalog"

                            + ")"

                            + "(?![\\p{L}\\p{M}\\p{N}])"
            );

    // =====================================================
    // NEW: CREATIVE REQUEST PROTECTION
    //
    // Prevents creative writing from being replaced
    // by an unrelated educational answer.
    //
    // Example:
    //
    // Write a poem about ice cream melting.
    //
    // Expected:
    //
    // Return Optional.empty() so the request may
    // continue through the general AI pipeline.
    // =====================================================

    private static final Pattern CREATIVE_ACTION_PATTERN =
            Pattern.compile(
                    "\\b(?:"
                            + "write|"
                            + "create|"
                            + "generate|"
                            + "compose|"
                            + "draft|"
                            + "suggest|"
                            + "give|"
                            + "provide|"
                            + "tell|"
                            + "invent|"
                            + "rewrite|"
                            + "improve"
                            + ")\\b"
            );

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
                            + "marketing\\s+copy|"
                            + "advertising\\s+copy|"
                            + "social\\s+media\\s+posts?|"
                            + "creative\\s+descriptions?|"
                            + "birthday\\s+wishes?|"
                            + "invitation\\s+messages?"
                            + ")\\b"
            );

    // =====================================================
    // PUBLIC EDUCATIONAL RESPONSE METHOD
    //
    // Existing public method preserved:
    //
    // knowledgeService.answer(request)
    //
    // Optional.of(reply):
    //     A supported educational answer was found.
    //
    // Optional.empty():
    //     Continue through the existing hybrid chatbot.
    // =====================================================

    public Optional<String> answer(ChatbotRequest request) {

        if (
                request == null ||
                request.message() == null ||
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
        // PRESERVE BUSINESS REQUESTS
        // =============================================

        if (isBusinessRequest(text)) {

            return Optional.empty();
        }

        // =============================================
        // PRESERVE CREATIVE REQUESTS
        // =============================================

        if (isCreativeRequest(text)) {

            return Optional.empty();
        }

        // =============================================
        // IDENTIFY SUPPORTED EDUCATIONAL TOPIC
        // =============================================

        Optional<KnowledgeTopic> topic =
                detectKnowledgeTopic(text);

        if (topic.isEmpty()) {

            return Optional.empty();
        }

        // =============================================
        // RESOLVE REQUESTED RESPONSE LANGUAGE
        // =============================================

        ResponseLanguage language =
                resolveLanguage(request.language());

        // =============================================
        // RETURN LOCALIZED DETERMINISTIC ANSWER
        // =============================================

        return Optional.of(
                buildKnowledgeResponse(
                        topic.get(),
                        language
                )
        );
    }

    // =====================================================
    // IDENTIFY EDUCATIONAL TOPIC
    //
    // Input language and requested output language
    // are treated separately.
    //
    // Example:
    //
    // English question + Sinhala response language
    //
    // English topic recognition is followed by
    // Sinhala response generation.
    // =====================================================

    private Optional<KnowledgeTopic> detectKnowledgeTopic(
            String text
    ) {

        Optional<KnowledgeTopic> englishTopic =
                detectEnglishTopic(text);

        if (englishTopic.isPresent()) {

            return englishTopic;
        }

        Optional<KnowledgeTopic> sinhalaTopic =
                detectSinhalaTopic(text);

        if (sinhalaTopic.isPresent()) {

            return sinhalaTopic;
        }

        return detectTamilTopic(text);
    }

    // =====================================================
    // UPDATED ENGLISH EDUCATIONAL TOPIC DETECTION
    //
    // Specific topics must precede general topics.
    // =====================================================

    private Optional<KnowledgeTopic> detectEnglishTopic(
            String text
    ) {

        if (
                !EDUCATIONAL_QUESTION_PATTERN
                        .matcher(text)
                        .find()
        ) {

            return Optional.empty();
        }

        // =============================================
        // GENERAL SUBJECT RECOGNITION
        // =============================================

        boolean iceCream =
                containsAny(
                        text,
                        "ice cream",
                        "ice creams",
                        "icecream",
                        "icecreams",
                        "frozen dessert",
                        "frozen desserts"
                );

        boolean water =
                containsAny(
                        text,
                        "water",
                        "frozen water",
                        "ice",
                        "ice cube",
                        "ice cubes"
                );

        boolean milk =
                containsAny(
                        text,
                        "milk"
                );

        boolean sugar =
                containsAny(
                        text,
                        "sugar",
                        "sugars",
                        "sucrose",
                        "glucose"
                );

        boolean salt =
                containsAny(
                        text,
                        "salt",
                        "salts",
                        "sodium chloride"
                );

        boolean sorbet =
                containsAny(
                        text,
                        "sorbet",
                        "sorbets"
                );

        // =============================================
        // MELTING REFERENCES
        // =============================================

        boolean melting =
                containsAny(
                        text,
                        "melt",
                        "melts",
                        "melting",
                        "melted",
                        "turns liquid",
                        "becomes liquid",
                        "become liquid",
                        "turns into liquid",
                        "solid to liquid",
                        "solid into liquid"
                );

        // =============================================
        // FREEZING REFERENCES
        // =============================================

        boolean freezing =
                containsAny(
                        text,
                        "freeze",
                        "freezes",
                        "freezing",
                        "frozen",
                        "freezing point",
                        "liquid to solid",
                        "liquid into solid",
                        "turns into ice",
                        "becomes ice"
                );

        // =============================================
        // COMPARISON REFERENCES
        // =============================================

        boolean comparison =
                containsAny(
                        text,
                        "difference",
                        "differences",
                        "different",
                        "compare",
                        "comparison",
                        "versus",
                        "vs"
                );

        // =============================================
        // SPECIFIC FREEZING-POINT CONTEXT
        //
        // Do not treat every sugar or salt reference
        // as a freezing-point question.
        // =============================================

        boolean freezingPointContext =
                containsAny(
                        text,
                        "freezing point",
                        "freezing temperature",
                        "freeze",
                        "freezes",
                        "freezing",
                        "freezing point depression"
                );

        // =============================================
        // NEW: WHY MILK IS WHITE
        //
        // Checked before broad ice cream colours
        // and general texture explanations.
        // =============================================

        if (
                milk
                        && containsAny(
                                text,
                                "white",
                                "whiteness",
                                "white colour",
                                "white color",
                                "looks white",
                                "appears white"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.MILK_WHITE
            );
        }

        // =============================================
        // NEW: COMBINED SUGAR AND SALT EFFECT
        //
        // If both substances are explicitly mentioned,
        // explain both rather than selecting one.
        // =============================================

        if (
                sugar
                        && salt
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_AND_SALT_FREEZING_POINT
            );
        }

        // =============================================
        // NEW: SUGAR AND FREEZING POINT
        //
        // IMPORTANT:
        //
        // Must precede WATER_FREEZING.
        //
        // Example:
        //
        // How does sugar affect the freezing point
        // of water?
        // =============================================

        if (
                sugar
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_FREEZING_POINT
            );
        }

        // =============================================
        // NEW: SALT AND FREEZING POINT
        //
        // Must precede WATER_FREEZING and
        // WATER_MELTING.
        //
        // Example:
        //
        // Why does salt lower the freezing point
        // of water?
        // =============================================

        if (
                salt
                        && (water || iceCream)
                        && (
                                freezingPointContext
                                        || melting
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.SALT_FREEZING_POINT
            );
        }

        // =============================================
        // NEW: ICE CREAM VS SORBET
        //
        // Must precede general preparation and texture.
        // =============================================

        if (
                iceCream
                        && sorbet
                        && comparison
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_VS_SORBET
            );
        }

        // =============================================
        // NEW: ICE CREAM EMULSIFIERS
        //
        // A specific ingredient-related question
        // takes priority over generic texture.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "emulsifier",
                                "emulsifiers",
                                "emulsification"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_EMULSIFIERS
            );
        }

        // =============================================
        // NEW: ICE CREAM STABILIZERS
        //
        // Supports British and American spelling.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "stabilizer",
                                "stabilizers",
                                "stabiliser",
                                "stabilisers",
                                "stabilizing agents",
                                "stabilising agents"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STABILIZERS
            );
        }

        // =============================================
        // MELTING VS FREEZING
        //
        // Existing individual phase-change priority
        // preserved after specific solute topics.
        // =============================================

        if (
                melting
                        && freezing
                        && comparison
        ) {

            return Optional.of(
                    KnowledgeTopic.MELTING_VS_FREEZING
            );
        }

        // =============================================
        // NEW: ICE CREAM CHURNING
        //
        // Must precede ICE_CREAM_PREPARATION
        // and ICE_CREAM_TEXTURE.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "churn",
                                "churns",
                                "churned",
                                "churning"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_CHURNING
            );
        }

        // =============================================
        // ICE CRYSTAL FORMATION
        //
        // Existing deterministic answer preserved.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "ice crystals",
                                "ice crystal",
                                "crystallization",
                                "crystallisation",
                                "crystallize",
                                "crystallise"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CRYSTAL_FORMATION
            );
        }

        // =============================================
        // NEW: ICE CREAM COLOURS
        //
        // Supports colour/colors spelling variations.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "colour",
                                "colours",
                                "color",
                                "colors",
                                "coloured",
                                "colored",
                                "colouring",
                                "coloring",
                                "pigments",
                                "pigment"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_COLOURS
            );
        }

        // =============================================
        // WHY ICE CREAM SHOULD BE KEPT FROZEN
        //
        // Existing answer preserved.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "keep frozen",
                                "kept frozen",
                                "stay frozen",
                                "remain frozen",
                                "keep it frozen",
                                "keep ice cream frozen",
                                "need to be frozen",
                                "needs to be frozen",
                                "should be frozen",
                                "must be frozen",
                                "kept in a freezer",
                                "stored frozen"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_KEEP_FROZEN
            );
        }

        // =============================================
        // ICE CREAM STORAGE
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "store",
                                "stored",
                                "storage",
                                "preserve",
                                "preservation",
                                "keep fresh",
                                "keep it fresh",
                                "prevent melting",
                                "stop melting",
                                "prevent ice cream from melting",
                                "stop ice cream from melting",
                                "store ice cream at home",
                                "keep ice cream at home"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STORAGE
            );
        }

        // =============================================
        // NEW: FUNCTION OF SUGAR IN ICE CREAM
        //
        // Checked before general preparation and
        // texture explanations.
        // =============================================

        if (
                iceCream
                        && sugar
                        && containsAny(
                                text,
                                "function",
                                "functions",
                                "role",
                                "purpose",
                                "why",
                                "effect",
                                "effects",
                                "affect",
                                "affects",
                                "used",
                                "contains",
                                "contain",
                                "added",
                                "sweetness",
                                "texture",
                                "softness",
                                "important",
                                "importance"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_SUGAR
            );
        }

        // =============================================
        // NEW: ROLE OF AIR IN ICE CREAM
        //
        // Recognizes direct air incorporation questions.
        //
        // Overrun is a general measure of the volume
        // increase associated with incorporated air.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "air",
                                "air bubbles",
                                "air incorporation",
                                "incorporated air",
                                "overrun"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_AIR
            );
        }

        // =============================================
        // GENERAL ICE CREAM PREPARATION
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "made",
                                "make",
                                "making",
                                "prepared",
                                "prepare",
                                "preparation",
                                "produced",
                                "production",
                                "manufactured",
                                "manufacturing"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_PREPARATION
            );
        }

        // =============================================
        // ICE CREAM MELTING
        // =============================================

        if (iceCream && melting) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_MELTING
            );
        }

        // =============================================
        // GENERAL ICE CREAM TEXTURE
        //
        // Specific texture-related causes have
        // already been considered above.
        // =============================================

        if (
                iceCream
                        && containsAny(
                                text,
                                "texture",
                                "creamy",
                                "creaminess",
                                "smooth",
                                "smoothness",
                                "soft",
                                "hard",
                                "grainy",
                                "icy"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_TEXTURE
            );
        }

        // =============================================
        // GENERAL WATER MELTING
        //
        // Ice cream must not be treated as pure water
        // just because the phrase contains "ice".
        // =============================================

        if (
                water
                        && !iceCream
                        && melting
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_MELTING
            );
        }

        // =============================================
        // GENERAL WATER FREEZING
        //
        // Specific sugar and salt topics are already
        // evaluated above.
        // =============================================

        if (
                water
                        && !iceCream
                        && containsAny(
                                text,
                                "freeze",
                                "freezes",
                                "freezing",
                                "turns into ice",
                                "becomes ice",
                                "liquid to solid",
                                "liquid into solid"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_FREEZING
            );
        }

        // =============================================
        // UNSUPPORTED EDUCATIONAL QUESTION
        // =============================================

        return Optional.empty();
    }

    // =====================================================
    // UPDATED SINHALA EDUCATIONAL TOPIC DETECTION
    //
    // Supports selected common Sinhala expressions.
    //
    // Specific scientific topics receive priority.
    // =====================================================

    private Optional<KnowledgeTopic> detectSinhalaTopic(
            String text
    ) {

        boolean question =
                containsAnySubstring(
                        text,
                        "ඇයි",
                        "කෙසේද",
                        "කොහොමද",
                        "කුමක්",
                        "මොකක්ද",
                        "මොනවාද",
                        "කුමක්ද",
                        "පැහැදිලි කරන්න",
                        "විස්තර කරන්න",
                        "අරමුණ",
                        "කාර්යය",
                        "බලපෑම",
                        "වෙනස"
                );

        if (!question) {

            return Optional.empty();
        }

        // =============================================
        // SUBJECT RECOGNITION
        // =============================================

        boolean iceCream =
                containsAnySubstring(
                        text,
                        "අයිස්ක්‍රීම්",
                        "අයිස් ක්‍රීම්",
                        "අයිස්ක්රීම්",
                        "අයිස් ක්රීම්",
                        "අයිස්ක්‍රිම්",
                        "ශීත කළ අතුරුපස"
                );

        boolean water =
                containsAnySubstring(
                        text,
                        "ජලය",
                        "ජලයේ",
                        "ජලයට",
                        "වතුර",
                        "අයිස්"
                );

        boolean milk =
                containsAnySubstring(
                        text,
                        "කිරි"
                );

        boolean sugar =
                containsAnySubstring(
                        text,
                        "සීනි",
                        "සුක්‍රෝස්",
                        "ග්ලූකෝස්"
                );

        boolean salt =
                containsAnySubstring(
                        text,
                        "ලුණු",
                        "සෝඩියම් ක්ලෝරයිඩ්"
                );

        boolean melting =
                containsAnySubstring(
                        text,
                        "දියව",
                        "දිය වෙ",
                        "දිය ව",
                        "ද්‍රව",
                        "දියර"
                );

        boolean freezing =
                containsAnySubstring(
                        text,
                        "මිදෙ",
                        "මිදීම",
                        "ශීත",
                        "ඝන",
                        "හිමාංක",
                        "මිදෙන උෂ්ණත්ව"
                );

        boolean freezingPointContext =
                containsAnySubstring(
                        text,
                        "හිමාංක",
                        "මිදෙන උෂ්ණත්ව",
                        "මිදීමේ උෂ්ණත්ව",
                        "ශීත වන උෂ්ණත්ව",
                        "මිදීම",
                        "ශීත වීම",
                        "ශීත කිරීම"
                );

        boolean comparison =
                containsAnySubstring(
                        text,
                        "වෙනස",
                        "සංසන්දනය"
                );

        // =============================================
        // WHY MILK IS WHITE
        // =============================================

        if (
                milk
                        && containsAnySubstring(
                                text,
                                "සුදු",
                                "සුදු පැහැ",
                                "සුදු පාට"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.MILK_WHITE
            );
        }

        // =============================================
        // SUGAR AND SALT FREEZING POINT
        // =============================================

        if (
                sugar
                        && salt
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_AND_SALT_FREEZING_POINT
            );
        }

        if (
                sugar
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_FREEZING_POINT
            );
        }

        if (
                salt
                        && (water || iceCream)
                        && (
                                freezingPointContext
                                        || melting
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.SALT_FREEZING_POINT
            );
        }

        // =============================================
        // ICE CREAM VS SORBET
        // =============================================

        if (
                iceCream
                        && comparison
                        && containsAnySubstring(
                                text,
                                "සෝබේ",
                                "සෝර්බේ",
                                "සෝර්බට්",
                                "sorbet"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_VS_SORBET
            );
        }

        // =============================================
        // EMULSIFIERS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "ඉමල්සිෆයර්",
                                "ඉමල්සිෆයර්ස්",
                                "ඉමල්සිකාරක",
                                "emulsifier",
                                "emulsifiers"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_EMULSIFIERS
            );
        }

        // =============================================
        // STABILIZERS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "ස්ථායීකාරක",
                                "ස්ථායීකරණ ද්‍රව්‍ය",
                                "ස්ථායිකාරක",
                                "stabilizer",
                                "stabilizers",
                                "stabiliser",
                                "stabilisers"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STABILIZERS
            );
        }

        // =============================================
        // MELTING VS FREEZING
        // =============================================

        if (
                melting
                        && freezing
                        && comparison
        ) {

            return Optional.of(
                    KnowledgeTopic.MELTING_VS_FREEZING
            );
        }

        // =============================================
        // CHURNING
        //
        // Use specific churning expressions rather
        // than every generic reference to mixing.
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "චර්නින්",
                                "චර්නිං",
                                "චර්න්",
                                "churning",
                                "ශීත කරමින් කලවම්",
                                "ශීත කරන අතරතුර කලවම්",
                                "කලවම් කිරීමේ අරමුණ",
                                "කලවම් කරන්නේ ඇයි"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_CHURNING
            );
        }

        // =============================================
        // ICE CRYSTALS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "අයිස් ස්ඵටික",
                                "අයිස් කැට",
                                "අයිස් ස්ඵටික සෑදෙ"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CRYSTAL_FORMATION
            );
        }

        // =============================================
        // ICE CREAM COLOURS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "වර්ණ",
                                "පාට",
                                "පැහැය",
                                "වර්ණක",
                                "වර්ණකාරක"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_COLOURS
            );
        }

        // =============================================
        // ICE CREAM STORAGE
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "ගබඩා",
                                "නිවසේ තබා",
                                "ගෙදර තබා",
                                "කල් තබා",
                                "දිය නොවී"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STORAGE
            );
        }

        // =============================================
        // KEEP FROZEN
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "ශීත කළ තත්ත්වයේ",
                                "ශීත කර තැබ",
                                "ශීතකරණයේ තැබ",
                                "මිදී තිබිය",
                                "ශීත කළ යුතු",
                                "අධිශීතකරණයේ තැබ"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_KEEP_FROZEN
            );
        }

        // =============================================
        // FUNCTION OF SUGAR IN ICE CREAM
        // =============================================

        if (iceCream && sugar) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_SUGAR
            );
        }

        // =============================================
        // ROLE OF AIR
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "වාතය",
                                "වායු බුබුළු",
                                "වාත ප්‍රමාණය",
                                "වාතය එක්",
                                "overrun"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_AIR
            );
        }

        // =============================================
        // ICE CREAM PREPARATION
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "සාදන",
                                "සාදන්නේ",
                                "හදන",
                                "හදන්නේ",
                                "සකස්",
                                "නිපදව",
                                "නිෂ්පාදනය කරන්නේ"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_PREPARATION
            );
        }

        if (iceCream && melting) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_MELTING
            );
        }

        // =============================================
        // GENERAL ICE CREAM TEXTURE
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "වයනය",
                                "මෘදු",
                                "ක්‍රීම් ගතිය",
                                "ක්රීම් ගතිය",
                                "සිනිඳු"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_TEXTURE
            );
        }

        // =============================================
        // GENERAL WATER PHASE CHANGES
        // =============================================

        if (
                water
                        && !iceCream
                        && melting
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_MELTING
            );
        }

        if (
                water
                        && !iceCream
                        && freezing
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_FREEZING
            );
        }

        return Optional.empty();
    }

    // =====================================================
    // UPDATED TAMIL EDUCATIONAL TOPIC DETECTION
    //
    // Specific scientific topics are evaluated before
    // broader preparation and freezing topics.
    // =====================================================

    private Optional<KnowledgeTopic> detectTamilTopic(
            String text
    ) {

        boolean question =
                containsAnySubstring(
                        text,
                        "ஏன்",
                        "எப்படி",
                        "எவ்வாறு",
                        "என்ன",
                        "விளக்க",
                        "விவரிக்க",
                        "நோக்கம்",
                        "பங்கு",
                        "செயல்பாடு",
                        "வேறுபாடு",
                        "வித்தியாசம்",
                        "விளைவு",
                        "தாக்கம்"
                );

        if (!question) {

            return Optional.empty();
        }

        // =============================================
        // SUBJECT RECOGNITION
        // =============================================

        boolean iceCream =
                containsAnySubstring(
                        text,
                        "ஐஸ்கிரீம்",
                        "ஐஸ் கிரீம்",
                        "உறைந்த இனிப்பு"
                );

        boolean water =
                containsAnySubstring(
                        text,
                        "நீர்",
                        "தண்ணீர்",
                        "பனிக்கட்டி"
                );

        boolean milk =
                containsAnySubstring(
                        text,
                        "பால்"
                );

        boolean sugar =
                containsAnySubstring(
                        text,
                        "சர்க்கரை",
                        "சீனி",
                        "சுக்ரோஸ்",
                        "குளுக்கோஸ்"
                );

        boolean salt =
                containsAnySubstring(
                        text,
                        "உப்பு",
                        "சோடியம் குளோரைடு"
                );

        boolean melting =
                containsAnySubstring(
                        text,
                        "உருக",
                        "திரவமாக"
                );

        boolean freezing =
                containsAnySubstring(
                        text,
                        "உறை",
                        "உறைந்த",
                        "திடமாக"
                );

        boolean freezingPointContext =
                containsAnySubstring(
                        text,
                        "உறைநிலை",
                        "உறைபுள்ளி",
                        "உறையும் வெப்பநிலை",
                        "உறைதல்",
                        "உறைய"
                );

        boolean comparison =
                containsAnySubstring(
                        text,
                        "வேறுபாடு",
                        "வித்தியாசம்",
                        "ஒப்பிட"
                );

        // =============================================
        // WHY MILK IS WHITE
        // =============================================

        if (
                milk
                        && containsAnySubstring(
                                text,
                                "வெள்ளை",
                                "வெண்மை"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.MILK_WHITE
            );
        }

        // =============================================
        // SUGAR AND SALT FREEZING POINT
        // =============================================

        if (
                sugar
                        && salt
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_AND_SALT_FREEZING_POINT
            );
        }

        if (
                sugar
                        && (water || iceCream)
                        && freezingPointContext
        ) {

            return Optional.of(
                    KnowledgeTopic.SUGAR_FREEZING_POINT
            );
        }

        if (
                salt
                        && (water || iceCream)
                        && (
                                freezingPointContext
                                        || melting
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.SALT_FREEZING_POINT
            );
        }

        // =============================================
        // ICE CREAM VS SORBET
        // =============================================

        if (
                iceCream
                        && comparison
                        && containsAnySubstring(
                                text,
                                "சோர்பெட்",
                                "சார்பெட்",
                                "சோர்பே",
                                "sorbet"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_VS_SORBET
            );
        }

        // =============================================
        // EMULSIFIERS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "குழம்பாக்கி",
                                "குழம்பாக்கிகள்",
                                "குழம்பாக்கும் பொருள்",
                                "எமல்சிஃபையர்",
                                "emulsifier",
                                "emulsifiers"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_EMULSIFIERS
            );
        }

        // =============================================
        // STABILIZERS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "நிலைப்படுத்தி",
                                "நிலைப்படுத்திகள்",
                                "நிலைப்படுத்தும் பொருட்கள்",
                                "ஸ்டெபிலைசர்",
                                "stabilizer",
                                "stabilizers",
                                "stabiliser",
                                "stabilisers"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STABILIZERS
            );
        }

        // =============================================
        // MELTING VS FREEZING
        // =============================================

        if (
                melting
                        && freezing
                        && comparison
        ) {

            return Optional.of(
                    KnowledgeTopic.MELTING_VS_FREEZING
            );
        }

        // =============================================
        // CHURNING
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "கடைதல்",
                                "கடைவதன்",
                                "கடைவது",
                                "கிளறுவதன் நோக்கம்",
                                "உறையும்போது கலக்க",
                                "உறைய வைக்கும்போது கிளற",
                                "churning"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_CHURNING
            );
        }

        // =============================================
        // ICE CRYSTALS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "பனிப் படிகங்கள்",
                                "பனிப்படிகங்கள்",
                                "பனிக்கட்டிப் படிகங்கள்",
                                "படிகங்கள்"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CRYSTAL_FORMATION
            );
        }

        // =============================================
        // ICE CREAM COLOURS
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "நிறம்",
                                "நிறங்கள்",
                                "வண்ணம்",
                                "வண்ணங்கள்",
                                "நிறமிகள்",
                                "நிறமூட்டிகள்"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_COLOURS
            );
        }

        // =============================================
        // ICE CREAM STORAGE
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "சேமிக்க",
                                "சேமிப்பு",
                                "வீட்டில் வைக்க",
                                "பாதுகாக்க",
                                "உருகாமல்"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_STORAGE
            );
        }

        // =============================================
        // KEEP FROZEN
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "உறைநிலையில்",
                                "உறைந்த நிலையில்",
                                "உறைய வைக்க",
                                "உறைவிப்பானில் வைக்க",
                                "குளிர்சாதனப் பெட்டியில் வைக்க"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_KEEP_FROZEN
            );
        }

        // =============================================
        // FUNCTION OF SUGAR
        // =============================================

        if (iceCream && sugar) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_SUGAR
            );
        }

        // =============================================
        // ROLE OF AIR
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "காற்று",
                                "காற்றுக் குமிழ்கள்",
                                "காற்று சேர்த்தல்",
                                "overrun"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_AIR
            );
        }

        // =============================================
        // ICE CREAM PREPARATION
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "தயாரிக்க",
                                "தயாரிக்கப்படுகிறது",
                                "தயாரிப்பது",
                                "செய்வது",
                                "செய்யப்படுகிறது"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_PREPARATION
            );
        }

        if (iceCream && melting) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_MELTING
            );
        }

        // =============================================
        // GENERAL ICE CREAM TEXTURE
        // =============================================

        if (
                iceCream
                        && containsAnySubstring(
                                text,
                                "மென்மை",
                                "மென்மையாக",
                                "அமைப்பு",
                                "தன்மை"
                        )
        ) {

            return Optional.of(
                    KnowledgeTopic.ICE_CREAM_TEXTURE
            );
        }

        // =============================================
        // GENERAL WATER PHASE CHANGES
        // =============================================

        if (
                water
                        && !iceCream
                        && melting
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_MELTING
            );
        }

        if (
                water
                        && !iceCream
                        && freezing
        ) {

            return Optional.of(
                    KnowledgeTopic.WATER_FREEZING
            );
        }

        return Optional.empty();
    }

    // =====================================================
    // BUILD LOCALIZED EDUCATIONAL RESPONSE
    // =====================================================

    private String buildKnowledgeResponse(
            KnowledgeTopic topic,
            ResponseLanguage language
    ) {

        return switch (language) {

            case ENGLISH ->
                    englishResponse(topic);

            case SINHALA ->
                    sinhalaResponse(topic);

            case TAMIL ->
                    tamilResponse(topic);
        };
    }

    // =====================================================
    // ENGLISH KNOWLEDGE RESPONSES
    //
    // All responses are general scientific explanations.
    //
    // They do not describe verified company-specific
    // ingredients, formulas or manufacturing recipes.
    // =====================================================

    private String englishResponse(KnowledgeTopic topic) {

        return switch (topic) {

            // =========================================
            // EXISTING: ICE CREAM MELTING
            // =========================================

            case ICE_CREAM_MELTING ->

                    """
                    Ice cream melts because it absorbs heat from its surroundings.

                    Ice cream contains water, fats, sugars, air and other ingredients. As its temperature increases, the ice crystals gradually melt and the frozen structure becomes softer.

                    Eventually, the ice cream loses its shape and becomes more liquid.

                    Unlike pure water, ice cream does not have one universal melting temperature. Its melting behaviour depends on its ingredients, composition and surrounding temperature.
                    """.strip();

            // =========================================
            // EXISTING: ICE CREAM PREPARATION
            // =========================================

            case ICE_CREAM_PREPARATION ->

                    """
                    Ice cream is generally made using the following steps:

                    1. Mix ingredients such as milk, cream, sugar and flavouring ingredients.

                    2. For commercial ice cream, the mixture is typically pasteurized and homogenized.

                    3. Cool and age the mixture to help develop its texture.

                    4. Freeze and churn the mixture while incorporating air.

                    5. Package and harden the ice cream under frozen conditions.

                    The exact ingredients and production methods vary depending on the type of ice cream.

                    This is a general explanation, not the specific manufacturing recipe of Seventeen Ice Cream.
                    """.strip();

            // =========================================
            // EXISTING: KEEP FROZEN
            // =========================================

            case ICE_CREAM_KEEP_FROZEN ->

                    """
                    Ice cream should be kept frozen to help maintain its texture, shape and quality.

                    When ice cream warms up, its ice crystals begin to melt. Repeated warming and freezing can cause larger ice crystals to form, making the texture coarse or icy.

                    Keep ice cream in a freezer according to the product's storage instructions until it is ready to be served.

                    Freezing helps preserve the product, but it does not sterilize food.
                    """.strip();

            // =========================================
            // EXISTING: WATER MELTING
            // =========================================

            case WATER_MELTING ->

                    """
                    When frozen water changes from a solid into a liquid, the process is called melting.

                    During melting, ice absorbs heat energy. This allows water molecules to move out of their fixed solid structure and become liquid water.

                    At ordinary atmospheric pressure, pure ice melts at approximately 0°C.

                    Melting is a physical change because the substance remains water (H2O).

                    Freezing is the opposite process.
                    """.strip();

            // =========================================
            // EXISTING: WATER FREEZING
            // =========================================

            case WATER_FREEZING ->

                    """
                    Water freezes when it loses enough heat for its molecules to form a solid ice structure.

                    At ordinary atmospheric pressure, pure water has an equilibrium freezing point of approximately 0°C, although actual freezing can depend on conditions such as impurities and supercooling.

                    Freezing changes water from a liquid into a solid.

                    It is a physical change because the substance remains water (H2O).
                    """.strip();

            // =========================================
            // EXISTING: ICE CRYSTALS
            // =========================================

            case ICE_CRYSTAL_FORMATION ->

                    """
                    Ice crystals form in ice cream because some of the water in the mixture freezes.

                    During controlled freezing and churning, many small ice crystals can form. Small crystals generally contribute to a smoother ice cream texture.

                    Temperature fluctuations may allow existing ice crystals to grow, creating a coarse or icy texture.

                    Stable frozen storage helps maintain the intended texture.
                    """.strip();

            // =========================================
            // EXISTING: ICE CREAM STORAGE
            // =========================================

            case ICE_CREAM_STORAGE ->

                    """
                    Ice cream should be stored in a freezer, not in a cupboard or an ordinary cool, dry place.

                    For better product quality:

                    • Follow the storage instructions printed on the product packaging.
                    • Keep the container properly closed.
                    • Minimize unnecessary exposure to warm temperatures.
                    • Return the remaining frozen ice cream to the freezer promptly after serving.
                    • Avoid repeated temperature fluctuations.

                    Follow the manufacturer's storage and handling instructions for the specific product.
                    """.strip();

            // =========================================
            // EXISTING: ICE CREAM TEXTURE
            // =========================================

            case ICE_CREAM_TEXTURE ->

                    """
                    Ice cream texture depends on several factors:

                    • The size and distribution of ice crystals.
                    • The amount of air incorporated during freezing.
                    • The fat, sugar and water content of the mixture.
                    • Ingredients that help stabilize the frozen structure.
                    • Processing and storage temperatures.

                    Smaller ice crystals and a well-balanced frozen structure generally produce a smoother, creamier texture.

                    Repeated temperature fluctuations may cause the texture to become coarse or icy.
                    """.strip();

            // =========================================
            // EXISTING: MELTING VS FREEZING
            // =========================================

            case MELTING_VS_FREEZING ->

                    """
                    Melting and freezing are opposite physical changes.

                    Melting:
                    • Changes a solid into a liquid.
                    • The substance absorbs heat.
                    • Example: Ice becoming liquid water.

                    Freezing:
                    • Changes a liquid into a solid.
                    • Heat is removed from the substance.
                    • Example: Liquid water becoming ice.

                    At ordinary atmospheric pressure, pure water has an equilibrium melting and freezing temperature of approximately 0°C.
                    """.strip();

            // =========================================
            // NEW: WHY MILK IS WHITE
            // =========================================

            case MILK_WHITE ->

                    """
                    Milk appears white mainly because tiny structures suspended in the milk scatter visible light.

                    These include:

                    • Casein protein micelles.
                    • Small fat droplets.

                    They scatter different wavelengths of visible light in many directions, making milk appear white.

                    Milk composition can affect its appearance. Fat-soluble pigments such as beta-carotene may give some milk a slightly yellow colour, while low-fat milk may have a slightly bluish appearance.

                    Therefore, milk's white colour mainly results from light scattering rather than a white colouring ingredient.
                    """.strip();

            // =========================================
            // NEW: SUGAR AND FREEZING POINT
            // =========================================

            case SUGAR_FREEZING_POINT ->

                    """
                    Dissolved sugar lowers the freezing point of water. This effect is called freezing-point depression.

                    Pure water has an equilibrium freezing point of approximately 0°C at ordinary atmospheric pressure.

                    When sugar dissolves in water, the dissolved sugar molecules lower the chemical potential of the liquid water. As a result, the solution must reach a lower temperature before it can be in equilibrium with solid ice.

                    In ice cream, this helps keep some water unfrozen at ordinary frozen storage temperatures, contributing to a softer and more scoopable texture.

                    The amount of freezing-point reduction depends on the type and concentration of dissolved sugar.
                    """.strip();

            // =========================================
            // NEW: SALT AND FREEZING POINT
            // =========================================

            case SALT_FREEZING_POINT ->

                    """
                    Dissolved salt lowers the freezing point of water through a process called freezing-point depression.

                    When common salt dissolves in water, it separates into sodium and chloride ions. These dissolved particles lower the equilibrium freezing temperature of the solution.

                    This means saltwater generally begins freezing at a lower temperature than pure water.

                    A traditional ice cream maker can use salt mixed with ice outside the ice cream container. The salt-and-ice mixture can become colder than ordinary melting ice, helping remove heat from the ice cream mixture.

                    The salt used in this external cooling mixture does not need to enter the ice cream itself.

                    The freezing-point reduction depends on the salt concentration.
                    """.strip();

            // =========================================
            // NEW: SUGAR AND SALT COMPARISON
            // =========================================

            case SUGAR_AND_SALT_FREEZING_POINT ->

                    """
                    Both dissolved sugar and dissolved salt lower the freezing point of water. This is known as freezing-point depression.

                    Sugar generally remains as dissolved molecules, while common salt separates into sodium and chloride ions.

                    The freezing-point reduction depends on the number of dissolved particles, their concentration and the behaviour of the solution.

                    In dilute solutions, common salt can produce a greater freezing-point reduction than sucrose at the same molal concentration.

                    In ice cream, sugar contributes sweetness and helps control the frozen texture. Salt is also used in traditional external ice-and-salt cooling mixtures.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM CHURNING
            // =========================================

            case ICE_CREAM_CHURNING ->

                    """
                    Churning is the process of continuously mixing an ice cream mixture while it freezes.

                    Its main purposes are:

                    • Incorporating air into the mixture.
                    • Helping control the size and distribution of ice crystals.
                    • Promoting even freezing.
                    • Developing a smoother and more uniform texture.

                    Controlled freezing and churning together help produce many small ice crystals rather than a coarse frozen structure.

                    The amount of incorporated air and the freezing conditions influence the final texture and density of the ice cream.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM VS SORBET
            // =========================================

            case ICE_CREAM_VS_SORBET ->

                    """
                    Ice cream and sorbet are both frozen desserts, but they generally differ in ingredients and texture.

                    Ice cream:
                    • Traditional dairy ice cream contains milk or cream, sugar and other ingredients.
                    • Dairy fat and incorporated air contribute to its creamy texture.
                    • It generally has a richer mouthfeel.

                    Sorbet:
                    • Commonly contains fruit puree or juice, water and sugar.
                    • Usually contains no dairy ingredients.
                    • Generally has a lighter, more fruit-focused frozen texture.

                    Recipes can vary, so always check the product's ingredient and allergen information if a dairy-free product is required.
                    """.strip();

            // =========================================
            // NEW: AIR IN ICE CREAM
            // =========================================

            case ICE_CREAM_AIR ->

                    """
                    Air is incorporated into ice cream during the freezing and churning process.

                    Its main functions are:

                    • Increasing the volume of the frozen mixture.
                    • Reducing its density.
                    • Creating a lighter and smoother eating texture.
                    • Influencing firmness and melting behaviour.

                    The increase in ice cream volume relative to the original mix volume is commonly expressed as overrun.

                    Too little incorporated air may produce a dense texture, while excessive or poorly stabilized air may create an undesirable structure.

                    The appropriate amount depends on the product formulation and production method.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM COLOURS
            // =========================================

            case ICE_CREAM_COLOURS ->

                    """
                    Different ice cream flavours can have different colours because of their ingredients and the way those ingredients interact with light.

                    For example:

                    • Chocolate ice cream may be brown because of cocoa ingredients.
                    • Fruit-based flavours may contain natural fruit pigments.
                    • Vanilla ice cream may appear white, cream-coloured or pale yellow depending on its ingredients.
                    • Some formulations may use permitted food colourings.

                    Dairy composition, ingredient concentration and processing conditions can also influence the final appearance.

                    Colour alone cannot reliably identify the ingredients or flavour of a particular ice cream product.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM STABILIZERS
            // =========================================

            case ICE_CREAM_STABILIZERS ->

                    """
                    Stabilizers are ingredients used in some ice cream formulations to help maintain texture and structure.

                    Their main functions include:

                    • Increasing the viscosity of the unfrozen mixture.
                    • Helping manage the movement of water.
                    • Slowing ice crystal growth during frozen storage.
                    • Improving resistance to undesirable texture changes during temperature fluctuations.
                    • Influencing the melting behaviour of ice cream.

                    Examples used in different formulations include guar gum, locust bean gum and carrageenan.

                    The specific stabilizer and amount depend on the formulation. Stabilizers do not replace proper temperature control or food hygiene.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM EMULSIFIERS
            // =========================================

            case ICE_CREAM_EMULSIFIERS ->

                    """
                    Emulsifiers are ingredients that influence the interaction between fat and water in an ice cream mixture.

                    During ice cream production, they help develop the appropriate fat structure, particularly through controlled partial coalescence of fat droplets during freezing and churning.

                    Their functions can include:

                    • Supporting a suitable frozen fat structure.
                    • Helping stabilize incorporated air bubbles.
                    • Improving smoothness and mouthfeel.
                    • Influencing shape retention and melting behaviour.

                    Common examples include mono- and diglycerides and polysorbate 80 in formulations where their use is permitted.

                    Emulsifiers and stabilizers have different but complementary functions.
                    """.strip();

            // =========================================
            // NEW: SUGAR IN ICE CREAM
            // =========================================

            case ICE_CREAM_SUGAR ->

                    """
                    Sugar performs several important functions in ice cream beyond providing sweetness.

                    Its main functions are:

                    • Improving sweetness and flavour balance.
                    • Lowering the freezing point of the mixture.
                    • Helping keep some water unfrozen at frozen storage temperatures.
                    • Influencing firmness, scoopability and texture.
                    • Contributing to the total solids in the mixture.

                    Too little sugar may result in a harder frozen product, while too much may produce an excessively soft product.

                    Different sugars affect sweetness and freezing point differently. The final formulation must balance these properties with the other ingredients.
                    """.strip();
        };
    }

    // =====================================================
    // SINHALA KNOWLEDGE RESPONSES
    // =====================================================

    private String sinhalaResponse(KnowledgeTopic topic) {

        return switch (topic) {

            // =========================================
            // EXISTING: ICE CREAM MELTING
            // =========================================

            case ICE_CREAM_MELTING ->

                    """
                    අයිස්ක්‍රීම් දිය වන්නේ අවට පරිසරයෙන් තාපය අවශෝෂණය කරන නිසාය.

                    අයිස්ක්‍රීම් තුළ ජලය, මේදය, සීනි, වාතය සහ අනෙකුත් අමුද්‍රව්‍ය අඩංගු වේ.

                    උෂ්ණත්වය වැඩි වන විට එහි ඇති අයිස් ස්ඵටික ක්‍රමයෙන් දිය වී අයිස්ක්‍රීම් මෘදු වේ. පසුව එහි හැඩය නැති වී වඩාත් දියර ස්වභාවයක් ගනී.

                    සියලු අයිස්ක්‍රීම් සඳහා එකම ද්‍රවාංකයක් නොමැත. එය අමුද්‍රව්‍ය සහ අවට උෂ්ණත්වය මත රඳා පවතී.
                    """.strip();

            // =========================================
            // EXISTING: ICE CREAM PREPARATION
            // =========================================

            case ICE_CREAM_PREPARATION ->

                    """
                    සාමාන්‍යයෙන් අයිස්ක්‍රීම් නිෂ්පාදනය පහත පියවර අනුව සිදු කරයි:

                    1. කිරි, ක්‍රීම්, සීනි සහ රසකාරක වැනි අමුද්‍රව්‍ය මිශ්‍ර කිරීම.

                    2. වාණිජ නිෂ්පාදනයේදී මිශ්‍රණය පැස්චරීකරණය සහ සමජාතීයකරණය කිරීම.

                    3. මිශ්‍රණය සිසිල් කර සුදුසු කාලයක් තැබීම.

                    4. වාතය එක් කරමින් මිශ්‍රණය කලවම් කර ශීත කිරීම.

                    5. අයිස්ක්‍රීම් ඇසුරුම් කර ශීත කළ තත්ත්වයේ තද කිරීම.

                    මෙය සාමාන්‍ය අයිස්ක්‍රීම් නිෂ්පාදන ක්‍රියාවලිය පිළිබඳ විස්තරයකි. Seventeen Ice Cream සමාගමේ නිශ්චිත වට්ටෝරුවක් නොවේ.
                    """.strip();

            // =========================================
            // EXISTING: KEEP FROZEN
            // =========================================

            case ICE_CREAM_KEEP_FROZEN ->

                    """
                    අයිස්ක්‍රීම්වල හැඩය, වයනය සහ ගුණාත්මකභාවය පවත්වා ගැනීම සඳහා එය ශීත කළ තත්ත්වයේ තබා ගත යුතුය.

                    උෂ්ණත්වය වැඩි වන විට අයිස් ස්ඵටික දිය වීමට පටන් ගනී. නැවත නැවත දිය වීම සහ ශීත වීම නිසා විශාල අයිස් ස්ඵටික සෑදිය හැකිය.

                    එවිට අයිස්ක්‍රීම්වල මෘදු ස්වභාවය වෙනස් වේ.

                    නිෂ්පාදන ඇසුරුමේ සඳහන් ගබඩා උපදෙස් අනුව අධිශීතකරණයක තබන්න.
                    """.strip();

            // =========================================
            // EXISTING: WATER MELTING
            // =========================================

            case WATER_MELTING ->

                    """
                    ශීත වූ ජලය ඝන තත්ත්වයෙන් ද්‍රව තත්ත්වයට පත් වීම දිය වීම ලෙස හැඳින්වේ.

                    මෙම ක්‍රියාවලියේදී අයිස් තාප ශක්තිය අවශෝෂණය කර දියර ජලය බවට පත් වේ.

                    සාමාන්‍ය වායුගෝලීය පීඩනය යටතේ පිරිසිදු අයිස් ආසන්න වශයෙන් 0°C උෂ්ණත්වයේදී දිය වේ.

                    ජලයේ රසායනික සංයුතිය වෙනස් නොවන නිසා මෙය භෞතික වෙනසකි.

                    මෙය ශීත වී මිදීමේ ප්‍රතිවිරුද්ධ ක්‍රියාවලියයි.
                    """.strip();

            // =========================================
            // EXISTING: WATER FREEZING
            // =========================================

            case WATER_FREEZING ->

                    """
                    ජලයෙන් ප්‍රමාණවත් තාපයක් ඉවත් වූ විට ජල අණු ඝන අයිස් ව්‍යුහයක් සකස් කරයි.

                    මෙම ක්‍රියාවලිය මිදීම ලෙස හැඳින්වේ.

                    සාමාන්‍ය වායුගෝලීය පීඩනය යටතේ පිරිසිදු ජලයේ සමතුලිත හිමාංකය ආසන්න වශයෙන් 0°C වේ.

                    මෙහිදී ජලය ද්‍රව තත්ත්වයෙන් ඝන තත්ත්වයට පත් වන අතර එහි රසායනික සංයුතිය වෙනස් නොවේ.
                    """.strip();

            // =========================================
            // EXISTING: ICE CRYSTALS
            // =========================================

            case ICE_CRYSTAL_FORMATION ->

                    """
                    අයිස්ක්‍රීම් මිශ්‍රණයේ අඩංගු ජලයෙන් කොටසක් ශීත වීම නිසා අයිස් ස්ඵටික සෑදේ.

                    පාලිත ශීත කිරීම සහ කලවම් කිරීම මඟින් කුඩා අයිස් ස්ඵටික සෑදීමට හැකි වේ.

                    කුඩා ස්ඵටික අයිස්ක්‍රීම්වල මෘදු සහ සිනිඳු ස්වභාවයට උපකාර කරයි.

                    උෂ්ණත්වය නිතර වෙනස් වීම නිසා විශාල අයිස් ස්ඵටික සෑදිය හැකි බැවින් නිසි ශීත ගබඩා තත්ත්වයක් පවත්වා ගන්න.
                    """.strip();

            // =========================================
            // EXISTING: STORAGE
            // =========================================

            case ICE_CREAM_STORAGE ->

                    """
                    අයිස්ක්‍රීම් නිවසේ අධිශීතකරණයක ගබඩා කළ යුතුය.

                    • නිෂ්පාදන ඇසුරුමේ සඳහන් ගබඩා උපදෙස් අනුගමනය කරන්න.
                    • ඇසුරුම හොඳින් වසා තබන්න.
                    • අනවශ්‍ය ලෙස උණුසුම් පරිසරයට නිරාවරණය නොකරන්න.
                    • පිළිගැන්වීමෙන් පසු ඉතිරි ශීත කළ අයිස්ක්‍රීම් ඉක්මනින් අධිශීතකරණයට නැවත දමන්න.
                    • නිතර උෂ්ණත්වය වෙනස් වීම වළක්වන්න.

                    අදාළ නිෂ්පාදකයාගේ ගබඩා සහ භාවිත උපදෙස් අනුගමනය කිරීම වැදගත් වේ.
                    """.strip();

            // =========================================
            // EXISTING: TEXTURE
            // =========================================

            case ICE_CREAM_TEXTURE ->

                    """
                    අයිස්ක්‍රීම්වල මෘදු සහ සිනිඳු ස්වභාවය පහත කරුණු මත රඳා පවතී:

                    • අයිස් ස්ඵටිකවල ප්‍රමාණය.
                    • මිශ්‍රණයට එක්වන වාතය.
                    • මේදය, සීනි සහ ජල ප්‍රමාණය.
                    • මිශ්‍රණය ශීත කරන ආකාරය.
                    • ගබඩා උෂ්ණත්වය.

                    කුඩා අයිස් ස්ඵටික සහ සමබර මිශ්‍රණ ව්‍යුහයක් සාමාන්‍යයෙන් වඩාත් මෘදු අයිස්ක්‍රීම් වයනයක් ලබා දෙයි.
                    """.strip();

            // =========================================
            // EXISTING: MELTING VS FREEZING
            // =========================================

            case MELTING_VS_FREEZING ->

                    """
                    දිය වීම සහ මිදීම එකිනෙකට ප්‍රතිවිරුද්ධ භෞතික වෙනස්කම් වේ.

                    දිය වීම:
                    • ඝන තත්ත්වයෙන් ද්‍රව තත්ත්වයට පත් වීම.
                    • තාපය අවශෝෂණය වේ.
                    • උදාහරණය: අයිස් දිය වී ජලය බවට පත් වීම.

                    මිදීම:
                    • ද්‍රව තත්ත්වයෙන් ඝන තත්ත්වයට පත් වීම.
                    • ද්‍රව්‍යයෙන් තාපය ඉවත් වේ.
                    • උදාහරණය: ජලය අයිස් බවට පත් වීම.
                    """.strip();

            // =========================================
            // NEW: WHY MILK IS WHITE
            // =========================================

            case MILK_WHITE ->

                    """
                    කිරි සුදු පැහැයෙන් පෙනීමට ප්‍රධාන හේතුව එහි අඩංගු ඉතා කුඩා මේද බිඳිති සහ ප්‍රෝටීන් අංශු මඟින් ආලෝකය විසිරවීමයි.

                    කැසීන් ප්‍රෝටීනවලින් සෑදුණු කුඩා අංශු සහ මේද බිඳිති දෘශ්‍ය ආලෝකයේ විවිධ තරංග ආයාම විසිරවයි.

                    එම නිසා කිරි අපට සුදු පැහැයෙන් පෙනේ.

                    කිරිවල මේද ප්‍රමාණය සහ ස්වාභාවික වර්ණක අනුව එහි පැහැය සුළු වශයෙන් වෙනස් විය හැකිය.
                    """.strip();

            // =========================================
            // NEW: SUGAR FREEZING POINT
            // =========================================

            case SUGAR_FREEZING_POINT ->

                    """
                    සීනි ජලයේ දිය වූ විට ජලයේ හිමාංකය පහළ යයි. මෙම සංසිද්ධිය හිමාංක අවපාතනය ලෙස හැඳින්වේ.

                    සාමාන්‍ය වායුගෝලීය පීඩනය යටතේ පිරිසිදු ජලයේ හිමාංකය ආසන්න වශයෙන් 0°C වේ.

                    දිය වූ සීනි අණු නිසා ද්‍රාවණයේ සමතුලිත හිමාංකය පහළ යන අතර එය මිදීමට වඩා අඩු උෂ්ණත්වයක් අවශ්‍ය වේ.

                    අයිස්ක්‍රීම්වල සීනි මඟින් ශීත කළ තත්ත්වයේදී ජලයෙන් කොටසක් නොමිදී පවත්වා ගැනීමට සහ මෘදු වයනයක් ලබා ගැනීමට උපකාරී වේ.

                    හිමාංකය පහළ යන ප්‍රමාණය සීනි වර්ගය සහ සාන්ද්‍රණය මත රඳා පවතී.
                    """.strip();

            // =========================================
            // NEW: SALT FREEZING POINT
            // =========================================

            case SALT_FREEZING_POINT ->

                    """
                    ලුණු ජලයේ දිය වූ විට එහි හිමාංකය පහළ යයි.

                    සාමාන්‍ය ලුණු ජලයේ දිය වීමේදී සෝඩියම් සහ ක්ලෝරයිඩ් අයන බවට වෙන් වේ.

                    මෙම දිය වූ අංශු නිසා ලුණු ද්‍රාවණය මිදීමට පිරිසිදු ජලයට වඩා අඩු උෂ්ණත්වයක් අවශ්‍ය වේ.

                    සාම්ප්‍රදායික අයිස්ක්‍රීම් නිෂ්පාදන ක්‍රමවලදී අයිස්ක්‍රීම් බඳුනෙන් පිටත අයිස් සහ ලුණු මිශ්‍රණයක් භාවිතා කර අයිස්ක්‍රීම් මිශ්‍රණයෙන් තාපය ඉවත් කළ හැකිය.

                    එම සිසිලන මිශ්‍රණයේ ලුණු අයිස්ක්‍රීම්වලට ඇතුළත් කිරීම අවශ්‍ය නොවේ.
                    """.strip();

            // =========================================
            // NEW: SUGAR AND SALT FREEZING POINT
            // =========================================

            case SUGAR_AND_SALT_FREEZING_POINT ->

                    """
                    සීනි සහ ලුණු යන දෙකම ජලයේ දිය වීමෙන් ජලයේ හිමාංකය පහළ යයි.

                    සීනි සාමාන්‍යයෙන් දිය වූ අණු ලෙස පවතින අතර ලුණු සෝඩියම් සහ ක්ලෝරයිඩ් අයන බවට වෙන් වේ.

                    හිමාංකය පහළ යන ප්‍රමාණය දිය වූ අංශු ගණන, සාන්ද්‍රණය සහ ද්‍රාවණයේ ගුණ මත රඳා පවතී.

                    අයිස්ක්‍රීම්වල සීනි පැණි රසය සහ මෘදු වයනය පාලනය කිරීමට උපකාරී වේ. අයිස් සහ ලුණු මිශ්‍රණයක් බාහිර සිසිලන ක්‍රමයක් ලෙස ද භාවිතා කළ හැකිය.
                    """.strip();

            // =========================================
            // NEW: CHURNING
            // =========================================

            case ICE_CREAM_CHURNING ->

                    """
                    අයිස්ක්‍රීම් මිශ්‍රණය ශීත කරන අතරතුර අඛණ්ඩව කලවම් කිරීම churning ලෙස හැඳින්වේ.

                    මෙහි ප්‍රධාන අරමුණු වන්නේ:

                    • අයිස්ක්‍රීම් මිශ්‍රණයට වාතය එක් කිරීම.
                    • අයිස් ස්ඵටිකවල ප්‍රමාණය පාලනය කිරීම.
                    • මිශ්‍රණය ඒකාකාරව ශීත කිරීම.
                    • මෘදු සහ සිනිඳු වයනයක් ලබා ගැනීම.

                    නිසි ශීත කිරීම සහ කලවම් කිරීම මඟින් කුඩා අයිස් ස්ඵටික සහ සමබර මිශ්‍රණ ව්‍යුහයක් ලබා ගත හැකිය.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM VS SORBET
            // =========================================

            case ICE_CREAM_VS_SORBET ->

                    """
                    අයිස්ක්‍රීම් සහ සෝබේ යන දෙකම ශීත කළ අතුරුපස වේ. නමුත් ඒවායේ අමුද්‍රව්‍ය සහ වයනය වෙනස් වේ.

                    අයිස්ක්‍රීම්:
                    • සාම්ප්‍රදායික අයිස්ක්‍රීම්වල කිරි, ක්‍රීම් සහ සීනි වැනි අමුද්‍රව්‍ය අඩංගු වේ.
                    • මේදය සහ වාතය නිසා ක්‍රීම් සහිත මෘදු වයනයක් ලැබේ.

                    සෝබේ:
                    • සාමාන්‍යයෙන් පලතුරු යුෂ හෝ පලතුරු පල්පය, ජලය සහ සීනි භාවිතා කර සාදයි.
                    • සාමාන්‍යයෙන් කිරි අඩංගු නොවේ.
                    • පලතුරු රසය ප්‍රධාන වන සැහැල්ලු වයනයක් ඇත.

                    නිශ්චිත නිෂ්පාදනයක අමුද්‍රව්‍ය සහ අසාත්මිකතා පිළිබඳ තොරතුරු ඇසුරුමෙන් තහවුරු කර ගන්න.
                    """.strip();

            // =========================================
            // NEW: AIR IN ICE CREAM
            // =========================================

            case ICE_CREAM_AIR ->

                    """
                    අයිස්ක්‍රීම් ශීත කර කලවම් කරන අතරතුර එයට වාතය එක් වේ.

                    වාතය එක් කිරීමේ ප්‍රධාන කාර්යයන්:

                    • අයිස්ක්‍රීම් මිශ්‍රණයේ පරිමාව වැඩි කිරීම.
                    • ඝනත්වය අඩු කිරීම.
                    • සැහැල්ලු සහ මෘදු වයනයක් ලබා දීම.
                    • තද බව සහ දිය වීමේ ස්වභාවයට බලපෑම් කිරීම.

                    මුල් මිශ්‍රණයේ පරිමාවට සාපේක්ෂව අයිස්ක්‍රීම් පරිමාව වැඩි වීම overrun ලෙස ප්‍රකාශ කළ හැකිය.

                    සුදුසු වාත ප්‍රමාණය අදාළ අයිස්ක්‍රීම් වර්ගය සහ නිෂ්පාදන ක්‍රමය මත රඳා පවතී.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM COLOURS
            // =========================================

            case ICE_CREAM_COLOURS ->

                    """
                    විවිධ අයිස්ක්‍රීම් රසවල වර්ණ වෙනස් වන්නේ ඒවා නිෂ්පාදනය කිරීමට භාවිතා කරන අමුද්‍රව්‍ය සහ වර්ණක නිසාය.

                    උදාහරණ:

                    • චොකලට් අයිස්ක්‍රීම්වල කොකෝවා අමුද්‍රව්‍ය නිසා දුඹුරු පැහැයක් ඇති විය හැකිය.
                    • පලතුරු අයිස්ක්‍රීම්වල ස්වාභාවික පලතුරු වර්ණක තිබිය හැකිය.
                    • වැනිලා අයිස්ක්‍රීම් සුදු, ක්‍රීම් හෝ ලා කහ පැහැයක් ගත හැකිය.

                    සමහර නිෂ්පාදන සඳහා අවසර ලත් ආහාර වර්ණක ද භාවිතා කළ හැකිය.

                    වර්ණය පමණක් සලකා නිශ්චිත නිෂ්පාදනයක අමුද්‍රව්‍ය හෝ රසය තහවුරු කළ නොහැක.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM STABILIZERS
            // =========================================

            case ICE_CREAM_STABILIZERS ->

                    """
                    ස්ථායීකාරක යනු අයිස්ක්‍රීම්වල වයනය සහ ව්‍යුහය පවත්වා ගැනීමට උපකාරී වන අමුද්‍රව්‍ය වේ.

                    ඒවායේ ප්‍රධාන කාර්යයන්:

                    • මිශ්‍රණයේ දුස්ස්‍රාවිතාව වැඩි කිරීම.
                    • ජලයේ චලනය පාලනය කිරීමට උපකාර කිරීම.
                    • ශීත ගබඩා කාලයේ අයිස් ස්ඵටික විශාල වීම මන්දගාමී කිරීම.
                    • උෂ්ණත්ව වෙනස්වීම් නිසා ඇතිවන වයන වෙනස්කම් අඩු කිරීම.
                    • අයිස්ක්‍රීම් දිය වීමේ ස්වභාවයට බලපෑම් කිරීම.

                    ස්ථායීකාරක භාවිතය නිසි ශීත ගබඩා කිරීම හෝ ආහාර සනීපාරක්ෂාව වෙනුවට භාවිතා කළ නොහැක.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM EMULSIFIERS
            // =========================================

            case ICE_CREAM_EMULSIFIERS ->

                    """
                    ඉමල්සිෆයර් යනු අයිස්ක්‍රීම් මිශ්‍රණයේ මේදය සහ ජලය අතර අන්තර්ක්‍රියා පාලනය කිරීමට උපකාරී වන අමුද්‍රව්‍ය වේ.

                    අයිස්ක්‍රීම් ශීත කර කලවම් කරන විට මේද බිඳිති අර්ධ වශයෙන් එකට සම්බන්ධ වී සුදුසු ශීත ව්‍යුහයක් සෑදීමට ඒවා උපකාරී වේ.

                    ප්‍රධාන කාර්යයන්:

                    • සුදුසු මේද ව්‍යුහයක් ඇති කිරීම.
                    • වායු බුබුළු ස්ථායී කිරීමට උපකාර කිරීම.
                    • මෘදු සහ සිනිඳු වයනයක් ලබා දීම.
                    • හැඩය සහ දිය වීමේ ස්වභාවයට බලපෑම් කිරීම.

                    ඉමල්සිෆයර් සහ ස්ථායීකාරකවල කාර්යයන් එකිනෙකට වෙනස් නමුත් එකිනෙකට අනුපූරක වේ.
                    """.strip();

            // =========================================
            // NEW: FUNCTION OF SUGAR
            // =========================================

            case ICE_CREAM_SUGAR ->

                    """
                    අයිස්ක්‍රීම්වල සීනි ප්‍රධාන කාර්යයන් කිහිපයක් ඉටු කරයි.

                    • පැණි රසය සහ රසවල සමබරතාව ලබා දීම.
                    • මිශ්‍රණයේ හිමාංකය පහළ දැමීම.
                    • ශීත කළ තත්ත්වයේදී ජලයෙන් කොටසක් නොමිදී පවත්වා ගැනීමට උපකාර කිරීම.
                    • අයිස්ක්‍රීම්වල මෘදු බව සහ හැන්දකින් ගැනීමේ පහසුව පාලනය කිරීම.
                    • මිශ්‍රණයේ මුළු ඝන ද්‍රව්‍ය ප්‍රමාණයට දායක වීම.

                    සීනි අඩු වීමෙන් අයිස්ක්‍රීම් වඩා තද විය හැකි අතර අධික සීනි ප්‍රමාණයක් නිසා එය අවශ්‍ය ප්‍රමාණයට වඩා මෘදු විය හැකිය.

                    සුදුසු ප්‍රමාණය භාවිතා කරන සීනි වර්ගය සහ අනෙකුත් අමුද්‍රව්‍ය මත රඳා පවතී.
                    """.strip();
        };
    }

    // =====================================================
    // TAMIL KNOWLEDGE RESPONSES
    // =====================================================

    private String tamilResponse(KnowledgeTopic topic) {

        return switch (topic) {

            // =========================================
            // EXISTING: ICE CREAM MELTING
            // =========================================

            case ICE_CREAM_MELTING ->

                    """
                    ஐஸ்கிரீம் சுற்றுப்புறத்திலிருந்து வெப்பத்தை உறிஞ்சுவதால் உருகுகிறது.

                    ஐஸ்கிரீமில் நீர், கொழுப்பு, சர்க்கரை, காற்று மற்றும் பிற மூலப்பொருட்கள் உள்ளன.

                    வெப்பநிலை அதிகரிக்கும்போது பனிப்படிகங்கள் படிப்படியாக உருகி, ஐஸ்கிரீம் மென்மையாகிறது. பின்னர் அதன் வடிவத்தை இழந்து திரவத் தன்மையை அடைகிறது.

                    அனைத்து ஐஸ்கிரீம் வகைகளுக்கும் ஒரே உருகுநிலை கிடையாது. அது மூலப்பொருட்கள் மற்றும் சுற்றுப்புற வெப்பநிலையைப் பொறுத்தது.
                    """.strip();

            // =========================================
            // EXISTING: PREPARATION
            // =========================================

            case ICE_CREAM_PREPARATION ->

                    """
                    ஐஸ்கிரீம் பொதுவாகப் பின்வரும் முறையில் தயாரிக்கப்படுகிறது:

                    1. பால், கிரீம், சர்க்கரை மற்றும் சுவையூட்டும் பொருட்களைக் கலத்தல்.

                    2. வணிக உற்பத்தியில் கலவையைப் பாஸ்சுரைஸ் செய்து ஒரே சீராக்குதல்.

                    3. கலவையைக் குளிர்வித்து சிறிது காலம் வைத்திருத்தல்.

                    4. காற்றைச் சேர்த்துக் கலக்கும்போது கலவையை உறைய வைத்தல்.

                    5. ஐஸ்கிரீமைப் பொதி செய்து உறைநிலையில் கடினப்படுத்துதல்.

                    இது பொதுவான ஐஸ்கிரீம் தயாரிப்பு விளக்கமாகும். Seventeen Ice Cream நிறுவனத்தின் குறிப்பிட்ட செய்முறை அல்ல.
                    """.strip();

            // =========================================
            // EXISTING: KEEP FROZEN
            // =========================================

            case ICE_CREAM_KEEP_FROZEN ->

                    """
                    ஐஸ்கிரீமின் வடிவம், மென்மை மற்றும் தரத்தைப் பராமரிக்க அதனை உறைநிலையில் வைத்திருக்க வேண்டும்.

                    வெப்பநிலை அதிகரிக்கும்போது பனிப்படிகங்கள் உருகத் தொடங்கும்.

                    மீண்டும் மீண்டும் உருகுவதும் உறைவதும் பெரிய பனிப்படிகங்களை உருவாக்கி அதன் மென்மையான தன்மையை மாற்றக்கூடும்.

                    தயாரிப்புப் பொதியில் குறிப்பிடப்பட்டுள்ள சேமிப்பு வழிமுறைகளின்படி உறைவிப்பானில் வைத்திருக்கவும்.
                    """.strip();

            // =========================================
            // EXISTING: WATER MELTING
            // =========================================

            case WATER_MELTING ->

                    """
                    உறைந்த நீர் திட நிலையிலிருந்து திரவ நிலைக்கு மாறும் செயல்முறை உருகுதல் எனப்படுகிறது.

                    பனிக்கட்டி வெப்ப ஆற்றலை உறிஞ்சி திரவ நீராக மாறுகிறது.

                    சாதாரண வளிமண்டல அழுத்தத்தில் தூய பனிக்கட்டி சுமார் 0°C வெப்பநிலையில் உருகுகிறது.

                    நீரின் வேதியியல் அமைப்பு மாறாததால் இது ஒரு இயற்பியல் மாற்றமாகும்.

                    உறைதல் என்பது உருகுதலுக்கு எதிரான செயல்முறையாகும்.
                    """.strip();

            // =========================================
            // EXISTING: WATER FREEZING
            // =========================================

            case WATER_FREEZING ->

                    """
                    நீரிலிருந்து போதுமான வெப்பம் அகற்றப்படும்போது அதன் மூலக்கூறுகள் திடமான பனிக்கட்டி அமைப்பை உருவாக்குகின்றன.

                    இந்தச் செயல்முறை உறைதல் எனப்படுகிறது.

                    சாதாரண வளிமண்டல அழுத்தத்தில் தூய நீரின் சமநிலை உறைநிலை சுமார் 0°C ஆகும்.

                    இதில் நீர் திரவ நிலையிலிருந்து திட நிலைக்கு மாறுகிறது. அதன் வேதியியல் அமைப்பு மாறுவதில்லை.
                    """.strip();

            // =========================================
            // EXISTING: ICE CRYSTALS
            // =========================================

            case ICE_CRYSTAL_FORMATION ->

                    """
                    ஐஸ்கிரீம் கலவையில் உள்ள நீரின் ஒரு பகுதி உறைவதால் பனிப்படிகங்கள் உருவாகின்றன.

                    கட்டுப்படுத்தப்பட்ட உறைதல் மற்றும் கலக்குதல் மூலம் சிறிய பனிப்படிகங்களை உருவாக்க முடியும்.

                    சிறிய பனிப்படிகங்கள் ஐஸ்கிரீமின் மென்மையான தன்மைக்கு உதவுகின்றன.

                    வெப்பநிலை அடிக்கடி மாறும்போது பெரிய பனிப்படிகங்கள் உருவாகக்கூடும். எனவே சீரான உறைநிலைச் சேமிப்பு முக்கியமானது.
                    """.strip();

            // =========================================
            // EXISTING: STORAGE
            // =========================================

            case ICE_CREAM_STORAGE ->

                    """
                    வீட்டில் ஐஸ்கிரீமை உறைவிப்பானில் சேமிக்க வேண்டும்.

                    • தயாரிப்புப் பொதியில் உள்ள சேமிப்பு வழிமுறைகளைப் பின்பற்றவும்.
                    • கொள்கலனை நன்றாக மூடி வைக்கவும்.
                    • தேவையில்லாமல் வெப்பமான சூழலில் வைக்க வேண்டாம்.
                    • பரிமாறிய பின்னர் மீதமுள்ள உறைந்த ஐஸ்கிரீமை விரைவாக உறைவிப்பானில் வைக்கவும்.
                    • அடிக்கடி வெப்பநிலை மாறுவதைத் தவிர்க்கவும்.

                    குறிப்பிட்ட தயாரிப்பிற்கான உற்பத்தியாளரின் சேமிப்பு வழிமுறைகளைப் பின்பற்றுவது முக்கியமானது.
                    """.strip();

            // =========================================
            // EXISTING: TEXTURE
            // =========================================

            case ICE_CREAM_TEXTURE ->

                    """
                    ஐஸ்கிரீமின் மென்மையான தன்மை பல காரணிகளைப் பொறுத்தது:

                    • பனிப்படிகங்களின் அளவு.
                    • கலவையில் சேர்க்கப்படும் காற்றின் அளவு.
                    • கொழுப்பு, சர்க்கரை மற்றும் நீரின் அளவு.
                    • உறைய வைக்கும் முறை.
                    • சேமிப்பு வெப்பநிலை.

                    சிறிய பனிப்படிகங்களும் சீரான கலவை அமைப்பும் பொதுவாக ஐஸ்கிரீமிற்கு மென்மையான தன்மையை வழங்குகின்றன.
                    """.strip();

            // =========================================
            // EXISTING: MELTING VS FREEZING
            // =========================================

            case MELTING_VS_FREEZING ->

                    """
                    உருகுதல் மற்றும் உறைதல் ஆகியவை ஒன்றுக்கொன்று எதிரான இயற்பியல் மாற்றங்கள்.

                    உருகுதல்:
                    • திட நிலையிலிருந்து திரவ நிலைக்கு மாறுதல்.
                    • வெப்பத்தை உறிஞ்சுதல்.
                    • உதாரணம்: பனிக்கட்டி நீராக மாறுதல்.

                    உறைதல்:
                    • திரவ நிலையிலிருந்து திட நிலைக்கு மாறுதல்.
                    • வெப்பம் அகற்றப்படுதல்.
                    • உதாரணம்: நீர் பனிக்கட்டியாக மாறுதல்.
                    """.strip();

            // =========================================
            // NEW: WHY MILK IS WHITE
            // =========================================

            case MILK_WHITE ->

                    """
                    பாலில் உள்ள சிறிய கொழுப்புத் துளிகளும் புரதத் துகள்களும் ஒளியைச் சிதறடிப்பதால் பால் வெள்ளை நிறத்தில் தோன்றுகிறது.

                    குறிப்பாக கேசீன் புரதத் துகள்களும் கொழுப்புத் துளிகளும் கண்ணுக்குத் தெரியும் ஒளியின் பல்வேறு அலைநீளங்களை வெவ்வேறு திசைகளில் சிதறடிக்கின்றன.

                    இதனால் பால் வெள்ளையாகத் தெரிகிறது.

                    பாலில் உள்ள கொழுப்பின் அளவு மற்றும் இயற்கையான நிறமிகளைப் பொறுத்து அதன் நிறம் சற்று மாறுபடலாம்.
                    """.strip();

            // =========================================
            // NEW: SUGAR FREEZING POINT
            // =========================================

            case SUGAR_FREEZING_POINT ->

                    """
                    சர்க்கரை நீரில் கரையும்போது நீரின் உறைநிலை குறைகிறது. இந்த நிகழ்வு உறைநிலைத் தாழ்வு எனப்படுகிறது.

                    சாதாரண வளிமண்டல அழுத்தத்தில் தூய நீரின் உறைநிலை சுமார் 0°C ஆகும்.

                    சர்க்கரை கரைந்த நீர் உறைவதற்கு தூய நீரைவிடக் குறைந்த வெப்பநிலை தேவைப்படுகிறது.

                    ஐஸ்கிரீமில் சர்க்கரை சேர்ப்பதால் உறைந்த நிலையில் நீரின் ஒரு பகுதி உறையாமல் இருக்க உதவுகிறது. இதனால் ஐஸ்கிரீமின் மென்மையும் எளிதாக எடுத்துப் பரிமாறும் தன்மையும் மேம்படுகின்றன.

                    உறைநிலை குறையும் அளவு சர்க்கரையின் வகை மற்றும் செறிவைப் பொறுத்தது.
                    """.strip();

            // =========================================
            // NEW: SALT FREEZING POINT
            // =========================================

            case SALT_FREEZING_POINT ->

                    """
                    உப்பு நீரில் கரையும்போது நீரின் உறைநிலை குறைகிறது.

                    சாதாரண உப்பு நீரில் கரைந்து சோடியம் மற்றும் குளோரைடு அயன்களாகப் பிரிகிறது.

                    இதனால் உப்பு கலந்த நீர் தூய நீரைவிடக் குறைந்த வெப்பநிலையில் உறையத் தொடங்குகிறது.

                    பாரம்பரிய ஐஸ்கிரீம் தயாரிப்பு முறையில் ஐஸ்கிரீம் கொள்கலனுக்கு வெளியே பனிக்கட்டிகளுடன் உப்பைக் கலந்து பயன்படுத்தலாம்.

                    இந்தக் கலவை ஐஸ்கிரீம் கலவையிலிருந்து வெப்பத்தை அகற்ற உதவுகிறது. வெளிப்புறக் குளிரூட்டல் கலவையில் உள்ள உப்பு ஐஸ்கிரீமில் சேர வேண்டிய அவசியமில்லை.
                    """.strip();

            // =========================================
            // NEW: SUGAR AND SALT
            // =========================================

            case SUGAR_AND_SALT_FREEZING_POINT ->

                    """
                    சர்க்கரையும் உப்பும் நீரில் கரையும்போது அதன் உறைநிலையைக் குறைக்கின்றன.

                    சர்க்கரை பொதுவாகக் கரைந்த மூலக்கூறுகளாக இருக்கும். சாதாரண உப்பு சோடியம் மற்றும் குளோரைடு அயன்களாகப் பிரிகிறது.

                    உறைநிலை குறையும் அளவு கரைந்த துகள்களின் எண்ணிக்கை, செறிவு மற்றும் கரைசலின் பண்புகளைப் பொறுத்தது.

                    ஐஸ்கிரீமில் சர்க்கரை இனிப்புச் சுவையையும் உறைந்த அமைப்பையும் கட்டுப்படுத்த உதவுகிறது. பனிக்கட்டி மற்றும் உப்புக் கலவையை வெளிப்புறக் குளிரூட்டலுக்கும் பயன்படுத்தலாம்.
                    """.strip();

            // =========================================
            // NEW: CHURNING
            // =========================================

            case ICE_CREAM_CHURNING ->

                    """
                    ஐஸ்கிரீம் கலவையை உறைய வைக்கும்போது தொடர்ந்து கலக்குவது churning எனப்படுகிறது.

                    இதன் முக்கிய நோக்கங்கள்:

                    • கலவையில் காற்றைச் சேர்த்தல்.
                    • பனிப்படிகங்களின் அளவைக் கட்டுப்படுத்துதல்.
                    • கலவையைச் சீராக உறைய வைத்தல்.
                    • மென்மையான மற்றும் சீரான அமைப்பை உருவாக்குதல்.

                    கட்டுப்படுத்தப்பட்ட உறைதலும் கலக்குதலும் சிறிய பனிப்படிகங்களையும் மென்மையான ஐஸ்கிரீம் அமைப்பையும் உருவாக்க உதவுகின்றன.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM VS SORBET
            // =========================================

            case ICE_CREAM_VS_SORBET ->

                    """
                    ஐஸ்கிரீமும் சோர்பெட்டும் உறைந்த இனிப்பு வகைகள். ஆனால் அவற்றின் மூலப்பொருட்களும் அமைப்பும் பொதுவாக வேறுபடுகின்றன.

                    ஐஸ்கிரீம்:
                    • பாரம்பரிய ஐஸ்கிரீமில் பால், கிரீம் மற்றும் சர்க்கரை போன்ற பொருட்கள் உள்ளன.
                    • கொழுப்பும் சேர்க்கப்படும் காற்றும் மென்மையான அமைப்பை வழங்குகின்றன.

                    சோர்பெட்:
                    • பொதுவாகப் பழச்சாறு அல்லது பழக்கூழ், நீர் மற்றும் சர்க்கரை ஆகியவற்றைக் கொண்டு தயாரிக்கப்படுகிறது.
                    • பெரும்பாலும் பால் பொருட்கள் சேர்க்கப்படுவதில்லை.
                    • பழச்சுவை முக்கியமான இலகுவான உறைந்த அமைப்பைக் கொண்டுள்ளது.

                    குறிப்பிட்ட தயாரிப்பின் மூலப்பொருட்களையும் ஒவ்வாமை தொடர்பான தகவல்களையும் அதன் பொதியில் சரிபார்க்கவும்.
                    """.strip();

            // =========================================
            // NEW: ROLE OF AIR
            // =========================================

            case ICE_CREAM_AIR ->

                    """
                    ஐஸ்கிரீம் கலவையை உறைய வைத்துக் கலக்கும்போது அதில் காற்று சேர்க்கப்படுகிறது.

                    காற்றின் முக்கிய பணிகள்:

                    • கலவையின் பருமனை அதிகரித்தல்.
                    • அடர்த்தியைக் குறைத்தல்.
                    • இலகுவான மற்றும் மென்மையான அமைப்பை வழங்குதல்.
                    • கடினத்தன்மை மற்றும் உருகும் தன்மையில் தாக்கத்தை ஏற்படுத்துதல்.

                    ஆரம்பக் கலவையின் பருமனுடன் ஒப்பிடும்போது ஏற்படும் பருமன் அதிகரிப்பு overrun எனப்படுகிறது.

                    பொருத்தமான காற்றின் அளவு தயாரிப்பின் வகையையும் தயாரிப்பு முறையையும் பொறுத்தது.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM COLOURS
            // =========================================

            case ICE_CREAM_COLOURS ->

                    """
                    ஐஸ்கிரீம் வகைகளின் நிறம் அவற்றைத் தயாரிக்கப் பயன்படுத்தப்படும் மூலப்பொருட்களையும் நிறமிகளையும் பொறுத்தது.

                    உதாரணங்கள்:

                    • கோகோ பொருட்கள் காரணமாகச் சாக்லேட் ஐஸ்கிரீம் பழுப்பு நிறத்தில் இருக்கலாம்.
                    • பழ வகைகளில் இயற்கையான பழ நிறமிகள் இருக்கலாம்.
                    • வெண்ணிலா ஐஸ்கிரீம் வெள்ளை, கிரீம் அல்லது இளமஞ்சள் நிறத்தில் இருக்கலாம்.

                    சில தயாரிப்புகளில் அனுமதிக்கப்பட்ட உணவு நிறமூட்டிகளும் பயன்படுத்தப்படலாம்.

                    நிறத்தை மட்டும் வைத்து ஒரு குறிப்பிட்ட தயாரிப்பின் மூலப்பொருட்களையோ சுவையையோ உறுதிப்படுத்த முடியாது.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM STABILIZERS
            // =========================================

            case ICE_CREAM_STABILIZERS ->

                    """
                    நிலைப்படுத்திகள் ஐஸ்கிரீமின் அமைப்பையும் மென்மையையும் பராமரிக்க உதவும் மூலப்பொருட்களாகும்.

                    அவற்றின் முக்கிய பணிகள்:

                    • கலவையின் பாகுத்தன்மையை அதிகரித்தல்.
                    • நீரின் இயக்கத்தைக் கட்டுப்படுத்த உதவுதல்.
                    • உறைநிலைச் சேமிப்பின்போது பனிப்படிகங்களின் வளர்ச்சியை மெதுவாக்குதல்.
                    • வெப்பநிலை மாற்றங்களால் ஏற்படும் விரும்பத்தகாத அமைப்பு மாற்றங்களைக் குறைத்தல்.
                    • உருகும் தன்மையில் தாக்கத்தை ஏற்படுத்துதல்.

                    நிலைப்படுத்திகள் சரியான உறைநிலைச் சேமிப்பிற்கோ உணவுச் சுகாதாரத்திற்கோ மாற்றாக அமையாது.
                    """.strip();

            // =========================================
            // NEW: ICE CREAM EMULSIFIERS
            // =========================================

            case ICE_CREAM_EMULSIFIERS ->

                    """
                    குழம்பாக்கிகள் ஐஸ்கிரீம் கலவையில் உள்ள கொழுப்பிற்கும் நீருக்கும் இடையிலான தொடர்பைக் கட்டுப்படுத்த உதவும் பொருட்களாகும்.

                    உறைய வைக்கும் மற்றும் கலக்கும் செயல்முறையின்போது கொழுப்புத் துளிகள் பகுதியளவில் ஒன்றிணைந்து பொருத்தமான அமைப்பை உருவாக்க இவை உதவுகின்றன.

                    அவற்றின் முக்கிய பணிகள்:

                    • பொருத்தமான கொழுப்பு அமைப்பை உருவாக்குதல்.
                    • காற்றுக் குமிழ்களை நிலைப்படுத்த உதவுதல்.
                    • மென்மையான உணர்வை வழங்குதல்.
                    • வடிவத்தைத் தக்கவைத்தல் மற்றும் உருகும் தன்மையில் தாக்கத்தை ஏற்படுத்துதல்.

                    குழம்பாக்கிகளும் நிலைப்படுத்திகளும் வெவ்வேறு ஆனால் ஒன்றுக்கொன்று துணைபுரியும் பணிகளைச் செய்கின்றன.
                    """.strip();

            // =========================================
            // NEW: FUNCTION OF SUGAR
            // =========================================

            case ICE_CREAM_SUGAR ->

                    """
                    ஐஸ்கிரீமில் சர்க்கரை இனிப்புச் சுவையை வழங்குவது மட்டுமல்லாமல் பல முக்கிய பணிகளையும் செய்கிறது.

                    • இனிப்புச் சுவையையும் சுவைகளின் சமநிலையையும் வழங்குதல்.
                    • கலவையின் உறைநிலையைக் குறைத்தல்.
                    • உறைந்த நிலையில் நீரின் ஒரு பகுதி உறையாமல் இருக்க உதவுதல்.
                    • மென்மை மற்றும் எளிதாக எடுத்துப் பரிமாறும் தன்மையைக் கட்டுப்படுத்துதல்.
                    • கலவையின் மொத்தத் திடப்பொருள் அளவிற்குப் பங்களித்தல்.

                    குறைவான சர்க்கரை ஐஸ்கிரீமை அதிகக் கடினமாக்கலாம். அதிகமான சர்க்கரை தேவைக்கு அதிகமான மென்மையை ஏற்படுத்தலாம்.

                    பொருத்தமான அளவு சர்க்கரையின் வகையையும் ஏனைய மூலப்பொருட்களையும் பொறுத்தது.
                    """.strip();
        };
    }

    // =====================================================
    // NEW: CREATIVE REQUEST DETECTION
    //
    // This is a defensive knowledge-service guard.
    //
    // The main intent detection remains controlled
    // by ChatbotIntentService.
    //
    // Does not generate creative text.
    // =====================================================

    private boolean isCreativeRequest(String text) {

        if (
                text == null ||
                text.isBlank()
        ) {

            return false;
        }

        boolean englishAction =
                CREATIVE_ACTION_PATTERN
                        .matcher(text)
                        .find();

        boolean englishFormat =
                CREATIVE_FORMAT_PATTERN
                        .matcher(text)
                        .find();

        boolean sinhalaAction =
                containsAnySubstring(
                        text,
                        "ලියන්න",
                        "ලියා දෙන්න",
                        "ලියලා දෙන්න",
                        "නිර්මාණය කරන්න",
                        "නිර්මාණය කර දෙන්න",
                        "කියන්න",
                        "කියලා දෙන්න",
                        "යෝජනා කරන්න"
                );

        boolean sinhalaFormat =
                containsAnySubstring(
                        text,
                        "ආදර්ශ පාඨ",
                        "ප්‍රචාරක පාඨ",
                        "ප්රචාරක පාඨ",
                        "නිර්මාණාත්මක පාඨ",
                        "කවියක්",
                        "කෙටි කතාවක්",
                        "විහිළුවක්",
                        "දැන්වීමක්",
                        "සුබ පැතුම්",
                        "සමාජ මාධ්‍ය සටහන"
                );

        boolean tamilAction =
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

        boolean tamilFormat =
                containsAnySubstring(
                        text,
                        "விளம்பர வாசகம்",
                        "கவர்ச்சிகரமான வாசகம்",
                        "படைப்பாற்றல் வாசகம்",
                        "கவிதை",
                        "சிறுகதை",
                        "நகைச்சுவை",
                        "விளம்பரம்",
                        "வாழ்த்து செய்தி",
                        "சமூக ஊடக பதிவு"
                );

        boolean hasCreativeAction =
                englishAction
                        || sinhalaAction
                        || tamilAction;

        boolean hasCreativeFormat =
                englishFormat
                        || sinhalaFormat
                        || tamilFormat;

        return hasCreativeAction
                && hasCreativeFormat;
    }

    // =====================================================
    // BUSINESS AND COMPANY-SPECIFIC REQUEST PROTECTION
    //
    // Existing business-protection behavior retained.
    //
    // General knowledge must not be presented as
    // verified company-specific information.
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

        // =============================================
        // COMPANY-SPECIFIC INFORMATION
        // =============================================

        if (containsAny(
                businessText,
                "your ice cream",
                "your ice creams",
                "your products",
                "your ingredients",
                "your recipe",
                "your recipes",
                "your factory",
                "your production process",
                "your manufacturing process",
                "company recipe",
                "factory recipe",
                "secret recipe",
                "seventeen ice cream",
                "sathutu sina dairies",
                "how much",
                "how many",
                "how long",
                "how often"
        )) {

            return true;
        }

        // =============================================
        // SINHALA BUSINESS REQUESTS
        // =============================================

        if (containsAnySubstring(
                businessText,
                "මිල",
                "තොග",
                "ඇණවුම්",
                "ඇනවුම්",
                "ගෙවීම්",
                "ගෙවීම",
                "ඔබේ නිෂ්පාදන",
                "ඔබගේ නිෂ්පාදන",
                "ඔබේ අයිස්",
                "ඔබගේ අයිස්",
                "ඔබේ වට්ටෝරුව"
        )) {

            return true;
        }

        // =============================================
        // TAMIL BUSINESS REQUESTS
        // =============================================

        return containsAnySubstring(
                businessText,
                "விலை",
                "மொத்த விற்பனை",
                "ஆர்டர்",
                "கட்டணம்",
                "பணம் செலுத்த",
                "கிடைக்குமா",
                "உங்கள் தயாரிப்பு",
                "உங்கள் ஐஸ்கிரீம்",
                "உங்கள் செய்முறை"
        );
    }

    // =====================================================
    // RESOLVE RESPONSE LANGUAGE
    //
    // Existing supported language codes:
    //
    // en, en-LK, English
    // si, si-LK, Sinhala
    // ta, ta-LK, Tamil
    //
    // Unknown languages default to English.
    // =====================================================

    private ResponseLanguage resolveLanguage(String language) {

        if (
                language == null ||
                language.isBlank()
        ) {

            return ResponseLanguage.ENGLISH;
        }

        String normalized =
                language.trim()

                        .toLowerCase(Locale.ROOT)

                        .replace('_', '-');

        if (
                normalized.equals("si") ||

                normalized.startsWith("si-") ||

                normalized.equals("sinhala")
        ) {

            return ResponseLanguage.SINHALA;
        }

        if (
                normalized.equals("ta") ||

                normalized.startsWith("ta-") ||

                normalized.equals("tamil")
        ) {

            return ResponseLanguage.TAMIL;
        }

        return ResponseLanguage.ENGLISH;
    }

    // =====================================================
    // COMPLETE ENGLISH PHRASE MATCHING
    //
    // Uses Unicode-aware word boundaries.
    //
    // Prevents accidental matching of unrelated words.
    // =====================================================

    private boolean containsAny(
            String text,
            String... phrases
    ) {

        if (
                text == null ||

                text.isBlank() ||

                phrases == null
        ) {

            return false;
        }

        for (String phrase : phrases) {

            if (
                    phrase == null ||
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
    // LOCAL LANGUAGE SUBSTRING MATCHING
    //
    // Normalizes both the message and matching phrases
    // so common Sinhala joiner variations are handled
    // consistently.
    //
    // Supports selected Tamil and Sinhala grammatical
    // suffixes.
    // =====================================================

    private boolean containsAnySubstring(
            String text,
            String... phrases
    ) {

        if (
                text == null ||

                text.isBlank() ||

                phrases == null
        ) {

            return false;
        }

        for (String phrase : phrases) {

            String normalizedPhrase =
                    normalize(phrase);

            if (
                    !normalizedPhrase.isBlank()

                            && text.contains(normalizedPhrase)
            ) {

                return true;
            }
        }

        return false;
    }

    // =====================================================
    // NORMALIZE MESSAGE FOR MATCHING ONLY
    //
    // Original customer text and localized responses
    // remain unchanged.
    //
    // Hyphenated educational terms are normalized
    // for comparison.
    //
    // Examples:
    //
    // freezing-point -> freezing point
    // ice-cream      -> ice cream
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

                .replace('-', ' ')

                .replace('_', ' ')

                .replace("\u200B", "")

                .replace("\u200C", "")

                .replace("\u200D", "")

                .replace("\uFEFF", "")

                .replaceAll(
                        "[\\s\\p{Z}]+",
                        " "
                )

                .trim();
    }
}