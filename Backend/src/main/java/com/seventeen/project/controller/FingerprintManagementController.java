
package com.seventeen.project.controller;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/fingerprint")
public class FingerprintManagementController {

    private final JdbcTemplate jdbc;
    private final String deviceKey;
    private final PasswordEncoder passwordEncoder;

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final int MAX_SLOT = 127;

    private static final String DEVICE_ID =
            "factory-entrance-01";

    private static final int DUPLICATE_SCAN_SECONDS = 90;
    private static final int MIN_CHECKOUT_MINUTES = 5;

    private static final int MIN_PASSWORD_LENGTH = 12;
    private static final int MAX_PASSWORD_LENGTH = 72;

    private static final String EMPLOYEE_LOGIN_ROLE = "EMPLOYEE";

    private static final String PAY_TYPE_HOURLY = "HOURLY";
    private static final String PAY_TYPE_MONTHLY = "MONTHLY";

    private static final BigDecimal DEFAULT_DAILY_HOURS =
            new BigDecimal("8");

    private static final BigDecimal DEFAULT_OT_MULTIPLIER =
            new BigDecimal("1.5");

    private static final Set<String> EMPLOYEE_ROLES =
            Set.of(
                    "Admin",
                    "Factory Manager",
                    "Delivery Person",
                    "Sales Manager",
                    "Employee"
            );

    public FingerprintManagementController(
            JdbcTemplate jdbc,
            @Value("${fingerprint.device-key}") String deviceKey,
            PasswordEncoder passwordEncoder
    ) {
        this.jdbc = jdbc;
        this.deviceKey = deviceKey;
        this.passwordEncoder = passwordEncoder;

        if (deviceKey == null || deviceKey.length() < 32) {
            throw new IllegalStateException(
                    "DEVICE_FINGERPRINT_KEY must contain at least 32 characters"
            );
        }
    }
    // REQUEST TYPES
    public record EmployeeRequest(
            String fullName,
            String role,
            String phone,
            String address
    ) {}

    public record EnrollRequest(Integer fingerprintSlot) {}

    public record ScanRequest(Integer fingerprintSlot) {}

    public record CommandResult(
            Boolean success,
            String message
    ) {}

    public record EmployeeWithAccountRequest(
            String fullName,
            String role,
            String phone,
            String address,
            Boolean createLogin,
            String email,
            String password,
            String payType,
            BigDecimal hourlyRate,
            BigDecimal monthlyBasicSalary,
            BigDecimal standardDailyHours,
            BigDecimal overtimeMultiplier
    ) {}

