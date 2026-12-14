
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
    // DEPENDENCIES
    //
    // UPDATED:
    //
    // Use EmployeePayrollService instead of directly
    // querying the old employee_payslips table.
    //
    // This ensures the employee dashboard and the
    // manager payroll system use the same payroll
    // records from employee_monthly_payroll.
    // =====================================================

    private final EmployeePayrollService
            employeePayrollService;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public EmployeePayrollController(
            EmployeePayrollService employeePayrollService
    ) {

        this.employeePayrollService =
                employeePayrollService;
    }

    // =====================================================
    // EMPLOYEE: GET MONTHLY APPROVED PAYROLL
    //
    // GET /api/employee/me/payroll?month=YYYY-MM
    //
    // EXAMPLE:
    //
    // GET /api/employee/me/payroll?month=2026-11
    //
    // IMPORTANT:
    //
    // - Employee is identified using authenticated JWT.
    // - No employee ID is accepted from the frontend.
    // - Only APPROVED payroll records are returned.
    // - PENDING payroll details are not exposed.
    // - Missing approved payroll returns available:false.
    // - No 404 is returned for an unavailable payslip.
    //
    // Existing endpoint remains unchanged.
    // =====================================================

    @GetMapping("/payroll")
    public Map<String, Object> myPayroll(
            Principal principal,

            @RequestParam(required = false)
            String month
    ) {

        // =============================================
        // VALIDATE AUTHENTICATION
        // =============================================

        if (principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        // =============================================
        // PARSE REQUESTED MONTH
        //
        // Uses the existing EmployeePayrollService
        // month parser.
        //
        // Format: YYYY-MM
        //
        // If no month is supplied, it defaults to
        // the current month in Asia/Colombo.
        // =============================================

        YearMonth payrollMonth =
                employeePayrollService.parseMonth(
                        month
                );

        // =============================================
        // GET APPROVED PAYROLL FROM SERVICE
        //
        // The service:
        //
        // 1. Resolves the employee's ID using
        //    the authenticated email.
        //
        // 2. Reads from:
        //    public.employee_monthly_payroll
        //
        // 3. Returns only approved payroll.
        //
        // 4. Returns available:false if no approved
        //    payroll exists for the selected month.
        //
        // 5. Includes lunch allowance, EPF, ETF,
        //    overtime and net salary when available.
        // =============================================

        return employeePayrollService.getApprovedPayroll(
                principal.getName(),
                payrollMonth
        );
    }
}
