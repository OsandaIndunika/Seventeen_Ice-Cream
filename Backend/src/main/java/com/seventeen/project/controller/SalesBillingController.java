package com.seventeen.project.controller;

import com.seventeen.project.service.SalesBillingService;
import com.seventeen.project.service.SalesBillPaymentService;

import com.seventeen.project.service.SalesBillingService.CreateBillRequest;
import com.seventeen.project.service.SalesBillingService.CashReceiptRequest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.AnonymousAuthenticationToken;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/sales/bills")
@PreAuthorize(
    "hasAnyAuthority('ROLE_SALES_MANAGER', 'SALES_MANAGER')"
)
public class SalesBillingController {

    // ==========================================
    // EXISTING SERVICES
    // ==========================================

    private final SalesBillingService service;

    private final SalesBillPaymentService paymentService;

    // ==========================================
    // NEW: INVOICE HISTORY CONFIGURATION
    //
    // All business dates use Sri Lanka time.
    //
    // Pagination prevents retrieving every
    // historical invoice in a single request.
    //
    // Existing billing configuration remains
    // unchanged.
    // ==========================================

    private static final ZoneId BUSINESS_ZONE =
        ZoneId.of("Asia/Colombo");

    private static final int MAX_HISTORY_PAGE_SIZE =
        100;

    private static final int MAX_HISTORY_SEARCH_LENGTH =
        200;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // ==========================================

    public SalesBillingController(
        SalesBillingService service,
        SalesBillPaymentService paymentService
    ) {
        this.service = service;
        this.paymentService = paymentService;
    }

    // ==========================================
    // VALIDATE AUTHENTICATED SALES MANAGER
    //
    // The authenticated email is obtained
    // directly from Spring Security.
    //
    // Never accept the Sales Manager identity
    // from the frontend request body.
    //
    // Existing role authorization remains
    // unchanged.
    //
    // SalesBillingService and
    // SalesBillPaymentService continue
    // validating account permissions and
    // invoice ownership.
    // ==========================================

    private String authenticatedEmail(
        Authentication authentication
    ) {

        if (
            authentication == null ||
            !authentication.isAuthenticated() ||
            authentication instanceof AnonymousAuthenticationToken ||
            authentication.getName() == null ||
            authentication.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Please sign in again"
            );
        }

