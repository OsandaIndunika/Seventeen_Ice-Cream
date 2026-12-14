package com.seventeen.project.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class AdminVehicleTrackingRepository {

    private final JdbcTemplate jdbc;

    public AdminVehicleTrackingRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // VEHICLE TRACKING DATABASE RECORD
    //
    // Retrieves actual GPS information from the existing
    // public.delivery_vehicles table.
    //
    // No new inventory or GPS table is required.
    // =====================================================

    public record VehicleLocationRecord(

            Long vehicleId,

            String vehicleNumber,

            String vehicleStatus,

            Double latitude,

            Double longitude,

            Instant lastUpdated

    ) {}

    // =====================================================
    // EXISTING DELIVERY VEHICLE LOCATION QUERY
    //
    // This query is strictly read-only.
    //
    // Vehicle operational status is kept separate from
    // GPS tracking status.
    //
    // All registered vehicles are included.
    // =====================================================

    private static final String VEHICLE_LOCATION_SELECT =
            """
            SELECT
                v.id AS vehicle_id,
                v.vehicle_number,
                v.status AS vehicle_status,
                v.latitude,
                v.longitude,
                v.last_location_update
            FROM public.delivery_vehicles v
            """;

    // =====================================================
    // NULLABLE DOUBLE HELPER
    //
    // Missing coordinates must remain NULL.
    //
    // Do not replace missing coordinates with 0.0.
    // =====================================================

    private static Double nullableDouble(
            ResultSet rs,
            String column
    ) throws SQLException {

        double value = rs.getDouble(column);

        return rs.wasNull()
                ? null
                : value;
    }

    // =====================================================
    // LOCATION TIMESTAMP MAPPER
    //
    // Converts the existing database timestamp to Instant.
    // =====================================================

    private static Instant nullableInstant(
            ResultSet rs,
            String column
    ) throws SQLException {

        java.sql.Timestamp timestamp =
                rs.getTimestamp(column);

        return timestamp == null
                ? null
                : timestamp.toInstant();
    }

    // =====================================================
    // VEHICLE LOCATION ROW MAPPER
    // =====================================================

    private static final RowMapper<VehicleLocationRecord>
            LOCATION_ROW_MAPPER = (rs, rowNum) ->

            new VehicleLocationRecord(

                    rs.getLong("vehicle_id"),

                    rs.getString("vehicle_number"),

                    rs.getString("vehicle_status"),

                    nullableDouble(
                            rs,
                            "latitude"
                    ),

                    nullableDouble(
                            rs,
                            "longitude"
                    ),

                    nullableInstant(
                            rs,
                            "last_location_update"
                    )
            );

    // =====================================================
    // 1. GET ALL REGISTERED VEHICLE LOCATIONS
    //
    // Used by:
    //
    // GET /api/admin/vehicle-tracking/locations
    //
    // Includes vehicles with:
    //
    // - Recent GPS coordinates.
    // - Delayed GPS coordinates.
    // - Old GPS coordinates.
    // - Missing GPS coordinates.
    //
    // Missing locations are handled by the service.
    // =====================================================

    public List<VehicleLocationRecord>
            findAllVehicleLocations() {

        String sql =
                VEHICLE_LOCATION_SELECT +
                """
                ORDER BY
                    v.vehicle_number ASC NULLS LAST,
                    v.id ASC
                """;

        return jdbc.query(
                sql,
                LOCATION_ROW_MAPPER
        );
    }

    // =====================================================
    // 2. GET INDIVIDUAL VEHICLE LOCATION
    //
    // Used when Admin selects a particular vehicle.
    //
    // GET /api/admin/vehicle-tracking/vehicles/{vehicleId}
    // =====================================================

    public Optional<VehicleLocationRecord>
            findVehicleLocationById(
                    Long vehicleId
            ) {

        if (
                vehicleId == null ||
                vehicleId <= 0
        ) {
            return Optional.empty();
        }

        String sql =
                VEHICLE_LOCATION_SELECT +
                """
                WHERE v.id = ?
                """;

        List<VehicleLocationRecord> records =
                jdbc.query(
                        sql,
                        LOCATION_ROW_MAPPER,
                        vehicleId
                );

        return records.stream().findFirst();
    }
}