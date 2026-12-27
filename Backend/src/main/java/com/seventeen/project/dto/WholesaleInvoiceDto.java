package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

// =====================================================
// WHOLESALE INVOICE DTO
//
// Represents an order-based invoice view.
//
// Existing wholesale orders are the source of
// original invoice prices and totals.
//
// Payment information is reported separately
// from the original order amount.
//
// No duplicate invoice or payment records
// are created.
// =====================================================

public record WholesaleInvoiceDto(

        // ==========================================
        // INVOICE IDENTIFICATION
        // ==========================================

        Long orderId,

        String invoiceNumber,

        OffsetDateTime invoiceDate,

        // ==========================================
        // CUSTOMER INFORMATION
        // ==========================================

        String customerName,

        String shopName,

        String email,

        String phone,

        // ==========================================
        // ORIGINAL BILLING INFORMATION
        // ==========================================

        String billingAddress,

        String deliveryAddress,

        String purchaseOrderNumber,

        // ==========================================
        // ORDER AND DELIVERY INFORMATION
        // ==========================================

        String orderStatus,

        String deliveryStatus,

        String vehicleNumber,

        // ==========================================
        // PAYMENT INFORMATION
        // ==========================================

        String paymentMethod,

        String recordedPaymentStatus,

        String paymentStatus,

        boolean paymentReconciled,

        // ==========================================
        // ORIGINAL PURCHASED PRODUCTS
        // ==========================================

        List<WholesaleInvoiceItemDto> items,

        // ==========================================
        // ORIGINAL FINANCIAL VALUES
        // ==========================================

        BigDecimal productSubtotal,

        BigDecimal deliveryCharge,

        BigDecimal taxAmount,

        BigDecimal totalAmount,

        // ==========================================
        // VERIFIED PAYMENT VALUES
        //
        // Null when payment reconciliation
        // has not been verified.
        // ==========================================

        BigDecimal paidAmount,

        BigDecimal outstandingBalance,

        BigDecimal overpaidAmount,

        // ==========================================
        // ADDITIONAL INFORMATION
        // ==========================================

        String currency,

        String invoiceType,

        String paymentNote

) {

    // ==============================================
    // PROTECT RETURNED INVOICE ITEM COLLECTION
    // ==============================================

    public WholesaleInvoiceDto {

        items = items == null
                ? List.of()
                : List.copyOf(items);
    }
}