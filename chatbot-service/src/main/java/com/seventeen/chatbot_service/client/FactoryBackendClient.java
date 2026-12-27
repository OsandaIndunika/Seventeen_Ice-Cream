package com.seventeen.chatbot_service.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.math.RoundingMode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;

import org.springframework.core.ParameterizedTypeReference;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import org.springframework.stereotype.Component;

import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

// =====================================================
// FACTORY BACKEND CLIENT
//
// Responsible for communicating with the existing
// Seventeen Ice Cream factory backend.
//
// Responsibilities:
//
// - Retrieve current wholesale catalogue prices.
// - Retry temporary catalogue communication failures.
// - Validate product IDs and flavours.
// - Validate monetary precision.
// - Exclude inactive catalogue records.
// - Reject duplicate product/flavour combinations.
// - Find exact wholesale product prices.
// - Retrieve available catalogue flavours.
// - Calculate monetary subtotals using BigDecimal.
//
// This client does not:
//
// - Create wholesale orders.
// - Authenticate wholesale customers.
// - Approve payments.
// - Verify actual physical stock quantities.
// - Generate or invent wholesale prices.
//
// Existing public method signatures and response
// record structures are preserved.
// =====================================================

@Component
public class FactoryBackendClient {

    private static final Logger log =
            LoggerFactory.getLogger(
                    FactoryBackendClient.class
            );

    // =====================================================
    // CATALOGUE RETRY CONFIGURATION
    //
    // Maximum two attempts:
    //
    // Initial request.
    // One retry for a temporary failure.
    //
    // Applies only to the read-only wholesale price
    // catalogue GET request.
    //
    // Never used to retry order submission or payments.
    // =====================================================

    private static final int MAX_CATALOGUE_ATTEMPTS = 2;

    private static final long RETRY_DELAY_MILLISECONDS = 250L;

    // =====================================================
    // WHOLESALE PRICE RESPONSE TYPE
    //
    // Existing factory backend response structure
    // preserved.
    // =====================================================

    private static final ParameterizedTypeReference<
            List<WholesalePriceRecord>
            > WHOLESALE_PRICE_RESPONSE_TYPE =
            new ParameterizedTypeReference<
                    List<WholesalePriceRecord>
                    >() {
            };

    // =====================================================
    // EXISTING FACTORY BACKEND CONNECTION
    //
    // The configured RestClient continues to control:
    //
    // - Factory backend base URL.
    // - Connection timeout.
    // - Read timeout.
    // - HTTP request factory.
    //
    // No changes to RestClient configuration required.
    // =====================================================

    private final RestClient restClient;

    private final String wholesalePricePath;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing Spring Boot property name and
    // constructor parameters preserved.
    // =====================================================

    public FactoryBackendClient(

            @Qualifier("factoryBackendRestClient")
            RestClient restClient,

            @Value(
                    "${factory.backend.wholesale-price-path:/api/public/wholesale-prices}"
            )
            String wholesalePricePath

    ) {

        this.restClient =
                Objects.requireNonNull(

                        restClient,

                        "Factory backend RestClient is required."
                );

        if (

                wholesalePricePath == null ||

                wholesalePricePath.isBlank()

        ) {

            throw new IllegalArgumentException(

                    "Factory wholesale price endpoint " +

                    "must not be empty."
            );
        }

        this.wholesalePricePath =
                wholesalePricePath.trim();

        log.info(

                "Factory backend client configured. " +

                "Maximum catalogue attempts: {}, " +

                "Retry delay: {} ms",

                MAX_CATALOGUE_ATTEMPTS,

                RETRY_DELAY_MILLISECONDS
        );
    }

