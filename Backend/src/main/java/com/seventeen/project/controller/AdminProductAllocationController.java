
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
@RequestMapping("/api/admin/sorting")
@PreAuthorize("hasRole('ADMIN')")
public class AdminProductAllocationController {

    private final ProductAllocationService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Manual product allocation.
    //
    // Existing API base path preserved:
    //
    // /api/admin/sorting
    //
    // Batch registration is handled separately by:
    //
    // AdminProductionController.java
    // ProductionManagementService.java
    // =====================================================

    public AdminProductAllocationController(
            ProductAllocationService service
    ) {
        this.service = service;
    }

    // =====================================================
    // VALIDATE ADMIN AUTHENTICATION
    //
    // Existing ADMIN authorization preserved.
    // =====================================================

    private String requireAdminEmail(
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

        return principal.getName();
    }

    // =====================================================
    // GET AVAILABLE PRODUCTS AND FLAVOURS
    //
    // GET /api/admin/sorting/products
    //
    // Uses existing wholesale product catalogue.
    //
    // Returns:
    //
    // productId
    // productName
    // flavour
    //
    // Product and flavour selections are used
    // to load matching available production batches.
    // =====================================================

    @GetMapping("/products")
    public List<Map<String, Object>> products(
            Principal principal
    ) {

        requireAdminEmail(principal);

        return service.listProducts();
    }

    // =====================================================
    // GET AVAILABLE PRODUCTION BATCHES
    //
    // GET /api/admin/sorting/batches
    //
    // Optional filters:
    //
    // productId
    // flavour
    //
    // Example:
    //
    // GET /api/admin/sorting/batches
    //     ?productId=4l-bag
    //     &flavour=Fruit%20%26%20Nut
    //
    // Production batches are registered separately
    // through Batch Number Management.
    //
    // Returns:
    //
    // batchId
    // batchNumber
    // productId
    // productName
    // flavour
    // manufacturingDate
    // expiryDate
    // manufacturedQuantity
    // unallocatedQuantity
    // availableQuantity
    //
    // Manufacturing and expiry dates are retrieved
    // from the database, not entered again here.
    //
    // Only valid batches with positive remaining
    // unallocated stock are returned.
    //
    // Existing optional filters are preserved.
    // =====================================================

    @GetMapping("/batches")
    public List<Map<String, Object>> batches(

            @RequestParam(
                    name = "productId",
                    required = false
            )
            String productId,

            @RequestParam(
                    name = "flavour",
                    required = false
            )
            String flavour,

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.listBatches(
                productId,
                flavour
        );
    }

    // =====================================================
    // GET REGISTERED ACTIVE COOLROOMS
    //
    // GET /api/admin/sorting/coolrooms
    //
    // Returns:
    //
    // coolroomId
    // coolroomName
    // totalQuantity
    //
    // Uses existing PostgreSQL coolroom records.
    //
    // Only active coolrooms are available as
    // destinations for new product allocations.
    // =====================================================

    @GetMapping("/coolrooms")
    public List<Map<String, Object>> coolrooms(
            Principal principal
    ) {

        requireAdminEmail(principal);

        return service.listCoolrooms();
    }

    // =====================================================
    // CONFIRM MANUAL PRODUCT ALLOCATION
    //
    // POST /api/admin/sorting/allocations
    //
    // Administrator selects:
    //
    // 1. Product type.
    // 2. Product flavour.
    // 3. Existing production batch.
    // 4. Quantity to transfer.
    // 5. Destination coolroom.
    //
    // Products are physically transferred by
    // employees into the selected coolroom.
    //
    // Administrator confirms the completed
    // physical transfer through the webpage.
    //
    // REQUEST BODY:
    //
    // requestKey
    // batchId
    // productId
    // flavour
    // quantity
    // coolroomId
    // physicallyConfirmed
    //
    // No new batch number is generated here.
    //
    // No manufacturing or expiry date is entered.
    //
    // Database operations:
    //
    // 1. Deduct unallocated production quantity.
    // 2. Increase destination coolroom stock.
    // 3. Record completed allocation history.
    //
    // All operations are performed in a single
    // database transaction by the service.
    //
    // Existing /jobs compatibility alias retained.
    // =====================================================

    @PostMapping({
            "/allocations",
            "/jobs"
    })
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createAllocation(

            @RequestBody
            ProductAllocationService.CreateAllocationRequest request,

            Principal principal

    ) {

        String adminEmail =
                requireAdminEmail(principal);

        return service.createAllocation(
                request,
                adminEmail
        );
    }

    // =====================================================
    // GET MANUAL PRODUCT ALLOCATION HISTORY
    //
    // GET /api/admin/sorting/allocations
    //
    // Displays completed physical transfers:
    //
    // Product
    // Flavour
    // Batch number
    // Allocated quantity
    // Destination coolroom
    // Administrator
    // Allocation date and time
    // Remaining quantity after transfer
    //
    // Latest 200 allocation records.
    //
    // Existing /jobs and /history compatibility
    // endpoints are preserved.
    // =====================================================

    @GetMapping({
            "/allocations",
            "/jobs",
            "/history"
    })
    public List<Map<String, Object>> allocations(
            Principal principal
    ) {

        requireAdminEmail(principal);

        return service.listAllocations();
    }

    // =====================================================
    // GET CURRENT COOLROOM STOCK
    //
    // GET /api/admin/sorting/stock
    //
    // Optional filter:
    //
    // coolroomId
    //
    // Example:
    //
    // GET /api/admin/sorting/stock?coolroomId=2
    //
    // Returns actual current inventory stored in:
    //
    // public.coolroom_batch_stock
    //
    // Includes:
    //
    // stockId
    // coolroomId
    // coolroomName
    // batchId
    // batchNumber
    // productId
    // productName
    // flavour
    // manufacturingDate
    // expiryDate
    // quantity
    // expired
    //
    // Same production batch may exist in
    // multiple coolrooms.
    //
    // Each coolroom displays its own current
    // physical inventory quantity.
    //
    // Existing delivery and outlet stock transfers
    // are reflected when the stock is refreshed,
    // provided those operations update the same
    // coolroom_batch_stock table.
    //
    // No inventory modifications occur here.
    // =====================================================

    @GetMapping("/stock")
    public List<Map<String, Object>> stock(

            @RequestParam(
                    name = "coolroomId",
                    required = false
            )
            Long coolroomId,

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.listCoolroomStock(
                coolroomId
        );
    }
}
