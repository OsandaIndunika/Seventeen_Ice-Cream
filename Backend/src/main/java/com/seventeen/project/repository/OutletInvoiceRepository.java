package com.seventeen.project.repository;

import com.seventeen.project.dto.OutletInvoiceDto.InvoiceHeader;
import com.seventeen.project.dto.OutletInvoiceDto.PackagedItem;
import com.seventeen.project.dto.OutletInvoiceDto.ServingItem;
import com.seventeen.project.dto.OutletInvoiceDto.BatchAllocation;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
public class OutletInvoiceRepository {

    private final JdbcTemplate jdbc;

    // =====================================================
    // UPDATED CONSTRUCTOR
    //
    // ObjectMapper dependency removed.
    //
    // PostgreSQL JSONB functions and standard JDBC
    // are used to retrieve saved serving flavours.
    //
    // No additional Jackson dependency is required.
    // =====================================================

    public OutletInvoiceRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // CONSTANTS
    // =====================================================

    private static final String FACTORY_TIME_ZONE =
            "Asia/Colombo";

    // =====================================================
    // AUTHENTICATED OUTLET MANAGER
    //
    // Retrieve the actual application user ID.
    //
    // Do not accept manager IDs supplied by the frontend.
    // Only enabled OUTLET_MANAGER accounts are permitted.
    // =====================================================

    public record OutletManagerUser(
            Long id,
            String fullName,
            String email
    ) {
    }

    // =====================================================
    // AUTHORIZED OUTLET
    //
    // Uses the verified manager_user_id column in
    // public.outlet_pos_locations.
    // =====================================================

    public record AuthorizedOutlet(
            Long outletId,
            String outletName,
            Long managerUserId,
            boolean active
    ) {
    }

    // =====================================================
    // FIND AUTHENTICATED OUTLET MANAGER
    // =====================================================

