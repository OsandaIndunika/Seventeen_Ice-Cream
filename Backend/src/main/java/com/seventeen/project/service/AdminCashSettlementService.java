package com.seventeen.project.service;

import com.seventeen.project.dto.AdminCashSettlementDto.*;

import com.seventeen.project.repository.AdminCashSettlementRepository;
import com.seventeen.project.repository.AdminCashSettlementRepository.AdminUser;
import com.seventeen.project.repository.AdminCashSettlementRepository.CollectionBalance;
import com.seventeen.project.repository.AdminCashSettlementRepository.SettlementInsert;
import com.seventeen.project.repository.AdminCashSettlementRepository.SettlementItemInsert;
import com.seventeen.project.repository.AdminCashSettlementRepository.SourceReceiptTotals;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@PreAuthorize("hasRole('ADMIN')")
@Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
)
public class AdminCashSettlementService {

    // =====================================================
    // CONFIGURATION
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final String CURRENCY = "LKR";

    private static final String OUTLET = "OUTLET";

    private static final String VEHICLE = "VEHICLE";

    private static final String PENDING = "PENDING";

    private static final String PARTIALLY_SETTLED =
            "PARTIALLY_SETTLED";

    private static final String SETTLED = "SETTLED";

    private static final String SHORTAGE = "SHORTAGE";

    private static final String EXCESS = "EXCESS";

    private static final String VOIDED = "VOIDED";

    private static final String RECONCILIATION_REQUIRED =
            "RECONCILIATION_REQUIRED";

    private static final int REFRESH_INTERVAL_MS = 5000;

    private static final int DEFAULT_HISTORY_LIMIT = 25;

    private static final int MAX_HISTORY_LIMIT = 100;

    private static final int MAX_HISTORY_DAYS = 366;

    private static final int MAX_REMARKS_LENGTH = 2000;

    private static final BigDecimal ZERO =
            new BigDecimal("0.00");

    private static final BigDecimal ONE_HUNDRED =
            new BigDecimal("100.00");

    // NUMERIC(14,2)

    private static final BigDecimal MAX_AMOUNT =
            new BigDecimal("999999999999.99");

    // =====================================================
    // REPOSITORY
    // =====================================================

    private final AdminCashSettlementRepository repository;

    public AdminCashSettlementService(
            AdminCashSettlementRepository repository
    ) {

        this.repository = repository;
    }

    // =====================================================
    // INTERNAL SOURCE IDENTIFIER
    //
    // A source is uniquely identified by:
    //
    // Business date
    // + Source type
    // + Outlet or vehicle
    // + Original collector.
    // =====================================================

    private record SourceKey(

            LocalDate businessDate,

            String sourceType,

            Long outletId,

            Long vehicleId,

            Long collectorUserId

    ) {
    }

    // =====================================================
    // INTERNAL DATE RANGE
    // =====================================================

    private record DateRange(

            LocalDate fromDate,

            LocalDate toDate

    ) {
    }

    // =====================================================
    // INTERNAL NORMALIZED CONFIRMATION REQUEST
    // =====================================================

    private record ValidatedConfirmation(

            java.util.UUID requestKey,

            SourceKey source,

            BigDecimal expectedOutstandingAmount,

            BigDecimal receivedAmount,

            boolean finalHandover,

            String remarks

    ) {
    }

    // =====================================================
    // INTERNAL SOURCE AGGREGATION
    // =====================================================

    private static final class SourceAccumulator {

        private final SourceKey key;

        private String sourceName;

        private String collectorName;

        private String collectorRole;

        private BigDecimal expectedAmount = ZERO;

        private BigDecimal receivedAmount = ZERO;

        private BigDecimal allocatedAmount = ZERO;

        private BigDecimal headerAllocatedAmount = ZERO;

        private BigDecimal outstandingAmount = ZERO;

        private BigDecimal excessAmount = ZERO;

        private long cashTransactionCount;

        private long settlementCount;

        private boolean reconciliationRequired;

        private OffsetDateTime firstCollectedAt;

        private OffsetDateTime lastCollectedAt;

        private OffsetDateTime lastReceivedAt;

        private final Set<Long> collectionIds =
                new HashSet<>();

        private final List<CashSettlementResponse> receipts =
                new ArrayList<>();

        private SourceAccumulator(SourceKey key) {

            this.key = key;
        }
    }

    // =====================================================
    // EXCEPTION HELPERS
    // =====================================================

    private ResponseStatusException badRequest(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException unauthorized(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                message
        );
    }

