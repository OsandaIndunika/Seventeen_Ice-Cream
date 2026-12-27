package com.seventeen.project.controller;

import com.seventeen.project.dto.WholesaleCheckoutContextResponse;
import com.seventeen.project.dto.WholesaleCheckoutQuoteRequest;
import com.seventeen.project.dto.WholesaleCheckoutQuoteResponse;
import com.seventeen.project.dto.WholesaleOrderRequest;
import com.seventeen.project.dto.WholesaleOrderResponse;

import com.seventeen.project.service.WholesaleCheckoutService;

import jakarta.validation.Valid;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.web.server.ResponseStatusException;

// =====================================================
// WHOLESALE CHECKOUT CONTROLLER
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Base endpoint:
//
// /api/wholesale/checkout
//
// Supported endpoints:
//
// GET  /api/wholesale/checkout/context
// POST /api/wholesale/checkout/quote
// POST /api/wholesale/checkout/confirm
//
// Responsibilities:
//
// - Receive authenticated checkout requests.
// - Obtain customer identity from the JWT principal.
// - Restrict access to wholesale customer accounts.
// - Retrieve verified customer information.
// - Return current checkout eligibility.
// - Return available payment methods.
// - Generate verified final order quotations.
// - Support credit payment information.
// - Confirm explicitly accepted quotations.
// - Return actual saved wholesale orders.
//
// Supported payment methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// This controller does NOT:
//
// - Authenticate users or generate JWT tokens.
// - Independently approve customer credit.
// - Calculate prices using frontend values.
// - Independently insert wholesale orders.
// - Automatically assign delivery vehicles.
// - Confirm customer payments.
// - Record physical cash collections.
// - Record completed sales.
//
// Actual order creation remains controlled by:
//
// WholesaleCheckoutService.java
// WholesaleOrderService.java
//
// Existing payment management remains controlled by:
//
// WholesalePaymentController.java
// WholesalePaymentService.java
//
// Existing website checkout remains unchanged.
// =====================================================

@RestController
@RequestMapping(
        value = "/api/wholesale/checkout",

        produces = MediaType.APPLICATION_JSON_VALUE
)
@PreAuthorize("hasAuthority('ROLE_WHOLESALE')")
public class WholesaleCheckoutController {

    // =====================================================
    // LOGGER
    //
    // Do not log:
    //
    // - JWT tokens.
    // - Customer passwords.
    // - Customer email addresses.
    // - Private delivery addresses.
    // - GPS coordinates.
    // - Payment details.
    // =====================================================

    private static final Logger logger =
            LoggerFactory.getLogger(
                    WholesaleCheckoutController.class
            );

    // =====================================================
    // CHECKOUT SERVICE
    //
    // Contains:
    //
    // - Verified wholesale customer context.
    // - Available payment methods.
    // - Final quotation generation.
    // - Credit cash amount validation delegation.
    // - Quotation-based order confirmation.
    // - Existing checkout business functionality.
    // =====================================================

    private final WholesaleCheckoutService checkoutService;

    // =====================================================
    // CONSTRUCTOR INJECTION
    //
    // Existing service dependency preserved.
    //
    // No additional database or delivery service
    // dependency is required in this controller.
    // =====================================================

    public WholesaleCheckoutController(
            WholesaleCheckoutService checkoutService
    ) {

        this.checkoutService =
                checkoutService;
    }

    // =====================================================
    // AUTHENTICATED CUSTOMER EMAIL
    //
    // Customer identity must come from the authenticated
    // Spring Security principal.
    //
    // Never use a customer ID or email supplied by the
    // frontend as the authenticated customer identity.
    //
    // Authentication is established by the existing
    // JWT authentication filter.
    // =====================================================

    private String requireAuthenticatedEmail(
            Authentication authentication
    ) {

        // =============================================
        // VERIFY AUTHENTICATED SESSION
        // =============================================

        if (
                authentication == null ||

                !authentication.isAuthenticated() ||

                authentication instanceof
                        AnonymousAuthenticationToken
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Authentication is required."
            );
        }

        // =============================================
        // RETRIEVE AUTHENTICATED PRINCIPAL
        // =============================================

        String email =
                authentication.getName();

