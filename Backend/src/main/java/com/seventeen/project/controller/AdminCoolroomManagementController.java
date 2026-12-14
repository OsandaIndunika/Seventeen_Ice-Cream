package com.seventeen.project.controller;

import com.seventeen.project.service.AdminCoolroomManagementService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/coolrooms")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class AdminCoolroomManagementController {

    private final AdminCoolroomManagementService service;

    // =====================================================
    // UPDATED ROLE RESPONSIBILITY
    //
    // Coolroom Management has been transferred from
    // the Admin Dashboard to the Factory Manager Dashboard.
    //
    // Only the FACTORY_MANAGER role is authorized
    // to access this management controller.
    //
    // EXISTING FUNCTIONALITY PRESERVED:
    //
    // - View registered active coolrooms.
    // - Create new empty coolrooms.
    // - Preview coolroom removal.
    // - Transfer stock between coolrooms.
    // - Remove coolrooms after stock transfer.
    // - View stock transfer history.
    // - View coolroom removal history.
    //
    // Existing API paths are intentionally preserved:
    //
    // /api/admin/coolrooms
    //
    // This prevents changes to existing frontend
    // API requests and service integrations.
    //
    // The URL prefix does not determine authorization.
    //
    // SecurityConfig.java and @PreAuthorize now
    // restrict access to FACTORY_MANAGER.
    //
    // Admin retains:
    //
    // - Read-only Coolroom Stock Overview.
    // - Production Batch Number Management.
    // - Manufactured Product Allocation.
    //
    // No database tables or stock quantities are
    // modified by this authorization change.
    // =====================================================

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing service dependency preserved.
    //
    // No service class renaming is required.
    // =====================================================

    public AdminCoolroomManagementController(
            AdminCoolroomManagementService service
    ) {

        this.service = service;
    }

    // =====================================================
    // UPDATED: VALIDATE AUTHENTICATED FACTORY MANAGER
    //
    // Factory Manager identity is obtained from the
    // authenticated JWT principal.
    //
    // The frontend cannot supply the identity of
    // another Factory Manager.
    //
    // Role authorization is enforced through:
    //
    // 1. SecurityConfig.java
    //
    // 2. @PreAuthorize("hasRole('FACTORY_MANAGER')")
    //
    // The authenticated email is passed to the
    // existing service for account validation
    // and operation auditing.
    // =====================================================

    private String requireFactoryManagerEmail(
            Principal principal
    ) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Factory Manager authentication required."
            );
        }

        return principal.getName();
    }

    // =====================================================
    // 1. GET REGISTERED ACTIVE COOLROOMS
    //
    // GET /api/admin/coolrooms
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Returns:
    //
    // coolroomId
    // coolroomCode
    // coolroomName
    // description
    // active
    // totalQuantity
    // batchCount
    // productCount
    // createdAt
    // updatedAt
    //
    // Empty active coolrooms are included.
    // Deactivated coolrooms are excluded.
    //
    // Existing service method and response
    // structure remain unchanged.
    //
    // This endpoint is used by the transferred
    // Factory Manager Coolroom Management panel.
    //
    // Admin's dedicated Coolroom Stock Overview
    // uses its own read-only reporting endpoint.
    // =====================================================

    @GetMapping
    public List<Map<String, Object>> getCoolrooms(

            Principal principal

    ) {

        requireFactoryManagerEmail(principal);

        return service.listCoolrooms();
    }

    // =====================================================
    // 2. CREATE NEW EMPTY COOLROOM
    //
    // POST /api/admin/coolrooms
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Example request:
    //
    // {
    //     "coolroomName": "Coolroom 4",
    //     "description": "Additional factory storage"
    // }
    //
    // Coolroom code is generated automatically.
    //
    // New coolroom is initially empty and active.
    //
    // No production batches or stock records
    // are created by this operation.
    //
    // The authenticated Factory Manager's email
    // is passed to the existing service method.
    //
    // Existing request DTO remains unchanged.
    //
    // Production batch registration and finished
    // product allocation remain Admin responsibilities.
    // =====================================================

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createCoolroom(

            @RequestBody
            AdminCoolroomManagementService.CreateCoolroomRequest
                    request,

            Principal principal

    ) {

        String factoryManagerEmail =
                requireFactoryManagerEmail(principal);

        return service.createCoolroom(

                request,

                factoryManagerEmail
        );
    }

    // =====================================================
    // 3. GET COOLROOM REMOVAL PREVIEW
    //
    // GET /api/admin/coolrooms/{id}/removal-preview
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Retrieves:
    //
    // - Source coolroom details.
    //
    // - Current total stock.
    //
    // - Individual production batch stock.
    //
    // - Manufacturing and expiry dates.
    //
    // - Available destination coolrooms.
    //
    // - Whether the coolroom is empty.
    //
    // Does not modify database stock.
    //
    // Preview quantities must be validated again
    // when confirming the removal operation.
    //
    // Existing removal preview functionality
    // and response structure remain unchanged.
    // =====================================================

    @GetMapping("/{coolroomId}/removal-preview")
    public Map<String, Object> getRemovalPreview(

            @PathVariable("coolroomId")
            Long coolroomId,

            Principal principal

    ) {

        requireFactoryManagerEmail(principal);

        return service.getRemovalPreview(
                coolroomId
        );
    }

    // =====================================================
    // 4. TRANSFER STOCK AND REMOVE COOLROOM
    //
    // POST /api/admin/coolrooms/{id}/remove
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Required request fields:
    //
    // operationKey
    // physicallyConfirmed
    // transfers
    //
    // Each transfer contains:
    //
    // batchId
    // destinationCoolroomId
    // quantity
    //
    // An empty transfers array is allowed only
    // when the source coolroom contains zero stock.
    //
    // All database operations remain transactional
    // through AdminCoolroomManagementService.
    //
    // Source coolroom is deactivated only after
    // every remaining product has been transferred.
    //
    // Historical records are preserved.
    //
    // The authenticated Factory Manager's email
    // is passed to the existing service method
    // for authorization and operation auditing.
    //
    // EXISTING STOCK SAFETY RULES PRESERVED:
    //
    // - Physical stock transfer confirmation.
    //
    // - Source and destination validation.
    //
    // - Production batch preservation.
    //
    // - Quantity validation.
    //
    // - Duplicate operation protection.
    //
    // - Transactional stock transfer.
    //
    // - Coolroom deactivation.
    //
    // No new stock is manufactured or allocated
    // by this operation.
    //
    // Existing production batch management and
    // product allocation remain under Admin.
    // =====================================================

    @PostMapping("/{coolroomId}/remove")
    public Map<String, Object> removeCoolroom(

            @PathVariable("coolroomId")
            Long coolroomId,

            @RequestBody
            AdminCoolroomManagementService.RemoveCoolroomRequest
                    request,

            Principal principal

    ) {

        String factoryManagerEmail =
                requireFactoryManagerEmail(principal);

        return service.removeCoolroom(

                coolroomId,

                request,

                factoryManagerEmail
        );
    }

    // =====================================================
    // 5. GET COOLROOM STOCK TRANSFER HISTORY
    //
    // GET /api/admin/coolrooms/transfers
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Includes:
    //
    // - Source coolroom.
    //
    // - Destination coolroom.
    //
    // - Product.
    //
    // - Flavour.
    //
    // - Batch number.
    //
    // - Manufacturing date.
    //
    // - Expiry date.
    //
    // - Transferred quantity.
    //
    // - User who performed the transfer.
    //
    // - Transfer date and time.
    //
    // Includes historical inactive coolrooms.
    //
    // Historical Administrator operation records
    // must remain unchanged.
    //
    // New operations are performed by the
    // authenticated Factory Manager.
    //
    // Existing service response fields are preserved
    // for backward compatibility.
    //
    // This endpoint does not modify inventory
    // quantities or historical transfer records.
    // =====================================================

    @GetMapping("/transfers")
    public List<Map<String, Object>> getTransferHistory(

            Principal principal

    ) {

        requireFactoryManagerEmail(principal);

        return service.getTransferHistory();
    }

    // =====================================================
    // 6. GET COOLROOM REMOVAL HISTORY
    //
    // GET /api/admin/coolrooms/removal-history
    //
    // AUTHORIZED ROLE:
    //
    // FACTORY_MANAGER
    //
    // Includes empty and previously stocked
    // coolrooms that have been removed.
    //
    // Existing historical removal records
    // remain available.
    //
    // Records created by previous Administrators
    // are not deleted, overwritten or reassigned.
    //
    // New removal operations are performed by
    // the authenticated Factory Manager.
    //
    // Existing database records, service method
    // and response structure remain unchanged.
    //
    // This endpoint is read-only.
    // =====================================================

    @GetMapping("/removal-history")
    public List<Map<String, Object>> getRemovalHistory(

            Principal principal

    ) {

        requireFactoryManagerEmail(principal);

        return service.getRemovalHistory();
    }
}