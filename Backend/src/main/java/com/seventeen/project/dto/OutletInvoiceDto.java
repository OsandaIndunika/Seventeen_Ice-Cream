package com.seventeen.project.dto;

import java.math.BigDecimal;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.List;
import java.util.UUID;
import java.util.Objects;
import java.util.stream.Collectors;

public final class OutletInvoiceDto {

    private OutletInvoiceDto() {
    }

    // =====================================================
    // SAVED INVOICE HEADER
    //
    // Existing invoice header structure preserved.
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
    // ORIGINAL SALE BATCH ALLOCATION
    //
    // NEW:
    //
    // Represents the actual production batch allocated
    // to an original packaged outlet sale item.
    //
    // Database source:
    //
    // public.outlet_sale_batch_allocations
    // public.product_batches
    //
    // Database relationship:
    //
    // outlet_sale_batch_allocations.sale_item_id
    //     -> outlet_pos_sale_items.id
    //
    // outlet_sale_batch_allocations.batch_id
    //     -> product_batches.id
    //
    // IMPORTANT:
    //
    // batchNumber remains a String because production
    // batch numbers may contain leading zeros,
    // letters and hyphens.
    //
    // Batch numbers are not globally unique.
    //
    // The actual production batch is identified
    // using batchId.
    // =====================================================

    public record BatchAllocation(

            Long batchId,

            String batchNumber,

            int quantity

    ) {
    }

    // =====================================================
    // ORIGINAL PACKAGED PRODUCT
    //
    // Existing fields preserved:
    //
    // id
    // saleId
    // stockId
    // productId
    // productName
    // productSize
    // flavour
    // quantity
    // unitPrice
    // lineTotal
    //
    // NEW FIELDS:
    //
    // batchNumber
    // batchAllocations
    //
    // Batch information must come from the original
    // saved sale batch allocations.
    //
    // Do not retrieve batch information from current
    // freezer stock when generating historical invoices.
    //
    // Existing financial values are not changed.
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

            BigDecimal lineTotal,

            String batchNumber,

