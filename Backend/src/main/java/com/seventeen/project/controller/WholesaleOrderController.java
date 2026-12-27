package com.seventeen.project.controller;

import com.seventeen.project.dto.WholesaleOrderRequest;
import com.seventeen.project.dto.WholesaleOrderResponse;

import com.seventeen.project.service.WholesaleOrderService;

import jakarta.validation.Valid;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;

import java.util.List;

// =====================================================
// WHOLESALE ORDER CONTROLLER
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Main factory backend.
//
// Supports:
// 
// 1. Existing website wholesale checkout.
// 2. Authenticated conversational chatbot checkout.
// 3. Wholesale customer order history.
// 4. Individual wholesale order retrieval.
//
// Existing endpoints:
//
// POST /api/wholesale/orders
//
// GET /api/wholesale/orders
//
// GET /api/wholesale/orders/{orderId}
//
// IMPORTANT:
//
// The public chatbot microservice is responsible for
// preparing product selections, price calculations
// and preliminary wholesale quantity validation.
//
// Actual wholesale order creation remains controlled
// by the authenticated factory backend.
//
// The chatbot must complete the existing customer
// authentication and checkout process before submitting
// an actual wholesale order.
//
// No separate public chatbot order creation endpoint
// is introduced.
//
// Both website checkout and chatbot checkout use
// the existing authenticated wholesale order service.
// =====================================================

@RestController
@RequestMapping("/api/wholesale/orders")
public class WholesaleOrderController {

    // =====================================================
    // EXISTING WHOLESALE ORDER SERVICE
    //
    // Existing business logic remains inside the service.
    //
    // No direct database access from this controller.
    // No direct chatbot or Ollama processing.
    // =====================================================

    private final WholesaleOrderService orderService;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    //
    // No additional services are required.
    // =====================================================

    public WholesaleOrderController(
            WholesaleOrderService orderService
    ) {

        this.orderService =
                orderService;
    }

    // =====================================================
    // 1. PLACE WHOLESALE ORDER
    //
    // POST /api/wholesale/orders
    //
    // Supports both:
    //
    // - Existing website shopping cart checkout.
    // - Authenticated conversational chatbot checkout.
    //
    // Existing WholesaleOrderRequest remains unchanged.
    //
    // The authenticated wholesale customer identity
    // is obtained from the authenticated JWT principal.
    //
    // The frontend cannot choose the customer identity
    // by submitting another customer email or ID.
    //
    // IMPORTANT:
    //
    // Preliminary chatbot validation is not sufficient
    // authorization to create an actual wholesale order.
    //
    // The existing WholesaleOrderService remains
    // responsible for final business validation.
    //
    // Final validation should include:
    //
    // - Authenticated wholesale customer account.
    // - Customer account eligibility.
    // - Actual requested products and flavours.
    // - Product quantities.
    // - Current authoritative wholesale prices.
    // - Wholesale minimum quantity requirements.
    // - Applicable stock availability.
    // - Delivery information.
    // - Applicable payment method eligibility.
    // - Existing duplicate order prevention.
    //
    // The chatbot's preliminary product subtotal
    // must not replace authoritative backend pricing.
    //
    // Invalid quantities, invalid products or
    // below-minimum orders must be rejected by the
    // existing service-level business validation.
    //
    // Order creation does not automatically mean:
    //
    // - Payment has been completed.
    // - Bank transfer has been approved.
    // - Cheque has been cleared.
    // - Wholesale credit has been approved.
    // - Delivery has been completed.
    //
    // Existing payment and delivery services remain
    // responsible for their respective operations.
    //
    // Successful order creation returns HTTP 201.
    // =====================================================

    @PostMapping
    @PreAuthorize("hasAuthority('ROLE_WHOLESALE')")
    public ResponseEntity<WholesaleOrderResponse> placeOrder(

            @Valid
            @RequestBody
            WholesaleOrderRequest request,

            Authentication authentication

    ) {

        // ==========================================
        // AUTHENTICATED CUSTOMER IDENTITY
        //
        // Obtained from the current authenticated
        // Spring Security principal.
        //
        // No customer identity is taken from
        // separate frontend request parameters.
        // ==========================================

        String customerEmail =
                authentication.getName();

        // ==========================================
        // DELEGATE ACTUAL ORDER CREATION
        //
        // Both existing website checkout and
        // conversational chatbot checkout use
        // this same service method.
        //
        // The complete order request is passed
        // unchanged to WholesaleOrderService.
        //
        // The controller does not calculate prices,
        // modify product quantities, merge cart items
        // or approve payments.
        // ==========================================

        WholesaleOrderResponse response =
                orderService.placeOrder(
                        request,
                        customerEmail
                );

        // ==========================================
        // RETURN CREATED WHOLESALE ORDER
        //
        // Preserve HTTP 201 Created and the existing
        // WholesaleOrderResponse DTO.
        //
        // Private order responses must not be cached.
        // ==========================================

        return ResponseEntity

                .status(HttpStatus.CREATED)

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(response);
    }

