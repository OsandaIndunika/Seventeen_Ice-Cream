package com.seventeen.project.controller;

import java.security.Principal;
import java.time.YearMonth;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.seventeen.project.service.EmployeePayrollService;

@RestController
@RequestMapping("/api/employee/me")
@PreAuthorize("isAuthenticated()")
public class EmployeePayrollController {

    // =====================================================
    // EXISTING DEPENDENCIES
    //
    // EmployeePayrollService is responsible for:
    //
    // 1. Identifying the authenticated employee.
    //
    // 2. Resolving the existing employee account
    //    association using app_users.employee_id.
    //
    // 3. Verifying that the employee record is active
    //    and has not been archived.
    //
    // 4. Retrieving approved monthly payroll.
    //
    // 5. Retrieving saved regular working hours.
    //
    // 6. Retrieving saved overtime working hours.
    //
    // 7. Retrieving regular salary and overtime pay.
    //
    // 8. Retrieving eligible lunch allowances.
    //
    // 9. Retrieving contribution and deduction amounts.
    //
    // 10. Retrieving final gross and net salary.
    //
    // Supports existing authorized employee roles:
    //
    // - Employee
    // - Admin
    // - Factory Manager
    // - Sales Manager
    // - Delivery Person
    // - Outlet Manager
    //
    // Actual endpoint access remains controlled by
    // the existing SecurityConfig.java.
    //
    // Both factory employees and Outlet Managers
    // use the existing approved payroll table:
    //
    // public.employee_monthly_payroll
    //
    // Previously approved salaries are retrieved
    // without recalculating historical amounts.
    // =====================================================

    private final EmployeePayrollService
            employeePayrollService;

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public EmployeePayrollController(

            EmployeePayrollService employeePayrollService

    ) {

        this.employeePayrollService =
                employeePayrollService;
    }

    // =====================================================
    // EMPLOYEE / OUTLET MANAGER
    // GET PERSONAL APPROVED MONTHLY PAYROLL
    //
    // Existing endpoint:
    //
    // GET /api/employee/me/payroll
    //
    // Optional payroll month:
    //
    // GET /api/employee/me/payroll?month=2026-12
    //
    // =====================================================
    // EXISTING APPROVED PAYROLL FUNCTIONALITY
    // =====================================================
    //
    // The approved payroll response supports:
    //
    // - HOURLY salary.
    // - MONTHLY salary.
    // - Completed working days.
    // - Regular working hours.
    // - Eligible overtime working hours.
    // - Fixed overtime payment calculations.
    // - Legacy overtime salary records.
    // - Regular salary payment.
    // - Additional overtime payment.
    // - Eligible factory lunch allowance.
    // - Existing EPF and ETF calculations.
    // - Other earnings.
    // - Other deductions.
    // - Gross salary.
    // - Net salary.
    // - Payroll approval information.
    //
    // Regular salary and overtime payment amounts
    // are calculated during payroll generation.
    //
    // Payment amounts are not recalculated here.
    //
    // =====================================================
    // UPDATED OUTLET MANAGER COMPATIBILITY
    // =====================================================
    //
    // Outlet Manager payroll is saved in the same
    // employee_monthly_payroll table.
    //
    // Existing database relationship:
    //
    // app_users.employee_id
    //           |
    // employee.id
    //           |
    // employee_monthly_payroll.employee_id
    //
    // Outlet Manager attendance calculations are
    // based on completed outlet_manager_shifts.
    //
    // Factory employees use fingerprint attendance.
    //
    // Both attendance sources have already been
    // processed before salary approval.
    //
    // Therefore this controller does not need to
    // query either attendance table directly.
    //
    // Outlet Managers do not require fingerprint
    // enrollment to retrieve approved salaries.
    //
    // Factory employee lunch allowances are excluded
    // from newly calculated Outlet Manager payroll
    // by PayrollCalculationService.
    //
    // No employee IDs, account IDs, salary values
    // or email addresses are hardcoded.
    //
    // =====================================================
    // EXISTING SECURITY RULES
    // =====================================================
    //
    // 1. Identity is obtained from the authenticated
    //    JWT principal.
    //
    // 2. No arbitrary employee ID is accepted from
    //    the frontend.
    //
    // 3. Only payroll belonging to the authenticated
    //    account's linked employee is returned.
    //
    // 4. Only APPROVED payroll records are returned.
    //
    // 5. PENDING payroll records are not exposed.
    //
    // 6. Disabled login accounts cannot retrieve
    //    employee payroll.
    //
    // 7. Inactive and archived employee records
    //    cannot retrieve personal payroll through
    //    the current employee association.
    //
    // 8. Missing approved payroll returns:
    //
    //    available: false
    //    status: NOT_AVAILABLE
    //
    // 9. Missing approved payroll is not treated
    //    as an HTTP 404 error.
    //
    // 10. Existing SecurityConfig authorization
    //     remains unchanged.
    // =====================================================

