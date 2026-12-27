package com.seventeen.project.controller;

import com.seventeen.project.service.EmployeePayrollService;

import java.sql.Date;
import java.security.Principal;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/payroll")
public class ManagerPayrollController {

    // =====================================================
    // EXISTING DEPENDENCIES
    // =====================================================

    private final EmployeePayrollService payrollService;

    private final JdbcTemplate jdbc;

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public ManagerPayrollController(

            EmployeePayrollService payrollService,

            JdbcTemplate jdbc

    ) {

        this.payrollService = payrollService;

        this.jdbc = jdbc;
    }

    // =====================================================
    // UPDATED FACTORY MANAGER - GET ACTIVE EMPLOYEES
    //
    // GET /api/payroll/employees
    //
    // Optional:
    //
    // GET /api/payroll/employees?month=2026-12
    //
    // Supports all existing employee roles:
    //
    // - Admin
    // - Factory Manager
    // - Sales Manager
    // - Sales Representative
    // - Delivery Person
    // - Employee
    // - Outlet Manager
    //
    // IMPORTANT:
    //
    // Outlet Managers do not require fingerprint
    // enrollment to appear in Payroll Management.
    //
    // Employees are retrieved from public.employee.
    //
    // Outlet Managers use the existing association:
    //
    // employee.id
    //       |
    // app_users.employee_id
    //       |
    // app_users.id
    //       |
    // outlet_manager_shifts.manager_user_id
    //
    // No employee IDs or account IDs are hardcoded.
    //
    // Existing response fields are preserved.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @GetMapping("/employees")
    public List<Map<String, Object>> getEmployees(

            @RequestParam(required = false)
            String month

    ) {

        // =============================================
        // RESOLVE SELECTED PAYROLL MONTH
        //
        // If no month is supplied, the existing
        // payroll service uses the current factory month.
        // =============================================

        YearMonth selectedMonth =
                payrollService.parseMonth(
                        month
                );

        // =============================================
        // SALARY SETTINGS EFFECTIVE DATE
        //
        // Retrieve the latest salary configuration
        // effective on or before the selected month's
        // final calendar date.
        //
        // Matches EmployeePayrollService.
        // =============================================

        Date salaryEffectiveDate =
                Date.valueOf(
                        selectedMonth.atEndOfMonth()
                );

        // =============================================
        // UPDATED EMPLOYEE AND SALARY SETTINGS QUERY
        //
        // Step 1:
        // Retrieve active, non-archived employees.
        //
        // Step 2:
        // Normalize employee roles.
        //
        // Step 3:
        // Retrieve one applicable salary configuration.
        //
        // Step 4:
        // Identify the correct attendance source.
        //
        // Step 5:
        // Verify the existing Outlet Manager account
        // association.
        //
        // IMPORTANT:
        //
        // No fingerprint_slot filter.
        //
        // No INNER JOIN with attendance.
        //
        // No INNER JOIN with app_users.
        //
        // No mandatory salary settings filter.
        //
        // An employee remains visible even if salary
        // settings or login associations are missing.
        // =============================================

        return jdbc.queryForList(
                """
                WITH eligible_employees AS (

                    SELECT

                        e.id,

                        e.full_name,

                        e.role,

                        e.status,

                        UPPER(
                            REPLACE(
                                TRIM(
                                    REGEXP_REPLACE(
                                        COALESCE(
                                            e.role::TEXT,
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
                        ) AS normalized_role

                    FROM public.employee e

                    WHERE UPPER(
                        TRIM(e.status::TEXT)
                    ) = 'ACTIVE'

                      AND e.removed_at IS NULL

                )

                SELECT

                    e.id AS "employeeId",

                    e.full_name AS "fullName",

                    -- ==================================
                    -- EMPLOYEE ROLE
                    --
                    -- Normalize Outlet Manager display
                    -- values for frontend compatibility.
                    --
                    -- All other employee role values
                    -- remain unchanged.
                    -- ==================================

                    CASE

                        WHEN e.normalized_role =
                             'OUTLET_MANAGER'

                        THEN 'Outlet Manager'

                        ELSE e.role::TEXT

                    END AS "role",

                    e.status AS "status",

                    -- ==================================
                    -- SALARY CONFIGURATION STATUS
                    --
                    -- Employees without salary settings
                    -- remain visible in the dropdown.
                    -- ==================================

                    CASE

                        WHEN salary_settings.employee_id
                             IS NOT NULL

                        THEN TRUE

                        ELSE FALSE

                    END AS "salaryConfigured",

                    -- ==================================
                    -- EMPLOYEE SALARY SETTINGS
                    -- ==================================

                    salary_settings.pay_type
                        AS "payType",

                    salary_settings.hourly_rate
                        AS "hourlyRate",

                    salary_settings.monthly_basic_salary
                        AS "monthlyBasicSalary",

                    salary_settings.standard_daily_hours
                        AS "standardDailyHours",

                    -- ==================================
                    -- FIXED OVERTIME HOURLY RATE
                    --
                    -- Example:
                    --
                    -- Outlet Manager monthly salary:
                    -- LKR 30,000
                    --
                    -- Overtime hourly rate:
                    -- LKR 250
                    --
                    -- NULL indicates that a fixed
                    -- hourly overtime rate has not
                    -- been configured.
                    --
                    -- An explicit zero is a valid rate.
                    -- ==================================

                    salary_settings.overtime_hourly_rate
                        AS "overtimeHourlyRate",

                    -- ==================================
                    -- LEGACY OVERTIME MULTIPLIER
                    --
                    -- Preserved for employees registered
                    -- before the fixed-rate update.
                    -- ==================================

                    salary_settings.overtime_multiplier
                        AS "overtimeMultiplier",

                    -- ==================================
                    -- FIXED OVERTIME CONFIGURATION STATUS
                    -- ==================================

                    CASE

                        WHEN salary_settings
                                .overtime_hourly_rate
                             IS NOT NULL

                             AND salary_settings
                                .overtime_hourly_rate >= 0

                        THEN TRUE

                        ELSE FALSE

                    END AS "overtimeRateConfigured",

                    -- ==================================
                    -- OVERTIME CALCULATION MODE
                    --
                    -- FIXED_RATE:
                    -- Fixed overtime hourly payment.
                    --
                    -- LEGACY_MULTIPLIER:
                    -- Existing multiplier configuration.
                    --
                    -- NOT_CONFIGURED:
                    -- No usable overtime configuration.
                    -- ==================================

                    CASE

                        WHEN salary_settings
                                .overtime_hourly_rate
                             IS NOT NULL

                             AND salary_settings
                                .overtime_hourly_rate >= 0

                        THEN 'FIXED_RATE'

                        WHEN salary_settings
                                .overtime_hourly_rate
                             IS NULL

                             AND salary_settings
                                .overtime_multiplier
                             IS NOT NULL

                             AND salary_settings
                                .overtime_multiplier >= 1

                        THEN 'LEGACY_MULTIPLIER'

                        ELSE 'NOT_CONFIGURED'

                    END AS "overtimeCalculationMode",

                    -- ==================================
                    -- SALARY EFFECTIVE DATE
                    -- ==================================

                    salary_settings.effective_from
                        AS "salaryEffectiveFrom",

                    -- ==================================
                    -- ATTENDANCE SOURCE
                    --
                    -- Outlet Managers:
                    -- outlet_manager_shifts
                    --
                    -- Other employees:
                    -- attendance
                    --
                    -- Outlet Managers are not required
                    -- to have fingerprint slots.
                    -- ==================================

                    CASE

                        WHEN e.normalized_role =
                             'OUTLET_MANAGER'

                        THEN 'OUTLET_SHIFT'

                        ELSE 'FINGERPRINT'

                    END AS "attendanceSource",

                    -- ==================================
                    -- OUTLET MANAGER ACCOUNT ASSOCIATION
                    --
                    -- Dynamically verify the existing
                    -- Outlet Manager login account.
                    --
                    -- TRUE:
                    -- Exactly one Outlet Manager account
                    -- is linked to this employee.
                    --
                    -- FALSE:
                    -- No account or multiple Outlet
                    -- Manager accounts are linked.
                    --
                    -- NULL:
                    -- Employee is not an Outlet Manager.
                    --
                    -- Disabled historical accounts are
                    -- not excluded from this association
                    -- check because historical payroll
                    -- may still require their shifts.
                    --
                    -- This query never creates or
                    -- modifies user accounts.
                    -- ==================================

                    CASE

                        WHEN e.normalized_role =
                             'OUTLET_MANAGER'

                        THEN (

                            SELECT COUNT(*) = 1

                            FROM public.app_users u

                            WHERE u.employee_id = e.id

                              AND UPPER(
                                  REPLACE(
                                      TRIM(
                                          REGEXP_REPLACE(
                                              COALESCE(
                                                  u.role::TEXT,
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

                        )

                        ELSE NULL::BOOLEAN

                    END AS "outletAccountLinked"

                FROM eligible_employees e

                -- ======================================
                -- LATEST APPLICABLE EMPLOYEE SALARY
                --
                -- LEFT JOIN LATERAL returns at most
                -- one salary settings row per employee.
                --
                -- Employees without salary settings
                -- are still included.
                --
                -- This prevents duplicate dropdown
                -- entries caused by salary history.
                -- ======================================

                LEFT JOIN LATERAL (

                    SELECT

                        s.employee_id,

                        s.pay_type,

                        s.hourly_rate,

                        s.monthly_basic_salary,

                        s.standard_daily_hours,

                        s.overtime_multiplier,

                        s.overtime_hourly_rate,

                        s.effective_from

                    FROM public.employee_pay_settings s

                    WHERE s.employee_id = e.id

                      AND s.effective_from <= ?

                    ORDER BY s.effective_from DESC

                    LIMIT 1

                ) salary_settings ON TRUE

                -- ======================================
                -- DISPLAY EMPLOYEES ALPHABETICALLY
                --
                -- Existing employee ordering preserved.
                -- ======================================

                ORDER BY e.full_name, e.id
                """,

                salaryEffectiveDate
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - MONTHLY PAYROLL LIST
    //
    // GET /api/payroll/manager?month=YYYY-MM
    //
    // Existing functionality preserved.
    //
    // Includes regular employee payroll and
    // Outlet Manager payroll records.
    //
    // EmployeePayrollService provides the saved
    // monthly payroll response.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @GetMapping("/manager")
    public List<Map<String, Object>> managerPayroll(

            @RequestParam(required = false)
            String month

    ) {

        YearMonth selectedMonth =
                payrollService.parseMonth(
                        month
                );

        return payrollService.listPayroll(
                selectedMonth
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - CALCULATE SALARY PREVIEW
    //
    // POST /api/payroll/preview/{employeeId}
    //
    // Optional:
    //
    // ?month=YYYY-MM
    //
    // Existing endpoint and response type preserved.
    //
    // EmployeePayrollService handles:
    //
    // 1. Factory employee fingerprint attendance.
    //
    // 2. Outlet Manager shift attendance.
    //
    // 3. Monthly basic salaries.
    //
    // 4. Hourly salary calculations.
    //
    // 5. Actual eligible overtime hours.
    //
    // 6. Fixed overtime hourly rates.
    //
    // 7. Legacy overtime multipliers.
    //
    // 8. Existing lunch allowances and deductions.
    //
    // No payroll is saved or approved here.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/preview/{employeeId}")
    public EmployeePayrollService.PayrollPreview
            calculatePreview(

                    @PathVariable
                    long employeeId,

                    @RequestParam(required = false)
                    String month

            ) {

        // =============================================
        // EXISTING EMPLOYEE ID VALIDATION
        // =============================================

        if (employeeId <= 0) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid employee ID"
            );
        }

        // =============================================
        // SELECT PAYROLL MONTH
        // =============================================

        YearMonth selectedMonth =
                payrollService.parseMonth(
                        month
                );

        // =============================================
        // CALCULATE PAYROLL PREVIEW
        //
        // EmployeePayrollService determines the
        // employee's attendance source dynamically.
        //
        // Outlet Managers use completed shifts
        // associated with their existing login.
        //
        // Factory employees use fingerprint attendance.
        //
        // Salary amounts and overtime rates are
        // retrieved from the database.
        //
        // Salary amounts are not accepted directly
        // from the frontend.
        // =============================================

        return payrollService.calculatePreview(

                employeeId,

                selectedMonth
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - GENERATE PAYROLL DRAFT
    //
    // POST /api/payroll/draft/{employeeId}
    //
    // Existing functionality preserved.
    //
    // Supports both factory employees and
    // Outlet Manager employees.
    //
    // The payroll service calculates and saves:
    //
    // - Completed working days
    // - Regular working hours
    // - Eligible overtime hours
    // - Regular salary
    // - Overtime pay
    // - Eligible lunch allowances
    // - Existing contribution calculations
    // - Gross salary
    // - Net salary
    //
    // Payroll status remains PENDING.
    //
    // Factory Manager approval is a separate action.
    //
    // Existing approved payroll protection remains
    // inside EmployeePayrollService.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/draft/{employeeId}")
    public Map<String, Object> generateDraft(

            @PathVariable
            long employeeId,

            @RequestParam(required = false)
            String month

    ) {

        // =============================================
        // EXISTING EMPLOYEE ID VALIDATION
        // =============================================

        if (employeeId <= 0) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid employee ID"
            );
        }

        // =============================================
        // SELECT PAYROLL MONTH
        // =============================================

        YearMonth selectedMonth =
                payrollService.parseMonth(
                        month
                );

        // =============================================
        // GENERATE PAYROLL DRAFT
        //
        // The same endpoint supports all eligible
        // employee roles, including Outlet Managers.
        // =============================================

        return payrollService.generateDraft(

                employeeId,

                selectedMonth
        );
    }

    // =====================================================
    // EXISTING FACTORY MANAGER - VERIFY AND APPROVE PAYROLL
    //
    // POST /api/payroll/approve/{payrollId}
    //
    // ONLY FACTORY_MANAGER CAN APPROVE.
    //
    // Admin cannot approve employee salary records.
    //
    // Existing approval process preserved.
    //
    // PENDING -> APPROVED
    //
    // Applies to both factory employee payroll
    // and Outlet Manager payroll.
    // =====================================================

    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/approve/{payrollId}")
    public Map<String, Object> approvePayroll(

            @PathVariable
            long payrollId,

            Principal principal

    ) {

        // =============================================
        // EXISTING PAYROLL ID VALIDATION
        // =============================================

        if (payrollId <= 0) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid payroll ID"
            );
        }

        // =============================================
        // EXISTING MANAGER AUTHENTICATION VALIDATION
        // =============================================

        if (

                principal == null

                ||

                principal.getName() == null

                ||

                principal.getName().isBlank()

        ) {

            throw new ResponseStatusException(

                    HttpStatus.UNAUTHORIZED,

                    "Manager authentication is required"
            );
        }

        // =============================================
        // EXISTING PAYROLL APPROVAL PROCESS
        //
        // EmployeePayrollService performs the existing
        // conditional database status update.
        //
        // Only pending payroll records can become
        // approved.
        //
        // Previously approved records are protected
        // by the existing service implementation.
        // =============================================

        return payrollService.approvePayroll(

                payrollId,

                principal.getName()
        );
    }