    // =====================================================
    // WHOLESALE PRICE RECORD
    //
    // Supports existing backend response fields:
    //
    // productId
    // flavour
    // unitPrice
    // wholesalePrice
    // active
    //
    // Additional backend fields are ignored.
    //
    // Existing public record constructor and
    // accessor methods remain unchanged.
    // =====================================================

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record WholesalePriceRecord(

            String productId,

            String flavour,

            BigDecimal unitPrice,

            BigDecimal wholesalePrice,

            Boolean active

    ) {

        // =============================================
        // RESOLVE EFFECTIVE WHOLESALE PRICE
        //
        // Supports existing response variations:
        //
        // unitPrice
        //
        // or:
        //
        // wholesalePrice
        //
        // Existing unitPrice priority preserved.
        // =============================================

        public BigDecimal effectivePrice() {

            return unitPrice != null

                    ? unitPrice

                    : wholesalePrice;
        }
    }

    // =====================================================
    // UNIQUE PRODUCT AND FLAVOUR KEY
    //
    // Used to detect duplicate product/flavour
    // combinations within the same catalogue.
    // =====================================================

    private record PriceKey(

            String productId,

            String flavour

    ) {
    }

    // =====================================================
    // RETRIEVE CURRENT WHOLESALE PRICE CATALOGUE
    //
    // Endpoint:
    //
    // GET /api/public/wholesale-prices
    //
    // No JWT is required because this is an existing
    // public factory backend endpoint.
    //
    // No locally cached or previously retrieved prices
    // are returned as a replacement for failed requests.
    // =====================================================

    public List<WholesalePriceRecord> getWholesalePrices() {

        // =============================================
        // FETCH CURRENT FACTORY BACKEND RESPONSE
        // =============================================

        List<WholesalePriceRecord> response =
                retrieveCatalogueWithRetry();

        // =============================================
        // VALIDATE CATALOGUE RESPONSE
        //
        // Validation is outside the retry loop.
        //
        // Invalid prices or duplicate catalogue data
        // must not cause unnecessary network retries.
        // =============================================

        try {

            List<WholesalePriceRecord> validated =
                    validateCatalogue(response);

            log.debug(

                    "Factory wholesale catalogue validated. " +

                    "Active entries: {}",

                    validated.size()
            );

            return validated;

        } catch (FactoryBackendException exception) {

            log.warn(

                    "Factory backend returned an empty " +

                    "or invalid wholesale catalogue."
            );

            throw exception;
        }
    }

    // =====================================================
    // RETRIEVE WHOLESALE CATALOGUE WITH LIMITED RETRY
    //
    // Retries only temporary communication failures
    // and selected temporary HTTP errors.
    //
    // Does not retry malformed JSON, invalid catalogue
    // records or unauthorized requests.
    // =====================================================

    private List<WholesalePriceRecord> retrieveCatalogueWithRetry() {

        RestClientException lastException = null;

        for (

                int attempt = 1;

                attempt <= MAX_CATALOGUE_ATTEMPTS;

                attempt++

        ) {

            long startedAt =
                    System.nanoTime();

            // =========================================
            // RESPECT REQUEST THREAD INTERRUPTION
            // =========================================

            if (Thread.currentThread().isInterrupted()) {

                throw new FactoryBackendException(

                        "Wholesale catalogue retrieval was interrupted."
                );
            }

            try {

                // =====================================
                // EXECUTE READ-ONLY FACTORY GET REQUEST
                // =====================================

                List<WholesalePriceRecord> response =
                        executeCatalogueRequest();

                long elapsedMilliseconds =
                        elapsedMilliseconds(startedAt);

                // =====================================
                // SUCCESSFUL FACTORY BACKEND RESPONSE
                // =====================================

                if (attempt > 1) {

                    log.info(

                            "Factory wholesale catalogue " +

                            "retrieval recovered on attempt {}. " +

                            "Duration: {} ms",

                            attempt,

                            elapsedMilliseconds
                    );

                } else {

                    log.debug(

                            "Factory wholesale catalogue " +

                            "retrieved successfully. Duration: {} ms",

                            elapsedMilliseconds
                    );
                }

                return response;

            } catch (RestClientException exception) {

                lastException =
                        exception;

                long elapsedMilliseconds =
                        elapsedMilliseconds(startedAt);

                // =====================================
                // DETERMINE WHETHER RETRY IS APPROPRIATE
                // =====================================

                boolean retryable =
                        isRetryableCatalogueFailure(

                                exception
                        );

                boolean anotherAttemptAvailable =
                        attempt < MAX_CATALOGUE_ATTEMPTS;

                log.warn(

                        "Factory wholesale catalogue request failed. " +

                        "Attempt: {}/{}, HTTP status: {}, " +

                        "Error type: {}, Duration: {} ms, " +

                        "Retryable: {}",

                        attempt,

                        MAX_CATALOGUE_ATTEMPTS,

                        describeHttpStatus(exception),

                        exception.getClass().getSimpleName(),

                        elapsedMilliseconds,

                        retryable
                );

                // =====================================
                // DO NOT RETRY PERMANENT ERRORS
                // =====================================

                if (

                        !retryable ||

                        !anotherAttemptAvailable

                ) {

                    break;
                }

                // =====================================
                // SHORT DELAY BEFORE THE SINGLE RETRY
                // =====================================

                waitBeforeRetry();
            }
        }

        // =============================================
        // ALL CATALOGUE ATTEMPTS FAILED
        //
        // Do not return stale or invented wholesale
        // product prices.
        //
        // Existing chatbot services handle this exception.
        // =============================================

        throw new FactoryBackendException(

                "Current wholesale prices are temporarily unavailable.",

                lastException
        );
    }

