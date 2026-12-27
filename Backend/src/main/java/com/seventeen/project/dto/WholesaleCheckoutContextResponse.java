package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.util.List;

// =====================================================
// WHOLESALE CHECKOUT CONTEXT RESPONSE
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Used by:
//
// GET /api/wholesale/checkout/context
//
// Provides authenticated wholesale customer information
// required by the conversational chatbot checkout.
//
// Responsibilities:
//
// - Return verified customer account information.
// - Return current wholesale ordering eligibility.
// - Return saved delivery information when available.
// - Return available payment methods.
// - Preserve additional payment requirements.
//
// Does NOT:
//
// - Authenticate a customer.
// - Generate JWT tokens.
// - Expose passwords or authentication credentials.
// - Approve credit automatically.
// - Create wholesale orders.
// - Confirm payments.
// - Modify customer information.
//
// Authentication, authorization and payment eligibility
// must be determined by the backend service.
// =====================================================

public record WholesaleCheckoutContextResponse(

        // ==========================================
        // AUTHENTICATED CUSTOMER INFORMATION
        // ==========================================

        Long customerId,

        String customerName,

        String role,

        boolean enabled,

        boolean mustChangePassword,

        // ==========================================
        // WHOLESALE CHECKOUT ELIGIBILITY
        //
        // True only when the service verifies that
        // the customer is eligible to place orders.
        // ==========================================

        boolean canOrder,

        // ==========================================
        // SAVED DELIVERY INFORMATION
        //
        // Missing information may be collected
        // through chatbot checkout questions.
        // ==========================================

        DeliveryContext delivery,

        // ==========================================
        // AVAILABLE PAYMENT METHODS
        //
        // Supported payment codes:
        //
        // CASH
        // BANK_TRANSFER
        // CHEQUE
        // CREDIT
        //
        // Only methods allowed by the existing
        // backend business rules should be returned.
        // ==========================================

        List<PaymentMethodContext> paymentMethods

) {

    // ==============================================
    // CANONICAL CONSTRUCTOR
    //
    // Ensure predictable response structure.
    //
    // Missing delivery information becomes an empty
    // delivery context.
    //
    // Missing payment methods become an empty list.
    //
    // Does not automatically approve checkout or
    // payment eligibility.
    // ==============================================

    public WholesaleCheckoutContextResponse {

        customerName = normalizeText(
                customerName
        );

        role = normalizeText(
                role
        );

        if (delivery == null) {

            delivery =
                    DeliveryContext.empty();
        }

        paymentMethods =
                paymentMethods == null

                        ? List.of()

                        : List.copyOf(
                                paymentMethods
                        );
    }

    // ==============================================
    // DELIVERY CONTEXT
    //
    // Compatible with the existing frontend:
    //
    // normalizeDelivery(customer.delivery)
    //
    // Expected JSON:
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
    // Missing GPS coordinates must remain unavailable.
    // Do not invent coordinates or use 0,0 as a default.
    // ==============================================

    public record DeliveryContext(

            String address,

            String phone,

            String notes,

            LocationContext location

    ) {

        // ==========================================
        // NORMALIZE DELIVERY TEXT
        // ==========================================

        public DeliveryContext {

            address = normalizeText(
                    address
            );

            phone = normalizeText(
                    phone
            );

            notes = normalizeText(
                    notes
            );
        }

        // ==========================================
        // EMPTY DELIVERY CONTEXT
        //
        // Used for newly registered customers or
        // customers without saved delivery details.
        //
        // The chatbot asks the customer to provide
        // all required missing information.
        // ==========================================

        public static DeliveryContext empty() {

            return new DeliveryContext(
                    "",
                    "",
                    "",
                    null
            );
        }
    }

    // ==============================================
    // GPS LOCATION CONTEXT
    //
    // Existing order delivery coordinates are
    // represented using BigDecimal.
    //
    // Valid ranges:
    //
    // Latitude:  -90 to 90
    // Longitude: -180 to 180
    //
    // Missing coordinates should be represented
    // using a null LocationContext.
    // ==============================================

    public record LocationContext(

            BigDecimal latitude,

            BigDecimal longitude

    ) {

        public LocationContext {

            if (
                    latitude == null ||
                    longitude == null
            ) {

                throw new IllegalArgumentException(
                        "Both latitude and longitude are required."
                );
            }

            if (
                    latitude.compareTo(
                            BigDecimal.valueOf(-90)
                    ) < 0 ||

                    latitude.compareTo(
                            BigDecimal.valueOf(90)
                    ) > 0
            ) {

                throw new IllegalArgumentException(
                        "Latitude must be between -90 and 90."
                );
            }

            if (
                    longitude.compareTo(
                            BigDecimal.valueOf(-180)
                    ) < 0 ||

                    longitude.compareTo(
                            BigDecimal.valueOf(180)
                    ) > 0
            ) {

                throw new IllegalArgumentException(
                        "Longitude must be between -180 and 180."
                );
            }
        }
    }

    // ==============================================
    // PAYMENT METHOD CONTEXT
    //
    // Compatible with chatbotCheckoutApi.js:
    //
    // normalizePaymentMethods()
    //
    // Compatible with useChatbotCheckout.js:
    //
    // normalizeAvailablePaymentMethods()
    //
    // Example:
    //
    // {
    //   "code": "BANK_TRANSFER",
    //   "label": "Bank Transfer",
    //   "available": true,
    //   "eligible": true,
    //   "disabled": false,
    //   "requiresDetails": false,
    //   "detailsPrompt": "",
    //   "description": "..."
    // }
    //
    // Payment eligibility is established by the
    // backend service, not by this DTO.
    // ==============================================

    public record PaymentMethodContext(

            String code,

            String label,

            boolean available,

            boolean eligible,

            boolean disabled,

            boolean requiresDetails,

            String detailsPrompt,

            String description

    ) {

        // ==========================================
        // NORMALIZE PAYMENT DISPLAY INFORMATION
        // ==========================================

        public PaymentMethodContext {

            code = normalizeText(
                    code
            );

            label = normalizeText(
                    label
            );

            detailsPrompt = normalizeText(
                    detailsPrompt
            );

            description = normalizeText(
                    description
            );
        }
    }

    // ==============================================
    // TEXT NORMALIZATION HELPER
    //
    // Preserves customer names, addresses and
    // multilingual text.
    //
    // Does not expose null values for optional
    // text fields.
    // ==============================================

    private static String normalizeText(
            String value
    ) {

        return value == null

                ? ""

                : value.strip();
    }
}