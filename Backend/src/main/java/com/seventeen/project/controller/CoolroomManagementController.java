package com.seventeen.project.controller;

import com.seventeen.project.service.CoolroomManagementService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/factory-manager/coolrooms")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class CoolroomManagementController {

    private final CoolroomManagementService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing CoolroomManagementService dependency
    // preserved.
    //
    // This controller provides existing read-only
    // Factory Manager coolroom operations.
    //
    // UPDATED RESPONSIBILITIES:
    //
    // FACTORY MANAGER:
    //
    // - Coolroom Management.
    // - Offer Banner Management.
    // - Factory delivery stock management.
    //
    // ADMIN:
    //
    // - Coolroom Stock Overview.
    // - Production batch registration.
    // - Manufactured product allocation.
    //
    // Operational Coolroom Management uses the
    // existing /api/admin/coolrooms endpoints.
    //
    // Those endpoints are now authorized for the
    // Factory Manager through SecurityConfig.java
    // and their corresponding controller.
    //
    // This controller remains read-only for
    // backward compatibility.
    // =====================================================

    public CoolroomManagementController(
            CoolroomManagementService service
    ) {

        this.service = service;
    }

    // =====================================================
    // AUTHENTICATED FACTORY MANAGER
    //
    // The authenticated email is retrieved from
    // the existing JWT authentication context.
    //
    // Manager identity must not be supplied by
    // the frontend request body.
    //
    // Existing authentication functionality
    // preserved without modification.
    //
    // This controller does not provide access to
    // the dedicated Admin Coolroom Stock Overview.
    // =====================================================

    private String requirePrincipal(
            Principal principal
    ) {

        if (
                principal == null ||

                principal.getName() == null ||

                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Factory Manager login required"
            );
        }

        return principal.getName();
    }

    // =====================================================
    // 1. GET ALL EXISTING COOLROOMS
    //
    // GET /api/factory-manager/coolrooms
    //
    // Retrieves:
    //
    // - Coolroom 1
    // - Coolroom 2
    // - Coolroom 3
    // - Other registered coolrooms
    //
    // Each coolroom includes:
    //
    // - Coolroom ID
    // - Coolroom name
    // - Total quantity
    // - Product variant count
    // - Batch count
    // - Available batch count
    //
    // Empty coolrooms are also included.
    //
    // No hardcoded coolroom list.
    //
    // Existing API endpoint and service method
    // are preserved for compatibility.
    //
    // IMPORTANT:
    //
    // The Factory Manager receives Coolroom
    // Management functionality through the
    // transferred management controller.
    //
    // The dedicated Coolroom Stock Overview
    // belongs to the Administrator.
    //
    // This endpoint remains available for
    // existing Factory Manager operational
    // dependencies.
    //
    // This endpoint does not create, update
    // or delete any coolroom.
    // =====================================================

    @GetMapping
    public List<Map<String, Object>> getCoolrooms(

            Principal principal

    ) {

        requirePrincipal(principal);

        return service.getCoolrooms();
    }

    // =====================================================
    // COOLROOM REGISTRATION AND MANAGEMENT
    //
    // UPDATED ROLE RESPONSIBILITY:
    //
    // Factory Manager now manages coolrooms.
    //
    // However, the existing operational
    // Coolroom Management endpoints are
    // retained under:
    //
    // /api/admin/coolrooms
    //
    // /api/admin/coolrooms/**
    //
    // The URL prefix is preserved to avoid
    // breaking existing frontend API requests.
    //
    // SecurityConfig.java authorizes these
    // management endpoints for FACTORY_MANAGER.
    //
    // The corresponding management controller
    // and service must also permit FACTORY_MANAGER.
    //
    // Do not restore the old POST endpoint:
    //
    // POST /api/factory-manager/coolrooms
    //
    // Maintaining a single management API avoids
    // duplicate coolroom creation workflows.
    //
    // Existing coolroom records remain unchanged
    // in PostgreSQL.
    // =====================================================

    // =====================================================
    // 2. GET SELECTED COOLROOM INVENTORY
    //
    // GET
    // /api/factory-manager/coolrooms/{coolroomId}/inventory
    //
    // Example:
    //
    // /api/factory-manager/coolrooms/1/inventory
    //
    // Retrieves actual database records:
    //
    // - Product ID
    // - Product name
    // - Product size
    // - Product flavour
    // - Production batch ID
    // - Production batch number
    // - Manufacturing date
    // - Expiry date
    // - Remaining quantity
    // - Stock status
    //
    // Original inventory response structure
    // and zero-quantity batch behavior remain
    // unchanged.
    //
    // Supports all existing registered coolrooms.
    //
    // Current inventory is retrieved from the
    // shared PostgreSQL database.
    //
    // Relevant database tables:
    //
    // public.coolrooms
    //
    // public.coolroom_batch_stock
    //
    // public.product_batches
    //
    // public.wholesale_products
    //
    // Products allocated by the Administrator
    // are stored in these same database tables.
    //
    // The Factory Manager can retrieve inventory
    // information for existing operational tasks.
    //
    // The dedicated overall Coolroom Stock
    // Overview remains Admin-only.
    //
    // No inventory quantities are modified
    // by this endpoint.
    //
    // Existing delivery stock operations remain
    // independent of this read-only endpoint.
    // =====================================================

    @GetMapping("/{coolroomId}/inventory")
    public List<Map<String, Object>>
            getCoolroomInventory(

                    Principal principal,

                    @PathVariable("coolroomId")
                    Long coolroomId

            ) {

        requirePrincipal(principal);

        return service.getCoolroomInventory(
                coolroomId
        );
    }

    // =====================================================
    // 3. GET EXISTING ICE CREAM PRODUCTS
    //
    // GET /api/factory-manager/coolrooms/products
    //
    // Product information is retrieved from:
    //
    // public.wholesale_products
    //
    // Existing products:
    //
    // - 1 Litre Ice Cream Tub
    // - 2 Litre Ice Cream Tub
    // - 4 Litre Ice Cream Bag
    // - 500ml Ice Cream Tub
    // - 80ml Ice Cream Cup
    // - Ice Packet
    // - Popsicle
    // - Yoghurt Drink
    //
    // Existing product sizes are retrieved
    // from PostgreSQL.
    //
    // Ice cream flavours:
    //
    // - Vanilla
    // - Chocolate
    // - Fruit & Nut
    //
    // Yoghurt Drink:
    //
    // - Yoghurt
    //
    // Existing product catalogue retrieval
    // remains available for read-only usage.
    //
    // Preserved for compatibility with other
    // existing Factory Manager functionality.
    //
    // This endpoint does not register new products,
    // create production batches or add stock.
    //
    // Existing selling prices are not modified.
    //
    // Admin remains responsible for wholesale,
    // retail and serving option price management.
    // =====================================================

    @GetMapping("/products")
    public List<Map<String, Object>> getProducts(

            Principal principal

    ) {

        requirePrincipal(principal);

        return service.getProducts();
    }

    // =====================================================
    // 4. GET EXISTING PRODUCTION BATCHES
    //
    // GET
    // /api/factory-manager/coolrooms/batches
    //
    // Query parameters:
    //
    // productId
    // flavour
    //
    // Example:
    //
    // /api/factory-manager/coolrooms/batches
    //     ?productId=4l-bag
    //     &flavour=Chocolate
    //
    // Retrieves existing production batches
    // belonging to the selected product and flavour.
    //
    // Batch numbers remain strings.
    //
    // Leading zeros are preserved.
    //
    // Example:
    //
    // 055
    // 056
    // 057
    // 058
    //
    // This remains a read-only batch retrieval
    // endpoint.
    //
    // Transferring Coolroom Management to the
    // Factory Manager does not transfer
    // Batch Number Management.
    //
    // The Factory Manager cannot use this
    // endpoint to register new batches or
    // allocate additional production stock.
    //
    // New production batches continue to be
    // registered by the Administrator through:
    //
    // AdminProductionController.java
    //
    // ProductionManagementService.java
    //
    // API:
    //
    // POST /api/admin/production/batches
    //
    // Existing batch retrieval method and
    // response structure preserved.
    // =====================================================

    @GetMapping("/batches")
    public List<Map<String, Object>>
            getProductionBatches(

                    Principal principal,

                    @RequestParam("productId")
                    String productId,

                    @RequestParam("flavour")
                    String flavour

            ) {

        requirePrincipal(principal);

        return service.getProductionBatches(

                productId,

                flavour
        );
    }

    // =====================================================
    // DIRECT FINISHED PRODUCT STOCK ADDITION
    //
    // The previous direct stock addition endpoint
    // remains removed:
    //
    // POST
    // /api/factory-manager/coolrooms/{coolroomId}/stock
    //
    // Removed controller method:
    //
    // addStock(...)
    //
    // IMPORTANT:
    //
    // Transferring Coolroom Management to the
    // Factory Manager does not transfer the
    // Administrator's production registration
    // and manufactured product allocation workflow.
    //
    // The following responsibilities remain
    // with the Administrator:
    //
    // 1. Register new production batches.
    //
    // 2. Enter new batch numbers.
    //
    // 3. Enter manufacturing dates.
    //
    // 4. Enter expiry dates.
    //
    // 5. Record manufactured product quantities.
    //
    // 6. Allocate manufactured stock to coolrooms.
    //
    // These operations remain handled by:
    //
    // AdminProductionController.java
    //
    // ProductionManagementService.java
    //
    // AdminProductAllocationController.java
    //
    // ProductAllocationService.java
    //
    // ADMIN PRODUCTION API:
    //
    // POST /api/admin/production/batches
    //
    // ADMIN ALLOCATION API:
    //
    // POST /api/admin/sorting/allocations
    //
    // The Administrator registers manufactured
    // batches before allocating products into
    // their destination coolrooms.
    //
    // ProductAllocationService deducts the
    // available unallocated production quantity
    // and increases the destination coolroom
    // stock within a single transaction.
    //
    // The Factory Manager's transferred operational
    // Coolroom Management functionality must
    // continue using its existing management
    // endpoints and transactional business rules.
    //
    // No new stock addition endpoint is
    // introduced by this controller.
    //
    // No existing stock quantities are deleted,
    // reset or overwritten.
    //
    // Existing Factory Manager delivery vehicle
    // stock transfer functionality remains
    // unchanged.
    // =====================================================

    // =====================================================
    // 5. GET HISTORICAL COOLROOM STOCK ADDITIONS
    //
    // GET /api/factory-manager/coolrooms/history
    //
    // Retrieves previously completed stock additions.
    //
    // Returns:
    //
    // - Addition ID
    // - Unique operation UUID
    // - Coolroom name
    // - Product name
    // - Product size
    // - Product flavour
    // - Batch number
    // - Previous quantity
    // - Added quantity
    // - Updated quantity
    // - Factory Manager name
    // - Date and time
    //
    // Existing historical stock addition records
    // are preserved for auditing and compatibility.
    //
    // Database:
    //
    // public.coolroom_stock_additions
    //
    // Existing operational history retrieval
    // remains available to the Factory Manager.
    //
    // Moving the dedicated Coolroom Stock Overview
    // to Admin does not delete or modify any
    // historical stock addition records.
    //
    // Existing vehicle replenishment history
    // remains separately available through:
    //
    // /api/factory-manager/delivery/transfers
    //
    // Admin allocation history remains separately
    // available through the Admin-authorized API:
    //
    // GET /api/admin/sorting/allocations
    //
    // This endpoint does not modify any stock
    // quantities or historical records.
    // =====================================================

    @GetMapping("/history")
    public List<Map<String, Object>>
            getStockAdditionHistory(

                    Principal principal

            ) {

        requirePrincipal(principal);

        return service.getStockAdditionHistory();
    }
}