    // =====================================================
    // EXECUTE WHOLESALE CATALOGUE HTTP REQUEST
    //
    // Existing RestClient instance and endpoint path
    // preserved.
    // =====================================================

    private List<WholesalePriceRecord> executeCatalogueRequest() {

        return restClient

                .get()

                .uri(wholesalePricePath)

                .accept(
                        MediaType.APPLICATION_JSON
                )

                .header(

                        HttpHeaders.CACHE_CONTROL,

                        "no-cache, no-store"
                )

                .retrieve()

                .body(
                        WHOLESALE_PRICE_RESPONSE_TYPE
                );
    }

    // =====================================================
    // IDENTIFY TEMPORARY CATALOGUE FAILURES
    //
    // Retry:
    //
    // - RestClient resource access errors.
    // - HTTP 408 Request Timeout.
    // - HTTP 500 Internal Server Error.
    // - HTTP 502 Bad Gateway.
    // - HTTP 503 Service Unavailable.
    // - HTTP 504 Gateway Timeout.
    //
    // Do not retry:
    //
    // - HTTP 400 Bad Request.
    // - HTTP 401 Unauthorized.
    // - HTTP 403 Forbidden.
    // - HTTP 404 Not Found.
    // - HTTP 429 Too Many Requests.
    // - Invalid response JSON.
    // - Other non-retryable RestClient errors.
    //
    // Rate-limit responses are not immediately retried
    // because server rate limits should be respected.
    // =====================================================

    private boolean isRetryableCatalogueFailure(

            RestClientException exception

    ) {

        if (

                exception == null ||

                Thread.currentThread().isInterrupted()

        ) {

            return false;
        }

        // =============================================
        // TEMPORARY NETWORK OR RESOURCE ACCESS ERROR
        //
        // Includes connection and read failures
        // reported by the configured RestClient.
        // =============================================

        if (exception instanceof ResourceAccessException) {

            return true;
        }

        // =============================================
        // HTTP RESPONSE ERRORS
        // =============================================

        if (

                exception instanceof RestClientResponseException
                        responseException

        ) {

            int statusCode =
                    responseException

                            .getStatusCode()

                            .value();

            return switch (statusCode) {

                case 408,

                     500,

                     502,

                     503,

                     504 -> true;

                default -> false;
            };
        }

        // =============================================
        // RESPONSE CONVERSION OR OTHER CLIENT FAILURE
        //
        // Do not retry invalid JSON or incompatible
        // response structures.
        // =============================================

        return false;
    }

    // =====================================================
    // WAIT BEFORE LIMITED RETRY
    //
    // Thread interruption must be preserved.
    //
    // Do not continue retrying when the request thread
    // is interrupted.
    // =====================================================

