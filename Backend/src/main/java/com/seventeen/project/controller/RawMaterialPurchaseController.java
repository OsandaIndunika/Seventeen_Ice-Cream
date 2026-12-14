package com.seventeen.project.controller;

import com.seventeen.project.service.RawMaterialPurchaseService;
import com.seventeen.project.service.RawMaterialPurchaseService.PurchaseRequest;
import com.seventeen.project.service.RawMaterialPurchaseService.BillFile;

import java.nio.charset.StandardCharsets;
import java.security.Principal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;

import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/admin/raw-materials")
@PreAuthorize("hasRole('ADMIN')")
public class RawMaterialPurchaseController {

    private final RawMaterialPurchaseService service;

    private final ObjectMapper objectMapper;

    public RawMaterialPurchaseController(
            RawMaterialPurchaseService service,
            ObjectMapper objectMapper
    ) {

        this.service = service;

        this.objectMapper = objectMapper;
    }

    // =====================================================
    // AUTHENTICATED ADMINISTRATOR
    // =====================================================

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
                    "Administrator login required"
            );
        }

        return principal.getName();
    }

    // =====================================================
    // RECORD RAW MATERIAL PURCHASE
    //
    // POST /api/admin/raw-materials/purchases
    //
    // Multipart fields:
    //
    // purchase : JSON purchase information
    // bill     : Optional PDF/JPG/PNG file
    // =====================================================

    @PostMapping(
            value = "/purchases",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<Map<String, Object>> createPurchase(

            @RequestPart("purchase")
            String purchaseJson,

            @RequestPart(
                    value = "bill",
                    required = false
            )
            MultipartFile bill,

            Principal principal
    ) {

        String email =
                authenticatedEmail(principal);

        PurchaseRequest request;

        try {

            request = objectMapper.readValue(
                    purchaseJson,
                    PurchaseRequest.class
            );

        } catch (Exception ex) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid raw material purchase details"
            );
        }

        Map<String, Object> result =
                service.createPurchase(
                        email,
                        request,
                        bill
                );

        HttpStatus status =
                Boolean.TRUE.equals(
                        result.get("alreadyRecorded")
                )
                        ? HttpStatus.OK
                        : HttpStatus.CREATED;

        return ResponseEntity
                .status(status)
                .cacheControl(CacheControl.noStore())
                .body(result);
    }

    // =====================================================
    // GET PURCHASE HISTORY
    // =====================================================

    @GetMapping("/purchases")
    public ResponseEntity<List<Map<String, Object>>> purchases(

            @RequestParam(required = false)
            @DateTimeFormat(
                    iso = DateTimeFormat.ISO.DATE
            )
            LocalDate from,

            @RequestParam(required = false)
            @DateTimeFormat(
                    iso = DateTimeFormat.ISO.DATE
            )
            LocalDate to,

            @RequestParam(required = false)
            String search,

            Principal principal
    ) {

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.getPurchases(
                                authenticatedEmail(principal),
                                from,
                                to,
                                search
                        )
                );
    }

    // =====================================================
    // GET PURCHASE DETAILS
    // =====================================================

    @GetMapping("/purchases/{id}")
    public ResponseEntity<Map<String, Object>> purchase(

            @PathVariable long id,

            Principal principal
    ) {

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.getPurchase(
                                authenticatedEmail(principal),
                                id
                        )
                );
    }

    // =====================================================
    // DOWNLOAD OPTIONAL SUPPLIER BILL
    //
    // Only authenticated Admin users can access files.
    // =====================================================

    @GetMapping("/purchases/{id}/bill")
    public ResponseEntity<byte[]> bill(

            @PathVariable long id,

            Principal principal
    ) {

        BillFile file = service.getBill(
                authenticatedEmail(principal),
                id
        );

        String disposition =
                ContentDisposition.attachment()
                        .filename(
                                file.fileName(),
                                StandardCharsets.UTF_8
                        )
                        .build()
                        .toString();

        return ResponseEntity.ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .contentType(
                        MediaType.parseMediaType(
                                file.contentType()
                        )
                )

                .contentLength(
                        file.data().length
                )

                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        disposition
                )

                .header(
                        "X-Content-Type-Options",
                        "nosniff"
                )

                .body(file.data());
    }

    // =====================================================
    // DAILY EXPENDITURE REPORT
    //
    // GET /api/admin/raw-materials/reports/daily
    //     ?date=2026-12-03
    // =====================================================

    @GetMapping("/reports/daily")
    public ResponseEntity<Map<String, Object>> dailyReport(

            @RequestParam(required = false)
            @DateTimeFormat(
                    iso = DateTimeFormat.ISO.DATE
            )
            LocalDate date,

            Principal principal
    ) {

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.getDailyReport(
                                authenticatedEmail(principal),
                                date
                        )
                );
    }

    // =====================================================
    // MONTHLY EXPENDITURE REPORT
    //
    // GET /api/admin/raw-materials/reports/monthly
    //     ?month=2026-12
    // =====================================================

    @GetMapping("/reports/monthly")
    public ResponseEntity<Map<String, Object>> monthlyReport(

            @RequestParam(required = false)
            String month,

            Principal principal
    ) {

        YearMonth selectedMonth = null;

        if (month != null && !month.isBlank()) {

            try {

                selectedMonth =
                        YearMonth.parse(month);

            } catch (DateTimeParseException ex) {

                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Month must be in YYYY-MM format"
                );
            }
        }

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.getMonthlyReport(
                                authenticatedEmail(principal),
                                selectedMonth
                        )
                );
    }
}