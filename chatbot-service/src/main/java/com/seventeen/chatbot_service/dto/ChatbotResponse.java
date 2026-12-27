package com.seventeen.chatbot_service.dto;

import com.seventeen.chatbot_service.enums.ChatbotIntent;

import java.time.Instant;
import java.util.List;

// =====================================================
// CHATBOT RESPONSE DTO
//
// Main response structure returned from:
//
// POST /api/public/chatbot/message
//
// Supports hybrid processing:
//
// RULE_BASED
// OLLAMA
// FALLBACK
//
// Responses may contain verified product selections,
// frontend actions and suggested follow-up questions.
// =====================================================

public record ChatbotResponse(

        boolean success,

        String reply,

        ChatbotIntent intent,

        ResponseSource source,

        boolean aiUsed,

        boolean fallbackUsed,

        String model,

        OrderSelectionResponse orderSelection,

        List<ChatbotAction> actions,

        List<String> suggestedQuestions,

        Instant timestamp

) {

    // =====================================================
    // RESPONSE SOURCE
    //
    // Kept inside this DTO to avoid requiring
    // another separate Java file.
    // =====================================================

    public enum ResponseSource {

        RULE_BASED,

        OLLAMA,

        FALLBACK,

        ERROR
    }

    // =====================================================
    // VALIDATE AND NORMALIZE RESPONSE
    // =====================================================

    public ChatbotResponse {

        if (
                reply == null ||

                reply.isBlank()
        ) {

            throw new IllegalArgumentException(
                    "Chatbot reply must not be empty."
            );
        }

        reply = reply.trim();

        intent = intent == null

                ? ChatbotIntent.UNKNOWN

                : intent;

        source = source == null

                ? ResponseSource.RULE_BASED

                : source;

        // =============================================
        // DERIVE RESPONSE FLAGS FROM ACTUAL SOURCE
        //
        // These values describe the returned response,
        // not every processing attempt.
        // =============================================

        aiUsed =
                source == ResponseSource.OLLAMA;

        fallbackUsed =
                source == ResponseSource.FALLBACK;

        // =============================================
        // MODEL NAME ONLY FOR OLLAMA RESPONSES
        // =============================================

        if (aiUsed) {

            if (
                    model == null ||

                    model.isBlank()
            ) {

                throw new IllegalArgumentException(
                        "AI model name is required for an Ollama response."
                );
            }

            model = model.trim();

        } else {

            model = null;
        }

        // =============================================
        // NORMALIZE ACTION LIST
        // =============================================

        actions = actions == null

                ? List.of()

                : List.copyOf(actions);

        // =============================================
        // NORMALIZE SUGGESTED QUESTIONS
        // =============================================

        suggestedQuestions =
                suggestedQuestions == null

                        ? List.of()

                        : List.copyOf(
                                suggestedQuestions
                        );

        // =============================================
        // AUTOMATIC RESPONSE TIMESTAMP
        // =============================================

        timestamp = timestamp == null

                ? Instant.now()

                : timestamp;
    }

    // =====================================================
    // CREATE RULE-BASED RESPONSE
    //
    // Used for frequently asked questions,
    // greetings and standard business information.
    // =====================================================

    public static ChatbotResponse ruleBased(

            String reply,

            ChatbotIntent intent

    ) {

        return ruleBased(

                reply,

                intent,

                null,

                List.of(),

                List.of()
        );
    }

    // =====================================================
    // CREATE RULE-BASED RESPONSE WITH ACTIONS
    // AND OPTIONAL VERIFIED ORDER SELECTION
    // =====================================================

    public static ChatbotResponse ruleBased(

            String reply,

            ChatbotIntent intent,

            OrderSelectionResponse orderSelection,

            List<ChatbotAction> actions,

            List<String> suggestedQuestions

    ) {

        return new ChatbotResponse(

                true,

                reply,

                intent,

                ResponseSource.RULE_BASED,

                false,

                false,

                null,

                orderSelection,

                actions,

                suggestedQuestions,

                Instant.now()
        );
    }

    // =====================================================
    // CREATE OLLAMA AI RESPONSE
    //
    // Used when natural language assistance
    // is required.
    // =====================================================

    public static ChatbotResponse ai(

            String reply,

            ChatbotIntent intent,

            String model

    ) {

        return new ChatbotResponse(

                true,

                reply,

                intent,

                ResponseSource.OLLAMA,

                true,

                false,

                model,

                null,

                List.of(),

                List.of(),

                Instant.now()
        );
    }

    // =====================================================
    // CREATE OLLAMA RESPONSE WITH VERIFIED SELECTION
    //
    // AI-extracted products and quantities must
    // be independently validated before calling
    // this factory method.
    // =====================================================

    public static ChatbotResponse ai(

            String reply,

            ChatbotIntent intent,

            String model,

            OrderSelectionResponse orderSelection,

            List<ChatbotAction> actions,

            List<String> suggestedQuestions

    ) {

        return new ChatbotResponse(

                true,

                reply,

                intent,

                ResponseSource.OLLAMA,

                true,

                false,

                model,

                orderSelection,

                actions,

                suggestedQuestions,

                Instant.now()
        );
    }

    // =====================================================
    // CREATE SUCCESSFUL ORDER SELECTION RESPONSE
    //
    // Returns a verified selection with navigation
    // and cart confirmation actions.
    //
    // No shopping cart modification is performed
    // by this factory method.
    // =====================================================

    public static ChatbotResponse orderSelection(

            String reply,

            ChatbotIntent intent,

            OrderSelectionResponse selection

    ) {

        if (
                selection == null ||

                !selection.valid() ||

                selection.items().isEmpty()
        ) {

            throw new IllegalArgumentException(
                    "A valid order selection is required."
            );
        }

        return new ChatbotResponse(

                true,

                reply,

                intent,

                ResponseSource.RULE_BASED,

                false,

                false,

                null,

                selection,

                List.of(

                        ChatbotAction.addToCart(
                                selection.items()
                        ),

                        ChatbotAction.viewCart()
                ),

                List.of(

                        "What is the wholesale minimum quantity?",

                        "What payment methods are available?",

                        "How do I complete my order?"
                ),

                Instant.now()
        );
    }

    // =====================================================
    // CREATE RULE-BASED FALLBACK RESPONSE
    //
    // Used when:
    //
    // - Ollama is unavailable.
    // - AI request timed out.
    // - AI processing is busy.
    // - AI response could not be validated.
    // =====================================================

    public static ChatbotResponse fallback(

            String reply,

            ChatbotIntent intent

    ) {

        return new ChatbotResponse(

                true,

                reply,

                intent,

                ResponseSource.FALLBACK,

                false,

                true,

                null,

                null,

                List.of(

                        ChatbotAction.browseFlavours(),

                        ChatbotAction.howToOrder()
                ),

                List.of(

                        "Show me available ice cream products.",

                        "How do I place a wholesale order?",

                        "What payment methods are available?"
                ),

                Instant.now()
        );
    }

    // =====================================================
    // CREATE ERROR RESPONSE
    //
    // Raw exception messages and backend stack traces
    // must not be sent directly to customers.
    // =====================================================

    public static ChatbotResponse error(

            String reply

    ) {

        return new ChatbotResponse(

                false,

                reply,

                ChatbotIntent.UNKNOWN,

                ResponseSource.ERROR,

                false,

                false,

                null,

                null,

                List.of(
                        ChatbotAction.retry()
                ),

                List.of(),

                Instant.now()
        );
    }
}