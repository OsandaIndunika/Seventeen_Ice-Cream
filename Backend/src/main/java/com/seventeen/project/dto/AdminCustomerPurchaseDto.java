package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.util.List;

public final class AdminCustomerPurchaseDto {

    private AdminCustomerPurchaseDto() {
    }

    // =====================================================
    // PURCHASE SOURCES
    // =====================================================

    public enum SourceType {

        WHOLESALE,

        SALES_MANAGER
    }

    // =====================================================
    // HISTORICAL BATCH TRACEABILITY
    // =====================================================

    public enum BatchTraceabilityStatus {

        COMPLETE,

        PARTIAL,

        NOT_RECORDED,

        INCONSISTENT
    }

    // =====================================================
    // CUSTOMER SHOP SUMMARY
    // =====================================================

    public record ShopSummary(

        String shopKey,

        SourceType sourceType,

        Long customerId,

        String shopName,

        String phone,

        String address,

        long purchaseCount,

        BigDecimal totalAmount,

        String latestPurchaseAt

    ) {
    }

    // =====================================================
    // PURCHASE HEADER
    // =====================================================

    public record PurchaseHeader(

        Long purchaseId,

        SourceType sourceType,

        Long customerId,

        String shopName,

        String phone,

        String address,

        String referenceNumber,

        String createdAt,

        String status,

        String paymentMethod,

        String paymentStatus,

        BigDecimal totalAmount,

        Boolean stockDeducted,

        String stockDeductedAt,

        String deliveryStatus

    ) {
    }

    // =====================================================
    // HISTORICAL PRODUCT BATCH ALLOCATION
    //
    // batchNumber remains a String.
    //
    // Example:
    // "055" must not become "55".
    //
    // vehicleBatchStockId is not the production batch ID.
    // =====================================================

    public record BatchAllocation(

        Long allocationId,

        Long vehicleBatchStockId,

        String batchNumber,

        Long quantity

    ) {
    }

    // =====================================================
    // PURCHASED PRODUCT
    // =====================================================

    public record PurchaseItem(

        Long itemId,

        String productId,

        String productName,

        String size,

        String flavour,

        Long quantity,

        BigDecimal unitPrice,

        BigDecimal lineTotal,

        String batchNumber,

        List<BatchAllocation> batchAllocations,

        Long allocatedQuantity,

        Long unallocatedQuantity,

        BatchTraceabilityStatus batchTraceabilityStatus,

        String batchTraceabilityMessage

    ) {

        public PurchaseItem {

            batchAllocations =
                batchAllocations == null
                    ? List.of()
                    : List.copyOf(batchAllocations);
        }
    }

    // =====================================================
    // COMPLETE PURCHASE DETAILS
    // =====================================================

    public record PurchaseDetails(

        PurchaseHeader header,

        List<PurchaseItem> items

    ) {

        public PurchaseDetails {

            items =
                items == null
                    ? List.of()
                    : List.copyOf(items);
        }
    }

    // =====================================================
    // COMPLETE SHOP PURCHASE HISTORY
    // =====================================================

    public record ShopPurchaseDetails(

        ShopSummary shop,

        List<PurchaseDetails> purchases

    ) {

        public ShopPurchaseDetails {

            purchases =
                purchases == null
                    ? List.of()
                    : List.copyOf(purchases);
        }
    }

    // =====================================================
    // ADMIN CUSTOMER PURCHASE DASHBOARD
    // =====================================================

    public record DashboardResponse(

        long totalShops,

        long wholesaleShops,

        long salesManagerShops,

        long wholesalePurchaseCount,

        long salesManagerPurchaseCount,

        BigDecimal wholesaleTotalAmount,

        BigDecimal salesManagerTotalAmount,

        List<ShopSummary> shops

    ) {

        public DashboardResponse {

            shops =
                shops == null
                    ? List.of()
                    : List.copyOf(shops);
        }
    }
}