    private void waitBeforeRetry() {

        try {

            Thread.sleep(

                    RETRY_DELAY_MILLISECONDS
            );

        } catch (InterruptedException exception) {

            Thread.currentThread().interrupt();

            throw new FactoryBackendException(

                    "Wholesale catalogue retrieval was interrupted.",

                    exception
            );
        }
    }

    // =====================================================
    // SAFE HTTP STATUS DESCRIPTION
    //
    // Do not log raw HTTP response bodies, headers
    // or internal service error messages.
    // =====================================================

    private String describeHttpStatus(

            RestClientException exception

    ) {

        if (

                exception instanceof RestClientResponseException
                        responseException

        ) {

            return String.valueOf(

                    responseException

                            .getStatusCode()

                            .value()
            );
        }

        return "NO_HTTP_RESPONSE";
    }

    // =====================================================
    // CALCULATE REQUEST DURATION
    // =====================================================

    private long elapsedMilliseconds(

            long startedAt

    ) {

        return

                (

                        System.nanoTime() -

                        startedAt

                ) / 1_000_000L;
    }

    // =====================================================
    // VALIDATE WHOLESALE PRICE CATALOGUE
    //
    // Reject:
    //
    // - Null catalogue.
    // - Empty catalogue.
    // - Null catalogue records.
    // - Invalid product IDs.
    // - Missing flavours.
    // - Missing or invalid wholesale prices.
    // - Duplicate product/flavour combinations.
    //
    // Inactive prices are excluded before validation.
    //
    // The returned catalogue is immutable.
    // =====================================================

    private List<WholesalePriceRecord> validateCatalogue(

            List<WholesalePriceRecord> records

    ) {

        // =============================================
        // VALIDATE CATALOGUE PRESENCE
        // =============================================

        if (

                records == null ||

                records.isEmpty()

        ) {

            throw new FactoryBackendException(

                    "No wholesale prices are currently available."
            );
        }

        List<WholesalePriceRecord> validated =
                new ArrayList<>();

        Set<PriceKey> seen =
                new HashSet<>();

        int inactiveRecordCount = 0;

        // =============================================
        // VALIDATE EACH WHOLESALE CATALOGUE ENTRY
        // =============================================

        for (WholesalePriceRecord record : records) {

            // =========================================
            // VALIDATE RECORD OBJECT
            // =========================================

            if (record == null) {

                throw new FactoryBackendException(

                        "The wholesale catalogue contains an invalid record."
                );
            }

            // =========================================
            // EXCLUDE INACTIVE RECORDS
            //
            // Preserve existing behavior:
            //
            // active = false -> excluded.
            // active = true  -> accepted.
            // active absent  -> eligible for validation.
            // =========================================

            if (Boolean.FALSE.equals(record.active())) {

                inactiveRecordCount++;

                continue;
            }

            // =========================================
            // NORMALIZE PRODUCT ID
            // =========================================

            String productId =
                    normalizeProductId(

                            record.productId()
                    );

            // =========================================
            // NORMALIZE PRODUCT FLAVOUR
            // =========================================

            String flavour =
                    normalizeFlavour(

                            record.productId(),

                            record.flavour()
                    );

            // =========================================
            // VALIDATE REQUIRED PRODUCT FIELDS
            // =========================================

            if (

                    productId.isBlank() ||

                    flavour.isBlank()

            ) {

                throw new FactoryBackendException(

                        "The wholesale catalogue contains an " +

                        "invalid product or flavour."
                );
            }

            // =========================================
            // VALIDATE AUTHORITATIVE WHOLESALE PRICE
            // =========================================

            BigDecimal price =
                    validatePrice(

                            record.effectivePrice()
                    );

            // =========================================
            // CREATE NORMALIZED PRODUCT/FLAVOUR KEY
            // =========================================

            PriceKey key =
                    new PriceKey(

                            productId,

                            flavour
                    );

            // =========================================
            // REJECT DUPLICATE CATALOGUE ENTRIES
            //
            // Prevents ambiguous selection of prices.
            //
            // Do not arbitrarily select the first,
            // cheapest or most expensive record.
            // =========================================

            if (!seen.add(key)) {

                throw new FactoryBackendException(

                        "Duplicate wholesale catalogue price " +

                        "found for " +

                        productId +

                        " / " +

                        flavour
                );
            }

            // =========================================
            // PRESERVE AUTHORITATIVE DATABASE VALUES
            //
            // Original product ID and flavour values
            // are retained.
            //
            // Both price accessors contain the verified
            // normalized monetary value.
            // =========================================

            validated.add(

                    new WholesalePriceRecord(

                            record.productId().trim(),

                            record.flavour().trim(),

                            price,

                            price,

                            true
                    )
            );
        }

        // =============================================
        // NO ACTIVE WHOLESALE CATALOGUE ENTRIES
        // =============================================

        if (validated.isEmpty()) {

            throw new FactoryBackendException(

                    "No active wholesale prices are available."
            );
        }

        // =============================================
        // SAFE CATALOGUE VALIDATION LOGGING
        // =============================================

        log.debug(

                "Wholesale catalogue validation completed. " +

                "Received entries: {}, Active entries: {}, " +

                "Inactive entries excluded: {}",

                records.size(),

                validated.size(),

                inactiveRecordCount
        );

        // =============================================
        // RETURN IMMUTABLE VERIFIED CATALOGUE
        // =============================================

        return List.copyOf(validated);
    }

