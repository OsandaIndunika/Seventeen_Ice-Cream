package com.seventeen.project.controller;

import com.seventeen.project.dto.OfferBannerRequest;
import com.seventeen.project.dto.OfferBannerResponse;

import com.seventeen.project.repository.OfferBannerRepository.BannerImage;
import com.seventeen.project.repository.OfferBannerRepository.BannerSummary;

import com.seventeen.project.service.OfferBannerService;

import java.net.URI;

import java.security.Principal;

import java.util.List;
import java.util.Map;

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

@RestController
@RequestMapping("/api/admin/banners")
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class AdminOfferBannerController {

    private final OfferBannerService service;

    // =====================================================
    // UPDATED ROLE RESPONSIBILITY
    //
    // Offer Banner Management is now assigned
    // exclusively to the Factory Manager.
    //
    // Previous authorized role:
    //
    // ADMIN
    //
    // New authorized role:
    //
    // FACTORY_MANAGER
    //
    // Existing controller filename, class name,
    // API endpoints and response structures
    // remain unchanged for compatibility.
    //
    // The /api/admin/banners API prefix is
    // intentionally preserved.
    //
    // Access is determined by Spring Security,
    // not by the name of the API path.
    //
    // =====================================================
    // FACTORY MANAGER RESPONSIBILITIES
    // =====================================================
    //
    // - View all nonremoved offer banners.
    //
    // - View banner management summary.
    //
    // - Create new promotional banners.
    //
    // - Upload banner images.
    //
    // - Edit existing banner information.
    //
    // - Replace existing banner images.
    //
    // - Schedule promotional banners.
    //
    // - Activate and deactivate banners.
    //
    // - Change banner display order.
    //
    // - Remove existing offer banners.
    //
    // =====================================================
    // EXISTING PUBLIC HOMEPAGE FUNCTIONALITY
    // =====================================================
    //
    // Public banner retrieval remains unchanged:
    //
    // GET /api/public/banners
    //
    // GET /api/public/banners/{bannerId}/image
    //
    // Website visitors and wholesale customers
    // can continue viewing published banners.
    //
    // Existing publication rules, promotional
    // dates and image validation remain inside
    // OfferBannerService.
    //
    // No changes are made to existing database
    // tables or saved offer banner records.
    // =====================================================

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing OfferBannerService dependency
    // preserved.
    // =====================================================

    public AdminOfferBannerController(
            OfferBannerService service
    ) {

        this.service = service;
    }

    // =====================================================
    // STATUS UPDATE REQUEST
    //
    // Existing request structure preserved.
    //
    // Example JSON:
    //
    // {
    //     "active": true
    // }
    //
    // true  = enable banner
    // false = disable banner
    // =====================================================

    public record BannerStatusRequest(

            Boolean active

    ) {
    }

    // =====================================================
    // DISPLAY ORDER UPDATE REQUEST
    //
    // Existing request structure preserved.
    //
    // Example JSON:
    //
    // {
    //     "displayOrder": 2
    // }
    // =====================================================

    public record BannerOrderRequest(

            Integer displayOrder

    ) {
    }

    // =====================================================
    // UPDATED: AUTHENTICATED FACTORY MANAGER EMAIL
    //
    // Factory Manager identity is retrieved
    // from the authenticated JWT principal.
    //
    // Never retrieve the Factory Manager email
    // from submitted banner metadata.
    //
    // Authorization is enforced by:
    //
    // 1. SecurityConfig.java
    //
    // 2. @PreAuthorize("hasRole('FACTORY_MANAGER')")
    //
    // Existing authenticated identity continues
    // to be passed into OfferBannerService.
    //
    // Historical audit information is preserved.
    // =====================================================

    private String factoryManagerEmail(
            Principal principal
    ) {

        if (
                principal == null ||

                principal.getName() == null ||

                principal.getName().isBlank()
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Factory Manager authentication required."
            );
        }

        return principal.getName();
    }

    // =====================================================
    // PROTECTED BANNER IMAGE RESPONSE HELPER
    //
    // Existing image response functionality
    // remains unchanged.
    //
    // Returns actual image bytes.
    //
    // Image previews may contain unpublished
    // promotional information.
    //
    // Therefore, browser and shared proxy
    // caching are disabled.
    //
    // The original uploaded filename is not
    // included in response headers.
    //
    // Existing content-type validation and
    // image handling remain unchanged.
    // =====================================================

    private ResponseEntity<byte[]> imageResponse(
            BannerImage image
    ) {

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

    // =====================================================
    // 1. GET ALL NONREMOVED OFFER BANNERS
    //
    // GET /api/admin/banners
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Returns:
    //
    // - Active banners.
    //
    // - Inactive banners.
    //
    // - Scheduled banners.
    //
    // - Expired banners.
    //
    // Removed banners are excluded.
    //
    // Includes metadata and protected image URLs.
    //
    // Does not include actual image bytes.
    //
    // Existing service method and response
    // structure remain unchanged.
    // =====================================================

    @GetMapping
    public ResponseEntity<List<OfferBannerResponse>>
            getBanners(

                    Principal principal

            ) {

        List<OfferBannerResponse> banners =
                service.getBanners(

                        factoryManagerEmail(
                                principal
                        )
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        banners
                );
    }

    // =====================================================
    // 2. GET BANNER MANAGEMENT SUMMARY
    //
    // GET /api/admin/banners/summary
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Example response:
    //
    // {
    //     "totalBanners": 8,
    //     "activeBanners": 3,
    //     "inactiveBanners": 1,
    //     "scheduledBanners": 2,
    //     "expiredBanners": 2
    // }
    //
    // Existing banner status calculations
    // remain inside OfferBannerService.
    // =====================================================

    @GetMapping("/summary")
    public ResponseEntity<BannerSummary> summary(

            Principal principal

    ) {

        BannerSummary summary =
                service.getSummary(

                        factoryManagerEmail(
                                principal
                        )
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        summary
                );
    }

    // =====================================================
    // 3. GET NEXT SUGGESTED DISPLAY ORDER
    //
    // GET /api/admin/banners/next-order
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Example response:
    //
    // {
    //     "nextDisplayOrder": 5
    // }
    //
    // The Factory Manager may use or change
    // the suggested display order.
    //
    // Existing ordering functionality
    // remains unchanged.
    // =====================================================

    @GetMapping("/next-order")
    public ResponseEntity<Map<String, Integer>>
            nextDisplayOrder(

                    Principal principal

            ) {

        int displayOrder =
                service.getNextDisplayOrder(

                        factoryManagerEmail(
                                principal
                        )
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(

                        Map.of(

                                "nextDisplayOrder",

                                displayOrder
                        )
                );
    }

    // =====================================================
    // 4. GET INDIVIDUAL OFFER BANNER
    //
    // GET /api/admin/banners/{bannerId}
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Returns selected banner metadata for
    // viewing or editing.
    //
    // Removed banners return HTTP 404.
    //
    // Existing banner retrieval and validation
    // remain unchanged.
    // =====================================================

    @GetMapping("/{bannerId}")
    public ResponseEntity<OfferBannerResponse>
            getBanner(

                    @PathVariable("bannerId")
                    Long bannerId,

                    Principal principal

            ) {

        OfferBannerResponse banner =
                service.getBanner(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        banner
                );
    }

    // =====================================================
    // 5. GET PROTECTED BANNER IMAGE
    //
    // GET /api/admin/banners/{bannerId}/image
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Factory Manager may preview:
    //
    // - Active banners.
    //
    // - Inactive banners.
    //
    // - Scheduled banners.
    //
    // - Expired banners.
    //
    // Removed banners are not available.
    //
    // Frontend must include:
    //
    // Authorization: Bearer <JWT>
    //
    // React should fetch the image as a Blob
    // and create a temporary object URL.
    //
    // IMPORTANT:
    //
    // Existing service method name:
    //
    // getAdminBannerImage(...)
    //
    // is intentionally preserved to prevent
    // unnecessary service and repository changes.
    //
    // Its authorization must now permit
    // the authenticated Factory Manager.
    //
    // Public banner image retrieval remains
    // independent of this protected endpoint.
    // =====================================================

    @GetMapping("/{bannerId}/image")
    public ResponseEntity<byte[]> getBannerImage(

            @PathVariable("bannerId")
            Long bannerId,

            Principal principal

    ) {

        BannerImage image =
                service.getAdminBannerImage(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId
                );

        return imageResponse(
                image
        );
    }

    // =====================================================
    // 6. CREATE NEW OFFER BANNER
    //
    // POST /api/admin/banners
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Content-Type:
    //
    // multipart/form-data
    //
    // Request parts:
    //
    // data:
    //
    // Application/json banner metadata.
    //
    // image:
    //
    // Uploaded JPEG, PNG or WebP image.
    //
    // Image is required for creation.
    //
    // Returns HTTP 201 CREATED.
    //
    // Example data part:
    //
    // {
    //     "title": "Christmas Special Offer",
    //     "description": "Celebrate Christmas",
    //     "altText": "Christmas ice cream promotion",
    //     "buttonText": "Shop Now",
    //     "buttonLink": "/shop",
    //     "startDate": "2026-12-15",
    //     "endDate": "2026-12-31",
    //     "displayOrder": 1,
    //     "active": true
    // }
    //
    // Existing request DTO, image validation,
    // date validation and creation transaction
    // remain unchanged.
    //
    // Existing Location response header uses
    // the preserved banner management API path.
    // =====================================================

    @PostMapping(
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<OfferBannerResponse>
            createBanner(

                    @RequestPart("data")
                    OfferBannerRequest request,

                    @RequestPart("image")
                    MultipartFile image,

                    Principal principal

            ) {

        OfferBannerResponse createdBanner =
                service.createBanner(

                        factoryManagerEmail(
                                principal
                        ),

                        request,

                        image
                );

        URI location =
                URI.create(

                        "/api/admin/banners/" +

                        createdBanner.id()
                );

        return ResponseEntity

                .created(
                        location
                )

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        createdBanner
                );
    }

    // =====================================================
    // 7. UPDATE EXISTING OFFER BANNER
    //
    // PUT /api/admin/banners/{bannerId}
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Content-Type:
    //
    // multipart/form-data
    //
    // Required part:
    //
    // data
    //
    // Optional part:
    //
    // image
    //
    // If image is omitted:
    //
    // Existing image remains unchanged.
    //
    // If image is supplied:
    //
    // Existing image is replaced after validation.
    //
    // Null optional metadata values clear the
    // corresponding existing optional values.
    //
    // Existing update behavior, validation and
    // database transactions remain unchanged.
    // =====================================================

    @PutMapping(

            value = "/{bannerId}",

            consumes =
                    MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<OfferBannerResponse>
            updateBanner(

                    @PathVariable("bannerId")
                    Long bannerId,

                    @RequestPart("data")
                    OfferBannerRequest request,

                    @RequestPart(

                            value = "image",

                            required = false
                    )
                    MultipartFile image,

                    Principal principal

            ) {

        OfferBannerResponse updatedBanner =
                service.updateBanner(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId,

                        request,

                        image
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        updatedBanner
                );
    }

    // =====================================================
    // 8. REPLACE EXISTING BANNER IMAGE ONLY
    //
    // PUT /api/admin/banners/{bannerId}/image
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Content-Type:
    //
    // multipart/form-data
    //
    // Request part:
    //
    // image
    //
    // Existing title, description, dates,
    // button details and activation setting
    // remain unchanged.
    //
    // This endpoint is optional for the frontend.
    //
    // The main update endpoint also supports
    // image replacement.
    //
    // Existing supported image formats,
    // image validation and storage functionality
    // remain unchanged.
    // =====================================================

    @PutMapping(

            value = "/{bannerId}/image",

            consumes =
                    MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<OfferBannerResponse>
            replaceBannerImage(

                    @PathVariable("bannerId")
                    Long bannerId,

                    @RequestPart("image")
                    MultipartFile image,

                    Principal principal

            ) {

        OfferBannerResponse updatedBanner =
                service.replaceBannerImage(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId,

                        image
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        updatedBanner
                );
    }

    // =====================================================
    // 9. ACTIVATE OR DEACTIVATE OFFER BANNER
    //
    // PATCH /api/admin/banners/{bannerId}/status
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Content-Type:
    //
    // application/json
    //
    // Enable:
    //
    // {
    //     "active": true
    // }
    //
    // Disable:
    //
    // {
    //     "active": false
    // }
    //
    // Enabling a banner does not bypass
    // its scheduled promotional dates.
    //
    // Existing homepage publication rules
    // remain inside OfferBannerService.
    //
    // No automatic changes are made to
    // banner start or end dates.
    // =====================================================

    @PatchMapping(

            value = "/{bannerId}/status",

            consumes =
                    MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<OfferBannerResponse>
            updateBannerStatus(

                    @PathVariable("bannerId")
                    Long bannerId,

                    @RequestBody
                    BannerStatusRequest request,

                    Principal principal

            ) {

        if (
                request == null ||

                request.active() == null
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Banner activation setting is required."
            );
        }

        OfferBannerResponse updatedBanner =
                service.updateBannerStatus(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId,

                        request.active()
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        updatedBanner
                );
    }

    // =====================================================
    // 10. UPDATE BANNER DISPLAY ORDER
    //
    // PATCH /api/admin/banners/{bannerId}/order
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Content-Type:
    //
    // application/json
    //
    // Example:
    //
    // {
    //     "displayOrder": 1
    // }
    //
    // Smaller display order values appear first
    // in the public homepage carousel.
    //
    // Existing display order validation
    // remains inside OfferBannerService.
    //
    // No banner image or metadata is modified
    // unnecessarily.
    // =====================================================

    @PatchMapping(

            value = "/{bannerId}/order",

            consumes =
                    MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<OfferBannerResponse>
            updateBannerOrder(

                    @PathVariable("bannerId")
                    Long bannerId,

                    @RequestBody
                    BannerOrderRequest request,

                    Principal principal

            ) {

        if (
                request == null ||

                request.displayOrder() == null
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Display order is required."
            );
        }

        OfferBannerResponse updatedBanner =
                service.updateBannerOrder(

                        factoryManagerEmail(
                                principal
                        ),

                        bannerId,

                        request.displayOrder()
                );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(
                        updatedBanner
                );
    }

    // =====================================================
    // 11. SOFT REMOVE OFFER BANNER
    //
    // DELETE /api/admin/banners/{bannerId}
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Existing soft removal functionality
    // remains unchanged.
    //
    // The database row is retained.
    //
    // The service disables the banner and
    // records its removal timestamp.
    //
    // Removed banners disappear from:
    //
    // - Factory Manager banner management lists.
    //
    // - Public homepage.
    //
    // - Public image retrieval.
    //
    // - Protected banner image preview.
    //
    // Historical audit records are preserved.
    //
    // The authenticated Factory Manager email
    // is passed to the existing service method.
    //
    // Existing database column names remain
    // unchanged for compatibility.
    //
    // Example response:
    //
    // {
    //     "success": true,
    //     "bannerId": 12,
    //     "message": "Offer banner removed successfully."
    // }
    // =====================================================

    @DeleteMapping("/{bannerId}")
    public ResponseEntity<Map<String, Object>>
            removeBanner(

                    @PathVariable("bannerId")
                    Long bannerId,

                    Principal principal

            ) {

        service.removeBanner(

                factoryManagerEmail(
                        principal
                ),

                bannerId
        );

        return ResponseEntity

                .ok()

                .cacheControl(
                        CacheControl.noStore()
                )

                .body(

                        Map.<String, Object>of(

                                "success",

                                true,

                                "bannerId",

                                bannerId,

                                "message",

                                "Offer banner removed successfully."
                        )
                );
    }
}