    // =====================================================
    // EXISTING ADMIN - READ-ONLY APPROVED SALARY SUMMARY
    //
    // GET /api/payroll/admin/summary?month=YYYY-MM
    //
    // Admin can view approved salary allocations.
    //
    // Admin cannot create, modify or approve payroll
    // through this endpoint.
    //
    // Existing response fields and total calculations
    // are preserved.
    //
    // Outlet Manager approved salary records are
    // automatically included.
    //
    // Previously approved salaries are retrieved
    // from saved payroll records.
    //
    // Current salary settings are not used to
    // recalculate historical approved payroll.
    // =====================================================

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/admin/summary")
    public Map<String, Object> adminSalarySummary(

            @RequestParam(required = false)
            String month

    ) {

        // =============================================
        // EXISTING SELECTED PAYROLL MONTH
        // =============================================

        YearMonth selectedMonth =
                payrollService.parseMonth(
                        month
                );

        Date payrollDate =
                Date.valueOf(
                        selectedMonth.atDay(1)
                );

        // =============================================
        // EXISTING APPROVED SALARY ALLOCATIONS
        //
        // Includes all approved employee salaries,
        // regardless of employee role.
        //
        // Outlet Manager payroll is included through
        // the existing employee relationship.
        //
        // Historical archived employees are not
        // excluded from approved payroll history.
        // =============================================

        List<Map<String, Object>> allocations =
                jdbc.queryForList(
                        """
                        SELECT

                            p.id AS "payrollId",

                            p.employee_id AS "employeeId",

                            e.full_name AS "employeeName",

                            p.payroll_month AS "payrollMonth",

                            p.regular_pay AS "regularPay",

                            p.overtime_pay AS "overtimePay",

                            p.lunch_allowance AS "lunchAllowance",

                            p.gross_salary AS "grossSalary",

                            p.epf_employee AS "epfEmployee",

                            p.epf_employer AS "epfEmployer",

                            p.etf_employer AS "etfEmployer",

                            p.net_salary AS "netSalary",

                            p.status AS "status",

                            p.approved_at AS "approvedAt"

                        FROM public.employee_monthly_payroll p

                        JOIN public.employee e
                          ON e.id = p.employee_id

                        WHERE p.payroll_month = ?

                          AND p.status = 'APPROVED'

                        ORDER BY e.full_name, e.id
                        """,

                        payrollDate
                );

        // =============================================
        // EXISTING TOTAL APPROVED SALARY ALLOCATIONS
        //
        // Includes approved Outlet Manager payroll.
        //
        // Gross salary already includes overtime pay.
        //
        // Overtime is not added a second time.
        //
        // Existing historical approved payroll
        // amounts remain unchanged.
        // =============================================

        Map<String, Object> totals =
                jdbc.queryForMap(
                        """
                        SELECT

                            COUNT(*) AS "approvedEmployees",

                            COALESCE(
                                SUM(gross_salary), 0
                            ) AS "totalGrossSalary",

                            COALESCE(
                                SUM(net_salary), 0
                            ) AS "totalNetSalary",

                            COALESCE(
                                SUM(lunch_allowance), 0
                            ) AS "totalLunchAllowance",

                            COALESCE(
                                SUM(epf_employee), 0
                            ) AS "totalEmployeeEpf",

                            COALESCE(
                                SUM(epf_employer), 0
                            ) AS "totalEmployerEpf",

                            COALESCE(
                                SUM(etf_employer), 0
                            ) AS "totalEmployerEtf"

                        FROM public.employee_monthly_payroll

                        WHERE payroll_month = ?

                          AND status = 'APPROVED'
                        """,

                        payrollDate
                );

        // =============================================
        // EXISTING ADMIN SUMMARY RESPONSE
        //
        // All original response fields preserved.
        // =============================================

        Map<String, Object> result =
                new HashMap<>();

        result.put(

                "month",

                selectedMonth.toString()
        );

        result.put(

                "approvedEmployees",

                totals.get(
                        "approvedEmployees"
                )
        );

        result.put(

                "totalGrossSalary",

                totals.get(
                        "totalGrossSalary"
                )
        );

        result.put(

                "totalNetSalary",

                totals.get(
                        "totalNetSalary"
                )
        );

        result.put(

                "totalLunchAllowance",

                totals.get(
                        "totalLunchAllowance"
                )
        );

        result.put(

                "totalEmployeeEpf",

                totals.get(
                        "totalEmployeeEpf"
                )
        );

        result.put(

                "totalEmployerEpf",

                totals.get(
                        "totalEmployerEpf"
                )
        );

        result.put(

                "totalEmployerEtf",

                totals.get(
                        "totalEmployerEtf"
                )
        );

        result.put(

                "allocations",

                allocations
        );

        result.put(

                "readOnly",

                true
        );

        return result;
    }
}