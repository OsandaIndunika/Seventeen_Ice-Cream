package com.seventeen.project.service;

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

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

// =====================================================
// WHOLESALE ORDER SERVICE
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Supports:
//
// - Existing website wholesale checkout.
// - Authenticated conversational chatbot checkout.
// - Authoritative wholesale order quotations.
// - Current database catalogue pricing.
// - Minimum wholesale quantity validation.
// - Credit planned cash amount validation.
// - Requested credit calculation.
// - Quotation expiration validation.
// - Quotation price-change protection.
// - Customer-specific duplicate order prevention.
// - Existing wholesale order history.
// - Existing delivery tracking.
// - Existing order-based invoice retrieval.
//
// Actual order creation remains controlled by
// the authenticated main factory backend.
//
// Creating a quotation does not create an order.
//
// Creating an order does not confirm payment.
// =====================================================

@Service
public class WholesaleOrderService {

    private static final Logger log =
            LoggerFactory.getLogger(
                    WholesaleOrderService.class
            );

    // =====================================================
    // WHOLESALE QUANTITY REQUIREMENTS
    // =====================================================

    private static final int MIN_WHOLESALE_QUANTITY = 5;

    private static final int MAX_WHOLESALE_QUANTITY = 100000;

    private static final int MAX_ORDER_ITEMS = 100;

    // =====================================================
    // MONETARY CONSTANTS
    // =====================================================

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    // NUMERIC(12,2) maximum supported amount.

    private static final BigDecimal MAX_ORDER_AMOUNT =
            new BigDecimal("9999999999.99");

    private static final String CURRENCY =
            "LKR";

    // =====================================================
    // WHOLESALE ORDER STATUS
    // =====================================================

    private static final String INITIAL_ORDER_STATUS =
            "PLACED";

    private static final String INITIAL_PAYMENT_STATUS =
            "PENDING";

    // =====================================================
    // SUPPORTED STORED PAYMENT METHODS
    //
    // Existing database identifiers preserved.
    // =====================================================

    private static final Set<String>
            ALLOWED_PAYMENT_METHODS = Set.of(

                    "cash",

                    "bank",

                    "cheque",

                    "credit"
            );

    // =====================================================
    // WHOLESALE INVOICE ELIGIBILITY
    //
    // Existing cancelled, rejected and failed order
    // filtering remains unchanged.
    // =====================================================

    private static final Set<String>
            NON_INVOICE_ORDER_STATUSES = Set.of(

                    "CANCELLED",

                    "CANCELED",

                    "REJECTED",

                    "FAILED"
            );

    // =====================================================
    // NEW: QUOTATION CONFIGURATION
    //
    // A quotation remains valid for ten minutes.
    //
    // Temporary quotations are stored on the server,
    // not trusted from frontend request bodies.
    //
    // Maximum cache size prevents unlimited
    // accumulation of temporary quotations.
    //
    // This implementation is intended for a
    // single running backend instance.
    //
    // Unconfirmed quotations are lost on restart.
    // =====================================================

    private static final long QUOTE_VALIDITY_MINUTES = 10;

    private static final int MAX_ACTIVE_QUOTES = 1000;

    // =====================================================
    // DATABASE ACCESS
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // TEMPORARY SERVER-SIDE QUOTATIONS
    //
    // Access is synchronized using quoteLock.
    //
    // Each quotation is associated with:
    //
    // - Authenticated customer ID.
    // - Reviewed delivery information.
    // - Verified products.
    // - Verified quantities.
    // - Verified prices.
    // - Payment method.
    // - Planned credit cash amount.
    // - Quotation expiration.
    // - First claimed order request key.
    // =====================================================

    private final Object quoteLock =
            new Object();

    private final Map<String, StoredQuote> activeQuotes =
            new LinkedHashMap<>();

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing JdbcTemplate dependency preserved.
    // No additional external service dependency.
    // =====================================================

    public WholesaleOrderService(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // =====================================================
    // INTERNAL PRODUCT RECORD
    // =====================================================

    private record CatalogProduct(

            String id,

            String name,

            String size,

            String flavour,

            BigDecimal price

    ) {}

    // =====================================================
    // NEW: VERIFIED ORDER PRICING
    //
    // Shared by quotation generation and actual
    // wholesale order creation.
    //
    // Avoids maintaining two independent pricing
    // algorithms.
    // =====================================================

    private record OrderPricing(

            List<WholesaleOrderResponse.Item> items,

            int totalQuantity,

            BigDecimal productSubtotal,

            BigDecimal deliveryCharge,

            BigDecimal taxAmount,

            BigDecimal finalTotal

    ) {}

    // =====================================================
    // NEW: STORED SERVER-SIDE QUOTATION
    //
    // requestKey is initially null.
    //
    // It is associated with the quotation when the
    // customer first attempts final order creation.
    //
    // The same quotation cannot be used to create
    // multiple orders with different request keys.
    // =====================================================

    private record StoredQuote(

            Long customerId,

            WholesaleCheckoutQuoteRequest.DeliveryDetails delivery,

            WholesaleCheckoutQuoteResponse quote,

            UUID requestKey

    ) {}

    // =====================================================
    // ERROR HELPERS
    // =====================================================

    private ResponseStatusException bad(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.BAD_REQUEST,

                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.CONFLICT,

                message
        );
    }

    // =====================================================
    // RESOLVE WHOLESALE CUSTOMER FROM JWT EMAIL
    //
    // Existing website and chatbot customer identity
    // verification preserved.
    // =====================================================

