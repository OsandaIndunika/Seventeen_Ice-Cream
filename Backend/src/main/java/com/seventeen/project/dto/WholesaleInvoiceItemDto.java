package com.seventeen.project.dto;

import java.math.BigDecimal;

// =====================================================
// WHOLESALE INVOICE ITEM DTO
//
// Represents an existing wholesale order item.
//
// Financial values come from:
//
// public.wholesale_order_items
//
// Original unit prices and line totals must not
// be replaced with current catalogue prices.
// =====================================================

public record WholesaleInvoiceItemDto(

        String productId,

        String productName,

        String size,

        String flavour,

        Integer quantity,

        BigDecimal unitPrice,

        BigDecimal lineTotal

) {
}