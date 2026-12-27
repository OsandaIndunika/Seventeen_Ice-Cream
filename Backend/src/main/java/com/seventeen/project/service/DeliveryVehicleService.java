package com.seventeen.project.service;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DeliveryVehicleService {

    // ==========================================
    // ALLOWED DELIVERY VEHICLES
    //
    // Existing factory delivery vehicles.
    //
    // All aggregate stock quantities and
    // production batch allocations remain
    // associated with the original vehicle IDs.
    //
    // No new vehicles are created by this service.
    // ==========================================

    private static final String VEHICLE_1 =
            "LA-2398";

    private static final String VEHICLE_2 =
            "LA-2099";

    private static final Set<String> ALLOWED_VEHICLES =
            Set.of(
                    VEHICLE_1,
                    VEHICLE_2
            );

    private final JdbcTemplate jdbcTemplate;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing dependency preserved.
    //
    // No additional repository, GPS service
    // or routing service is introduced.
    // ==========================================

    public DeliveryVehicleService(
            JdbcTemplate jdbcTemplate
    ) {

        this.jdbcTemplate = jdbcTemplate;
    }

    // ==========================================
    // RESPONSE DTO
    //
    // Existing response structure preserved.
    //
    // Vehicle stock and production batch
    // inventory are retrieved through the
    // corresponding inventory services.
    //
    // The vehicle ID and vehicle number
    // also identify the selected vehicle
    // displayed on the Delivery Person
    // Shop Visit Location Map.
    //
    // Live GPS coordinates are maintained
    // independently from vehicle selection.
    //
    // No additional mandatory response
    // fields are introduced.
    // ==========================================

    public record VehicleSelectionResponse(

            Long vehicleId,

            String vehicleNumber

    ) {}

    // ==========================================
    // GET BOTH EXISTING DELIVERY VEHICLES
    //
    // FACTORY MANAGER DELIVERY MANAGEMENT
    //
    // Used for:
    //
    // - Remaining vehicle stock monitoring.
    //
    // - Original production batch inventory.
    //
    // - Low stock alerts.
    //
    // - Morning vehicle stock replenishment.
    //
    // - Coolroom-to-vehicle stock transfers.
    //
    // CORRECT ORIGINAL DATABASE TABLES:
    //
    // public.delivery_vehicles
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // public.product_batches
    //
    // public.factory_vehicle_stock_transfers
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
    // table is no longer used by the corrected
    // inventory services.
    //
    // This method retrieves only vehicle details.
    //
    // The Factory Manager does not need to
    // select a delivery vehicle.
    //
    // No stock quantities are modified.
    //
    // Both vehicles remain visible even when
    // no delivery person is currently logged in.
    // ==========================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getVehiclesForFactoryManager() {

        return jdbcTemplate.queryForList(
                """
                SELECT

                    id AS "vehicleId",

                    vehicle_number AS "vehicleNumber",

                    status AS "status"

                FROM public.delivery_vehicles

                WHERE UPPER(TRIM(vehicle_number))
                    IN (?, ?)

                ORDER BY id
                """,

                VEHICLE_1,

                VEHICLE_2
        );
    }

    // ==========================================
    // VALIDATE FACTORY MANAGER DESTINATION VEHICLE
    //
    // FACTORY MANAGER STOCK REPLENISHMENT
    //
    // Ensures stock can only be transferred
    // to an existing allowed delivery vehicle.
    //
    // Allowed vehicles:
    //
    // LA-2398
    //
    // LA-2099
    //
    // Uses the original vehicle ID.
    //
    // Does not create another inventory location.
    //
    // Does not require delivery person vehicle
    // selection or a delivery shift token.
    //
    // Does not modify:
    //
    // - Vehicle GPS.
    //
    // - Vehicle status.
    //
    // - Delivery assignments.
    //
    // - Delivery person selections.
    //
    // - Original aggregate vehicle stock.
    //
    // - Original production batch quantities.
    //
    // Actual stock replenishment is performed by:
    //
    // FactoryDeliveryStockService.java
    //
    // That service updates:
    //
    // public.coolroom_batch_stock
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // public.factory_vehicle_stock_transfers
    //
    // All inventory updates remain inside
    // the stock service transaction.
    // ==========================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional(readOnly = true)
    public VehicleSelectionResponse
            requireFactoryManagerVehicle(
                    Long vehicleId
            ) {

        if (
                vehicleId == null ||

                vehicleId <= 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Select a valid delivery vehicle"
            );
        }

        List<VehicleSelectionResponse> vehicles =
                jdbcTemplate.query(
                        """
                        SELECT

                            id,

                            vehicle_number

                        FROM public.delivery_vehicles

                        WHERE id = ?

                          AND UPPER(TRIM(vehicle_number))
                              IN (?, ?)
                        """,

                        (rs, rowNum) ->
                                new VehicleSelectionResponse(

                                        rs.getLong("id"),

                                        rs.getString(
                                                "vehicle_number"
                                        )
                                ),

                        vehicleId,

                        VEHICLE_1,

                        VEHICLE_2
                );

        if (vehicles.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "Valid delivery vehicle not found"
            );
        }

        return vehicles.get(0);
    }

    // ==========================================
    // SELECT DELIVERY VEHICLE
    //
    // Multiple delivery persons can select
    // the same delivery vehicle.
    //
    // No shift token is required.
    //
    // Existing vehicle selection functionality
    // is preserved.
    //
    // IMPORTANT:
    //
    // Selecting a vehicle must NOT initialize,
    // reset or modify existing stock.
    //
    // ORIGINAL VEHICLE INVENTORY:
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // Existing quantities and production batch
    // allocations remain unchanged.
    //
    // Previous day's remaining quantities and
    // morning replenished quantities remain
    // available to authorized users.
    //
    // DELIVERY PERSON LIVE MAP:
    //
    // The selected vehicle identifies which
    // delivery vehicle is displayed on the
    // delivery person's Shop Visit Location Map.
    //
    // Existing vehicle location records are
    // not reset when selecting a vehicle.
    //
    // The frontend is responsible for resetting
    // its local live marker and travelled path
    // when the selected vehicle changes.
    // ==========================================

    @Transactional
    public VehicleSelectionResponse selectVehicle(

            Authentication authentication,

            String vehicleNumber

    ) {

        requireDeliveryRole(authentication);

        String normalizedNumber =
                normalizeVehicleNumber(
                        vehicleNumber
                );

        Long userId =
                getAuthenticatedUserId(

                        authentication,

                        true
                );

        // ======================================
        // FIND EXISTING DELIVERY VEHICLE
        //
        // Uses the original delivery vehicle ID.
        //
        // No new delivery vehicle or stock
        // record is created here.
        // ======================================

        List<VehicleSelectionResponse> vehicles =
                jdbcTemplate.query(
                        """
                        SELECT

                            id,

                            vehicle_number

                        FROM public.delivery_vehicles

                        WHERE UPPER(TRIM(vehicle_number))
                            = ?
                        """,

                        (rs, rowNum) ->
                                new VehicleSelectionResponse(

                                        rs.getLong("id"),

                                        rs.getString(
                                                "vehicle_number"
                                        )
                                ),

                        normalizedNumber
                );

        if (vehicles.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "Delivery vehicle not found: "
                            + normalizedNumber
            );
        }

        VehicleSelectionResponse vehicle =
                vehicles.get(0);

        // ======================================
        // SAVE OR UPDATE VEHICLE SELECTION
        //
        // user_id is unique.
        //
        // vehicle_id is NOT unique.
        //
        // Multiple delivery persons can select
        // the same original delivery vehicle.
        //
        // Only the current user's selection
        // is modified.
        //
        // No stock quantities or reservations
        // are changed during vehicle selection.
        // ======================================

        jdbcTemplate.update(
                """
                INSERT INTO
                    public.delivery_person_vehicle_selections
                (

                    user_id,

                    vehicle_id,

                    selected_at

                )

                VALUES (?, ?, NOW())

                ON CONFLICT (user_id)

                DO UPDATE SET

                    vehicle_id = EXCLUDED.vehicle_id,

                    selected_at = NOW()
                """,

                userId,

                vehicle.vehicleId()
        );

        // ======================================
        // PRESERVE EXISTING VEHICLE FUNCTIONALITY
        //
        // Do not create a delivery shift.
        //
        // Do not generate a shift token.
        //
        // Do not reject active shifts.
        //
        // Do not reject unfinished orders.
        //
        // Do not clear vehicle GPS.
        //
        // Do not change vehicle availability.
        //
        // Do not modify existing order assignments.
        //
        // Do not initialize vehicle stock.
        //
        // Do not reset original vehicle stock.
        //
        // Do not reset reserved quantities.
        //
        // Do not create duplicate batch records.
        //
        // Do not change coolroom stock.
        //
        // Do not modify stock transfer history.
        //
        // Vehicle inventory belongs to the vehicle,
        // not to the person selecting it.
        // ======================================

        return vehicle;
    }

    // ==========================================
    // GET LOGGED-IN PERSON'S SELECTED VEHICLE
    //
    // Existing functionality preserved.
    //
    // Returns the original vehicle ID and
    // vehicle registration number.
    //
    // This same vehicle ID is used by:
    //
    // - DeliveryClaimService.
    //
    // - VehicleDeliveryStockService.
    //
    // - Existing delivery dashboard.
    //
    // - GPS tracking.
    //
    // - Wholesale delivery completion.
    //
    // - Delivery Person Shop Visit Location Map.
    //
    // INVENTORY RELATIONSHIP:
    //
    // Selected vehicle ID
    //     ->
    // vehicle_stock.vehicle_id
    //
    // vehicle_stock.id
    //     ->
    // vehicle_batch_stock.vehicle_stock_id
    //
    // No vehicle stock changes are made here.
    //
    // The selected vehicle response does not
    // create, change or simulate GPS readings.
    // ==========================================

    @Transactional(readOnly = true)
    public VehicleSelectionResponse getSelectedVehicle(

            Authentication authentication

    ) {

        requireDeliveryRole(authentication);

        Long userId =
                getAuthenticatedUserId(

                        authentication,

                        false
                );

        List<VehicleSelectionResponse> vehicles =
                jdbcTemplate.query(
                        """
                        SELECT

                            v.id,

                            v.vehicle_number

                        FROM
                            public.delivery_person_vehicle_selections s

                        JOIN public.delivery_vehicles v

                            ON v.id = s.vehicle_id

                        WHERE s.user_id = ?
                        """,

                        (rs, rowNum) ->
                                new VehicleSelectionResponse(

                                        rs.getLong("id"),

                                        rs.getString(
                                                "vehicle_number"
                                        )
                                ),

                        userId
                );

        if (vehicles.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.CONFLICT,

                    "Please select a delivery vehicle first"
            );
        }

        return vehicles.get(0);
    }

    // ==========================================
    // REQUIRE SELECTED VEHICLE ID
    //
    // Used by:
    //
    // - Delivery dashboard.
    //
    // - My orders.
    //
    // - GPS tracking.
    //
    // - Order claiming.
    //
    // - Delivery status updates.
    //
    // - Wholesale delivery completion.
    //
    // - Vehicle stock operations.
    //
    // - Delivery Person live vehicle map.
    //
    // Returns the existing original vehicle ID
    // without changing any aggregate stock,
    // batch quantities or reserved quantities.
    //
    // Existing functionality preserved.
    // ==========================================

    @Transactional(readOnly = true)
    public Long requireSelectedVehicle(

            Authentication authentication

    ) {

        return getSelectedVehicle(

                authentication

        ).vehicleId();
    }

    // ==========================================
    // UPDATE VEHICLE GPS LOCATION
    //
    // EXISTING API:
    //
    // POST /api/delivery/vehicles/location
    //
    // Controller:
    //
    // DeliveryVehicleController.java
    //
    // Existing service method signature
    // remains unchanged:
    //
    // updateLocation(
    //     Authentication authentication,
    //     Double latitude,
    //     Double longitude
    // )
    //
    // No shift token required.
    //
    // Logged-in delivery person must have
    // selected a delivery vehicle.
    //
    // Existing GPS and vehicle availability
    // behaviour is preserved.
    //
    // ==========================================
    // ADMIN LIVE VEHICLE TRACKING
    // ==========================================
    //
    // Existing Admin Dashboard reads the
    // latest recorded vehicle location.
    //
    // The Admin vehicle map can display:
    //
    // - Current vehicle coordinates.
    //
    // - Vehicle registration number.
    //
    // - Last location update.
    //
    // - Live, delayed or offline status.
    //
    // - Animated movement between received
    //   GPS positions.
    //
    // Existing Admin tracking functionality
    // remains unchanged.
    //
    // ==========================================
    // DELIVERY PERSON LIVE VEHICLE MAP
    // ==========================================
    //
    // The delivery person's own GPS state
    // can also be displayed directly inside
    // DeliveryShopVisits.jsx.
    //
    // Supporting frontend components:
    //
    // LiveDeliveryVehicleMarker.jsx
    //
    // DeliveryVehicleTrail.jsx
    //
    // DeliveryMapControls.jsx
    //
    // Supported frontend functionality:
    //
    // - Current selected delivery vehicle.
    //
    // - Actual live GPS coordinates.
    //
    // - Smooth vehicle marker movement.
    //
    // - Observed travelled path.
    //
    // - Follow vehicle functionality.
    //
    // - Center on vehicle.
    //
    // - View saved customer shop locations.
    //
    // - Select a shop destination.
    //
    // The frontend can update the map
    // immediately after a GPS reading is
    // received from the delivery person's device.
    //
    // It does not need to repeatedly retrieve
    // its own GPS coordinates from PostgreSQL.
    //
    // ==========================================
    // ORIGINAL GPS DATABASE
    // ==========================================
    //
    // GPS updates affect ONLY:
    //
    // public.delivery_vehicles
    //
    // Existing updated columns:
    //
    // latitude
    //
    // longitude
    //
    // last_location_update
    //
    // status
    //
    // The database timestamp represents
    // the time the GPS update was processed.
    //
    // It is not necessarily the original
    // timestamp captured by the mobile GPS.
    //
    // This method maintains the latest
    // database location for each vehicle.
    //
    // It does not insert a separate historical
    // GPS row for every location update.
    //
    // ==========================================
    // ACTUAL VEHICLE MOVEMENT
    // ==========================================
    //
    // No artificial GPS locations are generated.
    //
    // No random coordinates are generated.
    //
    // No simulated vehicle movements are
    // written to the database.
    //
    // Smooth frontend vehicle animation
    // must interpolate between actual
    // received GPS positions.
    //
    // The observed travelled path can be
    // maintained by the existing frontend
    // GPS tracking lifecycle.
    //
    // A permanent historical route would
    // require a separate history mechanism.
    //
    // ==========================================
    // MULTIPLE DELIVERY PERSONS
    // ==========================================
    //
    // Existing shared vehicle selection
    // behaviour remains unchanged.
    //
    // Multiple delivery persons selecting
    // the same vehicle can use the existing
    // GPS upload endpoint.
    //
    // The latest successful update determines
    // the location stored for that vehicle.
    //
    // The frontend should avoid creating
    // duplicate GPS publishers in the same
    // dashboard.
    //
    // ==========================================
    // EXISTING DATA PRESERVATION
    // ==========================================
    //
    // GPS updates must NOT affect:
    //
    // public.vehicle_stock
    //
    // public.vehicle_batch_stock
    //
    // public.product_batches
    //
    // public.coolroom_batch_stock
    //
    // public.factory_vehicle_stock_transfers
    //
    // public.vehicle_order_stock_deductions
    //
    // public.delivery_person_shop_visits
    //
    // No modification of:
    //
    // - Original saved shop locations.
    // - New shop registration coordinates.
    // - Wholesale customer orders.
    // - Existing delivery assignments.
    // - Delivery status transitions.
    // - Customer purchase history.
    // - Customer payments.
    // - Vehicle stock quantities.
    // - Reserved stock quantities.
    // - Original production batch allocations.
    //
    // ==========================================
    // EXISTING VEHICLE ROW LOCKING
    // ==========================================
    //
    // FactoryDeliveryStockService and
    // VehicleDeliveryStockService also lock
    // the existing delivery vehicle row
    // during inventory-changing transactions.
    //
    // GPS updates may briefly wait for those
    // transactions to complete.
    //
    // No additional inventory locking or
    // stock deduction is performed here.
    //
    // All existing transaction behaviour
    // remains unchanged.
    // ==========================================

    @Transactional
    public Long updateLocation(

            Authentication authentication,

            Double latitude,

            Double longitude

    ) {

        // ======================================
        // VERIFY AUTHENTICATED DELIVERY PERSON
        //
        // Existing role authorization preserved.
        // ======================================

        requireDeliveryRole(authentication);

        // ======================================
        // VALIDATE ACTUAL GPS COORDINATES
        //
        // Keep service-level validation even
        // when the controller validates the
        // incoming request.
        //
        // Other callers of this service must
        // also provide valid coordinates.
        // ======================================

        validateCoordinates(

                latitude,

                longitude
        );

        // ======================================
        // GET CURRENTLY SELECTED VEHICLE
        //
        // Resolve the vehicle using the
        // authenticated delivery person.
        //
        // Do not accept a client-supplied
        // arbitrary vehicle ID for this update.
        // ======================================

        Long vehicleId =
                requireSelectedVehicle(
                        authentication
                );

        // ======================================
        // UPDATE EXISTING VEHICLE GPS LOCATION
        //
        // Stores the latest received coordinates.
        //
        // Existing status behaviour preserved:
        //
        // OFFLINE -> AVAILABLE
        //
        // Other vehicle statuses remain
        // unchanged.
        //
        // Original stock quantities and
        // assignments are not modified.
        // ======================================

        int updated =
                jdbcTemplate.update(
                        """
                        UPDATE public.delivery_vehicles

                        SET

                            latitude = ?,

                            longitude = ?,

                            last_location_update = NOW(),

                            status = CASE

                                WHEN status = 'OFFLINE'

                                THEN 'AVAILABLE'

                                ELSE status

                            END

                        WHERE id = ?
                        """,

                        latitude,

                        longitude,

                        vehicleId
                );

        // ======================================
        // VERIFY EXISTING VEHICLE WAS UPDATED
        //
        // Do not silently accept a GPS update
        // when the selected vehicle no longer
        // exists.
        // ======================================

        if (updated != 1) {

            throw new ResponseStatusException(

                    HttpStatus.NOT_FOUND,

                    "Selected delivery vehicle not found"
            );
        }

        // ======================================
        // RETURN ORIGINAL VEHICLE ID
        //
        // Existing return type preserved.
        //
        // DeliveryVehicleController returns:
        //
        // message
        //
        // vehicleId
        //
        // latitude
        //
        // longitude
        //
        // No additional database query is
        // required to echo the accepted
        // request coordinates.
        // ======================================

        return vehicleId;
    }

    // ==========================================
    // CLEAR CURRENT VEHICLE SELECTION
    //
    // Existing logout / vehicle exit
    // functionality preserved.
    //
    // Removes only the logged-in delivery
    // person's vehicle selection.
    //
    // LIVE VEHICLE TRACKING:
    //
    // The frontend must stop its GPS watcher
    // or existing GPS polling schedule when
    // the vehicle selection is cleared.
    //
    // The local marker and local travelled
    // path should also be cleared.
    //
    // This service does not automatically
    // remove the vehicle's last GPS position.
    //
    // Other authorized delivery persons using
    // the same vehicle remain unaffected.
    //
    // IMPORTANT FOR NEXT-DAY REPLENISHMENT:
    //
    // Clearing a vehicle selection does NOT
    // delete or reset its remaining inventory.
    //
    // Original aggregate stock remains in:
    //
    // public.vehicle_stock
    //
    // Original production batch quantities
    // remain in:
    //
    // public.vehicle_batch_stock
    //
    // Existing production batch details
    // remain in:
    //
    // public.product_batches
    //
    // Existing replenishment history remains in:
    //
    // public.factory_vehicle_stock_transfers
    //
    // Existing deduction history remains in:
    //
    // public.vehicle_order_stock_deductions
    //
    // The Factory Manager can view both
    // vehicles and replenish them the following
    // morning even when no delivery person
    // is logged in.
    //
    // Does not:
    //
    // - Delete orders.
    //
    // - End old shifts.
    //
    // - Change vehicle availability.
    //
    // - Affect another delivery person.
    //
    // - Delete aggregate vehicle stock.
    //
    // - Delete production batch records.
    //
    // - Reset remaining quantities.
    //
    // - Reset reserved quantities.
    //
    // - Remove low stock alerts.
    //
    // - Delete replenishment history.
    //
    // - Delete stock deduction history.
    //
    // - Delete previous customer shop locations.
    // ==========================================

    @Transactional
    public void clearVehicleSelection(

            Authentication authentication

    ) {

        requireDeliveryRole(authentication);

        Long userId =
                getAuthenticatedUserId(

                        authentication,

                        true
                );

        jdbcTemplate.update(
                """
                DELETE FROM
                    public.delivery_person_vehicle_selections

                WHERE user_id = ?
                """,

                userId
        );
    }

    // ==========================================
    // VALIDATE GPS COORDINATES
    //
    // Existing functionality preserved.
    //
    // Supports actual GPS updates for:
    //
    // - Admin live vehicle tracking.
    //
    // - Delivery Person live vehicle map.
    //
    // Rejects:
    //
    // - Null latitude.
    //
    // - Null longitude.
    //
    // - NaN coordinates.
    //
    // - Infinite coordinates.
    //
    // - Latitude outside -90 to +90.
    //
    // - Longitude outside -180 to +180.
    //
    // Validation is performed before any
    // GPS database update.
    //
    // No coordinates are rounded, estimated,
    // generated or substituted here.
    // ==========================================

    private void validateCoordinates(

            Double latitude,

            Double longitude

    ) {

        if (
                latitude == null ||

                longitude == null ||

                !Double.isFinite(latitude) ||

                !Double.isFinite(longitude) ||

                latitude < -90 ||

                latitude > 90 ||

                longitude < -180 ||

                longitude > 180
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid GPS coordinates"
            );
        }
    }

    // ==========================================
    // NORMALIZE VEHICLE NUMBER
    //
    // Existing allowed vehicles:
    //
    // LA-2398
    //
    // LA-2099
    //
    // Uses the common allowed vehicle
    // configuration defined above.
    //
    // No new vehicle numbers are introduced.
    // ==========================================

    private String normalizeVehicleNumber(

            String vehicleNumber

    ) {

        if (
                vehicleNumber == null ||

                vehicleNumber.isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Vehicle number is required"
            );
        }

        String normalized =
                vehicleNumber.trim()
                        .toUpperCase(
                                Locale.ROOT
                        );

        if (
                !ALLOWED_VEHICLES.contains(
                        normalized
                )
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid delivery vehicle number: "
                            + normalized
            );
        }

        return normalized;
    }

    // ==========================================
    // VERIFY DELIVERY PERSON ROLE
    //
    // Existing security behaviour preserved.
    //
    // Factory Manager access is provided
    // through separate read-only methods.
    //
    // Factory Managers cannot use Delivery
    // Person vehicle selection or GPS methods.
    //
    // Factory Manager stock replenishment
    // authorization is handled by:
    //
    // FactoryDeliveryStockController.java
    //
    // FactoryDeliveryStockService.java
    //
    // Sales Manager vehicle session authorization
    // remains inside SalesVehicleService.java.
    //
    // Existing GPS tracking remains restricted
    // to authorized delivery personnel.
    //
    // No existing role permissions are changed.
    // ==========================================

    private void requireDeliveryRole(

            Authentication authentication

    ) {

        if (
                authentication == null ||

                !authentication.isAuthenticated() ||

                (
                    authentication.getPrincipal()
                            instanceof String principal

                    &&

                    "anonymousUser".equals(principal)
                )
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Authentication required"
            );
        }

        boolean authorized =
                authentication.getAuthorities()

                        .stream()

                        .anyMatch(
                                authority ->

                                    "ROLE_DELIVERY_PERSON".equals(
                                            authority.getAuthority()
                                    )

                                    ||

                                    "DELIVERY_PERSON".equals(
                                            authority.getAuthority()
                                    )
                        );

        if (!authorized) {

            throw new AccessDeniedException(

                    "Only delivery personnel can access this operation"
            );
        }
    }

    // ==========================================
    // GET AUTHENTICATED USER ID
    //
    // Assumes authentication.getName()
    // contains the authenticated user's email.
    //
    // Existing email-based JWT authentication
    // functionality preserved.
    //
    // When lockUser is true, the user row is
    // locked during vehicle selection updates.
    //
    // Only an enabled delivery person account
    // can retrieve its selected vehicle or
    // upload location updates.
    //
    // No employee attendance, payroll, lunch,
    // leave or vehicle inventory changes
    // are performed here.
    // ==========================================

    private Long getAuthenticatedUserId(

            Authentication authentication,

            boolean lockUser

    ) {

        requireDeliveryRole(authentication);

        String email =
                authentication.getName();

        if (
                email == null ||

                email.isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Authenticated user email is missing"
            );
        }

        String sql =
                """
                SELECT id

                FROM public.app_users

                WHERE UPPER(email) = UPPER(?)

                  AND enabled = TRUE

                  AND role = 'DELIVERY_PERSON'
                """

                + (lockUser ? " FOR UPDATE" : "");

        List<Long> userIds =
                jdbcTemplate.query(

                        sql,

                        (rs, rowNum) ->
                                rs.getLong("id"),

                        email
                );

        if (userIds.isEmpty()) {

            throw new ResponseStatusException(

                    HttpStatus.FORBIDDEN,

                    "Active delivery person account not found"
            );
        }

        return userIds.get(0);
    }
}