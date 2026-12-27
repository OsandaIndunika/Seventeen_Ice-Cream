package com.seventeen.project.service;

import com.seventeen.project.dto.WholesaleCheckoutContextResponse;
import com.seventeen.project.dto.WholesaleCheckoutQuoteRequest;
import com.seventeen.project.dto.WholesaleCheckoutQuoteResponse;
import com.seventeen.project.dto.WholesaleOrderRequest;
import com.seventeen.project.dto.WholesaleOrderResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;

@Service
public class WholesaleCheckoutService {

    private static final Logger logger =
            LoggerFactory.getLogger(
                    WholesaleCheckoutService.class
            );

    // =====================================================
    // EXISTING WHOLESALE ORDER SERVICE
    //
    // Handles:
    //
    // - Current wholesale catalogue prices.
    // - Complete product selection validation.
    // - Minimum wholesale quantities.
    // - Final order quotation.
    // - Credit cash amount validation.
    // - Requested credit calculation.
    // - Actual wholesale order creation.
    // - Quotation verification.
    // - Duplicate order prevention.
    // - Original order prices and totals.
    // =====================================================

    private final WholesaleOrderService orderService;

    // =====================================================
    // DATABASE ACCESS
    //
    // Used to retrieve authenticated wholesale
    // customer information for checkout context.
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependencies preserved.
    //
    // DeliveryOrderService is not required because
    // delivery claiming is handled manually.
    // =====================================================

    public WholesaleCheckoutService(
            WholesaleOrderService orderService,
            JdbcTemplate jdbc
    ) {

        this.orderService = orderService;

        this.jdbc = jdbc;
    }

    // =====================================================
    // INTERNAL WHOLESALE CUSTOMER RECORD
    //
    // Contains only information required for
    // authenticated customer verification.
    //
    // No passwords.
    // No JWT tokens.
    // No password hashes.
    // No banking credentials.
    // =====================================================

    private record WholesaleCustomer(

            Long id,

            String fullName,

            String role,

            boolean enabled,

            boolean mustChangePassword

    ) {}

    // =====================================================
    // 1. VALIDATE AUTHENTICATED CUSTOMER EMAIL
    //
    // Email must come from the authenticated
    // Spring Security principal.
    //
    // Controller must not accept an arbitrary
    // customer email as the authenticated identity.
    // =====================================================

    private String requireAuthenticatedEmail(
            String email
    ) {

        if (
                email == null ||
                email.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,

                    "Authentication is required."
            );
        }

