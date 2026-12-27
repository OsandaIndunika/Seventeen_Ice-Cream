package com.seventeen.project.controller;

import com.seventeen.project.dto.WholesaleInvoiceDto;

import com.seventeen.project.service.WholesaleInvoiceService;

import org.springframework.http.HttpStatus;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;

import java.util.List;
import java.util.Map;

// =====================================================
// WHOLESALE CUSTOMER INVOICE CONTROLLER
//
// Base endpoint:
//
// /api/wholesale/invoices
//
// Supported operations:
//
// GET /api/wholesale/invoices
//
// GET /api/wholesale/invoices/summary
//
// GET /api/wholesale/invoices/{orderId}
//
// Only authenticated wholesale customers are
// authorized to retrieve invoices.
//
// Customer ownership is verified inside
// WholesaleInvoiceService.
//
// No POST, PUT, PATCH or DELETE operations.
//
// Existing wholesale order placement,
// payments, stock management and delivery
// functionalities remain unchanged.
// =====================================================

@RestController
@RequestMapping("/api/wholesale/invoices")
@PreAuthorize("hasRole('WHOLESALE')")
public class WholesaleInvoiceController {

    // ==========================================
    // INVOICE SERVICE
    // ==========================================

    private final WholesaleInvoiceService service;

    // ==========================================
    // CONSTRUCTOR
    // ==========================================

    public WholesaleInvoiceController(
            WholesaleInvoiceService service
    ) {

        this.service = service;
    }

    // ==========================================
    // GET ALL CUSTOMER INVOICES
    //
    // GET /api/wholesale/invoices
    //
    // Returns all eligible order-based
    // invoices belonging to the authenticated
    // wholesale customer.
    //
    // Most recently created orders first.
    //
    // Supports existing and newly placed
    // wholesale website orders.
    //
    // No customer ID request parameter
    // is accepted.
    // ==========================================

    @GetMapping
    public List<WholesaleInvoiceDto>
            getInvoices(
                    Principal principal
            ) {

        String customerEmail =
                requireCustomerEmail(
                        principal
                );

        return service.getInvoicesForCustomer(
                customerEmail
        );
    }

    // ==========================================
    // GET CUSTOMER INVOICE SUMMARY
    //
    // GET /api/wholesale/invoices/summary
    //
    // Supports frontend summary cards:
    //
    // - Total invoices.
    // - Total invoiced amount.
    // - Total paid amount.
    // - Outstanding balance.
    // - Paid invoice count.
    // - Pending invoice count.
    // - Partially paid invoices.
    // - Unverified invoices.
    //
    // Only the authenticated customer's
    // invoices are included.
    // ==========================================

    @GetMapping("/summary")
    public Map<String, Object>
            getInvoiceSummary(
                    Principal principal
            ) {

        String customerEmail =
                requireCustomerEmail(
                        principal
                );

        return service.getInvoiceSummary(
                customerEmail
        );
    }

    // ==========================================
    // GET INDIVIDUAL WHOLESALE INVOICE
    //
    // GET /api/wholesale/invoices/{orderId}
    //
    // Used by:
    //
    // - View invoice.
    // - Invoice details modal.
    // - Download invoice PDF.
    // - Print invoice.
    //
    // Numeric order IDs only.
    //
    // A customer cannot retrieve an invoice
    // belonging to another wholesale account.
    // ==========================================

    @GetMapping("/{orderId:[0-9]+}")
    public WholesaleInvoiceDto getInvoice(
            @PathVariable("orderId")
            Long orderId,

            Principal principal
    ) {

        String customerEmail =
                requireCustomerEmail(
                        principal
                );

        return service.getInvoice(
                orderId,
                customerEmail
        );
    }

    // ==========================================
    // AUTHENTICATED CUSTOMER EMAIL
    //
    // Existing JWT authentication provides
    // the authenticated principal.
    //
    // Never trust an email or customer ID
    // supplied through a frontend query
    // parameter or request body.
    // ==========================================

    private String requireCustomerEmail(
            Principal principal
    ) {

        if (
                principal == null ||

                principal.getName() == null ||

                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,

                    "Authentication is required."
            );
        }

        return principal.getName()
                .trim();
    }
}