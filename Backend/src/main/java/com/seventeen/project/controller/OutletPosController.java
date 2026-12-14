package com.seventeen.project.controller;

import com.seventeen.project.dto.OutletSaleRequest;
import com.seventeen.project.dto.OutletStockTransferRequest;

// NEW: OUTLET INVOICE RESPONSE DTOs

import com.seventeen.project.dto.OutletInvoiceDto.InvoiceHistoryResponse;
import com.seventeen.project.dto.OutletInvoiceDto.InvoiceDetailsResponse;

// EXISTING OUTLET POS SERVICE

import com.seventeen.project.service.OutletPosService;

// NEW: OUTLET INVOICE SERVICE

import com.seventeen.project.service.OutletInvoiceService;

import java.security.Principal;

import java.time.LocalDate;

import java.util.List;
import java.util.Map;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/outlet/pos")
public class OutletPosController {

    // ==========================================
    // EXISTING OUTLET POS SERVICE
    //
    // Handles:
    //
    // - Freezer inventory.
    // - Retail products.
    // - Serving options.
    // - Retail sale creation.
    // - Existing daily sales reports.
    // - Freezer stock transfers.
    //
    // Existing functionality remains unchanged.
    // ==========================================

    private final OutletPosService service;

    // ==========================================
    // NEW: OUTLET INVOICE SERVICE
    //
    // Handles:
    //
    // - Saved retail invoice history.
    // - Historical date filtering.
    // - Invoice number searching.
    // - Invoice history pagination.
    // - Individual invoice details.
    // - Original packaged product information.
    // - Original serving item information.
    // - Original saved unit prices.
    // - Financial reconciliation.
    // - Authenticated invoice ownership.
    //
    // Read-only operations.
    //
    // No new retail sale creation.
    // No additional freezer stock deduction.
    // No duplicate customer cash collection.
    // No Admin Cash Settlement modification.
    // ==========================================

    private final OutletInvoiceService invoiceService;

    // ==========================================
    // UPDATED CONSTRUCTOR
    //
    // Existing OutletPosService preserved.
    //
    // Inject the new OutletInvoiceService.
    // ==========================================

    public OutletPosController(
            OutletPosService service,
            OutletInvoiceService invoiceService
    ) {

        this.service = service;

        this.invoiceService = invoiceService;
    }

    // ==========================================
    // VALIDATE AUTHENTICATED PRINCIPAL
    //
    // Existing OUTLET_MANAGER authorization
    // remains in SecurityConfig and the service.
    //
    // The authenticated account is obtained
    // from the existing JWT authentication.
    //
    // Manager identity is not accepted directly
    // from the frontend request body.
    // ==========================================

