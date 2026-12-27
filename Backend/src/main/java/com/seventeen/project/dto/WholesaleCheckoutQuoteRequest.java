package com.seventeen.project.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

// =====================================================
// WHOLESALE CHECKOUT QUOTE REQUEST
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Endpoint:
//
// POST /api/wholesale/checkout/quote
//
// Used by the conversational wholesale chatbot
// to request an authoritative order quotation.
//
// Includes:
//
// - Selected product IDs.
// - Selected flavours.
// - Product quantities.
// - Delivery information.
// - Selected payment method.
// - Additional payment information.
// - Planned cash amount for credit orders.
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// Does NOT accept:
//
// - Customer ID.
// - Customer email as authentication.
// - Client-supplied product prices.
// - Client-supplied order totals.
// - Client-supplied credit balances.
// - Payment confirmation information.
//
// Customer identity is obtained from the
// authenticated JWT principal.
//
// All monetary calculations remain controlled
// by the backend service.
// =====================================================

public record WholesaleCheckoutQuoteRequest(

        // ==========================================
        // SELECTED PRODUCTS
        //
        // Receives the complete conversational
        // wholesale product selection.
        //
        // Duplicate variant validation and minimum
        // wholesale quantities are checked by the
        // backend service.
        // ==========================================

        @NotEmpty(
                message = "At least one product is required."
        )
        @Size(
                max = 100,
                message = "A maximum of 100 product selections is allowed."
        )
        List<
                @NotNull(
                        message = "Product selection cannot be null."
                )
                @Valid
                QuoteItem
                > items,

        // ==========================================
        // DELIVERY INFORMATION
        // ==========================================

        @NotNull(
                message = "Delivery information is required."
        )
        @Valid
        DeliveryDetails delivery,

        // ==========================================
        // SELECTED PAYMENT METHOD
        //
        // Chatbot payment codes:
        //
        // CASH
        // BANK_TRANSFER
        // CHEQUE
        // CREDIT
        //
        // Account-specific payment eligibility
        // must be verified by the backend.
        // ==========================================

        @NotBlank(
                message = "Payment method is required."
        )
        @Pattern(
                regexp = "CASH|BANK_TRANSFER|CHEQUE|CREDIT",
                message = "Invalid wholesale payment method."
        )
        String paymentMethod,

        // ==========================================
        // ADDITIONAL PAYMENT DETAILS
        //
        // Required for CREDIT orders.
        //
        // Optional for ordinary payment methods.
        //
        // Credit cash amount represents the amount
        // the customer PLANS to pay.
        //
        // This is not a confirmed payment.
        // ==========================================

        @Valid
        PaymentDetails paymentDetails

) {

    // =====================================================
    // CANONICAL CONSTRUCTOR
    //
    // Normalize supported payment methods before
    // Jakarta Bean Validation checks are applied.
    //
    // Compatible with chatbot and existing wholesale
    // website payment method representations.
    // =====================================================

    public WholesaleCheckoutQuoteRequest {

        paymentMethod =
                normalizePaymentMethod(
                        paymentMethod
                );
    }

    // =====================================================
    // CONDITIONAL CREDIT PAYMENT VALIDATION
    //
    // CREDIT:
    //
    // paymentDetails must be provided.
    // creditCashAmount must be provided.
    // creditCashAmount must not be negative.
    //
    // NON-CREDIT:
    //
    // creditCashAmount must not be provided.
    //
    // The amount must not exceed the final order
    // total, but that check belongs to the service
    // because the DTO does not know verified prices.
    //
    // JsonIgnore prevents the derived validation
    // property from becoming part of the JSON contract.
    // =====================================================

    @JsonIgnore
    @AssertTrue(
            message =
                    "Credit payments require a valid planned cash amount. " +
                    "Non-credit payments must not include a credit cash amount."
    )
    public boolean isCreditPaymentValid() {

        // ==========================================
        // CREDIT PAYMENT
        // ==========================================

        if ("CREDIT".equals(paymentMethod)) {

            return paymentDetails != null &&

                    paymentDetails.creditCashAmount() != null &&

                    paymentDetails.creditCashAmount().signum() >= 0;
        }

        // ==========================================
        // NON-CREDIT PAYMENT METHODS
        // ==========================================

        if (
                "CASH".equals(paymentMethod) ||

                "BANK_TRANSFER".equals(paymentMethod) ||

                "CHEQUE".equals(paymentMethod)
        ) {

            return paymentDetails == null ||

                    paymentDetails.creditCashAmount() == null;
        }

        // Unknown methods are rejected by
        // the paymentMethod @Pattern validation.

        return true;
    }

    // =====================================================
    // PLANNED CASH AMOUNT HELPER
    //
    // Used by WholesaleCheckoutService when processing
    // a credit order quotation.
    //
    // Returns null for requests without additional
    // payment details.
    //
    // Does not calculate or confirm payment.
    // =====================================================

    public BigDecimal plannedCashAmount() {

        return paymentDetails == null

                ? null

                : paymentDetails.creditCashAmount();
    }

    // =====================================================
    // PRODUCT SELECTION RECORD
    //
    // Compatible with chatbot selection item format:
    //
    // {
    //   "productId": "2l-tub",
    //   "flavour": "Vanilla",
    //   "quantity": 5
    // }
    //
    // Product prices are deliberately excluded from
    // the accepted quotation request structure.
    // =====================================================

    public record QuoteItem(

            // ======================================
            // PRODUCT IDENTIFIER
            // ======================================

            @NotBlank(
                    message = "Product ID is required."
            )
            String productId,

            // ======================================
            // SELECTED PRODUCT FLAVOUR
            //
            // Uses "flavour" to match the existing
            // chatbot selection request format.
            // ======================================

            @NotBlank(
                    message = "Product flavour is required."
            )
            String flavour,

            // ======================================
            // PRODUCT QUANTITY
            //
            // Basic DTO validation requires at least
            // one unit.
            //
            // Wholesale minimum requirements remain
            // controlled by the backend service.
            // ======================================

            @NotNull(
                    message = "Product quantity is required."
            )
            @Min(
                    value = 1,
                    message = "Product quantity must be at least one."
            )
            @Max(
                    value = 100000,
                    message = "Product quantity exceeds the supported limit."
            )
            Integer quantity

    ) {

        // ==========================================
        // NORMALIZE PRODUCT ID AND FLAVOUR
        // ==========================================

        public QuoteItem {

            productId =
                    trimText(productId);

            flavour =
                    trimText(flavour);
        }
    }

    // =====================================================
    // DELIVERY DETAILS RECORD
    //
    // Compatible with the current frontend delivery draft:
    //
    // {
    //   "address": "...",
    //   "phone": "...",
    //   "notes": "...",
    //   "location": {
    //     "latitude": 6.0535,
    //     "longitude": 80.2210
    //   }
    // }
    //
    // Additional order-creation information, such as
    // shop name and delivery city, must be obtained
    // from verified customer information or explicitly
    // collected before actual order submission.
    // =====================================================

    public record DeliveryDetails(

            // ======================================
            // DELIVERY ADDRESS
            // ======================================

            @NotBlank(
                    message = "Delivery address is required."
            )
            String address,

            // ======================================
            // CONTACT PHONE NUMBER
            //
            // Basic presence validation.
            //
            // Business-specific phone validation
            // can be performed by the service.
            // ======================================

            @NotBlank(
                    message = "Contact phone number is required."
            )
            String phone,

            // ======================================
            // OPTIONAL DELIVERY INSTRUCTIONS
            // ======================================

            String notes,

            // ======================================
            // VERIFIED DELIVERY GPS LOCATION
            // ======================================

            @NotNull(
                    message = "Delivery location is required."
            )
            @Valid
            DeliveryLocation location

    ) {

        // ==========================================
        // NORMALIZE DELIVERY INFORMATION
        // ==========================================

        public DeliveryDetails {

            address =
                    trimText(address);

            phone =
                    trimText(phone);

            notes =
                    notes == null

                            ? ""

                            : notes.strip();
        }
    }

    // =====================================================
    // GPS DELIVERY LOCATION RECORD
    //
    // Uses BigDecimal for compatibility with the
    // existing WholesaleOrderRequest DTO.
    // =====================================================

    public record DeliveryLocation(

            // ======================================
            // LATITUDE
            // ======================================

            @NotNull(
                    message = "Delivery latitude is required."
            )
            @DecimalMin(
                    value = "-90.0",
                    message = "Latitude must be at least -90."
            )
            @DecimalMax(
                    value = "90.0",
                    message = "Latitude must not exceed 90."
            )
            BigDecimal latitude,

            // ======================================
            // LONGITUDE
            // ======================================

            @NotNull(
                    message = "Delivery longitude is required."
            )
            @DecimalMin(
                    value = "-180.0",
                    message = "Longitude must be at least -180."
            )
            @DecimalMax(
                    value = "180.0",
                    message = "Longitude must not exceed 180."
            )
            BigDecimal longitude

    ) {}

    // =====================================================
    // PAYMENT DETAILS RECORD
    //
    // For CREDIT:
    //
    // {
    //   "creditCashAmount": 3000.00
    // }
    //
    // Represents the amount the customer intends
    // to pay against the wholesale bill.
    //
    // The requested credit balance is calculated:
    //
    // Verified final order total - planned cash amount
    //
    // Zero represents a fully requested credit order,
    // subject to the existing business eligibility rules.
    //
    // No negative amounts.
    // No fractional cents.
    // No actual payment confirmation.
    // =====================================================

    public record PaymentDetails(

            @DecimalMin(
                    value = "0.00",
                    inclusive = true,
                    message = "Planned cash amount cannot be negative."
            )
            @Digits(
                    integer = 10,
                    fraction = 2,
                    message =
                            "Planned cash amount must contain no more " +
                            "than two decimal places and must fit the " +
                            "supported monetary range."
            )
            BigDecimal creditCashAmount

    ) {}

    // =====================================================
    // NORMALIZE SUPPORTED PAYMENT METHODS
    //
    // Examples:
    //
    // cash          -> CASH
    // bank          -> BANK_TRANSFER
    // bank transfer -> BANK_TRANSFER
    // bank-transfer -> BANK_TRANSFER
    // BANK_TRANSFER -> BANK_TRANSFER
    // cheque        -> CHEQUE
    // credit        -> CREDIT
    //
    // Unsupported payment codes remain unsupported
    // and are rejected by @Pattern.
    //
    // Do not silently convert unsupported methods
    // into cash or credit.
    // =====================================================

    private static String normalizePaymentMethod(
            String value
    ) {

        if (value == null) {

            return null;
        }

        String normalized =
                value
                        .strip()
                        .toUpperCase(Locale.ROOT)
                        .replaceAll(
                                "[\\s-]+",
                                "_"
                        );

        if ("BANK".equals(normalized)) {

            return "BANK_TRANSFER";
        }

        return normalized;
    }

    // =====================================================
    // TEXT NORMALIZATION HELPER
    //
    // Preserve null so Jakarta validation can reject
    // missing required information appropriately.
    // =====================================================

    private static String trimText(
            String value
    ) {

        return value == null

                ? null

                : value.strip();
    }
}