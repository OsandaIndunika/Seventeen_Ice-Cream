package com.seventeen.project.controller;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementDashboardResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementSummaryResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementSourceResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementHistoryResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .CashSettlementDetailsResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .ConfirmSettlementRequest;

import com.seventeen.project.dto.AdminCashSettlementDto
        .ConfirmSettlementResponse;

import com.seventeen.project.dto.AdminCashSettlementDto
        .VoidSettlementRequest;

import com.seventeen.project.dto.AdminCashSettlementDto
        .VoidSettlementResponse;

import com.seventeen.project.service.AdminCashSettlementService;

import java.security.Principal;
import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/cash-settlements")
@PreAuthorize("hasRole('ADMIN')")
public class AdminCashSettlementController {

    // =====================================================
    // CASH SETTLEMENT SERVICE
    //
    // All financial calculations, validations,
    // transaction locking and database operations
    // are delegated to the service.
    //
    // The controller does not modify original
    // sales or customer payment records.
    // =====================================================

    private final AdminCashSettlementService service;

    public AdminCashSettlementController(
            AdminCashSettlementService service
    ) {

        this.service = service;
    }

    // =====================================================
    // AUTHENTICATED ADMINISTRATOR EMAIL
    //
    // Retrieved from the existing Spring Security
    // authenticated Principal.
    //
    // The service independently checks that the
    // account exists, is enabled and has ADMIN role.
    // =====================================================

    private String requireAdminEmail(
            Principal principal
    ) {

        if (

                principal == null

                || principal.getName() == null

                || principal.getName().isBlank()

        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Administrator authentication is required."
            );
        }

