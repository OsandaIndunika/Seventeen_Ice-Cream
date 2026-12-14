package com.seventeen.project.service;

import java.io.IOException;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SalesBillPaymentService {

    // ==========================================
    // EXISTING CONFIGURATION
    // ==========================================

    private static final long MAX_FILE_BYTES =
            5L * 1024 * 1024;

    private final JdbcTemplate jdbc;

    private final SalesBillingService billingService;

    private final String accountName;

    private final String bankName;

    private final String bankBranch;

    private final String accountNumber;

    private final String chequePayeeName;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing company bank details and
    // dependency injection preserved.
    // ==========================================

    public SalesBillPaymentService(
        JdbcTemplate jdbc,
        SalesBillingService billingService,

        @Value("Sathutu Sina Dairies")
        String accountName,

        @Value("Commercial Bank")
        String bankName,

        @Value("Galle Bazar")
        String bankBranch,

        @Value("91023456")
        String accountNumber,

        @Value("Sathutu Sina Dairies")
        String chequePayeeName
    ) {

        this.jdbc = jdbc;

        this.billingService = billingService;

        this.accountName = accountName;

        this.bankName = bankName;

        this.bankBranch = bankBranch;

        this.accountNumber = accountNumber;

        this.chequePayeeName = chequePayeeName;
    }

    // ==========================================
    // ERROR HELPER
    // ==========================================

    private ResponseStatusException error(
        HttpStatus status,
        String message
    ) {

        return new ResponseStatusException(
            status,
            message
        );
    }

    // ==========================================
    // AUTHENTICATED SALES MANAGER
    //
    // Existing role and enabled-account
    // validation preserved.
    // ==========================================

    private long salesUserId(
        String email
    ) {

        if (
            email == null ||
            email.isBlank()
        ) {

            throw error(
                HttpStatus.UNAUTHORIZED,
                "Please sign in again"
            );
        }

        List<Long> ids =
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

        if (ids.isEmpty()) {

            throw error(
                HttpStatus.FORBIDDEN,
                "Sales Manager account required"
            );
        }

        return ids.get(0);
    }

    // ==========================================
    // LOAD OWNED SALES INVOICE
    //
    // The authenticated Sales Manager must
    // own the requested invoice.
    //
    // FOR UPDATE is used during payment proof
    // submission to prevent simultaneous
    // active payment proof creation.
    //
    // Original invoice totals and timestamps
    // are not modified.
    // ==========================================

    private Map<String, Object> ownedBill(
        long userId,
        long billId,
        boolean lock
    ) {

        String sql =
            """
            SELECT
                id,

                vehicle_id,

                sales_representative_id,

                payment_method,

                total_amount

            FROM public.sales_bills

            WHERE id = ?

              AND sales_representative_id = ?
            """
            +
            (lock ? " FOR UPDATE" : "");

        List<Map<String, Object>> rows =
            jdbc.queryForList(
                sql,
                billId,
                userId
            );

        if (rows.isEmpty()) {

            throw error(
                HttpStatus.NOT_FOUND,
                "Sales bill not found"
            );
        }

        return rows.get(0);
    }

    // ==========================================
    // 1. CONFIRMED PHYSICAL CASH
    //
    // Only confirmed DIRECT_BILL cash
    // collection records are included.
    //
    // Bank transfers and cheque payments
    // are never counted as physical cash.
    //
    // Existing Admin Sales Monitoring
    // functionality remains unchanged.
    // ==========================================

    private BigDecimal confirmedCash(
        long billId
    ) {

        BigDecimal result =
            jdbc.queryForObject(
                """
                SELECT COALESCE(
                    SUM(amount),
                    0
                )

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

    // ==========================================
    // 2. CONFIRMED NON-CASH PAYMENTS
    //
    // Authoritative non-cash source:
    //
    // public.sales_bill_payment_proofs
    //
    // Only CONFIRMED bank transfers and
    // confirmed bank-cleared cheques count
    // toward the paid invoice balance.
    //
    // Pending, approved but uncleared and
    // rejected proofs remain excluded.
    //
    // Existing calculation preserved.
    // ==========================================

    private BigDecimal confirmedNonCash(
        long billId
    ) {

        BigDecimal result =
            jdbc.queryForObject(
                """
                SELECT COALESCE(
                    SUM(amount),
                    0
                )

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

    // ==========================================
    // NEW: NORMALIZE INVOICE STATUS
    //
    // Used only by the automatic direct
    // payment invoice listing.
    //
    // Existing payment submission status
    // validation remains unchanged.
    // ==========================================

    private String normalizeInvoiceStatus(
        Object value
    ) {

        return value == null
            ? ""
            : value.toString()
                .trim()
                .toUpperCase(Locale.ROOT);
    }

    // ==========================================
    // NEW: CHECK CANCELLED OR VOIDED INVOICE
    //
    // Exclude cancelled or voided invoices
    // when the existing billing response
    // exposes such a status.
    //
    // This helper does not modify invoice
    // status or database records.
    // ==========================================

    private boolean isCancelledInvoice(
        Map<String, Object> bill
    ) {

        String status =
            normalizeInvoiceStatus(
                bill.get("status")
            );

        String paymentStatus =
            normalizeInvoiceStatus(
                bill.get("paymentStatus")
            );

        return
            status.equals("CANCELLED") ||

            status.equals("CANCELED") ||

            status.equals("VOIDED") ||

            status.equals("VOID") ||

            paymentStatus.equals("CANCELLED") ||

            paymentStatus.equals("CANCELED") ||

            paymentStatus.equals("VOIDED") ||

            paymentStatus.equals("VOID");
    }

    // ==========================================
    // NEW: LIST ALL DIRECT PAYMENT INVOICES
    //
    // Used by:
    //
    // GET /api/sales/bills/direct-invoices
    //
    // SalesBillingController.java
    //
    // ==========================================
    // PURPOSE
    // ==========================================
    //
    // Automatically display relevant invoices
    // when the Sales Manager opens the
    // Direct Payments section.
    //
    // The Sales Manager no longer needs to
    // enter an invoice number manually.
    //
    // ==========================================
    // INCLUDED PAYMENT METHODS
    // ==========================================
    //
    // BANK_TRANSFER
    // CHEQUE
    //
    // Existing payment submission requires
    // the payment method to match the saved
    // invoice payment method.
    //
    // Therefore CASH and CREDIT invoices
    // are not included in this listing.
    //
    // ==========================================
    // INCLUDED PAYMENT PROOF STATUSES
    // ==========================================
    //
    // NOT_SUBMITTED
    // PENDING_REVIEW
    // APPROVED
    // CONFIRMED
    // REJECTED
    //
    // NOT_SUBMITTED is a display value for
    // invoices without payment proof records.
    //
    // It is not inserted into PostgreSQL.
    //
    // Confirmed historical invoices remain
    // visible even when the remaining balance
    // equals zero.
    //
    // ==========================================
    // SECURITY
    // ==========================================
    //
    // Only invoices belonging to the
    // authenticated Sales Manager are loaded.
    //
    // Ownership is determined using:
    //
    // sales_bills.sales_representative_id
    //
    // Existing billing service ownership
    // validation is also reused.
    //
    // No manager ID is accepted from the
    // frontend.
    //
    // ==========================================
    // PAYMENT PROOF LOOKUP
    // ==========================================
    //
    // LEFT JOIN LATERAL retrieves only the
    // latest proof record for each invoice.
    //
    // An invoice with several rejected or
    // previously submitted payment proofs
    // appears only once in the result.
    //
    // Uploaded image/PDF bytes are not loaded
    // by the invoice listing query.
    //
    // ==========================================
    // FINANCIAL CALCULATIONS
    // ==========================================
    //
    // Reuse SalesBillingService.billById()
    // for existing invoice information and
    // confirmed payment calculations.
    //
    // This preserves the existing financial
    // calculation rules and avoids creating
    // a separate balance calculation policy.
    //
    // ==========================================
    // READ-ONLY OPERATION
    // ==========================================
    //
    // Does not create invoices.
    // Does not deduct inventory.
    // Does not create cash collections.
    // Does not approve bank transfers.
    // Does not clear cheques.
    // Does not update payment statuses.
    // Does not modify wholesale payments.
    //
    // ==========================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
        listDirectPaymentInvoices(
            String email
        ) {

        // ==================================
        // STEP 1: VALIDATE SALES MANAGER
        // ==================================

        long userId =
            salesUserId(email);

        // ==================================
        // STEP 2: LOAD ELIGIBLE INVOICES
        //
        // Return invoices belonging to the
        // authenticated Sales Manager only.
        //
        // Do not restrict the query to the
        // currently active vehicle.
        //
        // Historical direct payment invoices
        // must remain available.
        //
        // Latest proof is selected by:
        //
        // created_at DESC
        // id DESC
        //
        // Newest invoice IDs appear first.
        // ==================================

        List<Map<String, Object>> invoiceRows =
            jdbc.queryForList(
                """
                SELECT

                    b.id AS "id",

                    b.payment_method
                        AS "paymentMethod",

                    COALESCE(
                        latest_proof.proof_status,
                        'NOT_SUBMITTED'
                    ) AS "proofStatus"

                FROM public.sales_bills b

                LEFT JOIN LATERAL (

                    SELECT

                        p.status::text
                            AS proof_status

                    FROM public.sales_bill_payment_proofs p

                    WHERE p.bill_id = b.id

                      AND p.method IN (
                          'BANK_TRANSFER',
                          'CHEQUE'
                      )

                    ORDER BY

                        p.created_at DESC NULLS LAST,

                        p.id DESC

                    LIMIT 1

                ) latest_proof ON TRUE

                WHERE b.sales_representative_id = ?

                  AND b.payment_method IN (
                      'BANK_TRANSFER',
                      'CHEQUE'
                  )

                ORDER BY b.id DESC
                """,
                userId
            );

        // ==================================
        // STEP 3: PREPARE RESPONSE LIST
        //
        // Empty results return an empty
        // JSON array rather than an error.
        // ==================================

        List<Map<String, Object>> invoices =
            new ArrayList<>(
                invoiceRows.size()
            );

        // ==================================
        // STEP 4: BUILD INVOICE SUMMARIES
        // ==================================

        for (
            Map<String, Object> invoiceRow
                : invoiceRows
        ) {

            Object idValue =
                invoiceRow.get("id");

            if (
                !(idValue instanceof Number)
            ) {

                throw error(
                    HttpStatus.INTERNAL_SERVER_ERROR,

                    "Invalid sales invoice ID"
                );
            }

            long billId =
                ((Number) idValue).longValue();

            // ==============================
            // REUSE EXISTING BILLING SERVICE
            //
            // Existing invoice ownership,
            // customer information, vehicle
            // information, invoice totals
            // and confirmed payment values
            // are retrieved here.
            //
            // Existing billById() endpoint
            // functionality is not modified.
            // ==============================

            Map<String, Object> bill =
                billingService.billById(
                    email,
                    billId
                );

            // ==============================
            // EXCLUDE CANCELLED INVOICES
            //
            // Use existing invoice status
            // fields where available.
            // ==============================

            if (isCancelledInvoice(bill)) {

                continue;
            }

            // ==============================
            // BUILD ONE SUMMARY PER INVOICE
            //
            // Only summary fields are exposed.
            //
            // Do not include invoice items,
            // uploaded proof bytes or internal
            // file storage information.
            // ==============================

            Map<String, Object> summary =
                new LinkedHashMap<>();

            summary.put(
                "id",
                billId
            );

            summary.put(
                "invoiceNumber",

                bill.get("invoiceNumber")
            );

            summary.put(
                "customerName",

                bill.get("customerName")
            );

            summary.put(
                "customerPhone",

                bill.get("customerPhone")
            );

            summary.put(
                "vehicleId",

                bill.get("vehicleId")
            );

            summary.put(
                "vehicleNumber",

                bill.get("vehicleNumber")
            );

            summary.put(
                "paymentMethod",

                invoiceRow.get(
                    "paymentMethod"
                )
            );

            summary.put(
                "paymentStatus",

                bill.get("paymentStatus")
            );

            summary.put(
                "totalAmount",

                bill.get("totalAmount")
            );

            summary.put(
                "confirmedCash",

                bill.get("confirmedCash")
            );

            summary.put(
                "confirmedNonCash",

                bill.get("confirmedNonCash")
            );

            summary.put(
                "confirmedPaid",

                bill.get("confirmedPaid")
            );

            summary.put(
                "remainingBalance",

                bill.get("remainingBalance")
            );

            summary.put(
                "proofStatus",

                invoiceRow.get("proofStatus")
            );

            summary.put(
                "createdAt",

                bill.get("createdAt")
            );

            // ==============================
            // ADD INVOICE TO RESPONSE
            // ==============================

            invoices.add(summary);
        }

        // ==================================
        // STEP 5: RETURN INVOICE LIST
        //
        // No financial records are updated.
        // ==================================

        return invoices;
    }

    // ==========================================
    // REQUIRED TEXT VALIDATION
    //
    // Existing validation preserved.
    // ==========================================

    private String required(
        String value,
        String label,
        int maxLength
    ) {

        String normalized =
            value == null
                ? ""
                : value.trim();

        if (
            normalized.isBlank() ||
            normalized.length() > maxLength
        ) {

            throw error(
                HttpStatus.BAD_REQUEST,

                label +
                " is required (max " +
                maxLength +
                " characters)"
            );
        }

        return normalized;
    }

    // ==========================================
    // VALIDATE UPLOADED PAYMENT PROOF
    //
    // Existing supported file types:
    //
    // PDF
    // PNG
    // JPEG
    //
    // Maximum size: 5 MB.
    //
    // Existing file size, content type and
    // signature validation preserved.
    // ==========================================

    private byte[] validatedProof(
        MultipartFile file
    ) {

        if (
            file == null ||

            file.isEmpty() ||

            file.getSize() > MAX_FILE_BYTES
        ) {

            throw error(
                HttpStatus.BAD_REQUEST,
                "Upload a file up to 5 MB"
            );
        }

        final byte[] bytes;

        try {

            bytes = file.getBytes();

        } catch (IOException ex) {

            throw error(
                HttpStatus.BAD_REQUEST,
                "Unable to read uploaded file"
            );
        }

        if (
            bytes.length == 0 ||

            bytes.length > MAX_FILE_BYTES
        ) {

            throw error(
                HttpStatus.BAD_REQUEST,
                "Invalid proof file size"
            );
        }

        String mime =
            String.valueOf(
                file.getContentType()
            ).toLowerCase(
                Locale.ROOT
            );

        // ==================================
        // VALIDATE PDF SIGNATURE
        // ==================================

        boolean pdf =

            mime.equals("application/pdf") &&

            bytes.length >= 5 &&

            bytes[0] == '%' &&

            bytes[1] == 'P' &&

            bytes[2] == 'D' &&

            bytes[3] == 'F' &&

            bytes[4] == '-';

        // ==================================
        // VALIDATE PNG SIGNATURE
        // ==================================

        boolean png =

            mime.equals("image/png") &&

            bytes.length >= 8 &&

            (bytes[0] & 0xff) == 137 &&

            bytes[1] == 'P' &&

            bytes[2] == 'N' &&

            bytes[3] == 'G' &&

            (bytes[4] & 0xff) == 13 &&

            (bytes[5] & 0xff) == 10 &&

            (bytes[6] & 0xff) == 26 &&

            (bytes[7] & 0xff) == 10;

        // ==================================
        // VALIDATE JPEG SIGNATURE
        // ==================================

        boolean jpeg =

            (
                mime.equals("image/jpeg") ||

                mime.equals("image/jpg")
            ) &&

            bytes.length >= 4 &&

            (bytes[0] & 0xff) == 0xff &&

            (bytes[1] & 0xff) == 0xd8 &&

            (bytes[2] & 0xff) == 0xff &&

            (
                bytes[bytes.length - 2] & 0xff
            ) == 0xff &&

            (
                bytes[bytes.length - 1] & 0xff
            ) == 0xd9;

        if (
            !pdf &&
            !png &&
            !jpeg
        ) {

            throw error(
                HttpStatus.BAD_REQUEST,

                "Only genuine PDF, PNG or JPEG " +
                "proof files are allowed"
            );
        }

        return bytes;
    }

    // ==========================================
    // SAFE DATABASE ID COMPARISON
    //
    // Existing receipt retry validation
    // functionality preserved.
    // ==========================================

    private boolean matchesId(
        Object value,
        long expected
    ) {

        return value instanceof Number number

            && number.longValue() == expected;
    }

    // ==========================================
    // NORMALIZE SAVED CHEQUE DATE
    //
    // Existing PostgreSQL DATE conversion
    // and receipt-key retry functionality
    // preserved.
    // ==========================================

    private LocalDate normalizeChequeDate(
        Object value
    ) {

        if (value == null) {

            return null;
        }

        if (value instanceof LocalDate localDate) {

            return localDate;
        }

        if (value instanceof Date sqlDate) {

            return sqlDate.toLocalDate();
        }

        try {

            return LocalDate.parse(
                value.toString()
            );

        } catch (RuntimeException ex) {

            throw error(
                HttpStatus.CONFLICT,

                "Existing payment proof contains " +
                "an invalid cheque date"
            );
        }
    }

    // ==========================================
    // FIND EXISTING PAYMENT PROOF
    //
    // Retrieve only metadata required for
    // payment receipt retry validation.
    //
    // Uploaded proof bytes are not retrieved.
    // ==========================================

    private List<Map<String, Object>>
        findPaymentProof(
            UUID receiptKey
        ) {

        return jdbc.queryForList(
            """
            SELECT
                id,

                bill_id,

                method,

                amount,

                status,

                transfer_reference,

                cheque_number,

                issuing_bank,

                cheque_date,

                submitted_by

            FROM public.sales_bill_payment_proofs

            WHERE receipt_key = ?
            """,
            receiptKey
        );
    }

    // ==========================================
    // VERIFY EXISTING PAYMENT PROOF RETRY
    //
    // Existing receipt key must belong to
    // the same authenticated user and the
    // same original payment submission.
    //
    // Existing validation preserved.
    // ==========================================

    private void verifyPaymentProofRetry(
        Map<String, Object> previous,
        long userId,
        long billId,
        String method,
        BigDecimal amount,
        String transferReference,
        String chequeNumber,
        String issuingBank,
        LocalDate chequeDate
    ) {

        if (
            !matchesId(
                previous.get("bill_id"),
                billId
            ) ||

            !matchesId(
                previous.get("submitted_by"),
                userId
            ) ||

            !method.equals(
                previous.get("method")
            )
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "Receipt key is already used " +
                "for another payment"
            );
        }

        Object previousAmount =
            previous.get("amount");

        if (
            !(previousAmount instanceof BigDecimal)
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "Existing payment proof contains " +
                "an invalid payment amount"
            );
        }

        BigDecimal savedAmount =
            (BigDecimal) previousAmount;

        if (
            savedAmount.compareTo(amount) != 0
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "Receipt key is already used " +
                "for a different payment amount"
            );
        }

        LocalDate savedChequeDate =
            normalizeChequeDate(
                previous.get("cheque_date")
            );

        boolean matches =

            Objects.equals(
                previous.get("transfer_reference"),
                transferReference
            )

            &&

            Objects.equals(
                previous.get("cheque_number"),
                chequeNumber
            )

            &&

            Objects.equals(
                previous.get("issuing_bank"),
                issuingBank
            )

            &&

            Objects.equals(
                savedChequeDate,
                chequeDate
            );

        if (!matches) {

            throw error(
                HttpStatus.CONFLICT,

                "Receipt key is already used " +
                "for another payment"
            );
        }
    }

    // ==========================================
    // 3. GET COMPANY BANK DETAILS
    //
    // Existing functionality and response
    // fields remain unchanged.
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object>
        getCompanyBankDetails(
            String email
        ) {

        salesUserId(email);

        if (
            accountName.isBlank() ||

            bankName.isBlank() ||

            bankBranch.isBlank() ||

            accountNumber.isBlank() ||

            chequePayeeName.isBlank()
        ) {

            throw error(
                HttpStatus.SERVICE_UNAVAILABLE,

                "Company bank and cheque payee " +
                "details must be configured first"
            );
        }

        Map<String, Object> result =
            new LinkedHashMap<>();

        result.put(
            "accountName",
            accountName
        );

        result.put(
            "bankName",
            bankName
        );

        result.put(
            "branch",
            bankBranch
        );

        result.put(
            "accountNumber",
            accountNumber
        );

        result.put(
            "chequePayeeName",
            chequePayeeName
        );

        return result;
    }

    // ==========================================
    // 4. GET SALES BILL PAYMENT DETAILS
    //
    // Existing endpoint functionality
    // remains unchanged.
    //
    // Used when the Sales Manager selects
    // an invoice from the new invoice table.
    //
    // Financial values remain separate:
    //
    // confirmedCash
    // confirmedNonCash
    // confirmedPaid
    // remainingBalance
    //
    // Pending proofs do not reduce the
    // outstanding balance.
    //
    // Uploaded proof bytes are not included.
    // ==========================================

    @Transactional(readOnly = true)
    public Map<String, Object>
        getBillPayments(
            String email,
            long billId
        ) {

        long userId =
            salesUserId(email);

        Map<String, Object> bill =
            ownedBill(
                userId,
                billId,
                false
            );

        BigDecimal total =
            (BigDecimal) bill.get(
                "total_amount"
            );

        // Actual confirmed physical cash.

        BigDecimal cash =
            confirmedCash(billId);

        // Confirmed bank and cheque payments.

        BigDecimal nonCash =
            confirmedNonCash(billId);

        BigDecimal confirmedPaid =
            cash.add(nonCash);

        BigDecimal remainingBalance =
            total.subtract(
                confirmedPaid
            ).max(
                BigDecimal.ZERO
            );

        // ==================================
        // LOAD EXISTING PAYMENT PROOF RECORDS
        //
        // All existing statuses remain visible
        // to the owner of the sales invoice.
        // ==================================

        List<Map<String, Object>> records =
            jdbc.queryForList(
                """
                SELECT

                    id AS "id",

                    method AS "method",

                    amount AS "amount",

                    status AS "status",

                    transfer_reference
                        AS "transferReference",

                    cheque_number
                        AS "chequeNumber",

                    issuing_bank
                        AS "issuingBank",

                    cheque_date
                        AS "chequeDate",

                    proof_original_name
                        AS "proofOriginalName",

                    rejection_reason
                        AS "rejectionReason",

                    created_at
                        AS "createdAt",

                    reviewed_at
                        AS "reviewedAt",

                    confirmed_at
                        AS "confirmedAt"

                FROM public.sales_bill_payment_proofs

                WHERE bill_id = ?

                ORDER BY
                    created_at DESC,
                    id DESC
                """,
                billId
            );

        // ==================================
        // EXISTING API RESPONSE
        // ==================================

        Map<String, Object> result =
            new LinkedHashMap<>();

        result.put(
            "billId",
            billId
        );

        result.put(
            "paymentMethod",

            bill.get("payment_method")
        );

        result.put(
            "totalAmount",
            total
        );

        result.put(
            "confirmedCash",
            cash
        );

        result.put(
            "confirmedNonCash",
            nonCash
        );

        result.put(
            "confirmedPaid",
            confirmedPaid
        );

        result.put(
            "remainingBalance",
            remainingBalance
        );

        result.put(
            "payments",
            records
        );

        return result;
    }

    // ==========================================
    // 5. SUBMIT BANK TRANSFER SLIP
    //
    // Existing method signature and
    // functionality preserved.
    //
    // The payment proof is initially recorded
    // with status PENDING_REVIEW.
    //
    // Admin approval remains under the
    // existing Admin payment service.
    // ==========================================

    @Transactional
    public Map<String, Object> submitBankSlip(
        String email,
        long billId,
        UUID receiptKey,
        BigDecimal amount,
        String transferReference,
        MultipartFile file
    ) {

        return submit(
            email,

            billId,

            receiptKey,

            amount,

            "BANK_TRANSFER",

            required(
                transferReference,
                "Transfer reference",
                150
            ),

            null,

            null,

            null,

            file
        );
    }

    // ==========================================
    // 6. SUBMIT CHEQUE PROOF
    //
    // Existing method signature preserved.
    //
    // Existing workflow:
    //
    // PENDING_REVIEW
    // APPROVED
    // CONFIRMED
    //
    // Cheque amount is counted as confirmed
    // payment only after CONFIRMED status.
    //
    // No physical cash collection is created.
    // ==========================================

    @Transactional
    public Map<String, Object> submitCheque(
        String email,
        long billId,
        UUID receiptKey,
        BigDecimal amount,
        String chequeNumber,
        String issuingBank,
        LocalDate chequeDate,
        MultipartFile file
    ) {

        if (chequeDate == null) {

            throw error(
                HttpStatus.BAD_REQUEST,
                "Cheque date is required"
            );
        }

        return submit(
            email,

            billId,

            receiptKey,

            amount,

            "CHEQUE",

            null,

            required(
                chequeNumber,
                "Cheque number",
                100
            ),

            required(
                issuingBank,
                "Issuing bank",
                150
            ),

            chequeDate,

            file
        );
    }

    // ==========================================
    // 7. SHARED NON-CASH PAYMENT SUBMISSION
    //
    // Used by:
    //
    // submitBankSlip()
    // submitCheque()
    //
    // Both public methods execute within
    // a database transaction.
    //
    // The original sales bill is locked
    // before checking confirmed payments
    // and existing active proofs.
    //
    // Existing full-invoice payment policy
    // remains unchanged.
    // ==========================================

    private Map<String, Object> submit(
        String email,
        long billId,
        UUID receiptKey,
        BigDecimal amount,
        String method,
        String transferReference,
        String chequeNumber,
        String issuingBank,
        LocalDate chequeDate,
        MultipartFile file
    ) {

        // ==================================
        // VALIDATE RECEIPT KEY
        // ==================================

        if (receiptKey == null) {

            throw error(
                HttpStatus.BAD_REQUEST,
                "Receipt key is required"
            );
        }

        // ==================================
        // AUTHENTICATED SALES MANAGER
        // ==================================

        long userId =
            salesUserId(email);

        // ==================================
        // LOCK ORIGINAL SALES BILL
        //
        // Prevent concurrent submissions
        // against the same invoice.
        // ==================================

        Map<String, Object> bill =
            ownedBill(
                userId,
                billId,
                true
            );

        String billMethod =
            String.valueOf(
                bill.get("payment_method")
            );

        // ==================================
        // VALIDATE SAVED PAYMENT METHOD
        //
        // Bank transfer proof cannot be
        // submitted for a cheque invoice.
        //
        // Cheque proof cannot be submitted
        // for a bank transfer invoice.
        //
        // CASH and CREDIT functionality
        // remains handled separately.
        // ==================================

        if (
            !method.equals(billMethod)
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "Payment method does not match " +
                "the saved invoice"
            );
        }

        // ==================================
        // VALIDATE ORIGINAL INVOICE TOTAL
        //
        // Existing business rule requires
        // bank transfers and cheques to cover
        // the complete invoice amount.
        // ==================================

        BigDecimal total =
            (BigDecimal) bill.get(
                "total_amount"
            );

        if (
            amount == null ||

            amount.compareTo(total) != 0
        ) {

            throw error(
                HttpStatus.BAD_REQUEST,

                "Payment amount must exactly " +
                "equal the full invoice amount"
            );
        }

        // ==================================
        // IDEMPOTENT PAYMENT RETRY
        //
        // Resolve previously submitted
        // receipt keys before reading the
        // uploaded file again.
        // ==================================

        List<Map<String, Object>> prior =
            findPaymentProof(
                receiptKey
            );

        if (prior.size() > 1) {

            throw error(
                HttpStatus.CONFLICT,

                "Duplicate payment receipt records " +
                "exist. Contact the Administrator."
            );
        }

        if (!prior.isEmpty()) {

            verifyPaymentProofRetry(
                prior.get(0),

                userId,

                billId,

                method,

                amount,

                transferReference,

                chequeNumber,

                issuingBank,

                chequeDate
            );

            return getBillPayments(
                email,
                billId
            );
        }

        // ==================================
        // CHECK EXISTING CONFIRMED PAYMENTS
        //
        // Existing full-invoice non-cash
        // payment policy remains unchanged.
        // ==================================

        BigDecimal cashPaid =
            confirmedCash(billId);

        BigDecimal nonCashPaid =
            confirmedNonCash(billId);

        if (
            cashPaid.signum() != 0 ||

            nonCashPaid.signum() != 0
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "Invoice already has " +
                "confirmed payments"
            );
        }

        // ==================================
        // PREVENT MULTIPLE ACTIVE PROOFS
        //
        // Active proof statuses:
        //
        // PENDING_REVIEW
        // APPROVED
        // CONFIRMED
        //
        // Rejected proofs do not prevent
        // submission of a new payment proof
        // with a new receipt key.
        // ==================================

        Long activeProofs =
            jdbc.queryForObject(
                """
                SELECT COUNT(*)

                FROM public.sales_bill_payment_proofs

                WHERE bill_id = ?

                  AND status IN (
                      'PENDING_REVIEW',
                      'APPROVED',
                      'CONFIRMED'
                  )
                """,
                Long.class,
                billId
            );

        if (
            activeProofs != null &&

            activeProofs > 0
        ) {

            throw error(
                HttpStatus.CONFLICT,

                "An active payment proof already " +
                "exists for this invoice"
            );
        }

        // ==================================
        // VALIDATE UPLOADED PROOF
        //
        // Existing file size, MIME type
        // and signature validation preserved.
        // ==================================

        byte[] bytes =
            validatedProof(file);

        String originalName =
            file.getOriginalFilename();

        if (
            originalName == null ||

            originalName.isBlank()
        ) {

            originalName = "proof";
        }

        originalName =
            originalName.replaceAll(
                "[\\r\\n\\t/\\\\]",
                "_"
            );

        if (
            originalName.length() > 255
        ) {

            originalName =
                originalName.substring(
                    0,
                    255
                );
        }

        // ==================================
        // SAVE PAYMENT PROOF
        //
        // Authoritative table:
        //
        // public.sales_bill_payment_proofs
        //
        // Every newly submitted bank slip
        // or cheque is initially:
        //
        // status = PENDING_REVIEW
        //
        // created_at = clock_timestamp()
        //
        // No physical cash collection is
        // created.
        //
        // No existing invoice amount or
        // creation timestamp is modified.
        // ==================================

        int inserted;

        try {

            inserted =
                jdbc.update(
                    """
                    INSERT INTO public.sales_bill_payment_proofs (

                        bill_id,

                        receipt_key,

                        method,

                        amount,

                        status,

                        transfer_reference,

                        cheque_number,

                        issuing_bank,

                        cheque_date,

                        proof_original_name,

                        proof_content_type,

                        proof_data,

                        submitted_by,

                        created_at

                    )

                    VALUES (

                        ?,

                        ?,

                        ?,

                        ?,

                        'PENDING_REVIEW',

                        ?,

                        ?,

                        ?,

                        ?,

                        ?,

                        ?,

                        ?,

                        ?,

                        clock_timestamp()

                    )
                    """,

                    billId,

                    receiptKey,

                    method,

                    total,

                    transferReference,

                    chequeNumber,

                    issuingBank,

                    chequeDate,

                    originalName,

                    file.getContentType(),

                    bytes,

                    userId
                );

        } catch (DuplicateKeyException ex) {

            // Do not continue executing SQL
            // after a PostgreSQL constraint
            // violation in this transaction.
            //
            // Throw a conflict so the current
            // transaction is rolled back.
            //
            // The client may retry the same
            // receipt key in a new request.

            throw error(
                HttpStatus.CONFLICT,

                "A conflicting payment proof " +
                "already exists. Refresh the " +
                "invoice payment details before " +
                "continuing."
            );
        }

        if (inserted != 1) {

            throw error(
                HttpStatus.CONFLICT,

                "Unable to save payment proof"
            );
        }

        // ==================================
        // PAYMENT STATUS REMAINS UNCONFIRMED
        //
        // Do not call refreshPaymentStatus()
        // merely because a bank slip or cheque
        // image has been submitted.
        //
        // Actual confirmation must occur
        // through the existing Admin payment
        // verification service.
        //
        // No physical cash collection is
        // created during this submission.
        // ==================================

        // ==================================
        // RETURN EXISTING PAYMENT RESPONSE
        //
        // Existing response fields preserved:
        //
        // billId
        // paymentMethod
        // totalAmount
        // confirmedCash
        // confirmedNonCash
        // confirmedPaid
        // remainingBalance
        // payments
        // ==================================

        return getBillPayments(
            email,
            billId
        );
    }
}