    // =====================================================
    // FIND EXACT PRODUCT AND FLAVOUR PRICE
    //
    // Automatically retrieves the current catalogue.
    //
    // No fuzzy product matching is performed here.
    // =====================================================

    public Optional<WholesalePriceRecord> getWholesalePrice(

            String productId,

            String flavour

    ) {

        if (

                normalizeProductId(productId).isBlank() ||

                normalizeFlavour(

                        productId,

                        flavour

                ).isBlank()

        ) {

            return Optional.empty();
        }

        List<WholesalePriceRecord> catalogue =
                getWholesalePrices();

        return findWholesalePrice(

                catalogue,

                productId,

                flavour
        );
    }

    // =====================================================
    // FIND EXACT PRICE IN EXISTING CATALOGUE
    //
    // Reuses an already retrieved catalogue.
    //
    // Useful when validating several products
    // within one chatbot request.
    //
    // Both product ID and flavour must match.
    //
    // Example:
    //
    // ice-cream-cup / Vanilla
    //
    // Must not match:
    //
    // ice-cream-cup / Chocolate
    //
    // or:
    //
    // 1l-tub / Vanilla
    // =====================================================

    public Optional<WholesalePriceRecord> findWholesalePrice(

            List<WholesalePriceRecord> catalogue,

            String productId,

            String flavour

    ) {

        // =============================================
        // VALIDATE SUPPLIED CATALOGUE
        // =============================================

        if (

                catalogue == null ||

                catalogue.isEmpty()

        ) {

            return Optional.empty();
        }

        // =============================================
        // NORMALIZE REQUESTED PRODUCT ID
        // =============================================

        String normalizedProductId =
                normalizeProductId(

                        productId
                );

        // =============================================
        // NORMALIZE REQUESTED FLAVOUR
        // =============================================

        String normalizedFlavour =
                normalizeFlavour(

                        productId,

                        flavour
                );

        // =============================================
        // VALIDATE REQUESTED FIELDS
        // =============================================

        if (

                normalizedProductId.isBlank() ||

                normalizedFlavour.isBlank()

        ) {

            return Optional.empty();
        }

        // =============================================
        // EXACT PRODUCT AND FLAVOUR MATCH
        //
        // Both criteria are required.
        //
        // Never return arbitrary alternative flavours
        // or arbitrary alternative product sizes.
        // =============================================

        List<WholesalePriceRecord> matches =
                catalogue.stream()

                        .filter(Objects::nonNull)

                        .filter(record ->

                                !Boolean.FALSE.equals(

                                        record.active()
                                )
                        )

                        .filter(record ->

                                normalizeProductId(

                                        record.productId()

                                ).equals(

                                        normalizedProductId
                                )
                        )

                        .filter(record ->

                                normalizeFlavour(

                                        record.productId(),

                                        record.flavour()

                                ).equals(

                                        normalizedFlavour
                                )
                        )

                        .toList();

        // =============================================
        // NO MATCHING CATALOGUE PRICE
        // =============================================

        if (matches.isEmpty()) {

            return Optional.empty();
        }

        // =============================================
        // REJECT AMBIGUOUS CATALOGUE MATCHES
        //
        // Never randomly select a price.
        // =============================================

        if (matches.size() != 1) {

            log.warn(

                    "Ambiguous wholesale price match detected. " +

                    "Matching record count: {}",

                    matches.size()
            );

            return Optional.empty();
        }

        // =============================================
        // VERIFY MATCHED PRICE
        //
        // Also ensures callers supplying an external
        // catalogue list cannot return an invalid price
        // through this method.
        // =============================================

        WholesalePriceRecord matchedRecord =
                matches.get(0);

        BigDecimal verifiedPrice =
                validatePrice(

                        matchedRecord.effectivePrice()
                );

        // =============================================
        // RETURN NORMALIZED AUTHORITATIVE RECORD
        //
        // Preserve original database product ID
        // and flavour.
        // =============================================

        return Optional.of(

                new WholesalePriceRecord(

                        matchedRecord.productId().trim(),

                        matchedRecord.flavour().trim(),

                        verifiedPrice,

                        verifiedPrice,

                        true
                )
        );
    }

