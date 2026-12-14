package com.seventeen.project.controller;

import com.seventeen.project.service.DeliveryOrderService;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/delivery")
public class DeliveryOrderController {

    private final DeliveryOrderService service;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // ==========================================

    public DeliveryOrderController(
            DeliveryOrderService service
    ) {
        this.service = service;
    }

    // ==========================================
    // EXISTING REQUEST RECORDS
    // ==========================================

    public record LocationRequest(
            double latitude,
            double longitude
    ) {}

    public record StatusRequest(
            String status
    ) {}

    // ==========================================
    // 1. UPDATE DELIVERY PERSON LOCATION
    //
    // POST /api/delivery/location
    //
    // Existing GPS tracking functionality
    // remains completely unchanged.
    //
    // The authenticated delivery person
    // is identified using the JWT identity.
    //
    // No product or inventory modifications
    // are performed by this endpoint.
    // ==========================================

    @PostMapping("/location")
    public Map<String, String> updateLocation(
            @RequestBody LocationRequest request,
            Authentication authentication
    ) {

        service.updateLocation(
                authentication.getName(),
                request.latitude(),
                request.longitude()
        );

        return Map.of(
                "message",
                "Location updated"
        );
    }

    // ==========================================
    // 2. GET DELIVERY PERSON'S ASSIGNED ORDERS
    //
    // GET /api/delivery/orders
    //
    // Existing delivery person authorization
    // and assigned-order retrieval preserved.
    //
    // DeliveryOrderService now includes
    // the actual product size / capacity
    // from public.wholesale_products.
    //
    // ==========================================
    // ORDER ITEM RESPONSE
    // ==========================================
    //
    // Each item contains:
    //
    // id
    // productId
    // productName
    // size
    // productSize
    // flavour
    // quantity
    // unitPrice
    // subtotal
    //
    // ==========================================
    // PRODUCT SIZE EXAMPLES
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
    // ice-packet    -> 1 packet
    //
    // popsicle      -> 1 piece
    //
    // yoghurt-drink -> 1 bottle
    //
    // ==========================================
    // DATABASE RELATIONSHIP
    // ==========================================
    //
    // wholesale_order_items.product_id
    //
    //             |
    //             v
    //
    // wholesale_products.id
    //
    // Product capacity is retrieved using
    // wholesale_products.size.
    //
    // Historical quantity, unit price and
    // subtotal remain unchanged.
    //
    // No new request parameters are required.
    //
    // No new endpoint is required.
    //
    // Existing response structure preserved.
    //
    // All product details are returned directly
    // from DeliveryOrderService without removing
    // or modifying the new product size fields.
    // ==========================================

    @GetMapping("/orders")
    public List<Map<String, Object>> myOrders(
            Authentication authentication
    ) {

        return service.getAssignedOrders(
                authentication.getName()
        );
    }

    // ==========================================
    // 3. UPDATE DELIVERY ORDER STATUS
    //
    // PATCH /api/delivery/orders/{id}/status
    //
    // Existing functionality preserved.
    //
    // Supported status:
    //
    // DELIVERED
    //
    // DeliveryOrderService delegates delivery
    // completion to DeliveryClaimService.
    //
    // This prevents duplicate delivery
    // processing and inconsistent status rules.
    //
    // Product size information is display-only
    // and does not affect this operation.
    //
    // Existing delivery completion,
    // authorization and stock deduction
    // workflows remain unchanged.
    // ==========================================

    @PatchMapping("/orders/{id}/status")
    public Map<String, String> updateStatus(
            @PathVariable long id,

            @RequestBody StatusRequest request,

            Authentication authentication
    ) {

        if (!"DELIVERED".equals(request.status())) {

            throw new org.springframework.web.server
                    .ResponseStatusException(

                        org.springframework.http
                                .HttpStatus.BAD_REQUEST,

                        "Only DELIVERED is supported"
                    );
        }

        service.markDelivered(
                authentication.getName(),
                id
        );

        return Map.of(
                "status",
                "DELIVERED"
        );
    }
}