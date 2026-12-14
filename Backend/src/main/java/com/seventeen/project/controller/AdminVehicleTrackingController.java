package com.seventeen.project.controller;

import com.seventeen.project.service.AdminVehicleTrackingService;
import com.seventeen.project.dto.AdminVehicleTrackingDto;

import java.util.List;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.*;

// =========================================================
// ADMIN LIVE VEHICLE TRACKING CONTROLLER
//
// Authorized role:
//
// ADMIN
//
// Base endpoint:
//
// /api/admin/vehicle-tracking
//
// Supports:
//
// 1. Retrieve all registered delivery vehicle locations.
// 2. Retrieve an individual vehicle's latest location.
// 3. Retrieve vehicle tracking summary statistics.
//
// All endpoints are read-only.
//
// Existing GPS coordinates are retrieved through:
//
// AdminVehicleTrackingService.java
// AdminVehicleTrackingRepository.java
//
// Existing database:
//
// public.delivery_vehicles
//
// This controller does not:
//
// - Modify GPS coordinates.
// - Select delivery vehicles.
// - Assign delivery personnel.
// - Modify delivery orders.
// - Modify vehicle inventory.
// - Modify coolroom inventory.
// - Modify sales or payment records.
//
// Existing delivery functionality remains unchanged.
// =========================================================

@RestController
@RequestMapping("/api/admin/vehicle-tracking")
@PreAuthorize("hasRole('ADMIN')")
public class AdminVehicleTrackingController {

    // =====================================================
    // TRACKING SERVICE
    // =====================================================

    private final AdminVehicleTrackingService service;

    public AdminVehicleTrackingController(
            AdminVehicleTrackingService service
    ) {
        this.service = service;
    }

    // =====================================================
    // 1. GET ALL REGISTERED DELIVERY VEHICLE LOCATIONS
    //
    // GET /api/admin/vehicle-tracking/locations
    //
    // Returns:
    //
    // vehicleId
    // vehicleNumber
    // deliveryPersonName
    // latitude
    // longitude
    // accuracy
    // lastUpdated
    // secondsSinceUpdate
    // trackingStatus
    //
    // Tracking statuses:
    //
    // LIVE
    // DELAYED
    // OFFLINE
    // NO_LOCATION
    //
    // Includes registered vehicles without GPS information.
    //
    // The Admin frontend periodically requests this
    // endpoint to retrieve the latest vehicle coordinates.
    //
    // When the delivery vehicle moves and sends updated
    // coordinates, the next request returns its new position.
    //
    // LiveVehicleMap.jsx will animate the vehicle marker
    // between the previous and newly received positions.
    //
    // Cache-Control: no-store
    //
    // Prevents browsers and intermediary caches from
    // reusing previously retrieved GPS responses.
    // =====================================================

    @GetMapping("/locations")
    public ResponseEntity<List<AdminVehicleTrackingDto>>
            getLocations() {

        List<AdminVehicleTrackingDto> locations =
                service.getVehicleLocations();

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(locations);
    }

    // =====================================================
    // 2. GET INDIVIDUAL DELIVERY VEHICLE LOCATION
    //
    // GET /api/admin/vehicle-tracking/vehicles/{vehicleId}
    //
    // Example:
    //
    // GET /api/admin/vehicle-tracking/vehicles/1
    //
    // Used when the Administrator:
    //
    // - Selects a vehicle from the tracking table.
    // - Selects a vehicle marker on the map.
    // - Views individual vehicle information.
    // - Enables the follow-vehicle functionality.
    //
    // Returns the latest available GPS coordinates
    // for the requested registered vehicle.
    //
    // Service validation:
    //
    // Invalid vehicle ID:
    // HTTP 400 Bad Request.
    //
    // Vehicle not found:
    // HTTP 404 Not Found.
    //
    // Missing GPS coordinates do not cause a 404.
    //
    // A registered vehicle without GPS information
    // returns its available details with NO_LOCATION.
    // =====================================================

    @GetMapping("/vehicles/{vehicleId}")
    public ResponseEntity<AdminVehicleTrackingDto>
            getVehicleLocation(

                    @PathVariable("vehicleId")
                    Long vehicleId

            ) {

        AdminVehicleTrackingDto vehicle =
                service.getVehicleLocation(
                        vehicleId
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(vehicle);
    }

    // =====================================================
    // 3. GET VEHICLE TRACKING SUMMARY
    //
    // GET /api/admin/vehicle-tracking/summary
    //
    // Returns:
    //
    // totalVehicles
    // liveVehicles
    // delayedVehicles
    // offlineVehicles
    // noLocationVehicles
    // locatedVehicles
    // liveThresholdSeconds
    // offlineThresholdSeconds
    // generatedAt
    //
    // Used by:
    //
    // VehicleTrackingSummary.jsx
    //
    // Tracking status calculations are performed
    // by AdminVehicleTrackingService.java.
    //
    // LIVE:
    // Latest valid GPS update within 60 seconds.
    //
    // DELAYED:
    // Latest valid GPS update older than 60 seconds
    // but not older than 180 seconds.
    //
    // OFFLINE:
    // Latest valid GPS update older than 180 seconds.
    //
    // NO_LOCATION:
    // Valid GPS coordinates or update time unavailable.
    //
    // Tracking status is independent of the vehicle's
    // existing operational status.
    //
    // No database records are modified.
    // =====================================================

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>>
            getTrackingSummary() {

        Map<String, Object> summary =
                service.getTrackingSummary();

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(summary);
    }
}