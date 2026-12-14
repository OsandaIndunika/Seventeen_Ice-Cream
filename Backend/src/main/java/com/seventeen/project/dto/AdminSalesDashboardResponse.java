package com.seventeen.project.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record AdminSalesDashboardResponse(

        // =============================================
        // DASHBOARD DATE SETTINGS
        // =============================================

        LocalDate businessDate,

        LocalDate fromDate,

        LocalDate toDate,

        // =============================================
        // BUSINESS TIME ZONE
        // =============================================

        String timezone,

        // =============================================
        // DASHBOARD REFRESH INFORMATION
        // =============================================

        OffsetDateTime generatedAt,

        int refreshIntervalMs,

        String updateMode,

        // =============================================
        // SELECTED DAY FINANCIAL SUMMARY
        // =============================================

        AdminSalesSummaryResponse summary,

        // =============================================
        // DAILY SALES AND CASH COLLECTION GRAPH
        // =============================================

        List<DailySalesResponse> dailySales,

        // =============================================
        // HOURLY CASH COLLECTION GRAPH
        // =============================================

        List<HourlyCashCollectionResponse> hourlyCashCollections,

        // =============================================
        // INDIVIDUAL OUTLET SUMMARIES
        // =============================================

        List<OutletSalesSummaryResponse> outletSales,

        // =============================================
        // INDIVIDUAL VEHICLE SUMMARIES
        // =============================================

        List<VehicleSalesSummaryResponse> vehicleSales,

        // =============================================
        // RECENT CASH COLLECTIONS
        // =============================================

        List<CashCollectionResponse> recentCashCollections

) {
}