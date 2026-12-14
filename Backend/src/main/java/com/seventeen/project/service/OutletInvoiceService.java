package com.seventeen.project.service;

import com.seventeen.project.dto.OutletInvoiceDto.InvoiceHeader;
import com.seventeen.project.dto.OutletInvoiceDto.InvoiceHistoryResponse;
import com.seventeen.project.dto.OutletInvoiceDto.InvoiceDetailsResponse;
import com.seventeen.project.dto.OutletInvoiceDto.PackagedItem;
import com.seventeen.project.dto.OutletInvoiceDto.ServingItem;

import com.seventeen.project.repository.OutletInvoiceRepository;
import com.seventeen.project.repository.OutletInvoiceRepository.OutletManagerUser;

import org.springframework.http.HttpStatus;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.stereotype.Service;

import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;

import java.security.Principal;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import java.time.temporal.ChronoUnit;

import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@PreAuthorize("hasRole('OUTLET_MANAGER')")
@Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
)
public class OutletInvoiceService {

    private final OutletInvoiceRepository repository;

    public OutletInvoiceService(
            OutletInvoiceRepository repository
    ) {
        this.repository = repository;
    }

    // =====================================================
    // CONFIGURATION
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final int DEFAULT_PAGE = 0;

    private static final int DEFAULT_PAGE_SIZE = 20;

    private static final int MAX_PAGE_SIZE = 100;

    private static final int MAX_REPORTING_DAYS = 366;

    private static final int MAX_SEARCH_LENGTH = 50;

    private static final String PAYMENT_CASH =
            "CASH";

    private static final String PAYMENT_PAID =
            "PAID";

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    // =====================================================
    // ERROR HELPERS
    // =====================================================

    private ResponseStatusException badRequest(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException unauthorized(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                message
        );
    }

    private ResponseStatusException forbidden(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.FORBIDDEN,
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

    private ResponseStatusException internalError(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                message
        );
    }

    // =====================================================
    // RESOLVE AUTHENTICATED OUTLET MANAGER
    //
    // The manager email must originate from the
    // authenticated JWT principal.
    //
    // Never trust an arbitrary email or manager ID
    // supplied through the HTTP request body.
    //
    // No active work shift is required to view
    // historical invoices.
    // =====================================================

    private OutletManagerUser requireOutletManager(
            String email
    ) {

        Authentication authentication =
                SecurityContextHolder
                        .getContext()
                        .getAuthentication();

        if (
                authentication == null ||
                !authentication.isAuthenticated()
        ) {

            throw unauthorized(
                    "Authentication is required."
            );
        }

        boolean hasOutletManagerRole =
                authentication
                        .getAuthorities()
                        .stream()
                        .anyMatch(
                                authority ->
                                        "ROLE_OUTLET_MANAGER"
                                                .equals(
                                                        authority
                                                                .getAuthority()
                                                )
                        );

        if (!hasOutletManagerRole) {

            throw forbidden(
                    "Outlet Manager permission is required."
            );
        }

        if (
                email == null ||
                email.isBlank()
        ) {

            throw unauthorized(
                    "Authenticated Outlet Manager "
                            + "information is unavailable."
            );
        }

        String authenticatedEmail =
                authentication.getName();

        if (
                authenticatedEmail == null ||
                authenticatedEmail.isBlank()
        ) {

            throw unauthorized(
                    "Authenticated account is unavailable."
            );
        }

        String normalizedEmail =
                email.trim()
                        .toLowerCase(Locale.ROOT);

        String normalizedAuthenticatedEmail =
                authenticatedEmail.trim()
                        .toLowerCase(Locale.ROOT);

        if (
                !normalizedEmail.equals(
                        normalizedAuthenticatedEmail
                )
        ) {

            throw forbidden(
                    "Invoice access must use the "
                            + "authenticated Outlet Manager account."
            );
        }

        OutletManagerUser manager =
                repository
                        .findOutletManagerByEmail(
                                normalizedAuthenticatedEmail
                        )
                        .orElseThrow(
                                () -> forbidden(
                                        "An enabled Outlet Manager "
                                                + "account is required."
                                )
                        );

        if (
                manager.id() == null ||
                manager.id() <= 0
        ) {

            throw internalError(
                    "Invalid Outlet Manager account information."
            );
        }

        return manager;
    }

