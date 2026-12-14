package com.seventeen.project.controller;

import com.seventeen.project.dto.RecordPaymentRequest;
import com.seventeen.project.service.WholesalePaymentService;

import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.core.io.FileSystemResource;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/sales/payments")
@PreAuthorize("hasRole('SALES_MANAGER')")
public class SalesPaymentController {

    // =====================================================
    // EXISTING SERVICE
    //
    // WholesalePaymentService handles wholesale customer
    // payment operations.
    //
    // A separate SalesPaymentService is not required.
    //
    // Existing direct-sales invoice payments are handled
    // separately by:
    //
    // SalesBillingService.java
    // SalesBillPaymentService.java
    //
    // Existing wholesale customer order payments remain
    // handled by WholesalePaymentService.java.
    // =====================================================

    private final WholesalePaymentService service;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public SalesPaymentController(
            WholesalePaymentService service
    ) {

        this.service = service;
    }

    // =====================================================
    // NEW: VALIDATE AUTHENTICATED SALES MANAGER
    //
    // The authenticated email is obtained from the
    // existing JWT authentication context.
    //
    // The frontend cannot supply another Sales Manager's
    // identity through the request body.
    //
    // Existing SALES_MANAGER role authorization remains
    // enforced through:
    //
    // SecurityConfig.java
    //
    // @PreAuthorize("hasRole('SALES_MANAGER')")
    //
    // WholesalePaymentService.java
    //
    // The service remains responsible for verifying
    // ownership and access to the selected order.
    // =====================================================

    private String authenticatedEmail(
            Authentication auth
    ) {

        if (
                auth == null ||

                !auth.isAuthenticated() ||

                auth.getName() == null ||

                auth.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please sign in again"
            );
        }

