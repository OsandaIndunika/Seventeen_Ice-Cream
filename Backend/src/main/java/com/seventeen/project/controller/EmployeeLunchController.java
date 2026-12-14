
package com.seventeen.project.controller;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class EmployeeLunchController {

    // =====================================================
    // DEPENDENCIES
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // FACTORY TIME ZONE
    // =====================================================

    private static final ZoneId FACTORY_ZONE =
            ZoneId.of("Asia/Colombo");

    // =====================================================
    // DAILY OWN-LUNCH ALLOWANCE
    // =====================================================

    private static final BigDecimal OWN_LUNCH_ALLOWANCE =
            new BigDecimal("150.00");

    // =====================================================
    // DAILY LUNCH SUBMISSION CUTOFF
    //
    // Default: 09:00 Sri Lanka time.
    //
    // Employees can select lunch ONLY FOR TODAY.
    //
    // Today's selection must be submitted before
    // the configured daily cutoff.
    //
    // Tomorrow's selections are NOT permitted.
    //
    // application.properties:
    //
    // lunch.same-day-cutoff=09:00
    // =====================================================

    private final LocalTime sameDayCutoff;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public EmployeeLunchController(
            JdbcTemplate jdbc,
            @Value("${lunch.same-day-cutoff:09:00}")
            String cutoff
    ) {

        this.jdbc = jdbc;

        try {

            this.sameDayCutoff =
                    LocalTime.parse(cutoff.trim());

        } catch (
                DateTimeParseException |
                NullPointerException ex
        ) {

            throw new IllegalArgumentException(
                    "Invalid lunch.same-day-cutoff. " +
                    "Use HH:mm, for example 09:00",
                    ex
            );
        }
    }

    // =====================================================
    // REQUEST DTO
    //
    // OWN:
    // Employee brings lunch from home.
    //
    // COMPANY:
    // Company prepares lunch for employee.
    //
    // Date format: YYYY-MM-DD.
    //
    // ONLY TODAY'S DATE IS ACCEPTED FOR SUBMISSION.
    // =====================================================

    public record LunchChoiceRequest(
            String choice,
            String date
    ) {}

    // =====================================================
    // CURRENT FACTORY DATE AND TIME
    // =====================================================

    private ZonedDateTime factoryNow() {

        return ZonedDateTime.now(FACTORY_ZONE);
    }

    private LocalDate factoryToday() {

        return factoryNow().toLocalDate();
    }

    // =====================================================
    // PARSE DATE
    // =====================================================

    private LocalDate parseDate(String date) {

        if (date == null || date.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch date is required in YYYY-MM-DD format"
            );
        }

        try {

            return LocalDate.parse(date.trim());

        } catch (DateTimeParseException ex) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid lunch date. Use YYYY-MM-DD"
            );
        }
    }

    // =====================================================
    // VALIDATE LUNCH CHOICE
    // =====================================================

    private String validateChoice(String choice) {

        if (choice == null || choice.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Please select your lunch arrangement"
            );
        }

        String normalized =
                choice.trim().toUpperCase(Locale.ROOT);

        if (!normalized.equals("OWN") &&
                !normalized.equals("COMPANY")) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch choice must be OWN or COMPANY"
            );
        }

        return normalized;
    }

    // =====================================================
    // VALIDATE EMPLOYEE LUNCH SUBMISSION DATE
    //
    // NEW RULE:
    //
    // Employees can select lunch ONLY FOR TODAY.
    //
    // - Yesterday is NOT allowed.
    // - Tomorrow is NOT allowed.
    // - Any future date is NOT allowed.
    //
    // Today's selection must be made before
    // the factory's daily cutoff.
    //
    // This validation does NOT require
    // fingerprint attendance.
    // =====================================================

    private void validateSubmissionDate(
            LocalDate selectedDate
    ) {

        ZonedDateTime now = factoryNow();

        LocalDate today = now.toLocalDate();

        // ---------------------------------------------
        // VALIDATE DATE EXISTS
        // ---------------------------------------------

        if (selectedDate == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch date is required"
            );
        }

        // ---------------------------------------------
        // BLOCK PAST DATES
        // ---------------------------------------------

        if (selectedDate.isBefore(today)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Past lunch dates cannot be changed. " +
                    "Please select today's lunch."
            );
        }

        // ---------------------------------------------
        // BLOCK TOMORROW AND ALL FUTURE DATES
        // ---------------------------------------------

        if (selectedDate.isAfter(today)) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch can only be selected for today. " +
                    "Please log in tomorrow to select " +
                    "tomorrow's lunch."
            );
        }

        // ---------------------------------------------
        // ENFORCE TODAY'S SUBMISSION CUTOFF
        // ---------------------------------------------

        if (!now.toLocalTime().isBefore(
                sameDayCutoff
        )) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Today's lunch submission deadline " +
                    "has passed. You can submit a new " +
                    "lunch choice tomorrow."
            );
        }
    }

    // =====================================================
    // RESOLVE EMPLOYEE FROM JWT LOGIN
    //
    // IMPORTANT:
    //
    // - Uses authenticated email.
    // - Does NOT depend on fingerprint attendance.
    // - Does NOT accept employee ID from browser.
    // - Only active employees with linked accounts.
    // =====================================================

    private long currentEmployeeId(
            Authentication authentication
    ) {

        if (authentication == null ||
                !authentication.isAuthenticated()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Please log in to select lunch"
            );
        }

        String email = authentication.getName();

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
                          AND e.status = 'ACTIVE'

                        LIMIT 1
                        """,
                        email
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
    // READ EMPLOYEE'S LUNCH FOR A DATE
    //
    // Reading previous dates remains allowed.
    //
    // Only WRITING is restricted to today.
    //
    // Does NOT require fingerprint attendance.
    // =====================================================

    private Map<String, Object> readLunch(
            long employeeId,
            LocalDate date
    ) {

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            lunch_choice AS "choice",

                            allowance_amount
                                AS "allowanceAmount"

                        FROM public.employee_lunch_choices

                        WHERE employee_id = ?
                          AND lunch_date = ?
                        """,
                        employeeId,
                        Date.valueOf(date)
                );

        Map<String, Object> result = new HashMap<>();

        result.put(
                "employeeId",
                employeeId
        );

        result.put(
                "lunchDate",
                date.toString()
        );

        result.put(
                "submitted",
                !rows.isEmpty()
        );

        // Null means the employee has not
        // submitted lunch for this date.

        result.put(
                "choice",
                rows.isEmpty()
                        ? null
                        : rows.get(0).get("choice")
        );

        result.put(
                "allowanceAmount",
                rows.isEmpty()
                        ? BigDecimal.ZERO
                        : rows.get(0).get("allowanceAmount")
        );

        // The allowanceAmount field represents
        // the potential own-lunch allowance.
        //
        // Earned allowance is calculated
        // separately using completed attendance.

        return result;
    }

    // =====================================================
    // GET TODAY'S LUNCH
    //
    // GET /api/employee/lunch/today
    //
    // EXISTING ENDPOINT PRESERVED.
    // =====================================================

    @PreAuthorize(
            "hasAnyRole(" +
            "'EMPLOYEE','ADMIN','FACTORY_MANAGER'," +
            "'SALES_MANAGER','DELIVERY_PERSON')"
    )
    @GetMapping("/api/employee/lunch/today")
    public Map<String, Object> myTodayLunch(
            Authentication authentication
    ) {

        long employeeId =
                currentEmployeeId(authentication);

        return readLunch(
                employeeId,
                factoryToday()
        );
    }

    // =====================================================
    // GET LUNCH FOR SELECTED DATE
    //
    // GET /api/employee/lunch/date?date=YYYY-MM-DD
    //
    // EXISTING ENDPOINT PRESERVED.
    //
    // Reading historical choices is allowed.
    //
    // EmployeeLunchPanel sends today's date.
    // =====================================================

    @PreAuthorize(
            "hasAnyRole(" +
            "'EMPLOYEE','ADMIN','FACTORY_MANAGER'," +
            "'SALES_MANAGER','DELIVERY_PERSON')"
    )
    @GetMapping("/api/employee/lunch/date")
    public Map<String, Object> myLunchByDate(
            Authentication authentication,
            @RequestParam String date
    ) {

        long employeeId =
                currentEmployeeId(authentication);

        LocalDate selectedDate =
                parseDate(date);

        return readLunch(
                employeeId,
                selectedDate
        );
    }

    // =====================================================
    // SAVE TODAY'S EMPLOYEE LUNCH
    //
    // SHARED BY:
    //
    // POST /api/employee/lunch/today
    //
    // POST /api/employee/lunch/date
    //
    // IMPORTANT:
    //
    // - TODAY ONLY.
    // - BEFORE DAILY CUTOFF.
    // - NO FINGERPRINT REQUIRED.
    // - RS.150 POTENTIAL ALLOWANCE FOR OWN LUNCH.
    // - NO ALLOWANCE FOR COMPANY LUNCH.
    // - ONE RECORD PER EMPLOYEE PER DATE.
    // =====================================================

    private Map<String, Object> saveLunch(
            long employeeId,
            LocalDate date,
            String selectedChoice
    ) {

        // ---------------------------------------------
        // VALIDATE LUNCH CHOICE
        // ---------------------------------------------

        String choice =
                validateChoice(selectedChoice);

        // ---------------------------------------------
        // VALIDATE TODAY'S DATE AND CUTOFF
        // ---------------------------------------------

        validateSubmissionDate(date);

        // ---------------------------------------------
        // CALCULATE POTENTIAL LUNCH ALLOWANCE
        // ---------------------------------------------

        BigDecimal allowance =
                "OWN".equals(choice)
                        ? OWN_LUNCH_ALLOWANCE
                        : BigDecimal.ZERO;

        // ---------------------------------------------
        // VALIDATE AGAIN IMMEDIATELY BEFORE SAVING
        //
        // Prevent a request that crosses midnight
        // or the daily cutoff from saving.
        // ---------------------------------------------

        validateSubmissionDate(date);

        // ---------------------------------------------
        // INSERT OR UPDATE LUNCH CHOICE
        //
        // Uses existing PostgreSQL table.
        //
        // Unique constraint:
        // (employee_id, lunch_date)
        //
        // If employee already selected lunch today,
        // update the existing record before cutoff.
        // ---------------------------------------------

        jdbc.update(
                """
                INSERT INTO public.employee_lunch_choices (
                    employee_id,
                    lunch_date,
                    lunch_choice,
                    allowance_amount
                )

                VALUES (?, ?, ?, ?)

                ON CONFLICT (employee_id, lunch_date)

                DO UPDATE SET

                    lunch_choice =
                        EXCLUDED.lunch_choice,

                    allowance_amount =
                        EXCLUDED.allowance_amount,

                    updated_at =
                        CURRENT_TIMESTAMP
                """,
                employeeId,
                Date.valueOf(date),
                choice,
                allowance
        );

        // ---------------------------------------------
        // RESPONSE
        // ---------------------------------------------

        Map<String, Object> response =
                new HashMap<>();

        response.put(
                "saved",
                true
        );

        response.put(
                "employeeId",
                employeeId
        );

        response.put(
                "lunchDate",
                date.toString()
        );

        response.put(
                "choice",
                choice
        );

        response.put(
                "allowanceAmount",
                allowance
        );

        response.put(
                "message",
                "Today's lunch choice saved successfully"
        );

        return response;
    }

    // =====================================================
    // POST TODAY'S LUNCH
    //
    // POST /api/employee/lunch/today
    //
    // EXISTING ENDPOINT PRESERVED.
    //
    // Request body:
    //
    // {
    //   "choice": "OWN"
    // }
    //
    // OR:
    //
    // {
    //   "choice": "COMPANY"
    // }
    //
    // Date is automatically set to today.
    // =====================================================

    @Transactional
    @PreAuthorize(
            "hasAnyRole(" +
            "'EMPLOYEE','ADMIN','FACTORY_MANAGER'," +
            "'SALES_MANAGER','DELIVERY_PERSON')"
    )
    @PostMapping("/api/employee/lunch/today")
    public Map<String, Object> saveMyTodayLunch(
            Authentication authentication,
            @RequestBody LunchChoiceRequest request
    ) {

        long employeeId =
                currentEmployeeId(authentication);

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch choice is required"
            );
        }

        return saveLunch(
                employeeId,
                factoryToday(),
                request.choice()
        );
    }

    // =====================================================
    // POST LUNCH FOR TODAY'S DATE
    //
    // POST /api/employee/lunch/date
    //
    // Used by updated EmployeeLunchPanel.jsx.
    //
    // Request body:
    //
    // {
    //   "date": "YYYY-MM-DD",
    //   "choice": "OWN"
    // }
    //
    // OR:
    //
    // {
    //   "date": "YYYY-MM-DD",
    //   "choice": "COMPANY"
    // }
    //
    // Backend rejects any date other than today.
    // =====================================================

    @Transactional
    @PreAuthorize(
            "hasAnyRole(" +
            "'EMPLOYEE','ADMIN','FACTORY_MANAGER'," +
            "'SALES_MANAGER','DELIVERY_PERSON')"
    )
    @PostMapping("/api/employee/lunch/date")
    public Map<String, Object> saveMyLunchByDate(
            Authentication authentication,
            @RequestBody LunchChoiceRequest request
    ) {

        long employeeId =
                currentEmployeeId(authentication);

        if (request == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Lunch request is required"
            );
        }

        LocalDate selectedDate =
                parseDate(request.date());

        return saveLunch(
                employeeId,
                selectedDate,
                request.choice()
        );
    }

    // =====================================================
    // MONTHLY EMPLOYEE LUNCH SUMMARY
    //
    // GET /api/employee/lunch/month?month=YYYY-MM
    //
    // EXISTING FUNCTIONALITY PRESERVED.
    //
    // OWN:
    // Employee brings lunch from home.
    //
    // COMPANY:
    // Company provides lunch.
    //
    // EXPECTED ALLOWANCE:
    // Own lunch days * Rs.150.
    //
    // EARNED ALLOWANCE:
    // Own lunch days with qualifying completed
    // fingerprint attendance.
    //
    // Historical lunch data remains available.
    // =====================================================

    @PreAuthorize(
            "hasAnyRole(" +
            "'EMPLOYEE','ADMIN','FACTORY_MANAGER'," +
            "'SALES_MANAGER','DELIVERY_PERSON')"
    )
    @GetMapping("/api/employee/lunch/month")
    public Map<String, Object> myMonthlyLunch(
            Authentication authentication,
            @RequestParam(required = false) String month
    ) {

        long employeeId =
                currentEmployeeId(authentication);

        YearMonth selectedMonth;

        try {

            selectedMonth =
                    month == null || month.isBlank()
                            ? YearMonth.from(factoryToday())
                            : YearMonth.parse(month);

        } catch (DateTimeParseException ex) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Month must use YYYY-MM format"
            );
        }

        LocalDate start =
                selectedMonth.atDay(1);

        LocalDate end =
                selectedMonth.plusMonths(1).atDay(1);

        // ---------------------------------------------
        // LOAD MONTHLY LUNCH RECORDS
        //
        // Attendance is only used to determine
        // earned allowance, not lunch submission.
        // ---------------------------------------------

        List<Map<String, Object>> rows =
                jdbc.queryForList(
                        """
                        SELECT
                            l.lunch_date AS "lunchDate",

                            l.lunch_choice AS "choice",

                            l.allowance_amount
                                AS "potentialAllowance",

                            EXISTS (
                                SELECT 1

                                FROM public.attendance a

                                WHERE a.employee_id =
                                      l.employee_id

                                  AND a.check_in_time::date =
                                      l.lunch_date

                                  AND a.check_out_time IS NOT NULL

                                  AND a.check_out_time >
                                      a.check_in_time

                            ) AS "attendanceCompleted"

                        FROM public.employee_lunch_choices l

                        WHERE l.employee_id = ?

                          AND l.lunch_date >= ?

                          AND l.lunch_date < ?

                        ORDER BY l.lunch_date DESC
                        """,
                        employeeId,
                        Date.valueOf(start),
                        Date.valueOf(end)
                );

        int ownLunchDays = 0;

        int companyLunchDays = 0;

        int eligibleOwnLunchDays = 0;

        // ---------------------------------------------
        // CALCULATE COUNTS
        // ---------------------------------------------

        for (Map<String, Object> row : rows) {

            String choice =
                    String.valueOf(
                            row.get("choice")
                    );

            boolean completed =
                    Boolean.TRUE.equals(
                            row.get("attendanceCompleted")
                    );

            if ("OWN".equals(choice)) {

                ownLunchDays++;

                if (completed) {

                    eligibleOwnLunchDays++;
                }

            } else if ("COMPANY".equals(choice)) {

                companyLunchDays++;
            }
        }

        // ---------------------------------------------
        // EARNED ALLOWANCE
        //
        // ONLY OWN LUNCH DAYS WITH COMPLETED
        // ATTENDANCE ARE INCLUDED.
        // ---------------------------------------------

        BigDecimal earnedAllowance =
                OWN_LUNCH_ALLOWANCE.multiply(
                        BigDecimal.valueOf(
                                eligibleOwnLunchDays
                        )
                );

        // ---------------------------------------------
        // EXPECTED ALLOWANCE
        //
        // ALL SAVED OWN LUNCH DAYS.
        // ---------------------------------------------

        BigDecimal expectedAllowance =
                OWN_LUNCH_ALLOWANCE.multiply(
                        BigDecimal.valueOf(
                                ownLunchDays
                        )
                );

        // ---------------------------------------------
        // RESPONSE
        // ---------------------------------------------

        Map<String, Object> result =
                new HashMap<>();

        result.put(
                "employeeId",
                employeeId
        );

        result.put(
                "month",
                selectedMonth.toString()
        );

        result.put(
                "ownLunchDays",
                ownLunchDays
        );

        result.put(
                "companyLunchDays",
                companyLunchDays
        );

        result.put(
                "eligibleOwnLunchDays",
                eligibleOwnLunchDays
        );

        result.put(
                "expectedLunchAllowance",
                expectedAllowance
        );

        result.put(
                "lunchAllowance",
                earnedAllowance
        );

        result.put(
                "records",
                rows
        );

        return result;
    }

    // =====================================================
    // FACTORY MANAGER LUNCH SUMMARY
    //
    // Shows ONLY employees whose employee-table
    // job role is EMPLOYEE.
    //
    // Existing behavior preserved:
    //
    // - Employee name
    // - Own lunch selection
    // - Company lunch selection
    // - Pending lunch selection
    // - Total employee count
    // - Meals to prepare
    //
    // No role column is returned.
    //
    // No fingerprint required to count selections.
    // =====================================================

    private Map<String, Object> managerLunchForDate(
            LocalDate selectedDate
    ) {

        // ---------------------------------------------
        // FETCH ACTIVE EMPLOYEES ONLY
        //
        // Exclude Admin, Managers and other roles.
        // ---------------------------------------------

        List<Map<String, Object>> employees =
                jdbc.queryForList(
                        """
                        SELECT

                            e.id AS "employeeId",

                            e.full_name AS "fullName",

                            COALESCE(
                                l.lunch_choice,
                                'PENDING'
                            ) AS "choice",

                            COALESCE(
                                l.allowance_amount,
                                0
                            ) AS "allowanceAmount"

                        FROM public.employee e

                        LEFT JOIN public.employee_lunch_choices l

                            ON l.employee_id = e.id

                           AND l.lunch_date = ?

                        WHERE UPPER(TRIM(e.status)) =
                              'ACTIVE'

                          AND UPPER(TRIM(e.role)) =
                              'EMPLOYEE'

                        ORDER BY e.full_name, e.id
                        """,
                        Date.valueOf(selectedDate)
                );

        int ownCount = 0;

        int companyCount = 0;

        int pendingCount = 0;

        // ---------------------------------------------
        // COUNT EMPLOYEE LUNCH SELECTIONS
        // ---------------------------------------------

        for (Map<String, Object> employee : employees) {

            String choice =
                    String.valueOf(
                            employee.get("choice")
                    ).trim().toUpperCase(Locale.ROOT);

            switch (choice) {

                case "OWN":
                    ownCount++;
                    break;

                case "COMPANY":
                    companyCount++;
                    break;

                default:
                    pendingCount++;
                    break;
            }
        }

        // ---------------------------------------------
        // FACTORY MANAGER RESPONSE
        // ---------------------------------------------

        Map<String, Object> result =
                new HashMap<>();

        result.put(
                "date",
                selectedDate.toString()
        );

        result.put(
                "totalEmployees",
                employees.size()
        );

        result.put(
                "ownLunchCount",
                ownCount
        );

        result.put(
                "companyLunchCount",
                companyCount
        );

        result.put(
                "pendingCount",
                pendingCount
        );

        // Only confirmed company lunch selections
        // are included in mealsToPrepare.

        result.put(
                "mealsToPrepare",
                companyCount
        );

        result.put(
                "employees",
                employees
        );

        return result;
    }

    // =====================================================
    // FACTORY MANAGER TODAY'S LUNCH COUNT
    //
    // GET /api/factory-manager/lunch/today
    //
    // EXISTING ENDPOINT PRESERVED.
    // =====================================================

    @PreAuthorize(
            "hasAnyRole('ADMIN','FACTORY_MANAGER')"
    )
    @GetMapping("/api/factory-manager/lunch/today")
    public Map<String, Object> managerTodayLunch() {

        return managerLunchForDate(
                factoryToday()
        );
    }

    // =====================================================
    // FACTORY MANAGER LUNCH COUNT BY DATE
    //
    // GET /api/factory-manager/lunch/date?date=YYYY-MM-DD
    //
    // EXISTING ENDPOINT PRESERVED.
    //
    // Manager can continue viewing historical
    // records and any existing dated records.
    //
    // Employees can only SUBMIT for today.
    // =====================================================

    @PreAuthorize(
            "hasAnyRole('ADMIN','FACTORY_MANAGER')"
    )
    @GetMapping("/api/factory-manager/lunch/date")
    public Map<String, Object> managerLunchByDate(
            @RequestParam String date
    ) {

        LocalDate selectedDate =
                parseDate(date);

        return managerLunchForDate(
                selectedDate
        );
    }
}
