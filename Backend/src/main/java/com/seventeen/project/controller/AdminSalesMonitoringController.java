package com.seventeen.project.controller;

import com.seventeen.project.dto.AdminSalesDashboardResponse;
import com.seventeen.project.dto.AdminSalesSummaryResponse;
import com.seventeen.project.dto.DailySalesResponse;
import com.seventeen.project.dto.HourlyCashCollectionResponse;
import com.seventeen.project.dto.OutletSalesSummaryResponse;
import com.seventeen.project.dto.VehicleSalesSummaryResponse;
import com.seventeen.project.dto.CashCollectionResponse;

import com.seventeen.project.repository.AdminSalesMonitoringRepository
        .CashSettlementSource;

import com.seventeen.project.service.AdminSalesMonitoringService;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/sales-monitoring")
@PreAuthorize("hasRole('ADMIN')")
public class AdminSalesMonitoringController {

    // =====================================================
    // ADMIN SALES MONITORING SERVICE
    //
    // Existing service dependency preserved.
    //
    // Supported sales sources:
    //
    // 1. Outlet retail sales.
    // 2. Direct vehicle sales.
    // 3. Completed wholesale order sales.
    //
    // Supported cash collection reference types:
    //
    // 1. OUTLET_SALE
    // 2. DIRECT_BILL
    // 3. WHOLESALE_ORDER
    //
    // Recorded sales and customer cash collections
    // remain separate financial measurements.
    //
    // NEW:
    //
    // Read-only cash settlement source retrieval.
    //
    // Actual physical cash handover confirmation will
    // be handled by AdminCashSettlementController.
    //
    // No financial calculations or database writes
    // are performed inside this controller.
    // =====================================================

    private final AdminSalesMonitoringService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public AdminSalesMonitoringController(
            AdminSalesMonitoringService service
    ) {

        this.service = service;
    }

    // =====================================================
    // EXISTING RESPONSE HELPER
    //
    // Prevent caching of sensitive financial responses.
    //
    // Cache-Control: no-store
    // Pragma: no-cache
    // Expires: 0
    //
    // Existing HTTP response structure preserved.
    //
    // Reused by the new cash settlement read endpoints.
    // =====================================================

    private <T> ResponseEntity<T> noCacheResponse(
            T response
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

                .body(response);
    }

    // =====================================================
    // EXISTING: GET COMPLETE ADMIN SALES DASHBOARD
    //
    // GET /api/admin/sales-monitoring/dashboard
    //
    // Optional parameters:
    //
    // date
    // fromDate
    // toDate
    // recentLimit
    //
    // Returns:
    //
    // - Selected day sales summary.
    // - Daily sales and cash graph.
    // - Hourly cash collection graph.
    // - Individual outlet performance.
    // - Individual vehicle performance.
    // - Recent confirmed cash collections.
    //
    // Vehicle sales include direct vehicle sales
    // and completed wholesale order sales.
    //
    // Cash collections remain independent from
    // recorded sales.
    //
    // Bank transfers, cheques and unpaid credit
    // are not counted as physical customer cash.
    //
    // Existing three-second polling preserved.
    //
    // Existing DTO response remains unchanged.
    //
    // Cash settlement requests are not added to this
    // existing dashboard polling endpoint.
    // =====================================================

