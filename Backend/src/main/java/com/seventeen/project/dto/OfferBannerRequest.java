
package com.seventeen.project.dto;

import java.time.LocalDate;

public record OfferBannerRequest(

        // =================================================
        // BANNER TITLE
        //
        // Required.
        // Maximum 150 characters.
        // =================================================

        String title,

        // =================================================
        // PROMOTIONAL DESCRIPTION
        //
        // Optional.
        // Maximum 1000 characters.
        // =================================================

        String description,

        // =================================================
        // IMAGE ALTERNATIVE TEXT
        //
        // Required.
        // Maximum 200 characters.
        //
        // Used for accessibility and when
        // an image cannot be displayed.
        // =================================================

        String altText,

        // =================================================
        // OPTIONAL PROMOTIONAL BUTTON
        //
        // Examples:
        //
        // Shop Now
        // View Offers
        // Explore Products
        //
        // Maximum 50 characters.
        // =================================================

        String buttonText,

        // =================================================
        // OPTIONAL BUTTON DESTINATION
        //
        // Examples:
        //
        // /shop
        // /flavours
        //
        // Maximum 500 characters.
        //
        // The service validates allowed
        // internal website destinations.
        // =================================================

        String buttonLink,

        // =================================================
        // OFFER START DATE
        //
        // Optional.
        //
        // Format:
        //
        // YYYY-MM-DD
        //
        // Null means there is no specific
        // starting date restriction.
        // =================================================

        LocalDate startDate,

        // =================================================
        // OFFER END DATE
        //
        // Optional.
        //
        // Format:
        //
        // YYYY-MM-DD
        //
        // Null means there is no specific
        // ending date restriction.
        //
        // End date is inclusive.
        // =================================================

        LocalDate endDate,

        // =================================================
        // DISPLAY ORDER
        //
        // Non-negative integer.
        //
        // Lower numbers appear first
        // in the homepage carousel.
        //
        // Default for creation: 0.
        // =================================================

        Integer displayOrder,

        // =================================================
        // ADMINISTRATOR ACTIVATION SETTING
        //
        // true  = enabled
        // false = disabled
        //
        // Default for creation: false.
        //
        // Actual homepage visibility also
        // depends on the promotional dates.
        // =================================================

        Boolean active

) {

    // =====================================================
    // DEFAULT VALUES FOR NEW BANNERS
    //
    // The service should use these methods when
    // creating a new banner with omitted values.
    //
    // For updates, the service must explicitly
    // decide whether to preserve existing values.
    // =====================================================

    public int displayOrderOrDefault() {

        return displayOrder != null
                ? displayOrder
                : 0;
    }

    public boolean activeOrDefault() {

        return Boolean.TRUE.equals(active);
    }

    // =====================================================
    // CHECK WHETHER A BUTTON HAS BEEN PROVIDED
    // =====================================================

    public boolean hasButtonText() {

        return buttonText != null &&
                !buttonText.isBlank();
    }

    public boolean hasButtonLink() {

        return buttonLink != null &&
                !buttonLink.isBlank();
    }

    public boolean hasButton() {

        return hasButtonText() &&
                hasButtonLink();
    }

    // =====================================================
    // CHECK WHETHER OFFER DATES ARE VALID
    //
    // Start and end dates are optional.
    //
    // If both are provided, the end date
    // cannot be before the start date.
    // =====================================================

    public boolean hasValidDateRange() {

        if (
                startDate == null ||
                endDate == null
        ) {
            return true;
        }

        return !endDate.isBefore(startDate);
    }

    // =====================================================
    // CHECK WHETHER BUTTON DETAILS ARE COMPLETE
    //
    // Both button text and link must be supplied,
    // or both must be omitted.
    // =====================================================

    public boolean hasValidButtonPair() {

        return hasButtonText() ==
                hasButtonLink();
    }

    // =====================================================
    // CHECK DISPLAY ORDER
    // =====================================================

    public boolean hasValidDisplayOrder() {

        return displayOrder == null ||
                displayOrder >= 0;
    }
}