    public Optional<OutletManagerUser>
            findOutletManagerByEmail(String email) {

        if (email == null || email.isBlank()) {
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
    // FIND CURRENTLY AUTHORIZED OUTLETS
    //
    // Historical invoice viewing does not require
    // an active work shift.
    //
    // This method can also be reused by other
    // outlet reporting functionality.
    // =====================================================

    public List<AuthorizedOutlet> findAuthorizedOutlets(
            Long managerUserId
    ) {

        String sql = """
                SELECT
                    o.id AS outlet_id,
                    o.outlet_name,
                    o.manager_user_id,
                    o.active
                FROM public.outlet_pos_locations o
                WHERE o.manager_user_id = ?
                ORDER BY o.outlet_name, o.id
                """;

        return jdbc.query(
                sql,
                (rs, rowNum) ->
                        new AuthorizedOutlet(
                                rs.getLong("outlet_id"),
                                rs.getString("outlet_name"),
                                rs.getLong("manager_user_id"),
                                rs.getBoolean("active")
                        ),
                managerUserId
        );
    }

    // =====================================================
    // CURRENT FACTORY BUSINESS DATE
    //
    // Uses the database clock and Sri Lankan time zone.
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
    // GENERATED TIMESTAMP
    // =====================================================

    public OffsetDateTime getGeneratedAt() {

        return jdbc.queryForObject(
                "SELECT CURRENT_TIMESTAMP",
                OffsetDateTime.class
        );
    }

    // =====================================================
    // INVOICE NUMBER FORMAT
    //
    // Example:
    //
    // Sale ID 9 -> OUT-000009
    //
    // This is a display number derived from the original
    // saved sale ID.
    //
    // No new invoice number is written to the database.
    // =====================================================

    public static String formatInvoiceNumber(
            Long saleId
    ) {

        if (saleId == null || saleId <= 0) {

            throw new IllegalArgumentException(
                    "Invalid outlet sale ID."
            );
        }

        return String.format(
                Locale.ROOT,
                "OUT-%06d",
                saleId
        );
    }

    // =====================================================
    // ORIGINAL INVOICE HEADER SQL
    //
    // All invoice information comes from saved sales.
    //
    // No joins to current retail price tables.
    // No joins to current freezer quantities.
    //
    // Separate correlated counts prevent multiplication
    // of packaged and serving item records.
    // =====================================================

    private static final String INVOICE_HEADER_SQL = """
            SELECT
                s.id AS sale_id,

                s.receipt_key,

                s.outlet_id,

                o.outlet_name,

                s.manager_user_id,

                u.full_name AS manager_name,

                s.total_amount,

                s.payment_method,

                s.payment_status,

                s.created_at,

                (
                    s.created_at
                    AT TIME ZONE 'Asia/Colombo'
                )::date AS business_date,

                (
                    SELECT COUNT(*)
                    FROM public.outlet_pos_sale_items p
                    WHERE p.sale_id = s.id
                ) AS packaged_item_count,

                (
                    SELECT COUNT(*)
                    FROM public.outlet_pos_serving_sale_items v
                    WHERE v.sale_id = s.id
                ) AS serving_item_count,

                COALESCE(
                    (
                        SELECT SUM(p.quantity)
                        FROM public.outlet_pos_sale_items p
                        WHERE p.sale_id = s.id
                    ),
                    0
                ) AS packaged_quantity,

                COALESCE(
                    (
                        SELECT SUM(v.quantity)
                        FROM public.outlet_pos_serving_sale_items v
                        WHERE v.sale_id = s.id
                    ),
                    0
                ) AS serving_quantity

            FROM public.outlet_pos_sales s

            JOIN public.outlet_pos_locations o
                ON o.id = s.outlet_id

            JOIN public.app_users u
                ON u.id = s.manager_user_id

            """;

    // =====================================================
    // CASH-ONLY INVOICE OWNERSHIP FILTER
    //
    // The manager may retrieve only invoices originally
    // created under their own authenticated account.
    //
    // Historical invoices remain accessible even after
    // the outlet's current manager assignment changes.
    //
    // No active shift requirement.
    //
    // Card and cheque transactions are excluded.
    // =====================================================

    private static final String OWNED_CASH_FILTER = """
            WHERE s.manager_user_id = ?
              AND s.payment_method = 'CASH'
              AND s.payment_status = 'PAID'
            """;

    // =====================================================
    // INVOICE HEADER ROW MAPPER
    //
    // Existing DTO constructor preserved.
    // =====================================================

    private final RowMapper<InvoiceHeader>
            invoiceHeaderMapper = (rs, rowNum) -> {

        long saleId =
                rs.getLong("sale_id");

        long packagedItemCount =
                rs.getLong("packaged_item_count");

        long servingItemCount =
                rs.getLong("serving_item_count");

        long packagedQuantity =
                rs.getLong("packaged_quantity");

        long servingQuantity =
                rs.getLong("serving_quantity");

        return new InvoiceHeader(

                saleId,

                formatInvoiceNumber(saleId),

                rs.getObject(
                        "receipt_key",
                        UUID.class
                ),

                rs.getLong("outlet_id"),

                rs.getString("outlet_name"),

                rs.getLong("manager_user_id"),

                rs.getString("manager_name"),

                rs.getBigDecimal("total_amount"),

                rs.getString("payment_method"),

                rs.getString("payment_status"),

                rs.getObject(
                        "created_at",
                        OffsetDateTime.class
                ),

                rs.getObject(
                        "business_date",
                        LocalDate.class
                ),

                packagedItemCount,

                servingItemCount,

                packagedQuantity,

                servingQuantity,

                Math.addExact(
                        packagedQuantity,
                        servingQuantity
                )
        );
    };

    // =====================================================
    // INTERNAL HISTORY FILTER
    //
    // SQL parameters are bound using JdbcTemplate.
    //
    // No user-supplied values are directly concatenated
    // into the SQL query.
    // =====================================================

    private record InvoiceFilter(
            String sql,
            List<Object> parameters
    ) {
    }

    // =====================================================
    // BUILD INVOICE HISTORY FILTER
    //
    // Both reporting dates are inclusive.
    //
    // Timestamp range:
    //
    // created_at >= beginning of fromDate
    // created_at < beginning of day after toDate
    //
    // This preserves all records on the final day,
    // including records containing fractional seconds.
    // =====================================================

    private InvoiceFilter buildHistoryFilter(
            Long managerUserId,
            LocalDate fromDate,
            LocalDate toDate,
            Long saleId
    ) {

        StringBuilder sql =
                new StringBuilder(
                        OWNED_CASH_FILTER
                );

        List<Object> parameters =
                new ArrayList<>();

        parameters.add(managerUserId);

        sql.append("""
                  AND s.created_at >= (
                      CAST(? AS date)::timestamp
                      AT TIME ZONE 'Asia/Colombo'
                  )
                  AND s.created_at < (
                      (CAST(? AS date) + 1)::timestamp
                      AT TIME ZONE 'Asia/Colombo'
                  )
                """);

        parameters.add(fromDate);

        parameters.add(toDate);

        // Optional exact invoice ID search.

        if (saleId != null) {

            sql.append("""
                      AND s.id = ?
                    """);

            parameters.add(saleId);
        }

        return new InvoiceFilter(
                sql.toString(),
                parameters
        );
    }

    // =====================================================
    // COUNT SAVED INVOICES
    //
    // Used for pagination.
    //
    // The same ownership and reporting filters are used
    // for both the count and actual invoice history.
    // =====================================================

    public long countInvoices(
            Long managerUserId,
            LocalDate fromDate,
            LocalDate toDate,
            Long saleId
    ) {

        InvoiceFilter filter =
                buildHistoryFilter(
                        managerUserId,
                        fromDate,
                        toDate,
                        saleId
                );

        String sql = """
                SELECT COUNT(*)
                FROM public.outlet_pos_sales s
                """
                + filter.sql();

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class,
                        filter.parameters().toArray()
                );

        return count == null
                ? 0L
                : count;
    }

    // =====================================================
    // RETRIEVE SAVED INVOICE HISTORY
    //
    // Most recently generated bills appear first.
    //
    // Supports:
    //
    // - Today's invoices.
    // - Historical invoices.
    // - Date ranges.
    // - Invoice number searches.
    // - Pagination.
    //
    // No original invoice is modified.
    // =====================================================

    public List<InvoiceHeader> findInvoices(
            Long managerUserId,
            LocalDate fromDate,
            LocalDate toDate,
            Long saleId,
            int page,
            int size
    ) {

        if (page < 0 || size < 1 || size > 100) {

            throw new IllegalArgumentException(
                    "Invalid invoice pagination."
            );
        }

        InvoiceFilter filter =
                buildHistoryFilter(
                        managerUserId,
                        fromDate,
                        toDate,
                        saleId
                );

        long offset =
                (long) page * size;

        List<Object> parameters =
                new ArrayList<>(
                        filter.parameters()
                );

        parameters.add(size);

        parameters.add(offset);

        String sql =
                INVOICE_HEADER_SQL
                        + filter.sql()
                        + """
                        ORDER BY
                            s.created_at DESC,
                            s.id DESC

                        LIMIT ?

                        OFFSET ?
                        """;

        return jdbc.query(
                sql,
                invoiceHeaderMapper,
                parameters.toArray()
        );
    }

    // =====================================================
    // FIND SINGLE SAVED INVOICE
    //
    // The invoice must belong to the authenticated
    // Outlet Manager.
    //
    // A bill ID alone is insufficient for access.
    // =====================================================

    public Optional<InvoiceHeader> findInvoiceById(
            Long saleId,
            Long managerUserId
    ) {

        String sql =
                INVOICE_HEADER_SQL
                        + OWNED_CASH_FILTER
                        + """
                          AND s.id = ?
                        """;

        List<InvoiceHeader> invoices =
                jdbc.query(
                        sql,
                        invoiceHeaderMapper,
                        managerUserId,
                        saleId
                );

        return invoices.stream().findFirst();
    }

    // =====================================================
    // PACKAGED PRODUCT ROW MAPPER
    //
    // Verified columns:
    //
    // id
    // sale_id
    // stock_id
    // product_id
    // product_name
    // flavour
    // quantity
    // unit_price
    // line_total
    // product_size
    //
    // product_size may be NULL for historical invoices.
    //
    // Never substitute the current product price.
    //
    // Existing original packaged item mapping retained.
    //
    // Batch allocations are attached separately after
    // all original packaged sale items are retrieved.
    // =====================================================

    private final RowMapper<PackagedItem>
            packagedItemMapper = (rs, rowNum) ->

            new PackagedItem(

                    rs.getLong("id"),

                    rs.getLong("sale_id"),

                    rs.getLong("stock_id"),

                    rs.getString("product_id"),

                    rs.getString("product_name"),

                    rs.getString("product_size"),

                    rs.getString("flavour"),

                    rs.getInt("quantity"),

                    rs.getBigDecimal("unit_price"),

                    rs.getBigDecimal("line_total")
            );

    // =====================================================
    // NEW: INTERNAL SALE ITEM BATCH ALLOCATION ROW
    //
    // Used internally to associate each retrieved
    // production batch with its original sale item.
    //
    // This is not an additional public API DTO.
    //
    // Database columns:
    //
    // outlet_sale_batch_allocations.sale_item_id
    // outlet_sale_batch_allocations.batch_id
    // outlet_sale_batch_allocations.quantity
    // product_batches.batch_number
    // =====================================================

    private record SaleItemBatchAllocationRow(

            Long saleItemId,

            BatchAllocation allocation

    ) {
    }

    // =====================================================
    // NEW: SAVED BATCH ALLOCATION ROW MAPPER
    //
    // Retrieves the real production batch information
    // associated with the original packaged sale item.
    //
    // Batch numbers are kept as Strings to preserve
    // leading zeros, letters and hyphens.
    //
    // Examples of actual database batch formats:
    //
    // 055
    // 055-P
    // 056-K
    // 057-S
    //
    // Do not use batch number as the database identity.
    //
    // Different production batch IDs may have the same
    // displayed batch number.
    // =====================================================

    private final RowMapper<SaleItemBatchAllocationRow>
            batchAllocationMapper = (rs, rowNum) -> {

        Long saleItemId =
                rs.getLong(
                        "sale_item_id"
                );

        Long batchId =
                rs.getLong(
                        "batch_id"
                );

        String batchNumber =
                rs.getString(
                        "batch_number"
                );

        int allocatedQuantity =
                rs.getInt(
                        "allocated_quantity"
                );

        // Preserve unavailable historical batch labels
        // as null rather than creating a false value.

        if (
                batchNumber != null &&
                batchNumber.isBlank()
        ) {

            batchNumber = null;
        }

        BatchAllocation allocation =
                new BatchAllocation(

                        batchId,

                        batchNumber,

                        allocatedQuantity
                );

        return new SaleItemBatchAllocationRow(

                saleItemId,

                allocation
        );
    };

    // =====================================================
    // NEW: RETRIEVE HISTORICAL SALE BATCH ALLOCATIONS
    //
    // Verified existing database tables:
    //
    // public.outlet_sale_batch_allocations
    //
    // Columns:
    //
    // id              BIGINT
    // sale_item_id    BIGINT
    // batch_id        BIGINT
    // quantity        INTEGER
    //
    // public.product_batches
    //
    // Relevant columns:
    //
    // id
    // batch_number
    //
    // Relationship:
    //
    // allocation.sale_item_id -> original sale item ID
    //
    // allocation.batch_id -> production batch ID
    //
    // IMPORTANT:
    //
    // Current freezer stock is not used.
    //
    // Current batch availability is not used.
    //
    // Current product prices are not used.
    //
    // Expired or exhausted batches are not excluded
    // from historical invoice details.
    //
    // All allocations for the requested invoice are
    // retrieved in one database query.
    //
    // Existing manager ownership, CASH payment and
    // PAID status checks are repeated.
    // =====================================================

    private Map<Long, List<BatchAllocation>>
            findPackagedBatchAllocations(

                    Long saleId,

                    Long managerUserId

            ) {

        String sql = """
                SELECT
                    a.sale_item_id,

                    a.batch_id,

                    b.batch_number,

                    a.quantity AS allocated_quantity

                FROM public.outlet_sale_batch_allocations a

                JOIN public.outlet_pos_sale_items i
                    ON i.id = a.sale_item_id

                JOIN public.outlet_pos_sales s
                    ON s.id = i.sale_id

                LEFT JOIN public.product_batches b
                    ON b.id = a.batch_id

                WHERE i.sale_id = ?

                  AND s.manager_user_id = ?

                  AND s.payment_method = 'CASH'

                  AND s.payment_status = 'PAID'

                ORDER BY
                    a.sale_item_id,
                    a.id
                """;

        List<SaleItemBatchAllocationRow> rows =
                jdbc.query(

                        sql,

                        batchAllocationMapper,

                        saleId,

                        managerUserId
                );

        // =============================================
        // GROUP ALLOCATIONS BY ORIGINAL SALE ITEM ID
        //
        // Each original sale item may have:
        //
        // - No historical allocation.
        // - One historical allocation.
        // - Multiple historical allocations.
        //
        // Group by sale_item_id, not product_id,
        // stock_id or batch_number.
        //
        // This prevents different invoice lines from
        // receiving each other's batch information.
        // =============================================

        Map<Long, List<BatchAllocation>>
                allocationsBySaleItem =
                        new LinkedHashMap<>();

        for (
                SaleItemBatchAllocationRow row :
                rows
        ) {

            allocationsBySaleItem

                    .computeIfAbsent(

                            row.saleItemId(),

                            ignored ->
                                    new ArrayList<>()
                    )

                    .add(
                            row.allocation()
                    );
        }

        return allocationsBySaleItem;
    }

    // =====================================================
    // NEW: ATTACH BATCH INFORMATION TO PACKAGED ITEM
    //
    // Uses the updated PackagedItem constructor from
    // OutletInvoiceDto.java.
    //
    // Existing original values are copied unchanged.
    //
    // Batch number display value is derived by the DTO
    // from the actual batch allocation list.
    //
    // No artificial allocation records are created.
    //
    // Missing historical allocations remain empty.
    //
    // Original quantities and financial totals are
    // never recalculated from batch quantities.
    // =====================================================

    private PackagedItem attachBatchAllocations(

            PackagedItem item,

            List<BatchAllocation> allocations

    ) {

        List<BatchAllocation> savedAllocations =
                allocations == null

                        ? List.of()

                        : List.copyOf(
                                allocations
                        );

        return new PackagedItem(

                item.id(),

                item.saleId(),

                item.stockId(),

                item.productId(),

                item.productName(),

                item.productSize(),

                item.flavour(),

                item.quantity(),

                item.unitPrice(),

                item.lineTotal(),

                savedAllocations
        );
    }

    // =====================================================
    // UPDATED: RETRIEVE ORIGINAL PACKAGED PRODUCT ITEMS
    //
    // Existing manager ownership check retained.
    //
    // STEP 1:
    // Retrieve original packaged sale items.
    //
    // STEP 2:
    // Retrieve all saved production batch allocations
    // for the same authorized invoice.
    //
    // STEP 3:
    // Attach the correct batch allocation list to each
    // original packaged sale item.
    //
    // IMPORTANT:
    //
    // Do not directly join multiple allocation rows to
    // the original packaged sale item result.
    //
    // Otherwise one packaged item could appear multiple
    // times and incorrectly increase invoice quantities
    // and financial totals.
    //
    // The number and order of original packaged sale
    // item rows remain unchanged.
    //
    // Historical invoices without batch allocations
    // remain accessible.
    //
    // Serving-only invoices do not require the additional
    // packaged batch allocation query.
    // =====================================================

    public List<PackagedItem> findPackagedItems(
            Long saleId,
            Long managerUserId
    ) {

        // =============================================
        // STEP 1: ORIGINAL PACKAGED SALE ITEMS
        //
        // Existing SQL and ownership filters preserved.
        // =============================================

        String sql = """
                SELECT
                    i.id,

                    i.sale_id,

                    i.stock_id,

                    i.product_id,

                    i.product_name,

                    i.product_size,

                    i.flavour,

                    i.quantity,

                    i.unit_price,

                    i.line_total

                FROM public.outlet_pos_sale_items i

                JOIN public.outlet_pos_sales s
                    ON s.id = i.sale_id

                WHERE i.sale_id = ?

                  AND s.manager_user_id = ?

                  AND s.payment_method = 'CASH'

                  AND s.payment_status = 'PAID'

                ORDER BY i.id
                """;

        List<PackagedItem> originalItems =
                jdbc.query(

                        sql,

                        packagedItemMapper,

                        saleId,

                        managerUserId
                );

        // =============================================
        // NO PACKAGED PRODUCTS
        //
        // Serving-only invoices remain unchanged.
        //
        // Also prevents unnecessary allocation queries
        // when no authorized packaged item is found.
        // =============================================

        if (originalItems.isEmpty()) {

            return originalItems;
        }

        // =============================================
        // STEP 2: LOAD ALL HISTORICAL BATCH ALLOCATIONS
        //
        // Uses one additional query for the invoice,
        // instead of one query per product.
        // =============================================

        Map<Long, List<BatchAllocation>>
                allocationsBySaleItem =

                        findPackagedBatchAllocations(

                                saleId,

                                managerUserId
                        );

        // =============================================
        // STEP 3: ATTACH ACTUAL BATCH INFORMATION
        //
        // Preserve the original packaged product order.
        //
        // Each original item appears exactly once.
        //
        // Old sale items with no batch records receive:
        //
        // batchNumber = null
        // batchAllocations = []
        //
        // The frontend can display "Not recorded".
        // =============================================

        List<PackagedItem> packagedItems =
                new ArrayList<>(
                        originalItems.size()
                );

        for (PackagedItem item : originalItems) {

            List<BatchAllocation> allocations =
                    allocationsBySaleItem.getOrDefault(

                            item.id(),

                            List.of()
                    );

            PackagedItem itemWithBatches =
                    attachBatchAllocations(

                            item,

                            allocations
                    );

            packagedItems.add(
                    itemWithBatches
            );
        }

        // =============================================
        // RETURN ORIGINAL ITEMS WITH SAVED BATCH DETAILS
        //
        // No payment changes.
        //
        // No stock changes.
        //
        // No additional invoice creation.
        //
        // No invoice total recalculation.
        //
        // No historical data modifications.
        // =============================================

        return packagedItems;
    }

    // =====================================================
    // FIXED: READ ORIGINAL SERVING FLAVOURS
    //
    // Previous implementation depended on:
    //
    // com.fasterxml.jackson.core
    // com.fasterxml.jackson.databind.ObjectMapper
    // TypeReference
    // JsonProcessingException
    //
    // Those dependencies have been removed.
    //
    // NEW IMPLEMENTATION:
    //
    // PostgreSQL converts the saved JSONB array into
    // a text array using its native JSONB functions.
    //
    // Java retrieves the resulting SQL array using:
    //
    // java.sql.Array
    //
    // Example saved JSONB:
    //
    // ["Chocolate"]
    //
    // Java List<String>:
    //
    // [Chocolate]
    //
    // Example saved JSONB:
    //
    // ["Vanilla", "Chocolate"]
    //
    // Java List<String>:
    //
    // [Vanilla, Chocolate]
    //
    // Original flavour order is preserved.
    // Repeated flavours are preserved.
    //
    // Invalid JSONB data is not silently converted
    // into invented flavour information.
    //
    // No additional Maven dependency is required.
    // =====================================================

    private List<String> readFlavours(
            ResultSet rs
    ) throws SQLException {

        Array sqlArray =
                rs.getArray("flavours");

        if (sqlArray == null) {

            throw new SQLException(
                    "Saved serving flavour data is missing "
                            + "or is not a valid array."
            );
        }

        try {

            Object rawArray =
                    sqlArray.getArray();

            if (!(rawArray instanceof Object[])) {

                throw new SQLException(
                        "Saved serving flavour data is invalid."
                );
            }

            Object[] values =
                    (Object[]) rawArray;

            List<String> flavours =
                    new ArrayList<>(
                            values.length
                    );

            // Preserve original flavour order.
            //
            // Do not use a Set because repeated flavours
            // may represent multiple scoops.

            for (Object value : values) {

                if (!(value instanceof String)) {

                    throw new SQLException(
                            "Saved serving item contains "
                                    + "an invalid flavour."
                    );
                }

                String flavour =
                        (String) value;

                if (flavour.isBlank()) {

                    throw new SQLException(
                            "Saved serving item contains "
                                    + "an empty flavour."
                    );
                }

                // Preserve the original saved value.

                flavours.add(flavour);
            }

            return List.copyOf(flavours);

        } finally {

            // Release JDBC array resources.

            sqlArray.free();
        }
    }

    // =====================================================
    // UPDATED: SERVING ITEM ROW MAPPER
    //
    // IMPORTANT:
    //
    // Your actual database column is corn_type.
    //
    // It is intentionally not changed to cone_type.
    //
    // Uses the saved item_name, scoop_count,
    // flavours, quantity, unit_price and line_total.
    //
    // Jackson parsing has been replaced with the
    // standard JDBC readFlavours method.
    //
    // The existing ServingItem DTO constructor
    // and response structure remain unchanged.
    //
    // Batch number functionality is added only to
    // packaged sale items.
    // =====================================================

    private ServingItem mapServingItem(
            ResultSet rs,
            int rowNum
    ) throws SQLException {

        return new ServingItem(

                rs.getLong("id"),

                rs.getLong("sale_id"),

                rs.getLong("serving_option_id"),

                rs.getString("item_name"),

                rs.getString("corn_type"),

                rs.getInt("scoop_count"),

                readFlavours(rs),

                rs.getInt("quantity"),

                rs.getBigDecimal("unit_price"),

                rs.getBigDecimal("line_total"),

                rs.getObject(
                        "created_at",
                        OffsetDateTime.class
                )
        );
    }

    // =====================================================
    // UPDATED: RETRIEVE ORIGINAL SERVING ITEMS
    //
    // Small cones.
    // Waffle cones.
    // Waffle cups.
    // Single flavour servings.
    // Mixed flavour servings.
    //
    // Original serving options and prices are preserved.
    //
    // No stock deduction is performed.
    //
    // =====================================================
    // JACKSON ERROR FIX
    // =====================================================
    //
    // Previous SQL:
    //
    // i.flavours::text AS flavours
    //
    // Required a Java JSON parser.
    //
    // Updated SQL:
    //
    // Convert JSONB into a PostgreSQL text array.
    //
    // jsonb_typeof validates the original JSONB type.
    //
    // jsonb_array_elements extracts original values.
    //
    // WITH ORDINALITY preserves original array order.
    //
    // Non-string JSON elements become SQL NULL and
    // are rejected by the Java readFlavours method.
    //
    // No stored JSONB record is modified.
    //
    // Existing invoice ownership validation,
    // CASH-only filtering and PAID status filtering
    // remain unchanged.
    // =====================================================

    public List<ServingItem> findServingItems(
            Long saleId,
            Long managerUserId
    ) {

        String sql = """
                SELECT
                    i.id,

                    i.sale_id,

                    i.serving_option_id,

                    i.item_name,

                    i.corn_type,

                    i.scoop_count,

                    CASE

                        WHEN jsonb_typeof(i.flavours) = 'array'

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
                                i.flavours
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

                    i.quantity,

                    i.unit_price,

                    i.line_total,

                    i.created_at

                FROM public.outlet_pos_serving_sale_items i

                JOIN public.outlet_pos_sales s
                    ON s.id = i.sale_id

                WHERE i.sale_id = ?

                  AND s.manager_user_id = ?

                  AND s.payment_method = 'CASH'

                  AND s.payment_status = 'PAID'

                ORDER BY i.id
                """;

        return jdbc.query(
                sql,
                this::mapServingItem,
                saleId,
                managerUserId
        );
    }
}