package com.seventeen.project.repository;

import com.seventeen.project.dto.AdminSalesSummaryResponse;
import com.seventeen.project.dto.DailySalesResponse;
import com.seventeen.project.dto.HourlyCashCollectionResponse;
import com.seventeen.project.dto.OutletSalesSummaryResponse;
import com.seventeen.project.dto.VehicleSalesSummaryResponse;
import com.seventeen.project.dto.CashCollectionResponse;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class AdminSalesMonitoringRepository {

    private final JdbcTemplate jdbc;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency preserved.
    // =====================================================

    public AdminSalesMonitoringRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // COMMON SALES REPORTING DATA SOURCE
    //
    // Existing sales sources:
    //
    // 1. Outlet retail sales.
    // 2. Direct vehicle sales.
    // 3. Completed wholesale deliveries.
    //
    // Wholesale sales are recognized on their delivery
    // completion date.
    //
    // Existing sales reporting logic preserved.
    // =====================================================

    private static final String SALES_SOURCE_CTES = """

            latest_assignments AS (

                SELECT DISTINCT ON (
                    wholesale_order_id
                )

                    id,
                    wholesale_order_id,
                    vehicle_id,
                    status,
                    delivered_at

                FROM public.vehicle_delivery_assignments

                ORDER BY
                    wholesale_order_id,
                    id DESC

            ),

            sales_transactions AS (

                -- SOURCE 1: OUTLET RETAIL SALES

                SELECT

                    'OUTLET'::text AS source_type,

                    s.transaction_id,

                    s.outlet_id,

                    NULL::bigint AS vehicle_id,

                    s.sale_amount::numeric AS sale_amount,

                    s.business_date

                FROM public.v_admin_sales_transactions s

                WHERE s.source_type = 'OUTLET'

                UNION ALL

                -- SOURCE 2: DIRECT VEHICLE SALES

                SELECT

                    'VEHICLE'::text AS source_type,

                    b.id AS transaction_id,

                    NULL::bigint AS outlet_id,

                    b.vehicle_id,

                    b.total_amount::numeric AS sale_amount,

                    (
                        b.created_at
                        AT TIME ZONE 'Asia/Colombo'
                    )::date AS business_date

                FROM public.sales_bills b

                JOIN public.delivery_vehicles v

                    ON v.id = b.vehicle_id

                UNION ALL

                -- SOURCE 3: COMPLETED WHOLESALE SALES

                SELECT

                    'VEHICLE'::text AS source_type,

                    o.id AS transaction_id,

                    NULL::bigint AS outlet_id,

                    a.vehicle_id,

                    COALESCE(
                        o.final_total,
                        o.total_amount
                    )::numeric AS sale_amount,

                    a.delivered_at::date AS business_date

                FROM public.wholesale_orders o

                JOIN latest_assignments a

                    ON a.wholesale_order_id = o.id

                JOIN public.delivery_vehicles v

                    ON v.id = a.vehicle_id

                WHERE a.status = 'DELIVERED'

                  AND a.delivered_at IS NOT NULL

            )

            """;

    // =====================================================
    // COMMON CONFIRMED CASH COLLECTION SOURCE
    //
    // Existing reporting view:
    //
    // public.v_admin_cash_collections
    //
    // Supported sources:
    //
    // OUTLET  / OUTLET_SALE
    // VEHICLE / DIRECT_BILL
    // VEHICLE / WHOLESALE_ORDER
    //
    // Only confirmed physical customer cash is included.
    //
    // Bank transfers and cheques are excluded.
    //
    // Do not separately sum wholesale_payment_records
    // because wholesale cash already exists in
    // sales_cash_collections.
    //
    // IMPORTANT:
    //
    // CONFIRMED means cash collected from the customer.
    //
    // It does NOT mean cash physically handed over
    // to the Administrator.
    //
    // Original reporting logic remains unchanged.
    // =====================================================

    private static final String CASH_SOURCE_CTE = """

            confirmed_cash_collections AS (

                SELECT

                    c.source_type,

                    c.collection_id,

                    c.receipt_key,

                    c.reference_type,

                    c.reference_id,

                    c.outlet_id,

                    c.vehicle_id,

                    c.source_name,

                    c.collected_by,

                    c.collected_by_name,

                    c.amount,

                    c.collection_status,

                    c.collected_at,

                    c.business_date

                FROM public.v_admin_cash_collections c

                WHERE c.collection_status = 'CONFIRMED'

                  AND (

                      (

                          c.source_type = 'OUTLET'

                          AND c.reference_type = 'OUTLET_SALE'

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

            )

            """;

    // =====================================================
    // NEW: CASH SETTLEMENT DATA SOURCE
    //
    // Reuses the existing confirmed cash reporting source.
    //
    // Only positive cash amounts are eligible for allocation
    // to physical cash handover receipts.
    //
    // Original collection IDs and collector IDs are preserved.
    //
    // This CTE is used exclusively by the new settlement
    // retrieval methods.
    //
    // Existing Sales Monitoring queries are unaffected.
    // =====================================================

    private static final String CASH_SETTLEMENT_SOURCE_CTE = """

            settlement_cash_collections AS (

                SELECT

                    c.source_type,

                    c.collection_id,

                    c.receipt_key,

                    c.reference_type,

                    c.reference_id,

                    c.outlet_id,

                    c.vehicle_id,

                    c.source_name,

                    c.collected_by,

                    c.collected_by_name,

                    c.amount,

                    c.collection_status,

                    c.collected_at,

                    c.business_date

                FROM confirmed_cash_collections c

                WHERE c.amount > 0

            )

            """;

    // =====================================================
    // NEW: CASH SETTLEMENT SOURCE RESPONSE
    //
    // Temporary repository-level record used by the upcoming
    // AdminCashSettlementService.
    //
    // No existing DTO constructors are changed.
    //
    // OUTLET:
    // outletId is populated.
    //
    // VEHICLE:
    // vehicleId is populated.
    //
    // collectorUserId identifies the original cash collector.
    //
    // expectedCashAmount represents gross confirmed cash,
    // before deducting any physical cash handovers.
    //
    // This is not an outstanding balance.
    //
    // settlementEligible becomes false when the original
    // source or collector information is incomplete.
    // =====================================================

    public record CashSettlementSource(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            String sourceName,

            Long collectorUserId,

            String collectorName,

            String collectorRole,

            BigDecimal expectedCashAmount,

            long cashTransactionCount,

            OffsetDateTime firstCollectedAt,

            OffsetDateTime lastCollectedAt,

            boolean settlementEligible

    ) {
    }

    // =====================================================
    // COMMON DAILY SALES AGGREGATION
    //
    // Existing sales calculations preserved.
    //
    // Sales and cash collections are independent metrics.
    // =====================================================

    private static final String DAILY_SALES_CTE = """

            daily_sales AS (

                SELECT

                    s.business_date,

                    COALESCE(

                        SUM(s.sale_amount) FILTER (

                            WHERE s.source_type = 'OUTLET'

                        ),

                        0

                    ) AS outlet_sales,

                    COALESCE(

                        SUM(s.sale_amount) FILTER (

                            WHERE s.source_type = 'VEHICLE'

                        ),

                        0

                    ) AS vehicle_sales,

                    COALESCE(

                        SUM(s.sale_amount),

                        0

                    ) AS total_sales,

                    COUNT(*) FILTER (

                        WHERE s.source_type = 'OUTLET'

                    ) AS outlet_transaction_count,

                    COUNT(*) FILTER (

                        WHERE s.source_type = 'VEHICLE'

                    ) AS vehicle_transaction_count,

                    COUNT(*) AS total_transaction_count

                FROM sales_transactions s

                CROSS JOIN parameters p

                WHERE s.business_date BETWEEN

                    p.from_date AND p.to_date

                GROUP BY s.business_date

            )

            """;

    // =====================================================
    // COMMON DAILY CASH AGGREGATION
    //
    // Existing customer cash collection calculations
    // remain unchanged.
    //
    // Physical Admin cash receipts must not be added
    // to these totals.
    // =====================================================

    private static final String DAILY_CASH_CTE = """

            daily_cash AS (

                SELECT

                    c.business_date,

                    COALESCE(

                        SUM(c.amount) FILTER (

                            WHERE c.source_type = 'OUTLET'

                        ),

                        0

                    ) AS outlet_cash_collected,

                    COALESCE(

                        SUM(c.amount) FILTER (

                            WHERE c.source_type = 'VEHICLE'

                        ),

                        0

                    ) AS vehicle_cash_collected,

                    COALESCE(

                        SUM(c.amount),

                        0

                    ) AS total_cash_collected,

                    COUNT(*) FILTER (

                        WHERE c.source_type = 'OUTLET'

                    ) AS outlet_cash_transaction_count,

                    COUNT(*) FILTER (

                        WHERE c.source_type = 'VEHICLE'

                    ) AS vehicle_cash_transaction_count,

                    COUNT(*) AS total_cash_transaction_count

                FROM confirmed_cash_collections c

                CROSS JOIN parameters p

                WHERE c.business_date BETWEEN

                    p.from_date AND p.to_date

                GROUP BY c.business_date

            )

            """;

    // =====================================================
    // COMMON DAILY SUMMARY QUERY
    //
    // Existing DTO structures and reporting fields
    // remain unchanged.
    //
    // Sales and cash are aggregated independently.
    //
    // Cash settlement records are not included in
    // customer cash collection totals.
    // =====================================================

    private static final String DAILY_SUMMARY_SQL = """

            WITH parameters AS (

                SELECT

                    CAST(? AS date) AS from_date,

                    CAST(? AS date) AS to_date

            ),

            date_range AS (

                SELECT

                    p.from_date + g.day_offset

                        AS business_date

                FROM parameters p

                CROSS JOIN LATERAL generate_series(

                    0,

                    p.to_date - p.from_date

                ) AS g(day_offset)

            ),

            """

            + SALES_SOURCE_CTES

            + ",\n"

            + CASH_SOURCE_CTE

            + ",\n"

            + DAILY_SALES_CTE

            + ",\n"

            + DAILY_CASH_CTE

            + "\n"

            + """

            SELECT

                d.business_date,

                COALESCE(

                    s.outlet_sales,

                    0

                ) AS outlet_sales,

                COALESCE(

                    s.vehicle_sales,

                    0

                ) AS vehicle_sales,

                COALESCE(

                    s.total_sales,

                    0

                ) AS total_sales,

                COALESCE(

                    c.outlet_cash_collected,

                    0

                ) AS outlet_cash_collected,

                COALESCE(

                    c.vehicle_cash_collected,

                    0

                ) AS vehicle_cash_collected,

                COALESCE(

                    c.total_cash_collected,

                    0

                ) AS total_cash_collected,

                COALESCE(

                    s.outlet_transaction_count,

                    0

                ) AS outlet_transaction_count,

                COALESCE(

                    s.vehicle_transaction_count,

                    0

                ) AS vehicle_transaction_count,

                COALESCE(

                    s.total_transaction_count,

                    0

                ) AS total_transaction_count,

                COALESCE(

                    c.outlet_cash_transaction_count,

                    0

                ) AS outlet_cash_transaction_count,

                COALESCE(

                    c.vehicle_cash_transaction_count,

                    0

                ) AS vehicle_cash_transaction_count,

                COALESCE(

                    c.total_cash_transaction_count,

                    0

                ) AS total_cash_transaction_count

            FROM date_range d

            LEFT JOIN daily_sales s

                ON s.business_date = d.business_date

            LEFT JOIN daily_cash c

                ON c.business_date = d.business_date

            ORDER BY d.business_date ASC

            """;

    // =====================================================
    // GET CURRENT BUSINESS DATE
    //
    // Existing functionality preserved.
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
    // GET DASHBOARD GENERATION TIMESTAMP
    //
    // Existing functionality preserved.
    // =====================================================

    public OffsetDateTime getGeneratedAt() {

        String sql = """

                SELECT CURRENT_TIMESTAMP

                """;

        return jdbc.queryForObject(

                sql,

                (rs, rowNum) ->

                        rs.getObject(

                                1,

                                OffsetDateTime.class
                        )
        );
    }

    // =====================================================
    // HELPER: READ MONEY SAFELY
    //
    // Use BigDecimal for financial calculations.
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

    // =====================================================
    // HELPER: READ NULLABLE LONG
    // =====================================================

    private static Long nullableLong(

            ResultSet rs,

            String column

    ) throws SQLException {

        return rs.getObject(

                column,

                Long.class
        );
    }

    // =====================================================
    // EXISTING SELECTED DAY SALES SUMMARY ROW MAPPER
    //
    // DTO constructor preserved.
    // =====================================================

    private static final RowMapper<AdminSalesSummaryResponse>
            SUMMARY_MAPPER = (rs, rowNum) ->

            new AdminSalesSummaryResponse(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    money(rs, "outlet_sales"),

                    money(rs, "vehicle_sales"),

                    money(rs, "total_sales"),

                    money(rs, "outlet_cash_collected"),

                    money(rs, "vehicle_cash_collected"),

                    money(rs, "total_cash_collected"),

                    rs.getLong(

                            "outlet_transaction_count"
                    ),

                    rs.getLong(

                            "vehicle_transaction_count"
                    ),

                    rs.getLong(

                            "total_transaction_count"
                    ),

                    rs.getLong(

                            "outlet_cash_transaction_count"
                    ),

                    rs.getLong(

                            "vehicle_cash_transaction_count"
                    ),

                    rs.getLong(

                            "total_cash_transaction_count"
                    )
            );

    // =====================================================
    // EXISTING DAILY SALES ROW MAPPER
    // =====================================================

    private static final RowMapper<DailySalesResponse>
            DAILY_SALES_MAPPER = (rs, rowNum) ->

            new DailySalesResponse(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    money(rs, "outlet_sales"),

                    money(rs, "vehicle_sales"),

                    money(rs, "total_sales"),

                    money(rs, "outlet_cash_collected"),

                    money(rs, "vehicle_cash_collected"),

                    money(rs, "total_cash_collected"),

                    rs.getLong(

                            "outlet_transaction_count"
                    ),

                    rs.getLong(

                            "vehicle_transaction_count"
                    ),

                    rs.getLong(

                            "total_transaction_count"
                    ),

                    rs.getLong(

                            "outlet_cash_transaction_count"
                    ),

                    rs.getLong(

                            "vehicle_cash_transaction_count"
                    ),

                    rs.getLong(

                            "total_cash_transaction_count"
                    )
            );

    // =====================================================
    // EXISTING HOURLY CASH COLLECTION ROW MAPPER
    // =====================================================

    private static final RowMapper<HourlyCashCollectionResponse>
            HOURLY_CASH_MAPPER = (rs, rowNum) ->

            new HourlyCashCollectionResponse(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    rs.getInt("hour"),

                    rs.getString("hour_label"),

                    money(

                            rs,

                            "outlet_cash_collected"
                    ),

                    money(

                            rs,

                            "vehicle_cash_collected"
                    ),

                    money(

                            rs,

                            "total_cash_collected"
                    ),

                    rs.getLong(

                            "outlet_cash_transaction_count"
                    ),

                    rs.getLong(

                            "vehicle_cash_transaction_count"
                    ),

                    rs.getLong(

                            "total_cash_transaction_count"
                    )
            );

    // =====================================================
    // EXISTING OUTLET SALES ROW MAPPER
    // =====================================================

    private static final RowMapper<OutletSalesSummaryResponse>
            OUTLET_SALES_MAPPER = (rs, rowNum) ->

            new OutletSalesSummaryResponse(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    nullableLong(

                            rs,

                            "outlet_id"
                    ),

                    rs.getString(

                            "outlet_name"
                    ),

                    rs.getBoolean(

                            "active"
                    ),

                    money(

                            rs,

                            "total_sales"
                    ),

                    money(

                            rs,

                            "total_cash_collected"
                    ),

                    rs.getLong(

                            "sales_transaction_count"
                    ),

                    rs.getLong(

                            "cash_transaction_count"
                    )
            );

    // =====================================================
    // EXISTING VEHICLE SALES ROW MAPPER
    // =====================================================

    private static final RowMapper<VehicleSalesSummaryResponse>
            VEHICLE_SALES_MAPPER = (rs, rowNum) ->

            new VehicleSalesSummaryResponse(

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    ),

                    nullableLong(

                            rs,

                            "vehicle_id"
                    ),

                    rs.getString(

                            "vehicle_number"
                    ),

                    rs.getString(

                            "vehicle_status"
                    ),

                    money(

                            rs,

                            "total_sales"
                    ),

                    money(

                            rs,

                            "total_cash_collected"
                    ),

                    rs.getLong(

                            "sales_transaction_count"
                    ),

                    rs.getLong(

                            "cash_transaction_count"
                    )
            );

    // =====================================================
    // EXISTING CASH COLLECTION ROW MAPPER
    //
    // Reused by the new settlement methods.
    //
    // Existing CashCollectionResponse constructor
    // remains unchanged.
    // =====================================================

    private static final RowMapper<CashCollectionResponse>
            CASH_COLLECTION_MAPPER = (rs, rowNum) ->

            new CashCollectionResponse(

                    rs.getString(

                            "source_type"
                    ),

                    nullableLong(

                            rs,

                            "collection_id"
                    ),

                    rs.getObject(

                            "receipt_key",

                            UUID.class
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

                            "collected_by"
                    ),

                    rs.getString(

                            "collected_by_name"
                    ),

                    money(

                            rs,

                            "amount"
                    ),

                    rs.getString(

                            "collection_status"
                    ),

                    rs.getObject(

                            "collected_at",

                            OffsetDateTime.class
                    ),

                    rs.getObject(

                            "business_date",

                            LocalDate.class
                    )
            );

    // =====================================================
    // NEW: CASH SETTLEMENT SOURCE ROW MAPPER
    //
    // Does not modify existing reporting DTOs.
    // =====================================================

    private static final RowMapper<CashSettlementSource>
            CASH_SETTLEMENT_SOURCE_MAPPER = (rs, rowNum) ->

            new CashSettlementSource(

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

                            "expected_cash_amount"
                    ),

                    rs.getLong(

                            "cash_transaction_count"
                    ),

                    rs.getObject(

                            "first_collected_at",

                            OffsetDateTime.class
                    ),

                    rs.getObject(

                            "last_collected_at",

                            OffsetDateTime.class
                    ),

                    rs.getBoolean(

                            "settlement_eligible"
                    )
            );

    // =====================================================
    // EXISTING: GET SELECTED DAY SALES SUMMARY
    //
    // No changes to existing cash and sales calculations.
    // =====================================================

    public AdminSalesSummaryResponse getSalesSummary(

            LocalDate businessDate

    ) {

        return jdbc.queryForObject(

                DAILY_SUMMARY_SQL,

                SUMMARY_MAPPER,

                businessDate,

                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET DAILY SALES AND CASH COLLECTIONS
    // =====================================================

    public List<DailySalesResponse> getDailySales(

            LocalDate fromDate,

            LocalDate toDate

    ) {

        return jdbc.query(

                DAILY_SUMMARY_SQL,

                DAILY_SALES_MAPPER,

                fromDate,

                toDate
        );
    }

    // =====================================================
    // EXISTING: GET HOURLY CASH COLLECTIONS
    //
    // All 24 hourly reporting periods are returned.
    //
    // Asia/Colombo business time preserved.
    // =====================================================

    public List<HourlyCashCollectionResponse>
            getHourlyCashCollections(

                    LocalDate businessDate

            ) {

        String sql = """

                WITH selected_date AS (

                    SELECT CAST(? AS date)

                        AS business_date

                ),

                hour_range AS (

                    SELECT generate_series(

                        0,

                        23

                    ) AS hour

                ),

                """

                + CASH_SOURCE_CTE

                + ",\n"

                + """

                hourly_cash AS (

                    SELECT

                        EXTRACT(

                            HOUR FROM (

                                c.collected_at

                                AT TIME ZONE 'Asia/Colombo'

                            )

                        )::integer AS hour,

                        COALESCE(

                            SUM(c.amount) FILTER (

                                WHERE c.source_type = 'OUTLET'

                            ),

                            0

                        ) AS outlet_cash_collected,

                        COALESCE(

                            SUM(c.amount) FILTER (

                                WHERE c.source_type = 'VEHICLE'

                            ),

                            0

                        ) AS vehicle_cash_collected,

                        COALESCE(

                            SUM(c.amount),

                            0

                        ) AS total_cash_collected,

                        COUNT(*) FILTER (

                            WHERE c.source_type = 'OUTLET'

                        ) AS outlet_cash_transaction_count,

                        COUNT(*) FILTER (

                            WHERE c.source_type = 'VEHICLE'

                        ) AS vehicle_cash_transaction_count,

                        COUNT(*)

                            AS total_cash_transaction_count

                    FROM confirmed_cash_collections c

                    CROSS JOIN selected_date d

                    WHERE c.collected_at >= (

                        d.business_date::timestamp

                        AT TIME ZONE 'Asia/Colombo'

                    )

                    AND c.collected_at < (

                        (d.business_date + 1)::timestamp

                        AT TIME ZONE 'Asia/Colombo'

                    )

                    GROUP BY 1

                )

                SELECT

                    d.business_date,

                    h.hour,

                    LPAD(

                        h.hour::text,

                        2,

                        '0'

                    ) || ':00' AS hour_label,

                    COALESCE(

                        c.outlet_cash_collected,

                        0

                    ) AS outlet_cash_collected,

                    COALESCE(

                        c.vehicle_cash_collected,

                        0

                    ) AS vehicle_cash_collected,

                    COALESCE(

                        c.total_cash_collected,

                        0

                    ) AS total_cash_collected,

                    COALESCE(

                        c.outlet_cash_transaction_count,

                        0

                    ) AS outlet_cash_transaction_count,

                    COALESCE(

                        c.vehicle_cash_transaction_count,

                        0

                    ) AS vehicle_cash_transaction_count,

                    COALESCE(

                        c.total_cash_transaction_count,

                        0

                    ) AS total_cash_transaction_count

                FROM hour_range h

                CROSS JOIN selected_date d

                LEFT JOIN hourly_cash c

                    ON c.hour = h.hour

                ORDER BY h.hour ASC

                """;

        return jdbc.query(

                sql,

                HOURLY_CASH_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET INDIVIDUAL OUTLET SALES
    //
    // All registered outlets remain visible.
    //
    // Existing sales and cash reporting preserved.
    // =====================================================

    public List<OutletSalesSummaryResponse>
            getOutletSalesSummary(

                    LocalDate businessDate

            ) {

        String sql = """

                WITH selected_date AS (

                    SELECT CAST(? AS date)

                        AS business_date

                ),

                """

                + SALES_SOURCE_CTES

                + ",\n"

                + CASH_SOURCE_CTE

                + ",\n"

                + """

                outlet_sales AS (

                    SELECT

                        s.outlet_id,

                        COALESCE(

                            SUM(s.sale_amount),

                            0

                        ) AS total_sales,

                        COUNT(*)

                            AS sales_transaction_count

                    FROM sales_transactions s

                    CROSS JOIN selected_date d

                    WHERE s.source_type = 'OUTLET'

                      AND s.business_date = d.business_date

                    GROUP BY s.outlet_id

                ),

                outlet_cash AS (

                    SELECT

                        c.outlet_id,

                        COALESCE(

                            SUM(c.amount),

                            0

                        ) AS total_cash_collected,

                        COUNT(*)

                            AS cash_transaction_count

                    FROM confirmed_cash_collections c

                    CROSS JOIN selected_date d

                    WHERE c.source_type = 'OUTLET'

                      AND c.business_date = d.business_date

                    GROUP BY c.outlet_id

                )

                SELECT

                    d.business_date,

                    o.id AS outlet_id,

                    o.outlet_name,

                    o.active,

                    COALESCE(

                        s.total_sales,

                        0

                    ) AS total_sales,

                    COALESCE(

                        c.total_cash_collected,

                        0

                    ) AS total_cash_collected,

                    COALESCE(

                        s.sales_transaction_count,

                        0

                    ) AS sales_transaction_count,

                    COALESCE(

                        c.cash_transaction_count,

                        0

                    ) AS cash_transaction_count

                FROM public.outlet_pos_locations o

                CROSS JOIN selected_date d

                LEFT JOIN outlet_sales s

                    ON s.outlet_id = o.id

                LEFT JOIN outlet_cash c

                    ON c.outlet_id = o.id

                ORDER BY

                    total_sales DESC,

                    total_cash_collected DESC,

                    o.outlet_name ASC,

                    o.id ASC

                """;

        return jdbc.query(

                sql,

                OUTLET_SALES_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET INDIVIDUAL VEHICLE SALES
    //
    // Direct bills and completed wholesale sales.
    //
    // Original reporting functionality preserved.
    // =====================================================

    public List<VehicleSalesSummaryResponse>
            getVehicleSalesSummary(

                    LocalDate businessDate

            ) {

        String sql = """

                WITH selected_date AS (

                    SELECT CAST(? AS date)

                        AS business_date

                ),

                """

                + SALES_SOURCE_CTES

                + ",\n"

                + CASH_SOURCE_CTE

                + ",\n"

                + """

                vehicle_sales AS (

                    SELECT

                        s.vehicle_id,

                        COALESCE(

                            SUM(s.sale_amount),

                            0

                        ) AS total_sales,

                        COUNT(*)

                            AS sales_transaction_count

                    FROM sales_transactions s

                    CROSS JOIN selected_date d

                    WHERE s.source_type = 'VEHICLE'

                      AND s.business_date = d.business_date

                    GROUP BY s.vehicle_id

                ),

                vehicle_cash AS (

                    SELECT

                        c.vehicle_id,

                        COALESCE(

                            SUM(c.amount),

                            0

                        ) AS total_cash_collected,

                        COUNT(*)

                            AS cash_transaction_count

                    FROM confirmed_cash_collections c

                    CROSS JOIN selected_date d

                    WHERE c.source_type = 'VEHICLE'

                      AND c.business_date = d.business_date

                    GROUP BY c.vehicle_id

                )

                SELECT

                    d.business_date,

                    v.id AS vehicle_id,

                    v.vehicle_number,

                    v.status AS vehicle_status,

                    COALESCE(

                        s.total_sales,

                        0

                    ) AS total_sales,

                    COALESCE(

                        c.total_cash_collected,

                        0

                    ) AS total_cash_collected,

                    COALESCE(

                        s.sales_transaction_count,

                        0

                    ) AS sales_transaction_count,

                    COALESCE(

                        c.cash_transaction_count,

                        0

                    ) AS cash_transaction_count

                FROM public.delivery_vehicles v

                CROSS JOIN selected_date d

                LEFT JOIN vehicle_sales s

                    ON s.vehicle_id = v.id

                LEFT JOIN vehicle_cash c

                    ON c.vehicle_id = v.id

                ORDER BY

                    total_sales DESC,

                    total_cash_collected DESC,

                    v.vehicle_number ASC,

                    v.id ASC

                """;

        return jdbc.query(

                sql,

                VEHICLE_SALES_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET RECENT CASH COLLECTIONS
    //
    // Existing selected-date and limit functionality
    // remains unchanged.
    //
    // This method is for Sales Monitoring display only.
    //
    // Do not use its limited result list to calculate
    // end-of-day cash settlement amounts.
    // =====================================================

    public List<CashCollectionResponse>
            getRecentCashCollections(

                    LocalDate businessDate,

                    int limit

            ) {

        String sql = """

                WITH selected_date AS (

                    SELECT CAST(? AS date)

                        AS business_date

                ),

                """

                + CASH_SOURCE_CTE

                + "\n"

                + """

                SELECT

                    c.source_type,

                    c.collection_id,

                    c.receipt_key,

                    c.reference_type,

                    c.reference_id,

                    c.outlet_id,

                    c.vehicle_id,

                    c.source_name,

                    c.collected_by,

                    c.collected_by_name,

                    c.amount,

                    c.collection_status,

                    c.collected_at,

                    c.business_date

                FROM confirmed_cash_collections c

                CROSS JOIN selected_date d

                WHERE c.collected_at >= (

                    d.business_date::timestamp

                    AT TIME ZONE 'Asia/Colombo'

                )

                AND c.collected_at < (

                    (d.business_date + 1)::timestamp

                    AT TIME ZONE 'Asia/Colombo'

                )

                ORDER BY

                    c.collected_at DESC,

                    c.source_type ASC,

                    c.collection_id DESC

                LIMIT ?

                """;

        return jdbc.query(

                sql,

                CASH_COLLECTION_MAPPER,

                businessDate,

                limit
        );
    }

    // =====================================================
    // NEW: VALIDATE CASH SETTLEMENT BUSINESS DATE
    //
    // Validation is used exclusively by the new
    // settlement retrieval methods.
    //
    // Existing reporting methods are unaffected.
    //
    // Future business dates are not allowed.
    // Historical dates remain supported.
    // =====================================================

    private void validateSettlementBusinessDate(

            LocalDate businessDate

    ) {

        if (businessDate == null) {

            throw new IllegalArgumentException(

                    "Cash settlement business date is required."
            );
        }

        LocalDate currentBusinessDate =
                getCurrentBusinessDate();

        if (currentBusinessDate == null) {

            throw new IllegalStateException(

                    "Unable to determine the current business date."
            );
        }

        if (businessDate.isAfter(currentBusinessDate)) {

            throw new IllegalArgumentException(

                    "Cash settlement cannot use a future business date."
            );
        }
    }

    // =====================================================
    // NEW: GET ALL CASH COLLECTIONS FOR SETTLEMENT
    //
    // Unlike getRecentCashCollections(), this method
    // does not apply a transaction limit.
    //
    // All positive, confirmed customer cash collections
    // for the selected business date are returned.
    //
    // Each record retains its original collection ID.
    //
    // Collection identity:
    //
    // source_type + collection_id
    //
    // OUTLET collection IDs and VEHICLE collection IDs
    // originate from different underlying tables.
    //
    // No cash receipt is created by this method.
    //
    // Already settled collections may still be returned.
    // Their remaining balances will be calculated by the
    // separate cash settlement repository.
    // =====================================================

    public List<CashCollectionResponse>
            getCashCollectionsForSettlement(

                    LocalDate businessDate

            ) {

        validateSettlementBusinessDate(

                businessDate
        );

        String sql = """

                WITH

                """

                + CASH_SOURCE_CTE

                + ",\n"

                + CASH_SETTLEMENT_SOURCE_CTE

                + "\n"

                + """

                SELECT

                    c.source_type,

                    c.collection_id,

                    c.receipt_key,

                    c.reference_type,

                    c.reference_id,

                    c.outlet_id,

                    c.vehicle_id,

                    c.source_name,

                    c.collected_by,

                    c.collected_by_name,

                    c.amount,

                    c.collection_status,

                    c.collected_at,

                    c.business_date

                FROM settlement_cash_collections c

                WHERE c.business_date = CAST(? AS date)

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

                CASH_COLLECTION_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // NEW: GET CASH SETTLEMENT SOURCES
    //
    // Groups confirmed customer cash by:
    //
    // 1. Business date.
    // 2. Source type.
    // 3. Outlet ID.
    // 4. Vehicle ID.
    // 5. Original collector user ID.
    //
    // IMPORTANT:
    //
    // Two Sales Managers collecting cash using the
    // same vehicle on the same business date must
    // remain separate settlement sources.
    //
    // The actual recorded collector is used.
    //
    // Do not infer the collector from the current
    // vehicle assignment or current active shift.
    //
    // Historical disabled accounts remain visible.
    //
    // Missing collector or source information does
    // not silently remove cash from the report.
    //
    // Such records are marked settlementEligible=false
    // for reconciliation.
    //
    // Expected cash represents total confirmed customer
    // cash before physical handover allocations.
    //
    // Actual received and outstanding cash will be
    // calculated in the separate settlement module.
    // =====================================================

    public List<CashSettlementSource>
            getCashSettlementSources(

                    LocalDate businessDate

            ) {

        validateSettlementBusinessDate(

                businessDate
        );

        String sql = """

                WITH

                """

                + CASH_SOURCE_CTE

                + ",\n"

                + CASH_SETTLEMENT_SOURCE_CTE

                + ",\n"

                + """

                grouped_cash AS (

                    SELECT

                        c.business_date,

                        c.source_type,

                        c.outlet_id,

                        c.vehicle_id,

                        c.collected_by AS collector_user_id,

                        MAX(

                            NULLIF(

                                BTRIM(c.source_name),

                                ''

                            )

                        ) AS recorded_source_name,

                        MAX(

                            NULLIF(

                                BTRIM(c.collected_by_name),

                                ''

                            )

                        ) AS recorded_collector_name,

                        COALESCE(

                            SUM(c.amount),

                            0

                        ) AS expected_cash_amount,

                        COUNT(*)

                            AS cash_transaction_count,

                        MIN(c.collected_at)

                            AS first_collected_at,

                        MAX(c.collected_at)

                            AS last_collected_at,

                        BOOL_AND(

                            c.collection_id IS NOT NULL

                            AND c.collection_id > 0

                            AND c.collected_at IS NOT NULL

                        ) AS collection_records_valid

                    FROM settlement_cash_collections c

                    WHERE c.business_date = CAST(? AS date)

                    GROUP BY

                        c.business_date,

                        c.source_type,

                        c.outlet_id,

                        c.vehicle_id,

                        c.collected_by

                )

                SELECT

                    g.business_date,

                    g.source_type,

                    g.outlet_id,

                    g.vehicle_id,

                    COALESCE(

                        CASE

                            WHEN g.source_type = 'OUTLET'

                                THEN NULLIF(

                                    BTRIM(o.outlet_name),

                                    ''

                                )

                            WHEN g.source_type = 'VEHICLE'

                                THEN NULLIF(

                                    BTRIM(v.vehicle_number),

                                    ''

                                )

                            ELSE NULL

                        END,

                        g.recorded_source_name,

                        CASE

                            WHEN g.source_type = 'OUTLET'

                                THEN CONCAT(

                                    'Outlet #',

                                    COALESCE(

                                        g.outlet_id::text,

                                        'Unknown'

                                    )

                                )

                            WHEN g.source_type = 'VEHICLE'

                                THEN CONCAT(

                                    'Vehicle #',

                                    COALESCE(

                                        g.vehicle_id::text,

                                        'Unknown'

                                    )

                                )

                            ELSE 'Unknown Source'

                        END

                    ) AS source_name,

                    g.collector_user_id,

                    COALESCE(

                        NULLIF(

                            BTRIM(u.full_name),

                            ''

                        ),

                        g.recorded_collector_name,

                        'Unknown Collector'

                    ) AS collector_name,

                    u.role AS collector_role,

                    g.expected_cash_amount,

                    g.cash_transaction_count,

                    g.first_collected_at,

                    g.last_collected_at,

                    CASE

                        WHEN

                            g.collection_records_valid

                            AND g.collector_user_id IS NOT NULL

                            AND g.collector_user_id > 0

                            AND u.id IS NOT NULL

                            AND (

                                (

                                    g.source_type = 'OUTLET'

                                    AND g.outlet_id IS NOT NULL

                                    AND g.outlet_id > 0

                                    AND g.vehicle_id IS NULL

                                    AND o.id IS NOT NULL

                                )

                                OR

                                (

                                    g.source_type = 'VEHICLE'

                                    AND g.vehicle_id IS NOT NULL

                                    AND g.vehicle_id > 0

                                    AND g.outlet_id IS NULL

                                    AND v.id IS NOT NULL

                                )

                            )

                        THEN TRUE

                        ELSE FALSE

                    END AS settlement_eligible

                FROM grouped_cash g

                LEFT JOIN public.outlet_pos_locations o

                    ON g.source_type = 'OUTLET'

                   AND o.id = g.outlet_id

                LEFT JOIN public.delivery_vehicles v

                    ON g.source_type = 'VEHICLE'

                   AND v.id = g.vehicle_id

                LEFT JOIN public.app_users u

                    ON u.id = g.collector_user_id

                ORDER BY

                    g.source_type ASC,

                    source_name ASC,

                    collector_name ASC,

                    g.outlet_id ASC NULLS LAST,

                    g.vehicle_id ASC NULLS LAST,

                    g.collector_user_id ASC NULLS LAST

                """;

        return jdbc.query(

                sql,

                CASH_SETTLEMENT_SOURCE_MAPPER,

                businessDate
        );
    }

    // =====================================================
    // NEW: VALIDATE INDIVIDUAL CASH SETTLEMENT SOURCE
    //
    // A source must represent either:
    //
    // OUTLET + outletId + collectorUserId
    //
    // OR
    //
    // VEHICLE + vehicleId + collectorUserId
    //
    // Never combine outlet and vehicle IDs in
    // one settlement source.
    // =====================================================

    private static void validateSettlementSource(

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {

        if (sourceType == null) {

            throw new IllegalArgumentException(

                    "Cash settlement source type is required."
            );
        }

        if (

                collectorUserId == null

                || collectorUserId <= 0

        ) {

            throw new IllegalArgumentException(

                    "A valid cash collector user ID is required."
            );
        }

        if ("OUTLET".equals(sourceType)) {

            if (

                    outletId == null

                    || outletId <= 0

                    || vehicleId != null

            ) {

                throw new IllegalArgumentException(

                        "Outlet cash settlement requires a valid " +

                        "outlet ID and no vehicle ID."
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

                        "Vehicle cash settlement requires a valid " +

                        "vehicle ID and no outlet ID."
                );
            }

            return;
        }

        throw new IllegalArgumentException(

                "Cash settlement source type must be OUTLET or VEHICLE."
        );
    }

    // =====================================================
    // NEW: GET CASH COLLECTIONS FOR AN INDIVIDUAL SOURCE
    //
    // Used when the Administrator selects a particular
    // outlet or delivery vehicle and responsible collector.
    //
    // Retrieves original customer cash collection records.
    //
    // Examples:
    //
    // OUTLET:
    //
    // businessDate = 2026-12-12
    // sourceType = OUTLET
    // outletId = selected outlet ID
    // vehicleId = null
    // collectorUserId = recorded Outlet Manager ID
    //
    // VEHICLE:
    //
    // businessDate = 2026-12-12
    // sourceType = VEHICLE
    // outletId = null
    // vehicleId = 1
    // collectorUserId = 4
    //
    // No LIMIT is applied.
    //
    // Records are returned in chronological order.
    //
    // This method does not lock or modify source rows.
    //
    // The settlement write service must independently
    // lock and revalidate original cash records before
    // confirming physical cash receipts.
    // =====================================================

    public List<CashCollectionResponse>
            getCashCollectionsForSettlementSource(

                    LocalDate businessDate,

                    String sourceType,

                    Long outletId,

                    Long vehicleId,

                    Long collectorUserId

            ) {

        validateSettlementBusinessDate(

                businessDate
        );

        validateSettlementSource(

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );

        String sql = """

                WITH

                """

                + CASH_SOURCE_CTE

                + ",\n"

                + CASH_SETTLEMENT_SOURCE_CTE

                + "\n"

                + """

                SELECT

                    c.source_type,

                    c.collection_id,

                    c.receipt_key,

                    c.reference_type,

                    c.reference_id,

                    c.outlet_id,

                    c.vehicle_id,

                    c.source_name,

                    c.collected_by,

                    c.collected_by_name,

                    c.amount,

                    c.collection_status,

                    c.collected_at,

                    c.business_date

                FROM settlement_cash_collections c

                WHERE c.business_date = CAST(? AS date)

                  AND c.source_type = CAST(? AS text)

                  AND c.outlet_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND c.vehicle_id

                      IS NOT DISTINCT FROM CAST(? AS bigint)

                  AND c.collected_by = CAST(? AS bigint)

                ORDER BY

                    c.collected_at ASC,

                    c.collection_id ASC

                """;

        return jdbc.query(

                sql,

                CASH_COLLECTION_MAPPER,

                businessDate,

                sourceType,

                outletId,

                vehicleId,

                collectorUserId
        );
    }
}