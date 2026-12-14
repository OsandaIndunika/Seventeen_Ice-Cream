package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Service
@PreAuthorize("hasRole('ADMIN')")
public class AdminPriceManagementService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    // =====================================================
    // EXISTING DATABASE TABLES
    //
    // Wholesale selling prices:
    // public.wholesale_price_catalog
    //
    // Product information:
    // public.wholesale_products
    //
    // Retail selling prices:
    // public.outlet_pos_retail_prices
    //
    // Cone and waffle cup prices:
    // public.outlet_pos_serving_options
    // =====================================================

    private static final String WHOLESALE_TABLE =
            "wholesale_price_catalog";

    private static final String RETAIL_TABLE =
            "outlet_pos_retail_prices";

    private static final String SERVING_TABLE =
            "outlet_pos_serving_options";

    private static final Set<String> ALLOWED_PRICE_TABLES =
            Set.of(
                    WHOLESALE_TABLE,
                    RETAIL_TABLE,
                    SERVING_TABLE
            );

    // Maximum value supported by NUMERIC(10, 2).
    // Compatible with the existing price history table.

    private static final BigDecimal MAX_PRICE =
            new BigDecimal("99999999.99");

    private static final int HISTORY_LIMIT = 200;

    public AdminPriceManagementService(
            JdbcTemplate jdbc,
            ObjectMapper objectMapper
    ) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    // =====================================================
    // UPDATE REQUEST DTO
    //
    // expectedPrice:
    // Price displayed when the Admin opened the edit form.
    //
    // newPrice:
    // New selling price entered by the Admin.
    //
    // No price change reason is required.
    // =====================================================

    public record UpdatePriceRequest(
            BigDecimal expectedPrice,
            BigDecimal newPrice
    ) {}

    // =====================================================
    // VALIDATION EXCEPTIONS
    // =====================================================

    private ResponseStatusException bad(String message) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException conflict(String message) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    private ResponseStatusException notFound(String message) {

        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    // =====================================================
    // IDENTIFY AUTHENTICATED ADMINISTRATOR
    //
    // Existing authentication functionality preserved.
    // =====================================================

    private long adminId(String email) {

        if (email == null || email.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in again"
            );
        }

        List<Long> ids = jdbc.queryForList(
                """
                SELECT id

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'ADMIN'

                  AND enabled = TRUE
                """,
                Long.class,
                email.trim()
        );

        if (ids.size() != 1) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "An active Administrator account is required"
            );
        }

        return ids.get(0);
    }

    // =====================================================
    // VALIDATE PRODUCT ID
    // =====================================================

    private String validateProductId(String productId) {

        if (
                productId == null ||
                productId.isBlank() ||
                productId.trim().length() > 40
        ) {

            throw bad(
                    "A valid product ID is required"
            );
        }

        return productId.trim();
    }

    // =====================================================
    // VALIDATE FLAVOUR
    //
    // Wholesale prices are flavour-specific.
    // Original database flavour values are preserved.
    // =====================================================

    private String validateFlavour(String flavour) {

        if (
                flavour == null ||
                flavour.isBlank() ||
                flavour.trim().length() > 100
        ) {

            throw bad(
                    "A valid product flavour is required"
            );
        }

        return flavour.trim();
    }

    // =====================================================
    // VALIDATE MONETARY VALUE
    //
    // - Must be positive.
    // - Maximum two decimal places.
    // - Must fit NUMERIC(10, 2).
    // - No floating-point calculations.
    // =====================================================

    private BigDecimal validatePrice(
            BigDecimal price,
            String field
    ) {

        if (price == null) {

            throw bad(
                    field + " is required"
            );
        }

        if (price.compareTo(BigDecimal.ZERO) <= 0) {

            throw bad(
                    field + " must be greater than zero"
            );
        }

        if (price.compareTo(MAX_PRICE) > 0) {

            throw bad(
                    field + " exceeds the supported maximum"
            );
        }

        try {

            return price.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw bad(
                    field +
                    " must contain no more than two decimal places"
            );
        }
    }

    // =====================================================
    // VALIDATE UPDATE REQUEST
    //
    // No reason parameter is required.
    // =====================================================

    private void validateRequest(
            UpdatePriceRequest request
    ) {

        if (request == null) {

            throw bad(
                    "Price update details are required"
            );
        }

        validatePrice(
                request.expectedPrice(),
                "Expected price"
        );

        validatePrice(
                request.newPrice(),
                "New price"
        );
    }

    // =====================================================
    // CONVERT DATABASE NUMERIC VALUE
    // =====================================================

    private BigDecimal decimalOf(Object value) {

        if (value == null) {

            return null;
        }

        if (value instanceof BigDecimal decimal) {

            return decimal;
        }

        try {

            return new BigDecimal(
                    String.valueOf(value)
            );

        } catch (NumberFormatException ex) {

            throw conflict(
                    "The existing database price is invalid"
            );
        }
    }

    // =====================================================
    // VALIDATE INTERNAL TABLE NAME
    //
    // Table names are selected only from the server-side
    // allowlist.
    //
    // User input is never used as a SQL table name.
    // =====================================================

    private String qualifiedTable(String table) {

        if (!ALLOWED_PRICE_TABLES.contains(table)) {

            throw new IllegalArgumentException(
                    "Unsupported price table"
            );
        }

        return "public." + table;
    }

    // =====================================================
    // JSON HELPERS
    // =====================================================

    private Map<String, Object> parseJson(String json) {

        try {

            return objectMapper.readValue(
                    json,
                    new TypeReference<
                            LinkedHashMap<String, Object>
                    >() {}
            );

        } catch (Exception ex) {

            throw new IllegalStateException(
                    "Unable to read database price information",
                    ex
            );
        }
    }

    private String toJson(
            Map<String, Object> value
    ) {

        try {

            return objectMapper.writeValueAsString(
                    value
            );

        } catch (Exception ex) {

            throw new IllegalStateException(
                    "Unable to encode price information",
                    ex
            );
        }
    }

    // =====================================================
    // DISCOVER EXISTING TABLE PRIMARY KEY
    //
    // Supports single-column and composite primary keys.
    //
    // wholesale_price_catalog:
    // product_id + flavour
    //
    // Retail and serving table keys continue to be
    // discovered from PostgreSQL.
    // =====================================================

    private List<String> primaryKeyColumns(
            String table
    ) {

        qualifiedTable(table);

        List<String> columns = jdbc.queryForList(
                """
                SELECT kcu.column_name

                FROM information_schema.table_constraints tc

                JOIN information_schema.key_column_usage kcu
                  ON kcu.constraint_catalog =
                     tc.constraint_catalog
                 AND kcu.constraint_schema =
                     tc.constraint_schema
                 AND kcu.constraint_name =
                     tc.constraint_name
                 AND kcu.table_schema =
                     tc.table_schema
                 AND kcu.table_name =
                     tc.table_name

                WHERE tc.table_schema = 'public'

                  AND tc.table_name = ?

                  AND tc.constraint_type = 'PRIMARY KEY'

                ORDER BY kcu.ordinal_position
                """,
                String.class,
                table
        );

        if (columns.isEmpty()) {

            throw conflict(
                    "No primary key was found in " + table +
                    ". Verify the existing database schema."
            );
        }

        return columns;
    }

    // =====================================================
    // BUILD EXACT DATABASE ROW IDENTITY
    // =====================================================

    private Map<String, Object> extractSourceKey(
            Map<String, Object> row,
            List<String> primaryKeys
    ) {

        Map<String, Object> key =
                new LinkedHashMap<>();

        for (String column : primaryKeys) {

            Object value = row.get(column);

            if (value == null) {

                throw conflict(
                        "A price record contains an invalid primary key"
                );
            }

            key.put(
                    column,
                    value
            );
        }

        return key;
    }

    // =====================================================
    // GENERATE URL-SAFE PRICE RECORD ID
    //
    // Encodes the actual existing database primary key.
    //
    // Wholesale product and flavour are encoded together.
    // Authorization is handled separately.
    // =====================================================

    private String encodePriceId(
            Map<String, Object> sourceKey
    ) {

        return Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(
                        toJson(sourceKey)
                                .getBytes(StandardCharsets.UTF_8)
                );
    }

    // =====================================================
    // DECODE AND VALIDATE PRICE RECORD ID
    // =====================================================

    private Map<String, Object> decodePriceId(
            String priceId,
            List<String> primaryKeys
    ) {

        if (
                priceId == null ||
                priceId.isBlank() ||
                priceId.length() > 4096
        ) {

            throw bad(
                    "Invalid price record ID"
            );
        }

        Map<String, Object> key;

        try {

            String json = new String(
                    Base64.getUrlDecoder()
                            .decode(priceId),
                    StandardCharsets.UTF_8
            );

            key = objectMapper.readValue(
                    json,
                    new TypeReference<
                            LinkedHashMap<String, Object>
                    >() {}
            );

        } catch (Exception ex) {

            throw bad(
                    "Invalid price record ID"
            );
        }

        if (
                key == null ||
                !key.keySet().equals(
                        Set.copyOf(primaryKeys)
                )
        ) {

            throw bad(
                    "Price record ID does not match the existing table key"
            );
        }

        for (Object value : key.values()) {

            if (
                    value == null ||
                    value instanceof Map ||
                    value instanceof List
            ) {

                throw bad(
                        "Invalid price record key"
                );
            }
        }

        return key;
    }

    // =====================================================
    // FIND EXISTING WHOLESALE PRODUCT
    //
    // Used when recording wholesale or retail price changes.
    //
    // If a serving option does not have a matching
    // wholesale product, history.product_id remains NULL.
    // =====================================================

    private String existingProductId(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        String productId =
                String.valueOf(value);

        if (
                productId.isBlank() ||
                productId.length() > 40
        ) {

            return null;
        }

        Boolean exists = jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1

                    FROM public.wholesale_products

                    WHERE id = ?
                )
                """,
                Boolean.class,
                productId
        );

        return Boolean.TRUE.equals(exists)
                ? productId
                : null;
    }

    // =====================================================
    // NEW: BUILD WHOLESALE SOURCE KEY
    //
    // The actual catalogue primary key consists of:
    //
    // product_id + flavour
    //
    // This ensures changing the Vanilla price does not
    // change the Chocolate or Fruit & Nut price.
    // =====================================================

    private Map<String, Object> wholesaleSourceKey(
            String productId,
            String flavour
    ) {

        Map<String, Object> sourceKey =
                new LinkedHashMap<>();

        sourceKey.put(
                "product_id",
                productId
        );

        sourceKey.put(
                "flavour",
                flavour
        );

        return sourceKey;
    }

    // =====================================================
    // NEW: FORMAT WHOLESALE PRICE ROW
    //
    // Preserves the existing response fields and adds
    // the flavour-specific price identity.
    // =====================================================

    private Map<String, Object> formatWholesalePriceRow(
            Map<String, Object> row
    ) {

        String productId =
                String.valueOf(
                        row.get("productId")
                );

        Object rawFlavour =
                row.get("flavour");

        if (
                rawFlavour == null ||
                rawFlavour.toString().isBlank()
        ) {

            throw conflict(
                    "A wholesale price record has no valid flavour"
            );
        }

        String flavour =
                rawFlavour.toString();

        BigDecimal price =
                decimalOf(
                        row.get("unitPrice")
                );

        Map<String, Object> sourceKey =
                wholesaleSourceKey(
                        productId,
                        flavour
                );

        Map<String, Object> result =
                new LinkedHashMap<>(row);

        result.put(
                "productId",
                productId
        );

        result.put(
                "flavour",
                flavour
        );

        result.put(
                "priceId",
                encodePriceId(sourceKey)
        );

        result.put(
                "sourceTable",
                WHOLESALE_TABLE
        );

        result.put(
                "sourceKey",
                sourceKey
        );

        result.put(
                "unitPrice",
                price
        );

        result.put(
                "wholesalePrice",
                price
        );

        result.put(
                "priceType",
                "WHOLESALE"
        );

        result.put(
                "priceCategory",
                "WHOLESALE_PRODUCT"
        );

        return result;
    }

    // =====================================================
    // CORRECTED: GET WHOLESALE PRODUCT PRICES
    //
    // Authoritative selling price:
    //
    // public.wholesale_price_catalog.unit_price
    //
    // Product names and sizes:
    //
    // public.wholesale_products
    //
    // One price record per product and flavour.
    //
    // wholesale_products.unit_price is NOT used.
    //
    // wholesale_products.retail_price is NOT used.
    //
    // Admin can view active and inactive product records,
    // preserving the original Admin listing behaviour.
    // =====================================================

    private List<Map<String, Object>> wholesalePrices() {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT

                            p.id AS "productId",

                            p.name AS "productName",

                            p.size AS "size",

                            c.flavour AS "flavour",

                            c.unit_price AS "wholesalePrice",

                            c.unit_price AS "unitPrice",

                            p.active AS "active",

                            c.updated_at AS "priceUpdatedAt",

                            c.updated_at AS "updatedAt"

                        FROM public.wholesale_price_catalog c

                        JOIN public.wholesale_products p
                          ON p.id = c.product_id

                        ORDER BY
                            CASE p.id
                                WHEN '1l-tub' THEN 1
                                WHEN '2l-tub' THEN 2
                                WHEN '4l-bag' THEN 3
                                WHEN '500ml-tub' THEN 4
                                WHEN 'ice-cream-cup' THEN 5
                                WHEN 'ice-packet' THEN 6
                                WHEN 'popsicle' THEN 7
                                WHEN 'yoghurt-drink' THEN 8
                                ELSE 9
                            END,

                            p.id,

                            c.flavour
                        """
                );

        List<Map<String, Object>> result =
                new ArrayList<>();

        for (Map<String, Object> row : rows) {

            result.add(
                    formatWholesalePriceRow(row)
            );
        }

        return result;
    }

    // =====================================================
    // FORMAT EXISTING RETAIL / SERVING PRICE ROW
    //
    // Existing functionality preserved.
    //
    // Preserves original database fields in sourceData.
    //
    // Exposes standard camelCase fields for React.
    // =====================================================

    private Map<String, Object> formatPriceRow(
            String table,
            Map<String, Object> row,
            BigDecimal unitPrice,
            List<String> primaryKeys
    ) {

        Map<String, Object> sourceKey =
                extractSourceKey(
                        row,
                        primaryKeys
                );

        Map<String, Object> result =
                new LinkedHashMap<>();

        result.put(
                "priceId",
                encodePriceId(sourceKey)
        );

        result.put(
                "sourceTable",
                table
        );

        result.put(
                "sourceKey",
                sourceKey
        );

        result.put(
                "productId",
                row.get("product_id")
        );

        result.put(
                "productName",
                firstValue(
                        row,
                        "product_name",
                        "name",
                        "display_name",
                        "option_name",
                        "serving_name",
                        "label"
                )
        );

        result.put(
                "size",
                row.get("size")
        );

        result.put(
                "flavour",
                row.get("flavour")
        );

        result.put(
                "outletId",
                row.get("outlet_id")
        );

        result.put(
                "servingOptionId",
                row.get("serving_option_id")
        );

        result.put(
                "servingType",
                row.get("serving_type")
        );

        result.put(
                "unitPrice",
                unitPrice
        );

        result.put(
                "retailPrice",
                unitPrice
        );

        result.put(
                "priceType",
                "RETAIL"
        );

        result.put(
                "priceCategory",
                SERVING_TABLE.equals(table)
                        ? "SERVING_OPTION"
                        : "RETAIL_PRODUCT"
        );

        result.put(
                "active",
                firstValue(
                        row,
                        "active",
                        "is_active",
                        "enabled"
                )
        );

        result.put(
                "sourceData",
                row
        );

        return result;
    }

    private Object firstValue(
            Map<String, Object> row,
            String... fields
    ) {

        for (String field : fields) {

            Object value =
                    row.get(field);

            if (
                    value != null &&
                    !String.valueOf(value).isBlank()
            ) {

                return value;
            }
        }

        return null;
    }

    // =====================================================
    // READ EXISTING RETAIL / SERVING PRICES
    //
    // Existing functionality preserved.
    //
    // Retrieves original records without creating
    // or modifying prices.
    // =====================================================

    private List<Map<String, Object>> readPriceTable(
            String table
    ) {

        String qualified =
                qualifiedTable(table);

        List<String> primaryKeys =
                primaryKeyColumns(table);

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT

                            to_jsonb(t)::TEXT AS row_data,

                            t.unit_price AS unit_price

                        FROM
                        """ + " " + qualified + " t"
                );

        List<Map<String, Object>> result =
                new ArrayList<>();

        for (Map<String, Object> row : rows) {

            Map<String, Object> source =
                    parseJson(
                            String.valueOf(
                                    row.get("row_data")
                            )
                    );

            BigDecimal price =
                    decimalOf(
                            row.get("unit_price")
                    );

            result.add(
                    formatPriceRow(
                            table,
                            source,
                            price,
                            primaryKeys
                    )
            );
        }

        result.sort(
                (first, second) -> {

                    String firstName =
                            String.valueOf(
                                    first.get("productName")
                            );

                    String secondName =
                            String.valueOf(
                                    second.get("productName")
                            );

                    int comparison =
                            firstName.compareToIgnoreCase(
                                    secondName
                            );

                    if (comparison != 0) {

                        return comparison;
                    }

                    return String.valueOf(
                            first.get("priceId")
                    ).compareTo(
                            String.valueOf(
                                    second.get("priceId")
                            )
                    );
                }
        );

        return result;
    }

    // =====================================================
    // GET ALL PRICE LISTS
    //
    // GET /api/admin/prices
    //
    // Wholesale:
    // public.wholesale_price_catalog
    //
    // Retail:
    // public.outlet_pos_retail_prices
    //
    // Serving options:
    // public.outlet_pos_serving_options
    //
    // Existing response structure preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getPrices(
            String email
    ) {

        adminId(email);

        List<Map<String, Object>> wholesale =
                wholesalePrices();

        List<Map<String, Object>> retail =
                readPriceTable(RETAIL_TABLE);

        List<Map<String, Object>> serving =
                readPriceTable(SERVING_TABLE);

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                true
        );

        response.put(
                "wholesalePrices",
                wholesale
        );

        response.put(
                "retailPrices",
                retail
        );

        response.put(
                "servingOptions",
                serving
        );

        response.put(
                "wholesaleProductCount",
                wholesale.size()
        );

        response.put(
                "retailPriceCount",
                retail.size()
        );

        response.put(
                "servingOptionCount",
                serving.size()
        );

        return response;
    }

    // =====================================================
    // GET RETAIL PRICES
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getRetailPrices(
            String email
    ) {

        adminId(email);

        return readPriceTable(
                RETAIL_TABLE
        );
    }

    // =====================================================
    // GET SERVING OPTION PRICES
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getServingOptions(
            String email
    ) {

        adminId(email);

        return readPriceTable(
                SERVING_TABLE
        );
    }

    // =====================================================
    // CORRECTED: VERIFY WHOLESALE CATALOGUE STORAGE
    //
    // wholesale_price_catalog is the actual physical
    // price catalogue table.
    //
    // The previous implementation incorrectly rejected
    // the table when its type was BASE TABLE.
    //
    // The existing physical table is now accepted.
    //
    // No attempt is made to synchronize or update the
    // unused wholesale_products.unit_price field.
    // =====================================================

    private void verifyWholesaleCatalogue() {

        List<String> types =
                jdbc.queryForList(
                        """
                        SELECT table_type

                        FROM information_schema.tables

                        WHERE table_schema = 'public'

                          AND table_name =
                              'wholesale_price_catalog'
                        """,
                        String.class
                );

        if (!types.contains("BASE TABLE")) {

            throw conflict(
                    "The wholesale_price_catalog physical table " +
                    "could not be verified. " +
                    "Check the existing PostgreSQL schema."
            );
        }

        List<String> primaryKeys =
                primaryKeyColumns(
                        WHOLESALE_TABLE
                );

        if (
                primaryKeys.size() != 2 ||
                !Set.copyOf(primaryKeys).equals(
                        Set.of(
                                "product_id",
                                "flavour"
                        )
                )
        ) {

            throw conflict(
                    "The wholesale price catalogue must have " +
                    "product_id and flavour as its primary key."
            );
        }
    }

    // =====================================================
    // NEW: RESOLVE WHOLESALE PRICE RECORD ID
    //
    // Preferred identifier:
    //
    // Encoded priceId containing product_id + flavour.
    //
    // Backward compatibility:
    //
    // A plain productId is accepted only when that product
    // has exactly one wholesale price record.
    //
    // Products containing several flavours require the
    // exact encoded priceId.
    //
    // Never update multiple flavours accidentally.
    // =====================================================

    private Map<String, Object> resolveWholesaleSourceKey(
            String priceId
    ) {

        if (
                priceId == null ||
                priceId.isBlank() ||
                priceId.length() > 4096
        ) {

            throw bad(
                    "A valid wholesale price record ID is required"
            );
        }

        String requestedId =
                priceId.trim();

        // Support an existing plain product ID only when
        // it uniquely identifies one catalogue record.

        if (
                requestedId.length() <= 40 &&
                existingProductId(requestedId) != null
        ) {

            List<Map<String, Object>> variants =
                    jdbc.queryForList(
                            """
                            SELECT

                                product_id AS "productId",

                                flavour AS "flavour"

                            FROM public.wholesale_price_catalog

                            WHERE product_id = ?

                            ORDER BY flavour
                            """,
                            requestedId
                    );

            if (variants.isEmpty()) {

                throw notFound(
                        "No wholesale price exists for product: " +
                        requestedId
                );
            }

            if (variants.size() != 1) {

                throw bad(
                        "This product contains multiple flavour prices. " +
                        "Select the exact flavour price and use its priceId."
                );
            }

            return wholesaleSourceKey(
                    requestedId,
                    String.valueOf(
                            variants.get(0).get("flavour")
                    )
            );
        }

        // Decode the exact product and flavour identity.

        Map<String, Object> sourceKey =
                decodePriceId(
                        requestedId,
                        List.of(
                                "product_id",
                                "flavour"
                        )
                );

        Object rawProductId =
                sourceKey.get("product_id");

        Object rawFlavour =
                sourceKey.get("flavour");

        if (
                !(rawProductId instanceof String) ||
                !(rawFlavour instanceof String)
        ) {

            throw bad(
                    "Invalid wholesale product or flavour identity"
            );
        }

        String productId =
                validateProductId(
                        rawProductId.toString()
                );

        String flavour =
                rawFlavour.toString();

        validateFlavour(flavour);

        // Preserve exact catalogue flavour spelling
        // and whitespace for the primary-key lookup.

        return wholesaleSourceKey(
                productId,
                flavour
        );
    }

    // =====================================================
    // CHECK CONCURRENT PRICE MODIFICATION
    //
    // Prevents an administrator from overwriting a price
    // that changed after the edit form was opened.
    // =====================================================

    private void verifyExpectedPrice(
            BigDecimal currentPrice,
            BigDecimal expectedPrice
    ) {

        if (
                currentPrice == null ||
                currentPrice.compareTo(
                        BigDecimal.ZERO
                ) <= 0
        ) {

            throw conflict(
                    "The existing product price is missing or invalid"
            );
        }

        if (
                currentPrice.compareTo(
                        expectedPrice
                ) != 0
        ) {

            throw conflict(
                    "The selling price has changed since you opened " +
                    "this form. Current price: Rs. " +
                    currentPrice.toPlainString() +
                    ". Refresh the price list and try again."
            );
        }
    }

    // =====================================================
    // SAVE PRICE CHANGE HISTORY
    //
    // No reason parameter is required.
    //
    // Existing change_reason column is preserved,
    // but NULL is stored for new price modifications.
    //
    // Automatically records:
    //
    // - Product ID.
    // - Wholesale or retail price type.
    // - Previous selling price.
    // - New selling price.
    // - Authenticated Administrator ID.
    // - Date and time.
    // - Original source table.
    // - Original source record identity.
    //
    // Must execute inside the update transaction.
    // =====================================================

    private long recordHistory(
            String productId,
            String priceType,
            BigDecimal oldPrice,
            BigDecimal newPrice,
            long administratorId,
            String sourceTable,
            Map<String, Object> sourceKey
    ) {

        Long historyId =
                jdbc.queryForObject(
                        """
                        INSERT INTO public.product_price_history
                        (
                            product_id,

                            price_type,

                            old_price,

                            new_price,

                            change_reason,

                            changed_by,

                            changed_at,

                            source_table,

                            source_key
                        )

                        VALUES (
                            ?,
                            ?,
                            ?,
                            ?,
                            NULL,
                            ?,
                            CURRENT_TIMESTAMP,
                            ?,
                            CAST(? AS JSONB)
                        )

                        RETURNING id
                        """,
                        Long.class,

                        productId,

                        priceType,

                        oldPrice,

                        newPrice,

                        administratorId,

                        sourceTable,

                        toJson(sourceKey)
                );

        if (historyId == null) {

            throw new IllegalStateException(
                    "Unable to record price change history"
            );
        }

        return historyId;
    }

    // =====================================================
    // BUILD SUCCESS RESPONSE
    //
    // Existing response fields preserved.
    //
    // Wholesale price type is now identified using the
    // actual wholesale_price_catalog table.
    // =====================================================

    private Map<String, Object> updateResponse(
            String table,
            String productId,
            String priceId,
            BigDecimal oldPrice,
            BigDecimal newPrice,
            Long historyId,
            boolean changed,
            Map<String, Object> updatedRecord
    ) {

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                true
        );

        response.put(
                "changed",
                changed
        );

        response.put(
                "productId",
                productId
        );

        response.put(
                "priceId",
                priceId
        );

        response.put(
                "sourceTable",
                table
        );

        response.put(
                "priceType",
                WHOLESALE_TABLE.equals(table)
                        ? "WHOLESALE"
                        : "RETAIL"
        );

        response.put(
                "oldPrice",
                oldPrice
        );

        response.put(
                "newPrice",
                newPrice
        );

        response.put(
                "priceDifference",
                newPrice.subtract(oldPrice)
        );

        response.put(
                "historyId",
                historyId
        );

        response.put(
                "product",
                updatedRecord
        );

        response.put(
                "message",
                changed
                        ? "Selling price updated successfully"
                        : "The selling price is unchanged"
        );

        return response;
    }

    // =====================================================
    // CORRECTED: UPDATE EXISTING WHOLESALE PRODUCT PRICE
    //
    // Existing controller endpoint:
    //
    // PUT /api/admin/prices/{productId}
    //
    // The path variable can now contain the encoded
    // flavour-specific priceId.
    //
    // Actual updated table:
    //
    // public.wholesale_price_catalog
    //
    // Updated fields:
    //
    // unit_price
    // updated_at
    //
    // Existing wholesale_products base prices are untouched.
    //
    // Historical order and invoice prices are untouched.
    //
    // No reason is required.
    // =====================================================

    @Transactional
    public Map<String, Object> updateWholesalePrice(
            String email,
            String productId,
            UpdatePriceRequest request
    ) {

        // =============================================
        // VERIFY ADMINISTRATOR
        // =============================================

        long administratorId =
                adminId(email);

        // =============================================
        // VALIDATE REQUEST
        // =============================================

        validateRequest(request);

        // Verify that the existing physical catalogue
        // has the correct composite primary key.

        verifyWholesaleCatalogue();

        BigDecimal expectedPrice =
                validatePrice(
                        request.expectedPrice(),
                        "Expected price"
                );

        BigDecimal newPrice =
                validatePrice(
                        request.newPrice(),
                        "New price"
                );

        // =============================================
        // RESOLVE PRODUCT AND FLAVOUR
        // =============================================

        Map<String, Object> sourceKey =
                resolveWholesaleSourceKey(
                        productId
                );

        String id =
                String.valueOf(
                        sourceKey.get("product_id")
                );

        String flavour =
                String.valueOf(
                        sourceKey.get("flavour")
                );

        String priceId =
                encodePriceId(sourceKey);

        // =============================================
        // LOCK PARENT PRODUCT
        //
        // Uses the same lock order as the existing
        // WholesalePriceController update operation.
        //
        // Prevents concurrent changes through the two
        // Admin wholesale price update APIs from
        // modifying the same price simultaneously.
        // =============================================

        List<Map<String, Object>> products =
                jdbc.queryForList(
                        """
                        SELECT

                            id AS "productId",

                            name AS "productName",

                            size AS "size",

                            active AS "active"

                        FROM public.wholesale_products

                        WHERE id = ?

                        FOR UPDATE
                        """,
                        id
                );

        if (products.isEmpty()) {

            throw notFound(
                    "Wholesale product not found: " +
                    id
            );
        }

        if (products.size() != 1) {

            throw conflict(
                    "Unable to uniquely identify the wholesale product"
            );
        }

        Map<String, Object> product =
                products.get(0);

        // =============================================
        // LOCK EXACT WHOLESALE PRICE RECORD
        //
        // Uses both product_id and flavour.
        //
        // The existing database flavour spelling
        // is preserved.
        // =============================================

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT

                            product_id AS "productId",

                            flavour AS "flavour",

                            unit_price AS "unitPrice",

                            updated_at AS "priceUpdatedAt",

                            updated_at AS "updatedAt"

                        FROM public.wholesale_price_catalog

                        WHERE product_id = ?

                          AND flavour = ?

                        FOR UPDATE
                        """,
                        id,
                        flavour
                );

        if (rows.isEmpty()) {

            throw notFound(
                    "Wholesale price not found for " +
                    id + " / " + flavour
            );
        }

        if (rows.size() != 1) {

            throw conflict(
                    "Unable to uniquely identify the wholesale price"
            );
        }

        Map<String, Object> existing =
                new LinkedHashMap<>(
                        rows.get(0)
                );

        existing.putAll(product);

        BigDecimal oldPrice =
                decimalOf(
                        existing.get("unitPrice")
                );

        // =============================================
        // PREVENT OVERWRITING AN UPDATED PRICE
        // =============================================

        verifyExpectedPrice(
                oldPrice,
                expectedPrice
        );

        // =============================================
        // NO CHANGE REQUIRED
        //
        // No database update or history insertion
        // is performed when the price is unchanged.
        // =============================================

        if (
                oldPrice.compareTo(newPrice) == 0
        ) {

            return updateResponse(
                    WHOLESALE_TABLE,

                    id,

                    priceId,

                    oldPrice,

                    newPrice,

                    null,

                    false,

                    formatWholesalePriceRow(
                            existing
                    )
            );
        }

        // =============================================
        // UPDATE THE ACTUAL WHOLESALE CATALOGUE
        //
        // Update exactly one product/flavour record.
        //
        // Do not update wholesale_products.unit_price.
        //
        // Do not update existing sales bill prices.
        //
        // Do not update existing wholesale order prices.
        // =============================================

        List<Map<String, Object>> updatedRows =
                jdbc.queryForList(
                        """
                        UPDATE public.wholesale_price_catalog

                        SET

                            unit_price = ?,

                            updated_at =
                                CURRENT_TIMESTAMP

                        WHERE product_id = ?

                          AND flavour = ?

                        RETURNING

                            product_id AS "productId",

                            flavour AS "flavour",

                            unit_price AS "unitPrice",

                            updated_at AS "priceUpdatedAt",

                            updated_at AS "updatedAt"
                        """,
                        newPrice,
                        id,
                        flavour
                );

        if (updatedRows.size() != 1) {

            throw conflict(
                    "Exactly one wholesale price record must be updated"
            );
        }

        Map<String, Object> updated =
                new LinkedHashMap<>(
                        updatedRows.get(0)
                );

        updated.putAll(product);

        BigDecimal savedPrice =
                decimalOf(
                        updated.get("unitPrice")
                );

        if (
                savedPrice == null ||
                savedPrice.compareTo(newPrice) != 0
        ) {

            throw conflict(
                    "The database did not save the requested wholesale price"
            );
        }

        // =============================================
        // SAVE WHOLESALE PRICE CHANGE HISTORY
        //
        // Source table:
        // wholesale_price_catalog
        //
        // Source identity:
        // product_id + flavour
        //
        // No reason is required.
        //
        // If history insertion fails, the price update
        // is also rolled back.
        // =============================================

        long historyId =
                recordHistory(
                        id,

                        "WHOLESALE",

                        oldPrice,

                        savedPrice,

                        administratorId,

                        WHOLESALE_TABLE,

                        sourceKey
                );

        // =============================================
        // RETURN THE UPDATED WHOLESALE PRICE
        // =============================================

        return updateResponse(
                WHOLESALE_TABLE,

                id,

                priceId,

                oldPrice,

                savedPrice,

                historyId,

                true,

                formatWholesalePriceRow(
                        updated
                )
        );
    }

    // =====================================================
    // UPDATE EXISTING RETAIL / SERVING PRICE
    //
    // Existing functionality preserved.
    //
    // Uses the actual database primary key.
    //
    // Only the existing unit_price field is modified.
    //
    // No stock, flavour, product, outlet, serving size
    // or historical sales information is modified.
    //
    // No reason is required.
    // =====================================================

    private Map<String, Object> updateExistingPrice(
            String email,
            String table,
            String priceId,
            UpdatePriceRequest request
    ) {

        long administratorId =
                adminId(email);

        validateRequest(request);

        String qualified =
                qualifiedTable(table);

        BigDecimal expectedPrice =
                validatePrice(
                        request.expectedPrice(),
                        "Expected price"
                );

        BigDecimal newPrice =
                validatePrice(
                        request.newPrice(),
                        "New price"
                );

        List<String> primaryKeys =
                primaryKeyColumns(table);

        Map<String, Object> sourceKey =
                decodePriceId(
                        priceId,
                        primaryKeys
                );

        String sourceKeyJson =
                toJson(sourceKey);

        // =============================================
        // LOCK THE EXACT EXISTING PRICE RECORD
        // =============================================

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        "SELECT " +
                        "to_jsonb(t)::TEXT AS row_data, " +
                        "t.unit_price AS unit_price " +
                        "FROM " + qualified + " t " +
                        "WHERE to_jsonb(t) @> CAST(? AS JSONB) " +
                        "FOR UPDATE OF t",
                        sourceKeyJson
                );

        if (rows.isEmpty()) {

            throw notFound(
                    "The existing price record was not found"
            );
        }

        if (rows.size() != 1) {

            throw conflict(
                    "Unable to uniquely identify the price record"
            );
        }

        Map<String, Object> existing =
                parseJson(
                        String.valueOf(
                                rows.get(0).get("row_data")
                        )
                );

        BigDecimal oldPrice =
                decimalOf(
                        rows.get(0).get("unit_price")
                );

        verifyExpectedPrice(
                oldPrice,
                expectedPrice
        );

        String productId =
                existingProductId(
                        existing.get("product_id")
                );

        // =============================================
        // RETURN WITHOUT MODIFYING UNCHANGED PRICES
        // =============================================

        if (
                oldPrice.compareTo(newPrice) == 0
        ) {

            return updateResponse(
                    table,

                    productId,

                    priceId,

                    oldPrice,

                    newPrice,

                    null,

                    false,

                    formatPriceRow(
                            table,
                            existing,
                            oldPrice,
                            primaryKeys
                    )
            );
        }

        // =============================================
        // UPDATE EXACTLY ONE EXISTING PRICE RECORD
        //
        // Retail and serving option update functionality
        // remains unchanged.
        // =============================================

        List<Map<String, Object>> updatedRows =
                jdbc.queryForList(
                        "UPDATE " + qualified + " AS t " +
                        "SET unit_price = ? " +
                        "WHERE to_jsonb(t) @> CAST(? AS JSONB) " +
                        "RETURNING " +
                        "to_jsonb(t)::TEXT AS row_data, " +
                        "t.unit_price AS unit_price",
                        newPrice,
                        sourceKeyJson
                );

        if (updatedRows.size() != 1) {

            throw conflict(
                    "Exactly one existing price record must be updated"
            );
        }

        Map<String, Object> updated =
                parseJson(
                        String.valueOf(
                                updatedRows.get(0)
                                        .get("row_data")
                        )
                );

        BigDecimal savedPrice =
                decimalOf(
                        updatedRows.get(0)
                                .get("unit_price")
                );

        if (
                savedPrice == null ||
                savedPrice.compareTo(newPrice) != 0
        ) {

            throw conflict(
                    "The database did not save the requested retail price"
            );
        }

        // =============================================
        // RECORD PREVIOUS AND UPDATED RETAIL PRICES
        //
        // No reason parameter is required.
        // =============================================

        long historyId =
                recordHistory(
                        productId,

                        "RETAIL",

                        oldPrice,

                        savedPrice,

                        administratorId,

                        table,

                        sourceKey
                );

        return updateResponse(
                table,

                productId,

                priceId,

                oldPrice,

                savedPrice,

                historyId,

                true,

                formatPriceRow(
                        table,
                        updated,
                        savedPrice,
                        primaryKeys
                )
        );
    }

    // =====================================================
    // UPDATE EXISTING RETAIL PRODUCT PRICE
    //
    // PUT /api/admin/prices/retail/{priceId}
    //
    // Table:
    // public.outlet_pos_retail_prices
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional
    public Map<String, Object> updateRetailPrice(
            String email,
            String priceId,
            UpdatePriceRequest request
    ) {

        return updateExistingPrice(
                email,

                RETAIL_TABLE,

                priceId,

                request
        );
    }

    // =====================================================
    // UPDATE EXISTING SERVING OPTION PRICE
    //
    // PUT /api/admin/prices/serving-options/{priceId}
    //
    // Table:
    // public.outlet_pos_serving_options
    //
    // Existing cone and waffle cup functionality preserved.
    // =====================================================

    @Transactional
    public Map<String, Object> updateServingOptionPrice(
            String email,
            String priceId,
            UpdatePriceRequest request
    ) {

        return updateExistingPrice(
                email,

                SERVING_TABLE,

                priceId,

                request
        );
    }

    // =====================================================
    // PRICE HISTORY BASE QUERY
    //
    // Existing history functionality preserved.
    //
    // Reason field remains removed from the API response.
    //
    // Existing historical reasons remain stored
    // in PostgreSQL but are not displayed.
    //
    // Existing records with NULL source_table are supported.
    //
    // Product information may be NULL for an outlet-only
    // serving option that has no wholesale product ID.
    //
    // Both old and new wholesale history records remain
    // available.
    // =====================================================

    private static final String HISTORY_SELECT =
            """
            SELECT

                h.id AS "historyId",

                h.product_id AS "productId",

                p.name AS "productName",

                p.size AS "size",

                h.price_type AS "priceType",

                h.old_price AS "oldPrice",

                h.new_price AS "newPrice",

                CASE
                    WHEN h.old_price IS NULL
                        THEN NULL
                    ELSE h.new_price - h.old_price
                END AS "priceDifference",

                h.changed_by AS "changedById",

                COALESCE(
                    u.full_name,
                    'Administrator'
                ) AS "changedBy",

                h.changed_at AS "changedAt",

                h.source_table AS "sourceTable",

                h.source_key::TEXT AS "sourceKeyJson"

            FROM public.product_price_history h

            LEFT JOIN public.wholesale_products p
                ON p.id = h.product_id

            LEFT JOIN public.app_users u
                ON u.id = h.changed_by
            """;

    // =====================================================
    // FORMAT HISTORY SOURCE KEYS
    //
    // Preserves existing history response fields.
    //
    // Adds flavour information when available in
    // the source record identity.
    // =====================================================

    private List<Map<String, Object>> formatHistory(
            List<Map<String, Object>> rows
    ) {

        List<Map<String, Object>> result =
                new ArrayList<>();

        for (Map<String, Object> row : rows) {

            Map<String, Object> item =
                    new LinkedHashMap<>(row);

            Object rawKey =
                    item.remove(
                            "sourceKeyJson"
                    );

            Map<String, Object> sourceKey =
                    rawKey == null
                            ? null
                            : parseJson(
                                    String.valueOf(rawKey)
                            );

            item.put(
                    "sourceKey",
                    sourceKey
            );

            // Flavour-specific wholesale and retail history
            // can now be identified directly by React.

            item.put(
                    "flavour",
                    sourceKey == null
                            ? null
                            : sourceKey.get("flavour")
            );

            result.add(item);
        }

        return result;
    }

    // =====================================================
    // GET ALL PRICE CHANGE HISTORY
    //
    // GET /api/admin/prices/history
    //
    // Latest 200 records.
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPriceHistory(
            String email
    ) {

        adminId(email);

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        HISTORY_SELECT +
                        """
                        ORDER BY

                            h.changed_at DESC,

                            h.id DESC

                        LIMIT ?
                        """,
                        HISTORY_LIMIT
                );

        return formatHistory(rows);
    }

    // =====================================================
    // GET INDIVIDUAL PRODUCT PRICE HISTORY
    //
    // GET /api/admin/prices/{productId}/history
    //
    // Retrieves the history of all flavours belonging
    // to the selected wholesale product.
    //
    // The original plain productId is still used
    // for this history endpoint.
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getProductPriceHistory(
            String email,
            String productId
    ) {

        adminId(email);

        String id =
                validateProductId(productId);

        if (existingProductId(id) == null) {

            throw notFound(
                    "Product not found: " +
                    id
            );
        }

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        HISTORY_SELECT +
                        """
                        WHERE h.product_id = ?

                        ORDER BY

                            h.changed_at DESC,

                            h.id DESC

                        LIMIT ?
                        """,
                        id,
                        HISTORY_LIMIT
                );

        return formatHistory(rows);
    }
}