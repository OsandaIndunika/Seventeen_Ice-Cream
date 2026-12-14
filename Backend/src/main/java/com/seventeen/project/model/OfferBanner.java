
package com.seventeen.project.model;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

public class OfferBanner {

    // =====================================================
    // FACTORY TIME ZONE
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    // =====================================================
    // BANNER STATUS VALUES
    // =====================================================

    public static final String STATUS_ACTIVE =
            "ACTIVE";

    public static final String STATUS_INACTIVE =
            "INACTIVE";

    public static final String STATUS_SCHEDULED =
            "SCHEDULED";

    public static final String STATUS_EXPIRED =
            "EXPIRED";

    public static final String STATUS_REMOVED =
            "REMOVED";

    // =====================================================
    // DATABASE FIELDS
    // =====================================================

    private Long id;

    private String title;

    private String description;

    private String altText;

    private String imageContentType;

    private String imageOriginalName;

    private String buttonText;

    private String buttonLink;

    private LocalDate startDate;

    private LocalDate endDate;

    private Integer displayOrder;

    private Boolean active;

    private Long createdBy;

    private Long updatedBy;

    private OffsetDateTime createdAt;

    private OffsetDateTime updatedAt;

    private OffsetDateTime removedAt;

    // =====================================================
    // DEFAULT CONSTRUCTOR
    // =====================================================

    public OfferBanner() {
    }

    // =====================================================
    // FULL CONSTRUCTOR
    // =====================================================

    public OfferBanner(
            Long id,
            String title,
            String description,
            String altText,
            String imageContentType,
            String imageOriginalName,
            String buttonText,
            String buttonLink,
            LocalDate startDate,
            LocalDate endDate,
            Integer displayOrder,
            Boolean active,
            Long createdBy,
            Long updatedBy,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt,
            OffsetDateTime removedAt
    ) {
        this.id = id;
        this.title = title;
        this.description = description;
        this.altText = altText;
        this.imageContentType = imageContentType;
        this.imageOriginalName = imageOriginalName;
        this.buttonText = buttonText;
        this.buttonLink = buttonLink;
        this.startDate = startDate;
        this.endDate = endDate;
        this.displayOrder = displayOrder;
        this.active = active;
        this.createdBy = createdBy;
        this.updatedBy = updatedBy;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
        this.removedAt = removedAt;
    }

    // =====================================================
    // ID
    // =====================================================

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    // =====================================================
    // TITLE
    // =====================================================

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    // =====================================================
    // DESCRIPTION
    // =====================================================

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    // =====================================================
    // IMAGE ALTERNATIVE TEXT
    // =====================================================

    public String getAltText() {
        return altText;
    }

    public void setAltText(String altText) {
        this.altText = altText;
    }

    // =====================================================
    // IMAGE CONTENT TYPE
    // =====================================================

    public String getImageContentType() {
        return imageContentType;
    }

    public void setImageContentType(
            String imageContentType
    ) {
        this.imageContentType = imageContentType;
    }

    // =====================================================
    // ORIGINAL IMAGE FILE NAME
    // =====================================================

    public String getImageOriginalName() {
        return imageOriginalName;
    }

    public void setImageOriginalName(
            String imageOriginalName
    ) {
        this.imageOriginalName = imageOriginalName;
    }

    // =====================================================
    // BUTTON TEXT
    // =====================================================

    public String getButtonText() {
        return buttonText;
    }

    public void setButtonText(String buttonText) {
        this.buttonText = buttonText;
    }

    // =====================================================
    // BUTTON LINK
    // =====================================================

    public String getButtonLink() {
        return buttonLink;
    }

    public void setButtonLink(String buttonLink) {
        this.buttonLink = buttonLink;
    }

    // =====================================================
    // OFFER START DATE
    // =====================================================

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    // =====================================================
    // OFFER END DATE
    // =====================================================

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    // =====================================================
    // DISPLAY ORDER
    // =====================================================

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(
            Integer displayOrder
    ) {
        this.displayOrder = displayOrder;
    }

    // =====================================================
    // ADMINISTRATOR ACTIVATION SETTING
    // =====================================================

    public Boolean getActive() {
        return active;
    }

    public void setActive(Boolean active) {
        this.active = active;
    }

    // =====================================================
    // CREATED BY
    // =====================================================

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    // =====================================================
    // UPDATED BY
    // =====================================================

    public Long getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(Long updatedBy) {
        this.updatedBy = updatedBy;
    }

    // =====================================================
    // CREATED DATE AND TIME
    // =====================================================

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(
            OffsetDateTime createdAt
    ) {
        this.createdAt = createdAt;
    }

    // =====================================================
    // UPDATED DATE AND TIME
    // =====================================================

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(
            OffsetDateTime updatedAt
    ) {
        this.updatedAt = updatedAt;
    }

    // =====================================================
    // REMOVED DATE AND TIME
    // =====================================================

    public OffsetDateTime getRemovedAt() {
        return removedAt;
    }

    public void setRemovedAt(
            OffsetDateTime removedAt
    ) {
        this.removedAt = removedAt;
    }

    // =====================================================
    // CHECK WHETHER BANNER IS ENABLED
    //
    // This represents the Administrator's activation
    // setting, not necessarily homepage visibility.
    // =====================================================

    public boolean isEnabled() {
        return Boolean.TRUE.equals(active);
    }

    // =====================================================
    // CHECK WHETHER BANNER HAS BEEN REMOVED
    // =====================================================

    public boolean isRemoved() {
        return removedAt != null;
    }

    // =====================================================
    // GET CURRENT FACTORY DATE
    //
    // Always uses Sri Lanka time.
    // =====================================================

    public static LocalDate factoryToday() {
        return LocalDate.now(FACTORY_ZONE);
    }

    // =====================================================
    // CALCULATE CURRENT BANNER STATUS
    //
    // No separate status column is required.
    //
    // Status is calculated dynamically from:
    //
    // 1. removed_at
    // 2. active
    // 3. start_date
    // 4. end_date
    //
    // End date is inclusive.
    // =====================================================

    public String getStatus() {

        return getStatus(factoryToday());
    }

    public String getStatus(LocalDate currentDate) {

        LocalDate today =
                currentDate != null
                        ? currentDate
                        : factoryToday();

        // =============================================
        // REMOVED BANNER
        // =============================================

        if (isRemoved()) {
            return STATUS_REMOVED;
        }

        // =============================================
        // INACTIVE BANNER
        // =============================================

        if (!isEnabled()) {
            return STATUS_INACTIVE;
        }

        // =============================================
        // SCHEDULED BANNER
        // =============================================

        if (
                startDate != null &&
                today.isBefore(startDate)
        ) {
            return STATUS_SCHEDULED;
        }

        // =============================================
        // EXPIRED BANNER
        // =============================================

        if (
                endDate != null &&
                today.isAfter(endDate)
        ) {
            return STATUS_EXPIRED;
        }

        // =============================================
        // CURRENTLY PUBLISHED BANNER
        // =============================================

        return STATUS_ACTIVE;
    }

    // =====================================================
    // CHECK WHETHER BANNER CAN APPEAR ON HOMEPAGE
    // =====================================================

    public boolean isCurrentlyPublished() {

        return STATUS_ACTIVE.equals(
                getStatus()
        );
    }

    public boolean isCurrentlyPublished(
            LocalDate currentDate
    ) {

        return STATUS_ACTIVE.equals(
                getStatus(currentDate)
        );
    }
}
