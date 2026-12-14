package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record CashCollectionResponse(

        // =============================================
        // COLLECTION SOURCE
        //
        // OUTLET
        // VEHICLE
        // =============================================

        String sourceType,

        Long collectionId,

        UUID receiptKey,

        // =============================================
        // ORIGINAL TRANSACTION REFERENCE
        //
        // OUTLET_SALE
        // DIRECT_BILL
        // WHOLESALE_ORDER
        // =============================================

        String referenceType,

        Long referenceId,

        // =============================================
        // OUTLET OR VEHICLE INFORMATION
        // =============================================

        Long outletId,

        Long vehicleId,

        String sourceName,

        // =============================================
        // PERSON WHO COLLECTED THE CASH
        // =============================================

        Long collectedBy,

        String collectedByName,

        // =============================================
        // COLLECTION INFORMATION
        // =============================================

        BigDecimal amount,

        String collectionStatus,

        OffsetDateTime collectedAt,

        LocalDate businessDate

) {
}