    @GetMapping("/payroll")
    public Map<String, Object> myPayroll(

            Principal principal,

            @RequestParam(
                    name = "month",
                    required = false
            )
            String month

    ) {

        // =============================================
        // EXISTING AUTHENTICATION VALIDATION
        //
        // The employee identity must come from the
        // authenticated principal.
        //
        // Do not accept an employee ID or email
        // address supplied by the frontend.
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

                    "Authentication required"
            );
        }

        // =============================================
        // RESOLVE AUTHENTICATED EMAIL
        //
        // Compatible with the existing JWT
        // authentication mechanism.
        //
        // Outlet Manager example:
        //
        // Existing authenticated login email
        //             |
        // app_users.employee_id
        //             |
        // Linked employee record
        //
        // The same relationship is used for other
        // authorized employee account roles.
        //
        // The email is always obtained from the
        // authenticated principal.
        // =============================================

        String authenticatedEmail =
                principal.getName().trim();

        // =============================================
        // EXISTING REQUESTED MONTH VALIDATION
        //
        // Expected format:
        //
        // YYYY-MM
        //
        // Example:
        //
        // 2026-12
        //
        // If the month is omitted, the current
        // Asia/Colombo month is used.
        //
        // Invalid month formats are handled
        // by EmployeePayrollService.
        // =============================================

        YearMonth payrollMonth =
                employeePayrollService.parseMonth(

                        month
                );

        // =============================================
        // RETRIEVE APPROVED PERSONAL MONTHLY PAYROLL
        //
        // EmployeePayrollService performs:
        //
        // 1. Resolves employee_id using the
        //    authenticated email address.
        //
        // 2. Verifies the existing account is enabled.
        //
        // 3. Verifies the linked employee is active.
        //
        // 4. Verifies the employee is not archived.
        //
        // 5. Retrieves the APPROVED payroll record
        //    for the selected month.
        //
        // 6. Returns saved completed working days.
        //
        // 7. Returns saved regular working hours.
        //
        // 8. Returns saved overtime working hours.
        //
        // 9. Returns saved regular salary payment.
        //
        // 10. Returns saved overtime payment.
        //
        // 11. Returns saved lunch allowance and
        //     other earnings.
        //
        // 12. Returns saved contribution and
        //     deduction amounts.
        //
        // 13. Returns saved gross and net salary.
        //
        // 14. Returns available:false when approved
        //     payroll is not available.
        //
        // IMPORTANT:
        //
        // Current salary settings must never be used
        // to recalculate approved historical payroll.
        //
        // This endpoint only retrieves approved
        // payroll snapshots.
        //
        // It does not create, update, recalculate
        // or approve salary records.
        //
        // Existing response structure is preserved.
        // =============================================

        return employeePayrollService.getApprovedPayroll(

                authenticatedEmail,

                payrollMonth
        );
    }
}