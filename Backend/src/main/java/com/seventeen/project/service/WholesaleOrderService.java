package com.seventeen.project.service;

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
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class WholesaleOrderService {

    private static final Logger log =
            LoggerFactory.getLogger(
                    WholesaleOrderService.class
            );

    private static final int MIN_WHOLESALE_QUANTITY = 5;

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    // NUMERIC(12,2) maximum supported amount.

    private static final BigDecimal MAX_ORDER_AMOUNT =
            new BigDecimal("9999999999.99");

    // ==========================================
    // WHOLESALE ORDER STATUS
    // ==========================================

    private static final String INITIAL_ORDER_STATUS =
            "PLACED";

    private static final String INITIAL_PAYMENT_STATUS =
            "PENDING";

    // ==========================================
    // ADMIN SALES MONITORING
    //
    // Wholesale order placement is NOT a
    // confirmed cash collection.
    //
    // Order creation:
    //
    // public.wholesale_orders
    // public.wholesale_order_items
    //
    // Delivery completion:
    //
    // public.vehicle_delivery_assignments
    //
    // Confirmed payments:
    //
    // public.wholesale_payment_records
    //
    // Confirmed physical cash collections:
    //
    // public.sales_cash_collections
    //
    // Cash collection is handled separately by
    // WholesalePaymentService and SalesCashService.
    //
    // Do NOT create cash collection records when
    // a wholesale customer places an order.
    //
    // Do NOT count an undelivered order as a
    // completed wholesale sale.
    //
    // Existing Admin monitoring uses committed
    // database records and frontend polling.
    // ==========================================

    private final JdbcTemplate jdbc;

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public WholesaleOrderService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ==========================================
    // PRODUCT RECORD
    //
    // Includes the actual catalogue flavour
    // and current wholesale selling price.
    // ==========================================

    private record CatalogProduct(
            String id,
            String name,
            String size,
            String flavour,
            BigDecimal price
    ) {}

    // ==========================================
    // ERROR HELPERS
    // ==========================================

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

    // ==========================================
    // RESOLVE WHOLESALE CUSTOMER FROM JWT EMAIL
    // ==========================================

    private Long getCustomerId(
            String customerEmail
    ) {

        if (isBlank(customerEmail)) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication is required."
            );
        }

        List<Long> ids = jdbc.query(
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

    // ==========================================
    // NEW: LOCK CUSTOMER FOR ORDER CREATION
    //
    // Serializes order placement requests
    // belonging to the same customer.
    //
    // Prevents concurrent retries with the
    // same request key from creating duplicate
    // orders through this service.
    //
    // The lock is released automatically when
    // the database transaction completes.
    // ==========================================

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

    // ==========================================
    // NEW: VALIDATE WHOLESALE SELLING PRICE
    //
    // No frontend price is trusted.
    //
    // Prices must:
    //
    // - Be available.
    // - Be greater than zero.
    // - Have at most two significant
    //   decimal places.
    // - Fit the existing monetary range.
    //
    // No silent monetary rounding.
    // ==========================================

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

    // ==========================================
    // NEW: VALIDATE ORDER TOTAL
    //
    // Ensures that recorded order values are
    // suitable for financial reporting.
    //
    // Does not create or confirm payment.
    // ==========================================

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

    // ==========================================
    // GET CURRENT WHOLESALE PRICE
    //
    // Product information:
    // public.wholesale_products
    //
    // Current wholesale selling price:
    // public.wholesale_price_catalog.unit_price
    //
    // Lookup:
    //
    // - Product ID
    // - Selected flavour
    //
    // No outdated base price or hardcoded
    // price fallback.
    //
    // FOR SHARE protects selected product
    // and catalogue records until the
    // order transaction completes.
    // ==========================================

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

        // --------------------------------------
        // VERIFY ACTIVE PRODUCT
        // --------------------------------------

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

        // --------------------------------------
        // RETRIEVE ACTUAL WHOLESALE PRICE
        // --------------------------------------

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

        // Do not use an outdated base price.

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

    // ==========================================
    // FIND DUPLICATE REQUEST
    //
    // Customer-specific request key lookup.
    //
    // Existing order prices and creation
    // timestamps must not be overwritten.
    // ==========================================

    private Long findExistingOrder(
            UUID requestKey,
            Long customerId
    ) {

        List<Long> ids = jdbc.query(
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

    // ==========================================
    // PLACE WHOLESALE ORDER
    //
    // Existing checkout functionality retained.
    //
    // IMPORTANT:
    //
    // Creating an order does not mean:
    //
    // - Products have been delivered.
    // - Physical cash has been received.
    // - Bank transfer has been verified.
    // - Cheque has been cleared.
    // - A credit balance has been settled.
    //
    // New orders start as:
    //
    // Order status: PLACED
    // Payment status: PENDING
    //
    // No cash collection records are created.
    // ==========================================

    @Transactional
    public WholesaleOrderResponse placeOrder(
            WholesaleOrderRequest request,
            String customerEmail
    ) {

        // --------------------------------------
        // REQUEST VALIDATION
        // --------------------------------------

        if (request == null) {

            throw bad(
                    "Order details are required."
            );
        }

        Long customerId =
                getCustomerId(customerEmail);

        // --------------------------------------
        // REQUEST KEY VALIDATION
        // --------------------------------------

        if (request.requestKey() == null) {

            throw bad(
                    "Order request key is required."
            );
        }

        // --------------------------------------
        // NEW: SERIALIZE CUSTOMER ORDERS
        //
        // Acquire the lock BEFORE checking
        // whether the request key exists.
        //
        // Concurrent requests for the same
        // customer cannot both pass the
        // duplicate request check.
        // --------------------------------------

        lockCustomerForOrder(customerId);

        // --------------------------------------
        // CHECK EXISTING REQUEST
        // --------------------------------------

        Long existingOrderId =
                findExistingOrder(
                        request.requestKey(),
                        customerId
                );

        // Return the original order.
        //
        // Do not:
        //
        // - Insert another order.
        // - Recalculate existing prices.
        // - Change the original created_at.
        // - Create another financial record.

        if (existingOrderId != null) {

            return getOrder(
                    existingOrderId,
                    customerEmail
            );
        }

        // --------------------------------------
        // CUSTOMER VALIDATION
        // --------------------------------------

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

        // --------------------------------------
        // PAYMENT METHOD
        //
        // Existing methods preserved.
        //
        // The selected method is only the
        // customer's intended payment method.
        //
        // It is not a confirmed payment.
        // --------------------------------------

        String paymentMethod =
                request.paymentMethod() == null
                        ? ""
                        : request.paymentMethod()
                                .trim()
                                .toLowerCase(Locale.ROOT);

        Set<String> allowedPaymentMethods =
                Set.of(
                        "cash",
                        "bank",
                        "cheque",
                        "credit"
                );

        if (
                !allowedPaymentMethods.contains(
                        paymentMethod
                )
        ) {

            throw bad(
                    "Invalid payment method"
            );
        }

        // --------------------------------------
        // BILLING ADDRESS
        // --------------------------------------

        if (
                !request.sameBillingAddress() &&
                isBlank(request.billingAddress())
        ) {

            throw bad(
                    "Billing address is required."
            );
        }

        // --------------------------------------
        // DELIVERY LOCATION
        // --------------------------------------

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

        if (
                location.latitude().compareTo(
                        BigDecimal.valueOf(-90)
                ) < 0 ||

                location.latitude().compareTo(
                        BigDecimal.valueOf(90)
                ) > 0 ||

                location.longitude().compareTo(
                        BigDecimal.valueOf(-180)
                ) < 0 ||

                location.longitude().compareTo(
                        BigDecimal.valueOf(180)
                ) > 0
        ) {

            throw bad(
                    "Invalid delivery GPS coordinates."
            );
        }

        // --------------------------------------
        // ORDER ITEMS
        // --------------------------------------

        if (
                request.items() == null ||
                request.items().isEmpty()
        ) {

            throw bad(
                    "Order must contain at least one product."
            );
        }

        List<WholesaleOrderResponse.Item> orderItems =
                new ArrayList<>();

        Set<String> uniqueVariants =
                new HashSet<>();

        BigDecimal productSubtotal = ZERO;

        for (
                WholesaleOrderRequest.OrderItem item
                : request.items()
        ) {

            // ==================================
            // VALIDATE ORDER ITEM
            // ==================================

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

            // ==================================
            // EXISTING MINIMUM QUANTITY
            //
            // Minimum five units per
            // product/flavour.
            // ==================================

            if (
                    item.quantity() <
                    MIN_WHOLESALE_QUANTITY
            ) {

                throw bad(
                        "Minimum quantity is 5 " +
                        "per product/flavour."
                );
            }

            String productId =
                    item.productId().trim();

            String flavour =
                    item.selectedFlavour().trim();

            // ==================================
            // PREVENT DUPLICATE PRODUCT VARIANTS
            // ==================================

            String variantKey =
                    productId +

                    "\u0000" +

                    flavour.toLowerCase(Locale.ROOT);

            if (
                    !uniqueVariants.add(
                            variantKey
                    )
            ) {

                throw bad(
                        "Duplicate product/flavour: " +
                        productId +
                        " / " +
                        flavour
                );
            }

            // ==================================
            // RETRIEVE CURRENT WHOLESALE PRICE
            //
            // Product ID + selected flavour.
            //
            // Admin price changes apply to
            // new orders only.
            //
            // No frontend price is trusted.
            // ==================================

            CatalogProduct product =
                    getProduct(
                            productId,
                            flavour
                    );

            BigDecimal currentWholesalePrice =
                    product.price();

            // ==================================
            // CALCULATE LINE TOTAL
            // ==================================

            BigDecimal lineTotal =
                    currentWholesalePrice.multiply(
                            BigDecimal.valueOf(
                                    item.quantity()
                            )
                    );

            // Validate monetary range.

            lineTotal =
                    validateOrderTotal(
                            lineTotal
                    );

            // ==================================
            // CALCULATE PRODUCT SUBTOTAL
            // ==================================

            productSubtotal =
                    productSubtotal.add(
                            lineTotal
                    );

            productSubtotal =
                    validateOrderTotal(
                            productSubtotal
                    );

            // ==================================
            // PRESERVE ORIGINAL PRICE
            //
            // Store actual catalogue spelling
            // and selling price.
            // ==================================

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

        // --------------------------------------
        // TOTALS
        //
        // Existing delivery and tax
        // calculations preserved.
        // --------------------------------------

        BigDecimal deliveryCharge = ZERO;

        BigDecimal taxAmount = ZERO;

        BigDecimal finalTotal =
                productSubtotal
                        .add(deliveryCharge)
                        .add(taxAmount);

        // --------------------------------------
        // NEW: VALIDATE FINAL ORDER TOTAL
        // --------------------------------------

        finalTotal =
                validateOrderTotal(
                        finalTotal
                );

        // --------------------------------------
        // SAVE ORDER HEADER
        //
        // ADMIN SALES MONITORING:
        //
        // created_at represents when the order
        // was originally placed.
        //
        // It must NOT be used as the confirmed
        // cash collection timestamp.
        //
        // clock_timestamp() records the actual
        // database time of order insertion.
        //
        // PostgreSQL stores TIMESTAMPTZ.
        //
        // Reporting can convert the timestamp
        // using Asia/Colombo when required.
        //
        // Initial status:
        //
        // PLACED / PENDING
        //
        // No payment confirmation.
        // No automatic vehicle assignment.
        // --------------------------------------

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

                            ?, ?, ?, ?, ?, ?,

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

        // --------------------------------------
        // SAVE ORDER ITEMS
        //
        // Store original order unit prices.
        //
        // Future Admin price changes must NOT
        // modify historical wholesale sales.
        //
        // Order header and items are saved
        // within the same transaction.
        // --------------------------------------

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

        // ======================================
        // EXISTING MANUAL DELIVERY WORKFLOW
        //
        // Do not assign a vehicle automatically.
        //
        // New orders become available through:
        //
        // GET /api/delivery/claims/orders
        //
        // Delivery persons using LA-2099 or
        // LA-2398 may claim an available order.
        //
        // DeliveryClaimService is responsible
        // for recording:
        //
        // - Assigned vehicle.
        // - Delivery person.
        // - Delivery progress.
        // - Actual delivery completion time.
        // ======================================

        // ======================================
        // ADMIN SALES MONITORING INTEGRATION
        //
        // No additional financial INSERT.
        //
        // Do NOT insert into:
        //
        // public.sales_cash_collections
        //
        // Do NOT insert into:
        //
        // public.wholesale_payment_records
        //
        // Do NOT insert into:
        //
        // public.sales_bills
        //
        // Creating an order is not equivalent
        // to collecting physical cash.
        //
        // Actual cash is recorded separately
        // after delivery and receipt of money.
        //
        // Bank transfer verification remains
        // Admin-only.
        //
        // Cheque approval and clearance remain
        // separate payment operations.
        //
        // Credit balances remain outstanding
        // until confirmed payments are received.
        //
        // Product returns and replacements are
        // handled separately.
        //
        // No SSE or additional service dependency.
        // ======================================

        return getOrder(
                orderId,
                customerEmail
        );
    }

    // ==========================================
    // GET ONE WHOLESALE ORDER
    //
    // Original saved order prices preserved.
    //
    // Customer can only retrieve their own
    // wholesale order.
    // ==========================================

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
                getCustomerId(customerEmail);

        // ======================================
        // ORDER + DELIVERY STATUS + VEHICLE
        //
        // Existing delivery display statuses
        // and assignment lookup preserved.
        // ======================================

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

                            // ----------------------
                            // ORIGINAL CREATED DATE
                            //
                            // Never substitute the
                            // current date/time.
                            // ----------------------

                            Timestamp createdAt =
                                    rs.getTimestamp(
                                            "created_at"
                                    );

                            // ----------------------
                            // DELIVERY GPS
                            // ----------------------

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

                            // ----------------------
                            // DELIVERY ADDRESS
                            // ----------------------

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

                            // ----------------------
                            // ORIGINAL SAVED TOTALS
                            //
                            // Never recalculate
                            // historical orders using
                            // current catalogue prices.
                            // ----------------------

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

                                deliveryCharge = ZERO;
                            }

                            BigDecimal taxAmount =
                                    rs.getBigDecimal(
                                            "tax_amount"
                                    );

                            if (taxAmount == null) {

                                taxAmount = ZERO;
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

                            // ----------------------
                            // DELIVERY STATUS
                            // ----------------------

                            String currentDeliveryStatus =
                                    rs.getString(
                                            "delivery_display_status"
                                    );

                            // ----------------------
                            // ASSIGNED VEHICLE
                            // ----------------------

                            String assignedVehicleNumber =
                                    rs.getString(
                                            "assigned_vehicle_number"
                                    );

                            // ----------------------
                            // EXISTING RESPONSE
                            //
                            // Preserve all original
                            // DTO constructor fields.
                            // ----------------------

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

        // ======================================
        // LOAD ORIGINAL ORDER ITEMS
        //
        // oi.unit_price is the original
        // wholesale selling price.
        //
        // Do not replace it with the current
        // wholesale_price_catalog.unit_price.
        //
        // Historical order values must remain
        // unchanged after Admin price updates.
        // ======================================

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

        // ======================================
        // FINAL RESPONSE
        //
        // Preserve:
        //
        // Original order ID.
        // Original financial values.
        // Original creation timestamp.
        // Original order items.
        // Current delivery status.
        // Assigned vehicle number.
        // ======================================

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

    // ==========================================
    // ALL ORDERS FOR LOGGED-IN CUSTOMER
    //
    // Existing order history functionality
    // preserved.
    //
    // Most recently created orders first.
    // ==========================================

    @Transactional(readOnly = true)
    public List<WholesaleOrderResponse> getOrdersForCustomer(
            String customerEmail
    ) {

        Long customerId =
                getCustomerId(customerEmail);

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

    // ==========================================
    // HELPER
    // ==========================================

    private boolean isBlank(String value) {

        return value == null ||
                value.isBlank();
    }
}