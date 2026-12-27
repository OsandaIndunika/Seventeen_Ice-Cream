package com.seventeen.project.controller;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/delivery/shop-visits")
@PreAuthorize("hasRole('DELIVERY_PERSON')")
public class DeliveryShopVisitController {

    private final JdbcTemplate jdbc;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing database dependency preserved.
    //
    // No additional vehicle tracking service,
    // repository or routing service is required.
    // ==========================================

    public DeliveryShopVisitController(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // ==========================================
    // REQUEST DTO
    //
    // Existing request fields preserved.
    //
    // GPS coordinates in this request represent
    // the selected customer shop location.
    //
    // They do NOT represent continuous delivery
    // vehicle movement.
    //
    // The delivery person's actual moving
    // vehicle location is handled independently
    // through:
    //
    // POST /api/delivery/vehicles/location
    //
    // DeliveryVehicleController.java
    //
    // DeliveryVehicleService.java
    //
    // Existing shop registration functionality
    // remains unchanged.
    // ==========================================

    public record ShopVisitRequest(

            String shopName,

            String shopAddress,

            String contactPerson,

            String phone,

            Double latitude,

            Double longitude,

            String vehicleNumber,

            String visitNotes

    ) {}

    // ==========================================
    // AUTHENTICATED DELIVERY PERSON
    //
    // Existing authentication and authorization
    // functionality preserved.
    //
    // Only active DELIVERY_PERSON accounts
    // can retrieve or register shop visits.
    //
    // Sharing saved shop locations does not
    // remove authentication requirements.
    //
    // Both existing delivery vehicles can
    // display the same authorized shop locations
    // alongside their individual live GPS
    // vehicle markers.
    //
    // Existing role permissions are unchanged.
    // ==========================================

    private long deliveryPersonId(
            Principal principal
    ) {

        if (
                principal == null ||

                principal.getName() == null
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Please sign in again"
            );
        }

        List<Long> ids = jdbc.queryForList(
                """
                SELECT id

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'DELIVERY_PERSON'

                  AND enabled = TRUE
                """,

                Long.class,

                principal.getName()
        );

        if (ids.size() != 1) {

            throw new ResponseStatusException(

                    HttpStatus.FORBIDDEN,

                    "Active delivery person account required"
            );
        }

        return ids.get(0);
    }

    // ==========================================
    // VALIDATION HELPERS
    //
    // Existing validation preserved.
    //
    // Shop registration requires valid text
    // information independently from whether
    // the vehicle's live GPS tracking is active.
    // ==========================================

    private String requiredText(

            String value,

            String field,

            int maxLength

    ) {

        if (
                value == null ||

                value.isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    field + " is required"
            );
        }

        String result =
                value.trim();