    // =====================================================
    // 2. GET ALL WHOLESALE CUSTOMER ORDERS
    //
    // GET /api/wholesale/orders
    //
    // Existing My Orders functionality preserved.
    //
    // Retrieves orders belonging only to the current
    // authenticated wholesale customer.
    //
    // The customer email is obtained from the
    // authenticated JWT principal.
    //
    // No customer ID or email is accepted from
    // frontend request parameters.
    //
    // The existing service remains responsible for:
    //
    // - Authenticated wholesale customer validation.
    // - Enabled customer account validation.
    // - WHOLESALE role validation.
    // - Customer-specific order ownership.
    //
    // Orders may originate from either:
    //
    // - Existing website wholesale checkout.
    // - Conversational chatbot checkout.
    //
    // Both ordering methods use the same existing
    // wholesale order storage and service logic.
    //
    // Orders are returned with the existing response
    // fields, including:
    //
    // - Original order ID.
    // - Original creation timestamp.
    // - Original product prices.
    // - Product quantities and flavours.
    // - Order totals.
    // - Delivery address.
    // - Current delivery display status.
    // - Assigned vehicle number.
    // - Recorded payment method and status.
    //
    // Most recent orders are returned first according
    // to the existing service logic.
    //
    // If no orders exist, return HTTP 200 with an
    // empty JSON array.
    //
    // This endpoint is read-only.
    //
    // No existing orders, payments, stock quantities
    // or delivery assignments are modified.
    //
    // Verified invoice payment reconciliation remains
    // inside WholesaleInvoiceService and
    // WholesalePaymentService.
    // =====================================================

    @GetMapping
    @PreAuthorize("hasAuthority('ROLE_WHOLESALE')")
    public ResponseEntity<List<WholesaleOrderResponse>>
            getOrders(

                    Authentication authentication

            ) {

        // ==========================================
        // AUTHENTICATED CUSTOMER IDENTITY
        // ==========================================

        String customerEmail =
                authentication.getName();

        // ==========================================
        // RETRIEVE CUSTOMER-SPECIFIC ORDERS
        //
        // Preserve existing service logic.
        //
        // No separate chatbot-specific order history
        // is required.
        // ==========================================

        List<WholesaleOrderResponse> orders =
                orderService.getOrdersForCustomer(
                        customerEmail
                );

        // ==========================================
        // RETURN EXISTING ORDER HISTORY
        //
        // HTTP 200 with the existing list response.
        //
        // Private customer order history must not
        // be cached.
        // ==========================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(orders);
    }

    // =====================================================
    // 3. GET INDIVIDUAL WHOLESALE ORDER
    //
    // GET /api/wholesale/orders/{orderId}
    //
    // Existing individual order retrieval preserved.
    //
    // Supports viewing an order created through:
    //
    // - Existing website checkout.
    // - Conversational chatbot checkout.
    //
    // A wholesale customer can only retrieve an
    // order belonging to their own account.
    //
    // Customer ownership validation remains inside
    // WholesaleOrderService.
    //
    // This endpoint can be used by the authenticated
    // frontend to retrieve backend-confirmed order
    // information after successful order creation.
    //
    // The displayed order and payment information
    // must come from the actual stored backend order,
    // not from an AI-generated response.
    // =====================================================

    @GetMapping("/{orderId}")
    @PreAuthorize("hasAuthority('ROLE_WHOLESALE')")
    public ResponseEntity<WholesaleOrderResponse> getOrder(

            @PathVariable Long orderId,

            Authentication authentication

    ) {

        // ==========================================
        // AUTHENTICATED CUSTOMER IDENTITY
        // ==========================================

        String customerEmail =
                authentication.getName();

        // ==========================================
        // RETRIEVE VERIFIED CUSTOMER ORDER
        //
        // Existing service validates whether the
        // requested order belongs to this customer.
        //
        // No order or payment information is
        // generated by the chatbot.
        // ==========================================

        WholesaleOrderResponse response =
                orderService.getOrder(
                        orderId,
                        customerEmail
                );

        // ==========================================
        // RETURN EXISTING WHOLESALE ORDER
        //
        // Preserve HTTP 200 and the existing DTO.
        //
        // Private order details must not be cached.
        // ==========================================

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(response);
    }
}