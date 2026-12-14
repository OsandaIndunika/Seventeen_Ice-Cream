package com.seventeen.project.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class AdminCashSettlementDto {

    private AdminCashSettlementDto() {
    }

    // =====================================================
    // SOURCE TYPES
    // =====================================================

    public enum SourceType {

        OUTLET,

        VEHICLE
    }

    // =====================================================
    // SETTLEMENT STATUSES
    //
    // PENDING is a calculated source status.
    // RECONCILIATION_REQUIRED is a calculated warning.
    //
    // Neither is inserted into daily_cash_settlements.
    // =====================================================

    public enum SettlementStatus {

        PENDING,

        PARTIALLY_SETTLED,

        SETTLED,

        SHORTAGE,

        EXCESS,

        VOIDED,

        RECONCILIATION_REQUIRED
    }

    // =====================================================
    // CONFIRM PHYSICAL CASH HANDOVER REQUEST
    //
    // Expected amount is calculated by the backend.
    // Administrator identity is resolved from JWT.
    //
    // expectedOutstandingAmount is the amount displayed
    // to Admin before confirmation.
    //
    // It is used only to detect stale confirmation data.
    // It is not trusted as the actual expected amount.
    // =====================================================

    public record ConfirmSettlementRequest(

            UUID requestKey,

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId,

            BigDecimal expectedOutstandingAmount,

            BigDecimal receivedAmount,

            Boolean finalHandover,

            String remarks

    ) {
    }

    // =====================================================
    // VOID INCORRECT SETTLEMENT REQUEST
    // =====================================================

    public record VoidSettlementRequest(

            String reason

    ) {
    }

    // =====================================================
    // INDIVIDUAL CASH SETTLEMENT SOURCE
    //
    // One source represents:
    //
    // Business date
    // + Outlet or vehicle
    // + Original cash collector.
    // =====================================================

    public record CashSettlementSourceResponse(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            String sourceName,

            Long collectorUserId,

            String collectorName,

            String collectorRole,

            BigDecimal expectedCashAmount,

            BigDecimal receivedAmount,

            BigDecimal allocatedAmount,

            BigDecimal outstandingAmount,

            BigDecimal pendingAmount,

            BigDecimal shortageAmount,

            BigDecimal excessAmount,

            long cashTransactionCount,

            long settlementCount,

            String status,

            boolean settlementEligible,

            boolean reconciliationRequired,

            OffsetDateTime firstCollectedAt,

            OffsetDateTime lastCollectedAt,

            OffsetDateTime lastReceivedAt

    ) {
    }

    // =====================================================
    // DAILY CASH SETTLEMENT SUMMARY
    //
    // Amounts are grouped by original collection date,
    // not by the date on which cash is handed over.
    //
    // receivedTodayAmount is a separate measure of cash
    // physically received on the current business date.
    // =====================================================

    public record CashSettlementSummaryResponse(

            LocalDate businessDate,

            String currency,

            BigDecimal outletCashCollected,

            BigDecimal vehicleCashCollected,

            BigDecimal totalCashCollected,

            BigDecimal outletCashReceived,

            BigDecimal vehicleCashReceived,

            BigDecimal totalCashReceived,

            BigDecimal totalAllocatedAmount,

            BigDecimal totalOutstandingAmount,

            BigDecimal totalPendingAmount,

            BigDecimal totalShortageAmount,

            BigDecimal totalExcessAmount,

            BigDecimal receivedTodayAmount,

            BigDecimal settlementPercentage,

            long totalSources,

            long settledSources,

            long pendingSources,

            long shortageSources,

            long excessSources,

            long reconciliationRequiredSources,

            long settlementCount,

            OffsetDateTime generatedAt

    ) {
    }

    // =====================================================
    // ORIGINAL COLLECTION ALLOCATION ITEM
    //
    // Exactly one original collection FK is populated.
    //
    // OUTLET:
    // outletSaleId
    //
    // VEHICLE:
    // vehicleCashCollectionId
    // =====================================================

    public record CashSettlementItemResponse(

            Long id,

            Long settlementId,

            String collectionSourceType,

            Long outletSaleId,

            Long vehicleCashCollectionId,

            String referenceType,

            Long referenceId,

            BigDecimal originalCollectionAmount,

            BigDecimal allocatedAmount,

            OffsetDateTime collectedAt,

            OffsetDateTime createdAt

    ) {
    }

    // =====================================================
    // SAVED CASH SETTLEMENT RECEIPT
    //
    // Matches daily_cash_settlements.
    //
    // Includes names for frontend display.
    // =====================================================

    public record CashSettlementResponse(

            Long id,

            String settlementNumber,

            UUID requestKey,

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            String sourceName,

            Long collectorUserId,

            String collectorName,

            String collectorRole,

            BigDecimal expectedAmount,

            BigDecimal receivedAmount,

            BigDecimal allocatedAmount,

            BigDecimal shortageAmount,

            BigDecimal excessAmount,

            boolean finalHandover,

            String status,

            Long receivedBy,

            String receivedByName,

            OffsetDateTime receivedAt,

            String remarks,

            OffsetDateTime createdAt,

            Long voidedBy,

            String voidedByName,

            OffsetDateTime voidedAt,

            String voidReason

    ) {
    }

    // =====================================================
    // COMPLETE SETTLEMENT DETAILS
    // =====================================================

    public record CashSettlementDetailsResponse(

            CashSettlementResponse settlement,

            List<CashSettlementItemResponse> items

    ) {

        public CashSettlementDetailsResponse {

            items = List.copyOf(items);
        }
    }

    // =====================================================
    // CONFIRMATION RESPONSE
    //
    // duplicate=true means an existing successful
    // confirmation was returned for the same requestKey.
    //
    // No additional cash receipt was created.
    // =====================================================

    public record ConfirmSettlementResponse(

            boolean success,

            boolean duplicate,

            String message,

            CashSettlementDetailsResponse details

    ) {
    }

    // =====================================================
    // VOID RESPONSE
    // =====================================================

    public record VoidSettlementResponse(

            boolean success,

            boolean alreadyVoided,

            String message,

            CashSettlementDetailsResponse details

    ) {
    }

    // =====================================================
    // PAGINATED SETTLEMENT HISTORY
    // =====================================================

    public record CashSettlementHistoryResponse(

            LocalDate fromDate,

            LocalDate toDate,

            int limit,

            long offset,

            long totalRecords,

            boolean hasMore,

            List<CashSettlementResponse> settlements

    ) {

        public CashSettlementHistoryResponse {

            settlements = List.copyOf(settlements);
        }
    }

    // =====================================================
    // COMPLETE CASH SETTLEMENT DASHBOARD
    // =====================================================

    public record CashSettlementDashboardResponse(

            LocalDate businessDate,

            String timeZone,

            int refreshIntervalMs,

            CashSettlementSummaryResponse summary,

            List<CashSettlementSourceResponse> sources,

            CashSettlementHistoryResponse history

    ) {

        public CashSettlementDashboardResponse {

            sources = List.copyOf(sources);
        }
    }
}