    private Long getCustomerId(
            String customerEmail
    ) {

        if (isBlank(customerEmail)) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Authentication is required."
            );
        }

        List<Long> ids =
                jdbc.query(
                        """
                        SELECT id

                        FROM public.app_users

                        WHERE LOWER(email) = LOWER(?)

                          AND role = 'WHOLESALE'

                          AND enabled = TRUE
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        customerEmail.trim()
                );

        if (ids.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.FORBIDDEN,

                    "Active wholesale customer account not found."
            );
        }

        return ids.get(0);
    }

    // =====================================================
    // NEW: VERIFY QUOTED CHECKOUT ELIGIBILITY
    //
    // Checks mandatory password-change status before
    // generating or confirming a chatbot quotation.
    //
    // The current implementation uses the existing
    // active wholesale account eligibility policy.
    // =====================================================

    private void requireQuoteCustomer(
            Long customerId
    ) {

        Boolean eligible =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.app_users

                            WHERE id = ?

                              AND role = 'WHOLESALE'

                              AND enabled = TRUE

                              AND must_change_password = FALSE
                        )
                        """,

                        Boolean.class,

                        customerId
                );

        if (!Boolean.TRUE.equals(eligible)) {

            throw new ResponseStatusException(

                    HttpStatus.FORBIDDEN,

                    "Your wholesale account is not currently " +
                    "eligible to complete checkout."
            );
        }
    }

    // =====================================================
    // LOCK CUSTOMER FOR ORDER CREATION
    //
    // Serializes order placement requests belonging
    // to the same customer.
    //
    // Existing idempotency protection preserved.
    // =====================================================

    private void lockCustomerForOrder(
            Long customerId
    ) {

        List<Long> customers =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.app_users

                        WHERE id = ?

                          AND role = 'WHOLESALE'

                          AND enabled = TRUE

                        FOR UPDATE
                        """,

                        Long.class,

                        customerId
                );

        if (customers.size() != 1) {

            throw new ResponseStatusException(

                    HttpStatus.FORBIDDEN,

                    "Active wholesale customer account not found."
            );
        }
    }

    // =====================================================
    // NORMALIZE WHOLESALE PAYMENT METHOD
    //
    // Website:
    //
    // cash, bank, cheque, credit
    //
    // Chatbot:
    //
    // CASH, BANK_TRANSFER, CHEQUE, CREDIT
    //
    // Database values remain unchanged.
    // =====================================================

    private String normalizePaymentMethod(
            String value
    ) {

        if (isBlank(value)) {

            throw bad(
                    "Payment method is required."
            );
        }

        String normalized =
                value.trim()

                        .toLowerCase(Locale.ROOT)

                        .replaceAll(
                                "[\\s_-]+",
                                " "
                        );

        String paymentMethod =
                switch (normalized) {

                    case "cash" ->
                            "cash";

                    case "bank", "bank transfer" ->
                            "bank";

                    case "cheque" ->
                            "cheque";

                    case "credit" ->
                            "credit";

                    default ->
                            normalized;
                };

        if (
                !ALLOWED_PAYMENT_METHODS.contains(
                        paymentMethod
                )
        ) {

            throw bad(
                    "Invalid payment method"
            );
        }

        return paymentMethod;
    }

    // =====================================================
    // NEW: CONVERT DATABASE PAYMENT METHOD TO
    // CHATBOT PAYMENT METHOD
    // =====================================================

    private String toQuotePaymentMethod(
            String paymentMethod
    ) {

        return switch (
                normalizePaymentMethod(paymentMethod)
        ) {

            case "cash" ->
                    "CASH";

            case "bank" ->
                    "BANK_TRANSFER";

            case "cheque" ->
                    "CHEQUE";

            case "credit" ->
                    "CREDIT";

            default ->
                    throw bad(
                            "Invalid payment method"
                    );
        };
    }

    // =====================================================
    // VALIDATE WHOLESALE SELLING PRICE
    //
    // No frontend price is trusted.
    //
    // No silent monetary rounding.
    // =====================================================

    private BigDecimal validateWholesalePrice(

            BigDecimal value,

            String productId,

            String flavour

    ) {

        String description =
                productId + " / " + flavour;

        if (
                value == null ||

                value.compareTo(ZERO) <= 0
        ) {

            throw conflict(

                    "Invalid wholesale price for: " +

                    description
            );
        }

        if (
                value.compareTo(MAX_ORDER_AMOUNT) > 0
        ) {

            throw conflict(

                    "Wholesale price exceeds the supported " +

                    "monetary range for: " +

                    description
            );
        }

        try {

            return value.setScale(

                    2,

                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw conflict(

                    "Wholesale price must contain no more " +

                    "than two decimal places for: " +

                    description
            );
        }
    }

    // =====================================================
    // VALIDATE ORDER TOTAL
    // =====================================================

    private BigDecimal validateOrderTotal(
            BigDecimal total
    ) {

        if (
                total == null ||

                total.compareTo(ZERO) <= 0
        ) {

            throw bad(

                    "Wholesale order total must be " +

                    "greater than zero."
            );
        }

        if (
                total.compareTo(MAX_ORDER_AMOUNT) > 0
        ) {

            throw bad(

                    "Wholesale order total exceeds " +

                    "the supported monetary range."
            );
        }

        try {

            return total.setScale(

                    2,

                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw conflict(

                    "Wholesale order total must contain " +

                    "no more than two decimal places."
            );
        }
    }

    // =====================================================
    // NEW: VALIDATE PLANNED CREDIT CASH AMOUNT
    //
    // CREDIT:
    //
    // - Cash amount is required.
    // - Cash amount must be zero or positive.
    // - Cash amount cannot exceed the final bill.
    // - Cash amount must fit the existing monetary range.
    // - A maximum of two decimal places is supported.
    //
    // NON-CREDIT:
    //
    // creditCashAmount must be null.
    //
    // Example:
    //
    // Final order total: Rs. 8,370.00
    // Planned cash:     Rs. 3,000.00
    // Requested credit: Rs. 5,370.00
    //
    // The planned cash amount does not represent
    // actual confirmed payment.
    // =====================================================

    private BigDecimal validateCreditCashAmount(

            String paymentMethod,

            BigDecimal creditCashAmount,

            BigDecimal finalTotal

    ) {

        // =============================================
        // NON-CREDIT PAYMENT
        // =============================================

        if (!"credit".equals(paymentMethod)) {

            if (creditCashAmount != null) {

                throw bad(

                        "A planned credit cash amount is allowed " +

                        "only for credit orders."
                );
            }

            return null;
        }

        // =============================================
        // CREDIT CASH AMOUNT IS REQUIRED
        // =============================================

        if (creditCashAmount == null) {

            throw bad(

                    "Enter the amount you are planning " +

                    "to pay in cash for the credit order."
            );
        }

        // =============================================
        // NO NEGATIVE CASH AMOUNT
        // =============================================

        if (
                creditCashAmount.compareTo(ZERO) < 0
        ) {

            throw bad(

                    "Planned cash amount cannot be negative."
            );
        }

        // =============================================
        // VALIDATE MONETARY SCALE
        // =============================================

        BigDecimal validatedCashAmount;

        try {

            validatedCashAmount =
                    creditCashAmount.setScale(

                            2,

                            RoundingMode.UNNECESSARY
                    );

        } catch (ArithmeticException ex) {

            throw bad(

                    "Planned cash amount must contain no " +

                    "more than two decimal places."
            );
        }

        // =============================================
        // VALIDATE MAXIMUM SUPPORTED AMOUNT
        // =============================================

        if (
                validatedCashAmount.compareTo(
                        MAX_ORDER_AMOUNT
                ) > 0
        ) {

            throw bad(

                    "Planned cash amount exceeds the " +

                    "supported monetary range."
            );
        }

        // =============================================
        // CASH AMOUNT MUST NOT EXCEED VERIFIED BILL
        // =============================================

        if (
                validatedCashAmount.compareTo(
                        finalTotal
                ) > 0
        ) {

            throw bad(

                    "Planned cash amount cannot exceed " +

                    "the final order total of Rs. " +

                    finalTotal.toPlainString() +

                    "."
            );
        }

        return validatedCashAmount;
    }

    // =====================================================
    // NEW: CALCULATE REQUESTED CREDIT
    //
    // Requested credit =
    //
    // Verified final total - planned cash amount
    //
    // Non-credit orders return null.
    //
    // No payment is confirmed by this calculation.
    // =====================================================

    private BigDecimal calculateRequestedCredit(

            String paymentMethod,

            BigDecimal finalTotal,

            BigDecimal creditCashAmount

    ) {

        if (!"credit".equals(paymentMethod)) {

            return null;
        }

        if (creditCashAmount == null) {

            throw bad(

                    "Planned credit cash amount is required."
            );
        }

        return finalTotal

                .subtract(
                        creditCashAmount
                )

                .setScale(

                        2,

                        RoundingMode.UNNECESSARY
                );
    }

    // =====================================================
    // GET CURRENT WHOLESALE PRICE
    //
    // Product information:
    //
    // public.wholesale_products
    //
    // Current wholesale price:
    //
    // public.wholesale_price_catalog.unit_price
    //
    // Existing product validation preserved.
    //
    // FOR SHARE prevents selected catalogue prices
    // from changing during actual order creation.
    //
    // Used by both quotation and order placement.
    // =====================================================

    private CatalogProduct getProduct(

            String productId,

            String flavour

    ) {

        if (isBlank(productId)) {

            throw bad(

                    "Product ID is required."
            );
        }

        if (isBlank(flavour)) {

            throw bad(

                    "Product flavour is required."
            );
        }

        String selectedProductId =
                productId.trim();

        String selectedFlavour =
                flavour.trim();

        // =============================================
        // VERIFY ACTIVE PRODUCT
        // =============================================

        Boolean productExists =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.wholesale_products

                            WHERE id = ?

                              AND active = TRUE
                        )
                        """,

                        Boolean.class,

                        selectedProductId
                );

        if (!Boolean.TRUE.equals(productExists)) {

            throw bad(

                    "Unknown or inactive product: " +

                    selectedProductId
            );
        }

        // =============================================
        // RETRIEVE ACTUAL WHOLESALE PRICE
        // =============================================

        List<CatalogProduct> products =
                jdbc.query(
                        """
                        SELECT

                            p.id,

                            p.name,

                            p.size,

                            c.flavour,

                            c.unit_price

                        FROM public.wholesale_products p

                        JOIN public.wholesale_price_catalog c

                            ON c.product_id = p.id

                        WHERE p.id = ?

                          AND p.active = TRUE

                          AND LOWER(TRIM(c.flavour)) =

                              LOWER(TRIM(?))

                        FOR SHARE OF p, c
                        """,

                        (rs, rowNum) ->
                                new CatalogProduct(

                                        rs.getString("id"),

                                        rs.getString("name"),

                                        rs.getString("size"),

                                        rs.getString("flavour"),

                                        rs.getBigDecimal("unit_price")
                                ),

                        selectedProductId,

                        selectedFlavour
                );

        if (products.isEmpty()) {

            throw bad(

                    "No wholesale price is configured for: " +

                    selectedProductId +

                    " / " +

                    selectedFlavour
            );
        }

        // Reject ambiguous price records.

        if (products.size() > 1) {

            throw conflict(

                    "Duplicate wholesale price records found for: " +

                    selectedProductId +

                    " / " +

                    selectedFlavour
            );
        }

        CatalogProduct product =
                products.get(0);

        BigDecimal validatedPrice =
                validateWholesalePrice(

                        product.price(),

                        selectedProductId,

                        selectedFlavour
                );

        return new CatalogProduct(

                product.id(),

                product.name(),

                product.size(),

                product.flavour(),

                validatedPrice
        );
    }

    // =====================================================
    // FIND EXISTING CUSTOMER ORDER
    //
    // Customer-specific request key lookup.
    //
    // Existing order prices and timestamps must
    // never be overwritten by a request retry.
    // =====================================================

    private Long findExistingOrder(

            UUID requestKey,

            Long customerId

    ) {

        List<Long> ids =
                jdbc.query(
                        """
                        SELECT id

                        FROM public.wholesale_orders

                        WHERE request_key = ?

                          AND customer_id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        requestKey,

                        customerId
                );

        if (ids.size() > 1) {

            throw conflict(

                    "Duplicate wholesale order request " +

                    "records were found."
            );
        }

        return ids.isEmpty()

                ? null

                : ids.get(0);
    }

    // =====================================================
    // VALIDATE COMPLETE ORDER ITEM
    //
    // Existing wholesale minimum and maximum
    // quantity requirements preserved.
    // =====================================================

    private void validateOrderItem(
            WholesaleOrderRequest.OrderItem item
    ) {

        if (
                item == null ||

                isBlank(item.productId()) ||

                isBlank(item.selectedFlavour()) ||

                item.quantity() == null
        ) {

            throw bad(

                    "Each item requires product ID, " +

                    "flavour and quantity."
            );
        }

        if (item.quantity() < 1) {

            throw bad(

                    "Quantity must be at least one."
            );
        }

        if (
                item.quantity() <
                MIN_WHOLESALE_QUANTITY
        ) {

            int remainingQuantity =
                    MIN_WHOLESALE_QUANTITY
                            - item.quantity();

            throw bad(

                    "Minimum quantity is " +

                    MIN_WHOLESALE_QUANTITY +

                    " per product/flavour. " +

                    item.productId().trim() +

                    " / " +

                    item.selectedFlavour().trim() +

                    " requires " +

                    remainingQuantity +

                    " more unit(s)."
            );
        }

        if (
                item.quantity() >
                MAX_WHOLESALE_QUANTITY
        ) {

            throw bad(

                    "Maximum quantity is " +

                    MAX_WHOLESALE_QUANTITY +

                    " per product/flavour."
            );
        }
    }

    // =====================================================
    // CREATE PRODUCT VARIANT KEY
    //
    // Preserves case-sensitive product IDs.
    //
    // Flavour comparison is case-insensitive.
    // =====================================================

    private String variantKey(

            String productId,

            String flavour

    ) {

        return productId.trim() +

                "\u0000" +

                flavour.trim()
                        .toLowerCase(Locale.ROOT);
    }

    // =====================================================
    // NEW: CALCULATE AUTHORITATIVE ORDER PRICING
    //
    // Shared by:
    //
    // quoteOrder()
    // placeOrder()
    // placeQuotedOrder()
    //
    // Uses only actual database catalogue prices.
    //
    // Does not create orders or financial records.
    //
    // Existing zero delivery charge and zero tax
    // calculations remain unchanged.
    // =====================================================

    private OrderPricing calculateOrderPricing(

            List<WholesaleOrderRequest.OrderItem> items

    ) {

        // =============================================
        // VALIDATE COMPLETE PRODUCT SELECTION
        // =============================================

        if (
                items == null ||

                items.isEmpty()
        ) {

            throw bad(

                    "Order must contain at least one product."
            );
        }

        if (
                items.size() >
                MAX_ORDER_ITEMS
        ) {

            throw bad(

                    "An order can contain a maximum of " +

                    MAX_ORDER_ITEMS +

                    " product/flavour entries."
            );
        }

        List<WholesaleOrderResponse.Item> orderItems =
                new ArrayList<>();

        Set<String> uniqueVariants =
                new HashSet<>();

        BigDecimal productSubtotal =
                ZERO;

        int totalQuantity = 0;

        // =============================================
        // VERIFY EACH PRODUCT VARIANT
        // =============================================

        for (
                WholesaleOrderRequest.OrderItem item
                : items
        ) {

            validateOrderItem(item);

            String productId =
                    item.productId().trim();

            String flavour =
                    item.selectedFlavour().trim();

            String key =
                    variantKey(

                            productId,

                            flavour
                    );

            // =========================================
            // REJECT DUPLICATE PRODUCT VARIANTS
            // =========================================

            if (!uniqueVariants.add(key)) {

                throw bad(

                        "Duplicate product/flavour: " +

                        productId +

                        " / " +

                        flavour
                );
            }

            // =========================================
            // FETCH AUTHORITATIVE CATALOGUE PRICE
            // =========================================

            CatalogProduct product =
                    getProduct(

                            productId,

                            flavour
                    );

            BigDecimal currentWholesalePrice =
                    product.price();

            // =========================================
            // CALCULATE VERIFIED LINE TOTAL
            // =========================================

            BigDecimal lineTotal =
                    validateOrderTotal(

                            currentWholesalePrice.multiply(

                                    BigDecimal.valueOf(
                                            item.quantity()
                                    )
                            )
                    );

            // =========================================
            // CALCULATE PRODUCT SUBTOTAL
            // =========================================

            productSubtotal =
                    validateOrderTotal(

                            productSubtotal.add(
                                    lineTotal
                            )
                    );

            // Maximum 100 entries × 100000 units.

            totalQuantity += item.quantity();

            // =========================================
            // RETAIN ACTUAL DATABASE PRODUCT DETAILS
            // =========================================

            orderItems.add(

                    new WholesaleOrderResponse.Item(

                            product.id(),

                            product.name(),

                            product.flavour(),

                            product.size(),

                            item.quantity(),

                            currentWholesalePrice,

                            lineTotal
                    )
            );
        }

        // =============================================
        // EXISTING DELIVERY AND TAX POLICY
        // =============================================

        BigDecimal deliveryCharge =
                ZERO;

        BigDecimal taxAmount =
                ZERO;

        BigDecimal finalTotal =
                validateOrderTotal(

                        productSubtotal

                                .add(deliveryCharge)

                                .add(taxAmount)
                );

        return new OrderPricing(

                List.copyOf(orderItems),

                totalQuantity,

                productSubtotal,

                deliveryCharge,

                taxAmount,

                finalTotal
        );
    }

    // =====================================================
    // NEW: VALIDATE GPS COORDINATES
    //
    // Used for both quotation and actual checkout.
    // =====================================================

    private void validateCoordinates(

            BigDecimal latitude,

            BigDecimal longitude

    ) {

        if (
                latitude == null ||

                longitude == null
        ) {

            throw bad(

                    "Complete delivery GPS coordinates are required."
            );
        }

        if (

                latitude.compareTo(
                        BigDecimal.valueOf(-90)
                ) < 0 ||

                latitude.compareTo(
                        BigDecimal.valueOf(90)
                ) > 0 ||

                longitude.compareTo(
                        BigDecimal.valueOf(-180)
                ) < 0 ||

                longitude.compareTo(
                        BigDecimal.valueOf(180)
                ) > 0
        ) {

            throw bad(

                    "Invalid delivery GPS coordinates."
            );
        }
    }

    // =====================================================
    // NEW: VALIDATE QUOTATION DELIVERY INFORMATION
    // =====================================================

    private void validateQuoteDelivery(

            WholesaleCheckoutQuoteRequest.DeliveryDetails delivery

    ) {

        if (
                delivery == null ||

                isBlank(delivery.address()) ||

                isBlank(delivery.phone()) ||

                delivery.location() == null
        ) {

            throw bad(

                    "Complete delivery information is required."
            );
        }

        validateCoordinates(

                delivery.location().latitude(),

                delivery.location().longitude()
        );
    }

    // =====================================================
    // NEW: REMOVE EXPIRED QUOTATIONS
    //
    // Must be called while holding quoteLock.
    //
    // Expired references cannot be used to create
    // another order.
    //
    // Already-created orders remain accessible
    // through the existing request-key lookup.
    // =====================================================

    private void removeExpiredQuotes(
            OffsetDateTime now
    ) {

        activeQuotes.entrySet().removeIf(

                entry ->

                        !entry.getValue()
                                .quote()
                                .expiresAt()
                                .isAfter(now)
        );
    }

    // =====================================================
    // NEW: STORE VERIFIED SERVER-SIDE QUOTATION
    //
    // Temporary quotations are bound to the
    // authenticated customer ID.
    //
    // No wholesale order is created here.
    // =====================================================

    private void storeQuote(
            StoredQuote storedQuote
    ) {

        synchronized (quoteLock) {

            removeExpiredQuotes(
                    OffsetDateTime.now(
                            ZoneOffset.UTC
                    )
            );

            if (
                    activeQuotes.size() >=
                    MAX_ACTIVE_QUOTES
            ) {

                throw new ResponseStatusException(

                        HttpStatus.TOO_MANY_REQUESTS,

                        "Quotation service is currently busy. " +

                        "Please try again shortly."
                );
            }

            String quoteId =
                    storedQuote.quote().quoteId();

            if (
                    activeQuotes.containsKey(quoteId)
            ) {

                throw conflict(

                        "Unable to create a unique quotation reference. " +

                        "Please try again."
                );
            }

            activeQuotes.put(

                    quoteId,

                    storedQuote
            );
        }
    }

    // =====================================================
    // NEW: RETRIEVE VERIFIED CUSTOMER QUOTATION
    //
    // Checks:
    //
    // - Quotation exists.
    // - Quotation belongs to the authenticated customer.
    // - Quotation has not expired.
    // - Quotation has not been claimed using another
    //   order request key.
    // =====================================================

    private StoredQuote requireStoredQuote(

            String quoteId,

            Long customerId,

            UUID requestKey

    ) {

        if (isBlank(quoteId)) {

            throw bad(

                    "A verified quotation reference is required."
            );
        }

        synchronized (quoteLock) {

            OffsetDateTime now =
                    OffsetDateTime.now(
                            ZoneOffset.UTC
                    );

            removeExpiredQuotes(now);

            StoredQuote storedQuote =
                    activeQuotes.get(
                            quoteId.trim()
                    );

            if (
                    storedQuote == null ||

                    !storedQuote.customerId()
                            .equals(customerId)
            ) {

                throw conflict(

                        "The quotation is unavailable or has expired. " +

                        "Please obtain a new quotation."
                );
            }

            if (
                    storedQuote.requestKey() != null &&

                    !storedQuote.requestKey()
                            .equals(requestKey)
            ) {

                throw conflict(

                        "This quotation has already been used " +

                        "with another order confirmation reference."
                );
            }

            return storedQuote;
        }
    }

    // =====================================================
    // NEW: CLAIM QUOTATION FOR ORDER SUBMISSION
    //
    // The same quotation may be retried with its
    // original request key.
    //
    // It cannot be used with another request key
    // to create a second order.
    //
    // Called after quotation and price comparison.
    //
    // The customer database row is already locked
    // by the actual order transaction.
    // =====================================================

    private void claimQuote(

            String quoteId,

            Long customerId,

            UUID requestKey

    ) {

        synchronized (quoteLock) {

            StoredQuote storedQuote =
                    requireStoredQuote(

                            quoteId,

                            customerId,

                            requestKey
                    );

            activeQuotes.put(

                    quoteId.trim(),

                    new StoredQuote(

                            storedQuote.customerId(),

                            storedQuote.delivery(),

                            storedQuote.quote(),

                            requestKey
                    )
            );
        }
    }

    // =====================================================
    // NEW: GENERATE AUTHORITATIVE WHOLESALE QUOTATION
    //
    // Intended endpoint:
    //
    // POST /api/wholesale/checkout/quote
    //
    // This method:
    //
    // - Authenticates the wholesale customer.
    // - Verifies delivery information.
    // - Verifies selected payment method.
    // - Retrieves actual wholesale catalogue prices.
    // - Validates all product quantities.
    // - Calculates monetary totals.
    // - Validates planned credit cash amount.
    // - Calculates requested credit balance.
    // - Generates a temporary quotation reference.
    //
    // No wholesale order is created.
    //
    // No payment is recorded or confirmed.
    //
    // Uses a normal transaction instead of a
    // read-only transaction because getProduct()
    // uses PostgreSQL FOR SHARE row locking.
    // =====================================================

    @Transactional
    public WholesaleCheckoutQuoteResponse quoteOrder(

            WholesaleCheckoutQuoteRequest request,

            String customerEmail

    ) {

        // =============================================
        // STEP 1: VALIDATE REQUEST
        // =============================================

        if (request == null) {

            throw bad(

                    "Quotation details are required."
            );
        }

        // =============================================
        // STEP 2: VERIFY WHOLESALE CUSTOMER
        // =============================================

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        requireQuoteCustomer(
                customerId
        );

        // =============================================
        // STEP 3: VERIFY DELIVERY INFORMATION
        // =============================================

        validateQuoteDelivery(
                request.delivery()
        );

        // =============================================
        // STEP 4: NORMALIZE PAYMENT METHOD
        // =============================================

        String paymentMethod =
                normalizePaymentMethod(
                        request.paymentMethod()
                );

        // =============================================
        // STEP 5: VALIDATE PRODUCT SELECTION
        // =============================================

        if (
                request.items() == null ||

                request.items().isEmpty()
        ) {

            throw bad(

                    "At least one product is required."
            );
        }

        if (
                request.items().size() >
                MAX_ORDER_ITEMS
        ) {

            throw bad(

                    "A quotation can contain a maximum of " +

                    MAX_ORDER_ITEMS +

                    " product/flavour entries."
            );
        }

        // =============================================
        // STEP 6: CONVERT QUOTATION ITEMS
        //
        // Chatbot request uses "flavour".
        //
        // Existing order request uses
        // "selectedFlavour".
        //
        // Convert without accepting browser prices.
        // =============================================

        List<WholesaleOrderRequest.OrderItem> requestedItems =
                new ArrayList<>();

        for (
                WholesaleCheckoutQuoteRequest.QuoteItem item

                : request.items()
        ) {

            if (item == null) {

                throw bad(

                        "Invalid product selection."
                );
            }

            requestedItems.add(

                    new WholesaleOrderRequest.OrderItem(

                            item.productId(),

                            item.flavour(),

                            item.quantity()
                    )
            );
        }

        // =============================================
        // STEP 7: CALCULATE AUTHORITATIVE PRICES
        // =============================================

        OrderPricing pricing =
                calculateOrderPricing(
                        requestedItems
                );

        // =============================================
        // STEP 8: VALIDATE PLANNED CREDIT CASH
        // =============================================

        BigDecimal creditCashAmount =
                validateCreditCashAmount(

                        paymentMethod,

                        request.plannedCashAmount(),

                        pricing.finalTotal()
                );

        // =============================================
        // STEP 9: CALCULATE REQUESTED CREDIT
        // =============================================

        BigDecimal requestedCredit =
                calculateRequestedCredit(

                        paymentMethod,

                        pricing.finalTotal(),

                        creditCashAmount
                );

        // =============================================
        // STEP 10: BUILD VERIFIED QUOTATION ITEMS
        // =============================================

        List<WholesaleCheckoutQuoteResponse.QuoteItem>
                quoteItems = new ArrayList<>();

        for (
                WholesaleOrderResponse.Item item

                : pricing.items()
        ) {

            quoteItems.add(

                    new WholesaleCheckoutQuoteResponse.QuoteItem(

                            item.productId(),

                            item.productName(),

                            item.size(),

                            item.selectedFlavour(),

                            item.quantity(),

                            item.price(),

                            item.lineTotal()
                    )
            );
        }

        // =============================================
        // STEP 11: GENERATE QUOTATION REFERENCE
        // =============================================

        String quoteId =
                UUID.randomUUID()
                        .toString();

        // =============================================
        // STEP 12: CALCULATE QUOTATION EXPIRATION
        // =============================================

        OffsetDateTime expiresAt =
                OffsetDateTime

                        .now(
                                ZoneOffset.UTC
                        )

                        .plusMinutes(
                                QUOTE_VALIDITY_MINUTES
                        );

        // =============================================
        // STEP 13: BUILD AUTHORITATIVE RESPONSE
        // =============================================

        WholesaleCheckoutQuoteResponse response =
                new WholesaleCheckoutQuoteResponse(

                        quoteId,

                        CURRENCY,

                        quoteItems,

                        pricing.totalQuantity(),

                        pricing.productSubtotal(),

                        pricing.deliveryCharge(),

                        pricing.taxAmount(),

                        pricing.finalTotal(),

                        toQuotePaymentMethod(
                                paymentMethod
                        ),

                        creditCashAmount,

                        requestedCredit,

                        expiresAt
                );

        // =============================================
        // STEP 14: STORE CUSTOMER-SPECIFIC QUOTATION
        //
        // Initial requestKey is null.
        //
        // It will be associated when the customer
        // attempts actual order confirmation.
        // =============================================

        storeQuote(

                new StoredQuote(

                        customerId,

                        request.delivery(),

                        response,

                        null
                )
        );

        log.debug(

                "Wholesale quotation generated for customer {}.",

                customerId
        );

        // =============================================
        // STEP 15: RETURN VERIFIED QUOTATION
        //
        // No database order INSERT has occurred.
        // =============================================

        return response;
    }

    // =====================================================
    // NEW: COMPARE MONETARY VALUES
    //
    // BigDecimal.compareTo() ignores differences in
    // equivalent decimal scale.
    //
    // Example:
    //
    // 3000.0 and 3000.00 are equivalent.
    // =====================================================

    private boolean sameAmount(

            BigDecimal first,

            BigDecimal second

    ) {

        if (
                first == null ||

                second == null
        ) {

            return first == second;
        }

        return first.compareTo(second) == 0;
    }

    // =====================================================
    // NEW: NORMALIZE OPTIONAL TEXT FOR COMPARISON
    // =====================================================

    private String comparableText(
            String value
    ) {

        return value == null

                ? ""

                : value.strip();
    }

    // =====================================================
    // NEW: VERIFY QUOTED DELIVERY INFORMATION
    //
    // Ensure the final order does not silently change
    // the address, contact phone, GPS coordinates or
    // delivery notes reviewed in the quotation.
    //
    // Other required order-header fields, such as
    // shop name, city and billing information,
    // are validated by the existing order request.
    // =====================================================

    private void verifyQuotedDelivery(

            StoredQuote storedQuote,

            WholesaleOrderRequest request

    ) {

        WholesaleCheckoutQuoteRequest.DeliveryDetails
                quotedDelivery =

                storedQuote.delivery();

        WholesaleOrderRequest.DeliveryLocation
                actualDelivery =

                request.deliveryLocation();

        if (
                quotedDelivery == null ||

                quotedDelivery.location() == null ||

                actualDelivery == null
        ) {

            throw conflict(

                    "Delivery information could not be verified."
            );
        }

        if (
                !comparableText(
                        quotedDelivery.address()
                ).equals(

                        comparableText(
                                actualDelivery.streetAddress()
                        )
                )
        ) {

            throw conflict(

                    "Delivery address has changed. " +

                    "Please request a new quotation."
            );
        }

        if (
                !comparableText(
                        quotedDelivery.phone()
                ).equals(

                        comparableText(
                                request.phone()
                        )
                )
        ) {

            throw conflict(

                    "Delivery contact number has changed. " +

                    "Please request a new quotation."
            );
        }

        if (
                !sameAmount(

                        quotedDelivery.location().latitude(),

                        actualDelivery.latitude()
                ) ||

                !sameAmount(

                        quotedDelivery.location().longitude(),

                        actualDelivery.longitude()
                )
        ) {

            throw conflict(

                    "Delivery location has changed. " +

                    "Please request a new quotation."
            );
        }

        if (
                !comparableText(
                        quotedDelivery.notes()
                ).equals(

                        comparableText(
                                actualDelivery.deliveryInstructions()
                        )
                )
        ) {

            throw conflict(

                    "Delivery instructions have changed. " +

                    "Please request a new quotation."
            );
        }
    }

    // =====================================================
    // NEW: VERIFY QUOTATION AGAINST FINAL ORDER
    //
    // Called inside the actual order transaction
    // after current database prices are retrieved
    // and protected using FOR SHARE locks.
    //
    // Rejects:
    //
    // - Changed products.
    // - Changed flavours.
    // - Changed quantities.
    // - Changed unit prices.
    // - Changed subtotals.
    // - Changed delivery charges.
    // - Changed taxes.
    // - Changed final order total.
    // - Changed selected payment method.
    // - Changed planned cash amount.
    //
    // Item ordering does not affect comparison.
    // =====================================================

    private void verifyQuotation(

            StoredQuote storedQuote,

            WholesaleOrderRequest request,

            OrderPricing pricing,

            String paymentMethod,

            BigDecimal creditCashAmount

    ) {

        WholesaleCheckoutQuoteResponse quote =
                storedQuote.quote();

        // =============================================
        // VERIFY QUOTATION EXPIRATION
        // =============================================

        if (
                quote.expiresAt() == null ||

                !quote.expiresAt().isAfter(

                        OffsetDateTime.now(
                                ZoneOffset.UTC
                        )
                )
        ) {

            throw conflict(

                    "The quotation has expired. " +

                    "Please request a new quotation."
            );
        }

        // =============================================
        // VERIFY DELIVERY INFORMATION
        // =============================================

        verifyQuotedDelivery(

                storedQuote,

                request
        );

        // =============================================
        // VERIFY PAYMENT METHOD
        // =============================================

        if (
                !toQuotePaymentMethod(
                        paymentMethod
                ).equals(
                        quote.paymentMethod()
                )
        ) {

            throw conflict(

                    "The payment method has changed. " +

                    "Please request a new quotation."
            );
        }

        // =============================================
        // VERIFY PLANNED CREDIT CASH AMOUNT
        // =============================================

        if (
                !sameAmount(

                        quote.creditCashAmount(),

                        creditCashAmount
                )
        ) {

            throw conflict(

                    "The planned cash amount has changed. " +

                    "Please request a new quotation."
            );
        }

        // =============================================
        // VERIFY ALL VERIFIED TOTALS
        // =============================================

        if (
                !sameAmount(

                        quote.productSubtotal(),

                        pricing.productSubtotal()
                ) ||

                !sameAmount(

                        quote.deliveryCharge(),

                        pricing.deliveryCharge()
                ) ||

                !sameAmount(

                        quote.taxAmount(),

                        pricing.taxAmount()
                ) ||

                !sameAmount(

                        quote.totalAmount(),

                        pricing.finalTotal()
                )
        ) {

            throw conflict(

                    "Wholesale prices or order totals have changed. " +

                    "Please review a new quotation."
            );
        }

        // =============================================
        // VERIFY TOTAL QUANTITY AND ITEM COUNT
        // =============================================

        if (
                quote.totalQuantity() == null ||

                quote.totalQuantity() !=
                        pricing.totalQuantity() ||

                quote.items().size() !=
                        pricing.items().size()
        ) {

            throw conflict(

                    "The product selection has changed. " +

                    "Please request a new quotation."
            );
        }

        // =============================================
        // INDEX VERIFIED QUOTATION ITEMS
        // =============================================

        Map<String, WholesaleCheckoutQuoteResponse.QuoteItem>
                quotationItems =

                new LinkedHashMap<>();

        for (
                WholesaleCheckoutQuoteResponse.QuoteItem item

                : quote.items()
        ) {

            quotationItems.put(

                    variantKey(

                            item.productId(),

                            item.flavour()
                    ),

                    item
            );
        }

        // =============================================
        // VERIFY EACH ACTUAL ORDER ITEM
        // =============================================

        for (
                WholesaleOrderResponse.Item item

                : pricing.items()
        ) {

            String key =
                    variantKey(

                            item.productId(),

                            item.selectedFlavour()
                    );

            WholesaleCheckoutQuoteResponse.QuoteItem
                    quotedItem =

                    quotationItems.get(key);

            if (
                    quotedItem == null ||

                    !quotedItem.quantity().equals(
                            item.quantity()
                    ) ||

                    !sameAmount(

                            quotedItem.unitPrice(),

                            item.price()
                    ) ||

                    !sameAmount(

                            quotedItem.subtotal(),

                            item.lineTotal()
                    )
            ) {

                throw conflict(

                        "A selected product, quantity or price " +

                        "has changed. Please request a new quotation."
                );
            }
        }
    }

    // =====================================================
    // EXISTING: PLACE WHOLESALE ORDER
    //
    // Normal website checkout signature preserved.
    //
    // Existing website checkout does not require a
    // chatbot quotation reference.
    //
    // Uses shared authoritative pricing logic and
    // updated Credit cash amount validation.
    // =====================================================

    @Transactional
    public WholesaleOrderResponse placeOrder(

            WholesaleOrderRequest request,

            String customerEmail

    ) {

        return placeOrderInternal(

                request,

                customerEmail,

                null
        );
    }

    // =====================================================
    // NEW: CONFIRM QUOTED WHOLESALE ORDER
    //
    // Used by authenticated conversational checkout.
    //
    // Requires a valid server-side quotation.
    //
    // Existing request-key duplicate protection
    // remains available.
    //
    // A valid retry of an already-created order
    // returns the original order even if the
    // original quotation has expired.
    // =====================================================

    @Transactional
    public WholesaleOrderResponse placeQuotedOrder(

            String quoteId,

            WholesaleOrderRequest request,

            String customerEmail

    ) {

        if (isBlank(quoteId)) {

            throw bad(

                    "A verified quotation reference is required."
            );
        }

        return placeOrderInternal(

                request,

                customerEmail,

                quoteId.trim()
        );
    }

    // =====================================================
    // UPDATED: SHARED WHOLESALE ORDER CREATION
    //
    // Supports:
    //
    // - Existing website orders.
    // - Verified conversational chatbot orders.
    //
    // Both use the existing wholesale order tables.
    //
    // Creating an order does not confirm payment.
    //
    // Initial order status:
    //
    // PLACED
    //
    // Initial payment status:
    //
    // PENDING
    //
    // No automatic vehicle assignment.
    // No cash collection record.
    // No payment confirmation record.
    // =====================================================

    private WholesaleOrderResponse placeOrderInternal(

            WholesaleOrderRequest request,

            String customerEmail,

            String quoteId

    ) {

        // =============================================
        // STEP 1: VALIDATE ORDER REQUEST
        // =============================================

        if (request == null) {

            throw bad(

                    "Order details are required."
            );
        }

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        // =============================================
        // STEP 2: VERIFY REQUEST KEY
        // =============================================

        if (request.requestKey() == null) {

            throw bad(

                    "Order request key is required."
            );
        }

        // =============================================
        // STEP 3: SERIALIZE CUSTOMER ORDERS
        // =============================================

        lockCustomerForOrder(
                customerId
        );

        // =============================================
        // STEP 4: CHECK EXISTING REQUEST
        //
        // Must run before quotation expiration checks.
        //
        // Successful historical retries return the
        // original order without creating another.
        // =============================================

        Long existingOrderId =
                findExistingOrder(

                        request.requestKey(),

                        customerId
                );

        if (existingOrderId != null) {

            return getOrder(

                    existingOrderId,

                    customerEmail
            );
        }

        // =============================================
        // STEP 5: CHECK QUOTATION WHEN REQUIRED
        // =============================================

        StoredQuote storedQuote = null;

        if (quoteId != null) {

            requireQuoteCustomer(
                    customerId
            );

            storedQuote =
                    requireStoredQuote(

                            quoteId,

                            customerId,

                            request.requestKey()
                    );
        }

        // =============================================
        // STEP 6: EXISTING CUSTOMER DETAILS VALIDATION
        // =============================================

        if (
                isBlank(request.shopName()) ||

                isBlank(request.email()) ||

                isBlank(request.phone()) ||

                isBlank(request.firstName()) ||

                isBlank(request.lastName())
        ) {

            throw bad(

                    "Complete customer details are required."
            );
        }

        // =============================================
        // STEP 7: VERIFY AUTHENTICATED EMAIL
        // =============================================

        if (
                !request.email()
                        .trim()
                        .equalsIgnoreCase(

                                customerEmail.trim()
                        )
        ) {

            throw bad(

                    "Order email must match the logged-in account."
            );
        }

        // =============================================
        // STEP 8: NORMALIZE PAYMENT METHOD
        // =============================================

        String paymentMethod =
                normalizePaymentMethod(

                        request.paymentMethod()
                );

        // =============================================
        // STEP 9: EXISTING BILLING ADDRESS VALIDATION
        // =============================================

        if (
                !request.sameBillingAddress() &&

                isBlank(request.billingAddress())
        ) {

            throw bad(

                    "Billing address is required."
            );
        }

        // =============================================
        // STEP 10: EXISTING DELIVERY VALIDATION
        // =============================================

        WholesaleOrderRequest.DeliveryLocation location =
                request.deliveryLocation();

        if (
                location == null ||

                isBlank(location.streetAddress()) ||

                isBlank(location.city()) ||

                location.latitude() == null ||

                location.longitude() == null
        ) {

            throw bad(

                    "Complete delivery address and GPS " +

                    "coordinates are required."
            );
        }

        validateCoordinates(

                location.latitude(),

                location.longitude()
        );

        // =============================================
        // STEP 11: CALCULATE CURRENT PRODUCT PRICES
        //
        // Same pricing method used by quoteOrder().
        //
        // Prices are protected by row locks until the
        // actual order transaction completes.
        // =============================================

        OrderPricing pricing =
                calculateOrderPricing(

                        request.items()
                );

        List<WholesaleOrderResponse.Item> orderItems =
                pricing.items();

        BigDecimal productSubtotal =
                pricing.productSubtotal();

        BigDecimal deliveryCharge =
                pricing.deliveryCharge();

        BigDecimal taxAmount =
                pricing.taxAmount();

        BigDecimal finalTotal =
                pricing.finalTotal();

        // =============================================
        // STEP 12: NEW CREDIT CASH AMOUNT VALIDATION
        //
        // Validate the planned cash amount against
        // the actual database-calculated final total.
        //
        // Non-credit orders store null.
        // =============================================

        BigDecimal creditCashAmount =
                validateCreditCashAmount(

                        paymentMethod,

                        request.creditCashAmount(),

                        finalTotal
                );

        // =============================================
        // STEP 13: VERIFY REVIEWED QUOTATION
        //
        // Only required for quoted chatbot checkout.
        //
        // Normal website order creation remains
        // independent of temporary quotations.
        // =============================================

        if (storedQuote != null) {

            verifyQuotation(

                    storedQuote,

                    request,

                    pricing,

                    paymentMethod,

                    creditCashAmount
            );

            // Bind this quotation to the original
            // order request key.

            claimQuote(

                    quoteId,

                    customerId,

                    request.requestKey()
            );
        }

        // =============================================
        // STEP 14: SAVE WHOLESALE ORDER HEADER
        //
        // NEW:
        //
        // Persist credit_cash_amount.
        //
        // The existing WholesalePaymentService
        // already retrieves this column.
        //
        // Cash amount represents intended payment.
        //
        // Actual payment remains PENDING until
        // verified through the payment workflow.
        //
        // Existing header fields and creation
        // timestamp behavior preserved.
        // =============================================

        List<Long> generatedIds =
                jdbc.query(
                        """
                        INSERT INTO public.wholesale_orders (

                            customer_id,

                            shop_name,

                            phone,

                            address,

                            latitude,

                            longitude,

                            total_amount,

                            status,

                            delivery_street_address,

                            delivery_city,

                            delivery_postal_code,

                            delivery_latitude,

                            delivery_longitude,

                            delivery_instructions,

                            email,

                            first_name,

                            last_name,

                            payment_method,

                            payment_status,

                            credit_cash_amount,

                            same_billing_address,

                            billing_address,

                            purchase_order_number,

                            order_notes,

                            product_subtotal,

                            delivery_charge,

                            tax_amount,

                            final_total,

                            request_key,

                            created_at
                        )

                        VALUES (

                            ?, ?, ?, ?, ?, ?, ?, ?,

                            ?, ?, ?, ?, ?, ?,

                            ?, ?, ?,

                            ?, ?, ?, ?, ?, ?, ?,

                            ?, ?, ?, ?, ?,

                            clock_timestamp()
                        )

                        RETURNING id
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        customerId,

                        request.shopName().trim(),

                        request.phone().trim(),

                        location.streetAddress().trim(),

                        location.latitude().doubleValue(),

                        location.longitude().doubleValue(),

                        finalTotal,

                        INITIAL_ORDER_STATUS,

                        location.streetAddress().trim(),

                        location.city().trim(),

                        location.postalCode(),

                        location.latitude().doubleValue(),

                        location.longitude().doubleValue(),

                        location.deliveryInstructions(),

                        request.email().trim(),

                        request.firstName().trim(),

                        request.lastName().trim(),

                        paymentMethod,

                        INITIAL_PAYMENT_STATUS,

                        // NEW:
                        // Planned cash amount for credit.
                        // Null for non-credit orders.

                        creditCashAmount,

                        request.sameBillingAddress(),

                        request.sameBillingAddress()

                                ? null

                                : request.billingAddress().trim(),

                        request.purchaseOrderNumber(),

                        request.orderNotes(),

                        productSubtotal,

                        deliveryCharge,

                        taxAmount,

                        finalTotal,

                        request.requestKey()
                );

        if (generatedIds.size() != 1) {

            throw new IllegalStateException(

                    "Unable to generate wholesale order ID."
            );
        }

        Long orderId =
                generatedIds.get(0);

        // =============================================
        // STEP 15: SAVE WHOLESALE ORDER ITEMS
        //
        // Original database unit prices are stored.
        //
        // Future catalogue price changes do not alter
        // historical wholesale order monetary values.
        //
        // Header and items remain in the same
        // database transaction.
        // =============================================

        for (
                WholesaleOrderResponse.Item item
                : orderItems
        ) {

            int inserted =
                    jdbc.update(
                            """
                            INSERT INTO public.wholesale_order_items (

                                order_id,

                                product_id,

                                flavour,

                                quantity,

                                unit_price,

                                subtotal
                            )

                            VALUES (?, ?, ?, ?, ?, ?)
                            """,

                            orderId,

                            item.productId(),

                            item.selectedFlavour(),

                            item.quantity(),

                            item.price(),

                            item.lineTotal()
                    );

            if (inserted != 1) {

                throw conflict(

                        "Unable to save wholesale order item."
                );
            }
        }

        log.info(

                "Wholesale order {} created for customer {}",

                orderId,

                customerId
        );

        // =============================================
        // EXISTING MANUAL DELIVERY WORKFLOW
        //
        // No automatic vehicle assignment.
        //
        // New orders can be claimed through the
        // existing DeliveryClaimService.
        // =============================================

        // =============================================
        // EXISTING ADMIN SALES MONITORING
        //
        // Do NOT insert into:
        //
        // public.sales_cash_collections
        // public.wholesale_payment_records
        // public.sales_bills
        //
        // Planned credit cash amount does not
        // represent a physical cash collection.
        //
        // Actual cash payments are recorded separately
        // when money has been received.
        //
        // Bank transfer verification remains Admin-only.
        //
        // Cheque approval and clearance remain separate.
        //
        // Existing invoice and delivery integrations
        // remain unchanged.
        // =============================================

        // =============================================
        // STEP 16: RETURN ACTUAL SAVED ORDER
        //
        // Existing WholesaleOrderResponse structure
        // preserved for website and chatbot checkout.
        // =============================================

        return getOrder(

                orderId,

                customerEmail
        );
    }

    // =====================================================
    // GET ONE WHOLESALE ORDER
    //
    // Existing saved order prices preserved.
    //
    // Customer can access only their own order.
    // =====================================================

    @Transactional(readOnly = true)
    public WholesaleOrderResponse getOrder(

            Long orderId,

            String customerEmail

    ) {

        if (
                orderId == null ||

                orderId <= 0
        ) {

            throw bad(

                    "Valid order ID is required."
            );
        }

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        // =============================================
        // EXISTING ORDER AND DELIVERY STATUS QUERY
        // =============================================

        String sql = """
                SELECT

                    wo.*,

                    CASE

                        WHEN a.status = 'ASSIGNED'
                            THEN 'PROCESSING'

                        WHEN a.status = 'IN_TRANSIT'
                            THEN 'ON_THE_WAY'

                        WHEN a.status IS NOT NULL
                            THEN a.status

                        WHEN wo.status = 'PLACED'
                            THEN 'WAITING'

                        ELSE wo.status

                    END AS delivery_display_status,

                    v.vehicle_number
                        AS assigned_vehicle_number

                FROM public.wholesale_orders wo

                LEFT JOIN LATERAL (

                    SELECT

                        assignment.status,

                        assignment.vehicle_id

                    FROM public.vehicle_delivery_assignments
                        assignment

                    WHERE assignment.wholesale_order_id = wo.id

                    ORDER BY

                        assignment.assigned_at DESC,

                        assignment.id DESC

                    LIMIT 1

                ) a ON TRUE

                LEFT JOIN public.delivery_vehicles v

                    ON v.id = a.vehicle_id

                WHERE wo.id = ?

                  AND wo.customer_id = ?
                """;

        List<WholesaleOrderResponse> orders =
                jdbc.query(

                        sql,

                        (rs, rowNum) -> {

                            // ==================================
                            // ORIGINAL CREATED DATE
                            // ==================================

                            Timestamp createdAt =
                                    rs.getTimestamp(
                                            "created_at"
                                    );

                            // ==================================
                            // DELIVERY GPS
                            // ==================================

                            BigDecimal latitude =
                                    rs.getBigDecimal(
                                            "delivery_latitude"
                                    );

                            BigDecimal longitude =
                                    rs.getBigDecimal(
                                            "delivery_longitude"
                                    );

                            if (latitude == null) {

                                latitude =
                                        rs.getBigDecimal(
                                                "latitude"
                                        );
                            }

                            if (longitude == null) {

                                longitude =
                                        rs.getBigDecimal(
                                                "longitude"
                                        );
                            }

                            // ==================================
                            // DELIVERY STREET ADDRESS
                            // ==================================

                            String streetAddress =
                                    rs.getString(
                                            "delivery_street_address"
                                    );

                            if (isBlank(streetAddress)) {

                                streetAddress =
                                        rs.getString(
                                                "address"
                                        );
                            }

                            WholesaleOrderRequest.DeliveryLocation
                                    deliveryLocation =

                                    new WholesaleOrderRequest.DeliveryLocation(

                                            streetAddress,

                                            rs.getString(
                                                    "delivery_city"
                                            ),

                                            rs.getString(
                                                    "delivery_province"
                                            ),

                                            rs.getString(
                                                    "delivery_postal_code"
                                            ),

                                            latitude,

                                            longitude,

                                            rs.getString(
                                                    "delivery_instructions"
                                            )
                                    );

                            // ==================================
                            // ORIGINAL SAVED TOTALS
                            // ==================================

                            BigDecimal productSubtotal =
                                    rs.getBigDecimal(
                                            "product_subtotal"
                                    );

                            if (productSubtotal == null) {

                                productSubtotal =
                                        rs.getBigDecimal(
                                                "total_amount"
                                        );
                            }

                            BigDecimal deliveryCharge =
                                    rs.getBigDecimal(
                                            "delivery_charge"
                                    );

                            if (deliveryCharge == null) {

                                deliveryCharge =
                                        ZERO;
                            }

                            BigDecimal taxAmount =
                                    rs.getBigDecimal(
                                            "tax_amount"
                                    );

                            if (taxAmount == null) {

                                taxAmount =
                                        ZERO;
                            }

                            BigDecimal finalTotal =
                                    rs.getBigDecimal(
                                            "final_total"
                                    );

                            if (finalTotal == null) {

                                finalTotal =
                                        rs.getBigDecimal(
                                                "total_amount"
                                        );
                            }

                            // ==================================
                            // DELIVERY DISPLAY STATUS
                            // ==================================

                            String currentDeliveryStatus =
                                    rs.getString(

                                            "delivery_display_status"
                                    );

                            // ==================================
                            // ASSIGNED VEHICLE NUMBER
                            // ==================================

                            String assignedVehicleNumber =
                                    rs.getString(

                                            "assigned_vehicle_number"
                                    );

                            // ==================================
                            // EXISTING ORDER RESPONSE
                            //
                            // Constructor fields remain unchanged.
                            //
                            // Invoice payment reconciliation
                            // remains inside the existing invoice
                            // and payment services.
                            // ==================================

                            return new WholesaleOrderResponse(

                                    rs.getLong("id"),

                                    rs.getString(
                                            "shop_name"
                                    ),

                                    currentDeliveryStatus,

                                    rs.getString(
                                            "payment_status"
                                    ),

                                    rs.getString(
                                            "payment_method"
                                    ),

                                    productSubtotal,

                                    deliveryCharge,

                                    taxAmount,

                                    finalTotal,

                                    deliveryLocation,

                                    List.of(),

                                    createdAt == null

                                            ? null

                                            : createdAt
                                                    .toInstant()
                                                    .atOffset(
                                                            ZoneOffset.UTC
                                                    ),

                                    assignedVehicleNumber
                            );
                        },

                        orderId,

                        customerId
                );

        if (orders.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "Order not found or access denied."
            );
        }

        WholesaleOrderResponse order =
                orders.get(0);

        // =============================================
        // LOAD ORIGINAL SAVED ORDER ITEMS
        //
        // Do not recalculate historical order prices
        // from the current catalogue.
        // =============================================

        List<WholesaleOrderResponse.Item> items =
                jdbc.query(
                        """
                        SELECT

                            oi.product_id,

                            COALESCE(

                                p.name,

                                oi.product_id

                            ) AS product_name,

                            oi.flavour,

                            p.size AS product_size,

                            oi.quantity,

                            oi.unit_price,

                            oi.subtotal AS line_total

                        FROM public.wholesale_order_items oi

                        LEFT JOIN public.wholesale_products p

                            ON p.id = oi.product_id

                        WHERE oi.order_id = ?

                        ORDER BY oi.id
                        """,

                        (rs, rowNum) ->
                                new WholesaleOrderResponse.Item(

                                        rs.getString(
                                                "product_id"
                                        ),

                                        rs.getString(
                                                "product_name"
                                        ),

                                        rs.getString(
                                                "flavour"
                                        ),

                                        rs.getString(
                                                "product_size"
                                        ),

                                        rs.getInt(
                                                "quantity"
                                        ),

                                        rs.getBigDecimal(
                                                "unit_price"
                                        ),

                                        rs.getBigDecimal(
                                                "line_total"
                                        )
                                ),

                        orderId
                );

        // =============================================
        // RETURN EXISTING COMPLETE ORDER RESPONSE
        // =============================================

        return new WholesaleOrderResponse(

                order.orderId(),

                order.shopName(),

                order.orderStatus(),

                order.paymentStatus(),

                order.paymentMethod(),

                order.productSubtotal(),

                order.deliveryCharge(),

                order.taxAmount(),

                order.finalTotal(),

                order.deliveryLocation(),

                items,

                order.createdAt(),

                order.vehicleNumber()
        );
    }

    // =====================================================
    // ALL ORDERS FOR LOGGED-IN CUSTOMER
    //
    // Existing My Orders functionality preserved.
    //
    // Both website and chatbot orders appear
    // in the same customer order history.
    // =====================================================

    @Transactional(readOnly = true)
    public List<WholesaleOrderResponse> getOrdersForCustomer(

            String customerEmail

    ) {

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        List<Long> orderIds =
                jdbc.query(
                        """
                        SELECT id

                        FROM public.wholesale_orders

                        WHERE customer_id = ?

                        ORDER BY

                            created_at DESC,

                            id DESC
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        customerId
                );

        List<WholesaleOrderResponse> history =
                new ArrayList<>();

        for (Long orderId : orderIds) {

            history.add(

                    getOrder(

                            orderId,

                            customerEmail
                    )
            );
        }

        return history;
    }

    // =====================================================
    // GET ORDERS FOR WHOLESALE INVOICES
    //
    // Existing invoice list functionality preserved.
    //
    // Cancelled, rejected and failed orders are
    // excluded from active invoice views.
    //
    // Original saved prices and timestamps preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<WholesaleOrderResponse> getOrdersForInvoices(

            String customerEmail

    ) {

        // =============================================
        // VERIFY AUTHENTICATED CUSTOMER
        // =============================================

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        // =============================================
        // RETRIEVE CUSTOMER-SPECIFIC ORDER IDS
        // =============================================

        List<Long> orderIds =
                jdbc.query(
                        """
                        SELECT id

                        FROM public.wholesale_orders

                        WHERE customer_id = ?

                          AND UPPER(

                              TRIM(

                                  COALESCE(status, '')

                              )

                          ) NOT IN (

                              'CANCELLED',

                              'CANCELED',

                              'REJECTED',

                              'FAILED'
                          )

                        ORDER BY

                            created_at DESC,

                            id DESC
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        customerId
                );

        // =============================================
        // LOAD ORIGINAL ORDER DETAILS
        // =============================================

        List<WholesaleOrderResponse> invoiceOrders =
                new ArrayList<>();

        for (Long orderId : orderIds) {

            WholesaleOrderResponse order =
                    getOrder(

                            orderId,

                            customerEmail
                    );

            if (!isInvoiceEligible(order)) {

                continue;
            }

            invoiceOrders.add(order);
        }

        return invoiceOrders;
    }

    // =====================================================
    // GET INDIVIDUAL WHOLESALE INVOICE ORDER
    //
    // Existing invoice ownership checks,
    // payment reconciliation integration and
    // original saved prices preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public WholesaleOrderResponse getOrderForInvoice(

            Long orderId,

            String customerEmail

    ) {

        // =============================================
        // VALIDATE ORDER ID
        // =============================================

        if (
                orderId == null ||

                orderId <= 0
        ) {

            throw bad(

                    "Valid invoice order ID is required."
            );
        }

        // =============================================
        // VERIFY CUSTOMER OWNERSHIP
        // =============================================

        Long customerId =
                getCustomerId(
                        customerEmail
                );

        // =============================================
        // CHECK ORIGINAL ORDER STATUS
        //
        // A delivery assignment must not hide
        // an originally cancelled order.
        // =============================================

        List<String> originalStatuses =
                jdbc.query(
                        """
                        SELECT status

                        FROM public.wholesale_orders

                        WHERE id = ?

                          AND customer_id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getString("status"),

                        orderId,

                        customerId
                );

        if (originalStatuses.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "Invoice not found or access denied."
            );
        }

        if (
                isNonInvoiceStatus(
                        originalStatuses.get(0)
                )
        ) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "An active invoice is not available for this order."
            );
        }

        // =============================================
        // LOAD SAVED ORDER DETAILS
        // =============================================

        WholesaleOrderResponse order =
                getOrder(

                        orderId,

                        customerEmail
                );

        // =============================================
        // VERIFY INVOICE ELIGIBILITY
        // =============================================

        if (!isInvoiceEligible(order)) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "An active invoice is not available for this order."
            );
        }

        return order;
    }

    // =====================================================
    // EXISTING INVOICE REFERENCE GENERATION
    //
    // Example:
    //
    // Order ID: 17
    // Invoice reference: WS-INV-000017
    //
    // This is an order-based display reference,
    // not an independently issued accounting
    // invoice number.
    // =====================================================

    public String generateInvoiceNumber(
            Long orderId
    ) {

        if (
                orderId == null ||

                orderId <= 0
        ) {

            throw bad(

                    "Valid invoice order ID is required."
            );
        }

        return String.format(

                Locale.ROOT,

                "WS-INV-%06d",

                orderId
        );
    }

    // =====================================================
    // CHECK INVOICE ELIGIBILITY
    //
    // Both paid and unpaid valid wholesale orders
    // can appear in invoice history.
    //
    // Cancelled, rejected and failed orders remain
    // excluded.
    // =====================================================

    private boolean isInvoiceEligible(
            WholesaleOrderResponse order
    ) {

        if (order == null) {

            return false;
        }

        if (
                order.orderId() == null ||

                order.orderId() <= 0
        ) {

            return false;
        }

        if (
                isNonInvoiceStatus(
                        order.orderStatus()
                )
        ) {

            return false;
        }

        if (
                order.finalTotal() == null ||

                order.finalTotal()
                        .compareTo(ZERO) <= 0
        ) {

            return false;
        }

        if (
                order.items() == null ||

                order.items().isEmpty()
        ) {

            return false;
        }

        return true;
    }

    // =====================================================
    // CHECK NON-INVOICE STATUS
    // =====================================================

    private boolean isNonInvoiceStatus(
            String status
    ) {

        if (isBlank(status)) {

            return false;
        }

        return NON_INVOICE_ORDER_STATUSES.contains(

                status.trim()
                        .toUpperCase(Locale.ROOT)
        );
    }

    // =====================================================
    // HELPER
    // =====================================================

    private boolean isBlank(
            String value
    ) {

        return value == null ||

                value.isBlank();
    }
}