        return auth.getName();
    }

    // =====================================================
    // NEW: PREVENT PAYMENT RESPONSE CACHING
    //
    // Payment balances must reflect the latest confirmed
    // cash, bank transfer and cheque transactions.
    //
    // Admin approval of a payment must be reflected
    // when the Sales Manager reloads the payment summary.
    //
    // Existing response body structure is preserved.
    //
    // These headers prevent the browser from using
    // outdated stored payment information.
    // =====================================================

    private void preventPaymentCaching(
            HttpServletResponse response
    ) {

        response.setHeader(
                HttpHeaders.CACHE_CONTROL,
                "no-store, no-cache, must-revalidate"
        );

        response.setHeader(
                HttpHeaders.PRAGMA,
                "no-cache"
        );

        response.setDateHeader(
                HttpHeaders.EXPIRES,
                0
        );
    }

    // =====================================================
    // 1. GET WHOLESALE ORDER PAYMENT SUMMARY
    //
    // GET /api/sales/payments/orders/{orderId}
    //
    // EXISTING FUNCTIONALITY PRESERVED
    //
    // Sales Manager can view:
    //
    // - Original wholesale order total.
    //
    // - Confirmed paid amount.
    //
    // - Remaining outstanding balance.
    //
    // - Existing payment receipt history.
    //
    // - Admin bank transfer approval status.
    //
    // - Existing cheque payment status.
    //
    // - Existing credit payment information.
    //
    // ADMIN SALES MONITORING INTEGRATION:
    //
    // Reading a payment summary does not create
    // another sales transaction.
    //
    // Reading a payment summary does not create
    // another cash collection.
    //
    // No invoice prices or payment amounts are
    // recalculated by this controller.
    //
    // WholesalePaymentService is responsible for
    // retrieving the authoritative payment information.
    //
    // NEW:
    //
    // Prevent caching of payment summary responses.
    //
    // Existing endpoint and JSON response preserved.
    // =====================================================

    @GetMapping("/orders/{orderId}")
    public Map<String, Object> summary(
            @PathVariable long orderId,
            Authentication auth,
            HttpServletResponse response
    ) {

        String email =
                authenticatedEmail(auth);

        preventPaymentCaching(response);

        return service.summaryForSales(
                email,
                orderId
        );
    }

    // =====================================================
    // 2. RECORD PHYSICAL CASH RECEIVED
    //
    // POST /api/sales/payments/orders/{orderId}/cash
    //
    // EXISTING FUNCTIONALITY PRESERVED
    //
    // Existing request DTO:
    //
    // RecordPaymentRequest.java
    //
    // Existing request fields:
    //
    // receiptKey
    // amount
    //
    // Example:
    //
    // {
    //     "receiptKey": "UUID",
    //     "amount": 3000.00
    // }
    //
    // Supports the existing:
    //
    // - Wholesale customer cash payments.
    //
    // - Outstanding credit balance collections.
    //
    // - Subsequent customer cash payments.
    //
    // - Settlement of outstanding order balances.
    //
    // =====================================================
    // ADMIN SALES MONITORING INTEGRATION
    // =====================================================
    //
    // Only actual physical cash received from the
    // wholesale customer should be recorded here.
    //
    // Creating or viewing a wholesale order does not
    // automatically mean that cash has been received.
    //
    // Bank transfers and cheque proofs must not be
    // submitted through this cash endpoint.
    //
    // The existing receipt key is forwarded directly
    // to WholesalePaymentService.
    //
    // Do not generate a new receipt key inside this
    // controller when an existing request is retried.
    //
    // WholesalePaymentService must be responsible for:
    //
    // 1. Validating the authenticated Sales Manager.
    //
    // 2. Verifying access to the wholesale order.
    //
    // 3. Validating the order's payment method.
    //
    // 4. Validating the physical cash amount.
    //
    // 5. Preventing payment amounts from exceeding
    //    the outstanding order balance.
    //
    // 6. Preventing duplicate receipt processing.
    //
    // 7. Saving the actual cash payment.
    //
    // 8. Updating the existing order payment status.
    //
    // 9. Ensuring eligible cash collections become
    //    available to Admin reporting.
    //
    // 10. Completing related database operations
    //     inside a transaction.
    //
    // IMPORTANT:
    //
    // This controller does not directly insert into:
    //
    // public.sales_cash_collections
    //
    // The existing service must remain the single
    // location responsible for financial recording.
    //
    // This prevents the same cash payment from being
    // recorded twice by the controller and service.
    //
    // Existing HTTP response:
    //
    // 204 No Content
    //
    // Existing frontend compatibility preserved.
    // =====================================================

    @PostMapping("/orders/{orderId}/cash")
    public ResponseEntity<Void> receiveCash(
            @PathVariable long orderId,

            @Valid
            @RequestBody
            RecordPaymentRequest request,

            Authentication auth
    ) {

        String email =
                authenticatedEmail(auth);

        // =============================================
        // EXISTING CASH PAYMENT SERVICE
        //
        // Do not separately create another cash
        // collection record from this controller.
        //
        // Existing receipt key and amount preserved.
        // =============================================

        service.receiveCash(
                email,

                orderId,

                request.receiptKey(),

                request.amount()
        );

        // =============================================
        // RETURN EXISTING SUCCESS RESPONSE
        //
        // No new response body is introduced.
        //
        // The frontend can reload the payment summary
        // after receiving HTTP 204.
        // =============================================

        return ResponseEntity
                .noContent()
                .cacheControl(
                        CacheControl.noStore()
                )
                .build();
    }

    // =====================================================
    // 3. SUBMIT CHEQUE FOR ADMIN REVIEW
    //
    // POST /api/sales/payments/orders/{orderId}/cheque
    //
    // Content-Type:
    //
    // multipart/form-data
    //
    // Existing request parameters:
    //
    // receiptKey
    //
    // amount
    //
    // file
    //
    // EXISTING FUNCTIONALITY PRESERVED
    //
    // Sales Manager can upload the existing cheque
    // payment proof for a wholesale customer order.
    //
    // The original service remains responsible for
    // validating the cheque amount and uploaded file.
    //
    // =====================================================
    // ADMIN SALES MONITORING INTEGRATION
    // =====================================================
    //
    // Cheque submission does not mean that physical
    // cash has been received.
    //
    // Cheque submission does not mean that the
    // customer's payment has been confirmed.
    //
    // A submitted cheque must complete the existing
    // Admin verification and bank clearance workflow.
    //
    // Pending or uncleared cheques must not increase
    // confirmed physical cash collection totals.
    //
    // Confirmed cheque payments remain non-cash
    // payments for Admin Sales Monitoring.
    //
    // This controller must not:
    //
    // - Create a physical cash collection.
    //
    // - Automatically approve a cheque.
    //
    // - Automatically confirm a cheque payment.
    //
    // - Create another wholesale order.
    //
    // - Modify original order product prices.
    //
    // - Modify the original order creation date.
    //
    // - Deduct product stock again.
    //
    // Existing HTTP response:
    //
    // 204 No Content
    //
    // Existing cheque upload functionality preserved.
    // =====================================================

    @PostMapping(
            value = "/orders/{orderId}/cheque",

            consumes =
                    MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<Void> uploadCheque(
            @PathVariable long orderId,

            @RequestParam UUID receiptKey,

            @RequestParam BigDecimal amount,

            @RequestPart("file")
            MultipartFile file,

            Authentication auth
    ) {

        String email =
                authenticatedEmail(auth);

        // =============================================
        // EXISTING CHEQUE SUBMISSION SERVICE
        //
        // All cheque validation and payment recording
        // remain handled by WholesalePaymentService.
        //
        // No separate physical cash record is created.
        // =============================================

        service.submitCheque(
                email,

                orderId,

                receiptKey,

                amount,

                file
        );

        return ResponseEntity
                .noContent()
                .cacheControl(
                        CacheControl.noStore()
                )
                .build();
    }

    // =====================================================
    // BANK TRANSFER VERIFICATION REMAINS REMOVED
    // =====================================================
    //
    // Previous endpoint:
    //
    // POST /api/sales/payments/bank/{receiptId}/verify
    //
    // Previous method:
    //
    // verifyBank()
    //
    // This endpoint is intentionally NOT restored.
    //
    // SALES_MANAGER users must NOT:
    //
    // 1. Verify bank transfers.
    //
    // 2. Approve bank payments.
    //
    // 3. Reject bank payments.
    //
    // 4. Review uploaded bank transfer slips.
    //
    // 5. Directly mark a bank transfer as confirmed.
    //
    // These operations remain restricted to the
    // existing Admin payment management functionality.
    //
    // Sales Manager can continue viewing the existing
    // payment approval status through:
    //
    // GET /api/sales/payments/orders/{orderId}
    //
    // =====================================================
    // ADMIN SALES MONITORING
    // =====================================================
    //
    // Confirmed bank transfer payments must remain
    // separate from physical cash collection totals.
    //
    // Bank transfer proof uploads must not create
    // records in sales_cash_collections merely because
    // the payment proof has been submitted.
    //
    // The existing Admin payment verification
    // functionality remains unchanged.
    //
    // =====================================================

    // =====================================================
    // 4. VIEW AUTHORIZED PAYMENT PROOF
    //
    // GET /api/sales/payments/proof/{receiptId}
    //
    // EXISTING CHEQUE PROOF FUNCTIONALITY PRESERVED
    //
    // WholesalePaymentService.proofForSales() must
    // continue enforcing:
    //
    // 1. Receipt belongs to an accessible wholesale order.
    //
    // 2. Authenticated Sales Manager is authorized to
    //    access the selected receipt.
    //
    // 3. Receipt is not an unauthorized bank transfer slip.
    //
    // 4. Payment proof exists and is accessible.
    //
    // Only Admin can review bank transfer slips.
    //
    // The controller does not accept a file path
    // directly from the frontend.
    //
    // The authorized file path is obtained from
    // WholesalePaymentService.
    //
    // =====================================================
    // NEW: PAYMENT PROOF CACHE PROTECTION
    // =====================================================
    //
    // Payment proof files contain financial information.
    //
    // Prevent browser caching of downloaded proof files.
    //
    // Retain the existing attachment download behaviour.
    //
    // Content-Type:
    //
    // application/octet-stream
    //
    // Content-Disposition:
    //
    // attachment; filename=payment-proof
    //
    // X-Content-Type-Options:
    //
    // nosniff
    //
    // Existing frontend compatibility preserved.
    //
    // Downloading a payment proof does not create
    // any sales or cash collection transaction.
    // =====================================================

    @GetMapping("/proof/{receiptId}")
    public ResponseEntity<FileSystemResource> proof(
            @PathVariable long receiptId,

            Authentication auth
    ) {

        String email =
                authenticatedEmail(auth);

        // =============================================
        // EXISTING SERVICE AUTHORIZATION
        //
        // The service must verify that this Sales
        // Manager can access the selected proof.
        //
        // Bank transfer slip restrictions remain
        // enforced by the existing service.
        // =============================================

        var path =
                service.proofForSales(
                        email,
                        receiptId
                );

        // =============================================
        // EXISTING ATTACHMENT RESPONSE
        //
        // New no-store caching protection added.
        //
        // Existing content type and filename preserved.
        // =============================================

        return ResponseEntity
                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(
                        HttpHeaders.PRAGMA,
                        "no-cache"
                )

                .header(
                        HttpHeaders.EXPIRES,
                        "0"
                )

                .header(
                        "X-Content-Type-Options",
                        "nosniff"
                )

                .header(
                        HttpHeaders.CONTENT_DISPOSITION,

                        "attachment; filename=payment-proof"
                )

                .contentType(
                        MediaType.APPLICATION_OCTET_STREAM
                )

                .body(
                        new FileSystemResource(path)
                );
    }
}