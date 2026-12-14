package com.seventeen.project.service;

import com.seventeen.project.dto.AdminSalesDashboardResponse;
import com.seventeen.project.dto.AdminSalesSummaryResponse;
import com.seventeen.project.dto.DailySalesResponse;
import com.seventeen.project.dto.HourlyCashCollectionResponse;
import com.seventeen.project.dto.OutletSalesSummaryResponse;
import com.seventeen.project.dto.VehicleSalesSummaryResponse;
import com.seventeen.project.dto.CashCollectionResponse;

import com.seventeen.project.repository.AdminSalesMonitoringRepository;

import com.seventeen.project.repository.AdminSalesMonitoringRepository
        .CashSettlementSource;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
)
public class AdminSalesMonitoringService {

    // =====================================================
    // EXISTING FACTORY BUSINESS TIME ZONE
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    // =====================================================
    // EXISTING DASHBOARD POLLING CONFIGURATION
    //
    // Three-second frontend polling remains unchanged.
    // =====================================================

    private static final int REFRESH_INTERVAL_MS =
            3000;

    private static final String UPDATE_MODE =
            "POLLING";

    // =====================================================
    // EXISTING DEFAULT DAILY GRAPH RANGE
    // =====================================================

    private static final int DEFAULT_GRAPH_DAYS =
            7;

    // =====================================================
    // EXISTING MAXIMUM GRAPH DATE RANGE
    // =====================================================

    private static final int MAX_GRAPH_DAYS =
            366;

    // =====================================================
    // EXISTING RECENT CASH COLLECTION LIMITS
    // =====================================================

    private static final int DEFAULT_RECENT_LIMIT =
            25;

    private static final int MAX_RECENT_LIMIT =
            100;

    // =====================================================
    // NEW: CASH SETTLEMENT SOURCE TYPES
    //
    // OUTLET:
    // Original outlet POS cash collections.
    //
    // VEHICLE:
    // Original direct bill and wholesale cash collections.
    // =====================================================

    private static final String SOURCE_OUTLET =
            "OUTLET";

    private static final String SOURCE_VEHICLE =
            "VEHICLE";

    // =====================================================
    // EXISTING DATABASE REPOSITORY
    //
    // Existing financial reporting:
    //
    // - Outlet retail sales.
    // - Direct vehicle sales.
    // - Completed wholesale deliveries.
    // - Confirmed outlet cash.
    // - Confirmed vehicle cash.
    //
    // New cash settlement read operations reuse the same
    // original confirmed cash collection records.
    //
    // No separate cash collection totals are fabricated.
    //
    // Physical cash handovers are not added to existing
    // customer cash collection totals.
    // =====================================================

    private final AdminSalesMonitoringRepository
            repository;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency preserved.
    //
    // No new repository dependency is required.
    // =====================================================

    public AdminSalesMonitoringService(
            AdminSalesMonitoringRepository repository
    ) {

        this.repository = repository;
    }

    // =====================================================
    // EXISTING: CREATE BAD REQUEST RESPONSE
    // =====================================================

    private ResponseStatusException badRequest(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    // =====================================================
    // EXISTING: CREATE INTERNAL SERVER ERROR RESPONSE
    // =====================================================

    private ResponseStatusException internalError(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                message
        );
    }

    // =====================================================
    // EXISTING: RESOLVE CURRENT BUSINESS DATE
    //
    // PostgreSQL remains the authoritative date source.
    // =====================================================

    private LocalDate currentBusinessDate() {

        LocalDate businessDate =
                repository.getCurrentBusinessDate();

        if (businessDate == null) {

            throw internalError(
                    "Unable to determine the factory business date."
            );
        }

        return businessDate;
    }

    // =====================================================
    // EXISTING: VALIDATE SELECTED BUSINESS DATE
    //
    // Historical dates are supported.
    // Future dates are not permitted.
    // =====================================================

    private LocalDate resolveBusinessDate(
            LocalDate requestedDate,
            LocalDate today
    ) {

        LocalDate businessDate =
                requestedDate == null
                        ? today
                        : requestedDate;

        if (businessDate.isAfter(today)) {

            throw badRequest(
                    "Business date cannot be in the future."
            );
        }

        return businessDate;
    }

