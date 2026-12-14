package com.seventeen.project.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class VehicleDeliveryStockService {

    private final JdbcTemplate jdbc;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency preserved.
    // =====================================================

    public VehicleDeliveryStockService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // VALIDATION HELPER
    // =====================================================

    private ResponseStatusException conflict(String message) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    // =====================================================
    // SAFE DATABASE NUMERIC VALUE HELPER
    //
    // Reject missing numeric values instead of
    // producing a NullPointerException.
    // =====================================================

    private long requiredLong(
            Object value,
            String description
    ) {

        if (!(value instanceof Number number)) {

            throw conflict(
                    "Invalid or missing " + description
            );
        }

        return number.longValue();
    }

    // =====================================================
    // FIND WHOLESALE ORDER FOR DELIVERY ASSIGNMENT
    //
    // Initial lookup does not lock the assignment.
    //
    // The wholesale order must be locked FIRST
    // to maintain the same lock order used by
    // DeliveryClaimService.
    // =====================================================

    private long findAssignmentOrderId(
            long assignmentId
    ) {

        List<Long> orderIds =
                jdbc.queryForList(
                        """
                        SELECT wholesale_order_id

                        FROM public.vehicle_delivery_assignments

                        WHERE id = ?
                        """,

                        Long.class,

                        assignmentId
                );

        if (
                orderIds.size() != 1 ||

                orderIds.get(0) == null ||

                orderIds.get(0) <= 0
        ) {

            throw conflict(
                    "Delivery assignment not found " +
                    "or has no valid wholesale order"
            );
        }

        return orderIds.get(0);
    }

    // =====================================================
    // LOCK WHOLESALE ORDER
    //
    // Same order-level lock used by:
    //
    // DeliveryClaimService.java
    //
    // Lock order:
    //
    // 1. Wholesale order
    // 2. Delivery assignment
    // 3. Delivery vehicle
    // 4. Aggregate vehicle stock
    // 5. Vehicle production batch stock
    //
    // Consistent locking helps reduce deadlocks.
    // =====================================================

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

        if (orders.size() != 1) {

            throw conflict(
                    "Wholesale order not found"
            );
        }
    }

    // =====================================================
    // LOCK DELIVERY ASSIGNMENT
    //
    // Revalidate the assignment after obtaining
    // the wholesale order lock.
    // =====================================================

    private Map<String, Object> lockAssignment(
            long assignmentId,
            long orderId
    ) {

        List<Map<String, Object>> assignments =
                jdbc.queryForList(
                        """
                        SELECT

                            id,

                            wholesale_order_id,

                            vehicle_id,

                            status,

                            delivered_at

                        FROM public.vehicle_delivery_assignments

                        WHERE id = ?

                          AND wholesale_order_id = ?

                        FOR UPDATE
                        """,

                        assignmentId,

                        orderId
                );

        if (assignments.size() != 1) {

            throw conflict(
                    "Delivery assignment not found " +
                    "or assignment has changed"
            );
        }

        return assignments.get(0);
    }

    // =====================================================
    // VERIFY LATEST DELIVERY ASSIGNMENT
    //
    // Only the current delivery assignment
    // may deduct wholesale order stock.
    // =====================================================

    private void verifyLatestAssignment(
            long orderId,
            long assignmentId
    ) {

        Long latestAssignmentId =
                jdbc.queryForObject(
                        """
                        SELECT MAX(id)

                        FROM public.vehicle_delivery_assignments

                        WHERE wholesale_order_id = ?
                        """,

                        Long.class,

                        orderId
                );

        if (
                latestAssignmentId == null ||

                latestAssignmentId.longValue()
                        != assignmentId
        ) {

            throw conflict(
                    "This is not the current assignment"
            );
        }
    }

    // =====================================================
    // VERIFY EXISTING STOCK DEDUCTION LEDGER
    //
    // CONFIRMED DATABASE STRUCTURE:
    //
    // public.vehicle_order_stock_deductions
    //
    // wholesale_order_id BIGINT PRIMARY KEY
    // assignment_id     BIGINT NOT NULL
    // vehicle_id        BIGINT NOT NULL
    // deducted_at       TIMESTAMPTZ NOT NULL
    //
    // Returns TRUE only if the order has an existing
    // matching stock deduction record.
    //
    // An inconsistent ledger must not be silently
    // accepted or automatically overwritten.
    // =====================================================

    private boolean hasMatchingDeduction(

            long orderId,

            long assignmentId,

            long vehicleId

    ) {

        List<Map<String, Object>> deductions =
                jdbc.queryForList(
                        """
                        SELECT

                            wholesale_order_id,

                            assignment_id,

                            vehicle_id,

                            deducted_at

                        FROM public.vehicle_order_stock_deductions

                        WHERE wholesale_order_id = ?

                        FOR UPDATE
                        """,

                        orderId
                );

        if (deductions.isEmpty()) {

            return false;
        }

        if (deductions.size() != 1) {

            throw conflict(
                    "Duplicate stock deduction records " +
                    "found for wholesale order " +
                    orderId
            );
        }

        Map<String, Object> deduction =
                deductions.get(0);

        long recordedOrderId =
                requiredLong(
                        deduction.get("wholesale_order_id"),
                        "recorded wholesale order ID"
                );

        long recordedAssignmentId =
                requiredLong(
                        deduction.get("assignment_id"),
                        "recorded assignment ID"
                );

        long recordedVehicleId =
                requiredLong(
                        deduction.get("vehicle_id"),
                        "recorded vehicle ID"
                );

        if (
                recordedOrderId != orderId ||

                recordedAssignmentId != assignmentId ||

                recordedVehicleId != vehicleId ||

                deduction.get("deducted_at") == null
        ) {

            throw conflict(

                    "Stock deduction ledger does not match " +

                    "the current order, assignment or vehicle. " +

                    "Please reconcile wholesale order " +

                    orderId
            );
        }

        return true;
    }

    // =====================================================
    // LOCK EXISTING DELIVERY VEHICLE
    //
    // Serializes operations that use the same
    // vehicle-level lock.
    //
    // FactoryDeliveryStockService uses the
    // destination vehicle during replenishment.
    //
    // No vehicle information is modified.
    // =====================================================

    private void lockVehicle(
            long vehicleId
    ) {

        List<Long> vehicleRows =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.delivery_vehicles

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        Long.class,

                        vehicleId
                );

        if (vehicleRows.size() != 1) {

            throw conflict(
                    "Assigned delivery vehicle not found"
            );
        }
    }

    // =====================================================
    // LOCK ACTUAL WHOLESALE ORDER ITEMS
    //
    // Protect the existing order items from
    // concurrent modification during deduction.
    //
    // No frontend quantities are trusted.
    //
    // No order quantities or prices are changed.
    // =====================================================

    private void lockOrderItems(
            long orderId
    ) {

        List<Long> itemIds =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.wholesale_order_items

                        WHERE order_id = ?

                        ORDER BY id

                        FOR UPDATE
                        """,

                        Long.class,

                        orderId
                );

        if (itemIds.isEmpty()) {

            throw conflict(
                    "Wholesale order contains no products"
            );
        }
    }

    // =====================================================
    // DEDUCT PHYSICAL VEHICLE STOCK EXACTLY ONCE
    //
    // Must be called INSIDE the same transaction
    // that changes an assignment to DELIVERED.
    //
    // ORIGINAL AGGREGATE STOCK:
    //
    // public.vehicle_stock
    //
    // ORIGINAL PRODUCTION BATCH STOCK:
    //
    // public.vehicle_batch_stock
    //
    // DATABASE RELATIONSHIP:
    //
    // vehicle_stock.id
    //     =
    // vehicle_batch_stock.vehicle_stock_id
    //
    // vehicle_batch_stock.batch_id
    //     =
    // product_batches.id
    //
    // Existing reservations must remain unchanged.
    //
    // Any exception rolls back:
    //
    // 1. Aggregate vehicle stock deduction.
    // 2. Original batch stock deduction.
    // 3. Stock deduction ledger insertion.
    // 4. Delivery completion status.
    //
    // No separate cash collection is created.
    //
    // No wholesale payment record is created.
    //
    // No factory coolroom stock is deducted.
    // =====================================================

    @Transactional(
            propagation = Propagation.MANDATORY
    )
    public void deductOnce(long assignmentId) {

        if (assignmentId <= 0) {

            throw conflict(
                    "Invalid delivery assignment"
            );
        }

        // =================================================
        // STEP 1: FIND WHOLESALE ORDER ID
        //
        // Read assignment first without locking.
        // =================================================

        long orderId =
                findAssignmentOrderId(
                        assignmentId
                );

        // =================================================
        // STEP 2: LOCK WHOLESALE ORDER
        //
        // Match the lock order in DeliveryClaimService.
        // =================================================

        lockWholesaleOrder(orderId);

        // =================================================
        // STEP 3: LOCK DELIVERY ASSIGNMENT
        // =================================================

        Map<String, Object> assignment =
                lockAssignment(
                        assignmentId,
                        orderId
                );

        long vehicleId =
                requiredLong(
                        assignment.get("vehicle_id"),
                        "assigned delivery vehicle ID"
                );

        if (vehicleId <= 0) {

            throw conflict(
                    "Invalid assigned delivery vehicle"
            );
        }

        String status =
                String.valueOf(
                        assignment.get("status")
                ).trim().toUpperCase(
                        Locale.ROOT
                );

        // =================================================
        // STEP 4: VERIFY CURRENT DELIVERY ASSIGNMENT
        // =================================================

        verifyLatestAssignment(
                orderId,
                assignmentId
        );

        // =================================================
        // STEP 5: VERIFY EXISTING STOCK DEDUCTION
        //
        // Existing matched ledger records:
        //
        // Orders 11, 12, 14, 15 and 16.
        //
        // Historical missing ledger records:
        //
        // Orders 4, 6, 7, 8, 9 and 10.
        //
        // These IDs are NOT hardcoded into the logic.
        //
        // The service checks the actual database state
        // for every wholesale delivery.
        // =================================================

        boolean existingDeduction =
                hasMatchingDeduction(

                        orderId,

                        assignmentId,

                        vehicleId
                );

        // =================================================
        // HANDLE ALREADY DELIVERED ORDERS
        //
        // Do not deduct inventory again.
        //
        // Existing matching ledger:
        // Return without modifying stock.
        //
        // Missing ledger:
        // Require historical reconciliation.
        // =================================================

        if ("DELIVERED".equals(status)) {

            if (!existingDeduction) {

                throw conflict(

                        "Previously delivered order requires " +

                        "stock reconciliation. " +

                        "Do not deduct historical stock again."
                );
            }

            if (assignment.get("delivered_at") == null) {

                throw conflict(

                        "Delivered order is missing its " +

                        "original delivery completion timestamp"
                );
            }

            // Already delivered with a verified
            // deduction record.
            //
            // No duplicate deduction.

            return;
        }

        // =================================================
        // HANDLE INCOMPLETE ORDER WITH EXISTING LEDGER
        //
        // This state indicates an inconsistency.
        //
        // Do not automatically perform another
        // stock deduction.
        // =================================================

        if (existingDeduction) {

            throw conflict(

                    "Stock has already been deducted " +

                    "for this incomplete wholesale order. " +

                    "Please reconcile the delivery assignment."
            );
        }

        // =================================================
        // STEP 6: VALIDATE DELIVERY STATUS
        // =================================================

        if (
                !"ON_THE_WAY".equals(status) &&

                !"IN_TRANSIT".equals(status)
        ) {

            throw conflict(

                    "Order must be ON_THE_WAY " +

                    "before stock can be deducted"
            );
        }

        // An incomplete delivery should not already
        // contain a delivery completion timestamp.

        if (assignment.get("delivered_at") != null) {

            throw conflict(

                    "Incomplete delivery already contains " +

                    "a completion timestamp. " +

                    "Please reconcile the delivery."
            );
        }

        // =================================================
        // STEP 7: LOCK EXISTING DELIVERY VEHICLE
        //
        // No vehicle stock initialization.
        // No vehicle quantity reset.
        // =================================================

        lockVehicle(vehicleId);

        // =================================================
        // STEP 8: LOCK ACTUAL WHOLESALE ORDER ITEMS
        // =================================================

        lockOrderItems(orderId);

        // =================================================
        // STEP 9: LOAD ACTUAL WHOLESALE ORDER ITEMS
        //
        // Group quantities by existing:
        //
        // product_id
        // flavour
        //
        // Product IDs remain VARCHAR.
        //
        // No historical prices are recalculated.
        // =================================================

        List<Map<String, Object>> items =
                jdbc.queryForList(
                        """
                        SELECT

                            product_id,

                            flavour,

                            SUM(quantity)::BIGINT AS units,

                            COUNT(*) FILTER (

                                WHERE quantity IS NULL

                                   OR quantity <= 0

                            ) AS invalid_item_count

                        FROM public.wholesale_order_items

                        WHERE order_id = ?

                        GROUP BY

                            product_id,

                            flavour

                        ORDER BY

                            product_id,

                            flavour
                        """,

                        orderId
                );

        if (items.isEmpty()) {

            throw conflict(
                    "Wholesale order contains no products"
            );
        }

        // =================================================
        // STEP 10: DEDUCT EVERY ORDERED PRODUCT
        //
        // Both aggregate and batch stock must
        // remain synchronized.
        //
        // Failure in any one item rolls back
        // all previous deductions.
        // =================================================

        for (Map<String, Object> item : items) {

            String productId =
                    item.get("product_id") == null

                            ? null

                            : String.valueOf(
                                    item.get("product_id")
                            );

            String flavour =
                    item.get("flavour") == null

                            ? null

                            : String.valueOf(
                                    item.get("flavour")
                            );

            long units =
                    requiredLong(
                            item.get("units"),
                            "wholesale order quantity"
                    );

            long invalidItemCount =
                    requiredLong(
                            item.get("invalid_item_count"),
                            "invalid wholesale item count"
                    );

            if (
                    productId == null ||

                    productId.isBlank() ||

                    flavour == null ||

                    flavour.isBlank() ||

                    units <= 0 ||

                    invalidItemCount > 0
            ) {

                throw conflict(

                        "Invalid product, flavour or quantity " +

                        "in wholesale order"
                );
            }

            // =============================================
            // LOCK ORIGINAL AGGREGATE VEHICLE STOCK
            //
            // Existing product and flavour matching
            // functionality preserved.
            // =============================================

            List<Map<String, Object>> aggregateRows =
                    jdbc.queryForList(
                            """
                            SELECT

                                id,

                                vehicle_id,

                                product_id,

                                flavour,

                                quantity,

                                reserved_quantity

                            FROM public.vehicle_stock

                            WHERE vehicle_id = ?

                              AND product_id = ?

                              AND LOWER(TRIM(flavour))
                                  = LOWER(TRIM(?))

                            ORDER BY id

                            FOR UPDATE
                            """,

                            vehicleId,

                            productId,

                            flavour
                    );

            if (aggregateRows.isEmpty()) {

                throw conflict(

                        "Vehicle stock not found: " +

                        productId + " / " +

                        flavour
                );
            }

            if (aggregateRows.size() != 1) {

                throw conflict(

                        "Duplicate aggregate vehicle stock " +

                        "records found for " +

                        productId + " / " +

                        flavour
                );
            }

            Map<String, Object> aggregateStock =
                    aggregateRows.get(0);

            // =============================================
            // GET ORIGINAL VEHICLE STOCK ID
            //
            // This ID links aggregate inventory
            // to the actual production batch stock.
            // =============================================

            long vehicleStockId =
                    requiredLong(
                            aggregateStock.get("id"),
                            "aggregate vehicle stock ID"
                    );

            String storedFlavour =
                    String.valueOf(
                            aggregateStock.get("flavour")
                    );

            long currentQuantity =
                    requiredLong(
                            aggregateStock.get("quantity"),
                            "aggregate stock quantity"
                    );

            long reservedQuantity =
                    requiredLong(
                            aggregateStock.get(
                                    "reserved_quantity"
                            ),
                            "aggregate reserved quantity"
                    );

            // =============================================
            // VALIDATE AGGREGATE STOCK QUANTITIES
            //
            // Existing reservations are preserved.
            // =============================================

            if (
                    currentQuantity < 0 ||

                    reservedQuantity < 0 ||

                    reservedQuantity > currentQuantity
            ) {

                throw conflict(

                        "Invalid vehicle stock quantities: " +

                        productId + " / " +

                        storedFlavour
                );
            }

            long availableQuantity =
                    currentQuantity -
                    reservedQuantity;

            if (availableQuantity < units) {

                throw conflict(

                        "Insufficient unreserved stock: " +

                        productId + " / " +

                        storedFlavour +

                        ". Required quantity: " +

                        units +

                        ". Available quantity: " +

                        availableQuantity
                );
            }

            // =============================================
            // DEDUCT ORIGINAL BATCH STOCK
            //
            // Uses existing vehicle_batch_stock records.
            //
            // Reserved quantities are not modified.
            // =============================================

            deductBatchStock(

                    vehicleStockId,

                    productId,

                    storedFlavour,

                    units,

                    currentQuantity,

                    reservedQuantity
            );

            // =============================================
            // DEDUCT ORIGINAL AGGREGATE VEHICLE STOCK
            //
            // Additional guards verify that the locked
            // aggregate quantities remain unchanged
            // before performing the update.
            //
            // Other vehicles and products are unaffected.
            // =============================================

            int updated =
                    jdbc.update(
                            """
                            UPDATE public.vehicle_stock

                            SET

                                quantity = quantity - ?,

                                updated_at = NOW()

                            WHERE id = ?

                              AND vehicle_id = ?

                              AND quantity = ?

                              AND reserved_quantity = ?

                              AND quantity
                                  - reserved_quantity >= ?
                            """,

                            units,

                            vehicleStockId,

                            vehicleId,

                            currentQuantity,

                            reservedQuantity,

                            units
                    );

            if (updated != 1) {

                throw conflict(

                        "Vehicle stock changed or has " +

                        "insufficient unreserved quantity: " +

                        productId + " / " +

                        storedFlavour +

                        ". Required quantity: " +

                        units
                );
            }

            // =============================================
            // VERIFY FINAL AGGREGATE AND BATCH STOCK
            //
            // Aggregate remaining quantity must equal
            // total remaining batch quantities.
            //
            // Reserved quantities must be unchanged.
            // =============================================

            verifyRemainingStock(

                    vehicleStockId,

                    productId,

                    storedFlavour,

                    currentQuantity - units,

                    reservedQuantity
            );
        }

        // =================================================
        // STEP 11: SAVE STOCK DEDUCTION LEDGER
        //
        // Confirmed table:
        //
        // public.vehicle_order_stock_deductions
        //
        // Primary key:
        //
        // wholesale_order_id
        //
        // The database prevents duplicate records.
        //
        // clock_timestamp() records the actual time
        // after all inventory deductions have succeeded.
        //
        // deducted_at uses TIMESTAMP WITH TIME ZONE.
        //
        // No manual timezone conversion is needed.
        //
        // If the INSERT fails, the entire transaction
        // rolls back, including stock changes.
        //
        // Do not use ON CONFLICT DO NOTHING here.
        //
        // Silently accepting a duplicate after stock
        // deduction could hide an inconsistent operation.
        // =================================================

        int recorded =
                jdbc.update(
                        """
                        INSERT INTO
                            public.vehicle_order_stock_deductions
                        (

                            wholesale_order_id,

                            assignment_id,

                            vehicle_id,

                            deducted_at
                        )

                        VALUES (

                            ?,

                            ?,

                            ?,

                            clock_timestamp()
                        )
                        """,

                        orderId,

                        assignmentId,

                        vehicleId
                );

        if (recorded != 1) {

            throw conflict(

                    "Unable to record stock deduction " +

                    "for wholesale order " +

                    orderId
            );
        }

        // =================================================
        // STEP 12: VERIFY SAVED DEDUCTION LEDGER
        //
        // Confirm that the newly saved ledger belongs
        // to the exact order, assignment and vehicle.
        //
        // Failure rolls back all stock changes.
        // =================================================

        boolean deductionVerified =
                hasMatchingDeduction(

                        orderId,

                        assignmentId,

                        vehicleId
                );

        if (!deductionVerified) {

            throw conflict(

                    "Stock deduction ledger verification " +

                    "failed for wholesale order " +

                    orderId
            );
        }

        // =================================================
        // ADMIN SALES MONITORING INTEGRATION
        //
        // No additional financial INSERT is required.
        //
        // DeliveryClaimService marks the assignment
        // as DELIVERED after this method succeeds.
        //
        // Both operations participate in the same
        // transaction.
        //
        // The reporting views should retrieve the
        // completed wholesale order only after commit.
        //
        // This service does NOT insert into:
        //
        // public.sales_bills
        //
        // public.sales_cash_collections
        //
        // public.wholesale_payment_records
        //
        // It does NOT modify:
        //
        // wholesale_orders.final_total
        //
        // wholesale_orders.total_amount
        //
        // wholesale_orders.payment_status
        //
        // Cash collection remains a separate operation.
        //
        // No factory coolroom stock is deducted.
        //
        // Factory Manager replenishment functionality
        // remains unchanged.
        // =================================================
    }

    // =====================================================
    // DEDUCT ORIGINAL VEHICLE PRODUCTION BATCH STOCK
    //
    // CORRECT TABLE:
    //
    // public.vehicle_batch_stock
    //
    // Existing columns:
    //
    // id
    // vehicle_stock_id
    // batch_id
    // quantity
    // reserved_quantity
    //
    // This table does NOT require vehicle_id
    // or updated_at for the deduction operation.
    //
    // Existing batch selection policy preserved:
    //
    // 1. Earliest known expiry date.
    // 2. Earliest known manufactured date.
    // 3. Production batch number.
    // 4. Production batch ID.
    // 5. Vehicle batch stock ID.
    //
    // Unknown dates remain last.
    //
    // Only unreserved quantities are deducted.
    //
    // Zero-quantity batch records are preserved.
    // =====================================================

    private void deductBatchStock(

            long vehicleStockId,

            String productId,

            String flavour,

            long requiredUnits,

            long aggregateQuantity,

            long aggregateReservedQuantity

    ) {

        // =================================================
        // LOAD AND LOCK ALL ORIGINAL VEHICLE BATCHES
        //
        // LEFT JOIN allows detection of a batch stock
        // record whose production batch is missing.
        //
        // Lock only the vehicle batch stock rows.
        //
        // Batch rows are locked in primary-key order.
        // =================================================

        List<Map<String, Object>> lockedBatches =
                jdbc.queryForList(
                        """
                        SELECT

                            vbs.id AS "stockId",

                            vbs.vehicle_stock_id
                                AS "vehicleStockId",

                            vbs.batch_id AS "batchId",

                            vbs.quantity AS "quantity",

                            vbs.reserved_quantity
                                AS "reservedQuantity",

                            b.id AS "productionBatchId",

                            b.product_id AS "productId",

                            b.flavour AS "flavour",

                            b.batch_number AS "batchNumber"

                        FROM public.vehicle_batch_stock vbs

                        LEFT JOIN public.product_batches b

                            ON b.id = vbs.batch_id

                        WHERE vbs.vehicle_stock_id = ?

                        ORDER BY vbs.id

                        FOR UPDATE OF vbs
                        """,

                        vehicleStockId
                );

        if (lockedBatches.isEmpty()) {

            throw conflict(

                    "No original production batch stock found " +

                    "for " +

                    productId + " / " +

                    flavour +

                    ". Vehicle stock ID: " +

                    vehicleStockId +

                    ". Verify the existing " +

                    "vehicle_batch_stock records."
            );
        }

        // =================================================
        // VALIDATE ORIGINAL BATCH QUANTITIES
        //
        // Aggregate quantity must equal total batch
        // quantity.
        //
        // Aggregate reserved quantity must equal
        // total batch reserved quantity.
        // =================================================

        long totalBatchQuantity = 0;

        long totalBatchReservedQuantity = 0;

        for (Map<String, Object> batch : lockedBatches) {

            Object batchProductValue =
                    batch.get("productId");

            Object batchFlavourValue =
                    batch.get("flavour");

            String batchNumber =
                    String.valueOf(
                            batch.get("batchNumber")
                    );

            // =============================================
            // VERIFY PRODUCTION BATCH EXISTS
            // =============================================

            if (batch.get("productionBatchId") == null) {

                throw conflict(

                        "Missing production batch record " +

                        "for vehicle stock ID " +

                        vehicleStockId +

                        ". Batch ID: " +

                        batch.get("batchId")
                );
            }

            // =============================================
            // VALIDATE PRODUCT AND FLAVOUR
            // =============================================

            if (
                    batchProductValue == null ||

                    batchFlavourValue == null ||

                    !productId.equals(
                            batchProductValue.toString()
                    ) ||

                    !flavour.trim().equalsIgnoreCase(
                            batchFlavourValue
                                    .toString()
                                    .trim()
                    )
            ) {

                throw conflict(

                        "Invalid production batch allocation " +

                        "for vehicle stock ID " +

                        vehicleStockId +

                        ". Batch: " +

                        batchNumber
                );
            }

            // =============================================
            // VALIDATE QUANTITY VALUES
            // =============================================

            long batchQuantity =
                    requiredLong(

                            batch.get("quantity"),

                            "quantity for batch " +
                            batchNumber
                    );

            long batchReservedQuantity =
                    requiredLong(

                            batch.get("reservedQuantity"),

                            "reserved quantity for batch " +
                            batchNumber
                    );

            if (
                    batchQuantity < 0 ||

                    batchReservedQuantity < 0 ||

                    batchReservedQuantity > batchQuantity
            ) {

                throw conflict(

                        "Invalid stock or reservation " +

                        "found in production batch " +

                        batchNumber
                );
            }

            try {

                totalBatchQuantity =
                        Math.addExact(

                                totalBatchQuantity,

                                batchQuantity
                        );

                totalBatchReservedQuantity =
                        Math.addExact(

                                totalBatchReservedQuantity,

                                batchReservedQuantity
                        );

            } catch (ArithmeticException ex) {

                throw conflict(

                        "Production batch quantity overflow " +

                        "for vehicle stock ID " +

                        vehicleStockId
                );
            }
        }

        // =================================================
        // VERIFY EXISTING STOCK RECONCILIATION
        //
        // Do not automatically create, increase,
        // decrease or reset inventory to hide a mismatch.
        //
        // Existing inconsistencies require reconciliation.
        // =================================================

        if (
                totalBatchQuantity
                        != aggregateQuantity ||

                totalBatchReservedQuantity
                        != aggregateReservedQuantity
        ) {

            throw conflict(

                    "Vehicle stock and batch stock " +

                    "do not match for " +

                    productId + " / " +

                    flavour +

                    ". Aggregate quantity: " +

                    aggregateQuantity +

                    ". Total batch quantity: " +

                    totalBatchQuantity +

                    ". Aggregate reserved quantity: " +

                    aggregateReservedQuantity +

                    ". Batch reserved quantity: " +

                    totalBatchReservedQuantity +

                    ". Please reconcile vehicle inventory."
            );
        }

        // =================================================
        // VALIDATE TOTAL UNRESERVED BATCH QUANTITY
        // =================================================

        long totalAvailableBatchQuantity =
                totalBatchQuantity -
                totalBatchReservedQuantity;

        if (
                totalAvailableBatchQuantity
                        < requiredUnits
        ) {

            throw conflict(

                    "Insufficient unreserved production " +

                    "batch stock: " +

                    productId + " / " +

                    flavour +

                    ". Required quantity: " +

                    requiredUnits +

                    ". Available batch quantity: " +

                    totalAvailableBatchQuantity
            );
        }

        // =================================================
        // GET BATCHES IN STOCK DEDUCTION ORDER
        //
        // Preserve existing FEFO priority.
        //
        // Earliest expiry first.
        //
        // Earliest manufactured date next.
        //
        // Batch number and IDs provide deterministic
        // ordering where dates are missing.
        //
        // Original batch rows are already locked.
        // =================================================

        List<Map<String, Object>> batches =
                jdbc.queryForList(
                        """
                        SELECT

                            vbs.id AS "stockId",

                            vbs.vehicle_stock_id
                                AS "vehicleStockId",

                            vbs.batch_id AS "batchId",

                            b.batch_number AS "batchNumber",

                            vbs.quantity AS "quantity",

                            vbs.reserved_quantity
                                AS "reservedQuantity"

                        FROM public.vehicle_batch_stock vbs

                        JOIN public.product_batches b

                            ON b.id = vbs.batch_id

                        WHERE vbs.vehicle_stock_id = ?

                        ORDER BY

                            b.expiry_date ASC NULLS LAST,

                            b.manufactured_date ASC NULLS LAST,

                            b.batch_number ASC,

                            b.id ASC,

                            vbs.id ASC
                        """,

                        vehicleStockId
                );

        if (batches.size() != lockedBatches.size()) {

            throw conflict(

                    "Production batch allocations changed " +

                    "during vehicle stock deduction"
            );
        }

        // =================================================
        // DEDUCT FROM EXISTING PRODUCTION BATCHES
        //
        // If one batch contains insufficient stock,
        // continue to the next batch.
        //
        // Reserved quantities are preserved.
        // =================================================

        long remainingToDeduct =
                requiredUnits;

        for (Map<String, Object> batch : batches) {

            if (remainingToDeduct <= 0) {

                break;
            }

            long stockId =
                    requiredLong(

                            batch.get("stockId"),

                            "vehicle batch stock ID"
                    );

            long batchId =
                    requiredLong(

                            batch.get("batchId"),

                            "production batch ID"
                    );

            long batchQuantity =
                    requiredLong(

                            batch.get("quantity"),

                            "production batch quantity"
                    );

            long batchReservedQuantity =
                    requiredLong(

                            batch.get("reservedQuantity"),

                            "production batch reserved quantity"
                    );

            String batchNumber =
                    String.valueOf(
                            batch.get("batchNumber")
                    );

            if (
                    batchQuantity < 0 ||

                    batchReservedQuantity < 0 ||

                    batchReservedQuantity > batchQuantity
            ) {

                throw conflict(

                        "Invalid stock quantities " +

                        "in production batch " +

                        batchNumber
                );
            }

            // =============================================
            // CALCULATE AVAILABLE BATCH QUANTITY
            // =============================================

            long batchAvailableQuantity =
                    batchQuantity -
                    batchReservedQuantity;

            // Empty or fully reserved batches
            // are preserved in the database.

            if (batchAvailableQuantity <= 0) {

                continue;
            }

            long quantityToDeduct =
                    Math.min(

                            batchAvailableQuantity,

                            remainingToDeduct
                    );

            // =============================================
            // UPDATE ORIGINAL BATCH STOCK
            //
            // Existing ID and batch ID are preserved.
            //
            // No updated_at column is referenced.
            //
            // No vehicle_id column is referenced.
            //
            // Existing reserved_quantity is unchanged.
            //
            // Additional guards verify the original
            // locked quantities before updating.
            // =============================================

            int updated =
                    jdbc.update(
                            """
                            UPDATE public.vehicle_batch_stock

                            SET

                                quantity = quantity - ?

                            WHERE id = ?

                              AND vehicle_stock_id = ?

                              AND batch_id = ?

                              AND quantity = ?

                              AND reserved_quantity = ?

                              AND quantity
                                  - reserved_quantity >= ?
                            """,

                            quantityToDeduct,

                            stockId,

                            vehicleStockId,

                            batchId,

                            batchQuantity,

                            batchReservedQuantity,

                            quantityToDeduct
                    );

            if (updated != 1) {

                throw conflict(

                        "Unable to deduct unreserved stock " +

                        "from production batch " +

                        batchNumber +

                        " for " +

                        productId + " / " +

                        flavour
                );
            }

            remainingToDeduct -=
                    quantityToDeduct;
        }

        // =================================================
        // VERIFY COMPLETE BATCH DEDUCTION
        //
        // The entire required quantity must have
        // been deducted before aggregate stock is updated.
        // =================================================

        if (remainingToDeduct != 0) {

            throw conflict(

                    "Incomplete production batch " +

                    "stock deduction for " +

                    productId + " / " +

                    flavour +

                    ". Remaining quantity to deduct: " +

                    remainingToDeduct
            );
        }
    }

    // =====================================================
    // VERIFY REMAINING ORIGINAL VEHICLE STOCK
    //
    // Called after updating both:
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // Verifies:
    //
    // 1. Correct remaining aggregate quantity.
    // 2. Correct remaining total batch quantity.
    // 3. Unchanged aggregate reserved quantity.
    // 4. Unchanged total batch reserved quantity.
    // 5. No negative or invalid batch quantities.
    //
    // Any inconsistency causes transaction rollback.
    // =====================================================

    private void verifyRemainingStock(

            long vehicleStockId,

            String productId,

            String flavour,

            long expectedRemainingQuantity,

            long expectedReservedQuantity

    ) {

        List<Map<String, Object>> results =
                jdbc.queryForList(
                        """
                        SELECT

                            vs.quantity
                                AS "aggregateQuantity",

                            vs.reserved_quantity
                                AS "aggregateReservedQuantity",

                            COALESCE(

                                SUM(vbs.quantity),

                                0

                            ) AS "totalBatchQuantity",

                            COALESCE(

                                SUM(vbs.reserved_quantity),

                                0

                            ) AS "totalBatchReservedQuantity",

                            COUNT(*) FILTER (

                                WHERE vbs.id IS NOT NULL

                                  AND (

                                      vbs.quantity IS NULL

                                      OR

                                      vbs.reserved_quantity IS NULL

                                      OR

                                      vbs.quantity < 0

                                      OR

                                      vbs.reserved_quantity < 0

                                      OR

                                      vbs.reserved_quantity
                                          > vbs.quantity
                                  )

                            ) AS "invalidBatchCount"

                        FROM public.vehicle_stock vs

                        LEFT JOIN public.vehicle_batch_stock vbs

                            ON vbs.vehicle_stock_id = vs.id

                        WHERE vs.id = ?

                        GROUP BY

                            vs.id,

                            vs.quantity,

                            vs.reserved_quantity
                        """,

                        vehicleStockId
                );

        if (results.size() != 1) {

            throw conflict(

                    "Unable to verify remaining vehicle stock " +

                    "for stock ID " +

                    vehicleStockId
            );
        }

        Map<String, Object> result =
                results.get(0);

        long aggregateQuantity =
                requiredLong(

                        result.get("aggregateQuantity"),

                        "remaining aggregate quantity"
                );

        long aggregateReservedQuantity =
                requiredLong(

                        result.get("aggregateReservedQuantity"),

                        "remaining aggregate reserved quantity"
                );

        long totalBatchQuantity =
                requiredLong(

                        result.get("totalBatchQuantity"),

                        "remaining total batch quantity"
                );

        long totalBatchReservedQuantity =
                requiredLong(

                        result.get("totalBatchReservedQuantity"),

                        "remaining total batch reserved quantity"
                );

        long invalidBatchCount =
                requiredLong(

                        result.get("invalidBatchCount"),

                        "invalid batch count"
                );

        // =================================================
        // VALIDATE FINAL STOCK QUANTITIES
        // =================================================

        if (
                aggregateQuantity
                        != expectedRemainingQuantity ||

                totalBatchQuantity
                        != expectedRemainingQuantity ||

                aggregateReservedQuantity
                        != expectedReservedQuantity ||

                totalBatchReservedQuantity
                        != expectedReservedQuantity ||

                aggregateQuantity < 0 ||

                aggregateReservedQuantity < 0 ||

                aggregateReservedQuantity
                        > aggregateQuantity ||

                invalidBatchCount > 0
        ) {

            throw conflict(

                    "Vehicle stock reconciliation failed " +

                    "after delivery deduction for " +

                    productId + " / " +

                    flavour +

                    ". Expected remaining quantity: " +

                    expectedRemainingQuantity +

                    ". Aggregate quantity: " +

                    aggregateQuantity +

                    ". Batch quantity: " +

                    totalBatchQuantity +

                    ". Expected reserved quantity: " +

                    expectedReservedQuantity +

                    ". Aggregate reserved quantity: " +

                    aggregateReservedQuantity +

                    ". Batch reserved quantity: " +

                    totalBatchReservedQuantity +

                    ". Delivery stock deduction has been cancelled."
            );
        }
    }
}