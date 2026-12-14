package com.seventeen.project.controller;

import com.seventeen.project.dto.OutletSalesReportDto.OutletInfo;
import com.seventeen.project.dto.OutletSalesReportDto.SalesSummaryResponse;
import com.seventeen.project.dto.OutletSalesReportDto.DailySalesResponse;
import com.seventeen.project.dto.OutletSalesReportDto.BestSellingProductsResponse;
import com.seventeen.project.dto.OutletSalesReportDto.OutletSalesReportDashboardResponse;

import com.seventeen.project.service.OutletSalesReportService;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;

import java.time.LocalDate;

import java.util.List;

@RestController
@RequestMapping("/api/outlet/pos/reports")
@PreAuthorize("hasRole('OUTLET_MANAGER')")
public class OutletSalesReportController {

    // =====================================================
    // OUTLET SALES REPORT SERVICE
    //
    // Independent from existing OutletPosService.
    //
    // Supports:
    //
    // - Daily retail sales.
    // - Historical retail sales.
    // - Total cash collections.
    // - Total bills.
    // - Total items sold.
    // - Packaged product sales.
    // - Serving item sales.
    // - Most selling product rankings.
    // - Revenue-based product rankings.
    // - Daily sales graph information.
    // - Financial reconciliation.
    //
    // Existing invoice history remains managed by:
    //
    // OutletInvoiceService.java
    //
    // Existing billing remains managed by:
    //
    // OutletPosService.java
    //
    // All operations in this controller are read-only.
    // =====================================================

    private final OutletSalesReportService service;

    public OutletSalesReportController(
            OutletSalesReportService service
    ) {

        this.service = service;
    }

    // =====================================================
    // AUTHENTICATED OUTLET MANAGER
    //
    // Identity originates from the existing JWT
    // authentication principal.
    //
    // Manager IDs and outlet IDs are not accepted
    // directly from the frontend.
    //
    // The service resolves the enabled application user
    // and the currently authorized active outlet.
    // =====================================================

