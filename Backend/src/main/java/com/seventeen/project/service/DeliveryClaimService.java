package com.seventeen.project.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class DeliveryClaimService {

    private static final Logger log =
            LoggerFactory.getLogger(
                    DeliveryClaimService.class
            );

    private final JdbcTemplate jdbc;

    private final DeliveryVehicleService vehicleService;

    private final VehicleDeliveryStockService stockService;

    // ============================================
    // CONSTRUCTOR
    //
    // Existing dependencies preserved.
    // ============================================

    public DeliveryClaimService(
            JdbcTemplate jdbc,
            DeliveryVehicleService vehicleService,
            VehicleDeliveryStockService stockService
    ) {

        this.jdbc = jdbc;
        this.vehicleService = vehicleService;
        this.stockService = stockService;
    }

    // ============================================
    // DELIVERY ORDER RESPONSE
    //
    // Existing Delivery Dashboard JSON preserved.
    // Product size information is included
    // inside each OrderItemView.
    // ============================================

    public record DeliveryOrderView(

            Long orderId,

            Long assignmentId,

            Long vehicleId,

            String vehicleNumber,

            String status,

            String shopName,

            String phone,

            String email,

            String deliveryAddress,

            String deliveryInstructions,

            Double latitude,

            Double longitude,

            BigDecimal finalTotal,

            String paymentMethod,

            String paymentStatus,

            Long claimedByUserId,

            Instant claimedAt,

            Long startedByUserId,

            Instant startedAt,

            Long deliveredByUserId,

            Instant deliveredAt,

            List<OrderItemView> items

    ) {}

    // ============================================
    // UPDATED: ORDER ITEM RESPONSE
    //
    // Existing fields:
    //
    // id
    // productId
    // productName
    // flavour
    // quantity
    // unitPrice
    // subtotal
    //
    // NEW FIELDS:
    //
    // size
    // productSize
    //
    // Both size fields contain the actual
    // product capacity from:
    //
    // public.wholesale_products.size
    //
    // Examples:
    //
    // 500ml-tub     -> 500ml
    // 1l-tub        -> 1 Litre
    // 2l-tub        -> 2 Litres
    // 4l-bag        -> 4 Litres
    // ice-cream-cup -> 80ml
    // ice-packet    -> 1 packet
    // popsicle      -> 1 piece
    // yoghurt-drink -> 1 bottle
    //
    // Product size is display-only.
    //
    // It does not affect stock deduction,
    // quantity, price or payment calculations.
    // ============================================

    public record OrderItemView(

            Long id,

            String productId,

            String productName,

            String flavour,

            Integer quantity,

            BigDecimal unitPrice,

            BigDecimal subtotal,

            // NEW: Actual product capacity.

            String size,

            // NEW: Compatibility alias.

            String productSize

    ) {

        // ========================================
        // BACKWARD-COMPATIBLE CONSTRUCTOR
        //
        // Preserve the original seven-argument
        // constructor for existing code that
        // may create an OrderItemView.
        //
        // Missing size information remains null.
        // No product capacity is invented.
        // ========================================

        public OrderItemView(

                Long id,

                String productId,

                String productName,

                String flavour,

                Integer quantity,

                BigDecimal unitPrice,

                BigDecimal subtotal

        ) {

            this(

                    id,

                    productId,

                    productName,

                    flavour,

                    quantity,

                    unitPrice,

                    subtotal,

                    null,

                    null
            );
        }
    }

    // ============================================
    // AUTHENTICATED DELIVERY USER
    // ============================================

    private Long currentUserId(
            Authentication authentication
    ) {

        if (
                authentication == null ||

                !authentication.isAuthenticated()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Delivery Person login required"
            );
        }

        List<Long> ids = jdbc.query(
                """
                SELECT id

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'DELIVERY_PERSON'

                  AND enabled = TRUE
                """,

                (rs, rowNum) ->
                        rs.getLong("id"),

                authentication.getName()
        );

        if (ids.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Active Delivery Person account required"
            );
        }

        return ids.get(0);
    }

    // ============================================
    // GET SELECTED DELIVERY VEHICLE
    //
    // No stock reset or initialization.
    //
    // Existing vehicle selection preserved.
    // ============================================

    private Long selectedVehicleId(
            Authentication authentication
    ) {

        currentUserId(authentication);

        return vehicleService
                .requireSelectedVehicle(
                        authentication
                );
    }

    // ============================================
    // NORMALIZE LEGACY YOGHURT FLAVOURS
    //
    // Existing functionality preserved.
    // ============================================

    private String normalizeFlavour(
            String productId,
            String flavour
    ) {

        String normalized =
                flavour == null
                        ? ""
                        : flavour.trim();

        if (
                "yoghurt-drink"
                        .equalsIgnoreCase(productId)
        ) {

            return "Yoghurt";
        }

        return normalized;
    }

    // ============================================
    // COMMON WHOLESALE ORDER LOCK
    //
    // Serializes claim, delivery start and
    // delivery completion operations.
    //
    // Uses the same order-level lock as
    // WholesalePaymentService.
    // ============================================

    private void lockWholesaleOrder(
            Long orderId
    ) {

        validateOrderId(orderId);

        List<Long> orders =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.wholesale_orders

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        Long.class,

                        orderId
                );

        if (orders.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }
    }

    // ============================================
    // LOCK LATEST DELIVERY ASSIGNMENT
    //
    // Prevents an older assignment from
    // being used for delivery completion.
    // ============================================

    private Map<String, Object> lockLatestAssignment(
            Long orderId
    ) {

        List<Map<String, Object>> assignments =
                jdbc.queryForList(
                        """
                        SELECT

                            id,

                            wholesale_order_id,

                            vehicle_id,

                            status,

                            claimed_by_user_id,

                            started_by_user_id,

                            started_at,

                            delivered_by_user_id,

                            delivered_at

                        FROM public.vehicle_delivery_assignments

                        WHERE wholesale_order_id = ?

                        ORDER BY id DESC

                        LIMIT 1

                        FOR UPDATE
                        """,

                        orderId
                );

        if (assignments.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Delivery assignment not found"
            );
        }

        return assignments.get(0);
    }

    // ============================================
    // VERIFY ASSIGNMENT OWNERSHIP
    //
    // Only the delivery person who claimed
    // the order and selected the assigned
    // vehicle may update its delivery status.
    // ============================================

    private void verifyAssignmentOwnership(
            Map<String, Object> assignment,
            Long userId,
            Long vehicleId
    ) {

        Object assignedVehicleValue =
                assignment.get("vehicle_id");

        if (!(assignedVehicleValue instanceof Number)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Delivery assignment has no valid vehicle"
            );
        }

        Long assignedVehicleId =
                ((Number) assignedVehicleValue)
                        .longValue();

        if (!assignedVehicleId.equals(vehicleId)) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Delivery assignment not found " +
                    "for the selected vehicle"
            );
        }

        Object claimedBy =
                assignment.get(
                        "claimed_by_user_id"
                );

        if (
                !(claimedBy instanceof Number) ||

                ((Number) claimedBy).longValue()
                        != userId.longValue()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Only the delivery person who claimed " +
                    "this order may update its delivery status"
            );
        }
    }

    // ============================================
    // GET DASHBOARD ORDERS
    //
    // Returns:
    //
    // - Waiting wholesale orders
    // - Orders assigned to selected vehicle
    // - Existing customer information
    // - Saved wholesale product quantities
    // - Original wholesale prices
    // - Actual confirmed payment status
    // - NEW: Product size / capacity
    //
    // PAYMENT STATUS CORRECTION:
    //
    // wholesale_orders.payment_status may still
    // contain PENDING for an already paid order.
    //
    // Therefore use confirmed payment records:
    //
    // public.wholesale_payment_records
    //
    // Only CONFIRMED payments reduce the balance.
    //
    // CASH          -> Confirmed cash received
    // BANK_TRANSFER -> Admin verified payment
    // CHEQUE        -> Admin confirmed clearance
    //
    // Pending and approved-only cheques are
    // not counted as confirmed payments.
    //
    // The mirrored sales_cash_collections table
    // is not summed here because doing so would
    // count wholesale cash twice.
    //
    // Existing order retrieval SQL remains
    // unchanged. Product size is retrieved
    // separately inside loadItems().
    // ============================================

    @Transactional(readOnly = true)
    public List<DeliveryOrderView> getDashboardOrders(
            Authentication authentication
    ) {

        Long vehicleId =
                selectedVehicleId(authentication);

        String sql = """
            SELECT

                wo.id AS order_id,

                a.id AS assignment_id,

                a.vehicle_id,

                dv.vehicle_number,

                COALESCE(
                    a.status,
                    'WAITING'
                ) AS delivery_status,

                COALESCE(
                    to_jsonb(wo)->>'shop_name',
                    to_jsonb(wo)->>'customer_name',
                    ''
                ) AS shop_name,

                COALESCE(
                    to_jsonb(wo)->>'phone',
                    to_jsonb(wo)->>'customer_phone',
                    ''
                ) AS phone,

                COALESCE(
                    to_jsonb(wo)->>'email',
                    ''
                ) AS email,

                COALESCE(
                    NULLIF(
                        to_jsonb(wo)->>'delivery_address',
                        ''
                    ),
                    NULLIF(
                        to_jsonb(wo)->>'address',
                        ''
                    ),
                    CONCAT_WS(
                        ', ',
                        NULLIF(
                            to_jsonb(wo)->>'delivery_street_address',
                            ''
                        ),
                        NULLIF(
                            to_jsonb(wo)->>'delivery_city',
                            ''
                        ),
                        NULLIF(
                            to_jsonb(wo)->>'delivery_province',
                            ''
                        ),
                        NULLIF(
                            to_jsonb(wo)->>'delivery_postal_code',
                            ''
                        )
                    )
                ) AS full_address,

                COALESCE(
                    to_jsonb(wo)->>'delivery_instructions',
                    ''
                ) AS delivery_instructions,

                NULLIF(
                    COALESCE(
                        to_jsonb(wo)->>'delivery_latitude',
                        to_jsonb(wo)->>'latitude',
                        ''
                    ),
                    ''
                )::double precision AS shop_latitude,

                NULLIF(
                    COALESCE(
                        to_jsonb(wo)->>'delivery_longitude',
                        to_jsonb(wo)->>'longitude',
                        ''
                    ),
                    ''
                )::double precision AS shop_longitude,

                totals.final_total,

                COALESCE(
                    to_jsonb(wo)->>'payment_method',
                    ''
                ) AS payment_method,

                CASE

                    WHEN totals.final_total > 0

                         AND payments.confirmed_paid
                             >= totals.final_total

                        THEN 'PAID'

                    WHEN payments.confirmed_paid > 0

                        THEN 'PARTIALLY_PAID'

                    ELSE 'PENDING'

                END AS payment_status,

                a.claimed_by_user_id,

                a.claimed_at,

                a.started_by_user_id,

                a.started_at,

                a.delivered_by_user_id,

                (
                    a.delivered_at
                    AT TIME ZONE 'Asia/Colombo'
                ) AS delivered_at

            FROM public.wholesale_orders wo

            LEFT JOIN LATERAL (

                SELECT va.*

                FROM public.vehicle_delivery_assignments va

                WHERE va.wholesale_order_id = wo.id

                ORDER BY va.id DESC

                LIMIT 1

            ) a ON TRUE

            LEFT JOIN public.delivery_vehicles dv

                ON dv.id = a.vehicle_id

            CROSS JOIN LATERAL (

                SELECT COALESCE(

                    NULLIF(
                        to_jsonb(wo)->>'final_total',
                        ''
                    )::numeric,

                    NULLIF(
                        to_jsonb(wo)->>'total_amount',
                        ''
                    )::numeric,

                    NULLIF(
                        to_jsonb(wo)->>'order_total',
                        ''
                    )::numeric,

                    (
                        SELECT COALESCE(
                            SUM(oi.subtotal),
                            0
                        )

                        FROM public.wholesale_order_items oi

                        WHERE oi.order_id = wo.id
                    )

                ) AS final_total

            ) totals

            CROSS JOIN LATERAL (

                SELECT

                    COALESCE(
                        SUM(p.amount),
                        0
                    ) AS confirmed_paid

                FROM public.wholesale_payment_records p

                WHERE p.order_id = wo.id

                  AND p.status = 'CONFIRMED'

                  AND p.method IN (
                      'CASH',
                      'BANK_TRANSFER',
                      'CHEQUE'
                  )

            ) payments

            WHERE a.id IS NULL

               OR a.vehicle_id = ?

            ORDER BY

                CASE

                    WHEN a.id IS NULL THEN 0

                    ELSE 1

                END,

                wo.id DESC
            """;

        return jdbc.query(

                sql,

                (rs, rowNum) -> mapOrder(rs),

                vehicleId
        );
    }

    // ============================================
    // CONVERT DATABASE RECORD TO JSON RESPONSE
    //
    // Existing response structure preserved.
    //
    // loadItems(orderId) now includes actual
    // product size for every wholesale item.
    // ============================================

    private DeliveryOrderView mapOrder(
            ResultSet rs
    ) throws SQLException {

        Long orderId =
                rs.getLong("order_id");

        return new DeliveryOrderView(

                orderId,

                nullableLong(
                        rs,
                        "assignment_id"
                ),

                nullableLong(
                        rs,
                        "vehicle_id"
                ),

                rs.getString("vehicle_number"),

                rs.getString("delivery_status"),

                rs.getString("shop_name"),

                rs.getString("phone"),

                rs.getString("email"),

                rs.getString("full_address"),

                rs.getString(
                        "delivery_instructions"
                ),

                nullableDouble(
                        rs,
                        "shop_latitude"
                ),

                nullableDouble(
                        rs,
                        "shop_longitude"
                ),

                rs.getBigDecimal("final_total"),

                rs.getString("payment_method"),

                rs.getString("payment_status"),

                nullableLong(
                        rs,
                        "claimed_by_user_id"
                ),

                getInstant(
                        rs,
                        "claimed_at"
                ),

                nullableLong(
                        rs,
                        "started_by_user_id"
                ),

                getInstant(
                        rs,
                        "started_at"
                ),

                nullableLong(
                        rs,
                        "delivered_by_user_id"
                ),

                getInstant(
                        rs,
                        "delivered_at"
                ),

                loadItems(orderId)
        );
    }

    // ============================================
    // UPDATED: LOAD ACTUAL WHOLESALE ORDER ITEMS
    //
    // MAIN CHANGE FOR PRODUCT SIZE REQUIREMENT
    //
    // Database relationship:
    //
    // wholesale_order_items.product_id
    //
    //              |
    //              v
    //
    // wholesale_products.id
    //
    // The product size is obtained from:
    //
    // wholesale_products.size
    //
    // Original saved quantities, prices
    // and subtotals preserved.
    //
    // Current wholesale catalogue prices
    // are not used for historical orders.
    //
    // The existing LEFT JOIN is retained
    // so historical order items are not
    // excluded if their catalogue entry
    // is unavailable.
    //
    // Missing product sizes remain null.
    //
    // Product size information is returned
    // for WAITING, PROCESSING, ON_THE_WAY
    // and DELIVERED orders.
    // ============================================

    private List<OrderItemView> loadItems(
            Long orderId
    ) {

        return jdbc.query(
                """
                SELECT

                    oi.id,

                    oi.product_id,

                    COALESCE(
                        p.name,
                        oi.product_id
                    ) AS product_name,

                    p.size AS product_size,

                    oi.flavour,

                    oi.quantity,

                    oi.unit_price,

                    oi.subtotal

                FROM public.wholesale_order_items oi

                LEFT JOIN public.wholesale_products p

                    ON p.id = oi.product_id

                WHERE oi.order_id = ?

                ORDER BY oi.id
                """,

                (rs, rowNum) -> {

                    // ====================================
                    // EXISTING: PRODUCT IDENTIFIER
                    // ====================================

                    String productId =
                            rs.getString(
                                    "product_id"
                            );

                    // ====================================
                    // EXISTING: NORMALIZE PRODUCT FLAVOUR
                    // ====================================

                    String flavour =
                            normalizeFlavour(
                                    productId,
                                    rs.getString(
                                            "flavour"
                                    )
                            );

                    // ====================================
                    // NEW: READ ACTUAL PRODUCT SIZE
                    //
                    // Examples:
                    //
                    // 1 Litre
                    // 2 Litres
                    // 4 Litres
                    // 500ml
                    // 80ml
                    //
                    // Do not infer a size from the
                    // product name or wholesale price.
                    // ====================================

                    String productSize =
                            rs.getString(
                                    "product_size"
                            );

                    if (productSize != null) {

                        productSize =
                                productSize.trim();

                        if (productSize.isEmpty()) {

                            productSize = null;
                        }
                    }

                    // ====================================
                    // UPDATED: RETURN ORDER ITEM
                    //
                    // Existing fields remain unchanged.
                    //
                    // Both size and productSize contain
                    // the same actual database value.
                    //
                    // The React frontend can use:
                    //
                    // item.size
                    //
                    // or:
                    //
                    // item.productSize
                    // ====================================

                    return new OrderItemView(

                            rs.getLong("id"),

                            productId,

                            rs.getString(
                                    "product_name"
                            ),

                            flavour,

                            rs.getInt("quantity"),

                            rs.getBigDecimal(
                                    "unit_price"
                            ),

                            rs.getBigDecimal(
                                    "subtotal"
                            ),

                            // NEW: size

                            productSize,

                            // NEW: productSize

                            productSize
                    );
                },

                orderId
        );
    }

    // ============================================
    // LEGACY YOGHURT DATABASE CORRECTION
    //
    // Existing functionality preserved.
    //
    // All changes participate in the same
    // delivery completion transaction.
    // ============================================

    private void normalizeLegacyYoghurtItems(
            Long orderId
    ) {

        int changed = jdbc.update(
                """
                UPDATE public.wholesale_order_items

                SET flavour = 'Yoghurt'

                WHERE order_id = ?

                  AND product_id = 'yoghurt-drink'

                  AND LOWER(TRIM(flavour)) IN (
                      'original',
                      'plain'
                  )
                """,

                orderId
        );

        if (changed > 0) {

            log.info(
                    "Normalized {} legacy yoghurt items " +
                    "for wholesale order {}",
                    changed,
                    orderId
            );
        }
    }

    // ============================================
    // VALIDATE ORDER ITEMS BEFORE STOCK DEDUCTION
    //
    // No inventory changes are made here.
    // ============================================

    private void validateDeliveryStockItems(

            Long orderId,

            List<Map<String, Object>> orderItems

    ) {

        if (
                orderItems == null ||

                orderItems.isEmpty()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Order has no products to deliver"
            );
        }

        for (Map<String, Object> item : orderItems) {

            // ------------------------------------
            // VALIDATE PRODUCT ID
            // ------------------------------------

            Object productValue =
                    item.get("product_id");

            if (
                    productValue == null ||

                    productValue.toString()
                            .isBlank()
            ) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Order contains an invalid product ID"
                );
            }

            String productId =
                    productValue.toString();

            // ------------------------------------
            // VALIDATE PRODUCT FLAVOUR
            // ------------------------------------

            Object flavourValue =
                    item.get("flavour");

            if (
                    flavourValue == null ||

                    flavourValue.toString()
                            .isBlank()
            ) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "Missing delivery flavour for product "
                                + productId
                );
            }

            String flavour =
                    flavourValue.toString();

            // ------------------------------------
            // VALIDATE DELIVERY QUANTITY
            // ------------------------------------

            Object quantityValue =
                    item.get("quantity");

            if (quantityValue == null) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "Missing delivery quantity for product "
                                + productId
                                + " / "
                                + flavour
                );
            }

            int quantity;

            try {

                quantity = new BigDecimal(

                        quantityValue.toString()

                ).intValueExact();

            } catch (
                    NumberFormatException |
                    ArithmeticException ex
            ) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "Invalid delivery quantity for product "
                                + productId
                                + " / "
                                + flavour
                );
            }

            if (quantity <= 0) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "Delivery quantity must be positive " +
                        "for product " + productId +
                        " / " + flavour
                );
            }
        }

        log.debug(
                "Validated {} stock deduction items " +
                "for wholesale order {}",
                orderItems.size(),
                orderId
        );
    }

    // ============================================
    // VERIFY COMPLETED STOCK DEDUCTION
    //
    // Existing deduction ledger:
    //
    // public.vehicle_order_stock_deductions
    //
    // Exactly one matching deduction record
    // must exist for a completed delivery.
    //
    // Historical missing records must be
    // reconciled separately.
    //
    // Never automatically deduct historical
    // delivered orders again.
    // ============================================

    private void verifyCompletedStockDeduction(

            Long orderId,

            Long assignmentId,

            Long vehicleId

    ) {

        Boolean recorded =
                jdbc.queryForObject(
                        """
                        SELECT

                            COUNT(*) = 1

                            AND COUNT(*) FILTER (

                                WHERE assignment_id = ?

                                  AND vehicle_id = ?

                            ) = 1

                        FROM public.vehicle_order_stock_deductions

                        WHERE wholesale_order_id = ?
                        """,

                        Boolean.class,

                        assignmentId,

                        vehicleId,

                        orderId
                );

        if (!Boolean.TRUE.equals(recorded)) {

            log.warn(
                    "Missing, duplicate or inconsistent " +
                    "stock deduction ledger: " +
                    "orderId={}, assignmentId={}, vehicleId={}",

                    orderId,

                    assignmentId,

                    vehicleId
            );

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Delivery stock deduction requires reconciliation"
            );
        }
    }

    // ============================================
    // CHECK FOR EXISTING DEDUCTION
    //
    // Prevents an inconsistent order that
    // already has a stock deduction record
    // from being processed as a new delivery.
    //
    // This method does not change inventory.
    // ============================================

    private void ensureNoExistingStockDeduction(
            Long orderId
    ) {

        Boolean exists =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.vehicle_order_stock_deductions

                            WHERE wholesale_order_id = ?
                        )
                        """,

                        Boolean.class,

                        orderId
                );

        if (Boolean.TRUE.equals(exists)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "A stock deduction already exists " +
                    "for this incomplete delivery. " +
                    "Reconcile the order before continuing."
            );
        }
    }

    // ============================================
    // NULLABLE VALUE HELPERS
    // ============================================

    private Long nullableLong(

            ResultSet rs,

            String column

    ) throws SQLException {

        long value =
                rs.getLong(column);

        return rs.wasNull()
                ? null
                : value;
    }

    private Double nullableDouble(

            ResultSet rs,

            String column

    ) throws SQLException {

        double value =
                rs.getDouble(column);

        return rs.wasNull()
                ? null
                : value;
    }

    private Instant getInstant(

            ResultSet rs,

            String column

    ) throws SQLException {

        Timestamp timestamp =
                rs.getTimestamp(column);

        return timestamp == null
                ? null
                : timestamp.toInstant();
    }

    // ============================================
    // CLAIM WHOLESALE ORDER
    //
    // WAITING -> PROCESSING
    //
    // Existing manual claiming preserved.
    //
    // No physical stock deduction.
    // No cash collection.
    // No completed sale recognition.
    // ============================================

    @Transactional
    public void claimOrder(

            Authentication authentication,

            Long orderId

    ) {

        Long userId =
                currentUserId(authentication);

        Long vehicleId =
                selectedVehicleId(authentication);

        validateOrderId(orderId);

        // ========================================
        // SERIALIZE CLAIMS FOR THE SAME ORDER
        // ========================================

        lockWholesaleOrder(orderId);

        // ========================================
        // CHECK EXISTING ASSIGNMENT
        //
        // Prevent duplicate assignments,
        // including previously delivered orders.
        // ========================================

        List<Map<String, Object>> existingAssignments =
                jdbc.queryForList(
                        """
                        SELECT

                            id,

                            vehicle_id,

                            status,

                            claimed_by_user_id

                        FROM public.vehicle_delivery_assignments

                        WHERE wholesale_order_id = ?

                        ORDER BY id DESC

                        LIMIT 1

                        FOR UPDATE
                        """,

                        orderId
                );

        if (!existingAssignments.isEmpty()) {

            Map<String, Object> existing =
                    existingAssignments.get(0);

            String existingStatus =
                    String.valueOf(
                            existing.get("status")
                    );

            if (
                    "DELIVERED".equalsIgnoreCase(
                            existingStatus
                    )
            ) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "This wholesale order has " +
                        "already been delivered"
                );
            }

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "This order has already been claimed"
            );
        }

        // ========================================
        // Ensure historical deducted orders
        // cannot be claimed as new orders.
        // ========================================

        ensureNoExistingStockDeduction(orderId);

        // ========================================
        // CLAIM ORDER
        //
        // assigned_at:
        // TIMESTAMP WITHOUT TIME ZONE
        //
        // Store Sri Lankan local time explicitly.
        //
        // claimed_at:
        // TIMESTAMP WITH TIME ZONE
        //
        // Store the actual timestamp.
        // ========================================

        try {

            int inserted = jdbc.update(
                    """
                    INSERT INTO
                        public.vehicle_delivery_assignments
                    (

                        wholesale_order_id,

                        vehicle_id,

                        status,

                        assigned_at,

                        claimed_by_user_id,

                        claimed_at
                    )

                    VALUES (

                        ?,

                        ?,

                        'PROCESSING',

                        (
                            statement_timestamp()
                            AT TIME ZONE 'Asia/Colombo'
                        ),

                        ?,

                        statement_timestamp()
                    )

                    ON CONFLICT (
                        wholesale_order_id
                    )

                    DO NOTHING
                    """,

                    orderId,

                    vehicleId,

                    userId
            );

            if (inserted != 1) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "This order has already been claimed"
                );
            }

            log.info(
                    "Order {} claimed by delivery user {} " +
                    "for vehicle {}",

                    orderId,

                    userId,

                    vehicleId
            );

        } catch (DuplicateKeyException ex) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Order already claimed",

                    ex
            );
        }
    }

    // ============================================
    // MARK ON THE WAY
    //
    // PROCESSING -> ON_THE_WAY
    //
    // No physical stock deduction.
    // No financial transaction.
    //
    // Only updates the latest assignment.
    // ============================================

    @Transactional
    public void markOnTheWay(

            Authentication authentication,

            Long orderId

    ) {

        Long userId =
                currentUserId(authentication);

        Long vehicleId =
                selectedVehicleId(authentication);

        validateOrderId(orderId);

        // ========================================
        // LOCK WHOLESALE ORDER
        // ========================================

        lockWholesaleOrder(orderId);

        // ========================================
        // LOCK LATEST ASSIGNMENT
        // ========================================

        Map<String, Object> assignment =
                lockLatestAssignment(orderId);

        verifyAssignmentOwnership(

                assignment,

                userId,

                vehicleId
        );

        Long assignmentId =
                ((Number) assignment.get("id"))
                        .longValue();

        String status =
                String.valueOf(
                        assignment.get("status")
                ).trim().toUpperCase(
                        Locale.ROOT
                );

        // ========================================
        // IDEMPOTENT START RETRY
        //
        // Preserve original start timestamp.
        // ========================================

        if ("ON_THE_WAY".equals(status)) {

            Object startedBy =
                    assignment.get("started_by_user_id");

            if (
                    startedBy instanceof Number &&

                    ((Number) startedBy).longValue()
                            == userId.longValue() &&

                    assignment.get("started_at") != null
            ) {

                return;
            }

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Existing delivery start information " +
                    "requires reconciliation"
            );
        }

        if (!"PROCESSING".equals(status)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Order is not processing on " +
                    "your selected vehicle"
            );
        }

        // ========================================
        // UPDATE DELIVERY STATUS
        //
        // started_at is TIMESTAMP WITH TIME ZONE.
        // ========================================

        int updated = jdbc.update(
                """
                UPDATE public.vehicle_delivery_assignments

                SET

                    status = 'ON_THE_WAY',

                    started_by_user_id = ?,

                    started_at = clock_timestamp()

                WHERE id = ?

                  AND wholesale_order_id = ?

                  AND vehicle_id = ?

                  AND claimed_by_user_id = ?

                  AND status = 'PROCESSING'
                """,

                userId,

                assignmentId,

                orderId,

                vehicleId,

                userId
        );

        if (updated != 1) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Order is not processing on " +
                    "your selected vehicle"
            );
        }

        log.info(
                "Order {} is ON_THE_WAY with vehicle {}",

                orderId,

                vehicleId
        );
    }

    // ============================================
    // MARK DELIVERED
    //
    // ON_THE_WAY / IN_TRANSIT -> DELIVERED
    //
    // CRITICAL STOCK TRANSACTION
    //
    // Existing inventory tables:
    //
    // public.vehicle_stock
    // public.vehicle_batch_stock
    // public.product_batches
    // public.vehicle_order_stock_deductions
    //
    // VehicleDeliveryStockService remains
    // the single stock deduction entry point.
    //
    // ADMIN SALES MONITORING:
    //
    // A wholesale order becomes eligible for
    // completed sales reporting only when
    // its delivery status becomes DELIVERED.
    //
    // The original saved final_total is used
    // as the completed wholesale sale value.
    //
    // The actual delivered_at timestamp is
    // used as the completed sale timestamp.
    //
    // Cash collection remains a separate
    // operation after physical cash receipt.
    //
    // NEW PRODUCT SIZE INFORMATION:
    //
    // Product size is display-only and is
    // not used in delivery stock deductions.
    //
    // Existing stock deduction continues to
    // use product_id, flavour and quantity.
    // ============================================

    @Transactional
    public void markDelivered(

            Authentication authentication,

            Long orderId

    ) {

        Long userId =
                currentUserId(authentication);

        Long vehicleId =
                selectedVehicleId(authentication);

        validateOrderId(orderId);

        // ========================================
        // 1. LOCK WHOLESALE ORDER
        // ========================================

        lockWholesaleOrder(orderId);

        // ========================================
        // 2. LOCK LATEST DELIVERY ASSIGNMENT
        // ========================================

        Map<String, Object> assignment =
                lockLatestAssignment(orderId);

        Long assignmentId =
                ((Number) assignment.get("id"))
                        .longValue();

        // ========================================
        // 3. VERIFY VEHICLE AND DELIVERY OWNER
        // ========================================

        verifyAssignmentOwnership(

                assignment,

                userId,

                vehicleId
        );

        String status =
                String.valueOf(
                        assignment.get("status")
                ).trim().toUpperCase(
                        Locale.ROOT
                );

        // ========================================
        // 4. PREVENT DUPLICATE STOCK DEDUCTIONS
        //
        // An already-delivered order must not
        // reduce physical stock again.
        //
        // Original delivered_at is preserved.
        //
        // No new completed-sale event is created.
        // ========================================

        if ("DELIVERED".equals(status)) {

            verifyCompletedStockDeduction(

                    orderId,

                    assignmentId,

                    vehicleId
            );

            if (
                    assignment.get("delivered_at") == null
            ) {

                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,

                        "Delivered order is missing its " +
                        "original completion timestamp"
                );
            }

            log.info(
                    "Order {} is already DELIVERED. " +
                    "Stock deduction record verified. " +
                    "Duplicate deduction skipped.",

                    orderId
            );

            return;
        }

        // ========================================
        // 5. VALIDATE CURRENT DELIVERY STATUS
        // ========================================

        if (
                !"ON_THE_WAY".equals(status) &&

                !"IN_TRANSIT".equals(status)
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Order must be ON_THE_WAY " +
                    "before delivery completion"
            );
        }

        // ========================================
        // 6. VALIDATE DELIVERY COMPLETION STATE
        //
        // Do not overwrite an existing historical
        // delivery completion timestamp.
        // ========================================

        if (
                assignment.get("delivered_at") != null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Incomplete delivery already contains " +
                    "a completion timestamp. " +
                    "Reconcile the order before continuing."
            );
        }

        // ========================================
        // 7. CHECK STOCK DEDUCTION LEDGER
        //
        // No existing deduction should be
        // present for a new delivery completion.
        // ========================================

        ensureNoExistingStockDeduction(orderId);

        // ========================================
        // 8. NORMALIZE LEGACY YOGHURT ITEMS
        //
        // Existing functionality preserved.
        // ========================================

        normalizeLegacyYoghurtItems(orderId);

        // ========================================
        // 9. LOAD ACTUAL SAVED WHOLESALE ITEMS
        //
        // No frontend-supplied quantities used.
        //
        // Product size is not required because
        // product_id already identifies the
        // exact product size / variant.
        // ========================================

        List<Map<String, Object>> orderItems =
                jdbc.queryForList(
                        """
                        SELECT

                            product_id,

                            flavour,

                            quantity

                        FROM public.wholesale_order_items

                        WHERE order_id = ?

                        ORDER BY id

                        FOR UPDATE
                        """,

                        orderId
                );

        // ========================================
        // 10. VALIDATE DELIVERY STOCK ITEMS
        // ========================================

        validateDeliveryStockItems(

                orderId,

                orderItems
        );

        // ========================================
        // 11. VALIDATE ORIGINAL SAVED ORDER TOTAL
        //
        // Admin Sales Monitoring must use the
        // original order total, not current prices.
        //
        // No payment amount is calculated here.
        // ========================================

        BigDecimal originalOrderTotal =
                jdbc.queryForObject(
                        """
                        SELECT COALESCE(
                            final_total,
                            total_amount
                        )

                        FROM public.wholesale_orders

                        WHERE id = ?
                        """,

                        BigDecimal.class,

                        orderId
                );

        if (
                originalOrderTotal == null ||

                originalOrderTotal.signum() <= 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Wholesale order has an invalid " +
                    "saved total amount"
            );
        }

        log.info(
                "MARK DELIVERED orderId={} " +
                "vehicleId={} items={}",

                orderId,

                vehicleId,

                orderItems
        );

        // ========================================
        // 12. DEDUCT PHYSICAL VEHICLE STOCK
        //
        // SINGLE STOCK DEDUCTION ENTRY POINT
        //
        // VehicleDeliveryStockService handles:
        //
        // - Actual vehicle validation.
        // - Aggregate stock locking.
        // - Batch stock locking.
        // - Available stock validation.
        // - Reserved quantity protection.
        // - Production batch deduction.
        // - Aggregate quantity deduction.
        // - Stock reconciliation.
        // - Exactly-once deduction ledger.
        //
        // Do not deduct inventory again here.
        //
        // Factory coolroom stock is not
        // deducted during wholesale delivery.
        //
        // Both services must participate in
        // the same database transaction.
        // ========================================

        stockService.deductOnce(assignmentId);

        // ========================================
        // 13. VERIFY STOCK DEDUCTION LEDGER
        //
        // If verification fails, roll back the
        // stock deduction and delivery operation.
        // ========================================

        verifyCompletedStockDeduction(

                orderId,

                assignmentId,

                vehicleId
        );

        // ========================================
        // 14. MARK ORDER AS DELIVERED
        //
        // IMPORTANT DATABASE TYPE:
        //
        // delivered_at =
        // TIMESTAMP WITHOUT TIME ZONE
        //
        // Therefore explicitly save the actual
        // completion time in Asia/Colombo.
        //
        // clock_timestamp() is evaluated at the
        // time this update is performed.
        //
        // It does not use the original transaction
        // start time.
        //
        // The original order created_at is
        // not modified.
        //
        // The original wholesale order total
        // is not modified.
        //
        // The payment status is not modified.
        //
        // Only the delivery assignment changes.
        // ========================================

        int updated = jdbc.update(
                """
                UPDATE public.vehicle_delivery_assignments

                SET

                    status = 'DELIVERED',

                    delivered_by_user_id = ?,

                    delivered_at = (

                        clock_timestamp()

                        AT TIME ZONE 'Asia/Colombo'

                    )

                WHERE id = ?

                  AND wholesale_order_id = ?

                  AND vehicle_id = ?

                  AND claimed_by_user_id = ?

                  AND delivered_at IS NULL

                  AND status IN (

                      'ON_THE_WAY',

                      'IN_TRANSIT'

                  )
                """,

                userId,

                assignmentId,

                orderId,

                vehicleId,

                userId
        );

        if (updated != 1) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "Unable to mark the order delivered"
            );
        }

        // ========================================
        // 15. ADMIN SALES MONITORING INTEGRATION
        //
        // No additional sale is inserted into:
        //
        // public.sales_bills
        //
        // No additional cash collection is
        // inserted into:
        //
        // public.sales_cash_collections
        //
        // No payment receipt is inserted into:
        //
        // public.wholesale_payment_records
        //
        // Completed wholesale sales should be
        // retrieved using:
        //
        // public.wholesale_orders
        //
        // JOIN latest vehicle_delivery_assignments
        //
        // WHERE delivery status = DELIVERED
        //
        // AND delivered_at IS NOT NULL
        //
        // Each wholesale order must be counted
        // only once in the reporting views.
        //
        // Completed sale amount:
        //
        // COALESCE(final_total, total_amount)
        //
        // Completed sale date:
        //
        // delivered_at::date
        //
        // Cash collection date remains:
        //
        // sales_cash_collections.collected_at
        //
        // converted to Asia/Colombo.
        //
        // Delivery does not mean payment.
        // ========================================

        // ========================================
        // 16. FACTORY MANAGER INVENTORY INTEGRATION
        //
        // Existing inventory functionality
        // preserved.
        //
        // Factory Manager retrieves the new
        // aggregate and batch quantities after
        // transaction commit.
        //
        // No daily stock reset.
        //
        // No additional stock initialization.
        //
        // Existing reserved quantities protected
        // by VehicleDeliveryStockService.
        // ========================================

        log.info(
                "DELIVERY COMPLETION PROCESSED: " +

                "orderId={}, assignmentId={}, " +

                "vehicleId={}, userId={}, " +

                "completedSaleAmount={}",

                orderId,

                assignmentId,

                vehicleId,

                userId,

                originalOrderTotal
        );
    }

    // ============================================
    // ORDER ID VALIDATION
    // ============================================

    private void validateOrderId(
            Long orderId
    ) {

        if (
                orderId == null ||

                orderId <= 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Invalid wholesale order ID"
            );
        }
    }
}