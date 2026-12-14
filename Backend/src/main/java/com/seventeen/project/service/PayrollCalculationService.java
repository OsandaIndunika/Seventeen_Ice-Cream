
package com.seventeen.project.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Date;
import java.time.LocalDate;
import java.time.YearMonth;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PayrollCalculationService {

    // =====================================================
    // EXISTING EPF AND ETF RATES
    // =====================================================

    private static final BigDecimal EPF_EMPLOYEE_RATE =
            new BigDecimal("0.08");

    private static final BigDecimal EPF_EMPLOYER_RATE =
            new BigDecimal("0.12");

    private static final BigDecimal ETF_EMPLOYER_RATE =
            new BigDecimal("0.03");

    // =====================================================
    // DAILY OWN-LUNCH ALLOWANCE
    //
    // OWN:
    // Employee brings food from home.
    // Rs. 150 if completed attendance exists.
    //
    // COMPANY:
    // Factory provides employee lunch.
    // Rs. 0 allowance.
    //
    // PENDING:
    // No lunch choice submitted.
    // Rs. 0 allowance.
    // =====================================================

    private static final BigDecimal LUNCH_ALLOWANCE_RATE =
            new BigDecimal("150.00");

    // =====================================================
    // DATABASE CONNECTION
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    public PayrollCalculationService(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // EXISTING PAYROLL RESULT
    //
    // Preserved for backward compatibility.
    // =====================================================

    public record PayrollResult(
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal regularPay,
            BigDecimal overtimePay,
            BigDecimal epfEligibleEarnings,
            BigDecimal grossSalary,
            BigDecimal epfEmployee,
            BigDecimal epfEmployer,
            BigDecimal etfEmployer,
            BigDecimal netSalary
    ) {}

    // =====================================================
    // LUNCH ALLOWANCE RESULT
    //
    // Number of qualifying OWN lunch days
    // and their total earned allowance.
    // =====================================================

    public record LunchAllowanceResult(
            long employeeId,
            YearMonth month,
            int eligibleOwnLunchDays,
            BigDecimal lunchAllowance
    ) {}

    // =====================================================
    // PAYROLL RESULT INCLUDING LUNCH
    //
    // All fields preserved for EmployeePayrollService
    // and EmployeeDashboard.
    // =====================================================

    public record PayrollWithLunchResult(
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
            BigDecimal netSalary
    ) {}

    // =====================================================
    // MONEY FORMATTER
    // =====================================================

    private BigDecimal money(
            BigDecimal amount
    ) {
        return amount.setScale(
                2,
                RoundingMode.HALF_UP
        );
    }

    // =====================================================
    // VALIDATION HELPERS
    // =====================================================

    private void validateNonNegative(
            BigDecimal value,
            String field
    ) {
        if (value == null) {
            throw new IllegalArgumentException(
                    field + " cannot be null"
            );
        }

        if (value.signum() < 0) {
            throw new IllegalArgumentException(
                    field + " cannot be negative"
            );
        }
    }

    private void validateMultiplier(
            BigDecimal overtimeMultiplier
    ) {
        if (overtimeMultiplier == null ||
                overtimeMultiplier.compareTo(
                        BigDecimal.ONE
                ) < 0) {

            throw new IllegalArgumentException(
                    "Overtime multiplier must be at least 1"
            );
        }
    }

    // =====================================================
    // EXISTING: CALCULATE HOURLY PAY
    //
    // Existing signature and result preserved.
    //
    // No lunch allowance is added here because
    // this method is used by older payroll flows.
    // =====================================================

    public PayrollResult calculateHourlyPay(
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal hourlyRate,
            BigDecimal overtimeMultiplier,
            BigDecimal epfEligibleAllowances,
            BigDecimal otherGrossEarnings,
            BigDecimal otherDeductions
    ) {

        if (regularHours == null ||
                overtimeHours == null ||
                hourlyRate == null ||
                overtimeMultiplier == null ||
                epfEligibleAllowances == null ||
                otherGrossEarnings == null ||
                otherDeductions == null) {

            throw new IllegalArgumentException(
                    "Payroll values cannot be null"
            );
        }

        if (regularHours.signum() < 0 ||
                overtimeHours.signum() < 0 ||
                hourlyRate.signum() < 0 ||
                overtimeMultiplier.compareTo(
                        BigDecimal.ONE
                ) < 0 ||
                epfEligibleAllowances.signum() < 0 ||
                otherGrossEarnings.signum() < 0 ||
                otherDeductions.signum() < 0) {

            throw new IllegalArgumentException(
                    "Invalid payroll values"
            );
        }

        // =================================================
        // REGULAR PAY
        // =================================================

        BigDecimal regularPay = money(
                regularHours.multiply(
                        hourlyRate
                )
        );

        // =================================================
        // OVERTIME PAY
        // =================================================

        BigDecimal overtimePay = money(
                overtimeHours
                        .multiply(hourlyRate)
                        .multiply(overtimeMultiplier)
        );

        // =================================================
        // EPF / ETF ELIGIBLE EARNINGS
        //
        // Existing contribution-base policy preserved.
        // =================================================

        BigDecimal epfEligibleEarnings = money(
                regularPay.add(
                        epfEligibleAllowances
                )
        );

        // =================================================
        // GROSS SALARY
        // =================================================

        BigDecimal grossSalary = money(
                epfEligibleEarnings
                        .add(overtimePay)
                        .add(otherGrossEarnings)
        );

        // =================================================
        // EMPLOYEE EPF - 8%
        // =================================================

        BigDecimal employeeEPF = money(
                epfEligibleEarnings.multiply(
                        EPF_EMPLOYEE_RATE
                )
        );

        // =================================================
        // EMPLOYER EPF - 12%
        // =================================================

        BigDecimal employerEPF = money(
                epfEligibleEarnings.multiply(
                        EPF_EMPLOYER_RATE
                )
        );

        // =================================================
        // EMPLOYER ETF - 3%
        // =================================================

        BigDecimal employerETF = money(
                epfEligibleEarnings.multiply(
                        ETF_EMPLOYER_RATE
                )
        );

        // =================================================
        // NET SALARY
        // =================================================

        BigDecimal netSalary = money(
                grossSalary
                        .subtract(employeeEPF)
                        .subtract(otherDeductions)
        );

        return new PayrollResult(
                regularHours,
                overtimeHours,
                regularPay,
                overtimePay,
                epfEligibleEarnings,
                grossSalary,
                employeeEPF,
                employerEPF,
                employerETF,
                netSalary
        );
    }

    // =====================================================
    // CALCULATE MONTHLY OWN-LUNCH ALLOWANCE
    //
    // COMPATIBLE WITH TODAY-ONLY LUNCH SELECTION.
    //
    // IMPORTANT:
    //
    // Employees submit choices only for TODAY.
    //
    // Payroll must calculate allowances using
    // ALL SAVED CHOICES from the selected month.
    //
    // Example:
    //
    // 2026-11-24 OWN + attendance = Rs.150
    // 2026-11-25 COMPANY = Rs.0
    // 2026-11-26 OWN + no checkout = Rs.0
    //
    // Rules:
    //
    // 1. Employee must have a saved OWN choice.
    // 2. Lunch date must be within selected month.
    // 3. Completed attendance must exist on that date.
    // 4. Each lunch date counts only once.
    // 5. COMPANY and missing choices earn nothing.
    //
    // The query uses the existing PostgreSQL tables:
    //
    // public.employee_lunch_choices
    // public.attendance
    //
    // It assumes check-in times use the factory's
    // Sri Lanka local calendar dates.
    // =====================================================

    @Transactional(readOnly = true)
    public LunchAllowanceResult calculateLunchAllowance(
            long employeeId,
            YearMonth selectedMonth
    ) {

        // =============================================
        // VALIDATE EMPLOYEE
        // =============================================

        if (employeeId <= 0) {
            throw new IllegalArgumentException(
                    "Invalid employee ID"
            );
        }

        // =============================================
        // VALIDATE MONTH
        // =============================================

        if (selectedMonth == null) {
            throw new IllegalArgumentException(
                    "Payroll month is required"
            );
        }

        // =============================================
        // CALCULATE MONTH RANGE
        // =============================================

        LocalDate monthStart =
                selectedMonth.atDay(1);

        LocalDate nextMonthStart =
                selectedMonth.plusMonths(1).atDay(1);

        // =============================================
        // COUNT ELIGIBLE OWN-LUNCH DAYS
        //
        // EXISTS prevents multiple attendance
        // sessions on the same day from creating
        // multiple allowances.
        //
        // COUNT(DISTINCT lunch_date) provides
        // additional protection against duplicates.
        // =============================================

        Integer eligibleDays = jdbc.queryForObject(
                """
                SELECT COUNT(
                    DISTINCT l.lunch_date
                )::INTEGER

                FROM public.employee_lunch_choices l

                WHERE l.employee_id = ?

                  AND l.lunch_date >= ?

                  AND l.lunch_date < ?

                  AND UPPER(TRIM(l.lunch_choice)) = 'OWN'

                  AND EXISTS (

                      SELECT 1

                      FROM public.attendance a

                      WHERE a.employee_id =
                            l.employee_id

                        AND a.check_in_time::date =
                            l.lunch_date

                        AND a.check_out_time IS NOT NULL

                        AND a.check_out_time >
                            a.check_in_time
                  )
                """,
                Integer.class,
                employeeId,
                Date.valueOf(monthStart),
                Date.valueOf(nextMonthStart)
        );

        // =============================================
        // HANDLE EMPTY RESULT
        // =============================================

        int days =
                eligibleDays == null
                        ? 0
                        : eligibleDays;

        // =============================================
        // CALCULATE EARNED LUNCH ALLOWANCE
        //
        // Eligible days x Rs.150
        // =============================================

        BigDecimal allowance = money(
                LUNCH_ALLOWANCE_RATE.multiply(
                        BigDecimal.valueOf(days)
                )
        );

        return new LunchAllowanceResult(
                employeeId,
                selectedMonth,
                days,
                allowance
        );
    }

    // =====================================================
    // COMMON PAYROLL CALCULATION WITH LUNCH
    //
    // Used by:
    //
    // calculateHourlyPayWithLunch()
    // calculateMonthlyPayWithLunch()
    //
    // The lunch allowance is added only once
    // to monthly gross salary.
    //
    // Inputs must NOT already include lunch
    // allowance in epfEligibleAllowances or
    // otherGrossEarnings.
    // =====================================================

    private PayrollWithLunchResult calculateWithLunch(
            long employeeId,
            YearMonth selectedMonth,
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal regularPay,
            BigDecimal overtimePay,
            BigDecimal epfEligibleAllowances,
            BigDecimal otherGrossEarnings,
            BigDecimal otherDeductions,
            boolean lunchEpfEligible
    ) {

        // =============================================
        // VALIDATE EMPLOYEE AND MONTH
        // =============================================

        if (employeeId <= 0) {
            throw new IllegalArgumentException(
                    "Invalid employee ID"
            );
        }

        if (selectedMonth == null) {
            throw new IllegalArgumentException(
                    "Payroll month is required"
            );
        }

        // =============================================
        // VALIDATE PAYROLL VALUES
        // =============================================

        validateNonNegative(
                regularHours,
                "Regular hours"
        );

        validateNonNegative(
                overtimeHours,
                "Overtime hours"
        );

        validateNonNegative(
                regularPay,
                "Regular pay"
        );

        validateNonNegative(
                overtimePay,
                "Overtime pay"
        );

        validateNonNegative(
                epfEligibleAllowances,
                "EPF eligible allowances"
        );

        validateNonNegative(
                otherGrossEarnings,
                "Other gross earnings"
        );

        validateNonNegative(
                otherDeductions,
                "Other deductions"
        );

        // =============================================
        // CALCULATE EARNED LUNCH ALLOWANCE
        //
        // Only saved OWN lunch selections with
        // completed fingerprint attendance.
        // =============================================

        LunchAllowanceResult lunch =
                calculateLunchAllowance(
                        employeeId,
                        selectedMonth
                );

        BigDecimal lunchAllowance =
                lunch.lunchAllowance();

        // =============================================
        // EPF / ETF CONTRIBUTION BASE
        //
        // Existing rules preserved.
        //
        // Lunch allowance inclusion is controlled
        // by the lunchEpfEligible setting.
        // =============================================

        BigDecimal epfEligibleEarnings =
                regularPay.add(
                        epfEligibleAllowances
                );

        if (lunchEpfEligible) {

            epfEligibleEarnings =
                    epfEligibleEarnings.add(
                            lunchAllowance
                    );
        }

        epfEligibleEarnings = money(
                epfEligibleEarnings
        );

        // =============================================
        // OTHER EARNINGS
        //
        // Lunch allowance remains a separate field.
        // =============================================

        BigDecimal otherEarnings = money(
                epfEligibleAllowances.add(
                        otherGrossEarnings
                )
        );

        // =============================================
        // GROSS SALARY
        //
        // Lunch allowance is included once only.
        // =============================================

        BigDecimal grossSalary = money(
                regularPay
                        .add(overtimePay)
                        .add(epfEligibleAllowances)
                        .add(otherGrossEarnings)
                        .add(lunchAllowance)
        );

        // =============================================
        // EMPLOYEE EPF - 8%
        // =============================================

        BigDecimal employeeEPF = money(
                epfEligibleEarnings.multiply(
                        EPF_EMPLOYEE_RATE
                )
        );

        // =============================================
        // EMPLOYER EPF - 12%
        // =============================================

        BigDecimal employerEPF = money(
                epfEligibleEarnings.multiply(
                        EPF_EMPLOYER_RATE
                )
        );

        // =============================================
        // EMPLOYER ETF - 3%
        // =============================================

        BigDecimal employerETF = money(
                epfEligibleEarnings.multiply(
                        ETF_EMPLOYER_RATE
                )
        );

        // =============================================
        // NET SALARY
        //
        // Employer contributions are not deducted
        // from the employee's salary.
        // =============================================

        BigDecimal netSalary = money(
                grossSalary
                        .subtract(employeeEPF)
                        .subtract(otherDeductions)
        );

        // =============================================
        // COMPLETE RESULT
        //
        // Existing response fields preserved.
        // =============================================

        return new PayrollWithLunchResult(
                regularHours,
                overtimeHours,
                money(regularPay),
                money(overtimePay),
                otherEarnings,
                lunchAllowance,
                lunch.eligibleOwnLunchDays(),
                epfEligibleEarnings,
                grossSalary,
                employeeEPF,
                employerEPF,
                employerETF,
                money(otherDeductions),
                netSalary
        );
    }

    // =====================================================
    // HOURLY PAY WITH LUNCH
    //
    // Used by EmployeePayrollService.
    //
    // Existing signature preserved.
    // =====================================================

    public PayrollWithLunchResult calculateHourlyPayWithLunch(
            long employeeId,
            YearMonth selectedMonth,
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal hourlyRate,
            BigDecimal overtimeMultiplier,
            BigDecimal epfEligibleAllowances,
            BigDecimal otherGrossEarnings,
            BigDecimal otherDeductions,
            boolean lunchEpfEligible
    ) {

        // =============================================
        // VALIDATE HOURS AND HOURLY RATE
        // =============================================

        validateNonNegative(
                regularHours,
                "Regular hours"
        );

        validateNonNegative(
                overtimeHours,
                "Overtime hours"
        );

        validateNonNegative(
                hourlyRate,
                "Hourly rate"
        );

        validateMultiplier(
                overtimeMultiplier
        );

        // =============================================
        // REGULAR PAY
        // =============================================

        BigDecimal regularPay = money(
                regularHours.multiply(
                        hourlyRate
                )
        );

        // =============================================
        // OVERTIME PAY
        // =============================================

        BigDecimal overtimePay = money(
                overtimeHours
                        .multiply(hourlyRate)
                        .multiply(overtimeMultiplier)
        );

        // =============================================
        // CALCULATE PAYROLL INCLUDING LUNCH
        // =============================================

        return calculateWithLunch(
                employeeId,
                selectedMonth,
                regularHours,
                overtimeHours,
                regularPay,
                overtimePay,
                epfEligibleAllowances,
                otherGrossEarnings,
                otherDeductions,
                lunchEpfEligible
        );
    }

    // =====================================================
    // MONTHLY PAY WITH LUNCH
    //
    // Used by EmployeePayrollService.
    //
    // Existing signature preserved.
    //
    // Monthly salary and overtime are calculated
    // by EmployeePayrollService.
    // =====================================================

    public PayrollWithLunchResult calculateMonthlyPayWithLunch(
            long employeeId,
            YearMonth selectedMonth,
            BigDecimal regularHours,
            BigDecimal overtimeHours,
            BigDecimal regularPay,
            BigDecimal overtimePay,
            BigDecimal epfEligibleAllowances,
            BigDecimal otherGrossEarnings,
            BigDecimal otherDeductions,
            boolean lunchEpfEligible
    ) {

        return calculateWithLunch(
                employeeId,
                selectedMonth,
                regularHours,
                overtimeHours,
                regularPay,
                overtimePay,
                epfEligibleAllowances,
                otherGrossEarnings,
                otherDeductions,
                lunchEpfEligible
        );
    }
}
