package com.seventeen.project.repository;

import com.seventeen.project.dto.AdminCustomerPurchaseDto.BatchAllocation;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.PurchaseHeader;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.SourceType;

import java.math.BigDecimal;

import java.sql.ResultSet;
import java.sql.SQLException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import org.springframework.stereotype.Repository;

@Repository
public class AdminCustomerPurchaseRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public AdminCustomerPurchaseRepository(
        JdbcTemplate jdbcTemplate
    ) {

        this.jdbc =
            new NamedParameterJdbcTemplate(
                jdbcTemplate
            );
    }

    // =====================================================
    // INTERNAL PURCHASE ITEM ROW
    // =====================================================

    public record ItemRow(

        Long purchaseId,

        Long itemId,

        String productId,

        String productName,

        String size,

        String flavour,

        Long quantity,

        BigDecimal unitPrice,

        BigDecimal lineTotal

    ) {
    }

    // =====================================================
    // WHOLESALE CUSTOMER PURCHASE HEADERS
    //
    // Existing wholesale order records.
    //
    // Stock deduction confirmation is independent of
    // wholesale_orders.status.
    //
    // No current inventory quantities are used.
    // =====================================================

    private static final String WHOLESALE_HEADER_SQL = """
        SELECT

            o.id AS purchase_id,

            o.customer_id AS customer_id,

            o.shop_name AS shop_name,

            o.phone AS phone,

            COALESCE(
                NULLIF(to_jsonb(o)->>'address', ''),
                NULLIF(to_jsonb(o)->>'shop_address', ''),
                NULLIF(to_jsonb(o)->>'delivery_address', '')
            ) AS address,

            COALESCE(
                NULLIF(to_jsonb(o)->>'invoice_number', ''),
                NULLIF(to_jsonb(o)->>'order_number', ''),
                'WO-' || o.id::text
            ) AS reference_number,

            COALESCE(
                NULLIF(to_jsonb(o)->>'created_at', ''),
                NULLIF(to_jsonb(o)->>'order_date', ''),
                NULLIF(to_jsonb(o)->>'placed_at', '')
            ) AS created_at,

            o.status AS status,

            to_jsonb(o)->>'payment_method'
                AS payment_method,

            o.payment_status AS payment_status,

            COALESCE(
                NULLIF(to_jsonb(o)->>'total_amount', ''),
                NULLIF(to_jsonb(o)->>'grand_total', ''),
                NULLIF(to_jsonb(o)->>'total_price', ''),
                NULLIF(to_jsonb(o)->>'total', '')
            ) AS total_amount,

            EXISTS (
                SELECT 1
                FROM public.vehicle_order_stock_deductions d
                WHERE d.wholesale_order_id = o.id
            ) AS stock_deducted,

            (
                SELECT MAX(d.deducted_at)::text
                FROM public.vehicle_order_stock_deductions d
                WHERE d.wholesale_order_id = o.id
            ) AS stock_deducted_at,

            (
                SELECT a.status
                FROM public.delivery_assignments a
                WHERE a.order_id = o.id
                ORDER BY a.id DESC
                LIMIT 1
            ) AS delivery_status

        FROM public.wholesale_orders o
        """;

    // =====================================================
    // SALES MANAGER DIRECT PURCHASE HEADERS
    //
    // Existing saved Sales Manager invoices.
    //
    // Optional field alternatives are supported because
    // the complete sales_bills column list has not yet
    // been supplied.
    // =====================================================

    private static final String SALES_HEADER_SQL = """
        SELECT

            b.id AS purchase_id,

            NULL::bigint AS customer_id,

            COALESCE(
                NULLIF(to_jsonb(b)->>'shop_name', ''),
                NULLIF(to_jsonb(b)->>'customer_shop_name', ''),
                NULLIF(to_jsonb(b)->>'customer_name', '')
            ) AS shop_name,

            COALESCE(
                NULLIF(to_jsonb(b)->>'phone', ''),
                NULLIF(to_jsonb(b)->>'customer_phone', ''),
                NULLIF(to_jsonb(b)->>'shop_phone', ''),
                NULLIF(to_jsonb(b)->>'contact_number', '')
            ) AS phone,

            COALESCE(
                NULLIF(to_jsonb(b)->>'address', ''),
                NULLIF(to_jsonb(b)->>'customer_address', ''),
                NULLIF(to_jsonb(b)->>'shop_address', '')
            ) AS address,

            COALESCE(
                NULLIF(to_jsonb(b)->>'invoice_number', ''),
                NULLIF(to_jsonb(b)->>'bill_number', ''),
                'SB-' || b.id::text
            ) AS reference_number,

            COALESCE(
                NULLIF(to_jsonb(b)->>'created_at', ''),
                NULLIF(to_jsonb(b)->>'bill_date', ''),
                NULLIF(to_jsonb(b)->>'sale_date', ''),
                NULLIF(to_jsonb(b)->>'issued_at', '')
            ) AS created_at,

            to_jsonb(b)->>'status' AS status,

            to_jsonb(b)->>'payment_method'
                AS payment_method,

            to_jsonb(b)->>'payment_status'
                AS payment_status,

            COALESCE(
                NULLIF(to_jsonb(b)->>'total_amount', ''),
                NULLIF(to_jsonb(b)->>'grand_total', ''),
                NULLIF(to_jsonb(b)->>'total_price', ''),
                NULLIF(to_jsonb(b)->>'total', '')
            ) AS total_amount,

            NULL::boolean AS stock_deducted,

            NULL::text AS stock_deducted_at,

            NULL::text AS delivery_status

        FROM public.sales_bills b
        """;

    // =====================================================
    // RETRIEVE PURCHASE HEADERS
    // =====================================================

    public List<PurchaseHeader> findPurchaseHeaders(
        SourceType sourceType
    ) {

        return findPurchaseHeaders(
            sourceType,
            null
        );
    }

    // =====================================================
    // RETRIEVE ALL HEADERS OR ONE PURCHASE HEADER
    // =====================================================

    public List<PurchaseHeader> findPurchaseHeaders(

        SourceType sourceType,

        Long purchaseId

    ) {

        if (sourceType == null) {

            throw new IllegalArgumentException(
                "Purchase source is required."
            );
        }

        boolean wholesale =
            sourceType == SourceType.WHOLESALE;

        String sql =
            wholesale
                ? WHOLESALE_HEADER_SQL
                : SALES_HEADER_SQL;

        Map<String, Object> parameters =
            new LinkedHashMap<>();

        if (purchaseId != null) {

            sql += wholesale
                ? " WHERE o.id = :purchaseId "
                : " WHERE b.id = :purchaseId ";

            parameters.put(
                "purchaseId",
                purchaseId
            );
        }

        sql += wholesale
            ? " ORDER BY o.id DESC "
            : " ORDER BY b.id DESC ";

        return jdbc.query(

            sql,

            parameters,

            (rs, rowNum) ->
                mapPurchaseHeader(
                    rs,
                    sourceType
                )
        );
    }

    // =====================================================
    // MAP PURCHASE HEADER
    // =====================================================

    private PurchaseHeader mapPurchaseHeader(

        ResultSet rs,

        SourceType sourceType

    ) throws SQLException {

        return new PurchaseHeader(

            rs.getObject(
                "purchase_id",
                Long.class
            ),

            sourceType,

            rs.getObject(
                "customer_id",
                Long.class
            ),

            rs.getString("shop_name"),

            rs.getString("phone"),

            rs.getString("address"),

            rs.getString("reference_number"),

            rs.getString("created_at"),

            rs.getString("status"),

            rs.getString("payment_method"),

            rs.getString("payment_status"),

            decimalOrNull(
                rs.getString("total_amount")
            ),

            rs.getObject(
                "stock_deducted",
                Boolean.class
            ),

            rs.getString("stock_deducted_at"),

            rs.getString("delivery_status")
        );
    }

    // =====================================================
    // WHOLESALE ORDER ITEMS
    //
    // Reads original saved order values.
    //
    // Does not retrieve current wholesale prices.
    // =====================================================

    private static final String WHOLESALE_ITEMS_SQL = """
        SELECT

            i.order_id AS purchase_id,

            i.id AS item_id,

            i.product_id AS product_id,

            COALESCE(
                NULLIF(to_jsonb(i)->>'product_name', ''),
                NULLIF(to_jsonb(i)->>'name', ''),
                i.product_id::text
            ) AS product_name,

            COALESCE(
                NULLIF(to_jsonb(i)->>'size', ''),
                NULLIF(to_jsonb(i)->>'product_size', '')
            ) AS size,

            i.flavour AS flavour,

            COALESCE(
                NULLIF(to_jsonb(i)->>'quantity', ''),
                NULLIF(to_jsonb(i)->>'qty', '')
            ) AS quantity,

            COALESCE(
                NULLIF(to_jsonb(i)->>'unit_price', ''),
                NULLIF(to_jsonb(i)->>'saved_unit_price', '')
            ) AS unit_price,

            COALESCE(
                NULLIF(to_jsonb(i)->>'line_total', ''),
                NULLIF(to_jsonb(i)->>'total_price', ''),
                NULLIF(to_jsonb(i)->>'subtotal', ''),
                NULLIF(to_jsonb(i)->>'total_amount', '')
            ) AS line_total

        FROM public.wholesale_order_items i

        WHERE i.order_id IN (:purchaseIds)

        ORDER BY
            i.order_id DESC,
            i.id ASC
        """;

    // =====================================================
    // SALES MANAGER BILL ITEMS
    //
    // The columns below are confirmed by existing
    // SalesBillingService.billById().
    // =====================================================

    private static final String SALES_ITEMS_SQL = """
        SELECT

            i.bill_id AS purchase_id,

            i.id AS item_id,

            i.product_id AS product_id,

            i.product_name AS product_name,

            i.size AS size,

            i.flavour AS flavour,

            i.quantity AS quantity,

            i.unit_price AS unit_price,

            i.line_total AS line_total

        FROM public.sales_bill_items i

        WHERE i.bill_id IN (:purchaseIds)

        ORDER BY
            i.bill_id DESC,
            i.id ASC
        """;

    // =====================================================
    // LOAD ORIGINAL PURCHASE ITEMS
    //
    // One result per original purchase item.
    //
    // Batch allocations are loaded separately.
    // =====================================================

    public List<ItemRow> findPurchaseItems(

        SourceType sourceType,

        List<Long> purchaseIds

    ) {

        if (
            purchaseIds == null ||
            purchaseIds.isEmpty()
        ) {

            return List.of();
        }

        if (sourceType == null) {

            throw new IllegalArgumentException(
                "Purchase source is required."
            );
        }

        String sql =
            sourceType == SourceType.WHOLESALE

                ? WHOLESALE_ITEMS_SQL

                : SALES_ITEMS_SQL;

        return jdbc.query(

            sql,

            Map.of(
                "purchaseIds",
                purchaseIds
            ),

            (rs, rowNum) ->
                new ItemRow(

                    rs.getObject(
                        "purchase_id",
                        Long.class
                    ),

                    rs.getObject(
                        "item_id",
                        Long.class
                    ),

                    rs.getString("product_id"),

                    rs.getString("product_name"),

                    rs.getString("size"),

                    rs.getString("flavour"),

                    longOrNull(
                        rs.getString("quantity")
                    ),

                    decimalOrNull(
                        rs.getString("unit_price")
                    ),

                    decimalOrNull(
                        rs.getString("line_total")
                    )
                )
        );
    }

    // =====================================================
    // HISTORICAL SALES MANAGER BATCH ALLOCATIONS
    //
    // Directly retrieves original saved batch numbers.
    //
    // Does not use current vehicle stock quantities.
    //
    // Does not infer batches from current inventory.
    // =====================================================

    private static final String SALES_BATCH_SQL = """
        SELECT

            a.id AS allocation_id,

            a.sale_item_id AS sale_item_id,

            a.vehicle_batch_stock_id
                AS vehicle_batch_stock_id,

            a.batch_number AS batch_number,

            a.quantity AS quantity

        FROM public.sales_bill_batch_allocations a

        INNER JOIN public.sales_bill_items i

            ON i.id = a.sale_item_id

        WHERE i.bill_id IN (:purchaseIds)

        ORDER BY

            a.sale_item_id ASC,

            a.id ASC
        """;

    // =====================================================
    // GROUP HISTORICAL BATCHES BY SALE ITEM ID
    // =====================================================

    public Map<Long, List<BatchAllocation>>
        findSalesBillBatchAllocations(
            List<Long> purchaseIds
        ) {

        if (
            purchaseIds == null ||
            purchaseIds.isEmpty()
        ) {

            return Map.of();
        }

        Map<Long, List<BatchAllocation>> result =
            new LinkedHashMap<>();

        jdbc.query(

            SALES_BATCH_SQL,

            Map.of(
                "purchaseIds",
                purchaseIds
            ),

            rs -> {

                Long saleItemId =
                    rs.getObject(
                        "sale_item_id",
                        Long.class
                    );

                BatchAllocation allocation =
                    new BatchAllocation(

                        rs.getObject(
                            "allocation_id",
                            Long.class
                        ),

                        rs.getObject(
                            "vehicle_batch_stock_id",
                            Long.class
                        ),

                        rs.getString(
                            "batch_number"
                        ),

                        longOrNull(
                            rs.getString("quantity")
                        )
                    );

                result
                    .computeIfAbsent(
                        saleItemId,
                        key -> new ArrayList<>()
                    )
                    .add(allocation);
            }
        );

        return result;
    }

    // =====================================================
    // NUMERIC HELPERS
    //
    // Missing saved amounts remain null.
    // Invalid amounts are not replaced with zero.
    // =====================================================

    private static BigDecimal decimalOrNull(
        String value
    ) {

        if (
            value == null ||
            value.isBlank()
        ) {

            return null;
        }

        try {

            return new BigDecimal(
                value.trim()
            );

        } catch (NumberFormatException ex) {

            return null;
        }
    }

    private static Long longOrNull(
        String value
    ) {

        if (
            value == null ||
            value.isBlank()
        ) {

            return null;
        }

        try {

            return new BigDecimal(
                value.trim()
            ).longValueExact();

        } catch (
            NumberFormatException |
            ArithmeticException ex
        ) {

            return null;
        }
    }
}