    // =====================================================
    // EXISTING: VALIDATE GRAPH DATE RANGE
    //
    // Both dates are inclusive.
    // Maximum range remains 366 days.
    // =====================================================

    private void validateDateRange(
            LocalDate fromDate,
            LocalDate toDate,
            LocalDate today
    ) {

        if (
                fromDate == null ||
                toDate == null
        ) {

            throw badRequest(
                    "Both start date and end date are required."
            );
        }

        if (fromDate.isAfter(toDate)) {

            throw badRequest(
                    "Start date cannot be after end date."
            );
        }

        if (toDate.isAfter(today)) {

            throw badRequest(
                    "End date cannot be in the future."
            );
        }

        long numberOfDays =
                ChronoUnit.DAYS.between(
                        fromDate,
                        toDate
                ) + 1;

        if (numberOfDays > MAX_GRAPH_DAYS) {

            throw badRequest(
                    "Sales date range cannot exceed "
                            + MAX_GRAPH_DAYS
                            + " days."
            );
        }
    }

    // =====================================================
    // EXISTING: VALIDATE RECENT COLLECTION LIMIT
    // =====================================================

    private int resolveRecentLimit(
            Integer requestedLimit
    ) {

        int limit =
                requestedLimit == null
                        ? DEFAULT_RECENT_LIMIT
                        : requestedLimit;

        if (
                limit < 1 ||
                limit > MAX_RECENT_LIMIT
        ) {

            throw badRequest(
                    "Recent cash collection limit must be between 1 and "
                            + MAX_RECENT_LIMIT
                            + "."
            );
        }

        return limit;
    }

    // =====================================================
    // EXISTING: RESOLVE GRAPH DATE RANGE
    // =====================================================

    private SalesDateRange resolveDateRange(
            LocalDate requestedFromDate,
            LocalDate requestedToDate,
            LocalDate businessDate,
            LocalDate today
    ) {

        LocalDate toDate =
                requestedToDate == null
                        ? businessDate
                        : requestedToDate;

        LocalDate fromDate =
                requestedFromDate == null
                        ? toDate.minusDays(
                                DEFAULT_GRAPH_DAYS - 1L
                        )
                        : requestedFromDate;

        validateDateRange(
                fromDate,
                toDate,
                today
        );

        return new SalesDateRange(
                fromDate,
                toDate
        );
    }

    // =====================================================
    // EXISTING: INTERNAL DATE RANGE RECORD
    // =====================================================

    private record SalesDateRange(
            LocalDate fromDate,
            LocalDate toDate
    ) {
    }

    // =====================================================
    // EXISTING: GET DASHBOARD GENERATION TIMESTAMP
    //
    // Original timestamp instant remains unchanged.
    // Converted into Asia/Colombo for display.
    // =====================================================

    private OffsetDateTime generatedAt() {

        OffsetDateTime timestamp =
                repository.getGeneratedAt();

        if (timestamp == null) {

            throw internalError(
                    "Unable to determine dashboard generation time."
            );
        }

        return timestamp.atZoneSameInstant(
                FACTORY_ZONE
        ).toOffsetDateTime();
    }

    // =====================================================
    // EXISTING: VALIDATE REQUIRED REPORTING RESPONSE
    //
    // Missing financial information must not silently
    // be represented as zero.
    // =====================================================

    private <T> T requireReport(
            T report,
            String reportName
    ) {

        if (report == null) {

            throw internalError(
                    "Unable to retrieve "
                            + reportName
                            + "."
            );
        }

        return report;
    }

    // =====================================================
    // EXISTING: VALIDATE REPORTING LIST
    //
    // Empty lists remain valid.
    // Null lists and null records indicate invalid data.
    //
    // Existing return behavior preserved.
    // =====================================================

    private <T> List<T> requireReportList(
            List<T> rows,
            String reportName
    ) {

        if (rows == null) {

            throw internalError(
                    "Unable to retrieve "
                            + reportName
                            + "."
            );
        }

        for (T row : rows) {

            if (row == null) {

                throw internalError(
                        "Invalid record received in "
                                + reportName
                                + "."
                );
            }
        }

        return rows;
    }

