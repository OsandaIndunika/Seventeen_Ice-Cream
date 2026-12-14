package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record AdminSalesSummaryResponse(

        LocalDate businessDate,

        // =============================================
        // RECORDED SALES
        // =============================================

        BigDecimal outletSales,

        BigDecimal vehicleSales,

        BigDecimal totalSales,

        // =============================================
        // CONFIRMED CASH COLLECTIONS
        // =============================================

        BigDecimal outletCashCollected,

        BigDecimal vehicleCashCollected,

        BigDecimal totalCashCollected,

        // =============================================
        // SALES TRANSACTION COUNTS
        // =============================================

        long outletTransactionCount,

        long vehicleTransactionCount,

        long totalTransactionCount,

        // =============================================
        // CASH COLLECTION COUNTS
        // =============================================

        long outletCashTransactionCount,

        long vehicleCashTransactionCount,

        long totalCashTransactionCount

) {
}