package com.seventeen.project.repository;

import com.seventeen.project.dto.OutletSalesReportDto.OutletInfo;
import com.seventeen.project.dto.OutletSalesReportDto.SalesSummaryResponse;
import com.seventeen.project.dto.OutletSalesReportDto.DailySalesResponse;
import com.seventeen.project.dto.OutletSalesReportDto.BestSellingProductResponse;
import com.seventeen.project.dto.OutletSalesReportDto.ProductCategory;
import com.seventeen.project.dto.OutletSalesReportDto.ProductSortBy;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Repository
public class OutletSalesReportRepository {

    private final JdbcTemplate jdbc;

    public OutletSalesReportRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // CONSTANTS
    // =====================================================

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    // =====================================================
    // AUTHENTICATED OUTLET MANAGER
    // =====================================================

    public record OutletManagerUser(
            Long id,
            String fullName,
            String email
    ) {
    }

    // =====================================================
    // FIND AUTHENTICATED OUTLET MANAGER
    //
    // Only enabled OUTLET_MANAGER accounts are permitted.
    //
    // Identity originates from the authenticated
    // JWT principal.
    // =====================================================

    public Optional<OutletManagerUser>
            findOutletManagerByEmail(String email) {

        if (
                email == null ||
                email.isBlank()
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    u.id,
                    u.full_name,
                    u.email

                FROM public.app_users u

                WHERE LOWER(u.email) = LOWER(?)

                  AND u.role = 'OUTLET_MANAGER'

                  AND u.enabled = TRUE

                ORDER BY u.id

                LIMIT 2
                """;

        List<OutletManagerUser> users =
                jdbc.query(

                        sql,

                        (rs, rowNum) ->
                                new OutletManagerUser(

                                        rs.getLong("id"),

                                        rs.getString("full_name"),

                                        rs.getString("email")
                                ),

                        email.trim()
                );

        if (users.size() > 1) {

            throw new IllegalStateException(
                    "Multiple Outlet Manager accounts "
                            + "were found for the same email."
            );
        }

        return users.stream().findFirst();
    }

    // =====================================================
    // FIND AUTHORIZED OUTLETS
    //
    // Uses the verified database relationship:
    //
    // outlet_pos_locations.manager_user_id
    //     -> app_users.id
    //
    // Only currently assigned active outlets
    // are available for reporting.
    //
    // Reports do not require an active work shift.
    // =====================================================

    public List<OutletInfo> findAuthorizedOutlets(
            Long managerUserId
    ) {

        String sql = """
                SELECT
                    o.id AS outlet_id,

                    o.outlet_name,

                    o.manager_user_id,

                    u.full_name AS manager_name,

                    o.active

                FROM public.outlet_pos_locations o

                JOIN public.app_users u
                    ON u.id = o.manager_user_id

                WHERE o.manager_user_id = ?

                  AND o.active = TRUE

                  AND u.enabled = TRUE

                  AND u.role = 'OUTLET_MANAGER'

                ORDER BY
                    o.outlet_name,
                    o.id
                """;

        return jdbc.query(

                sql,

                (rs, rowNum) ->
                        new OutletInfo(

                                rs.getLong("outlet_id"),

                                rs.getString("outlet_name"),

                                rs.getLong("manager_user_id"),

                                rs.getString("manager_name"),

                                rs.getBoolean("active")
                        ),

                managerUserId
        );
    }

    // =====================================================
    // CURRENT BUSINESS DATE
    //
    // Uses the PostgreSQL clock.
    //
    // Sri Lankan business dates are calculated
    // using Asia/Colombo.
    // =====================================================

    public LocalDate getCurrentBusinessDate() {

        String sql = """
                SELECT (
                    CURRENT_TIMESTAMP
                    AT TIME ZONE 'Asia/Colombo'
                )::date AS business_date
                """;

        return jdbc.queryForObject(

                sql,

                (rs, rowNum) ->
                        rs.getObject(
                                "business_date",
                                LocalDate.class
                        )
        );
    }

    // =====================================================
    // REPORT GENERATION TIMESTAMP
    // =====================================================

    public OffsetDateTime getGeneratedAt() {

        String sql = """
                SELECT
                    CURRENT_TIMESTAMP AS generated_at
                """;

        return jdbc.queryForObject(

                sql,

                (rs, rowNum) ->
                        rs.getObject(
                                "generated_at",
                                OffsetDateTime.class
                        )
        );
    }

    // =====================================================
    // COMMON ELIGIBLE SALES CTE
    //
    // Includes only:
    //
    // payment_method = CASH
    // payment_status = PAID
    //
    // Reports include all eligible sales of the
    // authorized outlet.
    //
    // The original manager who generated an older
    // invoice does not need to be the current manager.
    //
    // Outlet ownership is checked in the SQL query.
    //
    // Date range uses inclusive business dates.
    //
    // Example:
    //
    // 2026-12-12 to 2026-12-12
    //
    // Includes all sales made during that day
    // in Sri Lanka.
    //
    // Parameter ordering:
    //
    // 1. outletId
    // 2. managerUserId
    // 3. fromDate
    // 4. toDate
    // =====================================================

    private static final String ELIGIBLE_SALES_CTE = """
            WITH eligible_sales AS (

                SELECT
                    s.id,

                    s.outlet_id,

                    s.total_amount,

                    (
                        s.created_at
                        AT TIME ZONE 'Asia/Colombo'
                    )::date AS business_date

                FROM public.outlet_pos_sales s

                JOIN public.outlet_pos_locations o
                    ON o.id = s.outlet_id

                JOIN public.app_users u
                    ON u.id = o.manager_user_id

                WHERE s.outlet_id = ?

                  AND o.manager_user_id = ?

                  AND o.active = TRUE

                  AND u.role = 'OUTLET_MANAGER'

                  AND u.enabled = TRUE

                  AND s.payment_method = 'CASH'

                  AND s.payment_status = 'PAID'

                  AND s.created_at >= (

                      CAST(? AS date)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )

                  AND s.created_at < (

                      (CAST(? AS date) + 1)::timestamp

                      AT TIME ZONE 'Asia/Colombo'

                  )
            )
            """;

    // =====================================================
    // COMMON SOLD ITEMS CTE
    //
    // Combines the original saved packaged items
    // and original saved serving items.
    //
    // UNION ALL prevents cross multiplication
    // of packaged and serving records.
    //
    // Original saved product prices are used.
    //
    // No joins to:
    //
    // - Current retail prices.
    // - Current serving option prices.
    // - Current freezer inventory.
    // - Production quantities.
    //
    // The verified database column corn_type
    // is intentionally preserved.
    // =====================================================

    private static final String SOLD_ITEMS_CTE = """
            ,

            all_sold_items AS (

                -- PACKAGED PRODUCTS

                SELECT

                    'PACKAGED'::text AS item_type,

                    i.product_id::text AS item_id,

                    i.product_name::text AS item_name,

                    i.product_size::text AS product_size,

                    jsonb_build_array(
                        i.flavour
                    ) AS flavours,

                    NULL::text AS corn_type,

                    NULL::integer AS scoop_count,

                    i.quantity,

                    i.line_total,

                    i.sale_id,

                    s.business_date

                FROM public.outlet_pos_sale_items i

                JOIN eligible_sales s
                    ON s.id = i.sale_id

                UNION ALL

                -- CONES AND WAFFLE SERVINGS

                SELECT

                    'SERVING'::text AS item_type,

                    i.serving_option_id::text AS item_id,

                    i.item_name::text AS item_name,

                    NULL::text AS product_size,

                    i.flavours,

                    i.corn_type::text AS corn_type,

                    i.scoop_count,

                    i.quantity,

                    i.line_total,

                    i.sale_id,

                    s.business_date

                FROM public.outlet_pos_serving_sale_items i

                JOIN eligible_sales s
                    ON s.id = i.sale_id
            )
            """;

    // =====================================================
    // COMPLETE RETAIL SALES SUMMARY SQL
    //
    // Sales headers and invoice items are
    // aggregated independently.
    //
    // This prevents duplicate invoice totals
    // when an invoice has multiple item records.
    // =====================================================

    private static final String SUMMARY_SQL =

            ELIGIBLE_SALES_CTE

            + SOLD_ITEMS_CTE

            + """
            ,

            sales_summary AS (

                SELECT

                    COUNT(*) AS total_bills,

                    COALESCE(
                        SUM(total_amount),
                        0
                    ) AS total_retail_sales

                FROM eligible_sales
            ),

            item_summary AS (

                SELECT

                    COALESCE(

                        SUM(quantity) FILTER (
                            WHERE item_type = 'PACKAGED'
                        ),

                        0

                    ) AS packaged_quantity,

                    COALESCE(

                        SUM(quantity) FILTER (
                            WHERE item_type = 'SERVING'
                        ),

                        0

                    ) AS serving_quantity,

                    COALESCE(

                        SUM(line_total) FILTER (
                            WHERE item_type = 'PACKAGED'
                        ),

                        0

                    ) AS packaged_revenue,

                    COALESCE(

                        SUM(line_total) FILTER (
                            WHERE item_type = 'SERVING'
                        ),

                        0

                    ) AS serving_revenue

                FROM all_sold_items
            )

            SELECT

                s.total_bills,

                s.total_retail_sales,

                s.total_retail_sales
                    AS total_cash_collected,

                i.packaged_quantity,

                i.serving_quantity,

                (
                    i.packaged_quantity
                    + i.serving_quantity
                ) AS total_items_sold,

                i.packaged_revenue,

                i.serving_revenue,

                (
                    i.packaged_revenue
                    + i.serving_revenue
                ) AS total_item_revenue,

                (
                    s.total_retail_sales
                    - i.packaged_revenue
                    - i.serving_revenue
                ) AS reconciliation_difference,

                (
                    s.total_retail_sales
                    <>
                    (
                        i.packaged_revenue
                        + i.serving_revenue
                    )
                ) AS reconciliation_required

            FROM sales_summary s

            CROSS JOIN item_summary i
            """;

    // =====================================================
    // READ SAVED MONEY
    //
    // Aggregate SQL queries explicitly return zero
    // when there are no matching transactions.
    //
    // Unexpected missing monetary values are rejected.
    // =====================================================

    private BigDecimal readMoney(
            ResultSet rs,
            String column
    ) throws SQLException {

        BigDecimal value =
                rs.getBigDecimal(column);

        if (value == null) {

            throw new SQLException(
                    "Missing report monetary value: "
                            + column
            );
        }

        return value;
    }

    // =====================================================
    // GET OUTLET SALES SUMMARY
    // =====================================================

    public SalesSummaryResponse getSalesSummary(
            Long outletId,
            Long managerUserId,
            LocalDate fromDate,
            LocalDate toDate
    ) {

        return jdbc.queryForObject(

                SUMMARY_SQL,

                (rs, rowNum) ->
                        new SalesSummaryResponse(

                                outletId,

                                fromDate,

                                toDate,

                                rs.getLong("total_bills"),

                                readMoney(
                                        rs,
                                        "total_retail_sales"
                                ),

                                readMoney(
                                        rs,
                                        "total_cash_collected"
                                ),

                                rs.getLong(
                                        "packaged_quantity"
                                ),

                                rs.getLong(
                                        "serving_quantity"
                                ),

                                rs.getLong(
                                        "total_items_sold"
                                ),

                                readMoney(
                                        rs,
                                        "packaged_revenue"
                                ),

                                readMoney(
                                        rs,
                                        "serving_revenue"
                                ),

                                readMoney(
                                        rs,
                                        "total_item_revenue"
                                ),

                                readMoney(
                                        rs,
                                        "reconciliation_difference"
                                ),

                                rs.getBoolean(
                                        "reconciliation_required"
                                )
                        ),

                outletId,

                managerUserId,

                fromDate,

                toDate
        );
    }

    // =====================================================
    // DAILY HISTORICAL SALES SQL
    //
    // generate_series produces every business date
    // in the selected inclusive reporting period.
    //
    // Days without sales remain visible with
    // zero sales and zero quantities.
    //
    // Sales and item quantities are grouped separately.
    // =====================================================

    private static final String DAILY_SALES_SQL =

            ELIGIBLE_SALES_CTE

            + SOLD_ITEMS_CTE

            + """
            ,

            date_range AS (

                SELECT

                    d.business_day::date
                        AS business_date

                FROM generate_series(

                    CAST(? AS date)::timestamp,

                    CAST(? AS date)::timestamp,

                    INTERVAL '1 day'

                ) AS d(business_day)
            ),

            daily_sales_summary AS (

                SELECT

                    business_date,

                    COUNT(*) AS total_bills,

                    COALESCE(
                        SUM(total_amount),
                        0
                    ) AS total_retail_sales

                FROM eligible_sales

                GROUP BY business_date
            ),

            daily_item_summary AS (

                SELECT

                    business_date,

                    COALESCE(

                        SUM(quantity) FILTER (
                            WHERE item_type = 'PACKAGED'
                        ),

                        0

                    ) AS packaged_quantity,

                    COALESCE(

                        SUM(quantity) FILTER (
                            WHERE item_type = 'SERVING'
                        ),

                        0

                    ) AS serving_quantity,

                    COALESCE(

                        SUM(line_total) FILTER (
                            WHERE item_type = 'PACKAGED'
                        ),

                        0

                    ) AS packaged_revenue,

                    COALESCE(

                        SUM(line_total) FILTER (
                            WHERE item_type = 'SERVING'
                        ),

                        0

                    ) AS serving_revenue

                FROM all_sold_items

                GROUP BY business_date
            )

            SELECT

                d.business_date,

                COALESCE(
                    s.total_bills,
                    0
                ) AS total_bills,

                COALESCE(
                    s.total_retail_sales,
                    0
                ) AS total_retail_sales,

                COALESCE(
                    s.total_retail_sales,
                    0
                ) AS total_cash_collected,

                COALESCE(
                    i.packaged_quantity,
                    0
                ) AS packaged_quantity,

                COALESCE(
                    i.serving_quantity,
                    0
                ) AS serving_quantity,

                (
                    COALESCE(i.packaged_quantity, 0)
                    +
                    COALESCE(i.serving_quantity, 0)

                ) AS total_items_sold,

                COALESCE(
                    i.packaged_revenue,
                    0
                ) AS packaged_revenue,

                COALESCE(
                    i.serving_revenue,
                    0
                ) AS serving_revenue,

                (
                    COALESCE(i.packaged_revenue, 0)
                    +
                    COALESCE(i.serving_revenue, 0)

                ) AS total_item_revenue,

                (
                    COALESCE(s.total_retail_sales, 0)
                    -
                    COALESCE(i.packaged_revenue, 0)
                    -
                    COALESCE(i.serving_revenue, 0)

                ) AS reconciliation_difference,

                (
                    COALESCE(s.total_retail_sales, 0)
                    <>
                    (
                        COALESCE(i.packaged_revenue, 0)
                        +
                        COALESCE(i.serving_revenue, 0)
                    )

                ) AS reconciliation_required

            FROM date_range d

            LEFT JOIN daily_sales_summary s

                ON s.business_date = d.business_date

            LEFT JOIN daily_item_summary i

                ON i.business_date = d.business_date

            ORDER BY d.business_date
            """;

    // =====================================================
    // DAILY SALES ROW MAPPER
    // =====================================================

    private final RowMapper<DailySalesResponse>
            dailySalesMapper = (rs, rowNum) ->

            new DailySalesResponse(

                    rs.getObject(
                            "business_date",
                            LocalDate.class
                    ),

                    rs.getLong(
                            "total_bills"
                    ),

                    readMoney(
                            rs,
                            "total_retail_sales"
                    ),

                    readMoney(
                            rs,
                            "total_cash_collected"
                    ),

                    rs.getLong(
                            "packaged_quantity"
                    ),

                    rs.getLong(
                            "serving_quantity"
                    ),

                    rs.getLong(
                            "total_items_sold"
                    ),

                    readMoney(
                            rs,
                            "packaged_revenue"
                    ),

                    readMoney(
                            rs,
                            "serving_revenue"
                    ),

                    readMoney(
                            rs,
                            "total_item_revenue"
                    ),

                    readMoney(
                            rs,
                            "reconciliation_difference"
                    ),

                    rs.getBoolean(
                            "reconciliation_required"
                    )
            );

    // =====================================================
    // GET DAILY SALES
    // =====================================================

    public List<DailySalesResponse> getDailySales(
            Long outletId,
            Long managerUserId,
            LocalDate fromDate,
            LocalDate toDate
    ) {

        return jdbc.query(

                DAILY_SALES_SQL,

                dailySalesMapper,

                outletId,

                managerUserId,

                fromDate,

                toDate,

                fromDate,

                toDate
        );
    }

    // =====================================================
    // BEST-SELLING PRODUCTS BASE SQL
    //
    // Product grouping preserves:
    //
    // - Original item identity.
    // - Original product name.
    // - Original product size.
    // - Original flavour combination.
    // - Original corn type.
    // - Original scoop count.
    //
    // Example:
    //
    // Vanilla 1 Litre Tub and Chocolate 1 Litre Tub
    // are separate product variants.
    //
    // A waffle cone with two scoops and a quantity
    // of four counts as four sold servings.
    //
    // It does not count as eight sold products.
    // =====================================================

    private static final String BEST_SELLING_BASE_SQL =

            ELIGIBLE_SALES_CTE

            + SOLD_ITEMS_CTE

            + """
            ,

            grouped_products AS (

                SELECT

                    item_type,

                    item_id,

                    item_name,

                    product_size,

                    flavours,

                    corn_type,

                    scoop_count,

                    SUM(quantity)
                        AS total_quantity_sold,

                    SUM(line_total)
                        AS total_sales_revenue,

                    COUNT(DISTINCT sale_id)
                        AS bill_count

                FROM all_sold_items

                WHERE (
                    ? = 'ALL'
                    OR item_type = ?
                )

                GROUP BY

                    item_type,

                    item_id,

                    item_name,

                    product_size,

                    flavours,

                    corn_type,

                    scoop_count
            )

            SELECT

                g.item_type,

                g.item_id,

                g.item_name,

                g.product_size,

                CASE

                    WHEN jsonb_typeof(
                        g.flavours
                    ) = 'array'

                    THEN ARRAY(

                        SELECT

                            CASE

                                WHEN jsonb_typeof(
                                    f.flavour_value
                                ) = 'string'

                                THEN
                                    f.flavour_value #>> '{}'

                                ELSE NULL::text

                            END

                        FROM jsonb_array_elements(
                            g.flavours
                        )

                        WITH ORDINALITY AS f(

                            flavour_value,

                            flavour_position
                        )

                        ORDER BY
                            f.flavour_position
                    )

                    ELSE NULL::text[]

                END AS flavours,

                g.corn_type,

                g.scoop_count,

                g.total_quantity_sold,

                g.total_sales_revenue,

                g.bill_count

            FROM grouped_products g
            """;

    // =====================================================
    // SAFE SQL ORDERING: QUANTITY
    //
    // Only predefined SQL order expressions are used.
    //
    // No raw frontend sorting expression is
    // concatenated into SQL.
    // =====================================================

    private static final String SORT_BY_QUANTITY_SQL = """
            ORDER BY

                g.total_quantity_sold DESC,

                g.total_sales_revenue DESC,

                g.item_type,

                g.item_id,

                g.item_name,

                g.product_size NULLS LAST,

                g.flavours,

                g.corn_type NULLS LAST,

                g.scoop_count NULLS LAST

            LIMIT ?
            """;

    // =====================================================
    // SAFE SQL ORDERING: REVENUE
    // =====================================================

    private static final String SORT_BY_REVENUE_SQL = """
            ORDER BY

                g.total_sales_revenue DESC,

                g.total_quantity_sold DESC,

                g.item_type,

                g.item_id,

                g.item_name,

                g.product_size NULLS LAST,

                g.flavours,

                g.corn_type NULLS LAST,

                g.scoop_count NULLS LAST

            LIMIT ?
            """;

    // =====================================================
    // READ FLAVOURS WITHOUT JACKSON
    //
    // PostgreSQL converts JSONB into text[].
    //
    // Standard JDBC reads the array.
    //
    // Original flavour order and repeated flavours
    // are preserved.
    //
    // Invalid saved values are rejected.
    // =====================================================

    private List<String> readFlavours(
            ResultSet rs
    ) throws SQLException {

        Array sqlArray =
                rs.getArray("flavours");

        if (sqlArray == null) {

            throw new SQLException(
                    "Saved product flavour data "
                            + "is missing or invalid."
            );
        }

        try {

            Object rawArray =
                    sqlArray.getArray();

            if (!(rawArray instanceof Object[])) {

                throw new SQLException(
                        "Saved product flavour array is invalid."
                );
            }

            Object[] values =
                    (Object[]) rawArray;

            List<String> flavours =
                    new ArrayList<>(
                            values.length
                    );

            for (Object value : values) {

                if (!(value instanceof String)) {

                    throw new SQLException(
                            "Saved product contains "
                                    + "an invalid flavour."
                    );
                }

                String flavour =
                        (String) value;

                if (flavour.isBlank()) {

                    throw new SQLException(
                            "Saved product contains "
                                    + "an empty flavour."
                    );
                }

                flavours.add(flavour);
            }

            if (flavours.isEmpty()) {

                throw new SQLException(
                        "Saved product flavour list is empty."
                );
            }

            return List.copyOf(flavours);

        } finally {

            sqlArray.free();
        }
    }

    // =====================================================
    // BEST-SELLING PRODUCT ROW MAPPER
    //
    // Rank begins at 1.
    //
    // Rankings are sequential positions in the
    // selected sorting order.
    //
    // Packaged products have NULL cornType
    // and NULL scoopCount.
    //
    // Serving items have NULL productSize.
    // =====================================================

    private BestSellingProductResponse mapProduct(
            ResultSet rs,
            int rowNum
    ) throws SQLException {

        return new BestSellingProductResponse(

                rowNum + 1,

                rs.getString(
                        "item_type"
                ),

                rs.getString(
                        "item_id"
                ),

                rs.getString(
                        "item_name"
                ),

                rs.getString(
                        "product_size"
                ),

                readFlavours(rs),

                rs.getString(
                        "corn_type"
                ),

                rs.getObject(
                        "scoop_count",
                        Integer.class
                ),

                rs.getLong(
                        "total_quantity_sold"
                ),

                readMoney(
                        rs,
                        "total_sales_revenue"
                ),

                rs.getLong(
                        "bill_count"
                )
        );
    }

    // =====================================================
    // GET BEST-SELLING PRODUCTS
    //
    // Categories:
    //
    // ALL
    // PACKAGED
    // SERVING
    //
    // Sorting:
    //
    // QUANTITY
    // REVENUE
    //
    // Limit:
    //
    // 1 - 100
    // =====================================================

    public List<BestSellingProductResponse>
            getBestSellingProducts(

                    Long outletId,

                    Long managerUserId,

                    LocalDate fromDate,

                    LocalDate toDate,

                    ProductCategory category,

                    ProductSortBy sortBy,

                    int limit
            ) {

        if (category == null) {

            throw new IllegalArgumentException(
                    "Product category is required."
            );
        }

        if (sortBy == null) {

            throw new IllegalArgumentException(
                    "Product sorting method is required."
            );
        }

        if (
                limit < 1 ||
                limit > 100
        ) {

            throw new IllegalArgumentException(
                    "Product limit must be between 1 and 100."
            );
        }

        String orderSql =
                switch (sortBy) {

                    case QUANTITY ->
                            SORT_BY_QUANTITY_SQL;

                    case REVENUE ->
                            SORT_BY_REVENUE_SQL;
                };

        String sql =

                BEST_SELLING_BASE_SQL

                + orderSql;

        return jdbc.query(

                sql,

                this::mapProduct,

                outletId,

                managerUserId,

                fromDate,

                toDate,

                category.name(),

                category.name(),

                limit
        );
    }
}