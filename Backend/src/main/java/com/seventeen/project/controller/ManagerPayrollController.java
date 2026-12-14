
package com.seventeen.project.controller;

import com.seventeen.project.service.EmployeePayrollService;

import java.math.BigDecimal;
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

    // DEPENDENCIES
    private final EmployeePayrollService payrollService;

    private final JdbcTemplate jdbc;

    // CONSTRUCTOR
    public ManagerPayrollController(
            EmployeePayrollService payrollService,
            JdbcTemplate jdbc
    ) {
        this.payrollService = payrollService;
        this.jdbc = jdbc;
    }

    // FACTORY MANAGER - GET ACTIVE EMPLOYEES
@PreAuthorize("hasRole('FACTORY_MANAGER')")
@GetMapping("/employees")
public List<Map<String, Object>> getEmployees() {

    return jdbc.queryForList(
            """
            SELECT
                e.id AS "employeeId",

                e.full_name AS "fullName",

                e.role AS "role",

                e.status AS "status",

                CASE
                    WHEN EXISTS (
                        SELECT 1
                        FROM public.employee_pay_settings s
                        WHERE s.employee_id = e.id
                    )
                    THEN TRUE
                    ELSE FALSE
                END AS "salaryConfigured"

            FROM public.employee e

            WHERE UPPER(TRIM(e.status)) = 'ACTIVE'

            ORDER BY e.full_name, e.id
            """
    );
}

    // FACTORY MANAGER - MONTHLY PAYROLL LIST
    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @GetMapping("/manager")
    public List<Map<String, Object>> managerPayroll(
            @RequestParam(required = false) String month
    ) {

        YearMonth selectedMonth =
                payrollService.parseMonth(month);

        return payrollService.listPayroll(
                selectedMonth
        );
    }

    // FACTORY MANAGER - CALCULATE SALARY PREVIEW
    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/preview/{employeeId}")
    public EmployeePayrollService.PayrollPreview
            calculatePreview(

            @PathVariable long employeeId,

            @RequestParam(required = false)
            String month
    ) {

        if (employeeId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid employee ID"
            );
        }

        YearMonth selectedMonth =
                payrollService.parseMonth(month);

        return payrollService.calculatePreview(
                employeeId,
                selectedMonth
        );
    }

    // FACTORY MANAGER - GENERATE PAYROLL DRAFT
    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/draft/{employeeId}")
    public Map<String, Object> generateDraft(

            @PathVariable long employeeId,

            @RequestParam(required = false)
            String month
    ) {

        if (employeeId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid employee ID"
            );
        }

        YearMonth selectedMonth =
                payrollService.parseMonth(month);

        return payrollService.generateDraft(
                employeeId,
                selectedMonth
        );
    }

    // FACTORY MANAGER - VERIFY AND APPROVE PAYROLL
    @PreAuthorize("hasRole('FACTORY_MANAGER')")
    @PostMapping("/approve/{payrollId}")
    public Map<String, Object> approvePayroll(

            @PathVariable long payrollId,

            Principal principal
    ) {

        if (payrollId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid payroll ID"
            );
        }

        if (principal == null ||
                principal.getName() == null ||
                principal.getName().isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Manager authentication is required"
            );
        }

        // Existing EmployeePayrollService performs
        // a conditional database update:
        //
        // PENDING -> APPROVED
        //
        // Already-approved records cannot be
        // approved again using this operation.

        return payrollService.approvePayroll(
                payrollId,
                principal.getName()
        );
    }

    // ADMIN - READ-ONLY APPROVED SALARY SUMMARY
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/admin/summary")
    public Map<String, Object> adminSalarySummary(
            @RequestParam(required = false) String month
    ) {

        YearMonth selectedMonth =
                payrollService.parseMonth(month);

        Date payrollDate =
                Date.valueOf(selectedMonth.atDay(1));

        // APPROVED SALARY ALLOCATIONS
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

        // TOTAL APPROVED SALARY ALLOCATIONS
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

        // RESPONSE
        Map<String, Object> result =
                new HashMap<>();

        result.put(
                "month",
                selectedMonth.toString()
        );

        result.put(
                "approvedEmployees",
                totals.get("approvedEmployees")
        );

        result.put(
                "totalGrossSalary",
                totals.get("totalGrossSalary")
        );

        result.put(
                "totalNetSalary",
                totals.get("totalNetSalary")
        );

        result.put(
                "totalLunchAllowance",
                totals.get("totalLunchAllowance")
        );

        result.put(
                "totalEmployeeEpf",
                totals.get("totalEmployeeEpf")
        );

        result.put(
                "totalEmployerEpf",
                totals.get("totalEmployerEpf")
        );

        result.put(
                "totalEmployerEtf",
                totals.get("totalEmployerEtf")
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
