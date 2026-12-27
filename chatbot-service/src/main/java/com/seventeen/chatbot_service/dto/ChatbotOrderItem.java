package com.seventeen.chatbot_service.dto;

import java.math.BigDecimal;
import java.math.RoundingMode;

// =====================================================
// CHATBOT ORDER ITEM DTO
//
// Represents a server-validated wholesale product
// and flavour combination.
//
// Prices must be obtained from FactoryBackendClient.
//
// Monetary calculations use BigDecimal.
//
// Do not use this DTO to accept unverified
// customer-supplied selling prices.
// =====================================================

public record ChatbotOrderItem(

        String productId,

        String flavour,

        int quantity,

        BigDecimal unitPrice,

        BigDecimal subtotal

) {

    // =====================================================
    // VALIDATE AND NORMALIZE ORDER ITEM
    // =====================================================

    public ChatbotOrderItem {

        // =============================================
        // VALIDATE PRODUCT ID
        // =============================================

        if (
                productId == null ||

                productId.isBlank()
        ) {

            throw new IllegalArgumentException(
                    "Product ID is required."
            );
        }

        productId = productId.trim();

        // =============================================
        // VALIDATE FLAVOUR
        // =============================================

        if (
                flavour == null ||

                flavour.isBlank()
        ) {

            throw new IllegalArgumentException(
                    "Product flavour is required."
            );
        }

        flavour = flavour.trim();

        // =============================================
        // VALIDATE QUANTITY
        // =============================================

        if (
                quantity < 1 ||

                quantity > 100000
        ) {

            throw new IllegalArgumentException(
                    "Invalid product quantity."
            );
        }

        // =============================================
        // VALIDATE CURRENT WHOLESALE PRICE
        // =============================================

        if (

                unitPrice == null ||

                unitPrice.compareTo(
                        BigDecimal.ZERO
                ) <= 0

        ) {

            throw new IllegalArgumentException(
                    "A valid wholesale unit price is required."
            );
        }

        // =============================================
        // ENSURE VALID MONETARY PRECISION
        // =============================================

        try {

            unitPrice = unitPrice.setScale(

                    2,

                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException exception) {

            throw new IllegalArgumentException(

                    "Wholesale price must have valid monetary precision.",

                    exception
            );
        }

        // =============================================
        // CALCULATE AUTHORITATIVE SUBTOTAL
        //
        // Subtotal = unit price x quantity.
        // =============================================

        BigDecimal calculatedSubtotal =
                unitPrice

                        .multiply(
                                BigDecimal.valueOf(quantity)
                        )

                        .setScale(
                                2,

                                RoundingMode.UNNECESSARY
                        );

        // =============================================
        // PREVENT INCORRECT SUBTOTALS
        // =============================================

        if (

                subtotal != null &&

                subtotal.compareTo(
                        calculatedSubtotal
                ) != 0

        ) {

            throw new IllegalArgumentException(
                    "The supplied subtotal does not match the calculated amount."
            );
        }

        subtotal = calculatedSubtotal;
    }

    // =====================================================
    // CONVENIENT CONSTRUCTOR
    //
    // Automatically calculates subtotal.
    // =====================================================

    public ChatbotOrderItem(

            String productId,

            String flavour,

            int quantity,

            BigDecimal unitPrice

    ) {

        this(

                productId,

                flavour,

                quantity,

                unitPrice,

                null
        );
    }

    // =====================================================
    // CREATE VERIFIED ORDER ITEM
    // =====================================================

    public static ChatbotOrderItem of(

            String productId,

            String flavour,

            int quantity,

            BigDecimal unitPrice

    ) {

        return new ChatbotOrderItem(

                productId,

                flavour,

                quantity,

                unitPrice
        );
    }

    // =====================================================
    // CHECK WHETHER WHOLESALE MINIMUM IS MET
    // =====================================================

    public boolean meetsWholesaleMinimum(

            int minimumQuantity

    ) {

        if (minimumQuantity < 1) {

            throw new IllegalArgumentException(
                    "Wholesale minimum must be greater than zero."
            );
        }

        return quantity >= minimumQuantity;
    }

    // =====================================================
    // CONVERT VERIFIED ITEM INTO SELECTION REQUEST
    //
    // Useful when prices need to be verified again.
    //
    // Previously stored prices are deliberately
    // not included.
    // =====================================================

    public OrderSelectionRequest.SelectionItem toSelectionItem() {

        return new OrderSelectionRequest.SelectionItem(

                productId,

                flavour,

                quantity
        );
    }
}