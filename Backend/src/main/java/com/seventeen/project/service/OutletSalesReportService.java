package com.seventeen.project.service;

import com.seventeen.project.dto.OutletSalesReportDto.OutletInfo;
import com.seventeen.project.dto.OutletSalesReportDto.SalesSummaryResponse;
import com.seventeen.project.dto.OutletSalesReportDto.DailySalesResponse;
import com.seventeen.project.dto.OutletSalesReportDto.BestSellingProductResponse;
import com.seventeen.project.dto.OutletSalesReportDto.BestSellingProductsResponse;
import com.seventeen.project.dto.OutletSalesReportDto.OutletSalesReportDashboardResponse;
import com.seventeen.project.dto.OutletSalesReportDto.ProductCategory;
import com.seventeen.project.dto.OutletSalesReportDto.ProductSortBy;

import com.seventeen.project.repository.OutletSalesReportRepository;
import com.seventeen.project.repository.OutletSalesReportRepository.OutletManagerUser;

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
public class OutletSalesReportService {

    private final OutletSalesReportRepository repository;

    public OutletSalesReportService(
            OutletSalesReportRepository repository
    ) {
        this.repository = repository;
    }

    // =====================================================
    // CONFIGURATION
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final int MAX_REPORTING_DAYS =
            366;

    private static final int DEFAULT_PRODUCT_LIMIT =
            10;

    private static final int MAX_PRODUCT_LIMIT =
            100;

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