        return email.trim();
    }

    // =====================================================
    // 2. NORMALIZE CUSTOMER ROLE
    //
    // Supports:
    //
    // WHOLESALE
    // ROLE_WHOLESALE
    // wholesale
    // =====================================================

    private String normalizeRole(
            String role
    ) {

        if (role == null) {

            return "";
        }

        return role
                .trim()
                .toUpperCase(Locale.ROOT)
                .replaceFirst(
                        "^ROLE_",
                        ""
                );
    }

    // =====================================================
    // 3. RETRIEVE AUTHENTICATED WHOLESALE CUSTOMER
    //
    // Existing database:
    //
    // public.app_users
    //
    // Required columns:
    //
    // id
    // full_name
    // email
    // role
    // enabled
    // must_change_password
    //
    // No account modification is performed.
    // =====================================================

    private WholesaleCustomer getWholesaleCustomer(
            String email
    ) {

        String authenticatedEmail =
                requireAuthenticatedEmail(
                        email
                );

        List<WholesaleCustomer> customers =
                jdbc.query(
                        """
                        SELECT
                            id,
                            full_name,
                            role,
                            enabled,
                            must_change_password

                        FROM public.app_users

                        WHERE LOWER(email) = LOWER(?)
                        """,

                        (rs, rowNum) ->
                                new WholesaleCustomer(

                                        rs.getLong(
                                                "id"
                                        ),

                                        rs.getString(
                                                "full_name"
                                        ),

                                        rs.getString(
                                                "role"
                                        ),

                                        Boolean.TRUE.equals(
                                                rs.getObject(
                                                        "enabled",
                                                        Boolean.class
                                                )
                                        ),

                                        // Missing password-change
                                        // status must not bypass
                                        // password restrictions.

                                        !Boolean.FALSE.equals(
                                                rs.getObject(
                                                        "must_change_password",
                                                        Boolean.class
                                                )
                                        )
                                ),

                        authenticatedEmail
                );

        // =============================================
        // CUSTOMER ACCOUNT NOT FOUND
        // =============================================

        if (customers.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,

                    "Active wholesale customer account not found."
            );
        }

        // =============================================
        // REJECT AMBIGUOUS CUSTOMER ACCOUNTS
        // =============================================

        if (customers.size() != 1) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Customer account could not be uniquely verified."
            );
        }

        WholesaleCustomer customer =
                customers.get(0);

        // =============================================
        // VERIFY CUSTOMER ID
        // =============================================

        if (
                customer.id() == null ||
                customer.id() <= 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Invalid wholesale customer account."
            );
        }

        // =============================================
        // VERIFY WHOLESALE ROLE
        // =============================================

        String role =
                normalizeRole(
                        customer.role()
                );

        if (!"WHOLESALE".equals(role)) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,

                    "A wholesale customer account is required."
            );
        }

        // =============================================
        // VERIFY ENABLED ACCOUNT
        // =============================================

        if (!customer.enabled()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,

                    "Your wholesale account is currently disabled."
            );
        }

        // =============================================
        // VERIFY MANDATORY PASSWORD CHANGE
        // =============================================

        if (customer.mustChangePassword()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,

                    "You must change your account password " +
                    "before placing an order."
            );
        }

        return customer;
    }

    // =====================================================
    // 4. RETRIEVE DELIVERY CONTEXT
    //
    // The conversational checkout already collects:
    //
    // - Delivery address.
    // - Contact number.
    // - GPS location.
    // - Delivery instructions.
    //
    // Preserve the existing empty delivery draft.
    //
    // Do not automatically copy a historical order's
    // address because a customer may order products
    // for multiple shops.
    // =====================================================

    private WholesaleCheckoutContextResponse.DeliveryContext
            getDeliveryContext() {

        return WholesaleCheckoutContextResponse
                .DeliveryContext
                .empty();
    }

    // =====================================================
    // 5. CREATE AVAILABLE PAYMENT METHOD
    //
    // Compatible with:
    //
    // chatbotCheckoutApi.js
    // useChatbotCheckout.js
    // WholesaleCheckoutContextResponse.java
    //
    // Describes an available checkout option only.
    //
    // Does not confirm a payment.
    // =====================================================

    private WholesaleCheckoutContextResponse.PaymentMethodContext
            availablePaymentMethod(

                    String code,

                    String label,

                    boolean requiresDetails,

                    String detailsPrompt,

                    String description

            ) {

        return new WholesaleCheckoutContextResponse
                .PaymentMethodContext(

                        code,

                        label,

                        // Available

                        true,

                        // Eligible

                        true,

                        // Disabled

                        false,

                        requiresDetails,

                        detailsPrompt,

                        description
                );
    }

    // =====================================================
    // 6. UPDATED: RETRIEVE AVAILABLE PAYMENT METHODS
    //
    // Existing database payment method values:
    //
    // cash
    // bank
    // cheque
    // credit
    //
    // Conversational checkout payment values:
    //
    // CASH
    // BANK_TRANSFER
    // CHEQUE
    // CREDIT
    //
    // CREDIT:
    //
    // Enabled according to the existing wholesale
    // website checkout rules for active customers.
    //
    // The customer must enter the amount that they
    // intend to pay in cash from the final bill.
    //
    // The remaining requested credit amount is
    // calculated using the backend-verified total.
    //
    // This does not confirm receipt of any money.
    //
    // Any additional company credit limits or approval
    // rules must be enforced by the backend.
    // =====================================================

    private List<
            WholesaleCheckoutContextResponse.PaymentMethodContext
            > getAvailablePaymentMethods(

                    WholesaleCustomer customer

            ) {

        // =============================================
        // DEFENSIVE ACCOUNT VALIDATION
        // =============================================

        if (
                customer == null ||

                !customer.enabled() ||

                customer.mustChangePassword() ||

                !"WHOLESALE".equals(
                        normalizeRole(
                                customer.role()
                        )
                )
        ) {

            return List.of();
        }

        // =============================================
        // FOUR SUPPORTED PAYMENT METHODS
        // =============================================

        return List.of(

                // =====================================
                // CASH PAYMENT
                //
                // Actual cash collection is recorded
                // separately after delivery and receipt.
                // =====================================

                availablePaymentMethod(

                        "CASH",

                        "Cash",

                        false,

                        "",

                        "Cash payment is recorded through " +
                        "the authorized payment collection workflow."
                ),

                // =====================================
                // BANK TRANSFER
                //
                // Selecting bank transfer does not
                // confirm that money was transferred.
                //
                // Bank slips are submitted separately
                // through My Orders after delivery.
                //
                // Admin verification remains mandatory.
                // =====================================

                availablePaymentMethod(

                        "BANK_TRANSFER",

                        "Bank Transfer",

                        false,

                        "",

                        "Bank transfer payment proof can be " +
                        "submitted through My Orders after " +
                        "the order has been delivered. " +
                        "Payment remains pending until Admin verification."
                ),

                // =====================================
                // CHEQUE PAYMENT
                //
                // Order placement does not confirm
                // cheque approval or clearance.
                // =====================================

                availablePaymentMethod(

                        "CHEQUE",

                        "Cheque",

                        false,

                        "",

                        "Cheque payment is processed through " +
                        "the existing sales and Admin verification workflow."
                ),

                // =====================================
                // NEW: CREDIT PAYMENT
                //
                // requiresDetails = true
                //
                // This instructs useChatbotCheckout.js
                // to enter the PAYMENT_DETAILS step.
                //
                // Expected payment details:
                //
                // {
                //     "creditCashAmount": 3000.00
                // }
                //
                // Example:
                //
                // Final order total: LKR 8,370.00
                // Planned cash:      LKR 3,000.00
                // Requested credit:  LKR 5,370.00
                //
                // Planned cash is NOT confirmed cash.
                //
                // The amount actually outstanding
                // remains the full order total until
                // a payment is recorded and verified.
                // =====================================

                availablePaymentMethod(

                        "CREDIT",

                        "Credit",

                        true,

                        "How much of your order total do you " +
                        "intend to pay in cash?\n\n" +

                        "Please enter the amount in LKR. " +
                        "Enter 0 if you wish to request credit " +
                        "for the entire bill.\n\n" +

                        "The remaining credit amount will be " +
                        "calculated from the verified order total.",

                        "Allows the customer to specify a planned " +
                        "cash payment and request credit for the " +
                        "remaining bill amount. Actual payments " +
                        "are recorded separately after delivery."
                )
        );
    }

    // =====================================================
    // 7. GET WHOLESALE CHECKOUT CONTEXT
    //
    // Endpoint:
    //
    // GET /api/wholesale/checkout/context
    //
    // Called after successful chatbot login.
    //
    // Responsibilities:
    //
    // - Verify authenticated customer.
    // - Verify account role.
    // - Verify enabled status.
    // - Verify mandatory password-change status.
    // - Return customer details.
    // - Return checkout eligibility.
    // - Return available payment methods.
    //
    // This is a read-only operation.
    //
    // No order creation.
    // No stock modification.
    // No vehicle assignment.
    // No payment confirmation.
    // =====================================================

    @Transactional(readOnly = true)
    public WholesaleCheckoutContextResponse getCheckoutContext(
            String customerEmail
    ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED CUSTOMER
        // =============================================

        WholesaleCustomer customer =
                getWholesaleCustomer(
                        customerEmail
                );

        // =============================================
        // STEP 2: LOAD DELIVERY CONTEXT
        // =============================================

        WholesaleCheckoutContextResponse.DeliveryContext
                delivery =

                getDeliveryContext();

        // =============================================
        // STEP 3: GET AVAILABLE PAYMENT METHODS
        //
        // CASH
        // BANK_TRANSFER
        // CHEQUE
        // CREDIT
        // =============================================

        List<
                WholesaleCheckoutContextResponse.PaymentMethodContext
                > paymentMethods =

                getAvailablePaymentMethods(
                        customer
                );

        // =============================================
        // STEP 4: VERIFY CHECKOUT ELIGIBILITY
        // =============================================

        boolean canOrder =

                customer.enabled() &&

                !customer.mustChangePassword() &&

                "WHOLESALE".equals(
                        normalizeRole(
                                customer.role()
                        )
                ) &&

                !paymentMethods.isEmpty();

        // =============================================
        // STEP 5: BUILD EXISTING CONTEXT RESPONSE
        //
        // Existing DTO constructor preserved.
        // =============================================

        return new WholesaleCheckoutContextResponse(

                customer.id(),

                customer.fullName(),

                normalizeRole(
                        customer.role()
                ),

                customer.enabled(),

                customer.mustChangePassword(),

                canOrder,

                delivery,

                paymentMethods
        );
    }

    // =====================================================
    // 8. NEW: GENERATE FINAL WHOLESALE ORDER QUOTATION
    //
    // Intended endpoint:
    //
    // POST /api/wholesale/checkout/quote
    //
    // Called after:
    //
    // - Product selection confirmation.
    // - Customer authentication.
    // - Delivery information collection.
    // - Payment method selection.
    // - Credit cash amount collection, if required.
    //
    // WholesaleOrderService handles:
    //
    // - Complete product selection validation.
    // - Duplicate product/flavour prevention.
    // - Minimum wholesale quantities.
    // - Current catalogue prices.
    // - Product subtotal.
    // - Delivery charge.
    // - Tax amount.
    // - Final total.
    // - Planned credit cash amount validation.
    // - Requested credit calculation.
    // - Customer-specific quotation ownership.
    // - Quotation reference and expiration.
    //
    // No order is created by this method.
    //
    // No cash or credit payment is recorded.
    //
    // This method is deliberately not marked
    // readOnly because WholesaleOrderService
    // uses database row locks during pricing.
    // =====================================================

    public WholesaleCheckoutQuoteResponse quoteOrder(
            String email,

            WholesaleCheckoutQuoteRequest request
    ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED EMAIL
        // =============================================

        String authenticatedEmail =
                requireAuthenticatedEmail(
                        email
                );

        // =============================================
        // STEP 2: VALIDATE QUOTATION REQUEST
        // =============================================

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Order quotation details are required."
            );
        }

        // =============================================
        // STEP 3: VERIFY WHOLESALE CUSTOMER
        // =============================================

        WholesaleCustomer customer =
                getWholesaleCustomer(
                        authenticatedEmail
                );

        // =============================================
        // STEP 4: VERIFY PAYMENT METHOD ELIGIBILITY
        //
        // Only backend-provided checkout methods
        // can be selected.
        // =============================================

        String selectedPaymentMethod =
                request.paymentMethod();

        if (
                selectedPaymentMethod == null ||

                selectedPaymentMethod.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Payment method is required."
            );
        }

        String normalizedMethod =
                selectedPaymentMethod
                        .trim()
                        .toUpperCase(Locale.ROOT)
                        .replaceAll(
                                "[\\s_-]+",
                                "_"
                        );

        if ("BANK".equals(normalizedMethod)) {

            normalizedMethod =
                    "BANK_TRANSFER";
        }

        final String paymentMethod =
                normalizedMethod;

        boolean eligiblePaymentMethod =
                getAvailablePaymentMethods(
                        customer
                )
                .stream()
                .anyMatch(
                        method ->

                                method.code().equals(
                                        paymentMethod
                                ) &&

                                method.available() &&

                                method.eligible() &&

                                !method.disabled()
                );

        if (!eligiblePaymentMethod) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,

                    "The selected payment method is not " +
                    "available for your wholesale account."
            );
        }

        // =============================================
        // STEP 5: VERIFY CREDIT PAYMENT INFORMATION
        //
        // Zero is allowed for full-credit requests.
        //
        // WholesaleOrderService independently validates:
        //
        // - Non-negative amount.
        // - Maximum two decimal places.
        // - Supported monetary range.
        // - Amount not exceeding the final bill.
        //
        // Do not calculate the requested credit
        // using frontend-supplied prices.
        // =============================================

        if ("CREDIT".equals(paymentMethod)) {

            if (
                    request.paymentDetails() == null ||

                    request.paymentDetails()
                            .creditCashAmount() == null
            ) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,

                        "Please enter the amount you intend " +
                        "to pay in cash."
                );
            }

            if (
                    request.paymentDetails()
                            .creditCashAmount()
                            .signum() < 0
            ) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,

                        "The planned cash amount cannot be negative."
                );
            }

        } else {

            // Other payment methods must not contain
            // a credit-specific planned cash amount.

            if (
                    request.paymentDetails() != null &&

                    request.paymentDetails()
                            .creditCashAmount() != null
            ) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,

                        "A credit cash amount is only permitted " +
                        "when Credit is selected."
                );
            }
        }

        // =============================================
        // STEP 6: GENERATE AUTHORITATIVE QUOTATION
        //
        // Matches the previously updated method:
        //
        // WholesaleOrderService.quoteOrder(
        //     WholesaleCheckoutQuoteRequest request,
        //     String customerEmail
        // )
        //
        // All pricing and totals are calculated
        // using the existing factory database.
        // =============================================

        WholesaleCheckoutQuoteResponse quote =
                orderService.quoteOrder(

                        request,

                        authenticatedEmail
                );

        // =============================================
        // STEP 7: VERIFY QUOTATION RESPONSE
        // =============================================

        if (
                quote == null ||

                quote.quoteId() == null ||

                quote.quoteId().isBlank() ||

                quote.totalAmount() == null ||

                quote.totalAmount().signum() <= 0 ||

                !"LKR".equals(
                        quote.currency()
                ) ||

                quote.expiresAt() == null
        ) {

            throw new IllegalStateException(
                    "Order service did not return " +
                    "a valid wholesale quotation."
            );
        }

        // =============================================
        // STEP 8: LOG SUCCESSFUL QUOTATION
        //
        // Do not log payment details, passwords
        // or authentication tokens.
        // =============================================

        logger.info(

                "Wholesale checkout quotation generated " +
                "for customer {}.",

                customer.id()
        );

        // =============================================
        // STEP 9: RETURN VERIFIED QUOTATION
        //
        // Includes:
        //
        // quoteId
        // currency
        // items
        // totalQuantity
        // productSubtotal
        // deliveryCharge
        // taxAmount
        // totalAmount
        // paymentMethod
        // creditCashAmount
        // requestedCredit
        // expiresAt
        // =============================================

        return quote;
    }

    // =====================================================
    // 9. VALIDATE ORDER CHECKOUT REQUEST
    //
    // Shared by the existing website checkout
    // and the new quotation-based chatbot checkout.
    //
    // The existing request key is required for
    // duplicate order prevention.
    // =====================================================

    private void validateCheckoutRequest(
            WholesaleOrderRequest request
    ) {

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Order details are required."
            );
        }

        if (request.requestKey() == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Order request key is required."
            );
        }
    }

    // =====================================================
    // 10. VERIFY SUCCESSFUL ORDER RESPONSE
    //
    // An order must have an actual backend-generated
    // order ID before success is returned.
    //
    // Reused for website and chatbot checkout.
    // =====================================================

    private WholesaleOrderResponse verifyOrderResponse(
            WholesaleOrderResponse result
    ) {

        if (
                result == null ||

                result.orderId() == null ||

                result.orderId() <= 0
        ) {

            throw new IllegalStateException(
                    "Order service did not return " +
                    "a valid wholesale order ID."
            );
        }

        logger.info(

                "Wholesale checkout completed successfully " +
                "for order {}.",

                result.orderId()
        );

        return result;
    }

    // =====================================================
    // 11. NEW: CONFIRM QUOTED WHOLESALE ORDER
    //
    // Intended endpoint:
    //
    // POST /api/wholesale/checkout/confirm
    //
    // Called only after the customer explicitly
    // confirms the final verified quotation.
    //
    // Requires:
    //
    // - Authenticated wholesale customer.
    // - Existing quotation ID.
    // - Complete WholesaleOrderRequest.
    // - Original request key.
    //
    // WholesaleOrderService verifies:
    //
    // - Quotation belongs to the customer.
    // - Quotation has not expired for a new order.
    // - Complete products and quantities match.
    // - Current prices match the accepted quotation.
    // - Delivery information matches.
    // - Selected payment method matches.
    // - Credit cash amount matches.
    // - Final order total matches.
    // - Duplicate order prevention.
    //
    // An idempotent retry can retrieve an existing
    // order without creating another order, even
    // when its original quotation has expired.
    //
    // New orders remain:
    //
    // Order status   : PLACED
    // Payment status : PENDING
    //
    // Credit cash amount is an intended payment,
    // not a confirmed cash collection.
    // =====================================================

    public WholesaleOrderResponse checkoutQuotedOrder(
            String email,

            String quoteId,

            WholesaleOrderRequest request
    ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED EMAIL
        // =============================================

        String authenticatedEmail =
                requireAuthenticatedEmail(
                        email
                );

        // =============================================
        // STEP 2: VALIDATE QUOTATION ID
        // =============================================

        if (
                quoteId == null ||

                quoteId.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "A valid order quotation is required."
            );
        }

        // =============================================
        // STEP 3: VALIDATE FINAL CHECKOUT REQUEST
        // =============================================

        validateCheckoutRequest(
                request
        );

        // =============================================
        // STEP 4: PLACE QUOTED WHOLESALE ORDER
        //
        // Matches the previously updated method:
        //
        // WholesaleOrderService.placeQuotedOrder(
        //     String quoteId,
        //     WholesaleOrderRequest request,
        //     String customerEmail
        // )
        //
        // IMPORTANT:
        //
        // Do not call ordinary placeOrder() here.
        //
        // The conversational checkout must verify
        // the accepted quotation before creating
        // a new wholesale order.
        //
        // The order service independently validates
        // customer ownership and account eligibility.
        //
        // It also resolves an existing request key
        // before enforcing quotation expiry for a
        // new order.
        //
        // Do not generate a different request key
        // when retrying an uncertain submission.
        // =============================================

        WholesaleOrderResponse result =
                orderService.placeQuotedOrder(

                        quoteId.trim(),

                        request,

                        authenticatedEmail
                );

        // =============================================
        // STEP 5: RETURN ACTUAL SAVED ORDER
        //
        // No automatic vehicle assignment.
        // No automatic payment confirmation.
        // No additional financial records.
        // =============================================

        return verifyOrderResponse(
                result
        );
    }

    // =====================================================
    // 12. EXISTING: PLACE WHOLESALE ORDER
    //
    // Existing website checkout method preserved.
    //
    // Existing signature:
    //
    // checkout(
    //     String email,
    //     WholesaleOrderRequest request
    // )
    //
    // Existing website orders do not require
    // the chatbot quotation reference.
    //
    // WholesaleOrderService handles:
    //
    // - Customer authentication.
    // - Product/flavour validation.
    // - Wholesale minimum quantities.
    // - Current catalogue prices.
    // - Order total calculations.
    // - Credit cash amount validation.
    // - Order creation.
    // - Order item creation.
    // - Duplicate request protection.
    // - Original order timestamps.
    //
    // Both website and chatbot orders continue
    // using the existing wholesale order tables.
    // =====================================================

    public WholesaleOrderResponse checkout(
            String email,

            WholesaleOrderRequest request
    ) {

        // =============================================
        // STEP 1: VALIDATE AUTHENTICATED CUSTOMER
        // =============================================

        String authenticatedEmail =
                requireAuthenticatedEmail(
                        email
                );

        // =============================================
        // STEP 2: VALIDATE CHECKOUT REQUEST
        // =============================================

        validateCheckoutRequest(
                request
        );

        // =============================================
        // STEP 3: SAVE EXISTING WHOLESALE ORDER
        //
        // Existing website checkout functionality
        // remains unchanged.
        //
        // No quotation reference is required for
        // this existing checkout method.
        // =============================================

        WholesaleOrderResponse result =
                orderService.placeOrder(

                        request,

                        authenticatedEmail
                );

        // =============================================
        // STEP 4: VERIFY SAVED ORDER RESPONSE
        // =============================================

        return verifyOrderResponse(
                result
        );
    }

    // =====================================================
    // EXISTING MANUAL DELIVERY WORKFLOW
    //
    // No automatic nearest-driver assignment.
    //
    // Do not call:
    //
    // deliveryService.assignNearestDriver(orderId);
    //
    // Newly placed orders become available through:
    //
    // GET /api/delivery/claims/orders
    //
    // Delivery persons claim available orders
    // using their selected delivery vehicles.
    //
    // DeliveryClaimService remains responsible for:
    //
    // - Validating the delivery person.
    // - Validating the selected vehicle.
    // - Claiming available orders.
    // - Preventing duplicate assignments.
    // - Managing delivery progress.
    // - Recording actual delivery completion.
    //
    // Checkout retries must not create another
    // delivery assignment.
    // =====================================================

    // =====================================================
    // EXISTING ADMIN SALES MONITORING
    //
    // No financial records are inserted here.
    //
    // Do not insert into:
    //
    // public.sales_cash_collections
    // public.wholesale_payment_records
    // public.sales_bills
    //
    // Do not record a completed sale here.
    // Do not record physical cash here.
    // Do not confirm bank transfers here.
    // Do not clear cheques here.
    // Do not settle outstanding credit here.
    //
    // Wholesale order placement and actual payment
    // collection remain separate operations.
    //
    // WholesalePaymentService and SalesCashService
    // continue handling actual payment collection.
    //
    // Credit cash amount represents the customer's
    // intended partial payment.
    //
    // It must not be treated as money received.
    //
    // The actual outstanding balance is determined
    // from confirmed payment records.
    // =====================================================
}