        return principal.getName().trim();
    }

    // =====================================================
    // NO-CACHE RESPONSE HELPER
    //
    // Prevent storing sensitive financial information
    // in browser and intermediary HTTP caches.
    //
    // Existing Sales Monitoring response pattern reused.
    // =====================================================

    private <T> ResponseEntity<T> noCacheResponse(
            T response
    ) {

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

                .body(response);
    }

    // =====================================================
    // NO-CACHE RESPONSE WITH CUSTOM HTTP STATUS
    //
    // Used for successful creation of new settlement
    // receipts.
    //
    // New receipt: HTTP 201 CREATED.
    //
    // Existing idempotent retry: HTTP 200 OK.
    // =====================================================

    private <T> ResponseEntity<T> noCacheResponse(

            HttpStatus status,

            T response

    ) {

        return ResponseEntity

                .status(status)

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

                .body(response);
    }

    // =====================================================
    // VALIDATE POSITIVE SETTLEMENT ID
    // =====================================================

    private Long requireSettlementId(
            Long settlementId
    ) {

        if (

                settlementId == null

                || settlementId <= 0

        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "A valid cash settlement ID is required."
            );
        }

        return settlementId;
    }

    // =====================================================
    // GET COMPLETE CASH SETTLEMENT DASHBOARD
    //
    // GET /api/admin/cash-settlements/dashboard
    //
    // Optional parameters:
    //
    // date
    // historyLimit
    // historyOffset
    //
    // Example:
    //
    // /api/admin/cash-settlements/dashboard
    //     ?date=2026-12-12
    //     &historyLimit=25
    //     &historyOffset=0
    //
    // Returns:
    //
    // - Selected business date.
    // - Currency.
    // - Sri Lankan timezone.
    // - Automatic refresh interval.
    // - Cash settlement summary.
    // - Individual outlet and vehicle sources.
    // - Responsible cash collectors.
    // - Outstanding amounts.
    // - Shortages.
    // - Excess cash.
    // - Reconciliation warnings.
    // - Settlement history.
    //
    // All financial information is retrieved from
    // one read-only database snapshot.
    //
    // Existing Admin Sales Monitoring polling
    // remains independent.
    // =====================================================

    @GetMapping("/dashboard")
    public ResponseEntity<CashSettlementDashboardResponse>
            getDashboard(

                    Principal principal,

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date,

                    @RequestParam(
                            name = "historyLimit",
                            required = false
                    )
                    Integer historyLimit,

                    @RequestParam(
                            name = "historyOffset",
                            required = false
                    )
                    Long historyOffset

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        CashSettlementDashboardResponse response =
                service.getDashboard(

                        adminEmail,

                        date,

                        historyLimit,

                        historyOffset
                );

        return noCacheResponse(
                response
        );
    }

    // =====================================================
    // GET DAILY CASH SETTLEMENT SUMMARY
    //
    // GET /api/admin/cash-settlements/summary
    //
    // Optional parameter:
    //
    // date
    //
    // Returns:
    //
    // - Outlet cash collected.
    // - Vehicle cash collected.
    // - Total customer cash collected.
    // - Outlet cash received by Admin.
    // - Vehicle cash received by Admin.
    // - Total cash received by Admin.
    // - Total allocated cash.
    // - Outstanding cash.
    // - Pending cash.
    // - Unresolved shortages.
    // - Excess cash.
    // - Physical cash received today.
    // - Settlement percentage.
    // - Source counts.
    // - Settlement receipt count.
    //
    // Cash received today is calculated using the
    // actual receipt timestamp.
    //
    // Other summary amounts are associated with
    // the selected original collection date.
    // =====================================================

    @GetMapping("/summary")
    public ResponseEntity<CashSettlementSummaryResponse>
            getSummary(

                    Principal principal,

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        return noCacheResponse(

                service.getSummary(

                        adminEmail,

                        date
                )
        );
    }

    // =====================================================
    // GET ALL INDIVIDUAL CASH SETTLEMENT SOURCES
    //
    // GET /api/admin/cash-settlements/sources
    //
    // Optional parameter:
    //
    // date
    //
    // Groups sources by:
    //
    // Business date
    // + Outlet or vehicle
    // + Original cash collector.
    //
    // Includes:
    //
    // PENDING
    // PARTIALLY_SETTLED
    // SETTLED
    // SHORTAGE
    // EXCESS
    // RECONCILIATION_REQUIRED
    //
    // The original collector identity is preserved
    // regardless of subsequent vehicle assignments
    // or outlet manager shift changes.
    // =====================================================

    @GetMapping("/sources")
    public ResponseEntity<List<CashSettlementSourceResponse>>
            getSources(

                    Principal principal,

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        return noCacheResponse(

                service.getSources(

                        adminEmail,

                        date
                )
        );
    }

    // =====================================================
    // GET PENDING CASH HANDOVERS
    //
    // GET /api/admin/cash-settlements/pending
    //
    // Optional parameter:
    //
    // date
    //
    // Returns sources with:
    //
    // - Outstanding cash.
    // - Partial cash receipts.
    // - Unresolved shortages.
    // - Excess cash.
    // - Reconciliation warnings.
    //
    // Fully settled ordinary sources are excluded.
    // =====================================================

    @GetMapping("/pending")
    public ResponseEntity<List<CashSettlementSourceResponse>>
            getPending(

                    Principal principal,

                    @RequestParam(
                            name = "date",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate date

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        return noCacheResponse(

                service.getPending(

                        adminEmail,

                        date
                )
        );
    }

    // =====================================================
    // GET PAGINATED CASH SETTLEMENT HISTORY
    //
    // GET /api/admin/cash-settlements/history
    //
    // Optional parameters:
    //
    // fromDate
    // toDate
    // limit
    // offset
    //
    // Example:
    //
    // /api/admin/cash-settlements/history
    //     ?fromDate=2026-12-01
    //     &toDate=2026-12-12
    //     &limit=25
    //     &offset=0
    //
    // Default date range: 7 calendar days.
    //
    // Maximum date range: 366 calendar days.
    //
    // Default page size: 25.
    //
    // Maximum page size: 100.
    //
    // Includes voided receipts for audit history.
    //
    // Latest receipt timestamps appear first.
    // =====================================================

    @GetMapping("/history")
    public ResponseEntity<CashSettlementHistoryResponse>
            getHistory(

                    Principal principal,

                    @RequestParam(
                            name = "fromDate",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate fromDate,

                    @RequestParam(
                            name = "toDate",
                            required = false
                    )
                    @DateTimeFormat(
                            iso = DateTimeFormat.ISO.DATE
                    )
                    LocalDate toDate,

                    @RequestParam(
                            name = "limit",
                            required = false
                    )
                    Integer limit,

                    @RequestParam(
                            name = "offset",
                            required = false
                    )
                    Long offset

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        return noCacheResponse(

                service.getHistory(

                        adminEmail,

                        fromDate,

                        toDate,

                        limit,

                        offset
                )
        );
    }

    // =====================================================
    // GET INDIVIDUAL CASH SETTLEMENT DETAILS
    //
    // GET /api/admin/cash-settlements/{settlementId}
    //
    // Example:
    //
    // GET /api/admin/cash-settlements/1
    //
    // Returns:
    //
    // Settlement receipt:
    //
    // - Settlement number.
    // - Original business date.
    // - Source information.
    // - Collector information.
    // - Expected amount.
    // - Physical cash received.
    // - Allocated amount.
    // - Shortage amount.
    // - Excess amount.
    // - Receipt status.
    // - Administrator information.
    // - Receipt timestamp.
    // - Remarks.
    // - Reversal information.
    //
    // Settlement allocation items:
    //
    // - Original outlet sale ID.
    // - Original vehicle cash collection ID.
    // - Original customer transaction reference.
    // - Original collection amount.
    // - Allocated amount.
    // - Original collection timestamp.
    //
    // Voided receipts remain retrievable.
    // =====================================================

    @GetMapping("/{settlementId}")
    public ResponseEntity<CashSettlementDetailsResponse>
            getDetails(

                    Principal principal,

                    @PathVariable(
                            name = "settlementId"
                    )
                    Long settlementId

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        return noCacheResponse(

                service.getDetails(

                        adminEmail,

                        requireSettlementId(
                                settlementId
                        )
                )
        );
    }

    // =====================================================
    // CONFIRM PHYSICAL CASH HANDOVER
    //
    // POST /api/admin/cash-settlements/confirm
    //
    // Example request:
    //
    // {
    //   "requestKey":
    //       "550e8400-e29b-41d4-a716-446655440000",
    //
    //   "businessDate": "2026-12-12",
    //
    //   "sourceType": "VEHICLE",
    //
    //   "outletId": null,
    //
    //   "vehicleId": 1,
    //
    //   "collectorUserId": 4,
    //
    //   "expectedOutstandingAmount": 4600.00,
    //
    //   "receivedAmount": 4600.00,
    //
    //   "finalHandover": true,
    //
    //   "remarks": "Physical cash counted and received."
    // }
    //
    // Expected amount is revalidated by the backend.
    //
    // Actual received amount is entered by Admin.
    //
    // Admin identity is resolved from Principal.
    //
    // New receipt:
    //
    // HTTP 201 CREATED.
    //
    // Duplicate identical request:
    //
    // HTTP 200 OK.
    //
    // Changed outstanding amount:
    //
    // HTTP 409 CONFLICT.
    //
    // The entire operation executes inside one
    // writable database transaction.
    // =====================================================

    @PostMapping("/confirm")
    public ResponseEntity<ConfirmSettlementResponse>
            confirmSettlement(

                    Principal principal,

                    @RequestBody
                    ConfirmSettlementRequest request

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        ConfirmSettlementResponse response =
                service.confirmSettlement(

                        adminEmail,

                        request
                );

        HttpStatus status =

                response.duplicate()

                        ? HttpStatus.OK

                        : HttpStatus.CREATED;

        return noCacheResponse(

                status,

                response
        );
    }

    // =====================================================
    // VOID INCORRECT CASH SETTLEMENT
    //
    // POST
    // /api/admin/cash-settlements/{settlementId}/void
    //
    // Example:
    //
    // POST /api/admin/cash-settlements/1/void
    //
    // Request body:
    //
    // {
    //   "reason": "Incorrect physical cash amount entered."
    // }
    //
    // Reversal requires a valid reason.
    //
    // Original receipt and allocation items are retained.
    //
    // Receipt status changes to VOIDED.
    //
    // The reversal Administrator and timestamp
    // are recorded.
    //
    // Active received amounts and outstanding balances
    // are recalculated using non-voided receipts.
    //
    // Original customer payments are not reversed.
    //
    // Original sales and inventory remain unchanged.
    // =====================================================

    @PostMapping("/{settlementId}/void")
    public ResponseEntity<VoidSettlementResponse>
            voidSettlement(

                    Principal principal,

                    @PathVariable(
                            name = "settlementId"
                    )
                    Long settlementId,

                    @RequestBody
                    VoidSettlementRequest request

            ) {

        String adminEmail =
                requireAdminEmail(
                        principal
                );

        VoidSettlementResponse response =
                service.voidSettlement(

                        adminEmail,

                        requireSettlementId(
                                settlementId
                        ),

                        request
                );

        return noCacheResponse(
                response
        );
    }
}