            List<BatchAllocation> batchAllocations

    ) {

        // =================================================
        // CANONICAL CONSTRUCTOR
        //
        // Preserve actual saved batch information.
        //
        // A historical sale item may have:
        //
        // - One batch allocation.
        // - Multiple batch allocations.
        // - No recorded batch allocation.
        //
        // Missing batch information does not invalidate
        // an existing outlet invoice.
        //
        // The original sold quantity and financial
        // amounts are never recalculated here.
        // =================================================

        public PackagedItem {

            // =============================================
            // PRESERVE BATCH ALLOCATION LIST
            //
            // Prevent accidental modification after
            // the invoice DTO has been constructed.
            //
            // Missing allocations become an empty list.
            // =============================================

            batchAllocations =
                    batchAllocations == null

                            ? List.of()

                            : List.copyOf(batchAllocations);

            // =============================================
            // GENERATE BATCH NUMBER DISPLAY VALUE
            //
            // Derive the display value from the actual
            // saved production batch allocations.
            //
            // Preserve separate allocation records,
            // including batches with the same displayed
            // batch number but different batch IDs.
            //
            // Duplicate display labels are removed only
            // from the convenience batchNumber field.
            //
            // No allocation record is removed.
            // =============================================

            if (!batchAllocations.isEmpty()) {

                String recordedBatchNumbers =
                        batchAllocations.stream()

                                .map(
                                        BatchAllocation::batchNumber
                                )

                                .filter(
                                        Objects::nonNull
                                )

                                .map(
                                        String::trim
                                )

                                .filter(
                                        number ->
                                                !number.isEmpty()
                                )

                                .distinct()

                                .collect(
                                        Collectors.joining(", ")
                                );

                batchNumber =
                        recordedBatchNumbers.isEmpty()

                                ? null

                                : recordedBatchNumbers;

            } else {

                // =========================================
                // NORMALIZE OPTIONAL BATCH NUMBER
                //
                // Preserve the supplied batch number
                // when a caller provides only the
                // batch display value.
                //
                // Missing values remain null.
                //
                // The frontend will display:
                //
                // "Not recorded"
                //
                // for missing batch information.
                // =========================================

                batchNumber =
                        batchNumber == null ||
                        batchNumber.trim().isEmpty()

                                ? null

                                : batchNumber.trim();
            }
        }

        // =================================================
        // BACKWARD-COMPATIBLE CONSTRUCTOR
        //
        // IMPORTANT:
        //
        // Existing OutletInvoiceRepository.java and
        // OutletInvoiceService.java may currently create
        // PackagedItem using the original 10 arguments.
        //
        // This constructor preserves those existing calls.
        //
        // No other file needs to be changed immediately
        // just to support this updated DTO.
        //
        // Historical items created through this constructor
        // will have no batch information until the
        // repository is updated.
        // =================================================

        public PackagedItem(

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

            this(

                    id,

                    saleId,

                    stockId,

                    productId,

                    productName,

                    productSize,

                    flavour,

                    quantity,

                    unitPrice,

                    lineTotal,

                    null,

                    List.of()
            );
        }

        // =================================================
        // CONSTRUCTOR WITH BATCH ALLOCATIONS
        //
        // NEW:
        //
        // Allows the updated invoice repository to
        // provide actual saved batch allocations without
        // separately constructing a batch display string.
        //
        // The canonical constructor automatically
        // derives batchNumber from batchAllocations.
        //
        // Existing quantities, prices and totals remain
        // unchanged.
        // =================================================

        public PackagedItem(

                Long id,

                Long saleId,

                Long stockId,

                String productId,

                String productName,

                String productSize,

                String flavour,

                int quantity,

                BigDecimal unitPrice,

                BigDecimal lineTotal,

                List<BatchAllocation> batchAllocations

        ) {

            this(

                    id,

                    saleId,

                    stockId,

                    productId,

                    productName,

                    productSize,

                    flavour,

                    quantity,

                    unitPrice,

                    lineTotal,

                    null,

                    batchAllocations
            );
        }

        // =================================================
        // CONSTRUCTOR WITH SINGLE BATCH NUMBER
        //
        // Supports callers that already retrieve a
        // reliable historical batch display value.
        //
        // No artificial batch allocation is created.
        //
        // Batch ID and allocation quantity are not
        // invented when they are unavailable.
        // =================================================

        public PackagedItem(

                Long id,

                Long saleId,

                Long stockId,

                String productId,

                String productName,

                String productSize,

                String flavour,

                int quantity,

                BigDecimal unitPrice,

                BigDecimal lineTotal,

                String batchNumber

        ) {

            this(

                    id,

                    saleId,

                    stockId,

                    productId,

                    productName,

                    productSize,

                    flavour,

                    quantity,

                    unitPrice,

                    lineTotal,

                    batchNumber,

                    List.of()
            );
        }
    }

    // =====================================================
    // ORIGINAL SERVING ITEM
    //
    // Existing cone and cup sales structure preserved.
    //
    // Batch allocation information is currently added
    // only to packaged products.
    //
    // No artificial batch numbers are assigned
    // to serving products.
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
    //
    // Existing invoice history, pagination,
    // date filtering and manager information preserved.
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
    //
    // Existing response structure preserved.
    //
    // PackagedItem now includes:
    //
    // batchNumber
    // batchAllocations
    //
    // Therefore, no additional top-level invoice fields
    // are required for batch number display.
    //
    // All existing reconciliation functionality remains
    // unchanged.
    //
    // Batch information must not modify:
    //
    // - Original product quantities.
    // - Original unit prices.
    // - Original line totals.
    // - Packaged subtotal.
    // - Serving subtotal.
    // - Recorded invoice total.
    // - Payment method.
    // - Payment status.
    //
    // Existing historical invoices remain accessible
    // even when batch allocations are unavailable.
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