
package com.seventeen.project.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.seventeen.project.model.OfferBanner;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Objects;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record OfferBannerResponse(

        // =================================================
        // UNIQUE BANNER ID
        // =================================================

        Long id,

        // =================================================
        // PROMOTIONAL INFORMATION
        // =================================================

        String title,

        String description,

        String altText,

        // =================================================
        // IMAGE INFORMATION
        //
        // Image bytes are not included in JSON.
        //
        // React retrieves the image using imageUrl.
        // =================================================

        String imageUrl,

        String imageContentType,

        String imageOriginalName,

        // =================================================
        // OPTIONAL PROMOTIONAL BUTTON
        // =================================================

        String buttonText,

        String buttonLink,

        // =================================================
        // PROMOTIONAL PERIOD
        // =================================================

        LocalDate startDate,

        LocalDate endDate,

        // =================================================
        // CAROUSEL DISPLAY ORDER
        // =================================================

        Integer displayOrder,

        // =================================================
        // ADMINISTRATOR ACTIVATION SETTING
        // =================================================

        Boolean active,

        // =================================================
        // CALCULATED BANNER STATUS
        //
        // ACTIVE
        // INACTIVE
        // SCHEDULED
        // EXPIRED
        // REMOVED
        // =================================================

        String status,

        // =================================================
        // ACTUAL HOMEPAGE VISIBILITY
        // =================================================

        Boolean currentlyPublished,

        // =================================================
        // ADMINISTRATIVE AUDIT INFORMATION
        //
        // Only returned to Administrator.
        // =================================================

        Long createdBy,

        String createdByName,

        Long updatedBy,

        String updatedByName,

        // =================================================
        // DATABASE TIMESTAMPS
        // =================================================

        OffsetDateTime createdAt,

        OffsetDateTime updatedAt,

        OffsetDateTime removedAt

) {

    // =====================================================
    // CONVERT MODEL TO ADMIN RESPONSE
    //
    // Administrator can preview:
    //
    // - Active banners
    // - Inactive banners
    // - Scheduled banners
    // - Expired banners
    //
    // Uses the protected Admin image endpoint.
    // =====================================================

    public static OfferBannerResponse fromAdmin(
            OfferBanner banner
    ) {

        return fromAdmin(
                banner,
                null,
                null
        );
    }

    // =====================================================
    // ADMIN RESPONSE WITH RESPONSIBLE USER NAMES
    // =====================================================

    public static OfferBannerResponse fromAdmin(
            OfferBanner banner,
            String createdByName,
            String updatedByName
    ) {

        Objects.requireNonNull(
                banner,
                "Offer banner is required."
        );

        LocalDate today =
                OfferBanner.factoryToday();

        String status =
                banner.getStatus(today);

        String imageUrl =
                "/api/admin/banners/" +
                banner.getId() +
                "/image";

        // =============================================
        // VERSION IMAGE URL
        //
        // When an image is replaced, updatedAt changes.
        //
        // This helps prevent the browser from displaying
        // an outdated version of the image.
        // =============================================

        imageUrl = appendImageVersion(
                imageUrl,
                banner.getUpdatedAt()
        );

        return new OfferBannerResponse(

                banner.getId(),

                banner.getTitle(),

                banner.getDescription(),

                banner.getAltText(),

                imageUrl,

                banner.getImageContentType(),

                banner.getImageOriginalName(),

                banner.getButtonText(),

                banner.getButtonLink(),

                banner.getStartDate(),

                banner.getEndDate(),

                banner.getDisplayOrder(),

                banner.isEnabled(),

                status,

                OfferBanner.STATUS_ACTIVE.equals(
                        status
                ),

                banner.getCreatedBy(),

                createdByName,

                banner.getUpdatedBy(),

                updatedByName,

                banner.getCreatedAt(),

                banner.getUpdatedAt(),

                banner.getRemovedAt()
        );
    }

    // =====================================================
    // CONVERT MODEL TO PUBLIC HOMEPAGE RESPONSE
    //
    // Only currently published banners are permitted.
    //
    // Public responses do not expose:
    //
    // - Administrator IDs
    // - Administrator names
    // - Original uploaded file names
    // - Internal creation timestamps
    // - Removal timestamps
    // =====================================================

    public static OfferBannerResponse fromPublic(
            OfferBanner banner
    ) {

        return fromPublic(
                banner,
                OfferBanner.factoryToday()
        );
    }

    public static OfferBannerResponse fromPublic(
            OfferBanner banner,
            LocalDate currentDate
    ) {

        Objects.requireNonNull(
                banner,
                "Offer banner is required."
        );

        String status =
                banner.getStatus(currentDate);

        if (
                !OfferBanner.STATUS_ACTIVE.equals(
                        status
                )
        ) {

            throw new IllegalArgumentException(
                    "Only currently published banners " +
                    "can be returned publicly."
            );
        }

        String imageUrl =
                "/api/public/banners/" +
                banner.getId() +
                "/image";

        imageUrl = appendImageVersion(
                imageUrl,
                banner.getUpdatedAt()
        );

        return new OfferBannerResponse(

                banner.getId(),

                banner.getTitle(),

                banner.getDescription(),

                banner.getAltText(),

                imageUrl,

                banner.getImageContentType(),

                null,

                banner.getButtonText(),

                banner.getButtonLink(),

                banner.getStartDate(),

                banner.getEndDate(),

                banner.getDisplayOrder(),

                true,

                OfferBanner.STATUS_ACTIVE,

                true,

                null,

                null,

                null,

                null,

                null,

                banner.getUpdatedAt(),

                null
        );
    }

    // =====================================================
    // APPEND IMAGE VERSION
    //
    // Example:
    //
    // /api/public/banners/12/image?v=1796553000000
    //
    // The backend must still validate banner publication
    // status when the actual image is requested.
    //
    // The version parameter is not an authorization key.
    // =====================================================

    private static String appendImageVersion(
            String imageUrl,
            OffsetDateTime updatedAt
    ) {

        if (updatedAt == null) {
            return imageUrl;
        }

        long version =
                updatedAt
                        .toInstant()
                        .toEpochMilli();

        return imageUrl + "?v=" + version;
    }
}
