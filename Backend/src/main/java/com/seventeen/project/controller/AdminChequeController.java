package com.seventeen.project.controller;

import com.seventeen.project.service.WholesalePaymentService;

import org.springframework.core.io.FileSystemResource;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.jdbc.core.JdbcTemplate;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/admin/payment-proofs")
@PreAuthorize("hasRole('ADMIN')")
public class AdminChequeController {

    // =================================================
    // EXISTING WHOLESALE PAYMENT SERVICE
    // =================================================

    private final WholesalePaymentService service;

    // =================================================
    // EXISTING DATABASE ACCESS
    //
    // Direct sales cheque information is retrieved
    // from the existing database tables.
    //
    // No new payment records are created.
    // =================================================

    private final JdbcTemplate jdbc;

    // =================================================
    // FACTORY TIMEZONE
    // =================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    // =================================================
    // PAYMENT SOURCES
    //
    // Receipt IDs may overlap between the two
    // existing payment systems.
    // =================================================

    private static final String WHOLESALE_SOURCE =
            "WHOLESALE";

    private static final String DIRECT_SALES_SOURCE =
            "DIRECT_SALES";

    // =================================================
    // ACTIVE CHEQUE PAYMENT STATUSES
    //
    // Existing supported statuses preserved.
    //
    // PENDING_REVIEW also supported.
    // =================================================

    private static final Set<String> ACTIVE_STATUSES =
            Set.of(
                    "PENDING",
                    "SUBMITTED",
                    "PENDING_REVIEW",
                    "PENDING_APPROVAL",
                    "AWAITING_APPROVAL",
                    "AWAITING_ADMIN_APPROVAL",
                    "PENDING_VERIFICATION",
                    "AWAITING_VERIFICATION",
                    "APPROVED",
                    "PENDING_CLEARANCE",
                    "AWAITING_CLEARANCE",
                    "APPROVED_AWAITING_CLEARANCE",
                    "PENDING_BANK_CLEARANCE",
                    "AWAITING_BANK_CLEARANCE",
                    "PROCESSING"
            );

    // =================================================
    // SUCCESSFULLY CONFIRMED PAYMENT STATUSES
    //
    // These are checked separately from rejected,
    // cancelled and returned cheque payments.
    // =================================================

    private static final Set<String> CONFIRMED_STATUSES =
            Set.of(
                    "CONFIRMED",
                    "CLEARED",
                    "PAYMENT_CONFIRMED",
                    "PAID",
                    "FULLY_PAID",
                    "SETTLED"
            );

    // =================================================
    // EXISTING RESOLVED CHEQUE PAYMENT STATUSES
    // =================================================

    private static final Set<String> RESOLVED_STATUSES =
            Set.of(
                    "CLEARED",
                    "CONFIRMED",
                    "PAYMENT_CONFIRMED",
                    "PAID",
                    "FULLY_PAID",
                    "SETTLED",
                    "REJECTED",
                    "CANCELLED",
                    "CANCELED",
                    "BOUNCED",
                    "CHEQUE_BOUNCED",
                    "RETURNED"
            );

    // =================================================
    // EXISTING SUPPORTED REMINDER FILTERS
    // =================================================

    private static final Set<String> REMINDER_FILTERS =
            Set.of(
                    "ALL",
                    "DUE_TODAY",
                    "OVERDUE",
                    "UPCOMING",
                    "UNKNOWN"
            );

    // =================================================
    // EXISTING CONSTRUCTOR
    // =================================================

    public AdminChequeController(
            WholesalePaymentService service,
            JdbcTemplate jdbc
    ) {

        this.service = service;

        this.jdbc = jdbc;
    }

    // =================================================
    // VERIFY ADMIN AUTHENTICATION
    //
    // The class-level @PreAuthorize annotation
    // enforces the ADMIN role.
    // =================================================

