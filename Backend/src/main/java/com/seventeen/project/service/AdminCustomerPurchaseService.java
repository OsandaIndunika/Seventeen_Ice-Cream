package com.seventeen.project.service;

import com.seventeen.project.dto.AdminCustomerPurchaseDto.BatchAllocation;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.BatchTraceabilityStatus;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.DashboardResponse;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.PurchaseDetails;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.PurchaseHeader;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.PurchaseItem;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.ShopPurchaseDetails;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.ShopSummary;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.SourceType;

import com.seventeen.project.repository.AdminCustomerPurchaseRepository;
import com.seventeen.project.repository.AdminCustomerPurchaseRepository.ItemRow;

import java.math.BigDecimal;

import java.nio.charset.StandardCharsets;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;

import org.springframework.stereotype.Service;

import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminCustomerPurchaseService {

    private final AdminCustomerPurchaseRepository repository;

    private static final ZoneId FACTORY_ZONE =
        ZoneId.of("Asia/Colombo");

    public AdminCustomerPurchaseService(
        AdminCustomerPurchaseRepository repository
    ) {

        this.repository = repository;
    }

    // =====================================================
    // ADMIN CUSTOMER PURCHASE DASHBOARD
    //
    // Includes online wholesale purchases and
    // direct Sales Manager purchases.
    //
    // Both sources remain independent.
    // =====================================================

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard(

        String source,

        String search,

        LocalDate from,

        LocalDate to

    ) {

        validateDateRange(
            from,
            to
        );

        SourceType selectedSource =
            parseOptionalSource(source);

        List<PurchaseHeader> headers =
            new ArrayList<>();

        if (
            selectedSource == null ||
            selectedSource == SourceType.WHOLESALE
        ) {

            headers.addAll(
                repository.findPurchaseHeaders(
                    SourceType.WHOLESALE
                )
            );
        }

        if (
            selectedSource == null ||
            selectedSource == SourceType.SALES_MANAGER
        ) {

            headers.addAll(
                repository.findPurchaseHeaders(
                    SourceType.SALES_MANAGER
                )
            );
        }

        // =================================================
        // GROUP PURCHASES BY CUSTOMER SHOP
        // =================================================

        Map<String, List<PurchaseHeader>> grouped =
            new LinkedHashMap<>();

        for (PurchaseHeader header : headers) {

            String key =
                createShopKey(header);

            grouped
                .computeIfAbsent(
                    key,
                    ignored -> new ArrayList<>()
                )
                .add(header);
        }

        List<ShopSummary> shops =
            new ArrayList<>();

        List<PurchaseHeader> displayedHeaders =
            new ArrayList<>();

        String normalizedSearch =
            normalize(search);

        for (
            List<PurchaseHeader> shopHeaders :
            grouped.values()
        ) {

            // Search all saved names / contact details
            // belonging to this grouped shop.

            boolean matchesShop =
                normalizedSearch.isEmpty() ||

                shopHeaders.stream().anyMatch(
                    header ->
                        matchesSearch(
                            header,
                            normalizedSearch
                        )
                );

            if (!matchesShop) {

                continue;
            }

            List<PurchaseHeader> filtered =
                shopHeaders.stream()

                    .filter(
                        header ->
                            matchesDateRange(
                                header,
                                from,
                                to
                            )
                    )

                    .sorted(
                        purchaseComparator()
                    )

                    .toList();

            if (filtered.isEmpty()) {

                continue;
            }

            shops.add(
                summarizeShop(filtered)
            );

            displayedHeaders.addAll(filtered);
        }

        shops.sort(

            Comparator.comparing(

                (ShopSummary shop) ->
                    parseInstant(
                        shop.latestPurchaseAt()
                    ),

                Comparator.nullsLast(
                    Comparator.reverseOrder()
                )

            ).thenComparing(

                ShopSummary::shopName,

                String.CASE_INSENSITIVE_ORDER
            )
        );

        // =================================================
        // SEPARATE DASHBOARD TOTALS
        // =================================================

        long wholesaleShops =
            shops.stream()

                .filter(
                    shop ->
                        shop.sourceType()
                            == SourceType.WHOLESALE
                )

                .count();

        long salesManagerShops =
            shops.stream()

                .filter(
                    shop ->
                        shop.sourceType()
                            == SourceType.SALES_MANAGER
                )

                .count();

        List<PurchaseHeader> wholesaleHeaders =
            displayedHeaders.stream()

                .filter(
                    header ->
                        header.sourceType()
                            == SourceType.WHOLESALE
                )

                .toList();

        List<PurchaseHeader> salesManagerHeaders =
            displayedHeaders.stream()

                .filter(
                    header ->
                        header.sourceType()
                            == SourceType.SALES_MANAGER
                )

                .toList();

        return new DashboardResponse(

            shops.size(),

            wholesaleShops,

            salesManagerShops,

            wholesaleHeaders.size(),

            salesManagerHeaders.size(),

            sumSavedAmounts(
                wholesaleHeaders
            ),

            sumSavedAmounts(
                salesManagerHeaders
            ),

            shops
        );
    }

    // =====================================================
    // COMPLETE SHOP PURCHASE DETAILS
    //
    // Called when Admin clicks View.
    //
    // Includes:
    // - Shop information.
    // - Purchase history.
    // - Products.
    // - Saved prices.
    // - Saved batch allocations.
    // =====================================================

    @Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
    )
    public ShopPurchaseDetails getShopPurchases(

        String source,

        String shopKey

    ) {

        SourceType sourceType =
            parseRequiredSource(source);

        if (
            shopKey == null ||
            !shopKey.matches(
                "[A-Za-z0-9_-]{43}"
            )
        ) {

            throw badRequest(
                "Invalid customer shop key."
            );
        }

        List<PurchaseHeader> headers =
            repository.findPurchaseHeaders(
                sourceType
            )

            .stream()

            .filter(
                header ->
                    createShopKey(header)
                        .equals(shopKey)
            )

            .sorted(
                purchaseComparator()
            )

            .toList();

        if (headers.isEmpty()) {

            throw new ResponseStatusException(

                HttpStatus.NOT_FOUND,

                "Customer shop not found."
            );
        }

        ShopSummary summary =
            summarizeShop(headers);

        List<PurchaseDetails> purchases =
            buildPurchaseDetails(
                sourceType,
                headers
            );

        return new ShopPurchaseDetails(

            summary,

            purchases
        );
    }

    // =====================================================
    // INDIVIDUAL PURCHASE DETAILS
    // =====================================================

    @Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ
    )
    public PurchaseDetails getPurchaseDetails(

        String source,

        long purchaseId

    ) {

        if (purchaseId <= 0) {

            throw badRequest(
                "Invalid purchase ID."
            );
        }

        SourceType sourceType =
            parseRequiredSource(source);

        List<PurchaseHeader> headers =
            repository.findPurchaseHeaders(

                sourceType,

                purchaseId
            );

        if (headers.isEmpty()) {

            throw new ResponseStatusException(

                HttpStatus.NOT_FOUND,

                "Purchase record not found."
            );
        }

        return buildPurchaseDetails(

            sourceType,

            headers

        ).get(0);
    }

    // =====================================================
    // BUILD PURCHASE DETAILS
    //
    // Purchase items and historical batch allocations
    // are retrieved independently.
    //
    // This prevents duplicated invoice quantities
    // when a product has multiple batch allocations.
    // =====================================================

    private List<PurchaseDetails> buildPurchaseDetails(

        SourceType sourceType,

        List<PurchaseHeader> headers

    ) {

        if (headers.isEmpty()) {

            return List.of();
        }

        List<Long> purchaseIds =
            headers.stream()

                .map(
                    PurchaseHeader::purchaseId
                )

                .filter(
                    Objects::nonNull
                )

                .distinct()

                .toList();

        List<ItemRow> itemRows =
            repository.findPurchaseItems(

                sourceType,

                purchaseIds
            );

        Map<Long, List<BatchAllocation>>
            allocationsByItemId;

        if (
            sourceType == SourceType.SALES_MANAGER
        ) {

            allocationsByItemId =
                repository.findSalesBillBatchAllocations(
                    purchaseIds
                );

        } else {

            // =================================================
            // ONLINE WHOLESALE PURCHASES
            //
            // vehicle_order_stock_deductions confirms
            // that deduction was recorded.
            //
            // However, it does not store the individual
            // production batch allocations.
            //
            // Never infer historical batches from
            // current vehicle_batch_stock information.
            // =================================================

            allocationsByItemId =
                Map.of();
        }

        Map<Long, PurchaseHeader> headersById =
            headers.stream()

                .collect(
                    Collectors.toMap(

                        PurchaseHeader::purchaseId,

                        header -> header
                    )
                );

        Map<Long, List<PurchaseItem>> itemsByPurchase =
            new LinkedHashMap<>();

        for (ItemRow row : itemRows) {

            List<BatchAllocation> allocations =
                allocationsByItemId.getOrDefault(

                    row.itemId(),

                    List.of()
                );

            PurchaseHeader header =
                headersById.get(
                    row.purchaseId()
                );

            PurchaseItem item =
                buildPurchaseItem(

                    row,

                    allocations,

                    sourceType,

                    header
                );

            itemsByPurchase

                .computeIfAbsent(

                    row.purchaseId(),

                    ignored ->
                        new ArrayList<>()
                )

                .add(item);
        }

        List<PurchaseDetails> result =
            new ArrayList<>();

        for (PurchaseHeader header : headers) {

            result.add(

                new PurchaseDetails(

                    header,

                    itemsByPurchase.getOrDefault(

                        header.purchaseId(),

                        List.of()
                    )
                )
            );
        }

        return List.copyOf(result);
    }

    // =====================================================
    // BUILD PURCHASE ITEM WITH TRACEABILITY
    // =====================================================

    private PurchaseItem buildPurchaseItem(

        ItemRow row,

        List<BatchAllocation> allocations,

        SourceType sourceType,

        PurchaseHeader header

    ) {

        Long purchasedQuantity =
            row.quantity();

        long allocatedQuantity = 0L;

        boolean invalidAllocation = false;

        for (BatchAllocation allocation : allocations) {

            Long quantity =
                allocation.quantity();

            // Missing or invalid batch allocations
            // cannot establish complete traceability.

            if (

                quantity == null ||

                quantity <= 0 ||

                !hasValue(
                    allocation.batchNumber()
                )

            ) {

                invalidAllocation = true;

                continue;
            }

            try {

                allocatedQuantity =
                    Math.addExact(

                        allocatedQuantity,

                        quantity
                    );

            } catch (ArithmeticException ex) {

                invalidAllocation = true;
            }
        }

        // =================================================
        // HISTORICAL BATCH COVERAGE
        //
        // unallocatedQuantity here means quantity
        // without a verified saved batch record.
        //
        // It is NOT available physical inventory.
        // =================================================

        Long unallocatedQuantity = null;

        BatchTraceabilityStatus traceabilityStatus;

        String traceabilityMessage;

        if (

            purchasedQuantity == null ||

            purchasedQuantity <= 0

        ) {

            traceabilityStatus =
                BatchTraceabilityStatus.INCONSISTENT;

            traceabilityMessage =
                "The saved purchase quantity is missing or invalid.";

        } else {

            unallocatedQuantity =
                Math.max(

                    0L,

                    purchasedQuantity -
                        allocatedQuantity
                );

            if (

                invalidAllocation ||

                allocatedQuantity >
                    purchasedQuantity

            ) {

                traceabilityStatus =
                    BatchTraceabilityStatus.INCONSISTENT;

                traceabilityMessage =
                    "Saved batch allocations are inconsistent with the purchase quantity.";

            } else if (allocations.isEmpty()) {

                traceabilityStatus =
                    BatchTraceabilityStatus.NOT_RECORDED;

                if (
                    sourceType == SourceType.WHOLESALE
                ) {

                    if (

                        header != null &&

                        Boolean.TRUE.equals(
                            header.stockDeducted()
                        )

                    ) {

                        traceabilityMessage =
                            "Stock deduction was recorded, but historical batch numbers are not available.";

                    } else {

                        traceabilityMessage =
                            "No historical batch allocation or confirmed stock deduction was found.";
                    }

                } else {

                    traceabilityMessage =
                        "No saved batch allocations exist for this historical sales item.";
                }

            } else if (

                allocatedQuantity ==
                    purchasedQuantity

            ) {

                traceabilityStatus =
                    BatchTraceabilityStatus.COMPLETE;

                traceabilityMessage =
                    "All purchased quantities have saved batch allocations.";

            } else {

                traceabilityStatus =
                    BatchTraceabilityStatus.PARTIAL;

                traceabilityMessage =
                    "Only part of the purchased quantity has saved batch allocations.";
            }
        }

        // =================================================
        // DISPLAY BATCH NUMBERS
        //
        // Each individual allocation remains available
        // in the batchAllocations array.
        // =================================================

        String batchNumber =
            allocations.stream()

                .map(
                    BatchAllocation::batchNumber
                )

                .filter(
                    AdminCustomerPurchaseService::hasValue
                )

                .distinct()

                .collect(
                    Collectors.joining(", ")
                );

        if (batchNumber.isBlank()) {

            batchNumber = null;
        }

        return new PurchaseItem(

            row.itemId(),

            row.productId(),

            hasValue(row.productName())

                ? row.productName()

                : row.productId(),

            row.size(),

            row.flavour(),

            purchasedQuantity,

            row.unitPrice(),

            row.lineTotal(),

            batchNumber,

            allocations,

            allocatedQuantity,

            unallocatedQuantity,

            traceabilityStatus,

            traceabilityMessage
        );
    }

    // =====================================================
    // GENERATE CUSTOMER SHOP SUMMARY
    // =====================================================

    private ShopSummary summarizeShop(
        List<PurchaseHeader> headers
    ) {

        PurchaseHeader latest =
            headers.stream()

                .sorted(
                    purchaseComparator()
                )

                .findFirst()

                .orElseThrow();

        return new ShopSummary(

            createShopKey(latest),

            latest.sourceType(),

            latest.customerId(),

            displayShopName(latest),

            latest.phone(),

            latest.address(),

            headers.size(),

            sumSavedAmounts(headers),

            latest.createdAt()
        );
    }

    // =====================================================
    // SHOP IDENTITY
    //
    // Online wholesale:
    // Registered customer ID.
    //
    // Direct Sales Manager purchases:
    // Normalized shop name and available contact details.
    //
    // Separate purchase sources are never merged.
    // =====================================================

    private String createShopKey(
        PurchaseHeader header
    ) {

        String identity;

        if (

            header.sourceType()
                == SourceType.WHOLESALE &&

            header.customerId() != null

        ) {

            identity =
                "WHOLESALE|CUSTOMER|" +
                header.customerId();

        } else if (

            hasValue(
                header.shopName()
            )

        ) {

            identity =

                header.sourceType().name() +

                "|SHOP|" +

                normalize(
                    header.shopName()
                ) +

                "|" +

                normalize(
                    header.phone()
                ) +

                "|" +

                normalize(
                    header.address()
                );

        } else {

            // Do not merge unidentified shops together.

            identity =

                header.sourceType().name() +

                "|PURCHASE|" +

                header.purchaseId();
        }

        // Use a stable hash instead of placing
        // raw shop contact information in API URLs.

        try {

            MessageDigest digest =
                MessageDigest.getInstance(
                    "SHA-256"
                );

            byte[] hash =
                digest.digest(

                    identity.getBytes(
                        StandardCharsets.UTF_8
                    )
                );

            return Base64

                .getUrlEncoder()

                .withoutPadding()

                .encodeToString(hash);

        } catch (NoSuchAlgorithmException ex) {

            throw new IllegalStateException(

                "Unable to generate customer shop key.",

                ex
            );
        }
    }

    // =====================================================
    // DISPLAY SHOP NAME
    // =====================================================

    private String displayShopName(
        PurchaseHeader header
    ) {

        if (
            hasValue(
                header.shopName()
            )
        ) {

            return header.shopName();
        }

        return
            "Unrecorded Shop - " +
            header.referenceNumber();
    }

    // =====================================================
    // SUM ORIGINAL SAVED PURCHASE TOTALS
    //
    // Missing saved totals are not silently treated
    // as zero.
    //
    // Returns null if the aggregate is incomplete.
    // =====================================================

    private BigDecimal sumSavedAmounts(
        List<PurchaseHeader> headers
    ) {

        BigDecimal total =
            BigDecimal.ZERO;

        for (PurchaseHeader header : headers) {

            if (
                header.totalAmount() == null
            ) {

                return null;
            }

            total =
                total.add(
                    header.totalAmount()
                );
        }

        return total;
    }

    // =====================================================
    // SEARCH HELPERS
    // =====================================================

    private boolean matchesSearch(

        PurchaseHeader header,

        String search

    ) {

        String searchable =

            normalize(
                header.shopName()
            ) +

            " " +

            normalize(
                header.phone()
            ) +

            " " +

            normalize(
                header.address()
            ) +

            " " +

            normalize(
                header.referenceNumber()
            );

        return searchable.contains(search);
    }

    // =====================================================
    // DATE RANGE VALIDATION
    // =====================================================

    private void validateDateRange(

        LocalDate from,

        LocalDate to

    ) {

        if (

            from != null &&

            to != null &&

            from.isAfter(to)

        ) {

            throw badRequest(

                "The start date cannot be after the end date."
            );
        }
    }

    // =====================================================
    // FILTER PURCHASES BY SRI LANKAN BUSINESS DATE
    // =====================================================

    private boolean matchesDateRange(

        PurchaseHeader header,

        LocalDate from,

        LocalDate to

    ) {

        if (
            from == null &&
            to == null
        ) {

            return true;
        }

        Instant instant =
            parseInstant(
                header.createdAt()
            );

        if (instant == null) {

            return false;
        }

        LocalDate businessDate =
            instant

                .atZone(FACTORY_ZONE)

                .toLocalDate();

        if (

            from != null &&

            businessDate.isBefore(from)

        ) {

            return false;
        }

        if (

            to != null &&

            businessDate.isAfter(to)

        ) {

            return false;
        }

        return true;
    }

    // =====================================================
    // PURCHASE SORTING
    // =====================================================

    private Comparator<PurchaseHeader>
        purchaseComparator() {

        return Comparator.comparing(

            (PurchaseHeader header) ->

                parseInstant(
                    header.createdAt()
                ),

            Comparator.nullsLast(
                Comparator.reverseOrder()
            )

        ).thenComparing(

            PurchaseHeader::purchaseId,

            Comparator.nullsLast(
                Comparator.reverseOrder()
            )
        );
    }

    // =====================================================
    // DATE AND TIME PARSING
    //
    // LocalDateTime:
    // Asia/Colombo.
    //
    // Offset-aware timestamps:
    // Preserve original instant.
    // =====================================================

    private Instant parseInstant(
        String value
    ) {

        if (!hasValue(value)) {

            return null;
        }

        String normalized =
            value.trim();

        if (

            normalized.length() > 10 &&

            normalized.charAt(10) == ' '

        ) {

            normalized =

                normalized.substring(0, 10) +

                "T" +

                normalized.substring(11);
        }

        if (normalized.length() > 10) {

            normalized =
                normalized.replaceFirst(

                    "([+-]\\d{2})$",

                    "$1:00"
                );

            normalized =
                normalized.replaceFirst(

                    "([+-]\\d{2})(\\d{2})$",

                    "$1:$2"
                );
        }

        try {

            return Instant.parse(
                normalized
            );

        } catch (Exception ignored) {
        }

        try {

            return OffsetDateTime

                .parse(normalized)

                .toInstant();

        } catch (Exception ignored) {
        }

        try {

            return LocalDateTime

                .parse(normalized)

                .atZone(FACTORY_ZONE)

                .toInstant();

        } catch (Exception ignored) {
        }

        try {

            return LocalDate

                .parse(normalized)

                .atStartOfDay(
                    FACTORY_ZONE
                )

                .toInstant();

        } catch (Exception ignored) {

            return null;
        }
    }

    // =====================================================
    // PURCHASE SOURCE VALIDATION
    // =====================================================

    private SourceType parseOptionalSource(
        String value
    ) {

        if (

            !hasValue(value) ||

            "ALL".equalsIgnoreCase(
                value.trim()
            )

        ) {

            return null;
        }

        return parseRequiredSource(
            value
        );
    }

    private SourceType parseRequiredSource(
        String value
    ) {

        if (!hasValue(value)) {

            throw badRequest(
                "Purchase source is required."
            );
        }

        String normalized =
            value

                .trim()

                .toUpperCase(Locale.ROOT)

                .replace('-', '_')

                .replace(' ', '_');

        return switch (normalized) {

            case "WHOLESALE",

                 "ONLINE_WHOLESALE"

                -> SourceType.WHOLESALE;

            case "SALES_MANAGER",

                 "DIRECT_SALES",

                 "SALES_BILL"

                -> SourceType.SALES_MANAGER;

            default -> throw badRequest(

                "Invalid purchase source. Use WHOLESALE or SALES_MANAGER."
            );
        };
    }

    // =====================================================
    // COMMON HELPERS
    // =====================================================

    private static boolean hasValue(
        String value
    ) {

        return

            value != null &&

            !value.isBlank();
    }

    private static String normalize(
        String value
    ) {

        if (!hasValue(value)) {

            return "";
        }

        return value

            .trim()

            .replaceAll(
                "\\s+",
                " "
            )

            .toLowerCase(
                Locale.ROOT
            );
    }

    private ResponseStatusException badRequest(
        String message
    ) {

        return new ResponseStatusException(

            HttpStatus.BAD_REQUEST,

            message
        );
    }
}