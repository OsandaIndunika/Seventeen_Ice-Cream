package com.seventeen.project.dto;

import java.math.BigDecimal;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.List;

public final class OutletSalesReportDto {

    private OutletSalesReportDto() {
    }

    // =====================================================
    // PRODUCT CATEGORY
    // =====================================================

    public enum ProductCategory {

        ALL,

        PACKAGED,

        SERVING
    }

    // =====================================================
    // PRODUCT RANKING METHOD
    // =====================================================

    public enum ProductSortBy {

        QUANTITY,

        REVENUE
    }

    // =====================================================
    // AUTHORIZED OUTLET INFORMATION
    // =====================================================

    public record OutletInfo(

            Long outletId,

            String outletName,

            Long managerUserId,

            String managerName,

            boolean active

    ) {
    }

    // =====================================================
    // RETAIL SALES SUMMARY
    //
    // Only completed CASH and PAID outlet sales
    // are included.
    //
    // Card and cheque statistics are not included.
    //
    // Monetary values use BigDecimal.
    //
    // Quantity represents actual sold items,
    // not manufactured quantities or freezer stock.
    // =====================================================

    public record SalesSummaryResponse(

            Long outletId,

            LocalDate fromDate,

            LocalDate toDate,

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
    }

    // =====================================================
    // DAILY SALES CHART RESPONSE
    //
    // Returns one record for every business date
    // in the selected reporting period.
    //
    // Dates without sales contain zero amounts.
    // =====================================================

    public record DailySalesResponse(

            LocalDate businessDate,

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
    }

    // =====================================================
    // BEST-SELLING PRODUCT RESPONSE
    //
    // itemType:
    //
    // PACKAGED
    // SERVING
    //
    // PACKAGED:
    //
    // itemId = product_id
    // productSize = original saved product_size
    // flavours = original saved flavour
    //
    // SERVING:
    //
    // itemId = serving_option_id
    // cornType = original saved corn_type
    // scoopCount = original saved scoop_count
    // flavours = original saved JSONB flavours
    //
    // productSize is NULL for serving items.
    //
    // cornType and scoopCount are NULL for
    // packaged products.
    //
    // Original flavour order is preserved.
    // =====================================================

    public record BestSellingProductResponse(

            int rank,

            String itemType,

            String itemId,

            String itemName,

            String productSize,

            List<String> flavours,

            String cornType,

            Integer scoopCount,

            long totalQuantitySold,

            BigDecimal totalSalesRevenue,

            long billCount

    ) {
    }

    // =====================================================
    // PRODUCT RANKING REPORT
    //
    // Returned by the independent best-selling
    // products endpoint.
    // =====================================================

    public record BestSellingProductsResponse(

            OutletInfo outlet,

            LocalDate fromDate,

            LocalDate toDate,

            String timeZone,

            OffsetDateTime generatedAt,

            ProductCategory category,

            ProductSortBy sortBy,

            int limit,

            int returnedCount,

            List<BestSellingProductResponse> products

    ) {
    }

    // =====================================================
    // COMPLETE OUTLET SALES REPORT DASHBOARD
    //
    // Includes:
    //
    // - Authorized outlet information.
    // - Selected reporting dates.
    // - Financial summary.
    // - Daily sales chart data.
    // - Combined product rankings.
    // - Packaged product rankings.
    // - Serving product rankings.
    //
    // Invoice history is retrieved separately
    // through the existing OutletInvoiceService.
    // =====================================================

    public record OutletSalesReportDashboardResponse(

            OutletInfo outlet,

            LocalDate fromDate,

            LocalDate toDate,

            String timeZone,

            OffsetDateTime generatedAt,

            ProductSortBy sortBy,

            int productLimit,

            SalesSummaryResponse summary,

            List<DailySalesResponse> dailySales,

            List<BestSellingProductResponse> bestSellingProducts,

            List<BestSellingProductResponse> bestSellingPackagedProducts,

            List<BestSellingProductResponse> bestSellingServingProducts

    ) {
    }
}