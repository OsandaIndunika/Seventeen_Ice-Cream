package com.seventeen.project.controller;

import com.seventeen.project.dto.AdminCustomerPurchaseDto.DashboardResponse;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.PurchaseDetails;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.ShopPurchaseDetails;
import com.seventeen.project.dto.AdminCustomerPurchaseDto.ShopSummary;

import com.seventeen.project.service.AdminCustomerPurchaseService;

import java.time.LocalDate;

import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController

@RequestMapping(
    "/api/admin/customer-purchases"
)

@PreAuthorize("hasRole('ADMIN')")
public class AdminCustomerPurchaseController {

    private final AdminCustomerPurchaseService service;

    public AdminCustomerPurchaseController(
        AdminCustomerPurchaseService service
    ) {

        this.service = service;
    }

    // =====================================================
    // ADMIN CUSTOMER PURCHASE DASHBOARD
    //
    // GET /api/admin/customer-purchases
    //
    // GET /api/admin/customer-purchases/dashboard
    //
    // Optional filters:
    // source=ALL
    // source=WHOLESALE
    // source=SALES_MANAGER
    // search=Shop name
    // from=2026-12-01
    // to=2026-12-31
    // =====================================================

    @GetMapping({
        "",
        "/dashboard"
    })
    public DashboardResponse getDashboard(

        @RequestParam(
            name = "source",
            defaultValue = "ALL"
        )
        String source,

        @RequestParam(
            name = "search",
            required = false
        )
        String search,

        @RequestParam(
            name = "from",
            required = false
        )
        @DateTimeFormat(
            iso = DateTimeFormat.ISO.DATE
        )
        LocalDate from,

        @RequestParam(
            name = "to",
            required = false
        )
        @DateTimeFormat(
            iso = DateTimeFormat.ISO.DATE
        )
        LocalDate to

    ) {

        return service.getDashboard(

            source,

            search,

            from,

            to
        );
    }

    // =====================================================
    // CUSTOMER SHOP LIST
    //
    // GET /api/admin/customer-purchases/shops
    // =====================================================

    @GetMapping("/shops")
    public List<ShopSummary> getShops(

        @RequestParam(
            name = "source",
            defaultValue = "ALL"
        )
        String source,

        @RequestParam(
            name = "search",
            required = false
        )
        String search,

        @RequestParam(
            name = "from",
            required = false
        )
        @DateTimeFormat(
            iso = DateTimeFormat.ISO.DATE
        )
        LocalDate from,

        @RequestParam(
            name = "to",
            required = false
        )
        @DateTimeFormat(
            iso = DateTimeFormat.ISO.DATE
        )
        LocalDate to

    ) {

        return service

            .getDashboard(

                source,

                search,

                from,

                to
            )

            .shops();
    }

    // =====================================================
    // VIEW COMPLETE CUSTOMER SHOP PURCHASE HISTORY
    //
    // GET /api/admin/customer-purchases/shops/
    //     {source}/{shopKey}
    //
    // Alternative:
    //
    // GET /api/admin/customer-purchases/shops/
    //     {source}/{shopKey}/purchases
    //
    // Returns:
    // - Shop information.
    // - All saved purchases for the shop.
    // - Original purchased products.
    // - Historical batch allocations.
    // =====================================================

    @GetMapping({

        "/shops/{source}/{shopKey}",

        "/shops/{source}/{shopKey}/purchases"
    })
    public ShopPurchaseDetails getShopPurchases(

        @PathVariable("source")
        String source,

        @PathVariable("shopKey")
        String shopKey

    ) {

        return service.getShopPurchases(

            source,

            shopKey
        );
    }

    // =====================================================
    // VIEW INDIVIDUAL PURCHASE
    //
    // GET /api/admin/customer-purchases/
    //     WHOLESALE/19
    //
    // GET /api/admin/customer-purchases/
    //     SALES_MANAGER/24
    //
    // No new purchase is created.
    // No stock deduction occurs.
    // No payment records are modified.
    // =====================================================

    @GetMapping({

        "/{source}/{purchaseId}",

        "/purchases/{source}/{purchaseId}"
    })
    public PurchaseDetails getPurchaseDetails(

        @PathVariable("source")
        String source,

        @PathVariable("purchaseId")
        long purchaseId

    ) {

        return service.getPurchaseDetails(

            source,

            purchaseId
        );
    }
}