    // =====================================================
    // EXISTING: LOAD SELECTED DAY SALES SUMMARY
    //
    // Recorded sales and confirmed customer cash
    // collections remain independent financial metrics.
    //
    // Physical cash received by Admin is not added to
    // existing customer cash collection totals.
    // =====================================================

    private AdminSalesSummaryResponse loadSummary(
            LocalDate businessDate
    ) {

        return requireReport(
                repository.getSalesSummary(
                        businessDate
                ),
                "selected day sales summary"
        );
    }

    // =====================================================
    // EXISTING: LOAD DAILY SALES AND CASH GRAPH DATA
    //
    // All requested calendar dates must be returned.
    // =====================================================

    private List<DailySalesResponse> loadDailySales(
            SalesDateRange dateRange
    ) {

        List<DailySalesResponse> rows =
                requireReportList(
                        repository.getDailySales(
                                dateRange.fromDate(),
                                dateRange.toDate()
                        ),
                        "daily sales report"
                );

        long expectedDays =
                ChronoUnit.DAYS.between(
                        dateRange.fromDate(),
                        dateRange.toDate()
                ) + 1;

        if (rows.size() != expectedDays) {

            throw internalError(
                    "Daily sales report does not contain "
                            + "all requested business dates."
            );
        }

        return rows;
    }

    // =====================================================
    // EXISTING: LOAD HOURLY CASH COLLECTION GRAPH
    //
    // Exactly 24 hourly periods remain required.
    // =====================================================

    private List<HourlyCashCollectionResponse>
            loadHourlyCashCollections(
                    LocalDate businessDate
            ) {

        List<HourlyCashCollectionResponse> rows =
                requireReportList(
                        repository.getHourlyCashCollections(
                                businessDate
                        ),
                        "hourly cash collection report"
                );

        if (rows.size() != 24) {

            throw internalError(
                    "Hourly cash collection report must "
                            + "contain all 24 hours."
            );
        }

        return rows;
    }

    // =====================================================
    // EXISTING: LOAD INDIVIDUAL OUTLET PERFORMANCE
    //
    // Outlets without transactions remain visible.
    // Historical inactive outlets remain supported.
    // =====================================================

    private List<OutletSalesSummaryResponse>
            loadOutletSalesSummary(
                    LocalDate businessDate
            ) {

        return requireReportList(
                repository.getOutletSalesSummary(
                        businessDate
                ),
                "outlet sales summaries"
        );
    }

    // =====================================================
    // EXISTING: LOAD INDIVIDUAL VEHICLE PERFORMANCE
    //
    // Direct vehicle sales + completed wholesale sales.
    //
    // Confirmed direct bill cash + wholesale cash.
    //
    // No additional financial aggregation is performed.
    // =====================================================

    private List<VehicleSalesSummaryResponse>
            loadVehicleSalesSummary(
                    LocalDate businessDate
            ) {

        return requireReportList(
                repository.getVehicleSalesSummary(
                        businessDate
                ),
                "vehicle sales summaries"
        );
    }

    // =====================================================
    // EXISTING: LOAD RECENT CONFIRMED CASH COLLECTIONS
    //
    // Supported types:
    //
    // OUTLET_SALE
    // DIRECT_BILL
    // WHOLESALE_ORDER
    //
    // Existing transaction limit remains unchanged.
    // =====================================================

    private List<CashCollectionResponse>
            loadRecentCashCollections(
                    LocalDate businessDate,
                    int limit
            ) {

        List<CashCollectionResponse> rows =
                requireReportList(
                        repository.getRecentCashCollections(
                                businessDate,
                                limit
                        ),
                        "recent cash collections"
                );

        if (rows.size() > limit) {

            throw internalError(
                    "Recent cash collection report exceeded "
                            + "the requested record limit."
            );
        }

        return rows;
    }

