package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EmployeePayrollService {

    // =====================================================
    // EXISTING DEPENDENCIES
    // =====================================================

    private final JdbcTemplate jdbc;

    private final PayrollCalculationService
            payrollCalculationService;

    // =====================================================
    // PAYROLL SETTINGS
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    private static final BigDecimal ZERO =
            BigDecimal.ZERO;

    private static final BigDecimal SECONDS_PER_HOUR =
            new BigDecimal("3600");

    private static final String PAY_TYPE_HOURLY =
            "HOURLY";

    private static final String PAY_TYPE_MONTHLY =
            "MONTHLY";

    private static final String OUTLET_MANAGER_ROLE =
            "OUTLET_MANAGER";

    // =====================================================
    // EXISTING FACTORY WORKING SCHEDULE
    //
    // Regular working period:
    // 08:00 AM - 05:00 PM
    //
    // Overtime working period:
    // 05:00 PM - midnight
    //
    // Regular working hours are capped at the employee's
    // registered standard daily working hours.
    //
    // Early arrival does not generate overtime.
    //
    // Existing working schedule preserved.
    // =====================================================

    @Value("${payroll.work-start-time:08:00}")
    private String configuredWorkStartTime = "08:00";

    @Value("${payroll.work-end-time:17:00}")
    private String configuredWorkEndTime = "17:00";

    // =====================================================
    // EXISTING MONTHLY STANDARD WORKING DAYS
    //
    // Used only for legacy multiplier-based calculations.
    // =====================================================

    private final BigDecimal monthlyStandardDays;

    // =====================================================
    // EXISTING LUNCH CONFIGURATION
    // =====================================================

    private final boolean lunchEpfEligible;

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public EmployeePayrollService(

            JdbcTemplate jdbc,

            PayrollCalculationService payrollCalculationService,

            @Value("${payroll.monthly-standard-days:26}")
            BigDecimal monthlyStandardDays,

            @Value("${payroll.lunch-epf-eligible:true}")
            boolean lunchEpfEligible

    ) {

        this.jdbc = jdbc;

        this.payrollCalculationService =
                payrollCalculationService;

        if (
                monthlyStandardDays == null ||
                monthlyStandardDays.signum() <= 0
        ) {

            throw new IllegalArgumentException(
                    "payroll.monthly-standard-days " +
                    "must be greater than zero"
            );
        }

        this.monthlyStandardDays =
                monthlyStandardDays;

        this.lunchEpfEligible =
                lunchEpfEligible;
    }

    // =====================================================
    // EXISTING COMMON HELPERS
    // =====================================================

    private BigDecimal decimal(Object value) {

        if (value == null) {

            return ZERO;
        }

        if (value instanceof BigDecimal bd) {

            return bd;
        }

        return new BigDecimal(
                value.toString()
        );
    }

    private BigDecimal money(BigDecimal amount) {

        return (
                amount == null
                        ? ZERO
                        : amount
        ).setScale(
                2,
                RoundingMode.HALF_UP
        );
    }

    private BigDecimal nonNegative(

            BigDecimal value,

            String name

    ) {

        if (
                value == null ||
                value.signum() < 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    name + " must be zero or greater"
            );
        }

        return value;
    }

    // =====================================================
    // REQUIRED SALARY SETTINGS VALIDATION
    // =====================================================

    private BigDecimal requiredSalaryAmount(

            Object value,

            String field

    ) {

        if (value == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    field + " has not been configured"
            );
        }

        return nonNegative(
                decimal(value),
                field
        );
    }

    // =====================================================
    // CONVERT ACTUAL WORKED SECONDS INTO HOURS
    //
    // Display hours are rounded to four decimal places.
    // Actual payment calculations retain exact seconds.
    // =====================================================

    private BigDecimal secondsToHours(
            BigDecimal seconds
    ) {

        return seconds.divide(

                SECONDS_PER_HOUR,

                4,

                RoundingMode.HALF_UP
        );
    }

    // =====================================================
    // CALCULATE PAYMENT FROM ACTUAL WORKED SECONDS
    //
    // Payment = worked seconds x hourly rate / 3600
    // =====================================================

    private BigDecimal calculatePaymentFromSeconds(

            BigDecimal workedSeconds,

            BigDecimal hourlyRate

    ) {

        nonNegative(
                workedSeconds,
                "Worked seconds"
        );

        nonNegative(
                hourlyRate,
                "Hourly payment rate"
        );

        return workedSeconds
                .multiply(hourlyRate)
                .divide(

                        SECONDS_PER_HOUR,

                        2,

                        RoundingMode.HALF_UP
                );
    }

    // =====================================================
    // EXISTING WORKING SCHEDULE
    // =====================================================

    private record WorkingSchedule(

            LocalTime startTime,

            LocalTime overtimeStartTime

    ) {}

    private WorkingSchedule getWorkingSchedule() {

        try {

            LocalTime startTime =
                    LocalTime.parse(
                            configuredWorkStartTime.trim()
                    );

            LocalTime overtimeStartTime =
                    LocalTime.parse(
                            configuredWorkEndTime.trim()
                    );

            if (
                    !overtimeStartTime.isAfter(
                            startTime
                    )
            ) {

                throw new IllegalArgumentException(
                        "Factory closing time must be after opening time"
                );
            }

            return new WorkingSchedule(

                    startTime,

                    overtimeStartTime
            );

        } catch (RuntimeException ex) {

            throw new IllegalStateException(
                    "Invalid factory payroll working schedule. " +
                    "Check payroll.work-start-time and " +
                    "payroll.work-end-time.",
                    ex
            );
        }
    }

    // =====================================================
    // UPDATED: NORMALIZE EMPLOYEE ROLE
    //
    // Compatible with ManagerPayrollController.java.
    //
    // Supported examples:
    //
    // Outlet Manager
    // OUTLET_MANAGER
    // outlet manager
    // Outlet   Manager
    //
    // All normalize to OUTLET_MANAGER.
    // =====================================================

    private String normalizeEmployeeRole(
            Object role
    ) {

        if (role == null) {

            return "";
        }

        return role.toString()
                .replaceAll("\\s+", " ")
                .trim()
                .replace(' ', '_')
                .toUpperCase(Locale.ROOT);
    }

    // =====================================================
    // IDENTIFY OUTLET MANAGER EMPLOYEE
    // =====================================================

    private boolean isOutletManager(
            Map<String, Object> employee
    ) {

        return OUTLET_MANAGER_ROLE.equals(
                normalizeEmployeeRole(
                        employee.get("employeeRole")
                )
        );
    }

    // =====================================================
    // EXISTING MONTH PARSER
    //
    // Uses Asia/Colombo if no month is supplied.
    // =====================================================

    public YearMonth parseMonth(String month) {

        if (
                month == null ||
                month.isBlank()
        ) {

            return YearMonth.now(
                    FACTORY_ZONE
            );
        }

        try {

            return YearMonth.parse(
                    month.trim()
            );

        } catch (RuntimeException ex) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Month must be in YYYY-MM format"
            );
        }
    }

    // =====================================================
    // UPDATED: FIND EMPLOYEE ID USING LOGGED-IN EMAIL
    //
    // Supports the existing employee association
    // for all authorized employee account roles,
    // including OUTLET_MANAGER.
    //
    // No fingerprint slot is required.
    //
    // Only active, non-archived employees with
    // enabled login accounts can retrieve payslips.
    // =====================================================

    @Transactional(readOnly = true)
    public long getEmployeeIdByEmail(
            String email
    ) {

        if (
                email == null ||
                email.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Employee login is required"
            );
        }

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            e.id AS "employeeId"

                        FROM public.app_users u

                        JOIN public.employee e
                          ON e.id = u.employee_id

                        WHERE LOWER(u.email) = LOWER(?)

                          AND u.enabled = TRUE

                          AND UPPER(
                              TRIM(e.status::TEXT)
                          ) = 'ACTIVE'

                          AND e.removed_at IS NULL

                        LIMIT 1
                        """,

                        email.trim()
                );

        if (rows.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No active employee record is linked " +
                    "to this account"
            );
        }

        return ((Number) rows.get(0)
                .get("employeeId")).longValue();
    }

    // =====================================================
    // UPDATED: FIND EMPLOYEE
    //
    // Includes Outlet Managers even when their
    // fingerprint_slot is NULL.
    //
    // Employees must be active and non-archived.
    //
    // Matches ManagerPayrollController.java.
    // =====================================================

    private Map<String, Object> findEmployee(
            long employeeId
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            id AS "employeeId",

                            full_name AS "fullName",

                            role AS "employeeRole",

                            status AS "status",

                            removed_at AS "removedAt"

                        FROM public.employee

                        WHERE id = ?
                        """,

                        employeeId
                );

        if (rows.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Employee not found"
            );
        }

        Map<String, Object> employee =
                rows.get(0);

        String status =
                String.valueOf(
                        employee.get("status")
                );

        if (
                !"ACTIVE".equalsIgnoreCase(
                        status.trim()
                )
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll cannot be generated for " +
                    "an inactive employee"
            );
        }

        // =============================================
        // PREVENT NEW PAYROLL FOR ARCHIVED EMPLOYEES
        //
        // Existing historical payroll is preserved.
        // =============================================

        if (
                employee.get("removedAt") != null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll cannot be generated for " +
                    "an archived employee"
            );
        }

        return employee;
    }

    // =====================================================
    // GET EMPLOYEE SALARY SETTINGS
    //
    // Supports both HOURLY and MONTHLY salary types.
    //
    // Outlet Managers use MONTHLY.
    //
    // Fixed overtime_hourly_rate receives priority
    // over the legacy overtime_multiplier.
    // =====================================================

    private Map<String, Object> getPaySettings(

            long employeeId,

            YearMonth month

    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            pay_type AS "payType",

                            hourly_rate AS "hourlyRate",

                            monthly_basic_salary
                                AS "monthlyBasicSalary",

                            standard_daily_hours
                                AS "standardDailyHours",

                            overtime_multiplier
                                AS "overtimeMultiplier",

                            overtime_hourly_rate
                                AS "overtimeHourlyRate"

                        FROM public.employee_pay_settings

                        WHERE employee_id = ?

                          AND effective_from <= ?

                        ORDER BY effective_from DESC

                        LIMIT 1
                        """,

                        employeeId,

                        Date.valueOf(
                                month.atEndOfMonth()
                        )
                );

        if (rows.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Salary settings have not been " +
                    "configured for this employee " +
                    "for the selected payroll month"
            );
        }

        return rows.get(0);
    }

    // =====================================================
    // VALIDATE STANDARD DAILY WORKING HOURS
    // =====================================================

    private BigDecimal validateStandardDailyHours(
            BigDecimal standardDailyHours
    ) {

        if (
                standardDailyHours == null ||

                standardDailyHours.signum() <= 0 ||

                standardDailyHours.compareTo(
                        new BigDecimal("24")
                ) > 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Standard daily hours must be greater " +
                    "than zero and at most 24"
            );
        }

        return standardDailyHours;
    }

    // =====================================================
    // FIND REGISTERED FIXED OVERTIME HOURLY RATE
    //
    // NULL: legacy overtime multiplier configuration.
    //
    // 0: explicitly configured zero overtime rate.
    //
    // Positive value: fixed hourly overtime payment.
    // =====================================================

    private BigDecimal getFixedOvertimeHourlyRate(
            Map<String, Object> settings
    ) {

        Object savedRate =
                settings.get("overtimeHourlyRate");

        if (savedRate == null) {

            return null;
        }

        return nonNegative(

                decimal(savedRate),

                "Overtime hourly rate"
        );
    }

    // =====================================================
    // LEGACY OVERTIME MULTIPLIER VALIDATION
    // =====================================================

    private BigDecimal getLegacyOvertimeMultiplier(
            Map<String, Object> settings
    ) {

        Object savedMultiplier =
                settings.get("overtimeMultiplier");

        if (savedMultiplier == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Overtime salary settings have not " +
                    "been configured"
            );
        }

        BigDecimal multiplier =
                decimal(savedMultiplier);

        if (
                multiplier.compareTo(
                        BigDecimal.ONE
                ) < 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid legacy overtime multiplier"
            );
        }

        return multiplier;
    }

    // =====================================================
    // RESOLVE ACTUAL OVERTIME HOURLY RATE
    //
    // FIXED RATE:
    // Use overtime_hourly_rate directly.
    //
    // LEGACY HOURLY:
    // Regular hourly rate x multiplier.
    //
    // LEGACY MONTHLY:
    // Monthly salary / standard monthly hours
    // x multiplier.
    //
    // Existing legacy calculations preserved.
    // =====================================================

    private BigDecimal resolveOvertimeHourlyRate(

            Map<String, Object> settings,

            String payType,

            BigDecimal hourlyRate,

            BigDecimal monthlyBasicSalary,

            BigDecimal standardDailyHours

    ) {

        BigDecimal fixedRate =
                getFixedOvertimeHourlyRate(
                        settings
                );

        if (fixedRate != null) {

            return fixedRate;
        }

        BigDecimal multiplier =
                getLegacyOvertimeMultiplier(
                        settings
                );

        if (PAY_TYPE_HOURLY.equals(payType)) {

            return hourlyRate.multiply(
                    multiplier
            );
        }

        if (PAY_TYPE_MONTHLY.equals(payType)) {

            BigDecimal monthlyStandardHours =
                    standardDailyHours.multiply(
                            monthlyStandardDays
                    );

            BigDecimal equivalentHourlyRate =
                    monthlyBasicSalary.divide(

                            monthlyStandardHours,

                            8,

                            RoundingMode.HALF_UP
                    );

            return equivalentHourlyRate.multiply(
                    multiplier
            );
        }

        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Unsupported pay type: " + payType
        );
    }

    // =====================================================
    // UPDATED: FIND LINKED OUTLET MANAGER USER ID
    //
    // IMPORTANT DATABASE RELATIONSHIP:
    //
    // employee.id
    //       |
    // app_users.employee_id
    //       |
    // app_users.id
    //       |
    // outlet_manager_shifts.manager_user_id
    //
    // Example from the current database:
    //
    // Employee ID: 14
    // User ID: 5
    //
    // These example IDs are NOT hardcoded.
    //
    // Role normalization matches the updated
    // ManagerPayrollController.java.
    //
    // Exactly one matching account is required.
    //
    // Historical disabled accounts are not excluded
    // because their existing shift history may be
    // needed for payroll.
    // =====================================================

    private long findOutletManagerUserId(
            long employeeId
    ) {

        List<Long> accounts =
                jdbc.queryForList(
                        """
                        SELECT id

                        FROM public.app_users

                        WHERE employee_id = ?

                          AND UPPER(
                              REPLACE(
                                  TRIM(
                                      REGEXP_REPLACE(
                                          COALESCE(
                                              role::TEXT,
                                              ''
                                          ),
                                          '[[:space:]]+',
                                          ' ',
                                          'g'
                                      )
                                  ),
                                  ' ',
                                  '_'
                              )
                          ) = 'OUTLET_MANAGER'

                        ORDER BY id
                        """,

                        Long.class,

                        employeeId
                );

        if (accounts.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Outlet Manager employee ID " +
                    employeeId +
                    " is not linked to an Outlet Manager " +
                    "login account. Verify app_users.employee_id " +
                    "before calculating payroll."
            );
        }

        if (accounts.size() != 1) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Multiple Outlet Manager accounts are linked " +
                    "to employee ID " +
                    employeeId +
                    ". Verify the correct account association."
            );
        }

        return accounts.get(0);
    }

    // =====================================================
    // COMMON COMPLETED WORK INTERVAL
    //
    // Factory attendance and Outlet Manager shifts
    // use the same internal representation.
    //
    // All timestamps are interpreted in Asia/Colombo.
    // =====================================================

    private record WorkInterval(

            LocalDateTime start,

            LocalDateTime end

    ) {}

    // =====================================================
    // EXISTING: GET COMPLETED FACTORY ATTENDANCE
    //
    // Source:
    // public.attendance
    //
    // Preserves fingerprint attendance calculations.
    //
    // Includes completed sessions overlapping
    // the selected payroll month.
    //
    // Incomplete or invalid sessions are excluded.
    // =====================================================

    private List<WorkInterval> getFactoryAttendanceIntervals(

            long employeeId,

            YearMonth selectedMonth

    ) {

        LocalDateTime monthStart =
                selectedMonth
                        .atDay(1)
                        .atStartOfDay();

        LocalDateTime monthEnd =
                selectedMonth
                        .plusMonths(1)
                        .atDay(1)
                        .atStartOfDay();

        return jdbc.query(
                """
                WITH local_attendance AS (

                    SELECT

                        CASE

                            WHEN pg_typeof(check_in_time) =
                                 'timestamp with time zone'::regtype

                            THEN
                                check_in_time::timestamptz
                                AT TIME ZONE 'Asia/Colombo'

                            ELSE
                                check_in_time::timestamp

                        END AS local_start,

                        CASE

                            WHEN pg_typeof(check_out_time) =
                                 'timestamp with time zone'::regtype

                            THEN
                                check_out_time::timestamptz
                                AT TIME ZONE 'Asia/Colombo'

                            ELSE
                                check_out_time::timestamp

                        END AS local_end

                    FROM public.attendance

                    WHERE employee_id = ?

                      AND check_in_time IS NOT NULL

                      AND check_out_time IS NOT NULL
                )

                SELECT

                    local_start AS "checkInTime",

                    local_end AS "checkOutTime"

                FROM local_attendance

                WHERE local_start < ?

                  AND local_end > ?

                  AND local_end > local_start

                ORDER BY local_start, local_end
                """,

                (rs, rowNumber) ->
                        new WorkInterval(

                                rs.getObject(
                                        "checkInTime",
                                        LocalDateTime.class
                                ),

                                rs.getObject(
                                        "checkOutTime",
                                        LocalDateTime.class
                                )
                        ),

                employeeId,

                monthEnd,

                monthStart
        );
    }

    // =====================================================
    // UPDATED: GET COMPLETED OUTLET MANAGER SHIFTS
    //
    // Source:
    //
    // public.outlet_manager_shifts
    //
    // Database columns confirmed by the screenshots:
    //
    // id
    // manager_user_id
    // outlet_id
    // shift_date
    // started_at
    // ended_at
    // work_seconds
    // status
    //
    // IMPORTANT:
    //
    // 1. Find the account dynamically using employee_id.
    //
    // 2. Retrieve shifts for that specific manager_user_id.
    //
    // 3. Only COMPLETED shifts are included.
    //
    // 4. Both starting and ending times are required.
    //
    // 5. UTC timestamps are converted into Asia/Colombo.
    //
    // 6. Actual timestamps are used instead of work_seconds
    //    to determine which hours qualify as overtime.
    //
    // 7. No fingerprint attendance is used.
    //
    // 8. No duplicate attendance rows are inserted.
    //
    // 9. Active or unfinished shifts are excluded.
    // =====================================================

    private List<WorkInterval> getOutletAttendanceIntervals(

            long employeeId,

            YearMonth selectedMonth

    ) {

        // =============================================
        // FIND THE EXISTING LINKED OUTLET ACCOUNT
        // =============================================

        long managerUserId =
                findOutletManagerUserId(
                        employeeId
                );

        // =============================================
        // SRI LANKAN PAYROLL MONTH BOUNDARIES
        // =============================================

        LocalDateTime monthStart =
                selectedMonth
                        .atDay(1)
                        .atStartOfDay();

        LocalDateTime monthEnd =
                selectedMonth
                        .plusMonths(1)
                        .atDay(1)
                        .atStartOfDay();

        // =============================================
        // RETRIEVE COMPLETED OUTLET WORK INTERVALS
        //
        // Do not filter solely by shift_date because
        // overnight shifts may overlap two months.
        //
        // Actual local timestamps determine the
        // selected payroll month's attendance.
        // =============================================

        return jdbc.query(
                """
                WITH local_outlet_shifts AS (

                    SELECT

                        CASE

                            WHEN pg_typeof(started_at) =
                                 'timestamp with time zone'::regtype

                            THEN
                                started_at::timestamptz
                                AT TIME ZONE 'Asia/Colombo'

                            ELSE
                                started_at::timestamp

                        END AS local_start,

                        CASE

                            WHEN pg_typeof(ended_at) =
                                 'timestamp with time zone'::regtype

                            THEN
                                ended_at::timestamptz
                                AT TIME ZONE 'Asia/Colombo'

                            ELSE
                                ended_at::timestamp

                        END AS local_end

                    FROM public.outlet_manager_shifts

                    WHERE manager_user_id = ?

                      AND UPPER(
                          TRIM(status::TEXT)
                      ) = 'COMPLETED'

                      AND started_at IS NOT NULL

                      AND ended_at IS NOT NULL

                      AND ended_at > started_at
                )

                SELECT

                    local_start AS "checkInTime",

                    local_end AS "checkOutTime"

                FROM local_outlet_shifts

                WHERE local_start < ?

                  AND local_end > ?

                  AND local_end > local_start

                ORDER BY local_start, local_end
                """,

                (rs, rowNumber) ->
                        new WorkInterval(

                                rs.getObject(
                                        "checkInTime",
                                        LocalDateTime.class
                                ),

                                rs.getObject(
                                        "checkOutTime",
                                        LocalDateTime.class
                                )
                        ),

                managerUserId,

                monthEnd,

                monthStart
        );
    }

    // =====================================================
    // EXISTING TIMESTAMP COMPARISON HELPERS
    // =====================================================

    private LocalDateTime laterTime(

            LocalDateTime first,

            LocalDateTime second

    ) {

        return first.isAfter(second)

                ? first

                : second;
    }

    private LocalDateTime earlierTime(

            LocalDateTime first,

            LocalDateTime second

    ) {

        return first.isBefore(second)

                ? first

                : second;
    }

    // =====================================================
    // CALCULATE EXACT DURATION IN SECONDS
    //
    // Preserve fractional seconds where available.
    // =====================================================

    private BigDecimal durationSeconds(

            LocalDateTime start,

            LocalDateTime end

    ) {

        if (
                start == null ||

                end == null ||

                !end.isAfter(start)
        ) {

            return ZERO;
        }

        Duration duration =
                Duration.between(
                        start,
                        end
                );

        BigDecimal wholeSeconds =
                BigDecimal.valueOf(
                        duration.getSeconds()
                );

        BigDecimal fractionalSeconds =
                BigDecimal.valueOf(

                        duration.getNano(),

                        9
                );

        return wholeSeconds.add(
                fractionalSeconds
        );
    }

    // =====================================================
    // CALCULATE OVERLAP WITH ELIGIBLE WORKING PERIOD
    // =====================================================

    private BigDecimal calculateOverlapSeconds(

            WorkInterval interval,

            LocalDateTime windowStart,

            LocalDateTime windowEnd

    ) {

        LocalDateTime overlapStart =
                laterTime(

                        interval.start(),

                        windowStart
                );

        LocalDateTime overlapEnd =
                earlierTime(

                        interval.end(),

                        windowEnd
                );

        return durationSeconds(

                overlapStart,

                overlapEnd
        );
    }

    // =====================================================
    // GROUP WORK INTERVALS BY SRI LANKAN CALENDAR DATE
    //
    // Supports:
    //
    // - Multiple daily attendance sessions
    // - Multiple daily Outlet Manager shifts
    // - Overnight working periods
    // - Monthly payroll boundaries
    // =====================================================

    private Map<LocalDate, List<WorkInterval>>
            groupIntervalsByDate(

                    List<WorkInterval> intervals,

                    YearMonth selectedMonth

            ) {

        Map<LocalDate, List<WorkInterval>> byDate =
                new TreeMap<>();

        LocalDateTime monthStart =
                selectedMonth
                        .atDay(1)
                        .atStartOfDay();

        LocalDateTime monthEnd =
                selectedMonth
                        .plusMonths(1)
                        .atDay(1)
                        .atStartOfDay();

        for (WorkInterval interval : intervals) {

            if (
                    interval == null ||

                    interval.start() == null ||

                    interval.end() == null ||

                    !interval.end().isAfter(
                            interval.start()
                    )
            ) {

                continue;
            }

            LocalDateTime clippedStart =
                    laterTime(

                            interval.start(),

                            monthStart
                    );

            LocalDateTime clippedEnd =
                    earlierTime(

                            interval.end(),

                            monthEnd
                    );

            if (
                    !clippedEnd.isAfter(
                            clippedStart
                    )
            ) {

                continue;
            }

            LocalDateTime currentStart =
                    clippedStart;

            while (
                    currentStart.isBefore(
                            clippedEnd
                    )
            ) {

                LocalDate workDate =
                        currentStart.toLocalDate();

                LocalDateTime nextMidnight =
                        workDate
                                .plusDays(1)
                                .atStartOfDay();

                LocalDateTime currentEnd =
                        earlierTime(

                                clippedEnd,

                                nextMidnight
                        );

                byDate.computeIfAbsent(

                        workDate,

                        ignored ->
                                new ArrayList<>()

                ).add(
                        new WorkInterval(

                                currentStart,

                                currentEnd
                        )
                );

                currentStart =
                        currentEnd;
            }
        }

        return byDate;
    }

    // =====================================================
    // MERGE OVERLAPPING WORK SESSIONS
    //
    // Prevents double counting of overlapping
    // fingerprint attendance or Outlet Manager shifts.
    //
    // Gaps between separate sessions remain excluded.
    // =====================================================

    private List<WorkInterval> mergeIntervals(
            List<WorkInterval> intervals
    ) {

        if (
                intervals == null ||

                intervals.isEmpty()
        ) {

            return List.of();
        }

        List<WorkInterval> sorted =
                new ArrayList<>(
                        intervals
                );

        sorted.sort(
                Comparator.comparing(
                        WorkInterval::start
                ).thenComparing(
                        WorkInterval::end
                )
        );

        List<WorkInterval> merged =
                new ArrayList<>();

        WorkInterval current =
                sorted.get(0);

        for (
                int index = 1;
                index < sorted.size();
                index++
        ) {

            WorkInterval next =
                    sorted.get(index);

            if (
                    !next.start().isAfter(
                            current.end()
                    )
            ) {

                current =
                        new WorkInterval(

                                current.start(),

                                laterTime(

                                        current.end(),

                                        next.end()
                                )
                        );

            } else {

                merged.add(current);

                current = next;
            }
        }

        merged.add(current);

        return merged;
    }

    // =====================================================
    // EXISTING PUBLIC ATTENDANCE RESPONSE
    // =====================================================

    public record AttendanceHours(

            BigDecimal regularHours,

            BigDecimal overtimeHours,

            BigDecimal totalHours,

            int completedWorkDays

    ) {}

    // =====================================================
    // INTERNAL EXACT ATTENDANCE TOTALS
    // =====================================================

    private record AttendanceTotals(

            BigDecimal regularSeconds,

            BigDecimal overtimeSeconds,

            int completedWorkDays

    ) {}

    // =====================================================
    // CONVERT EXACT ATTENDANCE TOTALS INTO DISPLAY HOURS
    // =====================================================

    private AttendanceHours toAttendanceHours(
            AttendanceTotals totals
    ) {

        BigDecimal regularHours =
                secondsToHours(
                        totals.regularSeconds()
                );

        BigDecimal overtimeHours =
                secondsToHours(
                        totals.overtimeSeconds()
                );

        return new AttendanceHours(

                regularHours,

                overtimeHours,

                regularHours.add(
                        overtimeHours
                ),

                totals.completedWorkDays()
        );
    }

    // =====================================================
    // TIME-BASED ATTENDANCE CALCULATION
    //
    // Outlet Managers:
    // Use completed Outlet Manager shifts.
    //
    // Other employees:
    // Use completed fingerprint attendance.
    //
    // Regular working period:
    // 08:00 AM - 05:00 PM
    //
    // Regular hours are capped at standard daily hours.
    //
    // Overtime:
    // Actual eligible time after 05:00 PM.
    //
    // Existing working schedule is preserved.
    // =====================================================

    private AttendanceTotals calculateAttendanceTotals(

            long employeeId,

            YearMonth selectedMonth,

            BigDecimal standardDailyHours,

            boolean outletManager

    ) {

        if (
                employeeId <= 0 ||

                selectedMonth == null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        validateStandardDailyHours(
                standardDailyHours
        );

        WorkingSchedule schedule =
                getWorkingSchedule();

        // =============================================
        // SELECT THE CORRECT ATTENDANCE SOURCE
        // =============================================

        List<WorkInterval> intervals;

        if (outletManager) {

            intervals =
                    getOutletAttendanceIntervals(

                            employeeId,

                            selectedMonth
                    );

        } else {

            intervals =
                    getFactoryAttendanceIntervals(

                            employeeId,

                            selectedMonth
                    );
        }

        // =============================================
        // GROUP ATTENDANCE BY LOCAL WORKING DATE
        // =============================================

        Map<LocalDate, List<WorkInterval>> dailyIntervals =
                groupIntervalsByDate(

                        intervals,

                        selectedMonth
                );

        BigDecimal totalRegularSeconds =
                ZERO;

        BigDecimal totalOvertimeSeconds =
                ZERO;

        BigDecimal standardDailySeconds =
                standardDailyHours.multiply(
                        SECONDS_PER_HOUR
                );

        int completedWorkDays = 0;

        // =============================================
        // PROCESS EACH WORKING DATE
        // =============================================

        for (
                Map.Entry<
                        LocalDate,
                        List<WorkInterval>
                > entry : dailyIntervals.entrySet()
        ) {

            LocalDate workDate =
                    entry.getKey();

            List<WorkInterval> mergedIntervals =
                    mergeIntervals(
                            entry.getValue()
                    );

            if (mergedIntervals.isEmpty()) {

                continue;
            }

            LocalDateTime regularStart =
                    workDate.atTime(
                            schedule.startTime()
                    );

            LocalDateTime overtimeStart =
                    workDate.atTime(
                            schedule.overtimeStartTime()
                    );

            LocalDateTime dayEnd =
                    workDate
                            .plusDays(1)
                            .atStartOfDay();

            BigDecimal dailyRegularSeconds =
                    ZERO;

            BigDecimal dailyOvertimeSeconds =
                    ZERO;

            // =========================================
            // CALCULATE ACTUAL REGULAR AND OT PERIODS
            // =========================================

            for (WorkInterval interval : mergedIntervals) {

                BigDecimal regularSeconds =
                        calculateOverlapSeconds(

                                interval,

                                regularStart,

                                overtimeStart
                        );

                BigDecimal overtimeSeconds =
                        calculateOverlapSeconds(

                                interval,

                                overtimeStart,

                                dayEnd
                        );

                dailyRegularSeconds =
                        dailyRegularSeconds.add(
                                regularSeconds
                        );

                dailyOvertimeSeconds =
                        dailyOvertimeSeconds.add(
                                overtimeSeconds
                        );
            }

            // =========================================
            // CAP REGULAR HOURS AT REGISTERED DAILY
            // WORKING HOURS
            //
            // Extra time before 05:00 PM does not
            // automatically become overtime.
            // =========================================

            BigDecimal approvedRegularSeconds =
                    dailyRegularSeconds.min(
                            standardDailySeconds
                    );

            totalRegularSeconds =
                    totalRegularSeconds.add(
                            approvedRegularSeconds
                    );

            totalOvertimeSeconds =
                    totalOvertimeSeconds.add(
                            dailyOvertimeSeconds
                    );

            // Existing completed workday counting:
            // count each date containing valid completed
            // attendance intervals once.

            completedWorkDays++;
        }

        return new AttendanceTotals(

                totalRegularSeconds,

                totalOvertimeSeconds,

                completedWorkDays
        );
    }

    // =====================================================
    // EXISTING PUBLIC ATTENDANCE CALCULATION METHOD
    //
    // Supports employee fingerprint attendance and
    // Outlet Manager shift attendance.
    // =====================================================

    public AttendanceHours calculateAttendanceHours(

            long employeeId,

            YearMonth selectedMonth,

            BigDecimal standardDailyHours

    ) {

        if (
                employeeId <= 0 ||

                selectedMonth == null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        Map<String, Object> employee =
                findEmployee(
                        employeeId
                );

        AttendanceTotals totals =
                calculateAttendanceTotals(

                        employeeId,

                        selectedMonth,

                        standardDailyHours,

                        isOutletManager(employee)
                );

        return toAttendanceHours(
                totals
        );
    }

    // =====================================================
    // EXISTING PAYROLL PREVIEW RESPONSE
    //
    // All original response fields preserved.
    //
    // Compatible with PayrollManagement.jsx.
    // =====================================================

    public record PayrollPreview(

            long employeeId,

            String employeeName,

            String month,

            String payType,

            int completedWorkDays,

            BigDecimal regularHours,

            BigDecimal overtimeHours,

            BigDecimal regularPay,

            BigDecimal overtimePay,

            BigDecimal otherEarnings,

            BigDecimal lunchAllowance,

            int eligibleOwnLunchDays,

            BigDecimal epfEligibleEarnings,

            BigDecimal grossSalary,

            BigDecimal epfEmployee,

            BigDecimal epfEmployer,

            BigDecimal etfEmployer,

            BigDecimal otherDeductions,

            BigDecimal netSalary,

            String status

    ) {}

    // =====================================================
    // VALIDATE CALCULATED PAYROLL AMOUNTS
    //
    // Ensure PayrollCalculationService preserves
    // the exact calculated regular and overtime
    // payment amounts.
    //
    // Outlet Managers must not receive ordinary
    // factory employee lunch allowances.
    // =====================================================

    private void validateCalculatedPayroll(

            PayrollCalculationService.PayrollWithLunchResult
                    calculated,

            BigDecimal expectedRegularPay,

            BigDecimal expectedOvertimePay,

            boolean outletManager

    ) {

        if (calculated == null) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll calculation returned no result"
            );
        }

        if (
                calculated.regularPay() == null ||

                calculated.regularPay().compareTo(
                        expectedRegularPay
                ) != 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll calculation did not preserve " +
                    "the approved regular salary amount"
            );
        }

        if (
                calculated.overtimePay() == null ||

                calculated.overtimePay().compareTo(
                        expectedOvertimePay
                ) != 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll calculation did not preserve " +
                    "the calculated overtime payment"
            );
        }

        // =============================================
        // OUTLET MANAGER LUNCH ALLOWANCE PROTECTION
        //
        // PayrollCalculationService must explicitly
        // exclude Outlet Managers from factory lunch.
        //
        // A false lunchEpfEligible flag only controls
        // contribution eligibility. It does not
        // independently disable lunch allowances.
        // =============================================

        if (
                outletManager &&

                (
                        decimal(
                                calculated.lunchAllowance()
                        ).signum() != 0

                        ||

                        calculated.eligibleOwnLunchDays() != 0
                )
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Outlet Manager payroll cannot include " +
                    "factory employee lunch allowances. " +
                    "Check PayrollCalculationService."
            );
        }
    }

    // =====================================================
    // UPDATED: FACTORY MANAGER CALCULATE PAYROLL PREVIEW
    //
    // HOURLY EMPLOYEES:
    //
    // Regular pay =
    // actual regular hours x regular hourly rate.
    //
    // Overtime pay =
    // eligible overtime hours x overtime hourly rate.
    //
    // MONTHLY EMPLOYEES:
    //
    // Regular pay = configured monthly basic salary.
    //
    // Overtime pay =
    // eligible overtime hours x overtime hourly rate.
    //
    // OUTLET MANAGERS:
    //
    // Regular pay = configured monthly basic salary.
    //
    // Working hours and overtime are calculated using
    // completed Outlet Manager shifts.
    //
    // No fingerprint enrollment is required.
    //
    // Existing contribution calculations remain in
    // PayrollCalculationService.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional(readOnly = true)
    public PayrollPreview calculatePreview(

            long employeeId,

            YearMonth selectedMonth

    ) {

        if (
                employeeId <= 0 ||

                selectedMonth == null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        // =============================================
        // FIND EMPLOYEE DETAILS
        // =============================================

        Map<String, Object> employee =
                findEmployee(
                        employeeId
                );

        boolean outletManager =
                isOutletManager(
                        employee
                );

        // =============================================
        // GET APPLICABLE SALARY SETTINGS
        // =============================================

        Map<String, Object> settings =
                getPaySettings(

                        employeeId,

                        selectedMonth
                );

        String payType =
                String.valueOf(
                        settings.get("payType")
                )
                .trim()
                .toUpperCase(Locale.ROOT);

        if (
                !PAY_TYPE_HOURLY.equals(payType) &&

                !PAY_TYPE_MONTHLY.equals(payType)
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported pay type: " + payType
            );
        }

        // =============================================
        // OUTLET MANAGERS MUST USE MONTHLY SALARY
        // =============================================

        if (
                outletManager &&

                !PAY_TYPE_MONTHLY.equals(payType)
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Outlet Managers must have a " +
                    "MONTHLY salary configuration"
            );
        }

        // =============================================
        // VALIDATE BASIC SALARY SETTINGS
        // =============================================

        BigDecimal hourlyRate =
                ZERO;

        BigDecimal monthlyBasicSalary =
                ZERO;

        if (PAY_TYPE_HOURLY.equals(payType)) {

            hourlyRate =
                    requiredSalaryAmount(

                            settings.get("hourlyRate"),

                            "Hourly rate"
                    );

        } else {

            monthlyBasicSalary =
                    requiredSalaryAmount(

                            settings.get(
                                    "monthlyBasicSalary"
                            ),

                            "Monthly basic salary"
                    );
        }

        BigDecimal standardDailyHours =
                validateStandardDailyHours(

                        decimal(
                                settings.get(
                                        "standardDailyHours"
                                )
                        )
                );

        // =============================================
        // RESOLVE REGISTERED OVERTIME PAYMENT RATE
        //
        // Fixed rate receives priority.
        //
        // Legacy multiplier remains available
        // for previously registered employees.
        // =============================================

        BigDecimal overtimeHourlyRate =
                resolveOvertimeHourlyRate(

                        settings,

                        payType,

                        hourlyRate,

                        monthlyBasicSalary,

                        standardDailyHours
                );

        // =============================================
        // CALCULATE ACTUAL ATTENDANCE
        //
        // Outlet Manager:
        // Completed outlet shifts.
        //
        // Other employees:
        // Completed fingerprint attendance.
        // =============================================

        AttendanceTotals attendanceTotals =
                calculateAttendanceTotals(

                        employeeId,

                        selectedMonth,

                        standardDailyHours,

                        outletManager
                );

        AttendanceHours attendance =
                toAttendanceHours(
                        attendanceTotals
                );

        // =============================================
        // CALCULATE REGULAR PAYMENT
        // =============================================

        BigDecimal approvedRegularPay;

        if (PAY_TYPE_HOURLY.equals(payType)) {

            approvedRegularPay =
                    calculatePaymentFromSeconds(

                            attendanceTotals.regularSeconds(),

                            hourlyRate
                    );

        } else {

            // Existing monthly basic salary policy.
            //
            // No absence deductions or partial-month
            // prorating introduced.

            approvedRegularPay =
                    money(
                            monthlyBasicSalary
                    );
        }

        // =============================================
        // CALCULATE ACTUAL OVERTIME PAYMENT
        //
        // Uses eligible worked seconds and the
        // employee's registered overtime hourly rate.
        //
        // No extra multiplier is applied to the
        // configured fixed hourly rate.
        // =============================================

        BigDecimal approvedOvertimePay =
                calculatePaymentFromSeconds(

                        attendanceTotals.overtimeSeconds(),

                        overtimeHourlyRate
                );

        // =============================================
        // EXISTING OTHER EARNINGS AND DEDUCTIONS
        // =============================================

        BigDecimal epfEligibleAllowances =
                ZERO;

        BigDecimal otherGrossEarnings =
                ZERO;

        BigDecimal otherDeductions =
                ZERO;

        // =============================================
        // EXISTING LUNCH CONTRIBUTION CONFIGURATION
        //
        // Factory employee policy remains unchanged.
        //
        // Outlet Manager factory lunch allowance
        // exclusion is handled by PayrollCalculationService
        // and validated below.
        // =============================================

        boolean applicableLunchEpfEligible =

                !outletManager &&

                lunchEpfEligible;

        // =============================================
        // EXISTING PAYROLL CALCULATION SERVICE
        //
        // Pass the explicitly calculated regular
        // salary and overtime payment amounts.
        //
        // Supports both HOURLY and MONTHLY employees.
        //
        // Existing contribution formulas and other
        // deduction calculations remain unchanged.
        // =============================================

        PayrollCalculationService.PayrollWithLunchResult
                calculated =

                payrollCalculationService
                        .calculateMonthlyPayWithLunch(

                                employeeId,

                                selectedMonth,

                                attendance.regularHours(),

                                attendance.overtimeHours(),

                                approvedRegularPay,

                                approvedOvertimePay,

                                epfEligibleAllowances,

                                otherGrossEarnings,

                                otherDeductions,

                                applicableLunchEpfEligible
                        );

        // =============================================
        // VERIFY CALCULATED PAYROLL
        // =============================================

        validateCalculatedPayroll(

                calculated,

                approvedRegularPay,

                approvedOvertimePay,

                outletManager
        );

        // =============================================
        // RETURN EXISTING PAYROLL PREVIEW RESPONSE
        //
        // No database payroll record is created here.
        // =============================================

        return new PayrollPreview(

                employeeId,

                String.valueOf(
                        employee.get("fullName")
                ),

                selectedMonth.toString(),

                payType,

                attendance.completedWorkDays(),

                calculated.regularHours(),

                calculated.overtimeHours(),

                calculated.regularPay(),

                calculated.overtimePay(),

                calculated.otherEarnings(),

                calculated.lunchAllowance(),

                calculated.eligibleOwnLunchDays(),

                calculated.epfEligibleEarnings(),

                calculated.grossSalary(),

                calculated.epfEmployee(),

                calculated.epfEmployer(),

                calculated.etfEmployer(),

                calculated.otherDeductions(),

                calculated.netSalary(),

                "PREVIEW"
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - GENERATE PAYROLL DRAFT
    //
    // Automatically uses the appropriate attendance
    // source through calculatePreview().
    //
    // Outlet Manager payroll is supported.
    //
    // APPROVED payroll records cannot be overwritten.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional
    public Map<String, Object> generateDraft(

            long employeeId,

            YearMonth selectedMonth

    ) {

        if (
                employeeId <= 0 ||

                selectedMonth == null
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        PayrollPreview preview =
                calculatePreview(

                        employeeId,

                        selectedMonth
                );

        List<Map<String, Object>> saved =
                jdbc.queryForList(
                        """
                        INSERT INTO public.employee_monthly_payroll (
                            employee_id,
                            payroll_month,
                            pay_type,
                            completed_work_days,
                            regular_hours,
                            overtime_hours,
                            regular_pay,
                            overtime_pay,
                            other_earnings,
                            lunch_allowance,
                            eligible_own_lunch_days,
                            epf_eligible_earnings,
                            gross_salary,
                            epf_employee,
                            epf_employer,
                            etf_employer,
                            other_deductions,
                            net_salary,
                            status,
                            updated_at
                        )
                        VALUES (
                            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                            ?, ?, ?, ?, ?, ?, ?, ?,
                            'PENDING',
                            CURRENT_TIMESTAMP
                        )

                        ON CONFLICT (employee_id, payroll_month)

                        DO UPDATE SET

                            pay_type = EXCLUDED.pay_type,

                            completed_work_days =
                                EXCLUDED.completed_work_days,

                            regular_hours =
                                EXCLUDED.regular_hours,

                            overtime_hours =
                                EXCLUDED.overtime_hours,

                            regular_pay =
                                EXCLUDED.regular_pay,

                            overtime_pay =
                                EXCLUDED.overtime_pay,

                            other_earnings =
                                EXCLUDED.other_earnings,

                            lunch_allowance =
                                EXCLUDED.lunch_allowance,

                            eligible_own_lunch_days =
                                EXCLUDED.eligible_own_lunch_days,

                            epf_eligible_earnings =
                                EXCLUDED.epf_eligible_earnings,

                            gross_salary =
                                EXCLUDED.gross_salary,

                            epf_employee =
                                EXCLUDED.epf_employee,

                            epf_employer =
                                EXCLUDED.epf_employer,

                            etf_employer =
                                EXCLUDED.etf_employer,

                            other_deductions =
                                EXCLUDED.other_deductions,

                            net_salary =
                                EXCLUDED.net_salary,

                            updated_at =
                                CURRENT_TIMESTAMP

                        WHERE public.employee_monthly_payroll.status =
                            'PENDING'

                        RETURNING id AS "payrollId"
                        """,

                        employeeId,

                        Date.valueOf(
                                selectedMonth.atDay(1)
                        ),

                        preview.payType(),

                        preview.completedWorkDays(),

                        preview.regularHours(),

                        preview.overtimeHours(),

                        preview.regularPay(),

                        preview.overtimePay(),

                        preview.otherEarnings(),

                        preview.lunchAllowance(),

                        preview.eligibleOwnLunchDays(),

                        preview.epfEligibleEarnings(),

                        preview.grossSalary(),

                        preview.epfEmployee(),

                        preview.epfEmployer(),

                        preview.etfEmployer(),

                        preview.otherDeductions(),

                        preview.netSalary()
                );

        // =============================================
        // PREVENT APPROVED PAYROLL MODIFICATION
        // =============================================

        if (saved.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This month's payroll is already approved"
            );
        }

        long payrollId =
                ((Number) saved.get(0)
                        .get("payrollId")).longValue();

        return Map.of(

                "payrollId",
                payrollId,

                "employeeId",
                employeeId,

                "month",
                selectedMonth.toString(),

                "status",
                "PENDING",

                "message",
                "Payroll draft generated successfully. " +
                "Factory Manager verification is required."
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - VERIFY AND APPROVE PAYROLL
    //
    // Only Factory Manager can approve.
    //
    // PENDING -> APPROVED
    //
    // Supports both ordinary employee and
    // Outlet Manager payroll.
    //
    // Existing approval workflow preserved.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional
    public Map<String, Object> approvePayroll(

            long payrollId,

            String approvedBy

    ) {

        if (
                payrollId <= 0 ||

                approvedBy == null ||

                approvedBy.isBlank()
        ) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll ID and approver are required"
            );
        }

        // =============================================
        // VERIFY PAYROLL RECORD EXISTS
        // =============================================

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT

                            id AS "payrollId",

                            employee_id AS "employeeId",

                            payroll_month AS "payrollMonth",

                            gross_salary AS "grossSalary",

                            net_salary AS "netSalary",

                            lunch_allowance AS "lunchAllowance",

                            status AS "status"

                        FROM public.employee_monthly_payroll

                        WHERE id = ?

                        FOR UPDATE
                        """,

                        payrollId
                );

        if (rows.isEmpty()) {

            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Payroll record not found"
            );
        }

        Map<String, Object> payroll =
                rows.get(0);

        String currentStatus =
                String.valueOf(
                        payroll.get("status")
                );

        // =============================================
        // ONLY PENDING PAYROLL CAN BE APPROVED
        // =============================================

        if (
                !"PENDING".equals(currentStatus)
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only pending payroll can be approved"
            );
        }

        // =============================================
        // VERIFY SAVED SALARY VALUES
        // =============================================

        BigDecimal grossSalary =
                decimal(
                        payroll.get("grossSalary")
                );

        BigDecimal netSalary =
                decimal(
                        payroll.get("netSalary")
                );

        BigDecimal lunchAllowance =
                decimal(
                        payroll.get("lunchAllowance")
                );

        if (
                grossSalary.signum() < 0 ||

                netSalary.signum() < 0 ||

                lunchAllowance.signum() < 0
        ) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll contains invalid salary amounts"
            );
        }

        // =============================================
        // APPROVE PAYROLL
        // =============================================

        int updated =
                jdbc.update(
                        """
                        UPDATE public.employee_monthly_payroll

                        SET
                            status = 'APPROVED',

                            approved_by = ?,

                            approved_at = CURRENT_TIMESTAMP,

                            updated_at = CURRENT_TIMESTAMP

                        WHERE id = ?

                          AND status = 'PENDING'
                        """,

                        approvedBy.trim(),

                        payrollId
                );

        if (updated != 1) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll approval failed because " +
                    "its status changed"
            );
        }

        // =============================================
        // EXISTING APPROVAL RESPONSE
        // =============================================

        return Map.of(

                "payrollId",
                payrollId,

                "employeeId",
                payroll.get("employeeId"),

                "status",
                "APPROVED",

                "approvedBy",
                approvedBy.trim(),

                "message",
                "Payroll verified and approved " +
                "successfully by Factory Manager"
        );
    }

    // =====================================================
    // EXISTING EMPLOYEE - GET APPROVED PAYROLL
    //
    // GET /api/employee/me/payroll?month=YYYY-MM
    //
    // Supports employees and Outlet Managers with
    // correctly linked existing login accounts,
    // subject to controller and security permissions.
    //
    // Only approved salaries are returned.
    //
    // An authenticated account can retrieve only
    // its own employee payroll.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> getApprovedPayroll(

            String authenticatedEmail,

            YearMonth selectedMonth

    ) {

        if (selectedMonth == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll month is required"
            );
        }

        // =============================================
        // IDENTIFY EMPLOYEE FROM AUTHENTICATED ACCOUNT
        // =============================================

        long employeeId =
                getEmployeeIdByEmail(
                        authenticatedEmail
                );

        // =============================================
        // READ APPROVED PAYROLL
        // =============================================

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT

                            id AS "payrollId",

                            employee_id AS "employeeId",

                            payroll_month AS "payrollMonth",

                            pay_type AS "payType",

                            completed_work_days
                                AS "completedWorkDays",

                            regular_hours AS "regularHours",

                            overtime_hours AS "overtimeHours",

                            regular_pay AS "regularPay",

                            overtime_pay AS "overtimePay",

                            other_earnings AS "otherEarnings",

                            lunch_allowance AS "lunchAllowance",

                            eligible_own_lunch_days
                                AS "eligibleOwnLunchDays",

                            epf_eligible_earnings
                                AS "epfEligibleEarnings",

                            gross_salary AS "grossSalary",

                            epf_employee AS "epfEmployee",

                            epf_employer AS "epfEmployer",

                            etf_employer AS "etfEmployer",

                            other_deductions AS "otherDeductions",

                            net_salary AS "netSalary",

                            status AS "status",

                            approved_at AS "approvedAt"

                        FROM public.employee_monthly_payroll

                        WHERE employee_id = ?

                          AND payroll_month = ?

                          AND status = 'APPROVED'

                        LIMIT 1
                        """,

                        employeeId,

                        Date.valueOf(
                                selectedMonth.atDay(1)
                        )
                );

        // =============================================
        // NO APPROVED PAYSLIP AVAILABLE
        // =============================================

        if (rows.isEmpty()) {

            Map<String, Object> response =
                    new HashMap<>();

            response.put(

                    "available",

                    false
            );

            response.put(

                    "employeeId",

                    employeeId
            );

            response.put(

                    "month",

                    selectedMonth.toString()
            );

            response.put(

                    "status",

                    "NOT_AVAILABLE"
            );

            response.put(

                    "message",

                    "No approved payslip is available for this month."
            );

            return response;
        }

        // =============================================
        // APPROVED PAYSLIP AVAILABLE
        // =============================================

        Map<String, Object> response =
                new HashMap<>(
                        rows.get(0)
                );

        response.put(

                "available",

                true
        );

        response.put(

                "month",

                selectedMonth.toString()
        );

        return response;
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - MONTHLY PAYROLL LIST
    //
    // GET /api/payroll/manager?month=YYYY-MM
    //
    // Includes approved and pending payroll records
    // for all employee roles, including Outlet Managers.
    //
    // No new account association is required to
    // display already saved payroll records.
    //
    // Historical payroll records remain available.
    //
    // All existing response fields preserved.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> listPayroll(

            YearMonth selectedMonth

    ) {

        if (selectedMonth == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll month is required"
            );
        }

        return jdbc.queryForList(
                """
                SELECT

                    p.id AS "payrollId",

                    p.employee_id AS "employeeId",

                    e.full_name AS "employeeName",

                    e.role AS "employeeRole",

                    p.payroll_month AS "payrollMonth",

                    p.pay_type AS "payType",

                    p.completed_work_days
                        AS "completedWorkDays",

                    p.regular_hours AS "regularHours",

                    p.overtime_hours AS "overtimeHours",

                    p.regular_pay AS "regularPay",

                    p.overtime_pay AS "overtimePay",

                    p.other_earnings AS "otherEarnings",

                    p.eligible_own_lunch_days
                        AS "eligibleOwnLunchDays",

                    p.lunch_allowance AS "lunchAllowance",

                    p.epf_eligible_earnings
                        AS "epfEligibleEarnings",

                    p.gross_salary AS "grossSalary",

                    p.epf_employee AS "epfEmployee",

                    p.epf_employer AS "epfEmployer",

                    p.etf_employer AS "etfEmployer",

                    p.other_deductions AS "otherDeductions",

                    p.net_salary AS "netSalary",

                    p.status AS "status",

                    p.approved_by AS "approvedBy",

                    p.approved_at AS "approvedAt"

                FROM public.employee_monthly_payroll p

                JOIN public.employee e
                  ON e.id = p.employee_id

                WHERE p.payroll_month = ?

                ORDER BY e.full_name, e.id
                """,

                Date.valueOf(
                        selectedMonth.atDay(1)
                )
        );
    }
}