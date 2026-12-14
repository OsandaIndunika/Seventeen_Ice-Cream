package com.seventeen.project.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@PreAuthorize("hasRole('FACTORY_MANAGER')")
public class AdminCoolroomManagementService {

    private final JdbcTemplate jdbc;

    // =====================================================
    // UPDATED ROLE RESPONSIBILITY
    //
    // Coolroom Management is now performed by
    // the Factory Manager.
    //
    // Existing service class name is preserved
    // to avoid breaking controller dependencies.
    //
    // FACTORY_MANAGER:
    //
    // - View registered coolrooms.
    // - Create new empty coolrooms.
    // - Preview coolroom removal.
    // - Transfer existing coolroom stock.
    // - Remove empty coolrooms.
    // - View transfer history.
    // - View removal history.
    //
    // ADMIN:
    //
    // - Production batch registration.
    // - Product allocation.
    // - Separate read-only Coolroom Stock Overview.
    //
    // Existing database tables, inventory rules,
    // transaction boundaries and response fields
    // remain unchanged.
    // =====================================================

    // =====================================================
    // CONFIGURATION
    // =====================================================

    private static final int MAX_NAME_LENGTH = 100;

    private static final int MAX_DESCRIPTION_LENGTH = 255;

    private static final int MAX_TRANSFER_LINES = 10000;

    private static final int HISTORY_LIMIT = 200;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public AdminCoolroomManagementService(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // =====================================================
    // REQUEST DTO: CREATE COOLROOM
    // =====================================================

    public record CreateCoolroomRequest(

            String coolroomName,

            String description

    ) {}

    // =====================================================
    // REQUEST DTO: INDIVIDUAL BATCH TRANSFER
    //
    // One batch can be transferred to one destination
    // or divided between multiple destination rooms.
    // =====================================================

    public record StockTransferRequest(

            Long batchId,

            Long destinationCoolroomId,

            Integer quantity

    ) {}

    // =====================================================
    // REQUEST DTO: REMOVE COOLROOM
    //
    // operationKey prevents duplicate transfers.
    //
    // physicallyConfirmed confirms physical movement
    // has already been completed.
    //
    // transfers contains every remaining stock movement.
    // =====================================================

    public record RemoveCoolroomRequest(

            UUID operationKey,

            Boolean physicallyConfirmed,

            List<StockTransferRequest> transfers

    ) {}

    // =====================================================
    // INTERNAL TRANSFER IDENTIFIER
    //
    // Prevent duplicate batch/destination entries
    // within a single removal request.
    // =====================================================

    private record TransferIdentity(

            Long batchId,

            Long destinationCoolroomId

    ) {}

    // =====================================================
    // ERROR HELPERS
    // =====================================================

    private ResponseStatusException badRequest(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.BAD_REQUEST,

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

    private ResponseStatusException notFound(
            String message
    ) {

        return new ResponseStatusException(

                HttpStatus.NOT_FOUND,

                message
        );
    }

    // =====================================================
    // UPDATED: VALIDATE FACTORY MANAGER IDENTITY
    //
    // The authenticated email is supplied by
    // AdminCoolroomManagementController.
    //
    // Role authorization is enforced through:
    //
    // 1. SecurityConfig.java
    //
    // 2. Controller @PreAuthorize
    //
    // 3. Service @PreAuthorize
    //
    // This helper preserves the existing email
    // validation behavior.
    //
    // Existing audit database columns continue
    // to store the authenticated operator's email.
    // =====================================================

    private String validateFactoryManager(
            String factoryManagerEmail
    ) {

        if (
                factoryManagerEmail == null ||

                factoryManagerEmail.isBlank() ||

                factoryManagerEmail.trim().length() > 255
        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Factory Manager authentication required."
            );
        }

        return factoryManagerEmail.trim();
    }

    // =====================================================
    // VALIDATE REQUIRED STRING
    // =====================================================

    private String requiredString(

            String value,

            String field,

            int maxLength

    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            throw badRequest(
                    field + " is required."
            );
        }

        String cleaned = value.trim();

        if (
                cleaned.length() > maxLength
        ) {

            throw badRequest(

                    field +

                    " cannot exceed " +

                    maxLength +

                    " characters."
            );
        }

        return cleaned;
    }

    // =====================================================
    // VALIDATE OPTIONAL STRING
    // =====================================================

    private String optionalString(

            String value,

            String field,

            int maxLength

    ) {

        if (
                value == null ||
                value.isBlank()
        ) {

            return null;
        }

        return requiredString(

                value,

                field,

                maxLength
        );
    }

    // =====================================================
    // VALIDATE POSITIVE DATABASE ID
    // =====================================================

    private void validateId(

            Long id,

            String field

    ) {

        if (
                id == null ||
                id <= 0
        ) {

            throw badRequest(

                    "Invalid " +

                    field +

                    "."
            );
        }
    }

    // =====================================================
    // VALIDATE DATABASE STOCK QUANTITY
    //
    // Do not silently convert missing or invalid
    // inventory values to zero.
    // =====================================================

    private int readQuantity(

            Object value,

            String field

    ) {

        if (!(value instanceof Number number)) {

            throw conflict(

                    "Invalid database quantity: " +

                    field
            );
        }

        long quantity = number.longValue();

        if (
                quantity < 0 ||
                quantity > Integer.MAX_VALUE
        ) {

            throw conflict(

                    "Invalid database quantity: " +

                    field
            );
        }

        return (int) quantity;
    }

    // =====================================================
    // GENERATE UNIQUE COOLROOM CODE
    //
    // Existing database column:
    //
    // coolroom_code VARCHAR(30)
    //
    // Example:
    //
    // CR-83C509A06F514EBF92C311BE20
    //
    // The generated code does not depend on
    // hardcoded coolroom IDs.
    //
    // Deactivated coolroom codes are never reused
    // intentionally.
    // =====================================================

    private String generateCoolroomCode() {

        return "CR-" +

                UUID.randomUUID()
                        .toString()
                        .replace("-", "")
                        .substring(0, 26)
                        .toUpperCase(
                                java.util.Locale.ROOT
                        );
    }