    // =====================================================
    // NEW: NORMALIZE CASH SETTLEMENT SOURCE TYPE
    //
    // Accepted source types:
    //
    // OUTLET
    // VEHICLE
    //
    // DIRECT_BILL and WHOLESALE_ORDER are reference
    // types rather than settlement source types.
    // =====================================================

    private String normalizeSettlementSourceType(
            String requestedSourceType
    ) {

        if (
                requestedSourceType == null ||
                requestedSourceType.isBlank()
        ) {

            throw badRequest(
                    "Cash settlement source type is required."
            );
        }

        String sourceType =
                requestedSourceType
                        .trim()
                        .toUpperCase(Locale.ROOT);

        if (
                !SOURCE_OUTLET.equals(sourceType) &&
                !SOURCE_VEHICLE.equals(sourceType)
        ) {

            throw badRequest(
                    "Cash settlement source type must be "
                            + "OUTLET or VEHICLE."
            );
        }

        return sourceType;
    }

    // =====================================================
    // NEW: VALIDATE POSITIVE DATABASE ID
    //
    // Used only by cash settlement read operations.
    //
    // Existing reporting validation is unaffected.
    // =====================================================

    private void validatePositiveId(
            Long id,
            String fieldName
    ) {

        if (
                id == null ||
                id <= 0
        ) {

            throw badRequest(
                    "A valid " + fieldName + " is required."
            );
        }
    }

    // =====================================================
    // NEW: VALIDATE CASH SETTLEMENT SOURCE
    //
    // OUTLET:
    //
    // outletId is required.
    // vehicleId must be null.
    // collectorUserId is required.
    //
    // VEHICLE:
    //
    // vehicleId is required.
    // outletId must be null.
    // collectorUserId is required.
    //
    // The recorded collector is used, not the currently
    // assigned employee or current active shift.
    // =====================================================

    private void validateCashSettlementSource(
            String sourceType,
            Long outletId,
            Long vehicleId,
            Long collectorUserId
    ) {

        validatePositiveId(
                collectorUserId,
                "cash collector user ID"
        );

        if (SOURCE_OUTLET.equals(sourceType)) {

            validatePositiveId(
                    outletId,
                    "outlet ID"
            );

            if (vehicleId != null) {

                throw badRequest(
                        "Vehicle ID must not be supplied "
                                + "for an outlet cash settlement."
                );
            }

            return;
        }

        if (SOURCE_VEHICLE.equals(sourceType)) {

            validatePositiveId(
                    vehicleId,
                    "vehicle ID"
            );

            if (outletId != null) {

                throw badRequest(
                        "Outlet ID must not be supplied "
                                + "for a vehicle cash settlement."
                );
            }

            return;
        }

        throw badRequest(
                "Invalid cash settlement source type."
        );
    }

    // =====================================================
    // NEW: LOAD ALL CASH COLLECTIONS FOR SETTLEMENT
    //
    // Retrieves every eligible cash collection for
    // the selected business date.
    //
    // Unlike recent cash collections, there is no
    // transaction limit.
    //
    // Includes:
    //
    // - Confirmed outlet POS cash.
    // - Confirmed direct vehicle bill cash.
    // - Confirmed wholesale order cash.
    //
    // Excludes:
    //
    // - Bank transfers.
    // - Cheque payments.
    // - Unpaid credit.
    // - Voided cash collections.
    // - Non-positive cash amounts.
    //
    // Original cash collection IDs are preserved.
    //
    // Already settled collections may still appear.
    // The separate settlement module calculates
    // their actual outstanding balances.
    // =====================================================

    private List<CashCollectionResponse>
            loadCashCollectionsForSettlement(
                    LocalDate businessDate
            ) {

        List<CashCollectionResponse> rows =
                requireReportList(
                        repository.getCashCollectionsForSettlement(
                                businessDate
                        ),
                        "cash collections for settlement"
                );

        return List.copyOf(rows);
    }