    private String authenticatedEmail(
            Principal principal
    ) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Please sign in again."
            );
        }

        return principal.getName();
    }

    // =====================================================
    // PREVENT CACHING OF FINANCIAL REPORTS
    //
    // Daily Reports should retrieve the latest
    // successfully saved retail sales.
    //
    // Existing retail billing and customer invoice
    // records are not modified.
    // =====================================================

    private <T> ResponseEntity<T> noCacheResponse(
            T result
    ) {

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(

                        HttpHeaders.PRAGMA,

                        "no-cache"
                )

                .header(

                        HttpHeaders.EXPIRES,

                        "0"
                )

                .body(result);
    }

    // =====================================================
    // 1. GET COMPLETE OUTLET SALES REPORT DASHBOARD
    //
    // GET /api/outlet/pos/reports/dashboard
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    // sortBy
    // productLimit
    //
    // =====================================================
    // DEFAULT REPORT
    // =====================================================
    //
    // When no date parameters are supplied,
    // today's Sri Lankan business date is used.
    //
    // Default sortBy:
    //
    // QUANTITY
    //
    // Default productLimit:
    //
    // 10
    //
    // =====================================================
    // HISTORICAL REPORTING
    // =====================================================
    //
    // Supports:
    //
    // Today.
    // Last 7 Days.
    // Last 30 Days.
    // Last 90 Days.
    // Custom historical reporting periods.
    //
    // Date ranges are inclusive.
    //
    // Maximum reporting range:
    //
    // 366 days.
    //
    // =====================================================
    // EXAMPLE REQUESTS
    // =====================================================
    //
    // Today's report:
    //
    // GET /api/outlet/pos/reports/dashboard
    //
    // Historical report:
    //
    // GET /api/outlet/pos/reports/dashboard
    //     ?fromDate=2026-12-12
    //     &toDate=2026-12-12
    //
    // Seven-day report:
    //
    // GET /api/outlet/pos/reports/dashboard
    //     ?fromDate=2026-12-07
    //     &toDate=2026-12-13
    //     &sortBy=QUANTITY
    //     &productLimit=10
    //
    // Revenue-based rankings:
    //
    // GET /api/outlet/pos/reports/dashboard
    //     ?sortBy=REVENUE
    //
    // =====================================================
    // RESPONSE STRUCTURE
    // =====================================================
    //
    // outlet
    // fromDate
    // toDate
    // timeZone
    // generatedAt
    // sortBy
    // productLimit
    //
    // summary
    //
    // dailySales
    //
    // bestSellingProducts
    //
    // bestSellingPackagedProducts
    //
    // bestSellingServingProducts
    //
    // =====================================================
    // CASH-ONLY REPORTING
    // =====================================================
    //
    // Only transactions with:
    //
    // payment_method = CASH
    // payment_status = PAID
    //
    // are included.
    //
    // No card or cheque reporting statistics.
    //
    // =====================================================
    // AUTHORIZATION
    // =====================================================
    //
    // Reports include eligible sales belonging to
    // the authenticated manager's authorized outlet.
    //
    // Historical sales generated by previous managers
    // of that outlet are included.
    //
    // An active work shift is not required.
    //
    // No arbitrary outlet ID is accepted.
    // =====================================================

    @GetMapping("/dashboard")
    public ResponseEntity<OutletSalesReportDashboardResponse>
            dashboard(

                    Principal principal,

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
                            name = "sortBy",
                            required = false
                    )
                    String sortBy,

                    @RequestParam(
                            name = "productLimit",
                            required = false
                    )
                    Integer productLimit
            ) {

        // Resolve the authenticated Outlet Manager.

        String email =
                authenticatedEmail(principal);

        // Retrieve the complete outlet report.
        //
        // All financial queries are executed within
        // the service's consistent read-only
        // REPEATABLE_READ transaction.

        OutletSalesReportDashboardResponse result =
                service.getDashboard(

                        email,

                        fromDate,

                        toDate,

                        sortBy,

                        productLimit
                );

        return noCacheResponse(result);
    }

    // =====================================================
    // 2. GET OUTLET SALES SUMMARY
    //
    // GET /api/outlet/pos/reports/summary
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    //
    // =====================================================
    // RESPONSE FIELDS
    // =====================================================
    //
    // outletId
    // fromDate
    // toDate
    //
    // totalBills
    // totalRetailSales
    // totalCashCollected
    //
    // packagedQuantity
    // servingQuantity
    // totalItemsSold
    //
    // packagedRevenue
    // servingRevenue
    // totalItemRevenue
    //
    // reconciliationDifference
    // reconciliationRequired
    //
    // =====================================================
    // EXAMPLE REQUEST
    // =====================================================
    //
    // GET /api/outlet/pos/reports/summary
    //     ?fromDate=2026-12-12
    //     &toDate=2026-12-12
    //
    // =====================================================
    // IMPORTANT
    // =====================================================
    //
    // Cash collected refers to original customer
    // cash payments received at the outlet.
    //
    // Admin physical cash handovers remain separate
    // through the Admin Cash Settlement module.
    //
    // Existing customer cash totals are not reduced
    // after an Admin cash settlement.
    //
    // No original invoice total is modified.
    //
    // No card or cheque statistics are returned.
    // =====================================================

    @GetMapping("/summary")
    public ResponseEntity<SalesSummaryResponse>
            summary(

                    Principal principal,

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
                    LocalDate toDate
            ) {

        String email =
                authenticatedEmail(principal);

        SalesSummaryResponse result =
                service.getSummary(

                        email,

                        fromDate,

                        toDate
                );

        return noCacheResponse(result);
    }

    // =====================================================
    // 3. GET DAILY SALES CHART INFORMATION
    //
    // GET /api/outlet/pos/reports/daily-sales
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    //
    // =====================================================
    // SUPPORTED CHART INFORMATION
    // =====================================================
    //
    // Daily recorded retail sales.
    //
    // Daily confirmed cash collections.
    //
    // Number of daily bills.
    //
    // Daily packaged products sold.
    //
    // Daily serving items sold.
    //
    // Daily total items sold.
    //
    // Daily packaged product revenue.
    //
    // Daily serving item revenue.
    //
    // Daily financial reconciliation.
    //
    // =====================================================
    // DATE HANDLING
    // =====================================================
    //
    // Uses Asia/Colombo business dates.
    //
    // Returns one record for every selected day.
    //
    // Days without transactions remain available
    // with zero sales and zero item quantities.
    //
    // Historical date ranges remain inclusive.
    //
    // No artificial sales values are generated.
    //
    // =====================================================
    // EXAMPLE REQUEST
    // =====================================================
    //
    // GET /api/outlet/pos/reports/daily-sales
    //     ?fromDate=2026-12-07
    //     &toDate=2026-12-13
    //
    // Expected result:
    //
    // Seven daily report records.
    //
    // This information can be displayed using
    // existing Recharts frontend functionality.
    // =====================================================

    @GetMapping("/daily-sales")
    public ResponseEntity<List<DailySalesResponse>>
            dailySales(

                    Principal principal,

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
                    LocalDate toDate
            ) {

        String email =
                authenticatedEmail(principal);

        List<DailySalesResponse> result =
                service.getDailySales(

                        email,

                        fromDate,

                        toDate
                );

        return noCacheResponse(result);
    }

    // =====================================================
    // 4. GET MOST SELLING PRODUCTS
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    // category
    // sortBy
    // limit
    //
    // =====================================================
    // SUPPORTED PRODUCT CATEGORIES
    // =====================================================
    //
    // ALL:
    //
    // Includes packaged ice cream products and
    // cone/waffle serving items.
    //
    // PACKAGED:
    //
    // Includes packaged products only.
    //
    // SERVING:
    //
    // Includes cones and waffle servings only.
    //
    // Default category:
    //
    // ALL
    //
    // =====================================================
    // SUPPORTED RANKING METHODS
    // =====================================================
    //
    // QUANTITY:
    //
    // Products with the highest number of sold
    // units appear first.
    //
    // REVENUE:
    //
    // Products generating the highest recorded
    // sales revenue appear first.
    //
    // Default ranking:
    //
    // QUANTITY
    //
    // =====================================================
    // PRODUCT LIMIT
    // =====================================================
    //
    // Default: 10.
    //
    // Minimum: 1.
    //
    // Maximum: 100.
    //
    // =====================================================
    // EXAMPLE REQUESTS
    // =====================================================
    //
    // Most selling products today:
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //
    // Most selling packaged products:
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //     ?category=PACKAGED
    //     &sortBy=QUANTITY
    //
    // Most selling cones and waffles:
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //     ?category=SERVING
    //     &sortBy=QUANTITY
    //
    // Highest revenue products:
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //     ?category=ALL
    //     &sortBy=REVENUE
    //     &limit=10
    //
    // Historical product rankings:
    //
    // GET /api/outlet/pos/reports/best-selling-products
    //     ?fromDate=2026-12-07
    //     &toDate=2026-12-13
    //     &category=ALL
    //     &sortBy=QUANTITY
    //     &limit=10
    //
    // =====================================================
    // PRODUCT RESPONSE INFORMATION
    // =====================================================
    //
    // rank
    //
    // itemType
    //
    // itemId
    //
    // itemName
    //
    // productSize
    //
    // flavours
    //
    // cornType
    //
    // scoopCount
    //
    // totalQuantitySold
    //
    // totalSalesRevenue
    //
    // billCount
    //
    // =====================================================
    // IMPORTANT QUANTITY RULE
    // =====================================================
    //
    // Quantity represents actual sold products
    // or serving units.
    //
    // Example:
    //
    // Four waffle cones with two scoops each
    // count as four sold serving units.
    //
    // They do not count as eight sold products.
    //
    // Product rankings do not use:
    //
    // - Manufactured quantities.
    // - Current coolroom stock.
    // - Current freezer stock.
    // - Current retail prices.
    //
    // Original saved invoice item quantities
    // and line totals are used.
    //
    // =====================================================
    // INDEPENDENT REPORT REQUEST
    // =====================================================
    //
    // The frontend may call this endpoint when
    // the user changes category or ranking method.
    //
    // No complete dashboard reload is required.
    // =====================================================

    @GetMapping("/best-selling-products")
    public ResponseEntity<BestSellingProductsResponse>
            bestSellingProducts(

                    Principal principal,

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
                            name = "category",
                            required = false
                    )
                    String category,

                    @RequestParam(
                            name = "sortBy",
                            required = false
                    )
                    String sortBy,

                    @RequestParam(
                            name = "limit",
                            required = false
                    )
                    Integer limit
            ) {

        // Resolve the authenticated Outlet Manager.

        String email =
                authenticatedEmail(principal);

        // The service validates:
        //
        // - Authorized outlet.
        // - Historical reporting dates.
        // - Product category.
        // - Ranking method.
        // - Maximum number of returned products.

        BestSellingProductsResponse result =
                service.getBestSellingProducts(

                        email,

                        fromDate,

                        toDate,

                        category,

                        sortBy,

                        limit
                );

        return noCacheResponse(result);
    }

    // =====================================================
    // 5. GET AUTHORIZED OUTLET INFORMATION
    //
    // GET /api/outlet/pos/reports/outlet
    //
    // Returns the currently authorized outlet
    // belonging to the authenticated manager.
    //
    // =====================================================
    // RESPONSE FIELDS
    // =====================================================
    //
    // outletId
    //
    // outletName
    //
    // managerUserId
    //
    // managerName
    //
    // active
    //
    // =====================================================
    // AUTHORIZATION
    // =====================================================
    //
    // No arbitrary manager ID or outlet ID
    // is accepted from the frontend.
    //
    // The authorized outlet is resolved using:
    //
    // public.app_users
    //
    // public.outlet_pos_locations
    //
    // Only enabled Outlet Manager accounts
    // and currently assigned active outlets
    // are permitted.
    //
    // Historical reporting does not require
    // an active work shift.
    //
    // If no active outlet is assigned,
    // the service returns HTTP 403.
    //
    // If multiple active outlets are assigned,
    // the service returns HTTP 409 instead
    // of selecting an arbitrary outlet.
    // =====================================================

    @GetMapping("/outlet")
    public ResponseEntity<OutletInfo> outlet(
            Principal principal
    ) {

        String email =
                authenticatedEmail(principal);

        OutletInfo result =
                service.getOutlet(email);

        return noCacheResponse(result);
    }

    // =====================================================
    // EXISTING FUNCTIONALITY PRESERVED
    // =====================================================
    //
    // This controller does not:
    //
    // - Generate new retail bills.
    // - Insert customer cash payments.
    // - Modify saved invoice prices.
    // - Modify original invoice quantities.
    // - Deduct packaged product stock.
    // - Deduct production batch stock.
    // - Transfer freezer stock.
    // - Modify stock receipt records.
    // - Start or end Outlet Manager shifts.
    // - Modify Admin Sales Monitoring totals.
    // - Confirm Admin cash settlements.
    // - Reverse Admin cash settlements.
    // - Modify wholesale payment methods.
    // - Modify employee payroll.
    //
    // All reporting operations remain read-only.
    //
    // Existing invoice endpoints remain inside:
    //
    // OutletPosController.java
    //
    // GET /api/outlet/pos/invoices
    //
    // GET /api/outlet/pos/invoices/{saleId}
    //
    // No duplicate invoice mappings are created.
    //
    // Existing SecurityConfig authorization:
    //
    // /api/outlet/pos/**
    //
    // OUTLET_MANAGER
    //
    // remains applicable to every endpoint
    // declared in this controller.
    // =====================================================
}