        if (result.length() > maxLength) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    field + " is too long"
            );
        }

        return result;
    }

    // ==========================================
    // OPTIONAL TEXT VALIDATION
    //
    // Existing optional registration fields
    // and maximum lengths remain unchanged.
    // ==========================================

    private String optionalText(

            String value,

            String field,

            int maxLength

    ) {

        if (
                value == null ||

                value.isBlank()
        ) {

            return null;
        }

        String result =
                value.trim();

        if (result.length() > maxLength) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    field + " is too long"
            );
        }

        return result;
    }

    // ==========================================
    // GET ALL SHARED SAVED SHOPS
    //
    // EXISTING ENDPOINT:
    //
    // GET /api/delivery/shop-visits
    //
    // Previous functionality:
    //
    // Only shops registered by the currently
    // signed-in delivery person were returned.
    //
    // Existing updated functionality:
    //
    // All previously registered manual shop
    // visits are shared between authorized
    // delivery persons.
    //
    // Delivery Person 1 and Delivery Person 2
    // can view the same saved shop locations,
    // regardless of their selected vehicle.
    //
    // Supported vehicles:
    //
    // LA-2398
    //
    // LA-2099
    //
    // No filtering by:
    //
    // 1. Original delivery person user ID.
    //
    // 2. Original delivery vehicle number.
    //
    // 3. Currently selected delivery vehicle.
    //
    // Authentication remains mandatory.
    //
    // The original delivery person's ID,
    // name and vehicle number are retained
    // in the response for accountability.
    //
    // Existing historical records remain
    // available even if the original delivery
    // person's account is later disabled.
    //
    // ==========================================
    // DELIVERY PERSON LIVE VEHICLE MAP
    // ==========================================
    //
    // Frontend component:
    //
    // DeliveryShopVisits.jsx
    //
    // Supporting live map components:
    //
    // LiveDeliveryVehicleMarker.jsx
    //
    // DeliveryVehicleTrail.jsx
    //
    // DeliveryMapControls.jsx
    //
    // Existing saved shops are displayed
    // alongside the current delivery vehicle.
    //
    // MAP MARKERS:
    //
    // Blue marker:
    //
    // Permanently saved shop location.
    //
    // Orange marker:
    //
    // Unsaved shop registration location.
    //
    // Green truck marker:
    //
    // Current selected delivery vehicle location.
    //
    // Green travelled line:
    //
    // Observed vehicle movement between
    // received GPS coordinates.
    //
    // Optional planned road route:
    //
    // Calculated separately using a routing
    // service and the selected shop coordinates.
    //
    // ==========================================
    // SEPARATE GPS SOURCES
    // ==========================================
    //
    // SAVED SHOP LOCATIONS:
    //
    // public.delivery_person_shop_visits
    //
    // These are retrieved by this controller.
    //
    // LIVE VEHICLE LOCATIONS:
    //
    // public.delivery_vehicles
    //
    // These are updated through the existing
    // DeliveryVehicleService.
    //
    // The delivery person's local live GPS
    // state can be displayed immediately on
    // the existing map without retrieving
    // vehicle coordinates through this API.
    //
    // No additional vehicle location query
    // is required when retrieving saved shops.
    //
    // ==========================================
    // SHARED SHOP DESTINATIONS
    // ==========================================
    //
    // Previously saved shop coordinates can
    // be used as destinations for either
    // existing delivery vehicle.
    //
    // Selecting a saved shop as a destination
    // does not modify the saved shop record.
    //
    // Vehicle movement does not change the
    // coordinates of existing shop markers.
    //
    // ==========================================
    // READ-ONLY OPERATION
    // ==========================================
    //
    // No wholesale orders, stock quantities,
    // vehicle selections or saved shop
    // records are modified.
    //
    // Existing live GPS history and latest
    // vehicle positions are not modified.
    // ==========================================

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>>
    getShopVisits(
            Principal principal
    ) {

        // ======================================
        // VERIFY AUTHENTICATED DELIVERY PERSON
        //
        // The returned ID is not used to filter
        // the shared saved shop locations.
        //
        // The method still verifies that the
        // current account is an active,
        // authorized delivery person.
        // ======================================

        deliveryPersonId(principal);

        // ======================================
        // RETRIEVE ALL SHARED SHOP VISITS
        //
        // Removed previous filtering:
        //
        // WHERE delivery_person_user_id = ?
        //
        // All saved manual shop locations are
        // returned to authorized delivery
        // persons.
        //
        // LEFT JOIN retrieves the original
        // delivery person's name without
        // excluding existing shop records
        // when user information is unavailable.
        //
        // Existing camelCase response fields
        // remain compatible with the frontend.
        //
        // The original latitude and longitude
        // represent the saved shop location.
        //
        // They must not be replaced with the
        // latest delivery vehicle coordinates.
        // ======================================

        List<Map<String, Object>> shops =
                jdbc.queryForList(
                        """
                        SELECT
                            s.id AS "id",

                            s.shop_name AS "shopName",

                            s.shop_address AS "shopAddress",

                            s.contact_person AS "contactPerson",

                            s.phone AS "phone",

                            s.latitude AS "latitude",

                            s.longitude AS "longitude",

                            s.vehicle_number AS "vehicleNumber",

                            s.visit_notes AS "visitNotes",

                            s.visited_at AS "visitedAt",

                            s.delivery_person_user_id
                                AS "deliveryPersonUserId",

                            u.full_name
                                AS "deliveryPersonName"

                        FROM public.delivery_person_shop_visits s

                        LEFT JOIN public.app_users u
                            ON u.id = s.delivery_person_user_id

                        ORDER BY
                            s.visited_at DESC,
                            s.id DESC
                        """
                );

        // ======================================
        // RETURN SHARED SAVED SHOP LOCATIONS
        //
        // Existing no-cache functionality
        // preserved.
        //
        // Every refresh retrieves current
        // saved shop records from PostgreSQL.
        //
        // The saved shop response remains
        // an array of shop records.
        //
        // Do not wrap the existing response
        // with additional vehicle GPS data.
        //
        // This preserves compatibility with:
        //
        // normalizeShopResponse()
        //
        // loadShops()
        //
        // savedShopsWithGps
        //
        // SavedShopMapBounds
        //
        // Existing saved shop markers.
        //
        // The live vehicle marker is rendered
        // independently using frontend GPS state.
        // ======================================

        return ResponseEntity.ok()
                .cacheControl(
                    org.springframework.http.CacheControl.noStore()
                )
                .body(shops);
    }

    // ==========================================
    // SAVE MANUAL SHOP VISIT
    //
    // EXISTING ENDPOINT:
    //
    // POST /api/delivery/shop-visits
    //
    // Existing registration functionality
    // remains unchanged.
    //
    // Location can be obtained by GPS or
    // manually selected on the map.
    //
    // The authenticated delivery person's
    // original user ID is still recorded.
    //
    // The submitted vehicle number is still
    // recorded using the existing workflow.
    //
    // Newly registered shop visits become
    // visible to other authorized delivery
    // persons when they refresh their maps.
    //
    // ==========================================
    // SHOP LOCATION REGISTRATION
    // ==========================================
    //
    // The submitted GPS coordinates represent
    // the intended customer shop location.
    //
    // The delivery person explicitly chooses
    // this point using:
    //
    // 1. The Use Current GPS Location button.
    //
    // 2. Manual map location selection.
    //
    // 3. Existing latitude and longitude
    //    input fields.
    //
    // The frontend's live vehicle tracking
    // coordinates remain independent.
    //
    // Vehicle movement does not automatically
    // update the new shop registration fields.
    //
    // Navigating towards an existing shop does
    // not automatically create a new shop visit.
    //
    // A new shop visit is inserted only when
    // the delivery person submits the existing
    // Save Shop Visit operation.
    //
    // ==========================================
    // VEHICLE GPS DATA PRESERVATION
    // ==========================================
    //
    // Saving a customer shop does NOT:
    //
    // - Change the vehicle's current GPS.
    //
    // - Change the vehicle's last GPS update.
    //
    // - Change the vehicle's availability.
    //
    // - Start or stop vehicle tracking.
    //
    // - Clear the travelled vehicle path.
    //
    // - Create a route history record.
    //
    // - Select another delivery vehicle.
    //
    // ==========================================
    // EXISTING BUSINESS FUNCTIONALITY
    // ==========================================
    //
    // No wholesale order is created.
    //
    // No physical vehicle stock is modified.
    //
    // No production batch quantity is modified.
    //
    // No customer payment is created.
    //
    // No delivery assignment is modified.
    //
    // Existing purchase history remains
    // independent from manual shop registration.
    // ==========================================

    @PostMapping
    public ResponseEntity<Map<String, Object>>
    saveShopVisit(

            Principal principal,

            @RequestBody ShopVisitRequest request

    ) {

        // ======================================
        // IDENTIFY ORIGINAL DELIVERY PERSON
        //
        // Existing authenticated user resolution
        // remains unchanged.
        // ======================================

        long personId =
                deliveryPersonId(principal);

        // ======================================
        // VALIDATE REQUEST
        // ======================================

        if (request == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Shop details are required"
            );
        }

        // ======================================
        // VALIDATE SHOP NAME
        // ======================================

        String shopName = requiredText(

                request.shopName(),

                "Shop name",

                150
        );

        // ======================================
        // VALIDATE SHOP ADDRESS
        // ======================================

        String shopAddress = requiredText(

                request.shopAddress(),

                "Shop address",

                2000
        );

        // ======================================
        // VALIDATE CONTACT PERSON
        // ======================================

        String contactPerson = optionalText(

                request.contactPerson(),

                "Contact person",

                150
        );

        // ======================================
        // VALIDATE PHONE NUMBER
        // ======================================

        String phone = optionalText(

                request.phone(),

                "Phone",

                30
        );

        // ======================================
        // VALIDATE VEHICLE NUMBER
        //
        // Existing vehicle registration
        // functionality preserved.
        //
        // The submitted vehicle number is
        // recorded for historical shop visit
        // information.
        //
        // It is not used to update the active
        // delivery vehicle's live GPS location.
        //
        // Existing selected vehicle handling
        // remains inside DeliveryVehicleService.
        // ======================================

        String vehicleNumber = optionalText(

                request.vehicleNumber(),

                "Vehicle number",

                30
        );

        // ======================================
        // VALIDATE VISIT NOTES
        // ======================================

        String notes = optionalText(

                request.visitNotes(),

                "Visit notes",

                2000
        );

        // ======================================
        // VALIDATE SELECTED SHOP GPS COORDINATES
        //
        // These values originate from the
        // shop registration request.
        //
        // Do not retrieve the latest vehicle
        // location and use it as a substitute.
        //
        // A saved shop location remains fixed
        // even while the delivery vehicle
        // continues moving.
        //
        // Existing coordinate validation:
        //
        // Latitude:
        //
        // -90 to +90.
        //
        // Longitude:
        //
        // -180 to +180.
        //
        // Null, infinite and NaN values are
        // rejected.
        // ======================================

        Double latitude =
                request.latitude();

        Double longitude =
                request.longitude();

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

                    "Select a valid shop GPS location"
            );
        }

        // ======================================
        // SAVE SHOP VISIT INTO POSTGRESQL
        //
        // Existing INSERT query preserved.
        //
        // The original delivery person ID
        // remains associated with the shop.
        //
        // The original vehicle number is
        // preserved for historical reference.
        //
        // Shared visibility does not change
        // the ownership or registration
        // information of existing records.
        //
        // The original selected shop latitude
        // and longitude are stored exactly
        // as accepted by the existing validation.
        //
        // No delivery vehicle coordinates
        // are modified by this INSERT.
        //
        // No new GPS tracking record is
        // created by this operation.
        // ======================================

        Long id = jdbc.queryForObject(
                """
                INSERT INTO public.delivery_person_shop_visits (
                    delivery_person_user_id,
                    shop_name,
                    shop_address,
                    contact_person,
                    phone,
                    latitude,
                    longitude,
                    vehicle_number,
                    visit_notes
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """,

                Long.class,

                personId,

                shopName,

                shopAddress,

                contactPerson,

                phone,

                latitude,

                longitude,

                vehicleNumber,

                notes
        );

        // ======================================
        // RETURN SUCCESSFUL REGISTRATION
        //
        // Existing HTTP status and response
        // structure preserved.
        //
        // HTTP 201 CREATED.
        //
        // The frontend can reload the existing
        // saved shop records after registration.
        //
        // The newly saved shop will appear
        // as a blue saved shop marker.
        //
        // Live vehicle tracking continues
        // independently from shop registration.
        //
        // No duplicate GPS watcher or vehicle
        // location request is created here.
        // ======================================

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(Map.of(

                        "id", id,

                        "message",
                        "Shop visit saved successfully"
                ));
    }
}