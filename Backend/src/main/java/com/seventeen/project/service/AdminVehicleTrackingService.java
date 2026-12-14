package com.seventeen.project.service;

import com.seventeen.project.dto.AdminVehicleTrackingDto;

import com.seventeen.project.repository
        .AdminVehicleTrackingRepository;

import com.seventeen.project.repository
        .AdminVehicleTrackingRepository.VehicleLocationRecord;

import java.time.Duration;
import java.time.Instant;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.stereotype.Service;

import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.server.ResponseStatusException;

@Service
@PreAuthorize("hasRole('ADMIN')")
@Transactional(readOnly = true)
public class AdminVehicleTrackingService {

    // =====================================================
    // EXISTING VEHICLE TRACKING REPOSITORY
    // =====================================================

    private final AdminVehicleTrackingRepository repository;

    public AdminVehicleTrackingService(
            AdminVehicleTrackingRepository repository
    ) {
        this.repository = repository;
    }

    // =====================================================
    // GPS TRACKING CONFIGURATION
    //
    // Existing delivery dashboard sends GPS updates
    // approximately every 30 seconds.
    //
    // LIVE:
    // Last update is within 60 seconds.
    //
    // DELAYED:
    // Last update is older than 60 seconds but
    // not older than 180 seconds.
    //
    // OFFLINE:
    // Last update is older than 180 seconds.
    //
    // NO_LOCATION:
    // Valid GPS coordinates or update time are missing.
    // =====================================================

    private static final long LIVE_THRESHOLD_SECONDS =
            60L;

    private static final long OFFLINE_THRESHOLD_SECONDS =
            180L;

    private static final long MAX_FUTURE_CLOCK_SKEW_SECONDS =
            5L;

    // =====================================================
    // TRACKING STATUS CONSTANTS
    //
    // These are derived tracking statuses.
    //
    // They do not modify the existing vehicle
    // operational status stored in PostgreSQL.
    // =====================================================

    private static final String STATUS_LIVE =
            "LIVE";

    private static final String STATUS_DELAYED =
            "DELAYED";

    private static final String STATUS_OFFLINE =
            "OFFLINE";

    private static final String STATUS_NO_LOCATION =
            "NO_LOCATION";

    // =====================================================
    // VALIDATE VEHICLE ID
    // =====================================================

    private Long validateVehicleId(
            Long vehicleId
    ) {

        if (
                vehicleId == null ||
                vehicleId <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "A valid delivery vehicle ID is required."
            );
        }

