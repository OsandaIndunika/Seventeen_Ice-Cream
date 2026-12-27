package com.seventeen.project.controller;

import com.seventeen.project.service.DeliveryVehicleService;
import com.seventeen.project.service.DeliveryAssignmentService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/delivery/vehicles")
public class DeliveryVehicleController {

    private final DeliveryVehicleService vehicleService;
    private final DeliveryAssignmentService assignmentService;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing service dependencies preserved.
    //
    // No additional service or repository
    // dependency is introduced.
    // ==========================================

    public DeliveryVehicleController(
            DeliveryVehicleService vehicleService,
            DeliveryAssignmentService assignmentService
    ) {
        this.vehicleService = vehicleService;
        this.assignmentService = assignmentService;
    }

    // ==========================================
    // REQUEST DTOs
    // ==========================================

    public record SelectVehicleRequest(
            String vehicleNumber
    ) {}

    // ==========================================
    // EXISTING GPS LOCATION REQUEST
    //
    // Existing frontend request structure
    // remains unchanged:
    //
    // {
    //     "latitude": 6.0535,
    //     "longitude": 80.2210
    // }
    //
    // Only actual geographic coordinates
    // from the delivery person's device
    // should be supplied.
    //
    // No additional mandatory GPS fields
    // are introduced.
    //
    // Optional display information such as
    // speed, heading and GPS accuracy can
    // remain in the frontend GPS state.
    // ==========================================

    public record LocationRequest(
            Double latitude,
            Double longitude
    ) {}

    // ==========================================
    // 1. SELECT DELIVERY VEHICLE
    //
    // Multiple delivery persons may select
    // the same vehicle.
    //
    // No shift token required.
    //
    // Existing vehicle selection behaviour
    // remains unchanged.
    // ==========================================

    @PostMapping("/select")
    public ResponseEntity<?> selectVehicle(
            Authentication authentication,
            @RequestBody SelectVehicleRequest request
    ) {

        return ResponseEntity.ok(
                vehicleService.selectVehicle(
                        authentication,
                        request.vehicleNumber()
                )
        );
    }

    // ==========================================
    // 2. GET CURRENTLY SELECTED VEHICLE
    //
    // Existing selected vehicle information
    // remains available to the Delivery
    // Person Dashboard.
    //
    // The frontend can use this information
    // to identify the current vehicle shown
    // on the Shop Visit Location Map.
    // ==========================================

