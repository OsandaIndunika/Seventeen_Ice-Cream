
package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
    // DEPENDENCIES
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

    // Existing monthly working-day divisor.
    // This is a provisional payroll policy.

    private final BigDecimal monthlyStandardDays;

    // Whether the Rs. 150 own-lunch allowance
    // is included in EPF/ETF eligible earnings.

    private final boolean lunchEpfEligible;

    // =====================================================
    // CONSTRUCTOR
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

        if (monthlyStandardDays == null ||
                monthlyStandardDays.signum() <= 0) {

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
    // COMMON HELPERS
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

    private BigDecimal money(
            BigDecimal amount
    ) {

        return (
                amount == null
                        ? ZERO
                        : amount
        ).setScale(
                2,
                RoundingMode.HALF_UP
        );
    }

    private BigDecimal hours(
            BigDecimal minutes
    ) {

        return minutes.divide(
                new BigDecimal("60"),
                4,
                RoundingMode.HALF_UP
        );
    }

    private BigDecimal nonNegative(
            BigDecimal value,
            String name
    ) {

        if (value == null ||
                value.signum() < 0) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    name + " must be zero or greater"
            );
        }

        return value;
    }

    // =====================================================
    // MONTH PARSER
    //
    // Example: 2026-11
    //
    // Uses Asia/Colombo if month is not supplied.
    // =====================================================

    public YearMonth parseMonth(String month) {

        if (month == null ||
                month.isBlank()) {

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
    // FIND EMPLOYEE ID USING LOGGED-IN EMAIL
    //
    // Used by:
    // GET /api/employee/me/payroll
    //
    // Employee identity is obtained from JWT.
    //
    // Never accept an arbitrary employee ID from
    // the frontend for an employee's own payslip.
    // =====================================================

    @Transactional(readOnly = true)
    public long getEmployeeIdByEmail(
            String email
    ) {

        if (email == null ||
                email.isBlank()) {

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

                          AND UPPER(TRIM(e.status)) = 'ACTIVE'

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
    // FIND EMPLOYEE
    //
    // Used during salary calculation.
    //
    // Existing employee fields are preserved.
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

                            status AS "status"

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

        String status = String.valueOf(
                employee.get("status")
        );

        if (!"ACTIVE".equalsIgnoreCase(
                status.trim()
        )) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll cannot be generated for " +
                    "an inactive employee"
            );
        }

        return employee;
    }

    // =====================================================
    // GET EMPLOYEE SALARY SETTINGS
    //
    // Uses:
    // public.employee_pay_settings
    //
    // Supports:
    // HOURLY
    // MONTHLY
    //
    // Existing salary settings behavior preserved.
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
                                AS "overtimeMultiplier"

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
                    "configured for this employee"
            );
        }

        return rows.get(0);
    }

    // =====================================================
    // GET COMPLETED ATTENDANCE BY DATE
    //
    // Uses:
    // public.attendance
    //
    // Multiple attendance sessions on the same day
    // are combined into worked minutes.
    //
    // Employee lunch selection does not create
    // attendance records.
    //
    // Existing working-hours behavior is preserved.
    //
    // Assumes factory-local timestamps.
    // =====================================================

    private List<Map<String, Object>> getDailyAttendance(
            long employeeId,
            YearMonth selectedMonth
    ) {

        LocalDate start =
                selectedMonth.atDay(1);

        LocalDate end =
                selectedMonth.plusMonths(1).atDay(1);

        return jdbc.queryForList(
                """
                SELECT
                    check_in_time::date AS "workDate",

                    SUM(
                        GREATEST(
                            EXTRACT(
                                EPOCH FROM (
                                    check_out_time -
                                    check_in_time
                                )
                            ) / 60.0,
                            0
                        )
                    ) AS "workedMinutes"

                FROM public.attendance

                WHERE employee_id = ?

                  AND check_in_time >= ?

                  AND check_in_time < ?

                  AND check_out_time IS NOT NULL

                  AND check_out_time >
                      check_in_time

                GROUP BY check_in_time::date

                ORDER BY check_in_time::date
                """,
                employeeId,
                Date.valueOf(start),
                Date.valueOf(end)
        );
    }

    // =====================================================
    // ATTENDANCE CALCULATION RESULT
    // =====================================================

    public record AttendanceHours(
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal totalHours,
            int completedWorkDays
    ) {}

    // =====================================================
    // CALCULATE REGULAR AND OVERTIME HOURS
    //
    // Example:
    //
    // Standard daily hours = 8
    // Actual worked hours = 10
    //
    // Regular hours = 8
    // Overtime hours = 2
    //
    // This preserves the existing provisional
    // attendance-based overtime calculation.
    // =====================================================

    public AttendanceHours calculateAttendanceHours(
            long employeeId,
            YearMonth selectedMonth,
            BigDecimal standardDailyHours
    ) {

        if (employeeId <= 0 ||
                selectedMonth == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        if (standardDailyHours == null ||
                standardDailyHours.signum() <= 0) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Standard daily hours must be positive"
            );
        }

        List<Map<String, Object>> records =
                getDailyAttendance(
                        employeeId,
                        selectedMonth
                );

        BigDecimal regularMinutes = ZERO;

        BigDecimal overtimeMinutes = ZERO;

        BigDecimal standardMinutes =
                standardDailyHours.multiply(
                        new BigDecimal("60")
                );

        for (Map<String, Object> record : records) {

            BigDecimal workedMinutes =
                    nonNegative(
                            decimal(
                                    record.get("workedMinutes")
                            ),
                            "Worked minutes"
                    );

            BigDecimal dailyRegular =
                    workedMinutes.min(
                            standardMinutes
                    );

            BigDecimal dailyOvertime =
                    workedMinutes.subtract(
                            dailyRegular
                    );

            regularMinutes =
                    regularMinutes.add(
                            dailyRegular
                    );

            overtimeMinutes =
                    overtimeMinutes.add(
                            dailyOvertime
                    );
        }

        BigDecimal regularHours =
                hours(regularMinutes);

        BigDecimal overtimeHours =
                hours(overtimeMinutes);

        return new AttendanceHours(
                regularHours,
                overtimeHours,
                regularHours.add(overtimeHours),
                records.size()
        );
    }

    // =====================================================
    // PAYROLL PREVIEW RESPONSE
    //
    // Existing fields retained.
    //
    // Compatible with:
    // PayrollManagement.jsx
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
    // FACTORY MANAGER - CALCULATE PAYROLL PREVIEW
    //
    // ONLY FACTORY MANAGER MAY CALCULATE
    // EMPLOYEE PAYROLL THROUGH THIS SERVICE.
    //
    // This does not create or approve payroll.
    //
    // Existing calculation formulas preserved.
    //
    // Daily lunch selection:
    //
    // OWN + qualifying completed attendance:
    // Rs. 150
    //
    // COMPANY:
    // Rs. 0
    //
    // Calculations include every eligible date
    // in the selected month.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional(readOnly = true)
    public PayrollPreview calculatePreview(
            long employeeId,
            YearMonth selectedMonth
    ) {

        if (employeeId <= 0 ||
                selectedMonth == null) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid employee and month are required"
            );
        }

        // =============================================
        // EMPLOYEE DETAILS
        // =============================================

        Map<String, Object> employee =
                findEmployee(employeeId);

        // =============================================
        // SALARY SETTINGS
        // =============================================

        Map<String, Object> settings =
                getPaySettings(
                        employeeId,
                        selectedMonth
                );

        String payType =
                String.valueOf(
                        settings.get("payType")
                ).trim().toUpperCase();

        BigDecimal hourlyRate =
                decimal(
                        settings.get("hourlyRate")
                );

        BigDecimal monthlyBasicSalary =
                decimal(
                        settings.get("monthlyBasicSalary")
                );

        BigDecimal standardDailyHours =
                decimal(
                        settings.get("standardDailyHours")
                );

        BigDecimal overtimeMultiplier =
                decimal(
                        settings.get("overtimeMultiplier")
                );

        // =============================================
        // VALIDATE SALARY SETTINGS
        // =============================================

        if (standardDailyHours.signum() <= 0 ||
                overtimeMultiplier.compareTo(
                        BigDecimal.ONE
                ) < 0) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid salary working-hours settings"
            );
        }

        // =============================================
        // CALCULATE COMPLETED ATTENDANCE
        // =============================================

        AttendanceHours attendance =
                calculateAttendanceHours(
                        employeeId,
                        selectedMonth,
                        standardDailyHours
                );

        // =============================================
        // EXISTING OTHER EARNINGS AND DEDUCTIONS
        //
        // Remain zero until an authorized payroll
        // adjustment workflow is introduced.
        // =============================================

        BigDecimal epfEligibleAllowances = ZERO;

        BigDecimal otherGrossEarnings = ZERO;

        BigDecimal otherDeductions = ZERO;

        PayrollCalculationService.PayrollWithLunchResult
                calculated;

        // =============================================
        // HOURLY EMPLOYEE
        // =============================================

        if ("HOURLY".equals(payType)) {

            calculated =
                    payrollCalculationService
                            .calculateHourlyPayWithLunch(
                                    employeeId,

                                    selectedMonth,

                                    attendance.regularHours(),

                                    attendance.overtimeHours(),

                                    hourlyRate,

                                    overtimeMultiplier,

                                    epfEligibleAllowances,

                                    otherGrossEarnings,

                                    otherDeductions,

                                    lunchEpfEligible
                            );

        // =============================================
        // MONTHLY EMPLOYEE
        // =============================================

        } else if ("MONTHLY".equals(payType)) {

            BigDecimal approvedRegularPay =
                    money(monthlyBasicSalary);

            // Monthly standard hours based on
            // the configured working-day divisor.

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

            BigDecimal approvedOvertimePay =
                    money(
                            attendance.overtimeHours()
                                    .multiply(
                                            equivalentHourlyRate
                                    )
                                    .multiply(
                                            overtimeMultiplier
                                    )
                    );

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

                                    lunchEpfEligible
                            );

        } else {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unsupported pay type: " + payType
            );
        }

        // =============================================
        // COMPLETE PREVIEW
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
    // FACTORY MANAGER - GENERATE PAYROLL DRAFT
    //
    // ONLY FACTORY MANAGER CAN GENERATE.
    //
    // Flow:
    //
    // 1. Calculate salary.
    // 2. Save monthly salary snapshot.
    // 3. Mark payroll PENDING.
    // 4. Factory Manager reviews the saved draft.
    // 5. Factory Manager approves it separately.
    //
    // APPROVED payroll cannot be overwritten.
    //
    // Existing SQL structure and response preserved.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional
    public Map<String, Object> generateDraft(
            long employeeId,
            YearMonth selectedMonth
    ) {

        if (employeeId <= 0 ||
                selectedMonth == null) {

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
                "payrollId", payrollId,

                "employeeId", employeeId,

                "month", selectedMonth.toString(),

                "status", "PENDING",

                "message",
                "Payroll draft generated successfully. " +
                "Factory Manager verification is required."
        );
    }

    // =====================================================
    // FACTORY MANAGER - VERIFY AND APPROVE PAYROLL
    //
    // UPDATED:
    //
    // ONLY FACTORY_MANAGER CAN APPROVE.
    //
    // ADMIN CANNOT APPROVE EMPLOYEE PAYROLL.
    //
    // Admin can still approve customer bank
    // transfers and cheques separately.
    //
    // Payroll verification:
    //
    // PENDING -> APPROVED
    //
    // The authenticated Factory Manager's email
    // is stored in approved_by.
    //
    // Approved salary snapshots cannot be modified
    // using generateDraft().
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @Transactional
    public Map<String, Object> approvePayroll(
            long payrollId,
            String approvedBy
    ) {

        if (payrollId <= 0 ||
                approvedBy == null ||
                approvedBy.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payroll ID and approver are required"
            );
        }

        // =============================================
        // VERIFY THE PAYROLL RECORD EXISTS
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

        if (!"PENDING".equals(currentStatus)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Only pending payroll can be approved"
            );
        }

        // =============================================
        // VERIFY SAVED SALARY VALUES
        //
        // These are basic consistency checks.
        // The Factory Manager must review the
        // actual salary breakdown before approval.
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

        if (grossSalary.signum() < 0 ||
                netSalary.signum() < 0 ||
                lunchAllowance.signum() < 0) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Payroll contains invalid salary amounts"
            );
        }

        // =============================================
        // APPROVE PAYROLL
        //
        // Store Factory Manager identity.
        //
        // This update does not automatically
        // transfer salary payments.
        // =============================================

        int updated = jdbc.update(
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
        // RESPONSE
        // =============================================

        return Map.of(
                "payrollId", payrollId,

                "employeeId",
                payroll.get("employeeId"),

                "status", "APPROVED",

                "approvedBy", approvedBy.trim(),

                "message",
                "Payroll verified and approved " +
                "successfully by Factory Manager"
        );
    }

    // =====================================================
    // EMPLOYEE - GET APPROVED PAYROLL
    //
    // GET /api/employee/me/payroll?month=YYYY-MM
    //
    // This endpoint is used by EmployeeDashboard.jsx.
    //
    // The employee can see ONLY their own
    // approved salary.
    //
    // No approved payroll:
    //
    // HTTP 200
    // available: false
    //
    // Approved payroll:
    //
    // HTTP 200
    // available: true
    // status: APPROVED
    //
    // Pending payroll is never exposed here.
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
        // IDENTIFY EMPLOYEE FROM LOGIN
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
        // NO APPROVED PAYSLIP
        //
        // Normal response, not HTTP 404.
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
    // FACTORY MANAGER - GET MONTHLY PAYROLL LIST
    //
    // GET /api/payroll/manager?month=YYYY-MM
    //
    // Manager can view:
    //
    // - PENDING payroll
    // - APPROVED payroll
    // - Employee salary totals
    // - Attendance
    // - Own-lunch allowance
    // - Verification details
    //
    // Admin does not call this service method.
    // Admin uses:
    //
    // GET /api/payroll/admin/summary
    //
    // All existing response fields retained.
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
