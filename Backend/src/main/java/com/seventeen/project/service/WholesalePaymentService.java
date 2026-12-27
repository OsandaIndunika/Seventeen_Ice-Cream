package com.seventeen.project.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;

import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

// =====================================================
// WHOLESALE PAYMENT SERVICE
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Existing functionality:
//
// - Website wholesale payments.
// - Conversational chatbot wholesale payments.
// - Cash collection.
// - Bank transfer receipt submission.
// - Admin bank transfer verification.
// - Cheque submission, approval and clearance.
// - Credit-based partial cash payments.
// - Customer and Sales Manager payment summaries.
// - Verified wholesale invoice payments.
// - Admin cash collection reporting.
// - Private payment proof storage.
//
// UPDATED:
//
// - Complete wholesale cheque payment history.
// - Combined Admin cheque payments compatibility.
// - Actual vehicle registration numbers.
// - Source-specific receipt identification.
// - Cheque clearance reminder classifications.
// - Early cheque confirmation review alerts.
//
// Direct sales cheque retrieval remains inside
// AdminChequeController.java.
//
// No automatic payment confirmation.
// No automatic reversal of confirmed payments.
// No new database tables.
// =====================================================

@Service
public class WholesalePaymentService
        implements WholesaleInvoiceService.VerifiedPaymentProvider {

    // ==========================================
    // EXISTING CONSTANTS
    // ==========================================

    private static final long MAX_FILE_SIZE =
            5_000_000L;

    private static final String WHOLESALE_CASH_SOURCE =
            "WHOLESALE_ORDER";

    private static final String CONFIRMED_STATUS =
            "CONFIRMED";

    // ==========================================
    // CHEQUE REMINDER CONFIGURATION
    // ==========================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final String WHOLESALE_CHEQUE_SOURCE =
            "WHOLESALE";

    private static final Set<String> ACTIVE_CHEQUE_STATUSES =
            Set.of(
                    "PENDING_REVIEW",
                    "APPROVED"
            );

    private static final Set<String> CONFIRMED_CHEQUE_STATUSES =
            Set.of(
                    "CONFIRMED",
                    "CLEARED",
                    "PAYMENT_CONFIRMED",
                    "PAID",
                    "FULLY_PAID",
                    "SETTLED"
            );

    private static final Set<String> RESOLVED_CHEQUE_STATUSES =
            Set.of(
                    "CONFIRMED",
                    "CLEARED",
                    "PAYMENT_CONFIRMED",
                    "PAID",
                    "FULLY_PAID",
                    "SETTLED",
                    "REJECTED",
                    "CANCELLED",
                    "CANCELED",
                    "BOUNCED",
                    "CHEQUE_BOUNCED",
                    "RETURNED"
            );

    private final JdbcTemplate jdbc;

    private final Path proofDirectory;

    // ==========================================
    // EXISTING CONSTRUCTOR
    // ==========================================

    public WholesalePaymentService(
            JdbcTemplate jdbc,

            @Value("${app.payment-proof.dir:./private-payment-proofs}")
            String proofDir
    ) {

        this.jdbc = jdbc;

        this.proofDirectory =
                Path.of(proofDir)
                        .toAbsolutePath()
                        .normalize();
    }

    // ==========================================
    // 1. COMMON ERROR HANDLING
    // ==========================================

    private ResponseStatusException error(
            HttpStatus status,
            String message
    ) {

        return new ResponseStatusException(
                status,
                message
        );
    }

    // ==========================================
    // 2. VALIDATE PAYMENT AMOUNT
    // ==========================================

    private void validateAmount(
            BigDecimal amount
    ) {

        if (
                amount == null ||
                amount.signum() <= 0 ||
                amount.scale() > 2 ||
                amount.precision() - amount.scale() > 10
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,

                    "Enter a valid positive payment amount " +
                    "with at most two decimal places"
            );
        }
    }

    private void validateReceiptKey(
            UUID receiptKey
    ) {

        if (receiptKey == null) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Receipt key is required"
            );
        }
    }

    private void validateOrderId(
            long orderId
    ) {

        if (orderId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid wholesale order ID"
            );
        }
    }

    // ==========================================
    // 3. IDENTIFY AUTHENTICATED USER
    // ==========================================

    private long userId(
            String email,
            String requiredRole
    ) {

        if (
                email == null ||
                email.isBlank()
        ) {

            throw error(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in again"
            );
        }

        List<Long> ids =
                jdbc.query(
                        """
                        SELECT id
                        FROM public.app_users
                        WHERE LOWER(email) = LOWER(?)
                          AND role = ?
                          AND enabled = TRUE
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        email.trim(),
                        requiredRole
                );

        if (ids.isEmpty()) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Your account is not authorized"
            );
        }

        return ids.get(0);
    }

    // ==========================================
    // 4. LOCK WHOLESALE ORDER
    // ==========================================

    private void lockOrder(
            long orderId
    ) {

        validateOrderId(orderId);

        List<Long> found =
                jdbc.query(
                        """
                        SELECT id
                        FROM public.wholesale_orders
                        WHERE id = ?
                        FOR UPDATE
                        """,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        orderId
                );

        if (found.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }
    }

    // ==========================================
    // NORMALIZE CHECKOUT PAYMENT METHOD
    // ==========================================

    private String normalizeCheckoutMethod(
            String value
    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            return "";
        }

        String normalized =
                value.trim()
                        .toLowerCase(Locale.ROOT)
                        .replaceAll("[\\s_-]+", " ");

        return switch (normalized) {

            case "cash" -> "cash";

            case "bank", "bank transfer" -> "bank";

            case "cheque" -> "cheque";

            case "credit" -> "credit";

            default ->
                    value.trim()
                            .toLowerCase(Locale.ROOT);
        };
    }

    // ==========================================
    // 5. READ ORIGINAL CHECKOUT PAYMENT METHOD
    // ==========================================

    private String checkoutMethod(
            long orderId
    ) {

        validateOrderId(orderId);

        List<String> methods =
                jdbc.query(
                        """
                        SELECT payment_method
                        FROM public.wholesale_orders
                        WHERE id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getString("payment_method"),

                        orderId
                );

        if (methods.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }

        return normalizeCheckoutMethod(
                methods.get(0)
        );
    }

    // ==========================================
    // 6. READ WHOLESALE ORDER TOTAL
    // ==========================================

    private BigDecimal orderTotal(
            long orderId
    ) {

        validateOrderId(orderId);

        List<BigDecimal> totals =
                jdbc.query(
                        """
                        SELECT
                            COALESCE(
                                NULLIF(
                                    to_jsonb(o)->>'final_total',
                                    ''
                                )::numeric,

                                NULLIF(
                                    to_jsonb(o)->>'total_amount',
                                    ''
                                )::numeric,

                                NULLIF(
                                    to_jsonb(o)->>'order_total',
                                    ''
                                )::numeric,

                                NULLIF(
                                    to_jsonb(o)->>'total',
                                    ''
                                )::numeric,

                                (
                                    SELECT SUM(oi.subtotal)

                                    FROM public.wholesale_order_items oi

                                    WHERE oi.order_id = o.id
                                )
                            ) AS total_amount

                        FROM public.wholesale_orders o

                        WHERE o.id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getBigDecimal("total_amount"),

                        orderId
                );

        if (totals.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }

        BigDecimal total = totals.get(0);

        if (
                total == null ||
                total.signum() < 0
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Wholesale order total is unavailable"
            );
        }

        return total;
    }

    // ==========================================
    // 7. REQUIRE WHOLESALE CUSTOMER OWNERSHIP
    // ==========================================

    private long requireCustomerOrder(
            String email,
            long orderId
    ) {

        long customerId =
                userId(email, "WHOLESALE");

        validateOrderId(orderId);

        List<Long> owners =
                jdbc.query(
                        """
                        SELECT customer_id
                        FROM public.wholesale_orders
                        WHERE id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getObject(
                                        "customer_id",
                                        Long.class
                                ),

                        orderId
                );

        if (owners.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }

        Long ownerId = owners.get(0);

        if (
                ownerId == null ||
                ownerId.longValue() != customerId
        ) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "You cannot access this wholesale order"
            );
        }

        return customerId;
    }

    // ==========================================
    // 8. GET LATEST VEHICLE ASSIGNMENT
    // ==========================================

    private Map<String, Object> latestAssignment(
            long orderId
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            id,
                            vehicle_id,
                            status

                        FROM public.vehicle_delivery_assignments

                        WHERE wholesale_order_id = ?

                        ORDER BY id DESC

                        LIMIT 1
                        """,

                        orderId
                );

        if (rows.isEmpty()) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Wholesale order is not assigned " +
                    "to a delivery vehicle"
            );
        }

        return rows.get(0);
    }

    // ==========================================
    // 9. REQUIRE DELIVERED ORDER
    // ==========================================

    private long deliveredVehicle(
            long orderId
    ) {

        Map<String, Object> assignment =
                latestAssignment(orderId);

        String status =
                String.valueOf(
                        assignment.get("status")
                );

        if (!"DELIVERED".equalsIgnoreCase(status)) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Wholesale order must be delivered first"
            );
        }

        Object value =
                assignment.get("vehicle_id");

        if (value == null) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Order has no assigned vehicle"
            );
        }

        return ((Number) value).longValue();
    }

    // ==========================================
    // 10. CHECK SALES REPRESENTATIVE VEHICLE
    // ==========================================

    private long representativeId(
            String salesEmail,
            long vehicleId
    ) {

        long salesId =
                userId(
                        salesEmail,
                        "SALES_MANAGER"
                );

        Integer active =
                jdbc.queryForObject(
                        """
                        SELECT COUNT(*)

                        FROM public.vehicle_sales_sessions

                        WHERE sales_representative_id = ?
                          AND vehicle_id = ?
                          AND ended_at IS NULL
                        """,

                        Integer.class,

                        salesId,
                        vehicleId
                );

        if (
                active == null ||
                active == 0
        ) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Select the vehicle assigned to this order"
            );
        }

        return salesId;
    }

    // ==========================================
    // 11. GET CONFIRMED PAYMENTS
    //
    // Only CONFIRMED payments reduce the
    // outstanding wholesale balance.
    // ==========================================

    private BigDecimal confirmedTotal(
            long orderId
    ) {

        BigDecimal confirmed =
                jdbc.queryForObject(
                        """
                        SELECT COALESCE(SUM(amount), 0)

                        FROM public.wholesale_payment_records

                        WHERE order_id = ?
                          AND status = 'CONFIRMED'
                        """,

                        BigDecimal.class,

                        orderId
                );

        return confirmed == null
                ? BigDecimal.ZERO
                : confirmed;
    }

    // ==========================================
    // EXISTING VERIFIED PAYMENT PROVIDER
    // FOR WHOLESALE INVOICES
    // ==========================================

    @Override
    @Transactional(readOnly = true)
    public BigDecimal getVerifiedPaidAmount(
            Long orderId,
            Long customerId
    ) {

        if (
                orderId == null ||
                orderId <= 0
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid wholesale invoice order ID"
            );
        }

        if (
                customerId == null ||
                customerId <= 0
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid wholesale customer ID"
            );
        }

        Boolean authorized =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.wholesale_orders wo

                            JOIN public.app_users u
                                ON u.id = wo.customer_id

                            WHERE wo.id = ?
                              AND wo.customer_id = ?
                              AND u.role = 'WHOLESALE'
                              AND u.enabled = TRUE

                        )
                        """,

                        Boolean.class,

                        orderId,
                        customerId
                );

        if (!Boolean.TRUE.equals(authorized)) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Invoice not found or access denied"
            );
        }

        BigDecimal confirmedPaid =
                confirmedTotal(orderId);

        if (confirmedPaid.signum() < 0) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Confirmed wholesale payment total is invalid"
            );
        }

        return confirmedPaid;
    }

    // ==========================================
    // 12. GET REMAINING BALANCE
    // ==========================================

    private BigDecimal remainingBalance(
            long orderId
    ) {

        BigDecimal remaining =
                orderTotal(orderId)
                        .subtract(
                                confirmedTotal(orderId)
                        );

        return remaining.max(BigDecimal.ZERO);
    }

    // ==========================================
    // 13. PREVENT PAYMENT EXCEEDING BALANCE
    // ==========================================

    private void checkRemainingBalance(
            long orderId,
            BigDecimal amount
    ) {

        validateAmount(amount);

        BigDecimal remaining =
                remainingBalance(orderId);

        if (amount.compareTo(remaining) > 0) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Payment exceeds the outstanding balance"
            );
        }
    }

    // ==========================================
    // STRICT WHOLESALE PAYMENT VALIDATION
    // ==========================================

    private void validatePaymentMethodAmount(
            long orderId,
            String actualPaymentMethod,
            BigDecimal amount
    ) {

        validateOrderId(orderId);

        validateAmount(amount);

        String selectedMethod =
                checkoutMethod(orderId);

        if (
                actualPaymentMethod == null ||
                actualPaymentMethod.isBlank()
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Payment method is required"
            );
        }

        String actualMethod =
                actualPaymentMethod.trim()
                        .toUpperCase(Locale.ROOT);

        boolean methodAllowed =
                switch (selectedMethod) {

                    case "cash" ->
                            "CASH".equals(actualMethod);

                    case "bank", "bank_transfer" ->
                            "BANK_TRANSFER".equals(actualMethod);

                    case "cheque" ->
                            "CHEQUE".equals(actualMethod);

                    case "credit" ->
                            "CASH".equals(actualMethod);

                    default -> false;
                };

        if (!methodAllowed) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Payment method must match the original " +
                    "wholesale checkout payment method"
            );
        }

        BigDecimal remaining =
                remainingBalance(orderId);

        if (remaining.signum() <= 0) {

            throw error(
                    HttpStatus.CONFLICT,
                    "This wholesale order is already fully paid"
            );
        }

        if (amount.compareTo(remaining) > 0) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Payment exceeds the outstanding balance"
            );
        }

        // Existing partial cash payments for
        // CREDIT orders remain unchanged.

        if ("credit".equals(selectedMethod)) {

            return;
        }

        if (amount.compareTo(remaining) != 0) {

            String paymentLabel =
                    switch (selectedMethod) {

                        case "cash" -> "cash";

                        case "bank", "bank_transfer" ->
                                "bank transfer";

                        case "cheque" -> "cheque";

                        default -> "selected payment method";
                    };

            throw error(
                    HttpStatus.BAD_REQUEST,

                    "Full outstanding payment of Rs. " +
                    remaining.toPlainString() +
                    " is required using " +
                    paymentLabel +
                    ". Partial payments are allowed " +
                    "only for credit orders."
            );
        }
    }

    // ==========================================
    // PREVENT MULTIPLE ACTIVE CHEQUE RECEIPTS
    // ==========================================

    private void requireNoActiveCheque(
            long orderId
    ) {

        Boolean activeCheque =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.wholesale_payment_records

                            WHERE order_id = ?
                              AND method = 'CHEQUE'
                              AND status IN (
                                  'PENDING_REVIEW',
                                  'APPROVED'
                              )

                        )
                        """,

                        Boolean.class,

                        orderId
                );

        if (Boolean.TRUE.equals(activeCheque)) {

            throw error(
                    HttpStatus.CONFLICT,

                    "A cheque payment already exists for this " +
                    "order and is awaiting Admin review or clearance"
            );
        }
    }

    // ==========================================
    // 14. DUPLICATE RECEIPT KEY CHECK
    // ==========================================

    private boolean isExistingReceipt(
            UUID receiptKey,
            long orderId,
            String method,
            BigDecimal amount
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            order_id,
                            method,

                            CASE
                                WHEN method = 'BANK_TRANSFER'
                                THEN COALESCE(
                                    declared_amount,
                                    amount
                                )
                                ELSE amount
                            END AS amount

                        FROM public.wholesale_payment_records

                        WHERE receipt_key = ?
                        """,

                        receiptKey
                );

        if (rows.isEmpty()) {

            return false;
        }

        if (rows.size() != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Duplicate wholesale payment receipts found"
            );
        }

        Map<String, Object> row = rows.get(0);

        long existingOrderId =
                ((Number) row.get("order_id"))
                        .longValue();

        String existingMethod =
                String.valueOf(row.get("method"));

        if (row.get("amount") == null) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Original receipt amount is unavailable"
            );
        }

        BigDecimal existingAmount =
                new BigDecimal(
                        row.get("amount").toString()
                );

        boolean sameReceipt =
                existingOrderId == orderId &&

                method.equalsIgnoreCase(existingMethod) &&

                existingAmount.compareTo(amount) == 0;

        if (!sameReceipt) {

            throw error(
                    HttpStatus.CONFLICT,

                    "This receipt key belongs to " +
                    "a different payment"
            );
        }

        return true;
    }

    // ==========================================
    // LOAD EXISTING WHOLESALE CASH RECEIPT
    // ==========================================

    private Map<String, Object> findWholesaleCashReceipt(
            UUID receiptKey
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            id,
                            order_id,
                            vehicle_id,
                            receipt_key,
                            method,
                            amount,
                            status,
                            created_by,
                            confirmed_at

                        FROM public.wholesale_payment_records

                        WHERE receipt_key = ?

                        FOR UPDATE
                        """,

                        receiptKey
                );

        if (rows.isEmpty()) {

            return null;
        }

        if (rows.size() != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Duplicate wholesale payment receipts found"
            );
        }

        return rows.get(0);
    }

    // ==========================================
    // VALIDATE EXISTING WHOLESALE CASH RETRY
    // ==========================================

    private void verifyWholesaleCashRetry(
            Map<String, Object> existing,
            long orderId,
            long vehicleId,
            long salesId,
            BigDecimal amount
    ) {

        Object savedOrder =
                existing.get("order_id");

        Object savedVehicle =
                existing.get("vehicle_id");

        Object savedCollector =
                existing.get("created_by");

        Object savedAmount =
                existing.get("amount");

        if (
                !(savedOrder instanceof Number) ||
                !(savedVehicle instanceof Number) ||
                !(savedCollector instanceof Number) ||
                !(savedAmount instanceof BigDecimal)
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Original wholesale payment data is incomplete"
            );
        }

        boolean matches =
                ((Number) savedOrder).longValue() == orderId &&

                ((Number) savedVehicle).longValue() == vehicleId &&

                ((Number) savedCollector).longValue() == salesId &&

                "CASH".equals(existing.get("method")) &&

                ((BigDecimal) savedAmount)
                        .compareTo(amount) == 0;

        if (!matches) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Receipt key belongs to a different " +
                    "wholesale payment"
            );
        }

        if (
                !CONFIRMED_STATUS.equals(
                        existing.get("status")
                )
        ) {

            throw error(
                    HttpStatus.CONFLICT,

                    "The original wholesale cash payment " +
                    "is no longer confirmed"
            );
        }

        if (existing.get("confirmed_at") == null) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Original cash confirmation time is missing"
            );
        }
    }

    // ==========================================
    // LOAD EXISTING CASH COLLECTION
    // ==========================================

    private Map<String, Object> findCashCollection(
            UUID receiptKey
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            id,
                            receipt_key,
                            source_type,
                            source_id,
                            vehicle_id,
                            collected_by,
                            amount,
                            status,
                            collected_at

                        FROM public.sales_cash_collections

                        WHERE receipt_key = ?

                        FOR UPDATE
                        """,

                        receiptKey
                );

        if (rows.isEmpty()) {

            return null;
        }

        if (rows.size() != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Duplicate cash collection records found"
            );
        }

        return rows.get(0);
    }

    // ==========================================
    // VALIDATE WHOLESALE CASH COLLECTION
    // ==========================================

    private void verifyCashCollection(
            Map<String, Object> collection,
            long orderId,
            long vehicleId,
            long salesId,
            BigDecimal amount
    ) {

        Object savedSourceId =
                collection.get("source_id");

        Object savedVehicleId =
                collection.get("vehicle_id");

        Object savedCollectorId =
                collection.get("collected_by");

        Object savedAmount =
                collection.get("amount");

        if (
                !(savedSourceId instanceof Number) ||
                !(savedVehicleId instanceof Number) ||
                !(savedCollectorId instanceof Number) ||
                !(savedAmount instanceof BigDecimal)
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Saved cash collection data is incomplete"
            );
        }

        boolean matches =
                WHOLESALE_CASH_SOURCE.equals(
                        collection.get("source_type")
                ) &&

                ((Number) savedSourceId)
                        .longValue() == orderId &&

                ((Number) savedVehicleId)
                        .longValue() == vehicleId &&

                ((Number) savedCollectorId)
                        .longValue() == salesId &&

                ((BigDecimal) savedAmount)
                        .compareTo(amount) == 0;

        if (!matches) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Receipt key already belongs to " +
                    "another cash collection"
            );
        }

        if (
                !CONFIRMED_STATUS.equals(
                        collection.get("status")
                )
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "The existing cash collection is not confirmed"
            );
        }
    }

    // ==========================================
    // RECORD WHOLESALE CASH FOR ADMIN
    // ==========================================

    private void recordWholesaleCashCollection(
            UUID receiptKey,
            long orderId,
            long vehicleId,
            long salesId,
            BigDecimal amount,
            boolean allowNewCollection
    ) {

        Map<String, Object> existing =
                findCashCollection(receiptKey);

        if (existing != null) {

            verifyCashCollection(
                    existing,
                    orderId,
                    vehicleId,
                    salesId,
                    amount
            );

            return;
        }

        if (!allowNewCollection) {

            throw error(
                    HttpStatus.CONFLICT,

                    "The wholesale payment already exists, " +
                    "but its cash reporting record is missing. " +
                    "Administrative reconciliation is required."
            );
        }

        int inserted =
                jdbc.update(
                        """
                        INSERT INTO public.sales_cash_collections (
                            receipt_key,
                            vehicle_id,
                            collected_by,
                            source_type,
                            source_id,
                            amount,
                            status,
                            collected_at,
                            created_at
                        )

                        SELECT
                            p.receipt_key,
                            p.vehicle_id,
                            p.created_by,
                            'WHOLESALE_ORDER',
                            p.order_id,
                            p.amount,
                            'CONFIRMED',
                            p.confirmed_at,
                            clock_timestamp()

                        FROM public.wholesale_payment_records p

                        WHERE p.receipt_key = ?
                          AND p.order_id = ?
                          AND p.vehicle_id = ?
                          AND p.created_by = ?
                          AND p.method = 'CASH'
                          AND p.status = 'CONFIRMED'
                          AND p.amount = ?
                          AND p.confirmed_at IS NOT NULL

                        ON CONFLICT (receipt_key)
                        DO NOTHING
                        """,

                        receiptKey,
                        orderId,
                        vehicleId,
                        salesId,
                        amount
                );

        if (inserted == 0) {

            Map<String, Object> concurrent =
                    findCashCollection(receiptKey);

            if (concurrent == null) {

                throw error(
                        HttpStatus.CONFLICT,
                        "Unable to save wholesale cash collection"
                );
            }

            verifyCashCollection(
                    concurrent,
                    orderId,
                    vehicleId,
                    salesId,
                    amount
            );

            return;
        }

        if (inserted != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Unable to record wholesale cash correctly"
            );
        }
    }

    // ==========================================
    // 15. RECORD CASH RECEIVED
    // ==========================================

    @Transactional
    public void receiveCash(
            String salesEmail,
            long orderId,
            UUID receiptKey,
            BigDecimal amount
    ) {

        validateReceiptKey(receiptKey);

        validateAmount(amount);

        lockOrder(orderId);

        long vehicleId =
                deliveredVehicle(orderId);

        long salesId =
                representativeId(
                        salesEmail,
                        vehicleId
                );

        String method =
                checkoutMethod(orderId);

        if (
                !"cash".equals(method) &&
                !"credit".equals(method)
        ) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Cash collection is not enabled " +
                    "for this checkout payment method"
            );
        }

        Map<String, Object> existing =
                findWholesaleCashReceipt(receiptKey);

        if (existing != null) {

            verifyWholesaleCashRetry(
                    existing,
                    orderId,
                    vehicleId,
                    salesId,
                    amount
            );

            recordWholesaleCashCollection(
                    receiptKey,
                    orderId,
                    vehicleId,
                    salesId,
                    amount,
                    false
            );

            return;
        }

        Map<String, Object> existingCollection =
                findCashCollection(receiptKey);

        if (existingCollection != null) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Receipt key is already registered " +
                    "in the cash collection system"
            );
        }

        validatePaymentMethodAmount(
                orderId,
                "CASH",
                amount
        );

        int inserted =
                jdbc.update(
                        """
                        INSERT INTO public.wholesale_payment_records
                        (
                            order_id,
                            vehicle_id,
                            receipt_key,
                            method,
                            amount,
                            status,
                            created_by,
                            confirmed_at
                        )

                        VALUES (
                            ?, ?, ?,
                            'CASH',
                            ?,
                            'CONFIRMED',
                            ?,
                            clock_timestamp()
                        )
                        """,

                        orderId,
                        vehicleId,
                        receiptKey,
                        amount,
                        salesId
                );

        if (inserted != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Unable to record wholesale cash payment"
            );
        }

        recordWholesaleCashCollection(
                receiptKey,
                orderId,
                vehicleId,
                salesId,
                amount,
                true
        );
    }

    // ==========================================
    // 16. BUILD PAYMENT SUMMARY
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object> paymentSummary(
            long orderId
    ) {

        BigDecimal total =
                orderTotal(orderId);

        BigDecimal paid =
                confirmedTotal(orderId);

        BigDecimal remaining =
                total.subtract(paid)
                        .max(BigDecimal.ZERO);

        List<Map<String, Object>> details =
                jdbc.queryForList(
                        """
                        SELECT
                            payment_method,
                            credit_cash_amount

                        FROM public.wholesale_orders

                        WHERE id = ?
                        """,

                        orderId
                );

        String method = "";

        BigDecimal plannedCash = null;

        if (!details.isEmpty()) {

            Map<String, Object> order =
                    details.get(0);

            Object methodValue =
                    order.get("payment_method");

            method =
                    methodValue == null
                            ? ""
                            : String.valueOf(methodValue);

            Object plannedValue =
                    order.get("credit_cash_amount");

            if (plannedValue != null) {

                plannedCash =
                        new BigDecimal(
                                plannedValue.toString()
                        );
            }
        }

        BigDecimal requestedCredit = null;

        if (
                "credit".equalsIgnoreCase(method) &&
                plannedCash != null
        ) {

            requestedCredit =
                    total.subtract(plannedCash)
                            .max(BigDecimal.ZERO);
        }

        List<Map<String, Object>> receipts =
                jdbc.queryForList(
                        """
                        SELECT
                            id,
                            method,
                            amount,
                            status,

                            created_at AS "createdAt",

                            confirmed_at AS "confirmedAt",

                            declared_amount AS "declaredAmount",

                            CASE
                                WHEN method = 'BANK_TRANSFER'
                                 AND status = 'CONFIRMED'
                                THEN amount
                            END AS "verifiedAmount",

                            CASE
                                WHEN method = 'BANK_TRANSFER'
                                 AND status = 'CONFIRMED'
                                THEN confirmed_at
                            END AS "verifiedAt",

                            to_jsonb(wholesale_payment_records)
                                ->>'rejection_reason'
                                AS "rejectionReason",

                            (
                                proof_path IS NOT NULL
                            ) AS "hasProof"

                        FROM public.wholesale_payment_records

                        WHERE order_id = ?

                        ORDER BY id DESC
                        """,

                        orderId
                );

        Map<String, Object> result =
                new LinkedHashMap<>();

        result.put("orderId", orderId);

        result.put("checkoutMethod", method);

        result.put("orderTotal", total);

        result.put("plannedCash", plannedCash);

        result.put("requestedCredit", requestedCredit);

        result.put("confirmedPaid", paid);

        result.put("remainingBalance", remaining);

        result.put(
                "paymentStatus",

                remaining.signum() == 0

                        ? "PAID"

                        : paid.signum() > 0

                                ? "PARTIALLY_PAID"

                                : "PENDING"
        );

        result.put("receipts", receipts);

        return result;
    }

    // ==========================================
    // 17. SAVE PAYMENT PROOF PRIVATELY
    // ==========================================

    private String saveProof(
            MultipartFile file
    ) {

        if (
                file == null ||
                file.isEmpty() ||
                file.getSize() > MAX_FILE_SIZE
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Upload a file smaller than 5 MB"
            );
        }

        String mime = file.getContentType();

        String extension =
                switch (
                        mime == null
                                ? ""
                                : mime.toLowerCase(Locale.ROOT)
                ) {

                    case "image/jpeg" -> ".jpg";

                    case "image/png" -> ".png";

                    case "application/pdf" -> ".pdf";

                    default ->
                            throw error(
                                    HttpStatus.BAD_REQUEST,
                                    "Only JPG, PNG and PDF are supported"
                            );
                };

        try {

            byte[] signature;

            try (var input = file.getInputStream()) {

                signature = input.readNBytes(8);
            }

            boolean valid =
                    switch (extension) {

                        case ".jpg" ->

                                signature.length >= 3 &&

                                (signature[0] & 0xff) == 0xff &&

                                (signature[1] & 0xff) == 0xd8 &&

                                (signature[2] & 0xff) == 0xff;

                        case ".png" ->

                                signature.length >= 8 &&

                                (signature[0] & 0xff) == 137 &&

                                (signature[1] & 0xff) == 80 &&

                                (signature[2] & 0xff) == 78 &&

                                (signature[3] & 0xff) == 71;

                        default ->

                                signature.length >= 5 &&

                                signature[0] == 37 &&

                                signature[1] == 80 &&

                                signature[2] == 68 &&

                                signature[3] == 70 &&

                                signature[4] == 45;
                    };

            if (!valid) {

                throw error(
                        HttpStatus.BAD_REQUEST,

                        "The uploaded file does not " +
                        "match its declared format"
                );
            }

            Files.createDirectories(proofDirectory);

            String filename =
                    UUID.randomUUID() + extension;

            Path target =
                    proofDirectory.resolve(filename)
                            .normalize();

            if (!target.startsWith(proofDirectory)) {

                throw error(
                        HttpStatus.BAD_REQUEST,
                        "Invalid upload path"
                );
            }

            try (var input = file.getInputStream()) {

                Files.copy(input, target);
            }

            // Preserve transaction rollback cleanup.

            if (
                    TransactionSynchronizationManager
                            .isSynchronizationActive()
            ) {

                TransactionSynchronizationManager
                        .registerSynchronization(
                                new TransactionSynchronization() {

                                    @Override
                                    public void afterCompletion(
                                            int status
                                    ) {

                                        if (
                                                status !=
                                                TransactionSynchronization
                                                        .STATUS_COMMITTED
                                        ) {

                                            try {

                                                Files.deleteIfExists(
                                                        target
                                                );

                                            } catch (IOException ignored) {

                                                // Log this failure
                                                // in production.
                                            }
                                        }
                                    }
                                }
                        );
            }

            return filename;

        } catch (IOException ex) {

            throw error(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Unable to save payment proof"
            );
        }
    }

    // ==========================================
    // 18. BANK TRANSFER SLIP UPLOAD
    // ==========================================

    @Transactional
    public void uploadBankSlip(
            String customerEmail,
            long orderId,
            UUID receiptKey,
            BigDecimal claimedAmount,
            MultipartFile file
    ) {

        validateReceiptKey(receiptKey);

        validateAmount(claimedAmount);

        long customerId =
                requireCustomerOrder(
                        customerEmail,
                        orderId
                );

        lockOrder(orderId);

        requireCustomerOrder(
                customerEmail,
                orderId
        );

        String method =
                checkoutMethod(orderId);

        if (
                !"bank".equals(method) &&
                !"bank_transfer".equals(method)
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "This order did not select bank transfer"
            );
        }

        if (
                isExistingReceipt(
                        receiptKey,
                        orderId,
                        "BANK_TRANSFER",
                        claimedAmount
                )
        ) {

            return;
        }

        long vehicleId =
                deliveredVehicle(orderId);

        Integer pending =
                jdbc.queryForObject(
                        """
                        SELECT COUNT(*)

                        FROM public.wholesale_payment_records

                        WHERE order_id = ?
                          AND method = 'BANK_TRANSFER'
                          AND status = 'PENDING_REVIEW'
                        """,

                        Integer.class,

                        orderId
                );

        if (
                pending != null &&
                pending > 0
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "A bank slip is already awaiting Admin approval"
            );
        }

        validatePaymentMethodAmount(
                orderId,
                "BANK_TRANSFER",
                claimedAmount
        );

        String proofName =
                saveProof(file);

        int inserted =
                jdbc.update(
                        """
                        INSERT INTO public.wholesale_payment_records
                        (
                            order_id,
                            vehicle_id,
                            receipt_key,
                            method,
                            amount,
                            declared_amount,
                            status,
                            proof_path,
                            proof_original_name,
                            created_by
                        )

                        VALUES (
                            ?, ?, ?,
                            'BANK_TRANSFER',
                            ?, ?,
                            'PENDING_REVIEW',
                            ?, ?, ?
                        )
                        """,

                        orderId,
                        vehicleId,
                        receiptKey,
                        claimedAmount,
                        claimedAmount,
                        proofName,
                        file.getOriginalFilename(),
                        customerId
                );

        if (inserted != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Unable to save bank transfer receipt"
            );
        }
    }

    // ==========================================
    // 19. VERIFY BANK TRANSFER
    // ==========================================

    @Transactional
    public void verifyBankTransfer(
            String adminEmail,
            long receiptId,
            BigDecimal verifiedAmount
    ) {

        long adminId =
                userId(adminEmail, "ADMIN");

        validateAmount(verifiedAmount);

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid payment receipt ID"
            );
        }

        List<Long> orderIds =
                jdbc.query(
                        """
                        SELECT order_id

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getLong("order_id"),

                        receiptId
                );

        if (orderIds.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Bank transfer receipt not found"
            );
        }

        long orderId = orderIds.get(0);

        lockOrder(orderId);

        long vehicleId =
                deliveredVehicle(orderId);

        List<Map<String, Object>> receipts =
                jdbc.queryForList(
                        """
                        SELECT
                            order_id,
                            vehicle_id,
                            method,
                            status,
                            amount,
                            proof_path

                        FROM public.wholesale_payment_records

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        receiptId
                );

        if (receipts.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Bank transfer receipt not found"
            );
        }

        Map<String, Object> receipt =
                receipts.get(0);

        long receiptVehicleId =
                ((Number) receipt.get("vehicle_id"))
                        .longValue();

        if (receiptVehicleId != vehicleId) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Receipt belongs to another vehicle"
            );
        }

        if (
                !"BANK_TRANSFER".equals(
                        receipt.get("method")
                )
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "This is not a bank transfer receipt"
            );
        }

        String status =
                String.valueOf(receipt.get("status"));

        BigDecimal existingAmount =
                (BigDecimal) receipt.get("amount");

        if ("CONFIRMED".equals(status)) {

            if (
                    existingAmount.compareTo(
                            verifiedAmount
                    ) == 0
            ) {

                return;
            }

            throw error(
                    HttpStatus.CONFLICT,

                    "Bank transfer has already been " +
                    "confirmed with another amount"
            );
        }

        if (!"PENDING_REVIEW".equals(status)) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Bank receipt is not awaiting verification"
            );
        }

        if (receipt.get("proof_path") == null) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Bank transfer slip is missing"
            );
        }

        checkedProofPath(
                (String) receipt.get("proof_path")
        );

        validatePaymentMethodAmount(
                orderId,
                "BANK_TRANSFER",
                verifiedAmount
        );

        int changed =
                jdbc.update(
                        """
                        UPDATE public.wholesale_payment_records

                        SET declared_amount =
                                COALESCE(declared_amount, amount),

                            amount = ?,

                            status = 'CONFIRMED',

                            reviewed_by = ?,

                            confirmed_at = NOW()

                        WHERE id = ?
                          AND method = 'BANK_TRANSFER'
                          AND status = 'PENDING_REVIEW'
                        """,

                        verifiedAmount,
                        adminId,
                        receiptId
                );

        if (changed != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Bank transfer status changed; reload receipt"
            );
        }
    }

    // ==========================================
    // 20. EXISTING SALES MANAGER SUBMITS CHEQUE
    //
    // Original signature and workflow preserved.
    //
    // Existing wholesale cheque submission does
    // not accept cheque metadata parameters.
    //
    // No artificial cheque dates are introduced.
    // ==========================================

    @Transactional
    public void submitCheque(
            String salesEmail,
            long orderId,
            UUID receiptKey,
            BigDecimal chequeAmount,
            MultipartFile file
    ) {

        validateReceiptKey(receiptKey);

        validateAmount(chequeAmount);

        lockOrder(orderId);

        long vehicleId =
                deliveredVehicle(orderId);

        long salesId =
                representativeId(
                        salesEmail,
                        vehicleId
                );

        if (
                !"cheque".equals(
                        checkoutMethod(orderId)
                )
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Customer did not select cheque payment"
            );
        }

        if (
                isExistingReceipt(
                        receiptKey,
                        orderId,
                        "CHEQUE",
                        chequeAmount
                )
        ) {

            return;
        }

        requireNoActiveCheque(orderId);

        validatePaymentMethodAmount(
                orderId,
                "CHEQUE",
                chequeAmount
        );

        String proofName =
                saveProof(file);

        jdbc.update(
                """
                INSERT INTO public.wholesale_payment_records
                (
                    order_id,
                    vehicle_id,
                    receipt_key,
                    method,
                    amount,
                    status,
                    proof_path,
                    proof_original_name,
                    created_by
                )

                VALUES (
                    ?, ?, ?,
                    'CHEQUE',
                    ?,
                    'PENDING_REVIEW',
                    ?, ?, ?
                )
                """,

                orderId,
                vehicleId,
                receiptKey,
                chequeAmount,
                proofName,
                file.getOriginalFilename(),
                salesId
        );
    }

    // ==========================================
    // NORMALIZE CHEQUE PAYMENT STATUS
    //
    // Display and reminder calculation only.
    //
    // Does not modify the database status.
    // ==========================================

    private static String normalizeChequeStatus(
            Object value
    ) {

        if (value == null) {

            return "";
        }

        return String.valueOf(value)
                .trim()
                .toUpperCase(Locale.ROOT)
                .replaceAll("[\\s\\-]+", "_");
    }

    // ==========================================
    // OPTIONAL CHEQUE DISPLAY TEXT
    // ==========================================

    private static String optionalChequeText(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        String text =
                String.valueOf(value).trim();

        return text.isBlank()
                ? null
                : text;
    }

    // ==========================================
    // READ ACTUAL SAVED CHEQUE DATE
    //
    // Never substitute created_at or confirmed_at
    // for the actual cheque date.
    // ==========================================

    private static LocalDate readChequeDate(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        if (value instanceof LocalDate date) {

            return date;
        }

        if (value instanceof java.sql.Date date) {

            return date.toLocalDate();
        }

        String text =
                String.valueOf(value).trim();

        if (text.isBlank()) {

            return null;
        }

        try {

            return LocalDate.parse(text);

        } catch (DateTimeParseException ex) {

            return null;
        }
    }

    // ==========================================
    // NEW: READ ACTUAL PAYMENT CONFIRMATION DATE
    //
    // Timestamp values containing a timezone are
    // converted to the Asia/Colombo calendar date.
    //
    // Timestamp values without a timezone are
    // assumed to represent factory local time.
    //
    // This is separate from the cheque date.
    // ==========================================

    private static LocalDate readConfirmationDate(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        if (value instanceof OffsetDateTime timestamp) {

            return timestamp
                    .atZoneSameInstant(FACTORY_ZONE)
                    .toLocalDate();
        }

        if (value instanceof LocalDateTime timestamp) {

            return timestamp.toLocalDate();
        }

        if (value instanceof java.sql.Timestamp timestamp) {

            return timestamp
                    .toInstant()
                    .atZone(FACTORY_ZONE)
                    .toLocalDate();
        }

        if (value instanceof LocalDate date) {

            return date;
        }

        if (value instanceof java.sql.Date date) {

            return date.toLocalDate();
        }

        String text =
                optionalChequeText(value);

        if (text == null) {

            return null;
        }

        String normalized =
                text.replace(' ', 'T');

        try {

            return OffsetDateTime.parse(normalized)
                    .atZoneSameInstant(FACTORY_ZONE)
                    .toLocalDate();

        } catch (DateTimeParseException ignored) {

            // Try a local timestamp without a timezone.
        }

        try {

            return LocalDateTime.parse(normalized)
                    .toLocalDate();

        } catch (DateTimeParseException ignored) {

            // Try an ISO calendar date.
        }

        return readChequeDate(text);
    }

    // ==========================================
    // DETERMINE CONFIRMED CHEQUE STATUS
    //
    // Used for display and review alerts only.
    //
    // Existing accounting calculations continue
    // to use the original CONFIRMED status.
    // ==========================================

    private static boolean isConfirmedCheque(
            String paymentStatus
    ) {

        return CONFIRMED_CHEQUE_STATUSES.contains(
                paymentStatus
        );
    }

    // ==========================================
    // DETERMINE RESOLVED CHEQUE
    // ==========================================

    private static boolean isResolvedCheque(
            String paymentStatus
    ) {

        return RESOLVED_CHEQUE_STATUSES.contains(
                paymentStatus
        );
    }

    // ==========================================
    // DETERMINE ACTIVE CHEQUE
    // ==========================================

    private static boolean isActiveCheque(
            String paymentStatus
    ) {

        return ACTIVE_CHEQUE_STATUSES.contains(
                paymentStatus
        );
    }

    // ==========================================
    // NEW: EARLY CONFIRMATION REVIEW
    //
    // A confirmed cheque requires additional review
    // when:
    //
    // 1. Its recorded cheque date is in the future.
    //
    // OR
    //
    // 2. Its actual confirmation date occurred
    //    before the recorded cheque date.
    //
    // This does not reverse a confirmed payment.
    //
    // This does not create outstanding debt.
    //
    // Administrator must check the original payment.
    // ==========================================

    private static boolean requiresConfirmationReview(
            LocalDate chequeDate,
            LocalDate confirmationDate,
            String paymentStatus,
            LocalDate today
    ) {

        if (
                chequeDate == null ||
                !isConfirmedCheque(paymentStatus)
        ) {

            return false;
        }

        if (chequeDate.isAfter(today)) {

            return true;
        }

        return confirmationDate != null &&
                confirmationDate.isBefore(chequeDate);
    }

    // ==========================================
    // UPDATED RESOLVE CHEQUE REMINDER STATUS
    //
    // DUE_TODAY
    // OVERDUE
    // UPCOMING
    // RESOLVED
    // UNKNOWN
    //
    // Confirmation anomalies remain visible as
    // UNKNOWN / Requires Review, even when the
    // actual payment has already been confirmed.
    // ==========================================

    private static String resolveChequeReminderStatus(
            LocalDate chequeDate,
            String paymentStatus,
            LocalDate today,
            boolean confirmationReviewRequired
    ) {

        if (confirmationReviewRequired) {

            return "UNKNOWN";
        }

        if (isResolvedCheque(paymentStatus)) {

            return "RESOLVED";
        }

        if (
                chequeDate == null ||
                !isActiveCheque(paymentStatus)
        ) {

            return "UNKNOWN";
        }

        if (chequeDate.isBefore(today)) {

            return "OVERDUE";
        }

        if (chequeDate.isEqual(today)) {

            return "DUE_TODAY";
        }

        return "UPCOMING";
    }

    // ==========================================
    // CHEQUE REMINDER DISPLAY LABEL
    // ==========================================

    private static String getChequeReminderLabel(
            String reminderStatus
    ) {

        return switch (reminderStatus) {

            case "DUE_TODAY" -> "Due Today";

            case "OVERDUE" -> "Overdue";

            case "UPCOMING" -> "Upcoming";

            case "RESOLVED" -> "Resolved";

            default -> "Requires Review";
        };
    }

    // ==========================================
    // UPDATED CHEQUE REMINDER MESSAGE
    // ==========================================

    private static String getChequeReminderMessage(
            String reminderStatus,
            String paymentStatus,
            LocalDate chequeDate,
            LocalDate confirmationDate,
            boolean confirmationReviewRequired
    ) {

        // ======================================
        // CONFIRMED BEFORE ACTUAL CHEQUE DATE
        // ======================================

        if (confirmationReviewRequired) {

            if (
                    confirmationDate != null &&
                    chequeDate != null &&
                    confirmationDate.isBefore(chequeDate)
            ) {

                return "This cheque was recorded as confirmed on " +

                        confirmationDate +

                        ", before its actual cheque date of " +

                        chequeDate +

                        ". Administrator must verify the original " +

                        "bank clearance information. The existing " +

                        "payment status has not been changed.";
            }

            return "This cheque has already been marked as " +

                    "confirmed, but its recorded cheque date " +

                    "is in the future. Administrator review " +

                    "is required. The existing payment status " +

                    "has not been changed.";
        }

        // ======================================
        // NORMAL RESOLVED CHEQUE
        // ======================================

        if ("RESOLVED".equals(reminderStatus)) {

            return "This cheque has been resolved " +

                    "through the existing payment process.";
        }

        // ======================================
        // MISSING DATE OR UNKNOWN PAYMENT STATUS
        // ======================================

        if ("UNKNOWN".equals(reminderStatus)) {

            if (chequeDate == null) {

                return "The actual cheque date has not " +

                        "been recorded. Administrator " +

                        "review is required.";
            }

            return "The current cheque payment status " +

                    "requires administrator review.";
        }

        boolean awaitingApproval =
                "PENDING_REVIEW".equals(paymentStatus);

        return switch (reminderStatus) {

            case "DUE_TODAY" ->

                    awaitingApproval

                            ? "This cheque is dated today " +
                              "and is awaiting Admin approval."

                            : "This cheque is dated today. " +
                              "Check the actual bank clearance status.";

            case "OVERDUE" ->

                    awaitingApproval

                            ? "The cheque date has passed " +
                              "and Admin approval is still pending."

                            : "The cheque date has passed " +
                              "and bank clearance remains unresolved.";

            case "UPCOMING" ->

                    "This cheque is dated for " +

                    "a future calendar date.";

            default ->

                    "Review the existing cheque details.";
        };
    }

    // ==========================================
    // CALCULATE CHEQUE OVERDUE DAYS
    // ==========================================

    private static long calculateChequeOverdueDays(
            LocalDate chequeDate,
            LocalDate today,
            String reminderStatus
    ) {

        if (
                chequeDate == null ||
                !"OVERDUE".equals(reminderStatus)
        ) {

            return 0L;
        }

        return Math.max(
                0L,

                ChronoUnit.DAYS.between(
                        chequeDate,
                        today
                )
        );
    }

    // ==========================================
    // CALCULATE DAYS UNTIL CHEQUE DATE
    // ==========================================

    private static Long calculateChequeDaysUntilDue(
            LocalDate chequeDate,
            LocalDate today
    ) {

        if (chequeDate == null) {

            return null;
        }

        return ChronoUnit.DAYS.between(
                today,
                chequeDate
        );
    }

    // ==========================================
    // UPDATED ENRICH WHOLESALE CHEQUE RESPONSE
    //
    // Compatible with the unified Admin cheque
    // payments response.
    //
    // Unique identifiers:
    //
    // WHOLESALE:4
    // DIRECT_SALES:4
    //
    // Both receipt IDs can exist independently.
    //
    // Payment status and reminder status remain
    // completely separate.
    //
    // No records are updated by this method.
    // ==========================================

    private List<Map<String, Object>> enrichChequeReminders(
            List<Map<String, Object>> records
    ) {

        LocalDate today =
                LocalDate.now(FACTORY_ZONE);

        List<Map<String, Object>> results =
                new ArrayList<>();

        for (Map<String, Object> original : records) {

            Map<String, Object> record =
                    new LinkedHashMap<>(original);

            Object receiptId =
                    record.get("id");

            Object actualStatus =
                    record.get("status");

            String paymentStatus =
                    normalizeChequeStatus(actualStatus);

            // ======================================
            // ACTUAL CHEQUE DATE
            // ======================================

            LocalDate chequeDate =
                    readChequeDate(
                            record.get("chequeDate")
                    );

            // ======================================
            // ACTUAL CONFIRMATION DATE
            //
            // Use the database JSON timestamp for
            // date calculation, preserving timezone
            // information when available.
            //
            // Internal helper field is removed
            // from the public API response.
            // ======================================

            Object rawConfirmationTimestamp =
                    record.remove(
                            "confirmationTimestamp"
                    );

            LocalDate confirmationDate =
                    readConfirmationDate(
                            rawConfirmationTimestamp
                    );

            // ======================================
            // EARLY CONFIRMATION REVIEW
            // ======================================

            boolean confirmationReviewRequired =
                    requiresConfirmationReview(
                            chequeDate,
                            confirmationDate,
                            paymentStatus,
                            today
                    );

            // ======================================
            // CALCULATE REMINDER STATUS
            // ======================================

            String reminderStatus =
                    resolveChequeReminderStatus(
                            chequeDate,
                            paymentStatus,
                            today,
                            confirmationReviewRequired
                    );

            // Actual financial status is independent
            // of the reminder classification.

            boolean resolved =
                    isResolvedCheque(paymentStatus);

            boolean notificationRequired =
                    !resolved &&

                    (
                        "DUE_TODAY".equals(reminderStatus) ||

                        "OVERDUE".equals(reminderStatus)
                    );

            boolean requiresReview =
                    confirmationReviewRequired ||

                    "UNKNOWN".equals(reminderStatus);

            // ======================================
            // SOURCE AND RECEIPT IDENTIFICATION
            // ======================================

            record.put(
                    "receiptId",
                    receiptId
            );

            record.put(
                    "reminderId",

                    WHOLESALE_CHEQUE_SOURCE
                    + ":"
                    + receiptId
            );

            record.put(
                    "paymentSource",
                    WHOLESALE_CHEQUE_SOURCE
            );

            record.put(
                    "paymentMethod",
                    "CHEQUE"
            );

            record.put(
                    "currency",
                    "LKR"
            );

            // ======================================
            // ORIGINAL PAYMENT STATUS
            //
            // Preserve the existing status field.
            // ======================================

            record.put(
                    "paymentStatus",
                    actualStatus
            );

            // ======================================
            // VEHICLE INFORMATION
            //
            // Internal ID is retained.
            // Registration number is display only.
            // ======================================

            record.put(
                    "vehicleNumber",

                    optionalChequeText(
                            record.get("vehicleNumber")
                    )
            );

            // ======================================
            // ACTUAL CHEQUE INFORMATION
            // ======================================

            record.put(
                    "chequeNumber",

                    optionalChequeText(
                            record.get("chequeNumber")
                    )
            );

            record.put(
                    "issuingBank",

                    optionalChequeText(
                            record.get("issuingBank")
                    )
            );

            record.put(
                    "chequeDate",

                    chequeDate == null

                            ? null

                            : chequeDate.toString()
            );

            // ======================================
            // ACTUAL PAYMENT CONFIRMATION DATE
            // ======================================

            record.put(
                    "confirmationDate",

                    confirmationDate == null

                            ? null

                            : confirmationDate.toString()
            );

            // ======================================
            // CURRENT FACTORY DATE
            // ======================================

            record.put(
                    "currentDate",
                    today.toString()
            );

            record.put(
                    "timezone",
                    FACTORY_ZONE.getId()
            );

            // ======================================
            // CALCULATED REMINDER INFORMATION
            // ======================================

            record.put(
                    "reminderStatus",
                    reminderStatus
            );

            record.put(
                    "reminderLabel",

                    getChequeReminderLabel(
                            reminderStatus
                    )
            );

            record.put(
                    "reminderMessage",

                    getChequeReminderMessage(
                            reminderStatus,
                            paymentStatus,
                            chequeDate,
                            confirmationDate,
                            confirmationReviewRequired
                    )
            );

            record.put(
                    "daysOverdue",

                    calculateChequeOverdueDays(
                            chequeDate,
                            today,
                            reminderStatus
                    )
            );

            record.put(
                    "daysUntilDue",

                    resolved

                            ? null

                            : calculateChequeDaysUntilDue(
                                    chequeDate,
                                    today
                            )
            );

            record.put(
                    "notificationRequired",
                    notificationRequired
            );

            record.put(
                    "resolved",
                    resolved
            );

            record.put(
                    "requiresReview",
                    requiresReview
            );

            // ======================================
            // NEW: EARLY CONFIRMATION ALERT FLAG
            //
            // Used by AdminChequeController and
            // ChequePayments.jsx.
            // ======================================

            record.put(
                    "confirmationReviewRequired",
                    confirmationReviewRequired
            );

            // ======================================
            // CHEQUE DATE AVAILABILITY
            // ======================================

            record.put(
                    "chequeDateAvailable",
                    chequeDate != null
            );

            // ======================================
            // EXISTING PROCESS STATE
            // ======================================

            record.put(
                    "awaitingApproval",

                    "PENDING_REVIEW".equals(
                            paymentStatus
                    )
            );

            record.put(
                    "awaitingClearance",

                    "APPROVED".equals(
                            paymentStatus
                    )
            );

            results.add(record);
        }

        return results;
    }

    // ==========================================
    // 21. UPDATED ADMIN LISTS PENDING CHEQUES
    //
    // Existing pending endpoint remains
    // wholesale-only.
    //
    // Only PENDING_REVIEW and APPROVED are returned.
    //
    // Actual vehicle registration is retrieved.
    //
    // Optional cheque metadata is safe for
    // historical records without those columns.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> pendingCheques(
            String adminEmail
    ) {

        userId(
                adminEmail,
                "ADMIN"
        );

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        """
                        SELECT
                            p.id,

                            p.order_id AS "orderId",

                            p.vehicle_id AS "vehicleId",

                            NULLIF(
                                BTRIM(v.vehicle_number),
                                ''
                            ) AS "vehicleNumber",

                            p.amount,

                            p.status,

                            p.created_at AS "createdAt",

                            p.confirmed_at AS "confirmedAt",

                            p.reviewed_by AS "reviewedBy",

                            p.proof_original_name
                                AS "proofOriginalName",

                            (
                                p.proof_path IS NOT NULL
                            ) AS "hasProof",

                            to_jsonb(p)
                                ->>'rejection_reason'
                                AS "rejectionReason",

                            to_jsonb(p)
                                ->>'cheque_number'
                                AS "chequeNumber",

                            to_jsonb(p)
                                ->>'issuing_bank'
                                AS "issuingBank",

                            to_jsonb(p)
                                ->>'cheque_date'
                                AS "chequeDate",

                            to_jsonb(p)
                                ->>'confirmed_at'
                                AS "confirmationTimestamp"

                        FROM public.wholesale_payment_records p

                        LEFT JOIN public.delivery_vehicles v
                            ON v.id = p.vehicle_id

                        WHERE p.method = 'CHEQUE'

                          AND p.status IN (
                              'PENDING_REVIEW',
                              'APPROVED'
                          )

                        ORDER BY p.created_at DESC
                        """
                );

        return enrichChequeReminders(records);
    }

    // ==========================================
    // 22. EXISTING ADMIN APPROVES CHEQUE
    //
    // Approval is not bank clearance.
    //
    // Original workflow unchanged.
    // ==========================================

    @Transactional
    public void approveCheque(
            String adminEmail,
            long receiptId
    ) {

        long adminId =
                userId(adminEmail, "ADMIN");

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid cheque receipt ID"
            );
        }

        int changed =
                jdbc.update(
                        """
                        UPDATE public.wholesale_payment_records

                        SET status = 'APPROVED',
                            reviewed_by = ?

                        WHERE id = ?
                          AND method = 'CHEQUE'
                          AND status = 'PENDING_REVIEW'
                          AND proof_path IS NOT NULL
                        """,

                        adminId,
                        receiptId
                );

        if (changed != 1) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Cheque cannot be approved " +
                    "from its current status"
            );
        }
    }

    // ==========================================
    // 23. EXISTING ADMIN CONFIRMS CHEQUE CLEARED
    //
    // Clearance remains a manual Admin action.
    //
    // Reminder calculation never changes
    // the database payment status.
    //
    // Existing payment workflow is unchanged.
    // ==========================================

    @Transactional
    public void confirmChequeCleared(
            String adminEmail,
            long receiptId
    ) {

        long adminId =
                userId(adminEmail, "ADMIN");

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid cheque receipt ID"
            );
        }

        List<Long> orderIds =
                jdbc.query(
                        """
                        SELECT order_id

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                        """,

                        (rs, rowNum) ->
                                rs.getLong("order_id"),

                        receiptId
                );

        if (orderIds.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Cheque receipt not found"
            );
        }

        long orderId = orderIds.get(0);

        lockOrder(orderId);

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        """
                        SELECT
                            method,
                            status,
                            amount

                        FROM public.wholesale_payment_records

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        receiptId
                );

        if (records.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Cheque receipt not found"
            );
        }

        Map<String, Object> cheque =
                records.get(0);

        if (
                !"CHEQUE".equals(
                        cheque.get("method")
                )
        ) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Receipt is not a cheque"
            );
        }

        String status =
                String.valueOf(cheque.get("status"));

        if ("CONFIRMED".equals(status)) {

            // Preserve existing idempotency.

            return;
        }

        if (!"APPROVED".equals(status)) {

            throw error(
                    HttpStatus.CONFLICT,

                    "Admin must approve the cheque " +
                    "before clearance"
            );
        }

        BigDecimal amount =
                (BigDecimal) cheque.get("amount");

        validatePaymentMethodAmount(
                orderId,
                "CHEQUE",
                amount
        );

        int changed =
                jdbc.update(
                        """
                        UPDATE public.wholesale_payment_records

                        SET status = 'CONFIRMED',

                            confirmed_at = NOW(),

                            reviewed_by = ?

                        WHERE id = ?
                          AND method = 'CHEQUE'
                          AND status = 'APPROVED'
                        """,

                        adminId,
                        receiptId
                );

        if (changed != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Cheque clearance could not be saved"
            );
        }

        // Confirmed cheques are non-cash payments.
        //
        // No sales_cash_collections record.
        //
        // Invoice provider receives the confirmed
        // payment amount.
    }

    // ==========================================
    // 24. EXISTING PAYMENT SUMMARY FOR SALES
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object> summaryForSales(
            String salesEmail,
            long orderId
    ) {

        validateOrderId(orderId);

        Map<String, Object> assignment =
                latestAssignment(orderId);

        long vehicleId =
                ((Number) assignment.get("vehicle_id"))
                        .longValue();

        representativeId(
                salesEmail,
                vehicleId
        );

        Map<String, Object> summary =
                paymentSummary(orderId);

        Object records =
                summary.get("receipts");

        if (records instanceof List<?> list) {

            List<Map<String, Object>> safeReceipts =
                    new ArrayList<>();

            for (Object item : list) {

                if (item instanceof Map<?, ?> row) {

                    Map<String, Object> copy =
                            new LinkedHashMap<>();

                    row.forEach(
                            (key, value) ->
                                    copy.put(
                                            String.valueOf(key),
                                            value
                                    )
                    );

                    if (
                            "BANK_TRANSFER".equals(
                                    copy.get("method")
                            )
                    ) {

                        copy.put(
                                "hasProof",
                                false
                        );
                    }

                    safeReceipts.add(copy);
                }
            }

            summary.put(
                    "receipts",
                    safeReceipts
            );
        }

        return summary;
    }

    // ==========================================
    // 25. EXISTING PAYMENT SUMMARY FOR CUSTOMER
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object> summaryForCustomer(
            String customerEmail,
            long orderId
    ) {

        requireCustomerOrder(
                customerEmail,
                orderId
        );

        return paymentSummary(orderId);
    }

    // ==========================================
    // 26. PRIVATE PROOF DOWNLOAD FOR SALES
    // ==========================================

    @Transactional(readOnly = true)
    public Path proofForSales(
            String salesEmail,
            long receiptId
    ) {

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid receipt ID"
            );
        }

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        """
                        SELECT
                            order_id,
                            vehicle_id,
                            method,
                            proof_path

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                          AND proof_path IS NOT NULL
                        """,

                        receiptId
                );

        if (records.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Payment proof not found"
            );
        }

        Map<String, Object> record =
                records.get(0);

        long vehicleId =
                ((Number) record.get("vehicle_id"))
                        .longValue();

        long orderId =
                ((Number) record.get("order_id"))
                        .longValue();

        Map<String, Object> assignment =
                latestAssignment(orderId);

        long currentVehicleId =
                ((Number) assignment.get("vehicle_id"))
                        .longValue();

        if (vehicleId != currentVehicleId) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Receipt is not assigned to this vehicle"
            );
        }

        representativeId(
                salesEmail,
                vehicleId
        );

        if (
                "BANK_TRANSFER".equals(
                        record.get("method")
                )
        ) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Only Admin can review bank transfer slips"
            );
        }

        return checkedProofPath(
                (String) record.get("proof_path")
        );
    }

    // ==========================================
    // 27. PRIVATE PROOF DOWNLOAD FOR ADMIN
    // ==========================================

    @Transactional(readOnly = true)
    public Path proofForAdmin(
            String adminEmail,
            long receiptId
    ) {

        userId(adminEmail, "ADMIN");

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid receipt ID"
            );
        }

        List<String> paths =
                jdbc.query(
                        """
                        SELECT proof_path

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                          AND proof_path IS NOT NULL
                        """,

                        (rs, rowNum) ->
                                rs.getString("proof_path"),

                        receiptId
                );

        if (paths.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Payment proof not found"
            );
        }

        return checkedProofPath(paths.get(0));
    }

    // ==========================================
    // EXISTING ADMIN BANK TRANSFER REVIEW
    //
    // Existing response remains unchanged.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getBankTransfers(
            String adminEmail
    ) {

        userId(adminEmail, "ADMIN");

        return jdbc.queryForList(
                """
                SELECT
                    id,

                    order_id AS "orderId",

                    vehicle_id AS "vehicleId",

                    amount,

                    declared_amount AS "declaredAmount",

                    status,

                    created_at AS "createdAt",

                    confirmed_at AS "confirmedAt",

                    reviewed_by AS "reviewedBy",

                    proof_original_name AS "proofOriginalName",

                    (
                        proof_path IS NOT NULL
                    ) AS "hasProof",

                    CASE
                        WHEN status = 'CONFIRMED'
                        THEN amount
                    END AS "verifiedAmount",

                    to_jsonb(wholesale_payment_records)
                        ->>'rejection_reason'
                        AS "rejectionReason"

                FROM public.wholesale_payment_records

                WHERE method = 'BANK_TRANSFER'

                ORDER BY
                    CASE
                        WHEN status = 'PENDING_REVIEW'
                        THEN 0
                        ELSE 1
                    END,

                    created_at DESC,

                    id DESC
                """
        );
    }

    // ==========================================
    // ADMIN DOWNLOADS BANK TRANSFER PROOF
    // ==========================================

    @Transactional(readOnly = true)
    public Path proofForAdminBankTransfer(
            String adminEmail,
            long receiptId
    ) {

        userId(adminEmail, "ADMIN");

        if (receiptId <= 0) {

            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid receipt ID"
            );
        }

        List<String> paths =
                jdbc.query(
                        """
                        SELECT proof_path

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                          AND method = 'BANK_TRANSFER'
                          AND proof_path IS NOT NULL
                        """,

                        (rs, rowNum) ->
                                rs.getString("proof_path"),

                        receiptId
                );

        if (paths.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Bank transfer proof not found"
            );
        }

        return checkedProofPath(paths.get(0));
    }

    // ==========================================
    // EXISTING ADMIN APPROVES BANK TRANSFER
    // ==========================================

    @Transactional
    public void approveBankTransfer(
            String adminEmail,
            long receiptId,
            BigDecimal verifiedAmount
    ) {

        verifyBankTransfer(
                adminEmail,
                receiptId,
                verifiedAmount
        );
    }

    // ==========================================
    // EXISTING ADMIN REJECTS BANK TRANSFER
    // ==========================================

    @Transactional
    public void rejectBankTransfer(
            String adminEmail,
            long receiptId,
            String reason
    ) {

        long adminId =
                userId(adminEmail, "ADMIN");

        if (
                receiptId <= 0 ||
                reason == null ||
                reason.isBlank() ||
                reason.trim().length() > 500
        ) {

            throw error(
                    HttpStatus.BAD_REQUEST,

                    "Provide a valid receipt ID and " +
                    "rejection reason (1-500 characters)"
            );
        }

        List<Long> orders =
                jdbc.query(
                        """
                        SELECT order_id

                        FROM public.wholesale_payment_records

                        WHERE id = ?
                          AND method = 'BANK_TRANSFER'
                        """,

                        (rs, rowNum) ->
                                rs.getLong("order_id"),

                        receiptId
                );

        if (orders.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Bank transfer receipt not found"
            );
        }

        lockOrder(orders.get(0));

        int changed =
                jdbc.update(
                        """
                        UPDATE public.wholesale_payment_records

                        SET status = 'REJECTED',

                            reviewed_by = ?,

                            rejection_reason = ?

                        WHERE id = ?
                          AND method = 'BANK_TRANSFER'
                          AND status = 'PENDING_REVIEW'
                        """,

                        adminId,
                        reason.trim(),
                        receiptId
                );

        if (changed != 1) {

            throw error(
                    HttpStatus.CONFLICT,
                    "Bank receipt is not awaiting review"
            );
        }
    }

    // ==========================================
    // 28. VALIDATE PRIVATE FILE PATH
    // ==========================================

    private Path checkedProofPath(
            String storedName
    ) {

        if (
                storedName == null ||

                !storedName.matches(
                        "[0-9a-fA-F-]{36}\\.(jpg|png|pdf)"
                )
        ) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Invalid payment proof filename"
            );
        }

        Path file =
                proofDirectory.resolve(storedName)
                        .normalize();

        if (
                !file.startsWith(proofDirectory) ||

                !Files.isRegularFile(
                        file,
                        LinkOption.NOFOLLOW_LINKS
                )
        ) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Payment proof file unavailable"
            );
        }

        return file;
    }

    // ==========================================
    // 29. UPDATED GET ALL WHOLESALE CHEQUE PAYMENTS
    //
    // Used by the updated AdminChequeController:
    //
    // GET /api/admin/payment-proofs/all-cheques
    //
    // Returns ALL wholesale cheque payments.
    //
    // This includes:
    //
    // - PENDING_REVIEW
    // - APPROVED
    // - CONFIRMED
    // - REJECTED
    // - Other existing cheque statuses
    //
    // No active-status filter is applied here.
    //
    // Actual vehicle registration numbers retrieved
    // from public.delivery_vehicles.
    //
    // Direct sales cheques are retrieved separately
    // by AdminChequeController.java.
    //
    // The controller combines both sources for
    // display without duplicating payment records.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getChequePayments(
            String adminEmail
    ) {

        userId(
                adminEmail,
                "ADMIN"
        );

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        """
                        SELECT
                            p.id,

                            p.order_id AS "orderId",

                            p.vehicle_id AS "vehicleId",

                            NULLIF(
                                BTRIM(v.vehicle_number),
                                ''
                            ) AS "vehicleNumber",

                            p.amount,

                            p.status,

                            p.created_at AS "createdAt",

                            p.confirmed_at AS "confirmedAt",

                            p.reviewed_by AS "reviewedBy",

                            p.proof_original_name
                                AS "proofOriginalName",

                            (
                                p.proof_path IS NOT NULL
                            ) AS "hasProof",

                            to_jsonb(p)
                                ->>'rejection_reason'
                                AS "rejectionReason",

                            to_jsonb(p)
                                ->>'cheque_number'
                                AS "chequeNumber",

                            to_jsonb(p)
                                ->>'issuing_bank'
                                AS "issuingBank",

                            to_jsonb(p)
                                ->>'cheque_date'
                                AS "chequeDate",

                            to_jsonb(p)
                                ->>'confirmed_at'
                                AS "confirmationTimestamp"

                        FROM public.wholesale_payment_records p

                        LEFT JOIN public.delivery_vehicles v
                            ON v.id = p.vehicle_id

                        WHERE p.method = 'CHEQUE'

                        ORDER BY

                            CASE

                                WHEN p.status = 'PENDING_REVIEW'
                                    THEN 0

                                WHEN p.status = 'APPROVED'
                                    THEN 1

                                ELSE 2

                            END,

                            p.created_at DESC,

                            p.id DESC
                        """
                );

        return enrichChequeReminders(records);
    }

    // ==========================================
    // 30. UPDATED GET WHOLESALE CHEQUE REMINDERS
    //
    // Includes:
    //
    // - Due today
    // - Overdue
    // - Upcoming
    // - Missing cheque date
    // - Unclassified payment status
    // - Early confirmation review alerts
    //
    // Normally resolved cheques are excluded.
    //
    // Confirmed cheques with confirmation anomalies
    // remain visible as Requires Review.
    //
    // They are NOT counted as outstanding debt.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getWholesaleChequeReminders(
            String adminEmail
    ) {

        List<Map<String, Object>> cheques =
                getChequePayments(adminEmail);

        List<Map<String, Object>> reminders =
                new ArrayList<>();

        for (Map<String, Object> cheque : cheques) {

            String reminderStatus =
                    String.valueOf(
                            cheque.get("reminderStatus")
                    );

            // Do not exclude a confirmed cheque
            // solely because its payment is resolved.
            //
            // Confirmation review alerts must remain
            // available to the Administrator.

            if (!"RESOLVED".equals(reminderStatus)) {

                reminders.add(cheque);
            }
        }

        return reminders;
    }
}