    @GetMapping("/selected")
    public ResponseEntity<?> getSelectedVehicle(
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                vehicleService.getSelectedVehicle(
                        authentication
                )
        );
    }

    // ==========================================
    // 3. GET ORDERS FOR SELECTED VEHICLE
    //
    // All delivery persons selecting the same
    // vehicle see the same assigned orders.
    //
    // Existing wholesale order retrieval
    // remains unchanged.
    // ==========================================

    @GetMapping("/my-orders")
    public ResponseEntity<?> getMyOrders(
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                assignmentService.getMyOrders(
                        authentication
                )
        );
    }

    // ==========================================
    // 4. START DELIVERY
    //
    // ASSIGNED -> IN_TRANSIT
    //
    // Records the authenticated delivery person
    // in started_by_user_id.
    //
    // Existing order status transition and
    // delivery assignment validation remain
    // inside DeliveryAssignmentService.
    //
    // Starting an order delivery does not
    // create another GPS tracking process
    // inside this controller.
    // ==========================================

    @PostMapping("/orders/{orderId}/start")
    public ResponseEntity<?> startDelivery(
            Authentication authentication,
            @PathVariable Long orderId
    ) {

        assignmentService.startDelivery(
                authentication,
                orderId
        );

        return ResponseEntity.ok(
                Map.of(
                        "message", "Delivery started successfully",
                        "orderId", orderId,
                        "status", "IN_TRANSIT"
                )
        );
    }

    // ==========================================
    // 5. COMPLETE DELIVERY
    //
    // IN_TRANSIT -> DELIVERED
    //
    // Records the authenticated delivery person
    // in delivered_by_user_id.
    //
    // Existing delivery completion,
    // assignment validation and related
    // business operations remain unchanged.
    //
    // Completing an individual order does
    // not automatically stop vehicle GPS
    // tracking because the vehicle may
    // continue travelling to other shops.
    // ==========================================

    @PostMapping("/orders/{orderId}/complete")
    public ResponseEntity<?> completeDelivery(
            Authentication authentication,
            @PathVariable Long orderId
    ) {

        assignmentService.completeDelivery(
                authentication,
                orderId
        );

        return ResponseEntity.ok(
                Map.of(
                        "message", "Delivery completed successfully",
                        "orderId", orderId,
                        "status", "DELIVERED"
                )
        );
    }

    // ==========================================
    // 6. UPDATE VEHICLE GPS LOCATION
    //
    // EXISTING ENDPOINT:
    //
    // POST /api/delivery/vehicles/location
    //
    // No shift token required.
    //
    // Existing authenticated delivery person
    // and selected vehicle resolution remain
    // inside DeliveryVehicleService.
    //
    // ==========================================
    // LIVE VEHICLE TRACKING
    // ==========================================
    //
    // Supports the existing Admin Dashboard:
    //
    // - Actual delivery vehicle GPS locations.
    // - Live vehicle tracking.
    // - Animated vehicle markers.
    // - Observed vehicle movement.
    // - Existing GPS location history.
    //
    // Supports the Delivery Person Dashboard:
    //
    // - Current selected vehicle location.
    // - Moving vehicle marker on the existing
    //   Shop Visit Location Map.
    // - Follow vehicle functionality.
    // - Center on current vehicle.
    // - Observed travelled path.
    //
    // ==========================================
    // GPS VALIDATION
    // ==========================================
    //
    // Reject:
    //
    // - Missing request body.
    // - Missing latitude.
    // - Missing longitude.
    // - NaN coordinates.
    // - Infinite coordinates.
    // - Latitude outside -90 to +90.
    // - Longitude outside -180 to +180.
    //
    // Valid coordinates are passed to the
    // existing DeliveryVehicleService.
    //
    // ==========================================
    // EXISTING DATA PRESERVATION
    // ==========================================
    //
    // GPS location updates do not modify:
    //
    // - Wholesale orders.
    // - Delivery order statuses.
    // - Original delivery assignments.
    // - Production batch allocations.
    // - Vehicle physical stock.
    // - Customer shop locations.
    // - Saved shop visit records.
    // - Unsaved shop registration coordinates.
    // - Customer payments.
    //
    // ==========================================
    // UPDATED RESPONSE
    // ==========================================
    //
    // Existing response fields preserved:
    //
    // message
    // vehicleId
    //
    // Additional response fields:
    //
    // latitude
    // longitude
    //
    // These are the accepted request
    // coordinates, not a separate GPS reading.
    //
    // The frontend can display live GPS directly
    // without waiting for this HTTP response.
    //
    // No artificial GPS positions are generated.
    // ==========================================

    @PostMapping("/location")
    public ResponseEntity<?> updateLocation(
            Authentication authentication,
            @RequestBody LocationRequest request
    ) {

        // ======================================
        // NEW: VALIDATE INCOMING GPS COORDINATES
        // ======================================

        validateLocationRequest(request);

        // ======================================
        // EXISTING GPS COORDINATES
        // ======================================

        double latitude =
                request.latitude();

        double longitude =
                request.longitude();

        // ======================================
        // EXISTING VEHICLE GPS UPDATE
        //
        // The service remains responsible for
        // identifying the authenticated user,
        // resolving the selected vehicle and
        // executing the existing database update.
        //
        // No additional vehicle update or
        // duplicate database write is introduced.
        // ======================================

        Long vehicleId = vehicleService.updateLocation(
                authentication,
                latitude,
                longitude
        );

        // ======================================
        // UPDATED: SUCCESS RESPONSE
        //
        // Existing response fields preserved.
        //
        // Accepted GPS coordinates are added
        // for frontend acknowledgement.
        // ======================================

        return ResponseEntity.ok(
                Map.of(
                        "message", "Vehicle location updated",

                        "vehicleId", vehicleId,

                        "latitude", latitude,

                        "longitude", longitude
                )
        );
    }

    // ==========================================
    // 7. CLEAR VEHICLE SELECTION
    //
    // Only clears the logged-in person's
    // selection, not another person's selection.
    //
    // Existing vehicle selection clearing
    // functionality remains unchanged.
    //
    // The frontend remains responsible for
    // stopping its GPS watcher or polling
    // schedule when tracking is no longer
    // active.
    //
    // Previously recorded GPS locations and
    // shared saved shop locations remain
    // subject to existing service behaviour.
    // ==========================================

    @DeleteMapping("/selection")
    public ResponseEntity<?> clearSelection(
            Authentication authentication
    ) {

        vehicleService.clearVehicleSelection(
                authentication
        );

        return ResponseEntity.ok(
                Map.of(
                        "message", "Vehicle selection cleared"
                )
        );
    }

    // ==========================================
    // NEW: GPS LOCATION VALIDATION
    //
    // Validates geographic coordinates before
    // passing them to the vehicle service.
    //
    // Does not change the original database
    // structure or service method signature.
    // ==========================================

    private void validateLocationRequest(
            LocationRequest request
    ) {

        // ======================================
        // VALIDATE REQUEST
        // ======================================

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "GPS location request is required."
            );
        }

        // ======================================
        // VALIDATE REQUIRED COORDINATES
        // ======================================

        if (
                request.latitude() == null ||
                request.longitude() == null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Latitude and longitude are required."
            );
        }

        double latitude =
                request.latitude();

        double longitude =
                request.longitude();

        // ======================================
        // VALIDATE FINITE VALUES
        // ======================================

        if (
                !Double.isFinite(latitude) ||
                !Double.isFinite(longitude)
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "GPS coordinates must contain valid finite numbers."
            );
        }

        // ======================================
        // VALIDATE LATITUDE RANGE
        //
        // Valid latitude:
        //
        // -90 <= latitude <= 90
        // ======================================

        if (
                latitude < -90.0 ||
                latitude > 90.0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Latitude must be between -90 and 90."
            );
        }

        // ======================================
        // VALIDATE LONGITUDE RANGE
        //
        // Valid longitude:
        //
        // -180 <= longitude <= 180
        // ======================================

        if (
                longitude < -180.0 ||
                longitude > 180.0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Longitude must be between -180 and 180."
            );
        }
    }
}