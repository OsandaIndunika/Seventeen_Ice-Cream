package com.seventeen.project.controller;

import com.seventeen.project.dto.OfferBannerResponse;

import com.seventeen.project.repository.OfferBannerRepository.BannerImage;

import com.seventeen.project.service.OfferBannerService;

import java.util.List;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/public/banners")
public class PublicOfferBannerController {

    private final OfferBannerService service;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public PublicOfferBannerController(
            OfferBannerService service
    ) {

        this.service = service;
    }

    // =====================================================
    // GET CURRENTLY PUBLISHED OFFER BANNERS
    //
    // GET /api/public/banners
    //
    // No customer login required.
    //
    // No JWT authentication required.
    //
    // Returns only banners that satisfy:
    //
    // 1. active = TRUE
    //
    // 2. removed_at IS NULL
    //
    // 3. Promotional start date has been reached.
    //
    // 4. Promotional end date has not passed.
    //
    // Null start and end dates are permitted.
    //
    // Promotional dates use Asia/Colombo time.
    //
    // Results are ordered by:
    //
    // display_order ASC
    // id DESC
    //
    // If no published banners exist:
    //
    // []
    //
    // The existing homepage remains functional.
    //
    // No image bytes are included in this JSON.
    //
    // Administrator IDs and internal audit
    // information are not exposed.
    // =====================================================

    @GetMapping
    public ResponseEntity<List<OfferBannerResponse>>
            getActiveBanners() {

        List<OfferBannerResponse> banners =
                service.getActiveBanners();

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(

                        HttpHeaders.PRAGMA,

                        "no-cache"
                )

                .body(
                        banners
                );
    }

    // =====================================================
    // GET PUBLIC OFFER BANNER IMAGE
    //
    // GET /api/public/banners/{bannerId}/image
    //
    // No customer login required.
    //
    // Returns the actual image bytes stored
    // in PostgreSQL.
    //
    // Supported response types:
    //
    // image/jpeg
    // image/png
    // image/webp
    //
    // Publication eligibility is checked by
    // the repository when the image is retrieved.
    //
    // The following return HTTP 404:
    //
    // - Nonexistent banners.
    // - Inactive banners.
    // - Future scheduled banners.
    // - Expired banners.
    // - Removed banners.
    //
    // Knowing the previous image URL does not
    // bypass publication restrictions.
    //
    // Cache-Control: no-store
    //
    // Prevents subsequent compliant browser
    // requests from using a stale cached image
    // after banner deactivation or removal.
    //
    // Previously rendered or downloaded images
    // cannot be remotely recalled.
    // =====================================================

    @GetMapping("/{bannerId}/image")
    public ResponseEntity<byte[]> getBannerImage(

            @PathVariable("bannerId")
            Long bannerId
    ) {

        BannerImage image =
                service.getPublicBannerImage(
                        bannerId
                );

        return ResponseEntity

                .ok()

                .contentType(
                        MediaType.parseMediaType(
                                image.contentType()
                        )
                )

                .contentLength(
                        image.imageData().length
                )

                .cacheControl(
                        CacheControl.noStore()
                )

                .header(

                        HttpHeaders.PRAGMA,

                        "no-cache"
                )

                .header(

                        HttpHeaders.CONTENT_DISPOSITION,

                        ContentDisposition
                                .inline()
                                .build()
                                .toString()
                )

                .header(

                        "X-Content-Type-Options",

                        "nosniff"
                )

                .body(
                        image.imageData()
                );
    }
}