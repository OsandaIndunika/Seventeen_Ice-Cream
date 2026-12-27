package com.seventeen.chatbot_service.dto;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import jakarta.validation.Valid;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

// =====================================================
// ORDER SELECTION REQUEST DTO
//
// Used by:
//
// POST /api/public/chatbot/validate-selection
//
// Accepts only:
//
// Product ID.
// Selected flavour.
// Requested quantity.
//
// Prices are never accepted as authoritative
// customer-supplied values.
// =====================================================

public record OrderSelectionRequest(

        @NotEmpty(
                message = "At least one product must be selected."
        )

        @Size(
                max = 100,

                message = "A selection cannot contain more than 100 product/flavour combinations."
        )

        @Valid

        List<@NotNull SelectionItem> items

) {

    // =====================================================
    // PRESERVE REQUEST ITEMS
    //
    // An immutable snapshot prevents accidental
    // changes during order validation.
    //
    // Null entries are retained for Bean Validation
    // to detect and reject.
    // =====================================================

    public OrderSelectionRequest {

        items = items == null

                ? List.of()

                : Collections.unmodifiableList(
                        new ArrayList<>(items)
                );
    }

    // =====================================================
    // INDIVIDUAL PRODUCT SELECTION
    // =====================================================

    public record SelectionItem(

            // =============================================
            // ORIGINAL DATABASE PRODUCT ID
            // =============================================

            @NotBlank(
                    message = "Product ID is required."
            )

            @Size(
                    max = 150,

                    message = "Product ID is too long."
            )

            String productId,

            // =============================================
            // SELECTED PRODUCT FLAVOUR
            // =============================================

            @NotBlank(
                    message = "Product flavour is required."
            )

            @Size(
                    max = 150,

                    message = "Product flavour is too long."
            )

            String flavour,

            // =============================================
            // REQUESTED QUANTITY
            //
            // Draft selections may contain fewer than
            // five units.
            //
            // Wholesale minimum validation is handled
            // separately by the order service.
            // =============================================

            @NotNull(
                    message = "Product quantity is required."
            )

            @Min(
                    value = 1,

                    message = "Quantity must be at least one."
            )

            @Max(
                    value = 100000,

                    message = "Product quantity is too large."
            )

            Integer quantity

    ) {

        // =============================================
        // NORMALIZE PRODUCT SELECTION
        //
        // Preserve original database capitalization.
        //
        // Exact product/flavour matching is handled
        // by FactoryBackendClient.
        // =============================================

        public SelectionItem {

            productId = productId == null

                    ? null

                    : productId.trim();

            flavour = flavour == null

                    ? null

                    : flavour.trim();
        }
    }
}