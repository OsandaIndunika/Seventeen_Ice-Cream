package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record OutletSalesSummaryResponse(

        // =============================================
        // BUSINESS DATE
        // =============================================

        LocalDate businessDate,

        // =============================================
        // OUTLET INFORMATION
        // =============================================

        Long outletId,

        String outletName,

        boolean active,

        // =============================================
        // FINANCIAL INFORMATION
        // =============================================

        BigDecimal totalSales,

        BigDecimal totalCashCollected,

        // =============================================
        // TRANSACTION COUNTS
        // =============================================

        long salesTransactionCount,

        long cashTransactionCount

) {
}