    // =====================================================
    // NEW: LOAD GROUPED CASH SETTLEMENT SOURCES
    //
    // Groups original customer cash by:
    //
    // 1. Business date.
    // 2. OUTLET or VEHICLE.
    // 3. Outlet or vehicle ID.
    // 4. Original collector user ID.
    //
    // Multiple collectors using the same vehicle
    // remain independent settlement sources.
    //
    // Historical disabled accounts remain supported.
    //
    // Missing collector or source information remains
    // visible through settlementEligible=false.
    //
    // expectedCashAmount represents gross confirmed
    // cash collected from customers.
    //
    // It is NOT the remaining outstanding amount.
    // =====================================================

    private List<CashSettlementSource>
            loadCashSettlementSources(
                    LocalDate businessDate
            ) {

        List<CashSettlementSource> rows =
                requireReportList(
                        repository.getCashSettlementSources(
                                businessDate
                        ),
                        "cash settlement sources"
                );

        return List.copyOf(rows);
    }

    // =====================================================
    // NEW: LOAD CASH COLLECTIONS FOR ONE SETTLEMENT SOURCE
    //
    // Retrieves the original cash collection records
    // belonging to an individual outlet or vehicle
    // and original cash collector.
    //
    // This is read-only.
    //
    // No row locks are acquired by this operation.
    //
    // Physical handover confirmation must independently
    // lock and revalidate the original source records.
    // =====================================================

    private List<CashCollectionResponse>
            loadCashCollectionsForSettlementSource(
                    LocalDate businessDate,
                    String sourceType,
                    Long outletId,
                    Long vehicleId,
                    Long collectorUserId
            ) {

        List<CashCollectionResponse> rows =
                requireReportList(
                        repository.getCashCollectionsForSettlementSource(
                                businessDate,
                                sourceType,
                                outletId,
                                vehicleId,
                                collectorUserId
                        ),
                        "cash collections for the selected settlement source"
                );

        return List.copyOf(rows);
    }

    // =====================================================
    // EXISTING: GET COMPLETE ADMIN SALES DASHBOARD
    //
    // Existing three-second polling response preserved.
    //
    // All reporting queries execute inside a read-only
    // REPEATABLE_READ transaction.
    //
    // Existing DTO constructor and JSON field names
    // remain unchanged.
    //
    // The independent cash settlement API will provide
    // physical Admin receipts and outstanding balances.
    //
    // No settlement queries are added to the existing
    // dashboard polling operation at this stage.
    // =====================================================

