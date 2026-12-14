package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.OffsetDateTime;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SalesBillingService {

    private final JdbcTemplate jdbc;

    // ======================================
    // NEW: INVOICE HISTORY CONFIGURATION
    // ======================================

    private static final ZoneId BUSINESS_ZONE =
        ZoneId.of("Asia/Colombo");

    private static final int MAX_HISTORY_PAGE_SIZE =
        100;

    private static final int MAX_HISTORY_SEARCH_LENGTH =
        200;

    // ======================================
    // EXISTING CONSTRUCTOR
    // ======================================

    public SalesBillingService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ======================================
    // REQUEST DTOs
    //
    // Existing constructor compatibility
    // and optional expectedPrice preserved.
    // ======================================

    public record BillLineRequest(
        String productId,
        String flavour,
        Integer quantity,
        Long vehicleBatchStockId,
        BigDecimal expectedPrice
    ) {

        public BillLineRequest(
            String productId,
            String flavour,
            Integer quantity,
            Long vehicleBatchStockId
        ) {
            this(
                productId,
                flavour,
                quantity,
                vehicleBatchStockId,
                null
            );
        }
    }

    public record CreateBillRequest(
        UUID receiptKey,
        String customerName,
        String customerPhone,
        String paymentMethod,
        List<BillLineRequest> items
    ) {}

    public record CashReceiptRequest(
        UUID receiptKey,
        BigDecimal amount
    ) {}

    // ======================================
    // INTERNAL CALCULATED BILL LINE
    // ======================================

    private record CalculatedLine(
        String productId,
        String productName,
        String size,
        String flavour,
        long vehicleStockId,
        long vehicleBatchStockId,
        String batchNumber,
        int quantity,
        BigDecimal unitPrice,
        BigDecimal lineTotal
    ) {}

    // ======================================
    // ERROR HELPERS
    // ======================================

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

    // ======================================
    // AUTHENTICATED SALES REPRESENTATIVE
    // ======================================

    private long salesUserId(String email) {

        if (email == null || email.isBlank()) {

            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Sales Representative login required"
            );
        }

        List<Long> ids = jdbc.queryForList(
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

        if (ids.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Sales Representative account required"
            );
        }

        return ids.get(0);
    }

    // ======================================
    // ACTIVE VEHICLE
    //
    // Existing vehicle sales session
    // functionality preserved.
    // ======================================

    private long activeVehicle(long userId) {

        List<Long> vehicles = jdbc.queryForList(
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
                "Select a sales vehicle first"
            );
        }

        return vehicles.get(0);
    }

    // ======================================
    // MONEY VALIDATION
    // ======================================

    private BigDecimal validMoney(
        BigDecimal amount
    ) {

        if (
            amount == null ||
            amount.compareTo(BigDecimal.ZERO) <= 0
        ) {

            throw bad(
                "Amount must be positive"
            );
        }

        try {

            return amount.setScale(
                2,
                RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw bad(
                "Maximum two decimal places allowed"
            );
        }
    }

    // ======================================
    // VALIDATE DATABASE WHOLESALE PRICE
    //
    // Authoritative source:
    // public.wholesale_price_catalog.unit_price
    // ======================================

    private BigDecimal validateCataloguePrice(
        Object value,
        String productId,
        String flavour
    ) {

        if (value == null) {

            throw conflict(
                "Wholesale price is missing for " +
                productId + " / " + flavour
            );
        }

        BigDecimal price;

        try {

            price =
                value instanceof BigDecimal decimal
                    ? decimal
                    : new BigDecimal(
                        String.valueOf(value)
                    );

        } catch (NumberFormatException ex) {

            throw conflict(
                "Invalid wholesale price for " +
                productId + " / " + flavour
            );
        }

        if (
            price.compareTo(BigDecimal.ZERO) <= 0
        ) {

            throw conflict(
                "Wholesale price must be positive for " +
                productId + " / " + flavour
            );
        }

        try {

            return price.setScale(
                2,
                RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw conflict(
                "Invalid wholesale price precision for " +
                productId + " / " + flavour
            );
        }
    }

    // ======================================
    // VALIDATE CATALOGUE PRICE ROWS
    //
    // Existing duplicate price prevention
    // remains unchanged.
    // ======================================

    private List<Map<String, Object>> validatePriceRows(
        List<Map<String, Object>> rows
    ) {

        Set<String> variants =
            new HashSet<>();

        for (Map<String, Object> row : rows) {

            String productId =
                String.valueOf(
                    row.get("productId")
                );

            Object rawFlavour =
                row.get("flavour");

            String flavour =
                rawFlavour == null
                    ? ""
                    : rawFlavour.toString().trim();

            if (flavour.isBlank()) {

                throw conflict(
                    "Missing catalogue flavour for " +
                    productId
                );
            }

            String key =
                productId + "\u0000" +
                flavour.toLowerCase(Locale.ROOT);

            if (!variants.add(key)) {

                throw conflict(
                    "Duplicate wholesale price records for " +
                    productId + " / " + flavour
                );
            }

            validateCataloguePrice(
                row.get("unitPrice"),
                productId,
                flavour
            );
        }

        return rows;
    }

    // ======================================
    // CHECK EXPECTED WHOLESALE PRICE
    // ======================================

    private void verifyExpectedPrice(
        BigDecimal currentPrice,
        BigDecimal expectedPrice,
        String productId,
        String flavour
    ) {

        if (expectedPrice == null) {
            return;
        }

        BigDecimal expected =
            validMoney(expectedPrice);

        if (
            currentPrice.compareTo(expected) != 0
        ) {

            throw conflict(
                "Wholesale price has changed for " +
                productId + " / " + flavour +

                ". Previous displayed price: Rs. " +
                expected.toPlainString() +

                ". Current price: Rs. " +
                currentPrice.toPlainString() +

                ". Refresh the prices and review " +
                "the invoice before continuing."
            );
        }
    }

    // ======================================
    // 1. CURRENT WHOLESALE CATALOGUE PRICES
    // ======================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> wholesalePrices() {

        List<Map<String, Object>> rows =
            jdbc.queryForList(
                """
                SELECT
                    p.id AS "productId",
                    p.name AS "productName",
                    p.size AS "size",
                    c.flavour AS "flavour",
                    c.unit_price AS "unitPrice"

                FROM public.wholesale_price_catalog c

                JOIN public.wholesale_products p
                  ON p.id = c.product_id

                WHERE p.active = TRUE
                  AND c.unit_price > 0

                ORDER BY
                    p.name,
                    p.size,
                    c.flavour
                """
            );

        return validatePriceRows(rows);
    }

    // ======================================
    // 2. VEHICLE INVENTORY + LIVE PRICES
    // ======================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> billableProducts(
        String email
    ) {

        long userId =
            salesUserId(email);

        long vehicleId =
            activeVehicle(userId);

        List<Map<String, Object>> rows =
            jdbc.queryForList(
                """
                SELECT
                    s.id AS "stockId",
                    s.vehicle_id AS "vehicleId",
                    s.product_id AS "productId",
                    p.name AS "productName",
                    p.size AS "size",
                    s.flavour AS "flavour",
                    s.quantity AS "quantity",

                    s.reserved_quantity
                        AS "reservedQuantity",

                    (s.quantity - s.reserved_quantity)
                        AS "availableQuantity",

                    c.unit_price AS "unitPrice"

                FROM public.vehicle_stock s

                JOIN public.wholesale_products p
                  ON p.id = s.product_id

                JOIN public.wholesale_price_catalog c
                  ON c.product_id = s.product_id
                 AND LOWER(TRIM(c.flavour))
                     = LOWER(TRIM(s.flavour))

                WHERE s.vehicle_id = ?
                  AND p.active = TRUE
                  AND s.quantity - s.reserved_quantity > 0

                ORDER BY
                    p.name,
                    p.size,
                    s.flavour
                """,
                vehicleId
            );

        return validatePriceRows(rows);
    }

    // ======================================
    // 3. CREATE BILL + DEDUCT BATCH STOCK
    //
    // Existing invoice creation, inventory
    // deduction and Admin Sales Monitoring
    // integration preserved.
    //
    // All operations remain transactional.
    // ======================================

    @Transactional
    public Map<String, Object> createBill(
        String email,
        CreateBillRequest request
    ) {

        // ==================================
        // VALIDATE REQUEST
        // ==================================

        if (
            request == null ||
            request.receiptKey() == null
        ) {

            throw bad(
                "Receipt key is required"
            );
        }

        if (
            request.customerName() == null ||
            request.customerName().isBlank()
        ) {

            throw bad(
                "Customer or shop name is required"
            );
        }

        if (
            request.items() == null ||
            request.items().isEmpty()
        ) {

            throw bad(
                "Add at least one product"
            );
        }

        if (request.items().size() > 100) {

            throw bad(
                "Too many bill items"
            );
        }

        String method =
            String.valueOf(
                request.paymentMethod()
            ).trim().toUpperCase(Locale.ROOT);

        if (
            !List.of(
                "CASH",
                "CREDIT",
                "BANK_TRANSFER",
                "CHEQUE"
            ).contains(method)
        ) {

            throw bad(
                "Invalid payment method"
            );
        }

        long userId =
            salesUserId(email);

        // ==================================
        // LOCK ACTIVE SALES SESSION
        // ==================================

        List<Long> lockedVehicles =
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

        if (lockedVehicles.isEmpty()) {

            throw conflict(
                "No active vehicle session"
            );
        }

        long vehicleId =
            lockedVehicles.get(0);

        // ==================================
        // EXISTING INVOICE RETRY
        //
        // Prevent duplicate stock deduction.
        // ==================================

        List<Long> existing =
            jdbc.queryForList(
                """
                SELECT id
                FROM public.sales_bills
                WHERE receipt_key = ?
                  AND sales_representative_id = ?
                """,
                Long.class,
                request.receiptKey(),
                userId
            );

        if (!existing.isEmpty()) {

            return billById(
                email,
                existing.get(0)
            );
        }

        // ==================================
        // VALIDATE BILL ITEMS
        // ==================================

        Set<Long> selectedBatchIds =
            new HashSet<>();

        for (BillLineRequest item : request.items()) {

            if (
                item == null ||
                item.productId() == null ||
                item.productId().isBlank() ||
                item.flavour() == null ||
                item.flavour().isBlank() ||
                item.quantity() == null ||
                item.quantity() <= 0 ||
                item.vehicleBatchStockId() == null ||
                item.vehicleBatchStockId() <= 0
            ) {

                throw bad(
                    "Each bill item must include " +
                    "a valid product, flavour, " +
                    "production batch and quantity"
                );
            }

            if (
                !selectedBatchIds.add(
                    item.vehicleBatchStockId()
                )
            ) {

                throw bad(
                    "Duplicate batch in bill. " +
                    "Combine quantities for the " +
                    "same production batch."
                );
            }

            if (item.expectedPrice() != null) {

                validMoney(
                    item.expectedPrice()
                );
            }
        }

        // ==================================
        // FIND AGGREGATE VEHICLE STOCK ROWS
        // ==================================

        List<Long> aggregateStockIds =
            new ArrayList<>();

        for (BillLineRequest item : request.items()) {

            List<Long> matchingStocks =
                jdbc.queryForList(
                    """
                    SELECT s.id

                    FROM public.vehicle_batch_stock vbs

                    JOIN public.vehicle_stock s
                      ON s.id = vbs.vehicle_stock_id

                    JOIN public.product_batches pb
                      ON pb.id = vbs.batch_id

                    WHERE vbs.id = ?
                      AND s.vehicle_id = ?
                      AND s.product_id = ?
                      AND LOWER(TRIM(s.flavour))
                          = LOWER(TRIM(?))
                      AND pb.product_id = s.product_id
                      AND LOWER(TRIM(pb.flavour))
                          = LOWER(TRIM(s.flavour))
                    """,
                    Long.class,
                    item.vehicleBatchStockId(),
                    vehicleId,
                    item.productId().trim(),
                    item.flavour().trim()
                );

            if (matchingStocks.size() != 1) {

                throw conflict(
                    "Selected batch is not assigned " +
                    "to this product on the current lorry."
                );
            }

            aggregateStockIds.add(
                matchingStocks.get(0)
            );
        }

        // ==================================
        // SORT AND LOCK AGGREGATE STOCK
        // ==================================

        aggregateStockIds =
            aggregateStockIds.stream()
                .distinct()
                .sorted()
                .toList();

        for (Long stockId : aggregateStockIds) {

            List<Long> lockedStock =
                jdbc.queryForList(
                    """
                    SELECT id
                    FROM public.vehicle_stock
                    WHERE id = ?
                      AND vehicle_id = ?
                    FOR UPDATE
                    """,
                    Long.class,
                    stockId,
                    vehicleId
                );

            if (lockedStock.size() != 1) {

                throw conflict(
                    "Selected lorry stock is no " +
                    "longer available."
                );
            }
        }

        // ==================================
        // LOCK SELECTED BATCH STOCK
        // ==================================

        List<Long> sortedBatchIds =
            selectedBatchIds.stream()
                .sorted()
                .toList();

        for (Long batchStockId : sortedBatchIds) {

            List<Long> lockedBatch =
                jdbc.queryForList(
                    """
                    SELECT id
                    FROM public.vehicle_batch_stock
                    WHERE id = ?
                    FOR UPDATE
                    """,
                    Long.class,
                    batchStockId
                );

            if (lockedBatch.size() != 1) {

                throw conflict(
                    "Selected production batch " +
                    "is no longer available."
                );
            }
        }

        // ==================================
        // CALCULATE INVOICE LINES
        // ==================================

        List<CalculatedLine> lines =
            new ArrayList<>();

        BigDecimal total =
            BigDecimal.ZERO;

        Map<Long, Integer> requestedPerStock =
            new LinkedHashMap<>();

        for (BillLineRequest item : request.items()) {

            String productId =
                item.productId().trim();

            String flavour =
                item.flavour().trim();

            int count =
                item.quantity();

            long batchStockId =
                item.vehicleBatchStockId();

            // ==============================
            // AUTHORITATIVE BATCH LOOKUP
            // ==============================

            List<Map<String, Object>> batchRows =
                jdbc.queryForList(
                    """
                    SELECT
                        s.id AS vehicle_stock_id,

                        s.quantity
                            AS aggregate_quantity,

                        s.reserved_quantity
                            AS aggregate_reserved,

                        vbs.quantity
                            AS batch_quantity,

                        vbs.reserved_quantity
                            AS batch_reserved,

                        pb.batch_number
                            AS batch_number

                    FROM public.vehicle_batch_stock vbs

                    JOIN public.vehicle_stock s
                      ON s.id = vbs.vehicle_stock_id

                    JOIN public.product_batches pb
                      ON pb.id = vbs.batch_id

                    WHERE vbs.id = ?
                      AND s.vehicle_id = ?
                      AND s.product_id = ?
                      AND LOWER(TRIM(s.flavour))
                          = LOWER(TRIM(?))
                      AND pb.product_id = s.product_id
                      AND LOWER(TRIM(pb.flavour))
                          = LOWER(TRIM(s.flavour))
                    """,
                    batchStockId,
                    vehicleId,
                    productId,
                    flavour
                );

            if (batchRows.size() != 1) {

                throw conflict(
                    "Selected production batch does " +
                    "not belong to this lorry stock."
                );
            }

            Map<String, Object> batchRow =
                batchRows.get(0);

            long vehicleStockId =
                ((Number) batchRow.get(
                    "vehicle_stock_id"
                )).longValue();

            Object rawBatchNumber =
                batchRow.get("batch_number");

            String batchNumber =
                rawBatchNumber == null
                    ? ""
                    : rawBatchNumber.toString().trim();

            if (batchNumber.isEmpty()) {

                throw conflict(
                    "Production batch number is missing."
                );
            }

            // ==============================
            // CHECK AVAILABLE BATCH QUANTITY
            // ==============================

            int batchQuantity =
                ((Number) batchRow.get(
                    "batch_quantity"
                )).intValue();

            int batchReserved =
                ((Number) batchRow.get(
                    "batch_reserved"
                )).intValue();

            int availableBatch =
                batchQuantity - batchReserved;

            if (availableBatch < count) {

                throw conflict(
                    "Insufficient available stock " +
                    "in batch " + batchNumber +
                    ". Available: " + availableBatch
                );
            }

            // ==============================
            // CHECK AGGREGATE STOCK QUANTITY
            // ==============================

            int aggregateQuantity =
                ((Number) batchRow.get(
                    "aggregate_quantity"
                )).intValue();

            int aggregateReserved =
                ((Number) batchRow.get(
                    "aggregate_reserved"
                )).intValue();

            long requestedTotal =
                (long) requestedPerStock.getOrDefault(
                    vehicleStockId,
                    0
                ) + count;

            int availableAggregate =
                aggregateQuantity -
                aggregateReserved;

            if (
                requestedTotal > availableAggregate ||
                requestedTotal > Integer.MAX_VALUE
            ) {

                throw conflict(
                    "Insufficient total lorry stock " +
                    "for " + productId +
                    " / " + flavour
                );
            }

            requestedPerStock.put(
                vehicleStockId,
                (int) requestedTotal
            );

            // ==============================
            // CURRENT ADMIN WHOLESALE PRICE
            // ==============================

            List<Map<String, Object>> prices =
                jdbc.queryForList(
                    """
                    SELECT
                        p.name AS product_name,
                        p.size,
                        c.unit_price

                    FROM public.wholesale_price_catalog c

                    JOIN public.wholesale_products p
                      ON p.id = c.product_id

                    WHERE c.product_id = ?
                      AND p.active = TRUE
                      AND LOWER(TRIM(c.flavour))
                          = LOWER(TRIM(?))

                    FOR SHARE OF c
                    """,
                    productId,
                    flavour
                );

            if (prices.isEmpty()) {

                throw bad(
                    "Wholesale price not configured " +
                    "for an active product: " +
                    productId + " / " + flavour
                );
            }

            if (prices.size() > 1) {

                throw conflict(
                    "Duplicate wholesale price records " +
                    "found for " +
                    productId + " / " + flavour
                );
            }

            Map<String, Object> priceRow =
                prices.get(0);

            BigDecimal unitPrice =
                validateCataloguePrice(
                    priceRow.get("unit_price"),
                    productId,
                    flavour
                );

            // ==============================
            // VERIFY EXPECTED PRICE
            // ==============================

            verifyExpectedPrice(
                unitPrice,
                item.expectedPrice(),
                productId,
                flavour
            );

            // ==============================
            // CALCULATE LINE TOTAL
            // ==============================

            BigDecimal lineTotal =
                unitPrice.multiply(
                    BigDecimal.valueOf(count)
                );

            lines.add(
                new CalculatedLine(
                    productId,

                    String.valueOf(
                        priceRow.get("product_name")
                    ),

                    String.valueOf(
                        priceRow.get("size")
                    ),

                    flavour,
                    vehicleStockId,
                    batchStockId,
                    batchNumber,
                    count,
                    unitPrice,
                    lineTotal
                )
            );

            total = total.add(
                lineTotal
            );
        }

        // ==================================
        // DEDUCT AGGREGATE VEHICLE STOCK
        //
        // Reserved quantities unchanged.
        // ==================================

        for (
            Map.Entry<Long, Integer> entry :
            requestedPerStock.entrySet()
        ) {

            int updated = jdbc.update(
                """
                UPDATE public.vehicle_stock

                SET quantity = quantity - ?,
                    updated_at = NOW()

                WHERE id = ?
                  AND vehicle_id = ?
                  AND quantity - reserved_quantity >= ?
                """,
                entry.getValue(),
                entry.getKey(),
                vehicleId,
                entry.getValue()
            );

            if (updated != 1) {

                throw conflict(
                    "Insufficient aggregate vehicle stock. " +
                    "Refresh the available quantities."
                );
            }
        }

        // ==================================
        // DEDUCT SELECTED PRODUCTION BATCHES
        // ==================================

        for (CalculatedLine line : lines) {

            int updated = jdbc.update(
                """
                UPDATE public.vehicle_batch_stock

                SET quantity = quantity - ?

                WHERE id = ?
                  AND vehicle_stock_id = ?
                  AND quantity - reserved_quantity >= ?
                """,
                line.quantity(),
                line.vehicleBatchStockId(),
                line.vehicleStockId(),
                line.quantity()
            );

            if (updated != 1) {

                throw conflict(
                    "Batch " + line.batchNumber() +
                    " has insufficient stock. " +
                    "Refresh lorry inventory."
                );
            }
        }

        total = total.setScale(
            2,
            RoundingMode.UNNECESSARY
        );

        // ==================================
        // SAVE MAIN INVOICE
        //
        // Existing invoice storage preserved.
        //
        // Invoice History will retrieve the
        // records saved in this table.
        //
        // Creating an invoice does not
        // automatically confirm payment.
        // ==================================

        Long billId = jdbc.queryForObject(
            """
            INSERT INTO public.sales_bills (
                receipt_key,
                vehicle_id,
                sales_representative_id,
                customer_name,
                customer_phone,
                payment_method,
                payment_status,
                total_amount,
                created_at
            )
            VALUES (
                ?, ?, ?, ?, ?, ?,
                'PENDING', ?,
                clock_timestamp()
            )
            RETURNING id
            """,
            Long.class,
            request.receiptKey(),
            vehicleId,
            userId,
            request.customerName().trim(),

            request.customerPhone() == null
                ? null
                : request.customerPhone().trim(),

            method,
            total
        );

        if (billId == null) {

            throw conflict(
                "Unable to create sales invoice"
            );
        }

        // ==================================
        // SAVE BILL ITEMS AND BATCH REFERENCES
        //
        // Historical invoice prices remain
        // independent of later price changes.
        // ==================================

        for (CalculatedLine line : lines) {

            Long saleItemId =
                jdbc.queryForObject(
                    """
                    INSERT INTO public.sales_bill_items (
                        bill_id,
                        product_id,
                        product_name,
                        size,
                        flavour,
                        quantity,
                        unit_price,
                        line_total
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    RETURNING id
                    """,
                    Long.class,
                    billId,
                    line.productId(),
                    line.productName(),
                    line.size(),
                    line.flavour(),
                    line.quantity(),
                    line.unitPrice(),
                    line.lineTotal()
                );

            if (saleItemId == null) {

                throw conflict(
                    "Unable to save invoice item"
                );
            }

            jdbc.update(
                """
                INSERT INTO public.sales_bill_batch_allocations (
                    sale_item_id,
                    vehicle_batch_stock_id,
                    batch_number,
                    quantity
                )
                VALUES (?, ?, ?, ?)
                """,
                saleItemId,
                line.vehicleBatchStockId(),
                line.batchNumber(),
                line.quantity()
            );
        }

        // ==================================
        // RETURN SAVED INVOICE
        // ==================================

        return billById(
            email,
            billId
        );
    }

    // ======================================
    // 4. CONFIRMED DIRECT-SALES PAYMENTS
    //
    // Only confirmed physical cash belongs
    // to Admin cash collection totals.
    // ======================================

    private BigDecimal confirmedCash(
        long billId
    ) {

        BigDecimal result =
            jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(amount), 0)

                FROM public.sales_cash_collections

                WHERE source_type = 'DIRECT_BILL'
                  AND source_id = ?
                  AND status = 'CONFIRMED'
                """,
                BigDecimal.class,
                billId
            );

        return result == null
            ? BigDecimal.ZERO
            : result;
    }

    // ======================================
    // CONFIRMED NON-CASH PAYMENTS
    //
    // Confirmed bank transfers and cleared
    // cheques reduce outstanding balances.
    //
    // They do not increase physical cash.
    // ======================================

    private BigDecimal confirmedNonCash(
        long billId
    ) {

        BigDecimal result =
            jdbc.queryForObject(
                """
                SELECT COALESCE(SUM(amount), 0)

                FROM public.sales_bill_payment_proofs

                WHERE bill_id = ?
                  AND method IN (
                      'BANK_TRANSFER',
                      'CHEQUE'
                  )
                  AND status = 'CONFIRMED'
                """,
                BigDecimal.class,
                billId
            );

        return result == null
            ? BigDecimal.ZERO
            : result;
    }

    // ======================================
    // CALCULATE INVOICE PAYMENT STATUS
    // ======================================

    private String paymentStatusFor(
        BigDecimal total,
        BigDecimal paid
    ) {

        if (paid.compareTo(total) >= 0) {
            return "PAID";
        }

        return paid.signum() > 0
            ? "PARTIAL"
            : "PENDING";
    }

    // ======================================
    // 5. REFRESH PAYMENT STATUS
    //
    // Existing Admin bank transfer and
    // cheque approval integrations preserved.
    //
    // Only payment_status is changed.
    // ======================================

    @Transactional
    public Map<String, Object> refreshPaymentStatus(
        long billId
    ) {

        List<Map<String, Object>> rows =
            jdbc.queryForList(
                """
                SELECT total_amount

                FROM public.sales_bills

                WHERE id = ?

                FOR UPDATE
                """,
                billId
            );

        if (rows.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Bill not found"
            );
        }

        BigDecimal total =
            (BigDecimal) rows.get(0).get(
                "total_amount"
            );

        BigDecimal cashPaid =
            confirmedCash(billId);

        BigDecimal nonCashPaid =
            confirmedNonCash(billId);

        BigDecimal paid =
            cashPaid.add(nonCashPaid);

        if (paid.compareTo(total) > 0) {

            throw conflict(
                "Confirmed payments exceed invoice total"
            );
        }

        String status =
            paymentStatusFor(
                total,
                paid
            );

        jdbc.update(
            """
            UPDATE public.sales_bills

            SET payment_status = ?

            WHERE id = ?
            """,
            status,
            billId
        );

        return Map.of(
            "billId", billId,
            "paymentStatus", status,
            "totalAmount", total,
            "confirmedCash", cashPaid,
            "confirmedNonCash", nonCashPaid,
            "confirmedPaid", paid,
            "remainingBalance", total.subtract(paid)
        );
    }

    // ======================================
    // LOAD OWNED INVOICE HEADER
    //
    // Shared by:
    //
    // billById()
    // billSummaryById()
    //
    // Historical invoices remain accessible
    // without an active vehicle session.
    // ======================================

    private Map<String, Object> loadOwnedBillHeader(
        long userId,
        long billId
    ) {

        List<Map<String, Object>> bills =
            jdbc.queryForList(
                """
                SELECT
                    b.id AS "id",

                    b.vehicle_id AS "vehicleId",

                    v.vehicle_number AS "vehicleNumber",

                    b.customer_name AS "customerName",

                    b.customer_phone AS "customerPhone",

                    b.payment_method AS "paymentMethod",

                    b.payment_status AS "paymentStatus",

                    b.total_amount AS "totalAmount",

                    b.created_at AS "createdAt"

                FROM public.sales_bills b

                JOIN public.delivery_vehicles v
                  ON v.id = b.vehicle_id

                WHERE b.id = ?
                  AND b.sales_representative_id = ?
                """,
                billId,
                userId
            );

        if (bills.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Bill not found"
            );
        }

        return new LinkedHashMap<>(
            bills.get(0)
        );
    }

    // ======================================
    // ADD CONFIRMED PAYMENT SUMMARY
    //
    // Existing saved paymentStatus remains
    // unchanged for existing invoice APIs.
    // ======================================

    private void addBillPaymentSummary(
        Map<String, Object> result,
        long billId
    ) {

        BigDecimal cashPaid =
            confirmedCash(billId);

        BigDecimal nonCashPaid =
            confirmedNonCash(billId);

        BigDecimal confirmedPaid =
            cashPaid.add(nonCashPaid);

        BigDecimal totalAmount =
            (BigDecimal) result.get(
                "totalAmount"
            );

        result.put(
            "invoiceNumber",
            "INV-" + billId
        );

        result.put(
            "confirmedCash",
            cashPaid
        );

        result.put(
            "confirmedNonCash",
            nonCashPaid
        );

        result.put(
            "confirmedPaid",
            confirmedPaid
        );

        result.put(
            "remainingBalance",

            totalAmount.subtract(
                confirmedPaid
            ).max(BigDecimal.ZERO)
        );
    }

    // ======================================
    // GET SALES INVOICE SUMMARY
    //
    // Existing automatic Direct Payments
    // invoice listing support preserved.
    //
    // Called from SalesBillPaymentService.
    // ======================================

    @Transactional(readOnly = true)
    public Map<String, Object> billSummaryById(
        String email,
        long billId
    ) {

        long userId =
            salesUserId(email);

        Map<String, Object> result =
            loadOwnedBillHeader(
                userId,
                billId
            );

        addBillPaymentSummary(
            result,
            billId
        );

        return result;
    }

    // ======================================
    // 6. LOAD SAVED BILL
    //
    // Used by:
    //
    // GET /api/sales/bills/{billId}
    // createBill()
    // receiveCash()
    // Direct Payments
    // Invoice History
    //
    // Original prices and production batch
    // numbers remain unchanged.
    // ======================================

    @Transactional(readOnly = true)
    public Map<String, Object> billById(
        String email,
        long billId
    ) {

        long userId =
            salesUserId(email);

        // ==================================
        // LOAD OWNED INVOICE HEADER
        // ==================================

        Map<String, Object> result =
            loadOwnedBillHeader(
                userId,
                billId
            );

        // ==================================
        // LOAD ORIGINAL SAVED INVOICE ITEMS
        // ==================================

        List<Map<String, Object>> items =
            jdbc.queryForList(
                """
                SELECT
                    i.product_id AS "productId",

                    i.product_name AS "productName",

                    i.size AS "size",

                    i.flavour AS "flavour",

                    i.quantity AS "quantity",

                    i.unit_price AS "unitPrice",

                    i.line_total AS "lineTotal",

                    a.batch_number AS "batchNumber",

                    a.vehicle_batch_stock_id
                        AS "vehicleBatchStockId"

                FROM public.sales_bill_items i

                LEFT JOIN public.sales_bill_batch_allocations a
                  ON a.sale_item_id = i.id

                WHERE i.bill_id = ?

                ORDER BY i.id
                """,
                billId
            );

        result.put(
            "items",
            items
        );

        addBillPaymentSummary(
            result,
            billId
        );

        return result;
    }

    // ======================================
    // NEW: NORMALIZE HISTORY PAYMENT METHOD
    //
    // Used exclusively by Invoice History.
    // Existing payment validation unchanged.
    // ======================================

    private String normalizeHistoryPaymentMethod(
        String value
    ) {

        if (
            value == null ||
            value.isBlank()
        ) {
            return null;
        }

        String normalized =
            value.trim()
                .toUpperCase(Locale.ROOT)
                .replace('-', '_')
                .replace(' ', '_');

        if ("ALL".equals(normalized)) {
            return null;
        }

        if (
            !List.of(
                "CASH",
                "CREDIT",
                "BANK_TRANSFER",
                "CHEQUE"
            ).contains(normalized)
        ) {

            throw bad(
                "Invalid invoice history payment method"
            );
        }

        return normalized;
    }

    // ======================================
    // NEW: NORMALIZE HISTORY PAYMENT STATUS
    //
    // Database uses:
    //
    // PAID
    // PARTIAL
    // PENDING
    //
    // Accept PARTIALLY_PAID as an alias.
    // ======================================

    private String normalizeHistoryPaymentStatus(
        String value
    ) {

        if (
            value == null ||
            value.isBlank()
        ) {
            return null;
        }

        String normalized =
            value.trim()
                .toUpperCase(Locale.ROOT)
                .replace('-', '_')
                .replace(' ', '_');

        if ("ALL".equals(normalized)) {
            return null;
        }

        if (
            "PARTIALLY_PAID".equals(normalized)
        ) {
            normalized = "PARTIAL";
        }

        if (
            !List.of(
                "PAID",
                "PARTIAL",
                "PENDING"
            ).contains(normalized)
        ) {

            throw bad(
                "Invalid invoice history payment status"
            );
        }

        return normalized;
    }

    // ======================================
    // NEW: VALIDATE HISTORY SEARCH
    // ======================================

    private String normalizeHistorySearch(
        String search
    ) {

        if (
            search == null ||
            search.isBlank()
        ) {
            return null;
        }

        String normalized =
            search.trim();

        if (
            normalized.length() >
                MAX_HISTORY_SEARCH_LENGTH
        ) {

            throw bad(
                "Invoice search must not exceed " +
                MAX_HISTORY_SEARCH_LENGTH +
                " characters."
            );
        }

        return normalized;
    }

    // ======================================
    // NEW: ESCAPE SQL LIKE WILDCARDS
    //
    // User-entered %, _ and ! characters
    // are treated as literal search text.
    //
    // SQL parameter binding is still used
    // for every user-supplied value.
    // ======================================

    private String historySearchPattern(
        String search
    ) {

        return "%" +

            search
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_")

            + "%";
    }

    // ======================================
    // NEW: VALIDATE INVOICE HISTORY FILTERS
    //
    // Revalidate in the service even though
    // the controller validates requests.
    //
    // This protects other future callers
    // of getInvoiceHistory().
    // ======================================

    private void validateHistoryFilters(
        LocalDate fromDate,
        LocalDate toDate,
        Long vehicleId,
        int page,
        int size
    ) {

        LocalDate today =
            LocalDate.now(BUSINESS_ZONE);

        if (
            fromDate != null &&
            fromDate.isAfter(today)
        ) {

            throw bad(
                "Invoice history start date " +
                "cannot be in the future."
            );
        }

        if (
            toDate != null &&
            toDate.isAfter(today)
        ) {

            throw bad(
                "Invoice history end date " +
                "cannot be in the future."
            );
        }

        if (
            fromDate != null &&
            toDate != null &&
            fromDate.isAfter(toDate)
        ) {

            throw bad(
                "Start date cannot be after end date."
            );
        }

        if (
            vehicleId != null &&
            vehicleId <= 0
        ) {

            throw bad(
                "Invalid vehicle ID."
            );
        }

        if (page < 0) {

            throw bad(
                "Page number must be zero or greater."
            );
        }

        if (
            size < 1 ||
            size > MAX_HISTORY_PAGE_SIZE
        ) {

            throw bad(
                "Page size must be between 1 and " +
                MAX_HISTORY_PAGE_SIZE + "."
            );
        }
    }

    // ======================================
    // NEW: CONVERT SRI LANKA BUSINESS DATE
    // TO POSTGRESQL TIMESTAMP WITH TIME ZONE
    //
    // PostgreSQL created_at column uses
    // TIMESTAMP WITH TIME ZONE.
    //
    // OffsetDateTime is supported by the
    // PostgreSQL JDBC driver.
    // ======================================

    private OffsetDateTime historyStartOfDay(
        LocalDate date
    ) {

        return date
            .atStartOfDay(BUSINESS_ZONE)
            .toOffsetDateTime();
    }

    // ======================================
    // NEW: GET COMPLETE INVOICE HISTORY
    //
    // GET /api/sales/bills/history
    //
    // ======================================
    // SUPPORTED PAYMENT METHODS
    // ======================================
    //
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // ======================================
    // AUTHORIZATION
    // ======================================
    //
    // Retrieve invoices belonging ONLY to
    // the authenticated Sales Manager.
    //
    // The manager ID is resolved from
    // public.app_users using the JWT email.
    //
    // No frontend-provided manager ID
    // is accepted.
    //
    // ======================================
    // HISTORICAL VEHICLE ACCESS
    // ======================================
    //
    // No activeVehicle() call is required.
    //
    // Historical invoices remain visible
    // after changing or ending a vehicle
    // sales session.
    //
    // Optional vehicleId limits the results
    // but does not override invoice ownership.
    //
    // ======================================
    // PAYMENT CALCULATIONS
    // ======================================
    //
    // Confirmed cash:
    //
    // public.sales_cash_collections
    //
    // source_type = DIRECT_BILL
    // status = CONFIRMED
    //
    // Confirmed non-cash:
    //
    // public.sales_bill_payment_proofs
    //
    // method = BANK_TRANSFER or CHEQUE
    // status = CONFIRMED
    //
    // Pending proofs and approved but
    // uncleared cheques are excluded.
    //
    // Invoice payment status is calculated
    // from confirmed payment records.
    //
    // Existing stored payment_status is
    // not updated by this read operation.
    //
    // ======================================
    // DATE FILTERING
    // ======================================
    //
    // fromDate is inclusive.
    // toDate is inclusive.
    //
    // SQL upper timestamp bound is the
    // beginning of the following day.
    //
    // All dates use Asia/Colombo.
    //
    // These dates filter invoice creation,
    // not payment collection dates.
    //
    // Payment balances represent the
    // current confirmed payment position.
    //
    // ======================================
    // PAGINATION
    // ======================================
    //
    // page: zero-based
    // size: 1 to 100
    //
    // Return:
    //
    // content
    // page
    // size
    // totalElements
    // totalPages
    // first
    // last
    //
    // REPEATABLE_READ ensures the count,
    // summary and page results are obtained
    // from a consistent database snapshot.
    //
    // ======================================
    // READ-ONLY OPERATION
    // ======================================
    //
    // No invoice creation.
    // No inventory deduction.
    // No payment confirmation.
    // No existing records modified.
    // No duplicate invoice storage.
    // ======================================

    @Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
    )
    public Map<String, Object> getInvoiceHistory(
        String email,
        LocalDate fromDate,
        LocalDate toDate,
        Long vehicleId,
        String paymentMethod,
        String paymentStatus,
        String search,
        int page,
        int size
    ) {

        // ==================================
        // 1. AUTHENTICATED SALES MANAGER
        // ==================================

        long userId =
            salesUserId(email);

        // ==================================
        // 2. VALIDATE REQUEST FILTERS
        // ==================================

        validateHistoryFilters(
            fromDate,
            toDate,
            vehicleId,
            page,
            size
        );

        String normalizedMethod =
            normalizeHistoryPaymentMethod(
                paymentMethod
            );

        String normalizedStatus =
            normalizeHistoryPaymentStatus(
                paymentStatus
            );

        String normalizedSearch =
            normalizeHistorySearch(
                search
            );

        // ==================================
        // 3. BUILD PARAMETERIZED SQL
        //
        // Only fixed SQL fragments are
        // appended to the statement.
        //
        // User values are passed separately
        // through JDBC parameters.
        // ==================================

        List<Object> parameters =
            new ArrayList<>();

        StringBuilder sql =
            new StringBuilder(
                """
                WITH owned_bills AS (

                    SELECT

                        b.id,

                        b.vehicle_id,

                        v.vehicle_number,

                        b.customer_name,

                        b.customer_phone,

                        b.payment_method,

                        b.total_amount,

                        b.created_at

                    FROM public.sales_bills b

                    LEFT JOIN public.delivery_vehicles v
                      ON v.id = b.vehicle_id

                    WHERE b.sales_representative_id = ?
                """
            );

        // Mandatory ownership filter.

        parameters.add(userId);

        // ==================================
        // 4. OPTIONAL START DATE FILTER
        // ==================================

        if (fromDate != null) {

            sql.append(
                """
                  AND b.created_at >= ?
                """
            );

            parameters.add(
                historyStartOfDay(
                    fromDate
                )
            );
        }

        // ==================================
        // 5. OPTIONAL END DATE FILTER
        //
        // Exclusive next-day timestamp.
        // ==================================

        if (toDate != null) {

            sql.append(
                """
                  AND b.created_at < ?
                """
            );

            parameters.add(
                historyStartOfDay(
                    toDate.plusDays(1)
                )
            );
        }

        // ==================================
        // 6. OPTIONAL VEHICLE FILTER
        // ==================================

        if (vehicleId != null) {

            sql.append(
                """
                  AND b.vehicle_id = ?
                """
            );

            parameters.add(vehicleId);
        }

        // ==================================
        // 7. OPTIONAL PAYMENT METHOD FILTER
        // ==================================

        if (normalizedMethod != null) {

            sql.append(
                """
                  AND b.payment_method = ?
                """
            );

            parameters.add(
                normalizedMethod
            );
        }

        // ==================================
        // 8. OPTIONAL INVOICE SEARCH
        //
        // Search fields:
        //
        // Invoice number
        // Numeric invoice ID
        // Customer name
        // Customer phone
        // Vehicle number
        //
        // Case-insensitive text search.
        // ==================================

        if (normalizedSearch != null) {

            String searchPattern =
                historySearchPattern(
                    normalizedSearch
                );

            sql.append(
                """
                  AND (

                      ('INV-' || CAST(b.id AS TEXT))
                          ILIKE ? ESCAPE '!'

                      OR CAST(b.id AS TEXT)
                          ILIKE ? ESCAPE '!'

                      OR COALESCE(
                          b.customer_name,
                          ''
                      ) ILIKE ? ESCAPE '!'

                      OR COALESCE(
                          b.customer_phone,
                          ''
                      ) ILIKE ? ESCAPE '!'

                      OR COALESCE(
                          v.vehicle_number,
                          ''
                      ) ILIKE ? ESCAPE '!'

                  )
                """
            );

            parameters.add(searchPattern);
            parameters.add(searchPattern);
            parameters.add(searchPattern);
            parameters.add(searchPattern);
            parameters.add(searchPattern);
        }

        // ==================================
        // 9. CALCULATE CONFIRMED PAYMENTS
        //
        // Aggregate cash and non-cash records
        // separately before joining invoices.
        //
        // This prevents duplicate totals when
        // an invoice has multiple receipts or
        // multiple payment proof records.
        // ==================================

        sql.append(
            """
                ),

                cash_totals AS (

                    SELECT

                        c.source_id AS bill_id,

                        COALESCE(
                            SUM(c.amount),
                            0
                        ) AS confirmed_cash

                    FROM public.sales_cash_collections c

                    JOIN owned_bills b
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

                    JOIN owned_bills b
                      ON b.id = p.bill_id

                    WHERE p.status = 'CONFIRMED'

                      AND p.method IN (
                          'BANK_TRANSFER',
                          'CHEQUE'
                      )

                    GROUP BY p.bill_id

                ),

                invoice_payment_totals AS (

                    SELECT

                        b.id,

                        b.vehicle_id,

                        b.vehicle_number,

                        b.customer_name,

                        b.customer_phone,

                        b.payment_method,

                        b.total_amount,

                        b.created_at,

                        COALESCE(
                            c.confirmed_cash,
                            0
                        ) AS confirmed_cash,

                        COALESCE(
                            p.confirmed_non_cash,
                            0
                        ) AS confirmed_non_cash,

                        (

                            COALESCE(
                                c.confirmed_cash,
                                0
                            )

                            +

                            COALESCE(
                                p.confirmed_non_cash,
                                0
                            )

                        ) AS confirmed_paid

                    FROM owned_bills b

                    LEFT JOIN cash_totals c
                      ON c.bill_id = b.id

                    LEFT JOIN non_cash_totals p
                      ON p.bill_id = b.id

                ),

                calculated_invoices AS (

                    SELECT

                        i.*,

                        GREATEST(
                            i.total_amount -
                            i.confirmed_paid,
                            0
                        ) AS remaining_balance,

                        CASE

                            WHEN i.confirmed_paid
                                >= i.total_amount

                                THEN 'PAID'

                            WHEN i.confirmed_paid > 0

                                THEN 'PARTIAL'

                            ELSE 'PENDING'

                        END AS calculated_payment_status

                    FROM invoice_payment_totals i

                ),

                filtered_invoices AS (

                    SELECT *

                    FROM calculated_invoices

                    WHERE 1 = 1
            """
        );

        // ==================================
        // 10. OPTIONAL PAYMENT STATUS FILTER
        //
        // Use the calculated status based
        // on actual confirmed payments.
        //
        // Do not rely on potentially stale
        // saved payment_status values.
        // ==================================

        if (normalizedStatus != null) {

            sql.append(
                """
                  AND calculated_payment_status = ?
                """
            );

            parameters.add(
                normalizedStatus
            );
        }

        sql.append(
            """
                )
            """
        );

        String baseSql =
            sql.toString();

        // ==================================
        // 11. CALCULATE MATCHING SUMMARY
        //
        // Summary totals cover ALL matching
        // invoices, not only the current page.
        //
        // All values remain restricted to the
        // authenticated Sales Manager.
        //
        // Counts and amounts reflect the
        // selected filters.
        // ==================================

        Map<String, Object> summary =
            jdbc.queryForMap(
                baseSql +
                """
                SELECT

                    COUNT(*)
                        AS "totalInvoices",

                    COUNT(*) FILTER (
                        WHERE calculated_payment_status
                            = 'PAID'
                    ) AS "paidInvoices",

                    COUNT(*) FILTER (
                        WHERE calculated_payment_status
                            = 'PARTIAL'
                    ) AS "partialInvoices",

                    COUNT(*) FILTER (
                        WHERE calculated_payment_status
                            = 'PENDING'
                    ) AS "pendingInvoices",

                    COUNT(*) FILTER (
                        WHERE remaining_balance > 0
                    ) AS "outstandingInvoices",

                    COALESCE(
                        SUM(total_amount),
                        0
                    ) AS "totalInvoiceAmount",

                    COALESCE(
                        SUM(confirmed_cash),
                        0
                    ) AS "totalConfirmedCash",

                    COALESCE(
                        SUM(confirmed_non_cash),
                        0
                    ) AS "totalConfirmedNonCash",

                    COALESCE(
                        SUM(confirmed_paid),
                        0
                    ) AS "totalConfirmedPaid",

                    COALESCE(
                        SUM(remaining_balance),
                        0
                    ) AS "totalRemainingBalance"

                FROM filtered_invoices
                """,

                parameters.toArray()
            );

        long totalElements =
            ((Number) summary.get(
                "totalInvoices"
            )).longValue();

        // ==================================
        // 12. CALCULATE PAGINATION
        //
        // Long arithmetic prevents overflow
        // when calculating a large offset.
        // ==================================

        long offset =
            (long) page * size;

        long totalPages =
            totalElements / size;

        if (totalElements % size != 0) {

            totalPages += 1;
        }

        List<Map<String, Object>> content =
            new ArrayList<>();

        // ==================================
        // 13. RETRIEVE CURRENT PAGE
        //
        // Skip the page query when there are
        // no matching invoices or the page
        // is outside the available range.
        //
        // Do not retrieve proof file bytes.
        // Do not retrieve live product prices.
        // ==================================

        if (
            totalElements > 0 &&
            offset < totalElements
        ) {

            List<Object> pageParameters =
                new ArrayList<>(
                    parameters
                );

            pageParameters.add(size);

            pageParameters.add(offset);

            content =
                jdbc.queryForList(
                    baseSql +
                    """
                    SELECT

                        id AS "id",

                        id AS "billId",

                        ('INV-' || CAST(id AS TEXT))
                            AS "invoiceNumber",

                        customer_name
                            AS "customerName",

                        customer_name
                            AS "shopName",

                        customer_phone
                            AS "customerPhone",

                        vehicle_id
                            AS "vehicleId",

                        vehicle_number
                            AS "vehicleNumber",

                        payment_method
                            AS "paymentMethod",

                        calculated_payment_status
                            AS "paymentStatus",

                        total_amount
                            AS "totalAmount",

                        total_amount
                            AS "billTotal",

                        confirmed_cash
                            AS "confirmedCash",

                        confirmed_non_cash
                            AS "confirmedNonCash",

                        confirmed_paid
                            AS "confirmedPaid",

                        remaining_balance
                            AS "remainingBalance",

                        created_at
                            AS "createdAt"

                    FROM filtered_invoices

                    ORDER BY
                        created_at DESC,
                        id DESC

                    LIMIT ?

                    OFFSET ?
                    """,

                    pageParameters.toArray()
                );
        }

        // ==================================
        // 14. BUILD PAGINATED RESPONSE
        //
        // Compatible with the previously
        // updated SalesBillingController.
        //
        // Additional summary and pagination
        // information supports Invoice History
        // cards and table navigation.
        // ==================================

        boolean first =
            page == 0;

        boolean last =
            totalPages == 0 ||
            (long) page + 1 >= totalPages;

        Map<String, Object> result =
            new LinkedHashMap<>();

        result.put(
            "content",
            content
        );

        result.put(
            "page",
            page
        );

        result.put(
            "size",
            size
        );

        result.put(
            "totalElements",
            totalElements
        );

        result.put(
            "totalPages",
            totalPages
        );

        result.put(
            "numberOfElements",
            content.size()
        );

        result.put(
            "first",
            first
        );

        result.put(
            "last",
            last
        );

        result.put(
            "hasNext",
            !last
        );

        result.put(
            "hasPrevious",
            page > 0
        );

        result.put(
            "empty",
            content.isEmpty()
        );

        result.put(
            "summary",
            summary
        );

        result.put(
            "timeZone",
            BUSINESS_ZONE.getId()
        );

        return result;
    }

    // ======================================
    // 7. OUTSTANDING CREDIT BALANCES
    //
    // Existing response fields preserved.
    //
    // Includes outstanding CREDIT invoices
    // from previous vehicle sessions.
    //
    // Existing PARTIALLY_PAID frontend
    // response value is retained.
    // ======================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getCreditBalances(
        String email
    ) {

        long userId =
            salesUserId(email);

        return jdbc.queryForList(
            """
            SELECT
                b.id AS "billId",

                b.id AS "id",

                ('INV-' || b.id) AS "invoiceNumber",

                b.customer_name AS "customerName",

                b.customer_name AS "shopName",

                b.customer_phone AS "customerPhone",

                b.vehicle_id AS "vehicleId",

                v.vehicle_number AS "vehicleNumber",

                b.payment_method AS "paymentMethod",

                b.total_amount AS "totalAmount",

                b.total_amount AS "billTotal",

                COALESCE(c.confirmed_cash, 0)
                    AS "confirmedCash",

                COALESCE(p.confirmed_non_cash, 0)
                    AS "confirmedNonCash",

                (
                    COALESCE(c.confirmed_cash, 0) +
                    COALESCE(p.confirmed_non_cash, 0)
                ) AS "confirmedPaid",

                GREATEST(
                    b.total_amount -
                    COALESCE(c.confirmed_cash, 0) -
                    COALESCE(p.confirmed_non_cash, 0),
                    0
                ) AS "remainingBalance",

                CASE
                    WHEN
                        COALESCE(c.confirmed_cash, 0) +
                        COALESCE(p.confirmed_non_cash, 0)
                            >= b.total_amount
                        THEN 'PAID'

                    WHEN
                        COALESCE(c.confirmed_cash, 0) +
                        COALESCE(p.confirmed_non_cash, 0) > 0
                        THEN 'PARTIALLY_PAID'

                    ELSE 'PENDING'
                END AS "paymentStatus",

                b.created_at AS "createdAt"

            FROM public.sales_bills b

            JOIN public.delivery_vehicles v
              ON v.id = b.vehicle_id

            LEFT JOIN LATERAL (

                SELECT
                    COALESCE(SUM(s.amount), 0)
                        AS confirmed_cash

                FROM public.sales_cash_collections s

                WHERE s.source_type = 'DIRECT_BILL'
                  AND s.source_id = b.id
                  AND s.status = 'CONFIRMED'

            ) c ON TRUE

            LEFT JOIN LATERAL (

                SELECT
                    COALESCE(SUM(proof.amount), 0)
                        AS confirmed_non_cash

                FROM public.sales_bill_payment_proofs proof

                WHERE proof.bill_id = b.id
                  AND proof.status = 'CONFIRMED'
                  AND proof.method IN (
                      'BANK_TRANSFER',
                      'CHEQUE'
                  )

            ) p ON TRUE

            WHERE b.sales_representative_id = ?
              AND b.payment_method = 'CREDIT'
              AND b.total_amount >
                  COALESCE(c.confirmed_cash, 0) +
                  COALESCE(p.confirmed_non_cash, 0)

            ORDER BY
                b.created_at DESC,
                b.id DESC
            """,
            userId
        );
    }

    // ======================================
    // SAFE NUMERIC ID COMPARISON
    // ======================================

    private boolean matchesId(
        Object value,
        long expected
    ) {

        return value instanceof Number number
            && number.longValue() == expected;
    }

    // ======================================
    // LOAD EXISTING CASH RECEIPT
    // ======================================

    private List<Map<String, Object>> findCashReceipt(
        UUID receiptKey
    ) {

        return jdbc.queryForList(
            """
            SELECT
                source_type,
                source_id,
                vehicle_id,
                collected_by,
                amount,
                status

            FROM public.sales_cash_collections

            WHERE receipt_key = ?
            """,
            receiptKey
        );
    }

    // ======================================
    // VALIDATE CASH RECEIPT RETRY
    //
    // Existing receipt ownership and
    // duplicate prevention preserved.
    // ======================================

    private void verifyCashReceiptRetry(
        Map<String, Object> existing,
        long billId,
        long vehicleId,
        long userId,
        BigDecimal amount
    ) {

        String sourceType =
            String.valueOf(
                existing.get("source_type")
            );

        if (!"DIRECT_BILL".equals(sourceType)) {

            throw conflict(
                "Receipt key already used for " +
                "a different cash collection source"
            );
        }

        if (
            !matchesId(
                existing.get("source_id"),
                billId
            ) ||

            !matchesId(
                existing.get("vehicle_id"),
                vehicleId
            ) ||

            !matchesId(
                existing.get("collected_by"),
                userId
            )
        ) {

            throw conflict(
                "Receipt key already used for " +
                "a different cash collection"
            );
        }

        Object rawAmount =
            existing.get("amount");

        if (!(rawAmount instanceof BigDecimal)) {

            throw conflict(
                "Existing cash receipt contains " +
                "an invalid amount"
            );
        }

        BigDecimal previousAmount =
            (BigDecimal) rawAmount;

        if (
            previousAmount.compareTo(amount) != 0
        ) {

            throw conflict(
                "Receipt key already used for " +
                "a different cash collection amount"
            );
        }

        String status =
            String.valueOf(
                existing.get("status")
            );

        if (!"CONFIRMED".equals(status)) {

            throw conflict(
                "The original cash receipt is no longer " +
                "confirmed. Use a new receipt key for " +
                "a new authorized cash collection."
            );
        }
    }

    // ======================================
    // 8. CONFIRM PHYSICAL CASH RECEIVED
    //
    // Existing Admin Sales Monitoring
    // integration preserved.
    //
    // Cash is recorded in:
    //
    // public.sales_cash_collections
    //
    // source_type = DIRECT_BILL
    // status = CONFIRMED
    //
    // No duplicate invoice is created.
    // No additional stock deduction.
    // Original invoice date unchanged.
    // ======================================

    @Transactional
    public Map<String, Object> receiveCash(
        String email,
        long billId,
        CashReceiptRequest request
    ) {

        // ==================================
        // VALIDATE CASH COLLECTION REQUEST
        // ==================================

        if (
            request == null ||
            request.receiptKey() == null
        ) {

            throw bad(
                "Cash receipt key is required"
            );
        }

        BigDecimal amount =
            validMoney(
                request.amount()
            );

        long userId =
            salesUserId(email);

        // ==================================
        // LOCK ORIGINAL SALES INVOICE
        // ==================================

        List<Map<String, Object>> bills =
            jdbc.queryForList(
                """
                SELECT
                    id,
                    vehicle_id,
                    total_amount,
                    payment_method

                FROM public.sales_bills

                WHERE id = ?
                  AND sales_representative_id = ?

                FOR UPDATE
                """,
                billId,
                userId
            );

        if (bills.isEmpty()) {

            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Bill not found"
            );
        }

        Map<String, Object> bill =
            bills.get(0);

        long vehicleId =
            ((Number) bill.get(
                "vehicle_id"
            )).longValue();

        String paymentMethod =
            String.valueOf(
                bill.get("payment_method")
            );

        // ==================================
        // EXISTING ACTIVE VEHICLE RESTRICTION
        //
        // CASH invoices require the original
        // vehicle to remain selected.
        //
        // CREDIT invoices may be collected
        // during subsequent vehicle sessions.
        // ==================================

        if (
            "CASH".equals(paymentMethod) &&
            activeVehicle(userId) != vehicleId
        ) {

            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Bill does not belong to current vehicle"
            );
        }

        // ==================================
        // ONLY CASH AND CREDIT INVOICES
        // ==================================

        if (
            !List.of(
                "CASH",
                "CREDIT"
            ).contains(paymentMethod)
        ) {

            throw bad(
                "Cash confirmation is available for " +
                "Cash and Credit bills only"
            );
        }

        // ==================================
        // CHECK EXISTING CASH RECEIPT
        // ==================================

        List<Map<String, Object>> previous =
            findCashReceipt(
                request.receiptKey()
            );

        if (previous.size() > 1) {

            throw conflict(
                "Duplicate cash receipt records exist. " +
                "Contact the Administrator."
            );
        }

        if (!previous.isEmpty()) {

            verifyCashReceiptRetry(
                previous.get(0),
                billId,
                vehicleId,
                userId,
                amount
            );

            return billById(
                email,
                billId
            );
        }

        // ==================================
        // CALCULATE CONFIRMED PAYMENTS
        // ==================================

        BigDecimal cashPaid =
            confirmedCash(billId);

        BigDecimal nonCashPaid =
            confirmedNonCash(billId);

        BigDecimal paid =
            cashPaid.add(nonCashPaid);

        BigDecimal total =
            (BigDecimal) bill.get(
                "total_amount"
            );

        // ==================================
        // PREVENT OVERPAYMENT
        // ==================================

        if (
            paid.add(amount).compareTo(total) > 0
        ) {

            throw conflict(
                "Cash exceeds remaining bill balance"
            );
        }

        // ==================================
        // SAVE CONFIRMED CASH PAYMENT
        //
        // Use one database timestamp for
        // collected_at and created_at.
        //
        // Cash collection date is independent
        // of the original invoice date.
        //
        // Existing original invoice vehicle
        // attribution is preserved.
        // ==================================

        int inserted = jdbc.update(
            """
            WITH payment_time AS (

                SELECT clock_timestamp()
                    AS recorded_at

            )

            INSERT INTO public.sales_cash_collections (
                receipt_key,
                vehicle_id,
                collected_by,
                source_type,
                source_id,
                amount,
                status,
                collected_at,
                created_at
            )

            SELECT
                ?,
                ?,
                ?,
                'DIRECT_BILL',
                ?,
                ?,
                'CONFIRMED',
                payment_time.recorded_at,
                payment_time.recorded_at

            FROM payment_time

            ON CONFLICT (receipt_key)
            DO NOTHING
            """,
            request.receiptKey(),
            vehicleId,
            userId,
            billId,
            amount
        );

        // ==================================
        // CONCURRENT RECEIPT RETRY HANDLING
        // ==================================

        if (inserted == 0) {

            List<Map<String, Object>> concurrentReceipt =
                findCashReceipt(
                    request.receiptKey()
                );

            if (concurrentReceipt.size() != 1) {

                throw conflict(
                    "Unable to verify existing cash receipt"
                );
            }

            verifyCashReceiptRetry(
                concurrentReceipt.get(0),
                billId,
                vehicleId,
                userId,
                amount
            );

            return billById(
                email,
                billId
            );
        }

        if (inserted != 1) {

            throw conflict(
                "Unable to record cash collection"
            );
        }

        // ==================================
        // UPDATE ORIGINAL INVOICE STATUS
        //
        // Existing statuses:
        //
        // PENDING
        // PARTIAL
        // PAID
        // ==================================

        refreshPaymentStatus(billId);

        // ==================================
        // RETURN UPDATED SAVED BILL
        //
        // Existing response fields preserved.
        //
        // Admin monitoring retrieves the
        // confirmed payment after commit.
        // ==================================

        return billById(
            email,
            billId
        );
    }
}