        return vehicleId;
    }

    // =====================================================
    // VALIDATE LATITUDE
    // =====================================================

    private boolean isValidLatitude(
            Double latitude
    ) {

        return latitude != null

                && Double.isFinite(latitude)

                && latitude >= -90.0

                && latitude <= 90.0;
    }

    // =====================================================
    // VALIDATE LONGITUDE
    // =====================================================

    private boolean isValidLongitude(
            Double longitude
    ) {

        return longitude != null

                && Double.isFinite(longitude)

                && longitude >= -180.0

                && longitude <= 180.0;
    }

    // =====================================================
    // VALIDATE GPS LOCATION
    //
    // Do not fabricate coordinates when GPS data
    // is missing or invalid.
    //
    // Zero is a valid geographical coordinate.
    // =====================================================

    private boolean hasValidLocation(
            VehicleLocationRecord record
    ) {

        return record != null

                && isValidLatitude(
                        record.latitude()
                )

                && isValidLongitude(
                        record.longitude()
                );
    }

    // =====================================================
    // CALCULATE SECONDS SINCE LAST GPS UPDATE
    //
    // Both timestamps are compared using Instant.
    //
    // Asia/Colombo formatting is handled by the frontend.
    //
    // A small future clock difference is treated as zero.
    //
    // Unexpected future timestamps are not treated
    // as valid live location updates.
    // =====================================================

    private Long calculateSecondsSinceUpdate(

            Instant lastUpdated,

            Instant now

    ) {

        if (
                lastUpdated == null ||
                now == null
        ) {
            return null;
        }

        if (
                lastUpdated.isAfter(
                        now.plusSeconds(
                                MAX_FUTURE_CLOCK_SKEW_SECONDS
                        )
                )
        ) {
            return null;
        }

        long seconds =
                Duration.between(

                        lastUpdated,

                        now

                ).getSeconds();

        return Math.max(
                0L,
                seconds
        );
    }

    // =====================================================
    // DETERMINE LIVE GPS TRACKING STATUS
    //
    // This does not rely on whether a vehicle's
    // operational status is AVAILABLE or OFFLINE.
    //
    // Tracking status depends on valid GPS data
    // and the latest location update timestamp.
    // =====================================================

    private String determineTrackingStatus(

            boolean validLocation,

            Long secondsSinceUpdate

    ) {

        if (
                !validLocation ||
                secondsSinceUpdate == null
        ) {

            return STATUS_NO_LOCATION;
        }

        if (
                secondsSinceUpdate <=
                        LIVE_THRESHOLD_SECONDS
        ) {

            return STATUS_LIVE;
        }

        if (
                secondsSinceUpdate <=
                        OFFLINE_THRESHOLD_SECONDS
        ) {

            return STATUS_DELAYED;
        }

        return STATUS_OFFLINE;
    }

    // =====================================================
    // NORMALIZE VEHICLE NUMBER
    //
    // Avoid displaying an empty vehicle label.
    // =====================================================

    private String normalizeVehicleNumber(
            VehicleLocationRecord record
    ) {

        String vehicleNumber =
                record.vehicleNumber();

        if (
                vehicleNumber == null ||
                vehicleNumber.isBlank()
        ) {

            return "Vehicle #" +
                    record.vehicleId();
        }

        return vehicleNumber.trim();
    }

    // =====================================================
    // CONVERT DATABASE RECORD TO TRACKING RESPONSE
    //
    // Uses the previously proposed DTO:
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
    // Delivery person and accuracy values are NULL
    // until their current data sources are verified.
    //
    // No fake driver names or GPS accuracy values.
    // =====================================================

    private AdminVehicleTrackingDto toDto(

            VehicleLocationRecord record,

            Instant now

    ) {

        boolean validLocation =
                hasValidLocation(record);

        Long secondsSinceUpdate =
                calculateSecondsSinceUpdate(

                        record.lastUpdated(),

                        now
                );

        String trackingStatus =
                determineTrackingStatus(

                        validLocation,

                        secondsSinceUpdate
                );

        return new AdminVehicleTrackingDto(

                record.vehicleId(),

                normalizeVehicleNumber(record),

                // Delivery person name:
                // Not yet joined to the verified
                // active vehicle selection table.

                null,

                // Actual recorded coordinates.

                validLocation
                        ? record.latitude()
                        : null,

                validLocation
                        ? record.longitude()
                        : null,

                // GPS accuracy:
                // Not stored in the verified vehicle columns.

                null,

                record.lastUpdated(),

                secondsSinceUpdate,

                trackingStatus
        );
    }

    // =====================================================
    // 1. GET ALL DELIVERY VEHICLE LOCATIONS
    //
    // GET /api/admin/vehicle-tracking/locations
    //
    // Returns the latest stored coordinates for
    // each registered delivery vehicle.
    //
    // The frontend refreshes this endpoint
    // approximately every five seconds.
    //
    // When the delivery person sends new coordinates,
    // the next request returns the new position.
    //
    // No location is independently generated by
    // the Administrator.
    // =====================================================

    public List<AdminVehicleTrackingDto>
            getVehicleLocations() {

        Instant now =
                Instant.now();

        return repository

                .findAllVehicleLocations()

                .stream()

                .map(record ->
                        toDto(
                                record,
                                now
                        )
                )

                .toList();
    }

    // =====================================================
    // 2. GET INDIVIDUAL DELIVERY VEHICLE LOCATION
    //
    // GET /api/admin/vehicle-tracking/vehicles/{vehicleId}
    //
    // Used when Admin selects a specific vehicle
    // from the vehicle tracking table or map.
    // =====================================================

    public AdminVehicleTrackingDto
            getVehicleLocation(
                    Long vehicleId
            ) {

        Long validVehicleId =
                validateVehicleId(
                        vehicleId
                );

        VehicleLocationRecord record =
                repository

                        .findVehicleLocationById(
                                validVehicleId
                        )

                        .orElseThrow(() ->

                                new ResponseStatusException(

                                        HttpStatus.NOT_FOUND,

                                        "Delivery vehicle was not found."
                                )
                        );

        return toDto(

                record,

                Instant.now()
        );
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
    // Summary counts are calculated from actual
    // database location records.
    // =====================================================

    public Map<String, Object>
            getTrackingSummary() {

        Instant now =
                Instant.now();

        List<AdminVehicleTrackingDto> vehicles =
                repository

                        .findAllVehicleLocations()

                        .stream()

                        .map(record ->
                                toDto(
                                        record,
                                        now
                                )
                        )

                        .toList();

        long liveVehicles =
                vehicles.stream()

                        .filter(vehicle ->
                                STATUS_LIVE.equals(
                                        vehicle.trackingStatus()
                                )
                        )

                        .count();

        long delayedVehicles =
                vehicles.stream()

                        .filter(vehicle ->
                                STATUS_DELAYED.equals(
                                        vehicle.trackingStatus()
                                )
                        )

                        .count();

        long offlineVehicles =
                vehicles.stream()

                        .filter(vehicle ->
                                STATUS_OFFLINE.equals(
                                        vehicle.trackingStatus()
                                )
                        )

                        .count();

        long noLocationVehicles =
                vehicles.stream()

                        .filter(vehicle ->
                                STATUS_NO_LOCATION.equals(
                                        vehicle.trackingStatus()
                                )
                        )

                        .count();

        long locatedVehicles =
                vehicles.stream()

                        .filter(vehicle ->

                                isValidLatitude(
                                        vehicle.latitude()
                                )

                                && isValidLongitude(
                                        vehicle.longitude()
                                )
                        )

                        .count();

        Map<String, Object> summary =
                new LinkedHashMap<>();

        summary.put(

                "totalVehicles",

                vehicles.size()
        );

        summary.put(

                "liveVehicles",

                liveVehicles
        );

        summary.put(

                "delayedVehicles",

                delayedVehicles
        );

        summary.put(

                "offlineVehicles",

                offlineVehicles
        );

        summary.put(

                "noLocationVehicles",

                noLocationVehicles
        );

        summary.put(

                "locatedVehicles",

                locatedVehicles
        );

        summary.put(

                "liveThresholdSeconds",

                LIVE_THRESHOLD_SECONDS
        );

        summary.put(

                "offlineThresholdSeconds",

                OFFLINE_THRESHOLD_SECONDS
        );

        summary.put(

                "generatedAt",

                now
        );

        return summary;
    }
}