    private ResponseStatusException forbidden(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                message
        );
    }

    private ResponseStatusException notFound(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    private ResponseStatusException internalError(
            String message
    ) {

        return new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                message
        );
    }

    // =====================================================
    // AUTHENTICATE ENABLED ADMINISTRATOR
    //
    // Administrator identity is retrieved from the
    // authenticated principal email.
    //
    // Never trust an Administrator ID supplied by
    // the frontend.
    // =====================================================

    private AdminUser requireAdmin(
            String email
    ) {

        if (email == null || email.isBlank()) {

            throw unauthorized(
                    "Administrator authentication is required."
            );
        }

        return repository.findEnabledAdminByEmail(
                email.trim()
        ).orElseThrow(() -> forbidden(
                "An enabled Administrator account is required."
        ));
    }

    // =====================================================
    // CURRENT BUSINESS DATE
    //
    // PostgreSQL is the authoritative date source.
    // =====================================================

    private LocalDate currentBusinessDate() {

        LocalDate today =
                repository.getCurrentBusinessDate();

        if (today == null) {

            throw internalError(
                    "Unable to determine the current business date."
            );
        }

        return today;
    }

    // =====================================================
    // CURRENT DATABASE TIMESTAMP
    // =====================================================

    private OffsetDateTime generatedAt() {

        OffsetDateTime timestamp =
                repository.getGeneratedAt();

        if (timestamp == null) {

            throw internalError(
                    "Unable to determine settlement generation time."
            );
        }

        return timestamp.atZoneSameInstant(
                FACTORY_ZONE
        ).toOffsetDateTime();
    }

    // =====================================================
    // VALIDATE BUSINESS DATE
    //
    // Historical settlements are supported.
    //
    // Future business dates are rejected.
    // =====================================================

    private LocalDate resolveBusinessDate(
            LocalDate requestedDate
    ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate businessDate =
                requestedDate == null
                        ? today
                        : requestedDate;

        if (businessDate.isAfter(today)) {

            throw badRequest(
                    "Business date cannot be in the future."
            );
        }

        return businessDate;
    }

    // =====================================================
    // VALIDATE POSITIVE DATABASE ID
    // =====================================================

    private Long requirePositiveId(
            Long id,
            String fieldName
    ) {

        if (id == null || id <= 0) {

            throw badRequest(
                    "A valid " + fieldName + " is required."
            );
        }

        return id;
    }

    // =====================================================
    // NORMALIZE SOURCE TYPE
    // =====================================================

    private String normalizeSourceType(
            String sourceType
    ) {

        if (sourceType == null || sourceType.isBlank()) {

            throw badRequest(
                    "Cash settlement source type is required."
            );
        }

        String normalized =
                sourceType.trim()
                        .toUpperCase(Locale.ROOT);

        if (
                !OUTLET.equals(normalized)
                && !VEHICLE.equals(normalized)
        ) {

            throw badRequest(
                    "Cash settlement source type must be OUTLET or VEHICLE."
            );
        }

        return normalized;
    }

    // =====================================================
    // VALIDATE MONETARY AMOUNT
    //
    // All money is represented using BigDecimal.
    //
    // Maximum two meaningful decimal places.
    //
    // No floating-point monetary calculations.
    // =====================================================

    private BigDecimal validateAmount(
            BigDecimal amount,
            String fieldName
    ) {

        if (amount == null) {

            throw badRequest(
                    fieldName + " is required."
            );
        }

        if (amount.signum() < 0) {

            throw badRequest(
                    fieldName + " cannot be negative."
            );
        }

        if (amount.compareTo(MAX_AMOUNT) > 0) {

            throw badRequest(
                    fieldName + " exceeds the maximum allowed amount."
            );
        }

        try {

            return amount.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException exception) {

            throw badRequest(
                    fieldName + " cannot contain more than two decimal places."
            );
        }
    }

    // =====================================================
    // VALIDATE DATABASE MONEY
    //
    // Invalid financial values must not silently
    // become valid zero amounts.
    // =====================================================

    private BigDecimal databaseMoney(
            BigDecimal amount
    ) {

        if (amount == null || amount.signum() < 0) {

            throw internalError(
                    "Invalid financial amount received from the database."
            );
        }

        try {

            return amount.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException exception) {

            throw internalError(
                    "Invalid monetary precision received from the database."
            );
        }
    }

    // =====================================================
    // NORMALIZE REMARKS
    // =====================================================

    private String normalizeRemarks(
            String remarks
    ) {

        if (remarks == null || remarks.isBlank()) {

            return null;
        }

        String normalized =
                remarks.trim();

        if (normalized.length() > MAX_REMARKS_LENGTH) {

            throw badRequest(
                    "Remarks cannot exceed "
                            + MAX_REMARKS_LENGTH
                            + " characters."
            );
        }

        return normalized;
    }

    // =====================================================
    // SOURCE KEY HELPERS
    // =====================================================

    private SourceKey sourceKey(
            CollectionBalance collection
    ) {

        return new SourceKey(
                collection.businessDate(),
                collection.sourceType(),
                collection.outletId(),
                collection.vehicleId(),
                collection.collectorUserId()
        );
    }

    private SourceKey sourceKey(
            SourceReceiptTotals totals
    ) {

        return new SourceKey(
                totals.businessDate(),
                totals.sourceType(),
                totals.outletId(),
                totals.vehicleId(),
                totals.collectorUserId()
        );
    }

    private SourceKey sourceKey(
            CashSettlementResponse receipt
    ) {

        return new SourceKey(
                receipt.businessDate(),
                receipt.sourceType(),
                receipt.outletId(),
                receipt.vehicleId(),
                receipt.collectorUserId()
        );
    }

    // =====================================================
    // VALIDATE SOURCE STRUCTURE
    // =====================================================

    private boolean validSourceStructure(
            SourceKey key
    ) {

        if (
                key.businessDate() == null
                || key.collectorUserId() == null
                || key.collectorUserId() <= 0
        ) {

            return false;
        }

        if (OUTLET.equals(key.sourceType())) {

            return key.outletId() != null
                    && key.outletId() > 0
                    && key.vehicleId() == null;
        }

        if (VEHICLE.equals(key.sourceType())) {

            return key.vehicleId() != null
                    && key.vehicleId() > 0
                    && key.outletId() == null;
        }

        return false;
    }

    // =====================================================
    // CHECK WHETHER SOURCE STILL EXISTS
    //
    // Inactive outlets and historical disabled collectors
    // remain supported.
    //
    // The actual recorded collector is used instead of
    // current assignments.
    // =====================================================

    private boolean sourceExists(
            SourceKey key
    ) {

        if (!validSourceStructure(key)) {

            return false;
        }

        if (!repository.collectorExists(
                key.collectorUserId()
        )) {

            return false;
        }

        if (OUTLET.equals(key.sourceType())) {

            return repository.outletExists(
                    key.outletId()
            );
        }

        return repository.vehicleExists(
                key.vehicleId()
        );
    }

    // =====================================================
    // FALLBACK SOURCE NAME
    // =====================================================

    private String fallbackSourceName(
            SourceKey key
    ) {

        if (OUTLET.equals(key.sourceType())) {

            return key.outletId() == null
                    ? "Unknown Outlet"
                    : "Outlet #" + key.outletId();
        }

        if (VEHICLE.equals(key.sourceType())) {

            return key.vehicleId() == null
                    ? "Unknown Vehicle"
                    : "Vehicle #" + key.vehicleId();
        }

        return "Unknown Source";
    }

    // =====================================================
    // SELECT VALID DISPLAY TEXT
    // =====================================================

    private String displayText(
            String preferred,
            String fallback
    ) {

        if (preferred == null || preferred.isBlank()) {

            return fallback;
        }

        return preferred.trim();
    }

    // =====================================================
    // TIMESTAMP HELPERS
    // =====================================================

    private OffsetDateTime earlier(
            OffsetDateTime first,
            OffsetDateTime second
    ) {

        if (first == null) {
            return second;
        }

        if (second == null) {
            return first;
        }

        return first.isBefore(second)
                ? first
                : second;
    }

    private OffsetDateTime later(
            OffsetDateTime first,
            OffsetDateTime second
    ) {

        if (first == null) {
            return second;
        }

        if (second == null) {
            return first;
        }

        return first.isAfter(second)
                ? first
                : second;
    }

    // =====================================================
    // RESOLVE SETTLEMENT HISTORY LIMIT
    // =====================================================

    private int resolveHistoryLimit(
            Integer requestedLimit
    ) {

        int limit =
                requestedLimit == null
                        ? DEFAULT_HISTORY_LIMIT
                        : requestedLimit;

        if (limit < 1 || limit > MAX_HISTORY_LIMIT) {

            throw badRequest(
                    "History limit must be between 1 and "
                            + MAX_HISTORY_LIMIT
                            + "."
            );
        }

        return limit;
    }

    // =====================================================
    // RESOLVE HISTORY OFFSET
    // =====================================================

    private long resolveHistoryOffset(
            Long requestedOffset
    ) {

        long offset =
                requestedOffset == null
                        ? 0L
                        : requestedOffset;

        if (offset < 0) {

            throw badRequest(
                    "History offset cannot be negative."
            );
        }

        return offset;
    }

    // =====================================================
    // VALIDATE HISTORY DATE RANGE
    // =====================================================

    private DateRange resolveHistoryRange(
            LocalDate requestedFromDate,
            LocalDate requestedToDate
    ) {

        LocalDate today =
                currentBusinessDate();

        LocalDate toDate =
                requestedToDate == null
                        ? today
                        : requestedToDate;

        LocalDate fromDate =
                requestedFromDate == null
                        ? toDate.minusDays(6)
                        : requestedFromDate;

        if (fromDate.isAfter(toDate)) {

            throw badRequest(
                    "History start date cannot be after end date."
            );
        }

        if (toDate.isAfter(today)) {

            throw badRequest(
                    "History end date cannot be in the future."
            );
        }

        long days =
                ChronoUnit.DAYS.between(
                        fromDate,
                        toDate
                ) + 1;

        if (days > MAX_HISTORY_DAYS) {

            throw badRequest(
                    "History date range cannot exceed "
                            + MAX_HISTORY_DAYS
                            + " days."
            );
        }

        return new DateRange(
                fromDate,
                toDate
        );
    }

    // =====================================================
    // VALIDATE CONFIRMATION REQUEST
    // =====================================================

    private ValidatedConfirmation validateConfirmation(
            ConfirmSettlementRequest request,
            AdminUser admin
    ) {

        if (request == null) {

            throw badRequest(
                    "Cash settlement information is required."
            );
        }

        if (request.requestKey() == null) {

            throw badRequest(
                    "A unique settlement request key is required."
            );
        }

        if (request.businessDate() == null) {

            throw badRequest(
                    "Cash settlement business date is required."
            );
        }

        LocalDate businessDate =
                resolveBusinessDate(
                        request.businessDate()
                );

        String sourceType =
                normalizeSourceType(
                        request.sourceType()
                );

        Long collectorUserId =
                requirePositiveId(
                        request.collectorUserId(),
                        "cash collector user ID"
                );

        if (Objects.equals(
                collectorUserId,
                admin.id()
        )) {

            throw forbidden(
                    "You cannot confirm your own cash handover."
            );
        }

        SourceKey source =
                new SourceKey(
                        businessDate,
                        sourceType,
                        request.outletId(),
                        request.vehicleId(),
                        collectorUserId
                );

        if (!validSourceStructure(source)) {

            throw badRequest(
                    "Supply a valid outlet ID or vehicle ID "
                            + "according to the selected source type."
            );
        }

        BigDecimal receivedAmount =
                validateAmount(
                        request.receivedAmount(),
                        "Received cash amount"
                );

        BigDecimal expectedOutstandingAmount =
                validateAmount(
                        request.expectedOutstandingAmount(),
                        "Expected outstanding amount"
                );

        if (expectedOutstandingAmount.signum() <= 0) {

            throw badRequest(
                    "Expected outstanding amount must be greater than zero."
            );
        }

        if (request.finalHandover() == null) {

            throw badRequest(
                    "Final handover selection is required."
            );
        }

        boolean finalHandover =
                request.finalHandover();

        if (
                receivedAmount.signum() == 0
                && !finalHandover
        ) {

            throw badRequest(
                    "A partial cash receipt must be greater than zero."
            );
        }

        String remarks =
                normalizeRemarks(
                        request.remarks()
                );

        return new ValidatedConfirmation(
                request.requestKey(),
                source,
                expectedOutstandingAmount,
                receivedAmount,
                finalHandover,
                remarks
        );
    }

    // =====================================================
    // CHECK DUPLICATE REQUEST PAYLOAD
    //
    // The same UUID can safely be retried only when
    // all original confirmation details match.
    // =====================================================

    private void verifyDuplicateRequest(
            CashSettlementResponse existing,
            ValidatedConfirmation request,
            AdminUser admin
    ) {

        boolean sameRequest =

                Objects.equals(
                        existing.requestKey(),
                        request.requestKey()
                )

                && Objects.equals(
                        sourceKey(existing),
                        request.source()
                )

                && Objects.equals(
                        existing.receivedBy(),
                        admin.id()
                )

                && existing.expectedAmount().compareTo(
                        request.expectedOutstandingAmount()
                ) == 0

                && existing.receivedAmount().compareTo(
                        request.receivedAmount()
                ) == 0

                && existing.finalHandover()
                        == request.finalHandover()

                && Objects.equals(
                        normalizeRemarks(existing.remarks()),
                        request.remarks()
                );

        if (!sameRequest) {

            throw conflict(
                    "This settlement request key has already "
                            + "been used with different information."
            );
        }

        if (VOIDED.equals(existing.status())) {

            throw conflict(
                    "The original settlement was voided. "
                            + "Review the outstanding balance before "
                            + "creating a new settlement."
            );
        }
    }

    // =====================================================
    // LOAD EXISTING SETTLEMENT
    // =====================================================

    private CashSettlementResponse requireSettlement(
            Long settlementId
    ) {

        requirePositiveId(
                settlementId,
                "settlement ID"
        );

        return repository.findSettlementById(
                settlementId
        ).orElseThrow(() -> notFound(
                "Cash settlement was not found."
        ));
    }

    // =====================================================
    // LOAD COMPLETE SETTLEMENT DETAILS
    // =====================================================

    private CashSettlementDetailsResponse loadDetails(
            Long settlementId
    ) {

        CashSettlementResponse settlement =
                requireSettlement(
                        settlementId
                );

        List<CashSettlementItemResponse> items =
                repository.getSettlementItems(
                        settlementId
                );

        if (items == null) {

            throw internalError(
                    "Unable to retrieve settlement allocation details."
            );
        }

        return new CashSettlementDetailsResponse(
                settlement,
                List.copyOf(items)
        );
    }

    // =====================================================
    // BUILD DUPLICATE CONFIRMATION RESPONSE
    // =====================================================

    private ConfirmSettlementResponse duplicateResponse(
            CashSettlementResponse existing,
            ValidatedConfirmation request,
            AdminUser admin
    ) {

        verifyDuplicateRequest(
                existing,
                request,
                admin
        );

        return new ConfirmSettlementResponse(
                true,
                true,
                "This cash handover has already been recorded.",
                loadDetails(existing.id())
        );
    }

    // =====================================================
    // ADD ORIGINAL COLLECTION TO SOURCE TOTALS
    //
    // Outstanding amounts are calculated per original
    // cash collection, not merely by subtracting
    // combined source totals.
    // =====================================================

    private void addCollection(
            SourceAccumulator source,
            CollectionBalance collection
    ) {

        Long collectionId =
                collection.collectionId();

        if (
                collectionId == null
                || collectionId <= 0
                || !source.collectionIds.add(collectionId)
        ) {

            source.reconciliationRequired = true;

            return;
        }

        BigDecimal originalAmount =
                databaseMoney(
                        collection.originalAmount()
                );

        BigDecimal allocatedAmount =
                databaseMoney(
                        collection.allocatedAmount()
                );

        BigDecimal matchingAllocatedAmount =
                databaseMoney(
                        collection.matchingAllocatedAmount()
                );

        // Only allocations that still match the original
        // source identity and amount reduce its balance.

        BigDecimal validAllocatedAmount =
                allocatedAmount
                        .min(matchingAllocatedAmount)
                        .min(originalAmount);

        source.expectedAmount =
                source.expectedAmount.add(
                        originalAmount
                );

        source.allocatedAmount =
                source.allocatedAmount.add(
                        validAllocatedAmount
                );

        source.outstandingAmount =
                source.outstandingAmount.add(

                        originalAmount.subtract(
                                validAllocatedAmount
                        ).max(ZERO)
                );

        source.cashTransactionCount++;

        if (
                collection.reconciliationRequired()
                || originalAmount.signum() <= 0
                || collection.collectedAt() == null
                || allocatedAmount.compareTo(
                        matchingAllocatedAmount
                ) != 0
        ) {

            source.reconciliationRequired = true;
        }

        source.sourceName =
                displayText(
                        collection.sourceName(),
                        source.sourceName
                );

        source.collectorName =
                displayText(
                        collection.collectorName(),
                        source.collectorName
                );

        source.collectorRole =
                displayText(
                        collection.collectorRole(),
                        source.collectorRole
                );

        source.firstCollectedAt =
                earlier(
                        source.firstCollectedAt,
                        collection.collectedAt()
                );

        source.lastCollectedAt =
                later(
                        source.lastCollectedAt,
                        collection.collectedAt()
                );
    }

    // =====================================================
    // ADD PHYSICAL RECEIPT TOTALS
    // =====================================================

    private void addReceiptTotals(
            SourceAccumulator source,
            SourceReceiptTotals totals
    ) {

        source.receivedAmount =
                databaseMoney(
                        totals.receivedAmount()
                );

        source.headerAllocatedAmount =
                databaseMoney(
                        totals.allocatedAmount()
                );

        source.excessAmount =
                databaseMoney(
                        totals.excessAmount()
                );

        source.settlementCount =
                totals.settlementCount();

        source.lastReceivedAt =
                totals.lastReceivedAt();
    }

    // =====================================================
    // CALCULATE CURRENT UNRESOLVED SHORTAGE
    //
    // Do not sum historical shortage_amount values.
    //
    // Use the latest non-voided final handover and
    // subtract subsequent valid receipt allocations.
    //
    // The resulting shortage is capped at the
    // current outstanding amount.
    //
    // Newly collected cash does not automatically
    // become a declared shortage.
    // =====================================================

    private BigDecimal calculateCurrentShortage(
            SourceAccumulator source
    ) {

        if (
                source.outstandingAmount.signum() <= 0
                || source.reconciliationRequired
        ) {

            return ZERO;
        }

        CashSettlementResponse latestFinal = null;

        BigDecimal allocatedAfterFinal = ZERO;

        List<CashSettlementResponse> orderedReceipts =
                new ArrayList<>(
                        source.receipts
                );

        orderedReceipts.sort(

                Comparator.comparing(

                        CashSettlementResponse::receivedAt

                ).thenComparing(

                        CashSettlementResponse::id
                )
        );

        for (
                CashSettlementResponse receipt
                : orderedReceipts
        ) {

            if (VOIDED.equals(receipt.status())) {

                continue;
            }

            if (receipt.finalHandover()) {

                latestFinal = receipt;

                allocatedAfterFinal = ZERO;

            } else if (latestFinal != null) {

                allocatedAfterFinal =
                        allocatedAfterFinal.add(

                                databaseMoney(
                                        receipt.allocatedAmount()
                                )
                        );
            }
        }

        if (latestFinal == null) {

            return ZERO;
        }

        BigDecimal declaredShortage =
                databaseMoney(
                        latestFinal.shortageAmount()
                );

        return declaredShortage
                .subtract(allocatedAfterFinal)
                .max(ZERO)
                .min(source.outstandingAmount);
    }

    // =====================================================
    // RESOLVE CALCULATED SOURCE STATUS
    // =====================================================

    private String resolveSourceStatus(
            SourceAccumulator source,
            BigDecimal shortageAmount
    ) {

        if (source.reconciliationRequired) {

            return RECONCILIATION_REQUIRED;
        }

        if (shortageAmount.signum() > 0) {

            return SHORTAGE;
        }

        if (
                source.outstandingAmount.signum() == 0
                && source.excessAmount.signum() > 0
        ) {

            return EXCESS;
        }

        if (
                source.expectedAmount.signum() > 0
                && source.outstandingAmount.signum() == 0
        ) {

            return SETTLED;
        }

        if (source.allocatedAmount.signum() > 0) {

            return PARTIALLY_SETTLED;
        }

        return PENDING;
    }

    // =====================================================
    // BUILD INDIVIDUAL SOURCE RESPONSE
    // =====================================================

    private CashSettlementSourceResponse buildSourceResponse(
            SourceAccumulator source,
            Long adminUserId
    ) {

        SourceKey key =
                source.key;

        if (!sourceExists(key)) {

            source.reconciliationRequired = true;
        }

        if (
                source.headerAllocatedAmount.compareTo(
                        source.allocatedAmount
                ) != 0
        ) {

            source.reconciliationRequired = true;
        }

        if (
                source.receivedAmount.compareTo(

                        source.headerAllocatedAmount.add(
                                source.excessAmount
                        )

                ) != 0
        ) {

            source.reconciliationRequired = true;
        }

        if (
                source.settlementCount
                        != source.receipts.size()
        ) {

            source.reconciliationRequired = true;
        }

        BigDecimal shortageAmount =
                calculateCurrentShortage(
                        source
                );

        BigDecimal pendingAmount =
                source.outstandingAmount
                        .subtract(shortageAmount)
                        .max(ZERO);

        String status =
                resolveSourceStatus(
                        source,
                        shortageAmount
                );

        boolean settlementEligible =

                !source.reconciliationRequired

                && source.outstandingAmount.signum() > 0

                && !Objects.equals(
                        key.collectorUserId(),
                        adminUserId
                );

        return new CashSettlementSourceResponse(

                key.businessDate(),

                key.sourceType(),

                key.outletId(),

                key.vehicleId(),

                displayText(
                        source.sourceName,
                        fallbackSourceName(key)
                ),

                key.collectorUserId(),

                displayText(
                        source.collectorName,
                        "Unknown Collector"
                ),

                source.collectorRole,

                source.expectedAmount,

                source.receivedAmount,

                source.allocatedAmount,

                source.outstandingAmount,

                pendingAmount,

                shortageAmount,

                source.excessAmount,

                source.cashTransactionCount,

                source.settlementCount,

                status,

                settlementEligible,

                source.reconciliationRequired,

                source.firstCollectedAt,

                source.lastCollectedAt,

                source.lastReceivedAt
        );
    }

    // =====================================================
    // LOAD ALL CASH SETTLEMENT SOURCES
    //
    // Original cash collections and saved physical
    // receipts are loaded independently.
    //
    // Sources with changed or voided original customer
    // collections remain visible for reconciliation.
    // =====================================================

    private List<CashSettlementSourceResponse> loadSources(
            LocalDate businessDate,
            Long adminUserId
    ) {

        List<CollectionBalance> collections =
                repository.getCollectionBalances(
                        businessDate
                );

        List<SourceReceiptTotals> receiptTotals =
                repository.getSourceReceiptTotals(
                        businessDate
                );

        List<CashSettlementResponse> receipts =
                repository.getActiveSettlementsForDate(
                        businessDate
                );

        Set<Long> invalidSettlementIds =
                new HashSet<>(

                        repository.findInvalidSettlementIds(
                                businessDate
                        )
                );

        Map<SourceKey, SourceAccumulator> grouped =
                new LinkedHashMap<>();

        for (CollectionBalance collection : collections) {

            SourceKey key =
                    sourceKey(collection);

            SourceAccumulator source =
                    grouped.computeIfAbsent(
                            key,
                            SourceAccumulator::new
                    );

            addCollection(
                    source,
                    collection
            );
        }

        for (SourceReceiptTotals totals : receiptTotals) {

            SourceKey key =
                    sourceKey(totals);

            SourceAccumulator source =
                    grouped.computeIfAbsent(
                            key,
                            SourceAccumulator::new
                    );

            addReceiptTotals(
                    source,
                    totals
            );
        }

        for (CashSettlementResponse receipt : receipts) {

            SourceKey key =
                    sourceKey(receipt);

            SourceAccumulator source =
                    grouped.computeIfAbsent(
                            key,
                            SourceAccumulator::new
                    );

            source.receipts.add(
                    receipt
            );

            source.sourceName =
                    displayText(
                            receipt.sourceName(),
                            source.sourceName
                    );

            source.collectorName =
                    displayText(
                            receipt.collectorName(),
                            source.collectorName
                    );

            source.collectorRole =
                    displayText(
                            receipt.collectorRole(),
                            source.collectorRole
                    );

            if (
                    invalidSettlementIds.contains(
                            receipt.id()
                    )
            ) {

                source.reconciliationRequired = true;
            }
        }

        List<CashSettlementSourceResponse> result =
                new ArrayList<>();

        for (
                SourceAccumulator source
                : grouped.values()
        ) {

            result.add(

                    buildSourceResponse(
                            source,
                            adminUserId
                    )
            );
        }

        result.sort(

                Comparator.comparing(

                        CashSettlementSourceResponse::sourceType,

                        Comparator.nullsLast(
                                Comparator.naturalOrder()
                        )

                ).thenComparing(

                        CashSettlementSourceResponse::sourceName,

                        Comparator.nullsLast(
                                String.CASE_INSENSITIVE_ORDER
                        )

                ).thenComparing(

                        CashSettlementSourceResponse::collectorName,

                        Comparator.nullsLast(
                                String.CASE_INSENSITIVE_ORDER
                        )

                ).thenComparing(

                        CashSettlementSourceResponse::collectorUserId,

                        Comparator.nullsLast(
                                Comparator.naturalOrder()
                        )
                )
        );

        return List.copyOf(result);
    }

    // =====================================================
    // BUILD DAILY CASH SETTLEMENT SUMMARY
    //
    // Customer cash collected is independent of
    // actual physical cash received.
    //
    // Excess cash is not used to offset another
    // collector's outstanding cash.
    // =====================================================

    private CashSettlementSummaryResponse buildSummary(
            LocalDate businessDate,
            List<CashSettlementSourceResponse> sources
    ) {

        BigDecimal outletCashCollected = ZERO;

        BigDecimal vehicleCashCollected = ZERO;

        BigDecimal outletCashReceived = ZERO;

        BigDecimal vehicleCashReceived = ZERO;

        BigDecimal totalAllocatedAmount = ZERO;

        BigDecimal totalOutstandingAmount = ZERO;

        BigDecimal totalPendingAmount = ZERO;

        BigDecimal totalShortageAmount = ZERO;

        BigDecimal totalExcessAmount = ZERO;

        long settledSources = 0;

        long pendingSources = 0;

        long shortageSources = 0;

        long excessSources = 0;

        long reconciliationRequiredSources = 0;

        long settlementCount = 0;

        for (
                CashSettlementSourceResponse source
                : sources
        ) {

            if (OUTLET.equals(source.sourceType())) {

                outletCashCollected =
                        outletCashCollected.add(
                                source.expectedCashAmount()
                        );

                outletCashReceived =
                        outletCashReceived.add(
                                source.receivedAmount()
                        );

            } else if (
                    VEHICLE.equals(source.sourceType())
            ) {

                vehicleCashCollected =
                        vehicleCashCollected.add(
                                source.expectedCashAmount()
                        );

                vehicleCashReceived =
                        vehicleCashReceived.add(
                                source.receivedAmount()
                        );
            }

            totalAllocatedAmount =
                    totalAllocatedAmount.add(
                            source.allocatedAmount()
                    );

            totalOutstandingAmount =
                    totalOutstandingAmount.add(
                            source.outstandingAmount()
                    );

            totalPendingAmount =
                    totalPendingAmount.add(
                            source.pendingAmount()
                    );

            totalShortageAmount =
                    totalShortageAmount.add(
                            source.shortageAmount()
                    );

            totalExcessAmount =
                    totalExcessAmount.add(
                            source.excessAmount()
                    );

            settlementCount +=
                    source.settlementCount();

            if (SETTLED.equals(source.status())) {

                settledSources++;
            }

            if (source.pendingAmount().signum() > 0) {

                pendingSources++;
            }

            if (source.shortageAmount().signum() > 0) {

                shortageSources++;
            }

            if (source.excessAmount().signum() > 0) {

                excessSources++;
            }

            if (source.reconciliationRequired()) {

                reconciliationRequiredSources++;
            }
        }

        BigDecimal totalCashCollected =
                outletCashCollected.add(
                        vehicleCashCollected
                );

        BigDecimal totalCashReceived =
                outletCashReceived.add(
                        vehicleCashReceived
                );

        BigDecimal settlementPercentage = ZERO;

        if (totalCashCollected.signum() > 0) {

            settlementPercentage =
                    totalAllocatedAmount

                            .multiply(ONE_HUNDRED)

                            .divide(

                                    totalCashCollected,

                                    2,

                                    RoundingMode.HALF_UP

                            )

                            .min(ONE_HUNDRED)

                            .max(ZERO);
        }

        BigDecimal receivedTodayAmount =
                databaseMoney(

                        repository.getCashReceivedOnDate(

                                currentBusinessDate()
                        )
                );

        return new CashSettlementSummaryResponse(

                businessDate,

                CURRENCY,

                outletCashCollected,

                vehicleCashCollected,

                totalCashCollected,

                outletCashReceived,

                vehicleCashReceived,

                totalCashReceived,

                totalAllocatedAmount,

                totalOutstandingAmount,

                totalPendingAmount,

                totalShortageAmount,

                totalExcessAmount,

                receivedTodayAmount,

                settlementPercentage,

                sources.size(),

                settledSources,

                pendingSources,

                shortageSources,

                excessSources,

                reconciliationRequiredSources,

                settlementCount,

                generatedAt()
        );
    }

    // =====================================================
    // LOAD PAGINATED SETTLEMENT HISTORY
    //
    // Includes active and voided receipts.
    //
    // History is filtered by original business date.
    // =====================================================

    private CashSettlementHistoryResponse loadHistory(
            DateRange range,
            int limit,
            long offset
    ) {

        long totalRecords =
                repository.countSettlementHistory(
                        range.fromDate(),
                        range.toDate()
                );

        List<CashSettlementResponse> receipts =
                repository.getSettlementHistory(
                        range.fromDate(),
                        range.toDate(),
                        limit,
                        offset
                );

        if (receipts == null || receipts.size() > limit) {

            throw internalError(
                    "Invalid cash settlement history response."
            );
        }

        boolean hasMore =

                offset < totalRecords

                && receipts.size()
                        < totalRecords - offset;

        return new CashSettlementHistoryResponse(

                range.fromDate(),

                range.toDate(),

                limit,

                offset,

                totalRecords,

                hasMore,

                List.copyOf(receipts)
        );
    }

    // =====================================================
    // GET COMPLETE CASH SETTLEMENT DASHBOARD
    //
    // Summary, sources and history are retrieved using
    // one consistent read-only database snapshot.
    // =====================================================

    public CashSettlementDashboardResponse getDashboard(

            String adminEmail,

            LocalDate requestedBusinessDate,

            Integer requestedHistoryLimit,

            Long requestedHistoryOffset

    ) {

        AdminUser admin =
                requireAdmin(
                        adminEmail
                );

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate
                );

        int limit =
                resolveHistoryLimit(
                        requestedHistoryLimit
                );

        long offset =
                resolveHistoryOffset(
                        requestedHistoryOffset
                );

        List<CashSettlementSourceResponse> sources =
                loadSources(
                        businessDate,
                        admin.id()
                );

        CashSettlementSummaryResponse summary =
                buildSummary(
                        businessDate,
                        sources
                );

        CashSettlementHistoryResponse history =
                loadHistory(

                        new DateRange(
                                businessDate,
                                businessDate
                        ),

                        limit,

                        offset
                );

        return new CashSettlementDashboardResponse(

                businessDate,

                FACTORY_ZONE.getId(),

                REFRESH_INTERVAL_MS,

                summary,

                sources,

                history
        );
    }

    // =====================================================
    // GET DAILY CASH SETTLEMENT SUMMARY
    // =====================================================

    public CashSettlementSummaryResponse getSummary(

            String adminEmail,

            LocalDate requestedBusinessDate

    ) {

        AdminUser admin =
                requireAdmin(
                        adminEmail
                );

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate
                );

        List<CashSettlementSourceResponse> sources =
                loadSources(
                        businessDate,
                        admin.id()
                );

        return buildSummary(
                businessDate,
                sources
        );
    }

    // =====================================================
    // GET ALL INDIVIDUAL CASH SETTLEMENT SOURCES
    // =====================================================

    public List<CashSettlementSourceResponse> getSources(

            String adminEmail,

            LocalDate requestedBusinessDate

    ) {

        AdminUser admin =
                requireAdmin(
                        adminEmail
                );

        LocalDate businessDate =
                resolveBusinessDate(
                        requestedBusinessDate
                );

        return loadSources(
                businessDate,
                admin.id()
        );
    }

    // =====================================================
    // GET PENDING CASH SETTLEMENT SOURCES
    //
    // Includes outstanding balances and sources requiring
    // reconciliation.
    //
    // Fully settled ordinary sources are excluded.
    //
    // Excess cash and reconciliation warnings remain
    // visible even when outstanding cash is zero.
    // =====================================================

    public List<CashSettlementSourceResponse> getPending(

            String adminEmail,

            LocalDate requestedBusinessDate

    ) {

        return getSources(
                adminEmail,
                requestedBusinessDate
        )

        .stream()

        .filter(source ->

                source.outstandingAmount().signum() > 0

                || source.reconciliationRequired()

                || source.excessAmount().signum() > 0
        )

        .toList();
    }

    // =====================================================
    // GET HISTORICAL CASH SETTLEMENT RECEIPTS
    // =====================================================

    public CashSettlementHistoryResponse getHistory(

            String adminEmail,

            LocalDate requestedFromDate,

            LocalDate requestedToDate,

            Integer requestedLimit,

            Long requestedOffset

    ) {

        requireAdmin(
                adminEmail
        );

        DateRange range =
                resolveHistoryRange(
                        requestedFromDate,
                        requestedToDate
                );

        int limit =
                resolveHistoryLimit(
                        requestedLimit
                );

        long offset =
                resolveHistoryOffset(
                        requestedOffset
                );

        return loadHistory(
                range,
                limit,
                offset
        );
    }

    // =====================================================
    // GET INDIVIDUAL SETTLEMENT DETAILS
    // =====================================================

    public CashSettlementDetailsResponse getDetails(

            String adminEmail,

            Long settlementId

    ) {

        requireAdmin(
                adminEmail
        );

        return loadDetails(
                settlementId
        );
    }

    // =====================================================
    // VALIDATE SOURCE FOR CONFIRMATION
    //
    // Prevent cash receipt confirmation when previous
    // settlements require financial reconciliation.
    // =====================================================

    private void validateSourceForConfirmation(
            SourceKey source
    ) {

        if (!sourceExists(source)) {

            throw badRequest(
                    "The selected outlet, vehicle or collector does not exist."
            );
        }

        List<Long> invalidIds =
                repository.findInvalidSettlementIds(
                        source.businessDate()
                );

        Set<Long> invalidIdSet =
                new HashSet<>(
                        invalidIds
                );

        List<CashSettlementResponse> existing =
                repository.getActiveSettlementsForSource(

                        source.businessDate(),

                        source.sourceType(),

                        source.outletId(),

                        source.vehicleId(),

                        source.collectorUserId()
                );

        for (CashSettlementResponse receipt : existing) {

            if (invalidIdSet.contains(receipt.id())) {

                throw conflict(
                        "An existing cash settlement requires "
                                + "reconciliation. Review settlement "
                                + receipt.settlementNumber()
                                + " before recording another handover."
                );
            }

            boolean integrityValid =
                    repository.getSettlementAllocationIntegrity(
                            receipt.id()
                    )

                    .map(integrity -> integrity.valid())

                    .orElse(false);

            if (!integrityValid) {

                throw conflict(
                        "An existing cash settlement contains "
                                + "inconsistent allocations."
                );
            }
        }
    }

    // =====================================================
    // VALIDATE LOCKED COLLECTION BALANCES
    //
    // Every collection must:
    //
    // - Match the selected source.
    // - Match the original collector.
    // - Match the selected business date.
    // - Have a valid original amount.
    // - Remain confirmed.
    // - Have valid previous allocations.
    //
    // Duplicate collection IDs are rejected.
    // =====================================================

    private BigDecimal calculateLockedOutstanding(

            SourceKey source,

            List<Long> lockedIds,

            List<CollectionBalance> balances

    ) {

        Set<Long> expectedIds =
                new HashSet<>(
                        lockedIds
                );

        Set<Long> receivedIds =
                new HashSet<>();

        BigDecimal outstandingAmount = ZERO;

        for (CollectionBalance balance : balances) {

            Long collectionId =
                    balance.collectionId();

            if (
                    collectionId == null
                    || collectionId <= 0
                    || !expectedIds.contains(collectionId)
                    || !receivedIds.add(collectionId)
            ) {

                throw conflict(
                        "Invalid or duplicate cash collection detected."
                );
            }

            if (
                    !Objects.equals(
                            source,
                            sourceKey(balance)
                    )
            ) {

                throw conflict(
                        "Cash collection ownership has changed."
                );
            }

            if (
                    balance.collectedAt() == null
                    || balance.originalAmount() == null
                    || balance.originalAmount().signum() <= 0
                    || balance.reconciliationRequired()
            ) {

                throw conflict(
                        "Cash collection "
                                + collectionId
                                + " requires reconciliation."
                );
            }

            BigDecimal originalAmount =
                    databaseMoney(
                            balance.originalAmount()
                    );

            BigDecimal allocatedAmount =
                    databaseMoney(
                            balance.allocatedAmount()
                    );

            BigDecimal matchingAllocatedAmount =
                    databaseMoney(
                            balance.matchingAllocatedAmount()
                    );

            if (
                    allocatedAmount.compareTo(originalAmount) > 0
                    || allocatedAmount.compareTo(
                            matchingAllocatedAmount
                    ) != 0
            ) {

                throw conflict(
                        "Invalid existing allocation for cash collection "
                                + collectionId
                                + "."
                );
            }

            outstandingAmount =
                    outstandingAmount.add(

                            originalAmount.subtract(
                                    allocatedAmount
                            )
                    );
        }

        if (
                !expectedIds.equals(receivedIds)
        ) {

            throw conflict(
                    "Original cash collections changed during settlement. "
                            + "Refresh the outstanding balance and try again."
            );
        }

        return outstandingAmount;
    }

    // =====================================================
    // RESOLVE SAVED RECEIPT STATUS
    // =====================================================

    private String resolveReceiptStatus(

            BigDecimal expectedAmount,

            BigDecimal receivedAmount,

            boolean finalHandover

    ) {

        int comparison =
                receivedAmount.compareTo(
                        expectedAmount
                );

        if (comparison > 0) {

            return EXCESS;
        }

        if (comparison == 0) {

            return SETTLED;
        }

        if (finalHandover) {

            return SHORTAGE;
        }

        return PARTIALLY_SETTLED;
    }

    // =====================================================
    // ALLOCATE PHYSICAL CASH TO ORIGINAL COLLECTIONS
    //
    // Oldest eligible cash collections are settled first.
    //
    // A partial receipt can allocate money to part of an
    // individual original collection.
    //
    // All inserts occur inside the parent transaction.
    // =====================================================

    private void allocateReceivedCash(

            Long settlementId,

            SourceKey source,

            List<CollectionBalance> balances,

            BigDecimal amountToAllocate

    ) {

        BigDecimal remainingAmount =
                amountToAllocate;

        List<CollectionBalance> ordered =
                new ArrayList<>(
                        balances
                );

        ordered.sort(

                Comparator.comparing(

                        CollectionBalance::collectedAt

                ).thenComparing(

                        CollectionBalance::collectionId
                )
        );

        for (CollectionBalance collection : ordered) {

            if (remainingAmount.signum() <= 0) {

                break;
            }

            BigDecimal originalAmount =
                    databaseMoney(
                            collection.originalAmount()
                    );

            BigDecimal alreadyAllocated =
                    databaseMoney(
                            collection.allocatedAmount()
                    );

            BigDecimal outstanding =
                    originalAmount.subtract(
                            alreadyAllocated
                    );

            if (outstanding.signum() <= 0) {

                continue;
            }

            BigDecimal allocation =
                    remainingAmount.min(
                            outstanding
                    );

            Long outletSaleId =
                    OUTLET.equals(source.sourceType())

                            ? collection.collectionId()

                            : null;

            Long vehicleCashCollectionId =
                    VEHICLE.equals(source.sourceType())

                            ? collection.collectionId()

                            : null;

            repository.insertSettlementItem(

                    new SettlementItemInsert(

                            settlementId,

                            source.sourceType(),

                            outletSaleId,

                            vehicleCashCollectionId,

                            originalAmount,

                            allocation
                    )
            );

            remainingAmount =
                    remainingAmount.subtract(
                            allocation
                    );
        }

        if (remainingAmount.signum() != 0) {

            throw conflict(
                    "Unable to allocate the complete received cash amount."
            );
        }
    }

    // =====================================================
    // CONFIRM PHYSICAL CASH HANDOVER
    //
    // IMPORTANT:
    //
    // This method overrides the class-level read-only
    // transaction configuration.
    //
    // READ_COMMITTED is required so that allocation
    // balances are refreshed after waiting for locks.
    //
    // Transaction order:
    //
    // 1. Authenticate Administrator.
    // 2. Validate request.
    // 3. Lock request UUID.
    // 4. Check duplicate confirmation.
    // 5. Lock settlement source.
    // 6. Lock original customer cash collections.
    // 7. Recalculate outstanding cash.
    // 8. Validate stale expected amount.
    // 9. Calculate receipt status and amounts.
    // 10. Insert settlement header.
    // 11. Allocate received cash.
    // 12. Verify all allocations.
    // 13. Commit.
    //
    // No original customer payment or stock is modified.
    // =====================================================

    @Transactional(
            readOnly = false,
            isolation = Isolation.READ_COMMITTED,
            rollbackFor = Exception.class
    )
    public ConfirmSettlementResponse confirmSettlement(

            String adminEmail,

            ConfirmSettlementRequest rawRequest

    ) {

        // =============================================
        // 1. AUTHENTICATE ADMINISTRATOR
        // =============================================

        AdminUser admin =
                requireAdmin(
                        adminEmail
                );

        // =============================================
        // 2. VALIDATE REQUEST
        // =============================================

        ValidatedConfirmation request =
                validateConfirmation(
                        rawRequest,
                        admin
                );

        SourceKey source =
                request.source();

        // =============================================
        // 3. LOCK REQUEST KEY
        // =============================================

        repository.lockRequestKey(
                request.requestKey()
        );

        // =============================================
        // 4. CHECK IDEMPOTENT RETRY
        //
        // Check before validating the current balance.
        //
        // The original successful receipt may have
        // already reduced that balance to zero.
        // =============================================

        CashSettlementResponse existing =
                repository.findSettlementByRequestKey(
                        request.requestKey()
                ).orElse(null);

        if (existing != null) {

            return duplicateResponse(
                    existing,
                    request,
                    admin
            );
        }

        // =============================================
        // 5. LOCK SELECTED SETTLEMENT SOURCE
        // =============================================

        repository.lockSettlementSource(

                source.businessDate(),

                source.sourceType(),

                source.outletId(),

                source.vehicleId(),

                source.collectorUserId()
        );

        if (!sourceExists(source)) {

            throw badRequest(
                    "The selected cash collection source is invalid."
            );
        }

        // =============================================
        // 6. LOCK ORIGINAL CUSTOMER CASH RECORDS
        // =============================================

        List<Long> lockedIds =
                repository.lockOriginalCashCollections(

                        source.businessDate(),

                        source.sourceType(),

                        source.outletId(),

                        source.vehicleId(),

                        source.collectorUserId()
                );

        if (lockedIds == null || lockedIds.isEmpty()) {

            throw conflict(
                    "No eligible customer cash collections "
                            + "were found for the selected source."
            );
        }

        // Validate existing receipts after obtaining locks.

        validateSourceForConfirmation(
                source
        );

        // =============================================
        // 7. READ LOCKED COLLECTION BALANCES
        // =============================================

        List<CollectionBalance> balances =
                repository.getLockedCollectionBalances(

                        source.businessDate(),

                        source.sourceType(),

                        source.outletId(),

                        source.vehicleId(),

                        source.collectorUserId(),

                        lockedIds
                );

        BigDecimal expectedAmount =
                calculateLockedOutstanding(
                        source,
                        lockedIds,
                        balances
                );

        if (expectedAmount.signum() <= 0) {

            throw conflict(
                    "All eligible cash collections for this source "
                            + "have already been settled."
            );
        }

        if (expectedAmount.compareTo(MAX_AMOUNT) > 0) {

            throw conflict(
                    "The outstanding amount exceeds the maximum "
                            + "supported settlement receipt amount."
            );
        }

        // =============================================
        // 8. CHECK STALE FRONTEND BALANCE
        //
        // A new customer collection or another cash
        // handover may have changed the displayed balance.
        // =============================================

        if (
                expectedAmount.compareTo(
                        request.expectedOutstandingAmount()
                ) != 0
        ) {

            throw conflict(

                    "The outstanding cash amount has changed. "

                    + "Current outstanding amount is Rs. "

                    + expectedAmount.toPlainString()

                    + ". Refresh the settlement information "
                    + "before confirming."
            );
        }

        // =============================================
        // 9. CALCULATE FINANCIAL VALUES
        // =============================================

        BigDecimal receivedAmount =
                request.receivedAmount();

        BigDecimal allocatedAmount =
                receivedAmount.min(
                        expectedAmount
                );

        BigDecimal shortageAmount =

                request.finalHandover()

                        ? expectedAmount
                                .subtract(allocatedAmount)
                                .max(ZERO)

                        : ZERO;

        BigDecimal excessAmount =
                receivedAmount
                        .subtract(allocatedAmount)
                        .max(ZERO);

        String status =
                resolveReceiptStatus(
                        expectedAmount,
                        receivedAmount,
                        request.finalHandover()
                );

        // =============================================
        // REQUIRE DISCREPANCY EXPLANATION
        // =============================================

        if (
                shortageAmount.signum() > 0
                && request.remarks() == null
        ) {

            throw badRequest(
                    "An explanation is required for a final cash shortage."
            );
        }

        if (
                excessAmount.signum() > 0
                && request.remarks() == null
        ) {

            throw badRequest(
                    "An explanation is required for excess cash received."
            );
        }

        // =============================================
        // 10. GENERATE UNIQUE SETTLEMENT NUMBER
        // =============================================

        String settlementNumber =
                repository.generateSettlementNumber(

                        source.businessDate(),

                        request.requestKey()
                );

        // =============================================
        // 11. INSERT PHYSICAL CASH RECEIPT
        // =============================================

        SettlementInsert settlementInsert =
                new SettlementInsert(

                        settlementNumber,

                        request.requestKey(),

                        source.businessDate(),

                        source.sourceType(),

                        source.outletId(),

                        source.vehicleId(),

                        source.collectorUserId(),

                        expectedAmount,

                        receivedAmount,

                        allocatedAmount,

                        shortageAmount,

                        excessAmount,

                        request.finalHandover(),

                        status,

                        admin.id(),

                        request.remarks()
                );

        Long settlementId =
                repository.insertSettlement(
                        settlementInsert
                ).orElse(null);

        // Additional protection for unique request-key
        // conflicts at database level.

        if (settlementId == null) {

            CashSettlementResponse duplicate =
                    repository.findSettlementByRequestKey(
                            request.requestKey()
                    ).orElseThrow(() -> conflict(
                            "Unable to confirm the cash settlement."
                    ));

            return duplicateResponse(
                    duplicate,
                    request,
                    admin
            );
        }

        // =============================================
        // 12. ALLOCATE RECEIVED MONEY
        //
        // A zero-cash final shortage has no allocation
        // items, which is valid under the existing schema.
        // =============================================

        if (allocatedAmount.signum() > 0) {

            allocateReceivedCash(

                    settlementId,

                    source,

                    balances,

                    allocatedAmount
            );
        }

        // =============================================
        // 13. VERIFY HEADER AND ITEM ALLOCATIONS
        // =============================================

        repository.verifySettlementAllocation(
                settlementId
        );

        BigDecimal actualAllocatedAmount =
                databaseMoney(

                        repository.getSettlementItemTotal(
                                settlementId
                        )
                );

        if (
                actualAllocatedAmount.compareTo(
                        allocatedAmount
                ) != 0
        ) {

            throw internalError(
                    "Cash settlement allocation verification failed."
            );
        }

        // =============================================
        // 14. RETRIEVE SAVED RECEIPT
        // =============================================

        CashSettlementDetailsResponse details =
                loadDetails(
                        settlementId
                );

        // =============================================
        // 15. CONFIRM SUCCESSFUL RECEIPT
        //
        // Spring commits the transaction after the
        // service method completes successfully.
        // =============================================

        String message;

        if (SETTLED.equals(status)) {

            message =
                    "Physical cash received and fully settled successfully.";

        } else if (SHORTAGE.equals(status)) {

            message =
                    "Physical cash received. Final cash shortage recorded.";

        } else if (EXCESS.equals(status)) {

            message =
                    "Physical cash received. Excess cash recorded separately.";

        } else {

            message =
                    "Partial cash handover recorded successfully.";
        }

        return new ConfirmSettlementResponse(

                true,

                false,

                message,

                details
        );
    }

    // =====================================================
    // VOID INCORRECT CASH SETTLEMENT
    //
    // This is an audited reversal.
    //
    // Original settlement receipt amounts and
    // allocation records remain in the database.
    //
    // No original customer cash payment is changed.
    //
    // Non-voided allocation queries will exclude
    // the reversed receipt.
    // =====================================================

    @Transactional(
            readOnly = false,
            isolation = Isolation.READ_COMMITTED,
            rollbackFor = Exception.class
    )
    public VoidSettlementResponse voidSettlement(

            String adminEmail,

            Long settlementId,

            VoidSettlementRequest request

    ) {

        // =============================================
        // 1. AUTHENTICATE ADMINISTRATOR
        // =============================================

        AdminUser admin =
                requireAdmin(
                        adminEmail
                );

        requirePositiveId(
                settlementId,
                "settlement ID"
        );

        if (request == null) {

            throw badRequest(
                    "Settlement reversal information is required."
            );
        }

        String reason =
                normalizeRemarks(
                        request.reason()
                );

        if (reason == null) {

            throw badRequest(
                    "A reason is required to void a cash settlement."
            );
        }

        // =============================================
        // 2. RETRIEVE ORIGINAL RECEIPT
        // =============================================

        CashSettlementResponse original =
                requireSettlement(
                        settlementId
                );

        SourceKey source =
                sourceKey(original);

        if (!validSourceStructure(source)) {

            throw conflict(
                    "The original settlement source is invalid."
            );
        }

        // =============================================
        // 3. ACQUIRE THE SAME SOURCE LOCK USED
        //    DURING CONFIRMATION
        // =============================================

        repository.lockSettlementSource(

                source.businessDate(),

                source.sourceType(),

                source.outletId(),

                source.vehicleId(),

                source.collectorUserId()
        );

        // =============================================
        // 4. LOCK ORIGINAL REFERENCED COLLECTIONS
        //
        // Even changed or voided customer payments
        // remain lockable for settlement reversal.
        // =============================================

        repository.lockSettlementItemCollections(
                settlementId
        );

        // =============================================
        // 5. LOCK THE SETTLEMENT RECEIPT
        // =============================================

        if (!repository.lockSettlement(
                settlementId
        )) {

            throw notFound(
                    "Cash settlement was not found."
            );
        }

        // =============================================
        // 6. RELOAD CURRENT RECEIPT STATE
        // =============================================

        CashSettlementResponse current =
                requireSettlement(
                        settlementId
                );

        if (
                !Objects.equals(
                        source,
                        sourceKey(current)
                )
        ) {

            throw conflict(
                    "The settlement source changed during reversal."
            );
        }

        // =============================================
        // 7. HANDLE REPEATED REVERSAL
        // =============================================

        if (VOIDED.equals(current.status())) {

            return new VoidSettlementResponse(

                    true,

                    true,

                    "This cash settlement has already been voided.",

                    loadDetails(
                            settlementId
                    )
            );
        }

        // =============================================
        // 8. VOID RECEIPT WITH AUDIT INFORMATION
        // =============================================

        boolean updated =
                repository.voidSettlement(

                        settlementId,

                        admin.id(),

                        reason
                );

        if (!updated) {

            throw conflict(
                    "Unable to void the selected cash settlement."
            );
        }

        // =============================================
        // 9. VERIFY REVERSED STATUS
        // =============================================

        CashSettlementDetailsResponse details =
                loadDetails(
                        settlementId
                );

        if (
                !VOIDED.equals(
                        details.settlement().status()
                )
        ) {

            throw internalError(
                    "Cash settlement reversal verification failed."
            );
        }

        return new VoidSettlementResponse(

                true,

                false,

                "Cash settlement voided successfully. "
                        + "Original receipt and audit history are preserved.",

                details
        );
    }
}