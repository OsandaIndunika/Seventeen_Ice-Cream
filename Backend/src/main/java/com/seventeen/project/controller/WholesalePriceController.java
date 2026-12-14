package com.seventeen.project.controller;

import com.seventeen.project.service.SalesBillingService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.Principal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class WholesalePriceController {

    private final SalesBillingService billingService;
    private final JdbcTemplate jdbc;

    private static final BigDecimal MAX_PRICE =
            new BigDecimal("99999999.99");

    public WholesalePriceController(
            SalesBillingService billingService,
            JdbcTemplate jdbc
    ) {
        this.billingService = billingService;
        this.jdbc = jdbc;
    }

    // PRICE UPDATE REQUEST
    public record PriceUpdate(
            String productId,
            String flavour,
            BigDecimal unitPrice,
            BigDecimal expectedPrice
    ) {}

    // VALIDATION HELPERS
    private ResponseStatusException bad(String message) {

        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException conflict(String message) {

        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    private ResponseStatusException notFound(String message) {

        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    // IDENTIFY AUTHENTICATED ADMINISTRATOR
    private long adminId(Principal principal) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in again"
            );
        }

        List<Long> ids = jdbc.queryForList(
                """
                SELECT id

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'ADMIN'

                  AND enabled = TRUE
                """,

                Long.class,

                principal.getName().trim()
        );

        if (ids.size() != 1) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "An active Administrator account is required"
            );
        }

        return ids.get(0);
    }

    // VALIDATE MONETARY VALUE
    private BigDecimal validatePrice(
            BigDecimal price,
            String field
    ) {

        if (price == null) {

            throw bad(field + " is required");
        }

        if (price.compareTo(BigDecimal.ZERO) <= 0) {

            throw bad(
                    field + " must be greater than zero"
            );
        }

        if (price.compareTo(MAX_PRICE) > 0) {

            throw bad(
                    field + " exceeds the supported maximum"
            );
        }

        try {

            return price.setScale(
                    2,
                    RoundingMode.UNNECESSARY
            );

        } catch (ArithmeticException ex) {

            throw bad(
                    field +
                    " must contain no more than two decimal places"
            );
        }
    }

    // VALIDATE PRODUCT ID
    private String validateProductId(String productId) {

        if (
                productId == null ||
                productId.isBlank() ||
                productId.trim().length() > 40
        ) {

            throw bad("A valid product ID is required");
        }

        return productId.trim();
    }

    // VALIDATE FLAVOUR
    private String validateFlavour(String flavour) {

        if (
                flavour == null ||
                flavour.isBlank() ||
                flavour.trim().length() > 100
        ) {

            throw bad("A valid product flavour is required");
        }

        return flavour.trim();
    }

    // CONVERT DATABASE PRICE
    private BigDecimal decimalOf(Object value) {

        if (value == null) {
            return null;
        }

        if (value instanceof BigDecimal decimal) {
            return decimal;
        }

        try {

            return new BigDecimal(
                    String.valueOf(value)
            );

        } catch (NumberFormatException ex) {

            throw conflict(
                    "The existing database price is invalid"
            );
        }
    }

    // GET CURRENT WHOLESALE PRICES
    @GetMapping("/wholesale/prices")
    public List<Map<String, Object>> getPrices() {

        return billingService.wholesalePrices();
    }

    // SAVE PRICE CHANGE HISTORY
    private long recordPriceHistory(
            String productId,
            String flavour,
            BigDecimal oldPrice,
            BigDecimal newPrice,
            long administratorId
    ) {

        Long historyId = jdbc.queryForObject(
                """
                INSERT INTO public.product_price_history
                (
                    product_id,

                    price_type,

                    old_price,

                    new_price,

                    change_reason,

                    changed_by,

                    changed_at,

                    source_table,

                    source_key
                )

                VALUES
                (
                    ?,

                    'WHOLESALE',

                    ?,

                    ?,

                    NULL,

                    ?,

                    CURRENT_TIMESTAMP,

                    'wholesale_price_catalog',

                    jsonb_build_object(
                        'product_id', CAST(? AS TEXT),
                        'flavour', CAST(? AS TEXT)
                    )
                )

                RETURNING id
                """,

                Long.class,

                productId,

                oldPrice,

                newPrice,

                administratorId,

                productId,

                flavour
        );

        if (historyId == null) {

            throw new IllegalStateException(
                    "Unable to record wholesale price history"
            );
        }

        return historyId;
    }

    // UPDATE WHOLESALE PRICE
    @PutMapping("/wholesale/prices")
    @PreAuthorize(
            "hasAnyAuthority('ROLE_ADMIN', 'ADMIN')"
    )
    @Transactional
    public Map<String, Object> updatePrice(
            @RequestBody PriceUpdate request,
            Principal principal
    ) {

        // VERIFY ADMINISTRATOR
        long administratorId =
                adminId(principal);

        // VALIDATE REQUEST
        if (request == null) {

            throw bad(
                    "Wholesale price update details are required"
            );
        }

        String productId =
                validateProductId(
                        request.productId()
                );

        String requestedFlavour =
                validateFlavour(
                        request.flavour()
                );

        BigDecimal newPrice =
                validatePrice(
                        request.unitPrice(),
                        "New wholesale price"
                );

        // Optional for backward compatibility with
        // the existing wholesale price update request.

        BigDecimal expectedPrice = null;

        if (request.expectedPrice() != null) {

            expectedPrice =
                    validatePrice(
                            request.expectedPrice(),
                            "Expected wholesale price"
                    );
        }

        // VERIFY AND LOCK EXISTING PRODUCT
        List<Map<String, Object>> products =
                jdbc.queryForList(
                        """
                        SELECT
                            id,
                            name,
                            size,
                            active

                        FROM public.wholesale_products

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        productId
                );

        if (products.isEmpty()) {

            throw notFound(
                    "Wholesale product not found: " +
                    productId
            );
        }

        // FIND EXISTING WHOLESALE PRICE
        List<Map<String, Object>> existingRows =
                jdbc.queryForList(
                        """
                        SELECT

                            product_id AS "productId",

                            flavour AS "flavour",

                            unit_price AS "unitPrice",

                            updated_at AS "updatedAt"

                        FROM public.wholesale_price_catalog

                        WHERE product_id = ?

                          AND LOWER(TRIM(flavour)) =
                              LOWER(TRIM(?))

                        FOR UPDATE
                        """,

                        productId,

                        requestedFlavour
                );

        if (existingRows.size() > 1) {

            throw conflict(
                    "Duplicate wholesale price records found for " +

                    productId +

                    " / " +

                    requestedFlavour
            );
        }

        Map<String, Object> existing =
                existingRows.isEmpty()
                        ? null
                        : existingRows.get(0);

        String flavour =
                existing == null
                        ? requestedFlavour
                        : String.valueOf(
                                existing.get("flavour")
                        );

        BigDecimal oldPrice =
                existing == null
                        ? null
                        : decimalOf(
                                existing.get("unitPrice")
                        );

        // VALIDATE EXISTING PRICE
        if (
                existing != null &&
                (
                    oldPrice == null ||
                    oldPrice.compareTo(BigDecimal.ZERO) <= 0
                )
        ) {

            throw conflict(
                    "The existing wholesale price is invalid"
            );
        }

        // PREVENT CONCURRENT PRICE OVERWRITES
        if (expectedPrice != null) {

            if (
                    oldPrice == null ||
                    oldPrice.compareTo(expectedPrice) != 0
            ) {

                throw conflict(
                        "The wholesale price has changed. " +

                        "Refresh the price list and try again."
                );
            }
        }

        // NO CHANGE REQUIRED
        if (
                oldPrice != null &&
                oldPrice.compareTo(newPrice) == 0
        ) {

            Map<String, Object> response =
                    new LinkedHashMap<>();

            response.put("success", true);

            response.put("changed", false);

            response.put("productId", productId);

            response.put("flavour", flavour);

            response.put("unitPrice", oldPrice);

            response.put("oldPrice", oldPrice);

            response.put("newPrice", newPrice);

            response.put(
                    "priceDifference",
                    BigDecimal.ZERO.setScale(2)
            );

            response.put(
                    "message",
                    "The wholesale price is unchanged"
            );

            return response;
        }

        // Original catalogue structure preserved.
        Map<String, Object> updated =
                jdbc.queryForMap(
                        """
                        INSERT INTO
                            public.wholesale_price_catalog
                        (
                            product_id,

                            flavour,

                            unit_price,

                            updated_at
                        )

                        VALUES (
                            ?,
                            ?,
                            ?,
                            CURRENT_TIMESTAMP
                        )

                        ON CONFLICT (
                            product_id,
                            flavour
                        )

                        DO UPDATE SET

                            unit_price =
                                EXCLUDED.unit_price,

                            updated_at =
                                CURRENT_TIMESTAMP

                        RETURNING

                            product_id AS "productId",

                            flavour AS "flavour",

                            unit_price AS "unitPrice",

                            updated_at AS "updatedAt"
                        """,

                        productId,

                        flavour,

                        newPrice
                );

        BigDecimal savedPrice =
                decimalOf(
                        updated.get("unitPrice")
                );

        if (
                savedPrice == null ||
                savedPrice.compareTo(newPrice) != 0
        ) {

            throw conflict(
                    "The database did not save the requested wholesale price"
            );
        }

        // RECORD PRICE CHANGE HISTORY
        long historyId =
                recordPriceHistory(

                        productId,

                        flavour,

                        oldPrice,

                        savedPrice,

                        administratorId
                );

        // RETURN UPDATED PRICE INFORMATION
        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put("success", true);

        response.put("changed", true);

        response.put("productId", productId);

        response.put("flavour", flavour);

        response.put("unitPrice", savedPrice);

        response.put("oldPrice", oldPrice);

        response.put("newPrice", savedPrice);

        response.put(
                "priceDifference",
                oldPrice == null
                        ? null
                        : savedPrice.subtract(oldPrice)
        );

        response.put("priceType", "WHOLESALE");

        response.put(
                "sourceTable",
                "wholesale_price_catalog"
        );

        response.put("historyId", historyId);

        response.put(
                "updatedAt",
                updated.get("updatedAt")
        );

        response.put(
                "message",
                "Wholesale price updated successfully"
        );

        return response;
    }
}