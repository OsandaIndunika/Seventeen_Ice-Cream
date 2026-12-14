package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
@PreAuthorize("hasRole('ADMIN')")
public class RawMaterialPurchaseService {

    private final JdbcTemplate jdbc;

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final long MAX_BILL_SIZE =
            10L * 1024 * 1024;

    private static final int MAX_ITEMS = 100;

    private static final BigDecimal MAX_PRICE =
            new BigDecimal("9999999999.99");

    private static final BigDecimal MAX_QUANTITY =
            new BigDecimal("999999999.999");

    public RawMaterialPurchaseService(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // REQUEST DTOs
    // =====================================================

    public record PurchaseItemRequest(
            String rawMaterialName,
            BigDecimal quantity,
            String measurementUnit,
            BigDecimal totalPrice
    ) {}

    public record PurchaseRequest(
            UUID requestKey,
            LocalDate purchaseDate,
            String supplierName,
            List<PurchaseItemRequest> items,
            String notes
    ) {}

    // =====================================================
    // INTERNAL RECORDS
    // =====================================================

    private record ValidatedItem(
            String rawMaterialName,
            BigDecimal quantity,
            String measurementUnit,
            BigDecimal totalPrice
    ) {}

    public record BillFile(
            String fileName,
            String contentType,
            byte[] data
    ) {}

    // =====================================================
    // ERROR HELPERS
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
    // AUTHENTICATED ADMINISTRATOR
    // =====================================================

    private long adminId(String email) {

        if (email == null || email.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Administrator login required"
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
    // TEXT VALIDATION
    // =====================================================

    private String requiredText(
            String value,
            String field,
            int maxLength
    ) {

        if (value == null || value.isBlank()) {
            throw bad(field + " is required");
        }

        String result = value.trim();

        if (result.length() > maxLength) {

            throw bad(
                    field + " must not exceed " +
                    maxLength + " characters"
            );
        }

        return result;
    }

    private String optionalText(
            String value,
            int maxLength
    ) {

        if (value == null || value.isBlank()) {
            return null;
        }

        String result = value.trim();

        if (result.length() > maxLength) {
            throw bad(
                    "Additional notes must not exceed " +
                    maxLength + " characters"
            );
        }

        return result;
    }

    // =====================================================
    // NUMERIC VALIDATION
    // =====================================================

    private BigDecimal validateNumber(
            BigDecimal value,
            String field,
            BigDecimal maximum,
            int scale
    ) {

        if (
                value == null ||
                value.compareTo(BigDecimal.ZERO) <= 0
        ) {

            throw bad(
                    field + " must be greater than zero"
            );
        }

        if (value.compareTo(maximum) > 0) {

            throw bad(
                    field + " exceeds the supported maximum"
            );
        }

        try {

            return value.setScale(
                    scale,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw bad(
                    field + " must contain no more than " +
                    scale + " decimal places"
            );
        }
    }

    // =====================================================
    // PURCHASE DATE VALIDATION
    // =====================================================

    private LocalDate validatePurchaseDate(
            LocalDate date
    ) {

        if (date == null) {
            throw bad("Purchase date is required");
        }

        if (
                date.isAfter(
                        LocalDate.now(FACTORY_ZONE)
                )
        ) {

            throw bad(
                    "Purchase date cannot be in the future"
            );
        }

        return date;
    }

    // =====================================================
    // VALIDATE RAW MATERIAL ITEMS
    // =====================================================

    private List<ValidatedItem> validateItems(
            List<PurchaseItemRequest> items
    ) {

        if (items == null || items.isEmpty()) {

            throw bad(
                    "Add at least one raw material"
            );
        }

        if (items.size() > MAX_ITEMS) {

            throw bad(
                    "A purchase cannot contain more than " +
                    MAX_ITEMS + " raw material items"
            );
        }

        List<ValidatedItem> result =
                new ArrayList<>();

        for (PurchaseItemRequest item : items) {

            if (item == null) {
                throw bad("Invalid raw material item");
            }

            String name = requiredText(
                    item.rawMaterialName(),
                    "Raw material name",
                    200
            );

            BigDecimal quantity = validateNumber(
                    item.quantity(),
                    "Quantity",
                    MAX_QUANTITY,
                    3
            );

            String unit = requiredText(
                    item.measurementUnit(),
                    "Measurement unit",
                    50
            );

            BigDecimal price = validateNumber(
                    item.totalPrice(),
                    "Total price spent",
                    MAX_PRICE,
                    2
            );

            result.add(
                    new ValidatedItem(
                            name,
                            quantity,
                            unit,
                            price
                    )
            );
        }

        return result;
    }

    // =====================================================
    // FILE SIGNATURE VALIDATION
    //
    // Do not trust the browser's content type alone.
    // =====================================================

    private boolean startsWith(
            byte[] data,
            int... signature
    ) {

        if (data.length < signature.length) {
            return false;
        }

        for (int i = 0; i < signature.length; i++) {

            if (
                    (data[i] & 0xFF) != signature[i]
            ) {
                return false;
            }
        }

        return true;
    }

    private String detectContentType(byte[] data) {

        // PDF signature: %PDF-

        if (
                startsWith(
                        data,
                        0x25,
                        0x50,
                        0x44,
                        0x46,
                        0x2D
                )
        ) {
            return "application/pdf";
        }

        // JPEG signature

        if (
                startsWith(
                        data,
                        0xFF,
                        0xD8,
                        0xFF
                )
        ) {
            return "image/jpeg";
        }

        // PNG signature

        if (
                startsWith(
                        data,
                        0x89,
                        0x50,
                        0x4E,
                        0x47,
                        0x0D,
                        0x0A,
                        0x1A,
                        0x0A
                )
        ) {
            return "image/png";
        }

        throw bad(
                "Supplier bill must be a PDF, JPG or PNG file"
        );
    }

    // =====================================================
    // VALIDATE OPTIONAL SUPPLIER BILL
    // =====================================================

    private BillFile validateBill(
            MultipartFile file
    ) {

        if (file == null || file.isEmpty()) {
            return null;
        }

        if (file.getSize() > MAX_BILL_SIZE) {

            throw bad(
                    "Supplier bill must not exceed 10 MB"
            );
        }

        byte[] data;

        try {

            data = file.getBytes();

        } catch (Exception ex) {

            throw bad(
                    "Unable to read the supplier bill"
            );
        }

        if (
                data.length == 0 ||
                data.length > MAX_BILL_SIZE
        ) {

            throw bad("Invalid supplier bill size");
        }

        String contentType =
                detectContentType(data);

        String extension = switch (contentType) {

            case "application/pdf" -> ".pdf";

            case "image/jpeg" -> ".jpg";

            case "image/png" -> ".png";

            default -> throw bad(
                    "Unsupported supplier bill format"
            );
        };

        String originalName =
                file.getOriginalFilename();

        if (originalName == null) {
            originalName = "supplier-bill";
        }

        originalName = originalName
                .replace('\\', '/');

        originalName = originalName.substring(
                originalName.lastIndexOf('/') + 1
        );

        originalName = originalName.replaceAll(
                "[\\p{Cntrl}]",
                ""
        );

        int dot = originalName.lastIndexOf('.');

        if (dot > 0) {

            originalName =
                    originalName.substring(0, dot);
        }

        originalName = originalName.trim();

        if (originalName.isBlank()) {
            originalName = "supplier-bill";
        }

        if (originalName.length() > 230) {

            originalName =
                    originalName.substring(0, 230);
        }

        return new BillFile(
                originalName + extension,
                contentType,
                data
        );
    }

    // =====================================================
    // COMMON PURCHASE QUERY
    //
    // Does not load bill binary data into purchase lists.
    // =====================================================

    private static final String PURCHASE_SELECT =
            """
            SELECT
                p.id AS "id",

                p.purchase_date AS "purchaseDate",

                p.supplier_name AS "supplierName",

                p.notes AS "notes",

                p.recorded_at AS "recordedAt",

                p.bill_file_name AS "billFileName",

                p.bill_content_type AS "billContentType",

                (p.bill_data IS NOT NULL)
                    AS "hasBill",

                COALESCE(t.total_items, 0)
                    AS "totalItems",

                COALESCE(t.total_spent, 0)
                    AS "totalSpent"

            FROM public.raw_material_purchases p

            LEFT JOIN LATERAL (

                SELECT
                    COUNT(*) AS total_items,

                    COALESCE(
                        SUM(i.total_price),
                        0
                    ) AS total_spent

                FROM public.raw_material_purchase_items i

                WHERE i.purchase_id = p.id

            ) t ON TRUE
            """;

    // =====================================================
    // GET INDIVIDUAL PURCHASE
    // =====================================================

    private Map<String, Object> purchaseById(
            long purchaseId
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        PURCHASE_SELECT +
                        """
                        WHERE p.id = ?
                        """,
                        purchaseId
                );

        if (rows.isEmpty()) {

            throw notFound(
                    "Raw material purchase not found"
            );
        }

        Map<String, Object> result =
                new LinkedHashMap<>(rows.get(0));

        List<Map<String, Object>> items =
                jdbc.queryForList(
                        """
                        SELECT
                            id AS "id",

                            raw_material_name
                                AS "rawMaterialName",

                            quantity AS "quantity",

                            measurement_unit
                                AS "measurementUnit",

                            total_price AS "totalPrice"

                        FROM public.raw_material_purchase_items

                        WHERE purchase_id = ?

                        ORDER BY id
                        """,
                        purchaseId
                );

        result.put("items", items);

        return result;
    }

    // =====================================================
    // VERIFY IDEMPOTENT RETRY
    //
    // A repeated request must contain the same details.
    // =====================================================

    private Map<String, Object> existingPurchase(
            long purchaseId,
            long administratorId,
            LocalDate date,
            String supplier,
            String notes,
            List<ValidatedItem> items,
            BillFile bill
    ) {

        Map<String, Object> header =
                jdbc.queryForMap(
                        """
                        SELECT
                            recorded_by,
                            purchase_date,
                            supplier_name,
                            notes,
                            bill_file_name,
                            bill_content_type,
                            bill_data

                        FROM public.raw_material_purchases

                        WHERE id = ?
                        """,
                        purchaseId
                );

        if (
                ((Number) header.get("recorded_by"))
                        .longValue() != administratorId
                ||
                !date.toString().equals(
                        String.valueOf(
                                header.get("purchase_date")
                        )
                )
                ||
                !Objects.equals(
                        supplier,
                        header.get("supplier_name")
                )
                ||
                !Objects.equals(
                        notes,
                        header.get("notes")
                )
        ) {

            throw conflict(
                    "Purchase request key has already been used"
            );
        }

        byte[] previousBill =
                (byte[]) header.get("bill_data");

        byte[] currentBill =
                bill == null
                        ? null
                        : bill.data();

        if (
                !java.util.Arrays.equals(
                        previousBill,
                        currentBill
                )
                ||
                !Objects.equals(
                        header.get("bill_file_name"),
                        bill == null
                                ? null
                                : bill.fileName()
                )
                ||
                !Objects.equals(
                        header.get("bill_content_type"),
                        bill == null
                                ? null
                                : bill.contentType()
                )
        ) {

            throw conflict(
                    "Purchase request key has already been used " +
                    "with a different supplier bill"
            );
        }

        Map<String, Object> result =
                purchaseById(purchaseId);

        List<Map<String, Object>> savedItems =
                jdbc.queryForList(
                        """
                        SELECT
                            raw_material_name,
                            quantity,
                            measurement_unit,
                            total_price

                        FROM public.raw_material_purchase_items

                        WHERE purchase_id = ?

                        ORDER BY id
                        """,
                        purchaseId
                );

        if (savedItems.size() != items.size()) {

            throw conflict(
                    "Purchase request key has already been used"
            );
        }

        for (int i = 0; i < items.size(); i++) {

            ValidatedItem item = items.get(i);

            Map<String, Object> saved =
                    savedItems.get(i);

            if (
                    !item.rawMaterialName().equals(
                            saved.get("raw_material_name")
                    )
                    ||
                    !item.measurementUnit().equals(
                            saved.get("measurement_unit")
                    )
                    ||
                    item.quantity().compareTo(
                            (BigDecimal) saved.get("quantity")
                    ) != 0
                    ||
                    item.totalPrice().compareTo(
                            (BigDecimal) saved.get("total_price")
                    ) != 0
            ) {

                throw conflict(
                        "Purchase request key has already been used " +
                        "with different raw material items"
                );
            }
        }

        result.put("success", true);

        result.put("alreadyRecorded", true);

        result.put(
                "message",
                "Purchase has already been recorded"
        );

        return result;
    }

    // =====================================================
    // RECORD RAW MATERIAL PURCHASE
    //
    // Header, supplier bill and all items are saved
    // inside the same transaction.
    // =====================================================

    @Transactional
    public Map<String, Object> createPurchase(
            String email,
            PurchaseRequest request,
            MultipartFile supplierBill
    ) {

        long administratorId =
                adminId(email);

        if (
                request == null ||
                request.requestKey() == null
        ) {

            throw bad(
                    "Purchase request key is required"
            );
        }

        LocalDate date = validatePurchaseDate(
                request.purchaseDate()
        );

        String supplier = requiredText(
                request.supplierName(),
                "Supplier name",
                200
        );

        String notes = optionalText(
                request.notes(),
                2000
        );

        List<ValidatedItem> items =
                validateItems(request.items());

        BillFile bill =
                validateBill(supplierBill);

        // Prevent duplicate submission.

        List<Long> inserted = jdbc.queryForList(
                """
                INSERT INTO public.raw_material_purchases
                (
                    request_key,
                    purchase_date,
                    supplier_name,
                    notes,
                    recorded_by,
                    bill_file_name,
                    bill_content_type,
                    bill_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT (request_key)
                    DO NOTHING

                RETURNING id
                """,
                Long.class,

                request.requestKey(),

                date,

                supplier,

                notes,

                administratorId,

                bill == null
                        ? null
                        : bill.fileName(),

                bill == null
                        ? null
                        : bill.contentType(),

                bill == null
                        ? null
                        : bill.data()
        );

        if (inserted.isEmpty()) {

            Long existingId = jdbc.queryForObject(
                    """
                    SELECT id

                    FROM public.raw_material_purchases

                    WHERE request_key = ?
                    """,
                    Long.class,
                    request.requestKey()
            );

            if (existingId == null) {

                throw conflict(
                        "Unable to verify the previous purchase"
                );
            }

            return existingPurchase(
                    existingId,
                    administratorId,
                    date,
                    supplier,
                    notes,
                    items,
                    bill
            );
        }

        long purchaseId =
                inserted.get(0);

        for (ValidatedItem item : items) {

            jdbc.update(
                    """
                    INSERT INTO
                        public.raw_material_purchase_items
                    (
                        purchase_id,
                        raw_material_name,
                        quantity,
                        measurement_unit,
                        total_price
                    )

                    VALUES (?, ?, ?, ?, ?)
                    """,

                    purchaseId,

                    item.rawMaterialName(),

                    item.quantity(),

                    item.measurementUnit(),

                    item.totalPrice()
            );
        }

        Map<String, Object> result =
                purchaseById(purchaseId);

        result.put("success", true);

        result.put("alreadyRecorded", false);

        result.put(
                "message",
                "Raw material purchase recorded successfully"
        );

        return result;
    }

    // =====================================================
    // PURCHASE HISTORY
    //
    // Optional purchase date range and supplier/material
    // search.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPurchases(
            String email,
            LocalDate from,
            LocalDate to,
            String search
    ) {

        adminId(email);

        if (
                from != null &&
                to != null &&
                from.isAfter(to)
        ) {

            throw bad(
                    "From date cannot be after To date"
            );
        }

        StringBuilder sql =
                new StringBuilder(PURCHASE_SELECT);

        sql.append(" WHERE 1 = 1 ");

        List<Object> parameters =
                new ArrayList<>();

        if (from != null) {

            sql.append(
                    " AND p.purchase_date >= ? "
            );

            parameters.add(from);
        }

        if (to != null) {

            sql.append(
                    " AND p.purchase_date <= ? "
            );

            parameters.add(to);
        }

        if (search != null && !search.isBlank()) {

            String value = requiredText(
                    search,
                    "Search",
                    200
            );

            sql.append(
                    """
                    AND (
                        STRPOS(
                            LOWER(p.supplier_name),
                            LOWER(?)
                        ) > 0

                        OR EXISTS (
                            SELECT 1

                            FROM
                                public.raw_material_purchase_items i

                            WHERE i.purchase_id = p.id

                            AND STRPOS(
                                LOWER(i.raw_material_name),
                                LOWER(?)
                            ) > 0
                        )
                    )
                    """
            );

            parameters.add(value);
            parameters.add(value);
        }

        sql.append(
                """
                ORDER BY
                    p.purchase_date DESC,
                    p.recorded_at DESC,
                    p.id DESC
                """
        );

        return jdbc.queryForList(
                sql.toString(),
                parameters.toArray()
        );
    }

    // =====================================================
    // GET PURCHASE DETAILS
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getPurchase(
            String email,
            long purchaseId
    ) {

        adminId(email);

        return purchaseById(purchaseId);
    }

    // =====================================================
    // GET SAVED SUPPLIER BILL
    // =====================================================

    @Transactional(readOnly = true)
    public BillFile getBill(
            String email,
            long purchaseId
    ) {

        adminId(email);

        List<BillFile> files = jdbc.query(
                """
                SELECT
                    bill_file_name,
                    bill_content_type,
                    bill_data

                FROM public.raw_material_purchases

                WHERE id = ?
                  AND bill_data IS NOT NULL
                """,

                (rs, rowNum) -> new BillFile(

                        rs.getString("bill_file_name"),

                        rs.getString("bill_content_type"),

                        rs.getBytes("bill_data")
                ),

                purchaseId
        );

        if (files.isEmpty()) {

            throw notFound(
                    "No supplier bill was uploaded for this purchase"
            );
        }

        return files.get(0);
    }

    // =====================================================
    // DAILY EXPENDITURE REPORT
    //
    // Reports are based on purchase_date,
    // not recorded_at.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getDailyReport(
            String email,
            LocalDate date
    ) {

        adminId(email);

        LocalDate selectedDate =
                date == null
                        ? LocalDate.now(FACTORY_ZONE)
                        : date;

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            purchase_date AS "purchaseDate",

                            total_purchases AS "totalPurchases",

                            total_material_items AS "totalItems",

                            total_spent AS "totalSpent"

                        FROM public.raw_material_daily_expenses

                        WHERE purchase_date = ?
                        """,
                        selectedDate
                );

        Map<String, Object> result =
                new LinkedHashMap<>();

        if (rows.isEmpty()) {

            result.put(
                    "purchaseDate",
                    selectedDate.toString()
            );

            result.put("totalPurchases", 0);

            result.put("totalItems", 0);

            result.put(
                    "totalSpent",
                    BigDecimal.ZERO.setScale(2)
            );

        } else {

            result.putAll(rows.get(0));
        }

        return result;
    }

    // =====================================================
    // MONTHLY EXPENDITURE REPORT
    //
    // Includes the daily expenditure breakdown.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getMonthlyReport(
            String email,
            YearMonth month
    ) {

        adminId(email);

        YearMonth selectedMonth =
                month == null
                        ? YearMonth.now(FACTORY_ZONE)
                        : month;

        LocalDate startDate =
                selectedMonth.atDay(1);

        LocalDate nextMonth =
                selectedMonth.plusMonths(1).atDay(1);

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            total_purchases AS "totalPurchases",

                            total_material_items AS "totalItems",

                            total_spent AS "totalSpent"

                        FROM public.raw_material_monthly_expenses

                        WHERE purchase_month = ?
                        """,
                        startDate
                );

        Map<String, Object> result =
                new LinkedHashMap<>();

        result.put(
                "month",
                selectedMonth.toString()
        );

        if (rows.isEmpty()) {

            result.put("totalPurchases", 0);

            result.put("totalItems", 0);

            result.put(
                    "totalSpent",
                    BigDecimal.ZERO.setScale(2)
            );

        } else {

            result.putAll(rows.get(0));
        }

        List<Map<String, Object>> dailyExpenses =
                jdbc.queryForList(
                        """
                        SELECT
                            purchase_date AS "purchaseDate",

                            total_purchases AS "totalPurchases",

                            total_material_items AS "totalItems",

                            total_spent AS "totalSpent"

                        FROM public.raw_material_daily_expenses

                        WHERE purchase_date >= ?

                          AND purchase_date < ?

                        ORDER BY purchase_date
                        """,

                        startDate,

                        nextMonth
                );

        result.put(
                "dailyExpenses",
                dailyExpenses
        );

        return result;
    }
}