    // =====================================================
    // TRANSACTION-LEVEL ADVISORY LOCK
    //
    // Used for:
    //
    // 1. Serializing coolroom creation requests.
    //
    // 2. Preventing simultaneous removal requests
    //    using the same operation UUID.
    //
    // Locks are released automatically when the
    // transaction commits or rolls back.
    //
    // Existing lock key values are preserved.
    //
    // The transfer of role responsibility must
    // not create a different locking namespace.
    // =====================================================

    private void lockOperation(
            String lockKey
    ) {

        jdbc.query(

                """
                SELECT pg_advisory_xact_lock(
                    hashtextextended(
                        CAST(? AS TEXT),
                        9201
                    )
                )
                """,

                rs -> {
                    // Advisory lock acquisition only.
                },

                lockKey
        );
    }

    // =====================================================
    // FIND COOLROOM DETAILS
    //
    // Active and inactive rooms can be retrieved.
    //
    // Historical records remain accessible.
    // =====================================================

    private Map<String, Object> requireCoolroom(
            Long coolroomId
    ) {

        validateId(
                coolroomId,
                "coolroom ID"
        );

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "coolroomId",

                            coolroom_code
                                AS "coolroomCode",

                            coolroom_name
                                AS "coolroomName",

                            description,

                            active,

                            created_at AS "createdAt",

                            updated_at AS "updatedAt",

                            deactivated_at
                                AS "deactivatedAt",

                            deactivated_by
                                AS "deactivatedBy"

                        FROM public.coolrooms

                        WHERE id = ?
                        """,

                        coolroomId
                );

        if (rows.isEmpty()) {

            throw notFound(
                    "Selected coolroom was not found."
            );
        }

        return rows.get(0);
    }

    // =====================================================
    // LOCK COOLROOM FOR STOCK TRANSFER
    //
    // FOR UPDATE prevents concurrent changes
    // to the selected coolroom record.
    //
    // Other stock-writing services must participate
    // in compatible coolroom locking.
    // =====================================================

    private Map<String, Object> lockCoolroom(
            Long coolroomId
    ) {

        validateId(
                coolroomId,
                "coolroom ID"
        );

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT

                            id AS "coolroomId",

                            coolroom_code
                                AS "coolroomCode",

                            coolroom_name
                                AS "coolroomName",

                            active

                        FROM public.coolrooms

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        coolroomId
                );

        if (rows.isEmpty()) {

            throw notFound(

                    "Coolroom " +

                    coolroomId +

                    " was not found."
            );
        }

        return rows.get(0);
    }

    // =====================================================
    // VALIDATE ACTIVE COOLROOM
    // =====================================================

    private void requireActiveCoolroom(
            Map<String, Object> room
    ) {

        if (
                !Boolean.TRUE.equals(
                        room.get("active")
                )
        ) {

            throw conflict(

                    String.valueOf(
                            room.get("coolroomName")
                    ) +

                    " is inactive or has already been removed."
            );
        }
    }

    // =====================================================
    // 1. GET ACTIVE REGISTERED COOLROOMS
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Includes newly created empty coolrooms.
    //
    // Current quantities are obtained from the
    // shared coolroom_batch_stock table.
    //
    // Inactive rooms are excluded.
    //
    // Expired products are included in recorded
    // stock totals because they still physically
    // occupy factory storage.
    //
    // Existing response structure preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCoolrooms() {

        return jdbc.queryForList(

                """
                SELECT

                    c.id AS "coolroomId",

                    c.coolroom_code AS "coolroomCode",

                    c.coolroom_name AS "coolroomName",

                    c.description,

                    c.active,

                    COALESCE(
                        SUM(s.quantity),
                        0
                    ) AS "totalQuantity",

                    COUNT(s.id) FILTER (

                        WHERE s.quantity > 0

                    ) AS "batchCount",

                    COUNT(
                        DISTINCT (
                            b.product_id,
                            b.flavour
                        )
                    ) FILTER (

                        WHERE s.quantity > 0

                    ) AS "productCount",

                    c.created_at AS "createdAt",

                    c.updated_at AS "updatedAt"

                FROM public.coolrooms c

                LEFT JOIN public.coolroom_batch_stock s

                    ON s.coolroom_id = c.id

                LEFT JOIN public.product_batches b

                    ON b.id = s.batch_id

                WHERE c.active = TRUE

                GROUP BY

                    c.id,

                    c.coolroom_code,

                    c.coolroom_name,

                    c.description,

                    c.active,

                    c.created_at,

                    c.updated_at

                ORDER BY

                    c.id ASC
                """
        );
    }

    // =====================================================
    // 2. CREATE NEW EMPTY COOLROOM
    //
    // Factory Manager enters:
    //
    // - Coolroom name.
    // - Optional description.
    //
    // Backend generates:
    //
    // - Coolroom ID through existing database default.
    // - Unique coolroom code.
    // - Active status.
    // - Creation timestamp.
    // - Updated timestamp.
    //
    // No finished product quantities are created.
    //
    // Existing production and coolroom inventory
    // remain unchanged.
    //
    // Admin production batch registration and
    // product allocation remain independent.
    // =====================================================

    @Transactional
    public Map<String, Object> createCoolroom(

            CreateCoolroomRequest request,

            String factoryManagerEmail

    ) {

        validateFactoryManager(
                factoryManagerEmail
        );

        if (request == null) {

            throw badRequest(
                    "Coolroom details are required."
            );
        }

        String coolroomName =
                requiredString(

                        request.coolroomName(),

                        "Coolroom name",

                        MAX_NAME_LENGTH
                );

        String description =
                optionalString(

                        request.description(),

                        "Coolroom description",

                        MAX_DESCRIPTION_LENGTH
                );

        // -------------------------------------------------
        // SERIALIZE COOLROOM CREATION
        //
        // Prevent concurrent duplicate names through
        // this service.
        //
        // Existing lock key intentionally preserved.
        // -------------------------------------------------

        lockOperation(
                "admin-coolroom-create"
        );

        // -------------------------------------------------
        // PREVENT DUPLICATE COOLROOM NAMES
        //
        // Includes historical inactive coolrooms.
        //
        // Case-insensitive comparison.
        //
        // Existing historical room names are
        // preserved rather than reused.
        // -------------------------------------------------

        Boolean nameExists =
                jdbc.queryForObject(

                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.coolrooms

                            WHERE LOWER(TRIM(coolroom_name))
                                = LOWER(TRIM(?))
                        )
                        """,

                        Boolean.class,

                        coolroomName
                );

