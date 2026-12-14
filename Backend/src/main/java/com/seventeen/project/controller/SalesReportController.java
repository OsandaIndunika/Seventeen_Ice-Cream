package com.seventeen.project.controller;

import com.seventeen.project.dto.SalesReportDto.*;
import com.seventeen.project.service.SalesReportService;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController

@RequestMapping("/api/sales/reports")

@PreAuthorize(
    "hasAnyAuthority('ROLE_SALES_MANAGER', 'SALES_MANAGER')"
)
public class SalesReportController {

    // ==========================================
    // SERVICE
    // ==========================================

    private final SalesReportService service;

    public SalesReportController(

        SalesReportService service

    ) {

        this.service = service;
    }

    // ==========================================
    // VALIDATE AUTHENTICATED SALES MANAGER
    //
    // Identity comes directly from Spring
    // Security and the authenticated JWT.
    //
    // Never accept a manager's ID or email
    // through frontend request parameters.
    // ==========================================

    private String authenticatedEmail(

        Authentication authentication

    ) {

        if (

            authentication == null ||

            !authentication.isAuthenticated() ||

            authentication instanceof
                AnonymousAuthenticationToken ||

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
    // COMMON NON-CACHED RESPONSE
    //
    // Sales totals and payment balances may
    // change after subsequent transactions.
    //
    // Always return current report data.
    // ==========================================

    private <T> ResponseEntity<T> reportResponse(

        T body

    ) {

        return ResponseEntity.ok()

            .cacheControl(
                CacheControl.noStore()
            )

            .body(body);
    }

    // ==========================================
    // SHARED REPORT LOADER
    //
    // All report endpoints use identical
    // authorization and calculation rules.
    //
    // Existing billing APIs are not called
    // or modified by this controller.
    // ==========================================

    private SalesReportResponse loadReport(

        Authentication authentication,

        LocalDate fromDate,

        LocalDate toDate,

        Long vehicleId,

        Integer recentLimit

    ) {

        return service.getDashboard(

            authenticatedEmail(authentication),

            fromDate,

            toDate,

            vehicleId,

            recentLimit
        );
    }

    // ==========================================
    // 1. GET COMPLETE SALES REPORT DASHBOARD
    //
    // GET /api/sales/reports/dashboard
    //
    // Recommended main frontend endpoint.
    //
    // Returns:
    //
    // summary
    // paymentSummary
    // creditSummary
    // wholesaleSummary
    // dailySales
    // hourlySales
    // productSales
    // bestSellingProducts
    // paymentBreakdown
    // vehicleSales
    // recentInvoices
    // vehicles
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    // vehicleId
    // recentLimit
    //
    // Example:
    //
    // /dashboard
    //
    // /dashboard?fromDate=2026-12-01
    //           &toDate=2026-12-11
    //           &vehicleId=2
    //
    // Default date:
    // Today's Sri Lanka business date.
    // ==========================================

    @GetMapping("/dashboard")
    public ResponseEntity<SalesReportResponse>
        dashboard(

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
                name = "recentLimit",
                defaultValue = "20"
            )
            Integer recentLimit

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                recentLimit
            );

        return reportResponse(report);
    }

    // ==========================================
    // 2. GET SALES SUMMARY
    //
    // GET /api/sales/reports/summary
    //
    // Returns summary cards:
    //
    // Total invoices
    // Paid invoices
    // Partial invoices
    // Pending invoices
    // Total direct sales
    // Total wholesale sales
    // Total sales
    // Confirmed cash
    // Bank transfers
    // Cleared cheques
    // Outstanding invoice balances
    // ==========================================

