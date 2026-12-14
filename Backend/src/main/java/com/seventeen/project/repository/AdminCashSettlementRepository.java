package com.seventeen.project.repository;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementItemResponse;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.support
        .TransactionSynchronizationManager;

@Repository
public class AdminCashSettlementRepository {

    private final JdbcTemplate jdbc;

    public AdminCashSettlementRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // INTERNAL RECORDS
    // =====================================================

    public record CollectionBalance(

            LocalDate businessDate,

            String sourceType,

            Long collectionId,

            String referenceType,

            Long referenceId,

            Long outletId,

            Long vehicleId,

            String sourceName,

            Long collectorUserId,

            String collectorName,

            String collectorRole,

            BigDecimal originalAmount,

            BigDecimal allocatedAmount,

            BigDecimal matchingAllocatedAmount,

            OffsetDateTime collectedAt

    ) {

        public BigDecimal outstandingAmount() {

            return originalAmount
                    .subtract(allocatedAmount)
                    .max(BigDecimal.ZERO);
        }

        public boolean reconciliationRequired() {

            return allocatedAmount.compareTo(
                    originalAmount
            ) > 0

            || allocatedAmount.compareTo(
                    matchingAllocatedAmount
            ) != 0;
        }
    }

    public record SettlementInsert(

            String settlementNumber,

            UUID requestKey,

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId,

            BigDecimal expectedAmount,

            BigDecimal receivedAmount,

            BigDecimal allocatedAmount,

            BigDecimal shortageAmount,

            BigDecimal excessAmount,

            boolean finalHandover,

            String status,

            Long receivedBy,

            String remarks

    ) {
    }

    public record SettlementItemInsert(

            Long settlementId,

            String collectionSourceType,

            Long outletSaleId,

            Long vehicleCashCollectionId,

            BigDecimal originalCollectionAmount,

            BigDecimal allocatedAmount

    ) {
    }

    public record AdminUser(

            Long id,

            String fullName,

            String email

    ) {
    }

    public record SourceReceiptTotals(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId,

            BigDecimal receivedAmount,

            BigDecimal allocatedAmount,

            BigDecimal excessAmount,

            long settlementCount,

            OffsetDateTime lastReceivedAt

    ) {
    }

    public record AllocationIntegrity(

            Long settlementId,

            BigDecimal headerAllocatedAmount,

            BigDecimal itemAllocatedAmount,

            long invalidItemCount

    ) {

        public boolean valid() {

            return invalidItemCount == 0

                    && headerAllocatedAmount.compareTo(
                            itemAllocatedAmount
                    ) == 0;
        }
    }

    // =====================================================
    // COMMON CASH COLLECTION BALANCE QUERY
    //
    // Uses the original combined reporting view.
    //
    // OUTLET collections reference outlet_pos_sales.id.
    //
    // VEHICLE collections reference
    // sales_cash_collections.id.
    //
    // Non-voided allocations are deducted from
    // the original customer cash amount.
    //
    // Voided receipts remain in history but do not
    // reduce the outstanding collection amount.
    // =====================================================

    private static final String COLLECTION_BALANCE_SQL = """

            SELECT

                c.business_date,

                c.source_type,

                c.collection_id,

                c.reference_type,

                c.reference_id,

                c.outlet_id,

                c.vehicle_id,

                c.source_name,

                c.collected_by AS collector_user_id,

                COALESCE(
                    u.full_name,
                    c.collected_by_name,
                    'Unknown Collector'
                ) AS collector_name,

                u.role AS collector_role,

                c.amount::numeric AS original_amount,

                COALESCE(
                    a.allocated_amount,
                    0
                ) AS allocated_amount,

                COALESCE(
                    a.matching_allocated_amount,
                    0
                ) AS matching_allocated_amount,

                c.collected_at

            FROM public.v_admin_cash_collections c

            LEFT JOIN public.app_users u

                ON u.id = c.collected_by

            LEFT JOIN LATERAL (

                SELECT

                    SUM(i.allocated_amount)
                        AS allocated_amount,

                    SUM(i.allocated_amount) FILTER (

                        WHERE s.business_date =
                            c.business_date

                          AND s.source_type =
                            c.source_type

                          AND s.outlet_id
                              IS NOT DISTINCT FROM
                              c.outlet_id

                          AND s.vehicle_id
                              IS NOT DISTINCT FROM
                              c.vehicle_id

                          AND s.collector_user_id =
                              c.collected_by

                          AND i.original_collection_amount =
                              c.amount

                    ) AS matching_allocated_amount

                FROM public.cash_settlement_items i

                JOIN public.daily_cash_settlements s

                    ON s.id = i.settlement_id

                WHERE s.status <> 'VOIDED'

                  AND (

                      (

                          c.source_type = 'OUTLET'

                          AND i.collection_source_type =
                              'OUTLET'

                          AND i.outlet_sale_id =
                              c.collection_id

                      )

                      OR

                      (

                          c.source_type = 'VEHICLE'

                          AND i.collection_source_type =
                              'VEHICLE'

                          AND i.vehicle_cash_collection_id =
                              c.collection_id

                      )

                  )

            ) a ON TRUE

            WHERE c.collection_status = 'CONFIRMED'

              AND c.amount > 0

              AND (

                  (

                      c.source_type = 'OUTLET'

                      AND c.reference_type =
                          'OUTLET_SALE'

                  )

                  OR

                  (

                      c.source_type = 'VEHICLE'

                      AND c.reference_type IN (

                          'DIRECT_BILL',

                          'WHOLESALE_ORDER'

                      )

                  )

              )

            """;

    // =====================================================
    // COMMON SAVED SETTLEMENT RECEIPT QUERY
    //
    // Historical receipts are retained even when an
    // employee account or source becomes inactive.
    //
    // No active/enabled filter is applied to historical
    // collector information.
    // =====================================================

    private static final String SETTLEMENT_SELECT_SQL = """

            SELECT

                s.id,

                s.settlement_number,

                s.request_key,

                s.business_date,

                s.source_type,

                s.outlet_id,

                s.vehicle_id,

                CASE

                    WHEN s.source_type = 'OUTLET'

                        THEN COALESCE(

                            o.outlet_name,

                            CONCAT(
                                'Outlet #',
                                s.outlet_id
                            )

                        )

                    WHEN s.source_type = 'VEHICLE'

                        THEN COALESCE(

                            v.vehicle_number,

                            CONCAT(
                                'Vehicle #',
                                s.vehicle_id
                            )

                        )

                    ELSE 'Unknown Source'

                END AS source_name,

                s.collector_user_id,

                COALESCE(

                    collector.full_name,

                    'Unknown Collector'

                ) AS collector_name,

                collector.role AS collector_role,

                s.expected_amount,

                s.received_amount,

                s.allocated_amount,

                s.shortage_amount,

                s.excess_amount,

                s.final_handover,

                s.status,

                s.received_by,

                receiver.full_name AS received_by_name,

                s.received_at,

                s.remarks,

                s.created_at,

                s.voided_by,

                void_user.full_name AS voided_by_name,

                s.voided_at,

                s.void_reason

            FROM public.daily_cash_settlements s

            LEFT JOIN public.outlet_pos_locations o

                ON o.id = s.outlet_id

            LEFT JOIN public.delivery_vehicles v

                ON v.id = s.vehicle_id

            LEFT JOIN public.app_users collector

                ON collector.id = s.collector_user_id

            LEFT JOIN public.app_users receiver

                ON receiver.id = s.received_by

            LEFT JOIN public.app_users void_user

                ON void_user.id = s.voided_by

            """;

