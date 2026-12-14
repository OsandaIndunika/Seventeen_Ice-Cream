package com.seventeen.project.controller;

import com.seventeen.project.dto.CreateSalesReturnRequest;
import com.seventeen.project.service.SalesReturnService;

import java.security.Principal;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/sales/returns")
public class SalesReturnController {

    private final SalesReturnService returnService;

    // ==========================================
    // CONSTRUCTOR
    //
    // Existing constructor remains unchanged.
    // ==========================================

    public SalesReturnController(
            SalesReturnService returnService
    ) {
        this.returnService = returnService;
    }

    // ==========================================
    // GET AUTHENTICATED SALES MANAGER
    //
    // Uses the email from the JWT identity.
    //
    // The frontend does not send a user ID.
    //
    // SalesReturnService independently verifies
    // that the authenticated account belongs
    // to an enabled Sales Manager.
    //
    // Existing authentication behaviour
    // remains unchanged.
    // ==========================================

    private String authenticatedEmail(
            Principal principal
    ) {

        if (
                principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in as a Sales Manager"
            );
        }

        return principal.getName();
    }

    // ==========================================
    // 1. GET RETURNABLE PRODUCTS
    //
    // GET /api/sales/returns/products
    //
    // Loads available product types from the
    // existing factory product catalog.
    //
    // Does not require an invoice number.
    //
    // Does not deduct any lorry stock.
    //
    // Existing endpoint and response format
    // remain unchanged.
    // ==========================================

    @GetMapping("/products")
    public ResponseEntity<List<Map<String, Object>>>
            getReturnableProducts(
                    Principal principal
            ) {

        String email =
                authenticatedEmail(
                        principal
                );

        List<Map<String, Object>> products =
                returnService.getReturnableProducts(
                        email
                );

        return ResponseEntity.ok(products);
    }

    // ==========================================
    // 2. GET PRODUCT RETURN HISTORY
    //
    // GET /api/sales/returns
    //
    // SalesReturnService identifies the
    // authenticated Sales Manager and the
    // currently selected sales vehicle.
    //
    // No additional vehicle ID is supplied
    // by the React frontend.
    //
    // ==========================================
    // EXISTING RESPONSE FIELDS
    // ==========================================
    //
    // id
    // receiptKey
    // originalBillId
    // salesManagerUserId
    // vehicleId
    // shopName
    // shopPhone
    // productId
    // productName
    // flavour
    // batchNumber
    // returnedQuantity
    // returnDate
    // returnReason
    // replacementStockId
    // replacementProductId
    // replacementProductName
    // replacementQuantity
    // stockCondition
    // status
    // createdAt
    //
    // ==========================================
    // EXISTING HISTORY BEHAVIOUR PRESERVED
    // ==========================================
    //
    // Only returns belonging to the current
    // Sales Manager and selected lorry
    // are returned.
    //
    // Complete replacement batch information
    // is retrieved separately when the
    // Sales Manager presses View Details.
    //
    // This avoids loading all individual
    // replacement records for every row
    // in the return history table.
    //
    // ==========================================

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>>
            getReturnHistory(
                    Principal principal
            ) {

        String email =
                authenticatedEmail(
                        principal
                );

        List<Map<String, Object>> returns =
                returnService.getReturns(
                        email
                );

        return ResponseEntity.ok(returns);
    }

    // ==========================================
    // 3. NEW: GET COMPLETE PRODUCT RETURN DETAILS
    //
    // GET /api/sales/returns/{returnId}
    //
    // Example:
    //
    // GET /api/sales/returns/3
    //
    // Used by:
    //
    // SalesReturnsPanel.jsx
    //
    // SalesReturnDetails.jsx
    //
    // ==========================================
    // PURPOSE
    // ==========================================
    //
    // When the Sales Manager selects View
    // Details in Product Return History,
    // retrieve the complete saved information
    // for that particular return.
    //
    // The Sales Manager does not need to
    // manually enter a return ID.
    //
    // The ID is obtained from the selected
    // return history table row.
    //
    // ==========================================
    // AUTHENTICATION AND AUTHORIZATION
    // ==========================================
    //
    // The authenticated Sales Manager email
    // is obtained from the JWT principal.
    //
    // The frontend does not supply:
    //
    // - Sales Manager user ID.
    // - Sales Manager email.
    // - Active vehicle ID.
    //
    // SalesReturnService independently verifies:
    //
    // 1. Enabled Sales Manager account.
    //
    // 2. Existing active sales vehicle.
    //
    // 3. Return ownership.
    //
    // 4. Return belongs to the selected lorry.
    //
    // A Sales Manager cannot retrieve another
    // Sales Manager's return by changing
    // the return ID in the URL.
    //
    // ==========================================
    // DATABASE SOURCES
    // ==========================================
    //
    // Main return information:
    //
    // public.sales_product_returns
    //
    // Actual replacement batch information:
    //
    // public.sales_return_replacements
    //
    // Vehicle information:
    //
    // public.delivery_vehicles
    //
    // ==========================================
    // RETURNED PRODUCT INFORMATION
    // ==========================================
    //
    // id
    // originalBillId
    // shopName
    // shopPhone
    // productId
    // productName
    // flavour
    // batchNumber
    // returnedQuantity
    // returnDate
    // returnReason
    // stockCondition
    // status
    // createdAt
    //
    // ==========================================
    // REPLACEMENT SUMMARY
    // ==========================================
    //
    // replacementStockId
    // replacementProductId
    // replacementProductName
    // replacementQuantity
    //
    // ==========================================
    // VEHICLE INFORMATION
    // ==========================================
    //
    // vehicleId
    // vehicleNumber
    //
    // ==========================================
    // NEW REPLACEMENT BATCH HISTORY
    // ==========================================
    //
    // replacements: [
    //     {
    //         id,
    //         returnId,
    //         vehicleStockId,
    //         productId,
    //         productName,
    //         flavour,
    //         replacementBatchNumber,
    //         quantity,
    //         issuedAt
    //     }
    // ]
    //
    // ==========================================
    // REPLACEMENT HISTORY VERIFICATION
    // ==========================================
    //
    // replacementRecordsAvailable
    //
    // replacementRecordCount
    //
    // recordedReplacementQuantity
    //
    // replacementBatchDetailsAvailable
    //
    // replacementRecordsComplete
    //
    // ==========================================
    // HISTORICAL RETURN COMPATIBILITY
    // ==========================================
    //
    // Older returns may contain replacement
    // summary information without individual
    // replacement batch records.
    //
    // These returns remain accessible.
    //
    // The service returns:
    //
    // replacements = []
    //
    // replacementRecordsAvailable = false
    //
    // replacementRecordCount = 0
    //
    // recordedReplacementQuantity = null
    //
    // replacementBatchDetailsAvailable = false
    //
    // replacementRecordsComplete = false
    //
    // Existing replacementQuantity remains
    // available from the main return record.
    //
    // Missing historical replacement batch
    // information does not mean that no
    // replacement products were issued.
    //
    // ==========================================
    // IMPORTANT: READ-ONLY ENDPOINT
    // ==========================================
    //
    // This endpoint does not:
    //
    // - Create a new return.
    //
    // - Modify an existing return.
    //
    // - Issue another replacement.
    //
    // - Deduct aggregate vehicle stock.
    //
    // - Deduct production batch stock.
    //
    // - Add returned products into inventory.
    //
    // - Create a new sales invoice.
    //
    // - Record cash collections.
    //
    // - Modify payment balances.
    //
    // - Require Admin approval.
    //
    // ==========================================
    // HTTP RESPONSE STATUS
    // ==========================================
    //
    // 200 OK:
    // Return details successfully retrieved.
    //
    // 400 BAD REQUEST:
    // Invalid numeric return ID.
    //
    // 401 UNAUTHORIZED:
    // Authentication required.
    //
    // 403 FORBIDDEN:
    // Sales Manager account required.
    //
    // 404 NOT FOUND:
    // Return does not exist or does not
    // belong to the authenticated manager
    // and selected vehicle.
    //
    // 409 CONFLICT:
    // No active sales vehicle or another
    // return consistency issue.
    //
    // ==========================================
    // CACHE POLICY
    // ==========================================
    //
    // no-store prevents the browser or an
    // intermediary from caching sensitive
    // customer and product return details.
    //
    // Existing endpoints remain unchanged.
    //
    // ==========================================

    @GetMapping("/{returnId:[0-9]+}")
    public ResponseEntity<Map<String, Object>>
            getReturnDetails(
                    @PathVariable("returnId")
                    long returnId,

                    Principal principal
            ) {

        // ======================================
        // 1. GET AUTHENTICATED SALES MANAGER
        // ======================================

        String email =
                authenticatedEmail(
                        principal
                );

        // ======================================
        // 2. VALIDATE SELECTED RETURN ID
        // ======================================

        if (returnId <= 0) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid product return ID"
            );
        }

        // ======================================
        // 3. LOAD COMPLETE SAVED RETURN DETAILS
        //
        // SalesReturnService verifies ownership
        // and the current active vehicle before
        // retrieving replacement records.
        //
        // Existing historical returns remain
        // accessible even when individual
        // replacement batch records are missing.
        // ======================================

        Map<String, Object> details =
                returnService.getReturnDetails(
                        email,
                        returnId
                );

        // ======================================
        // 4. RETURN COMPLETE INFORMATION
        //
        // Return the saved database information
        // without modifying any inventory,
        // invoice or payment records.
        // ======================================

        return ResponseEntity
                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(details);
    }

    // ==========================================
    // 4. CREATE PRODUCT RETURN
    //
    // POST /api/sales/returns
    //
    // SALES MANAGER DIRECT WORKFLOW
    //
    // No invoice required.
    //
    // No Admin approval required.
    //
    // No new lorry selection required.
    //
    // ==========================================
    // EXISTING SERVICE FUNCTIONALITY
    // ==========================================
    //
    // 1. Identifies Sales Manager from JWT.
    //
    // 2. Gets their existing active lorry.
    //
    // 3. Validates returned product details.
    //
    // 4. Validates the replacement product.
    //
    // 5. Checks available lorry stock.
    //
    // 6. Checks available production batches.
    //
    // 7. Deducts aggregate replacement stock.
    //
    // 8. Deducts actual replacement batch stock.
    //
    // 9. Records returned stock as quarantined.
    //
    // 10. Saves the main return record.
    //
    // ==========================================
    // UPDATED SERVICE FUNCTIONALITY
    // ==========================================
    //
    // 11. Saves actual replacement production
    //     batch records in:
    //
    //     public.sales_return_replacements
    //
    // 12. Verifies that the replacement
    //     batch quantities match the main
    //     replacement quantity.
    //
    // 13. Returns the complete saved return
    //     with replacement history.
    //
    // All operations are performed within
    // the same database transaction.
    //
    // If any operation fails, the service
    // rolls back the entire transaction.
    //
    // ==========================================
    // EXISTING FINANCIAL BEHAVIOUR PRESERVED
    // ==========================================
    //
    // A replacement is not a new sale.
    //
    // A replacement is not a cash refund.
    //
    // No invoice is generated.
    //
    // No payment status is modified.
    //
    // No credit balance is modified.
    //
    // No additional inventory deduction
    // is performed by this controller.
    //
    // ==========================================
    // RESPONSE FORMAT
    // ==========================================
    //
    // HTTP 201 CREATED
    //
    // Existing response format preserved.
    //
    // Additional replacement information
    // is returned automatically by the
    // updated SalesReturnService.
    //
    // ==========================================

    @PostMapping
    public ResponseEntity<Map<String, Object>>
            createReturn(
                    @RequestBody
                    CreateSalesReturnRequest request,

                    Principal principal
            ) {

        String email =
                authenticatedEmail(
                        principal
                );

        Map<String, Object> savedReturn =
                returnService.createReturn(
                        email,
                        request
                );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(savedReturn);
    }
}