    // VALIDATION HELPERS
    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                message
        );
    }

    private String required(String value, String field, int max) {
        if (value == null || value.isBlank()) {
            throw bad(field + " is required");
        }

        String result = value.trim();

        if (result.length() > max) {
            throw bad(field + " is too long");
        }

        return result;
    }

    private String optional(String value, int max) {
        if (value == null || value.isBlank()) {
            return null;
        }

        String result = value.trim();

        if (result.length() > max) {
            throw bad("Field is too long");
        }

        return result;
    }

    private int validSlot(Integer slot) {
        if (slot == null || slot < 1 || slot > MAX_SLOT) {
            throw bad("Fingerprint slot must be 1 to 127");
        }

        return slot;
    }

    private String validEmployeeRole(String role) {
        String selectedRole = required(role, "Employee role", 100);

        if (!EMPLOYEE_ROLES.contains(selectedRole)) {
            throw bad(
                    "Employee role must be Admin, Factory Manager, " +
                    "Delivery Person, Sales Manager or Employee"
            );
        }

        return selectedRole;
    }

    private String validEmail(String email) {
        String normalized = required(email, "Email", 254)
                .toLowerCase(Locale.ROOT);

        if (!normalized.matches(
                "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
        )) {
            throw bad("Enter a valid employee email address");
        }

        return normalized;
    }

    private String validPassword(String password) {
        if (password == null ||
                password.length() < MIN_PASSWORD_LENGTH) {
            throw bad(
                    "Initial password must contain at least 12 characters"
            );
        }

        if (password.length() > MAX_PASSWORD_LENGTH ||
                password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw bad("Initial password is too long");
        }

        if (password.indexOf('\0') >= 0) {
            throw bad("Password contains invalid characters");
        }

        return password;
    }

    private String validPayType(String payType) {
        if (payType == null || payType.isBlank()) {
            throw bad("Salary type is required");
        }

        String result = payType.trim().toUpperCase(Locale.ROOT);

        if (!PAY_TYPE_HOURLY.equals(result) &&
                !PAY_TYPE_MONTHLY.equals(result)) {
            throw bad("Salary type must be HOURLY or MONTHLY");
        }

        return result;
    }

    private BigDecimal validMoney(
            BigDecimal amount,
            String field
    ) {
        if (amount == null) {
            throw bad(field + " is required");
        }

        if (amount.signum() < 0) {
            throw bad(field + " cannot be negative");
        }

        if (amount.compareTo(
                new BigDecimal("9999999999.99")
        ) > 0) {
            throw bad(field + " is too large");
        }

        if (amount.stripTrailingZeros().scale() > 2) {
            throw bad(field + " allows at most 2 decimal places");
        }

        return amount;
    }

    private BigDecimal validDailyHours(BigDecimal dailyHours) {
        BigDecimal result = dailyHours == null
                ? DEFAULT_DAILY_HOURS
                : dailyHours;

        if (result.signum() <= 0 ||
                result.compareTo(new BigDecimal("24")) > 0) {
            throw bad(
                    "Standard daily hours must be greater than 0 and at most 24"
            );
        }

        if (result.stripTrailingZeros().scale() > 2) {
            throw bad("Daily hours allow at most 2 decimal places");
        }

        return result;
    }

    private BigDecimal validOvertimeMultiplier(
            BigDecimal multiplier
    ) {
        BigDecimal result = multiplier == null
                ? DEFAULT_OT_MULTIPLIER
                : multiplier;

        if (result.compareTo(BigDecimal.ONE) < 0) {
            throw bad("Overtime multiplier must be at least 1");
        }

        if (result.compareTo(new BigDecimal("999.99")) > 0) {
            throw bad("Overtime multiplier is too large");
        }

        if (result.stripTrailingZeros().scale() > 2) {
            throw bad(
                    "Overtime multiplier allows at most 2 decimal places"
            );
        }

        return result;
    }
    // ESP32 DEVICE AUTHENTICATION
    private void authenticateDevice(
            String id,
            String suppliedKey
    ) {
        if (!DEVICE_ID.equals(id) || suppliedKey == null) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Unauthorized fingerprint device"
            );
        }

        boolean valid = MessageDigest.isEqual(
                deviceKey.getBytes(StandardCharsets.UTF_8),
                suppliedKey.getBytes(StandardCharsets.UTF_8)
        );

        if (!valid) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid fingerprint device key"
            );
        }
    }

    // FIND EMPLOYEE
    private Map<String, Object> employee(long id) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                """
                SELECT
                    id AS "employeeId",
                    full_name AS "fullName",
                    role AS "role",
                    phone AS "phone",
                    address AS "address",
                    status AS "status",
                    fingerprint_slot AS "fingerprintSlot",
                    removed_at AS "removedAt"
                FROM public.employee
                WHERE id = ?
                """,
                id
        );

        if (rows.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found"
            );
        }

        return rows.get(0);
    }

    private void assertEmployeeNotRemoved(
            Map<String, Object> employee
    ) {
        if (employee.get("removedAt") != null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "This employee has already been removed"
            );
        }
    }

    private void assertNoPendingCommand(long employeeId) {
        Boolean exists = jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1
                    FROM public.fingerprint_device_commands
                    WHERE employee_id = ?
                      AND status IN ('PENDING', 'PROCESSING')
                )
                """,
                Boolean.class,
                employeeId
        );

        if (Boolean.TRUE.equals(exists)) {
            throw bad(
                    "A fingerprint command is already pending for this employee"
            );
        }
    }

    // MANAGER: LIST EMPLOYEES
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @GetMapping("/manager/employees")
    public List<Map<String, Object>> employees() {
        return jdbc.queryForList(
                """
                SELECT
                    id AS "employeeId",
                    full_name AS "fullName",
                    role AS "role",
                    phone AS "phone",
                    address AS "address",
                    status AS "status",
                    fingerprint_slot AS "fingerprintSlot"
                FROM public.employee
                WHERE removed_at IS NULL
                ORDER BY id
                """
        );
    }
    // CREATE EMPLOYEE
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees")
    public Map<String, Object> createEmployee(
            @RequestBody EmployeeRequest request
    ) {
        if (request == null) {
            throw bad("Employee details are required");
        }

        String name = required(
                request.fullName(),
                "Full name",
                150
        );

        String role = required(
                request.role(),
                "Role",
                100
        );

        String phone = optional(request.phone(), 20);
        String address = optional(request.address(), 2000);

        Long id = jdbc.queryForObject(
                """
                INSERT INTO public.employee (
                    full_name,
                    role,
                    phone,
                    address,
                    status,
                    joined_date
                )
                VALUES (?, ?, ?, ?, 'ACTIVE', CURRENT_DATE)
                RETURNING id
                """,
                Long.class,
                name,
                role,
                phone,
                address
        );

        if (id == null) {
            throw new IllegalStateException(
                    "Failed to create employee"
            );
        }

        return Map.of(
                "employeeId", id,
                "message", "Employee created"
        );
    }

    // CREATE EMPLOYEE WITH ACCOUNT AND SALARY
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees/with-account")
    public Map<String, Object> createEmployeeWithAccount(
            @RequestBody EmployeeWithAccountRequest request
    ) {
        if (request == null) {
            throw bad("Employee registration details are required");
        }

        String fullName = required(
                request.fullName(),
                "Full name",
                150
        );

        String role = validEmployeeRole(request.role());
        String phone = optional(request.phone(), 20);
        String address = optional(request.address(), 2000);

        String payType = validPayType(request.payType());

        BigDecimal hourlyRate;
        BigDecimal monthlyBasicSalary;

        if (PAY_TYPE_HOURLY.equals(payType)) {
            hourlyRate = validMoney(
                    request.hourlyRate(),
                    "Hourly rate"
            );
            monthlyBasicSalary = null;
        } else {
            hourlyRate = BigDecimal.ZERO;
            monthlyBasicSalary = validMoney(
                    request.monthlyBasicSalary(),
                    "Monthly basic salary"
            );
        }

        BigDecimal standardDailyHours =
                validDailyHours(request.standardDailyHours());

        BigDecimal overtimeMultiplier =
                validOvertimeMultiplier(request.overtimeMultiplier());

        boolean createLogin =
                Boolean.TRUE.equals(request.createLogin());

        String email = null;
        String passwordHash = null;

        if (createLogin) {
            email = validEmail(request.email());

            String password = validPassword(request.password());

            Boolean emailExists = jdbc.queryForObject(
                    """
                    SELECT EXISTS (
                        SELECT 1
                        FROM public.app_users
                        WHERE LOWER(email) = ?
                    )
                    """,
                    Boolean.class,
                    email
            );

            if (Boolean.TRUE.equals(emailExists)) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "An account already exists with this email. " +
                        "Link the existing account instead of duplicating it."
                );
            }

            passwordHash = passwordEncoder.encode(password);
        }

        Long employeeId = jdbc.queryForObject(
                """
                INSERT INTO public.employee (
                    full_name,
                    role,
                    phone,
                    address,
                    status,
                    joined_date
                )
                VALUES (?, ?, ?, ?, 'ACTIVE', CURRENT_DATE)
                RETURNING id
                """,
                Long.class,
                fullName,
                role,
                phone,
                address
        );

        if (employeeId == null) {
            throw new IllegalStateException(
                    "Failed to create employee record"
            );
        }

        jdbc.update(
                """
                INSERT INTO public.employee_pay_settings (
                    employee_id,
                    pay_type,
                    hourly_rate,
                    monthly_basic_salary,
                    standard_daily_hours,
                    overtime_multiplier,
                    effective_from,
                    updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_DATE, CURRENT_TIMESTAMP)
                """,
                employeeId,
                payType,
                hourlyRate,
                monthlyBasicSalary,
                standardDailyHours,
                overtimeMultiplier
        );

        if (createLogin) {
            try {
                jdbc.update(
                        """
                        INSERT INTO public.app_users (
                            employee_id,
                            full_name,
                            email,
                            password,
                            role,
                            enabled,
                            must_change_password,
                            created_at,
                            updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, TRUE, TRUE,
                                CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                        """,
                        employeeId,
                        fullName,
                        email,
                        passwordHash,
                        EMPLOYEE_LOGIN_ROLE
                );

            } catch (DuplicateKeyException ex) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Employee login email or account already exists",
                        ex
                );
            }
        }

        return Map.of(
                "employeeId", employeeId,
                "loginCreated", createLogin,
                "message", "Employee registered successfully"
        );
    }
    // REQUEST FINGERPRINT ENROLLMENT
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees/{id}/enroll")
    public Map<String, Object> requestEnrollment(
            @PathVariable long id,
            @RequestBody EnrollRequest request
    ) {
        int slot = validSlot(
                request == null ? null : request.fingerprintSlot()
        );

        Map<String, Object> row = employee(id);
        assertEmployeeNotRemoved(row);

        if (!"ACTIVE".equals(row.get("status"))) {
            throw bad("Employee must be active");
        }

        if (row.get("fingerprintSlot") != null) {
            throw bad("Employee already has a fingerprint");
        }

        assertNoPendingCommand(id);

        Boolean occupied = jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1
                    FROM public.employee
                    WHERE fingerprint_slot = ?
                )
                """,
                Boolean.class,
                slot
        );

        if (Boolean.TRUE.equals(occupied)) {
            throw bad("Fingerprint slot is already assigned");
        }

        Boolean reserved = jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1
                    FROM public.fingerprint_device_commands
                    WHERE fingerprint_slot = ?
                      AND status IN ('PENDING', 'PROCESSING')
                )
                """,
                Boolean.class,
                slot
        );

        if (Boolean.TRUE.equals(reserved)) {
            throw bad("Fingerprint slot is already reserved");
        }

        Long commandId = jdbc.queryForObject(
                """
                INSERT INTO public.fingerprint_device_commands (
                    employee_id,
                    fingerprint_slot,
                    command_type
                )
                VALUES (?, ?, 'ENROLL')
                RETURNING id
                """,
                Long.class,
                id,
                slot
        );

        if (commandId == null) {
            throw new IllegalStateException(
                    "Failed to queue fingerprint enrollment"
            );
        }

        return Map.of(
                "commandId", commandId,
                "message", "Enrollment queued"
        );
    }
    // REMOVE FINGERPRINT ONLY
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees/{id}/remove-fingerprint")
    public Map<String, Object> removeFingerprint(
            @PathVariable long id
    ) {
        Map<String, Object> row = employee(id);
        assertEmployeeNotRemoved(row);

        Object slotValue = row.get("fingerprintSlot");

        if (slotValue == null) {
            throw bad("Employee has no assigned fingerprint");
        }

        assertNoPendingCommand(id);

        int slot = ((Number) slotValue).intValue();

        Long commandId = jdbc.queryForObject(
                """
                INSERT INTO public.fingerprint_device_commands (
                    employee_id,
                    fingerprint_slot,
                    command_type
                )
                VALUES (?, ?, 'DELETE')
                RETURNING id
                """,
                Long.class,
                id,
                slot
        );

        if (commandId == null) {
            throw new IllegalStateException(
                    "Failed to queue fingerprint deletion"
            );
        }

        return Map.of(
                "commandId", commandId,
                "message", "Fingerprint deletion queued"
        );
    }
    // REMOVE EMPLOYEE FROM THE FACTORY
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @DeleteMapping("/manager/employees/{id}")
    public Map<String, Object> removeEmployee(
            @PathVariable long id
    ) {
        return performEmployeeRemoval(id);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees/{id}/remove")
    public Map<String, Object> removeEmployeePost(
            @PathVariable long id
    ) {
        return performEmployeeRemoval(id);
    }

    private Map<String, Object> performEmployeeRemoval(long id) {

        List<Map<String, Object>> rows = jdbc.queryForList(
                """
                SELECT
                    id,
                    status,
                    fingerprint_slot,
                    removed_at
                FROM public.employee
                WHERE id = ?
                FOR UPDATE
                """,
                id
        );

        if (rows.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found"
            );
        }

        Map<String, Object> row = rows.get(0);

        if (row.get("removed_at") != null) {
            throw bad("Employee has already been removed");
        }

        assertNoPendingCommand(id);

        Object slotValue = row.get("fingerprint_slot");

        int updated = jdbc.update(
                """
                UPDATE public.employee
                SET
                    status = 'INACTIVE',
                    removed_at = CURRENT_TIMESTAMP
                WHERE id = ?
                  AND removed_at IS NULL
                """,
                id
        );

        if (updated != 1) {
            throw bad("Unable to remove this employee");
        }

        jdbc.update(
                """
                UPDATE public.app_users
                SET
                    enabled = FALSE,
                    updated_at = CURRENT_TIMESTAMP
                WHERE employee_id = ?
                """,
                id
        );

        boolean fingerprintDeletionQueued = false;
        Long commandId = null;

        if (slotValue != null) {
            int slot = ((Number) slotValue).intValue();

            commandId = jdbc.queryForObject(
                    """
                    INSERT INTO public.fingerprint_device_commands (
                        employee_id,
                        fingerprint_slot,
                        command_type
                    )
                    VALUES (?, ?, 'DELETE')
                    RETURNING id
                    """,
                    Long.class,
                    id,
                    slot
            );

            fingerprintDeletionQueued = commandId != null;
        }

        Map<String, Object> response = new HashMap<>();

        response.put("employeeId", id);
        response.put("message", "Employee removed successfully");
        response.put("fingerprintDeletionQueued",
                fingerprintDeletionQueued);

        if (commandId != null) {
            response.put("commandId", commandId);
        }

        response.put("historyPreserved", true);

        return response;
    }

    // EXISTING: DEACTIVATE EMPLOYEE
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @PostMapping("/manager/employees/{id}/deactivate")
    public Map<String, Object> deactivateEmployee(
            @PathVariable long id
    ) {
        Map<String, Object> row = employee(id);
        assertEmployeeNotRemoved(row);

        assertNoPendingCommand(id);

        jdbc.update(
                """
                UPDATE public.employee
                SET status = 'INACTIVE'
                WHERE id = ?
                """,
                id
        );

        jdbc.update(
                """
                UPDATE public.app_users
                SET
                    enabled = FALSE,
                    updated_at = CURRENT_TIMESTAMP
                WHERE employee_id = ?
                """,
                id
        );

        if (row.get("fingerprintSlot") != null) {
            jdbc.update(
                    """
                    INSERT INTO public.fingerprint_device_commands (
                        employee_id,
                        fingerprint_slot,
                        command_type
                    )
                    VALUES (?, ?, 'DELETE')
                    """,
                    id,
                    ((Number) row.get("fingerprintSlot")).intValue()
            );
        }

        return Map.of(
                "message", "Employee deactivated"
        );
    }

    // FINGERPRINT COMMAND HISTORY
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @GetMapping("/manager/commands")
    public List<Map<String, Object>> commands() {
        return jdbc.queryForList(
                """
                SELECT
                    c.id AS "commandId",
                    c.employee_id AS "employeeId",
                    e.full_name AS "employeeName",
                    c.fingerprint_slot AS "fingerprintSlot",
                    c.command_type AS "commandType",
                    c.status AS "status",
                    c.message AS "message",
                    c.requested_at AS "requestedAt"
                FROM public.fingerprint_device_commands c
                JOIN public.employee e
                    ON e.id = c.employee_id
                ORDER BY c.id DESC
                LIMIT 30
                """
        );
    }

    // RECENT FINGERPRINT SCANS
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @GetMapping("/manager/recent-scans")
    public List<Map<String, Object>> recentScans() {
        return jdbc.queryForList(
                """
                SELECT
                    s.id AS "scanId",
                    s.employee_id AS "employeeId",
                    e.full_name AS "employeeName",
                    e.role AS "employeeRole",
                    s.fingerprint_slot AS "fingerprintSlot",
                    s.action AS "action",
                    s.scanned_at AS "scannedAt",
                    s.attendance_id AS "attendanceId"
                FROM public.fingerprint_scan_events s
                JOIN public.employee e
                    ON e.id = s.employee_id
                ORDER BY s.id DESC
                LIMIT 30
                """
        );
    }

    // NEW: OUTLET MANAGER SHIFT RECORDS
    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @GetMapping("/manager/outlet-shifts")
    public List<Map<String, Object>> getOutletManagerShifts() {

        return jdbc.queryForList(
                """
                SELECT
                    s.id AS "shiftId",

                    s.manager_user_id AS "managerUserId",

                    u.employee_id AS "employeeId",

                    u.email AS "managerEmail",

                    COALESCE(
                        NULLIF(TRIM(e.full_name), ''),
                        NULLIF(TRIM(u.full_name), ''),
                        NULLIF(TRIM(u.email), ''),
                        'Outlet Manager'
                    ) AS "managerName",

                    COALESCE(
                        NULLIF(TRIM(e.full_name), ''),
                        NULLIF(TRIM(u.full_name), ''),
                        NULLIF(TRIM(u.email), ''),
                        'Outlet Manager'
                    ) AS "employeeName",

                    'Outlet Manager' AS "employeeRole",

                    s.outlet_id AS "outletId",

                    COALESCE(
                        NULLIF(TRIM(o.outlet_name), ''),
                        'Outlet'
                    ) AS "outletName",

                    s.shift_date AS "shiftDate",

                    s.started_at AS "startedAt",

                    s.ended_at AS "endedAt",

                    s.started_at AS "checkInTime",

                    s.ended_at AS "checkOutTime",

                    CASE
                        WHEN s.ended_at IS NULL THEN
                            GREATEST(
                                0,
                                FLOOR(
                                    EXTRACT(
                                        EPOCH FROM (
                                            CURRENT_TIMESTAMP
                                            - s.started_at
                                        )
                                    )
                                )::BIGINT
                            )
                        ELSE
                            GREATEST(
                                0,
                                FLOOR(
                                    EXTRACT(
                                        EPOCH FROM (
                                            s.ended_at
                                            - s.started_at
                                        )
                                    )
                                )::BIGINT
                            )
                    END AS "workSeconds",

                    CASE
                        WHEN s.ended_at IS NULL THEN
                            GREATEST(
                                0,
                                FLOOR(
                                    EXTRACT(
                                        EPOCH FROM (
                                            CURRENT_TIMESTAMP
                                            - s.started_at
                                        )
                                    ) / 60
                                )::BIGINT
                            )
                        ELSE
                            GREATEST(
                                0,
                                FLOOR(
                                    EXTRACT(
                                        EPOCH FROM (
                                            s.ended_at
                                            - s.started_at
                                        )
                                    ) / 60
                                )::BIGINT
                            )
                    END AS "workMinutes",

                    s.status AS "status",

                    CASE
                        WHEN s.status = 'ACTIVE'
                             AND s.ended_at IS NULL
                            THEN TRUE
                        ELSE FALSE
                    END AS "active",

                    CASE
                        WHEN s.ended_at IS NULL
                            THEN 'CHECKED_IN'
                        ELSE 'CHECKED_OUT'
                    END AS "attendanceStatus",

                    NULL::INTEGER AS "fingerprintSlot",

                    'OUTLET_SHIFT' AS "attendanceSource"

                FROM public.outlet_manager_shifts s

                JOIN public.app_users u
                    ON u.id = s.manager_user_id

                LEFT JOIN public.employee e
                    ON e.id = u.employee_id

                LEFT JOIN public.outlet_pos_locations o
                    ON o.id = s.outlet_id

                ORDER BY
                    CASE
                        WHEN s.status = 'ACTIVE'
                             AND s.ended_at IS NULL
                            THEN 0
                        ELSE 1
                    END,
                    s.started_at DESC,
                    s.id DESC
                """
        );
    }
    // EMPLOYEE ATTENDANCE REGISTER
    @PreAuthorize("hasAnyRole('ADMIN','FACTORY_MANAGER')")
    @GetMapping("/manager/attendance")
    public List<Map<String, Object>> attendanceRegister() {

        return jdbc.queryForList(
                """
                SELECT
                    attendance_records."attendanceId",
                    attendance_records."employeeId",
                    attendance_records."employeeName",
                    attendance_records."employeeRole",
                    attendance_records."fingerprintSlot",
                    attendance_records."checkInTime",
                    attendance_records."checkOutTime",
                    attendance_records."workMinutes",
                    attendance_records."attendanceStatus"

                FROM (

                    -- =====================================
                    -- FINGERPRINT EMPLOYEE ATTENDANCE
                    -- =====================================

                    SELECT
                        a.id AS "attendanceId",
                        a.employee_id AS "employeeId",
                        e.full_name AS "employeeName",
                        e.role AS "employeeRole",
                        e.fingerprint_slot AS "fingerprintSlot",
                        a.check_in_time AS "checkInTime",
                        a.check_out_time AS "checkOutTime",

                        CASE
                            WHEN a.check_out_time IS NULL THEN NULL
                            ELSE GREATEST(
                                0,
                                FLOOR(
                                    EXTRACT(
                                        EPOCH FROM (
                                            a.check_out_time
                                            - a.check_in_time
                                        )
                                    ) / 60
                                )::BIGINT
                            )
                        END AS "workMinutes",

                        CASE
                            WHEN a.check_out_time IS NULL
                                THEN 'CHECKED_IN'
                            ELSE 'CHECKED_OUT'
                        END AS "attendanceStatus"

                    FROM public.attendance a
                    JOIN public.employee e
                        ON e.id = a.employee_id

                    UNION ALL

                    -- =====================================
                    -- OUTLET MANAGER SHIFT ATTENDANCE
                    -- =====================================

                    SELECT
                        s.id AS "attendanceId",

                        u.employee_id AS "employeeId",

                        COALESCE(
                            e.full_name,
                            u.full_name
                        ) AS "employeeName",

                        'Outlet Manager' AS "employeeRole",

                        NULL::INTEGER AS "fingerprintSlot",

                        s.started_at AS "checkInTime",

                        s.ended_at AS "checkOutTime",

                        CASE
                            WHEN s.ended_at IS NULL THEN
                                GREATEST(
                                    0,
                                    FLOOR(
                                        EXTRACT(
                                            EPOCH FROM (
                                                CURRENT_TIMESTAMP
                                                - s.started_at
                                            )
                                        ) / 60
                                    )::BIGINT
                                )
                            ELSE
                                GREATEST(
                                    0,
                                    FLOOR(
                                        EXTRACT(
                                            EPOCH FROM (
                                                s.ended_at
                                                - s.started_at
                                            )
                                        ) / 60
                                    )::BIGINT
                                )
                        END AS "workMinutes",

                        CASE
                            WHEN s.ended_at IS NULL
                                THEN 'CHECKED_IN'
                            ELSE 'CHECKED_OUT'
                        END AS "attendanceStatus"

                    FROM public.outlet_manager_shifts s

                    JOIN public.app_users u
                        ON u.id = s.manager_user_id

                    LEFT JOIN public.employee e
                        ON e.id = u.employee_id

                ) AS attendance_records

                ORDER BY
                    attendance_records."checkInTime" DESC,
                    attendance_records."attendanceId" DESC

                LIMIT 100
                """
        );
    }

    // ESP32: GET NEXT PENDING COMMAND
    @Transactional
    @GetMapping("/device/commands/next")
    public Map<String, Object> nextCommand(
            @RequestHeader("X-Device-Id") String deviceId,
            @RequestHeader("X-Device-Key") String key
    ) {
        authenticateDevice(deviceId, key);

        List<Map<String, Object>> commands = jdbc.queryForList(
                """
                WITH next_command AS (
                    SELECT id
                    FROM public.fingerprint_device_commands
                    WHERE status = 'PENDING'
                    ORDER BY id
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                )

                UPDATE public.fingerprint_device_commands c
                SET
                    status = 'PROCESSING',
                    started_at = CURRENT_TIMESTAMP
                FROM next_command n
                WHERE c.id = n.id

                RETURNING
                    c.id AS "commandId",
                    c.fingerprint_slot AS "fingerprintSlot",
                    c.command_type AS "commandType"
                """
        );

        if (commands.isEmpty()) {
            return Map.of("available", false);
        }

        Map<String, Object> response =
                new HashMap<>(commands.get(0));

        response.put("available", true);

        return response;
    }

    // ESP32: REPORT COMMAND RESULT
    @Transactional
    @PostMapping("/device/commands/{id}/result")
    public Map<String, Object> commandResult(
            @RequestHeader("X-Device-Id") String deviceId,
            @RequestHeader("X-Device-Key") String key,
            @PathVariable long id,
            @RequestBody CommandResult result
    ) {
        authenticateDevice(deviceId, key);

        List<Map<String, Object>> rows = jdbc.queryForList(
                """
                SELECT *
                FROM public.fingerprint_device_commands
                WHERE id = ?
                FOR UPDATE
                """,
                id
        );

        if (rows.isEmpty()) {
            throw bad("Command not found");
        }

        Map<String, Object> command = rows.get(0);

        String status = String.valueOf(command.get("status"));

        if ("SUCCESS".equals(status) &&
                result != null &&
                Boolean.TRUE.equals(result.success())) {
            return Map.of(
                    "acknowledged", true,
                    "commandId", id
            );
        }

        if ("FAILED".equals(status) &&
                result != null &&
                Boolean.FALSE.equals(result.success())) {
            return Map.of(
                    "acknowledged", true,
                    "commandId", id
            );
        }

        if (!"PROCESSING".equals(status)) {
            throw bad("Command is not processing");
        }

        long employeeId = ((Number) command.get(
                "employee_id"
        )).longValue();

        int slot = ((Number) command.get(
                "fingerprint_slot"
        )).intValue();

        boolean success = result != null &&
                Boolean.TRUE.equals(result.success());

        String commandType = String.valueOf(
                command.get("command_type")
        );

        // Successful enrollment.

        if (success && "ENROLL".equals(commandType)) {
            int changed = jdbc.update(
                    """
                    UPDATE public.employee
                    SET fingerprint_slot = ?
                    WHERE id = ?
                      AND status = 'ACTIVE'
                      AND removed_at IS NULL
                      AND fingerprint_slot IS NULL
                    """,
                    slot,
                    employeeId
            );

            if (changed != 1) {
                throw bad(
                        "Employee is no longer eligible for enrollment"
                );
            }
        }

        // Successful fingerprint deletion.
        if (success && "DELETE".equals(commandType)) {
            jdbc.update(
                    """
                    UPDATE public.employee
                    SET fingerprint_slot = NULL
                    WHERE id = ?
                      AND fingerprint_slot = ?
                    """,
                    employeeId,
                    slot
            );
        }

        String resultMessage = result == null
                ? null
                : result.message();

        if (resultMessage != null &&
                resultMessage.length() > 2000) {
            resultMessage = resultMessage.substring(0, 2000);
        }

        jdbc.update(
                """
                UPDATE public.fingerprint_device_commands
                SET
                    status = ?,
                    message = ?,
                    completed_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                success ? "SUCCESS" : "FAILED",
                resultMessage,
                id
        );

        return Map.of(
                "acknowledged", true,
                "commandId", id
        );
    }

    // ESP32: RECORD EMPLOYEE ATTENDANCE
    @Transactional
    @PostMapping("/device/scans")
    public Map<String, Object> scan(
            @RequestHeader("X-Device-Id") String deviceId,
            @RequestHeader("X-Device-Key") String key,
            @RequestBody ScanRequest request
    ) {
        authenticateDevice(deviceId, key);

        int slot = validSlot(
                request == null ? null : request.fingerprintSlot()
        );

        List<Map<String, Object>> employees = jdbc.queryForList(
                """
                SELECT
                    id AS employee_id,
                    full_name
                FROM public.employee
                WHERE fingerprint_slot = ?
                  AND status = 'ACTIVE'
                  AND removed_at IS NULL
                FOR UPDATE
                """,
                slot
        );

        if (employees.isEmpty()) {
            return Map.of(
                    "accepted", false,
                    "message",
                    "Fingerprint not assigned to active employee"
            );
        }

        Map<String, Object> emp = employees.get(0);

        long employeeId = ((Number) emp.get(
                "employee_id"
        )).longValue();

        String employeeName = String.valueOf(
                emp.get("full_name")
        );

        Boolean recentlyScanned = jdbc.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1
                    FROM public.fingerprint_scan_events
                    WHERE employee_id = ?
                      AND scanned_at >
                          CURRENT_TIMESTAMP - INTERVAL '90 seconds'
                )
                """,
                Boolean.class,
                employeeId
        );

        if (Boolean.TRUE.equals(recentlyScanned)) {
            return Map.of(
                    "accepted", true,
                    "employeeId", employeeId,
                    "employeeName", employeeName,
                    "action", "ALREADY_RECORDED"
            );
        }

        LocalDateTime now = LocalDateTime.now(FACTORY_ZONE);

        List<Map<String, Object>> openAttendance =
                jdbc.queryForList(
                        """
                        SELECT
                            id AS attendance_id,
                            check_in_time
                        FROM public.attendance
                        WHERE employee_id = ?
                          AND check_out_time IS NULL
                        ORDER BY check_in_time DESC
                        LIMIT 1
                        """,
                        employeeId
                );

        String action;
        long attendanceId;

        if (openAttendance.isEmpty()) {
            Long newAttendanceId = jdbc.queryForObject(
                    """
                    INSERT INTO public.attendance (
                        employee_id,
                        check_in_time
                    )
                    VALUES (?, ?)
                    RETURNING id
                    """,
                    Long.class,
                    employeeId,
                    Timestamp.valueOf(now)
            );

            if (newAttendanceId == null) {
                throw new IllegalStateException(
                        "Failed to create attendance record"
                );
            }

            attendanceId = newAttendanceId;
            action = "CHECK_IN";

        } else {
            Map<String, Object> open = openAttendance.get(0);

            attendanceId = ((Number) open.get(
                    "attendance_id"
            )).longValue();

            Timestamp checkIn = (Timestamp) open.get(
                    "check_in_time"
            );

            long elapsedMinutes = Duration.between(
                    checkIn.toLocalDateTime(),
                    now
            ).toMinutes();

            if (elapsedMinutes < MIN_CHECKOUT_MINUTES) {
                action = "ALREADY_RECORDED";

            } else {
                int updated = jdbc.update(
                        """
                        UPDATE public.attendance
                        SET check_out_time = ?
                        WHERE id = ?
                          AND check_out_time IS NULL
                        """,
                        Timestamp.valueOf(now),
                        attendanceId
                );

                action = updated == 1
                        ? "CHECK_OUT"
                        : "ALREADY_RECORDED";
            }
        }

        jdbc.update(
                """
                INSERT INTO public.fingerprint_scan_events (
                    employee_id,
                    fingerprint_slot,
                    attendance_id,
                    action
                )
                VALUES (?, ?, ?, ?)
                """,
                employeeId,
                slot,
                attendanceId,
                action
        );

        return Map.of(
                "accepted", true,
                "employeeId", employeeId,
                "employeeName", employeeName,
                "action", action
        );
    }
}
