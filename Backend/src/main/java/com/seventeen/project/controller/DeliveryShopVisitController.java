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

    public DeliveryShopVisitController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ==========================================
    // REQUEST DTO
    //
    // Existing request fields preserved.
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
    // ==========================================

    private long deliveryPersonId(Principal principal) {

        if (principal == null ||
            principal.getName() == null) {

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
    // ==========================================

    private String requiredText(
            String value,
            String field,
            int maxLength
    ) {

        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    field + " is required"
            );
        }

        String result = value.trim();

        if (result.length() > maxLength) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    field + " is too long"
            );
        }

        return result;
    }

    private String optionalText(
            String value,
            String field,
            int maxLength
    ) {

        if (value == null || value.isBlank()) {
            return null;
        }

        String result = value.trim();

        if (result.length() > maxLength) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    field + " is too long"
            );
        }

        return result;
    }

    // ==========================================
    // UPDATED: GET ALL SHARED SAVED SHOPS
    //
    // GET /api/delivery/shop-visits
    //
    // Previous functionality:
    //
    // Only shops registered by the currently
    // signed-in delivery person were returned.
    //
    // Updated functionality:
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
    // LA-2099
    //
    // No filtering by:
    //
    // 1. Original delivery person user ID.
    // 2. Original delivery vehicle number.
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
    // This is a read-only operation.
    //
    // No wholesale orders, stock quantities,
    // vehicle selections or saved shop
    // records are modified.
    // ==========================================

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>>
    getShopVisits(Principal principal) {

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
        // Removed:
        //
        // WHERE delivery_person_user_id = ?
        //
        // All saved manual shop locations are
        // now returned to authorized delivery
        // persons.
        //
        // LEFT JOIN retrieves the original
        // delivery person's name without
        // excluding existing shop records
        // when user information is unavailable.
        //
        // Existing camelCase response fields
        // remain compatible with the frontend.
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
    // No wholesale order is created.
    // No stock is modified.
    // ==========================================

    @PostMapping
    public ResponseEntity<Map<String, Object>>
    saveShopVisit(
            Principal principal,
            @RequestBody ShopVisitRequest request
    ) {

        // ======================================
        // IDENTIFY ORIGINAL DELIVERY PERSON
        // ======================================

        long personId = deliveryPersonId(principal);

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
        // VALIDATE GPS COORDINATES
        // ======================================

        Double latitude = request.latitude();

        Double longitude = request.longitude();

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
        // ======================================

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(Map.of(
                        "id", id,
                        "message", "Shop visit saved successfully"
                ));
    }
}