        if (
                Boolean.TRUE.equals(
                        nameExists
                )
        ) {

            throw conflict(

                    "A coolroom with this name already exists " +

                    "or was previously registered."
            );
        }

        // -------------------------------------------------
        // GENERATE COOLROOM CODE
        // -------------------------------------------------

        String coolroomCode =
                generateCoolroomCode();

        // -------------------------------------------------
        // INSERT NEW EMPTY COOLROOM
        //
        // Existing database structure preserved.
        // -------------------------------------------------

        List<Long> insertedIds =
                jdbc.queryForList(

                        """
                        INSERT INTO public.coolrooms
                        (

                            coolroom_code,

                            coolroom_name,

                            description,

                            active,

                            created_at,

                            updated_at
                        )

                        VALUES (

                            ?, ?, ?,

                            TRUE,

                            NOW(),

                            NOW()
                        )

                        ON CONFLICT DO NOTHING

                        RETURNING id
                        """,

                        Long.class,

                        coolroomCode,

                        coolroomName,

                        description
                );

        if (insertedIds.size() != 1) {

            throw conflict(

                    "The coolroom could not be registered. " +

                    "Refresh the coolroom list before retrying."
            );
        }

        Long coolroomId =
                insertedIds.get(0);

        // -------------------------------------------------
        // RETURN CREATED COOLROOM
        // -------------------------------------------------

        Map<String, Object> response =
                new LinkedHashMap<>(

                        requireCoolroom(
                                coolroomId
                        )
                );

        response.put(
                "success",
                true
        );

        response.put(
                "totalQuantity",
                0
        );

        response.put(
                "batchCount",
                0
        );

        response.put(
                "productCount",
                0
        );

        response.put(
                "message",
                "Coolroom created successfully."
        );

