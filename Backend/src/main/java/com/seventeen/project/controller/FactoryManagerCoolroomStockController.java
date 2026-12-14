package com.seventeen.project.controller;

import com.seventeen.project.service.ProductAllocationService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/coolroom-stock")
@PreAuthorize("hasRole('ADMIN')")
public class FactoryManagerCoolroomStockController {

    private final ProductAllocationService service;

    // =====================================================
    // UPDATED ROLE RESPONSIBILITY
    //
    // Coolroom Stock Overview is now available
    // exclusively to the Administrator through
    // this controller.
    //
    // Previous authorized role:
    //
    // FACTORY_MANAGER
    //
    // New authorized role:
    //
    // ADMIN
    //
    // Previous API:
    //
    // /api/factory-manager/coolroom-stock
    //
    // New API:
    //
    // /api/admin/coolroom-stock
    //
    // Existing controller class name and filename
    // are intentionally preserved to avoid
    // unnecessary changes to other files.
    //
    // =====================================================
    // RESPONSIBILITY DISTRIBUTION
    // =====================================================
    //
    // ADMINISTRATOR:
    //
    // - Production batch registration.
    // - Finished product allocation.
    // - Read-only Coolroom Stock Overview.
    // - View current coolroom quantities.
    // - View production batch information.
    // - View expired and non-expired stock.
    //
    // FACTORY MANAGER:
    //
    // - Coolroom Management.
    // - Create new empty coolrooms.
    // - Transfer stock when removing coolrooms.
    // - Deactivate empty coolrooms.
    // - View coolroom transfer history.
    // - View coolroom removal history.
    // - Delivery vehicle stock replenishment.
    // - Offer Banner Management.
    //
    // Existing production and inventory
    // business rules remain unchanged.
    // =====================================================

    // =====================================================
    // CONSTRUCTOR
    //
    // Reuse the existing read-only stock methods
    // from ProductAllocationService.java.
    //
    // Both Administrator and Factory Manager
    // continue to use the same inventory database.
    //
    // Existing database tables:
    //
    // public.coolrooms
    //
    // public.coolroom_batch_stock
    //
    // public.product_batches
    //
    // public.wholesale_products
    //
    // Factory Manager coolroom management is
    // handled separately by:
    //
    // AdminCoolroomManagementController.java
    //
    // AdminCoolroomManagementService.java
    //
    // Their existing class names are preserved,
    // but their authorized role is FACTORY_MANAGER.
    //
    // This controller does not create, remove,
    // relocate or independently modify
    // coolroom stock.
    // =====================================================

    public FactoryManagerCoolroomStockController(
            ProductAllocationService service
    ) {

        this.service = service;
    }

    // =====================================================
    // UPDATED: VALIDATE ADMINISTRATOR AUTHENTICATION
    //
    // Existing JWT authentication preserved.
    //
    // Administrator identity is obtained from
    // the authenticated Spring Security principal.
    //
    // Role authorization is enforced through:
    //
    // 1. SecurityConfig.java
    //
    // 2. @PreAuthorize("hasRole('ADMIN')")
    //
    // No Administrator identity is accepted from
    // frontend request parameters or request bodies.
    //
    // Factory Manager accounts cannot access
    // this dedicated Administrator overview API.
    //
    // Existing Factory Manager coolroom management
    // and delivery stock APIs remain independent.
    // =====================================================

