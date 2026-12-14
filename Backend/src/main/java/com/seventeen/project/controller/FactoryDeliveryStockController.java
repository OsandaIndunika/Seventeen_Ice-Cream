
package com.seventeen.project.controller;

import com.seventeen.project.service.FactoryDeliveryStockService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/factory-manager/delivery")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class FactoryDeliveryStockController {

    private final FactoryDeliveryStockService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public FactoryDeliveryStockController(
            FactoryDeliveryStockService service
    ) {

        this.service = service;
    }

    // =====================================================
    // GET EXISTING DELIVERY VEHICLES
    //
    // GET /api/factory-manager/delivery/vehicles
    //
    // Returns both existing delivery vehicles:
    //
    // LA-2398
    // LA-2099
    //
    // Uses the original delivery_vehicles table
    // through FactoryDeliveryStockService.
    //
    // Does not:
    //
    // - Create new delivery vehicles.
    // - Reset existing vehicle stock.
    // - Change vehicle status.
    // - Modify GPS information.
    // - Modify delivery person vehicle selections.
    //
    // Factory Manager does not need to select
    // a vehicle as a Delivery Person.
    //
    // Existing functionality preserved.
    // =====================================================

    @GetMapping("/vehicles")
    public List<Map<String, Object>> vehicles() {

        return service.vehicles();
    }

    // =====================================================
    // GET ORIGINAL VEHICLE STOCK BY PRODUCTION BATCH
    //
    // GET /api/factory-manager/delivery/inventory
    //
    // CORRECT DATABASE TABLES:
    //
    // public.delivery_vehicles
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // public.product_batches
    //
    // public.wholesale_products
    //
    // DATABASE RELATIONSHIPS:
    //
    // delivery_vehicles.id
    //     =
    // vehicle_stock.vehicle_id
    //
    // vehicle_stock.id
    //     =
    // vehicle_batch_stock.vehicle_stock_id
    //
    // vehicle_batch_stock.batch_id
    //     =
    // product_batches.id
    //
    // IMPORTANT:
    //
    // The redundant delivery_vehicle_batch_stock
    // table is no longer used.
    //
    // Retrieves existing vehicle inventory,
    // including the original production batches.
    //
    // Response includes:
    //
    // - stockId
    // - vehicleStockId
    // - vehicleBatchStockId
    // - vehicleId
    // - vehicleNumber
    // - productId
    // - productName
    // - size
    // - flavour
    // - batchId
    // - batchNumber
    // - manufacturedDate
    // - expiryDate
    // - quantity
    // - batchQuantity
    // - remainingQuantity
    // - batchReservedQuantity
    // - reservedQuantity
    // - batchAvailableQuantity
    // - productTotalQuantity
    // - totalQuantity
    // - productReservedQuantity
    // - productAvailableQuantity
    // - batchAllocated
    // - stockStatus
    //
    // Existing quantities remain stored in PostgreSQL
    // after completing deliveries, switching vehicles,
    // logging out or starting a new day.
    //
    // Zero-quantity production batches are preserved.
    //
    // Fruit & Nut and other existing flavours are
    // retrieved dynamically from PostgreSQL.
    //
    // No initial stock quantities are generated.
    //
    // No daily stock reset is performed.
    //
    // Actual inventory retrieval is performed by:
    //
    // FactoryDeliveryStockService.vehicleInventory()
    // =====================================================

    @GetMapping("/inventory")
    public List<Map<String, Object>> inventory() {

        return service.vehicleInventory();
    }

    // =====================================================
    // GET AVAILABLE COOLROOM STOCK BY PRODUCTION BATCH
    //
    // GET /api/factory-manager/delivery/coolroom-stock
    //
    // Retrieves available finished products from:
    //
    // Coolroom 1
    // Coolroom 2
    // Coolroom 3
    //
    // Uses existing database tables:
    //
    // public.coolrooms
    //
    // public.coolroom_batch_stock
    //
    // public.product_batches
    //
    // public.wholesale_products
    //
    // Response includes:
    //
    // - coolroomStockId
    // - coolroomId
    // - coolroomName
    // - productId
    // - productName
    // - size
    // - flavour
    // - batchId
    // - batchNumber
    // - quantity
    // - availableQuantity
    //
    // Only available production batch quantities
    // are returned for stock replenishment.
    //
    // Fruit & Nut and other product flavours are
    // retrieved dynamically.
    //
    // Factory Manager cannot create arbitrary
    // production batches through this endpoint.
    //
    // Admin coolroom stock addition functionality
    // will be implemented separately.
    //
    // Existing functionality preserved.
    // =====================================================

    @GetMapping("/coolroom-stock")
    public List<Map<String, Object>> coolroomStock() {

        return service.coolroomInventory();
    }

    // =====================================================
    // GET DELIVERY VEHICLE LOW STOCK ALERTS
    //
    // GET /api/factory-manager/delivery/low-stock
    //
    // CORRECT INVENTORY SOURCE:
    //
    // public.vehicle_stock
    //
    // Uses the original aggregate product quantities
    // for each delivery vehicle and flavour.
    //
    // All production batches belonging to the
    // same product/flavour are represented by
    // the aggregate vehicle_stock quantity.
    //
    // LOW STOCK POLICY:
    //
    // 0 units    : OUT_OF_STOCK
    //
    // 1-14 units : LOW_STOCK
    //
    // 15+ units  : NORMAL
    //
    // Example:
    //
    // Vehicle LA-2398
    //
    // 500ml Chocolate:
    // 5 units -> LOW_STOCK
    //
    // 500ml Fruit & Nut:
    // 12 units -> LOW_STOCK
    //
    // 500ml Vanilla:
    // 20 units -> NORMAL
    //
    // Low-stock calculations are performed inside:
    //
    // FactoryDeliveryStockService.lowStockAlerts()
    //
    // No additional quantity calculations are
    // performed in this controller.
    //
    // No stock quantities are modified.
    // =====================================================

    @GetMapping("/low-stock")
    public List<Map<String, Object>> lowStock() {

        return service.lowStockAlerts();
    }

    // =====================================================
    // TRANSFER COOLROOM STOCK TO DELIVERY VEHICLE
    //
    // POST /api/factory-manager/delivery/transfers
    //
    // Existing request DTO:
    //
    // FactoryDeliveryStockService.TransferRequest
    //
    // Request fields:
    //
    // transferKey
    // vehicleId
    // coolroomStockId
    // quantity
    //
    // Factory Manager selects:
    //
    // 1. Destination delivery vehicle.
    //
    // 2. Source factory coolroom.
    //
    // 3. Product and flavour.
    //
    // 4. Existing production batch.
    //
    // 5. Transfer quantity.
    //
    // CORRECT STOCK TRANSFER WORKFLOW:
    //
    // 1. Validate authenticated Factory Manager.
    //
    // 2. Validate transfer UUID.
    //
    // 3. Validate destination vehicle.
    //
    // 4. Validate source coolroom stock ID.
    //
    // 5. Validate transfer quantity.
    //
    // 6. Delegate transfer to the service.
    //
    // SERVICE TRANSACTION:
    //
    // A. Deduct available source stock from:
    //
    //    public.coolroom_batch_stock
    //
    // B. Increase existing aggregate quantity in:
    //
    //    public.vehicle_stock
    //
    // C. Increase existing batch quantity or
    //    insert a new batch allocation in:
    //
    //    public.vehicle_batch_stock
    //
    // D. Preserve existing reserved quantities.
    //
    // E. Verify aggregate and batch reconciliation.
    //
    // F. Record transfer history in:
    //
    //    public.factory_vehicle_stock_transfers
    //
    // G. Commit all database operations together.
    //
    // If any operation fails, the complete service
    // transaction is rolled back.
    //
    // No database UPDATE or INSERT statements
    // are executed directly in this controller.
    //
    // This prevents duplicate stock additions
    // and preserves existing inventory records.
    // =====================================================

    @PostMapping("/transfers")
    public Map<String, Object> transfer(

            Principal principal,

            @RequestBody
            FactoryDeliveryStockService.TransferRequest request

    ) {

        // ================================================
        // VERIFY AUTHENTICATED FACTORY MANAGER
        //
        // Existing authentication validation preserved.
        //
        // Role authorization is additionally enforced
        // through the class-level @PreAuthorize and
        // SecurityConfig.java.
        // ================================================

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

        // ================================================
        // VALIDATE REQUEST BODY
        //
        // Existing functionality preserved.
        // ================================================

        if (request == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Stock transfer details are required"
            );
        }

        // ================================================
        // VALIDATE TRANSFER UUID
        //
        // The UUID is generated by
        // FactoryDeliveryManagement.jsx.
        //
        // The same UUID must be used when retrying
        // a previously submitted stock transfer.
        //
        // This controller does not generate a new UUID.
        //
        // Duplicate-transfer prevention is handled by
        // FactoryDeliveryStockService.
        // ================================================

        if (request.transferKey() == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Transfer key is required"
            );
        }

        // ================================================
        // VALIDATE DESTINATION VEHICLE ID
        //
        // Uses an existing delivery vehicle ID.
        //
        // Actual vehicle existence and allowed vehicle
        // numbers are checked inside the service.
        //
        // Allowed delivery vehicles:
        //
        // LA-2398
        // LA-2099
        // ================================================

        if (
                request.vehicleId() == null ||

                request.vehicleId() <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Select a valid delivery vehicle"
            );
        }

        // ================================================
        // VALIDATE SOURCE COOLROOM STOCK ID
        //
        // Must reference an existing record in:
        //
        // public.coolroom_batch_stock
        //
        // The service obtains the actual product ID,
        // flavour and production batch information
        // from this database record.
        //
        // No new production batches are created.
        // ================================================

        if (
                request.coolroomStockId() == null ||

                request.coolroomStockId() <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Select a valid coolroom batch"
            );
        }

        // ================================================
        // VALIDATE TRANSFER QUANTITY
        //
        // Transfer quantity must be a positive integer.
        //
        // Actual available coolroom stock is checked
        // within the service transaction.
        //
        // This prevents the controller from relying
        // on outdated frontend stock quantities.
        // ================================================

        if (
                request.quantity() == null ||

                request.quantity() <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Quantity must be greater than zero"
            );
        }

        // ================================================
        // PERFORM EXISTING STOCK TRANSFER
        //
        // All actual database operations are delegated
        // to the corrected FactoryDeliveryStockService.
        //
        // ORIGINAL INVENTORY TABLES:
        //
        // public.vehicle_stock
        //
        // public.vehicle_batch_stock
        //
        // SAME PRODUCTION BATCH:
        //
        // Increase the existing vehicle batch quantity.
        //
        // DIFFERENT PRODUCTION BATCH:
        //
        // Insert a separate allocation into the
        // original vehicle_batch_stock table.
        //
        // Existing vehicle_stock.id and production
        // batch IDs are preserved.
        //
        // Existing aggregate and batch reservations
        // are preserved.
        //
        // The selected coolroom quantity decreases.
        //
        // The selected vehicle quantity increases.
        //
        // The redundant delivery_vehicle_batch_stock
        // table is not used.
        //
        // Transfer history is recorded only once.
        //
        // Successful response fields are provided
        // directly by the service.
        //
        // Any service exception is propagated to
        // Spring Boot's existing error handling.
        //
        // Do not catch and suppress transaction errors.
        // ================================================

        return service.transferStock(

                principal.getName(),

                request
        );
    }

    // =====================================================
    // GET EXISTING VEHICLE STOCK TRANSFER HISTORY
    //
    // GET /api/factory-manager/delivery/transfers
    //
    // Returns the latest stock replenishment records.
    //
    // Response includes:
    //
    // - transferId
    // - transferKey
    // - coolroomId
    // - coolroomName
    // - vehicleId
    // - vehicleNumber
    // - productId
    // - productName
    // - size
    // - flavour
    // - batchId
    // - batchNumber
    // - quantity
    // - transferredQuantity
    // - transferredBy
    // - transferredAt
    //
    // Uses the existing transfer history table:
    //
    // public.factory_vehicle_stock_transfers
    //
    // Initial vehicle inventory remains separate
    // from replenishment history.
    //
    // No initial transfer history is generated.
    //
    // Existing functionality preserved.
    // =====================================================

    @GetMapping("/transfers")
    public List<Map<String, Object>> transferHistory() {

        return service.transferHistory();
    }
}
