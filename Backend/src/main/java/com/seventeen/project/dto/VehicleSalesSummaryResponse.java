package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record VehicleSalesSummaryResponse(

        // =============================================
        // BUSINESS DATE
        // =============================================

        LocalDate businessDate,

        // =============================================
        // DELIVERY VEHICLE INFORMATION
        // =============================================

        Long vehicleId,

        String vehicleNumber,

        String vehicleStatus,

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