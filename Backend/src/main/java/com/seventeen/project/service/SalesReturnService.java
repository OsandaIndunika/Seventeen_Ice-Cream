package com.seventeen.project.service;

import com.seventeen.project.dto.CreateSalesReturnRequest;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SalesReturnService {

    private final JdbcTemplate jdbc;

    private static final ZoneId SRI_LANKA_ZONE =
            ZoneId.of("Asia/Colombo");

    // ==========================================
    // DATABASE RESULT PROJECTION
    //
    // Existing frontend response fields
    // remain unchanged.
    // ==========================================

    private static final String RETURN_SELECT = """
        SELECT
            id,
            receipt_key AS "receiptKey",
            original_bill_id AS "originalBillId",
            sales_manager_user_id AS "salesManagerUserId",
            vehicle_id AS "vehicleId",
            shop_name AS "shopName",
            shop_phone AS "shopPhone",
            product_id::text AS "productId",
            product_name AS "productName",
            flavour AS "flavour",
            batch_number AS "batchNumber",
            returned_quantity AS "returnedQuantity",
            return_date AS "returnDate",
            return_reason AS "returnReason",
            replacement_stock_id AS "replacementStockId",
            replacement_product_id::text
                AS "replacementProductId",
            replacement_product_name
                AS "replacementProductName",
            replacement_quantity AS "replacementQuantity",
            stock_condition AS "stockCondition",
            status,
            created_at AS "createdAt"
        FROM public.sales_product_returns
        """;

    // ==========================================
    // NEW: REPLACEMENT RECORD PROJECTION
    //
    // Uses the verified database structure:
    //
    // public.sales_return_replacements
    //
    // The original replacement batch number
    // is obtained from the saved record.
    //
    // Current inventory is not used to
    // reconstruct historical replacements.
    // ==========================================

    private static final String REPLACEMENT_SELECT = """
        SELECT
            id,
            return_id AS "returnId",
            vehicle_stock_id AS "vehicleStockId",
            product_id::text AS "productId",
            product_name AS "productName",
            flavour AS "flavour",
            replacement_batch_number
                AS "replacementBatchNumber",
            quantity AS "quantity",
            issued_at AS "issuedAt"
        FROM public.sales_return_replacements
        """;

    // ==========================================
    // INTERNAL REPLACEMENT BATCH ALLOCATION
    //
    // Used to deduct replacement quantities
    // from actual vehicle production batches.
    //
    // Also used to save historical replacement
    // batch records.
    //
    // Existing request DTO remains unchanged.
    // ==========================================

    private record ReplacementBatchAllocation(
            long vehicleBatchStockId,
            String batchNumber,
            int quantity
    ) {}

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public SalesReturnService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ==========================================
    // ERROR HELPERS
    // ==========================================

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

    private ResponseStatusException notFound(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    // ==========================================
    // VALIDATION HELPERS
    // ==========================================

    private String requiredText(
            String value,
            String field,
            int maxLength
    ) {

        String text = value == null
                ? ""
                : value.trim();

        if (text.isEmpty()) {

            throw bad(
                    field + " is required"
            );
        }

        if (text.length() > maxLength) {

            throw bad(
                    field + " cannot exceed " +
                    maxLength + " characters"
            );
        }

        return text;
    }

    private String optionalText(
            String value,
            int maxLength
    ) {

        String text = value == null
                ? ""
                : value.trim();

        if (text.length() > maxLength) {

            throw bad(
                    "Text cannot exceed " +
                    maxLength + " characters"
            );
        }

        return text;
    }

    private String asText(Object value) {

        return value == null
                ? ""
                : String.valueOf(value);
    }

    private long asLong(Object value) {

        if (value instanceof Number number) {

            return number.longValue();
        }

        if (value == null) {

            throw conflict(
                    "Required numeric value is missing"
            );
        }

        try {

            return Long.parseLong(
                    String.valueOf(value)
            );

        } catch (NumberFormatException exception) {

            throw conflict(
                    "Invalid numeric value in return record"
            );
        }
    }

    private boolean sameFlavour(
            String first,
            String second
    ) {

        return first != null &&
                second != null &&
                first.trim().equalsIgnoreCase(
                        second.trim()
                );
    }

    // ==========================================
    // GET AUTHENTICATED SALES MANAGER
    //
    // Existing authentication and role
    // restrictions preserved.
    // ==========================================

    private long salesUserId(String email) {

        if (
                email == null ||
                email.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in again"
            );
        }

        List<Long> users =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.app_users

                        WHERE LOWER(email) = LOWER(?)
                          AND role = 'SALES_MANAGER'
                          AND enabled = TRUE
                        """,

                        Long.class,

                        email.trim()
                );

        if (users.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Sales Manager account required"
            );
        }

        return users.get(0);
    }

    // ==========================================
    // GET ALREADY-SELECTED ACTIVE LORRY
    //
    // Existing active vehicle requirement
    // remains unchanged.
    // ==========================================

    private long activeVehicle(
            long userId
    ) {

        List<Long> vehicles =
                jdbc.queryForList(
                        """
                        SELECT vehicle_id

                        FROM public.vehicle_sales_sessions

                        WHERE sales_representative_id = ?
                          AND ended_at IS NULL

                        ORDER BY started_at DESC

                        LIMIT 1
                        """,

                        Long.class,

                        userId
                );

        if (vehicles.isEmpty()) {

            throw conflict(
                    "No active sales vehicle. " +
                    "Select a lorry before using Returns."
            );
        }

        return vehicles.get(0);
    }

    // ==========================================
    // LOCK ACTIVE LORRY FOR TRANSACTION
    //
    // Same locking sequence as existing
    // direct vehicle billing functionality.
    // ==========================================

    private long lockActiveVehicle(
            long userId
    ) {

        List<Long> vehicles =
                jdbc.queryForList(
                        """
                        SELECT vehicle_id

                        FROM public.vehicle_sales_sessions

                        WHERE sales_representative_id = ?
                          AND ended_at IS NULL

                        ORDER BY started_at DESC

                        LIMIT 1

                        FOR UPDATE
                        """,

                        Long.class,

                        userId
                );

        if (vehicles.isEmpty()) {

            throw conflict(
                    "No active sales vehicle session"
            );
        }

        return vehicles.get(0);
    }

    // ==========================================
    // VALIDATE RETURN FORM
    //
    // Existing return and replacement
    // requirements remain unchanged.
    // ==========================================

    private void validateRequest(
            CreateSalesReturnRequest request
    ) {

        if (request == null) {

            throw bad(
                    "Return details are required"
            );
        }

        if (request.receiptKey() == null) {

            throw bad(
                    "Return receipt key is required"
            );
        }

        requiredText(
                request.shopName(),
                "Shop name",
                200
        );

        optionalText(
                request.shopPhone(),
                30
        );

        requiredText(
                request.productId(),
                "Returned product ID",
                100
        );

        requiredText(
                request.flavour(),
                "Returned product flavour",
                100
        );

        requiredText(
                request.batchNumber(),
                "Batch number",
                100
        );

        requiredText(
                request.returnReason(),
                "Return reason",
                500
        );

        if (
                request.returnedQuantity() == null ||
                request.returnedQuantity() <= 0
        ) {

            throw bad(
                    "Returned quantity must be greater than zero"
            );
        }

        if (
                request.replacementQuantity() == null ||
                request.replacementQuantity() <= 0
        ) {

            throw bad(
                    "Replacement quantity must be greater than zero"
            );
        }

        if (
                !request.returnedQuantity().equals(
                        request.replacementQuantity()
                )
        ) {

            throw bad(
                    "Replacement quantity must match " +
                    "the returned quantity"
            );
        }

        if (
                request.replacementStockId() == null ||
                request.replacementStockId() <= 0
        ) {

            throw bad(
                    "Select a replacement product " +
                    "from the current lorry"
            );
        }

        if (request.returnDate() == null) {

            throw bad(
                    "Return date is required"
            );
        }

        LocalDate today =
                LocalDate.now(
                        SRI_LANKA_ZONE
                );

        if (
                request.returnDate().isAfter(today)
        ) {

            throw bad(
                    "Return date cannot be in the future"
            );
        }
    }

    // ==========================================
    // FIND RETURN BY UNIQUE RECEIPT KEY
    //
    // Existing receipt lookup preserved.
    // ==========================================

    private Map<String, Object> findByReceiptKey(
            UUID receiptKey
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        RETURN_SELECT +
                        "\n" +
                        """
                        WHERE receipt_key = ?
                        """,

                        receiptKey
                );

        if (rows.size() > 1) {

            throw conflict(
                    "Duplicate product return receipts found"
            );
        }

        return rows.isEmpty()
                ? null
                : rows.get(0);
    }

    // ==========================================
    // VERIFY DUPLICATE SUBMISSION
    //
    // Same receipt key must represent the
    // same return, owner and vehicle.
    //
    // A successful retry must never deduct
    // replacement stock a second time.
    //
    // A successful retry must also never
    // insert replacement history twice.
    // ==========================================

    private void verifyRetry(
            Map<String, Object> saved,
            CreateSalesReturnRequest request,
            long userId,
            long vehicleId
    ) {

        boolean same =

                asLong(
                        saved.get("salesManagerUserId")
                ) == userId

                &&

                asLong(
                        saved.get("vehicleId")
                ) == vehicleId

                &&

                Objects.equals(
                        asText(saved.get("shopName")),
                        request.shopName().trim()
                )

                &&

                Objects.equals(
                        asText(saved.get("shopPhone")),
                        optionalText(
                                request.shopPhone(),
                                30
                        )
                )

                &&

                Objects.equals(
                        asText(saved.get("productId")),
                        request.productId().trim()
                )

                &&

                sameFlavour(
                        asText(saved.get("flavour")),
                        request.flavour()
                )

                &&

                Objects.equals(
                        asText(saved.get("batchNumber")),
                        request.batchNumber().trim()
                )

                &&

                asLong(
                        saved.get("returnedQuantity")
                ) == request.returnedQuantity()

                &&

                Objects.equals(
                        asText(saved.get("returnDate")),
                        request.returnDate().toString()
                )

                &&

                Objects.equals(
                        asText(saved.get("returnReason")),
                        request.returnReason().trim()
                )

                &&

                asLong(
                        saved.get("replacementStockId")
                ) == request.replacementStockId()

                &&

                asLong(
                        saved.get("replacementQuantity")
                ) == request.replacementQuantity();

        if (!same) {

            throw conflict(
                    "This receipt key has already been used " +
                    "for a different return"
            );
        }
    }

    // ==========================================
    // LOCK AND ALLOCATE REPLACEMENT BATCHES
    //
    // Existing allocation functionality
    // preserved.
    //
    // Replacement stock is deducted from:
    //
    // 1. public.vehicle_stock
    // 2. public.vehicle_batch_stock
    //
    // Both deductions are performed within
    // the same transaction.
    //
    // Existing request DTO provides only
    // replacementStockId.
    //
    // Therefore, batch allocation is automatic.
    //
    // Batch stock rows are locked in ascending
    // ID order to match the existing billing
    // service's batch locking order.
    //
    // Reserved stock must never be deducted.
    // ==========================================

    private List<ReplacementBatchAllocation>
            allocateReplacementBatches(
                    long vehicleStockId,
                    String productId,
                    String flavour,
                    int requiredQuantity
            ) {

        // ======================================
        // LOCK ACTUAL VEHICLE BATCH STOCK
        //
        // Product batch must match the
        // replacement product and flavour.
        // ======================================

        List<Map<String, Object>> batchRows =
                jdbc.queryForList(
                        """
                        SELECT

                            vbs.id AS "vehicleBatchStockId",

                            pb.batch_number AS "batchNumber",

                            vbs.quantity AS "quantity",

                            vbs.reserved_quantity
                                AS "reservedQuantity",

                            (
                                vbs.quantity -
                                vbs.reserved_quantity
                            ) AS "availableQuantity"

                        FROM public.vehicle_batch_stock vbs

                        JOIN public.product_batches pb

                          ON pb.id = vbs.batch_id

                        WHERE vbs.vehicle_stock_id = ?

                          AND pb.product_id = ?

                          AND LOWER(TRIM(pb.flavour))
                              = LOWER(TRIM(?))

                          AND (
                              vbs.quantity -
                              vbs.reserved_quantity
                          ) > 0

                        ORDER BY vbs.id ASC

                        FOR UPDATE OF vbs
                        """,

                        vehicleStockId,

                        productId,

                        flavour
                );

        if (batchRows.isEmpty()) {

            throw conflict(
                    "No available production batch stock " +
                    "exists for the selected replacement product"
            );
        }

        // ======================================
        // CALCULATE REPLACEMENT ALLOCATIONS
        //
        // Allocate only available, unreserved
        // quantities from matching batches.
        //
        // Multiple batches may be required
        // to fulfil one product replacement.
        // ======================================

        List<ReplacementBatchAllocation>
                allocations = new ArrayList<>();

        int remainingQuantity =
                requiredQuantity;

        for (
                Map<String, Object> batch :
                batchRows
        ) {

            if (remainingQuantity == 0) {
                break;
            }

            long batchStockId =
                    asLong(
                            batch.get(
                                    "vehicleBatchStockId"
                            )
                    );

            String batchNumber =
                    asText(
                            batch.get(
                                    "batchNumber"
                            )
                    ).trim();

            if (batchNumber.isEmpty()) {

                throw conflict(
                        "Replacement production batch " +
                        "number is missing"
                );
            }

            long available =
                    asLong(
                            batch.get(
                                    "availableQuantity"
                            )
                    );

            if (available <= 0) {

                continue;
            }

            int allocatedQuantity =
                    (int) Math.min(
                            available,
                            (long) remainingQuantity
                    );

            allocations.add(
                    new ReplacementBatchAllocation(
                            batchStockId,
                            batchNumber,
                            allocatedQuantity
                    )
            );

            remainingQuantity -=
                    allocatedQuantity;
        }

        // ======================================
        // PREVENT INCOMPLETE BATCH DEDUCTION
        //
        // If aggregate stock is available but
        // matching batch stock is insufficient,
        // reject the entire replacement.
        //
        // Never deduct aggregate stock only.
        // ======================================

        if (remainingQuantity > 0) {

            int availableQuantity =
                    requiredQuantity -
                    remainingQuantity;

            throw conflict(
                    "Insufficient available replacement " +
                    "production batch stock. Required: " +
                    requiredQuantity +
                    ", Available in matching batches: " +
                    availableQuantity +
                    ". Reconcile lorry inventory before continuing."
            );
        }

        return allocations;
    }

    // ==========================================
    // DEDUCT REPLACEMENT BATCH QUANTITIES
    //
    // Existing stock deduction unchanged.
    //
    // Batch stock rows have already been
    // locked by allocateReplacementBatches().
    //
    // Reserved quantities remain unchanged.
    //
    // Any failure rolls back the complete
    // product return transaction.
    // ==========================================

    private void deductReplacementBatches(
            long vehicleStockId,
            List<ReplacementBatchAllocation> allocations
    ) {

        for (
                ReplacementBatchAllocation allocation :
                allocations
        ) {

            int updated =
                    jdbc.update(
                            """
                            UPDATE public.vehicle_batch_stock

                            SET quantity = quantity - ?

                            WHERE id = ?

                              AND vehicle_stock_id = ?

                              AND quantity - reserved_quantity >= ?
                            """,

                            allocation.quantity(),

                            allocation.vehicleBatchStockId(),

                            vehicleStockId,

                            allocation.quantity()
                    );

            if (updated != 1) {

                throw conflict(
                        "Replacement batch " +
                        allocation.batchNumber() +
                        " has insufficient available stock. " +
                        "Refresh lorry inventory and try again."
                );
            }
        }
    }

    // ==========================================
    // NEW: SAVE INDIVIDUAL REPLACEMENT RECORDS
    //
    // Saves the actual replacement batches in:
    //
    // public.sales_return_replacements
    //
    // Confirmed database columns:
    //
    // id
    // return_id
    // vehicle_stock_id
    // product_id
    // product_name
    // flavour
    // replacement_batch_number
    // quantity
    // issued_at
    //
    // ==========================================
    // IMPORTANT DATABASE REQUIREMENT
    // ==========================================
    //
    // Replace the previous unique constraint:
    //
    // UNIQUE (return_id, vehicle_stock_id)
    //
    // With:
    //
    // UNIQUE (
    //     return_id,
    //     vehicle_stock_id,
    //     replacement_batch_number
    // )
    //
    // This allows multiple production batches
    // for the same aggregate vehicle stock.
    //
    // ==========================================
    // NO ADDITIONAL STOCK DEDUCTION
    // ==========================================
    //
    // This method only inserts historical
    // replacement issuance records.
    //
    // Existing aggregate and batch deductions
    // have already been performed by createReturn.
    //
    // A failure here rolls back the main return
    // and all associated stock deductions.
    // ==========================================

    private void saveReplacementRecords(
            long returnId,
            long vehicleStockId,
            String productId,
            String productName,
            String flavour,
            int expectedQuantity,
            List<ReplacementBatchAllocation> allocations
    ) {

        if (
                returnId <= 0 ||
                vehicleStockId <= 0 ||
                expectedQuantity <= 0 ||
                allocations == null ||
                allocations.isEmpty()
        ) {

            throw conflict(
                    "Invalid replacement allocation details"
            );
        }

        // ======================================
        // GROUP QUANTITIES BY SAVED BATCH NUMBER
        //
        // Multiple batch stock records with
        // the same production batch number
        // are combined for historical display.
        //
        // The underlying vehicle batch stock
        // deductions remain separate.
        // ======================================

        Map<String, Integer> quantitiesByBatch =
                new LinkedHashMap<>();

        long allocatedTotal = 0;

        for (
                ReplacementBatchAllocation allocation :
                allocations
        ) {

            if (allocation == null) {

                throw conflict(
                        "Replacement allocation is missing"
                );
            }

            String batchNumber =
                    asText(
                            allocation.batchNumber()
                    ).trim();

            int quantity =
                    allocation.quantity();

            if (
                    allocation.vehicleBatchStockId() <= 0 ||
                    batchNumber.isEmpty() ||
                    batchNumber.length() > 100 ||
                    quantity <= 0
            ) {

                throw conflict(
                        "Invalid replacement production " +
                        "batch allocation"
                );
            }

            allocatedTotal += quantity;

            if (
                    allocatedTotal >
                    expectedQuantity
            ) {

                throw conflict(
                        "Replacement batch allocation " +
                        "exceeds the required quantity"
                );
            }

            quantitiesByBatch.merge(
                    batchNumber,

                    quantity,

                    Integer::sum
            );
        }

        // ======================================
        // VERIFY TOTAL REPLACEMENT QUANTITY
        //
        // The individual replacement records
        // must account for exactly the same
        // quantity deducted from inventory.
        // ======================================

        if (
                allocatedTotal !=
                expectedQuantity
        ) {

            throw conflict(
                    "Replacement batch allocations do " +
                    "not match the replacement quantity"
            );
        }

        // ======================================
        // INSERT HISTORICAL REPLACEMENT RECORDS
        //
        // issued_at uses the saved main return's
        // creation timestamp.
        //
        // All replacement records associated
        // with the same return therefore have
        // a consistent issuance timestamp.
        //
        // No current inventory lookup will be
        // needed when viewing these records
        // in the future.
        // ======================================

        for (
                Map.Entry<String, Integer> entry :
                quantitiesByBatch.entrySet()
        ) {

            String replacementBatchNumber =
                    entry.getKey();

            int replacementBatchQuantity =
                    entry.getValue();

            int inserted =
                    jdbc.update(
                            """
                            INSERT INTO
                                public.sales_return_replacements (
                                    return_id,
                                    vehicle_stock_id,
                                    product_id,
                                    product_name,
                                    flavour,
                                    replacement_batch_number,
                                    quantity,
                                    issued_at
                                )

                            SELECT
                                r.id,
                                ?,
                                ?,
                                ?,
                                ?,
                                ?,
                                ?,
                                r.created_at

                            FROM public.sales_product_returns r

                            WHERE r.id = ?
                            """,

                            vehicleStockId,

                            productId,

                            productName,

                            flavour,

                            replacementBatchNumber,

                            replacementBatchQuantity,

                            returnId
                    );

            if (inserted != 1) {

                throw conflict(
                        "Unable to save replacement " +
                        "history for production batch " +
                        replacementBatchNumber
                );
            }
        }
    }

    // ==========================================
    // NEW: LOAD SAVED REPLACEMENT RECORDS
    //
    // This private method must only be called
    // after return ownership has been verified
    // or after creating an authorized return.
    //
    // No database records are modified.
    //
    // No stock is deducted.
    //
    // For historical returns without
    // replacement records, return an empty
    // list instead of inventing batch details.
    // ==========================================

    private List<Map<String, Object>>
            loadReplacementRecords(
                    long returnId
            ) {

        return jdbc.queryForList(
                REPLACEMENT_SELECT +

                "\n" +

                """
                WHERE return_id = ?

                ORDER BY
                    issued_at ASC,
                    id ASC
                """,

                returnId
        );
    }

    // ==========================================
    // NEW: ADD HISTORICAL REPLACEMENT DETAILS
    //
    // Existing main return fields preserved.
    //
    // Additional response fields:
    //
    // replacements
    // replacementRecordsAvailable
    // replacementRecordCount
    // recordedReplacementQuantity
    // replacementBatchDetailsAvailable
    // replacementRecordsComplete
    //
    // Existing returns without replacement
    // batch records remain accessible.
    //
    // Missing history must not be interpreted
    // as zero replacement units issued.
    // ==========================================

    private Map<String, Object>
            addReplacementDetails(
                    Map<String, Object> returnRecord
            ) {

        long returnId =
                asLong(
                        returnRecord.get("id")
                );

        Map<String, Object> result =
                new LinkedHashMap<>(
                        returnRecord
                );

        List<Map<String, Object>> replacements =
                loadReplacementRecords(
                        returnId
                );

        long recordedQuantity = 0;

        boolean batchDetailsAvailable =
                !replacements.isEmpty();

        for (
                Map<String, Object> replacement :
                replacements
        ) {

            recordedQuantity +=
                    asLong(
                            replacement.get("quantity")
                    );

            String batchNumber =
                    asText(
                            replacement.get(
                                    "replacementBatchNumber"
                            )
                    ).trim();

            if (batchNumber.isEmpty()) {

                batchDetailsAvailable = false;
            }
        }

        Object expectedQuantity =
                returnRecord.get(
                        "replacementQuantity"
                );

        boolean complete =
                !replacements.isEmpty() &&

                expectedQuantity != null &&

                asLong(expectedQuantity) > 0 &&

                recordedQuantity ==
                    asLong(expectedQuantity) &&

                batchDetailsAvailable;

        result.put(
                "replacements",
                replacements
        );

        result.put(
                "replacementRecordsAvailable",
                !replacements.isEmpty()
        );

        result.put(
                "replacementRecordCount",
                replacements.size()
        );

        // Null means individual historical
        // replacement records are unavailable.
        //
        // The original replacementQuantity
        // remains unchanged.

        result.put(
                "recordedReplacementQuantity",

                replacements.isEmpty()
                        ? null
                        : recordedQuantity
        );

        result.put(
                "replacementBatchDetailsAvailable",
                batchDetailsAvailable
        );

        result.put(
                "replacementRecordsComplete",
                complete
        );

        return result;
    }

    // ==========================================
    // NEW: ADD VEHICLE NUMBER
    //
    // Retrieve the vehicle number using the
    // vehicle ID stored in the return record.
    //
    // Do not substitute the currently selected
    // vehicle for a historical return.
    //
    // LEFT/optional lookup behaviour ensures
    // historical records remain accessible
    // if vehicle information is unavailable.
    // ==========================================

    private void addVehicleNumber(
            Map<String, Object> result
    ) {

        long vehicleId =
                asLong(
                        result.get("vehicleId")
                );

        List<String> vehicleNumbers =
                jdbc.queryForList(
                        """
                        SELECT vehicle_number

                        FROM public.delivery_vehicles

                        WHERE id = ?
                        """,

                        String.class,

                        vehicleId
                );

        result.put(
                "vehicleNumber",

                vehicleNumbers.isEmpty()
                        ? null
                        : vehicleNumbers.get(0)
        );
    }

    // ==========================================
    // GET RETURNABLE PRODUCTS
    //
    // GET /api/sales/returns/products
    //
    // Existing functionality preserved.
    //
    // Returns factory catalog products,
    // including items with no current
    // lorry inventory.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getReturnableProducts(
                    String email
            ) {

        long userId =
                salesUserId(email);

        activeVehicle(userId);

        return jdbc.queryForList(
                """
                SELECT DISTINCT

                    p.id::text AS "productId",

                    p.name AS "productName",

                    p.size AS "size",

                    c.flavour AS "flavour"

                FROM public.wholesale_products p

                JOIN public.wholesale_price_catalog c

                  ON c.product_id = p.id

                ORDER BY

                    p.name,

                    p.size,

                    c.flavour
                """
        );
    }

    // ==========================================
    // CREATE RETURN AND ISSUE REPLACEMENT
    //
    // POST /api/sales/returns
    //
    // EXISTING BUSINESS RULES:
    //
    // - No new sales invoice.
    // - No Admin approval.
    // - No additional lorry selection.
    // - Same product replacement.
    // - Same flavour replacement.
    // - Same returned/replacement quantity.
    // - Returned items are quarantined.
    //
    // ==========================================
    // NEW FUNCTIONALITY
    // ==========================================
    //
    // The service now saves:
    //
    // 1. Main return record.
    //
    // 2. Actual replacement batch records.
    //
    // Existing stock deduction is reused.
    //
    // No additional inventory deduction
    // is performed when saving history.
    //
    // ==========================================
    // ADMIN SALES MONITORING
    // ==========================================
    //
    // A free replacement is not a new sale
    // and is not a financial refund.
    //
    // This method must NOT:
    //
    // - Insert into sales_bills.
    // - Insert into outlet_pos_sales.
    // - Insert into sales_cash_collections.
    // - Insert into wholesale_payment_records.
    // - Insert into sales_bill_payment_proofs.
    // - Change original invoice totals.
    // - Change original payment statuses.
    // - Void existing cash receipts.
    // - Reduce existing credit balances.
    //
    // All inventory deductions and return
    // history insertions remain within
    // the same transaction.
    // ==========================================

    @Transactional
    public Map<String, Object> createReturn(
            String email,
            CreateSalesReturnRequest request
    ) {

        // --------------------------------------
        // 1. VALIDATE REQUEST
        // --------------------------------------

        validateRequest(request);

        // --------------------------------------
        // 2. AUTHENTICATE SALES MANAGER
        // --------------------------------------

        long userId =
                salesUserId(email);

        // --------------------------------------
        // 3. LOCK ACTIVE LORRY SESSION
        // --------------------------------------

        long vehicleId =
                lockActiveVehicle(userId);

        // --------------------------------------
        // 4. IDEMPOTENCY CHECK
        //
        // Existing return receipts are
        // returned without repeating:
        //
        // - Aggregate stock deduction.
        // - Production batch stock deduction.
        // - Main return insertion.
        // - Replacement history insertion.
        //
        // Older returns without replacement
        // history remain accessible.
        // --------------------------------------

        Map<String, Object> previous =
                findByReceiptKey(
                        request.receiptKey()
                );

        if (previous != null) {

            verifyRetry(
                    previous,
                    request,
                    userId,
                    vehicleId
            );

            Map<String, Object> result =
                    addReplacementDetails(
                            previous
                    );

            addVehicleNumber(result);

            return result;
        }

        // --------------------------------------
        // 5. VALIDATE STRING PRODUCT ID
        //
        // Examples:
        //
        // 4l-bag
        // 1l-tub
        // popsicle
        // --------------------------------------

        String productId =
                requiredText(
                        request.productId(),
                        "Returned product ID",
                        100
                );

        String flavour =
                requiredText(
                        request.flavour(),
                        "Returned product flavour",
                        100
                );

        // --------------------------------------
        // 6. VALIDATE RETURNED PRODUCT
        //
        // Existing catalogue validation
        // remains unchanged.
        // --------------------------------------

        List<Map<String, Object>> products =
                jdbc.queryForList(
                        """
                        SELECT

                            p.id::text AS "productId",

                            p.name AS "productName",

                            p.size AS "size"

                        FROM public.wholesale_products p

                        WHERE p.id = ?

                          AND EXISTS (

                              SELECT 1

                              FROM public.wholesale_price_catalog c

                              WHERE c.product_id = p.id

                                AND LOWER(TRIM(c.flavour))
                                    = LOWER(TRIM(?))
                          )
                        """,

                        productId,

                        flavour
                );

        if (products.isEmpty()) {

            throw bad(
                    "Returned product or flavour " +
                    "does not exist in the catalog"
            );
        }

        String productName =
                asText(
                        products.get(0)
                                .get("productName")
                );

        // --------------------------------------
        // 7. LOCK REPLACEMENT LORRY STOCK
        //
        // vehicle_stock.id is BIGINT.
        //
        // vehicle_stock.product_id is VARCHAR.
        //
        // Lock aggregate stock before locking
        // production batch stock.
        // --------------------------------------

        List<Map<String, Object>> stockRows =
                jdbc.queryForList(
                        """
                        SELECT

                            s.id AS "stockId",

                            s.vehicle_id AS "vehicleId",

                            s.product_id::text AS "productId",

                            p.name AS "productName",

                            s.flavour AS "flavour",

                            s.quantity AS "quantity",

                            s.reserved_quantity
                                AS "reservedQuantity",

                            (
                                s.quantity -
                                s.reserved_quantity
                            ) AS "availableQuantity"

                        FROM public.vehicle_stock s

                        JOIN public.wholesale_products p

                          ON p.id = s.product_id

                        WHERE s.id = ?

                          AND s.vehicle_id = ?

                        FOR UPDATE OF s
                        """,

                        request.replacementStockId(),

                        vehicleId
                );

        if (stockRows.isEmpty()) {

            throw conflict(
                    "Replacement stock not found " +
                    "on the selected lorry"
            );
        }

        Map<String, Object> stock =
                stockRows.get(0);

        long replacementStockId =
                asLong(
                        stock.get("stockId")
                );

        // --------------------------------------
        // 8. VALIDATE REPLACEMENT PRODUCT
        //
        // Replacement must match the original
        // returned product and flavour.
        // --------------------------------------

        String replacementProductId =
                asText(
                        stock.get("productId")
                );

        String replacementProductName =
                asText(
                        stock.get("productName")
                );

        String replacementFlavour =
                asText(
                        stock.get("flavour")
                );

        if (
                !replacementProductId.equals(
                        productId
                )
        ) {

            throw bad(
                    "Replacement must match " +
                    "the returned product"
            );
        }

        if (
                !sameFlavour(
                        replacementFlavour,
                        flavour
                )
        ) {

            throw bad(
                    "Replacement flavour must match " +
                    "the returned flavour"
            );
        }

        // --------------------------------------
        // 9. CHECK AVAILABLE AGGREGATE STOCK
        //
        // Available quantity =
        // quantity - reserved_quantity.
        // --------------------------------------

        long availableQuantity =
                asLong(
                        stock.get(
                                "availableQuantity"
                        )
                );

        int replacementQuantity =
                request.replacementQuantity();

        if (
                availableQuantity <
                replacementQuantity
        ) {

            throw conflict(
                    "Insufficient lorry stock. " +
                    "Available quantity: " +
                    availableQuantity
            );
        }

        // --------------------------------------
        // 10. LOCK AND ALLOCATE
        //     REPLACEMENT PRODUCTION BATCHES
        //
        // Existing allocation functionality.
        //
        // The returned item's batch number
        // remains independent of the batch
        // used to issue its replacement.
        //
        // These same allocations will now be
        // used for replacement history.
        // --------------------------------------

        List<ReplacementBatchAllocation>
                replacementAllocations =
                        allocateReplacementBatches(
                                replacementStockId,
                                replacementProductId,
                                replacementFlavour,
                                replacementQuantity
                        );

        // --------------------------------------
        // 11. DEDUCT AGGREGATE REPLACEMENT STOCK
        //
        // Existing deduction unchanged.
        //
        // Do not change reserved_quantity.
        //
        // Do not add returned stock back into
        // sellable vehicle inventory.
        // --------------------------------------

        int updatedRows =
                jdbc.update(
                        """
                        UPDATE public.vehicle_stock

                        SET quantity = quantity - ?

                        WHERE id = ?

                          AND vehicle_id = ?

                          AND quantity - reserved_quantity >= ?
                        """,

                        replacementQuantity,

                        replacementStockId,

                        vehicleId,

                        replacementQuantity
                );

        if (updatedRows != 1) {

            throw conflict(
                    "Lorry stock changed. " +
                    "Refresh inventory and try again."
            );
        }

        // --------------------------------------
        // 12. DEDUCT REPLACEMENT
        //     PRODUCTION BATCH STOCK
        //
        // Existing deduction unchanged.
        //
        // The total deducted batch quantity
        // equals the aggregate replacement
        // quantity.
        // --------------------------------------

        deductReplacementBatches(
                replacementStockId,

                replacementAllocations
        );

        // --------------------------------------
        // 13. SAVE MAIN RETURN RECORD
        //
        // Existing database structure and
        // existing replacement summary fields
        // remain unchanged.
        //
        // original_bill_id remains optional.
        //
        // Returned products:
        // QUARANTINED
        //
        // Return status:
        // REPLACED
        //
        // created_at records the actual time
        // this return was registered.
        //
        // return_date preserves the selected
        // business date.
        // --------------------------------------

        Long savedReturnId =
                jdbc.queryForObject(
                        """
                        INSERT INTO public.sales_product_returns (
                            receipt_key,
                            sales_manager_user_id,
                            vehicle_id,
                            shop_name,
                            shop_phone,
                            product_id,
                            product_name,
                            flavour,
                            batch_number,
                            returned_quantity,
                            return_date,
                            return_reason,
                            replacement_stock_id,
                            replacement_product_id,
                            replacement_product_name,
                            replacement_quantity,
                            stock_condition,
                            status,
                            created_at
                        )

                        VALUES (
                            ?, ?, ?,
                            ?, ?,
                            ?, ?, ?,
                            ?, ?, ?, ?,
                            ?, ?, ?, ?,
                            'QUARANTINED',
                            'REPLACED',
                            clock_timestamp()
                        )

                        RETURNING id
                        """,

                        Long.class,

                        request.receiptKey(),

                        userId,

                        vehicleId,

                        request.shopName().trim(),

                        optionalText(
                                request.shopPhone(),
                                30
                        ),

                        productId,

                        productName,

                        flavour,

                        request.batchNumber().trim(),

                        request.returnedQuantity(),

                        request.returnDate(),

                        request.returnReason().trim(),

                        replacementStockId,

                        replacementProductId,

                        replacementProductName,

                        replacementQuantity
                );

        if (
                savedReturnId == null ||
                savedReturnId <= 0
        ) {

            throw conflict(
                    "Unable to save product return"
            );
        }

        // --------------------------------------
        // 14. NEW: SAVE ACTUAL REPLACEMENT
        //     PRODUCTION BATCH RECORDS
        //
        // Main change required for the
        // Product Return History details.
        //
        // Saves records in:
        //
        // public.sales_return_replacements
        //
        // Uses actual allocated batches.
        //
        // Does not copy the returned product's
        // batch number into replacement history.
        //
        // Does not deduct stock again.
        //
        // If insertion fails, Spring rolls back:
        //
        // - Main return record.
        // - Aggregate stock deduction.
        // - Batch stock deduction.
        // - Any replacement records inserted.
        // --------------------------------------

        saveReplacementRecords(
                savedReturnId,

                replacementStockId,

                replacementProductId,

                replacementProductName,

                replacementFlavour,

                replacementQuantity,

                replacementAllocations
        );

        // --------------------------------------
        // 15. FETCH SAVED RETURN
        //
        // Existing main return response fields
        // remain unchanged.
        // --------------------------------------

        Map<String, Object> saved =
                findByReceiptKey(
                        request.receiptKey()
                );

        if (saved == null) {

            throw conflict(
                    "Saved return could not be retrieved"
            );
        }

        if (
                asLong(
                        saved.get("id")
                ) != savedReturnId
        ) {

            throw conflict(
                    "Saved product return does not " +
                    "match the created return"
            );
        }

        // --------------------------------------
        // 16. NEW: INCLUDE SAVED REPLACEMENTS
        //
        // Retrieve replacement history from
        // the database after insertion.
        //
        // Do not return temporary calculated
        // values as though they were saved.
        // --------------------------------------

        Map<String, Object> result =
                addReplacementDetails(
                        saved
                );

        addVehicleNumber(result);

        // --------------------------------------
        // 17. VERIFY COMPLETE REPLACEMENT HISTORY
        //
        // Newly created returns must contain
        // complete replacement batch records.
        //
        // Historical returns remain exempt
        // from this requirement when viewed.
        // --------------------------------------

        if (
                !Boolean.TRUE.equals(
                        result.get(
                                "replacementRecordsComplete"
                        )
                )
        ) {

            throw conflict(
                    "Replacement history could not be " +
                    "verified. The return has not been completed."
            );
        }

        // --------------------------------------
        // 18. RETURN SUCCESSFUL REPLACEMENT
        //
        // Transaction commits when this
        // service method successfully returns.
        //
        // Admin sales and cash monitoring
        // remain unchanged because this is
        // an inventory replacement.
        // --------------------------------------

        return result;
    }

    // ==========================================
    // GET RETURN HISTORY
    //
    // GET /api/sales/returns
    //
    // Existing behaviour preserved:
    //
    // Only shows the current Sales Manager's
    // returns for the selected lorry.
    //
    // Existing authorization, ordering,
    // endpoint and response preserved.
    //
    // Complete replacement details will be
    // retrieved only when a specific return
    // is selected through getReturnDetails().
    //
    // This avoids loading unnecessary
    // replacement records for every row
    // in the history table.
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getReturns(
                    String email
            ) {

        long userId =
                salesUserId(email);

        long vehicleId =
                activeVehicle(userId);

        return jdbc.queryForList(
                RETURN_SELECT +

                "\n" +

                """
                WHERE sales_manager_user_id = ?

                  AND vehicle_id = ?

                ORDER BY
                    created_at DESC,
                    id DESC
                """,

                userId,

                vehicleId
        );
    }

    // ==========================================
    // NEW: GET COMPLETE RETURN DETAILS
    //
    // Proposed endpoint:
    //
    // GET /api/sales/returns/{returnId}
    //
    // Used when the Sales Manager presses
    // View Details under Product Return History.
    //
    // ==========================================
    // AUTHORIZATION
    // ==========================================
    //
    // The Sales Manager identity is obtained
    // from the authenticated email.
    //
    // Never accept a Sales Manager ID from
    // the frontend request.
    //
    // Existing active vehicle restriction
    // is preserved.
    //
    // The selected return must belong to:
    //
    // 1. Authenticated Sales Manager.
    // 2. Current selected lorry.
    //
    // Unauthorized return IDs are not
    // exposed to another Sales Manager.
    //
    // ==========================================
    // RESPONSE INFORMATION
    // ==========================================
    //
    // Main return fields:
    //
    // id
    // receiptKey
    // originalBillId
    // salesManagerUserId
    // vehicleId
    // vehicleNumber
    // shopName
    // shopPhone
    // productId
    // productName
    // flavour
    // batchNumber
    // returnedQuantity
    // returnDate
    // returnReason
    // stockCondition
    // replacementStockId
    // replacementProductId
    // replacementProductName
    // replacementQuantity
    // status
    // createdAt
    //
    // Additional history information:
    //
    // replacements[]
    // replacementRecordsAvailable
    // replacementRecordCount
    // recordedReplacementQuantity
    // replacementBatchDetailsAvailable
    // replacementRecordsComplete
    //
    // ==========================================
    // HISTORICAL RECORDS
    // ==========================================
    //
    // Returns created before the replacement
    // history implementation may not have
    // individual replacement batch records.
    //
    // Such records remain accessible.
    //
    // No artificial replacement batch records
    // are created for historical returns.
    //
    // ==========================================
    // READ-ONLY OPERATION
    // ==========================================
    //
    // This method does not:
    //
    // - Create a new return.
    // - Modify existing return records.
    // - Issue another replacement.
    // - Deduct aggregate vehicle stock.
    // - Deduct production batch stock.
    // - Modify sales invoices.
    // - Modify payment balances.
    //
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object> getReturnDetails(
            String email,
            long returnId
    ) {

        // --------------------------------------
        // 1. VALIDATE RETURN ID
        // --------------------------------------

        if (returnId <= 0) {

            throw bad(
                    "Invalid product return ID"
            );
        }

        // --------------------------------------
        // 2. AUTHENTICATE SALES MANAGER
        // --------------------------------------

        long userId =
                salesUserId(email);

        // --------------------------------------
        // 3. VERIFY CURRENT ACTIVE VEHICLE
        //
        // Same restriction as getReturns().
        // --------------------------------------

        long vehicleId =
                activeVehicle(userId);

        // --------------------------------------
        // 4. LOAD AUTHORIZED RETURN RECORD
        //
        // Both ownership and vehicle scope
        // must match before retrieving the
        // associated replacement records.
        // --------------------------------------

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        RETURN_SELECT +

                        "\n" +

                        """
                        WHERE id = ?

                          AND sales_manager_user_id = ?

                          AND vehicle_id = ?
                        """,

                        returnId,

                        userId,

                        vehicleId
                );

        if (rows.isEmpty()) {

            throw notFound(
                    "Product return not found " +
                    "for the selected lorry"
            );
        }

        if (rows.size() != 1) {

            throw conflict(
                    "Invalid product return history"
            );
        }

        Map<String, Object> savedReturn =
                rows.get(0);

        // --------------------------------------
        // 5. ADD SAVED REPLACEMENT RECORDS
        //
        // Retrieves actual historical batch
        // information.
        //
        // Does not use current stock quantities
        // to reconstruct previous replacements.
        // --------------------------------------

        Map<String, Object> result =
                addReplacementDetails(
                        savedReturn
                );

        // --------------------------------------
        // 6. ADD VEHICLE NUMBER
        // --------------------------------------

        addVehicleNumber(result);

        // --------------------------------------
        // 7. RETURN COMPLETE SAVED INFORMATION
        //
        // Existing main return fields and
        // replacement summary are preserved.
        //
        // Historical records may contain:
        //
        // replacements = []
        //
        // replacementRecordsAvailable = false
        //
        // recordedReplacementQuantity = null
        //
        // This does not mean that the original
        // replacement was not issued.
        // --------------------------------------

        return result;
    }
}