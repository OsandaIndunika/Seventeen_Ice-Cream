package com.seventeen.chatbot_service.dto;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.util.ArrayList;
import java.util.List;

// =====================================================
// ORDER SELECTION RESPONSE DTO
//
// Returns validated wholesale order information.
//
// A valid selection does not mean an order has
// been submitted.
//
// Actual checkout and order submission remain
// within the existing factory backend.
// =====================================================

public record OrderSelectionResponse(

        boolean valid,

        boolean minimumsMet,

        int minimumQuantity,

        List<ChatbotOrderItem> items,

        int itemCount,

        Long totalQuantity,

        BigDecimal totalAmount,

        String currency,

        String message,

        List<String> errors,

        List<String> warnings

) {

    // =====================================================
    // NORMALIZE RESPONSE
    // =====================================================

    public OrderSelectionResponse {

        items = items == null

                ? List.of()

                : List.copyOf(items);

        errors = errors == null

                ? List.of()

                : List.copyOf(errors);

        warnings = warnings == null

                ? List.of()

                : List.copyOf(warnings);

        currency = "LKR";

        message = message == null

                ? ""

                : message.trim();
    }

    // =====================================================
    // CREATE SUCCESSFUL VALIDATION RESPONSE
    //
    // Calculates totals from verified order items.
    //
    // Client-supplied subtotals or grand totals
    // are not used.
    // =====================================================

    public static OrderSelectionResponse success(

            List<ChatbotOrderItem> items,

            int minimumQuantity

    ) {

        // =============================================
        // VALIDATE RESPONSE INPUT
        // =============================================

        if (
                items == null ||

                items.isEmpty()
        ) {

            throw new IllegalArgumentException(
                    "At least one verified order item is required."
            );
        }

        if (minimumQuantity < 1) {

            throw new IllegalArgumentException(
                    "Invalid wholesale minimum quantity."
            );
        }

        List<ChatbotOrderItem> verifiedItems =
                List.copyOf(items);

        // =============================================
        // CALCULATE TOTALS
        // =============================================

        long totalQuantity = 0;

        BigDecimal totalAmount =
                BigDecimal.ZERO.setScale(2);

        boolean minimumsMet = true;

        List<String> warnings =
                new ArrayList<>();

        // =============================================
        // PROCESS EACH VERIFIED PRODUCT
        // =============================================

        for (ChatbotOrderItem item : verifiedItems) {

            totalQuantity = Math.addExact(

                    totalQuantity,

                    item.quantity()
            );

            totalAmount =
                    totalAmount.add(
                            item.subtotal()
                    );

            // =========================================
            // WHOLESALE MINIMUM QUANTITY CHECK
            // =========================================

            if (
                    !item.meetsWholesaleMinimum(
                            minimumQuantity
                    )
            ) {

                minimumsMet = false;

                int remaining =
                        minimumQuantity -
                        item.quantity();

                warnings.add(

                        item.productId() +

                        " / " +

                        item.flavour() +

                        " requires " +

                        remaining +

                        " more unit(s) to meet the wholesale minimum."
                );
            }
        }

        // =============================================
        // BUILD CUSTOMER MESSAGE
        // =============================================

        String message =
                minimumsMet

                        ? "Your selected products and wholesale prices have been verified."

                        : "Your selection is valid. Some products require additional quantities before wholesale checkout.";

        // =============================================
        // RETURN VERIFIED RESPONSE
        // =============================================

        return new OrderSelectionResponse(

                true,

                minimumsMet,

                minimumQuantity,

                verifiedItems,

                verifiedItems.size(),

                totalQuantity,

                totalAmount.setScale(

                        2,

                        RoundingMode.UNNECESSARY
                ),

                "LKR",

                message,

                List.of(),

                warnings
        );
    }

    // =====================================================
    // CREATE FAILED VALIDATION RESPONSE
    //
    // Invalid or incomplete prices must not be
    // returned as a successful order total.
    // =====================================================

    public static OrderSelectionResponse failure(

            String message,

            List<String> errors,

            int minimumQuantity

    ) {

        if (minimumQuantity < 1) {

            throw new IllegalArgumentException(
                    "Invalid wholesale minimum quantity."
            );
        }

        String responseMessage =
                message == null || message.isBlank()

                        ? "Unable to validate your selected products."

                        : message.trim();

        return new OrderSelectionResponse(

                false,

                false,

                minimumQuantity,

                List.of(),

                0,

                null,

                null,

                "LKR",

                responseMessage,

                errors == null || errors.isEmpty()

                        ? List.of(responseMessage)

                        : errors,

                List.of()
        );
    }

    // =====================================================
    // CHECK WHETHER SELECTION MEETS THE PRODUCT
    // AND WHOLESALE QUANTITY REQUIREMENTS
    //
    // This does not replace authentication,
    // delivery, stock or payment verification.
    // =====================================================

    public boolean meetsCheckoutRequirements() {

        return valid &&

                minimumsMet &&

                !items.isEmpty() &&

                totalAmount != null &&

                totalAmount.compareTo(
                        BigDecimal.ZERO
                ) > 0;
    }
}