    @GetMapping("/dashboard")
    public ResponseEntity<AdminSalesDashboardResponse>
            getDashboard(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date,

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
                            name = "recentLimit",
                            required = false
                    )
                    Integer recentLimit

            ) {

        AdminSalesDashboardResponse response =
                service.getDashboard(
                        date,
                        fromDate,
                        toDate,
                        recentLimit
                );

        return noCacheResponse(
                response
        );
    }

    // =====================================================
    // EXISTING: GET SELECTED DAY SALES SUMMARY
    //
    // GET /api/admin/sales-monitoring/summary
    //
    // Example:
    //
    // ?date=2026-12-12
    //
    // Returns:
    //
    // - Outlet sales.
    // - Vehicle sales.
    // - Total recorded sales.
    // - Outlet cash collected.
    // - Vehicle cash collected.
    // - Total confirmed customer cash collected.
    // - Sales transaction counts.
    // - Cash collection transaction counts.
    //
    // If no date is supplied, the service uses
    // the current Asia/Colombo business date.
    //
    // Existing response preserved.
    //
    // Physical cash received by Admin is not added
    // to the original customer cash totals.
    // =====================================================

    @GetMapping("/summary")
    public ResponseEntity<AdminSalesSummaryResponse>
            getSummary(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getSummary(
                        date
                )
        );
    }

    // =====================================================
    // EXISTING: GET DAILY SALES GRAPH
    //
    // GET /api/admin/sales-monitoring/daily-sales
    //
    // Example:
    //
    // ?fromDate=2026-12-06&toDate=2026-12-12
    //
    // Returns:
    //
    // - Daily outlet sales.
    // - Daily vehicle sales.
    // - Daily completed wholesale sales included
    //   within vehicle sales.
    // - Daily confirmed cash collections.
    // - Corresponding transaction counts.
    //
    // Existing inclusive date ranges preserved.
    //
    // Default range: 7 days.
    // Maximum range: 366 days.
    //
    // Dates without transactions remain visible.
    // =====================================================

    @GetMapping("/daily-sales")
    public ResponseEntity<List<DailySalesResponse>>
            getDailySales(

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

        return noCacheResponse(

                service.getDailySales(
                        fromDate,
                        toDate
                )
        );
    }

    // =====================================================
    // EXISTING: GET HOURLY CASH COLLECTION GRAPH
    //
    // GET /api/admin/sales-monitoring/hourly-cash
    //
    // Example:
    //
    // ?date=2026-12-12
    //
    // Returns all 24 hourly periods.
    //
    // 00:00 through 23:00.
    //
    // Asia/Colombo timezone preserved.
    //
    // Confirmed customer cash collections only.
    //
    // Physical Admin cash handovers are not counted
    // as additional hourly customer cash collections.
    // =====================================================

    @GetMapping("/hourly-cash")
    public ResponseEntity<List<HourlyCashCollectionResponse>>
            getHourlyCashCollections(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getHourlyCashCollections(
                        date
                )
        );
    }

    // =====================================================
    // EXISTING: GET OUTLET SALES SUMMARIES
    //
    // GET /api/admin/sales-monitoring/outlets
    //
    // Returns:
    //
    // - Outlet ID.
    // - Outlet name.
    // - Active status.
    // - Recorded retail sales.
    // - Confirmed customer cash collections.
    // - Sales transaction count.
    // - Cash transaction count.
    //
    // Outlets without transactions remain visible.
    //
    // Historical inactive outlets are preserved.
    //
    // Existing functionality remains unchanged.
    // =====================================================

    @GetMapping("/outlets")
    public ResponseEntity<List<OutletSalesSummaryResponse>>
            getOutletSalesSummary(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getOutletSalesSummary(
                        date
                )
        );
    }

    // =====================================================
    // EXISTING: GET VEHICLE SALES SUMMARIES
    //
    // GET /api/admin/sales-monitoring/vehicles
    //
    // Returns:
    //
    // - Vehicle ID.
    // - Vehicle registration number.
    // - Vehicle status.
    // - Total recorded sales.
    // - Total confirmed customer cash collections.
    // - Sales transaction count.
    // - Cash collection transaction count.
    //
    // Vehicle sales:
    //
    // Direct sales bills
    // +
    // Completed wholesale order sales.
    //
    // Vehicle cash:
    //
    // Confirmed direct bill cash
    // +
    // Confirmed wholesale order cash.
    //
    // Existing functionality remains unchanged.
    // =====================================================

    @GetMapping("/vehicles")
    public ResponseEntity<List<VehicleSalesSummaryResponse>>
            getVehicleSalesSummary(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getVehicleSalesSummary(
                        date
                )
        );
    }

    // =====================================================
    // EXISTING: GET RECENT CONFIRMED CASH COLLECTIONS
    //
    // GET /api/admin/sales-monitoring/cash-collections
    //
    // Optional parameters:
    //
    // date
    // limit
    //
    // Default limit: 25.
    // Maximum limit: 100.
    //
    // Supports:
    //
    // OUTLET_SALE
    // DIRECT_BILL
    // WHOLESALE_ORDER
    //
    // Latest cash collections appear first.
    //
    // Existing endpoint, parameter names and
    // response DTO remain unchanged.
    //
    // IMPORTANT:
    //
    // This endpoint is intended for recent transaction
    // reporting only.
    //
    // Do not use its limited results to calculate
    // daily physical cash handover amounts.
    // =====================================================

    @GetMapping("/cash-collections")
    public ResponseEntity<List<CashCollectionResponse>>
            getRecentCashCollections(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date,

                    @RequestParam(
                            name = "limit",
                            required = false
                    )
                    Integer limit

            ) {

        return noCacheResponse(

                service.getRecentCashCollections(
                        date,
                        limit
                )
        );
    }

    // =====================================================
    // NEW: GET ALL CASH COLLECTIONS FOR SETTLEMENT
    //
    // GET
    // /api/admin/sales-monitoring/cash-settlement/collections
    //
    // Optional parameter:
    //
    // date
    //
    // Example:
    //
    // /api/admin/sales-monitoring/cash-settlement/collections
    //     ?date=2026-12-12
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Returns all positive and confirmed customer cash
    // collection records for the selected business date.
    //
    // Supported sources:
    //
    // OUTLET / OUTLET_SALE
    //
    // VEHICLE / DIRECT_BILL
    //
    // VEHICLE / WHOLESALE_ORDER
    //
    // Original database sources:
    //
    // public.outlet_pos_sales
    //
    // public.sales_cash_collections
    //
    // Existing combined reporting view:
    //
    // public.v_admin_cash_collections
    //
    // No recent collection limit is applied.
    //
    // Original collection IDs are preserved.
    //
    // Bank transfers, card payments, cheques,
    // voided collections and unpaid credit are excluded.
    //
    // Future business dates are rejected by the service.
    //
    // IMPORTANT:
    //
    // This endpoint returns gross original customer
    // cash collections.
    //
    // Already settled collections may still appear.
    //
    // The separate cash settlement module will calculate
    // remaining outstanding amounts.
    //
    // No cash handover is confirmed here.
    // =====================================================

    @GetMapping("/cash-settlement/collections")
    public ResponseEntity<List<CashCollectionResponse>>
            getCashCollectionsForSettlement(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getCashCollectionsForSettlement(
                        date
                )
        );
    }

    // =====================================================
    // NEW: GET INDIVIDUAL CASH SETTLEMENT SOURCES
    //
    // GET
    // /api/admin/sales-monitoring/cash-settlement/sources
    //
    // Optional parameter:
    //
    // date
    //
    // Example:
    //
    // /api/admin/sales-monitoring/cash-settlement/sources
    //     ?date=2026-12-12
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Groups confirmed customer cash by:
    //
    // 1. Business date.
    // 2. Source type: OUTLET or VEHICLE.
    // 3. Outlet ID.
    // 4. Vehicle ID.
    // 5. Original collector user ID.
    //
    // Returns:
    //
    // - Business date.
    // - Source type.
    // - Outlet ID.
    // - Vehicle ID.
    // - Outlet or vehicle name.
    // - Collector user ID.
    // - Collector name.
    // - Collector role.
    // - Expected gross cash amount.
    // - Cash transaction count.
    // - First collection timestamp.
    // - Last collection timestamp.
    // - Settlement eligibility.
    //
    // Actual verified example:
    //
    // Business date: 2026-12-12
    //
    // OUTLET:
    //
    // Outlet ID: 1
    // Collector user ID: 5
    // Expected gross cash: Rs. 2,600.00
    //
    // VEHICLE:
    //
    // Vehicle ID: 1
    // Vehicle number: LA-2398
    // Collector user ID: 4
    // Expected gross cash: Rs. 4,600.00
    //
    // Total gross customer cash: Rs. 7,200.00
    //
    // Historical collectors remain associated with
    // their original cash collection records.
    //
    // Do not infer collector identity from current
    // vehicle assignments or current outlet shifts.
    //
    // IMPORTANT:
    //
    // expectedCashAmount represents original customer
    // cash collected before settlement allocations.
    //
    // It does not represent the remaining balance.
    //
    // No database modification occurs.
    // =====================================================

    @GetMapping("/cash-settlement/sources")
    public ResponseEntity<List<CashSettlementSource>>
            getCashSettlementSources(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        return noCacheResponse(

                service.getCashSettlementSources(
                        date
                )
        );
    }

    // =====================================================
    // NEW: GET CASH COLLECTIONS FOR A SELECTED SOURCE
    //
    // GET
    // /api/admin/sales-monitoring/cash-settlement/
    // source-collections
    //
    // Parameters:
    //
    // date             - Optional.
    // sourceType       - Required.
    // outletId         - Required for OUTLET.
    // vehicleId        - Required for VEHICLE.
    // collectorUserId  - Required.
    //
    // Authorized role:
    //
    // ADMIN
    //
    // OUTLET EXAMPLE:
    //
    // date=2026-12-12
    // sourceType=OUTLET
    // outletId=1
    // collectorUserId=5
    //
    // VEHICLE EXAMPLE:
    //
    // date=2026-12-12
    // sourceType=VEHICLE
    // vehicleId=1
    // collectorUserId=4
    //
    // Validation remains in the service:
    //
    // - Valid business date.
    // - No future business dates.
    // - Valid source type.
    // - Positive outlet or vehicle ID.
    // - Positive collector user ID.
    // - No simultaneous outlet and vehicle IDs.
    //
    // Returns the actual original cash collection records
    // for the selected source and responsible collector.
    //
    // No transaction limit is applied.
    //
    // No physical receipt is created.
    //
    // No original payment record is modified.
    //
    // No settlement row locks are acquired.
    //
    // Actual physical handover confirmation must lock
    // and revalidate original records in a separate
    // writable transaction.
    // =====================================================

    @GetMapping("/cash-settlement/source-collections")
    public ResponseEntity<List<CashCollectionResponse>>
            getCashCollectionsForSettlementSource(

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date,

                    @RequestParam(
                            name = "sourceType"
                    )
                    String sourceType,

                    @RequestParam(
                            name = "outletId",
                            required = false
                    )
                    Long outletId,

                    @RequestParam(
                            name = "vehicleId",
                            required = false
                    )
                    Long vehicleId,

                    @RequestParam(
                            name = "collectorUserId"
                    )
                    Long collectorUserId

            ) {

        return noCacheResponse(

                service.getCashCollectionsForSettlementSource(
                        date,
                        sourceType,
                        outletId,
                        vehicleId,
                        collectorUserId
                )
        );
    }
}