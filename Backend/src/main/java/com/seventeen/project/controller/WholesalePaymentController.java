package com.seventeen.project.controller;

import com.seventeen.project.service.WholesalePaymentService;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

// =====================================================
// WHOLESALE PAYMENT CONTROLLER
//
// Seventeen Ice Cream - Sathutu Sina Dairies
//
// Main factory backend.
//
// Supports:
//
// - Existing website wholesale payments.
// - Authenticated conversational chatbot payments.
// - Customer-specific payment summaries.
// - Wholesale bank transfer receipt uploads.
// - Existing payment verification workflow.
//
// Existing endpoints:
//
// GET /api/wholesale/payments/orders/{orderId}
//
// POST /api/wholesale/payments/orders/{orderId}/bank-slip
//
// IMPORTANT:
//
// The public chatbot microservice does not process,
// approve or confirm actual wholesale payments.
//
// Actual payment-related operations are performed
// through the authenticated factory backend.
//
// Both normal website checkout and conversational
// chatbot checkout use the existing payment APIs.
//
// Creating a wholesale order does not automatically
// mean that a payment has been received.
//
// Uploading a bank slip does not automatically mean
// that the bank transfer has been approved.
//
// Bank transfer verification remains controlled by
// the existing administrator payment workflow.
// =====================================================

@RestController
@RequestMapping("/api/wholesale/payments")
@PreAuthorize("hasRole('WHOLESALE')")
public class WholesalePaymentController {

    // =====================================================
    // EXISTING WHOLESALE PAYMENT SERVICE
    //
    // All actual payment-related business logic
    // remains inside WholesalePaymentService.
    //
    // No direct database access from this controller.
    // No direct AI request processing.
    // No automatic payment approval.
    // =====================================================

    private final WholesalePaymentService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    //
    // No additional services are required.
    // =====================================================

    public WholesalePaymentController(
            WholesalePaymentService service
    ) {

        this.service =
                service;
    }

    // =====================================================
    // 1. GET WHOLESALE ORDER PAYMENT SUMMARY
    //
    // GET /api/wholesale/payments/orders/{orderId}
    //
    // Example:
    //
    // GET /api/wholesale/payments/orders/24
    //
    // Supports:
    //
    // - Existing My Orders payment information.
    // - Existing website payment details.
    // - Conversational chatbot payment information.
    // - Backend-confirmed payment status.
    // - Existing payment records.
    // - Existing outstanding balance information.
    //
    // The exact summary fields are determined by
    // WholesalePaymentService.
    //
    // The authenticated wholesale customer identity
    // is obtained from the current Spring Security
    // principal.
    //
    // No customer email or ID is accepted separately
    // from the frontend request.
    //
    // Existing customer-specific ownership validation
    // remains inside WholesalePaymentService.
    //
    // Payment information must come from the verified
    // backend summary, not from conversation history
    // or an AI-generated answer.
    //
    // This endpoint is read-only.
    //
    // No order, payment or delivery information
    // is modified.
    //
    // Existing Map response format preserved.
    // =====================================================

    @GetMapping("/orders/{orderId}")
    public Map<String, Object> summary(

            @PathVariable long orderId,

            Authentication auth

    ) {

        // =============================================
        // AUTHENTICATED WHOLESALE CUSTOMER
        //
        // Obtained from the authenticated principal.
        // =============================================

        String customerEmail =
                auth.getName();

        // =============================================
        // RETRIEVE CUSTOMER PAYMENT SUMMARY
        //
        // The existing service is responsible for
        // determining payment details for the
        // supplied customer and wholesale order.
        //
        // No payment state is generated or modified
        // by the controller.
        // =============================================

        return service.summaryForCustomer(
                customerEmail,
                orderId
        );
    }

    // =====================================================
    // 2. UPLOAD BANK TRANSFER PAYMENT SLIP
    //
    // POST /api/wholesale/payments/orders/{orderId}/bank-slip
    //
    // Content-Type:
    //
    // multipart/form-data
    //
    // Existing multipart fields:
    //
    // receiptKey - UUID
    // amount     - BigDecimal
    // file       - MultipartFile
    //
    // Supports:
    //
    // - Existing My Orders bank slip uploads.
    // - Existing website checkout bank slip uploads.
    // - Conversational chatbot bank slip uploads.
    //
    // IMPORTANT:
    //
    // The customer must first create an actual
    // authenticated wholesale order.
    //
    // The frontend must obtain the actual order ID
    // returned by WholesaleOrderService.
    //
    // Example:
    //
    // Actual order ID: 24
    //
    // POST:
    //
    // /api/wholesale/payments/orders/24/bank-slip
    //
    // The chatbot must not generate an artificial
    // order ID or submit a preliminary selection ID.
    //
    // The receipt key identifies the receipt
    // submission for the existing service's
    // duplicate receipt handling.
    //
    // Existing payment service remains responsible
    // for validating:
    //
    // - Authenticated customer.
    // - Customer-specific order ownership.
    // - Applicable payment method.
    // - Submitted payment amount.
    // - File validity and permitted content.
    // - Duplicate receipt submission.
    // - Remaining payable amount.
    //
    // These business checks must be enforced inside
    // WholesalePaymentService.
    //
    // The submitted amount does not represent
    // an already approved payment.
    //
    // Uploading a bank slip must not automatically
    // mark the order as paid.
    //
    // Administrator verification remains separate.
    //
    // Successful upload returns:
    //
    // HTTP 204 No Content
    //
    // The frontend can then retrieve the current
    // payment summary using the existing GET endpoint.
    // =====================================================

    @PostMapping(
            value = "/orders/{orderId}/bank-slip",

            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<Void> uploadSlip(

            @PathVariable long orderId,

            @RequestParam UUID receiptKey,

            @RequestParam BigDecimal amount,

            @RequestPart("file") MultipartFile file,

            Authentication auth

    ) {

        // =============================================
        // AUTHENTICATED WHOLESALE CUSTOMER
        //
        // The customer identity is obtained from
        // the authenticated principal.
        //
        // The chatbot cannot choose another
        // customer's identity.
        // =============================================

        String customerEmail =
                auth.getName();

        // =============================================
        // DELEGATE BANK SLIP SUBMISSION
        //
        // Existing service signature preserved.
        //
        // All supplied receipt information is passed
        // to the existing payment service.
        //
        // No payment amount is recalculated here.
        // No receipt verification is performed here.
        // No payment approval is performed here.
        //
        // Sensitive receipt details and uploaded
        // file contents are not logged.
        // =============================================

        service.uploadBankSlip(
                customerEmail,
                orderId,
                receiptKey,
                amount,
                file
        );

        // =============================================
        // RETURN SUCCESSFUL RECEIPT SUBMISSION
        //
        // Existing HTTP 204 No Content response
        // remains unchanged.
        //
        // This means the receipt submission was
        // successfully processed by the service.
        //
        // It does NOT mean the bank transfer
        // has been approved or payment completed.
        //
        // NEW:
        //
        // Explicitly prevent caching of the
        // payment upload response.
        // =============================================

        return ResponseEntity

                .noContent()

                .cacheControl(
                        CacheControl.noStore()
                )

                .build();
    }
}