    private String authenticatedEmail(
            Principal principal
    ) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please sign in again"
            );
        }

        return principal.getName();
    }

    // ==========================================
    // EXISTING: PREVENT CACHING OF LIVE POS DATA
    //
    // Prevents the browser from displaying
    // outdated information for:
    //
    // 1. Current freezer inventory.
    // 2. Current packaged retail prices.
    // 3. Current cone and waffle cup prices.
    // 4. Current daily outlet sales.
    // 5. Current outlet cash collections.
    // 6. Recent outlet transactions.
    //
    // Existing response structures preserved.
    // ==========================================

    private void preventPriceCaching(
            HttpServletResponse response
    ) {

        response.setHeader(
                "Cache-Control",
                "no-store, no-cache, must-revalidate"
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

    // ==========================================
    // NEW: NO-CACHE INVOICE RESPONSE
    //
    // Used by the saved invoice endpoints.
    //
    // Prevent sensitive invoice information
    // from being stored in browser caches.
    //
    // Existing POS response helper remains
    // unchanged.
    // ==========================================

    private <T> ResponseEntity<T> noCacheResponse(
            T response
    ) {

        return ResponseEntity
                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(
                        "Pragma",
                        "no-cache"
                )

                .header(
                        "Expires",
                        "0"
                )

                .body(response);
    }

    // ==========================================
    // 1. GET OUTLET INVENTORY
    //
    // GET /api/outlet/pos/inventory
    //
    // FREEZER_1 - Selling Stock
    // FREEZER_2 - Backroom Stock
    //
    // Current retail prices:
    // public.outlet_pos_retail_prices.unit_price
    //
    // Existing inventory response preserved.
    //
    // Browser caching remains disabled.
    // ==========================================

    @GetMapping("/inventory")
    public List<Map<String, Object>> inventory(
            Principal principal,
            HttpServletResponse response
    ) {

        preventPriceCaching(response);

        return service.inventory(
                authenticatedEmail(principal)
        );
    }

    // ==========================================
    // 1A. BATCH-WISE FREEZER INVENTORY
    //
    // GET /api/outlet/pos/batch-inventory
    //
    // Already implemented in:
    //
    // OutletBatchInventoryController.java
    //
    // Do not duplicate the mapping here.
    //
    // Existing batch inventory functionality
    // remains unchanged.
    // ==========================================

    // ==========================================
    // 2. GET CURRENT RETAIL PRODUCTS
    //
    // GET /api/outlet/pos/products
    //
    // Returns packaged products available
    // for sale from FREEZER_1.
    //
    // Prices are retrieved dynamically from:
    //
    // public.outlet_pos_retail_prices
    //
    // Price identity:
    // outlet_id + product_id + flavour
    //
    // Admin changes are reflected on the
    // next successful API request.
    //
    // Wholesale prices are not used.
    //
    // Existing response fields preserved.
    // ==========================================

    @GetMapping("/products")
    public List<Map<String, Object>> products(
            Principal principal,
            HttpServletResponse response
    ) {

        preventPriceCaching(response);

        return service.retailProducts(
                authenticatedEmail(principal)
        );
    }

    // ==========================================
    // 2A. GET CONE AND WAFFLE CUP OPTIONS
    //
    // GET /api/outlet/pos/serving-options
    //
    // Current prices are retrieved from:
    //
    // public.outlet_pos_serving_options
    //
    // Supported serving options:
    //
    // SMALL_SINGLE
    // SMALL_MIX
    // WAFFLE_SINGLE
    // WAFFLE_MIX
    // WAFFLE_CUP_2
    // WAFFLE_CUP_3
    //
    // Prices are not hardcoded.
    //
    // Existing response fields:
    //
    // id
    // code
    // name
    // cornType
    // flavourMode
    // scoopCount
    // unitPrice
    //
    // Existing serving flavour rules remain
    // unchanged in OutletPosService.
    //
    // No freezer stock deduction.
    // ==========================================

    @GetMapping("/serving-options")
    public List<Map<String, Object>> servingOptions(
            Principal principal,
            HttpServletResponse response
    ) {

        preventPriceCaching(response);

        return service.servingOptions(
                authenticatedEmail(principal)
        );
    }

    // ==========================================
    // 3. EXISTING DAILY SALES REPORT
    //
    // GET /api/outlet/pos/daily-report
    //
    // Uses original saved sale totals.
    //
    // Database:
    //
    // public.outlet_pos_sales
    //
    // Admin price changes do not recalculate
    // previously completed sales.
    //
    // Existing reporting response fields:
    //
    // date
    // totalBills
    // todaySales
    // todayCash
    // cardSales
    // chequeSales
    // recentSales
    //
    // IMPORTANT:
    //
    // Although outlet billing accepts only CASH,
    // the existing legacy response structure is
    // preserved for backward compatibility.
    //
    // Card Sales and Cheque Sales display cards
    // will be removed from the Daily Reports
    // frontend separately.
    //
    // Business dates are calculated using:
    //
    // Asia/Colombo
    //
    // Cash collection conditions:
    //
    // payment_method = CASH
    // payment_status = PAID
    //
    // Existing endpoint and response structure
    // remain unchanged.
    //
    // Browser caching remains disabled.
    // ==========================================

    @GetMapping("/daily-report")
    public Map<String, Object> dailyReport(
            Principal principal,
            HttpServletResponse response
    ) {

        preventPriceCaching(response);

        return service.dailyReport(
                authenticatedEmail(principal)
        );
    }

    // ==========================================
    // 3A. NEW: GET SAVED RETAIL INVOICE HISTORY
    //
    // GET /api/outlet/pos/invoices
    //
    // Authorized role:
    //
    // OUTLET_MANAGER
    //
    // Optional query parameters:
    //
    // fromDate
    // toDate
    // invoiceNumber
    // page
    // size
    //
    // ==========================================
    // SUPPORTED REPORTING PERIODS
    // ==========================================
    //
    // Today's invoices.
    // Previous business dates.
    // Last 7 Days.
    // Last 30 Days.
    // Last 90 Days.
    // Custom historical date ranges.
    //
    // All date calculations and validations
    // are handled by OutletInvoiceService.
    //
    // Maximum date range:
    //
    // 366 inclusive days.
    //
    // ==========================================
    // EXAMPLE REQUESTS
    // ==========================================
    //
    // Today's invoices:
    //
    // GET /api/outlet/pos/invoices
    //
    // Historical invoices:
    //
    // GET /api/outlet/pos/invoices
    //     ?fromDate=2026-12-12
    //     &toDate=2026-12-12
    //
    // Invoice number search:
    //
    // GET /api/outlet/pos/invoices
    //     ?fromDate=2026-12-01
    //     &toDate=2026-12-12
    //     &invoiceNumber=OUT-000009
    //
    // Paginated invoice history:
    //
    // GET /api/outlet/pos/invoices
    //     ?page=0
    //     &size=20
    //
    // ==========================================
    // CASH-ONLY INVOICES
    // ==========================================
    //
    // Only invoices with:
    //
    // payment_method = CASH
    // payment_status = PAID
    //
    // are included.
    //
    // Card and cheque filters are not supported
    // by the new invoice history API.
    //
    // ==========================================
    // INVOICE OWNERSHIP
    // ==========================================
    //
    // The manager ID is resolved from the
    // authenticated JWT principal.
    //
    // The frontend cannot supply another
    // manager's user ID.
    //
    // Only invoices originally generated by
    // the authenticated Outlet Manager are
    // returned by OutletInvoiceService.
    //
    // No active work shift is required for
    // historical invoice viewing.
    //
    // ==========================================
    // RESPONSE INFORMATION
    // ==========================================
    //
    // managerUserId
    // managerName
    // fromDate
    // toDate
    // timeZone
    // generatedAt
    // invoiceNumber
    // page
    // size
    // totalElements
    // totalPages
    // hasPrevious
    // hasNext
    // invoices
    //
    // Each invoice header contains:
    //
    // - Sale ID.
    // - Formatted invoice number.
    // - Original receipt key.
    // - Outlet information.
    // - Original manager information.
    // - Recorded invoice amount.
    // - Payment method and status.
    // - Actual sale timestamp.
    // - Business date.
    // - Packaged item count.
    // - Serving item count.
    // - Packaged quantity.
    // - Serving quantity.
    // - Total sold quantity.
    //
    // ==========================================
    // READ-ONLY FUNCTIONALITY
    // ==========================================
    //
    // No new invoice creation.
    // No stock deductions.
    // No additional cash collection.
    // No change to original invoice totals.
    // ==========================================

    @PreAuthorize("hasRole('OUTLET_MANAGER')")
    @GetMapping("/invoices")
    public ResponseEntity<InvoiceHistoryResponse>
            invoiceHistory(

                    Principal principal,

                    @RequestParam(
                            name = "fromDate",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate fromDate,

                    @RequestParam(
                            name = "toDate",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate toDate,

                    @RequestParam(
                            name = "invoiceNumber",
                            required = false
                    )
                    String invoiceNumber,

                    @RequestParam(
                            name = "page",
                            required = false
                    )
                    Integer page,

                    @RequestParam(
                            name = "size",
                            required = false
                    )
                    Integer size
            ) {

        // Resolve the authenticated Outlet Manager.

        String email =
                authenticatedEmail(principal);

        // Retrieve original saved invoice history.
        //
        // Date validation, pagination validation,
        // invoice searching and ownership validation
        // are handled by the invoice service.

        InvoiceHistoryResponse result =
                invoiceService.getInvoiceHistory(

                        email,

                        fromDate,

                        toDate,

                        invoiceNumber,

                        page,

                        size
                );

        // Prevent caching of financial records.

        return noCacheResponse(result);
    }

    // ==========================================
    // 3B. NEW: GET INDIVIDUAL INVOICE DETAILS
    //
    // GET /api/outlet/pos/invoices/{saleId}
    //
    // Example:
    //
    // GET /api/outlet/pos/invoices/9
    //
    // Authorized role:
    //
    // OUTLET_MANAGER
    //
    // ==========================================
    // DATABASE SOURCES
    // ==========================================
    //
    // Original invoice header:
    //
    // public.outlet_pos_sales
    //
    // Original packaged products:
    //
    // public.outlet_pos_sale_items
    //
    // Original serving items:
    //
    // public.outlet_pos_serving_sale_items
    //
    // Outlet information:
    //
    // public.outlet_pos_locations
    //
    // Outlet Manager information:
    //
    // public.app_users
    //
    // ==========================================
    // PACKAGED PRODUCT DETAILS
    // ==========================================
    //
    // - Product ID.
    // - Original product name.
    // - Original product size.
    // - Original flavour.
    // - Purchased quantity.
    // - Original unit price.
    // - Original line total.
    //
    // Historical product_size values may
    // legitimately be NULL.
    //
    // Current product prices are never used
    // to recalculate historical invoices.
    //
    // ==========================================
    // SERVING ITEM DETAILS
    // ==========================================
    //
    // - Serving option ID.
    // - Original serving item name.
    // - Corn type.
    // - Original scoop count.
    // - Original flavours.
    // - Purchased serving quantity.
    // - Original unit price.
    // - Original line total.
    //
    // The original JSONB flavours column is
    // converted into a List<String> by the
    // OutletInvoiceRepository.
    //
    // ==========================================
    // FINANCIAL RECONCILIATION
    // ==========================================
    //
    // Response contains:
    //
    // invoice
    // packagedItems
    // servingItems
    // packagedSubtotal
    // servingSubtotal
    // calculatedTotal
    // recordedTotal
    // reconciliationDifference
    // packagedQuantity
    // servingQuantity
    // totalQuantity
    // lineTotalsMatch
    // totalsMatch
    // quantitiesMatch
    // reconciliationRequired
    // reconciliationMessage
    // timeZone
    // generatedAt
    //
    // The original recorded invoice amount
    // remains authoritative.
    //
    // Reconciliation information is provided
    // without modifying saved transactions.
    //
    // ==========================================
    // INVOICE ACCESS VALIDATION
    // ==========================================
    //
    // A valid sale ID alone is insufficient.
    //
    // The invoice must belong to the
    // authenticated Outlet Manager.
    //
    // Unauthorized or inaccessible invoices
    // return HTTP 404 from the invoice service.
    //
    // Invalid invoice IDs return HTTP 400.
    //
    // Authentication and role failures return
    // the appropriate HTTP 401 or HTTP 403.
    //
    // ==========================================
    // FRONTEND INTEGRATION
    // ==========================================
    //
    // Used by:
    //
    // outletInvoiceApi.js
    // useOutletInvoiceHistory.js
    // OutletInvoiceHistory.jsx
    // OutletInvoiceDetails.jsx
    // outletInvoicePdf.js
    //
    // The frontend retrieves saved data for:
    //
    // - View Invoice.
    // - Download Invoice PDF.
    // - Print Invoice.
    //
    // No new billing request is required
    // for these operations.
    //
    // ==========================================
    // NO FINANCIAL OR STOCK MODIFICATIONS
    // ==========================================
    //
    // Viewing a saved invoice does not:
    //
    // - Create another sale.
    // - Deduct freezer stock again.
    // - Deduct production batch stock again.
    // - Increase customer cash collections.
    // - Modify Admin Sales Monitoring totals.
    // - Modify Admin Cash Settlement records.
    // - Change the original payment status.
    // ==========================================

    @PreAuthorize("hasRole('OUTLET_MANAGER')")
    @GetMapping("/invoices/{saleId}")
    public ResponseEntity<InvoiceDetailsResponse>
            invoiceDetails(

                    Principal principal,

                    @PathVariable(
                            name = "saleId"
                    )
                    Long saleId
            ) {

        // Resolve the authenticated Outlet Manager.

        String email =
                authenticatedEmail(principal);

        // Retrieve the original saved invoice.
        //
        // The service validates the sale ID,
        // invoice ownership and saved financial
        // information.

        InvoiceDetailsResponse result =
                invoiceService.getInvoiceDetails(

                        email,

                        saleId
                );

        // Prevent caching of saved invoice details.

        return noCacheResponse(result);
    }

    // ==========================================
    // 4. EXISTING: CREATE RETAIL SALE
    //
    // POST /api/outlet/pos/sales
    //
    // Supports:
    //
    // A. Packaged ice cream.
    // B. Cones and waffle cups.
    // C. Combined retail invoices.
    //
    // The service retrieves and validates
    // current Admin-controlled retail prices.
    //
    // Packaged prices:
    //
    // public.outlet_pos_retail_prices
    //
    // Serving prices:
    //
    // public.outlet_pos_serving_options
    //
    // The service locks selected price rows
    // during the billing transaction.
    //
    // Original sale prices are saved in:
    //
    // public.outlet_pos_sale_items
    // public.outlet_pos_serving_sale_items
    //
    // Historical invoices remain unchanged.
    //
    // Existing CASH-only payment restriction,
    // receipt-key validation and production
    // batch deductions remain unchanged.
    //
    // No price change reason is required.
    //
    // ==========================================
    // ADMIN SALES MONITORING INTEGRATION
    // ==========================================
    //
    // A successful outlet retail sale is saved
    // in:
    //
    // public.outlet_pos_sales
    //
    // Required reporting fields:
    //
    // id
    // receipt_key
    // outlet_id
    // manager_user_id
    // total_amount
    // payment_method
    // payment_status
    // created_at
    //
    // Completed cash sales are recorded as:
    //
    // payment_method = CASH
    // payment_status = PAID
    //
    // created_at is generated by PostgreSQL
    // using clock_timestamp() in the updated
    // OutletPosService.java.
    //
    // All sale creation, stock deduction,
    // invoice item creation and batch movement
    // operations remain transactional.
    //
    // If the sale transaction fails, the
    // controller does not return a successful
    // HTTP 201 response.
    //
    // After successful transaction commit,
    // the following PostgreSQL views retrieve
    // the new outlet sale automatically:
    //
    // public.v_admin_sales_transactions
    //
    // public.v_admin_cash_collections
    //
    // public.v_admin_daily_sales
    //
    // public.v_admin_daily_cash_collections
    //
    // public.v_admin_outlet_sales_summary
    //
    // The Admin dashboard retrieves updated
    // financial information through its
    // separate Sales Monitoring API.
    //
    // Three-second polling is handled by
    // the Admin frontend.
    //
    // No direct Admin service injection.
    // No duplicate outlet cash records.
    // No additional database transaction.
    // No SSE event publishing at this stage.
    //
    // ==========================================
    // NEW INVOICE HISTORY INTEGRATION
    // ==========================================
    //
    // Once a new retail sale successfully commits,
    // its saved header and item information
    // automatically become available through:
    //
    // GET /api/outlet/pos/invoices
    //
    // GET /api/outlet/pos/invoices/{saleId}
    //
    // No additional invoice table is required.
    //
    // No additional invoice creation operation
    // is introduced here.
    //
    // Existing successful response status:
    //
    // HTTP 201 CREATED
    //
    // Existing response body is preserved.
    //
    // Successful invoice responses remain
    // marked as no-store to prevent caching.
    // ==========================================

    @PostMapping("/sales")
    public ResponseEntity<Map<String, Object>> createSale(
            Principal principal,
            @RequestBody OutletSaleRequest request
    ) {

        // Validate the authenticated account.

        String email =
                authenticatedEmail(principal);

        // Execute the existing transactional
        // outlet billing service.
        //
        // Successful new sales become visible
        // in the Admin reporting views after
        // the database transaction commits.
        //
        // Existing receipt-key retries do not
        // create additional sales.

        Map<String, Object> result =
                service.createSale(

                        email,

                        request
                );

        // Preserve the existing HTTP 201
        // status and response data structure.

        return ResponseEntity
                .status(HttpStatus.CREATED)

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(
                        "Pragma",
                        "no-cache"
                )

                .header(
                        "Expires",
                        "0"
                )

                .body(result);
    }

    // ==========================================
    // 5. EXISTING: TRANSFER FREEZER STOCK
    //
    // POST /api/outlet/pos/transfers
    //
    // FREEZER_2 -> FREEZER_1
    //
    // Existing request fields:
    //
    // sourceStockId
    // sourceBatchStockId
    // quantity
    //
    // Production batch traceability is
    // preserved by OutletPosService.
    //
    // No wholesale or retail price changes
    // occur during freezer stock transfers.
    //
    // ADMIN SALES MONITORING:
    //
    // Internal freezer stock transfers are
    // not financial sales transactions.
    //
    // Therefore, they must not increase:
    //
    // - Recorded outlet sales.
    // - Outlet cash collected.
    // - Total recorded sales.
    // - Total cash collections.
    // - Sales transaction counts.
    //
    // Existing stock transfer functionality
    // and response structure remain unchanged.
    // ==========================================

    @PostMapping("/transfers")
    public ResponseEntity<Map<String, Object>> transfer(
            Principal principal,
            @RequestBody OutletStockTransferRequest request
    ) {

        return ResponseEntity.ok(

                service.transferToSellingFreezer(

                        authenticatedEmail(principal),

                        request
                )
        );
    }
}