    // =====================================================
    // COMMON SETTLEMENT ITEM QUERY
    //
    // Original allocated amount snapshots are preserved.
    //
    // The original source tables provide the customer
    // transaction reference and collection timestamp.
    // =====================================================

    private static final String ITEM_SELECT_SQL = """

            SELECT

                i.id,

                i.settlement_id,

                i.collection_source_type,

                i.outlet_sale_id,

                i.vehicle_cash_collection_id,

                CASE

                    WHEN i.collection_source_type =
                        'OUTLET'

                        THEN 'OUTLET_SALE'

                    WHEN i.collection_source_type =
                        'VEHICLE'

                        THEN c.source_type

                    ELSE NULL

                END AS reference_type,

                CASE

                    WHEN i.collection_source_type =
                        'OUTLET'

                        THEN o.id

                    WHEN i.collection_source_type =
                        'VEHICLE'

                        THEN c.source_id

                    ELSE NULL

                END AS reference_id,

                i.original_collection_amount,

                i.allocated_amount,

                CASE

                    WHEN i.collection_source_type =
                        'OUTLET'

                        THEN o.created_at

                    WHEN i.collection_source_type =
                        'VEHICLE'

                        THEN c.collected_at

                    ELSE NULL

                END AS collected_at,

                i.created_at

            FROM public.cash_settlement_items i

            LEFT JOIN public.outlet_pos_sales o

                ON o.id = i.outlet_sale_id

            LEFT JOIN public.sales_cash_collections c

                ON c.id = i.vehicle_cash_collection_id

            """;

    // =====================================================
    // COMMON HELPERS
    // =====================================================

    private static BigDecimal money(

            ResultSet rs,

            String column

    ) throws SQLException {

        BigDecimal value =
                rs.getBigDecimal(column);

        return value == null

                ? BigDecimal.ZERO

                : value;
    }

    private static Long nullableLong(

            ResultSet rs,

            String column

    ) throws SQLException {

        return rs.getObject(

                column,

                Long.class
        );
    }

    private static OffsetDateTime timestamp(

            ResultSet rs,

            String column

    ) throws SQLException {

        return rs.getObject(

                column,

                OffsetDateTime.class
        );
    }

    private static void requireWriteTransaction() {

        if (

                !TransactionSynchronizationManager
                        .isActualTransactionActive()

                ||

                TransactionSynchronizationManager
                        .isCurrentTransactionReadOnly()

        ) {

            throw new IllegalStateException(

                    "Cash settlement writes and locks " +

                    "require an active writable transaction."

            );
        }
    }

    private static void validateSource(

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        if (

                collectorUserId == null

                || collectorUserId <= 0

        ) {

            throw new IllegalArgumentException(

                    "Valid collector user ID is required."

            );
        }

        if ("OUTLET".equals(sourceType)) {

            if (

                    outletId == null

                    || outletId <= 0

                    || vehicleId != null

            ) {

                throw new IllegalArgumentException(

                        "Invalid outlet settlement source."

                );
            }

            return;
        }

        if ("VEHICLE".equals(sourceType)) {

            if (

                    vehicleId == null

                    || vehicleId <= 0

                    || outletId != null

            ) {

                throw new IllegalArgumentException(

                        "Invalid vehicle settlement source."

                );
            }

            return;
        }

        throw new IllegalArgumentException(

                "Settlement source must be OUTLET or VEHICLE."

        );
    }

    // =====================================================
    // COLLECTION BALANCE ROW MAPPER
    // =====================================================

    private static final RowMapper<CollectionBalance>
            COLLECTION_BALANCE_MAPPER =

            (rs, rowNum) -> new CollectionBalance(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    rs.getString(
                            "source_type"
                    ),

                    nullableLong(
                            rs,
                            "collection_id"
                    ),

                    rs.getString(
                            "reference_type"
                    ),

                    nullableLong(
                            rs,
                            "reference_id"
                    ),

                    nullableLong(
                            rs,
                            "outlet_id"
                    ),

                    nullableLong(
                            rs,
                            "vehicle_id"
                    ),

                    rs.getString(
                            "source_name"
                    ),

                    nullableLong(
                            rs,
                            "collector_user_id"
                    ),

                    rs.getString(
                            "collector_name"
                    ),

                    rs.getString(
                            "collector_role"
                    ),

                    money(
                            rs,
                            "original_amount"
                    ),

                    money(
                            rs,
                            "allocated_amount"
                    ),

                    money(
                            rs,
                            "matching_allocated_amount"
                    ),

                    timestamp(
                            rs,
                            "collected_at"
                    )
            );

    // =====================================================
    // SETTLEMENT RECEIPT ROW MAPPER
    //
    // Constructor matches the previously generated
    // CashSettlementResponse record.
    // =====================================================

    private static final RowMapper<CashSettlementResponse>
            SETTLEMENT_MAPPER =

            (rs, rowNum) -> new CashSettlementResponse(

                    nullableLong(
                            rs,
                            "id"
                    ),

                    rs.getString(
                            "settlement_number"
                    ),

                    rs.getObject(
                            "request_key",
                            UUID.class
                    ),

                    rs.getObject(
                            "business_date",
                            LocalDate.class
                    ),

                    rs.getString(
                            "source_type"
                    ),

                    nullableLong(
                            rs,
                            "outlet_id"
                    ),

                    nullableLong(
                            rs,
                            "vehicle_id"
                    ),

                    rs.getString(
                            "source_name"
                    ),

                    nullableLong(
                            rs,
                            "collector_user_id"
                    ),

                    rs.getString(
                            "collector_name"
                    ),

                    rs.getString(
                            "collector_role"
                    ),

                    money(
                            rs,
                            "expected_amount"
                    ),

                    money(
                            rs,
                            "received_amount"
                    ),

                    money(
                            rs,
                            "allocated_amount"
                    ),

                    money(
                            rs,
                            "shortage_amount"
                    ),

                    money(
                            rs,
                            "excess_amount"
                    ),

                    rs.getBoolean(
                            "final_handover"
                    ),

                    rs.getString(
                            "status"
                    ),

                    nullableLong(
                            rs,
                            "received_by"
                    ),

                    rs.getString(
                            "received_by_name"
                    ),

                    timestamp(
                            rs,
                            "received_at"
                    ),

                    rs.getString(
                            "remarks"
                    ),

                    timestamp(
                            rs,
                            "created_at"
                    ),

                    nullableLong(
                            rs,
                            "voided_by"
                    ),

                    rs.getString(
                            "voided_by_name"
                    ),

                    timestamp(
                            rs,
                            "voided_at"
                    ),

                    rs.getString(
                            "void_reason"
                    )
            );

    // =====================================================
    // SETTLEMENT ITEM ROW MAPPER
    // =====================================================

    private static final RowMapper<CashSettlementItemResponse>
            SETTLEMENT_ITEM_MAPPER =

            (rs, rowNum) -> new CashSettlementItemResponse(

                    nullableLong(
                            rs,
                            "id"
                    ),

                    nullableLong(
                            rs,
                            "settlement_id"
                    ),

                    rs.getString(
                            "collection_source_type"
                    ),

                    nullableLong(
                            rs,
                            "outlet_sale_id"
                    ),

                    nullableLong(
                            rs,
                            "vehicle_cash_collection_id"
                    ),

                    rs.getString(
                            "reference_type"
                    ),

                    nullableLong(
                            rs,
                            "reference_id"
                    ),

                    money(
                            rs,
                            "original_collection_amount"
                    ),

                    money(
                            rs,
                            "allocated_amount"
                    ),

                    timestamp(
                            rs,
                            "collected_at"
                    ),

                    timestamp(
                            rs,
                            "created_at"
                    )
            );

