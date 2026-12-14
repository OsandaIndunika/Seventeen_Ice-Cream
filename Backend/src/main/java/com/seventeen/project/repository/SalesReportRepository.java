package com.seventeen.project.repository;

import com.seventeen.project.dto.SalesReportDto.*;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SalesReportRepository {

    private final JdbcTemplate jdbc;

    private static final ZoneId BUSINESS_ZONE =
        ZoneId.of("Asia/Colombo");

    public SalesReportRepository(
        JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // ==========================================
    // COMMON REPORT PARAMETERS
    //
    // Date filtering uses:
    //
    // start timestamp inclusive
    // end timestamp exclusive
    //
    // Optional vehicleId:
    // null = all authorized historical vehicles.
    // ==========================================

    private record ReportScope(

        long userId,

        OffsetDateTime start,

        OffsetDateTime end,

        Long vehicleId

    ) {}

    private ReportScope scope(
        long userId,
        LocalDate fromDate,
        LocalDate toDate,
        Long vehicleId
    ) {

        return new ReportScope(

            userId,

            fromDate
                .atStartOfDay(BUSINESS_ZONE)
                .toOffsetDateTime(),

            toDate
                .plusDays(1)
                .atStartOfDay(BUSINESS_ZONE)
                .toOffsetDateTime(),

            vehicleId
        );
    }

    // ==========================================
    // SAFE RESULT SET HELPERS
    // ==========================================

    private BigDecimal decimal(
        ResultSet rs,
        String column
    ) throws SQLException {

        BigDecimal value =
            rs.getBigDecimal(column);

        return value == null
            ? BigDecimal.ZERO
            : value;
    }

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

    // ==========================================
    // SET REPORT DATABASE TIME ZONE
    //
    // Must be called inside the report
    // service transaction.
    //
    // Transaction-local setting prevents
    // changing the database server's
    // global time zone.
    //
    // Also supports legacy assignment
    // timestamps stored without a time zone,
    // assuming they represent Sri Lanka time.
    // ==========================================

    public void configureReportTimeZone() {

        jdbc.execute(
            "SET LOCAL TIME ZONE 'Asia/Colombo'"
        );
    }

    // ==========================================
    // 1. FIND AUTHENTICATED SALES MANAGER
    //
    // Account ID is resolved from JWT email.
    //
    // Frontend manager IDs are never trusted.
    // ==========================================

    public List<Long> findSalesManagerIds(
        String email
    ) {

        return jdbc.queryForList(
            """
            SELECT id

            FROM public.app_users

            WHERE LOWER(email) = LOWER(?)

              AND role = 'SALES_MANAGER'

              AND enabled = TRUE
            """,

            Long.class,

            email
        );
    }

    // ==========================================
    // 2. GET AUTHORIZED HISTORICAL VEHICLES
    //
    // A manager may retrieve historical
    // reports even after ending a session.
    //
    // Vehicle selection does not grant
    // access to another manager's invoices.
    // ==========================================

    public List<VehicleOption> getAuthorizedVehicles(
        long userId
    ) {

        return jdbc.query(
            """
            SELECT DISTINCT

                v.id AS vehicle_id,

                v.vehicle_number

            FROM public.delivery_vehicles v

            WHERE EXISTS (

                SELECT 1

                FROM public.vehicle_sales_sessions s

                WHERE s.vehicle_id = v.id

                  AND s.sales_representative_id = ?

            )

            OR EXISTS (

                SELECT 1

                FROM public.sales_bills b

                WHERE b.vehicle_id = v.id

                  AND b.sales_representative_id = ?

            )

            OR EXISTS (

                SELECT 1

                FROM public.sales_cash_collections c

                WHERE c.vehicle_id = v.id

                  AND c.collected_by = ?

                  AND c.status = 'CONFIRMED'

            )

            ORDER BY

                v.vehicle_number,

                v.id
            """,

            (rs, rowNum) ->
                new VehicleOption(

                    rs.getLong("vehicle_id"),

                    rs.getString("vehicle_number")
                ),

            userId,

            userId,

            userId
        );
    }

    // ==========================================
    // COMMON PARAMETERIZED SQL
    //
    // All report queries use the same
    // authenticated manager and date scope.
    // ==========================================

    private static final String REPORT_PARAMETERS =
        """
        WITH report_parameters AS (

            SELECT

                CAST(? AS BIGINT)
                    AS manager_id,

                CAST(? AS TIMESTAMPTZ)
                    AS start_at,

                CAST(? AS TIMESTAMPTZ)
                    AS end_at,

                CAST(? AS BIGINT)
                    AS vehicle_id

        )
        """;

    private Object[] parameters(
        ReportScope scope
    ) {

        return new Object[] {

            scope.userId(),

            scope.start(),

            scope.end(),

            scope.vehicleId()
        };
    }

    // ==========================================
    // COMMON DIRECT INVOICE QUERY
    //
    // owned_bills:
    //
    // Only invoices belonging to the
    // authenticated Sales Manager.
    //
    // period_bills:
    //
    // Invoices created during selected dates.
    //
    // Payment totals are separately aggregated
    // to avoid cash/proof join multiplication.
    //
    // Payment balances are current balances,
    // not historical as-of balances.
    // ==========================================

    private static final String INVOICE_CTES =
        """
        , owned_bills AS (

            SELECT

                b.id,

                b.vehicle_id,

                b.customer_name,

                b.customer_phone,

                b.payment_method,

                b.total_amount,

                b.created_at

            FROM public.sales_bills b

            CROSS JOIN report_parameters r

            WHERE b.sales_representative_id =
                r.manager_id

              AND (

                  r.vehicle_id IS NULL

                  OR b.vehicle_id = r.vehicle_id

              )

        ),

        period_bills AS (

            SELECT b.*

            FROM owned_bills b

            CROSS JOIN report_parameters r

            WHERE b.created_at >= r.start_at

              AND b.created_at < r.end_at

        ),

        cash_totals AS (

            SELECT

                c.source_id AS bill_id,

                COALESCE(
                    SUM(c.amount),
                    0
                ) AS confirmed_cash

            FROM public.sales_cash_collections c

            JOIN period_bills b

              ON b.id = c.source_id

            WHERE c.source_type = 'DIRECT_BILL'

              AND c.status = 'CONFIRMED'

            GROUP BY c.source_id

        ),

        non_cash_totals AS (

            SELECT

                p.bill_id,

                COALESCE(
                    SUM(p.amount),
                    0
                ) AS confirmed_non_cash

            FROM public.sales_bill_payment_proofs p

            JOIN period_bills b

              ON b.id = p.bill_id

            WHERE p.status = 'CONFIRMED'

              AND p.method IN (

                  'BANK_TRANSFER',

                  'CHEQUE'

              )

            GROUP BY p.bill_id

        ),

        invoice_totals AS (

            SELECT

                b.*,

                COALESCE(
                    c.confirmed_cash,
                    0
                ) AS confirmed_cash,

                COALESCE(
                    n.confirmed_non_cash,
                    0
                ) AS confirmed_non_cash,

                (

                    COALESCE(
                        c.confirmed_cash,
                        0
                    )

                    +

                    COALESCE(
                        n.confirmed_non_cash,
                        0
                    )

                ) AS confirmed_paid

            FROM period_bills b

            LEFT JOIN cash_totals c

              ON c.bill_id = b.id

            LEFT JOIN non_cash_totals n

              ON n.bill_id = b.id

        ),

        calculated_invoices AS (

            SELECT

                b.*,

                GREATEST(

                    b.total_amount -
                    b.confirmed_paid,

                    0

                ) AS remaining_balance,

                CASE

                    WHEN b.confirmed_paid
                        >= b.total_amount

                        THEN 'PAID'

                    WHEN b.confirmed_paid > 0

                        THEN 'PARTIAL'

                    ELSE 'PENDING'

                END AS calculated_status

            FROM invoice_totals b

        )
        """;

    // ==========================================
    // COMMON WHOLESALE ATTRIBUTION QUERY
    //
    // IMPORTANT:
    //
    // Vehicle ID alone does not establish
    // historical Sales Manager ownership.
    //
    // A wholesale assignment/delivery event
    // is included only when exactly one
    // historical sales session covers it,
    // and that session belongs to this manager.
    //
    // The latest assignment is used to
    // prevent duplicate wholesale orders
    // after reassignment.
    //
    // Assumes assigned_at, delivered_at,
    // started_at and ended_at represent
    // compatible timestamps.
    //
    // Transaction-local time zone:
    // Asia/Colombo.
    // ==========================================

    private static final String WHOLESALE_CTES =
        """
        , latest_assignments AS (

            SELECT DISTINCT ON (
                a.wholesale_order_id
            )

                a.id,

                a.wholesale_order_id,

                a.vehicle_id,

                a.status,

                a.assigned_at,

                a.delivered_at

            FROM public.vehicle_delivery_assignments a

            ORDER BY

                a.wholesale_order_id,

                a.id DESC

        ),

        period_wholesale_assignments AS (

            SELECT

                a.wholesale_order_id,

                a.vehicle_id,

                a.assigned_at

            FROM latest_assignments a

            CROSS JOIN report_parameters r

            JOIN LATERAL (

                SELECT

                    COUNT(*) AS session_count,

                    MIN(s.sales_representative_id)
                        AS manager_id

                FROM public.vehicle_sales_sessions s

                WHERE s.vehicle_id = a.vehicle_id

                  AND s.started_at <= a.assigned_at

                  AND (

                      s.ended_at IS NULL

                      OR a.assigned_at < s.ended_at

                  )

            ) owner

              ON owner.session_count = 1

             AND owner.manager_id = r.manager_id

            WHERE a.assigned_at >= r.start_at

              AND a.assigned_at < r.end_at

              AND (

                  r.vehicle_id IS NULL

                  OR a.vehicle_id = r.vehicle_id

              )

        ),

        period_wholesale_sales AS (

            SELECT

                o.id AS order_id,

                a.vehicle_id,

                CAST(
                    a.delivered_at AS TIMESTAMPTZ
                ) AS delivered_at,

                COALESCE(

                    o.final_total,

                    o.total_amount,

                    0

                ) AS total_amount

            FROM latest_assignments a

            JOIN public.wholesale_orders o

              ON o.id = a.wholesale_order_id

            CROSS JOIN report_parameters r

            JOIN LATERAL (

                SELECT

                    COUNT(*) AS session_count,

                    MIN(s.sales_representative_id)
                        AS manager_id

                FROM public.vehicle_sales_sessions s

                WHERE s.vehicle_id = a.vehicle_id

                  AND s.started_at <= a.delivered_at

                  AND (

                      s.ended_at IS NULL

                      OR a.delivered_at < s.ended_at

                  )

            ) owner

              ON owner.session_count = 1

             AND owner.manager_id = r.manager_id

            WHERE a.status = 'DELIVERED'

              AND a.delivered_at IS NOT NULL

              AND a.delivered_at >= r.start_at

              AND a.delivered_at < r.end_at

              AND (

                  r.vehicle_id IS NULL

                  OR a.vehicle_id = r.vehicle_id

              )

        )
        """;

    // ==========================================
    // COMMON PAYMENT EVENT QUERIES
    //
    // Cash:
    //
    // Actual confirmed collections recorded
    // by the authenticated collector.
    //
    // Non-cash:
    //
    // Confirmed direct sales proofs belonging
    // to invoices owned by this Sales Manager.
    //
    // Payment collection dates are independent
    // from invoice creation dates.
    // ==========================================

    private static final String PAYMENT_EVENT_CTES =
        """
        , period_cash AS (

            SELECT

                c.id,

                c.vehicle_id,

                c.source_type,

                c.source_id,

                c.amount,

                c.collected_at

            FROM public.sales_cash_collections c

            CROSS JOIN report_parameters r

            WHERE c.collected_by = r.manager_id

              AND c.status = 'CONFIRMED'

              AND c.source_type IN (

                  'DIRECT_BILL',

                  'WHOLESALE_ORDER'

              )

              AND c.collected_at >= r.start_at

              AND c.collected_at < r.end_at

              AND (

                  r.vehicle_id IS NULL

                  OR c.vehicle_id = r.vehicle_id

              )

              AND (

                  c.source_type = 'WHOLESALE_ORDER'

                  OR EXISTS (

                      SELECT 1

                      FROM public.sales_bills b

                      WHERE b.id = c.source_id

                        AND b.sales_representative_id =
                            r.manager_id

                  )

              )

        ),

        period_non_cash AS (

            SELECT

                p.id,

                p.bill_id,

                b.vehicle_id,

                p.method,

                p.amount,

                CAST(
                    p.confirmed_at AS TIMESTAMPTZ
                ) AS confirmed_at

            FROM public.sales_bill_payment_proofs p

            JOIN owned_bills b

              ON b.id = p.bill_id

            CROSS JOIN report_parameters r

            WHERE p.status = 'CONFIRMED'

              AND p.method IN (

                  'BANK_TRANSFER',

                  'CHEQUE'

              )

              AND p.confirmed_at IS NOT NULL

              AND p.confirmed_at >= r.start_at

              AND p.confirmed_at < r.end_at

        )
        """;

    // ==========================================
    // 3. DIRECT SALES INVOICE SUMMARY
    //
    // Uses original invoice value.
    //
    // Products are counted independently
    // from payments and batch allocations.
    // ==========================================

    public DirectInvoiceSummary getDirectInvoiceSummary(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + """
            SELECT

                COUNT(*)
                    AS total_invoices,

                COUNT(*) FILTER (

                    WHERE calculated_status = 'PAID'

                ) AS paid_invoices,

                COUNT(*) FILTER (

                    WHERE calculated_status = 'PARTIAL'

                ) AS partial_invoices,

                COUNT(*) FILTER (

                    WHERE calculated_status = 'PENDING'

                ) AS pending_invoices,

                COALESCE(

                    (

                        SELECT SUM(i.quantity)

                        FROM public.sales_bill_items i

                        JOIN period_bills b

                          ON b.id = i.bill_id

                    ),

                    0

                ) AS units_sold,

                COALESCE(
                    SUM(total_amount),
                    0
                ) AS total_sales,

                COALESCE(
                    SUM(remaining_balance),
                    0
                ) AS outstanding_balance

            FROM calculated_invoices
            """;

        return jdbc.queryForObject(

            sql,

            (rs, rowNum) ->
                new DirectInvoiceSummary(

                    rs.getLong(
                        "total_invoices"
                    ),

                    rs.getLong(
                        "paid_invoices"
                    ),

                    rs.getLong(
                        "partial_invoices"
                    ),

                    rs.getLong(
                        "pending_invoices"
                    ),

                    rs.getLong(
                        "units_sold"
                    ),

                    decimal(
                        rs,
                        "total_sales"
                    ),

                    decimal(
                        rs,
                        "outstanding_balance"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 4. CREDIT BALANCE SUMMARY
    //
    // Current balances of CREDIT invoices
    // created within the selected period.
    //
    // Includes later confirmed collections.
    // ==========================================

    public CreditSummary getCreditSummary(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + """
            SELECT

                COUNT(*)
                    AS total_credit_invoices,

                COUNT(*) FILTER (

                    WHERE remaining_balance > 0

                ) AS outstanding_invoices,

                COUNT(*) FILTER (

                    WHERE calculated_status = 'PAID'

                ) AS paid_invoices,

                COALESCE(
                    SUM(total_amount),
                    0
                ) AS total_credit,

                COALESCE(
                    SUM(confirmed_paid),
                    0
                ) AS confirmed_credit_payments,

                COALESCE(
                    SUM(remaining_balance),
                    0
                ) AS outstanding_credit

            FROM calculated_invoices

            WHERE payment_method = 'CREDIT'
            """;

        return jdbc.queryForObject(

            sql,

            (rs, rowNum) ->
                new CreditSummary(

                    rs.getLong(
                        "total_credit_invoices"
                    ),

                    rs.getLong(
                        "outstanding_invoices"
                    ),

                    rs.getLong(
                        "paid_invoices"
                    ),

                    decimal(
                        rs,
                        "total_credit"
                    ),

                    decimal(
                        rs,
                        "confirmed_credit_payments"
                    ),

                    decimal(
                        rs,
                        "outstanding_credit"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 5. CONFIRMED PAYMENT COLLECTION SUMMARY
    //
    // Uses actual payment event timestamps.
    //
    // Bank transfer and cheque approvals
    // do not increase physical cash totals.
    // ==========================================

    public PaymentSummary getPaymentSummary(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + PAYMENT_EVENT_CTES

            + """
            SELECT

                COALESCE(

                    (

                        SELECT SUM(amount)

                        FROM period_cash

                        WHERE source_type = 'DIRECT_BILL'

                    ),

                    0

                ) AS direct_cash,

                COALESCE(

                    (

                        SELECT SUM(amount)

                        FROM period_cash

                        WHERE source_type = 'WHOLESALE_ORDER'

                    ),

                    0

                ) AS wholesale_cash,

                COALESCE(

                    (

                        SELECT SUM(amount)

                        FROM period_non_cash

                        WHERE method = 'BANK_TRANSFER'

                    ),

                    0

                ) AS bank_transfers,

                COALESCE(

                    (

                        SELECT SUM(amount)

                        FROM period_non_cash

                        WHERE method = 'CHEQUE'

                    ),

                    0

                ) AS cheques,

                (

                    SELECT COUNT(*)

                    FROM period_cash

                ) AS cash_count,

                (

                    SELECT COUNT(*)

                    FROM period_non_cash

                    WHERE method = 'BANK_TRANSFER'

                ) AS bank_count,

                (

                    SELECT COUNT(*)

                    FROM period_non_cash

                    WHERE method = 'CHEQUE'

                ) AS cheque_count
            """;

        return jdbc.queryForObject(

            sql,

            (rs, rowNum) -> {

                BigDecimal directCash =
                    decimal(rs, "direct_cash");

                BigDecimal wholesaleCash =
                    decimal(rs, "wholesale_cash");

                BigDecimal bank =
                    decimal(rs, "bank_transfers");

                BigDecimal cheque =
                    decimal(rs, "cheques");

                BigDecimal totalCash =
                    directCash.add(
                        wholesaleCash
                    );

                BigDecimal totalNonCash =
                    bank.add(cheque);

                return new PaymentSummary(

                    directCash,

                    wholesaleCash,

                    totalCash,

                    bank,

                    cheque,

                    totalNonCash,

                    totalCash.add(totalNonCash),

                    rs.getLong("cash_count"),

                    rs.getLong("bank_count"),

                    rs.getLong("cheque_count")
                );
            },

            parameters(scope)
        );
    }

    // ==========================================
    // 6. WHOLESALE ORDER SUMMARY
    //
    // Assigned and delivered counts use
    // their respective event dates.
    //
    // Delivered orders may have originally
    // been assigned before the report period.
    // ==========================================

    public WholesaleSummary getWholesaleSummary(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + WHOLESALE_CTES

            + """
            SELECT

                (

                    SELECT COUNT(*)

                    FROM period_wholesale_assignments

                ) AS assigned_orders,

                (

                    SELECT COUNT(*)

                    FROM period_wholesale_sales

                ) AS delivered_orders,

                COALESCE(

                    (

                        SELECT SUM(total_amount)

                        FROM period_wholesale_sales

                    ),

                    0

                ) AS wholesale_sales
            """;

        return jdbc.queryForObject(

            sql,

            (rs, rowNum) ->
                new WholesaleSummary(

                    rs.getLong(
                        "assigned_orders"
                    ),

                    rs.getLong(
                        "delivered_orders"
                    ),

                    decimal(
                        rs,
                        "wholesale_sales"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 7. PRODUCT-WISE DIRECT SALES REPORT
    //
    // Original sales_bill_items records
    // provide historical prices and quantities.
    //
    // Group by product, size and flavour.
    //
    // No join to production batch allocations,
    // because that could multiply item totals.
    // ==========================================

    public List<ProductSalesRow> getProductSales(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + """
            SELECT

                i.product_id,

                i.product_name,

                i.size,

                i.flavour,

                COALESCE(
                    SUM(i.quantity),
                    0
                ) AS quantity_sold,

                COUNT(
                    DISTINCT i.bill_id
                ) AS invoice_count,

                COALESCE(
                    SUM(i.line_total),
                    0
                ) AS total_sales

            FROM public.sales_bill_items i

            JOIN period_bills b

              ON b.id = i.bill_id

            GROUP BY

                i.product_id,

                i.product_name,

                i.size,

                i.flavour

            ORDER BY

                total_sales DESC,

                quantity_sold DESC,

                i.product_id,

                i.flavour,

                i.size
            """;

        return jdbc.query(

            sql,

            (rs, rowNum) ->
                new ProductSalesRow(

                    rs.getString(
                        "product_id"
                    ),

                    rs.getString(
                        "product_name"
                    ),

                    rs.getString(
                        "size"
                    ),

                    rs.getString(
                        "flavour"
                    ),

                    rs.getLong(
                        "quantity_sold"
                    ),

                    rs.getLong(
                        "invoice_count"
                    ),

                    decimal(
                        rs,
                        "total_sales"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 8. PAYMENT METHOD BREAKDOWN
    //
    // Invoice grouping uses the original
    // invoice payment method.
    //
    // Collections are attributed separately:
    //
    // CASH   -> cash invoice collections
    // CREDIT -> later credit cash collections
    // BANK_TRANSFER -> confirmed bank proofs
    // CHEQUE -> confirmed cheque proofs
    //
    // This breakdown is DIRECT SALES only.
    //
    // Wholesale cash is shown separately in
    // PaymentSummary.
    // ==========================================

    public List<PaymentMethodRow> getPaymentBreakdown(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + PAYMENT_EVENT_CTES

            + """
            , methods AS (

                SELECT *

                FROM (

                    VALUES

                        ('CASH', 1),

                        ('CREDIT', 2),

                        ('BANK_TRANSFER', 3),

                        ('CHEQUE', 4)

                ) m(payment_method, sort_order)

            ),

            method_invoices AS (

                SELECT

                    payment_method,

                    COUNT(*) AS invoice_count,

                    SUM(total_amount)
                        AS invoice_amount,

                    SUM(confirmed_paid)
                        AS confirmed_paid,

                    SUM(remaining_balance)
                        AS remaining_balance

                FROM calculated_invoices

                GROUP BY payment_method

            ),

            method_collection_events AS (

                SELECT

                    b.payment_method,

                    c.amount

                FROM period_cash c

                JOIN owned_bills b

                  ON b.id = c.source_id

                WHERE c.source_type = 'DIRECT_BILL'

                UNION ALL

                SELECT

                    n.method AS payment_method,

                    n.amount

                FROM period_non_cash n

            ),

            method_collections AS (

                SELECT

                    payment_method,

                    SUM(amount)
                        AS collected_during_period

                FROM method_collection_events

                GROUP BY payment_method

            )

            SELECT

                m.payment_method,

                COALESCE(
                    i.invoice_count,
                    0
                ) AS invoice_count,

                COALESCE(
                    i.invoice_amount,
                    0
                ) AS invoice_amount,

                COALESCE(
                    i.confirmed_paid,
                    0
                ) AS confirmed_paid,

                COALESCE(
                    i.remaining_balance,
                    0
                ) AS remaining_balance,

                COALESCE(
                    c.collected_during_period,
                    0
                ) AS collected_during_period

            FROM methods m

            LEFT JOIN method_invoices i

              ON i.payment_method = m.payment_method

            LEFT JOIN method_collections c

              ON c.payment_method = m.payment_method

            ORDER BY m.sort_order
            """;

        return jdbc.query(

            sql,

            (rs, rowNum) ->
                new PaymentMethodRow(

                    rs.getString(
                        "payment_method"
                    ),

                    rs.getLong(
                        "invoice_count"
                    ),

                    decimal(
                        rs,
                        "invoice_amount"
                    ),

                    decimal(
                        rs,
                        "confirmed_paid"
                    ),

                    decimal(
                        rs,
                        "remaining_balance"
                    ),

                    decimal(
                        rs,
                        "collected_during_period"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 9. GET REPORT EVENTS
    //
    // All sales and payment events are
    // combined using UNION ALL.
    //
    // They remain separate event categories.
    //
    // This avoids joining sales and payment
    // rows together and accidentally
    // multiplying financial values.
    //
    // The database aggregates by:
    //
    // business date
    // business hour
    // vehicle
    // event type
    //
    // Java then builds daily, hourly and
    // vehicle-wise report responses.
    // ==========================================

    public List<ReportEvent> getReportEvents(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + WHOLESALE_CTES

            + PAYMENT_EVENT_CTES

            + """
            , report_events AS (

                SELECT

                    b.created_at AS event_time,

                    b.vehicle_id,

                    'DIRECT_SALE' AS event_type,

                    b.total_amount AS amount

                FROM period_bills b

                UNION ALL

                SELECT

                    w.delivered_at AS event_time,

                    w.vehicle_id,

                    'WHOLESALE_SALE' AS event_type,

                    w.total_amount AS amount

                FROM period_wholesale_sales w

                UNION ALL

                SELECT

                    c.collected_at AS event_time,

                    c.vehicle_id,

                    CASE

                        WHEN c.source_type =
                            'DIRECT_BILL'

                            THEN 'DIRECT_CASH'

                        ELSE 'WHOLESALE_CASH'

                    END AS event_type,

                    c.amount

                FROM period_cash c

                UNION ALL

                SELECT

                    p.confirmed_at AS event_time,

                    p.vehicle_id,

                    p.method AS event_type,

                    p.amount

                FROM period_non_cash p

            ),

            local_events AS (

                SELECT

                    CAST(

                        e.event_time
                        AT TIME ZONE 'Asia/Colombo'

                        AS DATE

                    ) AS business_date,

                    CAST(

                        EXTRACT(

                            HOUR FROM

                            e.event_time
                            AT TIME ZONE 'Asia/Colombo'

                        )

                        AS INTEGER

                    ) AS business_hour,

                    e.vehicle_id,

                    v.vehicle_number,

                    e.event_type,

                    e.amount

                FROM report_events e

                LEFT JOIN public.delivery_vehicles v

                  ON v.id = e.vehicle_id

            )

            SELECT

                business_date,

                business_hour,

                vehicle_id,

                vehicle_number,

                event_type,

                COALESCE(
                    SUM(amount),
                    0
                ) AS amount,

                COUNT(*) AS event_count

            FROM local_events

            GROUP BY

                business_date,

                business_hour,

                vehicle_id,

                vehicle_number,

                event_type

            ORDER BY

                business_date,

                business_hour,

                vehicle_id,

                event_type
            """;

        return jdbc.query(

            sql,

            (rs, rowNum) ->
                new ReportEvent(

                    rs.getObject(
                        "business_date",
                        LocalDate.class
                    ),

                    rs.getInt(
                        "business_hour"
                    ),

                    nullableLong(
                        rs,
                        "vehicle_id"
                    ),

                    rs.getString(
                        "vehicle_number"
                    ),

                    rs.getString(
                        "event_type"
                    ),

                    decimal(
                        rs,
                        "amount"
                    ),

                    rs.getLong(
                        "event_count"
                    )
                ),

            parameters(scope)
        );
    }

    // ==========================================
    // 10. RECENT SAVED SALES INVOICES
    //
    // The complete original invoice can be
    // retrieved through existing:
    //
    // GET /api/sales/bills/{billId}
    //
    // This report returns summary rows only.
    // ==========================================

    public List<RecentInvoiceRow> getRecentInvoices(

        long userId,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId,

        int limit

    ) {

        ReportScope scope =
            scope(
                userId,
                fromDate,
                toDate,
                vehicleId
            );

        String sql =

            REPORT_PARAMETERS

            + INVOICE_CTES

            + """
            SELECT

                b.id,

                ('INV-' || CAST(b.id AS TEXT))
                    AS invoice_number,

                b.customer_name,

                b.vehicle_id,

                v.vehicle_number,

                b.payment_method,

                b.calculated_status,

                b.total_amount,

                b.confirmed_cash,

                b.confirmed_non_cash,

                b.confirmed_paid,

                b.remaining_balance,

                b.created_at

            FROM calculated_invoices b

            LEFT JOIN public.delivery_vehicles v

              ON v.id = b.vehicle_id

            ORDER BY

                b.created_at DESC,

                b.id DESC

            LIMIT ?
            """;

        return jdbc.query(

            sql,

            (rs, rowNum) -> {

                OffsetDateTime createdAt =
                    rs.getObject(

                        "created_at",

                        OffsetDateTime.class
                    );

                return new RecentInvoiceRow(

                    rs.getLong("id"),

                    rs.getString(
                        "invoice_number"
                    ),

                    rs.getString(
                        "customer_name"
                    ),

                    nullableLong(
                        rs,
                        "vehicle_id"
                    ),

                    rs.getString(
                        "vehicle_number"
                    ),

                    rs.getString(
                        "payment_method"
                    ),

                    rs.getString(
                        "calculated_status"
                    ),

                    decimal(
                        rs,
                        "total_amount"
                    ),

                    decimal(
                        rs,
                        "confirmed_cash"
                    ),

                    decimal(
                        rs,
                        "confirmed_non_cash"
                    ),

                    decimal(
                        rs,
                        "confirmed_paid"
                    ),

                    decimal(
                        rs,
                        "remaining_balance"
                    ),

                    createdAt == null

                        ? null

                        : createdAt
                            .atZoneSameInstant(
                                BUSINESS_ZONE
                            )
                            .toOffsetDateTime()
                            .toString()
                );
            },

            scope.userId(),

            scope.start(),

            scope.end(),

            scope.vehicleId(),

            limit
        );
    }
}