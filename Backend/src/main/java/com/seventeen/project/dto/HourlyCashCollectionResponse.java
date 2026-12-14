package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record HourlyCashCollectionResponse(

        // =============================================
        // BUSINESS DATE
        // =============================================

        LocalDate businessDate,

        // =============================================
        // HOUR INFORMATION
        //
        // hour: 0 to 23
        // hourLabel: 00:00, 01:00, ... 23:00
        // =============================================

        int hour,

        String hourLabel,

        // =============================================
        // HOURLY CASH COLLECTIONS
        // =============================================

        BigDecimal outletCashCollected,

        BigDecimal vehicleCashCollected,

        BigDecimal totalCashCollected,

        // =============================================
        // HOURLY TRANSACTION COUNTS
        // =============================================

        long outletCashTransactionCount,

        long vehicleCashTransactionCount,

        long totalCashTransactionCount

) {
}