    // =====================================================
    // SOURCE RECEIPT TOTALS ROW MAPPER
    // =====================================================

    private static final RowMapper<SourceReceiptTotals>
            SOURCE_RECEIPT_TOTALS_MAPPER =

            (rs, rowNum) -> new SourceReceiptTotals(

                    rs.getObject(
                            "business_date",
                            LocalDate.class
                    ),

                    rs.getString(
                            "source_type"
                    ),

                    nullableLong(
                            rs,
                            "outlet_id"
                    ),

                    nullableLong(
                            rs,
                            "vehicle_id"
                    ),

                    nullableLong(
                            rs,
                            "collector_user_id"
                    ),

                    money(
                            rs,
                            "received_amount"
                    ),

                    money(
                            rs,
                            "allocated_amount"
                    ),

                    money(
                            rs,
                            "excess_amount"
                    ),

                    rs.getLong(
                            "settlement_count"
                    ),

                    timestamp(
                            rs,
                            "last_received_at"
                    )
            );

    // =====================================================
    // GET CURRENT SRI LANKAN BUSINESS DATE
    // =====================================================

    public LocalDate getCurrentBusinessDate() {

        String sql = """

                SELECT (

                    CURRENT_TIMESTAMP

                    AT TIME ZONE 'Asia/Colombo'

                )::date

                """;

        return jdbc.queryForObject(

                sql,

                LocalDate.class
        );
    }

    // =====================================================
    // GET DATABASE TIMESTAMP
    // =====================================================

    public OffsetDateTime getGeneratedAt() {

        return jdbc.queryForObject(

                "SELECT CURRENT_TIMESTAMP",

                (rs, rowNum) ->

                        rs.getObject(

                                1,

                                OffsetDateTime.class
                        )
        );
    }

    // =====================================================
    // FIND ENABLED ADMINISTRATOR
    //
    // Administrator identity is resolved using the
    // authenticated JWT email.
    //
    // Never accept received_by directly from the frontend.
    // =====================================================

    public Optional<AdminUser> findEnabledAdminByEmail(

            String email

    ) {

        if (email == null || email.isBlank()) {

            return Optional.empty();
        }

        String sql = """

                SELECT

                    id,

                    full_name,

                    email

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'ADMIN'

                  AND enabled = TRUE

                LIMIT 2

                """;

        List<AdminUser> rows = jdbc.query(

                sql,

                (rs, rowNum) -> new AdminUser(

                        nullableLong(
                                rs,
                                "id"
                        ),

                        rs.getString(
                                "full_name"
                        ),

                        rs.getString(
                                "email"
                        )
                ),

                email.trim()
        );

        return rows.size() == 1

                ? Optional.of(rows.get(0))

                : Optional.empty();
    }

    // =====================================================
    // CHECK COLLECTOR EXISTS
    //
    // Historical disabled collectors remain valid.
    // =====================================================

    public boolean collectorExists(

            Long collectorUserId

    ) {

        if (

                collectorUserId == null

                || collectorUserId <= 0

        ) {

            return false;
        }

        String sql = """

                SELECT EXISTS (

                    SELECT 1

                    FROM public.app_users

                    WHERE id = ?

                )

                """;

        return Boolean.TRUE.equals(

                jdbc.queryForObject(

                        sql,

                        Boolean.class,

                        collectorUserId
                )
        );
    }

    // =====================================================
    // CHECK OUTLET EXISTS
    //
    // Inactive outlets remain available for historical
    // cash settlement.
    // =====================================================

    public boolean outletExists(

            Long outletId

    ) {

        if (outletId == null || outletId <= 0) {

            return false;
        }

        String sql = """

                SELECT EXISTS (

                    SELECT 1

                    FROM public.outlet_pos_locations

                    WHERE id = ?

                )

                """;

        return Boolean.TRUE.equals(

                jdbc.queryForObject(

                        sql,

                        Boolean.class,

                        outletId
                )
        );
    }

    // =====================================================
    // CHECK VEHICLE EXISTS
    // =====================================================

    public boolean vehicleExists(

            Long vehicleId

    ) {

        if (vehicleId == null || vehicleId <= 0) {

            return false;
        }

        String sql = """

                SELECT EXISTS (

                    SELECT 1

                    FROM public.delivery_vehicles

                    WHERE id = ?

                )

                """;

        return Boolean.TRUE.equals(

                jdbc.queryForObject(

                        sql,

                        Boolean.class,

                        vehicleId
                )
        );
    }

    // =====================================================
    // LOCK REQUEST KEY
    //
    // Prevent simultaneous requests using the same UUID.
    //
    // Transaction-level advisory lock is automatically
    // released when the transaction commits or rolls back.
    //
    // The service must check for an existing request
    // after acquiring this lock.
    // =====================================================

    public void lockRequestKey(

            UUID requestKey

    ) {

        requireWriteTransaction();

        if (requestKey == null) {

            throw new IllegalArgumentException(

                    "Settlement request key is required."

            );
        }

        acquireAdvisoryLock(

                "cash-settlement-request:"

                        + requestKey
        );
    }

    // =====================================================
    // LOCK SETTLEMENT SOURCE
    //
    // Serializes all cash handover operations for one:
    //
    // Business date
    // + Source type
    // + Outlet or vehicle
    // + Collector.
    //
    // Both confirmation and reversal must acquire the
    // same source lock.
    // =====================================================

    public void lockSettlementSource(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        requireWriteTransaction();

        if (businessDate == null) {

            throw new IllegalArgumentException(

                    "Business date is required."

            );
        }

        validateSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        Long sourceId =

                "OUTLET".equals(sourceType)

                        ? outletId

                        : vehicleId;

        String lockKey =

                "cash-settlement-source:"

                + businessDate

                + ":"

                + sourceType

                + ":"

                + sourceId

                + ":"

                + collectorUserId;

        acquireAdvisoryLock(lockKey);
    }

    private void acquireAdvisoryLock(

            String lockKey

    ) {

        requireWriteTransaction();

        String sql = """

                SELECT pg_advisory_xact_lock(

                    hashtextextended(

                        CAST(? AS text),

                        CAST(9321 AS bigint)

                    )

                )

                """;

        jdbc.query(

                sql,

                rs -> {

                    if (!rs.next()) {

                        throw new IllegalStateException(

                                "Unable to acquire cash settlement lock."

                        );
                    }

                    return null;
                },

                lockKey
        );
    }

    // =====================================================
    // LOCK ORIGINAL OUTLET CUSTOMER CASH ROWS
    //
    // Only paid physical CASH transactions are eligible.
    //
    // CARD and CHEQUE payments remain excluded.
    //
    // The original outlet manager is identified by
    // outlet_pos_sales.manager_user_id.
    //
    // Rows are locked in ascending ID order.
    // =====================================================

