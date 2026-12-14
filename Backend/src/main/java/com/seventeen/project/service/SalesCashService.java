package com.seventeen.project.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class SalesCashService {

    // ==========================================
    // BUSINESS TIMEZONE
    //
    // All daily cash calculations use
    // Sri Lanka business dates.
    // ==========================================

    private static final ZoneId BUSINESS_ZONE =
            ZoneId.of("Asia/Colombo");

    // ==========================================
    // VALID CASH COLLECTION SOURCES
    //
    // Matches existing PostgreSQL constraint:
    //
    // sales_cash_collections_source_type_check
    //
    // No database constraint change required.
    // ==========================================

    private static final Set<String> SOURCE_TYPES =
            Set.of(
                    "WHOLESALE_ORDER",
                    "DIRECT_BILL"
            );

    private static final String WHOLESALE_ORDER =
            "WHOLESALE_ORDER";

    private static final String DIRECT_BILL =
            "DIRECT_BILL";

    private static final String CONFIRMED =
            "CONFIRMED";

    private final JdbcTemplate jdbc;

    // ==========================================
    // EXISTING CONSTRUCTOR
    //
    // Constructor compatibility preserved.
    // No additional service dependency required.
    // ==========================================

    public SalesCashService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ==========================================
    // COMMON ERROR HANDLING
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

    private ResponseStatusException bad(
            String message
    ) {
        return error(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {
        return error(
                HttpStatus.CONFLICT,
                message
        );
    }

    // ==========================================
    // 1. FIND LOGGED-IN SALES REPRESENTATIVE
    //
    // Existing account validation preserved.
    //
    // Only enabled SALES_MANAGER accounts
    // may access this functionality.
    // ==========================================

    private long salesUserId(String email) {

        if (email == null || email.isBlank()) {

            throw error(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in as a Sales Representative"
            );
        }

        List<Long> ids = jdbc.query(
                """
                SELECT id

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)
                  AND role = 'SALES_MANAGER'
                  AND enabled = TRUE

                LIMIT 1
                """,
                (rs, rowNum) ->
                        rs.getLong("id"),

                email.trim()
        );

        if (ids.isEmpty()) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Sales Representative account not found"
            );
        }

        return ids.get(0);
    }

    // ==========================================
    // 2. FIND CURRENTLY SELECTED VEHICLE
    //
    // Existing active vehicle validation
    // remains unchanged.
    //
    // Reject conflicting active sessions.
    // ==========================================

    private long selectedVehicleId(
            long salesUserId
    ) {

        List<Long> vehicleIds = jdbc.query(
                """
                SELECT vehicle_id

                FROM public.vehicle_sales_sessions

                WHERE sales_representative_id = ?
                  AND ended_at IS NULL

                ORDER BY
                    started_at DESC,
                    id DESC

                LIMIT 2
                """,
                (rs, rowNum) ->
                        rs.getLong("vehicle_id"),

                salesUserId
        );

        if (vehicleIds.isEmpty()) {

            throw conflict(
                    "Please select a delivery vehicle first"
            );
        }

        if (vehicleIds.size() > 1) {

            throw conflict(
                    "Multiple active sales sessions found. " +
                    "Please resolve the duplicate sessions."
            );
        }

        return vehicleIds.get(0);
    }

    // ==========================================
    // 3. GET TODAY'S CASH
    //
    // EXISTING CALCULATION PRESERVED.
    //
    // AUTHORITATIVE CASH SOURCES:
    //
    // 1. WHOLESALE CASH:
    //
    // public.wholesale_payment_records
    //
    // method = CASH
    // status = CONFIRMED
    //
    // Date column:
    // confirmed_at
    //
    // 2. DIRECT VEHICLE CASH:
    //
    // public.sales_cash_collections
    //
    // source_type = DIRECT_BILL
    // status = CONFIRMED
    //
    // Date column:
    // collected_at
    //
    // IMPORTANT:
    //
    // WHOLESALE_ORDER records in
    // sales_cash_collections are reporting
    // copies of wholesale cash receipts.
    //
    // They must NOT be added again.
    //
    // This prevents double counting after
    // updating WholesalePaymentService.java.
    //
    // Bank transfers and cheques are excluded.
    // Pending payments are excluded.
    // Voided collections are excluded.
    //
    // Historical wholesale payments are
    // included on their original business date.
    // ==========================================

    @Transactional(readOnly = true)
    public BigDecimal getTodaysCash(
            String email
    ) {

        // ======================================
        // IDENTIFY AUTHENTICATED REPRESENTATIVE
        // ======================================

        long salesId =
                salesUserId(email);

        // ======================================
        // IDENTIFY SELECTED VEHICLE
        // ======================================

        long vehicleId =
                selectedVehicleId(salesId);

        // ======================================
        // DETERMINE SRI LANKA BUSINESS DATE
        // ======================================

        LocalDate today =
                LocalDate.now(BUSINESS_ZONE);

        OffsetDateTime start =
                today
                        .atStartOfDay(BUSINESS_ZONE)
                        .toOffsetDateTime();

        OffsetDateTime end =
                today
                        .plusDays(1)
                        .atStartOfDay(BUSINESS_ZONE)
                        .toOffsetDateTime();

        // ======================================
        // CALCULATE TOTAL CONFIRMED CASH
        //
        // The two sums are calculated using
        // one SQL statement.
        //
        // Existing vehicle-wide Today's Cash
        // functionality is preserved.
        //
        // This includes collections from all
        // authorized representatives associated
        // with this vehicle during the day.
        // ======================================

        BigDecimal total =
                jdbc.queryForObject(
                        """
                        SELECT

                            COALESCE(
                                (
                                    SELECT SUM(p.amount)

                                    FROM public.wholesale_payment_records p

                                    WHERE p.vehicle_id = ?

                                      AND p.method = 'CASH'

                                      AND p.status = 'CONFIRMED'

                                      AND p.confirmed_at >= ?

                                      AND p.confirmed_at < ?
                                ),

                                0
                            )

                            +

                            COALESCE(
                                (
                                    SELECT SUM(c.amount)

                                    FROM public.sales_cash_collections c

                                    WHERE c.vehicle_id = ?

                                      AND c.source_type = 'DIRECT_BILL'

                                      AND c.status = 'CONFIRMED'

                                      AND c.collected_at >= ?

                                      AND c.collected_at < ?
                                ),

                                0
                            )

                            AS todays_cash
                        """,

                        BigDecimal.class,

                        // Wholesale cash parameters

                        vehicleId,
                        start,
                        end,

                        // Direct-bill cash parameters

                        vehicleId,
                        start,
                        end
                );

        return total == null
                ? BigDecimal.ZERO
                : total;
    }

    // ==========================================
    // 4. GET BUSINESS DATE
    //
    // Existing method signature preserved.
    // ==========================================

    public LocalDate getBusinessDate() {

        return LocalDate.now(
                BUSINESS_ZONE
        );
    }

    // ==========================================
    // 5. VALIDATE CASH COLLECTION REQUEST
    //
    // Existing receipt key, source ID,
    // source type and money validation.
    // ==========================================

    private void validateCollectionRequest(
            UUID receiptKey,
            String sourceType,
            long sourceId,
            BigDecimal amount
    ) {

        if (receiptKey == null) {

            throw bad(
                    "Receipt key is required"
            );
        }

        if (
                sourceType == null ||
                !SOURCE_TYPES.contains(sourceType)
        ) {

            throw bad(
                    "Invalid cash collection source"
            );
        }

        if (sourceId <= 0) {

            throw bad(
                    "Invalid order or bill ID"
            );
        }

        if (
                amount == null ||
                amount.signum() <= 0 ||
                amount.scale() > 2 ||
                amount.precision() - amount.scale() > 10
        ) {

            throw bad(
                    "Cash amount must be positive and " +
                    "have at most two decimal places"
            );
        }
    }

    // ==========================================
    // 6. FIND EXISTING CASH COLLECTION
    //
    // Existing database constraint:
    //
    // sales_cash_collections_receipt_key_key
    //
    // guarantees unique receipt keys.
    //
    // FOR UPDATE prevents concurrent changes
    // while verifying the existing record.
    // ==========================================

    private Map<String, Object> findCashCollection(
            UUID receiptKey
    ) {

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        """
                        SELECT
                            id,

                            receipt_key,

                            vehicle_id,

                            collected_by,

                            source_type,

                            source_id,

                            amount,

                            status,

                            collected_at

                        FROM public.sales_cash_collections

                        WHERE receipt_key = ?

                        FOR UPDATE
                        """,

                        receiptKey
                );

        if (records.isEmpty()) {

            return null;
        }

        if (records.size() != 1) {

            throw conflict(
                    "Duplicate cash collection records found"
            );
        }

        return records.get(0);
    }

    // ==========================================
    // 7. VALIDATE NUMERIC IDENTIFIER
    //
    // Used for safe comparisons of existing
    // database identifiers.
    // ==========================================

    private boolean matchesId(
            Object databaseValue,
            long expectedValue
    ) {

        return databaseValue instanceof Number

                && ((Number) databaseValue)
                        .longValue() == expectedValue;
    }

    // ==========================================
    // 8. VALIDATE EXISTING CASH COLLECTION
    //
    // A repeated receipt key is accepted
    // only when all financial details match.
    //
    // A VOIDED collection is never converted
    // back into a confirmed payment.
    // ==========================================

    private void verifyExistingCashCollection(
            Map<String, Object> existing,
            long vehicleId,
            long salesId,
            String sourceType,
            long sourceId,
            BigDecimal amount
    ) {

        Object savedAmount =
                existing.get("amount");

        boolean matches =

                matchesId(
                        existing.get("vehicle_id"),
                        vehicleId
                )

                && matchesId(
                        existing.get("collected_by"),
                        salesId
                )

                && sourceType.equals(
                        existing.get("source_type")
                )

                && matchesId(
                        existing.get("source_id"),
                        sourceId
                )

                && savedAmount instanceof BigDecimal

                && ((BigDecimal) savedAmount)
                        .compareTo(amount) == 0;

        if (!matches) {

            throw conflict(
                    "Receipt key already belongs to " +
                    "a different cash collection"
            );
        }

        if (
                !CONFIRMED.equals(
                        existing.get("status")
                )
        ) {

            throw conflict(
                    "The existing cash collection is not confirmed"
            );
        }

        if (
                existing.get("collected_at") == null
        ) {

            throw conflict(
                    "Existing cash collection timestamp is missing"
            );
        }
    }

    // ==========================================
    // 9. LOCK ORIGINAL WHOLESALE ORDER
    //
    // Same order-locking approach used by
    // WholesalePaymentService.java.
    //
    // Prevents concurrent modifications
    // of the same wholesale payment records.
    // ==========================================

    private void lockWholesaleOrder(
            long orderId
    ) {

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

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Wholesale order not found"
            );
        }
    }

    // ==========================================
    // 10. VALIDATE WHOLESALE VEHICLE ASSIGNMENT
    //
    // The latest assignment must belong to
    // the representative's selected vehicle.
    //
    // Cash collection is available only
    // after delivery.
    // ==========================================

    private void validateWholesaleAssignment(
            long orderId,
            long vehicleId
    ) {

        List<Map<String, Object>> assignments =
                jdbc.queryForList(
                        """
                        SELECT
                            vehicle_id,

                            status

                        FROM public.vehicle_delivery_assignments

                        WHERE wholesale_order_id = ?

                        ORDER BY id DESC

                        LIMIT 1
                        """,

                        orderId
                );

        if (assignments.isEmpty()) {

            throw conflict(
                    "Wholesale order is not assigned " +
                    "to a delivery vehicle"
            );
        }

        Map<String, Object> assignment =
                assignments.get(0);

        if (
                !matchesId(
                        assignment.get("vehicle_id"),
                        vehicleId
                )
        ) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Wholesale order does not belong " +
                    "to the selected vehicle"
            );
        }

        String assignmentStatus =
                String.valueOf(
                        assignment.get("status")
                );

        if (
                !"DELIVERED".equalsIgnoreCase(
                        assignmentStatus
                )
        ) {

            throw conflict(
                    "Wholesale order must be delivered " +
                    "before recording cash"
            );
        }
    }

    // ==========================================
    // 11. FIND CONFIRMED WHOLESALE CASH PAYMENT
    //
    // IMPORTANT:
    //
    // A WHOLESALE_ORDER reporting collection
    // must correspond to a genuine payment
    // in wholesale_payment_records.
    //
    // This prevents:
    //
    // - Recording unpaid wholesale orders.
    // - Recording bank transfers as cash.
    // - Recording cheque payments as cash.
    // - Recording unrelated receipt keys.
    // - Recording pending payments.
    //
    // The original confirmed_at timestamp
    // remains authoritative.
    // ==========================================

    private Map<String, Object>
            findConfirmedWholesalePayment(
                    UUID receiptKey,
                    long orderId,
                    long vehicleId,
                    long salesId,
                    BigDecimal amount
            ) {

        List<Map<String, Object>> payments =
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

        if (payments.isEmpty()) {

            throw conflict(
                    "No confirmed wholesale cash payment " +
                    "exists for this receipt key. " +
                    "Record the payment through the existing " +
                    "wholesale payment functionality first."
            );
        }

        if (payments.size() != 1) {

            throw conflict(
                    "Duplicate wholesale payment receipts found"
            );
        }

        Map<String, Object> payment =
                payments.get(0);

        Object savedAmount =
                payment.get("amount");

        boolean matches =

                matchesId(
                        payment.get("order_id"),
                        orderId
                )

                && matchesId(
                        payment.get("vehicle_id"),
                        vehicleId
                )

                && matchesId(
                        payment.get("created_by"),
                        salesId
                )

                && savedAmount instanceof BigDecimal

                && ((BigDecimal) savedAmount)
                        .compareTo(amount) == 0;

        if (!matches) {

            throw conflict(
                    "Wholesale receipt details do not " +
                    "match the requested cash collection"
            );
        }

        if (
                !"CASH".equals(
                        payment.get("method")
                )
        ) {

            throw conflict(
                    "Only physical CASH payments can " +
                    "be recorded as wholesale cash collections"
            );
        }

        if (
                !CONFIRMED.equals(
                        payment.get("status")
                )
        ) {

            throw conflict(
                    "Wholesale cash payment is not confirmed"
            );
        }

        if (
                payment.get("confirmed_at") == null
        ) {

            throw conflict(
                    "Wholesale payment confirmation time is missing"
            );
        }

        return payment;
    }

    // ==========================================
    // 12. VERIFY WHOLESALE COLLECTION TIMESTAMP
    //
    // Verify timestamp equality directly
    // inside PostgreSQL.
    //
    // Avoid timezone conversion differences
    // between Java JDBC timestamp objects.
    // ==========================================

    private void verifyWholesaleCollectionTimestamp(
            UUID receiptKey
    ) {

        Boolean matches =
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.wholesale_payment_records p

                            JOIN public.sales_cash_collections c

                              ON c.receipt_key = p.receipt_key

                            WHERE p.receipt_key = ?

                              AND p.method = 'CASH'

                              AND p.status = 'CONFIRMED'

                              AND c.source_type = 'WHOLESALE_ORDER'

                              AND c.status = 'CONFIRMED'

                              AND p.confirmed_at IS NOT NULL

                              AND c.collected_at = p.confirmed_at
                        )
                        """,

                        Boolean.class,

                        receiptKey
                );

        if (!Boolean.TRUE.equals(matches)) {

            throw conflict(
                    "Wholesale cash collection timestamp " +
                    "does not match the original payment. " +
                    "Administrative reconciliation is required."
            );
        }
    }

    // ==========================================
    // 13. SAVE WHOLESALE CASH REPORTING RECORD
    //
    // Does not create a new wholesale payment.
    //
    // Does not change customer credit balances.
    //
    // Does not deduct stock.
    //
    // Copies the original confirmed payment
    // into sales_cash_collections only.
    //
    // All original financial details are
    // copied directly from PostgreSQL.
    //
    // This also preserves compatibility
    // with existing callers of
    // saveConfirmedCashCollection().
    // ==========================================

    private void saveWholesaleCashCollection(
            UUID receiptKey,
            long orderId,
            long vehicleId,
            long salesId,
            BigDecimal amount
    ) {

        // ======================================
        // LOCK ORIGINAL WHOLESALE ORDER
        // ======================================

        lockWholesaleOrder(orderId);

        // ======================================
        // VALIDATE VEHICLE AND DELIVERY
        // ======================================

        validateWholesaleAssignment(
                orderId,
                vehicleId
        );

        // ======================================
        // REQUIRE ORIGINAL CONFIRMED PAYMENT
        // ======================================

        findConfirmedWholesalePayment(
                receiptKey,
                orderId,
                vehicleId,
                salesId,
                amount
        );

        // ======================================
        // CHECK EXISTING CASH REPORTING RECORD
        //
        // WholesalePaymentService.java may
        // already have created this record.
        //
        // If it exists and matches, no additional
        // payment record is inserted.
        // ======================================

        Map<String, Object> existing =
                findCashCollection(
                        receiptKey
                );

        if (existing != null) {

            verifyExistingCashCollection(
                    existing,

                    vehicleId,

                    salesId,

                    WHOLESALE_ORDER,

                    orderId,

                    amount
            );

            verifyWholesaleCollectionTimestamp(
                    receiptKey
            );

            return;
        }

        // ======================================
        // INSERT ORIGINAL CASH PAYMENT DETAILS
        //
        // IMPORTANT:
        //
        // collected_at = p.confirmed_at
        //
        // Do not use NOW() as collected_at
        // for a previously confirmed payment.
        //
        // Otherwise historical collections
        // would incorrectly appear as today's
        // cash collections.
        //
        // created_at records when the reporting
        // record was actually inserted.
        // ======================================

        int inserted =
                jdbc.update(
                        """
                        INSERT INTO public.sales_cash_collections
                        (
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

                          AND p.amount = ?

                          AND p.method = 'CASH'

                          AND p.status = 'CONFIRMED'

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

        // ======================================
        // HANDLE CONCURRENT RECEIPT INSERTION
        //
        // Same receipt and same details:
        // successful idempotent operation.
        //
        // Different transaction:
        // HTTP 409 Conflict.
        // ======================================

        if (inserted == 0) {

            Map<String, Object> concurrent =
                    findCashCollection(
                            receiptKey
                    );

            if (concurrent == null) {

                throw conflict(
                        "Unable to save wholesale cash collection"
                );
            }

            verifyExistingCashCollection(
                    concurrent,

                    vehicleId,

                    salesId,

                    WHOLESALE_ORDER,

                    orderId,

                    amount
            );

            verifyWholesaleCollectionTimestamp(
                    receiptKey
            );

            return;
        }

        if (inserted != 1) {

            throw conflict(
                    "Unable to record wholesale cash collection"
            );
        }

        verifyWholesaleCollectionTimestamp(
                receiptKey
        );
    }

    // ==========================================
    // 14. LOCK AND VALIDATE DIRECT SALES BILL
    //
    // Your actual database structure is now
    // confirmed by the supplied SQL results.
    //
    // Authoritative invoice table:
    //
    // public.sales_bills
    //
    // Relevant columns:
    //
    // id
    // vehicle_id
    // sales_representative_id
    // payment_method
    // payment_status
    // total_amount
    // created_at
    //
    // This method prevents a cash receipt
    // being attached to an unrelated invoice.
    // ==========================================

    private Map<String, Object> lockDirectBill(
            long billId,
            long salesId,
            long vehicleId
    ) {

        List<Map<String, Object>> bills =
                jdbc.queryForList(
                        """
                        SELECT
                            id,

                            vehicle_id,

                            sales_representative_id,

                            payment_method,

                            payment_status,

                            total_amount

                        FROM public.sales_bills

                        WHERE id = ?

                          AND sales_representative_id = ?

                        FOR UPDATE
                        """,

                        billId,

                        salesId
                );

        if (bills.isEmpty()) {

            throw error(
                    HttpStatus.NOT_FOUND,
                    "Sales bill not found"
            );
        }

        Map<String, Object> bill =
                bills.get(0);

        // Existing selected vehicle restriction
        // of this compatibility method preserved.

        if (
                !matchesId(
                        bill.get("vehicle_id"),
                        vehicleId
                )
        ) {

            throw error(
                    HttpStatus.FORBIDDEN,
                    "Sales bill does not belong " +
                    "to the selected vehicle"
            );
        }

        String method =
                String.valueOf(
                        bill.get("payment_method")
                );

        // Only CASH and CREDIT invoices
        // accept physical cash collections.

        if (
                !"CASH".equals(method)

                && !"CREDIT".equals(method)
        ) {

            throw conflict(
                    "Cash collection is available only " +
                    "for CASH and CREDIT sales bills"
            );
        }

        Object rawTotal =
                bill.get("total_amount");

        if (
                !(rawTotal instanceof BigDecimal)

                || ((BigDecimal) rawTotal)
                        .signum() <= 0
        ) {

            throw conflict(
                    "Sales bill total is invalid"
            );
        }

        return bill;
    }

    // ==========================================
    // 15. GET CONFIRMED DIRECT-BILL CASH
    //
    // Only CONFIRMED DIRECT_BILL records
    // are included.
    //
    // WHOLESALE_ORDER receipts are excluded.
    //
    // VOIDED cash receipts are excluded.
    // ==========================================

    private BigDecimal confirmedDirectCash(
            long billId
    ) {

        BigDecimal result =
                jdbc.queryForObject(
                        """
                        SELECT

                            COALESCE(
                                SUM(amount),
                                0
                            )

                        FROM public.sales_cash_collections

                        WHERE source_type = 'DIRECT_BILL'

                          AND source_id = ?

                          AND status = 'CONFIRMED'
                        """,

                        BigDecimal.class,

                        billId
                );

        return result == null
                ? BigDecimal.ZERO
                : result;
    }

    // ==========================================
    // 16. GET CONFIRMED DIRECT-BILL NON-CASH
    //
    // These amounts reduce invoice balances.
    //
    // They must never increase Today's Cash
    // or Admin physical cash totals.
    //
    // Includes only confirmed bank transfers
    // and cleared cheques.
    // ==========================================

    private BigDecimal confirmedDirectNonCash(
            long billId
    ) {

        BigDecimal result =
                jdbc.queryForObject(
                        """
                        SELECT

                            COALESCE(
                                SUM(amount),
                                0
                            )

                        FROM public.sales_bill_payment_proofs

                        WHERE bill_id = ?

                          AND method IN (
                              'BANK_TRANSFER',
                              'CHEQUE'
                          )

                          AND status = 'CONFIRMED'
                        """,

                        BigDecimal.class,

                        billId
                );

        return result == null
                ? BigDecimal.ZERO
                : result;
    }

    // ==========================================
    // 17. CALCULATE DIRECT-BILL PAYMENT STATUS
    //
    // Matches SalesBillingService.java.
    //
    // Valid saved statuses:
    //
    // PENDING
    // PARTIAL
    // PAID
    // ==========================================

    private String paymentStatusFor(
            BigDecimal total,
            BigDecimal paid
    ) {

        if (
                paid.compareTo(total) >= 0
        ) {

            return "PAID";
        }

        return paid.signum() > 0
                ? "PARTIAL"
                : "PENDING";
    }

    // ==========================================
    // 18. REFRESH DIRECT-BILL PAYMENT STATUS
    //
    // Caller must already hold the invoice
    // row lock.
    //
    // Only payment_status is updated.
    //
    // Original invoice amount, original
    // creation time, product prices and
    // production batch details are unchanged.
    // ==========================================

    private void refreshDirectBillPaymentStatus(
            long billId,
            BigDecimal total
    ) {

        BigDecimal confirmedCash =
                confirmedDirectCash(
                        billId
                );

        BigDecimal confirmedNonCash =
                confirmedDirectNonCash(
                        billId
                );

        BigDecimal paid =
                confirmedCash.add(
                        confirmedNonCash
                );

        if (
                paid.compareTo(total) > 0
        ) {

            throw conflict(
                    "Confirmed payments exceed invoice total"
            );
        }

        String status =
                paymentStatusFor(
                        total,
                        paid
                );

        int updated =
                jdbc.update(
                        """
                        UPDATE public.sales_bills

                        SET payment_status = ?

                        WHERE id = ?
                        """,

                        status,

                        billId
                );

        if (updated != 1) {

            throw conflict(
                    "Unable to update sales bill payment status"
            );
        }
    }

    // ==========================================
    // 19. SAVE DIRECT-BILL CASH COLLECTION
    //
    // Existing compatibility functionality
    // preserved and strengthened.
    //
    // Main direct-sales billing functionality
    // continues to use SalesBillingService.
    //
    // This method now also checks:
    //
    // - Invoice ownership.
    // - Selected vehicle.
    // - Payment method.
    // - Confirmed payments.
    // - Remaining balance.
    // - Duplicate receipt key.
    //
    // New cash collection and payment status
    // update occur in one transaction.
    //
    // No stock is deducted again.
    // No new sales invoice is created.
    // ==========================================

    private void saveDirectBillCashCollection(
            UUID receiptKey,
            long billId,
            long vehicleId,
            long salesId,
            BigDecimal amount
    ) {

        // ======================================
        // LOCK ORIGINAL DIRECT SALES BILL
        // ======================================

        Map<String, Object> bill =
                lockDirectBill(
                        billId,
                        salesId,
                        vehicleId
                );

        BigDecimal total =
                (BigDecimal) bill.get(
                        "total_amount"
                );

        // ======================================
        // VERIFY EXISTING CASH RECEIPT
        //
        // SalesBillingService.java may already
        // have recorded this exact collection.
        //
        // Do not insert another record.
        // ======================================

        Map<String, Object> existing =
                findCashCollection(
                        receiptKey
                );

        if (existing != null) {

            verifyExistingCashCollection(
                    existing,

                    vehicleId,

                    salesId,

                    DIRECT_BILL,

                    billId,

                    amount
            );

            return;
        }

        // ======================================
        // GET CURRENT CONFIRMED PAYMENTS
        // ======================================

        BigDecimal cashPaid =
                confirmedDirectCash(
                        billId
                );

        BigDecimal nonCashPaid =
                confirmedDirectNonCash(
                        billId
                );

        BigDecimal paid =
                cashPaid.add(
                        nonCashPaid
                );

        // ======================================
        // PREVENT EXISTING INVALID OVERPAYMENT
        // ======================================

        if (
                paid.compareTo(total) > 0
        ) {

            throw conflict(
                    "Existing confirmed payments exceed " +
                    "the invoice total"
            );
        }

        BigDecimal remaining =
                total.subtract(
                        paid
                );

        // ======================================
        // VALIDATE REMAINING INVOICE BALANCE
        // ======================================

        if (
                amount.compareTo(remaining) > 0
        ) {

            throw conflict(
                    "Cash exceeds the remaining sales bill balance"
            );
        }

        // ======================================
        // RECORD ACTUAL CASH COLLECTION
        //
        // One timestamp is used for both
        // collected_at and created_at.
        //
        // PostgreSQL stores the actual instant.
        //
        // Admin reporting views convert it
        // into Asia/Colombo business dates.
        // ======================================

        int inserted =
                jdbc.update(
                        """
                        WITH collection_time AS (

                            SELECT clock_timestamp()
                                AS recorded_at

                        )

                        INSERT INTO public.sales_cash_collections
                        (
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

                            ?,

                            ?,

                            ?,

                            'DIRECT_BILL',

                            ?,

                            ?,

                            'CONFIRMED',

                            collection_time.recorded_at,

                            collection_time.recorded_at

                        FROM collection_time

                        ON CONFLICT (receipt_key)

                        DO NOTHING
                        """,

                        receiptKey,

                        vehicleId,

                        salesId,

                        billId,

                        amount
                );

        // ======================================
        // VERIFY CONCURRENT RECEIPT RETRY
        // ======================================

        if (inserted == 0) {

            Map<String, Object> concurrent =
                    findCashCollection(
                            receiptKey
                    );

            if (concurrent == null) {

                throw conflict(
                        "Unable to verify existing cash receipt"
                );
            }

            verifyExistingCashCollection(
                    concurrent,

                    vehicleId,

                    salesId,

                    DIRECT_BILL,

                    billId,

                    amount
            );

            return;
        }

        if (inserted != 1) {

            throw conflict(
                    "Unable to record direct-bill cash collection"
            );
        }

        // ======================================
        // SYNCHRONIZE ORIGINAL BILL STATUS
        //
        // Cash collection and invoice status
        // remain transactionally consistent.
        //
        // If this update fails, the new cash
        // collection is rolled back.
        // ======================================

        refreshDirectBillPaymentStatus(
                billId,
                total
        );
    }

    // ==========================================
    // 20. SAVE CONFIRMED CASH COLLECTION
    //
    // EXISTING PUBLIC METHOD SIGNATURE
    // PRESERVED.
    //
    // Supports:
    //
    // WHOLESALE_ORDER
    // DIRECT_BILL
    //
    // WHOLESALE_ORDER:
    //
    // Requires an existing confirmed
    // wholesale CASH receipt.
    //
    // Copies the original receipt details
    // and original confirmation timestamp.
    //
    // DIRECT_BILL:
    //
    // Requires an authorized original
    // sales invoice and sufficient balance.
    //
    // The method must only be called when
    // physical cash has actually been received.
    //
    // Both sources use the existing unique
    // receipt_key database constraint.
    //
    // This method does not create stock
    // deductions or new sales transactions.
    // ==========================================

    @Transactional
    public void saveConfirmedCashCollection(
            UUID receiptKey,
            String email,
            String sourceType,
            long sourceId,
            BigDecimal amount
    ) {

        // ======================================
        // VALIDATE REQUEST
        // ======================================

        validateCollectionRequest(
                receiptKey,

                sourceType,

                sourceId,

                amount
        );

        // ======================================
        // IDENTIFY AUTHENTICATED REPRESENTATIVE
        // ======================================

        long salesId =
                salesUserId(email);

        // ======================================
        // IDENTIFY SELECTED VEHICLE
        // ======================================

        long vehicleId =
                selectedVehicleId(
                        salesId
                );

        // ======================================
        // WHOLESALE CASH COLLECTION
        //
        // Existing wholesale payment record
        // remains authoritative.
        //
        // Never record a second customer
        // payment in wholesale_payment_records.
        // ======================================

        if (
                WHOLESALE_ORDER.equals(
                        sourceType
                )
        ) {

            saveWholesaleCashCollection(
                    receiptKey,

                    sourceId,

                    vehicleId,

                    salesId,

                    amount
            );

            return;
        }

        // ======================================
        // DIRECT-BILL CASH COLLECTION
        //
        // Existing invoice and outstanding
        // balance are validated.
        // ======================================

        if (
                DIRECT_BILL.equals(
                        sourceType
                )
        ) {

            saveDirectBillCashCollection(
                    receiptKey,

                    sourceId,

                    vehicleId,

                    salesId,

                    amount
            );

            return;
        }

        // Defensive validation.

        throw bad(
                "Unsupported cash collection source"
        );
    }
}