    private static void requireAuthentication(
            Authentication auth
    ) {

        if (
                auth == null ||
                !auth.isAuthenticated() ||
                auth.getName() == null ||
                auth.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,

                    "Administrator authentication is required."
            );
        }
    }

    // =================================================
    // EXISTING GET WHOLESALE PENDING CHEQUE PAYMENTS
    //
    // Endpoint preserved:
    //
    // GET /api/admin/payment-proofs/pending-cheques
    // =================================================

    @GetMapping("/pending-cheques")
    public List<Map<String, Object>> pending(
            Authentication auth
    ) {

        return service.pendingCheques(
                auth.getName()
        );
    }

    // =================================================
    // OPTIONAL DISPLAY TEXT
    //
    // Missing or blank values remain null.
    // =================================================

    private static String optionalText(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        String text =
                String.valueOf(value).trim();

        return text.isBlank()

                ? null

                : text;
    }

    // =================================================
    // EXISTING NORMALIZE PAYMENT STATUS
    //
    // Does not modify the saved payment status.
    // =================================================

    private static String normalizeStatus(
            String value
    ) {

        if (value == null) {

            return "";
        }

        return value
                .trim()
                .toUpperCase(Locale.ROOT)
                .replaceAll("[\\s\\-]+", "_");
    }

    // =================================================
    // EXISTING DETERMINE RESOLVED CHEQUE STATUS
    // =================================================

    private static boolean isResolvedCheque(
            String paymentStatus
    ) {

        return RESOLVED_STATUSES.contains(
                normalizeStatus(paymentStatus)
        );
    }

    // =================================================
    // EXISTING DETERMINE ACTIVE CHEQUE STATUS
    // =================================================

    private static boolean isActiveCheque(
            String paymentStatus
    ) {

        return ACTIVE_STATUSES.contains(
                normalizeStatus(paymentStatus)
        );
    }

    // =================================================
    // NEW: DETERMINE CONFIRMED CHEQUE STATUS
    // =================================================

    private static boolean isConfirmedCheque(
            String paymentStatus
    ) {

        return CONFIRMED_STATUSES.contains(
                normalizeStatus(paymentStatus)
        );
    }

    // =================================================
    // NEW: READ ACTUAL SAVED CHEQUE DATE
    //
    // Missing or invalid dates remain unknown.
    //
    // Never use a submission date as a cheque date.
    // =================================================

    private static LocalDate readChequeDate(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        if (value instanceof LocalDate date) {

            return date;
        }

        if (value instanceof java.sql.Date date) {

            return date.toLocalDate();
        }

        String text =
                optionalText(value);

        if (text == null) {

            return null;
        }

        try {

            return LocalDate.parse(text);

        } catch (DateTimeParseException ex) {

            return null;
        }
    }

    // =================================================
    // NEW: READ PAYMENT CONFIRMATION DATE
    //
    // Offset-aware timestamps are converted to
    // Asia/Colombo before comparing calendar dates.
    //
    // Timestamp values without a timezone are
    // interpreted as existing factory-local times.
    //
    // Invalid timestamps remain unknown.
    // =================================================

    private static LocalDate readConfirmationDate(
            Object value
    ) {

        if (value == null) {

            return null;
        }

        if (value instanceof LocalDate date) {

            return date;
        }

        if (value instanceof java.sql.Date date) {

            return date.toLocalDate();
        }

        if (value instanceof Instant instant) {

            return instant
                    .atZone(FACTORY_ZONE)
                    .toLocalDate();
        }

        if (value instanceof OffsetDateTime timestamp) {

            return timestamp
                    .atZoneSameInstant(FACTORY_ZONE)
                    .toLocalDate();
        }

        if (value instanceof LocalDateTime timestamp) {

            return timestamp.toLocalDate();
        }

        if (value instanceof java.util.Date date) {

            return date.toInstant()
                    .atZone(FACTORY_ZONE)
                    .toLocalDate();
        }

        String text =
                optionalText(value);

        if (text == null) {

            return null;
        }

        // Support PostgreSQL date-time strings
        // with a space between date and time.

        String normalized =
                text.replace(' ', 'T');

        try {

            return OffsetDateTime.parse(normalized)
                    .atZoneSameInstant(FACTORY_ZONE)
                    .toLocalDate();

        } catch (DateTimeParseException ignored) {

            // Try another supported representation.
        }

        try {

            return LocalDateTime.parse(normalized)
                    .toLocalDate();

        } catch (DateTimeParseException ignored) {

            // Try a calendar-date representation.
        }

        try {

            return LocalDate.parse(normalized);

        } catch (DateTimeParseException ignored) {

            return null;
        }
    }

    // =================================================
    // NEW: DETECT EARLY CHEQUE CONFIRMATION
    //
    // Example from the existing screenshots:
    //
    // Invoice: INV-6
    // Cheque date: 20/01/2027
    // Confirmed date: 18/11/2026
    // Payment status: CONFIRMED
    //
    // Such records require administrator review.
    //
    // IMPORTANT:
    //
    // Do not automatically reverse the existing
    // confirmed payment.
    //
    // Do not update the invoice balance.
    // =================================================

    private static boolean requiresConfirmationReview(
            LocalDate chequeDate,
            LocalDate confirmationDate,
            String paymentStatus,
            LocalDate today
    ) {

        if (
                chequeDate == null ||
                !isConfirmedCheque(paymentStatus)
        ) {

            return false;
        }

        // The payment was confirmed before the
        // recorded cheque date.

        if (
                confirmationDate != null &&

                confirmationDate.isBefore(
                        chequeDate
                )
        ) {

            return true;
        }

        // The cheque is already confirmed but
        // its recorded date is still in the future.

        return chequeDate.isAfter(today);
    }

    // =================================================
    // UPDATED RESOLVE CHEQUE REMINDER STATUS
    //
    // DUE_TODAY:
    // Unresolved cheque dated today.
    //
    // OVERDUE:
    // Unresolved cheque date has passed.
    //
    // UPCOMING:
    // Unresolved cheque date is in the future.
    //
    // RESOLVED:
    // Payment workflow has been closed.
    //
    // UNKNOWN:
    // Missing date, unsupported payment status,
    // or inconsistent confirmation date.
    //
    // Confirmation review is checked before the
    // resolved payment-state check.
    // =================================================

    private static String resolveReminderStatus(
            LocalDate chequeDate,
            LocalDate confirmationDate,
            String paymentStatus,
            LocalDate today
    ) {

        if (
                requiresConfirmationReview(
                        chequeDate,
                        confirmationDate,
                        paymentStatus,
                        today
                )
        ) {

            return "UNKNOWN";
        }

        if (isResolvedCheque(paymentStatus)) {

            return "RESOLVED";
        }

        if (
                chequeDate == null ||
                !isActiveCheque(paymentStatus)
        ) {

            return "UNKNOWN";
        }

        if (chequeDate.isBefore(today)) {

            return "OVERDUE";
        }

        if (chequeDate.isEqual(today)) {

            return "DUE_TODAY";
        }

        return "UPCOMING";
    }

    // =================================================
    // EXISTING CALCULATE OVERDUE DAYS
    // =================================================

    private static long calculateOverdueDays(
            LocalDate chequeDate,
            LocalDate today,
            String reminderStatus
    ) {

        if (
                chequeDate == null ||
                !"OVERDUE".equals(reminderStatus)
        ) {

            return 0L;
        }

        return Math.max(
                0L,

                ChronoUnit.DAYS.between(
                        chequeDate,
                        today
                )
        );
    }

    // =================================================
    // EXISTING CALCULATE DAYS UNTIL CHEQUE DATE
    // =================================================

    private static Long calculateDaysUntilDue(
            LocalDate chequeDate,
            LocalDate today
    ) {

        if (chequeDate == null) {

            return null;
        }

        return ChronoUnit.DAYS.between(
                today,
                chequeDate
        );
    }

    // =================================================
    // EXISTING REMINDER STATUS DISPLAY LABEL
    // =================================================

    private static String getReminderLabel(
            String reminderStatus
    ) {

        return switch (reminderStatus) {

            case "DUE_TODAY" ->
                    "Due Today";

            case "OVERDUE" ->
                    "Overdue";

            case "UPCOMING" ->
                    "Upcoming";

            case "RESOLVED" ->
                    "Resolved";

            default ->
                    "Requires Review";
        };
    }

    // =================================================
    // UPDATED REMINDER MESSAGE
    //
    // An inconsistent confirmed payment receives
    // a review warning, not another payment demand.
    // =================================================

    private static String getReminderMessage(
            String reminderStatus,
            boolean confirmationReview
    ) {

        if (confirmationReview) {

            return "This cheque is already marked as confirmed, "
                    + "but its recorded cheque date is in the future "
                    + "or is later than the payment confirmation date. "
                    + "Please verify the existing payment record. "
                    + "The confirmed payment has not been reversed.";
        }

        return switch (reminderStatus) {

            case "DUE_TODAY" ->
                    "This cheque is dated today. "
                    + "Review its approval status and "
                    + "check the bank clearance requirements.";

            case "OVERDUE" ->
                    "The cheque date has passed and "
                    + "the cheque remains unresolved. "
                    + "Please review the payment status.";

            case "UPCOMING" ->
                    "This cheque is scheduled for "
                    + "a future date.";

            case "RESOLVED" ->
                    "This cheque has been resolved "
                    + "through the existing payment process.";

            default ->
                    "The cheque date or payment status "
                    + "requires administrator review.";
        };
    }

    // =================================================
    // EXISTING SORT REMINDER PRIORITY
    // =================================================

    private static int getReminderPriority(
            String reminderStatus
    ) {

        return switch (reminderStatus) {

            case "OVERDUE" -> 0;

            case "DUE_TODAY" -> 1;

            case "UPCOMING" -> 2;

            case "UNKNOWN" -> 3;

            default -> 4;
        };
    }

    // =================================================
    // EXISTING NORMALIZE REMINDER FILTER
    // =================================================

    private static String normalizeReminderFilter(
            String status
    ) {

        String normalized =
                normalizeStatus(status);

        if (normalized.isBlank()) {

            normalized = "ALL";
        }

        if (!REMINDER_FILTERS.contains(normalized)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Invalid cheque reminder status filter."
            );
        }

        return normalized;
    }

    // =================================================
    // EXISTING SAFE AMOUNT ACCUMULATION
    // =================================================

    private static BigDecimal addAmount(
            BigDecimal total,
            BigDecimal amount
    ) {

        if (
                total == null ||
                amount == null ||
                amount.signum() <= 0
        ) {

            return null;
        }

        return total.add(amount);
    }

    // =================================================
    // NEW: READ PAYMENT AMOUNT
    //
    // Supports existing JdbcTemplate BigDecimal
    // values and compatible numeric values.
    //
    // Invalid monetary values remain unavailable.
    // =================================================

    private static BigDecimal readAmount(
            Object value
    ) {

        if (value instanceof BigDecimal amount) {

            return amount;
        }

        if (value == null) {

            return null;
        }

        try {

            return new BigDecimal(
                    value.toString().trim()
            );

        } catch (NumberFormatException ex) {

            return null;
        }
    }

    // =================================================
    // NEW: ENRICH A CHEQUE PAYMENT RECORD
    //
    // Used by both payment sources.
    //
    // Existing payment status is preserved.
    //
    // resolved:
    // Indicates whether the actual payment
    // workflow has been closed.
    //
    // requiresReview:
    // Indicates an outstanding data or
    // confirmation consistency issue.
    //
    // confirmationReviewRequired:
    // Identifies an already confirmed cheque
    // with an inconsistent recorded date.
    //
    // A confirmed cheque can require review
    // while its actual payment remains confirmed.
    // =================================================

    private Map<String, Object> enrichChequeRecord(
            Map<String, Object> original,
            String paymentSource,
            LocalDate today
    ) {

        Map<String, Object> record =
                new LinkedHashMap<>(original);

        // =============================================
        // SOURCE-SPECIFIC RECEIPT IDENTIFICATION
        // =============================================

        Object receiptId =
                record.get("receiptId");

        if (receiptId == null) {

            receiptId =
                    record.get("id");
        }

        if (receiptId == null) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,

                    "A cheque payment record has no receipt ID."
            );
        }

        record.put(
                "id",
                receiptId
        );

        record.put(
                "receiptId",
                receiptId
        );

        record.put(
                "reminderId",

                paymentSource
                + ":"
                + receiptId
        );

        record.put(
                "paymentSource",
                paymentSource
        );

        record.put(
                "paymentMethod",
                "CHEQUE"
        );

        record.put(
                "currency",
                "LKR"
        );

        // =============================================
        // PRESERVE ACTUAL PAYMENT STATUS
        // =============================================

        Object actualStatus =
                record.get("status");

        if (actualStatus == null) {

            actualStatus =
                    record.get("paymentStatus");
        }

        String normalizedStatus =
                normalizeStatus(
                        optionalText(actualStatus)
                );

        record.put(
                "status",
                actualStatus
        );

        record.put(
                "paymentStatus",
                actualStatus
        );

        // =============================================
        // READ ACTUAL CHEQUE AND CONFIRMATION DATES
        // =============================================

        LocalDate chequeDate =
                readChequeDate(
                        record.get("chequeDate")
                );

        LocalDate confirmationDate =
                readConfirmationDate(
                        record.get("confirmedAt")
                );

        boolean confirmationReview =
                requiresConfirmationReview(
                        chequeDate,
                        confirmationDate,
                        normalizedStatus,
                        today
                );

        boolean resolved =
                isResolvedCheque(
                        normalizedStatus
                );

        String reminderStatus =
                resolveReminderStatus(
                        chequeDate,
                        confirmationDate,
                        normalizedStatus,
                        today
                );

        // =============================================
        // CHEQUE DETAILS
        // =============================================

        record.put(
                "chequeNumber",

                optionalText(
                        record.get("chequeNumber")
                )
        );

        record.put(
                "issuingBank",

                optionalText(
                        record.get("issuingBank")
                )
        );

        record.put(
                "chequeDate",

                chequeDate == null

                        ? null

                        : chequeDate.toString()
        );

        // =============================================
        // ACTUAL VEHICLE REGISTRATION NUMBER
        //
        // Missing vehicle registration numbers
        // remain null.
        //
        // Do not substitute internal vehicle IDs.
        // =============================================

        record.put(
                "vehicleNumber",

                optionalText(
                        record.get("vehicleNumber")
                )
        );

        record.put(
                "invoiceNumber",

                optionalText(
                        record.get("invoiceNumber")
                )
        );

        record.put(
                "confirmationDate",

                confirmationDate == null

                        ? null

                        : confirmationDate.toString()
        );

        // =============================================
        // CURRENT FACTORY DATE
        // =============================================

        record.put(
                "currentDate",
                today.toString()
        );

        record.put(
                "timezone",
                FACTORY_ZONE.getId()
        );

        // =============================================
        // CALCULATED REMINDER INFORMATION
        // =============================================

        record.put(
                "reminderStatus",
                reminderStatus
        );

        record.put(
                "reminderLabel",

                getReminderLabel(
                        reminderStatus
                )
        );

        record.put(
                "reminderMessage",

                getReminderMessage(
                        reminderStatus,
                        confirmationReview
                )
        );

        record.put(
                "daysOverdue",

                calculateOverdueDays(
                        chequeDate,
                        today,
                        reminderStatus
                )
        );

        record.put(
                "daysUntilDue",

                resolved

                        ? null

                        : calculateDaysUntilDue(
                                chequeDate,
                                today
                        )
        );

        // =============================================
        // DATE-BASED CLEARANCE NOTIFICATION
        //
        // Already confirmed cheques never generate
        // a second payment collection notification.
        //
        // Confirmation inconsistencies are handled
        // through the separate review warning.
        // =============================================

        boolean notificationRequired =
                !resolved &&

                (
                    "DUE_TODAY".equals(reminderStatus) ||

                    "OVERDUE".equals(reminderStatus)
                );

        record.put(
                "notificationRequired",
                notificationRequired
        );

        record.put(
                "resolved",
                resolved
        );

        record.put(
                "requiresReview",

                "UNKNOWN".equals(
                        reminderStatus
                )
        );

        record.put(
                "confirmationReviewRequired",
                confirmationReview
        );

        record.put(
                "chequeDateAvailable",
                chequeDate != null
        );

        record.put(
                "awaitingApproval",

                "PENDING_REVIEW".equals(
                        normalizedStatus
                )
        );

        record.put(
                "awaitingClearance",

                "APPROVED".equals(
                        normalizedStatus
                )
        );

        return record;
    }

    // =================================================
    // NEW: RETRIEVE ALL DIRECT SALES CHEQUE PAYMENTS
    //
    // Source:
    //
    // public.sales_bill_payment_proofs
    //
    // Existing bill information:
    //
    // public.sales_bills
    //
    // Existing vehicle information:
    //
    // public.delivery_vehicles
    //
    // IMPORTANT:
    //
    // Do not restrict the SQL query to pending or
    // approved cheque payment statuses.
    //
    // Include all existing direct sales cheques.
    //
    // Confirmed cheques such as INV-6 must remain
    // available in the complete payment history.
    //
    // Optional bill and timestamp metadata use
    // to_jsonb() lookups to avoid undefined-column
    // errors when those optional fields are absent.
    //
    // Private proof file paths are not returned.
    // =================================================

    private List<Map<String, Object>> loadDirectSalesCheques(
            LocalDate today
    ) {

        String sql = """
                SELECT
                    p.id AS "id",

                    p.id AS "receiptId",

                    p.bill_id AS "billId",

                    p.method AS "paymentMethod",

                    p.amount,

                    p.status,

                    p.cheque_number AS "chequeNumber",

                    p.issuing_bank AS "issuingBank",

                    p.cheque_date AS "chequeDate",

                    COALESCE(
                        NULLIF(
                            BTRIM(to_jsonb(b)->>'invoice_number'),
                            ''
                        ),

                        NULLIF(
                            BTRIM(to_jsonb(b)->>'invoice_no'),
                            ''
                        )
                    ) AS "invoiceNumber",

                    COALESCE(
                        NULLIF(
                            BTRIM(to_jsonb(b)->>'customer_name'),
                            ''
                        ),

                        NULLIF(
                            BTRIM(to_jsonb(b)->>'shop_name'),
                            ''
                        )
                    ) AS "customerName",

                    NULLIF(
                        BTRIM(to_jsonb(b)->>'shop_name'),
                        ''
                    ) AS "shopName",

                    b.vehicle_id AS "vehicleId",

                    NULLIF(
                        BTRIM(v.vehicle_number),
                        ''
                    ) AS "vehicleNumber",

                    COALESCE(
                        NULLIF(
                            to_jsonb(p)->>'created_at',
                            ''
                        ),

                        NULLIF(
                            to_jsonb(p)->>'submitted_at',
                            ''
                        )
                    ) AS "createdAt",

                    to_jsonb(p)
                        ->>'reviewed_at'
                        AS "reviewedAt",

                    to_jsonb(p)
                        ->>'confirmed_at'
                        AS "confirmedAt",

                    to_jsonb(p)
                        ->>'proof_original_name'
                        AS "proofOriginalName",

                    to_jsonb(p)
                        ->>'rejection_reason'
                        AS "rejectionReason"

                FROM public.sales_bill_payment_proofs p

                LEFT JOIN public.sales_bills b
                    ON b.id = p.bill_id

                LEFT JOIN public.delivery_vehicles v
                    ON v.id = b.vehicle_id

                WHERE UPPER(TRIM(p.method)) = ?

                ORDER BY
                    p.cheque_date ASC NULLS LAST,
                    p.id ASC
                """;

        List<Map<String, Object>> records =
                jdbc.queryForList(
                        sql,
                        "CHEQUE"
                );

        List<Map<String, Object>> result =
                new ArrayList<>();

        for (Map<String, Object> record : records) {

            result.add(
                    enrichChequeRecord(
                            record,
                            DIRECT_SALES_SOURCE,
                            today
                    )
            );
        }

        return result;
    }

    // =================================================
    // NEW: RETRIEVE ALL WHOLESALE CHEQUE PAYMENTS
    //
    // Reuse the existing WholesalePaymentService.
    //
    // The updated service already retrieves:
    //
    // - All wholesale cheque statuses.
    // - Actual vehicle registration numbers.
    // - Cheque metadata when present.
    // - Existing payment amounts and references.
    //
    // Additional consistency checks are calculated
    // for the combined Admin cheque response.
    // =================================================

    private List<Map<String, Object>> loadWholesaleCheques(
            String adminEmail,
            LocalDate today
    ) {

        List<Map<String, Object>> records =
                service.getChequePayments(
                        adminEmail
                );

        List<Map<String, Object>> result =
                new ArrayList<>();

        for (Map<String, Object> record : records) {

            result.add(
                    enrichChequeRecord(
                            record,
                            WHOLESALE_SOURCE,
                            today
                    )
            );
        }

        return result;
    }

    // =================================================
    // NEW: BUILD PAYMENT AND REMINDER RESPONSE
    //
    // Separate the complete payment history from
    // outstanding clearance and review reminders.
    //
    // chequePayments:
    // All cheque payment records.
    //
    // reminders:
    // Due, overdue, upcoming and review records.
    //
    // reviewAlerts:
    // Confirmed payments requiring date verification.
    //
    // Resolved payments remain in chequePayments.
    // =================================================

    private Map<String, Object> buildChequeResponse(
            List<Map<String, Object>> records,
            String requestedStatus,
            String paymentSource,
            LocalDate today
    ) {

        // =============================================
        // PAYMENT STATUS COUNTS
        // =============================================

        Map<String, Long> paymentStatusCounts =
                new LinkedHashMap<>();

        paymentStatusCounts.put(
                "PENDING_REVIEW",
                0L
        );

        paymentStatusCounts.put(
                "APPROVED",
                0L
        );

        paymentStatusCounts.put(
                "CONFIRMED",
                0L
        );

        paymentStatusCounts.put(
                "REJECTED",
                0L
        );

        // =============================================
        // SOURCE COUNTS
        // =============================================

        long wholesaleCount = 0L;

        long directSalesCount = 0L;

        // =============================================
        // REMINDER COUNTS
        // =============================================

        long dueTodayCount = 0L;

        long overdueCount = 0L;

        long upcomingCount = 0L;

        long unknownCount = 0L;

        long totalOutstandingCount = 0L;

        long confirmationReviewCount = 0L;

        // =============================================
        // REMINDER AMOUNTS
        // =============================================

        BigDecimal dueTodayAmount =
                BigDecimal.ZERO;

        BigDecimal overdueAmount =
                BigDecimal.ZERO;

        BigDecimal upcomingAmount =
                BigDecimal.ZERO;

        // =============================================
        // OUTPUT LISTS
        // =============================================

        List<Map<String, Object>> reminders =
                new ArrayList<>();

        List<Map<String, Object>> reviewAlerts =
                new ArrayList<>();

        // =============================================
        // PROCESS ALL ORIGINAL PAYMENT RECORDS
        // =============================================

        for (Map<String, Object> record : records) {

            String source =
                    optionalText(
                            record.get("paymentSource")
                    );

            String actualPaymentStatus =
                    normalizeStatus(
                            optionalText(
                                    record.get("paymentStatus")
                            )
                    );

            String reminderStatus =
                    String.valueOf(
                            record.get("reminderStatus")
                    );

            BigDecimal amount =
                    readAmount(
                            record.get("amount")
                    );

            boolean resolved =
                    Boolean.TRUE.equals(
                            record.get("resolved")
                    );

            boolean confirmationReview =
                    Boolean.TRUE.equals(
                            record.get(
                                    "confirmationReviewRequired"
                            )
                    );

            // =========================================
            // COUNT EXISTING PAYMENT SOURCES
            // =========================================

            if (WHOLESALE_SOURCE.equals(source)) {

                wholesaleCount++;

            } else if (
                    DIRECT_SALES_SOURCE.equals(source)
            ) {

                directSalesCount++;
            }

            // =========================================
            // COUNT ALL EXISTING PAYMENT STATUSES
            //
            // Confirmed records remain included,
            // even if they require date review.
            // =========================================

            String statusKey =
                    actualPaymentStatus.isBlank()

                            ? "UNKNOWN"

                            : actualPaymentStatus;

            paymentStatusCounts.merge(
                    statusKey,

                    1L,

                    Long::sum
            );

            // =========================================
            // COUNT UNRESOLVED PAYMENTS
            //
            // Already confirmed records that require
            // data review are not counted as unpaid.
            // =========================================

            if (!resolved) {

                totalOutstandingCount++;
            }

            // =========================================
            // COLLECT CONFIRMATION REVIEW WARNINGS
            // =========================================

            if (confirmationReview) {

                confirmationReviewCount++;

                reviewAlerts.add(record);
            }

            // =========================================
            // EXCLUDE NORMALLY RESOLVED CHEQUES
            // FROM THE ACTIVE REMINDER LIST ONLY
            //
            // The original records remain available
            // in the chequePayments response.
            //
            // A resolved payment requiring review
            // has reminderStatus UNKNOWN and is
            // therefore retained.
            // =========================================

            if ("RESOLVED".equals(reminderStatus)) {

                continue;
            }

            // =========================================
            // CALCULATE REMINDER COUNTS AND AMOUNTS
            // =========================================

            switch (reminderStatus) {

                case "DUE_TODAY" -> {

                    dueTodayCount++;

                    dueTodayAmount =
                            addAmount(
                                    dueTodayAmount,
                                    amount
                            );
                }

                case "OVERDUE" -> {

                    overdueCount++;

                    overdueAmount =
                            addAmount(
                                    overdueAmount,
                                    amount
                            );
                }

                case "UPCOMING" -> {

                    upcomingCount++;

                    upcomingAmount =
                            addAmount(
                                    upcomingAmount,
                                    amount
                            );
                }

                case "UNKNOWN" -> {

                    unknownCount++;
                }
            }

            // =========================================
            // APPLY EXISTING REMINDER FILTER
            //
            // Only the reminders list is filtered.
            //
            // Complete payment history is not removed
            // by the reminder filter.
            // =========================================

            if (
                    "ALL".equals(requestedStatus) ||

                    requestedStatus.equals(
                            reminderStatus
                    )
            ) {

                reminders.add(record);
            }
        }

        // =============================================
        // SORT ACTIVE REMINDERS
        // =============================================

        reminders.sort(
                (first, second) -> {

                    String firstStatus =
                            String.valueOf(
                                    first.get("reminderStatus")
                            );

                    String secondStatus =
                            String.valueOf(
                                    second.get("reminderStatus")
                            );

                    int priorityDifference =
                            Integer.compare(

                                    getReminderPriority(
                                            firstStatus
                                    ),

                                    getReminderPriority(
                                            secondStatus
                                    )
                            );

                    if (priorityDifference != 0) {

                        return priorityDifference;
                    }

                    LocalDate firstDate =
                            readChequeDate(
                                    first.get("chequeDate")
                            );

                    LocalDate secondDate =
                            readChequeDate(
                                    second.get("chequeDate")
                            );

                    if (
                            firstDate == null &&
                            secondDate == null
                    ) {

                        return 0;
                    }

                    if (firstDate == null) {

                        return 1;
                    }

                    if (secondDate == null) {

                        return -1;
                    }

                    return firstDate.compareTo(
                            secondDate
                    );
                }
        );

        // =============================================
        // DATE-BASED CLEARANCE NOTIFICATIONS
        //
        // Confirmed-payment review warnings are
        // tracked separately.
        // =============================================

        long notificationCount =
                dueTodayCount
                + overdueCount;

        // =============================================
        // TOTAL AMOUNT REQUIRING CLEARANCE ATTENTION
        // =============================================

        BigDecimal notificationAmount =

                dueTodayAmount == null ||
                overdueAmount == null

                        ? null

                        : dueTodayAmount.add(
                                overdueAmount
                        );

        long totalReminderCount =
                dueTodayCount
                + overdueCount
                + upcomingCount
                + unknownCount;

        // =============================================
        // PREPARE FINAL ADMIN RESPONSE
        // =============================================

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                true
        );

        response.put(
                "currentDate",
                today.toString()
        );

        response.put(
                "timezone",
                FACTORY_ZONE.getId()
        );

        response.put(
                "paymentSource",
                paymentSource
        );

        response.put(
                "currency",
                "LKR"
        );

        response.put(
                "selectedStatus",
                requestedStatus
        );

        // =============================================
        // COMPLETE PAYMENT SUMMARY
        // =============================================

        response.put(
                "totalChequeCount",
                records.size()
        );

        response.put(
                "wholesaleCount",
                wholesaleCount
        );

        response.put(
                "directSalesCount",
                directSalesCount
        );

        response.put(
                "paymentStatusCounts",
                paymentStatusCounts
        );

        // =============================================
        // EXISTING DUE TODAY SUMMARY
        // =============================================

        response.put(
                "dueTodayCount",
                dueTodayCount
        );

        response.put(
                "dueTodayAmount",
                dueTodayAmount
        );

        // =============================================
        // EXISTING OVERDUE SUMMARY
        // =============================================

        response.put(
                "overdueCount",
                overdueCount
        );

        response.put(
                "overdueAmount",
                overdueAmount
        );

        // =============================================
        // EXISTING UPCOMING SUMMARY
        // =============================================

        response.put(
                "upcomingCount",
                upcomingCount
        );

        response.put(
                "upcomingAmount",
                upcomingAmount
        );

        // =============================================
        // UNKNOWN AND REVIEW SUMMARY
        // =============================================

        response.put(
                "unknownCount",
                unknownCount
        );

        response.put(
                "confirmationReviewCount",
                confirmationReviewCount
        );

        response.put(
                "hasConfirmationReviews",

                confirmationReviewCount > 0
        );

        // =============================================
        // EXISTING DATE-BASED NOTIFICATIONS
        // =============================================

        response.put(
                "notificationCount",
                notificationCount
        );

        response.put(
                "notificationAmount",
                notificationAmount
        );

        response.put(
                "hasNotifications",

                notificationCount > 0
        );

        // =============================================
        // OUTSTANDING AND REVIEW COUNT
        //
        // totalOutstandingCount:
        // Unresolved payment records only.
        //
        // totalReminderCount:
        // All active clearance and review reminders.
        //
        // Confirmed records requiring review do not
        // increase the unpaid payment count.
        // =============================================

        response.put(
                "totalOutstandingCount",
                totalOutstandingCount
        );

        response.put(
                "totalReminderCount",
                totalReminderCount
        );

        response.put(
                "filteredCount",
                reminders.size()
        );

        // =============================================
        // ACTIVE CLEARANCE AND REVIEW REMINDERS
        // =============================================

        response.put(
                "reminders",
                reminders
        );

        // =============================================
        // CONFIRMED PAYMENT CONSISTENCY WARNINGS
        // =============================================

        response.put(
                "reviewAlerts",
                reviewAlerts
        );

        // =============================================
        // NEW: COMPLETE PAYMENT HISTORY
        //
        // Includes all original payment statuses.
        //
        // Confirmed direct sales items such as INV-6
        // remain available here.
        // =============================================

        response.put(
                "chequePayments",

                new ArrayList<>(records)
        );

        return response;
    }

    // =================================================
    // UPDATED EXISTING DIRECT SALES CHEQUE REMINDERS
    //
    // Existing endpoint:
    //
    // GET /api/admin/payment-proofs/cheque-reminders
    //
    // Existing filters and response fields retained.
    //
    // Additional fields:
    //
    // - Complete direct sales cheque history.
    // - Confirmation review warnings.
    // - Actual vehicle registration numbers.
    // - Invoice information when available.
    //
    // The endpoint remains direct-sales-specific
    // for backward compatibility with the existing
    // ChequePayments.jsx reminder loader.
    // =================================================

    @GetMapping("/cheque-reminders")
    public Map<String, Object> chequeReminders(

            @RequestParam(
                    name = "status",
                    defaultValue = "ALL"
            )
            String status,

            Authentication auth
    ) {

        requireAuthentication(auth);

        String requestedStatus =
                normalizeReminderFilter(status);

        LocalDate today =
                LocalDate.now(FACTORY_ZONE);

        List<Map<String, Object>> records =
                loadDirectSalesCheques(
                        today
                );

        return buildChequeResponse(
                records,

                requestedStatus,

                DIRECT_SALES_SOURCE,

                today
        );
    }

    // =================================================
    // NEW: GET ALL WHOLESALE AND DIRECT SALES CHEQUES
    //
    // GET /api/admin/payment-proofs/all-cheques
    //
    // Optional reminder filters:
    //
    // ?status=ALL
    // ?status=DUE_TODAY
    // ?status=OVERDUE
    // ?status=UPCOMING
    // ?status=UNKNOWN
    //
    // Both payment sources are combined only for
    // administrator display and reporting.
    //
    // Existing payment records continue to remain
    // in their original database tables.
    //
    // All payment statuses are included.
    //
    // Source-specific receipt IDs are preserved.
    //
    // No payment modifications or automatic bank
    // clearance operations are introduced.
    // =================================================

    @GetMapping("/all-cheques")
    public Map<String, Object> allCheques(

            @RequestParam(
                    name = "status",
                    defaultValue = "ALL"
            )
            String status,

            Authentication auth
    ) {

        requireAuthentication(auth);

        String requestedStatus =
                normalizeReminderFilter(status);

        LocalDate today =
                LocalDate.now(FACTORY_ZONE);

        // =============================================
        // RETRIEVE EXISTING WHOLESALE CHEQUES
        // =============================================

        List<Map<String, Object>> wholesaleCheques =
                loadWholesaleCheques(
                        auth.getName(),
                        today
                );

        // =============================================
        // RETRIEVE ALL EXISTING DIRECT SALES CHEQUES
        // =============================================

        List<Map<String, Object>> directSalesCheques =
                loadDirectSalesCheques(
                        today
                );

        // =============================================
        // COMBINE PAYMENT SOURCES
        //
        // No database records are copied or inserted.
        // =============================================

        List<Map<String, Object>> allPayments =
                new ArrayList<>();

        allPayments.addAll(
                wholesaleCheques
        );

        allPayments.addAll(
                directSalesCheques
        );

        // =============================================
        // BUILD COMPLETE COMBINED RESPONSE
        // =============================================

        return buildChequeResponse(
                allPayments,

                requestedStatus,

                "ALL",

                today
        );
    }

    // =================================================
    // EXISTING GET WHOLESALE CHEQUE PAYMENT PROOF
    //
    // Endpoint and response preserved.
    //
    // This endpoint belongs to the existing
    // WholesalePaymentService.
    //
    // Direct sales proof retrieval continues
    // through the existing direct sales API.
    // =================================================

    @GetMapping("/{receiptId}")
    public ResponseEntity<FileSystemResource> proof(

            @PathVariable long receiptId,

            Authentication auth
    ) {

        var path =
                service.proofForAdmin(
                        auth.getName(),
                        receiptId
                );

        return ResponseEntity.ok()

                .header(
                        HttpHeaders.CONTENT_DISPOSITION,

                        "attachment; filename=payment-proof"
                )

                .contentType(
                        MediaType.APPLICATION_OCTET_STREAM
                )

                .body(
                        new FileSystemResource(path)
                );
    }

    // =================================================
    // EXISTING APPROVE WHOLESALE CHEQUE
    //
    // Existing approval logic remains unchanged.
    //
    // Never use a direct sales receipt ID with
    // this wholesale payment endpoint.
    // =================================================

    @PostMapping("/{receiptId}/approve-cheque")
    public ResponseEntity<Void> approve(

            @PathVariable long receiptId,

            Authentication auth
    ) {

        service.approveCheque(
                auth.getName(),
                receiptId
        );

        return ResponseEntity
                .noContent()
                .build();
    }

    // =================================================
    // EXISTING CONFIRM WHOLESALE CHEQUE CLEARANCE
    //
    // Existing manual payment confirmation
    // behaviour remains unchanged.
    //
    // No automatic payment confirmation is
    // introduced by the combined payment list.
    // =================================================

    @PostMapping("/{receiptId}/confirm-cleared")
    public ResponseEntity<Void> cleared(

            @PathVariable long receiptId,

            Authentication auth
    ) {

        service.confirmChequeCleared(
                auth.getName(),
                receiptId
        );

        return ResponseEntity
                .noContent()
                .build();
    }
}