        return authentication.getName();
    }

    // ==========================================
    // PREVENT FINANCIAL RESPONSE CACHING
    //
    // Used by endpoints that return their
    // existing List or Map response directly.
    //
    // Ensures the frontend retrieves current:
    //
    // - Wholesale prices.
    // - Available vehicle stock.
    // - Invoice payment status.
    // - Confirmed cash payments.
    // - Outstanding credit balances.
    //
    // Prevents browsers and intermediary
    // caches from storing financial responses.
    //
    // Existing JSON response structures
    // remain unchanged.
    // ==========================================

    private void preventCaching(
        HttpServletResponse response
    ) {

        response.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate"
        );

        response.setHeader(
            "Pragma",
            "no-cache"
        );

        response.setDateHeader(
            "Expires",
            0
        );
    }

    // ==========================================
    // NEW: INVOICE HISTORY ERROR HELPER
    //
    // Used only by the new history endpoint.
    //
    // Existing validation and error handling
    // for other endpoints remain unchanged.
    // ==========================================

    private ResponseStatusException badHistoryRequest(
        String message
    ) {

        return new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            message
        );
    }

    // ==========================================
    // NEW: NORMALIZE HISTORY PAYMENT METHOD
    //
    // Supported values:
    //
    // ALL
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // ALL or an empty value means that no
    // payment method filter is applied.
    //
    // Return null when no filter is required.
    // ==========================================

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

            throw badHistoryRequest(
                "Invalid invoice payment method. " +
                "Allowed values are CASH, CREDIT, " +
                "BANK_TRANSFER and CHEQUE."
            );
        }

        return normalized;
    }

    // ==========================================
    // NEW: NORMALIZE HISTORY PAYMENT STATUS
    //
    // Existing database payment statuses:
    //
    // PENDING
    // PARTIAL
    // PAID
    //
    // PARTIALLY_PAID is accepted as a
    // frontend-compatible alias for PARTIAL.
    //
    // ALL or an empty value means that no
    // payment status filter is applied.
    //
    // Payment proof statuses are different:
    //
    // PENDING_REVIEW
    // APPROVED
    // CONFIRMED
    // REJECTED
    //
    // Those proof statuses are not used as
    // invoice payment status filters.
    // ==========================================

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
                "PENDING",
                "PARTIAL",
                "PAID"
            ).contains(normalized)
        ) {

            throw badHistoryRequest(
                "Invalid invoice payment status. " +
                "Allowed values are PENDING, " +
                "PARTIAL and PAID."
            );
        }

        return normalized;
    }

    // ==========================================
    // NEW: NORMALIZE INVOICE HISTORY SEARCH
    //
    // Search can be performed using:
    //
    // - Invoice number.
    // - Customer / shop name.
    // - Customer telephone number.
    // - Vehicle number.
    //
    // Examples:
    //
    // INV-20
    // 20
    // Galle Stores
    // 0771234567
    // LA-2099
    //
    // SQL parameter binding must be used
    // by SalesBillingService.
    //
    // Never concatenate this search value
    // directly into an SQL statement.
    // ==========================================

    private String normalizeHistorySearch(
        String value
    ) {

        if (
            value == null ||
            value.isBlank()
        ) {
            return null;
        }

        String normalized =
            value.trim();

        if (
            normalized.length() >
                MAX_HISTORY_SEARCH_LENGTH
        ) {

            throw badHistoryRequest(
                "Invoice search must not exceed " +
                MAX_HISTORY_SEARCH_LENGTH +
                " characters."
            );
        }

        return normalized;
    }

    // ==========================================
    // NEW: VALIDATE HISTORY DATE FILTERS
    //
    // Dates are optional.
    //
    // Without date filters, invoices from
    // all historical dates can be retrieved
    // through pagination.
    //
    // fromDate and toDate are inclusive
    // Sri Lanka business dates.
    //
    // SalesBillingService must convert these
    // dates into the correct timestamp bounds
    // using Asia/Colombo.
    //
    // For example:
    //
    // fromDate = 2026-12-01
    // toDate   = 2026-12-11
    //
    // The service should use:
    //
    // created_at >= start of December 1
    // created_at <  start of December 12
    //
    // This avoids losing invoices created
    // during the final day of the date range.
    // ==========================================

    private void validateHistoryDates(
        LocalDate fromDate,
        LocalDate toDate
    ) {

        LocalDate today =
            LocalDate.now(BUSINESS_ZONE);

        if (
            fromDate != null &&
            fromDate.isAfter(today)
        ) {

            throw badHistoryRequest(
                "Invoice history start date " +
                "cannot be in the future."
            );
        }

        if (
            toDate != null &&
            toDate.isAfter(today)
        ) {

            throw badHistoryRequest(
                "Invoice history end date " +
                "cannot be in the future."
            );
        }

        if (
            fromDate != null &&
            toDate != null &&
            fromDate.isAfter(toDate)
        ) {

            throw badHistoryRequest(
                "Start date cannot be after end date."
            );
        }
    }

    // ==========================================
    // NEW: VALIDATE HISTORY VEHICLE FILTER
    //
    // A null vehicleId means:
    //
    // All vehicles associated with invoices
    // belonging to the authenticated Sales
    // Manager.
    //
    // Historical invoice retrieval must not
    // be restricted to the currently active
    // vehicle session.
    //
    // Ownership validation remains mandatory
    // in SalesBillingService.
    //
    // A vehicle ID alone never grants access
    // to another Sales Manager's invoices.
    // ==========================================

    private void validateHistoryVehicleId(
        Long vehicleId
    ) {

        if (
            vehicleId != null &&
            vehicleId <= 0
        ) {

            throw badHistoryRequest(
                "Invalid vehicle ID."
            );
        }
    }

    // ==========================================
    // NEW: VALIDATE HISTORY PAGINATION
    //
    // Page numbers are zero-based.
    //
    // Default page = 0
    // Default size = 20
    // Maximum size = 100
    //
    // The service must calculate the offset
    // safely using long arithmetic.
    // ==========================================

    private void validateHistoryPagination(
        int page,
        int size
    ) {

        if (page < 0) {

            throw badHistoryRequest(
                "Page number must be zero or greater."
            );
        }

        if (
            size < 1 ||
            size > MAX_HISTORY_PAGE_SIZE
        ) {

            throw badHistoryRequest(
                "Page size must be between 1 and " +
                MAX_HISTORY_PAGE_SIZE + "."
            );
        }
    }

    // ==========================================
    // SECTION 1: SALES BILLING
    //
    // Existing billing functionality retained.
    //
    // Batch-aware validation, stock deduction,
    // and invoice traceability are implemented
    // in SalesBillingService.java.
    //
    // Production batch selection uses:
    //
    // - Batch stock ID
    // - Product ID
    // - Flavour
    // - Available batch quantity
    // - Available aggregate lorry quantity
    //
    // No batch approval-status field is
    // required by this controller.
    // ==========================================

    // ==========================================
    // 1. GET BILLABLE PRODUCTS
    //
    // GET /api/sales/bills/products
    //
    // Returns products from the Sales Manager's
    // currently selected lorry with:
    //
    // - Product ID
    // - Product name
    // - Size
    // - Flavour
    // - Available quantity
    // - Reserved quantity
    // - Admin-controlled wholesale unit price
    //
    // Current prices are retrieved from:
    //
    // public.wholesale_price_catalog
    //
    // Existing endpoint and JSON response
    // structure remain unchanged.
    // ==========================================

    @GetMapping("/products")
    public List<Map<String, Object>> products(
        Authentication authentication,
        HttpServletResponse response
    ) {

        preventCaching(response);

        return service.billableProducts(
            authenticatedEmail(authentication)
        );
    }

    // ==========================================
    // 2. CREATE BATCH-AWARE SALES BILL
    //
    // POST /api/sales/bills
    //
    // CreateBillRequest contains:
    //
    // receiptKey
    // customerName
    // customerPhone
    // paymentMethod
    // items[]
    //
    // Each item contains:
    //
    // productId
    // flavour
    // quantity
    // vehicleBatchStockId
    // expectedPrice (optional)
    //
    // Existing functionality:
    //
    // - Authenticated Sales Manager.
    // - Active lorry selection.
    // - Production batch validation.
    // - Aggregate stock validation.
    // - Reserved stock validation.
    // - Current wholesale prices.
    // - Expected price validation.
    // - Aggregate stock deduction.
    // - Batch-specific stock deduction.
    // - Invoice creation.
    // - Receipt-key retry protection.
    //
    // Supported payment methods:
    //
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // ==========================================
    // EXISTING INVOICE STORAGE
    // ==========================================
    //
    // The invoice is already saved in:
    //
    // public.sales_bills
    //
    // Invoice products are saved in:
    //
    // public.sales_bill_items
    //
    // Batch information is saved in:
    //
    // public.sales_bill_batch_allocations
    //
    // The new Invoice History endpoint
    // retrieves these existing records.
    //
    // No duplicate invoice storage table
    // is required.
    //
    // ==========================================
    // ADMIN SALES MONITORING INTEGRATION
    // ==========================================
    //
    // Successfully committed sales become
    // available through:
    //
    // public.v_admin_sales_transactions
    //
    // public.v_admin_daily_sales
    //
    // public.v_admin_vehicle_sales_summary
    //
    // Creating a sales invoice does NOT mean
    // that physical cash has been received.
    //
    // Physical cash must be recorded through
    // separate cash collection endpoints.
    //
    // Existing HTTP 201 CREATED response
    // remains unchanged.
    // ==========================================

    @PostMapping
    public ResponseEntity<Map<String, Object>> createBill(
        Authentication authentication,
        @RequestBody CreateBillRequest request
    ) {

        Map<String, Object> createdBill =
            service.createBill(
                authenticatedEmail(authentication),
                request
            );

        return ResponseEntity
            .status(HttpStatus.CREATED)
            .cacheControl(CacheControl.noStore())
            .body(createdBill);
    }

    // ==========================================
    // NEW: GET HISTORICAL SALES INVOICES
    //
    // GET /api/sales/bills/history
    //
    // ==========================================
    // PURPOSE
    // ==========================================
    //
    // Display all previously created direct
    // sales invoices belonging to the
    // authenticated Sales Manager.
    //
    // Unlike the Direct Payments endpoint,
    // this endpoint includes ALL supported
    // invoice payment methods.
    //
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // Both paid and outstanding invoices
    // remain available.
    //
    // ==========================================
    // OPTIONAL REQUEST PARAMETERS
    // ==========================================
    //
    // fromDate:
    //
    // Invoice creation start date.
    // Format: YYYY-MM-DD.
    //
    // toDate:
    //
    // Invoice creation end date.
    // Format: YYYY-MM-DD.
    //
    // vehicleId:
    //
    // Optional historical vehicle filter.
    //
    // paymentMethod:
    //
    // ALL
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // paymentStatus:
    //
    // ALL
    // PAID
    // PARTIAL
    // PARTIALLY_PAID
    // PENDING
    //
    // search:
    //
    // Invoice number, customer name,
    // telephone number or vehicle number.
    //
    // page:
    //
    // Zero-based page index.
    // Default: 0.
    //
    // size:
    //
    // Number of records per page.
    // Default: 20.
    // Maximum: 100.
    //
    // ==========================================
    // DATA SOURCES
    // ==========================================
    //
    // public.sales_bills
    //
    // public.delivery_vehicles
    //
    // public.sales_cash_collections
    //
    // public.sales_bill_payment_proofs
    //
    // public.app_users
    //
    // Detailed product and batch information
    // continues to use the existing endpoint:
    //
    // GET /api/sales/bills/{billId}
    //
    // ==========================================
    // SECURITY
    // ==========================================
    //
    // The authenticated Sales Manager email
    // is retrieved from Spring Security.
    //
    // Never accept the Sales Manager ID
    // or manager email from the frontend.
    //
    // The service must restrict results using:
    //
    // sales_bills.sales_representative_id
    //
    // Only the owner's invoices can be
    // included in content, total counts
    // and any summary amounts.
    //
    // Invoices from previous vehicle
    // sessions must remain accessible.
    //
    // Another manager's invoice must never
    // become accessible by changing the
    // vehicleId or search parameter.
    //
    // ==========================================
    // PAYMENT CALCULATION
    // ==========================================
    //
    // Original invoice totals remain unchanged.
    //
    // Confirmed physical cash:
    //
    // sales_cash_collections
    //
    // source_type = DIRECT_BILL
    // status = CONFIRMED
    //
    // Confirmed non-cash payments:
    //
    // sales_bill_payment_proofs
    //
    // method = BANK_TRANSFER or CHEQUE
    // status = CONFIRMED
    //
    // Pending bank slips and uncleared
    // cheques do not count as paid.
    //
    // Current remaining balance:
    //
    // totalAmount - confirmedPaid
    //
    // Financial values must come from the
    // backend database.
    //
    // ==========================================
    // RESPONSE CONTRACT
    // ==========================================
    //
    // {
    //     "content": [
    //         {
    //             "id": 20,
    //             "billId": 20,
    //             "invoiceNumber": "INV-20",
    //             "customerName": "...",
    //             "customerPhone": "...",
    //             "vehicleId": 1,
    //             "vehicleNumber": "...",
    //             "paymentMethod": "CASH",
    //             "paymentStatus": "PAID",
    //             "totalAmount": 3500.00,
    //             "confirmedCash": 3500.00,
    //             "confirmedNonCash": 0.00,
    //             "confirmedPaid": 3500.00,
    //             "remainingBalance": 0.00,
    //             "createdAt": "..."
    //         }
    //     ],
    //     "page": 0,
    //     "size": 20,
    //     "totalElements": 1,
    //     "totalPages": 1,
    //     "first": true,
    //     "last": true
    // }
    //
    // The values above are illustrative.
    //
    // Results should be ordered by:
    //
    // created_at DESC
    // id DESC
    //
    // No duplicate invoice rows.
    //
    // When there are no matching invoices,
    // return an empty content array with
    // appropriate pagination information.
    //
    // ==========================================
    // READ-ONLY OPERATION
    // ==========================================
    //
    // This endpoint must not:
    //
    // - Create another invoice.
    // - Modify historical invoice prices.
    // - Modify invoice quantities.
    // - Modify production batch allocations.
    // - Deduct vehicle stock again.
    // - Create another payment record.
    // - Confirm bank or cheque payments.
    // - Modify Admin sales monitoring records.
    //
    // The service method must be implemented
    // with @Transactional(readOnly = true).
    //
    // ==========================================
    // IMPORTANT
    // ==========================================
    //
    // SalesBillingService.java must implement:
    //
    // getInvoiceHistory(
    //     String email,
    //     LocalDate fromDate,
    //     LocalDate toDate,
    //     Long vehicleId,
    //     String paymentMethod,
    //     String paymentStatus,
    //     String search,
    //     int page,
    //     int size
    // )
    //
    // Return type:
    //
    // Map<String, Object>
    //
    // ==========================================

    @GetMapping("/history")
    public ResponseEntity<Map<String, Object>>
        getInvoiceHistory(

            Authentication authentication,

            @RequestParam(
                name = "fromDate",
                required = false
            )
            @DateTimeFormat(
                iso = DateTimeFormat.ISO.DATE
            )
            LocalDate fromDate,

            @RequestParam(
                name = "toDate",
                required = false
            )
            @DateTimeFormat(
                iso = DateTimeFormat.ISO.DATE
            )
            LocalDate toDate,

            @RequestParam(
                name = "vehicleId",
                required = false
            )
            Long vehicleId,

            @RequestParam(
                name = "paymentMethod",
                required = false
            )
            String paymentMethod,

            @RequestParam(
                name = "paymentStatus",
                required = false
            )
            String paymentStatus,

            @RequestParam(
                name = "search",
                required = false
            )
            String search,

            @RequestParam(
                name = "page",
                defaultValue = "0"
            )
            int page,

            @RequestParam(
                name = "size",
                defaultValue = "20"
            )
            int size

        ) {

        // ======================================
        // VALIDATE AUTHENTICATED MANAGER
        // ======================================

        String email =
            authenticatedEmail(authentication);

        // ======================================
        // VALIDATE DATE RANGE
        // ======================================

        validateHistoryDates(
            fromDate,
            toDate
        );

        // ======================================
        // VALIDATE OPTIONAL VEHICLE FILTER
        // ======================================

        validateHistoryVehicleId(
            vehicleId
        );

        // ======================================
        // VALIDATE PAGINATION
        // ======================================

        validateHistoryPagination(
            page,
            size
        );

        // ======================================
        // NORMALIZE PAYMENT METHOD
        // ======================================

        String normalizedPaymentMethod =
            normalizeHistoryPaymentMethod(
                paymentMethod
            );

        // ======================================
        // NORMALIZE PAYMENT STATUS
        // ======================================

        String normalizedPaymentStatus =
            normalizeHistoryPaymentStatus(
                paymentStatus
            );

        // ======================================
        // NORMALIZE SEARCH TEXT
        // ======================================

        String normalizedSearch =
            normalizeHistorySearch(
                search
            );

        // ======================================
        // RETRIEVE EXISTING SAVED INVOICES
        //
        // The service performs:
        //
        // - Enabled Sales Manager validation.
        // - Invoice ownership filtering.
        // - Historical date filtering.
        // - Optional vehicle filtering.
        // - Payment method filtering.
        // - Payment status filtering.
        // - Search filtering.
        // - Confirmed payment calculation.
        // - Pagination.
        //
        // No database modifications are made.
        // ======================================

        Map<String, Object> history =
            service.getInvoiceHistory(
                email,

                fromDate,

                toDate,

                vehicleId,

                normalizedPaymentMethod,

                normalizedPaymentStatus,

                normalizedSearch,

                page,

                size
            );

        // ======================================
        // RETURN CURRENT INVOICE HISTORY
        //
        // Prevent caching because payment
        // balances may change after subsequent
        // cash collections or Admin review.
        // ======================================

        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(history);
    }

    // ==========================================
    // 3. GET SALES CREDIT BALANCES
    //
    // GET /api/sales/bills/credit-balances
    //
    // Existing endpoint unchanged.
    //
    // Credit balances are calculated from
    // actual confirmed payment records.
    //
    // Confirmed physical cash:
    //
    // public.sales_cash_collections
    //
    // Confirmed non-cash payments:
    //
    // public.sales_bill_payment_proofs
    //
    // Pending bank transfers and uncleared
    // cheques are not counted as paid.
    //
    // Only invoices belonging to the
    // authenticated Sales Manager are returned.
    //
    // Existing JSON fields preserved.
    // ==========================================

    @GetMapping("/credit-balances")
    public ResponseEntity<List<Map<String, Object>>>
        getCreditBalances(
            Authentication authentication
        ) {

        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(
                service.getCreditBalances(
                    authenticatedEmail(authentication)
                )
            );
    }

    // ==========================================
    // 4. GET SPECIFIC SALES INVOICE
    //
    // GET /api/sales/bills/{billId}
    //
    // Existing endpoint unchanged.
    //
    // This endpoint is reused by the
    // new Invoice History section when
    // a Sales Manager selects View Invoice.
    //
    // Saved item details:
    //
    // - productId
    // - productName
    // - size
    // - flavour
    // - batchNumber
    // - vehicleBatchStockId
    // - quantity
    // - unitPrice
    // - lineTotal
    //
    // Existing financial response fields:
    //
    // - id
    // - invoiceNumber
    // - vehicleId
    // - vehicleNumber
    // - customerName
    // - customerPhone
    // - paymentMethod
    // - paymentStatus
    // - totalAmount
    // - confirmedCash
    // - confirmedNonCash
    // - confirmedPaid
    // - remainingBalance
    // - createdAt
    // - items
    //
    // Historical invoice prices and batch
    // numbers remain unchanged.
    //
    // Older invoices without batch records
    // remain accessible.
    //
    // Invoice ownership is verified by
    // SalesBillingService.
    //
    // The same saved invoice data can be
    // used to regenerate its PDF document.
    //
    // No new stock deduction occurs when
    // viewing or downloading an old invoice.
    //
    // The numeric path restriction prevents
    // conflicts with /history and other
    // named endpoints.
    // ==========================================

    @GetMapping("/{billId:[0-9]+}")
    public Map<String, Object> getBill(
        Authentication authentication,
        @PathVariable long billId,
        HttpServletResponse response
    ) {

        preventCaching(response);

        return service.billById(
            authenticatedEmail(authentication),
            billId
        );
    }

    // ==========================================
    // 5. RECORD CASH DURING BILLING
    //
    // POST /api/sales/bills/{billId}/cash
    //
    // Existing endpoint unchanged.
    //
    // Used after physical cash has actually
    // been received from the customer.
    //
    // Request fields:
    //
    // receiptKey - UUID
    // amount     - BigDecimal
    //
    // SalesBillingService validates:
    //
    // 1. Authenticated Sales Manager.
    // 2. Invoice ownership.
    // 3. Existing active vehicle restriction
    //    for CASH invoices.
    // 4. Positive collection amount.
    // 5. Maximum two decimal places.
    // 6. Remaining invoice balance.
    // 7. Receipt-key uniqueness.
    // 8. Existing receipt source type.
    // 9. Existing receipt confirmation status.
    //
    // ==========================================
    // ADMIN CASH MONITORING INTEGRATION
    // ==========================================
    //
    // Confirmed physical cash is saved in:
    //
    // public.sales_cash_collections
    //
    // source_type = DIRECT_BILL
    //
    // status = CONFIRMED
    //
    // collected_at = database recording time
    //
    // The confirmed payment is automatically
    // included after commit in:
    //
    // public.v_admin_cash_collections
    //
    // public.v_admin_daily_cash_collections
    //
    // public.v_admin_vehicle_sales_summary
    //
    // Original invoice amount and creation
    // date remain unchanged.
    //
    // A cash payment does not generate
    // another sales invoice.
    //
    // No additional stock deduction occurs.
    //
    // Existing response structure and
    // HTTP 200 OK status remain unchanged.
    // ==========================================

    @PostMapping("/{billId:[0-9]+}/cash")
    public Map<String, Object> receiveCash(
        Authentication authentication,
        @PathVariable long billId,
        @RequestBody CashReceiptRequest request,
        HttpServletResponse response
    ) {

        preventCaching(response);

        return service.receiveCash(
            authenticatedEmail(authentication),
            billId,
            request
        );
    }

    // ==========================================
    // 6. COLLECT OUTSTANDING CREDIT CASH
    //
    // POST /api/sales/bills/{billId}/collections
    //
    // Existing endpoint unchanged.
    //
    // Allows the Sales Manager to record cash
    // collected later for an outstanding
    // direct-sales CREDIT invoice.
    //
    // Request fields:
    //
    // receiptKey
    // amount
    //
    // Both immediate and subsequent cash
    // collections use the same transactional
    // SalesBillingService.receiveCash method.
    //
    // This preserves existing validation
    // and duplicate receipt protection.
    //
    // ==========================================
    // ADMIN SALES MONITORING INTEGRATION
    // ==========================================
    //
    // A subsequent credit collection:
    //
    // - Does not increase recorded sales.
    //
    // - Increases confirmed cash collections.
    //
    // - Reduces the remaining invoice balance.
    //
    // - Updates the invoice payment status.
    //
    // - Retains the original invoice date.
    //
    // - Uses the new cash collection date
    //   for daily and hourly cash reporting.
    //
    // - Retains the original invoice vehicle,
    //   following existing service behavior.
    //
    // Example:
    //
    // Original credit invoice = Rs. 5,000
    //
    // First cash collection = Rs. 2,000
    //
    // Subsequent collection = Rs. 1,000
    //
    // Recorded sales = Rs. 5,000
    //
    // Confirmed cash = Rs. 3,000
    //
    // Remaining balance = Rs. 2,000
    //
    // Payment status = PARTIAL
    //
    // No duplicate sales records are created.
    // ==========================================

    @PostMapping("/{billId:[0-9]+}/collections")
    public Map<String, Object> collectCreditCash(
        Authentication authentication,
        @PathVariable long billId,
        @RequestBody CashReceiptRequest request,
        HttpServletResponse response
    ) {

        preventCaching(response);

        return service.receiveCash(
            authenticatedEmail(authentication),
            billId,
            request
        );
    }

    // ==========================================
    // SECTION 2: COMPANY BANK DETAILS
    // ==========================================

    // ==========================================
    // 7. GET COMPANY BANK DETAILS
    //
    // GET /api/sales/bills/company-bank-details
    //
    // Existing endpoint unchanged.
    //
    // Details come from the backend service.
    //
    // Returns:
    //
    // - Company account name
    // - Bank name
    // - Branch
    // - Account number
    // - Cheque payee name
    //
    // Never expose bank login credentials.
    //
    // Existing no-store cache policy
    // remains unchanged.
    // ==========================================

    @GetMapping("/company-bank-details")
    public ResponseEntity<Map<String, Object>>
        companyBankDetails(
            Authentication authentication
        ) {

        Map<String, Object> details =
            paymentService.getCompanyBankDetails(
                authenticatedEmail(authentication)
            );

        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(details);
    }

    // ==========================================
    // SECTION 3: PAYMENT INFORMATION
    // ==========================================

    // ==========================================
    // EXISTING: GET ALL DIRECT PAYMENT INVOICES
    //
    // GET /api/sales/bills/direct-invoices
    //
    // IMPORTANT:
    //
    // This is the previously implemented
    // Direct Payments invoice listing.
    //
    // Do not replace this endpoint with
    // the new Invoice History endpoint.
    //
    // Both endpoints serve different purposes.
    //
    // ==========================================
    // DIRECT PAYMENTS
    // ==========================================
    //
    // The Direct Payments section uses this
    // endpoint to automatically display
    // eligible bank transfer and cheque
    // invoices.
    //
    // The existing service remains responsible
    // for its established eligibility rules.
    //
    // Existing confirmed payments, rejected
    // payment proofs and historical eligible
    // invoices remain accessible according
    // to that service's current implementation.
    //
    // ==========================================
    // INVOICE HISTORY
    // ==========================================
    //
    // The new Invoice History section uses:
    //
    // GET /api/sales/bills/history
    //
    // Includes:
    //
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // Existing Direct Payments behavior
    // remains unchanged.
    //
    // ==========================================
    // SECURITY
    // ==========================================
    //
    // Only authenticated Sales Managers
    // may access their own invoice records.
    //
    // Identity is obtained from
    // Spring Security.
    //
    // Existing SalesBillPaymentService
    // ownership validation is preserved.
    //
    // ==========================================
    // EXISTING RESPONSE FIELDS
    // ==========================================
    //
    // - id
    // - invoiceNumber
    // - customerName
    // - customerPhone
    // - vehicleId
    // - vehicleNumber
    // - paymentMethod
    // - paymentStatus
    // - totalAmount
    // - confirmedCash
    // - confirmedNonCash
    // - confirmedPaid
    // - remainingBalance
    // - proofStatus
    // - createdAt
    //
    // No uploaded evidence bytes.
    //
    // No internal evidence storage paths.
    //
    // ==========================================
    // READ-ONLY OPERATION
    // ==========================================
    //
    // This endpoint does not:
    //
    // - Create invoices.
    // - Modify historical invoices.
    // - Deduct stock.
    // - Confirm bank transfers.
    // - Confirm cheque clearance.
    // - Create physical cash collections.
    // - Modify wholesale payments.
    //
    // Existing Admin verification rules
    // remain completely unchanged.
    //
    // ==========================================
    // FRONTEND INTEGRATION
    // ==========================================
    //
    // DirectSalesInvoiceTable.jsx
    //
    // SalesManagerDashboard.jsx
    //
    // salesBillingApi.getDirectPaymentInvoices()
    //
    // Existing functionality retained.
    // ==========================================

    @GetMapping("/direct-invoices")
    public ResponseEntity<List<Map<String, Object>>>
        getDirectPaymentInvoices(
            Authentication authentication
        ) {

        String email =
            authenticatedEmail(authentication);

        List<Map<String, Object>> invoices =
            paymentService.listDirectPaymentInvoices(
                email
            );

        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(invoices);
    }

    // ==========================================
    // 8. GET DIRECT SALES PAYMENT DETAILS
    //
    // GET /api/sales/bills/{billId}/payments
    //
    // Existing endpoint unchanged.
    //
    // Returns:
    //
    // - Invoice ID
    // - Invoice total
    // - Payment method
    // - Confirmed payment amount
    // - Remaining balance
    // - Bank / Cheque evidence status
    // - Admin review information
    //
    // Does not expose uploaded image bytes.
    //
    // SalesBillPaymentService verifies that
    // the authenticated Sales Manager owns
    // the requested invoice.
    //
    // Confirmed bank transfers and cheques
    // are treated as non-cash payments.
    //
    // These payments must not increase the
    // physical cash collection totals shown
    // in the Admin Sales Monitoring dashboard.
    //
    // Existing response fields preserved.
    //
    // This endpoint can also be reused by
    // Invoice History to retrieve the latest
    // payment summary for a saved invoice.
    //
    // It provides payment totals and existing
    // non-cash proof records. A detailed cash
    // receipt timeline would require separate
    // service support.
    // ==========================================

    @GetMapping("/{billId:[0-9]+}/payments")
    public ResponseEntity<Map<String, Object>>
        getBillPayments(
            Authentication authentication,
            @PathVariable long billId
        ) {

        Map<String, Object> payments =
            paymentService.getBillPayments(
                authenticatedEmail(authentication),
                billId
            );

        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(payments);
    }

    // ==========================================
    // SECTION 4: BANK TRANSFER
    // ==========================================

    // ==========================================
    // 9. SUBMIT BANK TRANSFER SLIP
    //
    // POST /api/sales/bills/{billId}/bank-slip
    //
    // Content-Type: multipart/form-data
    //
    // Existing form fields:
    //
    // receiptKey
    // amount
    // transferReference
    // file
    //
    // Existing endpoint unchanged.
    //
    // The bank transfer must equal the
    // complete invoice amount according to
    // existing payment service rules.
    //
    // Upload status: PENDING_REVIEW
    //
    // Only Admin verification of an actual
    // bank deposit can confirm payment.
    //
    // ==========================================
    // ADMIN SALES MONITORING INTEGRATION
    // ==========================================
    //
    // Uploading a bank transfer slip:
    //
    // - Does not create another sales invoice.
    //
    // - Does not increase physical cash.
    //
    // - Does not automatically confirm payment.
    //
    // - Does not modify original sales totals.
    //
    // - Preserves existing Admin review.
    //
    // After authorized payment confirmation,
    // the invoice payment status can be
    // updated through the existing payment
    // verification service.
    //
    // Existing HTTP 201 CREATED response
    // remains unchanged.
    // ==========================================

    @PostMapping(
        value = "/{billId:[0-9]+}/bank-slip",
        consumes = "multipart/form-data"
    )
    public ResponseEntity<Map<String, Object>>
        submitBankSlip(

            Authentication authentication,

            @PathVariable long billId,

            @RequestParam("receiptKey")
            UUID receiptKey,

            @RequestParam("amount")
            BigDecimal amount,

            @RequestParam("transferReference")
            String transferReference,

            @RequestParam("file")
            MultipartFile file

        ) {

        Map<String, Object> result =
            paymentService.submitBankSlip(
                authenticatedEmail(authentication),
                billId,
                receiptKey,
                amount,
                transferReference,
                file
            );

        return ResponseEntity
            .status(HttpStatus.CREATED)
            .cacheControl(CacheControl.noStore())
            .body(result);
    }

    // ==========================================
    // SECTION 5: CHEQUE PAYMENTS
    // ==========================================

    // ==========================================
    // 10. SUBMIT CHEQUE PHOTOGRAPH
    //
    // POST /api/sales/bills/{billId}/cheque
    //
    // Content-Type: multipart/form-data
    //
    // Existing form fields:
    //
    // receiptKey
    // amount
    // chequeNumber
    // issuingBank
    // chequeDate
    // file
    //
    // Existing endpoint unchanged.
    //
    // Cheque amount must equal the complete
    // invoice total according to existing
    // payment service rules.
    //
    // Existing status progression:
    //
    // PENDING_REVIEW
    // APPROVED
    // CONFIRMED
    //
    // Only bank-cleared and CONFIRMED
    // cheques count as paid.
    //
    // These are payment statuses, not
    // production batch statuses.
    //
    // ==========================================
    // ADMIN SALES MONITORING INTEGRATION
    // ==========================================
    //
    // Uploading a cheque photograph:
    //
    // - Does not generate another invoice.
    //
    // - Does not increase recorded sales.
    //
    // - Does not increase physical cash.
    //
    // - Does not automatically mark the
    //   original invoice as PAID.
    //
    // Existing Admin cheque verification
    // and bank clearance remain unchanged.
    //
    // Existing HTTP 201 CREATED response
    // and JSON response fields preserved.
    // ==========================================

    @PostMapping(
        value = "/{billId:[0-9]+}/cheque",
        consumes = "multipart/form-data"
    )
    public ResponseEntity<Map<String, Object>>
        submitCheque(

            Authentication authentication,

            @PathVariable long billId,

            @RequestParam("receiptKey")
            UUID receiptKey,

            @RequestParam("amount")
            BigDecimal amount,

            @RequestParam("chequeNumber")
            String chequeNumber,

            @RequestParam("issuingBank")
            String issuingBank,

            @RequestParam("chequeDate")
            LocalDate chequeDate,

            @RequestParam("file")
            MultipartFile file

        ) {

        Map<String, Object> result =
            paymentService.submitCheque(
                authenticatedEmail(authentication),
                billId,
                receiptKey,
                amount,
                chequeNumber,
                issuingBank,
                chequeDate,
                file
            );

        return ResponseEntity
            .status(HttpStatus.CREATED)
            .cacheControl(CacheControl.noStore())
            .body(result);
    }
}