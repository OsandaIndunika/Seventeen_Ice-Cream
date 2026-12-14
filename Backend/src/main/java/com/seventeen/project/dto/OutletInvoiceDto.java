package com.seventeen.project.dto;

import java.math.BigDecimal;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.List;
import java.util.UUID;

public final class OutletInvoiceDto {

    private OutletInvoiceDto() {
    }

    // =====================================================
    // SAVED INVOICE HEADER
    // =====================================================

    public record InvoiceHeader(

            Long saleId,

            String invoiceNumber,

            UUID receiptKey,

            Long outletId,

            String outletName,

            Long managerUserId,

            String managerName,

            BigDecimal totalAmount,

            String paymentMethod,

            String paymentStatus,

            OffsetDateTime createdAt,

            LocalDate businessDate,

            long packagedItemCount,

            long servingItemCount,

            long packagedQuantity,

            long servingQuantity,

            long totalQuantity

    ) {
    }

    // =====================================================
    // ORIGINAL PACKAGED PRODUCT
    // =====================================================

    public record PackagedItem(

            Long id,

            Long saleId,

            Long stockId,

            String productId,

            String productName,

            String productSize,

            String flavour,

            int quantity,

            BigDecimal unitPrice,

            BigDecimal lineTotal

    ) {
    }

    // =====================================================
    // ORIGINAL SERVING ITEM
    // =====================================================

    public record ServingItem(

            Long id,

            Long saleId,

            Long servingOptionId,

            String itemName,

            String cornType,

            int scoopCount,

            List<String> flavours,

            int quantity,

            BigDecimal unitPrice,

            BigDecimal lineTotal,

            OffsetDateTime createdAt

    ) {
    }

    // =====================================================
    // PAGINATED INVOICE HISTORY
    // =====================================================

    public record InvoiceHistoryResponse(

            Long managerUserId,

            String managerName,

            LocalDate fromDate,

            LocalDate toDate,

            String timeZone,

            OffsetDateTime generatedAt,

            String invoiceNumber,

            int page,

            int size,

            long totalElements,

            long totalPages,

            boolean hasPrevious,

            boolean hasNext,

            List<InvoiceHeader> invoices

    ) {
    }

    // =====================================================
    // COMPLETE SAVED INVOICE DETAILS
    // =====================================================

    public record InvoiceDetailsResponse(

            InvoiceHeader invoice,

            List<PackagedItem> packagedItems,

            List<ServingItem> servingItems,

            BigDecimal packagedSubtotal,

            BigDecimal servingSubtotal,

            BigDecimal calculatedTotal,

            BigDecimal recordedTotal,

            BigDecimal reconciliationDifference,

            long packagedQuantity,

            long servingQuantity,

            long totalQuantity,

            boolean lineTotalsMatch,

            boolean totalsMatch,

            boolean quantitiesMatch,

            boolean reconciliationRequired,

            String reconciliationMessage,

            String timeZone,

            OffsetDateTime generatedAt

    ) {
    }
}