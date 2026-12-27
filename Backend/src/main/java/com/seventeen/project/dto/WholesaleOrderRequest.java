package com.seventeen.project.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

// ==========================================
// WHOLESALE ORDER REQUEST DTO
//
// Supports:
//
// - Existing website wholesale checkout.
// - Authenticated conversational chatbot checkout.
// - Existing customer and delivery validation.
// - Existing billing information.
// - Existing credit cash amount validation.
// - Duplicate order prevention using requestKey.
// - Final combined wholesale product selections.
//
// IMPORTANT:
//
// This DTO represents an actual wholesale
// order creation request.
//
// It is different from the preliminary
// chatbot product selection request.
//
// The chatbot frontend must submit its
// complete combined product selection.
//
// Actual prices and order totals are calculated
// by WholesaleOrderService.
//
// No frontend or AI-generated wholesale prices
// are trusted.
// ==========================================

public record WholesaleOrderRequest(

    // ==========================================
    // UNIQUE ORDER REQUEST KEY
    //
    // Prevents duplicate order creation when
    // the same checkout request is submitted
    // again using the same request key.
    //
    // Existing website and chatbot checkout
    // must both provide a valid UUID.
    // ==========================================

    @NotNull(
        message = "Order request key is required"
    )
    UUID requestKey,

    // ==========================================
    // WHOLESALE SHOP DETAILS
    // ==========================================

    @NotBlank(
        message = "Shop name is required"
    )
    String shopName,

    @NotBlank(
        message = "Email is required"
    )
    @Email(
        message = "Invalid email address"
    )
    String email,

    @NotBlank(
        message = "Phone number is required"
    )
    String phone,

    @NotBlank(
        message = "First name is required"
    )
    String firstName,

    @NotBlank(
        message = "Last name is required"
    )
    String lastName,

    // ==========================================
    // DELIVERY DETAILS
    //
    // Existing delivery validation is preserved.
    //
    // Chatbot checkout must provide the same
    // delivery information as normal checkout.
    // ==========================================

    @NotNull(
        message = "Delivery location is required"
    )
    @Valid
    DeliveryLocation deliveryLocation,

    // ==========================================
    // UPDATED PAYMENT METHOD
    //
    // Existing canonical payment identifiers:
    //
    // cash   - Cash Payment
    // bank   - Bank Transfer
    // cheque - Cheque Payment
    // credit - Credit Payment
    //
    // Supported chatbot values:
    //
    // CASH
    // BANK_TRANSFER
    // CHEQUE
    // CREDIT
    //
    // Incoming supported values are normalized
    // by the compact record constructor before
    // Jakarta Bean Validation is applied.
    //
    // Existing @Pattern validation is preserved.
    //
    // Unsupported payment methods remain invalid.
    // ==========================================

    @NotBlank(
        message = "Payment method is required"
    )
    @Pattern(
        regexp = "cash|bank|cheque|credit",
        message = "Invalid payment method"
    )
    String paymentMethod,

    // ==========================================
    // CREDIT CASH AMOUNT
    //
    // Required only when the normalized
    // payment method is "credit".
    //
    // This value represents the amount that
    // the customer PLANS to pay in cash.
    //
    // It does not mean that the amount has
    // already been received.
    //
    // Actual cash collection and credit balance
    // settlement remain controlled by the
    // existing payment services.
    // ==========================================

    @DecimalMin(
        value = "0.00",
        inclusive = true,
        message = "Cash amount cannot be negative"
    )
    @Digits(
        integer = 10,
        fraction = 2,
        message = "Cash amount must have no more than two decimal places"
    )
    BigDecimal creditCashAmount,

    // ==========================================
    // BILLING INFORMATION
    //
    // Existing request fields preserved.
    //
    // Conditional billing address validation
    // remains inside WholesaleOrderService.
    // ==========================================

    boolean sameBillingAddress,

    String billingAddress,

    String purchaseOrderNumber,

    String orderNotes,

    // ==========================================
    // UPDATED ORDER ITEMS
    //
    // The chatbot final checkout must submit
    // the complete combined product selection.
    //
    // Duplicate conversational quantities
    // must already have been combined.
    //
    // Example:
    //
    // Vanilla 2L: 5 units
    // Chocolate 2L: 3 + 2 units
    //
    // Final submitted selection:
    //
    // Vanilla 2L: 5 units
    // Chocolate 2L: 5 units
    //
    // Maximum entry count is aligned with
    // ChatbotOrderService and
    // WholesaleOrderService.
    // ==========================================

    @NotEmpty(
        message = "Order must contain at least one product"
    )
    @Size(
        max = 100,
        message = "Order cannot contain more than 100 product/flavour entries"
    )
    List<@NotNull @Valid OrderItem> items

) {

    // ==========================================
    // NEW: COMPACT RECORD CONSTRUCTOR
    //
    // Normalizes recognized website and chatbot
    // payment method values before validation.
    //
    // Existing record fields and constructor
    // parameter order remain unchanged.
    //
    // Examples:
    //
    // CASH          -> cash
    // BANK_TRANSFER -> bank
    // Bank Transfer -> bank
    // CHEQUE        -> cheque
    // CREDIT        -> credit
    //
    // Unknown values are not converted into
    // supported payment methods.
    //
    // Jakarta Bean Validation remains
    // responsible for rejecting unknown values.
    // ==========================================

    public WholesaleOrderRequest {

        paymentMethod =
                normalizePaymentMethod(
                        paymentMethod
                );
    }

    // ==========================================
    // NEW: NORMALIZE PAYMENT METHOD
    //
    // Preserves the existing database values.
    //
    // Both existing website checkout and
    // conversational chatbot checkout can
    // submit recognized payment method names.
    //
    // No payment verification is performed.
    // ==========================================

    private static String normalizePaymentMethod(
            String value
    ) {

        // --------------------------------------
        // PRESERVE MISSING VALUES
        //
        // @NotBlank is responsible for validation.
        // --------------------------------------

        if (value == null) {

            return null;
        }

        // --------------------------------------
        // NORMALIZE COMPARISON VALUE
        // --------------------------------------

        String normalized =
                value.trim()

                        .toLowerCase(Locale.ROOT)

                        .replaceAll(
                                "[\\s_-]+",
                                " "
                        );

        // --------------------------------------
        // MAP SUPPORTED PAYMENT METHODS
        //
        // Unsupported methods remain unchanged
        // so that @Pattern can reject them.
        // --------------------------------------

        return switch (normalized) {

            case "cash" ->
                    "cash";

            case "bank", "bank transfer" ->
                    "bank";

            case "cheque" ->
                    "cheque";

            case "credit" ->
                    "credit";

            default ->
                    value;
        };
    }

    // ==========================================
    // CONDITIONAL CREDIT VALIDATION
    //
    // Existing credit payment rules preserved.
    //
    // The payment method has already been
    // normalized by the compact constructor.
    //
    // Therefore, both:
    //
    // paymentMethod = "credit"
    //
    // and:
    //
    // paymentMethod = "CREDIT"
    //
    // receive the same conditional validation.
    //
    // The final order total cannot be checked
    // here because the service layer calculates
    // authoritative wholesale prices.
    // ==========================================

    @AssertTrue(
        message = "Credit orders require a valid cash amount, and non-credit orders must not include one"
    )
    public boolean isCreditPaymentValid() {

        // --------------------------------------
        // CREDIT PAYMENT
        //
        // A non-negative planned cash amount
        // must be provided.
        //
        // Zero remains valid for a fully
        // credit-based payment request.
        //
        // This does not approve credit eligibility.
        // --------------------------------------

        if ("credit".equals(paymentMethod)) {

            return creditCashAmount != null

                    && creditCashAmount.signum() >= 0;
        }

        // --------------------------------------
        // NON-CREDIT PAYMENT
        //
        // Existing cash, bank and cheque payments
        // must not contain a credit cash amount.
        // --------------------------------------

        if (
                "cash".equals(paymentMethod)

                        || "bank".equals(paymentMethod)

                        || "cheque".equals(paymentMethod)
        ) {

            return creditCashAmount == null;
        }

        // --------------------------------------
        // UNKNOWN PAYMENT METHOD
        //
        // @NotBlank and @Pattern handle invalid
        // or missing payment method values.
        // --------------------------------------

        return true;
    }

    // ==========================================
    // DELIVERY LOCATION RECORD
    //
    // Existing delivery fields and validation
    // remain unchanged.
    //
    // Both website and chatbot checkout use
    // the same delivery location structure.
    // ==========================================

    public record DeliveryLocation(

        // --------------------------------------
        // STREET ADDRESS
        // --------------------------------------

        @NotBlank(
            message = "Street address is required"
        )
        String streetAddress,

        // --------------------------------------
        // CITY
        // --------------------------------------

        @NotBlank(
            message = "City is required"
        )
        String city,

        // --------------------------------------
        // OPTIONAL ADDRESS FIELDS
        // --------------------------------------

        String province,

        String postalCode,

        // --------------------------------------
        // DELIVERY LATITUDE
        // --------------------------------------

        @NotNull(
            message = "Latitude is required"
        )
        @DecimalMin(
            value = "-90.0",
            message = "Latitude must be at least -90"
        )
        @DecimalMax(
            value = "90.0",
            message = "Latitude must not exceed 90"
        )
        BigDecimal latitude,

        // --------------------------------------
        // DELIVERY LONGITUDE
        // --------------------------------------

        @NotNull(
            message = "Longitude is required"
        )
        @DecimalMin(
            value = "-180.0",
            message = "Longitude must be at least -180"
        )
        @DecimalMax(
            value = "180.0",
            message = "Longitude must not exceed 180"
        )
        BigDecimal longitude,

        // --------------------------------------
        // OPTIONAL DELIVERY INSTRUCTIONS
        // --------------------------------------

        String deliveryInstructions

    ) {
    }

    // ==========================================
    // UPDATED ORDER ITEM RECORD
    //
    // Existing field names remain unchanged.
    //
    // Preliminary chatbot selection:
    //
    // productId
    // flavour
    // quantity
    //
    // Actual wholesale order creation:
    //
    // productId
    // selectedFlavour
    // quantity
    //
    // The chatbot frontend is responsible for
    // mapping "flavour" to "selectedFlavour".
    //
    // No price or subtotal fields are added.
    //
    // Actual catalogue prices are obtained by
    // WholesaleOrderService.
    // ==========================================

    public record OrderItem(

        // --------------------------------------
        // PRODUCT ID
        //
        // PostgreSQL wholesale_products.id
        // is VARCHAR.
        //
        // Examples:
        //
        // ice-cream-cup
        // 1l-tub
        // 2l-tub
        // 4l-bag
        // --------------------------------------

        @NotBlank(
            message = "Product ID is required"
        )
        String productId,

        // --------------------------------------
        // SELECTED PRODUCT FLAVOUR
        //
        // Existing field name preserved.
        // --------------------------------------

        @NotBlank(
            message = "Selected flavour is required"
        )
        String selectedFlavour,

        // --------------------------------------
        // PRODUCT QUANTITY
        //
        // DTO verifies positive whole-number
        // quantities and the maximum limit.
        //
        // WholesaleOrderService independently
        // enforces the minimum of five units
        // per product/flavour.
        //
        // Maximum quantity is aligned with
        // the chatbot order service.
        // --------------------------------------

        @NotNull(
            message = "Quantity is required"
        )
        @Min(
            value = 1,
            message = "Quantity must be at least 1"
        )
        @Max(
            value = 100000,
            message = "Quantity must not exceed 100000"
        )
        Integer quantity

    ) {
    }
}