    @GetMapping("/summary")
    public ResponseEntity<SalesSummary>
        summary(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.summary()
        );
    }

    // ==========================================
    // 3. GET DAILY SALES PERFORMANCE
    //
    // GET /api/sales/reports/daily-sales
    //
    // All dates in the selected period
    // are included, even with zero sales.
    // ==========================================

    @GetMapping("/daily-sales")
    public ResponseEntity<List<DailySalesRow>>
        dailySales(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.dailySales()
        );
    }

    // ==========================================
    // 4. GET HOURLY SALES PERFORMANCE
    //
    // GET /api/sales/reports/hourly-sales
    //
    // Returns all 24 hours.
    //
    // Multiple days are aggregated by
    // equivalent Sri Lanka business hour.
    // ==========================================

    @GetMapping("/hourly-sales")
    public ResponseEntity<List<HourlySalesRow>>
        hourlySales(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.hourlySales()
        );
    }

    // ==========================================
    // 5. GET PAYMENT COLLECTION SUMMARY
    //
    // GET /api/sales/reports/payment-summary
    //
    // Returns:
    //
    // Direct cash
    // Wholesale cash
    // Total physical cash
    // Confirmed direct bank transfers
    // Cleared direct cheques
    // Total tracked confirmed collections
    // ==========================================

    @GetMapping("/payment-summary")
    public ResponseEntity<PaymentSummary>
        paymentSummary(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.paymentSummary()
        );
    }

    // ==========================================
    // 6. GET PAYMENT METHOD BREAKDOWN
    //
    // GET /api/sales/reports/payment-breakdown
    //
    // Direct sales invoice methods:
    //
    // CASH
    // CREDIT
    // BANK_TRANSFER
    // CHEQUE
    //
    // Includes invoice value, current paid
    // balance and period collections.
    // ==========================================

    @GetMapping("/payment-breakdown")
    public ResponseEntity<List<PaymentMethodRow>>
        paymentBreakdown(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.paymentBreakdown()
        );
    }

    // ==========================================
    // 7. GET PRODUCT SALES REPORT
    //
    // GET /api/sales/reports/products
    //
    // Uses saved direct sales invoice items.
    //
    // Returns product ID, product name,
    // size, flavour, quantity and revenue.
    // ==========================================

    @GetMapping("/products")
    public ResponseEntity<List<ProductSalesRow>>
        products(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.productSales()
        );
    }

    // ==========================================
    // 8. GET BEST-SELLING PRODUCTS
    //
    // GET /api/sales/reports/best-selling-products
    //
    // Top 10 direct sales product variants
    // ranked by quantity sold.
    // ==========================================

    @GetMapping("/best-selling-products")
    public ResponseEntity<List<ProductSalesRow>>
        bestSellingProducts(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.bestSellingProducts()
        );
    }

    // ==========================================
    // 9. GET WHOLESALE ORDER SUMMARY
    //
    // GET /api/sales/reports/wholesale-summary
    //
    // Historical attributed assignments
    // and completed deliveries.
    //
    // Does not modify wholesale orders.
    // ==========================================

    @GetMapping("/wholesale-summary")
    public ResponseEntity<WholesaleSummary>
        wholesaleSummary(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.wholesaleSummary()
        );
    }

    // ==========================================
    // 10. GET CREDIT BALANCE SUMMARY
    //
    // GET /api/sales/reports/credit-summary
    //
    // Current outstanding balances of
    // credit invoices created in the
    // selected date range.
    // ==========================================

    @GetMapping("/credit-summary")
    public ResponseEntity<CreditSummary>
        creditSummary(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.creditSummary()
        );
    }

    // ==========================================
    // 11. GET VEHICLE-WISE SALES PERFORMANCE
    //
    // GET /api/sales/reports/vehicles
    //
    // Historical sales and collections
    // attributed to authorized vehicles.
    // ==========================================

    @GetMapping("/vehicles")
    public ResponseEntity<List<VehicleSalesRow>>
        vehicleSales(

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
            Long vehicleId

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                20
            );

        return reportResponse(

            report.vehicleSales()
        );
    }

    // ==========================================
    // 12. GET RECENT SALES INVOICES
    //
    // GET /api/sales/reports/recent-invoices
    //
    // Default limit = 20
    // Maximum limit = 100
    //
    // For complete historical pagination,
    // continue using:
    //
    // GET /api/sales/bills/history
    //
    // For complete individual invoice:
    //
    // GET /api/sales/bills/{billId}
    // ==========================================

    @GetMapping("/recent-invoices")
    public ResponseEntity<List<RecentInvoiceRow>>
        recentInvoices(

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
                name = "recentLimit",
                defaultValue = "20"
            )
            Integer recentLimit

        ) {

        SalesReportResponse report =

            loadReport(

                authentication,

                fromDate,

                toDate,

                vehicleId,

                recentLimit
            );

        return reportResponse(

            report.recentInvoices()
        );
    }

    // ==========================================
    // 13. GET AUTHORIZED VEHICLE OPTIONS
    //
    // GET /api/sales/reports/vehicle-options
    //
    // Used by the report vehicle dropdown.
    //
    // Does not require an active vehicle
    // session merely to retrieve authorized
    // historical vehicle options.
    // ==========================================

    @GetMapping("/vehicle-options")
    public ResponseEntity<List<VehicleOption>>
        vehicleOptions(

            Authentication authentication

        ) {

        List<VehicleOption> vehicles =

            service.getVehicleOptions(

                authenticatedEmail(authentication)
            );

        return reportResponse(vehicles);
    }
}