    private void requireAdminAuthentication(
            Principal principal
    ) {

        if (
                principal == null ||

                principal.getName() == null ||

                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Administrator authentication required."
            );
        }
    }

    // =====================================================
    // 1. GET REGISTERED ACTIVE COOLROOMS
    //
    // UPDATED ENDPOINT:
    //
    // GET /api/admin/coolroom-stock/coolrooms
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Uses the existing method:
    //
    // ProductAllocationService.listCoolrooms()
    //
    // The existing service retrieves active
    // coolrooms dynamically from:
    //
    // public.coolrooms
    //
    // Database condition:
    //
    // c.active = TRUE
    //
    // =====================================================
    // FACTORY MANAGER COOLROOM CREATION
    // =====================================================
    //
    // When the Factory Manager creates a new
    // coolroom, it becomes available in this
    // response after the Administrator refreshes
    // the Coolroom Stock Overview.
    //
    // Newly created empty coolrooms are included
    // with a total quantity of zero according to
    // the existing service behavior.
    //
    // =====================================================
    // FACTORY MANAGER COOLROOM REMOVAL
    // =====================================================
    //
    // When the Factory Manager removes a coolroom,
    // its database record is preserved using
    // soft deletion:
    //
    // active = FALSE
    //
    // deactivated_at
    //
    // deactivated_by
    //
    // The removed coolroom is excluded from
    // the active coolroom list according to
    // the existing service behavior.
    //
    // Historical database records remain preserved.
    //
    // =====================================================
    // FACTORY MANAGER STOCK RELOCATION
    // =====================================================
    //
    // When stock is physically relocated from
    // one coolroom to another during removal,
    // the destination room's updated quantity
    // is retrieved from the shared inventory table.
    //
    // No duplicate inventory records are created
    // by this read-only endpoint.
    //
    // =====================================================
    // EXISTING RESPONSE FIELDS
    // =====================================================
    //
    // coolroomId
    //
    // coolroomName
    //
    // totalQuantity
    //
    // Any additional response fields provided
    // by ProductAllocationService are passed
    // through unchanged.
    //
    // No hardcoded coolroom IDs.
    //
    // No inventory modifications.
    //
    // No production batch modifications.
    //
    // No changes to existing service queries.
    // =====================================================

    @GetMapping("/coolrooms")
    public List<Map<String, Object>> coolrooms(

            Principal principal

    ) {

        requireAdminAuthentication(
                principal
        );

        return service.listCoolrooms();
    }

    // =====================================================
    // 2. GET CURRENT COOLROOM STOCK
    //
    // UPDATED ENDPOINT:
    //
    // GET /api/admin/coolroom-stock
    //
    // Authorized role:
    //
    // ADMIN
    //
    // Optional query parameter:
    //
    // coolroomId
    //
    // =====================================================
    // EXAMPLE 1: GET ALL COOLROOM STOCK
    // =====================================================
    //
    // GET /api/admin/coolroom-stock
    //
    // Returns current coolroom stock records
    // according to the existing shared
    // stock service.
    //
    // =====================================================
    // EXAMPLE 2: GET SELECTED COOLROOM STOCK
    // =====================================================
    //
    // GET /api/admin/coolroom-stock?coolroomId=2
    //
    // Returns current stock for the selected
    // coolroom.
    //
    // Uses the existing service method:
    //
    // ProductAllocationService.listCoolroomStock(
    //     coolroomId
    // )
    //
    // =====================================================
    // EXISTING DATABASE INTEGRATION
    // =====================================================
    //
    // Current stock quantities are retrieved from:
    //
    // public.coolroom_batch_stock
    //
    // Production batch details are retrieved from:
    //
    // public.product_batches
    //
    // Product information is retrieved from:
    //
    // public.wholesale_products
    //
    // Coolroom information is retrieved from:
    //
    // public.coolrooms
    //
    // No database table or column changes
    // are required for this controller update.
    //
    // =====================================================
    // FACTORY MANAGER COOLROOM MANAGEMENT
    // =====================================================
    //
    // When the Factory Manager creates a coolroom:
    //
    // - The new coolroom becomes available
    //   in the Administrator's coolroom list.
    //
    // - Initially, it contains zero stock.
    //
    // - Products become visible after allocation.
    //
    // When the Factory Manager relocates stock
    // during a coolroom removal:
    //
    // - Source coolroom quantity decreases.
    //
    // - Destination coolroom quantity increases.
    //
    // - Existing production batch IDs are preserved.
    //
    // - Existing batch numbers are preserved.
    //
    // - Existing manufacturing dates are preserved.
    //
    // - Existing expiry dates are preserved.
    //
    // When the Factory Manager removes a coolroom:
    //
    // - Remaining stock must first be accounted
    //   for through the existing transactional
    //   coolroom removal operation.
    //
    // - The coolroom is deactivated instead of
    //   permanently deleting its database record.
    //
    // - The active inventory view excludes
    //   removed coolrooms according to the
    //   existing service behavior.
    //
    // =====================================================
    // ADMIN PRODUCTION AND ALLOCATION INTEGRATION
    // =====================================================
    //
    // Existing Administrator production batch
    // registration remains unchanged.
    //
    // Existing Administrator finished product
    // allocation remains unchanged.
    //
    // When the Administrator allocates products:
    //
    // - Existing production batch information
    //   is used.
    //
    // - Destination coolroom quantity increases.
    //
    // - Updated quantities become visible
    //   after refreshing the overview.
    //
    // This controller does not allocate products.
    //
    // Existing allocation operations remain
    // handled separately by:
    //
    // AdminProductAllocationController.java
    //
    // ProductAllocationService.java
    //
    // Existing allocation API:
    //
    // /api/admin/sorting/**
    //
    // =====================================================
    // FACTORY MANAGER DELIVERY INTEGRATION
    // =====================================================
    //
    // Existing Factory Manager delivery vehicle
    // replenishment functionality remains unchanged.
    //
    // When products are transferred from a
    // coolroom to a delivery vehicle, the
    // remaining coolroom quantity is reflected
    // in the Administrator's overview after
    // refreshing.
    //
    // Delivery operations remain handled by:
    //
    // FactoryDeliveryStockController.java
    //
    // FactoryDeliveryStockService.java
    //
    // Existing Factory Manager delivery API:
    //
    // /api/factory-manager/delivery/**
    //
    // The Factory Manager retains permission
    // to retrieve coolroom stock required
    // for vehicle replenishment through:
    //
    // GET
    // /api/factory-manager/delivery/coolroom-stock
    //
    // Moving the dedicated Coolroom Stock
    // Overview does not remove this independent
    // delivery stock functionality.
    //
    // =====================================================
    // EXISTING RESPONSE FIELDS
    // =====================================================
    //
    // stockId
    //
    // coolroomId
    //
    // coolroomName
    //
    // batchId
    //
    // batchNumber
    //
    // productId
    //
    // productName
    //
    // flavour
    //
    // manufacturingDate
    //
    // expiryDate
    //
    // quantity
    //
    // expired
    //
    // Additional fields returned by the existing
    // ProductAllocationService are preserved.
    //
    // Expired stock remains visible for monitoring
    // according to the existing service behavior.
    //
    // Existing historical batches with missing
    // dates are not automatically assigned
    // new dates.
    //
    // Existing stock status calculations remain
    // inside ProductAllocationService.
    //
    // =====================================================
    // READ-ONLY ADMINISTRATOR ACCESS
    // =====================================================
    //
    // This controller cannot be used to:
    //
    // - Create new coolrooms.
    //
    // - Delete or deactivate coolrooms.
    //
    // - Relocate stock between coolrooms.
    //
    // - Register new production batches.
    //
    // - Modify production batch numbers.
    //
    // - Modify manufacturing dates.
    //
    // - Modify expiry dates.
    //
    // - Add finished products directly.
    //
    // - Modify manufactured quantities.
    //
    // - Modify unallocated production quantities.
    //
    // - Modify delivery vehicle inventory.
    //
    // Only GET requests are exposed.
    //
    // Existing service methods and response
    // structures remain unchanged.
    //
    // Factory Manager management and delivery
    // stock operations remain independent.
    // =====================================================

    @GetMapping
    public List<Map<String, Object>> stock(

            @RequestParam(
                    name = "coolroomId",
                    required = false
            )
            Long coolroomId,

            Principal principal

    ) {

        requireAdminAuthentication(
                principal
        );

        return service.listCoolroomStock(
                coolroomId
        );
    }
}