    // =====================================================
    // GET EMAIL FROM JWT PRINCIPAL
    // =====================================================

    private String requirePrincipalEmail(
            Principal principal
    ) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw unauthorized(
                    "Please sign in again."
            );
        }

        return principal.getName();
    }

    // =====================================================
    // CURRENT FACTORY BUSINESS DATE
    //
    // Uses the authoritative database clock.
    // =====================================================

    private LocalDate currentBusinessDate() {

        LocalDate date =
                repository.getCurrentBusinessDate();

        if (date == null) {

            throw internalError(
                    "Unable to determine the current "
                            + "factory business date."
            );
        }

        return date;
    }

    // =====================================================
    // GENERATED TIMESTAMP
    //
    // Convert the original database timestamp to
    // Sri Lankan local time without changing the instant.
    // =====================================================

    private OffsetDateTime generatedAt() {

        OffsetDateTime timestamp =
                repository.getGeneratedAt();

        if (timestamp == null) {

            throw internalError(
                    "Unable to determine the report timestamp."
            );
        }

        return timestamp
                .atZoneSameInstant(FACTORY_ZONE)
                .toOffsetDateTime();
    }

    // =====================================================
    // INTERNAL DATE RANGE
    // =====================================================

    private record InvoiceDateRange(
            LocalDate fromDate,
            LocalDate toDate
    ) {
    }

    // =====================================================
    // RESOLVE AND VALIDATE REPORTING DATES
    //
    // No dates:
    //
    // Use today's factory business date.
    //
    // Only one date:
    //
    // Use that individual business date.
    //
    // Both dates:
    //
    // Use the selected inclusive historical range.
    //
    // Future dates are not permitted.
    //
    // Maximum reporting range: 366 days.
    // =====================================================

    private InvoiceDateRange resolveDateRange(
            LocalDate requestedFromDate,
            LocalDate requestedToDate
    ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate fromDate;

        LocalDate toDate;

        if (
                requestedFromDate == null &&
                requestedToDate == null
        ) {

            fromDate = today;

            toDate = today;

        } else if (
                requestedFromDate == null
        ) {

            fromDate = requestedToDate;

            toDate = requestedToDate;

        } else if (
                requestedToDate == null
        ) {

            fromDate = requestedFromDate;

            toDate = requestedFromDate;

        } else {

            fromDate = requestedFromDate;

            toDate = requestedToDate;
        }

        if (
                fromDate.isAfter(toDate)
        ) {

            throw badRequest(
                    "From Date cannot be after To Date."
            );
        }

        if (
                fromDate.isAfter(today) ||
                toDate.isAfter(today)
        ) {

            throw badRequest(
                    "Future invoice reporting dates "
                            + "are not allowed."
            );
        }

        long inclusiveDays =
                ChronoUnit.DAYS.between(
                        fromDate,
                        toDate
                ) + 1;

        if (
                inclusiveDays < 1 ||
                inclusiveDays > MAX_REPORTING_DAYS
        ) {

            throw badRequest(
                    "The selected invoice reporting period "
                            + "cannot exceed 366 days."
            );
        }

        return new InvoiceDateRange(
                fromDate,
                toDate
        );
    }

    // =====================================================
    // VALIDATE PAGE NUMBER
    // =====================================================

    private int resolvePage(
            Integer requestedPage
    ) {

        int page =
                requestedPage == null
                        ? DEFAULT_PAGE
                        : requestedPage;

        if (page < 0) {

            throw badRequest(
                    "Page number cannot be negative."
            );
        }

        return page;
    }

    // =====================================================
    // VALIDATE PAGE SIZE
    // =====================================================

    private int resolvePageSize(
            Integer requestedSize
    ) {

        int size =
                requestedSize == null
                        ? DEFAULT_PAGE_SIZE
                        : requestedSize;

        if (
                size < 1 ||
                size > MAX_PAGE_SIZE
        ) {

            throw badRequest(
                    "Page size must be between 1 and "
                            + MAX_PAGE_SIZE
                            + "."
            );
        }

        return size;
    }

    // =====================================================
    // RESOLVE INVOICE NUMBER SEARCH
    //
    // Supported search formats:
    //
    // 9
    // #9
    // 000009
    // OUT-000009
    // out-000009
    //
    // The resulting search always uses the actual
    // saved sale ID.
    //
    // No dynamic user-supplied SQL.
    // =====================================================

    private Long resolveInvoiceSearch(
            String requestedInvoiceNumber
    ) {

        if (
                requestedInvoiceNumber == null ||
                requestedInvoiceNumber.isBlank()
        ) {

            return null;
        }

        String value =
                requestedInvoiceNumber
                        .trim()
                        .toUpperCase(Locale.ROOT);

        if (
                value.length() > MAX_SEARCH_LENGTH
        ) {

            throw badRequest(
                    "Invoice number search is too long."
            );
        }

        if (value.startsWith("OUT-")) {

            value = value.substring(4);

        } else if (value.startsWith("#")) {

            value = value.substring(1);
        }

        if (!value.matches("[0-9]+")) {

            throw badRequest(
                    "Enter a valid invoice number, "
                            + "for example OUT-000009 or 9."
            );
        }

        try {

            long saleId =
                    Long.parseLong(value);

            if (saleId <= 0) {

                throw badRequest(
                        "Invoice number must be greater than zero."
                );
            }

            return saleId;

        } catch (NumberFormatException ex) {

            throw badRequest(
                    "The supplied invoice number is invalid."
            );
        }
    }

    // =====================================================
    // VALIDATE INVOICE ID
    // =====================================================

    private void validateSaleId(
            Long saleId
    ) {

        if (
                saleId == null ||
                saleId <= 0
        ) {

            throw badRequest(
                    "A valid outlet invoice ID is required."
            );
        }
    }

    // =====================================================
    // VALIDATE SAVED MONEY VALUE
    //
    // Missing or negative invoice values must not
    // silently become zero.
    //
    // Financial calculations use BigDecimal.
    // =====================================================

    private BigDecimal requireMoney(
            BigDecimal value,
            String fieldName
    ) {

        if (
                value == null ||
                value.compareTo(ZERO) < 0
        ) {

            throw internalError(
                    "Invalid saved invoice "
                            + fieldName
                            + "."
            );
        }

        return value;
    }

    // =====================================================
    // VALIDATE INVOICE HEADER
    //
    // Cash-only paid outlet invoices are supported.
    //
    // Card and cheque records are not returned by
    // this invoice history module.
    // =====================================================

    private void validateInvoiceHeader(
            InvoiceHeader invoice,
            Long managerUserId
    ) {

        if (invoice == null) {

            throw internalError(
                    "Saved invoice information is unavailable."
            );
        }

        if (
                invoice.saleId() == null ||
                invoice.saleId() <= 0
        ) {

            throw internalError(
                    "Saved invoice contains an invalid ID."
            );
        }

        if (
                !Objects.equals(
                        managerUserId,
                        invoice.managerUserId()
                )
        ) {

            throw notFound(
                    "The requested outlet invoice was not found."
            );
        }

        if (
                !PAYMENT_CASH.equals(
                        invoice.paymentMethod()
                ) ||
                !PAYMENT_PAID.equals(
                        invoice.paymentStatus()
                )
        ) {

            throw notFound(
                    "The requested paid cash invoice "
                            + "was not found."
            );
        }

        requireMoney(
                invoice.totalAmount(),
                "total amount"
        );

        if (
                invoice.businessDate() == null ||
                invoice.createdAt() == null
        ) {

            throw internalError(
                    "Saved invoice timestamp is unavailable."
            );
        }
    }

    // =====================================================
    // VALIDATE REPOSITORY LIST
    // =====================================================

    private <T> List<T> requireList(
            List<T> rows,
            String fieldName
    ) {

        if (rows == null) {

            throw internalError(
                    fieldName + " could not be retrieved."
            );
        }

        if (
                rows.stream()
                        .anyMatch(Objects::isNull)
        ) {

            throw internalError(
                    fieldName + " contains invalid records."
            );
        }

        return List.copyOf(rows);
    }

    // =====================================================
    // CALCULATE TOTAL PAGES
    //
    // Avoid floating-point pagination calculations.
    // =====================================================

    private long calculateTotalPages(
            long totalElements,
            int size
    ) {

        if (totalElements < 0) {

            throw internalError(
                    "Invalid invoice history count."
            );
        }

        if (totalElements == 0) {

            return 0L;
        }

        return (
                (totalElements - 1) / size
        ) + 1;
    }

    // =====================================================
    // PUBLIC: GET INVOICE HISTORY
    //
    // Supports:
    //
    // GET /api/outlet/pos/invoices
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    // invoiceNumber
    // page
    // size
    //
    // Only authenticated Outlet Manager invoices
    // are returned.
    //
    // No active work shift is required.
    // =====================================================

    public InvoiceHistoryResponse getInvoiceHistory(
            String managerEmail,
            LocalDate requestedFromDate,
            LocalDate requestedToDate,
            String requestedInvoiceNumber,
            Integer requestedPage,
            Integer requestedSize
    ) {

        // ===============================================
        // AUTHENTICATE OUTLET MANAGER
        // ===============================================

        OutletManagerUser manager =
                requireOutletManager(
                        managerEmail
                );

        // ===============================================
        // VALIDATE REPORTING PERIOD
        // ===============================================

        InvoiceDateRange range =
                resolveDateRange(
                        requestedFromDate,
                        requestedToDate
                );

        // ===============================================
        // VALIDATE SEARCH AND PAGINATION
        // ===============================================

        Long searchedSaleId =
                resolveInvoiceSearch(
                        requestedInvoiceNumber
                );

        int page =
                resolvePage(
                        requestedPage
                );

        int size =
                resolvePageSize(
                        requestedSize
                );

        // ===============================================
        // COUNT MATCHING SAVED INVOICES
        // ===============================================

        long totalElements =
                repository.countInvoices(
                        manager.id(),
                        range.fromDate(),
                        range.toDate(),
                        searchedSaleId
                );

        long totalPages =
                calculateTotalPages(
                        totalElements,
                        size
                );

        // ===============================================
        // RETRIEVE ACTUAL SAVED INVOICE HEADERS
        // ===============================================

        List<InvoiceHeader> invoices =
                requireList(
                        repository.findInvoices(
                                manager.id(),
                                range.fromDate(),
                                range.toDate(),
                                searchedSaleId,
                                page,
                                size
                        ),
                        "Outlet invoice history"
                );

        if (
                invoices.size() > size
        ) {

            throw internalError(
                    "Invoice history returned more records "
                            + "than the requested page size."
            );
        }

        // ===============================================
        // VALIDATE EVERY RETURNED INVOICE
        // ===============================================

        for (InvoiceHeader invoice : invoices) {

            validateInvoiceHeader(
                    invoice,
                    manager.id()
            );

            if (
                    invoice.businessDate()
                            .isBefore(range.fromDate()) ||

                    invoice.businessDate()
                            .isAfter(range.toDate())
            ) {

                throw internalError(
                        "Invoice history contains a record "
                                + "outside the reporting period."
                );
            }

            if (
                    searchedSaleId != null &&
                    !Objects.equals(
                            searchedSaleId,
                            invoice.saleId()
                    )
            ) {

                throw internalError(
                        "Invoice search returned an "
                                + "unexpected record."
                );
            }
        }

        // ===============================================
        // PAGINATION INFORMATION
        // ===============================================

        boolean hasPrevious =
                totalElements > 0 &&
                page > 0;

        boolean hasNext =
                ((long) page + 1L) < totalPages;

        // ===============================================
        // RESPONSE
        // ===============================================

        return new InvoiceHistoryResponse(

                manager.id(),

                manager.fullName(),

                range.fromDate(),

                range.toDate(),

                FACTORY_ZONE.getId(),

                generatedAt(),

                searchedSaleId == null
                        ? null
                        : OutletInvoiceRepository
                                .formatInvoiceNumber(
                                        searchedSaleId
                                ),

                page,

                size,

                totalElements,

                totalPages,

                hasPrevious,

                hasNext,

                invoices
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED INVOICE HISTORY
    //
    // Convenience method for OutletPosController.java.
    // =====================================================

    public InvoiceHistoryResponse getInvoiceHistory(
            Principal principal,
            LocalDate fromDate,
            LocalDate toDate,
            String invoiceNumber,
            Integer page,
            Integer size
    ) {

        return getInvoiceHistory(

                requirePrincipalEmail(principal),

                fromDate,

                toDate,

                invoiceNumber,

                page,

                size
        );
    }

    // =====================================================
    // VALIDATE PACKAGED PRODUCT ITEM
    // =====================================================

    private void validatePackagedItem(
            PackagedItem item,
            Long saleId
    ) {

        if (
                item.id() == null ||
                item.id() <= 0
        ) {

            throw internalError(
                    "Saved packaged item contains "
                            + "an invalid record ID."
            );
        }

        if (
                !Objects.equals(
                        saleId,
                        item.saleId()
                )
        ) {

            throw internalError(
                    "Packaged item belongs to another invoice."
            );
        }

        if (item.quantity() <= 0) {

            throw internalError(
                    "Saved packaged product quantity is invalid."
            );
        }

        if (
                item.productId() == null ||
                item.productId().isBlank() ||
                item.productName() == null ||
                item.productName().isBlank() ||
                item.flavour() == null ||
                item.flavour().isBlank()
        ) {

            throw internalError(
                    "Saved packaged product information "
                            + "is incomplete."
            );
        }

        requireMoney(
                item.unitPrice(),
                "packaged product unit price"
        );

        requireMoney(
                item.lineTotal(),
                "packaged product line total"
        );

        // productSize may legitimately be NULL
        // in older saved invoice records.
        //
        // Preserve the original stored value.
    }

    // =====================================================
    // VALIDATE SERVING ITEM
    // =====================================================

    private void validateServingItem(
            ServingItem item,
            Long saleId
    ) {

        if (
                item.id() == null ||
                item.id() <= 0
        ) {

            throw internalError(
                    "Saved serving item contains "
                            + "an invalid record ID."
            );
        }

        if (
                !Objects.equals(
                        saleId,
                        item.saleId()
                )
        ) {

            throw internalError(
                    "Serving item belongs to another invoice."
            );
        }

        if (
                item.servingOptionId() == null ||
                item.servingOptionId() <= 0
        ) {

            throw internalError(
                    "Saved serving option ID is invalid."
            );
        }

        if (item.quantity() <= 0) {

            throw internalError(
                    "Saved serving item quantity is invalid."
            );
        }

        if (item.scoopCount() <= 0) {

            throw internalError(
                    "Saved serving scoop count is invalid."
            );
        }

        if (
                item.itemName() == null ||
                item.itemName().isBlank() ||
                item.cornType() == null ||
                item.cornType().isBlank()
        ) {

            throw internalError(
                    "Saved serving item information "
                            + "is incomplete."
            );
        }

        if (
                item.flavours() == null ||
                item.flavours().isEmpty()
        ) {

            throw internalError(
                    "Saved serving item flavours "
                            + "are unavailable."
            );
        }

        for (
                String flavour : item.flavours()
        ) {

            if (
                    flavour == null ||
                    flavour.isBlank()
            ) {

                throw internalError(
                        "Saved serving item contains "
                                + "an invalid flavour."
                );
            }
        }

        requireMoney(
                item.unitPrice(),
                "serving item unit price"
        );

        requireMoney(
                item.lineTotal(),
                "serving item line total"
        );
    }

    // =====================================================
    // INTERNAL INVOICE TOTALS
    //
    // These amounts are calculated only for displaying
    // and verifying the saved invoice.
    //
    // No existing invoice amount is updated.
    // =====================================================

    private record InvoiceTotals(

            BigDecimal packagedSubtotal,

            BigDecimal servingSubtotal,

            BigDecimal calculatedTotal,

            BigDecimal recordedTotal,

            BigDecimal reconciliationDifference,

            long packagedQuantity,

            long servingQuantity,

            long totalQuantity,

            boolean lineTotalsMatch,

            boolean totalsMatch

    ) {
    }

    // =====================================================
    // CALCULATE AND RECONCILE SAVED INVOICE TOTALS
    //
    // Example using actual outlet bill #9:
    //
    // Packaged product:
    //
    // 2 x 550 = 1100
    //
    // Serving items:
    //
    // 5 x 100 = 500
    // 4 x 250 = 1000
    //
    // Packaged subtotal = 1100
    //
    // Serving subtotal = 1500
    //
    // Calculated total = 2600
    //
    // Recorded invoice total = 2600
    //
    // Reconciliation difference = 0
    //
    // Total quantity = 11
    // =====================================================

    private InvoiceTotals calculateInvoiceTotals(
            InvoiceHeader invoice,
            List<PackagedItem> packagedItems,
            List<ServingItem> servingItems
    ) {

        BigDecimal packagedSubtotal =
                ZERO;

        BigDecimal servingSubtotal =
                ZERO;

        long packagedQuantity =
                0L;

        long servingQuantity =
                0L;

        boolean lineTotalsMatch =
                true;

        // ===============================================
        // PACKAGED PRODUCT TOTALS
        // ===============================================

        for (
                PackagedItem item : packagedItems
        ) {

            validatePackagedItem(
                    item,
                    invoice.saleId()
            );

            // Preserve the original saved line total.

            packagedSubtotal =
                    packagedSubtotal.add(
                            item.lineTotal()
                    );

            packagedQuantity =
                    Math.addExact(
                            packagedQuantity,
                            item.quantity()
                    );

            BigDecimal expectedLineTotal =
                    item.unitPrice()
                            .multiply(
                                    BigDecimal.valueOf(
                                            item.quantity()
                                    )
                            );

            if (
                    expectedLineTotal.compareTo(
                            item.lineTotal()
                    ) != 0
            ) {

                lineTotalsMatch = false;
            }
        }

        // ===============================================
        // SERVING ITEM TOTALS
        //
        // quantity represents purchased servings.
        //
        // Do not multiply quantity by scoopCount.
        //
        // Four waffle cones with two scoops each
        // count as four sold servings, not eight.
        // ===============================================

        for (
                ServingItem item : servingItems
        ) {

            validateServingItem(
                    item,
                    invoice.saleId()
            );

            servingSubtotal =
                    servingSubtotal.add(
                            item.lineTotal()
                    );

            servingQuantity =
                    Math.addExact(
                            servingQuantity,
                            item.quantity()
                    );

            BigDecimal expectedLineTotal =
                    item.unitPrice()
                            .multiply(
                                    BigDecimal.valueOf(
                                            item.quantity()
                                    )
                            );

            if (
                    expectedLineTotal.compareTo(
                            item.lineTotal()
                    ) != 0
            ) {

                lineTotalsMatch = false;
            }
        }

        // ===============================================
        // RECONCILE ORIGINAL SAVED INVOICE HEADER
        // ===============================================

        BigDecimal calculatedTotal =
                packagedSubtotal.add(
                        servingSubtotal
                );

        BigDecimal recordedTotal =
                requireMoney(
                        invoice.totalAmount(),
                        "total amount"
                );

        BigDecimal difference =
                recordedTotal.subtract(
                        calculatedTotal
                );

        long totalQuantity =
                Math.addExact(
                        packagedQuantity,
                        servingQuantity
                );

        boolean totalsMatch =
                difference.compareTo(ZERO) == 0;

        return new InvoiceTotals(

                packagedSubtotal,

                servingSubtotal,

                calculatedTotal,

                recordedTotal,

                difference,

                packagedQuantity,

                servingQuantity,

                totalQuantity,

                lineTotalsMatch,

                totalsMatch
        );
    }

    // =====================================================
    // VALIDATE HEADER QUANTITIES
    //
    // Header item counts must agree with the
    // original retrieved invoice lines.
    //
    // No current inventory quantities are used.
    // =====================================================

    private boolean invoiceQuantitiesMatch(
            InvoiceHeader invoice,
            List<PackagedItem> packagedItems,
            List<ServingItem> servingItems,
            InvoiceTotals totals
    ) {

        return

                invoice.packagedItemCount()
                        == packagedItems.size()

                &&

                invoice.servingItemCount()
                        == servingItems.size()

                &&

                invoice.packagedQuantity()
                        == totals.packagedQuantity()

                &&

                invoice.servingQuantity()
                        == totals.servingQuantity()

                &&

                invoice.totalQuantity()
                        == totals.totalQuantity();
    }

    // =====================================================
    // PUBLIC: GET COMPLETE SAVED INVOICE DETAILS
    //
    // GET /api/outlet/pos/invoices/{saleId}
    //
    // Includes:
    //
    // - Original saved invoice header.
    // - Packaged ice cream items.
    // - Original product sizes.
    // - Original flavours.
    // - Cone and waffle serving items.
    // - Original unit prices.
    // - Original line totals.
    // - Packaged subtotal.
    // - Serving subtotal.
    // - Original invoice total.
    // - Reconciliation information.
    //
    // No new retail bill is generated.
    // No stock deduction is performed.
    // No customer payment is inserted.
    // =====================================================

    public InvoiceDetailsResponse getInvoiceDetails(
            String managerEmail,
            Long saleId
    ) {

        // ===============================================
        // AUTHENTICATED OUTLET MANAGER
        // ===============================================

        OutletManagerUser manager =
                requireOutletManager(
                        managerEmail
                );

        // ===============================================
        // VALIDATE REQUESTED SALE ID
        // ===============================================

        validateSaleId(saleId);

        // ===============================================
        // RETRIEVE ORIGINAL SAVED INVOICE
        //
        // Both invoice ID and authenticated manager ID
        // are required by the repository.
        //
        // A 404 response is returned for inaccessible
        // invoices instead of exposing another
        // manager's invoice information.
        // ===============================================

        InvoiceHeader invoice =
                repository
                        .findInvoiceById(
                                saleId,
                                manager.id()
                        )
                        .orElseThrow(
                                () -> notFound(
                                        "The requested outlet "
                                                + "invoice was not found."
                                )
                        );

        validateInvoiceHeader(
                invoice,
                manager.id()
        );

        // ===============================================
        // RETRIEVE ORIGINAL PACKAGED PRODUCTS
        // ===============================================

        List<PackagedItem> packagedItems =
                requireList(
                        repository.findPackagedItems(
                                saleId,
                                manager.id()
                        ),
                        "Packaged invoice items"
                );

        // ===============================================
        // RETRIEVE ORIGINAL SERVING ITEMS
        // ===============================================

        List<ServingItem> servingItems =
                requireList(
                        repository.findServingItems(
                                saleId,
                                manager.id()
                        ),
                        "Serving invoice items"
                );

        // ===============================================
        // CALCULATE SAVED INVOICE TOTALS
        // ===============================================

        InvoiceTotals totals =
                calculateInvoiceTotals(
                        invoice,
                        packagedItems,
                        servingItems
                );

        // ===============================================
        // VALIDATE SAVED ITEM COUNTS AND QUANTITIES
        // ===============================================

        boolean quantitiesMatch =
                invoiceQuantitiesMatch(
                        invoice,
                        packagedItems,
                        servingItems,
                        totals
                );

        boolean hasItems =
                !packagedItems.isEmpty() ||
                !servingItems.isEmpty();

        // ===============================================
        // DETERMINE RECONCILIATION STATUS
        //
        // Historical inconsistencies are reported.
        //
        // The service does not silently change the
        // original invoice total.
        // ===============================================

        boolean reconciliationRequired =

                !hasItems ||

                !totals.totalsMatch() ||

                !totals.lineTotalsMatch() ||

                !quantitiesMatch;

        String reconciliationMessage;

        if (!hasItems) {

            reconciliationMessage =
                    "No saved item records are available "
                            + "for this invoice.";

        } else if (!quantitiesMatch) {

            reconciliationMessage =
                    "Saved invoice item quantities require review.";

        } else if (
                !totals.lineTotalsMatch() &&
                !totals.totalsMatch()
        ) {

            reconciliationMessage =
                    "Saved line totals and the recorded "
                            + "invoice total require review.";

        } else if (!totals.lineTotalsMatch()) {

            reconciliationMessage =
                    "One or more saved invoice line totals "
                            + "require review.";

        } else if (!totals.totalsMatch()) {

            reconciliationMessage =
                    "The saved invoice total does not match "
                            + "the sum of its original item totals.";

        } else {

            reconciliationMessage =
                    "Saved invoice items match the "
                            + "recorded invoice total.";
        }

        // ===============================================
        // COMPLETE INVOICE RESPONSE
        //
        // The original header total remains authoritative.
        //
        // Calculated amounts are reconciliation values.
        // ===============================================

        return new InvoiceDetailsResponse(

                invoice,

                packagedItems,

                servingItems,

                totals.packagedSubtotal(),

                totals.servingSubtotal(),

                totals.calculatedTotal(),

                totals.recordedTotal(),

                totals.reconciliationDifference(),

                totals.packagedQuantity(),

                totals.servingQuantity(),

                totals.totalQuantity(),

                totals.lineTotalsMatch(),

                totals.totalsMatch(),

                quantitiesMatch,

                reconciliationRequired,

                reconciliationMessage,

                FACTORY_ZONE.getId(),

                generatedAt()
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED INVOICE DETAILS
    //
    // Convenience method for OutletPosController.java.
    // =====================================================

    public InvoiceDetailsResponse getInvoiceDetails(
            Principal principal,
            Long saleId
    ) {

        return getInvoiceDetails(

                requirePrincipalEmail(principal),

                saleId
        );
    }
}