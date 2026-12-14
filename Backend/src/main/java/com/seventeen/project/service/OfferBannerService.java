package com.seventeen.project.service;

import com.seventeen.project.dto.OfferBannerRequest;
import com.seventeen.project.dto.OfferBannerResponse;
import com.seventeen.project.model.OfferBanner;
import com.seventeen.project.repository.OfferBannerRepository;
import com.seventeen.project.repository.OfferBannerRepository.BannerImage;
import com.seventeen.project.repository.OfferBannerRepository.BannerSummary;

import java.awt.image.BufferedImage;

import java.io.ByteArrayInputStream;
import java.io.IOException;

import java.time.LocalDate;

import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.Objects;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OfferBannerService {

    private final OfferBannerRepository repository;

    // =====================================================
    // UPDATED ROLE RESPONSIBILITY
    //
    // Offer Banner Management is now assigned to
    // FACTORY_MANAGER instead of ADMIN.
    //
    // Existing management functionality:
    //
    // - View all nonremoved banners.
    // - Create promotional banners.
    // - Edit promotional information.
    // - Upload and replace banner images.
    // - Schedule promotional dates.
    // - Activate and deactivate banners.
    // - Change banner display order.
    // - Soft remove banners.
    //
    // Public homepage banner retrieval remains unchanged.
    //
    // IMPORTANT:
    //
    // Do not add a class-level @PreAuthorize restriction
    // because this service also provides public methods.
    //
    // Management methods independently validate the
    // authenticated, enabled Factory Manager account.
    //
    // Existing database tables, DTOs, image validation,
    // transactions and historical records are preserved.
    // =====================================================

    // =====================================================
    // BANNER CONFIGURATION
    // =====================================================

    private static final long MAX_IMAGE_SIZE =
            5L * 1024L * 1024L;

    private static final int MAX_IMAGE_WIDTH =
            4096;

    private static final int MAX_IMAGE_HEIGHT =
            4096;

    private static final long MAX_IMAGE_PIXELS =
            12_000_000L;

    private static final int MAX_TITLE_LENGTH =
            150;

    private static final int MAX_DESCRIPTION_LENGTH =
            1000;

    private static final int MAX_ALT_TEXT_LENGTH =
            200;

    private static final int MAX_BUTTON_TEXT_LENGTH =
            50;

    private static final int MAX_BUTTON_LINK_LENGTH =
            500;

    private static final int MAX_FILENAME_LENGTH =
            255;

    // =====================================================
    // ALLOWED IMAGE CONTENT TYPES
    //
    // SVG, GIF, PDF and other file types
    // are not supported.
    // =====================================================

    private static final Set<String> ALLOWED_IMAGE_TYPES =
            Set.of(
                    "image/jpeg",
                    "image/png",
                    "image/webp"
            );

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing repository dependency preserved.
    // =====================================================

    public OfferBannerService(
            OfferBannerRepository repository
    ) {
        this.repository = repository;
    }

    // =====================================================
    // INTERNAL VALIDATED IMAGE RECORD
    // =====================================================

    private record ValidatedImage(

            byte[] data,

            String contentType,

            String originalFileName

    ) {
    }

    // =====================================================
    // INTERNAL VALIDATED BANNER REQUEST
    // =====================================================

    private record ValidatedBannerRequest(

            String title,

            String description,

            String altText,

            String buttonText,

            String buttonLink,

            LocalDate startDate,

            LocalDate endDate,

            int displayOrder,

            boolean active

    ) {
    }

    // =====================================================
    // EXCEPTION HELPERS
    // =====================================================

    private ResponseStatusException badRequest(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private ResponseStatusException unauthorized(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                message
        );
    }

    private ResponseStatusException forbidden(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                message
        );
    }

    private ResponseStatusException notFound(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                message
        );
    }

    private ResponseStatusException conflict(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.CONFLICT,
                message
        );
    }

    private ResponseStatusException invalidImageType(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                message
        );
    }

    private ResponseStatusException imageTooLarge(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.PAYLOAD_TOO_LARGE,
                message
        );
    }

    private ResponseStatusException internalError(
            String message
    ) {
        return new ResponseStatusException(
                HttpStatus.INTERNAL_SERVER_ERROR,
                message
        );
    }

    // =====================================================
    // UPDATED: VALIDATE AUTHENTICATED FACTORY MANAGER
    //
    // Previous method:
    //
    // requireAdmin(...)
    //
    // Updated method:
    //
    // requireFactoryManager(...)
    //
    // The email must come from Spring Security's
    // authenticated Principal through the controller.
    //
    // Never use an account ID or email supplied
    // by the frontend request body.
    //
    // Only enabled FACTORY_MANAGER accounts are accepted.
    //
    // IMPORTANT:
    //
    // OfferBannerRepository.java must provide:
    //
    // findFactoryManagerIdByEmail(String email)
    //
    // The repository query must validate:
    //
    // role = 'FACTORY_MANAGER'
    // enabled = TRUE
    //
    // Public banner retrieval methods do not call
    // this authentication helper.
    // =====================================================

    private Long requireFactoryManager(
            String email
    ) {

        if (
                email == null ||
                email.isBlank()
        ) {

            throw unauthorized(
                    "Factory Manager authentication required."
            );
        }

        return repository
                .findFactoryManagerIdByEmail(
                        email.trim()
                )
                .orElseThrow(
                        () -> forbidden(
                                "An enabled Factory Manager account " +
                                "is required to manage offer banners."
                        )
                );
    }

    // =====================================================
    // VALIDATE BANNER ID
    // =====================================================

    private void validateBannerId(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw badRequest(
                    "A valid banner ID is required."
            );
        }
    }

    // =====================================================
    // REQUIRED TEXT VALIDATION
    // =====================================================

    private String requiredText(
            String value,
            String fieldName,
            int maxLength
    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            throw badRequest(
                    fieldName + " is required."
            );
        }

        String normalized =
                value.strip();

        if (
                normalized.length() >
                maxLength
        ) {

            throw badRequest(
                    fieldName +
                    " cannot exceed " +
                    maxLength +
                    " characters."
            );
        }

        if (normalized.indexOf('\0') >= 0) {

            throw badRequest(
                    fieldName +
                    " contains invalid characters."
            );
        }

        return normalized;
    }

    // =====================================================
    // OPTIONAL TEXT VALIDATION
    //
    // Blank optional values are stored as NULL.
    // =====================================================

    private String optionalText(
            String value,
            String fieldName,
            int maxLength
    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            return null;
        }

        String normalized =
                value.strip();

        if (
                normalized.length() >
                maxLength
        ) {

            throw badRequest(
                    fieldName +
                    " cannot exceed " +
                    maxLength +
                    " characters."
            );
        }

        if (normalized.indexOf('\0') >= 0) {

            throw badRequest(
                    fieldName +
                    " contains invalid characters."
            );
        }

        return normalized;
    }

    // =====================================================
    // VALIDATE PROMOTIONAL BUTTON LINK
    //
    // Only safe internal application paths
    // are permitted.
    //
    // Existing link validation remains unchanged.
    // =====================================================

    private String validateButtonLink(
            String buttonLink
    ) {

        String link =
                optionalText(
                        buttonLink,
                        "Button destination",
                        MAX_BUTTON_LINK_LENGTH
                );

        if (link == null) {

            return null;
        }

        if (
                !link.matches(
                        "^/(?:[A-Za-z0-9_-]+/)*" +
                        "[A-Za-z0-9_-]*$"
                )
        ) {

            throw badRequest(
                    "Button destination must be a safe " +
                    "internal website path such as /shop " +
                    "or /flavours."
            );
        }

        return link;
    }

    // =====================================================
    // VALIDATE DISPLAY ORDER
    // =====================================================

    private int validateDisplayOrder(
            Integer displayOrder
    ) {

        if (displayOrder == null) {

            throw badRequest(
                    "Display order is required."
            );
        }

        if (displayOrder < 0) {

            throw badRequest(
                    "Display order cannot be negative."
            );
        }

        return displayOrder;
    }

    // =====================================================
    // VALIDATE OFFER DATES
    //
    // Start and end dates are optional.
    //
    // Past dates are permitted because the Factory
    // Manager may maintain historical promotional banners.
    //
    // Existing date validation remains unchanged.
    // =====================================================

    private void validateDateRange(
            LocalDate startDate,
            LocalDate endDate
    ) {

        if (
                startDate != null &&
                endDate != null &&
                endDate.isBefore(startDate)
        ) {

            throw badRequest(
                    "Offer end date cannot be before " +
                    "the start date."
            );
        }

        if (
                startDate != null &&
                (
                        startDate.getYear() < 1 ||
                        startDate.getYear() > 9999
                )
        ) {

            throw badRequest(
                    "Invalid offer start date."
            );
        }

        if (
                endDate != null &&
                (
                        endDate.getYear() < 1 ||
                        endDate.getYear() > 9999
                )
        ) {

            throw badRequest(
                    "Invalid offer end date."
            );
        }
    }

    // =====================================================
    // VALIDATE COMPLETE BANNER REQUEST
    //
    // For creation:
    //
    // Missing display order defaults to 0.
    // Missing activation setting defaults to false.
    //
    // For editing:
    //
    // Missing display order preserves the current value.
    // Missing activation setting preserves the current value.
    //
    // Other metadata fields are treated as a full
    // replacement during a PUT request.
    //
    // Existing validation functionality preserved.
    // =====================================================

    private ValidatedBannerRequest validateRequest(
            OfferBannerRequest request,
            OfferBanner existingBanner
    ) {

        if (request == null) {

            throw badRequest(
                    "Banner information is required."
            );
        }

        // =============================================
        // TITLE
        // =============================================

        String title =
                requiredText(
                        request.title(),
                        "Banner title",
                        MAX_TITLE_LENGTH
                );

        // =============================================
        // DESCRIPTION
        // =============================================

        String description =
                optionalText(
                        request.description(),
                        "Banner description",
                        MAX_DESCRIPTION_LENGTH
                );

        // =============================================
        // IMAGE ALTERNATIVE TEXT
        // =============================================

        String altText =
                requiredText(
                        request.altText(),
                        "Image alternative text",
                        MAX_ALT_TEXT_LENGTH
                );

        // =============================================
        // OPTIONAL PROMOTIONAL BUTTON
        // =============================================

        String buttonText =
                optionalText(
                        request.buttonText(),
                        "Button text",
                        MAX_BUTTON_TEXT_LENGTH
                );

        String buttonLink =
                validateButtonLink(
                        request.buttonLink()
                );

        if (
                (buttonText == null) !=
                (buttonLink == null)
        ) {

            throw badRequest(
                    "Button text and button destination " +
                    "must both be provided or both omitted."
            );
        }

        // =============================================
        // PROMOTIONAL DATES
        // =============================================

        LocalDate startDate =
                request.startDate();

        LocalDate endDate =
                request.endDate();

        validateDateRange(
                startDate,
                endDate
        );

        // =============================================
        // DISPLAY ORDER
        // =============================================

        Integer requestedOrder =
                request.displayOrder();

        if (requestedOrder == null) {

            requestedOrder =
                    existingBanner != null

                            ? existingBanner.getDisplayOrder()

                            : request.displayOrderOrDefault();
        }

        int displayOrder =
                validateDisplayOrder(
                        requestedOrder
                );

        // =============================================
        // FACTORY MANAGER ACTIVATION SETTING
        //
        // Existing activation logic unchanged.
        // =============================================

        boolean active;

        if (request.active() != null) {

            active =
                    request.active();

        } else if (existingBanner != null) {

            active =
                    existingBanner.isEnabled();

        } else {

            active =
                    request.activeOrDefault();
        }

        // =============================================
        // RETURN VALIDATED INFORMATION
        // =============================================

        return new ValidatedBannerRequest(

                title,

                description,

                altText,

                buttonText,

                buttonLink,

                startDate,

                endDate,

                displayOrder,

                active
        );
    }

    // =====================================================
    // NORMALIZE UPLOADED CONTENT TYPE
    // =====================================================

    private String normalizeContentType(
            String contentType
    ) {

        if (
                contentType == null ||
                contentType.isBlank()
        ) {

            return null;
        }

        String normalized =
                contentType
                        .strip()
                        .toLowerCase(
                                Locale.ROOT
                        );

        if (
                normalized.equals("image/jpg") ||
                normalized.equals("image/pjpeg")
        ) {

            return "image/jpeg";
        }

        return normalized;
    }

    // =====================================================
    // VALIDATE ORIGINAL IMAGE FILENAME
    //
    // The filename is stored only as metadata.
    //
    // It is never used as a server filesystem path.
    // =====================================================

    private String normalizeImageFileName(
            String originalFileName,
            String contentType
    ) {

        String extension =
                switch (contentType) {

                    case "image/jpeg" -> ".jpg";

                    case "image/png" -> ".png";

                    case "image/webp" -> ".webp";

                    default -> "";
                };

        if (
                originalFileName == null ||
                originalFileName.isBlank()
        ) {

            return "banner" + extension;
        }

        // Remove possible path components.

        String filename =
                originalFileName
                        .replace('\\', '/');

        int slashIndex =
                filename.lastIndexOf('/');

        if (slashIndex >= 0) {

            filename =
                    filename.substring(
                            slashIndex + 1
                    );
        }

        // Remove control characters.

        filename =
                filename
                        .replaceAll(
                                "\\p{Cntrl}",
                                ""
                        )
                        .strip();

        if (
                filename.isBlank() ||
                filename.equals(".") ||
                filename.equals("..")
        ) {

            filename =
                    "banner" + extension;
        }

        if (
                filename.length() >
                MAX_FILENAME_LENGTH
        ) {

            throw badRequest(
                    "Image filename cannot exceed " +
                    MAX_FILENAME_LENGTH +
                    " characters."
            );
        }

        return filename;
    }

    // =====================================================
    // CHECK ACTUAL IMAGE SIGNATURE
    //
    // Existing JPEG, PNG and WebP verification
    // remains unchanged.
    // =====================================================

    private String detectImageContentType(
            byte[] data
    ) {

        if (
                data == null ||
                data.length < 12
        ) {

            throw invalidImageType(
                    "The uploaded file is not a valid " +
                    "supported banner image."
            );
        }

        // =============================================
        // JPEG
        //
        // FF D8 FF
        // =============================================

        if (
                (data[0] & 0xFF) == 0xFF &&
                (data[1] & 0xFF) == 0xD8 &&
                (data[2] & 0xFF) == 0xFF
        ) {

            return "image/jpeg";
        }

        // =============================================
        // PNG
        //
        // 89 50 4E 47 0D 0A 1A 0A
        // =============================================

        if (
                (data[0] & 0xFF) == 0x89 &&
                (data[1] & 0xFF) == 0x50 &&
                (data[2] & 0xFF) == 0x4E &&
                (data[3] & 0xFF) == 0x47 &&
                (data[4] & 0xFF) == 0x0D &&
                (data[5] & 0xFF) == 0x0A &&
                (data[6] & 0xFF) == 0x1A &&
                (data[7] & 0xFF) == 0x0A
        ) {

            return "image/png";
        }

        // =============================================
        // WEBP
        //
        // RIFF .... WEBP
        // =============================================

        if (
                data[0] == 'R' &&
                data[1] == 'I' &&
                data[2] == 'F' &&
                data[3] == 'F' &&

                data[8] == 'W' &&
                data[9] == 'E' &&
                data[10] == 'B' &&
                data[11] == 'P'
        ) {

            return "image/webp";
        }

        throw invalidImageType(
                "Only JPEG, PNG and WebP banner " +
                "images are permitted."
        );
    }

    // =====================================================
    // VERIFY IMAGE READER FORMAT
    // =====================================================

    private String getReaderContentType(
            ImageReader reader
    ) throws IOException {

        String format =
                reader
                        .getFormatName()
                        .toUpperCase(
                                Locale.ROOT
                        );

        return switch (format) {

            case "JPEG", "JPG" ->
                    "image/jpeg";

            case "PNG" ->
                    "image/png";

            case "WEBP" ->
                    "image/webp";

            default ->
                    throw invalidImageType(
                            "Unsupported image format."
                    );
        };
    }

    // =====================================================
    // VALIDATE IMAGE DIMENSIONS
    //
    // Maximum width: 4096 pixels.
    // Maximum height: 4096 pixels.
    // Maximum total pixels: 12 million.
    //
    // Existing image safety limits preserved.
    // =====================================================

    private void validateImageDimensions(
            int width,
            int height
    ) {

        if (
                width <= 0 ||
                height <= 0
        ) {

            throw badRequest(
                    "The uploaded image has invalid dimensions."
            );
        }

        if (
                width > MAX_IMAGE_WIDTH ||
                height > MAX_IMAGE_HEIGHT
        ) {

            throw badRequest(
                    "Banner image dimensions cannot exceed " +
                    MAX_IMAGE_WIDTH +
                    " x " +
                    MAX_IMAGE_HEIGHT +
                    " pixels."
            );
        }

        long pixels =
                (long) width * height;

        if (pixels > MAX_IMAGE_PIXELS) {

            throw badRequest(
                    "The banner image exceeds the maximum " +
                    "allowed decoded image size."
            );
        }
    }

    // =====================================================
    // VERIFY THAT IMAGE CAN BE DECODED
    //
    // JPEG and PNG readers are provided by Java.
    //
    // WebP requires a compatible ImageIO reader,
    // such as the TwelveMonkeys WebP plugin.
    //
    // Existing decoding functionality preserved.
    // =====================================================

    private void verifyImage(
            byte[] data,
            String detectedContentType
    ) {

        ImageReader reader = null;

        try (
                ByteArrayInputStream byteStream =
                        new ByteArrayInputStream(data);

                ImageInputStream imageStream =
                        new MemoryCacheImageInputStream(
                                byteStream
                        )
        ) {

            Iterator<ImageReader> readers =
                    ImageIO.getImageReaders(
                            imageStream
                    );

            if (!readers.hasNext()) {

                if (
                        "image/webp".equals(
                                detectedContentType
                        )
                ) {

                    throw invalidImageType(
                            "The WebP image could not be read. " +
                            "Ensure that the server supports WebP " +
                            "or upload a JPEG or PNG image."
                    );
                }

                throw invalidImageType(
                        "The uploaded image format " +
                        "could not be decoded."
                );
            }

            reader =
                    readers.next();

            String readerContentType =
                    getReaderContentType(
                            reader
                    );

            if (
                    !detectedContentType.equals(
                            readerContentType
                    )
            ) {

                throw invalidImageType(
                        "The actual image format does not " +
                        "match the uploaded file signature."
                );
            }

            imageStream.seek(0);

            reader.setInput(
                    imageStream,
                    false,
                    true
            );

            // =========================================
            // CHECK IMAGE COUNT
            //
            // Only a single static promotional image
            // is accepted.
            // =========================================

            int imageCount =
                    reader.getNumImages(true);

            if (imageCount != 1) {

                throw badRequest(
                        "Upload a single static banner image."
                );
            }

            // =========================================
            // CHECK DIMENSIONS BEFORE FULL DECODE
            // =========================================

            int width =
                    reader.getWidth(0);

            int height =
                    reader.getHeight(0);

            validateImageDimensions(
                    width,
                    height
            );

            // =========================================
            // VERIFY ACTUAL IMAGE DECODING
            // =========================================

            BufferedImage decodedImage =
                    reader.read(0);

            if (decodedImage == null) {

                throw badRequest(
                        "The uploaded image could not be decoded."
                );
            }

            try {

                validateImageDimensions(

                        decodedImage.getWidth(),

                        decodedImage.getHeight()
                );

                if (
                        decodedImage.getWidth() != width ||
                        decodedImage.getHeight() != height
                ) {

                    throw badRequest(
                            "The uploaded image contains " +
                            "inconsistent dimensions."
                    );
                }

            } finally {

                decodedImage.flush();
            }

        } catch (ResponseStatusException ex) {

            throw ex;

        } catch (
                IOException |
                RuntimeException ex
        ) {

            throw badRequest(
                    "The uploaded image is corrupted, " +
                    "invalid or unsupported."
            );

        } finally {

            if (reader != null) {

                reader.dispose();
            }
        }
    }

    // =====================================================
    // VALIDATE UPLOADED IMAGE
    //
    // Existing image validation includes:
    //
    // 1. Image presence.
    // 2. Maximum file size.
    // 3. Actual file signature.
    // 4. Allowed content type.
    // 5. Image format consistency.
    // 6. Image dimensions.
    // 7. Successful image decoding.
    // 8. Original filename normalization.
    //
    // Original verified image bytes are retained.
    // =====================================================

    private ValidatedImage validateImage(
            MultipartFile image
    ) {

        if (
                image == null ||
                image.isEmpty()
        ) {

            throw badRequest(
                    "A banner image is required."
            );
        }

        if (
                image.getSize() >
                MAX_IMAGE_SIZE
        ) {

            throw imageTooLarge(
                    "Banner image cannot exceed 5 MB."
            );
        }

        final byte[] imageData;

        try {

            imageData =
                    image.getBytes();

        } catch (IOException ex) {

            throw internalError(
                    "Unable to read the uploaded banner image."
            );
        }

        if (
                imageData.length == 0
        ) {

            throw badRequest(
                    "The uploaded banner image is empty."
            );
        }

        if (
                imageData.length >
                MAX_IMAGE_SIZE
        ) {

            throw imageTooLarge(
                    "Banner image cannot exceed 5 MB."
            );
        }

        // =============================================
        // ACTUAL IMAGE FORMAT
        // =============================================

        String detectedContentType =
                detectImageContentType(
                        imageData
                );

        if (
                !ALLOWED_IMAGE_TYPES.contains(
                        detectedContentType
                )
        ) {

            throw invalidImageType(
                    "Only JPEG, PNG and WebP images " +
                    "are supported."
            );
        }

        // =============================================
        // VALIDATE DECLARED CONTENT TYPE
        // =============================================

        String suppliedContentType =
                normalizeContentType(
                        image.getContentType()
                );

        if (
                suppliedContentType != null &&

                !suppliedContentType.equals(
                        "application/octet-stream"
                ) &&

                !suppliedContentType.equals(
                        detectedContentType
                )
        ) {

            throw invalidImageType(
                    "The uploaded file content type does " +
                    "not match its actual image format."
            );
        }

        // =============================================
        // VERIFY IMAGE DECODING AND DIMENSIONS
        // =============================================

        verifyImage(

                imageData,

                detectedContentType
        );

        // =============================================
        // NORMALIZE ORIGINAL FILENAME
        // =============================================

        String originalFileName =
                normalizeImageFileName(

                        image.getOriginalFilename(),

                        detectedContentType
                );

        return new ValidatedImage(

                imageData,

                detectedContentType,

                originalFileName
        );
    }

    // =====================================================
    // APPLY VALIDATED METADATA TO MODEL
    //
    // Existing model properties remain unchanged.
    // =====================================================

    private void applyBannerInformation(
            OfferBanner banner,
            ValidatedBannerRequest request
    ) {

        banner.setTitle(
                request.title()
        );

        banner.setDescription(
                request.description()
        );

        banner.setAltText(
                request.altText()
        );

        banner.setButtonText(
                request.buttonText()
        );

        banner.setButtonLink(
                request.buttonLink()
        );

        banner.setStartDate(
                request.startDate()
        );

        banner.setEndDate(
                request.endDate()
        );

        banner.setDisplayOrder(
                request.displayOrder()
        );

        banner.setActive(
                request.active()
        );
    }

    // =====================================================
    // RETRIEVE NONREMOVED BANNER
    // =====================================================

    private OfferBanner requireBanner(
            Long bannerId
    ) {

        validateBannerId(
                bannerId
        );

        return repository
                .findBannerById(
                        bannerId
                )
                .orElseThrow(
                        () -> notFound(
                                "Offer banner was not found."
                        )
                );
    }

    // =====================================================
    // RETRIEVE AND LOCK EXISTING BANNER
    //
    // Must be called within a transactional
    // service operation.
    // =====================================================

    private OfferBanner requireBannerForUpdate(
            Long bannerId
    ) {

        validateBannerId(
                bannerId
        );

        return repository
                .findBannerForUpdate(
                        bannerId
                )
                .orElseThrow(
                        () -> notFound(
                                "Offer banner was not found " +
                                "or has already been removed."
                        )
                );
    }

    // =====================================================
    // VERIFY DATABASE UPDATE RESULT
    // =====================================================

    private void requireUpdatedRow(
            int updatedRows
    ) {

        if (updatedRows != 1) {

            throw conflict(
                    "The banner could not be updated. " +
                    "Refresh the banner list and try again."
            );
        }
    }

    // =====================================================
    // CONVERT MODEL TO MANAGEMENT RESPONSE
    //
    // Existing method name intentionally preserved:
    //
    // toAdminResponse(...)
    //
    // Existing DTO method intentionally preserved:
    //
    // OfferBannerResponse.fromAdmin(...)
    //
    // These names do not determine authorization.
    //
    // Historical Administrator names and new Factory
    // Manager names are retrieved from the existing
    // createdBy and updatedBy user IDs.
    //
    // Existing JSON response structure preserved.
    // =====================================================

    private OfferBannerResponse toAdminResponse(
            OfferBanner banner
    ) {

        String createdByName =
                repository
                        .findUserFullNameById(
                                banner.getCreatedBy()
                        )
                        .orElse(null);

        String updatedByName;

        if (
                Objects.equals(

                        banner.getCreatedBy(),

                        banner.getUpdatedBy()
                )
        ) {

            updatedByName =
                    createdByName;

        } else {

            updatedByName =
                    repository
                            .findUserFullNameById(
                                    banner.getUpdatedBy()
                            )
                            .orElse(null);
        }

        return OfferBannerResponse.fromAdmin(

                banner,

                createdByName,

                updatedByName
        );
    }

    // =====================================================
    // 1. FACTORY MANAGER: GET ALL NONREMOVED BANNERS
    //
    // Includes:
    //
    // ACTIVE
    // INACTIVE
    // SCHEDULED
    // EXPIRED
    //
    // Removed banners are excluded.
    //
    // Image bytes are retrieved separately.
    //
    // Only enabled Factory Manager accounts
    // can retrieve management information.
    // =====================================================

    @Transactional(readOnly = true)
    public List<OfferBannerResponse> getBanners(
            String email
    ) {

        requireFactoryManager(email);

        return repository
                .findAllBannersWithAudit()

                .stream()

                .map(
                        item ->
                                OfferBannerResponse.fromAdmin(

                                        item.banner(),

                                        item.createdByName(),

                                        item.updatedByName()
                                )
                )

                .toList();
    }

    // =====================================================
    // 2. FACTORY MANAGER: GET INDIVIDUAL BANNER
    //
    // Existing banner retrieval functionality preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public OfferBannerResponse getBanner(
            String email,
            Long bannerId
    ) {

        requireFactoryManager(email);

        OfferBanner banner =
                requireBanner(
                        bannerId
                );

        return toAdminResponse(
                banner
        );
    }

    // =====================================================
    // 3. FACTORY MANAGER: GET BANNER SUMMARY
    //
    // Existing AdminBannerManagement.jsx component
    // can be reused inside FactoryManagerDashboard.jsx.
    //
    // Existing summary calculations remain unchanged.
    // =====================================================

    @Transactional(readOnly = true)
    public BannerSummary getSummary(
            String email
    ) {

        requireFactoryManager(email);

        return repository
                .getBannerSummary();
    }

    // =====================================================
    // 4. FACTORY MANAGER: GET NEXT DISPLAY ORDER
    // =====================================================

    @Transactional(readOnly = true)
    public int getNextDisplayOrder(
            String email
    ) {

        requireFactoryManager(email);

        return repository
                .getNextDisplayOrder();
    }

    // =====================================================
    // 5. FACTORY MANAGER: CREATE NEW OFFER BANNER
    //
    // Metadata and actual image bytes are inserted
    // together into PostgreSQL.
    //
    // No server filesystem folder is required.
    //
    // The Factory Manager identity is obtained
    // from the authenticated, enabled account.
    //
    // createdBy and updatedBy now record the
    // Factory Manager's actual app_users ID.
    //
    // Existing database audit fields preserved.
    // =====================================================

    @Transactional
    public OfferBannerResponse createBanner(
            String email,
            OfferBannerRequest request,
            MultipartFile image
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        ValidatedBannerRequest validatedRequest =
                validateRequest(

                        request,

                        null
                );

        ValidatedImage validatedImage =
                validateImage(
                        image
                );

        // =============================================
        // PREPARE NEW BANNER MODEL
        // =============================================

        OfferBanner banner =
                new OfferBanner();

        applyBannerInformation(

                banner,

                validatedRequest
        );

        banner.setImageContentType(
                validatedImage.contentType()
        );

        banner.setImageOriginalName(
                validatedImage.originalFileName()
        );

        // =============================================
        // UPDATED: RECORD FACTORY MANAGER IDENTITY
        //
        // Existing database columns remain unchanged.
        // =============================================

        banner.setCreatedBy(
                factoryManagerId
        );

        banner.setUpdatedBy(
                factoryManagerId
        );

        // =============================================
        // INSERT NEW BANNER
        // =============================================

        Long bannerId =
                repository.insertBanner(

                        banner,

                        validatedImage.data()
                );

        // =============================================
        // RETURN ACTUAL SAVED DATABASE RECORD
        // =============================================

        OfferBanner savedBanner =
                repository
                        .findBannerById(
                                bannerId
                        )
                        .orElseThrow(
                                () -> internalError(
                                        "The newly created banner " +
                                        "could not be retrieved."
                                )
                        );

        return toAdminResponse(
                savedBanner
        );
    }

    // =====================================================
    // 6. FACTORY MANAGER: UPDATE EXISTING BANNER
    //
    // If a new image is provided:
    //
    // Replace existing image bytes, content type
    // and original filename.
    //
    // If no new image is provided:
    //
    // Preserve the existing uploaded image.
    //
    // Original creator and creation date remain unchanged.
    //
    // Only updatedBy records the current Factory Manager.
    //
    // Removed banners cannot be edited.
    // =====================================================

    @Transactional
    public OfferBannerResponse updateBanner(
            String email,
            Long bannerId,
            OfferBannerRequest request,
            MultipartFile image
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        validateBannerId(
                bannerId
        );

        // Validate the replacement image before
        // locking the existing database row.

        ValidatedImage replacementImage =
                null;

        if (image != null) {

            replacementImage =
                    validateImage(
                            image
                    );
        }

        // =============================================
        // LOCK CURRENT BANNER
        // =============================================

        OfferBanner existingBanner =
                requireBannerForUpdate(
                        bannerId
                );

        // =============================================
        // VALIDATE UPDATED INFORMATION
        // =============================================

        ValidatedBannerRequest validatedRequest =
                validateRequest(

                        request,

                        existingBanner
                );

        applyBannerInformation(

                existingBanner,

                validatedRequest
        );

        existingBanner.setUpdatedBy(
                factoryManagerId
        );

        byte[] replacementImageData =
                null;

        // =============================================
        // OPTIONAL IMAGE REPLACEMENT
        // =============================================

        if (replacementImage != null) {

            existingBanner.setImageContentType(
                    replacementImage.contentType()
            );

            existingBanner.setImageOriginalName(
                    replacementImage.originalFileName()
            );

            replacementImageData =
                    replacementImage.data();
        }

        // =============================================
        // UPDATE DATABASE
        //
        // Record the actual Factory Manager ID.
        //
        // Existing repository method preserved.
        // =============================================

        int updatedRows =
                repository.updateBanner(

                        bannerId,

                        existingBanner,

                        replacementImageData,

                        factoryManagerId
                );

        requireUpdatedRow(
                updatedRows
        );

        // =============================================
        // RETURN UPDATED DATABASE RECORD
        // =============================================

        OfferBanner updatedBanner =
                requireBanner(
                        bannerId
                );

        return toAdminResponse(
                updatedBanner
        );
    }

    // =====================================================
    // 7. FACTORY MANAGER: REPLACE BANNER IMAGE ONLY
    //
    // Existing promotional information remains unchanged.
    //
    // This method is available for the optional
    // dedicated image replacement endpoint.
    //
    // Existing image validation remains unchanged.
    // =====================================================

    @Transactional
    public OfferBannerResponse replaceBannerImage(
            String email,
            Long bannerId,
            MultipartFile image
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        validateBannerId(
                bannerId
        );

        ValidatedImage validatedImage =
                validateImage(
                        image
                );

        requireBannerForUpdate(
                bannerId
        );

        int updatedRows =
                repository.updateBannerImage(

                        bannerId,

                        validatedImage.data(),

                        validatedImage.contentType(),

                        validatedImage.originalFileName(),

                        factoryManagerId
                );

        requireUpdatedRow(
                updatedRows
        );

        return toAdminResponse(
                requireBanner(bannerId)
        );
    }

    // =====================================================
    // 8. FACTORY MANAGER: ACTIVATE OR DEACTIVATE BANNER
    //
    // Activation does not bypass the configured
    // promotional start and end dates.
    //
    // An enabled future banner remains SCHEDULED.
    //
    // An enabled expired banner remains EXPIRED.
    //
    // Existing public publication rules preserved.
    // =====================================================

    @Transactional
    public OfferBannerResponse updateBannerStatus(
            String email,
            Long bannerId,
            Boolean active
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        if (active == null) {

            throw badRequest(
                    "Banner activation setting is required."
            );
        }

        OfferBanner existingBanner =
                requireBannerForUpdate(
                        bannerId
                );

        // Avoid unnecessary database updates
        // when the requested setting is unchanged.

        if (
                existingBanner.isEnabled() ==
                active.booleanValue()
        ) {

            return toAdminResponse(
                    existingBanner
            );
        }

        int updatedRows =
                repository.updateBannerStatus(

                        bannerId,

                        active,

                        factoryManagerId
                );

        requireUpdatedRow(
                updatedRows
        );

        return toAdminResponse(
                requireBanner(bannerId)
        );
    }

    // =====================================================
    // 9. FACTORY MANAGER: UPDATE DISPLAY ORDER
    //
    // Lower display order values appear first.
    //
    // Duplicate display orders are permitted.
    //
    // When display orders are equal, the repository
    // sorts the newest banner ID first.
    //
    // Existing ordering behavior remains unchanged.
    // =====================================================

    @Transactional
    public OfferBannerResponse updateBannerOrder(
            String email,
            Long bannerId,
            Integer displayOrder
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        int validatedOrder =
                validateDisplayOrder(
                        displayOrder
                );

        OfferBanner existingBanner =
                requireBannerForUpdate(
                        bannerId
                );

        if (
                Objects.equals(

                        existingBanner.getDisplayOrder(),

                        validatedOrder
                )
        ) {

            return toAdminResponse(
                    existingBanner
            );
        }

        int updatedRows =
                repository.updateDisplayOrder(

                        bannerId,

                        validatedOrder,

                        factoryManagerId
                );

        requireUpdatedRow(
                updatedRows
        );

        return toAdminResponse(
                requireBanner(bannerId)
        );
    }

    // =====================================================
    // 10. FACTORY MANAGER: SOFT REMOVE OFFER BANNER
    //
    // Existing image and promotional metadata
    // remain stored in PostgreSQL.
    //
    // Existing database behavior:
    //
    // active = FALSE
    // removed_at = CURRENT_TIMESTAMP
    // updated_at = CURRENT_TIMESTAMP
    //
    // Repeated removal requests for the same
    // already removed banner are treated as
    // successful without changing its history.
    //
    // The authenticated Factory Manager ID is
    // passed to the existing removal method.
    //
    // No permanent deletion is introduced.
    // =====================================================

    @Transactional
    public void removeBanner(
            String email,
            Long bannerId
    ) {

        Long factoryManagerId =
                requireFactoryManager(email);

        validateBannerId(
                bannerId
        );

        int updatedRows =
                repository.softRemoveBanner(

                        bannerId,

                        factoryManagerId
                );

        if (updatedRows == 1) {

            return;
        }

        OfferBanner existingBanner =
                repository
                        .findBannerIncludingRemoved(
                                bannerId
                        )
                        .orElseThrow(
                                () -> notFound(
                                        "Offer banner was not found."
                                )
                        );

        // Previously removed banners remain removed.

        if (existingBanner.isRemoved()) {

            return;
        }

        throw conflict(
                "Unable to remove the selected offer banner."
        );
    }

    // =====================================================
    // VERIFY STORED IMAGE INFORMATION
    //
    // Prevent unexpected database values
    // from being returned as image responses.
    //
    // No full image decoding is repeated on
    // every public image request.
    //
    // Existing image validation remains unchanged.
    // =====================================================

    private BannerImage requireValidStoredImage(
            BannerImage image
    ) {

        if (
                image == null ||
                image.imageData() == null ||
                image.imageData().length == 0
        ) {

            throw notFound(
                    "Banner image was not found."
            );
        }

        if (
                image.imageData().length >
                MAX_IMAGE_SIZE
        ) {

            throw internalError(
                    "Stored banner image exceeds " +
                    "the permitted size."
            );
        }

        if (
                image.contentType() == null ||

                !ALLOWED_IMAGE_TYPES.contains(
                        image.contentType()
                )
        ) {

            throw internalError(
                    "Stored banner image format is invalid."
            );
        }

        final String actualContentType;

        try {

            actualContentType =
                    detectImageContentType(
                            image.imageData()
                    );

        } catch (ResponseStatusException ex) {

            throw internalError(
                    "Stored banner image contains invalid data."
            );
        }

        if (
                !image.contentType().equals(
                        actualContentType
                )
        ) {

            throw internalError(
                    "Stored banner image content type " +
                    "does not match its actual format."
            );
        }

        return image;
    }

    // =====================================================
    // 11. FACTORY MANAGER: GET PROTECTED BANNER IMAGE
    //
    // Existing public method name preserved:
    //
    // getAdminBannerImage(...)
    //
    // This prevents changes to the existing
    // controller method calls.
    //
    // Factory Manager can preview any nonremoved
    // banner regardless of its publication status.
    //
    // JWT authentication is required.
    //
    // Administrator no longer receives management
    // image preview authorization through this method.
    //
    // Public image retrieval remains separate.
    // =====================================================

    @Transactional(readOnly = true)
    public BannerImage getAdminBannerImage(
            String email,
            Long bannerId
    ) {

        requireFactoryManager(email);

        validateBannerId(
                bannerId
        );

        BannerImage image =
                repository
                        .findBannerImage(
                                bannerId
                        )
                        .orElseThrow(
                                () -> notFound(
                                        "Banner image was not found."
                                )
                        );

        return requireValidStoredImage(
                image
        );
    }

    // =====================================================
    // 12. PUBLIC: GET CURRENTLY PUBLISHED BANNERS
    //
    // EXISTING FUNCTIONALITY PRESERVED
    //
    // No Administrator or Factory Manager
    // authentication is required.
    //
    // Only banners satisfying:
    //
    // active = TRUE
    // removed_at IS NULL
    // start_date <= current factory date
    // end_date >= current factory date
    //
    // are returned.
    //
    // Null start and end dates are permitted.
    //
    // Uses one consistent Sri Lanka date for
    // repository retrieval and DTO conversion.
    //
    // Transferring Offer Banner Management to
    // Factory Manager does not affect this method.
    // =====================================================

    @Transactional(readOnly = true)
    public List<OfferBannerResponse> getActiveBanners() {

        LocalDate today =
                OfferBanner.factoryToday();

        return repository
                .findActiveBanners(
                        today
                )

                .stream()

                .filter(
                        banner ->
                                banner.isCurrentlyPublished(
                                        today
                                )
                )

                .map(
                        banner ->
                                OfferBannerResponse.fromPublic(

                                        banner,

                                        today
                                )
                )

                .toList();
    }

    // =====================================================
    // 13. PUBLIC: GET CURRENTLY PUBLISHED BANNER IMAGE
    //
    // EXISTING FUNCTIONALITY PRESERVED
    //
    // No authenticated account is required.
    //
    // Publication status and image bytes are
    // retrieved in the same database query.
    //
    // Inactive, scheduled, expired and removed
    // banner images return HTTP 404.
    //
    // Knowing a previous image URL does not
    // bypass publication restrictions.
    //
    // Public website and wholesale customer
    // banner viewing remain unchanged.
    // =====================================================

    @Transactional(readOnly = true)
    public BannerImage getPublicBannerImage(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw notFound(
                    "Published banner image was not found."
            );
        }

        BannerImage image =
                repository
                        .findPublicBannerImage(
                                bannerId
                        )
                        .orElseThrow(
                                () -> notFound(
                                        "Published banner image " +
                                        "was not found."
                                )
                        );

        return requireValidStoredImage(
                image
        );
    }
}