    // =====================================================
    // GET AVAILABLE FLAVOURS FOR A PRODUCT
    //
    // Returns verified active catalogue flavours only.
    //
    // This does not confirm actual physical stock.
    //
    // Example:
    //
    // ice-cream-cup
    //
    // Returns the flavours listed for that product
    // in the current wholesale catalogue.
    // =====================================================

    public List<String> getAvailableFlavours(

            String productId

    ) {

        String normalizedProductId =
                normalizeProductId(productId);

        if (normalizedProductId.isBlank()) {

            return List.of();
        }

        return getWholesalePrices()

                .stream()

                .filter(record ->

                        normalizeProductId(

                                record.productId()

                        ).equals(

                                normalizedProductId
                        )
                )

                .map(
                        WholesalePriceRecord::flavour
                )

                .distinct()

                .toList();
    }

    // =====================================================
    // CALCULATE PRODUCT SUBTOTAL
    //
    // Uses BigDecimal instead of floating-point
    // arithmetic for monetary calculations.
    //
    // Example:
    //
    // Quantity: 20
    // Unit price: 80.00
    // Subtotal: 1600.00
    //
    // No independently generated prices.
    // =====================================================

    public BigDecimal calculateSubtotal(

            BigDecimal unitPrice,

            int quantity

    ) {

        // =============================================
        // VALIDATE PRODUCT QUANTITY
        // =============================================

        if (quantity < 1) {

            throw new IllegalArgumentException(

                    "Quantity must be greater than zero."
            );
        }

        // =============================================
        // VALIDATE WHOLESALE UNIT PRICE
        // =============================================

        BigDecimal validatedPrice =
                validatePrice(unitPrice);

        // =============================================
        // CALCULATE EXACT MONETARY SUBTOTAL
        // =============================================

        return validatedPrice

                .multiply(

                        BigDecimal.valueOf(quantity)
                )

                .setScale(

                        2,

                        RoundingMode.UNNECESSARY
                );
    }

    // =====================================================
    // VALIDATE WHOLESALE UNIT PRICE
    //
    // Only positive monetary values are accepted.
    //
    // Values must be representable using two decimal
    // places without rounding.
    //
    // Accepted:
    //
    // 80
    // 80.0
    // 80.00
    // 80.000
    //
    // Rejected:
    //
    // null
    // 0
    // -80
    // 80.123
    //
    // No silent rounding of factory backend prices.
    // =====================================================