        return response;
    }

    // =====================================================
    // GET CURRENT POSITIVE STOCK IN A COOLROOM
    //
    // Used for removal preview.
    //
    // Includes expired stock and batches whose
    // manufacturing or expiry dates are unknown.
    //
    // Every physically recorded unit must be
    // accounted for before a room can be removed.
    // =====================================================

    private List<Map<String, Object>>
            listSourceStock(
                    Long coolroomId
            ) {

        return jdbc.queryForList(

                """
                SELECT

                    s.id AS "stockId",

                    s.coolroom_id AS "coolroomId",

                    c.coolroom_name AS "coolroomName",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    b.flavour,

                    b.manufactured_date
                        AS "manufacturingDate",

                    b.expiry_date AS "expiryDate",

                    s.quantity,

                    CASE

                        WHEN b.expiry_date IS NOT NULL

                         AND b.expiry_date <
                            (
                                CURRENT_TIMESTAMP
                                AT TIME ZONE 'Asia/Colombo'
                            )::DATE

                        THEN TRUE

                        ELSE FALSE

                    END AS expired,

                    CASE

                        WHEN b.expiry_date IS NOT NULL

                         AND b.expiry_date <
                            (
                                CURRENT_TIMESTAMP
                                AT TIME ZONE 'Asia/Colombo'
                            )::DATE

                        THEN 'EXPIRED'

                        WHEN b.manufactured_date IS NULL

                          OR b.expiry_date IS NULL

                        THEN 'UNKNOWN'

                        WHEN b.expiry_date <
                             b.manufactured_date

                          OR b.manufactured_date >
                            (
                                CURRENT_TIMESTAMP
                                AT TIME ZONE 'Asia/Colombo'
                            )::DATE

                        THEN 'INVALID'

                        ELSE 'NON_EXPIRED'

                    END AS "stockStatus"

                FROM public.coolroom_batch_stock s

                JOIN public.coolrooms c

                    ON c.id = s.coolroom_id

                JOIN public.product_batches b

                    ON b.id = s.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                WHERE s.coolroom_id = ?

                  AND s.quantity > 0

                ORDER BY

                    "productName",

                    b.flavour,

                    b.expiry_date ASC NULLS LAST,

                    b.id
                """,

                coolroomId
        );
    }

    // =====================================================
    // 3. GET COOLROOM REMOVAL PREVIEW
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Read-only operation.
    //
    // Returns the source room, all current positive
    // batch stock and possible destination rooms.
    //
    // Source room is excluded from destinations.
    //
    // Preview data may change before confirmation.
    //
    // No inventory quantities are modified.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getRemovalPreview(
            Long coolroomId
    ) {

        Map<String, Object> source =
                requireCoolroom(
                        coolroomId
                );

        requireActiveCoolroom(source);

        List<Map<String, Object>> stock =
                listSourceStock(
                        coolroomId
                );

        List<Map<String, Object>> destinations =
                new ArrayList<>();

        for (
                Map<String, Object> room :
                listCoolrooms()
        ) {

            long roomId =
                    ((Number) room.get(
                            "coolroomId"
                    )).longValue();

            if (
                    roomId != coolroomId.longValue()
            ) {

                destinations.add(room);
            }
        }

        long totalQuantity = 0;

        for (
                Map<String, Object> item :
                stock
        ) {

            totalQuantity +=
                    readQuantity(

                            item.get("quantity"),

                            "source stock"
                    );
        }

        Map<String, Object> response =
                new LinkedHashMap<>();

        response.put(
                "success",
                true
        );

        response.put(
                "sourceCoolroom",
                source
        );

        response.put(
                "coolroomId",
                coolroomId
        );

        response.put(
                "coolroomName",
                source.get("coolroomName")
        );

        response.put(
                "totalQuantity",
                totalQuantity
        );

        response.put(
                "batchCount",
                stock.size()
        );

        response.put(
                "empty",
                totalQuantity == 0
        );

        response.put(
                "stock",
                stock
        );

        response.put(
                "destinationCoolrooms",
                destinations
        );

        response.put(

                "canRemove",

                totalQuantity == 0 ||

                !destinations.isEmpty()
        );

        if (totalQuantity == 0) {

            response.put(

                    "message",

                    "This coolroom is empty and can be removed."
            );

        } else if (destinations.isEmpty()) {

            response.put(

                    "message",

                    "Create another active coolroom before " +

                    "removing this stocked coolroom."
            );

        } else {

            response.put(

                    "message",

                    "Assign a destination coolroom for every " +

                    "remaining product before removal."
            );
        }

        return response;
    }

    // =====================================================
    // VALIDATE AND NORMALIZE REMOVAL REQUEST
    //
    // Validation includes:
    //
    // - Unique operation UUID.
    // - Physical transfer confirmation.
    // - Valid batch IDs.
    // - Valid destination IDs.
    // - Positive whole-number quantities.
    // - No self-transfers.
    // - No repeated batch/destination combinations.
    //
    // Transfer entries are sorted deterministically
    // to produce a stable idempotency signature.
    // =====================================================

    private List<StockTransferRequest> validateRemovalRequest(

            Long sourceCoolroomId,

            RemoveCoolroomRequest request

    ) {

        validateId(

                sourceCoolroomId,

                "source coolroom ID"
        );

        if (request == null) {

            throw badRequest(
                    "Coolroom removal details are required."
            );
        }

        if (request.operationKey() == null) {

            throw badRequest(
                    "A unique removal operation key is required."
            );
        }

        if (
                !Boolean.TRUE.equals(
                        request.physicallyConfirmed()
                )
        ) {

            throw badRequest(

                    "Confirm that all required physical " +

                    "stock transfers have been completed."
            );
        }

        if (request.transfers() == null) {

            throw badRequest(
                    "The stock transfers array is required."
            );
        }

        if (
                request.transfers().size()
                        > MAX_TRANSFER_LINES
        ) {

            throw badRequest(
                    "Too many stock transfer entries."
            );
        }

        List<StockTransferRequest> transfers =
                new ArrayList<>();

        Set<TransferIdentity> identities =
                new HashSet<>();

        for (
                StockTransferRequest transfer :
                request.transfers()
        ) {

            if (transfer == null) {

                throw badRequest(
                        "Invalid stock transfer entry."
                );
            }

            validateId(

                    transfer.batchId(),

                    "production batch ID"
            );

            validateId(

                    transfer.destinationCoolroomId(),

                    "destination coolroom ID"
            );

            if (
                    sourceCoolroomId.equals(
                            transfer.destinationCoolroomId()
                    )
            ) {

                throw badRequest(

                        "Source and destination coolrooms " +

                        "cannot be the same."
                );
            }

            if (
                    transfer.quantity() == null ||

                    transfer.quantity() <= 0
            ) {

                throw badRequest(

                        "Transfer quantity must be a " +

                        "positive whole number."
                );
            }

            TransferIdentity identity =
                    new TransferIdentity(

                            transfer.batchId(),

                            transfer.destinationCoolroomId()
                    );

            if (!identities.add(identity)) {

                throw badRequest(

                        "Duplicate batch and destination " +

                        "transfer entries are not allowed."
                );
            }

            transfers.add(transfer);
        }

        transfers.sort(

                Comparator
                        .comparing(
                                StockTransferRequest::batchId
                        )
                        .thenComparing(
                                StockTransferRequest::
                                        destinationCoolroomId
                        )
        );

        return transfers;
    }

    // =====================================================
    // GENERATE DETERMINISTIC REQUEST SIGNATURE
    //
    // Same source room and same normalized transfers
    // produce the same request signature.
    //
    // Used to prevent reuse of an operation UUID
    // for a different removal request.
    //
    // This is an idempotency signature, not an
    // authentication credential.
    //
    // Existing signature format is preserved.
    //
    // Historical successful operations remain
    // compatible with the existing signature.
    // =====================================================

    private String requestSignature(

            Long sourceCoolroomId,

            List<StockTransferRequest> transfers

    ) {

        StringBuilder signature =
                new StringBuilder();

        signature.append(sourceCoolroomId);

        signature.append("|confirmed=true");

        for (
                StockTransferRequest transfer :
                transfers
        ) {

            signature.append("|");

            signature.append(
                    transfer.batchId()
            );

            signature.append(":");

            signature.append(
                    transfer.destinationCoolroomId()
            );

            signature.append(":");

            signature.append(
                    transfer.quantity()
            );
        }

        return signature.toString();
    }

    // =====================================================
    // FIND EXISTING REMOVAL OPERATION
    //
    // Allows safe retries when the previous request
    // succeeded but the HTTP response was interrupted.
    //
    // Existing Administrator removal records and
    // new Factory Manager removal records are
    // retrieved from the same database table.
    //
    // Historical identities are not overwritten.
    // =====================================================

    private Map<String, Object> findExistingRemoval(
            UUID operationKey
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT

                            o.id AS "removalId",

                            o.operation_key
                                AS "operationKey",

                            o.source_coolroom_id
                                AS "coolroomId",

                            c.coolroom_name
                                AS "coolroomName",

                            c.coolroom_code
                                AS "coolroomCode",

                            o.total_transferred_quantity
                                AS "totalTransferredQuantity",

                            o.transferred_batch_count
                                AS "transferredBatchCount",

                            o.removed_by
                                AS "removedBy",

                            o.removed_at
                                AS "removedAt",

                            o.request_payload
                                AS "requestPayload"

                        FROM
                            public.coolroom_removal_operations o

                        JOIN public.coolrooms c

                            ON c.id = o.source_coolroom_id

                        WHERE o.operation_key = ?
                        """,

                        operationKey
                );

        if (rows.isEmpty()) {

            return null;
        }

        return rows.get(0);
    }

    // =====================================================
    // RETURN SUCCESSFUL REMOVAL RESPONSE
    // =====================================================

    private Map<String, Object> removalResponse(

            Map<String, Object> operation,

            boolean duplicate

    ) {

        Map<String, Object> response =
                new LinkedHashMap<>(
                        operation
                );

        // Internal request signature must not
        // be returned to the frontend.

        response.remove(
                "requestPayload"
        );

        response.put(
                "success",
                true
        );

        response.put(
                "duplicate",
                duplicate
        );

        response.put(
                "active",
                false
        );

        response.put(
                "status",
                "REMOVED"
        );

        response.put(

                "message",

                duplicate

                        ? "This coolroom removal was already completed."

                        : "Coolroom removed successfully. All remaining " +

                          "stock transfers have been recorded."
        );

        return response;
    }

    // =====================================================
    // UPDATED: VALIDATE DUPLICATE REMOVAL REQUEST
    //
    // Same UUID + same request + same operator:
    //
    // Return previous successful result.
    //
    // Same UUID + different payload or operator:
    //
    // Return HTTP 409 Conflict.
    //
    // Existing ownership protection preserved.
    //
    // Transferring management responsibility
    // does not allow a Factory Manager to reuse
    // a different user's removal operation UUID.
    // =====================================================

    private Map<String, Object> duplicateResponse(

            Map<String, Object> existing,

            String signature,

            String factoryManagerEmail

    ) {

        boolean samePayload =
                signature.equals(

                        String.valueOf(
                                existing.get("requestPayload")
                        )
                );

        boolean sameOperator =
                factoryManagerEmail.equalsIgnoreCase(

                        String.valueOf(
                                existing.get("removedBy")
                        )
                );

        if (!samePayload || !sameOperator) {

            throw conflict(

                    "This removal operation key has already " +

                    "been used for another request."
            );
        }

        return removalResponse(

                existing,

                true
        );
    }

    // =====================================================
    // LOCK ALL INVOLVED COOLROOMS
    //
    // Source and destinations are locked in ascending
    // ID order to reduce deadlocks between simultaneous
    // coolroom removal operations.
    //
    // Every involved coolroom must remain active.
    // =====================================================

    private Map<Long, Map<String, Object>> lockInvolvedRooms(

            Long sourceCoolroomId,

            List<StockTransferRequest> transfers

    ) {

        Set<Long> roomIds =
                new TreeSet<>();

        roomIds.add(sourceCoolroomId);

        for (
                StockTransferRequest transfer :
                transfers
        ) {

            roomIds.add(
                    transfer.destinationCoolroomId()
            );
        }

        Map<Long, Map<String, Object>> lockedRooms =
                new LinkedHashMap<>();

        for (Long roomId : roomIds) {

            Map<String, Object> room =
                    lockCoolroom(
                            roomId
                    );

            requireActiveCoolroom(room);

            lockedRooms.put(

                    roomId,

                    room
            );
        }

        return lockedRooms;
    }

    // =====================================================
    // LOCK CURRENT SOURCE COOLROOM STOCK
    //
    // Includes zero-quantity records for validation.
    //
    // Reads actual database quantities rather than
    // trusting previously loaded frontend values.
    // =====================================================

    private Map<Long, Integer> lockSourceStock(
            Long sourceCoolroomId
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT

                            batch_id AS "batchId",

                            quantity

                        FROM public.coolroom_batch_stock

                        WHERE coolroom_id = ?

                        ORDER BY batch_id

                        FOR UPDATE
                        """,

                        sourceCoolroomId
                );

        Map<Long, Integer> sourceStock =
                new LinkedHashMap<>();

        for (
                Map<String, Object> row :
                rows
        ) {

            Long batchId =
                    ((Number) row.get(
                            "batchId"
                    )).longValue();

            int quantity =
                    readQuantity(

                            row.get("quantity"),

                            "source batch " + batchId
                    );

            if (
                    sourceStock.containsKey(
                            batchId
                    )
            ) {

                throw conflict(

                        "Duplicate source coolroom stock " +

                        "records were detected."
                );
            }

            sourceStock.put(

                    batchId,

                    quantity
            );
        }

        return sourceStock;
    }

    // =====================================================
    // VERIFY ALL SOURCE STOCK IS ASSIGNED
    //
    // Every existing positive batch quantity must
    // be completely assigned to destination rooms.
    //
    // Reject:
    //
    // - Missing batches.
    // - Invalid source batches.
    // - Partial source stock assignments.
    // - Quantities exceeding source stock.
    // - Outdated frontend removal previews.
    //
    // No inventory modification occurs here.
    // =====================================================

    private void validateCompleteTransfer(

            Map<Long, Integer> sourceStock,

            List<StockTransferRequest> transfers

    ) {

        Map<Long, Long> requestedTotals =
                new HashMap<>();

        for (
                StockTransferRequest transfer :
                transfers
        ) {

            Integer available =
                    sourceStock.get(
                            transfer.batchId()
                    );

            if (
                    available == null ||

                    available <= 0
            ) {

                throw conflict(

                        "Batch " +

                        transfer.batchId() +

                        " has no remaining stock in the source coolroom. " +

                        "Refresh the removal preview."
                );
            }

            requestedTotals.merge(

                    transfer.batchId(),

                    transfer.quantity().longValue(),

                    Long::sum
            );
        }

        for (
                Map.Entry<Long, Integer> entry :
                sourceStock.entrySet()
        ) {

            long requested =
                    requestedTotals.getOrDefault(

                            entry.getKey(),

                            0L
                    );

            long available =
                    entry.getValue();

            if (requested != available) {

                throw conflict(

                        "Stock quantities have changed or the " +

                        "transfer plan is incomplete for batch " +

                        entry.getKey() +

                        ". Current quantity: " +

                        available +

                        ", assigned quantity: " +

                        requested +

                        ". Refresh the removal preview."
                );
            }
        }
    }

    // =====================================================
    // LOCK OR INITIALIZE DESTINATION BATCH STOCK
    //
    // Existing destination batch:
    //     Preserve current stock.
    //
    // New destination batch:
    //     Create an empty stock row using the
    //     existing production batch ID.
    //
    // No new production batch is registered.
    //
    // Requires the existing unique constraint:
    //
    // UNIQUE(coolroom_id, batch_id)
    // =====================================================

    private int lockDestinationStock(

            Long destinationCoolroomId,

            Long batchId

    ) {

        jdbc.update(

                """
                INSERT INTO public.coolroom_batch_stock
                (

                    coolroom_id,

                    batch_id,

                    quantity,

                    created_at,

                    updated_at
                )

                VALUES (

                    ?, ?,

                    0,

                    NOW(),

                    NOW()
                )

                ON CONFLICT (
                    coolroom_id,
                    batch_id
                )

                DO NOTHING
                """,

                destinationCoolroomId,

                batchId
        );

        List<Map<String, Object>> rows =
                jdbc.queryForList(

                        """
                        SELECT quantity

                        FROM public.coolroom_batch_stock

                        WHERE coolroom_id = ?

                          AND batch_id = ?

                        FOR UPDATE
                        """,

                        destinationCoolroomId,

                        batchId
                );

        if (rows.size() != 1) {

            throw conflict(

                    "Unable to resolve destination " +

                    "coolroom batch stock."
            );
        }

        return readQuantity(

                rows.get(0).get("quantity"),

                "destination batch stock"
        );
    }

    // =====================================================
    // EXECUTE ONE STOCK TRANSFER
    //
    // Preserves:
    //
    // product_batches.id
    // product_id
    // flavour
    // batch_number
    // manufactured_date
    // expiry_date
    // manufactured_quantity
    // unallocated_quantity
    //
    // Only changes the physical storage location
    // represented in coolroom_batch_stock.
    //
    // All changes belong to the outer removal
    // transaction.
    //
    // UPDATED:
    //
    // Transfer history now records the authenticated
    // Factory Manager's email in transferred_by.
    //
    // Historical Administrator records remain unchanged.
    // =====================================================

    private void transferBatchStock(

            UUID operationKey,

            Long sourceCoolroomId,

            StockTransferRequest transfer,

            Map<Long, Integer> sourceStock,

            String factoryManagerEmail

    ) {

        Long batchId =
                transfer.batchId();

        Long destinationCoolroomId =
                transfer.destinationCoolroomId();

        int quantity =
                transfer.quantity();

        Integer sourceBefore =
                sourceStock.get(batchId);

        if (
                sourceBefore == null ||

                sourceBefore < quantity
        ) {

            throw conflict(
                    "Insufficient source batch stock."
            );
        }

        int sourceAfter =
                sourceBefore - quantity;

        // -------------------------------------------------
        // LOCK DESTINATION STOCK
        // -------------------------------------------------

        int destinationBefore =
                lockDestinationStock(

                        destinationCoolroomId,

                        batchId
                );

        long expectedDestinationQuantity =

                (long) destinationBefore +

                quantity;

        if (
                expectedDestinationQuantity
                        > Integer.MAX_VALUE
        ) {

            throw conflict(

                    "The destination stock quantity exceeds " +

                    "the supported database limit."
            );
        }

        int destinationAfter =
                (int) expectedDestinationQuantity;

        // -------------------------------------------------
        // DEDUCT SOURCE COOLROOM STOCK
        //
        // Original row is preserved even when
        // its quantity becomes zero.
        // -------------------------------------------------

        int sourceUpdated =
                jdbc.update(

                        """
                        UPDATE public.coolroom_batch_stock

                        SET

                            quantity = quantity - ?,

                            updated_at = NOW()

                        WHERE coolroom_id = ?

                          AND batch_id = ?

                          AND quantity = ?

                          AND quantity >= ?
                        """,

                        quantity,

                        sourceCoolroomId,

                        batchId,

                        sourceBefore,

                        quantity
                );

        if (sourceUpdated != 1) {

            throw conflict(

                    "Source coolroom stock changed during " +

                    "the transfer."
            );
        }

        // -------------------------------------------------
        // INCREASE DESTINATION COOLROOM STOCK
        // -------------------------------------------------

        int destinationUpdated =
                jdbc.update(

                        """
                        UPDATE public.coolroom_batch_stock

                        SET

                            quantity = quantity + ?,

                            updated_at = NOW()

                        WHERE coolroom_id = ?

                          AND batch_id = ?

                          AND quantity = ?
                        """,

                        quantity,

                        destinationCoolroomId,

                        batchId,

                        destinationBefore
                );

        if (destinationUpdated != 1) {

            throw conflict(

                    "Destination coolroom stock changed " +

                    "during the transfer."
            );
        }

        // -------------------------------------------------
        // RECORD STOCK TRANSFER HISTORY
        //
        // Existing allocation history remains
        // unchanged.
        //
        // This is a relocation, not a new
        // production allocation.
        //
        // transferred_by now stores the Factory
        // Manager who performed the operation.
        //
        // Database column name remains unchanged.
        // -------------------------------------------------

        int historyInserted =
                jdbc.update(

                        """
                        INSERT INTO
                            public.coolroom_stock_transfers
                        (

                            operation_key,

                            source_coolroom_id,

                            destination_coolroom_id,

                            batch_id,

                            quantity,

                            source_quantity_before,

                            source_quantity_after,

                            destination_quantity_before,

                            destination_quantity_after,

                            transferred_by,

                            transfer_reason,

                            transferred_at
                        )

                        VALUES (

                            ?, ?, ?, ?, ?, ?,

                            ?, ?, ?, ?,

                            'COOLROOM_REMOVAL',

                            NOW()
                        )
                        """,

                        operationKey,

                        sourceCoolroomId,

                        destinationCoolroomId,

                        batchId,

                        quantity,

                        sourceBefore,

                        sourceAfter,

                        destinationBefore,

                        destinationAfter,

                        factoryManagerEmail
                );

        if (historyInserted != 1) {

            throw conflict(
                    "Unable to record coolroom transfer history."
            );
        }

        // -------------------------------------------------
        // UPDATE INTERNAL REMAINING QUANTITY
        //
        // Supports splitting the same batch between
        // multiple destination coolrooms.
        // -------------------------------------------------

        sourceStock.put(

                batchId,

                sourceAfter
        );
    }

    // =====================================================
    // VERIFY SOURCE COOLROOM IS COMPLETELY EMPTY
    //
    // No positive or invalid stock quantity can
    // remain before deactivation.
    // =====================================================

    private void verifySourceEmpty(
            Long sourceCoolroomId
    ) {

        Boolean hasRemainingStock =
                jdbc.queryForObject(

                        """
                        SELECT EXISTS (

                            SELECT 1

                            FROM public.coolroom_batch_stock

                            WHERE coolroom_id = ?

                              AND (

                                  quantity IS NULL

                                  OR quantity <> 0
                              )
                        )
                        """,

                        Boolean.class,

                        sourceCoolroomId
                );

        if (
                !Boolean.FALSE.equals(
                        hasRemainingStock
                )
        ) {

            throw conflict(

                    "The source coolroom still contains " +

                    "stock or invalid inventory records. " +

                    "It cannot be removed."
            );
        }
    }

    // =====================================================
    // DEACTIVATE EMPTY COOLROOM
    //
    // SOFT DELETION ONLY.
    //
    // No DELETE statement is executed.
    //
    // Existing foreign key relationships and
    // historical inventory records are preserved.
    //
    // UPDATED:
    //
    // deactivated_by records the authenticated
    // Factory Manager's email.
    //
    // Existing historical deactivation records
    // remain unchanged.
    // =====================================================

    private void deactivateCoolroom(

            Long sourceCoolroomId,

            String factoryManagerEmail

    ) {

        int updated =
                jdbc.update(

                        """
                        UPDATE public.coolrooms

                        SET

                            active = FALSE,

                            deactivated_at = NOW(),

                            deactivated_by = ?,

                            updated_at = NOW()

                        WHERE id = ?

                          AND active = TRUE

                          AND NOT EXISTS (

                              SELECT 1

                              FROM
                                  public.coolroom_batch_stock s

                              WHERE s.coolroom_id =
                                    coolrooms.id

                                AND (

                                    s.quantity IS NULL

                                    OR s.quantity <> 0
                                )
                          )
                        """,

                        factoryManagerEmail,

                        sourceCoolroomId
                );

        if (updated != 1) {

            throw conflict(

                    "The coolroom could not be removed. " +

                    "It may contain stock or already be inactive."
            );
        }
    }

    // =====================================================
    // RECORD COMPLETE COOLROOM REMOVAL OPERATION
    //
    // Includes removal of empty rooms.
    //
    // Unique operation_key prevents duplicate
    // removal operations.
    //
    // UPDATED:
    //
    // removed_by now records the Factory Manager
    // performing the removal operation.
    //
    // Existing database columns are preserved.
    // =====================================================

    private void recordRemoval(

            UUID operationKey,

            Long sourceCoolroomId,

            long totalTransferredQuantity,

            int transferredBatchCount,

            String factoryManagerEmail,

            String signature

    ) {

        int inserted =
                jdbc.update(

                        """
                        INSERT INTO
                            public.coolroom_removal_operations
                        (

                            operation_key,

                            source_coolroom_id,

                            total_transferred_quantity,

                            transferred_batch_count,

                            removed_by,

                            request_payload,

                            removed_at
                        )

                        VALUES (

                            ?, ?, ?, ?, ?, ?,

                            NOW()
                        )
                        """,

                        operationKey,

                        sourceCoolroomId,

                        totalTransferredQuantity,

                        transferredBatchCount,

                        factoryManagerEmail,

                        signature
                );

        if (inserted != 1) {

            throw conflict(

                    "Unable to record the coolroom " +

                    "removal operation."
            );
        }
    }

    // =====================================================
    // 4. TRANSFER ALL STOCK AND REMOVE COOLROOM
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Main transaction.
    //
    // STEP 1:
    // Validate Factory Manager identity and request.
    //
    // STEP 2:
    // Lock operation UUID.
    //
    // STEP 3:
    // Check existing successful removal.
    //
    // STEP 4:
    // Lock all source and destination rooms.
    //
    // STEP 5:
    // Lock current source inventory.
    //
    // STEP 6:
    // Validate complete stock transfer plan.
    //
    // STEP 7:
    // Transfer all existing production batches.
    //
    // STEP 8:
    // Record individual transfer history.
    //
    // STEP 9:
    // Verify source room contains zero stock.
    //
    // STEP 10:
    // Deactivate the source coolroom.
    //
    // STEP 11:
    // Record complete removal operation.
    //
    // STEP 12:
    // Return successful response.
    //
    // All database changes are committed together.
    //
    // Any exception rolls back the entire
    // database transaction.
    //
    // Physical product movements must be reconciled
    // separately if a database transaction fails.
    //
    // ADMIN STOCK OVERVIEW:
    //
    // The Admin's separate read-only overview
    // retrieves the resulting stock quantities
    // from the shared database after commit.
    //
    // ADMIN PRODUCT ALLOCATION:
    //
    // Existing manufactured quantities and
    // unallocated quantities are not modified
    // by this coolroom removal operation.
    // =====================================================

    @Transactional
    public Map<String, Object> removeCoolroom(

            Long sourceCoolroomId,

            RemoveCoolroomRequest request,

            String factoryManagerEmail

    ) {

        // -------------------------------------------------
        // VALIDATE FACTORY MANAGER AND REQUEST
        // -------------------------------------------------

        String validFactoryManager =
                validateFactoryManager(
                        factoryManagerEmail
                );

        List<StockTransferRequest> transfers =
                validateRemovalRequest(

                        sourceCoolroomId,

                        request
                );

        String signature =
                requestSignature(

                        sourceCoolroomId,

                        transfers
                );

        // -------------------------------------------------
        // LOCK UNIQUE REMOVAL OPERATION
        //
        // Existing lock namespace preserved.
        // -------------------------------------------------

        lockOperation(

                "admin-coolroom-remove:" +

                request.operationKey()
        );

        // -------------------------------------------------
        // CHECK PREVIOUS SUCCESSFUL REMOVAL
        //
        // Check before active-room validation because
        // a successful retry targets a room that has
        // already been deactivated.
        // -------------------------------------------------

        Map<String, Object> existing =
                findExistingRemoval(

                        request.operationKey()
                );

        if (existing != null) {

            return duplicateResponse(

                    existing,

                    signature,

                    validFactoryManager
            );
        }

        // -------------------------------------------------
        // LOCK SOURCE AND DESTINATION COOLROOMS
        // -------------------------------------------------

        lockInvolvedRooms(

                sourceCoolroomId,

                transfers
        );

        // -------------------------------------------------
        // LOCK CURRENT SOURCE STOCK
        // -------------------------------------------------

        Map<Long, Integer> sourceStock =
                lockSourceStock(

                        sourceCoolroomId
                );

        // -------------------------------------------------
        // VALIDATE COMPLETE STOCK TRANSFER
        // -------------------------------------------------

        validateCompleteTransfer(

                sourceStock,

                transfers
        );

        // -------------------------------------------------
        // CALCULATE ORIGINAL SOURCE STOCK
        // -------------------------------------------------

        long originalQuantity = 0;

        int originalBatchCount = 0;

        for (
                Integer quantity :
                sourceStock.values()
        ) {

            originalQuantity += quantity;

            if (quantity > 0) {

                originalBatchCount++;
            }
        }

        // -------------------------------------------------
        // EXECUTE ALL STOCK TRANSFERS
        //
        // Existing stock transfer functionality
        // remains unchanged.
        //
        // Record the authenticated Factory Manager
        // as the operator for every transfer.
        // -------------------------------------------------

        long transferredQuantity = 0;

        for (
                StockTransferRequest transfer :
                transfers
        ) {

            transferBatchStock(

                    request.operationKey(),

                    sourceCoolroomId,

                    transfer,

                    sourceStock,

                    validFactoryManager
            );

            transferredQuantity +=
                    transfer.quantity();
        }

        // -------------------------------------------------
        // VERIFY TOTAL TRANSFERRED STOCK
        // -------------------------------------------------

        if (
                transferredQuantity !=
                        originalQuantity
        ) {

            throw conflict(

                    "Transferred quantity does not match " +

                    "the original source coolroom quantity."
            );
        }

        // -------------------------------------------------
        // VERIFY SOURCE COOLROOM IS EMPTY
        // -------------------------------------------------

        verifySourceEmpty(

                sourceCoolroomId
        );

        // -------------------------------------------------
        // DEACTIVATE EMPTY SOURCE COOLROOM
        // -------------------------------------------------

        deactivateCoolroom(

                sourceCoolroomId,

                validFactoryManager
        );

        // -------------------------------------------------
        // RECORD COMPLETE REMOVAL OPERATION
        // -------------------------------------------------

        recordRemoval(

                request.operationKey(),

                sourceCoolroomId,

                transferredQuantity,

                originalBatchCount,

                validFactoryManager,

                signature
        );

        // -------------------------------------------------
        // RETRIEVE SAVED REMOVAL DETAILS
        // -------------------------------------------------

        Map<String, Object> saved =
                findExistingRemoval(

                        request.operationKey()
                );

        if (saved == null) {

            throw conflict(

                    "Saved coolroom removal details " +

                    "could not be retrieved."
            );
        }

        // -------------------------------------------------
        // RETURN SUCCESS
        // -------------------------------------------------

        return removalResponse(

                saved,

                false
        );
    }

    // =====================================================
    // 5. GET COOLROOM STOCK TRANSFER HISTORY
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Includes transfers involving inactive
    // source or destination coolrooms.
    //
    // Returns the latest 200 individual transfers.
    //
    // Existing production allocation history
    // is not modified.
    //
    // Historical Administrator transfers and
    // new Factory Manager transfers are included.
    //
    // Existing response fields are preserved:
    //
    // transferredBy
    // transferredAt
    //
    // No historical identity is overwritten.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getTransferHistory() {

        return jdbc.queryForList(

                """
                SELECT

                    t.id AS "transferId",

                    t.operation_key
                        AS "operationKey",

                    t.source_coolroom_id
                        AS "sourceCoolroomId",

                    source.coolroom_name
                        AS "sourceCoolroomName",

                    source.coolroom_code
                        AS "sourceCoolroomCode",

                    source.active
                        AS "sourceCoolroomActive",

                    t.destination_coolroom_id
                        AS "destinationCoolroomId",

                    destination.coolroom_name
                        AS "destinationCoolroomName",

                    destination.coolroom_code
                        AS "destinationCoolroomCode",

                    destination.active
                        AS "destinationCoolroomActive",

                    b.id AS "batchId",

                    b.batch_number AS "batchNumber",

                    b.product_id AS "productId",

                    COALESCE(
                        p.name,
                        b.product_id
                    ) AS "productName",

                    b.flavour,

                    b.manufactured_date
                        AS "manufacturingDate",

                    b.expiry_date
                        AS "expiryDate",

                    t.quantity,

                    t.quantity
                        AS "transferredQuantity",

                    t.source_quantity_before
                        AS "sourceQuantityBefore",

                    t.source_quantity_after
                        AS "sourceQuantityAfter",

                    t.destination_quantity_before
                        AS "destinationQuantityBefore",

                    t.destination_quantity_after
                        AS "destinationQuantityAfter",

                    t.transferred_by
                        AS "transferredBy",

                    t.transfer_reason
                        AS "transferReason",

                    t.transferred_at
                        AS "transferredAt",

                    'COMPLETED' AS status

                FROM public.coolroom_stock_transfers t

                JOIN public.coolrooms source

                    ON source.id =
                        t.source_coolroom_id

                JOIN public.coolrooms destination

                    ON destination.id =
                        t.destination_coolroom_id

                JOIN public.product_batches b

                    ON b.id = t.batch_id

                LEFT JOIN public.wholesale_products p

                    ON p.id = b.product_id

                ORDER BY

                    t.transferred_at DESC,

                    t.id DESC

                LIMIT ?
                """,

                HISTORY_LIMIT
        );
    }

    // =====================================================
    // 6. GET COOLROOM REMOVAL HISTORY
    //
    // Authorized role:
    //
    // FACTORY_MANAGER
    //
    // Includes:
    //
    // - Removed empty coolrooms.
    // - Removed coolrooms after stock transfer.
    // - Total transferred quantity.
    // - Number of original batches transferred.
    // - User who performed the removal.
    // - Removal date and time.
    //
    // Historical Administrator removals and
    // new Factory Manager removals remain visible.
    //
    // Internal request signatures are not exposed.
    //
    // Returns latest 200 removal operations.
    //
    // Existing response structure preserved.
    // =====================================================

    @Transactional(readOnly = true)
    public List<Map<String, Object>>
            getRemovalHistory() {

        return jdbc.queryForList(

                """
                SELECT

                    o.id AS "removalId",

                    o.operation_key
                        AS "operationKey",

                    o.source_coolroom_id
                        AS "coolroomId",

                    c.coolroom_name
                        AS "coolroomName",

                    c.coolroom_code
                        AS "coolroomCode",

                    c.description,

                    c.active,

                    o.total_transferred_quantity
                        AS "totalTransferredQuantity",

                    o.transferred_batch_count
                        AS "transferredBatchCount",

                    o.removed_by
                        AS "removedBy",

                    o.removed_at
                        AS "removedAt",

                    CASE

                        WHEN o.total_transferred_quantity = 0

                        THEN TRUE

                        ELSE FALSE

                    END AS "wasEmpty",

                    'REMOVED' AS status

                FROM
                    public.coolroom_removal_operations o

                JOIN public.coolrooms c

                    ON c.id =
                        o.source_coolroom_id

                ORDER BY

                    o.removed_at DESC,

                    o.id DESC

                LIMIT ?
                """,

                HISTORY_LIMIT
        );
    }
}