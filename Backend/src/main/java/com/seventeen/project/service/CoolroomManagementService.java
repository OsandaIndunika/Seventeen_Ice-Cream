
package com.seventeen.project.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class CoolroomManagementService {

    private final JdbcTemplate jdbc;

    // =====================================================
    // FACTORY MANAGER READ-ONLY COOLROOM MANAGEMENT
    //
    // Production batch registration, finished product
    // allocation, coolroom creation and coolroom removal
    // are managed exclusively by the Administrator.
    //
    // The Factory Manager can:
    //
    // 1. View registered active coolrooms.
    //
    // 2. View current coolroom stock quantities.
    //
    // 3. View product names and types.
    //
    // 4. View product flavours.
    //
    // 5. View production batch numbers.
    //
    // 6. View manufacturing dates.
    //
    // 7. View expiry dates.
    //
    // 8. View existing product catalogue information.
    //
    // 9. Retrieve existing production batch details.
    //
    // 10. Retrieve historical stock addition records.
    //
    // The Factory Manager cannot:
    //
    // - Create new coolrooms.
    //
    // - Delete or deactivate coolrooms.
    //
    // - Transfer stock between coolrooms.
    //
    // - Register new production batches.
    //
    // - Enter new batch manufacturing dates.
    //
    // - Enter new batch expiry dates.
    //
    // - Directly increase finished product stock.
    //
    // - Independently allocate manufactured products.
    //
    // - Modify existing production batch quantities.
    //
    // Administrator production registration:
    //
    // AdminProductionController.java
    // ProductionManagementService.java
    //
    // Administrator product allocation:
    //
    // AdminProductAllocationController.java
    // ProductAllocationService.java
    //
    // Administrator coolroom management:
    //
    // AdminCoolroomManagementController.java
    // AdminCoolroomManagementService.java
    //
    // Removed coolrooms are soft-deleted:
    //
    // active = FALSE
    //
    // deactivated_at
    //
    // deactivated_by
    //
    // Removed coolrooms are excluded from current
    // inventory views.
    //
    // Historical records remain available.
    //
    // Existing Factory Manager delivery vehicle
    // stock transfer functionality remains separate.
    //
    // No existing inventory records are deleted
    // or modified by this service.
    // =====================================================

    // =====================================================
    // EXISTING PRODUCT FLAVOUR CONFIGURATION
    //
    // Preserved for compatibility with the original
    // Factory Manager product catalogue and batch
    // retrieval endpoints.
    // =====================================================

    private static final List<String> ICE_CREAM_FLAVOURS =
            List.of(
                    "Vanilla",
                    "Chocolate",
                    "Fruit & Nut"
            );

    private static final List<String> YOGHURT_FLAVOURS =
            List.of("Yoghurt");

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing JdbcTemplate dependency preserved.
    // =====================================================

    public CoolroomManagementService(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // =====================================================
    // LEGACY CREATE COOLROOM REQUEST
    //
    // Retained only for Java source compatibility.
    //
    // Factory Manager coolroom creation is disabled.
    //
    // Actual coolroom registration is handled by:
    //
    // AdminCoolroomManagementService.java
    //
    // This DTO does not authorize database modifications.
    // =====================================================

    @Deprecated
    public record CreateCoolroomRequest(

            String coolroomName

    ) {}

    // =====================================================
    // LEGACY ADD FINISHED PRODUCT STOCK REQUEST
    //
    // Retained only for Java source compatibility.
    //
    // Factory Manager direct stock additions and
    // production batch registration are disabled.
    //
    // Original request fields remain unchanged.
    //
    // This DTO cannot be used to modify inventory
    // through this service.
    // =====================================================

    @Deprecated
    public record AddStockRequest(

            UUID operationKey,

            String productId,

            String flavour,

            Long batchId,

            String batchNumber,

            LocalDate manufacturedDate,

            LocalDate expiryDate,

            Integer quantity

    ) {}

    // =====================================================
    // EXCEPTION HELPERS
    // =====================================================

    private ResponseStatusException bad(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.BAD_REQUEST,

                message
        );
    }

    private ResponseStatusException notFound(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.NOT_FOUND,

                message
        );
    }

    // =====================================================
    // FORBIDDEN OPERATION HELPER
    //
    // Prevents obsolete stock modification methods
    // from performing database writes.
    //
    // Existing functionality preserved.
    // =====================================================

    private ResponseStatusException forbidden(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.FORBIDDEN,

                message
        );
    }

    // =====================================================
    // REQUIRED STRING VALIDATION
    //
    // Existing validation functionality preserved.
    //
    // Used by read-only product and production
    // batch retrieval methods.
    // =====================================================

    private String requiredString(

            String value,

            String field,

            int maxLength

    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            throw bad(
                    field + " is required"
            );
        }

        String cleaned =
                value.trim();

        if (
                cleaned.length() > maxLength
        ) {

            throw bad(

                    field +

                    " cannot exceed " +

                    maxLength +

                    " characters"
            );
        }

        return cleaned;
    }

    // =====================================================
    // VALIDATE COOLROOM ID
    //
    // Existing ID validation preserved.
    // =====================================================

    private void validateCoolroomId(
            Long coolroomId
    ) {

        if (
                coolroomId == null ||

                coolroomId <= 0
        ) {

            throw bad(
                    "Invalid coolroom ID"
            );
        }
    }

    // =====================================================
    // UPDATED: VALIDATE EXISTING ACTIVE COOLROOM
    //
    // Supports dynamically registered coolrooms.
    //
    // No restriction to coolroom IDs 1, 2 and 3.
    //
    // Newly created Administrator coolrooms become
    // available automatically.
    //
    // NEW CONDITION:
    //
    // active = TRUE
    //
    // Removed coolrooms are not available for
    // current inventory retrieval.
    //
    // Historical coolroom records remain in
    // PostgreSQL for auditing and foreign keys.
    //
    // No SELECT FOR UPDATE is required because
    // this service performs read-only operations.
    // =====================================================

    private Map<String, Object> requireCoolroom(
            Long coolroomId
    ) {

        validateCoolroomId(
                coolroomId
        );

        List<Map<String, Object>> rooms =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "coolroomId",

                            coolroom_name
                                AS "coolroomName"

                        FROM public.coolrooms

                        WHERE id = ?

                          AND active = TRUE
                        """,

                        coolroomId
                );

        if (rooms.isEmpty()) {

            throw notFound(

                    "Coolroom not found or has been removed"
            );
        }

        return rooms.get(0);
    }

    // =====================================================
    // VALIDATE EXISTING PRODUCT
    //
    // All existing active products are retrieved
    // from public.wholesale_products.
    //
    // Product IDs remain VARCHAR values.
    //
    // Existing product validation and response
    // structure preserved.
    //
    // Used only for read-only batch retrieval.
    // =====================================================

    private Map<String, Object> requireProduct(
            String productId
    ) {

        List<Map<String, Object>> products =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "productId",

                            name AS "productName",

                            COALESCE(
                                size,
                                ''
                            ) AS "size"

                        FROM public.wholesale_products

                        WHERE id = ?

                          AND active = TRUE
                        """,

                        productId
                );

        if (products.isEmpty()) {

            throw bad(

                    "Invalid or inactive product: " +

                    productId
            );
        }

        return products.get(0);
    }

    // =====================================================
    // GET ALLOWED PRODUCT FLAVOURS
    //
    // Existing factory product rules preserved:
    //
    // Ice cream products:
    //
    // - Vanilla
    // - Chocolate
    // - Fruit & Nut
    //
    // Yoghurt Drink:
    //
    // - Yoghurt
    //
    // No changes to existing catalogue behavior.
    // =====================================================

    private List<String> allowedFlavours(
            String productId
    ) {

        if (
                "yoghurt-drink"
                        .equals(productId)
        ) {

            return YOGHURT_FLAVOURS;
        }

        return ICE_CREAM_FLAVOURS;
    }

    // =====================================================
    // VALIDATE AND NORMALIZE FLAVOUR
    //
    // Preserves the factory's canonical spelling.
    //
    // Existing read-only batch filtering behavior
    // remains unchanged.
    // =====================================================

    private String normalizeFlavour(

            String productId,

            String flavour

    ) {

        String cleaned =
                requiredString(

                        flavour,

                        "Product flavour",

                        100
                );

        for (
                String allowed :
                allowedFlavours(productId)
        ) {

            if (
                    allowed.equalsIgnoreCase(
                            cleaned
                    )
            ) {

                return allowed;
            }
        }

        throw bad(

                "Invalid flavour for product " +

                productId +

                ". Allowed flavours: " +

                String.join(

                        ", ",

                        allowedFlavours(productId)
                )
        );
    }

    // =====================================================
    // 1. UPDATED: GET ALL REGISTERED ACTIVE COOLROOMS
    //
    // GET /api/factory-manager/coolrooms
    //
    // Includes all active coolrooms, even when empty.
    //
    // Returns existing response fields:
    //
    // coolroomId
    // coolroomName
    // totalQuantity
    // productCount
    // batchCount
    // availableBatchCount
    //
    // Existing registered coolrooms are retrieved
    // dynamically from PostgreSQL.
    //
    // NEW CONDITION:
    //
    // WHERE c.active = TRUE
    //
    // Newly created Administrator coolrooms appear
    // automatically when the inventory is refreshed.
    //
    // Removed coolrooms no longer appear in the
    // current Factory Manager coolroom list.
    //
    // Stock transferred from a removed coolroom
    // is reflected in the destination coolrooms.
    //
    // Products allocated by the Administrator
    // automatically appear in these quantities.
    //
    // Products subsequently transferred to delivery
    // vehicles are reflected in the remaining
    // current coolroom quantities.
    //
    // LEFT JOIN is preserved so that newly created
    // empty coolrooms are included.
    //
    // No stock modifications are performed.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getCoolrooms() {

        return jdbc.queryForList(

                """
                SELECT

                    c.id AS "coolroomId",

                    c.coolroom_name AS "coolroomName",

                    COALESCE(
                        SUM(cs.quantity),
                        0
                    ) AS "totalQuantity",

                    COUNT(
                        DISTINCT (
                            b.product_id,
                            LOWER(TRIM(b.flavour))
                        )
                    ) FILTER (
                        WHERE cs.id IS NOT NULL
                          AND cs.quantity > 0
                    ) AS "productCount",

                    COUNT(
                        cs.id
                    ) AS "batchCount",

                    COUNT(
                        cs.id
                    ) FILTER (
                        WHERE cs.quantity > 0
                    ) AS "availableBatchCount"

                FROM public.coolrooms c

                LEFT JOIN public.coolroom_batch_stock cs

                    ON cs.coolroom_id = c.id

                LEFT JOIN public.product_batches b

                    ON b.id = cs.batch_id

                WHERE c.active = TRUE

                GROUP BY

                    c.id,

                    c.coolroom_name

                ORDER BY

                    c.id
                """
        );
    }

    // =====================================================
    // 2. UPDATED: GET INDIVIDUAL COOLROOM INVENTORY
    //
    // GET
    // /api/factory-manager/coolrooms/{coolroomId}/inventory
    //
    // Retrieves actual existing PostgreSQL stock.
    //
    // Database sources:
    //
    // public.coolroom_batch_stock
    //
    // public.coolrooms
    //
    // public.product_batches
    //
    // public.wholesale_products
    //
    // Existing response fields:
    //
    // coolroomStockId
    // coolroomId
    // coolroomName
    // batchId
    // productId
    // productName
    // size
    // flavour
    // batchNumber
    // manufacturedDate
    // expiryDate
    // quantity
    // availableQuantity
    // createdAt
    // updatedAt
    // stockStatus
    //
    // UPDATED VALIDATION:
    //
    // 1. Validate the selected coolroom ID.
    //
    // 2. Verify that the coolroom exists.
    //
    // 3. Verify that the coolroom remains active.
    //
    // 4. Retrieve inventory only from active coolrooms.
    //
    // The additional c.active = TRUE condition
    // prevents returning inventory from a room that
    // has been deactivated after initial validation.
    //
    // Existing zero-quantity batch behavior preserved.
    //
    // Existing JSON field names preserved.
    //
    // Existing stock status calculation preserved
    // for compatibility with other components.
    //
    // The Factory Manager Coolroom Stock screen
    // uses ProductAllocationService through the
    // FactoryManagerCoolroomStockController.
    //
    // That screen uses the shared Admin stock
    // response and displays unknown expiry dates
    // separately.
    //
    // No stock quantities are modified here.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getCoolroomInventory(
                    Long coolroomId
            ) {

        // -------------------------------------------------
        // VALIDATE EXISTING ACTIVE COOLROOM
        // -------------------------------------------------

        requireCoolroom(
                coolroomId
        );

        // -------------------------------------------------
        // RETRIEVE CURRENT COOLROOM INVENTORY
        //
        // Only active coolrooms are included.
        //
        // Existing zero-quantity records are preserved
        // in this legacy inventory response.
        // -------------------------------------------------

        return jdbc.queryForList(

                """
                SELECT

                    cs.id AS "coolroomStockId",

                    c.id AS "coolroomId",

                    c.coolroom_name AS "coolroomName",

                    b.id AS "batchId",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    COALESCE(
                        p.size,
                        ''
                    ) AS "size",

                    b.flavour AS "flavour",

                    b.batch_number AS "batchNumber",

                    b.manufactured_date
                        AS "manufacturedDate",

                    b.expiry_date AS "expiryDate",

                    cs.quantity AS "quantity",

                    cs.quantity AS "availableQuantity",

                    cs.created_at AS "createdAt",

                    cs.updated_at AS "updatedAt",

                    CASE

                        WHEN cs.quantity = 0

                            THEN 'OUT_OF_STOCK'

                        WHEN b.expiry_date IS NOT NULL

                             AND b.expiry_date <
                                (
                                    CURRENT_TIMESTAMP
                                    AT TIME ZONE 'Asia/Colombo'
                                )::DATE

                            THEN 'EXPIRED'

                        ELSE 'AVAILABLE'

                    END AS "stockStatus"

                FROM public.coolroom_batch_stock cs

                JOIN public.coolrooms c

                    ON c.id = cs.coolroom_id

                JOIN public.product_batches b

                    ON b.id = cs.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                WHERE cs.coolroom_id = ?

                  AND c.active = TRUE

                ORDER BY

                    COALESCE(
                        p.name,
                        b.product_id
                    ),

                    b.product_id,

                    b.flavour,

                    b.batch_number,

                    cs.id
                """,

                coolroomId
        );
    }

    // =====================================================
    // 3. DISABLED: CREATE A NEW COOLROOM
    //
    // Previous endpoint:
    //
    // POST /api/factory-manager/coolrooms
    //
    // This endpoint has been removed from
    // CoolroomManagementController.java.
    //
    // The Java method signature remains available
    // for compatibility with existing source files.
    //
    // IMPORTANT:
    //
    // This method does not perform any SQL INSERT,
    // UPDATE or DELETE operations.
    //
    // Any invocation returns HTTP 403 Forbidden
    // for an authorized Factory Manager.
    //
    // New coolroom registration is now handled by:
    //
    // AdminCoolroomManagementController.java
    //
    // AdminCoolroomManagementService.java
    //
    // Administrator-created coolrooms initially
    // contain zero stock.
    //
    // Newly created active coolrooms automatically
    // become visible to the Factory Manager.
    //
    // Existing coolrooms remain unchanged.
    // =====================================================

    @Deprecated
    public Map<String, Object> createCoolroom(

            String email,

            CreateCoolroomRequest request

    ) {

        throw forbidden(

                "Factory Managers cannot create new coolrooms. " +

                "Coolroom registration is restricted to " +

                "Administrator management."
        );
    }

    // =====================================================
    // 4. GET EXISTING PRODUCT CATALOGUE
    //
    // GET /api/factory-manager/coolrooms/products
    //
    // Includes existing active products:
    //
    // 1l-tub
    // 2l-tub
    // 4l-bag
    // 500ml-tub
    // ice-cream-cup
    // ice-packet
    // popsicle
    // yoghurt-drink
    //
    // Product names, sizes and prices are retrieved
    // directly from public.wholesale_products.
    //
    // Original response fields:
    //
    // productId
    // productName
    // size
    // unitPrice
    // active
    // flavours
    //
    // Existing catalogue retrieval preserved for
    // compatibility with other existing modules.
    //
    // No product prices are modified.
    //
    // No production batches are created.
    //
    // No stock quantities are modified.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getProducts() {

        List<Map<String, Object>> products =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "productId",

                            name AS "productName",

                            COALESCE(
                                size,
                                ''
                            ) AS "size",

                            unit_price AS "unitPrice",

                            active

                        FROM public.wholesale_products

                        WHERE active = TRUE

                        ORDER BY

                            name,

                            size,

                            id
                        """
                );

        for (
                Map<String, Object> product :
                products
        ) {

            String productId =
                    String.valueOf(

                            product.get(
                                    "productId"
                            )
                    );

            product.put(

                    "flavours",

                    allowedFlavours(productId)
            );
        }

        return products;
    }

    // =====================================================
    // 5. UPDATED: GET EXISTING PRODUCTION BATCHES
    //
    // GET /api/factory-manager/coolrooms/batches
    //
    // Required query parameters:
    //
    // productId
    // flavour
    //
    // Existing production batch retrieval is
    // preserved as a read-only operation.
    //
    // Batch matching uses:
    //
    // - Product ID
    // - Product flavour
    //
    // Batch numbers remain strings.
    //
    // Examples:
    //
    // 055
    // 056
    // 057
    // 058
    // 058-K
    //
    // Leading zeros are preserved.
    //
    // Existing response fields:
    //
    // batchId
    // productId
    // productName
    // size
    // flavour
    // batchNumber
    // manufacturedDate
    // expiryDate
    // createdAt
    // expired
    // totalCoolroomQuantity
    //
    // UPDATED TOTAL COOLROOM QUANTITY:
    //
    // Previously, totalCoolroomQuantity was
    // calculated across every coolroom.
    //
    // Now it is calculated using only active
    // coolrooms.
    //
    // JOIN public.coolrooms c
    //
    // ON c.id = cs.coolroom_id
    //
    // AND c.active = TRUE
    //
    // When a coolroom is removed, stock is moved
    // into other active coolrooms by the Admin.
    //
    // The destination quantities are included
    // automatically when the data is refreshed.
    //
    // Production batches do not need to already be
    // stored inside a coolroom to be returned by
    // this legacy read-only endpoint.
    //
    // Historical production batches are preserved.
    //
    // This method does not register production batches
    // or increase their stock quantities.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getProductionBatches(

                    String productId,

                    String flavour

            ) {

        String validProductId =
                requiredString(

                        productId,

                        "Product ID",

                        100
                );

        requireProduct(
                validProductId
        );

        String validFlavour =
                normalizeFlavour(

                        validProductId,

                        flavour
                );

        return jdbc.queryForList(

                """
                SELECT

                    b.id AS "batchId",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    COALESCE(
                        p.size,
                        ''
                    ) AS "size",

                    b.flavour AS "flavour",

                    b.batch_number AS "batchNumber",

                    b.manufactured_date
                        AS "manufacturedDate",

                    b.expiry_date AS "expiryDate",

                    b.created_at AS "createdAt",

                    (
                        b.expiry_date IS NOT NULL

                        AND b.expiry_date <
                            (
                                CURRENT_TIMESTAMP
                                AT TIME ZONE 'Asia/Colombo'
                            )::DATE

                    ) AS "expired",

                    COALESCE(
                        (
                            SELECT SUM(cs.quantity)

                            FROM public.coolroom_batch_stock cs

                            JOIN public.coolrooms c

                                ON c.id = cs.coolroom_id

                            WHERE cs.batch_id = b.id

                              AND c.active = TRUE
                        ),
                        0
                    ) AS "totalCoolroomQuantity"

                FROM public.product_batches b

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                WHERE b.product_id = ?

                  AND LOWER(TRIM(b.flavour)) =
                      LOWER(TRIM(?))

                ORDER BY

                    b.expiry_date ASC NULLS LAST,

                    b.manufactured_date ASC NULLS LAST,

                    b.batch_number,

                    b.id
                """,

                validProductId,

                validFlavour
        );
    }

    // =====================================================
    // 6. DISABLED: ADD FINISHED PRODUCT STOCK
    //
    // Previous endpoint:
    //
    // POST
    // /api/factory-manager/coolrooms/{coolroomId}/stock
    //
    // This endpoint has been removed from
    // CoolroomManagementController.java.
    //
    // The original Java method signature remains
    // available only for source compatibility.
    //
    // Any invocation returns HTTP 403 Forbidden
    // for an authorized Factory Manager.
    //
    // REMOVED FUNCTIONALITY:
    //
    // - Factory Manager production batch creation.
    //
    // - New batch number registration.
    //
    // - Manufacturing date registration.
    //
    // - Expiry date registration.
    //
    // - Direct finished product stock additions.
    //
    // - Independent coolroom stock allocation.
    //
    // - Stock addition operation locking.
    //
    // - Stock addition operation signatures.
    //
    // - New stock addition audit record creation.
    //
    // - Independent coolroom stock quantity updates.
    //
    // These operations must not bypass the
    // Administrator production allocation workflow.
    //
    // ADMIN BATCH REGISTRATION:
    //
    // POST /api/admin/production/batches
    //
    // ADMIN PRODUCT ALLOCATION:
    //
    // POST /api/admin/sorting/allocations
    //
    // Administrator product allocation deducts
    // unallocated production quantity and increases
    // destination coolroom stock in one transaction.
    //
    // ADMIN COOLROOM MANAGEMENT:
    //
    // AdminCoolroomManagementController.java
    //
    // AdminCoolroomManagementService.java
    //
    // Handles:
    //
    // - Creation of empty coolrooms.
    //
    // - Relocation of existing coolroom stock.
    //
    // - Removal of empty or fully relocated coolrooms.
    //
    // Existing vehicle stock transfer operations
    // are handled separately through:
    //
    // FactoryDeliveryStockService.java
    //
    // No database operations are performed here.
    // =====================================================

    @Deprecated
    public Map<String, Object> addStock(

            String email,

            Long coolroomId,

            AddStockRequest request

    ) {

        throw forbidden(

                "Factory Managers cannot directly add finished " +

                "product stock or register production batches. " +

                "Use Administrator Batch Number Management " +

                "and Product Allocation."
        );
    }

    // =====================================================
    // 7. GET HISTORICAL STOCK ADDITIONS
    //
    // GET /api/factory-manager/coolrooms/history
    //
    // Retrieves previously completed Factory Manager
    // stock additions.
    //
    // Original historical records remain preserved.
    //
    // Database:
    //
    // public.coolroom_stock_additions
    //
    // Returns:
    //
    // additionId
    // operationKey
    // coolroomId
    // coolroomName
    // batchId
    // batchNumber
    // productId
    // productName
    // size
    // flavour
    // quantity
    // addedQuantity
    // previousQuantity
    // updatedQuantity
    // addedByUserId
    // addedBy
    // addedAt
    //
    // Returns the latest 200 historical records.
    //
    // IMPORTANT:
    //
    // Do not add c.active = TRUE to this query.
    //
    // Historical stock additions belonging to
    // removed coolrooms must remain available.
    //
    // Soft deletion preserves the original coolroom
    // IDs and names for historical auditing.
    //
    // The Factory Manager Coolroom Stock page does
    // not need to display this legacy history.
    //
    // Administrator manual allocation history is
    // retrieved separately from:
    //
    // public.manual_product_allocations
    //
    // Administrator coolroom relocation history:
    //
    // public.coolroom_stock_transfers
    //
    // Administrator coolroom removal history:
    //
    // public.coolroom_removal_operations
    //
    // Existing delivery transfer history remains
    // separately available through:
    //
    // GET /api/factory-manager/delivery/transfers
    //
    // Existing query and response fields preserved.
    //
    // No historical records are deleted or modified.
    //
    // No stock quantities are modified.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getStockAdditionHistory() {

        return jdbc.queryForList(

                """
                SELECT

                    a.id AS "additionId",

                    a.operation_key AS "operationKey",

                    a.coolroom_id AS "coolroomId",

                    c.coolroom_name AS "coolroomName",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    COALESCE(
                        p.size,
                        ''
                    ) AS "size",

                    b.flavour AS "flavour",

                    a.quantity AS "quantity",

                    a.quantity AS "addedQuantity",

                    a.quantity_before
                        AS "previousQuantity",

                    a.quantity_after
                        AS "updatedQuantity",

                    a.added_by AS "addedByUserId",

                    COALESCE(

                        NULLIF(
                            u.full_name,
                            ''
                        ),

                        u.email,

                        'Factory Manager'

                    ) AS "addedBy",

                    a.added_at AS "addedAt"

                FROM public.coolroom_stock_additions a

                JOIN public.coolrooms c

                    ON c.id = a.coolroom_id

                JOIN public.product_batches b

                    ON b.id = a.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                LEFT JOIN public.app_users u

                    ON u.id = a.added_by

                ORDER BY

                    a.added_at DESC,

                    a.id DESC

                LIMIT 200
                """
        );
    }
}