    public AdminSalesDashboardResponse getDashboard(
            LocalDate requestedBusinessDate,
            LocalDate requestedFromDate,
            LocalDate requestedToDate,
            Integer requestedRecentLimit
    ) {

        // =============================================
        // 1. RESOLVE CURRENT BUSINESS DATE
        // =============================================

        LocalDate today =
                currentBusinessDate();

        // =============================================
        // 2. RESOLVE SELECTED DASHBOARD DATE
        // =============================================

        LocalDate effectiveRequestedDate =
                requestedBusinessDate != null
                        ? requestedBusinessDate
                        : requestedToDate;

        LocalDate businessDate =
                resolveBusinessDate(
                        effectiveRequestedDate,
                        today
                );

        // =============================================
        // 3. RESOLVE DAILY GRAPH DATE RANGE
        // =============================================

        SalesDateRange dateRange =
                resolveDateRange(
                        requestedFromDate,
                        requestedToDate,
                        businessDate,
                        today
                );

        // =============================================
        // 4. VALIDATE SELECTED DATE IS WITHIN GRAPH RANGE
        // =============================================

        if (
                businessDate.isBefore(
                        dateRange.fromDate()
                )
                ||
                businessDate.isAfter(
                        dateRange.toDate()
                )
        ) {

            throw badRequest(
                    "Selected business date must be within the requested graph date range."
            );
        }

        // =============================================
        // 5. RESOLVE RECENT COLLECTION LIMIT
        // =============================================

        int recentLimit =
                resolveRecentLimit(
                        requestedRecentLimit
                );

        // =============================================
        // 6. GET DATABASE SNAPSHOT TIMESTAMP
        // =============================================

        OffsetDateTime generatedAt =
                generatedAt();

        // =============================================
        // 7. GET SELECTED DAY SALES SUMMARY
        // =============================================

        AdminSalesSummaryResponse summary =
                loadSummary(
                        businessDate
                );

        // =============================================
        // 8. GET DAILY SALES AND CASH GRAPH DATA
        // =============================================

        List<DailySalesResponse> dailySales =
                loadDailySales(
                        dateRange
                );

        // =============================================
        // 9. GET HOURLY CASH COLLECTION GRAPH DATA
        // =============================================

        List<HourlyCashCollectionResponse>
                hourlyCashCollections =
                loadHourlyCashCollections(
                        businessDate
                );

        // =============================================
        // 10. GET INDIVIDUAL OUTLET PERFORMANCE
        // =============================================

        List<OutletSalesSummaryResponse>
                outletSales =
                loadOutletSalesSummary(
                        businessDate
                );

        // =============================================
        // 11. GET INDIVIDUAL VEHICLE PERFORMANCE
        // =============================================

        List<VehicleSalesSummaryResponse>
                vehicleSales =
                loadVehicleSalesSummary(
                        businessDate
                );

        // =============================================
        // 12. GET RECENT CONFIRMED CASH COLLECTIONS
        // =============================================

        List<CashCollectionResponse>
                recentCashCollections =
                loadRecentCashCollections(
                        businessDate,
                        recentLimit
                );

        // =============================================
        // 13. BUILD COMPLETE ADMIN DASHBOARD RESPONSE
        //
        // Existing constructor order preserved.
        // Existing response fields preserved.
        // =============================================

        return new AdminSalesDashboardResponse(
                businessDate,
                dateRange.fromDate(),
                dateRange.toDate(),
                FACTORY_ZONE.getId(),
                generatedAt,
                REFRESH_INTERVAL_MS,
                UPDATE_MODE,
                summary,
                List.copyOf(
                        dailySales
                ),
                List.copyOf(
                        hourlyCashCollections
                ),
                List.copyOf(
                        outletSales
                ),
                List.copyOf(
                        vehicleSales
                ),
                List.copyOf(
                        recentCashCollections
                )
        );
    }

    // =====================================================
    // EXISTING: GET SELECTED DAY SUMMARY
    // =====================================================

