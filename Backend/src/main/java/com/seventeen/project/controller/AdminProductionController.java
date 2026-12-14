
package com.seventeen.project.controller;

import com.seventeen.project.service.ProductionManagementService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/production")
@PreAuthorize("hasRole('ADMIN')")
public class AdminProductionController {

    private final ProductionManagementService service;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public AdminProductionController(
            ProductionManagementService service
    ) {

        this.service = service;
    }

    // =====================================================
    // VALIDATE ADMIN AUTHENTICATION
    //
    // Administrator identity is obtained from
    // the authenticated Spring Security principal.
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
    // GET /api/admin/production/products
    //
    // Uses existing wholesale product catalogue.
    //
    // No product prices are modified.
    // =====================================================

    @GetMapping("/products")
    public List<Map<String, Object>> products(

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.listProducts();
    }

    // =====================================================
    // NEW: GET LATEST REGISTERED BATCH NUMBER
    //
    // GET /api/admin/production/batches/latest
    //
    // Required query parameters:
    //
    // productId
    // flavour
    //
    // Example:
    //
    // productId = 4l-bag
    // flavour = Fruit & Nut
    //
    // Returns:
    //
    // found
    // productId
    // productName
    // flavour
    // batchId
    // previousBatchNumber
    // suggestedBatchNumber
    // manufacturingDate
    // expiryDate
    // manufacturedQuantity
    // unallocatedQuantity
    // createdAt
    // message
    //
    // Historical batches are included even if
    // their manufacturing dates, expiry dates
    // or quantities are missing.
    //
    // Previous batch number is displayed to help
    // Administrator enter the new batch number.
    //
    // Numeric batch numbers retain leading zeros.
    //
    // Example:
    //
    // 057 -> 058
    //
    // Batch number suggestions are not automatically
    // registered or reserved.
    //
    // No existing production stock is modified.
    // =====================================================

    @GetMapping("/batches/latest")
    public Map<String, Object> latestBatch(

            @RequestParam("productId")
            String productId,

            @RequestParam("flavour")
            String flavour,

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.getLatestBatch(

                productId,

                flavour
        );
    }

    // =====================================================
    // REGISTER NEW PRODUCTION BATCH
    //
    // POST /api/admin/production/batches
    //
    // Used by Batch Number Management.
    //
    // Required request fields:
    //
    // requestKey
    // productId
    // flavour
    // batchNumber
    // manufacturingDate
    // expiryDate
    // quantity
    //
    // Administrator manually enters the new
    // batch number after viewing the previous one.
    //
    // Initial unallocated quantity equals
    // newly manufactured quantity.
    //
    // No coolroom stock is increased here.
    //
    // Physical transfer is handled separately
    // through Product Allocation Management.
    // =====================================================

    @PostMapping("/batches")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createBatch(

            @RequestBody
            ProductionManagementService.CreateProductionBatchRequest request,

            Principal principal

    ) {

        String adminEmail =
                requireAdminEmail(principal);

        return service.createBatch(

                request,

                adminEmail
        );
    }

    // =====================================================
    // GET REGISTERED PRODUCTION BATCHES
    //
    // GET /api/admin/production/batches
    //
    // Optional filters:
    //
    // productId
    // flavour
    //
    // Includes historical batches.
    //
    // Existing incomplete batch information
    // is preserved without inventing quantities
    // or manufacturing and expiry dates.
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
    // GET INDIVIDUAL BATCH DETAILS
    //
    // GET /api/admin/production/batches/{id}
    //
    // Existing production batch information.
    // =====================================================

    @GetMapping("/batches/{id}")
    public Map<String, Object> batchDetails(

            @PathVariable("id")
            Long id,

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.getBatch(id);
    }

    // =====================================================
    // GET PRODUCTION SUMMARY
    //
    // GET /api/admin/production/summary
    //
    // Returns:
    //
    // totalBatches
    // registeredBatches
    // legacyBatches
    // totalManufacturedQuantity
    // totalAllocatedQuantity
    // totalUnallocatedQuantity
    // availableUnallocatedQuantity
    // fullyAllocatedBatches
    // partiallyAllocatedBatches
    // unallocatedBatches
    // expiredBatches
    // invalidQuantityBatches
    // todayProducedQuantity
    //
    // Existing production summary functionality
    // remains unchanged.
    // =====================================================

    @GetMapping("/summary")
    public Map<String, Object> summary(

            Principal principal

    ) {

        requireAdminEmail(principal);

        return service.getSummary();
    }
}