    public List<Long> lockOutletCashCollections(

            LocalDate businessDate,

            Long outletId,

            Long collectorUserId

    ) {

        requireWriteTransaction();

        validateSource(

                "OUTLET",

                outletId,

                null,

                collectorUserId
        );

        String sql = """

                SELECT s.id

                FROM public.outlet_pos_sales s

                WHERE s.outlet_id = ?

                  AND s.manager_user_id = ?

                  AND s.payment_method = 'CASH'

                  AND s.payment_status = 'PAID'

                  AND s.total_amount > 0

                  AND s.created_at >= (

                      CAST(? AS date)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                  AND s.created_at < (

                      (CAST(? AS date) + 1)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                ORDER BY s.id ASC

                FOR UPDATE OF s

                """;

        return jdbc.queryForList(

                sql,

                Long.class,

                outletId,

                collectorUserId,

                businessDate,

                businessDate
        );
    }

    // =====================================================
    // LOCK ORIGINAL VEHICLE CUSTOMER CASH ROWS
    //
    // Supported original references:
    //
    // DIRECT_BILL
    // WHOLESALE_ORDER
    //
    // Uses actual collected_by rather than the currently
    // assigned Sales Manager.
    // =====================================================

    public List<Long> lockVehicleCashCollections(

            LocalDate businessDate,

            Long vehicleId,

            Long collectorUserId

    ) {

        requireWriteTransaction();

        validateSource(

                "VEHICLE",

                null,

                vehicleId,

                collectorUserId
        );

        String sql = """

                SELECT c.id

                FROM public.sales_cash_collections c

                WHERE c.vehicle_id = ?

                  AND c.collected_by = ?

                  AND c.status = 'CONFIRMED'

                  AND c.amount > 0

                  AND c.source_type IN (

                      'DIRECT_BILL',

                      'WHOLESALE_ORDER'

                  )

                  AND c.collected_at >= (

                      CAST(? AS date)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                  AND c.collected_at < (

                      (CAST(? AS date) + 1)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                ORDER BY c.id ASC

                FOR UPDATE OF c

                """;

        return jdbc.queryForList(

                sql,

                Long.class,

                vehicleId,

                collectorUserId,

                businessDate,

                businessDate
        );
    }

    // =====================================================
    // LOCK ORIGINAL CASH COLLECTIONS
    //
    // The service must first acquire the source advisory
    // lock, then lock these original cash rows.
    //
    // Only the returned locked IDs may be allocated
    // during the current confirmation transaction.
    // =====================================================

    public List<Long> lockOriginalCashCollections(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        requireWriteTransaction();

        validateSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        if ("OUTLET".equals(sourceType)) {

            return lockOutletCashCollections(

                    businessDate,

                    outletId,

                    collectorUserId
            );
        }

        return lockVehicleCashCollections(

                businessDate,

                vehicleId,

                collectorUserId
        );
    }

    // =====================================================
    // GET ALL CASH COLLECTION BALANCES FOR A DATE
    //
    // Includes fully settled and outstanding collections.
    //
    // No recent-transaction limit is applied.
    // =====================================================