    private BigDecimal validatePrice(

            BigDecimal price

    ) {

        // =============================================
        // CHECK PRICE PRESENCE AND POSITIVE VALUE
        // =============================================

        if (

                price == null ||

                price.compareTo(BigDecimal.ZERO) <= 0

        ) {

            throw new FactoryBackendException(

                    "An invalid wholesale price was received."
            );
        }

        // =============================================
        // VALIDATE EXACT MONETARY PRECISION
        // =============================================

        try {

            return price.setScale(

                    2,

                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException exception) {

            throw new FactoryBackendException(

                    "An invalid wholesale price precision " +

                    "was received.",

                    exception
            );
        }
    }

    // =====================================================
    // NORMALIZE PRODUCT ID
    //
    // Existing product ID normalization preserved.
    //
    // Example:
    //
    // ICE-CREAM-CUP
    //
    // Becomes:
    //
    // ice-cream-cup
    //
    // Does not remove product sizes or perform fuzzy
    // product ID matching.
    // =====================================================

    private static String normalizeProductId(

            String value

    ) {

        if (value == null) {

            return "";
        }

        return value

                .trim()

                .toLowerCase(Locale.ROOT);
    }

    // =====================================================
    // NORMALIZE PRODUCT FLAVOUR
    //
    // Preserves:
    //
    // - Case-insensitive flavour matching.
    // - Whitespace normalization.
    // - Exact product/flavour matching.
    // - Existing yoghurt flavour compatibility.
    //
    // Adds:
    //
    // Fruit & Nut
    // Fruit and Nut
    // Fruit&Nut
    //
    // These are normalized to the same flavour identity.
    //
    // Original database flavour values are still returned
    // to the frontend and order service.
    // =====================================================

    private static String normalizeFlavour(

            String productId,

            String flavour

    ) {

        if (flavour == null) {

            return "";
        }

        String value =
                flavour

                        .replace(

                                '\u00A0',

                                ' '
                        )

                        .trim()

                        .toLowerCase(Locale.ROOT)

                        .replaceAll(

                                "\\s+",

                                " "
                        );

        if (value.isBlank()) {

            return "";
        }

        // =============================================
        // FRUIT AND NUT FLAVOUR NORMALIZATION
        //
        // Only the known equivalent flavour names
        // are normalized.
        //
        // Other flavours remain unchanged.
        // =============================================

        String fruitAndNutValue =
                value

                        .replaceAll(

                                "\\s*&\\s*",

                                " and "
                        )

                        .replaceAll(

                                "\\s+",

                                " "
                        )

                        .trim();

        if (

                "fruit and nut".equals(

                        fruitAndNutValue
                )

        ) {

            return "fruit and nut";
        }

        // =============================================
        // EXISTING YOGHURT FLAVOUR COMPATIBILITY
        //
        // Original / Plain / Yoghurt
        //
        // These identify the equivalent yoghurt drink
        // flavour in the existing ordering system.
        //
        // Applies only to the yoghurt-drink product ID.
        // =============================================

        if (

                "yoghurt-drink".equals(

                        normalizeProductId(productId)
                )

                &&

                Set.of(

                        "original",

                        "plain",

                        "yoghurt"

                ).contains(value)

        ) {

            return "yoghurt";
        }

        return value;
    }

    // =====================================================
    // EXISTING FACTORY BACKEND EXCEPTION
    //
    // Used by:
    //
    // - ChatbotOrderService.
    // - RuleBasedChatbotService.
    // - ChatbotService.
    //
    // Existing constructors are preserved.
    // =====================================================

    public static class FactoryBackendException

            extends RuntimeException {

        public FactoryBackendException(

                String message

        ) {

            super(message);
        }

        public FactoryBackendException(

                String message,

                Throwable cause

        ) {

            super(

                    message,

                    cause
            );
        }
    }
}