        if (
                email == null ||

                email.isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Authenticated customer information is unavailable."
            );
        }

        return email.trim();
    }

    // =====================================================
    // 1. GET AUTHENTICATED WHOLESALE CHECKOUT CONTEXT
    //
    // Endpoint:
    //
    // GET /api/wholesale/checkout/context
    //
    // Main Spring Boot backend:
    //
    // http://localhost:8080
    //
    // Required header:
    //
    // Authorization: Bearer <JWT_TOKEN>
    //
    // Called by:
    //
    // chatbotCheckoutApi.js
    //
    // defaultLoadCustomerContext()
    //
    // and:
    //
    // useChatbotCheckout.js
    //
    // activateCustomer()
    //
    // The service verifies:
    //
    // - Existing authenticated customer.
    // - WHOLESALE role.
    // - Enabled account.
    // - Mandatory password-change status.
    // - Current checkout eligibility.
    // - Available payment methods.
    //
    // UPDATED PAYMENT METHODS:
    //
    // CASH
    // BANK_TRANSFER
    // CHEQUE
    // CREDIT
    //
    // CREDIT requires additional information:
    //
    // creditCashAmount
    //
    // This is a read-only endpoint.
    //
    // No orders, payments, delivery assignments or
    // customer records are created or modified.
    // =====================================================

    @GetMapping("/context")
    public ResponseEntity<WholesaleCheckoutContextResponse>
            getCheckoutContext(

                    Authentication authentication

            ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED CUSTOMER
        // =============================================

        String customerEmail =
                requireAuthenticatedEmail(
                        authentication
                );

        // =============================================
        // STEP 2: LOG SAFE REQUEST METADATA
        //
        // Do not log the customer's email, token,
        // password or private checkout information.
        // =============================================

        logger.debug(

                "Received authenticated wholesale " +
                "checkout context request."
        );

        // =============================================
        // STEP 3: RETRIEVE VERIFIED CUSTOMER CONTEXT
        //
        // WholesaleCheckoutService validates the
        // current account against PostgreSQL.
        //
        // Frontend cannot grant itself ordering
        // eligibility or payment approval.
        // =============================================

        WholesaleCheckoutContextResponse context =
                checkoutService.getCheckoutContext(

                        customerEmail
                );

        // =============================================
        // STEP 4: VERIFY SERVICE RESPONSE
        // =============================================

        if (context == null) {

            throw new ResponseStatusException(

                    HttpStatus.INTERNAL_SERVER_ERROR,

                    "Unable to retrieve wholesale checkout information."
            );
        }

        // =============================================
        // STEP 5: LOG SAFE RESPONSE METADATA
        // =============================================

        logger.debug(

                "Wholesale checkout context generated. " +

                "Can order: {}, Available payment methods: {}",

                context.canOrder(),

                context.paymentMethods().size()
        );

        // =============================================
        // STEP 6: RETURN CUSTOMER CONTEXT
        //
        // HTTP 200 OK
        //
        // Includes:
        //
        // customerId
        // customerName
        // role
        // enabled
        // mustChangePassword
        // canOrder
        // delivery
        // paymentMethods
        //
        // Customer-specific responses must not
        // be cached by browsers or intermediaries.
        // =============================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(context);
    }

    // =====================================================
    // 2. NEW: GENERATE FINAL WHOLESALE ORDER QUOTATION
    //
    // Endpoint:
    //
    // POST /api/wholesale/checkout/quote
    //
    // Required headers:
    //
    // Authorization: Bearer <JWT_TOKEN>
    // Content-Type: application/json
    //
    // Request DTO:
    //
    // WholesaleCheckoutQuoteRequest
    //
    // Response DTO:
    //
    // WholesaleCheckoutQuoteResponse
    //
    // Called after the customer has:
    //
    // - Selected products and quantities.
    // - Confirmed the complete product selection.
    // - Logged into a wholesale account.
    // - Entered delivery details.
    // - Selected a payment method.
    // - Entered the planned cash amount for Credit,
    //   when applicable.
    //
    // This endpoint resolves the backend quotation
    // integration required by conversational checkout.
    //
    // The frontend must not supply authoritative
    // product prices or final order totals.
    //
    // WholesaleOrderService calculates all totals
    // using the current factory catalogue prices.
    //
    // This endpoint does NOT create an order.
    // =====================================================

    @PostMapping(
            value = "/quote",

            consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<WholesaleCheckoutQuoteResponse>
            quoteOrder(

                    Authentication authentication,

                    @Valid
                    @RequestBody
                    WholesaleCheckoutQuoteRequest request

            ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED CUSTOMER
        //
        // Customer identity is obtained from JWT.
        // =============================================

        String customerEmail =
                requireAuthenticatedEmail(
                        authentication
                );

        // =============================================
        // STEP 2: VALIDATE REQUEST
        //
        // Bean Validation checks the DTO fields.
        //
        // The service independently validates all
        // important checkout business rules.
        // =============================================

        if (request == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Order quotation details are required."
            );
        }

        // =============================================
        // STEP 3: LOG SAFE REQUEST METADATA
        //
        // Do not log the request body because it
        // contains private delivery and payment data.
        // =============================================

        logger.debug(

                "Received authenticated wholesale " +
                "order quotation request."
        );

        // =============================================
        // STEP 4: GENERATE VERIFIED QUOTATION
        //
        // Calls the previously updated method:
        //
        // WholesaleCheckoutService.quoteOrder(
        //     String email,
        //     WholesaleCheckoutQuoteRequest request
        // )
        //
        // The service handles:
        //
        // - Wholesale account verification.
        // - Payment method eligibility.
        // - Product identity validation.
        // - Product/flavour validation.
        // - Duplicate variant prevention.
        // - Minimum wholesale quantities.
        // - Current database prices.
        // - Verified order totals.
        // - Planned cash amount validation.
        // - Requested credit calculation.
        // - Quotation ID generation.
        // - Quotation ownership and expiration.
        // =============================================

        WholesaleCheckoutQuoteResponse quote =
                checkoutService.quoteOrder(

                        customerEmail,

                        request
                );

        // =============================================
        // STEP 5: VERIFY QUOTATION RESPONSE
        //
        // A quotation must contain a genuine
        // backend-generated reference.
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

            throw new ResponseStatusException(

                    HttpStatus.INTERNAL_SERVER_ERROR,

                    "Unable to generate a valid wholesale order quotation."
            );
        }

        // =============================================
        // STEP 6: LOG SUCCESSFUL QUOTATION
        //
        // No private financial information is logged.
        // =============================================

        logger.debug(

                "Verified wholesale order quotation " +
                "generated successfully."
        );

        // =============================================
        // STEP 7: RETURN VERIFIED ORDER QUOTATION
        //
        // HTTP 200 OK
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
        //
        // CREDIT EXAMPLE:
        //
        // totalAmount      : 8370.00
        // creditCashAmount : 3000.00
        // requestedCredit  : 5370.00
        //
        // The planned cash amount is not an
        // actual confirmed customer payment.
        //
        // No order is created at this stage.
        // =============================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(quote);
    }

    // =====================================================
    // 3. NEW: CONFIRM AND PLACE QUOTED WHOLESALE ORDER
    //
    // Endpoint:
    //
    // POST /api/wholesale/checkout/confirm
    //
    // Required query parameter:
    //
    // quoteId
    //
    // Example:
    //
    // POST /api/wholesale/checkout/confirm?quoteId=<QUOTE_ID>
    //
    // Required headers:
    //
    // Authorization: Bearer <JWT_TOKEN>
    // Content-Type: application/json
    //
    // Request DTO:
    //
    // WholesaleOrderRequest
    //
    // Response DTO:
    //
    // WholesaleOrderResponse
    //
    // This endpoint is called only after the customer
    // explicitly confirms the final verified quotation.
    //
    // The request must include the original requestKey
    // used for duplicate order prevention.
    //
    // Do not generate a different request key when
    // retrying an uncertain order submission.
    //
    // The order service independently checks:
    //
    // - Authenticated customer ownership.
    // - Quotation ownership.
    // - Quotation expiration for new orders.
    // - Product identities and quantities.
    // - Current wholesale prices.
    // - Original accepted quotation totals.
    // - Delivery information.
    // - Payment method.
    // - Planned credit cash amount.
    // - Duplicate order requests.
    //
    // New orders are created using existing tables:
    //
    // public.wholesale_orders
    // public.wholesale_order_items
    //
    // Initial order status:
    //
    // PLACED
    //
    // Initial payment status:
    //
    // PENDING
    //
    // Existing delivery claiming remains manual.
    //
    // No payment is automatically confirmed.
    // =====================================================

    @PostMapping(
            value = "/confirm",

            consumes = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<WholesaleOrderResponse>
            confirmOrder(

                    Authentication authentication,

                    @RequestParam("quoteId")
                    String quoteId,

                    @Valid
                    @RequestBody
                    WholesaleOrderRequest request

            ) {

        // =============================================
        // STEP 1: VERIFY AUTHENTICATED CUSTOMER
        // =============================================

        String customerEmail =
                requireAuthenticatedEmail(
                        authentication
                );

        // =============================================
        // STEP 2: VALIDATE QUOTATION REFERENCE
        //
        // The quotation reference must be generated
        // by the authenticated factory backend.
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

        String verifiedQuoteId =
                quoteId.trim();

        // =============================================
        // STEP 3: VALIDATE ORDER REQUEST
        // =============================================

        if (request == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Complete order details are required."
            );
        }

        // =============================================
        // STEP 4: VALIDATE REQUEST KEY
        //
        // Used for customer-specific duplicate
        // order prevention.
        //
        // The same request key must be retained
        // when retrying the same order.
        // =============================================

        if (request.requestKey() == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Order request key is required."
            );
        }

        // =============================================
        // STEP 5: LOG SAFE REQUEST METADATA
        //
        // Do not log:
        //
        // - Customer email.
        // - Request body.
        // - Quotation reference.
        // - GPS coordinates.
        // - Payment details.
        // =============================================

        logger.debug(

                "Received authenticated wholesale " +
                "order confirmation request."
        );

        // =============================================
        // STEP 6: CONFIRM QUOTATION AND PLACE ORDER
        //
        // Calls the previously updated method:
        //
        // WholesaleCheckoutService.checkoutQuotedOrder(
        //     String email,
        //     String quoteId,
        //     WholesaleOrderRequest request
        // )
        //
        // IMPORTANT:
        //
        // Do not use:
        //
        // checkoutService.checkout(email, request)
        //
        // for this conversational checkout endpoint.
        //
        // The quotation-based method ensures that
        // the accepted quote is verified before a
        // new wholesale order is created.
        //
        // WholesaleOrderService independently
        // handles the customer-specific quotation
        // and original request key.
        //
        // For a valid idempotent retry, the existing
        // order is returned without creating another.
        //
        // Do not perform a new quotation check in
        // this controller before resolving retries.
        // =============================================

        WholesaleOrderResponse order =
                checkoutService.checkoutQuotedOrder(

                        customerEmail,

                        verifiedQuoteId,

                        request
                );

        // =============================================
        // STEP 7: VERIFY ACTUAL SAVED ORDER
        //
        // A successful response requires an actual
        // positive database-generated order ID.
        //
        // No fabricated order number is returned.
        // =============================================

        if (
                order == null ||

                order.orderId() == null ||

                order.orderId() <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.INTERNAL_SERVER_ERROR,

                    "Wholesale order creation could not be confirmed."
            );
        }

        // =============================================
        // STEP 8: LOG SUCCESSFUL ORDER CONFIRMATION
        //
        // This message is suitable for both newly
        // created orders and existing orders
        // returned through idempotent retries.
        // =============================================

        logger.info(

                "Wholesale checkout confirmation completed " +
                "successfully for order {}.",

                order.orderId()
        );

        // =============================================
        // STEP 9: RETURN ACTUAL WHOLESALE ORDER
        //
        // HTTP 201 Created
        //
        // Existing WholesaleOrderResponse preserved.
        //
        // Includes:
        //
        // orderId
        // shopName
        // orderStatus
        // paymentStatus
        // paymentMethod
        // productSubtotal
        // deliveryCharge
        // taxAmount
        // finalTotal
        // deliveryLocation
        // items
        // createdAt
        // vehicleNumber
        //
        // The same successful response convention
        // is used for valid idempotent retries.
        //
        // The frontend API adapter must normalize
        // this response for the chatbot interface.
        //
        // Do not add a fabricated payment status.
        //
        // Do not automatically mark the order PAID.
        // =============================================

        return ResponseEntity

                .status(
                        HttpStatus.CREATED
                )

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(order);
    }

    // =====================================================
    // EXISTING WEBSITE CHECKOUT
    //
    // Remains controlled by the existing:
    //
    // WholesaleOrderController.java
    // WholesaleCheckoutService.java
    // WholesaleOrderService.java
    //
    // Existing endpoint:
    //
    // POST /api/wholesale/orders
    //
    // No change is made to that endpoint.
    //
    // Website checkout does not require the new
    // chatbot quotation reference.
    // =====================================================

    // =====================================================
    // CREDIT PAYMENT WORKFLOW
    //
    // During quotation:
    //
    // creditCashAmount =
    //     Amount customer intends to pay in cash.
    //
    // requestedCredit =
    //     Verified total - creditCashAmount.
    //
    // During order confirmation:
    //
    // WholesaleOrderService verifies the amount
    // against the accepted quotation.
    //
    // The intended cash amount is stored in:
    //
    // public.wholesale_orders.credit_cash_amount
    //
    // Existing PostgreSQL data type:
    //
    // NUMERIC(12,2)
    //
    // This does not create a confirmed cash payment.
    //
    // Actual payment status remains PENDING for
    // a newly placed order.
    //
    // Actual outstanding balance is calculated from
    // confirmed payment records.
    // =====================================================

    // =====================================================
    // EXISTING MANUAL DELIVERY WORKFLOW
    //
    // No automatic vehicle assignment is performed.
    //
    // Existing endpoint:
    //
    // GET /api/delivery/claims/orders
    //
    // Delivery persons claim available wholesale
    // orders using their selected delivery vehicles.
    //
    // DeliveryClaimService remains responsible for
    // assignment and delivery progress.
    // =====================================================

    // =====================================================
    // EXISTING ADMIN SALES MONITORING
    //
    // No additional financial records are created
    // by this controller.
    //
    // Do not record physical cash during checkout.
    // Do not confirm bank transfers during checkout.
    // Do not clear customer cheques during checkout.
    // Do not settle credit balances during checkout.
    //
    // Actual payment processing remains controlled by:
    //
    // WholesalePaymentController
    // WholesalePaymentService
    // SalesCashService
    //
    // Existing Admin reporting and sales monitoring
    // functionality remain unchanged.
    // =====================================================
}