    private ResponseStatusException conflict(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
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
    // REQUIRE AUTHENTICATED PRINCIPAL
    //
    // Manager identity must originate from the
    // authenticated JWT principal.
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
    // AUTHENTICATED OUTLET MANAGER
    //
    // Validates:
    //
    // 1. Authenticated JWT account.
    // 2. OUTLET_MANAGER authority.
    // 3. Enabled database user.
    // 4. Matching authenticated email.
    //
    // Manager IDs supplied by clients are not accepted.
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
                    "Reports must use the authenticated "
                            + "Outlet Manager account."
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
    // VALIDATE REPOSITORY RESPONSE
    // =====================================================

    private <T> T requireReport(
            T response,
            String label
    ) {

        if (response == null) {

            throw internalError(
                    label + " could not be retrieved."
            );
        }

        return response;
    }

    // =====================================================
    // VALIDATE REPOSITORY LIST
    // =====================================================

    private <T> List<T> requireList(
            List<T> rows,
            String label
    ) {

        if (rows == null) {

            throw internalError(
                    label + " could not be retrieved."
            );
        }

        if (
                rows.stream()
                        .anyMatch(Objects::isNull)
        ) {

            throw internalError(
                    label + " contains invalid records."
            );
        }

        return List.copyOf(rows);
    }

    // =====================================================
    // RESOLVE AUTHORIZED OUTLET
    //
    // Uses:
    //
    // public.outlet_pos_locations.manager_user_id
    //
    // Only currently assigned active outlets are
    // available through this reporting module.
    //
    // Reports include all eligible sales belonging
    // to the authorized outlet.
    //
    // Historical sales created by previous managers
    // are included in outlet performance reporting.
    //
    // An active work shift is not required.
    //
    // If multiple active outlets are assigned,
    // reject the ambiguous request instead of
    // selecting an arbitrary outlet.
    // =====================================================

    private OutletInfo requireAuthorizedOutlet(
            OutletManagerUser manager
    ) {

        List<OutletInfo> outlets =
                requireList(

                        repository.findAuthorizedOutlets(
                                manager.id()
                        ),

                        "Authorized outlets"
                );

        if (outlets.isEmpty()) {

            throw forbidden(
                    "No active outlet is assigned to "
                            + "your Outlet Manager account."
            );
        }

        if (outlets.size() > 1) {

            throw conflict(
                    "Multiple active outlets are assigned "
                            + "to your account. An explicit "
                            + "outlet selection is required."
            );
        }

        OutletInfo outlet =
                outlets.get(0);

        if (
                outlet.outletId() == null ||
                outlet.outletId() <= 0 ||
                !outlet.active()
        ) {

            throw internalError(
                    "Invalid authorized outlet information."
            );
        }

        if (
                !Objects.equals(
                        outlet.managerUserId(),
                        manager.id()
                )
        ) {

            throw forbidden(
                    "You are not authorized to access "
                            + "this outlet."
            );
        }

        return outlet;
    }

    // =====================================================
    // INTERNAL REPORT CONTEXT
    // =====================================================

    private record ReportContext(

            OutletManagerUser manager,

            OutletInfo outlet

    ) {
    }

    // =====================================================
    // RESOLVE REPORT CONTEXT
    // =====================================================

    private ReportContext resolveReportContext(
            String managerEmail
    ) {

        OutletManagerUser manager =
                requireOutletManager(
                        managerEmail
                );

        OutletInfo outlet =
                requireAuthorizedOutlet(
                        manager
                );

        return new ReportContext(
                manager,
                outlet
        );
    }

    // =====================================================
    // CURRENT FACTORY BUSINESS DATE
    //
    // Uses PostgreSQL database time rather than
    // trusting the browser clock.
    // =====================================================

    private LocalDate currentBusinessDate() {

        LocalDate businessDate =
                repository.getCurrentBusinessDate();

        if (businessDate == null) {

            throw internalError(
                    "Unable to determine the current "
                            + "factory business date."
            );
        }

        return businessDate;
    }

    // =====================================================
    // REPORT GENERATED TIMESTAMP
    //
    // Preserve the actual timestamp while displaying
    // the Sri Lankan time zone.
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

    private record ReportDateRange(

            LocalDate fromDate,

            LocalDate toDate

    ) {

        long inclusiveDays() {

            return ChronoUnit.DAYS.between(
                    fromDate,
                    toDate
            ) + 1;
        }
    }

    // =====================================================
    // RESOLVE REPORTING DATES
    //
    // No dates:
    //
    // Today's business date.
    //
    // One date:
    //
    // That individual business date.
    //
    // Both dates:
    //
    // Inclusive historical reporting period.
    //
    // Supports frontend quick filters:
    //
    // Today
    // Last 7 Days
    // Last 30 Days
    // Last 90 Days
    //
    // Maximum allowed range: 366 days.
    //
    // Future business dates are not permitted.
    // =====================================================

    private ReportDateRange resolveDateRange(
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

        if (fromDate.isAfter(toDate)) {

            throw badRequest(
                    "From Date cannot be after To Date."
            );
        }

        if (
                fromDate.isAfter(today) ||
                toDate.isAfter(today)
        ) {

            throw badRequest(
                    "Future reporting dates are not allowed."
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
                    "The selected reporting period "
                            + "cannot exceed 366 days."
            );
        }

        return new ReportDateRange(
                fromDate,
                toDate
        );
    }

    // =====================================================
    // RESOLVE PRODUCT CATEGORY
    //
    // Supported values:
    //
    // ALL
    // PACKAGED
    // SERVING
    //
    // Default: ALL
    // =====================================================

    private ProductCategory resolveCategory(
            String requestedCategory
    ) {

        if (
                requestedCategory == null ||
                requestedCategory.isBlank()
        ) {

            return ProductCategory.ALL;
        }

        String normalized =
                requestedCategory
                        .trim()
                        .toUpperCase(Locale.ROOT);

        try {

            return ProductCategory.valueOf(
                    normalized
            );

        } catch (IllegalArgumentException ex) {

            throw badRequest(
                    "Invalid product category. "
                            + "Allowed values are ALL, "
                            + "PACKAGED and SERVING."
            );
        }
    }

    // =====================================================
    // RESOLVE PRODUCT SORTING METHOD
    //
    // QUANTITY:
    //
    // Most sold units first.
    //
    // REVENUE:
    //
    // Highest recorded sales revenue first.
    //
    // Default: QUANTITY
    // =====================================================

    private ProductSortBy resolveSortBy(
            String requestedSortBy
    ) {

        if (
                requestedSortBy == null ||
                requestedSortBy.isBlank()
        ) {

            return ProductSortBy.QUANTITY;
        }

        String normalized =
                requestedSortBy
                        .trim()
                        .toUpperCase(Locale.ROOT);

        try {

            return ProductSortBy.valueOf(
                    normalized
            );

        } catch (IllegalArgumentException ex) {

            throw badRequest(
                    "Invalid product ranking method. "
                            + "Allowed values are QUANTITY "
                            + "and REVENUE."
            );
        }
    }

    // =====================================================
    // RESOLVE PRODUCT RESULT LIMIT
    //
    // Default: 10 products.
    //
    // Minimum: 1.
    //
    // Maximum: 100.
    // =====================================================

    private int resolveProductLimit(
            Integer requestedLimit
    ) {

        int limit =
                requestedLimit == null
                        ? DEFAULT_PRODUCT_LIMIT
                        : requestedLimit;

        if (
                limit < 1 ||
                limit > MAX_PRODUCT_LIMIT
        ) {

            throw badRequest(
                    "Product limit must be between 1 and "
                            + MAX_PRODUCT_LIMIT
                            + "."
            );
        }

        return limit;
    }

    // =====================================================
    // VALIDATE FINANCIAL AMOUNTS
    //
    // Missing amounts are not silently converted
    // into zero.
    //
    // All financial calculations use BigDecimal.
    // =====================================================

    private BigDecimal requireMoney(
            BigDecimal amount,
            String fieldName
    ) {

        if (
                amount == null ||
                amount.compareTo(ZERO) < 0
        ) {

            throw internalError(
                    "Invalid financial report value: "
                            + fieldName
                            + "."
            );
        }

        return amount;
    }

    // =====================================================
    // VALIDATE NONNEGATIVE QUANTITY
    // =====================================================

    private void requireNonnegativeCount(
            long value,
            String fieldName
    ) {

        if (value < 0) {

            throw internalError(
                    "Invalid report quantity: "
                            + fieldName
                            + "."
            );
        }
    }

    // =====================================================
    // VALIDATE FINANCIAL TOTALS
    //
    // Ensures:
    //
    // - Cash-only sales totals.
    // - Packaged quantity + serving quantity.
    // - Packaged revenue + serving revenue.
    // - Correct reconciliation difference.
    //
    // A genuine reconciliation difference between
    // saved sale headers and invoice item totals
    // is allowed and reported to the frontend.
    //
    // Original invoice totals are never modified.
    // =====================================================

    private void validateFinancialTotals(

            long totalBills,

            BigDecimal totalRetailSales,

            BigDecimal totalCashCollected,

            long packagedQuantity,

            long servingQuantity,

            long totalItemsSold,

            BigDecimal packagedRevenue,

            BigDecimal servingRevenue,

            BigDecimal totalItemRevenue,

            BigDecimal reconciliationDifference,

            boolean reconciliationRequired
    ) {

        requireNonnegativeCount(
                totalBills,
                "total bills"
        );

        requireNonnegativeCount(
                packagedQuantity,
                "packaged quantity"
        );

        requireNonnegativeCount(
                servingQuantity,
                "serving quantity"
        );

        requireNonnegativeCount(
                totalItemsSold,
                "total items sold"
        );

        requireMoney(
                totalRetailSales,
                "total retail sales"
        );

        requireMoney(
                totalCashCollected,
                "total cash collected"
        );

        requireMoney(
                packagedRevenue,
                "packaged revenue"
        );

        requireMoney(
                servingRevenue,
                "serving revenue"
        );

        requireMoney(
                totalItemRevenue,
                "total item revenue"
        );

        // Only CASH and PAID sales are included.

        if (
                totalRetailSales.compareTo(
                        totalCashCollected
                ) != 0
        ) {

            throw internalError(
                    "Cash-only reporting totals are inconsistent."
            );
        }

        long expectedQuantity =
                Math.addExact(
                        packagedQuantity,
                        servingQuantity
                );

        if (expectedQuantity != totalItemsSold) {

            throw internalError(
                    "Reported item quantities are inconsistent."
            );
        }

        BigDecimal expectedItemRevenue =
                packagedRevenue.add(
                        servingRevenue
                );

        if (
                expectedItemRevenue.compareTo(
                        totalItemRevenue
                ) != 0
        ) {

            throw internalError(
                    "Reported item revenues are inconsistent."
            );
        }

        if (reconciliationDifference == null) {

            throw internalError(
                    "Financial reconciliation information "
                            + "is unavailable."
            );
        }

        // Difference may legitimately be positive
        // or negative when historical records
        // require investigation.

        BigDecimal expectedDifference =
                totalRetailSales.subtract(
                        totalItemRevenue
                );

        if (
                expectedDifference.compareTo(
                        reconciliationDifference
                ) != 0
        ) {

            throw internalError(
                    "Invalid financial reconciliation difference."
            );
        }

        boolean expectedReconciliationRequired =
                expectedDifference.compareTo(ZERO) != 0;

        if (
                reconciliationRequired !=
                        expectedReconciliationRequired
        ) {

            throw internalError(
                    "Invalid financial reconciliation status."
            );
        }
    }

    // =====================================================
    // VALIDATE SALES SUMMARY
    // =====================================================

    private void validateSalesSummary(

            SalesSummaryResponse summary,

            ReportContext context,

            ReportDateRange range
    ) {

        if (
                !Objects.equals(
                        summary.outletId(),
                        context.outlet().outletId()
                )
        ) {

            throw internalError(
                    "Sales summary belongs to another outlet."
            );
        }

        if (
                !Objects.equals(
                        summary.fromDate(),
                        range.fromDate()
                ) ||

                !Objects.equals(
                        summary.toDate(),
                        range.toDate()
                )
        ) {

            throw internalError(
                    "Sales summary reporting dates are inconsistent."
            );
        }

        validateFinancialTotals(

                summary.totalBills(),

                summary.totalRetailSales(),

                summary.totalCashCollected(),

                summary.packagedQuantity(),

                summary.servingQuantity(),

                summary.totalItemsSold(),

                summary.packagedRevenue(),

                summary.servingRevenue(),

                summary.totalItemRevenue(),

                summary.reconciliationDifference(),

                summary.reconciliationRequired()
        );
    }

    // =====================================================
    // LOAD SALES SUMMARY
    //
    // Includes:
    //
    // Total bills.
    // Total retail sales.
    // Total cash collected.
    // Packaged quantities.
    // Serving quantities.
    // Total items sold.
    // Packaged revenue.
    // Serving revenue.
    // Reconciliation difference.
    //
    // No card or cheque totals.
    // =====================================================

    private SalesSummaryResponse loadSalesSummary(

            ReportContext context,

            ReportDateRange range
    ) {

        SalesSummaryResponse summary =
                requireReport(

                        repository.getSalesSummary(

                                context.outlet()
                                        .outletId(),

                                context.manager()
                                        .id(),

                                range.fromDate(),

                                range.toDate()
                        ),

                        "Outlet sales summary"
                );

        validateSalesSummary(
                summary,
                context,
                range
        );

        return summary;
    }

    // =====================================================
    // LOAD DAILY SALES CHART DATA
    //
    // Every business date within the inclusive
    // reporting period must be returned.
    //
    // Dates without transactions contain zero totals.
    //
    // Prevent duplicate dates or missing chart dates.
    // =====================================================

    private List<DailySalesResponse> loadDailySales(

            ReportContext context,

            ReportDateRange range
    ) {

        List<DailySalesResponse> dailySales =
                requireList(

                        repository.getDailySales(

                                context.outlet()
                                        .outletId(),

                                context.manager()
                                        .id(),

                                range.fromDate(),

                                range.toDate()
                        ),

                        "Daily outlet sales"
                );

        if (
                dailySales.size() !=
                        range.inclusiveDays()
        ) {

            throw internalError(
                    "Daily sales report contains missing "
                            + "or unexpected business dates."
            );
        }

        LocalDate expectedDate =
                range.fromDate();

        for (
                DailySalesResponse daily : dailySales
        ) {

            if (
                    !Objects.equals(
                            daily.businessDate(),
                            expectedDate
                    )
            ) {

                throw internalError(
                        "Daily sales records are not "
                                + "in the expected date order."
                );
            }

            validateFinancialTotals(

                    daily.totalBills(),

                    daily.totalRetailSales(),

                    daily.totalCashCollected(),

                    daily.packagedQuantity(),

                    daily.servingQuantity(),

                    daily.totalItemsSold(),

                    daily.packagedRevenue(),

                    daily.servingRevenue(),

                    daily.totalItemRevenue(),

                    daily.reconciliationDifference(),

                    daily.reconciliationRequired()
            );

            expectedDate =
                    expectedDate.plusDays(1);
        }

        return dailySales;
    }

    // =====================================================
    // VALIDATE DAILY TOTALS AGAINST PERIOD SUMMARY
    //
    // Ensures that the daily chart and accumulated
    // summary describe the same reporting period.
    //
    // Both queries use the same read-only
    // REPEATABLE_READ transaction snapshot.
    // =====================================================

    private void validateDailyTotalsAgainstSummary(

            SalesSummaryResponse summary,

            List<DailySalesResponse> dailySales
    ) {

        long totalBills = 0L;

        long packagedQuantity = 0L;

        long servingQuantity = 0L;

        long totalItemsSold = 0L;

        BigDecimal retailSales = ZERO;

        BigDecimal cashCollected = ZERO;

        BigDecimal packagedRevenue = ZERO;

        BigDecimal servingRevenue = ZERO;

        BigDecimal itemRevenue = ZERO;

        BigDecimal reconciliationDifference = ZERO;

        for (
                DailySalesResponse daily : dailySales
        ) {

            totalBills =
                    Math.addExact(
                            totalBills,
                            daily.totalBills()
                    );

            packagedQuantity =
                    Math.addExact(
                            packagedQuantity,
                            daily.packagedQuantity()
                    );

            servingQuantity =
                    Math.addExact(
                            servingQuantity,
                            daily.servingQuantity()
                    );

            totalItemsSold =
                    Math.addExact(
                            totalItemsSold,
                            daily.totalItemsSold()
                    );

            retailSales =
                    retailSales.add(
                            daily.totalRetailSales()
                    );

            cashCollected =
                    cashCollected.add(
                            daily.totalCashCollected()
                    );

            packagedRevenue =
                    packagedRevenue.add(
                            daily.packagedRevenue()
                    );

            servingRevenue =
                    servingRevenue.add(
                            daily.servingRevenue()
                    );

            itemRevenue =
                    itemRevenue.add(
                            daily.totalItemRevenue()
                    );

            reconciliationDifference =
                    reconciliationDifference.add(
                            daily.reconciliationDifference()
                    );
        }

        boolean quantitiesMatch =

                totalBills ==
                        summary.totalBills()

                &&

                packagedQuantity ==
                        summary.packagedQuantity()

                &&

                servingQuantity ==
                        summary.servingQuantity()

                &&

                totalItemsSold ==
                        summary.totalItemsSold();

        boolean moneyMatches =

                retailSales.compareTo(
                        summary.totalRetailSales()
                ) == 0

                &&

                cashCollected.compareTo(
                        summary.totalCashCollected()
                ) == 0

                &&

                packagedRevenue.compareTo(
                        summary.packagedRevenue()
                ) == 0

                &&

                servingRevenue.compareTo(
                        summary.servingRevenue()
                ) == 0

                &&

                itemRevenue.compareTo(
                        summary.totalItemRevenue()
                ) == 0

                &&

                reconciliationDifference.compareTo(
                        summary.reconciliationDifference()
                ) == 0;

        if (
                !quantitiesMatch ||
                !moneyMatches
        ) {

            throw internalError(
                    "Daily sales totals do not match "
                            + "the selected reporting period summary."
            );
        }
    }

    // =====================================================
    // VALIDATE BEST-SELLING PRODUCT
    //
    // Product quantities represent actual sold items.
    //
    // Serving quantities are not multiplied by
    // scoop count.
    //
    // Example:
    //
    // Four waffle cones with two scoops each
    // count as four sold servings.
    // =====================================================

    private void validateBestSellingProduct(

            BestSellingProductResponse product,

            ProductCategory requestedCategory,

            int expectedRank
    ) {

        if (product.rank() != expectedRank) {

            throw internalError(
                    "Invalid best-selling product ranking."
            );
        }

        String itemType =
                product.itemType();

        if (
                !"PACKAGED".equals(itemType) &&
                !"SERVING".equals(itemType)
        ) {

            throw internalError(
                    "Invalid sold product category."
            );
        }

        if (

                requestedCategory != ProductCategory.ALL

                &&

                !requestedCategory.name().equals(
                        itemType
                )
        ) {

            throw internalError(
                    "Product ranking contains an "
                            + "unexpected product category."
            );
        }

        if (

                product.itemId() == null ||

                product.itemId().isBlank() ||

                product.itemName() == null ||

                product.itemName().isBlank()

        ) {

            throw internalError(
                    "Saved product information is incomplete."
            );
        }

        if (
                product.totalQuantitySold() <= 0
        ) {

            throw internalError(
                    "Invalid sold product quantity."
            );
        }

        if (
                product.billCount() <= 0 ||
                product.billCount() >
                        product.totalQuantitySold()
        ) {

            throw internalError(
                    "Invalid product invoice count."
            );
        }

        requireMoney(

                product.totalSalesRevenue(),

                "product sales revenue"
        );

        // Validate original saved flavours.

        List<String> flavours =
                product.flavours();

        if (
                flavours == null ||
                flavours.isEmpty()
        ) {

            throw internalError(
                    "Saved product flavour information "
                            + "is unavailable."
            );
        }

        for (String flavour : flavours) {

            if (
                    flavour == null ||
                    flavour.isBlank()
            ) {

                throw internalError(
                        "Saved product contains "
                                + "an invalid flavour."
                );
            }
        }

        // Packaged products do not contain
        // serving type or scoop count information.

        if ("PACKAGED".equals(itemType)) {

            if (

                    product.cornType() != null ||

                    product.scoopCount() != null

            ) {

                throw internalError(
                        "Packaged product contains "
                                + "unexpected serving information."
                );
            }

            // productSize may be NULL in
            // historical invoice records.

        } else {

            // Validate original serving details.

            if (

                    product.cornType() == null ||

                    product.cornType().isBlank() ||

                    product.scoopCount() == null ||

                    product.scoopCount() <= 0

            ) {

                throw internalError(
                        "Saved serving item information "
                                + "is incomplete."
                );
            }
        }
    }

    // =====================================================
    // VALIDATE PRODUCT RANKING ORDER
    //
    // QUANTITY:
    //
    // Quantity descending.
    // Revenue descending when quantities are equal.
    //
    // REVENUE:
    //
    // Revenue descending.
    // Quantity descending when revenues are equal.
    //
    // Remaining deterministic tie-breaking is
    // performed by the repository.
    // =====================================================

    private void validateRankingOrder(

            BestSellingProductResponse previous,

            BestSellingProductResponse current,

            ProductSortBy sortBy
    ) {

        if (previous == null) {

            return;
        }

        boolean invalidOrder;

        if (sortBy == ProductSortBy.QUANTITY) {

            invalidOrder =

                    previous.totalQuantitySold()
                            <
                            current.totalQuantitySold()

                    ||

                    (
                            previous.totalQuantitySold()
                                    ==
                                    current.totalQuantitySold()

                            &&

                            previous.totalSalesRevenue()
                                    .compareTo(
                                            current.totalSalesRevenue()
                                    ) < 0
                    );

        } else {

            int revenueComparison =
                    previous.totalSalesRevenue()
                            .compareTo(
                                    current.totalSalesRevenue()
                            );

            invalidOrder =

                    revenueComparison < 0

                    ||

                    (
                            revenueComparison == 0

                            &&

                            previous.totalQuantitySold()
                                    <
                                    current.totalQuantitySold()
                    );
        }

        if (invalidOrder) {

            throw internalError(
                    "Best-selling products are not "
                            + "in the requested ranking order."
            );
        }
    }

    // =====================================================
    // LOAD BEST-SELLING PRODUCTS
    //
    // Categories:
    //
    // ALL
    // PACKAGED
    // SERVING
    //
    // Ranking methods:
    //
    // QUANTITY
    // REVENUE
    // =====================================================

    private List<BestSellingProductResponse>
            loadBestSellingProducts(

                    ReportContext context,

                    ReportDateRange range,

                    ProductCategory category,

                    ProductSortBy sortBy,

                    int limit
            ) {

        List<BestSellingProductResponse> products =
                requireList(

                        repository.getBestSellingProducts(

                                context.outlet()
                                        .outletId(),

                                context.manager()
                                        .id(),

                                range.fromDate(),

                                range.toDate(),

                                category,

                                sortBy,

                                limit
                        ),

                        "Best-selling products"
                );

        if (products.size() > limit) {

            throw internalError(
                    "Product ranking returned more "
                            + "records than the requested limit."
            );
        }

        BestSellingProductResponse previous =
                null;

        for (
                int index = 0;
                index < products.size();
                index++
        ) {

            BestSellingProductResponse product =
                    products.get(index);

            validateBestSellingProduct(

                    product,

                    category,

                    index + 1
            );

            validateRankingOrder(

                    previous,

                    product,

                    sortBy
            );

            previous = product;
        }

        return products;
    }

    // =====================================================
    // PUBLIC: GET COMPLETE SALES REPORT DASHBOARD
    //
    // GET /api/outlet/pos/reports/dashboard
    //
    // Query parameters:
    //
    // fromDate
    // toDate
    // sortBy
    // productLimit
    //
    // Response includes:
    //
    // outlet
    // fromDate
    // toDate
    // timeZone
    // generatedAt
    // sortBy
    // productLimit
    // summary
    // dailySales
    // bestSellingProducts
    // bestSellingPackagedProducts
    // bestSellingServingProducts
    //
    // All report queries use one consistent
    // read-only database transaction.
    //
    // No new customer transactions are created.
    // =====================================================

    public OutletSalesReportDashboardResponse getDashboard(

            String managerEmail,

            LocalDate requestedFromDate,

            LocalDate requestedToDate,

            String requestedSortBy,

            Integer requestedProductLimit
    ) {

        // ===============================================
        // AUTHENTICATE MANAGER AND RESOLVE OUTLET
        // ===============================================

        ReportContext context =
                resolveReportContext(
                        managerEmail
                );

        // ===============================================
        // VALIDATE REPORT FILTERS
        // ===============================================

        ReportDateRange range =
                resolveDateRange(

                        requestedFromDate,

                        requestedToDate
                );

        ProductSortBy sortBy =
                resolveSortBy(
                        requestedSortBy
                );

        int productLimit =
                resolveProductLimit(
                        requestedProductLimit
                );

        // ===============================================
        // RETRIEVE FINANCIAL SUMMARY
        // ===============================================

        SalesSummaryResponse summary =
                loadSalesSummary(

                        context,

                        range
                );

        // ===============================================
        // RETRIEVE DAILY SALES CHART DATA
        // ===============================================

        List<DailySalesResponse> dailySales =
                loadDailySales(

                        context,

                        range
                );

        // Verify daily totals against period totals.

        validateDailyTotalsAgainstSummary(

                summary,

                dailySales
        );

        // ===============================================
        // RETRIEVE COMBINED PRODUCT RANKINGS
        //
        // Includes packaged products and serving items.
        // ===============================================

        List<BestSellingProductResponse>
                bestSellingProducts =

                loadBestSellingProducts(

                        context,

                        range,

                        ProductCategory.ALL,

                        sortBy,

                        productLimit
                );

        // ===============================================
        // RETRIEVE PACKAGED PRODUCT RANKINGS
        // ===============================================

        List<BestSellingProductResponse>
                bestSellingPackagedProducts =

                loadBestSellingProducts(

                        context,

                        range,

                        ProductCategory.PACKAGED,

                        sortBy,

                        productLimit
                );

        // ===============================================
        // RETRIEVE SERVING PRODUCT RANKINGS
        //
        // Small cones.
        // Waffle cones.
        // Waffle cups.
        // Single flavour servings.
        // Mixed flavour servings.
        // ===============================================

        List<BestSellingProductResponse>
                bestSellingServingProducts =

                loadBestSellingProducts(

                        context,

                        range,

                        ProductCategory.SERVING,

                        sortBy,

                        productLimit
                );

        // ===============================================
        // COMPLETE DASHBOARD RESPONSE
        // ===============================================

        return new OutletSalesReportDashboardResponse(

                context.outlet(),

                range.fromDate(),

                range.toDate(),

                FACTORY_ZONE.getId(),

                generatedAt(),

                sortBy,

                productLimit,

                summary,

                dailySales,

                bestSellingProducts,

                bestSellingPackagedProducts,

                bestSellingServingProducts
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED DASHBOARD
    // =====================================================

    public OutletSalesReportDashboardResponse getDashboard(

            Principal principal,

            LocalDate fromDate,

            LocalDate toDate,

            String sortBy,

            Integer productLimit
    ) {

        return getDashboard(

                requirePrincipalEmail(principal),

                fromDate,

                toDate,

                sortBy,

                productLimit
        );
    }

    // =====================================================
    // PUBLIC: GET SALES SUMMARY
    //
    // GET /api/outlet/pos/reports/summary
    //
    // Retrieves accumulated financial totals
    // without requesting all chart and ranking data.
    // =====================================================

    public SalesSummaryResponse getSummary(

            String managerEmail,

            LocalDate requestedFromDate,

            LocalDate requestedToDate
    ) {

        ReportContext context =
                resolveReportContext(
                        managerEmail
                );

        ReportDateRange range =
                resolveDateRange(

                        requestedFromDate,

                        requestedToDate
                );

        return loadSalesSummary(

                context,

                range
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED SALES SUMMARY
    // =====================================================

    public SalesSummaryResponse getSummary(

            Principal principal,

            LocalDate fromDate,

            LocalDate toDate
    ) {

        return getSummary(

                requirePrincipalEmail(principal),

                fromDate,

                toDate
        );
    }

    // =====================================================
    // PUBLIC: GET DAILY SALES
    //
    // GET /api/outlet/pos/reports/daily-sales
    //
    // Supports daily sales and cash collection graphs.
    //
    // One row for every selected business date.
    // =====================================================

    public List<DailySalesResponse> getDailySales(

            String managerEmail,

            LocalDate requestedFromDate,

            LocalDate requestedToDate
    ) {

        ReportContext context =
                resolveReportContext(
                        managerEmail
                );

        ReportDateRange range =
                resolveDateRange(

                        requestedFromDate,

                        requestedToDate
                );

        return loadDailySales(

                context,

                range
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED DAILY SALES
    // =====================================================

    public List<DailySalesResponse> getDailySales(

            Principal principal,

            LocalDate fromDate,

            LocalDate toDate
    ) {

        return getDailySales(

                requirePrincipalEmail(principal),

                fromDate,

                toDate
        );
    }

    // =====================================================
    // PUBLIC: GET BEST-SELLING PRODUCTS
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //
    // Query parameters:
    //
    // fromDate
    // toDate
    // category
    // sortBy
    // limit
    //
    // Categories:
    //
    // ALL
    // PACKAGED
    // SERVING
    //
    // Ranking methods:
    //
    // QUANTITY
    // REVENUE
    //
    // Can be used independently when the frontend
    // changes product category or ranking method.
    //
    // No complete dashboard reload is required.
    // =====================================================

    public BestSellingProductsResponse
            getBestSellingProducts(

                    String managerEmail,

                    LocalDate requestedFromDate,

                    LocalDate requestedToDate,

                    String requestedCategory,

                    String requestedSortBy,

                    Integer requestedLimit
            ) {

        // Resolve authenticated outlet.

        ReportContext context =
                resolveReportContext(
                        managerEmail
                );

        // Resolve reporting period.

        ReportDateRange range =
                resolveDateRange(

                        requestedFromDate,

                        requestedToDate
                );

        // Resolve product category.

        ProductCategory category =
                resolveCategory(
                        requestedCategory
                );

        // Resolve ranking method.

        ProductSortBy sortBy =
                resolveSortBy(
                        requestedSortBy
                );

        // Validate result limit.

        int limit =
                resolveProductLimit(
                        requestedLimit
                );

        // Retrieve original sold product rankings.

        List<BestSellingProductResponse> products =
                loadBestSellingProducts(

                        context,

                        range,

                        category,

                        sortBy,

                        limit
                );

        // Return complete ranking information.

        return new BestSellingProductsResponse(

                context.outlet(),

                range.fromDate(),

                range.toDate(),

                FACTORY_ZONE.getId(),

                generatedAt(),

                category,

                sortBy,

                limit,

                products.size(),

                products
        );
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED BEST-SELLING PRODUCTS
    // =====================================================

    public BestSellingProductsResponse
            getBestSellingProducts(

                    Principal principal,

                    LocalDate fromDate,

                    LocalDate toDate,

                    String category,

                    String sortBy,

                    Integer limit
            ) {

        return getBestSellingProducts(

                requirePrincipalEmail(principal),

                fromDate,

                toDate,

                category,

                sortBy,

                limit
        );
    }

    // =====================================================
    // PUBLIC: GET AUTHORIZED OUTLET INFORMATION
    //
    // GET /api/outlet/pos/reports/outlet
    //
    // Returns the currently authorized outlet.
    //
    // The frontend does not provide an arbitrary
    // outlet ID.
    // =====================================================

    public OutletInfo getOutlet(
            String managerEmail
    ) {

        return resolveReportContext(
                managerEmail
        ).outlet();
    }

    // =====================================================
    // PUBLIC: PRINCIPAL-BASED OUTLET INFORMATION
    // =====================================================

    public OutletInfo getOutlet(
            Principal principal
    ) {

        return getOutlet(
                requirePrincipalEmail(principal)
        );
    }
}