    public AdminSalesSummaryResponse getSummary(
            LocalDate requestedBusinessDate
    ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadSummary(
                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET DAILY SALES GRAPH
    // =====================================================

    public List<DailySalesResponse> getDailySales(
            LocalDate requestedFromDate,
            LocalDate requestedToDate
    ) {

        LocalDate today =
                currentBusinessDate();

        SalesDateRange dateRange =
                resolveDateRange(
                        requestedFromDate,
                        requestedToDate,
                        today,
                        today
                );

        return loadDailySales(
                dateRange
        );
    }

    // =====================================================
    // EXISTING: GET HOURLY CASH COLLECTION GRAPH
    // =====================================================

    public List<HourlyCashCollectionResponse>
            getHourlyCashCollections(
                    LocalDate requestedBusinessDate
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadHourlyCashCollections(
                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET OUTLET SALES SUMMARIES
    // =====================================================

    public List<OutletSalesSummaryResponse>
            getOutletSalesSummary(
                    LocalDate requestedBusinessDate
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadOutletSalesSummary(
                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET VEHICLE SALES SUMMARIES
    // =====================================================

    public List<VehicleSalesSummaryResponse>
            getVehicleSalesSummary(
                    LocalDate requestedBusinessDate
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadVehicleSalesSummary(
                businessDate
        );
    }

    // =====================================================
    // EXISTING: GET RECENT CASH COLLECTIONS
    //
    // Default limit: 25.
    // Maximum limit: 100.
    //
    // Existing functionality remains unchanged.
    // =====================================================

    public List<CashCollectionResponse>
            getRecentCashCollections(
                    LocalDate requestedBusinessDate,
                    Integer requestedLimit
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        int limit =
                resolveRecentLimit(
                        requestedLimit
                );

        return loadRecentCashCollections(
                businessDate,
                limit
        );
    }

    // =====================================================
    // NEW: GET ALL CASH COLLECTIONS FOR SETTLEMENT
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Default date:
    //
    // Current Sri Lankan business date.
    //
    // Historical dates are supported.
    //
    // All original cash collection records are retrieved
    // without applying the recent collection limit.
    //
    // Example:
    //
    // Business date: 2026-12-12
    //
    // OUTLET collection ID 9:
    // Rs. 2,600.00
    //
    // VEHICLE collection ID 14:
    // Rs. 4,600.00
    //
    // Combined confirmed customer cash:
    // Rs. 7,200.00
    //
    // No physical cash receipt is created here.
    // =====================================================

    @PreAuthorize("hasRole('ADMIN')")
    public List<CashCollectionResponse>
            getCashCollectionsForSettlement(
                    LocalDate requestedBusinessDate
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadCashCollectionsForSettlement(
                businessDate
        );
    }

    // =====================================================
    // NEW: GET CASH SETTLEMENT SOURCES
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Used by the upcoming Cash Settlement table.
    //
    // Returns source-wise and collector-wise gross
    // expected customer cash amounts.
    //
    // Example:
    //
    // OUTLET:
    //
    // Outlet ID: 1
    // Collector ID: 5
    // Collector: Outlet Manager
    // Expected gross cash: Rs. 2,600.00
    //
    // VEHICLE:
    //
    // Vehicle ID: 1
    // Vehicle number: LA-2398
    // Collector ID: 4
    // Collector: Sales Manager
    // Expected gross cash: Rs. 4,600.00
    //
    // A separate settlement module subtracts previously
    // allocated physical Admin cash receipts.
    //
    // This method does not assume all collected cash
    // remains outstanding.
    // =====================================================

    @PreAuthorize("hasRole('ADMIN')")
    public List<CashSettlementSource>
            getCashSettlementSources(
                    LocalDate requestedBusinessDate
            ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        return loadCashSettlementSources(
                businessDate
        );
    }

    // =====================================================
    // NEW: GET CASH COLLECTIONS FOR ONE SETTLEMENT SOURCE
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Used when the Administrator selects an individual
    // outlet or vehicle and original cash collector.
    //
    // Example 1:
    //
    // requestedBusinessDate = 2026-12-12
    // requestedSourceType = OUTLET
    // outletId = 1
    // vehicleId = null
    // collectorUserId = 5
    //
    // Example 2:
    //
    // requestedBusinessDate = 2026-12-12
    // requestedSourceType = VEHICLE
    // outletId = null
    // vehicleId = 1
    // collectorUserId = 4
    //
    // Expected amounts are retrieved from the original
    // database records rather than frontend values.
    //
    // Returns original confirmed cash collection records.
    //
    // An empty list means no eligible cash records match
    // the supplied source, collector and business date.
    //
    // No physical cash receipt is confirmed here.
    // =====================================================

    @PreAuthorize("hasRole('ADMIN')")
    public List<CashCollectionResponse>
            getCashCollectionsForSettlementSource(
                    LocalDate requestedBusinessDate,
                    String requestedSourceType,
                    Long outletId,
                    Long vehicleId,
                    Long collectorUserId
            ) {

        // =============================================
        // 1. RESOLVE CURRENT BUSINESS DATE
        // =============================================

        LocalDate today =
                currentBusinessDate();

        // =============================================
        // 2. VALIDATE SELECTED BUSINESS DATE
        // =============================================

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate,
                        today
                );

        // =============================================
        // 3. NORMALIZE CASH SETTLEMENT SOURCE TYPE
        // =============================================

        String sourceType =
                normalizeSettlementSourceType(
                        requestedSourceType
                );

        // =============================================
        // 4. VALIDATE SOURCE AND COLLECTOR IDENTIFIERS
        // =============================================

        validateCashSettlementSource(
                sourceType,
                outletId,
                vehicleId,
                collectorUserId
        );

        // =============================================
        // 5. RETRIEVE ORIGINAL CASH COLLECTION RECORDS
        // =============================================

        return loadCashCollectionsForSettlementSource(
                businessDate,
                sourceType,
                outletId,
                vehicleId,
                collectorUserId
        );
    }
}