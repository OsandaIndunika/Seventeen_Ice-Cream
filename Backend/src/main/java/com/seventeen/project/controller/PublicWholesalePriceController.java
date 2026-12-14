package com.seventeen.project.controller;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/public/wholesale-prices")
public class PublicWholesalePriceController {

    private final JdbcTemplate jdbcTemplate;

    public PublicWholesalePriceController(
            JdbcTemplate jdbcTemplate
    ) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // =====================================================
    // WHOLESALE PRICE RESPONSE
    //
    // Existing response fields preserved.
    //
    // Product ID
    // Product name
    // Product size
    // Product flavour
    // Current wholesale unit price
    // =====================================================

    public record PriceResponse(
            String productId,
            String productName,
            String size,
            String flavour,
            BigDecimal unitPrice
    ) {}

    // =====================================================
    // PREVENT WHOLESALE PRICE CACHING
    //
    // Ensures new requests retrieve the latest prices
    // after the Administrator updates the catalogue.
    //
    // No previous customer orders or invoices are changed.
    // =====================================================

    private void preventPriceCaching(
            HttpServletResponse response
    ) {

        response.setHeader(
                "Cache-Control",
                "no-store, no-cache, must-revalidate, max-age=0"
        );

        response.setHeader(
                "Pragma",
                "no-cache"
        );

        response.setDateHeader(
                "Expires",
                0
        );
    }

    // =====================================================
    // GET CURRENT PUBLIC WHOLESALE PRICES
    //
    // Endpoint:
    //
    // GET /api/public/wholesale-prices
    //
    // IMPORTANT:
    //
    // This endpoint must be handled ONLY by
    // PublicWholesalePriceController.
    //
    // WholesalePriceController must separately handle:
    //
    // GET /api/wholesale/prices
    // PUT /api/wholesale/prices
    //
    // This prevents ambiguous handler mapping errors.
    //
    // Prices are retrieved directly from:
    //
    // public.wholesale_price_catalog
    //
    // Product details are retrieved from:
    //
    // public.wholesale_products
    //
    // Only active products with valid positive prices
    // are returned to the customer webpage.
    //
    // No hardcoded or outdated fallback prices.
    //
    // Existing customer bills and orders remain unchanged.
    // =====================================================

    @GetMapping
    public List<PriceResponse> getPrices(
            HttpServletResponse response
    ) {

        // =============================================
        // DISABLE RESPONSE CACHING
        // =============================================

        preventPriceCaching(response);

        // =============================================
        // RETRIEVE CURRENT ADMIN-CONTROLLED PRICES
        //
        // Existing SQL query preserved.
        // =============================================

        return jdbcTemplate.query(
                """
                SELECT
                    p.id AS product_id,

                    p.name AS product_name,

                    p.size,

                    c.flavour,

                    c.unit_price

                FROM public.wholesale_price_catalog c

                JOIN public.wholesale_products p

                    ON p.id = c.product_id

                WHERE p.active = TRUE

                  AND c.unit_price > 0

                ORDER BY
                    p.name,
                    p.size,
                    c.flavour
                """,

                (rs, rowNum) -> new PriceResponse(

                        rs.getString("product_id"),

                        rs.getString("product_name"),

                        rs.getString("size"),

                        rs.getString("flavour"),

                        rs.getBigDecimal("unit_price")
                )
        );
    }
}