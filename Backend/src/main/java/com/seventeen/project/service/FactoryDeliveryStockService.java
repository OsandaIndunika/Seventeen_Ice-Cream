
package com.seventeen.project.service;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FactoryDeliveryStockService {

    private final JdbcTemplate jdbc;

    // =====================================================
    // LOW STOCK CONFIGURATION
    //
    // 0 units    : OUT_OF_STOCK
    // 1-14 units : LOW_STOCK
    // 15+ units  : NORMAL
    //
    // Applied separately to each vehicle,
    // product and flavour across production batches.
    //
    // Existing configuration preserved.
    // =====================================================

    private static final int LOW_STOCK_THRESHOLD = 15;

    public FactoryDeliveryStockService(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // =====================================================
    // VALIDATION HELPERS
    // =====================================================

    private ResponseStatusException bad(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    // =====================================================
    // STOCK STATUS HELPER
    //
    // Existing functionality preserved.
    // =====================================================

    private String stockStatus(
            long quantity
    ) {

        if (quantity == 0) {
            return "OUT_OF_STOCK";
        }

        if (quantity < LOW_STOCK_THRESHOLD) {
            return "LOW_STOCK";
        }

        return "NORMAL";
    }

    // =====================================================
    // IDENTIFY FACTORY MANAGER
    //
    // Existing functionality preserved.
    // =====================================================

    private long managerId(
            String email
    ) {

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

                  AND role = 'FACTORY_MANAGER'

                  AND enabled = TRUE
                """,

                Long.class,

                email.trim()
        );

        if (ids.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Factory Manager account required"
            );
        }

        return ids.get(0);
    }

    // =====================================================
    // NEW: LOCK AND VALIDATE ACTIVE SOURCE COOLROOM
    //
    // Compatible with:
    //
    // AdminCoolroomManagementService.java
    // ProductAllocationService.java
    //
    // Resolve the source coolroom using the existing
    // coolroom_batch_stock record.
    //
    // Lock the coolroom BEFORE locking the source
    // batch stock.
    //
    // AdminCoolroomManagementService uses FOR UPDATE
    // when locking involved coolrooms.
    //
    // This service uses FOR SHARE.
    //
    // These locks conflict, preventing simultaneous
    // removal and delivery stock transfers involving
    // the same coolroom.
    //
    // The active status is checked after acquiring
    // the database lock.
    //
    // Lock remains held until the transaction
    // commits or rolls back.
    // =====================================================

    private long lockActiveSourceCoolroom(
            Long coolroomStockId
    ) {

        // -------------------------------------------------
        // RESOLVE SOURCE COOLROOM ID
        //
        // Do not lock the stock row yet.
        //
        // Coolroom row must be locked first.
        // -------------------------------------------------

        List<Long> sourceRoomIds =
                jdbc.queryForList(

                        """
                        SELECT coolroom_id

                        FROM public.coolroom_batch_stock

                        WHERE id = ?
                        """,

                        Long.class,

                        coolroomStockId
                );

        if (sourceRoomIds.isEmpty()) {

            throw bad(
                    "Coolroom batch stock not found"
            );
        }

        long coolroomId =
                sourceRoomIds.get(0);

        // -------------------------------------------------
        // LOCK SOURCE COOLROOM
        //
        // Do not filter active status before retrieving
        // the room so that removed rooms can return
        // an appropriate conflict message.
        // -------------------------------------------------

        List<Map<String, Object>> rooms =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "coolroomId",

                            coolroom_name
                                AS "coolroomName",

                            active

                        FROM public.coolrooms

                        WHERE id = ?

                        FOR SHARE
                        """,

                        coolroomId
                );

        if (rooms.isEmpty()) {

            throw bad(
                    "Source coolroom not found"
            );
        }

        Map<String, Object> room =
                rooms.get(0);

        // -------------------------------------------------
        // VERIFY CURRENT ACTIVE STATUS
        //
        // If a removal operation was in progress,
        // this transaction waits for its room lock.
        //
        // After successful removal, the room becomes
        // inactive and the transfer is rejected.
        // -------------------------------------------------

        if (
                !Boolean.TRUE.equals(
                        room.get("active")
                )
        ) {

            throw conflict(

                    "The selected source coolroom has been " +

                    "removed or is inactive. " +

                    "Refresh the coolroom stock and select " +

                    "another available source."
            );
        }

        return coolroomId;
    }

    // =====================================================
    // GET EXISTING DELIVERY VEHICLES
    //
    // LA-2398
    // LA-2099
    //
    // Existing functionality preserved.
    //
    // Does not create vehicles, reset inventory,
    // change GPS or modify vehicle selections.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> vehicles() {

        return jdbc.queryForList(

                """
                SELECT

                    id AS "vehicleId",

                    vehicle_number AS "vehicleNumber",

                    status AS "status"

                FROM public.delivery_vehicles

                WHERE UPPER(TRIM(vehicle_number))
                    IN ('LA-2398', 'LA-2099')

                ORDER BY id
                """
        );
    }

    // =====================================================
    // GET ORIGINAL DELIVERY VEHICLE STOCK
    //
    // GET /api/factory-manager/delivery/inventory
    //
    // ORIGINAL DATABASE TABLES:
    //
    // public.vehicle_stock
    // public.vehicle_batch_stock
    // public.product_batches
    // public.delivery_vehicles
    // public.wholesale_products
    //
    // IMPORTANT:
    //
    // vehicle_stock.id
    //     =
    // vehicle_batch_stock.vehicle_stock_id
    //
    // vehicle_batch_stock.batch_id
    //     =
    // product_batches.id
    //
    // Existing aggregate and batch stock records
    // are retrieved without creating new quantities.
    //
    // Zero-quantity batch records are included.
    //
    // Existing frontend JSON field names preserved.
    //
    // Existing vehicle inventory functionality
    // remains unchanged.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            vehicleInventory() {

        return jdbc.queryForList(

                """
                SELECT

                    vbs.id AS "stockId",

                    vs.id AS "vehicleStockId",

                    vbs.id AS "vehicleBatchStockId",

                    vs.vehicle_id AS "vehicleId",

                    v.vehicle_number AS "vehicleNumber",

                    vs.product_id AS "productId",

                    COALESCE(
                        p.name,
                        vs.product_id
                    ) AS "productName",

                    COALESCE(

                        NULLIF(
                            to_jsonb(p)->>'size',
                            ''
                        ),

                        NULLIF(
                            to_jsonb(p)->>'size_label',
                            ''
                        ),

                        CASE vs.product_id

                            WHEN '500ml-tub'
                                THEN '500 ml'

                            WHEN '1l-tub'
                                THEN '1 Litre'

                            WHEN '2l-tub'
                                THEN '2 Litres'

                            WHEN '4l-bag'
                                THEN '4 Litres'

                            ELSE ''

                        END

                    ) AS "size",

                    COALESCE(
                        TRIM(vs.flavour),
                        ''
                    ) AS "flavour",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    b.manufactured_date
                        AS "manufacturedDate",

                    b.expiry_date
                        AS "expiryDate",

                    vbs.quantity AS "quantity",

                    vbs.quantity AS "batchQuantity",

                    vbs.quantity AS "remainingQuantity",

                    vbs.reserved_quantity
                        AS "batchReservedQuantity",

                    vbs.reserved_quantity
                        AS "reservedQuantity",

                    vbs.quantity -
                        vbs.reserved_quantity
                        AS "batchAvailableQuantity",

                    vs.quantity
                        AS "productTotalQuantity",

                    vs.quantity
                        AS "totalQuantity",

                    vs.reserved_quantity
                        AS "productReservedQuantity",

                    vs.quantity -
                        vs.reserved_quantity
                        AS "productAvailableQuantity",

                    TRUE AS "batchAllocated",

                    CASE

                        WHEN vs.quantity = 0
                            THEN 'OUT_OF_STOCK'

                        WHEN vs.quantity < ?
                            THEN 'LOW_STOCK'

                        ELSE 'NORMAL'

                    END AS "stockStatus"

                FROM public.vehicle_stock vs

                JOIN public.delivery_vehicles v

                    ON v.id = vs.vehicle_id

                JOIN public.vehicle_batch_stock vbs

                    ON vbs.vehicle_stock_id = vs.id

                JOIN public.product_batches b

                    ON b.id = vbs.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = vs.product_id

                WHERE UPPER(TRIM(v.vehicle_number))
                    IN ('LA-2398', 'LA-2099')

                ORDER BY

                    vs.vehicle_id,

                    vs.product_id,

                    vs.flavour,

                    b.batch_number,

                    b.id
                """,

                LOW_STOCK_THRESHOLD
        );
    }

    // =====================================================
    // UPDATED: GET AVAILABLE ACTIVE COOLROOM BATCHES
    //
    // GET /api/factory-manager/delivery/coolroom-stock
    //
    // Supports all active factory coolrooms.
    //
    // Existing:
    //
    // Coolroom 1
    // Coolroom 2
    // Coolroom 3
    //
    // Newly registered:
    //
    // Coolroom 4
    // Coolroom 5
    // Any additional active coolrooms.
    //
    // Coolrooms are now created by the Administrator
    // through AdminCoolroomManagementService.java.
    //
    // Production batches are registered through:
    //
    // ProductionManagementService.java
    //
    // Finished products are allocated through:
    //
    // ProductAllocationService.java
    //
    // All modules use the original shared tables:
    //
    // public.coolrooms
    // public.product_batches
    // public.coolroom_batch_stock
    //
    // NEW CONDITION:
    //
    // c.active = TRUE
    //
    // Removed coolrooms are excluded from delivery
    // replenishment selection.
    //
    // Existing expiry validation is preserved.
    //
    // Known expired production batches are excluded.
    //
    // Existing legacy batches with NULL expiry dates
    // remain supported.
    //
    // Existing frontend response fields preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            coolroomInventory() {

        return jdbc.queryForList(

                """
                SELECT

                    cs.id AS "coolroomStockId",

                    cs.coolroom_id AS "coolroomId",

                    c.coolroom_name AS "coolroomName",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    COALESCE(

                        NULLIF(
                            to_jsonb(p)->>'size',
                            ''
                        ),

                        NULLIF(
                            to_jsonb(p)->>'size_label',
                            ''
                        ),

                        CASE b.product_id

                            WHEN '500ml-tub'
                                THEN '500 ml'

                            WHEN '1l-tub'
                                THEN '1 Litre'

                            WHEN '2l-tub'
                                THEN '2 Litres'

                            WHEN '4l-bag'
                                THEN '4 Litres'

                            ELSE ''

                        END

                    ) AS "size",

                    COALESCE(
                        TRIM(b.flavour),
                        ''
                    ) AS "flavour",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    b.manufactured_date
                        AS "manufacturedDate",

                    b.expiry_date
                        AS "expiryDate",

                    cs.quantity AS "quantity",

                    cs.quantity AS "availableQuantity",

                    FALSE AS "expired",

                    CASE

                        WHEN b.expiry_date IS NULL

                            THEN 'UNKNOWN'

                        ELSE 'VALID'

                    END AS "expiryStatus"

                FROM public.coolroom_batch_stock cs

                JOIN public.coolrooms c

                    ON c.id = cs.coolroom_id

                JOIN public.product_batches b

                    ON b.id = cs.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                WHERE cs.quantity > 0

                  AND c.active = TRUE

                  AND (

                      b.expiry_date IS NULL

                      OR

                      b.expiry_date >=
                          (
                              CURRENT_TIMESTAMP
                              AT TIME ZONE 'Asia/Colombo'
                          )::DATE
                  )

                ORDER BY

                    cs.coolroom_id,

                    p.name,

                    b.product_id,

                    b.flavour,

                    b.batch_number
                """
        );
    }

    // =====================================================
    // GET LOW STOCK ALERTS
    //
    // GET /api/factory-manager/delivery/low-stock
    //
    // Uses original aggregate vehicle stock:
    //
    // public.vehicle_stock
    //
    // Each aggregate record represents the total
    // physical quantity of one product and flavour
    // in one delivery vehicle.
    //
    // Do not add aggregate stock to batch stock.
    //
    // 0 units    : OUT_OF_STOCK
    // 1-14 units : LOW_STOCK
    // 15+ units  : NORMAL
    //
    // Zero aggregate quantities are included.
    //
    // Existing functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            lowStockAlerts() {

        return jdbc.queryForList(

                """
                SELECT

                    vs.id AS "vehicleStockId",

                    v.id AS "vehicleId",

                    v.vehicle_number AS "vehicleNumber",

                    vs.product_id AS "productId",

                    COALESCE(
                        p.name,
                        vs.product_id
                    ) AS "productName",

                    COALESCE(

                        NULLIF(
                            to_jsonb(p)->>'size',
                            ''
                        ),

                        NULLIF(
                            to_jsonb(p)->>'size_label',
                            ''
                        ),

                        CASE vs.product_id

                            WHEN '500ml-tub'
                                THEN '500 ml'

                            WHEN '1l-tub'
                                THEN '1 Litre'

                            WHEN '2l-tub'
                                THEN '2 Litres'

                            WHEN '4l-bag'
                                THEN '4 Litres'

                            ELSE ''

                        END

                    ) AS "size",

                    COALESCE(
                        TRIM(vs.flavour),
                        ''
                    ) AS "flavour",

                    vs.quantity
                        AS "remainingQuantity",

                    vs.quantity
                        AS "totalQuantity",

                    vs.quantity
                        AS "productTotalQuantity",

                    vs.reserved_quantity
                        AS "reservedQuantity",

                    vs.quantity -
                        vs.reserved_quantity
                        AS "availableQuantity",

                    CASE

                        WHEN vs.quantity = 0
                            THEN 'OUT_OF_STOCK'

                        ELSE 'LOW_STOCK'

                    END AS "stockStatus"

                FROM public.vehicle_stock vs

                JOIN public.delivery_vehicles v

                    ON v.id = vs.vehicle_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = vs.product_id

                WHERE UPPER(TRIM(v.vehicle_number))
                    IN ('LA-2398', 'LA-2099')

                  AND vs.quantity < ?

                ORDER BY

                    vs.quantity,

                    v.id,

                    vs.product_id,

                    vs.flavour
                """,

                LOW_STOCK_THRESHOLD
        );
    }

    // =====================================================
    // TRANSFER REQUEST
    //
    // Existing DTO preserved.
    //
    // No changes are required in:
    //
    // FactoryDeliveryStockController.java
    // factoryDeliveryApi.js
    //
    // transferKey:
    // Prevent duplicate stock transfers.
    //
    // vehicleId:
    // Existing destination delivery vehicle.
    //
    // coolroomStockId:
    // Existing source coolroom batch stock row.
    //
    // Supports any active registered coolroom.
    //
    // quantity:
    // Number of products to transfer.
    // =====================================================

    public record TransferRequest(

            UUID transferKey,

            Long vehicleId,

            Long coolroomStockId,

            Integer quantity

    ) {}

    // =====================================================
    // FIND AND LOCK ORIGINAL VEHICLE STOCK
    //
    // Uses public.vehicle_stock.
    //
    // Existing product and flavour records are
    // preserved.
    //
    // If a product/flavour does not yet exist
    // in the selected vehicle, create an aggregate
    // stock record initialized to zero.
    //
    // Actual transferred quantity is added later
    // within the same database transaction.
    //
    // Existing reserved_quantity is not reset.
    //
    // Requires a unique constraint on:
    //
    // (vehicle_id, product_id, flavour)
    //
    // Existing functionality preserved.
    // =====================================================

    private Map<String, Object> lockVehicleStock(

            long vehicleId,

            String productId,

            String flavour

    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT

                            id,

                            product_id,

                            flavour,

                            quantity,

                            reserved_quantity

                        FROM public.vehicle_stock

                        WHERE vehicle_id = ?

                          AND product_id = ?

                          AND LOWER(TRIM(flavour))
                              = LOWER(TRIM(?))

                        FOR UPDATE
                        """,

                        vehicleId,

                        productId,

                        flavour
                );

        if (rows.size() > 1) {

            throw conflict(

                    "Duplicate vehicle stock records found: " +

                    productId +

                    " / " +

                    flavour
            );
        }

        if (!rows.isEmpty()) {

            return rows.get(0);
        }

        // Create a zero-quantity aggregate row only
        // when this product/flavour does not exist
        // in the selected vehicle.

        jdbc.update(

                """
                INSERT INTO public.vehicle_stock
                (

                    vehicle_id,

                    product_id,

                    flavour,

                    quantity,

                    reserved_quantity,

                    updated_at
                )

                VALUES (

                    ?,

                    ?,

                    ?,

                    0,

                    0,

                    CURRENT_TIMESTAMP
                )

                ON CONFLICT (
                    vehicle_id,
                    product_id,
                    flavour
                )

                DO NOTHING
                """,

                vehicleId,

                productId,

                flavour
        );

        // Retrieve and lock the original or newly
        // created aggregate stock record.

        rows = jdbc.queryForList(

                """
                SELECT

                    id,

                    product_id,

                    flavour,

                    quantity,

                    reserved_quantity

                FROM public.vehicle_stock

                WHERE vehicle_id = ?

                  AND product_id = ?

                  AND LOWER(TRIM(flavour))
                      = LOWER(TRIM(?))

                FOR UPDATE
                """,

                vehicleId,

                productId,

                flavour
        );

        if (rows.size() != 1) {

            throw conflict(

                    "Unable to identify a unique " +

                    "vehicle stock record for " +

                    productId +

                    " / " +

                    flavour
            );
        }

        return rows.get(0);
    }

    // =====================================================
    // VERIFY ORIGINAL STOCK RECONCILIATION
    //
    // Verifies that:
    //
    // vehicle_stock.quantity
    //
    // equals
    //
    // SUM(vehicle_batch_stock.quantity)
    //
    // Also verifies that reserved quantities match.
    //
    // Locks existing batch rows while checking them.
    //
    // Prevents replenishment from silently increasing
    // inconsistent or incorrectly allocated stock.
    //
    // No stock quantities are changed here.
    //
    // Existing functionality preserved.
    // =====================================================

    private void validateVehicleStockConsistency(

            long vehicleStockId,

            String productId,

            String flavour,

            long aggregateQuantity,

            long aggregateReservedQuantity

    ) {

        List<Map<String, Object>> batchRows =
                jdbc.queryForList(

                        """
                        SELECT

                            vbs.id,

                            vbs.batch_id,

                            vbs.quantity,

                            vbs.reserved_quantity,

                            b.product_id,

                            b.flavour

                        FROM public.vehicle_batch_stock vbs

                        JOIN public.product_batches b

                            ON b.id = vbs.batch_id

                        WHERE vbs.vehicle_stock_id = ?

                        ORDER BY vbs.id

                        FOR UPDATE OF vbs
                        """,

                        vehicleStockId
                );

        long totalBatchQuantity = 0;

        long totalBatchReservedQuantity = 0;

        for (
                Map<String, Object> batchRow :
                batchRows
        ) {

            String batchProductId =
                    String.valueOf(
                            batchRow.get("product_id")
                    );

            String batchFlavour =
                    String.valueOf(
                            batchRow.get("flavour")
                    ).trim();

            // Verify matching product and flavour.

            if (
                    !productId.equals(batchProductId)

                    ||

                    !flavour.trim()
                            .equalsIgnoreCase(batchFlavour)
            ) {

                throw conflict(

                        "Invalid production batch allocation " +

                        "for vehicle stock ID " +

                        vehicleStockId
                );
            }

            long batchQuantity =
                    ((Number) batchRow.get(
                            "quantity"
                    )).longValue();

            long batchReservedQuantity =
                    ((Number) batchRow.get(
                            "reserved_quantity"
                    )).longValue();

            if (
                    batchQuantity < 0

                    ||

                    batchReservedQuantity < 0

                    ||

                    batchReservedQuantity > batchQuantity
            ) {

                throw conflict(

                        "Invalid batch quantity or reservation " +

                        "for vehicle stock ID " +

                        vehicleStockId
                );
            }

            totalBatchQuantity +=
                    batchQuantity;

            totalBatchReservedQuantity +=
                    batchReservedQuantity;
        }

        if (
                aggregateQuantity < 0

                ||

                aggregateReservedQuantity < 0

                ||

                aggregateReservedQuantity > aggregateQuantity

                ||

                aggregateQuantity != totalBatchQuantity

                ||

                aggregateReservedQuantity
                        != totalBatchReservedQuantity
        ) {

            throw conflict(

                    "Vehicle stock and batch stock do not match. " +

                    "Product: " + productId +

                    ", Flavour: " + flavour +

                    ", Aggregate quantity: " +
                    aggregateQuantity +

                    ", Batch quantity: " +
                    totalBatchQuantity +

                    ", Aggregate reserved: " +
                    aggregateReservedQuantity +

                    ", Batch reserved: " +
                    totalBatchReservedQuantity +

                    ". Reconcile stock before replenishing."
            );
        }
    }

    // =====================================================
    // VALIDATE SOURCE PRODUCTION BATCH EXPIRY
    //
    // Prevents expired products from being transferred
    // to existing delivery vehicles.
    //
    // Expiry information is obtained directly from
    // PostgreSQL when loading the selected source batch.
    //
    // Frontend-supplied dates are not trusted.
    //
    // Existing batches with NULL expiry dates remain
    // supported for backward compatibility.
    //
    // New production batches are now registered by
    // the Administrator through:
    //
    // ProductionManagementService.java
    //
    // Existing expiry validation preserved.
    // =====================================================

    private void validateSourceBatchExpiry(

            Map<String, Object> source,

            String productName,

            String flavour,

            String batchNumber

    ) {

        if (
                Boolean.TRUE.equals(
                        source.get("expired")
                )
        ) {

            throw conflict(

                    "Expired production batches cannot " +

                    "be transferred to delivery vehicles. " +

                    "Product: " + productName +

                    ", Flavour: " + flavour +

                    ", Batch: " + batchNumber +

                    ", Expiry date: " +
                    source.get("expiryDate")
            );
        }
    }

    // =====================================================
    // UPDATED: TRANSFER STOCK
    //
    // POST /api/factory-manager/delivery/transfers
    //
    // Compatible with Admin Coolroom Creation
    // and Coolroom Removal functionality.
    //
    // Supports any existing active coolroom.
    //
    // UPDATED TRANSACTION:
    //
    // 1. Validate Factory Manager.
    //
    // 2. Validate transfer request.
    //
    // 3. Prevent duplicate transfer UUID.
    //
    // 4. Check previously completed transfers.
    //
    // 5. Validate and lock destination vehicle.
    //
    // 6. Resolve and lock active source coolroom.
    //
    // 7. Lock source coolroom batch stock.
    //
    // 8. Validate production batch expiry.
    //
    // 9. Validate available source quantity.
    //
    // 10. Find and lock original vehicle_stock row.
    //
    // 11. Validate aggregate/batch reconciliation.
    //
    // 12. Deduct source coolroom quantity.
    //
    // 13. Increase original vehicle_stock quantity.
    //
    // 14. Increase original vehicle_batch_stock
    //     quantity or insert a new batch allocation.
    //
    // 15. Verify updated stock reconciliation.
    //
    // 16. Save existing stock transfer history.
    //
    // 17. Return updated stock information.
    //
    // All database changes are transactional.
    //
    // If any operation fails, all preceding
    // database changes are rolled back.
    //
    // No changes to original manufactured quantity
    // or unallocated production quantity.
    // =====================================================

    @Transactional
    public Map<String, Object> transferStock(

            String email,

            TransferRequest request

    ) {

        long managerId = managerId(email);

        // =================================================
        // VALIDATE REQUEST
        // =================================================

        if (request == null) {

            throw bad(
                    "Transfer details are required"
            );
        }

        if (request.transferKey() == null) {

            throw bad(
                    "Transfer key is required"
            );
        }

        if (
                request.vehicleId() == null ||

                request.vehicleId() <= 0
        ) {

            throw bad(
                    "Select a valid delivery vehicle"
            );
        }

        if (
                request.coolroomStockId() == null ||

                request.coolroomStockId() <= 0
        ) {

            throw bad(
                    "Select a valid coolroom batch"
            );
        }

        if (
                request.quantity() == null ||

                request.quantity() <= 0
        ) {

            throw bad(
                    "Quantity must be greater than zero"
            );
        }

        // =================================================
        // SERIALIZE TRANSFERS USING SAME TRANSFER KEY
        //
        // Existing duplicate-transfer prevention
        // preserved.
        // =================================================

        jdbc.queryForList(

                """
                SELECT pg_advisory_xact_lock(

                    hashtextextended(
                        CAST(? AS text),
                        0
                    )

                )
                """,

                request.transferKey().toString()
        );

        // =================================================
        // CHECK WHETHER TRANSFER WAS ALREADY COMPLETED
        //
        // Existing successful transfers must not
        // deduct or increase stock again.
        //
        // A completed transfer remains successful
        // even if:
        //
        // 1. Its original production batch has expired.
        //
        // 2. Its source coolroom has been removed.
        //
        // IMPORTANT:
        //
        // Do not add c.active = TRUE to this query.
        //
        // Historical coolroom records are retained
        // through soft deletion.
        //
        // Duplicate requests are checked before
        // active source coolroom validation.
        // =================================================

        List<Map<String, Object>> existing =
                jdbc.queryForList(

                        """
                        SELECT

                            t.id AS "transferId",

                            t.destination_vehicle_id
                                AS "vehicleId",

                            v.vehicle_number
                                AS "vehicleNumber",

                            t.batch_id
                                AS "batchId",

                            b.batch_number
                                AS "batchNumber",

                            b.product_id
                                AS "productId",

                            COALESCE(
                                p.name,
                                b.product_id
                            ) AS "productName",

                            COALESCE(
                                TRIM(b.flavour),
                                ''
                            ) AS "flavour",

                            t.source_coolroom_id
                                AS "coolroomId",

                            c.coolroom_name
                                AS "coolroomName",

                            t.quantity
                                AS "quantity",

                            t.transferred_by
                                AS "transferredBy"

                        FROM
                            public.factory_vehicle_stock_transfers t

                        JOIN public.delivery_vehicles v

                            ON v.id =
                               t.destination_vehicle_id

                        JOIN public.coolrooms c

                            ON c.id =
                               t.source_coolroom_id

                        JOIN public.product_batches b

                            ON b.id = t.batch_id

                        LEFT JOIN public.wholesale_products p

                            ON p.id = b.product_id

                        WHERE t.transfer_key = ?
                        """,

                        request.transferKey()
                );

        if (!existing.isEmpty()) {

            Map<String, Object> previous =
                    existing.get(0);

            if (
                    ((Number) previous.get(
                            "transferredBy"
                    )).longValue() != managerId

                    ||

                    ((Number) previous.get(
                            "vehicleId"
                    )).longValue()
                            != request.vehicleId()

                    ||

                    ((Number) previous.get(
                            "quantity"
                    )).intValue()
                            != request.quantity()
            ) {

                throw conflict(

                        "Transfer key already used " +

                        "for another request"
                );
            }

            // ---------------------------------------------
            // VERIFY SAME ORIGINAL SOURCE STOCK
            //
            // Source rows are preserved when a room
            // is removed.
            //
            // Their quantities become zero, but the
            // original batch stock IDs remain valid
            // for historical request verification.
            // ---------------------------------------------

            Boolean sameSource =
                    jdbc.queryForObject(

                            """
                            SELECT EXISTS (

                                SELECT 1

                                FROM public.coolroom_batch_stock

                                WHERE id = ?

                                  AND coolroom_id = ?

                                  AND batch_id = ?
                            )
                            """,

                            Boolean.class,

                            request.coolroomStockId(),

                            previous.get("coolroomId"),

                            previous.get("batchId")
                    );

            if (!Boolean.TRUE.equals(sameSource)) {

                throw conflict(

                        "Transfer key already used " +

                        "for another batch"
                );
            }

            // Return original transfer confirmation.
            //
            // No duplicate stock additions.

            return Map.ofEntries(

                    Map.entry(
                            "success",
                            true
                    ),

                    Map.entry(
                            "alreadyTransferred",
                            true
                    ),

                    Map.entry(
                            "transferId",
                            previous.get("transferId")
                    ),

                    Map.entry(
                            "vehicleId",
                            previous.get("vehicleId")
                    ),

                    Map.entry(
                            "coolroomId",
                            previous.get("coolroomId")
                    ),

                    Map.entry(
                            "batchId",
                            previous.get("batchId")
                    ),

                    Map.entry(
                            "batchNumber",
                            previous.get("batchNumber")
                    ),

                    Map.entry(
                            "transferredQuantity",
                            previous.get("quantity")
                    ),

                    Map.entry(
                            "message",
                            "This stock transfer was already completed"
                    ),

                    Map.entry(
                            "transfer",
                            previous
                    )
            );
        }

        // =================================================
        // VERIFY EXISTING DESTINATION VEHICLE
        //
        // Only LA-2398 and LA-2099 are allowed.
        //
        // Existing vehicle IDs are preserved.
        //
        // Lock the vehicle row during replenishment.
        //
        // Existing vehicle-locking behavior preserved.
        // =================================================

        List<Map<String, Object>> vehicleRows =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "vehicleId",

                            vehicle_number
                                AS "vehicleNumber"

                        FROM public.delivery_vehicles

                        WHERE id = ?

                          AND UPPER(TRIM(vehicle_number))
                              IN ('LA-2398', 'LA-2099')

                        FOR UPDATE
                        """,

                        request.vehicleId()
                );

        if (vehicleRows.isEmpty()) {

            throw bad(
                    "Delivery vehicle not found"
            );
        }

        Map<String, Object> vehicle =
                vehicleRows.get(0);

        String vehicleNumber =
                String.valueOf(
                        vehicle.get("vehicleNumber")
                );

        // =================================================
        // NEW: LOCK ACTIVE SOURCE COOLROOM FIRST
        //
        // Must be executed before locking the source
        // coolroom batch stock row.
        //
        // Compatible with AdminCoolroomManagementService:
        //
        // Admin removal:
        //     Lock coolroom FOR UPDATE.
        //
        // Factory delivery transfer:
        //     Lock coolroom FOR SHARE.
        //
        // If removal obtains the lock first:
        //
        //     Wait for removal to finish.
        //     Reject the inactive source room.
        //
        // If delivery transfer obtains the lock first:
        //
        //     Admin removal waits for this transaction.
        //     Removal then validates the latest stock.
        //
        // No new delivery transfers from inactive rooms.
        // =================================================

        long lockedCoolroomId =
                lockActiveSourceCoolroom(

                        request.coolroomStockId()
                );

        // =================================================
        // UPDATED: LOCK EXISTING SOURCE COOLROOM BATCH
        //
        // Source coolroom is already locked and
        // its active status has been verified.
        //
        // Additional checks:
        //
        // cs.coolroom_id = lockedCoolroomId
        //
        // c.active = TRUE
        //
        // Prevent using an outdated or changed
        // source stock selection.
        //
        // Actual product, flavour, batch and expiry
        // information is retrieved from PostgreSQL.
        //
        // Only the selected stock row is locked here.
        // =================================================

        List<Map<String, Object>> sourceRows =
                jdbc.queryForList(

                        """
                        SELECT

                            cs.id AS "coolroomStockId",

                            cs.coolroom_id AS "coolroomId",

                            c.coolroom_name
                                AS "coolroomName",

                            cs.batch_id AS "batchId",

                            b.batch_number
                                AS "batchNumber",

                            b.product_id
                                AS "productId",

                            COALESCE(
                                p.name,
                                b.product_id
                            ) AS "productName",

                            COALESCE(
                                TRIM(b.flavour),
                                ''
                            ) AS "flavour",

                            b.manufactured_date
                                AS "manufacturedDate",

                            b.expiry_date
                                AS "expiryDate",

                            (
                                b.expiry_date IS NOT NULL

                                AND b.expiry_date <
                                    (
                                        CURRENT_TIMESTAMP
                                        AT TIME ZONE 'Asia/Colombo'
                                    )::DATE

                            ) AS "expired",

                            cs.quantity AS "quantity"

                        FROM public.coolroom_batch_stock cs

                        JOIN public.coolrooms c

                            ON c.id = cs.coolroom_id

                        JOIN public.product_batches b

                            ON b.id = cs.batch_id

                        LEFT JOIN public.wholesale_products p

                            ON p.id = b.product_id

                        WHERE cs.id = ?

                          AND cs.coolroom_id = ?

                          AND c.active = TRUE

                        FOR UPDATE OF cs
                        """,

                        request.coolroomStockId(),

                        lockedCoolroomId
                );

        if (sourceRows.isEmpty()) {

            throw conflict(

                    "Selected coolroom batch stock is no longer " +

                    "available. Refresh the coolroom stock."
            );
        }

        Map<String, Object> source =
                sourceRows.get(0);

        // =================================================
        // GET EXISTING PRODUCT AND BATCH DETAILS
        // =================================================

        long coolroomId =
                ((Number) source.get(
                        "coolroomId"
                )).longValue();

        String coolroomName =
                String.valueOf(
                        source.get("coolroomName")
                );

        long batchId =
                ((Number) source.get(
                        "batchId"
                )).longValue();

        String batchNumber =
                String.valueOf(
                        source.get("batchNumber")
                );

        String productId =
                String.valueOf(
                        source.get("productId")
                );

        String productName =
                String.valueOf(
                        source.get("productName")
                );

        String flavour =
                String.valueOf(
                        source.get("flavour")
                ).trim();

        int available =
                ((Number) source.get(
                        "quantity"
                )).intValue();

        int quantity =
                request.quantity();

        if (
                productId.isBlank() ||

                "null".equals(productId) ||

                flavour.isBlank() ||

                batchNumber.isBlank() ||

                "null".equals(batchNumber)
        ) {

            throw conflict(

                    "Selected production batch contains " +

                    "invalid product information"
            );
        }

        // =================================================
        // VALIDATE SOURCE BATCH EXPIRY
        //
        // This check is required even though expired
        // products are excluded from coolroomInventory().
        //
        // A frontend may have previously loaded a batch
        // before it expired.
        //
        // Expiry is validated again inside the actual
        // transfer transaction.
        //
        // Existing legacy NULL expiry dates remain
        // supported.
        //
        // Existing functionality preserved.
        // =================================================

        validateSourceBatchExpiry(

                source,

                productName,

                flavour,

                batchNumber
        );

        // =================================================
        // VALIDATE AVAILABLE COOLROOM STOCK
        // =================================================

        if (quantity > available) {

            throw conflict(

                    "Insufficient coolroom stock. " +

                    "Product: " + productName +

                    ", Flavour: " + flavour +

                    ", Batch: " + batchNumber +

                    ", Available: " + available
            );
        }

        // =================================================
        // FIND ORIGINAL VEHICLE STOCK
        //
        // Retrieve the existing aggregate stock
        // record for this exact vehicle, product
        // and flavour.
        //
        // Existing functionality preserved.
        // =================================================

        Map<String, Object> vehicleStock =
                lockVehicleStock(

                        request.vehicleId(),

                        productId,

                        flavour
                );

        long vehicleStockId =
                ((Number) vehicleStock.get(
                        "id"
                )).longValue();

        long originalProductQuantity =
                ((Number) vehicleStock.get(
                        "quantity"
                )).longValue();

        long originalReservedQuantity =
                ((Number) vehicleStock.get(
                        "reserved_quantity"
                )).longValue();

        // =================================================
        // CHECK EXISTING AGGREGATE AND BATCH STOCK
        //
        // A mismatch is rejected instead of
        // generating or deleting stock.
        //
        // Existing functionality preserved.
        // =================================================

        validateVehicleStockConsistency(

                vehicleStockId,

                productId,

                flavour,

                originalProductQuantity,

                originalReservedQuantity
        );

        // Prevent overflow of PostgreSQL INTEGER
        // quantity columns.

        if (
                originalProductQuantity + quantity
                        > Integer.MAX_VALUE
        ) {

            throw conflict(

                    "Vehicle stock quantity exceeds " +

                    "the supported maximum"
            );
        }

        // =================================================
        // UPDATED: DEDUCT EXISTING COOLROOM STOCK
        //
        // Only the selected coolroom stock row
        // is reduced.
        //
        // Additional conditions ensure:
        //
        // 1. Stock belongs to the locked source room.
        //
        // 2. Stock belongs to the selected batch.
        //
        // 3. Sufficient stock remains.
        //
        // 4. Source coolroom remains active.
        //
        // Source room is already locked FOR SHARE
        // and source stock is locked FOR UPDATE.
        //
        // The updated quantity is visible in:
        //
        // Admin Coolroom Stock.
        //
        // Factory Manager Coolroom Stock.
        //
        // Factory Delivery Management.
        //
        // Other production batches remain unchanged.
        //
        // No unallocated production stock deduction
        // is performed here.
        // =================================================

        int deducted = jdbc.update(

                """
                UPDATE public.coolroom_batch_stock AS cs

                SET

                    quantity = cs.quantity - ?,

                    updated_at = CURRENT_TIMESTAMP

                WHERE cs.id = ?

                  AND cs.coolroom_id = ?

                  AND cs.batch_id = ?

                  AND cs.quantity >= ?

                  AND EXISTS (

                      SELECT 1

                      FROM public.coolrooms c

                      WHERE c.id = cs.coolroom_id

                        AND c.active = TRUE
                  )
                """,

                quantity,

                request.coolroomStockId(),

                coolroomId,

                batchId,

                quantity
        );

        if (deducted != 1) {

            throw conflict(

                    "Coolroom stock has changed or the " +

                    "source coolroom is inactive. " +

                    "Refresh and retry."
            );
        }

        // =================================================
        // INCREASE ORIGINAL AGGREGATE STOCK
        //
        // TABLE:
        //
        // public.vehicle_stock
        //
        // Existing quantity is increased.
        //
        // Existing reserved_quantity is preserved.
        //
        // No existing stock record is replaced.
        //
        // The same stock ID continues to be used
        // by delivery, sales and other modules.
        //
        // Existing functionality preserved.
        // =================================================

        Integer updatedProductQuantity =
                jdbc.queryForObject(

                        """
                        UPDATE public.vehicle_stock

                        SET

                            quantity = quantity + ?,

                            updated_at = CURRENT_TIMESTAMP

                        WHERE id = ?

                        RETURNING quantity
                        """,

                        Integer.class,

                        quantity,

                        vehicleStockId
                );

        if (updatedProductQuantity == null) {

            throw new IllegalStateException(

                    "Unable to update original vehicle stock"
            );
        }

        // =================================================
        // INCREASE ORIGINAL BATCH STOCK
        //
        // TABLE:
        //
        // public.vehicle_batch_stock
        //
        // CORRECT FOREIGN KEY:
        //
        // vehicle_stock_id
        //
        // NOT vehicle_id.
        //
        // EXISTING BATCH:
        //
        // Increase quantity while preserving
        // reserved_quantity.
        //
        // NEW BATCH ALLOCATION:
        //
        // Create a separate vehicle batch allocation
        // linked to the original vehicle_stock.id.
        //
        // Production batches registered by Admin can
        // be allocated to existing vehicles after
        // they have been transferred into coolrooms.
        //
        // No new production batch is manufactured
        // by this transfer operation.
        //
        // IMPORTANT:
        //
        // vehicle_batch_stock does not have an
        // updated_at column in the existing schema.
        //
        // Therefore no updated_at reference is
        // used in this INSERT or UPDATE.
        //
        // Requires UNIQUE(vehicle_stock_id, batch_id).
        //
        // Existing functionality preserved.
        // =================================================

        Integer updatedBatchQuantity =
                jdbc.queryForObject(

                        """
                        INSERT INTO public.vehicle_batch_stock
                            AS existing_batch
                        (

                            vehicle_stock_id,

                            batch_id,

                            quantity,

                            reserved_quantity
                        )

                        VALUES (

                            ?,

                            ?,

                            ?,

                            0
                        )

                        ON CONFLICT (

                            vehicle_stock_id,

                            batch_id
                        )

                        DO UPDATE SET

                            quantity =

                                existing_batch.quantity

                                + EXCLUDED.quantity

                        RETURNING quantity
                        """,

                        Integer.class,

                        vehicleStockId,

                        batchId,

                        quantity
                );

        if (updatedBatchQuantity == null) {

            throw new IllegalStateException(

                    "Unable to update original vehicle batch stock"
            );
        }

        // =================================================
        // GET ORIGINAL VEHICLE BATCH STOCK ID
        //
        // This is the allocation record ID.
        //
        // It is different from the production
        // batch ID in product_batches.
        //
        // Existing batch allocation ID is preserved.
        // =================================================

        Long vehicleBatchStockId =
                jdbc.queryForObject(

                        """
                        SELECT id

                        FROM public.vehicle_batch_stock

                        WHERE vehicle_stock_id = ?

                          AND batch_id = ?
                        """,

                        Long.class,

                        vehicleStockId,

                        batchId
                );

        if (vehicleBatchStockId == null) {

            throw new IllegalStateException(

                    "Unable to identify updated vehicle batch stock"
            );
        }

        // =================================================
        // VERIFY UPDATED AGGREGATE AND BATCH QUANTITIES
        //
        // Both tables must represent the same
        // physical products after replenishment.
        //
        // If verification fails, the complete
        // transaction is rolled back.
        //
        // Existing functionality preserved.
        // =================================================

        validateVehicleStockConsistency(

                vehicleStockId,

                productId,

                flavour,

                updatedProductQuantity.longValue(),

                originalReservedQuantity
        );

        // =================================================
        // CALCULATE UPDATED STOCK STATUS
        //
        // Red low-stock alert is removed when
        // total product/flavour quantity reaches
        // 15 units or more.
        //
        // Existing functionality preserved.
        // =================================================

        String stockStatus =
                stockStatus(

                        updatedProductQuantity.longValue()
                );

        // =================================================
        // SAVE EXISTING TRANSFER HISTORY
        //
        // Existing transfer history table preserved:
        //
        // public.factory_vehicle_stock_transfers
        //
        // Newly registered source coolrooms are
        // supported automatically through their IDs.
        //
        // Removed coolrooms are soft-deleted,
        // preserving historical foreign keys.
        //
        // Coolroom-to-coolroom transfer history
        // is maintained separately in:
        //
        // public.coolroom_stock_transfers
        //
        // Coolroom removal history is maintained in:
        //
        // public.coolroom_removal_operations
        //
        // This delivery service does not write to
        // those Admin coolroom management tables.
        //
        // All delivery database operations remain
        // part of the same transaction.
        // =================================================

        Long transferId =
                jdbc.queryForObject(

                        """
                        INSERT INTO
                            public.factory_vehicle_stock_transfers
                        (

                            transfer_key,

                            source_coolroom_id,

                            destination_vehicle_id,

                            batch_id,

                            quantity,

                            transferred_by
                        )

                        VALUES (

                            ?,

                            ?,

                            ?,

                            ?,

                            ?,

                            ?
                        )

                        RETURNING id
                        """,

                        Long.class,

                        request.transferKey(),

                        coolroomId,

                        request.vehicleId(),

                        batchId,

                        quantity,

                        managerId
                );

        if (transferId == null) {

            throw new IllegalStateException(

                    "Unable to save stock transfer"
            );
        }

        // =================================================
        // RETURN SUCCESSFUL REPLENISHMENT DETAILS
        //
        // ALL existing response fields preserved.
        //
        // Existing React component remains compatible.
        //
        // No changes to:
        //
        // vehicleStockId
        // vehicleBatchStockId
        // reservedQuantity
        // availableVehicleQuantity
        // remainingCoolroomQuantity
        // stockStatus
        // =================================================

        return Map.ofEntries(

                Map.entry(
                        "success",
                        true
                ),

                Map.entry(
                        "alreadyTransferred",
                        false
                ),

                Map.entry(
                        "transferId",
                        transferId
                ),

                Map.entry(
                        "vehicleId",
                        request.vehicleId()
                ),

                Map.entry(
                        "vehicleNumber",
                        vehicleNumber
                ),

                Map.entry(
                        "vehicleStockId",
                        vehicleStockId
                ),

                Map.entry(
                        "vehicleBatchStockId",
                        vehicleBatchStockId
                ),

                Map.entry(
                        "coolroomId",
                        coolroomId
                ),

                Map.entry(
                        "coolroomName",
                        coolroomName
                ),

                Map.entry(
                        "productId",
                        productId
                ),

                Map.entry(
                        "productName",
                        productName
                ),

                Map.entry(
                        "flavour",
                        flavour
                ),

                Map.entry(
                        "batchId",
                        batchId
                ),

                Map.entry(
                        "batchNumber",
                        batchNumber
                ),

                Map.entry(
                        "transferredQuantity",
                        quantity
                ),

                Map.entry(
                        "remainingCoolroomQuantity",
                        available - quantity
                ),

                Map.entry(
                        "updatedVehicleBatchQuantity",
                        updatedBatchQuantity
                ),

                Map.entry(
                        "updatedVehicleProductQuantity",
                        updatedProductQuantity.longValue()
                ),

                Map.entry(
                        "reservedQuantity",
                        originalReservedQuantity
                ),

                Map.entry(
                        "availableVehicleQuantity",

                        updatedProductQuantity.longValue()
                                - originalReservedQuantity
                ),

                Map.entry(
                        "stockStatus",
                        stockStatus
                ),

                Map.entry(
                        "message",

                        "Existing vehicle stock replenished successfully"
                )
        );
    }

    // =====================================================
    // GET STOCK TRANSFER HISTORY
    //
    // GET /api/factory-manager/delivery/transfers
    //
    // Existing functionality preserved.
    //
    // Returns latest 100 transfers.
    //
    // Supports existing and newly registered
    // factory coolrooms.
    //
    // Historical transfers remain visible even
    // if a production batch has since expired
    // or the source coolroom has been removed.
    //
    // IMPORTANT:
    //
    // Do not add WHERE c.active = TRUE here.
    //
    // Inactive coolrooms must remain visible in
    // previous delivery transfer history.
    //
    // Soft deletion preserves the source coolroom
    // ID and name for historical records.
    //
    // Product size information and all existing
    // JSON response fields remain unchanged.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            transferHistory() {

        return jdbc.queryForList(

                """
                SELECT

                    t.id AS "transferId",

                    t.transfer_key AS "transferKey",

                    t.source_coolroom_id
                        AS "coolroomId",

                    c.coolroom_name
                        AS "coolroomName",

                    t.destination_vehicle_id
                        AS "vehicleId",

                    v.vehicle_number
                        AS "vehicleNumber",

                    b.product_id
                        AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    COALESCE(

                        NULLIF(
                            to_jsonb(p)->>'size',
                            ''
                        ),

                        NULLIF(
                            to_jsonb(p)->>'size_label',
                            ''
                        ),

                        CASE b.product_id

                            WHEN '500ml-tub'
                                THEN '500 ml'

                            WHEN '1l-tub'
                                THEN '1 Litre'

                            WHEN '2l-tub'
                                THEN '2 Litres'

                            WHEN '4l-bag'
                                THEN '4 Litres'

                            ELSE ''

                        END

                    ) AS "size",

                    COALESCE(
                        TRIM(b.flavour),
                        ''
                    ) AS "flavour",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    t.quantity
                        AS "quantity",

                    t.quantity
                        AS "transferredQuantity",

                    u.full_name
                        AS "transferredBy",

                    t.transferred_at
                        AS "transferredAt"

                FROM
                    public.factory_vehicle_stock_transfers t

                JOIN public.delivery_vehicles v

                    ON v.id =
                       t.destination_vehicle_id

                JOIN public.coolrooms c

                    ON c.id =
                       t.source_coolroom_id

                JOIN public.product_batches b

                    ON b.id = t.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                JOIN public.app_users u

                    ON u.id = t.transferred_by

                ORDER BY

                    t.transferred_at DESC,

                    t.id DESC

                LIMIT 100
                """
        );
    }
}
