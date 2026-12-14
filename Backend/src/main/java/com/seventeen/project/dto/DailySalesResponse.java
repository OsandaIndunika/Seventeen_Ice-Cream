package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record DailySalesResponse(

        // =============================================
        // BUSINESS DATE
        // =============================================

        LocalDate businessDate,

        // =============================================
        // DAILY RECORDED SALES
        // =============================================

        BigDecimal outletSales,

        BigDecimal vehicleSales,

        BigDecimal totalSales,

        // =============================================
        // DAILY CASH COLLECTIONS
        // =============================================

        BigDecimal outletCashCollected,

        BigDecimal vehicleCashCollected,

        BigDecimal totalCashCollected,

        // =============================================
        // DAILY SALES TRANSACTION COUNTS
        // =============================================

        long outletTransactionCount,

        long vehicleTransactionCount,

        long totalTransactionCount,

        // =============================================
        // DAILY CASH TRANSACTION COUNTS
        // =============================================

        long outletCashTransactionCount,

        long vehicleCashTransactionCount,

        long totalCashTransactionCount

) {
}