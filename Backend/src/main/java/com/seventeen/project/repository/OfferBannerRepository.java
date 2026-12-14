package com.seventeen.project.repository;

import com.seventeen.project.model.OfferBanner;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import org.springframework.stereotype.Repository;

@Repository
public class OfferBannerRepository {

    private final JdbcTemplate jdbc;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public OfferBannerRepository(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // DATABASE TABLE
    // =====================================================

    private static final String TABLE_NAME =
            "public.offer_banners";

    // =====================================================
    // BANNER METADATA COLUMNS
    //
    // image_data is intentionally excluded.
    //
    // Normal banner list requests should not load
    // all uploaded images into server memory.
    // =====================================================

    private static final String BANNER_COLUMNS = """
            id,
            title,
            description,
            alt_text,
            image_content_type,
            image_original_name,
            button_text,
            button_link,
            start_date,
            end_date,
            display_order,
            active,
            created_by,
            updated_by,
            created_at,
            updated_at,
            removed_at
            """;

    // =====================================================
    // COMMON BANNER SELECT SQL
    //
    // Explicit newline after TABLE_NAME preserves
    // valid SQL separators.
    //
    // Existing SQL correction remains unchanged.
    // =====================================================

    private static final String BANNER_SELECT_SQL =
            "SELECT\n" +
            BANNER_COLUMNS +
            "\nFROM " +
            TABLE_NAME +
            "\n";

    // =====================================================
    // CURRENTLY PUBLISHED BANNER CONDITIONS
    //
    // Public banners must be:
    //
    // - Active.
    // - Not removed.
    // - Within the configured promotional dates.
    //
    // Sri Lanka time is used.
    //
    // Start and end dates remain inclusive.
    // =====================================================

    private static final String PUBLIC_CONDITIONS = """
            active = TRUE
            AND removed_at IS NULL
            AND (
                start_date IS NULL
                OR start_date <=
                    (
                        statement_timestamp()
                        AT TIME ZONE 'Asia/Colombo'
                    )::DATE
            )
            AND (
                end_date IS NULL
                OR end_date >=
                    (
                        statement_timestamp()
                        AT TIME ZONE 'Asia/Colombo'
                    )::DATE
            )
            """;

    // =====================================================
    // MAP DATABASE ROW TO OFFER BANNER MODEL
    // =====================================================

    private static final RowMapper<OfferBanner>
            BANNER_ROW_MAPPER =
            (rs, rowNum) -> {

                OfferBanner banner =
                        new OfferBanner();

                banner.setId(
                        rs.getLong("id")
                );

                banner.setTitle(
                        rs.getString("title")
                );

                banner.setDescription(
                        rs.getString("description")
                );

                banner.setAltText(
                        rs.getString("alt_text")
                );

                banner.setImageContentType(
                        rs.getString(
                                "image_content_type"
                        )
                );

                banner.setImageOriginalName(
                        rs.getString(
                                "image_original_name"
                        )
                );

                banner.setButtonText(
                        rs.getString("button_text")
                );

                banner.setButtonLink(
                        rs.getString("button_link")
                );

                banner.setStartDate(
                        rs.getObject(
                                "start_date",
                                LocalDate.class
                        )
                );

                banner.setEndDate(
                        rs.getObject(
                                "end_date",
                                LocalDate.class
                        )
                );

                banner.setDisplayOrder(
                        rs.getInt(
                                "display_order"
                        )
                );

                banner.setActive(
                        rs.getBoolean("active")
                );

                banner.setCreatedBy(
                        nullableLong(
                                rs,
                                "created_by"
                        )
                );

                banner.setUpdatedBy(
                        nullableLong(
                                rs,
                                "updated_by"
                        )
                );

                banner.setCreatedAt(
                        rs.getObject(
                                "created_at",
                                OffsetDateTime.class
                        )
                );

                banner.setUpdatedAt(
                        rs.getObject(
                                "updated_at",
                                OffsetDateTime.class
                        )
                );

                banner.setRemovedAt(
                        rs.getObject(
                                "removed_at",
                                OffsetDateTime.class
                        )
                );

                return banner;
            };

    // =====================================================
    // IMAGE RESPONSE RECORD
    //
    // Actual image bytes remain separate
    // from normal banner metadata.
    // =====================================================

    public record BannerImage(

            Long bannerId,

            byte[] imageData,

            String contentType,

            String originalFileName,

            OffsetDateTime updatedAt

    ) {
    }

    // =====================================================
    // EXISTING ADMINISTRATOR INFORMATION RECORD
    //
    // Preserved for backward compatibility.
    // =====================================================

    public record AdminUser(

            Long id,

            String fullName,

            String email

    ) {
    }

    // =====================================================
    // NEW: FACTORY MANAGER INFORMATION RECORD
    //
    // Used by OfferBannerService to validate the
    // authenticated Factory Manager responsible
    // for Offer Banner Management.
    // =====================================================

    public record FactoryManagerUser(

            Long id,

            String fullName,

            String email

    ) {
    }

    // =====================================================
    // BANNER WITH AUDIT USER NAMES
    //
    // Supports historical Administrator records
    // and new Factory Manager records.
    //
    // Existing response structure preserved.
    // =====================================================

    public record BannerWithAudit(

            OfferBanner banner,

            String createdByName,

            String updatedByName

    ) {
    }

    // =====================================================
    // IMAGE ROW MAPPER
    // =====================================================

    private static final RowMapper<BannerImage>
            IMAGE_ROW_MAPPER =
            (rs, rowNum) -> new BannerImage(

                    rs.getLong("id"),

                    rs.getBytes("image_data"),

                    rs.getString(
                            "image_content_type"
                    ),

                    rs.getString(
                            "image_original_name"
                    ),

                    rs.getObject(
                            "updated_at",
                            OffsetDateTime.class
                    )
            );

    // =====================================================
    // EXISTING ADMIN USER ROW MAPPER
    //
    // Preserved for backward compatibility.
    // =====================================================

    private static final RowMapper<AdminUser>
            ADMIN_ROW_MAPPER =
            (rs, rowNum) -> new AdminUser(

                    rs.getLong("id"),

                    rs.getString("full_name"),

                    rs.getString("email")
            );

    // =====================================================
    // NEW: FACTORY MANAGER ROW MAPPER
    // =====================================================

    private static final RowMapper<FactoryManagerUser>
            FACTORY_MANAGER_ROW_MAPPER =
            (rs, rowNum) -> new FactoryManagerUser(

                    rs.getLong("id"),

                    rs.getString("full_name"),

                    rs.getString("email")
            );

    // =====================================================
    // NULLABLE LONG HELPER
    // =====================================================

    private static Long nullableLong(
            ResultSet rs,
            String columnName
    ) throws SQLException {

        long value =
                rs.getLong(columnName);

        return rs.wasNull()
                ? null
                : value;
    }

    // =====================================================
    // SET NULLABLE LONG PARAMETER
    // =====================================================

    private static void setNullableLong(
            PreparedStatement ps,
            int index,
            Long value
    ) throws SQLException {

        if (value == null) {

            ps.setNull(
                    index,
                    Types.BIGINT
            );

        } else {

            ps.setLong(
                    index,
                    value
            );
        }
    }

    // =====================================================
    // SET NULLABLE LOCAL DATE PARAMETER
    // =====================================================

    private static void setNullableDate(
            PreparedStatement ps,
            int index,
            LocalDate value
    ) throws SQLException {

        if (value == null) {

            ps.setNull(
                    index,
                    Types.DATE
            );

        } else {

            ps.setObject(
                    index,
                    value
            );
        }
    }

    // =====================================================
    // CONVERT QUERY RESULT TO OPTIONAL
    // =====================================================

    private static <T> Optional<T> firstResult(
            List<T> results
    ) {

        if (
                results == null ||
                results.isEmpty()
        ) {
            return Optional.empty();
        }

        return Optional.of(
                results.get(0)
        );
    }

    // =====================================================
    // EXISTING: FIND AUTHENTICATED ADMINISTRATOR
    //
    // Only enabled ADMIN users are accepted.
    //
    // This method is preserved for compatibility.
    //
    // The updated OfferBannerService no longer
    // uses it for banner management authorization.
    // =====================================================

    public Optional<AdminUser> findAdminByEmail(
            String email
    ) {

        if (
                email == null ||
                email.isBlank()
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    id,
                    full_name,
                    email
                FROM public.app_users
                WHERE LOWER(email) = LOWER(?)
                  AND role = 'ADMIN'
                  AND enabled = TRUE
                LIMIT 2
                """;

        List<AdminUser> results =
                jdbc.query(
                        sql,
                        ADMIN_ROW_MAPPER,
                        email.trim()
                );

        // Reject ambiguous Administrator accounts.

        if (results.size() != 1) {
            return Optional.empty();
        }

        return Optional.of(
                results.get(0)
        );
    }

    // =====================================================
    // EXISTING: FIND ADMINISTRATOR ID
    //
    // Preserved without modification.
    // =====================================================

    public Optional<Long> findAdminIdByEmail(
            String email
    ) {

        return findAdminByEmail(email)
                .map(AdminUser::id);
    }

    // =====================================================
    // NEW: FIND AUTHENTICATED FACTORY MANAGER
    //
    // Offer Banner Management has been transferred
    // from ADMIN to FACTORY_MANAGER.
    //
    // Only enabled Factory Manager accounts
    // are accepted.
    //
    // Validation:
    //
    // 1. Email must not be null or blank.
    //
    // 2. Email comparison is case-insensitive.
    //
    // 3. Role must be FACTORY_MANAGER.
    //
    // 4. Account must be enabled.
    //
    // 5. Exactly one matching account must exist.
    //
    // Administrator and other employee roles
    // are not accepted by this method.
    //
    // The email is supplied by the authenticated
    // Spring Security principal through the service.
    // =====================================================

    public Optional<FactoryManagerUser>
            findFactoryManagerByEmail(
                    String email
            ) {

        if (
                email == null ||
                email.isBlank()
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    id,
                    full_name,
                    email

                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)

                  AND role = 'FACTORY_MANAGER'

                  AND enabled = TRUE

                LIMIT 2
                """;

        List<FactoryManagerUser> results =
                jdbc.query(

                        sql,

                        FACTORY_MANAGER_ROW_MAPPER,

                        email.trim()
                );

        // Reject missing or ambiguous accounts.

        if (results.size() != 1) {

            return Optional.empty();
        }

        return Optional.of(
                results.get(0)
        );
    }

    // =====================================================
    // NEW: FIND FACTORY MANAGER ID
    //
    // Required by the updated OfferBannerService:
    //
    // repository.findFactoryManagerIdByEmail(email)
    //
    // Returns the actual app_users ID belonging
    // to an enabled Factory Manager.
    //
    // Used for:
    //
    // - Banner management authorization.
    // - Banner creation audit information.
    // - Banner update audit information.
    // - Image replacement audit information.
    // - Activation and deactivation.
    // - Display order changes.
    // - Banner removal.
    //
    // Existing historical user IDs remain unchanged.
    // =====================================================

    public Optional<Long> findFactoryManagerIdByEmail(
            String email
    ) {

        return findFactoryManagerByEmail(email)
                .map(FactoryManagerUser::id);
    }

    // =====================================================
    // FIND USER DISPLAY NAME
    //
    // Historical Administrator names and new
    // Factory Manager names are both supported.
    //
    // Disabled users may still have historical
    // banner management records.
    //
    // Do not restrict this audit lookup to a role.
    // =====================================================

    public Optional<String> findUserFullNameById(
            Long userId
    ) {

        if (
                userId == null ||
                userId <= 0
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    COALESCE(
                        NULLIF(TRIM(full_name), ''),
                        email
                    ) AS display_name
                FROM public.app_users
                WHERE id = ?
                """;

        List<String> results =
                jdbc.query(
                        sql,
                        (rs, rowNum) ->
                                rs.getString(
                                        "display_name"
                                ),
                        userId
                );

        if (results.isEmpty()) {
            return Optional.empty();
        }

        return Optional.ofNullable(
                results.get(0)
        );
    }

    // =====================================================
    // FIND ALL NONREMOVED BANNERS
    //
    // Management authorization is enforced by
    // the service and controller.
    //
    // Includes active, inactive, scheduled and
    // expired banners.
    //
    // Existing SQL separator correction preserved.
    // =====================================================

    public List<OfferBanner> findAllBanners() {

        String sql =
                BANNER_SELECT_SQL +
                """
                WHERE removed_at IS NULL
                ORDER BY
                    display_order ASC,
                    id DESC
                """;

        return jdbc.query(
                sql,
                BANNER_ROW_MAPPER
        );
    }

    // =====================================================
    // FIND ALL NONREMOVED BANNERS WITH AUDIT NAMES
    //
    // Historical Administrator and Factory Manager
    // names are retrieved using actual user IDs.
    //
    // Existing audit relationships remain unchanged.
    // =====================================================

    public List<BannerWithAudit>
            findAllBannersWithAudit() {

        String sql = """
                SELECT
                    b.id,
                    b.title,
                    b.description,
                    b.alt_text,
                    b.image_content_type,
                    b.image_original_name,
                    b.button_text,
                    b.button_link,
                    b.start_date,
                    b.end_date,
                    b.display_order,
                    b.active,
                    b.created_by,
                    b.updated_by,
                    b.created_at,
                    b.updated_at,
                    b.removed_at,

                    COALESCE(
                        NULLIF(
                            TRIM(creator.full_name),
                            ''
                        ),
                        creator.email
                    ) AS created_by_name,

                    COALESCE(
                        NULLIF(
                            TRIM(updater.full_name),
                            ''
                        ),
                        updater.email
                    ) AS updated_by_name

                FROM public.offer_banners b

                LEFT JOIN public.app_users creator
                    ON creator.id = b.created_by

                LEFT JOIN public.app_users updater
                    ON updater.id = b.updated_by

                WHERE b.removed_at IS NULL

                ORDER BY
                    b.display_order ASC,
                    b.id DESC
                """;

        return jdbc.query(
                sql,
                (rs, rowNum) -> {

                    OfferBanner banner =
                            BANNER_ROW_MAPPER.mapRow(
                                    rs,
                                    rowNum
                            );

                    return new BannerWithAudit(

                            banner,

                            rs.getString(
                                    "created_by_name"
                            ),

                            rs.getString(
                                    "updated_by_name"
                            )
                    );
                }
        );
    }

    // =====================================================
    // FIND ALL BANNERS INCLUDING REMOVED RECORDS
    //
    // Reserved for audit/history functionality.
    //
    // Existing SQL separator correction preserved.
    // =====================================================

    public List<OfferBanner>
            findAllIncludingRemoved() {

        String sql =
                BANNER_SELECT_SQL +
                """
                ORDER BY
                    created_at DESC,
                    id DESC
                """;

        return jdbc.query(
                sql,
                BANNER_ROW_MAPPER
        );
    }

    // =====================================================
    // FIND NONREMOVED BANNER BY ID
    //
    // Existing SQL separator correction preserved.
    // =====================================================

    public Optional<OfferBanner> findBannerById(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql =
                BANNER_SELECT_SQL +
                """
                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return firstResult(
                jdbc.query(
                        sql,
                        BANNER_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // FIND BANNER INCLUDING REMOVED RECORD
    // =====================================================

    public Optional<OfferBanner>
            findBannerIncludingRemoved(
                    Long bannerId
            ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql =
                BANNER_SELECT_SQL +
                """
                WHERE id = ?
                """;

        return firstResult(
                jdbc.query(
                        sql,
                        BANNER_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // FIND AND LOCK BANNER
    //
    // The calling service method must use
    // @Transactional for the row lock to remain
    // effective throughout the operation.
    //
    // Existing transaction locking preserved.
    // =====================================================

    public Optional<OfferBanner> findBannerForUpdate(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql =
                BANNER_SELECT_SQL +
                """
                WHERE id = ?
                  AND removed_at IS NULL
                FOR UPDATE
                """;

        return firstResult(
                jdbc.query(
                        sql,
                        BANNER_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // PUBLIC: FIND CURRENTLY PUBLISHED BANNERS
    //
    // Excludes removed, disabled, scheduled
    // and expired banners.
    //
    // Existing public homepage functionality
    // remains unchanged.
    // =====================================================

    public List<OfferBanner> findActiveBanners() {

        String sql =
                BANNER_SELECT_SQL +
                "WHERE\n" +
                PUBLIC_CONDITIONS +
                "\n" +
                """
                ORDER BY
                    display_order ASC,
                    id DESC
                """;

        return jdbc.query(
                sql,
                BANNER_ROW_MAPPER
        );
    }

    // =====================================================
    // PUBLIC: FIND CURRENTLY PUBLISHED BANNERS
    // USING A SPECIFIC FACTORY DATE
    //
    // Existing publication date conditions,
    // SQL separators and ordering preserved.
    // =====================================================

    public List<OfferBanner> findActiveBanners(
            LocalDate currentDate
    ) {

        if (currentDate == null) {
            return findActiveBanners();
        }

        String sql =
                BANNER_SELECT_SQL +
                """
                WHERE active = TRUE
                  AND removed_at IS NULL
                  AND (
                      start_date IS NULL
                      OR start_date <= ?
                  )
                  AND (
                      end_date IS NULL
                      OR end_date >= ?
                  )
                ORDER BY
                    display_order ASC,
                    id DESC
                """;

        return jdbc.query(
                sql,
                BANNER_ROW_MAPPER,
                currentDate,
                currentDate
        );
    }

    // =====================================================
    // PUBLIC: FIND SINGLE PUBLISHED BANNER
    //
    // Existing publication restrictions preserved.
    // =====================================================

    public Optional<OfferBanner> findActiveBannerById(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql =
                BANNER_SELECT_SQL +
                "WHERE id = ? AND\n" +
                PUBLIC_CONDITIONS;

        return firstResult(
                jdbc.query(
                        sql,
                        BANNER_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // FIND PROTECTED MANAGEMENT BANNER IMAGE
    //
    // Factory Manager can preview any nonremoved
    // banner regardless of publication status.
    //
    // FACTORY_MANAGER authorization is enforced
    // by the updated service and controller.
    //
    // Existing repository method name and SQL
    // remain unchanged.
    // =====================================================

    public Optional<BannerImage> findBannerImage(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    id,
                    image_data,
                    image_content_type,
                    image_original_name,
                    updated_at
                FROM public.offer_banners
                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return firstResult(
                jdbc.query(
                        sql,
                        IMAGE_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // FIND PUBLIC BANNER IMAGE
    //
    // Public users cannot retrieve images for:
    //
    // - Inactive banners.
    // - Future scheduled banners.
    // - Expired banners.
    // - Removed banners.
    //
    // Publication status and image retrieval
    // occur in the same SQL query.
    //
    // Existing public security restrictions
    // remain unchanged.
    // =====================================================

    public Optional<BannerImage>
            findPublicBannerImage(
                    Long bannerId
            ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return Optional.empty();
        }

        String sql = """
                SELECT
                    id,
                    image_data,
                    image_content_type,
                    image_original_name,
                    updated_at
                FROM public.offer_banners
                WHERE id = ?
                  AND
                """ +
                "\n" +
                PUBLIC_CONDITIONS;

        return firstResult(
                jdbc.query(
                        sql,
                        IMAGE_ROW_MAPPER,
                        bannerId
                )
        );
    }

    // =====================================================
    // CHECK WHETHER NONREMOVED BANNER EXISTS
    // =====================================================

    public boolean existsById(
            Long bannerId
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {
            return false;
        }

        String sql = """
                SELECT EXISTS (
                    SELECT 1
                    FROM public.offer_banners
                    WHERE id = ?
                      AND removed_at IS NULL
                )
                """;

        Boolean exists =
                jdbc.queryForObject(
                        sql,
                        Boolean.class,
                        bannerId
                );

        return Boolean.TRUE.equals(exists);
    }

    // =====================================================
    // INSERT NEW OFFER BANNER
    //
    // Metadata and image bytes are validated
    // by OfferBannerService before insertion.
    //
    // Existing created_by and updated_by columns
    // now receive the Factory Manager's user ID
    // through the updated service.
    //
    // PostgreSQL generates:
    //
    // - Banner ID.
    // - Created timestamp.
    // - Updated timestamp.
    //
    // Existing insertion SQL preserved.
    // =====================================================

    public Long insertBanner(
            OfferBanner banner,
            byte[] imageData
    ) {

        if (banner == null) {

            throw new IllegalArgumentException(
                    "Offer banner is required."
            );
        }

        if (
                imageData == null ||
                imageData.length == 0
        ) {

            throw new IllegalArgumentException(
                    "Banner image is required."
            );
        }

        String sql = """
                INSERT INTO public.offer_banners (

                    title,

                    description,

                    alt_text,

                    image_data,

                    image_content_type,

                    image_original_name,

                    button_text,

                    button_link,

                    start_date,

                    end_date,

                    display_order,

                    active,

                    created_by,

                    updated_by

                ) VALUES (

                    ?, ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?

                )

                RETURNING id
                """;

        Long bannerId =
                jdbc.query(

                        connection -> {

                            PreparedStatement ps =
                                    connection.prepareStatement(
                                            sql
                                    );

                            ps.setString(
                                    1,
                                    banner.getTitle()
                            );

                            ps.setString(
                                    2,
                                    banner.getDescription()
                            );

                            ps.setString(
                                    3,
                                    banner.getAltText()
                            );

                            ps.setBytes(
                                    4,
                                    imageData
                            );

                            ps.setString(
                                    5,
                                    banner.getImageContentType()
                            );

                            ps.setString(
                                    6,
                                    banner.getImageOriginalName()
                            );

                            ps.setString(
                                    7,
                                    banner.getButtonText()
                            );

                            ps.setString(
                                    8,
                                    banner.getButtonLink()
                            );

                            setNullableDate(
                                    ps,
                                    9,
                                    banner.getStartDate()
                            );

                            setNullableDate(
                                    ps,
                                    10,
                                    banner.getEndDate()
                            );

                            ps.setInt(
                                    11,
                                    banner.getDisplayOrder() != null
                                            ? banner.getDisplayOrder()
                                            : 0
                            );

                            ps.setBoolean(
                                    12,
                                    banner.isEnabled()
                            );

                            setNullableLong(
                                    ps,
                                    13,
                                    banner.getCreatedBy()
                            );

                            setNullableLong(
                                    ps,
                                    14,
                                    banner.getUpdatedBy() != null
                                            ? banner.getUpdatedBy()
                                            : banner.getCreatedBy()
                            );

                            return ps;
                        },

                        rs -> {

                            if (rs.next()) {

                                return rs.getLong(
                                        "id"
                                );
                            }

                            return null;
                        }
                );

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw new IllegalStateException(
                    "Unable to retrieve the newly " +
                    "created offer banner ID."
            );
        }

        return bannerId;
    }

    // =====================================================
    // UPDATE EXISTING BANNER METADATA
    //
    // Existing image remains unchanged.
    // =====================================================

    public int updateBanner(
            Long bannerId,
            OfferBanner banner,
            Long updatedBy
    ) {

        return updateBanner(

                bannerId,

                banner,

                null,

                updatedBy
        );
    }

    // =====================================================
    // UPDATE BANNER WITH OPTIONAL IMAGE REPLACEMENT
    //
    // If replacementImage is null:
    //
    // Existing image data and information
    // remain unchanged.
    //
    // If replacementImage is provided:
    //
    // Image bytes, content type and filename
    // are updated with banner metadata.
    //
    // Original creator remains unchanged.
    //
    // updated_by receives the authenticated
    // operator's user ID from the service.
    //
    // Existing SQL separators preserved.
    // =====================================================

    public int updateBanner(
            Long bannerId,
            OfferBanner banner,
            byte[] replacementImage,
            Long updatedBy
    ) {

        if (
                bannerId == null ||
                bannerId <= 0 ||
                banner == null
        ) {

            throw new IllegalArgumentException(
                    "Valid banner information is required."
            );
        }

        if (
                replacementImage != null &&
                replacementImage.length == 0
        ) {

            throw new IllegalArgumentException(
                    "Replacement banner image is empty."
            );
        }

        final boolean replaceImage =
                replacementImage != null;

        String sql = """
                UPDATE public.offer_banners

                SET

                    title = ?,

                    description = ?,

                    alt_text = ?,

                    button_text = ?,

                    button_link = ?,

                    start_date = ?,

                    end_date = ?,

                    display_order = ?,

                    active = ?,

                    updated_by = ?,

                    updated_at = CURRENT_TIMESTAMP
                """;

        if (replaceImage) {

            sql += "\n" + """
                    ,
                    image_data = ?,

                    image_content_type = ?,

                    image_original_name = ?
                    """;
        }

        sql += "\n" + """
                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return jdbc.update(

                sql,

                ps -> {

                    int index = 1;

                    ps.setString(
                            index++,
                            banner.getTitle()
                    );

                    ps.setString(
                            index++,
                            banner.getDescription()
                    );

                    ps.setString(
                            index++,
                            banner.getAltText()
                    );

                    ps.setString(
                            index++,
                            banner.getButtonText()
                    );

                    ps.setString(
                            index++,
                            banner.getButtonLink()
                    );

                    setNullableDate(
                            ps,
                            index++,
                            banner.getStartDate()
                    );

                    setNullableDate(
                            ps,
                            index++,
                            banner.getEndDate()
                    );

                    if (
                            banner.getDisplayOrder() == null ||
                            banner.getDisplayOrder() < 0
                    ) {

                        throw new IllegalArgumentException(
                                "Valid display order is required."
                        );
                    }

                    ps.setInt(
                            index++,
                            banner.getDisplayOrder()
                    );

                    if (banner.getActive() == null) {

                        throw new IllegalArgumentException(
                                "Banner activation setting is required."
                        );
                    }

                    ps.setBoolean(
                            index++,
                            banner.isEnabled()
                    );

                    setNullableLong(
                            ps,
                            index++,
                            updatedBy
                    );

                    if (replaceImage) {

                        ps.setBytes(
                                index++,
                                replacementImage
                        );

                        ps.setString(
                                index++,
                                banner.getImageContentType()
                        );

                        ps.setString(
                                index++,
                                banner.getImageOriginalName()
                        );
                    }

                    ps.setLong(
                            index,
                            bannerId
                    );
                }
        );
    }

    // =====================================================
    // REPLACE BANNER IMAGE ONLY
    //
    // Existing promotional information
    // remains unchanged.
    // =====================================================

    public int updateBannerImage(
            Long bannerId,
            byte[] imageData,
            String imageContentType,
            String imageOriginalName,
            Long updatedBy
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw new IllegalArgumentException(
                    "Valid banner ID is required."
            );
        }

        if (
                imageData == null ||
                imageData.length == 0
        ) {

            throw new IllegalArgumentException(
                    "Banner image is required."
            );
        }

        String sql = """
                UPDATE public.offer_banners

                SET

                    image_data = ?,

                    image_content_type = ?,

                    image_original_name = ?,

                    updated_by = ?,

                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return jdbc.update(

                sql,

                ps -> {

                    ps.setBytes(
                            1,
                            imageData
                    );

                    ps.setString(
                            2,
                            imageContentType
                    );

                    ps.setString(
                            3,
                            imageOriginalName
                    );

                    setNullableLong(
                            ps,
                            4,
                            updatedBy
                    );

                    ps.setLong(
                            5,
                            bannerId
                    );
                }
        );
    }

    // =====================================================
    // ACTIVATE OR DEACTIVATE BANNER
    //
    // Enabling a banner does not bypass
    // configured promotional dates.
    //
    // Existing activation functionality preserved.
    // =====================================================

    public int updateBannerStatus(
            Long bannerId,
            boolean active,
            Long updatedBy
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw new IllegalArgumentException(
                    "Valid banner ID is required."
            );
        }

        String sql = """
                UPDATE public.offer_banners

                SET

                    active = ?,

                    updated_by = ?,

                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return jdbc.update(

                sql,

                ps -> {

                    ps.setBoolean(
                            1,
                            active
                    );

                    setNullableLong(
                            ps,
                            2,
                            updatedBy
                    );

                    ps.setLong(
                            3,
                            bannerId
                    );
                }
        );
    }

    // =====================================================
    // UPDATE BANNER DISPLAY ORDER
    //
    // Smaller display_order values appear first.
    // =====================================================

    public int updateDisplayOrder(
            Long bannerId,
            int displayOrder,
            Long updatedBy
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw new IllegalArgumentException(
                    "Valid banner ID is required."
            );
        }

        if (displayOrder < 0) {

            throw new IllegalArgumentException(
                    "Display order cannot be negative."
            );
        }

        String sql = """
                UPDATE public.offer_banners

                SET

                    display_order = ?,

                    updated_by = ?,

                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return jdbc.update(

                sql,

                ps -> {

                    ps.setInt(
                            1,
                            displayOrder
                    );

                    setNullableLong(
                            ps,
                            2,
                            updatedBy
                    );

                    ps.setLong(
                            3,
                            bannerId
                    );
                }
        );
    }

    // =====================================================
    // GET NEXT SUGGESTED DISPLAY ORDER
    //
    // Returns 1 when no banners exist.
    //
    // Otherwise returns maximum display order + 1.
    //
    // Equal display orders remain permitted.
    // =====================================================

    public int getNextDisplayOrder() {

        String sql = """
                SELECT
                    COALESCE(
                        MAX(display_order),
                        0
                    )::BIGINT + 1

                FROM public.offer_banners

                WHERE removed_at IS NULL
                """;

        Long nextOrder =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        if (nextOrder == null) {
            return 1;
        }

        if (
                nextOrder >
                Integer.MAX_VALUE
        ) {

            throw new IllegalStateException(
                    "Maximum banner display order reached."
            );
        }

        return nextOrder.intValue();
    }

    // =====================================================
    // SOFT REMOVE OFFER BANNER
    //
    // Does not physically delete the database row.
    //
    // Original metadata and image remain stored.
    //
    // Removed banners disappear from normal
    // management lists and the public homepage.
    //
    // Existing updated_by audit field receives
    // the Factory Manager ID from the service.
    // =====================================================

    public int softRemoveBanner(
            Long bannerId,
            Long updatedBy
    ) {

        if (
                bannerId == null ||
                bannerId <= 0
        ) {

            throw new IllegalArgumentException(
                    "Valid banner ID is required."
            );
        }

        String sql = """
                UPDATE public.offer_banners

                SET

                    active = FALSE,

                    removed_at = CURRENT_TIMESTAMP,

                    updated_at = CURRENT_TIMESTAMP,

                    updated_by = ?

                WHERE id = ?
                  AND removed_at IS NULL
                """;

        return jdbc.update(

                sql,

                ps -> {

                    setNullableLong(
                            ps,
                            1,
                            updatedBy
                    );

                    ps.setLong(
                            2,
                            bannerId
                    );
                }
        );
    }

    // =====================================================
    // COUNT ALL NONREMOVED BANNERS
    // =====================================================

    public long countAllBanners() {

        String sql = """
                SELECT COUNT(*)

                FROM public.offer_banners

                WHERE removed_at IS NULL
                """;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // COUNT CURRENTLY PUBLISHED BANNERS
    //
    // Existing SQL separator preserved.
    // =====================================================

    public long countActiveBanners() {

        String sql =
                "SELECT COUNT(*) FROM " +
                TABLE_NAME +
                "\nWHERE\n" +
                PUBLIC_CONDITIONS;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // COUNT INACTIVE BANNERS
    // =====================================================

    public long countInactiveBanners() {

        String sql = """
                SELECT COUNT(*)

                FROM public.offer_banners

                WHERE active = FALSE
                  AND removed_at IS NULL
                """;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // COUNT SCHEDULED BANNERS
    //
    // Enabled banners with future start dates.
    // =====================================================

    public long countScheduledBanners() {

        String sql = """
                SELECT COUNT(*)

                FROM public.offer_banners

                WHERE active = TRUE
                  AND removed_at IS NULL

                  AND start_date IS NOT NULL

                  AND start_date >
                      (
                          statement_timestamp()
                          AT TIME ZONE 'Asia/Colombo'
                      )::DATE
                """;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // COUNT EXPIRED BANNERS
    //
    // Enabled banners whose end date has passed.
    //
    // Disabled banners remain INACTIVE.
    // =====================================================

    public long countExpiredBanners() {

        String sql = """
                SELECT COUNT(*)

                FROM public.offer_banners

                WHERE active = TRUE
                  AND removed_at IS NULL

                  AND end_date IS NOT NULL

                  AND end_date <
                      (
                          statement_timestamp()
                          AT TIME ZONE 'Asia/Colombo'
                      )::DATE
                """;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // COUNT REMOVED BANNERS
    // =====================================================

    public long countRemovedBanners() {

        String sql = """
                SELECT COUNT(*)

                FROM public.offer_banners

                WHERE removed_at IS NOT NULL
                """;

        Long count =
                jdbc.queryForObject(
                        sql,
                        Long.class
                );

        return count != null
                ? count
                : 0L;
    }

    // =====================================================
    // BANNER SUMMARY RECORD
    //
    // Existing response structure preserved.
    // =====================================================

    public record BannerSummary(

            long totalBanners,

            long activeBanners,

            long inactiveBanners,

            long scheduledBanners,

            long expiredBanners

    ) {
    }

    // =====================================================
    // GET BANNER MANAGEMENT SUMMARY
    //
    // Now used by Factory Manager Offer Banner
    // Management through the updated service.
    //
    // Retrieves all summary values through
    // a single PostgreSQL query.
    //
    // Uses one consistent database snapshot.
    //
    // Removed banners are excluded.
    //
    // Existing summary SQL and status calculations
    // remain unchanged.
    // =====================================================

    public BannerSummary getBannerSummary() {

        String sql = """
                WITH factory_date AS (

                    SELECT

                        (
                            statement_timestamp()
                            AT TIME ZONE 'Asia/Colombo'
                        )::DATE AS today

                ),

                banner_statuses AS (

                    SELECT

                        CASE

                            WHEN b.active = FALSE
                                THEN 'INACTIVE'

                            WHEN b.start_date IS NOT NULL
                                 AND b.start_date > f.today
                                THEN 'SCHEDULED'

                            WHEN b.end_date IS NOT NULL
                                 AND b.end_date < f.today
                                THEN 'EXPIRED'

                            ELSE 'ACTIVE'

                        END AS banner_status

                    FROM public.offer_banners b

                    CROSS JOIN factory_date f

                    WHERE b.removed_at IS NULL

                )

                SELECT

                    COUNT(*) AS total_banners,

                    COUNT(*) FILTER (
                        WHERE banner_status = 'ACTIVE'
                    ) AS active_banners,

                    COUNT(*) FILTER (
                        WHERE banner_status = 'INACTIVE'
                    ) AS inactive_banners,

                    COUNT(*) FILTER (
                        WHERE banner_status = 'SCHEDULED'
                    ) AS scheduled_banners,

                    COUNT(*) FILTER (
                        WHERE banner_status = 'EXPIRED'
                    ) AS expired_banners

                FROM banner_statuses
                """;

        BannerSummary summary =
                jdbc.queryForObject(

                        sql,

                        (rs, rowNum) ->
                                new BannerSummary(

                                        rs.getLong(
                                                "total_banners"
                                        ),

                                        rs.getLong(
                                                "active_banners"
                                        ),

                                        rs.getLong(
                                                "inactive_banners"
                                        ),

                                        rs.getLong(
                                                "scheduled_banners"
                                        ),

                                        rs.getLong(
                                                "expired_banners"
                                        )
                                )
                );

        if (summary == null) {

            return new BannerSummary(
                    0,
                    0,
                    0,
                    0,
                    0
            );
        }

        return summary;
    }
}