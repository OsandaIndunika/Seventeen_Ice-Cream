package com.seventeen.chatbot_service.dto;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

import jakarta.validation.Valid;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// =====================================================
// CHATBOT REQUEST DTO
//
// Main request structure for:
//
// POST /api/public/chatbot/message
//
// Supports:
//
// - Customer messages.
// - Limited conversation history.
// - Current shopping cart selections.
// - Preferred response language.
//
// UPDATED VALIDATION:
//
// - Container element validation for chat history.
// - Container element validation for cart items.
// - Cascading validation applied directly to the
//   individual objects inside each list.
// - Null elements remain prohibited.
//
// EXISTING COMPATIBILITY:
//
// - Existing record components preserved.
// - Existing canonical constructor preserved.
// - Existing simple message constructor preserved.
// - Existing public accessor methods preserved.
// - Existing message and history limits preserved.
// - Existing language normalization preserved.
//
// No changes to the frontend request structure.
// =====================================================

public record ChatbotRequest(

        // =================================================
        // CURRENT CUSTOMER MESSAGE
        //
        // Matches chatbot.max-message-length=500.
        //
        // Validation:
        //
        // - Message must not be null.
        // - Message must not be blank.
        // - Maximum 500 characters.
        // =================================================

        @NotBlank(
                message = "Please enter a message."
        )

        @Size(
                max = 500,

                message = "Message cannot exceed 500 characters."
        )

        String message,

        // =================================================
        // LIMITED CHAT HISTORY
        //
        // Matches chatbot.max-history-messages=2.
        //
        // Avoids sending excessive conversation
        // history to the local Ollama model.
        //
        // UPDATED:
        //
        // @Valid is now applied directly to each
        // ChatMessage object inside the list.
        //
        // @NotNull prevents null history entries.
        //
        // @Size continues validating the list size.
        //
        // Resolves Hibernate Validator warning:
        //
        // HV000271
        //
        // Existing ChatMessage constraints continue
        // to be validated recursively.
        // =================================================

        @Size(
                max = 2,

                message = "A maximum of two previous messages is allowed."
        )

        List<@NotNull @Valid ChatMessage> history,

        // =================================================
        // CURRENT SHOPPING CART SNAPSHOT
        //
        // Used for conversational assistance.
        //
        // Current prices must always be verified
        // independently by the backend.
        //
        // UPDATED:
        //
        // @Valid is applied directly to each
        // OrderSelectionRequest.SelectionItem.
        //
        // @NotNull prevents null cart entries.
        //
        // @Size continues limiting the number of
        // product/flavour combinations.
        //
        // Resolves Hibernate Validator warning:
        //
        // HV000271
        //
        // Existing nested product selection
        // constraints remain active.
        // =================================================

        @Size(
                max = 100,

                message = "The cart contains too many product/flavour combinations."
        )

        List<OrderSelectionRequest.@NotNull @Valid SelectionItem> cartItems,

        // =================================================
        // PREFERRED RESPONSE LANGUAGE
        //
        // Supported languages:
        //
        // en - English
        // si - Sinhala
        // ta - Tamil
        //
        // Defaults to English when the language
        // is omitted or blank.
        //
        // Existing validation behavior preserved.
        // =================================================

        @Pattern(
                regexp = "^(en|si|ta)$",

                message = "Unsupported chatbot language."
        )

        String language

) {

    // =====================================================
    // NORMALIZE REQUEST
    //
    // Existing canonical record constructor preserved.
    //
    // Normalization:
    //
    // - Trim the customer message.
    // - Replace missing history with an empty list.
    // - Replace missing cart items with an empty list.
    // - Create immutable defensive copies of lists.
    // - Default missing language to English.
    // - Normalize language codes to lowercase.
    //
    // Null list entries are intentionally retained
    // until Jakarta Bean Validation rejects them.
    // =====================================================

    public ChatbotRequest {

        // =============================================
        // NORMALIZE CUSTOMER MESSAGE
        // =============================================

        message = message == null

                ? null

                : message.trim();

        // =============================================
        // NORMALIZE CONVERSATION HISTORY
        //
        // Preserve existing defensive copying behavior.
        //
        // Collections.unmodifiableList is retained
        // instead of List.copyOf so invalid null
        // elements can be reported through validation.
        // =============================================

        history = history == null

                ? List.of()

                : Collections.unmodifiableList(
                        new ArrayList<>(history)
                );

        // =============================================
        // NORMALIZE SHOPPING CART ITEMS
        //
        // Prevent external modification of the
        // original request collection.
        //
        // Nested item validation is handled by the
        // container element annotations above.
        // =============================================

        cartItems = cartItems == null

                ? List.of()

                : Collections.unmodifiableList(
                        new ArrayList<>(cartItems)
                );

        // =============================================
        // NORMALIZE PREFERRED LANGUAGE
        //
        // Examples:
        //
        // null  -> en
        // ""    -> en
        // "EN"  -> en
        // " SI" -> si
        // "TA"  -> ta
        //
        // Unsupported language codes remain subject
        // to the existing @Pattern validation.
        // =============================================

        language = language == null || language.isBlank()

                ? "en"

                : language

                        .trim()

                        .toLowerCase(Locale.ROOT);
    }

    // =====================================================
    // SIMPLE MESSAGE REQUEST
    //
    // Existing convenience constructor preserved.
    //
    // Allows creation of a chatbot request containing
    // only the customer message.
    //
    // Defaults:
    //
    // history   = []
    // cartItems = []
    // language  = en
    // =====================================================

    public ChatbotRequest(

            String message

    ) {

        this(

                message,

                List.of(),

                List.of(),

                "en"
        );
    }

    // =====================================================
    // CHECK WHETHER HISTORY IS AVAILABLE
    //
    // Existing public method preserved.
    // =====================================================

    public boolean hasHistory() {

        return !history.isEmpty();
    }

    // =====================================================
    // CHECK WHETHER CART ITEMS ARE AVAILABLE
    //
    // Existing public method preserved.
    // =====================================================

    public boolean hasCartItems() {

        return !cartItems.isEmpty();
    }
}