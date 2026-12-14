package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class SalesReportDto {

    private SalesReportDto() {
    }

    // ==========================================
    // 1. COMPLETE SALES REPORT RESPONSE
    // ==========================================

    public record SalesReportResponse(

        LocalDate fromDate,

        LocalDate toDate,

        String timeZone,

        String currency,

        Long vehicleId,

        String vehicleNumber,

        String generatedAt,

        SalesSummary summary,

        PaymentSummary paymentSummary,

        CreditSummary creditSummary,

        WholesaleSummary wholesaleSummary,

        List<DailySalesRow> dailySales,

        List<HourlySalesRow> hourlySales,

        List<ProductSalesRow> productSales,

        List<ProductSalesRow> bestSellingProducts,

        List<PaymentMethodRow> paymentBreakdown,

        List<VehicleSalesRow> vehicleSales,

        List<RecentInvoiceRow> recentInvoices,

        List<VehicleOption> vehicles

    ) {}

    // ==========================================
    // 2. SALES SUMMARY
    //
    // Sales revenue is based on invoice
    // creation dates and wholesale delivery
    // completion dates.
    //
    // Payment collections are separate.
    // ==========================================

    public record SalesSummary(

        long totalInvoices,

        long paidInvoices,

        long partialInvoices,

        long pendingInvoices,

        long directSalesUnits,

        BigDecimal directSalesAmount,

        BigDecimal wholesaleSalesAmount,

        BigDecimal totalSalesAmount,

        BigDecimal averageInvoiceValue,

        BigDecimal confirmedCash,

        BigDecimal confirmedBankTransfers,

        BigDecimal confirmedCheques,

        BigDecimal outstandingInvoiceBalance,

        long deliveredWholesaleOrders

    ) {}

    // ==========================================
    // 3. DIRECT INVOICE SUMMARY
    //
    // Internal repository result.
    //
    // Invoice balances represent their
    // current confirmed payment position.
    //
    // They are not historical as-of balances.
    // ==========================================

    public record DirectInvoiceSummary(

        long totalInvoices,

        long paidInvoices,

        long partialInvoices,

        long pendingInvoices,

        long unitsSold,

        BigDecimal totalSalesAmount,

        BigDecimal outstandingBalance

    ) {}

    // ==========================================
    // 4. PAYMENT COLLECTION SUMMARY
    //
    // Physical cash is attributed to the
    // authenticated collector.
    //
    // Non-cash totals cover confirmed direct
    // sales payment proofs.
    //
    // Wholesale non-cash payments are not
    // included without verified attribution.
    // ==========================================

    public record PaymentSummary(

        BigDecimal directCash,

        BigDecimal wholesaleCash,

        BigDecimal totalCash,

        BigDecimal confirmedBankTransfers,

        BigDecimal confirmedCheques,

        BigDecimal totalConfirmedNonCash,

        BigDecimal totalTrackedCollections,

        long cashCollectionCount,

        long bankTransferCount,

        long chequeCount

    ) {}

    // ==========================================
    // 5. OUTSTANDING CREDIT SUMMARY
    //
    // Includes the current payment position
    // of CREDIT invoices created within
    // the selected report date range.
    // ==========================================

    public record CreditSummary(

        long totalCreditInvoices,

        long outstandingCreditInvoices,

        long fullyPaidCreditInvoices,

        BigDecimal totalCreditAmount,

        BigDecimal confirmedCreditPayments,

        BigDecimal outstandingCreditAmount

    ) {}

    // ==========================================
    // 6. WHOLESALE ORDER SUMMARY
    //
    // Attributed using historical vehicle
    // sales sessions and assignment events.
    //
    // Orders with ambiguous session ownership
    // are excluded.
    // ==========================================

    public record WholesaleSummary(

        long assignedOrders,

        long deliveredOrders,

        BigDecimal deliveredSalesAmount

    ) {}

    // ==========================================
    // 7. DAILY SALES PERFORMANCE
    // ==========================================

    public record DailySalesRow(

        LocalDate date,

        long invoiceCount,

        long deliveredWholesaleOrders,

        BigDecimal directSales,

        BigDecimal wholesaleSales,

        BigDecimal totalSales,

        BigDecimal confirmedCash,

        BigDecimal confirmedBankTransfers,

        BigDecimal confirmedCheques

    ) {}

    // ==========================================
    // 8. HOURLY SALES PERFORMANCE
    //
    // Hours use Asia/Colombo.
    //
    // For multi-day reports, each hour is
    // aggregated across the selected dates.
    // ==========================================

    public record HourlySalesRow(

        int hour,

        String hourLabel,

        long invoiceCount,

        BigDecimal directSales,

        BigDecimal wholesaleSales,

        BigDecimal totalSales,

        BigDecimal confirmedCash

    ) {}

    // ==========================================
    // 9. PRODUCT SALES ANALYSIS
    //
    // Based on original saved invoice items.
    //
    // Does not use today's catalogue prices.
    // Direct sales only.
    // ==========================================

    public record ProductSalesRow(

        String productId,

        String productName,

        String size,

        String flavour,

        long quantitySold,

        long invoiceCount,

        BigDecimal totalSales

    ) {}

    // ==========================================
    // 10. PAYMENT METHOD BREAKDOWN
    //
    // Invoice amount:
    // Original sales value of invoices.
    //
    // Confirmed paid:
    // Current confirmed payments against
    // those invoices.
    //
    // Collected during period:
    // Actual payment events within the
    // selected reporting dates.
    // ==========================================

    public record PaymentMethodRow(

        String paymentMethod,

        long invoiceCount,

        BigDecimal invoiceAmount,

        BigDecimal confirmedPaid,

        BigDecimal remainingBalance,

        BigDecimal collectedDuringPeriod

    ) {}

    // ==========================================
    // 11. VEHICLE-WISE SALES PERFORMANCE
    // ==========================================

    public record VehicleSalesRow(

        Long vehicleId,

        String vehicleNumber,

        long invoiceCount,

        long deliveredWholesaleOrders,

        BigDecimal directSales,

        BigDecimal wholesaleSales,

        BigDecimal totalSales,

        BigDecimal confirmedCash,

        BigDecimal confirmedBankTransfers,

        BigDecimal confirmedCheques

    ) {}

    // ==========================================
    // 12. RECENT SALES INVOICES
    //
    // No uploaded proof bytes or internal
    // evidence paths are returned.
    // ==========================================

    public record RecentInvoiceRow(

        long id,

        String invoiceNumber,

        String customerName,

        Long vehicleId,

        String vehicleNumber,

        String paymentMethod,

        String paymentStatus,

        BigDecimal totalAmount,

        BigDecimal confirmedCash,

        BigDecimal confirmedNonCash,

        BigDecimal confirmedPaid,

        BigDecimal remainingBalance,

        String createdAt

    ) {}

    // ==========================================
    // 13. VEHICLE FILTER OPTIONS
    //
    // Vehicles historically associated with
    // the authenticated Sales Manager.
    // ==========================================

    public record VehicleOption(

        long vehicleId,

        String vehicleNumber

    ) {}

    // ==========================================
    // 14. INTERNAL REPORT EVENT
    //
    // Used to aggregate daily, hourly and
    // vehicle-wise financial performance.
    //
    // Supported event types:
    //
    // DIRECT_SALE
    // WHOLESALE_SALE
    // DIRECT_CASH
    // WHOLESALE_CASH
    // BANK_TRANSFER
    // CHEQUE
    // ==========================================

    public record ReportEvent(

        LocalDate date,

        int hour,

        Long vehicleId,

        String vehicleNumber,

        String eventType,

        BigDecimal amount,

        long eventCount

    ) {}
}