    public List<CollectionBalance> getCollectionBalances(

            LocalDate businessDate

    ) {

        String sql =

                COLLECTION_BALANCE_SQL

                + """

                AND c.business_date = CAST(? AS date)

                ORDER BY

                    c.source_type ASC,

                    c.outlet_id ASC NULLS LAST,

                    c.vehicle_id ASC NULLS LAST,

                    c.collected_by ASC NULLS LAST,

                    c.collected_at ASC,

                    c.collection_id ASC

                """;

        return jdbc.query(

                sql,

                COLLECTION_BALANCE_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // GET CASH COLLECTION BALANCES FOR ONE SOURCE
    //
    // Original amount minus previous non-voided
    // allocations gives outstanding customer cash.
    //
    // Old shortage amounts are not simply added together.
    // Remaining shortages are calculated by the service.
    // =====================================================

    public List<CollectionBalance>
            getCollectionBalancesForSource(

                    LocalDate businessDate,

                    String sourceType,

                    Long outletId,

                    Long vehicleId,

                    Long collectorUserId

            ) {

        validateSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        String sql =

                COLLECTION_BALANCE_SQL

                + """

                AND c.business_date = CAST(? AS date)

                AND c.source_type = CAST(? AS text)

                AND c.outlet_id

                    IS NOT DISTINCT FROM CAST(? AS bigint)

                AND c.vehicle_id

                    IS NOT DISTINCT FROM CAST(? AS bigint)

                AND c.collected_by = ?

                ORDER BY

                    c.collected_at ASC,

                    c.collection_id ASC

                """;

        return jdbc.query(

                sql,

                COLLECTION_BALANCE_MAPPER,

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );
    }

    // =====================================================
    // GET BALANCES FOR LOCKED COLLECTIONS
    //
    // Restricts confirmation to the original rows locked
    // by the current transaction.
    //
    // A new cash sale inserted after the locking query
    // must not be allocated without obtaining its lock.
    // =====================================================

    public List<CollectionBalance>
            getLockedCollectionBalances(

                    LocalDate businessDate,

                    String sourceType,

                    Long outletId,

                    Long vehicleId,

                    Long collectorUserId,

                    List<Long> lockedCollectionIds

            ) {

        requireWriteTransaction();

        if (

                lockedCollectionIds == null

                || lockedCollectionIds.isEmpty()

        ) {

            return List.of();
        }

        java.util.Set<Long> lockedIds =

                new java.util.HashSet<>(

                        lockedCollectionIds
                );

        return getCollectionBalancesForSource(

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId

        )

        .stream()

        .filter(collection ->

                lockedIds.contains(

                        collection.collectionId()
                )

        )

        .toList();
    }

    // =====================================================
    // GET ORIGINAL CASH TOTAL FOR ONE SOURCE
    // =====================================================

    public BigDecimal getExpectedCashAmount(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        return getCollectionBalancesForSource(

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId

        )

        .stream()

        .map(CollectionBalance::originalAmount)

        .reduce(

                BigDecimal.ZERO,

                BigDecimal::add
        );
    }

    // =====================================================
    // GET OUTSTANDING CASH FOR ONE SOURCE
    //
    // An inconsistent allocation must not silently
    // be treated as an ordinary settled collection.
    // =====================================================

    public BigDecimal getOutstandingCashAmount(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        List<CollectionBalance> balances =

                getCollectionBalancesForSource(

                        businessDate,

                        sourceType,

                        outletId,

                        vehicleId,

                        collectorUserId
                );

        BigDecimal outstanding = BigDecimal.ZERO;

        for (CollectionBalance balance : balances) {

            if (balance.reconciliationRequired()) {

                throw new IllegalStateException(

                        "Cash collection "

                        + balance.collectionId()

                        + " requires reconciliation."

                );
            }

            outstanding = outstanding.add(

                    balance.outstandingAmount()
            );
        }

        return outstanding;
    }

    // =====================================================
    // GET ALL NON-VOIDED RECEIPT TOTALS FOR A DATE
    //
    // Physical receipts are grouped using the original
    // business date rather than the received_at date.
    //
    // Includes receipts for sources whose original
    // collections subsequently require reconciliation.
    // =====================================================

    public List<SourceReceiptTotals> getSourceReceiptTotals(

            LocalDate businessDate

    ) {

        String sql = """

                SELECT

                    s.business_date,

                    s.source_type,

                    s.outlet_id,

                    s.vehicle_id,

                    s.collector_user_id,

                    COALESCE(

                        SUM(s.received_amount),

                        0

                    ) AS received_amount,

                    COALESCE(

                        SUM(s.allocated_amount),

                        0

                    ) AS allocated_amount,

                    COALESCE(

                        SUM(s.excess_amount),

                        0

                    ) AS excess_amount,

                    COUNT(*) AS settlement_count,

                    MAX(s.received_at)

                        AS last_received_at

                FROM public.daily_cash_settlements s

                WHERE s.business_date = CAST(? AS date)

                  AND s.status <> 'VOIDED'

                GROUP BY

                    s.business_date,

                    s.source_type,

                    s.outlet_id,

                    s.vehicle_id,

                    s.collector_user_id

                ORDER BY

                    s.source_type ASC,

                    s.outlet_id ASC NULLS LAST,

                    s.vehicle_id ASC NULLS LAST,

                    s.collector_user_id ASC

                """;

        return jdbc.query(

                sql,

                SOURCE_RECEIPT_TOTALS_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // GET NON-VOIDED RECEIPTS FOR A SELECTED DATE
    //
    // Used for current shortages, historical handovers
    // and reconciliation calculations.
    // =====================================================

    public List<CashSettlementResponse>
            getActiveSettlementsForDate(

                    LocalDate businessDate

            ) {

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.business_date = CAST(? AS date)

                  AND s.status <> 'VOIDED'

                ORDER BY

                    s.received_at ASC,

                    s.id ASC

                """;

        return jdbc.query(

                sql,

                SETTLEMENT_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // GET NON-VOIDED SETTLEMENTS FOR ONE SOURCE
    // =====================================================

    public List<CashSettlementResponse>
            getActiveSettlementsForSource(

                    LocalDate businessDate,

                    String sourceType,

                    Long outletId,

                    Long vehicleId,

                    Long collectorUserId

            ) {

        validateSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.business_date = CAST(? AS date)

                  AND s.source_type = ?

                  AND s.outlet_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.vehicle_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.collector_user_id = ?

                  AND s.status <> 'VOIDED'

                ORDER BY

                    s.received_at ASC,

                    s.id ASC

                """;

        return jdbc.query(

                sql,

                SETTLEMENT_MAPPER,

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );
    }

    // =====================================================
    // GET ACTUAL PHYSICAL CASH RECEIVED ON A DATE
    //
    // Includes historical customer cash handed over
    // on the requested receipt date.
    //
    // Example:
    //
    // Customer cash collected December 12.
    // Admin receives it December 13.
    //
    // Original settlement business date = December 12.
    // Actual physical receipt date = December 13.
    // =====================================================

    public BigDecimal getCashReceivedOnDate(

            LocalDate receiptDate

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(s.received_amount),

                    0

                )

                FROM public.daily_cash_settlements s

                WHERE s.status <> 'VOIDED'

                  AND s.received_at >= (

                      CAST(? AS date)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                  AND s.received_at < (

                      (CAST(? AS date) + 1)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                """;

        BigDecimal amount =

                jdbc.queryForObject(

                        sql,

                        BigDecimal.class,

                        receiptDate,

                        receiptDate
                );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // FIND SETTLEMENT BY ID
    //
    // Includes voided receipts for history.
    // =====================================================

    public Optional<CashSettlementResponse> findSettlementById(

            Long settlementId

    ) {

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.id = ?

                """;

        List<CashSettlementResponse> rows =

                jdbc.query(

                        sql,

                        SETTLEMENT_MAPPER,

                        settlementId
                );

        return rows.stream().findFirst();
    }

    // =====================================================
    // FIND EXISTING SETTLEMENT BY REQUEST UUID
    //
    // Used for idempotent confirmation.
    //
    // The service must compare the existing receipt
    // against the requested payload.
    //
    // Reusing a UUID with different settlement details
    // must be rejected.
    // =====================================================

    public Optional<CashSettlementResponse>
            findSettlementByRequestKey(

                    UUID requestKey

            ) {

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.request_key = ?

                """;

        List<CashSettlementResponse> rows =

                jdbc.query(

                        sql,

                        SETTLEMENT_MAPPER,

                        requestKey
                );

        return rows.stream().findFirst();
    }

    // =====================================================
    // LOCK SAVED SETTLEMENT ROW
    //
    // Used during reversal.
    //
    // The service must acquire the corresponding
    // source lock before locking the receipt.
    // =====================================================

    public boolean lockSettlement(

            Long settlementId

    ) {

        requireWriteTransaction();

        String sql = """

                SELECT id

                FROM public.daily_cash_settlements

                WHERE id = ?

                FOR UPDATE

                """;

        List<Long> rows = jdbc.queryForList(

                sql,

                Long.class,

                settlementId
        );

        return !rows.isEmpty();
    }

    // =====================================================
    // GENERATE UNIQUE SETTLEMENT NUMBER
    //
    // Format:
    //
    // CS-20261212-<UUID without hyphens>
    //
    // Maximum length: 44 characters.
    //
    // Fits settlement_number VARCHAR(50).
    //
    // Using the request key avoids MAX(id) + 1
    // concurrency problems.
    // =====================================================

    public String generateSettlementNumber(

            LocalDate businessDate,

            UUID requestKey

    ) {

        if (businessDate == null || requestKey == null) {

            throw new IllegalArgumentException(

                    "Business date and request key are required."

            );
        }

        String datePart =

                businessDate.format(

                        java.time.format.DateTimeFormatter
                                .BASIC_ISO_DATE
                );

        String uuidPart =

                requestKey.toString()

                        .replace("-", "")

                        .toUpperCase(

                                java.util.Locale.ROOT
                        );

        return "CS-"

                + datePart

                + "-"

                + uuidPart;
    }

    // =====================================================
    // INSERT PHYSICAL CASH SETTLEMENT HEADER
    //
    // Financial values must be calculated by the service.
    //
    // Original customer cash records are not modified.
    //
    // ON CONFLICT protects the unique request key.
    //
    // Optional.empty() means the request key already
    // exists and must be retrieved and validated.
    // =====================================================

    public Optional<Long> insertSettlement(

            SettlementInsert request

    ) {

        requireWriteTransaction();

        if (request == null) {

            throw new IllegalArgumentException(

                    "Settlement information is required."

            );
        }

        validateSource(

                request.sourceType(),

                request.outletId(),

                request.vehicleId(),

                request.collectorUserId()
        );

        String sql = """

                INSERT INTO public.daily_cash_settlements (

                    settlement_number,

                    request_key,

                    business_date,

                    source_type,

                    outlet_id,

                    vehicle_id,

                    collector_user_id,

                    expected_amount,

                    received_amount,

                    allocated_amount,

                    shortage_amount,

                    excess_amount,

                    final_handover,

                    status,

                    received_by,

                    received_at,

                    remarks,

                    created_at

                )

                VALUES (

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    CURRENT_TIMESTAMP,

                    ?,

                    CURRENT_TIMESTAMP

                )

                ON CONFLICT (request_key)

                DO NOTHING

                RETURNING id

                """;

        List<Long> rows = jdbc.query(

                sql,

                (rs, rowNum) -> rs.getLong("id"),

                request.settlementNumber(),

                request.requestKey(),

                request.businessDate(),

                request.sourceType(),

                request.outletId(),

                request.vehicleId(),

                request.collectorUserId(),

                request.expectedAmount(),

                request.receivedAmount(),

                request.allocatedAmount(),

                request.shortageAmount(),

                request.excessAmount(),

                request.finalHandover(),

                request.status(),

                request.receivedBy(),

                request.remarks()
        );

        return rows.stream().findFirst();
    }

    // =====================================================
    // INSERT INDIVIDUAL SETTLEMENT ALLOCATION
    //
    // Exactly one original collection reference:
    //
    // outlet_sale_id
    //
    // OR
    //
    // vehicle_cash_collection_id.
    //
    // Zero-value allocations are not inserted.
    //
    // The service must calculate and validate remaining
    // collection balances before calling this method.
    // =====================================================

    public Long insertSettlementItem(

            SettlementItemInsert item

    ) {

        requireWriteTransaction();

        if (item == null) {

            throw new IllegalArgumentException(

                    "Settlement allocation item is required."

            );
        }

        if (

                item.settlementId() == null

                || item.settlementId() <= 0

        ) {

            throw new IllegalArgumentException(

                    "Valid settlement ID is required."

            );
        }

        if (

                item.originalCollectionAmount() == null

                || item.originalCollectionAmount().signum() <= 0

                || item.allocatedAmount() == null

                || item.allocatedAmount().signum() <= 0

                || item.allocatedAmount().compareTo(

                        item.originalCollectionAmount()

                ) > 0

        ) {

            throw new IllegalArgumentException(

                    "Invalid settlement allocation amount."

            );
        }

        if ("OUTLET".equals(item.collectionSourceType())) {

            if (

                    item.outletSaleId() == null

                    || item.outletSaleId() <= 0

                    || item.vehicleCashCollectionId() != null

            ) {

                throw new IllegalArgumentException(

                        "Invalid outlet collection reference."

                );
            }

        } else if (

                "VEHICLE".equals(

                        item.collectionSourceType()
                )

        ) {

            if (

                    item.vehicleCashCollectionId() == null

                    || item.vehicleCashCollectionId() <= 0

                    || item.outletSaleId() != null

            ) {

                throw new IllegalArgumentException(

                        "Invalid vehicle cash collection reference."

                );
            }

        } else {

            throw new IllegalArgumentException(

                    "Invalid settlement collection source type."

            );
        }

        String sql = """

                INSERT INTO public.cash_settlement_items (

                    settlement_id,

                    collection_source_type,

                    outlet_sale_id,

                    vehicle_cash_collection_id,

                    original_collection_amount,

                    allocated_amount,

                    created_at

                )

                VALUES (

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    ?,

                    CURRENT_TIMESTAMP

                )

                RETURNING id

                """;

        Long id = jdbc.queryForObject(

                sql,

                Long.class,

                item.settlementId(),

                item.collectionSourceType(),

                item.outletSaleId(),

                item.vehicleCashCollectionId(),

                item.originalCollectionAmount(),

                item.allocatedAmount()
        );

        if (id == null) {

            throw new IllegalStateException(

                    "Unable to create cash settlement item."

            );
        }

        return id;
    }

    // =====================================================
    // INSERT OUTLET CASH ALLOCATION
    // =====================================================

    public Long insertOutletSettlementItem(

            Long settlementId,

            Long outletSaleId,

            BigDecimal originalCollectionAmount,

            BigDecimal allocatedAmount

    ) {

        return insertSettlementItem(

                new SettlementItemInsert(

                        settlementId,

                        "OUTLET",

                        outletSaleId,

                        null,

                        originalCollectionAmount,

                        allocatedAmount
                )
        );
    }

    // =====================================================
    // INSERT VEHICLE CASH ALLOCATION
    //
    // IMPORTANT:
    //
    // vehicleCashCollectionId refers to
    // sales_cash_collections.id.
    //
    // It does not refer to sales_bills.id or
    // wholesale_orders.id.
    // =====================================================

    public Long insertVehicleSettlementItem(

            Long settlementId,

            Long vehicleCashCollectionId,

            BigDecimal originalCollectionAmount,

            BigDecimal allocatedAmount

    ) {

        return insertSettlementItem(

                new SettlementItemInsert(

                        settlementId,

                        "VEHICLE",

                        null,

                        vehicleCashCollectionId,

                        originalCollectionAmount,

                        allocatedAmount
                )
        );
    }

    // =====================================================
    // GET TOTAL ACTIVE ALLOCATION FOR AN OUTLET SALE
    // =====================================================

    public BigDecimal getAllocatedOutletCash(

            Long outletSaleId

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(i.allocated_amount),

                    0

                )

                FROM public.cash_settlement_items i

                JOIN public.daily_cash_settlements s

                    ON s.id = i.settlement_id

                WHERE i.collection_source_type = 'OUTLET'

                  AND i.outlet_sale_id = ?

                  AND s.status <> 'VOIDED'

                """;

        BigDecimal amount = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                outletSaleId
        );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // GET TOTAL ACTIVE ALLOCATION FOR VEHICLE CASH
    // =====================================================

    public BigDecimal getAllocatedVehicleCash(

            Long vehicleCashCollectionId

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(i.allocated_amount),

                    0

                )

                FROM public.cash_settlement_items i

                JOIN public.daily_cash_settlements s

                    ON s.id = i.settlement_id

                WHERE i.collection_source_type = 'VEHICLE'

                  AND i.vehicle_cash_collection_id = ?

                  AND s.status <> 'VOIDED'

                """;

        BigDecimal amount = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                vehicleCashCollectionId
        );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // GET TOTAL ALLOCATED CASH FOR ORIGINAL COLLECTION
    // =====================================================

    public BigDecimal getAllocatedCollectionAmount(

            String sourceType,

            Long collectionId

    ) {

        if ("OUTLET".equals(sourceType)) {

            return getAllocatedOutletCash(

                    collectionId
            );
        }

        if ("VEHICLE".equals(sourceType)) {

            return getAllocatedVehicleCash(

                    collectionId
            );
        }

        throw new IllegalArgumentException(

                "Invalid cash collection source type."

        );
    }

    // =====================================================
    // GET SETTLEMENT ITEMS
    //
    // Retains original allocations even after reversal.
    // =====================================================

    public List<CashSettlementItemResponse> getSettlementItems(

            Long settlementId

    ) {

        String sql =

                ITEM_SELECT_SQL

                + """

                WHERE i.settlement_id = ?

                ORDER BY i.id ASC

                """;

        return jdbc.query(

                sql,

                SETTLEMENT_ITEM_MAPPER,

                settlementId
        );
    }

    // =====================================================
    // GET TOTAL ITEM ALLOCATION FOR ONE SETTLEMENT
    //
    // Includes historical allocations even when the
    // settlement header is voided.
    // =====================================================

    public BigDecimal getSettlementItemTotal(

            Long settlementId

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(allocated_amount),

                    0

                )

                FROM public.cash_settlement_items

                WHERE settlement_id = ?

                """;

        BigDecimal total = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                settlementId
        );

        return total == null

                ? BigDecimal.ZERO

                : total;
    }

    // =====================================================
    // CHECK SETTLEMENT ALLOCATION INTEGRITY
    //
    // Ensures:
    //
    // 1. Header allocated amount equals item total.
    //
    // 2. Items match the original source type.
    //
    // 3. Items match the original outlet or vehicle.
    //
    // 4. Items match the original collector.
    //
    // 5. Items match the original business date.
    //
    // 6. Original cash amount has not changed.
    //
    // 7. Original cash remains eligible for settlement.
    //
    // A later payment modification can result in a
    // reconciliation warning.
    // =====================================================

    public Optional<AllocationIntegrity>
            getSettlementAllocationIntegrity(

                    Long settlementId

            ) {

        String sql = """

                SELECT

                    s.id AS settlement_id,

                    s.allocated_amount

                        AS header_allocated_amount,

                    COALESCE(

                        SUM(i.allocated_amount),

                        0

                    ) AS item_allocated_amount,

                    COUNT(i.id) FILTER (

                        WHERE (

                            i.collection_source_type

                                IS DISTINCT FROM s.source_type

                            OR

                            CASE

                                WHEN s.source_type = 'OUTLET'

                                THEN (

                                    o.id IS NOT NULL

                                    AND o.outlet_id =
                                        s.outlet_id

                                    AND o.manager_user_id =
                                        s.collector_user_id

                                    AND o.payment_method =
                                        'CASH'

                                    AND o.payment_status =
                                        'PAID'

                                    AND (

                                        o.created_at

                                        AT TIME ZONE
                                            'Asia/Colombo'

                                    )::date = s.business_date

                                    AND o.total_amount =
                                        i.original_collection_amount

                                ) IS NOT TRUE

                                WHEN s.source_type = 'VEHICLE'

                                THEN (

                                    c.id IS NOT NULL

                                    AND c.vehicle_id =
                                        s.vehicle_id

                                    AND c.collected_by =
                                        s.collector_user_id

                                    AND c.status =
                                        'CONFIRMED'

                                    AND c.source_type IN (

                                        'DIRECT_BILL',

                                        'WHOLESALE_ORDER'

                                    )

                                    AND (

                                        c.collected_at

                                        AT TIME ZONE
                                            'Asia/Colombo'

                                    )::date = s.business_date

                                    AND c.amount =
                                        i.original_collection_amount

                                ) IS NOT TRUE

                                ELSE TRUE

                            END

                        )

                    ) AS invalid_item_count

                FROM public.daily_cash_settlements s

                LEFT JOIN public.cash_settlement_items i

                    ON i.settlement_id = s.id

                LEFT JOIN public.outlet_pos_sales o

                    ON o.id = i.outlet_sale_id

                LEFT JOIN public.sales_cash_collections c

                    ON c.id = i.vehicle_cash_collection_id

                WHERE s.id = ?

                GROUP BY

                    s.id,

                    s.allocated_amount

                """;

        List<AllocationIntegrity> rows = jdbc.query(

                sql,

                (rs, rowNum) -> new AllocationIntegrity(

                        nullableLong(

                                rs,

                                "settlement_id"
                        ),

                        money(

                                rs,

                                "header_allocated_amount"
                        ),

                        money(

                                rs,

                                "item_allocated_amount"
                        ),

                        rs.getLong(

                                "invalid_item_count"
                        )
                ),

                settlementId
        );

        return rows.stream().findFirst();
    }

    // =====================================================
    // VERIFY SAVED SETTLEMENT ALLOCATIONS
    //
    // Call before committing a newly created settlement.
    //
    // Any mismatch must cause the complete transaction
    // to roll back.
    // =====================================================

    public void verifySettlementAllocation(

            Long settlementId

    ) {

        requireWriteTransaction();

        AllocationIntegrity integrity =

                getSettlementAllocationIntegrity(

                        settlementId

                )

                .orElseThrow(() ->

                        new IllegalStateException(

                                "Settlement record was not found."

                        )
                );

        if (!integrity.valid()) {

            throw new IllegalStateException(

                    "Cash settlement allocation verification failed."

            );
        }

        // Check cumulative non-voided allocations,
        // not just the current settlement.

        List<CashSettlementItemResponse> items =

                getSettlementItems(settlementId);

        for (CashSettlementItemResponse item : items) {

            Long collectionId =

                    "OUTLET".equals(

                            item.collectionSourceType()
                    )

                    ? item.outletSaleId()

                    : item.vehicleCashCollectionId();

            BigDecimal totalAllocated =

                    getAllocatedCollectionAmount(

                            item.collectionSourceType(),

                            collectionId
                    );

            if (

                    totalAllocated.compareTo(

                            item.originalCollectionAmount()

                    ) > 0

            ) {

                throw new IllegalStateException(

                        "Original collection "

                        + collectionId

                        + " has been over-allocated."

                );
            }
        }
    }

    // =====================================================
    // COUNT SETTLEMENT HISTORY RECORDS
    //
    // Date filtering uses the original collection
    // business date.
    //
    // Includes voided records for audit history.
    // =====================================================

    public long countSettlementHistory(

            LocalDate fromDate,

            LocalDate toDate

    ) {

        String sql = """

                SELECT COUNT(*)

                FROM public.daily_cash_settlements s

                WHERE s.business_date BETWEEN

                    CAST(? AS date)

                    AND CAST(? AS date)

                """;

        Long count = jdbc.queryForObject(

                sql,

                Long.class,

                fromDate,

                toDate
        );

        return count == null ? 0L : count;
    }

    // =====================================================
    // GET PAGINATED SETTLEMENT HISTORY
    //
    // Both fromDate and toDate are inclusive.
    //
    // Includes:
    //
    // PARTIALLY_SETTLED
    // SETTLED
    // SHORTAGE
    // EXCESS
    // VOIDED
    //
    // Latest physical receipts appear first.
    // =====================================================

    public List<CashSettlementResponse> getSettlementHistory(

            LocalDate fromDate,

            LocalDate toDate,

            int limit,

            long offset

    ) {

        if (limit < 1 || offset < 0) {

            throw new IllegalArgumentException(

                    "Invalid settlement history pagination."

            );
        }

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.business_date BETWEEN

                    CAST(? AS date)

                    AND CAST(? AS date)

                ORDER BY

                    s.received_at DESC,

                    s.id DESC

                LIMIT ?

                OFFSET ?

                """;

        return jdbc.query(

                sql,

                SETTLEMENT_MAPPER,

                fromDate,

                toDate,

                limit,

                offset
        );
    }

    // =====================================================
    // GET MOST RECENT FINAL HANDOVER
    //
    // Used to identify declared shortages.
    //
    // Subsequent receipts may reduce the outstanding
    // shortage without editing the original receipt.
    //
    // The service must not simply sum every historical
    // shortage_amount.
    // =====================================================

    public Optional<CashSettlementResponse>
            findLatestFinalHandover(

                    LocalDate businessDate,

                    String sourceType,

                    Long outletId,

                    Long vehicleId,

                    Long collectorUserId

            ) {

        validateSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        String sql =

                SETTLEMENT_SELECT_SQL

                + """

                WHERE s.business_date = CAST(? AS date)

                  AND s.source_type = ?

                  AND s.outlet_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.vehicle_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.collector_user_id = ?

                  AND s.final_handover = TRUE

                  AND s.status <> 'VOIDED'

                ORDER BY

                    s.received_at DESC,

                    s.id DESC

                LIMIT 1

                """;

        List<CashSettlementResponse> rows = jdbc.query(

                sql,

                SETTLEMENT_MAPPER,

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        return rows.stream().findFirst();
    }

    // =====================================================
    // GET ALLOCATED CASH AFTER A SELECTED RECEIPT
    //
    // Used when reconciling a previously declared
    // final shortage.
    //
    // Example:
    //
    // Original shortage = Rs. 100.
    //
    // Another Rs. 60 is subsequently allocated.
    //
    // Remaining unresolved shortage = Rs. 40.
    //
    // New customer collections must be considered
    // separately by the service.
    // =====================================================

    public BigDecimal getAllocatedAmountAfterSettlement(

            CashSettlementResponse settlement

    ) {

        if (settlement == null) {

            throw new IllegalArgumentException(

                    "Previous settlement is required."

            );
        }

        String sql = """

                SELECT COALESCE(

                    SUM(s.allocated_amount),

                    0

                )

                FROM public.daily_cash_settlements s

                WHERE s.business_date = CAST(? AS date)

                  AND s.source_type = ?

                  AND s.outlet_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.vehicle_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND s.collector_user_id = ?

                  AND s.status <> 'VOIDED'

                  AND (

                      s.received_at,

                      s.id

                  ) > (

                      CAST(? AS timestamptz),

                      CAST(? AS bigint)

                  )

                """;

        BigDecimal amount = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                settlement.businessDate(),

                settlement.sourceType(),

                settlement.outletId(),

                settlement.vehicleId(),

                settlement.collectorUserId(),

                settlement.receivedAt(),

                settlement.id()
        );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // LOCK ORIGINAL COLLECTIONS REFERENCED BY SETTLEMENT
    //
    // Used during audited reversal.
    //
    // Locks the original collection even if it is no
    // longer CONFIRMED or PAID.
    //
    // No payment status is changed.
    // =====================================================

    public void lockSettlementItemCollections(

            Long settlementId

    ) {

        requireWriteTransaction();

        String outletSql = """

                SELECT o.id

                FROM public.outlet_pos_sales o

                WHERE EXISTS (

                    SELECT 1

                    FROM public.cash_settlement_items i

                    WHERE i.settlement_id = ?

                      AND i.outlet_sale_id = o.id

                )

                ORDER BY o.id ASC

                FOR UPDATE OF o

                """;

        jdbc.queryForList(

                outletSql,

                Long.class,

                settlementId
        );

        String vehicleSql = """

                SELECT c.id

                FROM public.sales_cash_collections c

                WHERE EXISTS (

                    SELECT 1

                    FROM public.cash_settlement_items i

                    WHERE i.settlement_id = ?

                      AND i.vehicle_cash_collection_id = c.id

                )

                ORDER BY c.id ASC

                FOR UPDATE OF c

                """;

        jdbc.queryForList(

                vehicleSql,

                Long.class,

                settlementId
        );
    }

    // =====================================================
    // VOID INCORRECT SETTLEMENT
    //
    // Only the settlement status and reversal audit
    // information are updated.
    //
    // Original receipt amounts are retained.
    //
    // Settlement items are retained.
    //
    // Original customer cash collections are retained.
    //
    // The service must acquire:
    //
    // 1. Source advisory lock.
    // 2. Original collection row locks.
    // 3. Settlement receipt row lock.
    //
    // Before calling this method.
    // =====================================================

    public boolean voidSettlement(

            Long settlementId,

            Long voidedBy,

            String reason

    ) {

        requireWriteTransaction();

        if (

                settlementId == null

                || settlementId <= 0

                || voidedBy == null

                || voidedBy <= 0

                || reason == null

                || reason.isBlank()

        ) {

            throw new IllegalArgumentException(

                    "Valid settlement, Administrator and reversal reason are required."

            );
        }

        String sql = """

                UPDATE public.daily_cash_settlements

                SET

                    status = 'VOIDED',

                    voided_by = ?,

                    voided_at = CURRENT_TIMESTAMP,

                    void_reason = ?

                WHERE id = ?

                  AND status <> 'VOIDED'

                """;

        int updated = jdbc.update(

                sql,

                voidedBy,

                reason.trim(),

                settlementId
        );

        if (updated > 1) {

            throw new IllegalStateException(

                    "Unexpected cash settlement reversal result."

            );
        }

        return updated == 1;
    }

    // =====================================================
    // GET COUNT OF ACTIVE SETTLEMENTS
    // =====================================================

    public long countActiveSettlements(

            LocalDate businessDate

    ) {

        String sql = """

                SELECT COUNT(*)

                FROM public.daily_cash_settlements

                WHERE business_date = CAST(? AS date)

                  AND status <> 'VOIDED'

                """;

        Long count = jdbc.queryForObject(

                sql,

                Long.class,

                businessDate
        );

        return count == null ? 0L : count;
    }

    // =====================================================
    // GET TOTAL RECEIVED CASH FOR ORIGINAL BUSINESS DATE
    //
    // Uses original collection business date.
    //
    // Excludes voided receipts.
    // Includes excess physical cash.
    // =====================================================

    public BigDecimal getTotalReceivedAmount(

            LocalDate businessDate

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(received_amount),

                    0

                )

                FROM public.daily_cash_settlements

                WHERE business_date = CAST(? AS date)

                  AND status <> 'VOIDED'

                """;

        BigDecimal amount = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                businessDate
        );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // GET TOTAL EXCESS PHYSICAL CASH
    //
    // Excess is not used to settle another collector's
    // outstanding customer cash.
    // =====================================================

    public BigDecimal getTotalExcessAmount(

            LocalDate businessDate

    ) {

        String sql = """

                SELECT COALESCE(

                    SUM(excess_amount),

                    0

                )

                FROM public.daily_cash_settlements

                WHERE business_date = CAST(? AS date)

                  AND status <> 'VOIDED'

                """;

        BigDecimal amount = jdbc.queryForObject(

                sql,

                BigDecimal.class,

                businessDate
        );

        return amount == null

                ? BigDecimal.ZERO

                : amount;
    }

    // =====================================================
    // CHECK FOR INVALID OR CHANGED SOURCE ALLOCATIONS
    //
    // Detects active settlements whose original customer
    // collections have subsequently changed.
    //
    // This prevents a removed or voided original cash
    // collection from silently disappearing from
    // settlement reconciliation.
    // =====================================================

    public List<Long> findInvalidSettlementIds(

            LocalDate businessDate

    ) {

        String sql = """

                SELECT DISTINCT s.id

                FROM public.daily_cash_settlements s

                JOIN public.cash_settlement_items i

                    ON i.settlement_id = s.id

                LEFT JOIN public.v_admin_cash_collections c

                    ON c.source_type =
                        i.collection_source_type

                   AND c.collection_id =

                       CASE

                           WHEN i.collection_source_type =
                               'OUTLET'

                               THEN i.outlet_sale_id

                           ELSE
                               i.vehicle_cash_collection_id

                       END

                   AND c.collection_status = 'CONFIRMED'

                WHERE s.business_date = CAST(? AS date)

                  AND s.status <> 'VOIDED'

                  AND (

                      c.collection_id IS NULL

                      OR c.business_date

                          IS DISTINCT FROM s.business_date

                      OR c.source_type

                          IS DISTINCT FROM s.source_type

                      OR c.outlet_id

                          IS DISTINCT FROM s.outlet_id

                      OR c.vehicle_id

                          IS DISTINCT FROM s.vehicle_id

                      OR c.collected_by

                          IS DISTINCT FROM s.collector_user_id

                      OR c.amount

                          IS DISTINCT FROM
                              i.original_collection_amount

                      OR (

                          c.source_type = 'OUTLET'

                          AND c.reference_type

                              IS DISTINCT FROM 'OUTLET_SALE'

                      )

                      OR (

                          c.source_type = 'VEHICLE'

                          AND (

                              c.reference_type IS NULL

                              OR c.reference_type NOT IN (

                                  'DIRECT_BILL',

                                  'WHOLESALE_ORDER'

                              )

                          )

                      )

                  )

                UNION

                SELECT s.id

                FROM public.daily_cash_settlements s

                LEFT JOIN public.cash_settlement_items i

                    ON i.settlement_id = s.id

                WHERE s.business_date = CAST(? AS date)

                  AND s.status <> 'VOIDED'

                GROUP BY

                    s.id,

                    s.allocated_amount

                HAVING COALESCE(

                    SUM(i.allocated_amount),

                    0

                ) <> s.allocated_amount

                ORDER BY id ASC

                """;

        return jdbc.queryForList(

                sql,

                Long.class,

                businessDate,

                businessDate
        );
    }
}