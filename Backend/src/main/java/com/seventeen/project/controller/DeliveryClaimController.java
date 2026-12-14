package com.seventeen.project.controller;

import com.seventeen.project.service.DeliveryClaimService;
import com.seventeen.project.service.DeliveryClaimService.DeliveryOrderView;
import com.seventeen.project.service.DeliveryOrderLocationService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;

import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/delivery/claims")
@PreAuthorize("hasRole('DELIVERY_PERSON')")
public class DeliveryClaimController {

    // ==========================================
    // SERVICES
    //
    // Existing service dependencies preserved.
    // ==========================================

    private final DeliveryClaimService claimService;

    private final DeliveryOrderLocationService locationService;

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public DeliveryClaimController(
            DeliveryClaimService claimService,
            DeliveryOrderLocationService locationService
    ) {

        this.claimService = claimService;

        this.locationService = locationService;
    }

    // ==========================================
    // CHECK AUTHENTICATION
    //
    // Existing authentication behaviour
    // remains unchanged.
    // ==========================================

    private void requireAuthentication(
            Authentication authentication
    ) {

        if (
                authentication == null ||

                !authentication.isAuthenticated() ||

                "anonymousUser".equals(
                        String.valueOf(
                                authentication.getPrincipal()
                        )
                )
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,

                    "Please log in as a delivery person"
            );
        }
    }

    // ==========================================
    // VALIDATE ORDER ID
    // ==========================================

    private void validateOrderId(
            Long orderId
    ) {

        if (
                orderId == null ||

                orderId <= 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,

                    "Invalid wholesale order ID"
            );
        }
    }

    // ==========================================
    // 1. GET ALL VISIBLE DELIVERY ORDERS
    //
    // GET /api/delivery/claims/orders
    //
    // EXISTING FUNCTIONALITY:
    //
    // - Unclaimed orders are visible to
    //   delivery persons with selected vehicles.
    //
    // - Claimed orders are visible to the
    //   assigned vehicle.
    //
    // - Existing customer details.
    //
    // - Existing delivery assignment details.
    //
    // - Existing payment information.
    //
    // - Original saved order quantities,
    //   prices and subtotals.
    //
    // ==========================================
    // UPDATED: PRODUCT SIZE INFORMATION
    // ==========================================
    //
    // DeliveryClaimService.OrderItemView
    // now contains two additional fields:
    //
    // size
    //
    // productSize
    //
    // Both fields contain the actual product
    // capacity retrieved from:
    //
    // public.wholesale_products.size
    //
    // Database relationship:
    //
    // wholesale_order_items.product_id
    //
    //              |
    //              v
    //
    // wholesale_products.id
    //
    // ==========================================
    // SUPPORTED PRODUCT SIZES
    // ==========================================
    //
    // 500ml-tub     -> 500ml
    //
    // 1l-tub        -> 1 Litre
    //
    // 2l-tub        -> 2 Litres
    //
    // 4l-bag        -> 4 Litres
    //
    // ice-cream-cup -> 80ml
    //
    // popsicle      -> 1 piece
    //
    // ice-packet    -> 1 packet
    //
    // yoghurt-drink -> 1 bottle
    //
    // ==========================================
    // ORDER ITEM RESPONSE
    // ==========================================
    //
    // Each order contains items with:
    //
    // id
    // productId
    // productName
    // flavour
    // quantity
    // unitPrice
    // subtotal
    // size
    // productSize
    //
    // Example:
    //
    // {
    //   "productId": "2l-tub",
    //   "productName": "Ice Cream Tub",
    //   "flavour": "Vanilla",
    //   "quantity": 5,
    //   "unitPrice": 824.00,
    //   "subtotal": 4120.00,
    //   "size": "2 Litres",
    //   "productSize": "2 Litres"
    // }
    //
    // ==========================================
    // IMPORTANT
    // ==========================================
    //
    // DeliveryClaimService is responsible for
    // retrieving the actual product size.
    //
    // This controller directly returns the
    // existing DeliveryOrderView records.
    //
    // Spring Boot automatically serializes
    // the new OrderItemView record fields.
    //
    // No manual response reconstruction
    // or additional database query is needed.
    //
    // Product size is available for:
    //
    // WAITING
    // PROCESSING
    // ON_THE_WAY
    // DELIVERED
    //
    // Missing product size remains null.
    //
    // No changes to stock deductions,
    // delivery ownership or payment calculations.
    // ==========================================

    @GetMapping("/orders")
    public ResponseEntity<List<DeliveryOrderView>>
            getOrders(
                    Authentication authentication
            ) {

        // --------------------------------------
        // 1. VERIFY AUTHENTICATED DELIVERY PERSON
        // --------------------------------------

        requireAuthentication(authentication);

        // --------------------------------------
        // 2. RETRIEVE EXISTING DELIVERY ORDERS
        //
        // The updated service retrieves actual
        // product sizes inside loadItems().
        //
        // Each DeliveryOrderView contains its
        // original order item records, including
        // size and productSize.
        // --------------------------------------

        List<DeliveryOrderView> orders =
                claimService.getDashboardOrders(
                        authentication
                );

        // --------------------------------------
        // 3. RETURN COMPLETE ORDER RESPONSE
        //
        // Existing JSON array structure
        // remains unchanged.
        //
        // Do not remove or replace existing
        // product, quantity or payment fields.
        //
        // Spring Boot automatically includes
        // the new size and productSize fields.
        // --------------------------------------

        return ResponseEntity.ok(orders);
    }

    // ==========================================
    // 2. GET WHOLESALE SHOP LOCATIONS
    //
    // GET /api/delivery/claims/order-locations
    //
    // Returns:
    //
    // - orderId
    // - shopName
    // - phone
    // - deliveryAddress
    // - deliveryLatitude
    // - deliveryLongitude
    //
    // Required for Google Maps directions.
    //
    // Existing location functionality
    // remains unchanged.
    //
    // Product size information is not
    // required by this endpoint.
    // ==========================================

    @GetMapping("/order-locations")
    public ResponseEntity<List<Map<String, Object>>>
            getOrderLocations(
                    Authentication authentication
            ) {

        requireAuthentication(authentication);

        List<Map<String, Object>> locations =
                locationService.getOrderLocations();

        return ResponseEntity.ok(locations);
    }

    // ==========================================
    // 3. CLAIM WHOLESALE ORDER
    //
    // POST /api/delivery/claims/orders/{orderId}/claim
    //
    // WAITING -> PROCESSING
    //
    // Existing manual claiming functionality
    // remains unchanged.
    //
    // No additional product size parameter
    // is required.
    //
    // No physical stock deduction occurs
    // when an order is claimed.
    //
    // DeliveryClaimService continues to
    // manage order ownership, selected vehicle
    // validation and duplicate claim protection.
    // ==========================================

    @PostMapping("/orders/{orderId}/claim")
    public ResponseEntity<Map<String, Object>>
            claimOrder(

                    Authentication authentication,

                    @PathVariable("orderId")
                    Long orderId
            ) {

        requireAuthentication(authentication);

        validateOrderId(orderId);

        claimService.claimOrder(
                authentication,
                orderId
        );

        return ResponseEntity.ok(

                successResponse(

                        orderId,

                        "PROCESSING",

                        "Order claimed successfully"
                )
        );
    }

    // ==========================================
    // 4. MARK ORDER ON THE WAY
    //
    // POST /api/delivery/claims/orders/{orderId}/on-the-way
    //
    // PROCESSING -> ON_THE_WAY
    //
    // Existing functionality preserved.
    //
    // Product size is display-only.
    //
    // This operation does not modify:
    //
    // - Product size.
    // - Ordered quantity.
    // - Wholesale prices.
    // - Payment information.
    // - Physical vehicle inventory.
    // ==========================================

    @PostMapping("/orders/{orderId}/on-the-way")
    public ResponseEntity<Map<String, Object>>
            markOnTheWay(

                    Authentication authentication,

                    @PathVariable("orderId")
                    Long orderId
            ) {

        requireAuthentication(authentication);

        validateOrderId(orderId);

        claimService.markOnTheWay(
                authentication,
                orderId
        );

        return ResponseEntity.ok(

                successResponse(

                        orderId,

                        "ON_THE_WAY",

                        "Order is now on the way"
                )
        );
    }

    // ==========================================
    // 5. MARK ORDER DELIVERED
    //
    // POST /api/delivery/claims/orders/{orderId}/delivered
    //
    // ON_THE_WAY -> DELIVERED
    //
    // Existing delivery completion
    // functionality remains unchanged.
    //
    // DeliveryClaimService handles:
    //
    // 1. Authenticated delivery person.
    //
    // 2. Selected vehicle validation.
    //
    // 3. Delivery assignment ownership.
    //
    // 4. Valid delivery status transitions.
    //
    // 5. Original saved product quantities.
    //
    // 6. Aggregate vehicle stock deduction.
    //
    // 7. Production batch stock deduction.
    //
    // 8. Duplicate stock deduction protection.
    //
    // 9. Original delivery completion timestamp.
    //
    // 10. Admin Sales Monitoring integration.
    //
    // ==========================================
    // PRODUCT SIZE INFORMATION
    // ==========================================
    //
    // Product size is display-only.
    //
    // Existing stock deduction continues to
    // use the saved:
    //
    // product_id
    // flavour
    // quantity
    //
    // The product ID already identifies the
    // corresponding product variant and size.
    //
    // No size value is accepted from the
    // React frontend during delivery completion.
    //
    // No new sales bill or payment record
    // is created by this controller.
    // ==========================================

    @PostMapping("/orders/{orderId}/delivered")
    public ResponseEntity<Map<String, Object>>
            markDelivered(

                    Authentication authentication,

                    @PathVariable("orderId")
                    Long orderId
            ) {

        requireAuthentication(authentication);

        validateOrderId(orderId);

        claimService.markDelivered(
                authentication,
                orderId
        );

        return ResponseEntity.ok(

                successResponse(

                        orderId,

                        "DELIVERED",

                        "Order delivered successfully"
                )
        );
    }

    // ==========================================
    // 6. SUCCESS RESPONSE
    //
    // Existing response structure preserved.
    //
    // Used by:
    //
    // - Claim Order
    // - Mark On The Way
    // - Mark Delivered
    //
    // Product size information is retrieved
    // through GET /orders and is not required
    // in these action responses.
    // ==========================================

    private Map<String, Object> successResponse(

            Long orderId,

            String status,

            String message
    ) {

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                true
        );

        response.put(
                "message",
                message
        );

        response.put(
                "orderId",
                orderId
        );

        response.put(
                "status",
                status
        );

        return response;
    }

    // ==========================================
    // 7. HANDLE EXPECTED DELIVERY ERRORS
    //
    // Existing error response preserved.
    //
    // Includes errors related to:
    //
    // - Authentication.
    // - Invalid order IDs.
    // - Vehicle selection.
    // - Duplicate claims.
    // - Invalid delivery status transitions.
    // - Insufficient vehicle inventory.
    // - Stock reconciliation.
    //
    // Missing historical product size
    // information does not independently
    // cause an order retrieval error.
    // ==========================================

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>>
            handleResponseStatusException(
                    ResponseStatusException ex
            ) {

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                false
        );

        response.put(

                "message",

                ex.getReason() != null
                        ? ex.getReason()
                        : "Delivery request failed"
        );

        response.put(

                "status",

                ex.getStatusCode().value()
        );

        return ResponseEntity

                .status(ex.getStatusCode())

                .body(response);
    }
}