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
    //
    // Original application contribution settings
    // preserved without modification.
    // =====================================================

    private static final BigDecimal EPF_EMPLOYEE_RATE =
            new BigDecimal("0.08");

    private static final BigDecimal EPF_EMPLOYER_RATE =
            new BigDecimal("0.12");

    private static final BigDecimal ETF_EMPLOYER_RATE =
            new BigDecimal("0.03");

    private static final BigDecimal ZERO =
            BigDecimal.ZERO;

    // =====================================================
    // EXISTING DAILY OWN-LUNCH ALLOWANCE
    //
    // OWN:
    // Employee brings food from home.
    // Rs. 150 for an eligible completed attendance day.
    //
    // COMPANY:
    // Factory provides employee lunch.
    // Rs. 0 allowance.
    //
    // PENDING:
    // No lunch choice submitted.
    // Rs. 0 allowance.
    //
    // OUTLET MANAGER:
    // Factory employee lunch allowance is not applicable.
    // =====================================================

    private static final BigDecimal LUNCH_ALLOWANCE_RATE =
            new BigDecimal("150.00");

    // =====================================================
    // OUTLET MANAGER EMPLOYEE ROLE
    //
    // Compatible with:
    //
    // Outlet Manager
    // OUTLET_MANAGER
    // outlet manager
    // Outlet   Manager
    //
    // Role normalization matches:
    //
    // ManagerPayrollController.java
    // EmployeePayrollService.java
    //
    // No login account modifications are performed.
    // =====================================================

    private static final String OUTLET_MANAGER_ROLE =
            "OUTLET_MANAGER";

    // =====================================================
    // EXISTING DATABASE CONNECTION
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public PayrollCalculationService(
            JdbcTemplate jdbc
    ) {

        this.jdbc = jdbc;
    }

    // =====================================================
    // EXISTING PAYROLL RESULT
    //
    // Original response structure preserved.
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
    // EXISTING LUNCH ALLOWANCE RESULT
    // =====================================================

    public record LunchAllowanceResult(

            long employeeId,

            YearMonth month,

            int eligibleOwnLunchDays,

            BigDecimal lunchAllowance

    ) {}

    // =====================================================
    // EXISTING PAYROLL RESULT INCLUDING LUNCH
    //
    // All existing fields preserved for compatibility
    // with the following files:
    //
    // EmployeePayrollService.java
    // PayrollManagement.jsx
    // EmployeeDashboard.jsx
    // AdminSalarySummary.jsx
    //
    // Supports hourly-paid employees, monthly-paid
    // employees and Outlet Managers.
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
    // EXISTING MONEY FORMATTER
    //
    // Payment values rounded to two decimal places.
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
    // EXISTING NONNEGATIVE VALUE VALIDATION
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

    // =====================================================
    // EXISTING LEGACY OVERTIME MULTIPLIER VALIDATION
    //
    // Retained for older payroll calculation methods.
    //
    // Fixed-rate overtime does not use this multiplier.
    // =====================================================

    private void validateMultiplier(
            BigDecimal overtimeMultiplier
    ) {

        if (
                overtimeMultiplier == null ||

                overtimeMultiplier.compareTo(
                        BigDecimal.ONE
                ) < 0
        ) {

            throw new IllegalArgumentException(
                    "Overtime multiplier must be at least 1"
            );
        }
    }

    // =====================================================
    // FIXED OVERTIME HOURLY RATE VALIDATION
    //
    // A configured zero overtime rate is allowed.
    //
    // Missing overtime rates must not silently become zero.
    // =====================================================

    private void validateOvertimeHourlyRate(
            BigDecimal overtimeHourlyRate
    ) {

        validateNonNegative(

                overtimeHourlyRate,

                "Overtime hourly rate"
        );
    }

    // =====================================================
    // CALCULATE FIXED OVERTIME PAYMENT
    //
    // Formula:
    //
    // Overtime payment =
    // Eligible overtime hours x fixed overtime hourly rate
    //
    // Example:
    //
    // 2.5 hours x Rs. 250 = Rs. 625.00
    //
    // No additional overtime multiplier is applied.
    //
    // The main EmployeePayrollService calculates
    // exact payment amounts using worked seconds.
    //
    // This helper remains available to other existing
    // payroll calculation methods.
    // =====================================================

    public BigDecimal calculateFixedOvertimePay(

            BigDecimal overtimeHours,

            BigDecimal overtimeHourlyRate

    ) {

        validateNonNegative(

                overtimeHours,

                "Overtime hours"
        );

        validateOvertimeHourlyRate(
                overtimeHourlyRate
        );

        return money(

                overtimeHours.multiply(
                        overtimeHourlyRate
                )
        );
    }

    // =====================================================
    // EXISTING: CALCULATE HOURLY PAY
    //
    // LEGACY MULTIPLIER-BASED METHOD.
    //
    // Existing signature, salary formulas,
    // validation and response structure preserved.
    //
    // No lunch allowance is included here.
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

        // =============================================
        // EXISTING PAYROLL VALIDATION
        // =============================================

        if (
                regularHours == null ||

                overtimeHours == null ||

                hourlyRate == null ||

                overtimeMultiplier == null ||

                epfEligibleAllowances == null ||

                otherGrossEarnings == null ||

                otherDeductions == null
        ) {

            throw new IllegalArgumentException(
                    "Payroll values cannot be null"
            );
        }

        if (
                regularHours.signum() < 0 ||

                overtimeHours.signum() < 0 ||

                hourlyRate.signum() < 0 ||

                overtimeMultiplier.compareTo(
                        BigDecimal.ONE
                ) < 0 ||

                epfEligibleAllowances.signum() < 0 ||

                otherGrossEarnings.signum() < 0 ||

                otherDeductions.signum() < 0
        ) {

            throw new IllegalArgumentException(
                    "Invalid payroll values"
            );
        }

        // =============================================
        // EXISTING REGULAR PAY
        // =============================================

        BigDecimal regularPay =
                money(

                        regularHours.multiply(
                                hourlyRate
                        )
                );

        // =============================================
        // EXISTING LEGACY OVERTIME PAY
        // =============================================

        BigDecimal overtimePay =
                money(

                        overtimeHours
                                .multiply(hourlyRate)
                                .multiply(overtimeMultiplier)
                );

        // =============================================
        // EXISTING CONTRIBUTION BASE
        // =============================================

        BigDecimal epfEligibleEarnings =
                money(

                        regularPay.add(
                                epfEligibleAllowances
                        )
                );

        // =============================================
        // EXISTING GROSS SALARY
        // =============================================

        BigDecimal grossSalary =
                money(

                        epfEligibleEarnings
                                .add(overtimePay)
                                .add(otherGrossEarnings)
                );

        // =============================================
        // EXISTING EMPLOYEE EPF
        // =============================================

        BigDecimal employeeEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYEE_RATE
                        )
                );

        // =============================================
        // EXISTING EMPLOYER EPF
        // =============================================

        BigDecimal employerEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // EXISTING EMPLOYER ETF
        // =============================================

        BigDecimal employerETF =
                money(

                        epfEligibleEarnings.multiply(
                                ETF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // EXISTING NET SALARY
        // =============================================

        BigDecimal netSalary =
                money(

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
    // HOURLY PAY WITH FIXED OVERTIME HOURLY RATE
    //
    // Regular pay:
    // Regular hours x registered hourly rate.
    //
    // Overtime pay:
    // Overtime hours x fixed overtime hourly rate.
    //
    // Existing contribution formulas preserved.
    //
    // No lunch allowance is included in this method.
    // =====================================================

    public PayrollResult calculateHourlyPayWithFixedOvertimeRate(

            BigDecimal regularHours,

            BigDecimal overtimeHours,

            BigDecimal hourlyRate,

            BigDecimal overtimeHourlyRate,

            BigDecimal epfEligibleAllowances,

            BigDecimal otherGrossEarnings,

            BigDecimal otherDeductions

    ) {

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

                hourlyRate,

                "Hourly rate"
        );

        validateOvertimeHourlyRate(
                overtimeHourlyRate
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
        // REGULAR PAYMENT
        // =============================================

        BigDecimal regularPay =
                money(

                        regularHours.multiply(
                                hourlyRate
                        )
                );

        // =============================================
        // FIXED OVERTIME PAYMENT
        // =============================================

        BigDecimal overtimePay =
                calculateFixedOvertimePay(

                        overtimeHours,

                        overtimeHourlyRate
                );

        // =============================================
        // EXISTING CONTRIBUTION BASE
        // =============================================

        BigDecimal epfEligibleEarnings =
                money(

                        regularPay.add(
                                epfEligibleAllowances
                        )
                );

        // =============================================
        // GROSS SALARY
        // =============================================

        BigDecimal grossSalary =
                money(

                        epfEligibleEarnings
                                .add(overtimePay)
                                .add(otherGrossEarnings)
                );

        // =============================================
        // EMPLOYEE EPF
        // =============================================

        BigDecimal employeeEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYEE_RATE
                        )
                );

        // =============================================
        // EMPLOYER EPF
        // =============================================

        BigDecimal employerEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // EMPLOYER ETF
        // =============================================

        BigDecimal employerETF =
                money(

                        epfEligibleEarnings.multiply(
                                ETF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // NET SALARY
        // =============================================

        BigDecimal netSalary =
                money(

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
    // UPDATED: CALCULATE MONTHLY OWN-LUNCH ALLOWANCE
    //
    // Existing factory employee rules:
    //
    // 1. Employee must have an OWN lunch choice.
    //
    // 2. Lunch date must be within the selected month.
    //
    // 3. Completed fingerprint attendance must exist.
    //
    // 4. Each qualifying lunch date counts once.
    //
    // 5. COMPANY and missing choices earn nothing.
    //
    // IMPORTANT OUTLET MANAGER RULE:
    //
    // If the employment role is OUTLET_MANAGER:
    //
    // eligibleOwnLunchDays = 0
    // lunchAllowance = 0.00
    //
    // This remains true even when the Outlet Manager:
    //
    // - Has historical fingerprint attendance.
    // - Has an existing fingerprint slot.
    // - Has historical lunch choices.
    // - Has completed Outlet Manager shifts.
    //
    // Employee role is obtained from public.employee.
    //
    // No dependency on fingerprint assignment,
    // app_users.id or Outlet Manager account details.
    // =====================================================

    @Transactional(readOnly = true)
    public LunchAllowanceResult calculateLunchAllowance(

            long employeeId,

            YearMonth selectedMonth

    ) {

        // =============================================
        // VALIDATE EMPLOYEE ID
        // =============================================

        if (employeeId <= 0) {

            throw new IllegalArgumentException(
                    "Invalid employee ID"
            );
        }

        // =============================================
        // VALIDATE PAYROLL MONTH
        // =============================================

        if (selectedMonth == null) {

            throw new IllegalArgumentException(
                    "Payroll month is required"
            );
        }

        // =============================================
        // EXISTING MONTH DATE RANGE
        // =============================================

        LocalDate monthStart =
                selectedMonth.atDay(1);

        LocalDate nextMonthStart =
                selectedMonth
                        .plusMonths(1)
                        .atDay(1);

        // =============================================
        // UPDATED LUNCH ELIGIBILITY QUERY
        //
        // CASE checks the employee role first.
        //
        // Outlet Manager:
        // Return zero eligible lunch days.
        //
        // Other employees:
        // Execute the existing lunch eligibility
        // calculation.
        //
        // The same role normalization is used in
        // ManagerPayrollController and
        // EmployeePayrollService.
        //
        // No employee IDs are hardcoded.
        // =============================================

        Integer eligibleDays =
                jdbc.queryForObject(
                        """
                        SELECT

                            CASE

                                WHEN EXISTS (

                                    SELECT 1

                                    FROM public.employee e

                                    WHERE e.id = ?

                                      AND UPPER(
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
                                      ) = ?

                                )

                                THEN 0

                                ELSE (

                                    SELECT COUNT(
                                        DISTINCT l.lunch_date
                                    )::INTEGER

                                    FROM public.employee_lunch_choices l

                                    WHERE l.employee_id = ?

                                      AND l.lunch_date >= ?

                                      AND l.lunch_date < ?

                                      AND UPPER(
                                          TRIM(l.lunch_choice)
                                      ) = 'OWN'

                                      AND EXISTS (

                                          SELECT 1

                                          FROM public.attendance a

                                          WHERE a.employee_id =
                                                l.employee_id

                                            AND a.check_in_time::date =
                                                l.lunch_date

                                            AND a.check_out_time
                                                IS NOT NULL

                                            AND a.check_out_time >
                                                a.check_in_time
                                      )
                                )

                            END
                        """,

                        Integer.class,

                        employeeId,

                        OUTLET_MANAGER_ROLE,

                        employeeId,

                        Date.valueOf(monthStart),

                        Date.valueOf(nextMonthStart)
                );

        // =============================================
        // EXISTING EMPTY RESULT HANDLING
        // =============================================

        int days =

                eligibleDays == null

                        ? 0

                        : eligibleDays;

        // =============================================
        // EXISTING LUNCH ALLOWANCE CALCULATION
        //
        // Ordinary employees:
        // Eligible days x Rs. 150.
        //
        // Outlet Managers:
        // 0 x Rs. 150 = Rs. 0.00.
        // =============================================

        BigDecimal allowance =
                money(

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
    // Supports all existing payroll flows:
    //
    // - Legacy hourly payroll
    // - Fixed-rate hourly payroll
    // - Monthly employee payroll
    // - Outlet Manager monthly payroll
    //
    // This method receives already calculated regular
    // salary and overtime payment amounts.
    //
    // No additional overtime calculation is performed.
    //
    // Existing contribution and deduction formulas
    // are preserved.
    //
    // Lunch allowance is returned separately and
    // must not be included in other earnings again.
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
        // UPDATED FACTORY LUNCH ALLOWANCE
        //
        // Employee role determines lunch eligibility.
        //
        // Outlet Managers always receive zero factory
        // lunch allowance from this calculation.
        //
        // The lunchEpfEligible flag only controls
        // whether an existing lunch allowance is
        // included in the contribution base.
        //
        // It does not determine lunch entitlement.
        // =============================================

        LunchAllowanceResult lunch =
                calculateLunchAllowance(

                        employeeId,

                        selectedMonth
                );

        BigDecimal lunchAllowance =
                lunch.lunchAllowance();

        // =============================================
        // EXISTING EPF / ETF CONTRIBUTION BASE
        //
        // Original application policy preserved:
        //
        // Regular pay
        // + EPF eligible allowances
        // + Lunch allowance when configured
        //
        // Overtime payment remains separate under
        // the existing application policy.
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

        epfEligibleEarnings =
                money(
                        epfEligibleEarnings
                );

        // =============================================
        // EXISTING OTHER EARNINGS
        //
        // Lunch allowance is retained separately.
        // =============================================

        BigDecimal otherEarnings =
                money(

                        epfEligibleAllowances.add(
                                otherGrossEarnings
                        )
                );

        // =============================================
        // GROSS SALARY
        //
        // Regular pay
        // + Already calculated overtime payment
        // + Eligible allowances
        // + Other gross earnings
        // + Lunch allowance
        //
        // Outlet Manager example:
        //
        // Monthly basic salary = Rs. 30,000
        // Eligible overtime = 10 hours
        // Registered OT rate = Rs. 250
        // Overtime payment = Rs. 2,500
        // Lunch allowance = Rs. 0
        // Gross salary = Rs. 32,500
        //
        // Example salary values are illustrative only.
        // Actual values are received from the caller.
        // =============================================

        BigDecimal grossSalary =
                money(

                        regularPay
                                .add(overtimePay)
                                .add(epfEligibleAllowances)
                                .add(otherGrossEarnings)
                                .add(lunchAllowance)
                );

        // =============================================
        // EXISTING EMPLOYEE EPF
        // =============================================

        BigDecimal employeeEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYEE_RATE
                        )
                );

        // =============================================
        // EXISTING EMPLOYER EPF
        // =============================================

        BigDecimal employerEPF =
                money(

                        epfEligibleEarnings.multiply(
                                EPF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // EXISTING EMPLOYER ETF
        // =============================================

        BigDecimal employerETF =
                money(

                        epfEligibleEarnings.multiply(
                                ETF_EMPLOYER_RATE
                        )
                );

        // =============================================
        // EXISTING NET SALARY
        //
        // Gross salary
        // - Employee EPF
        // - Other deductions
        //
        // Employer contributions are not deducted
        // from employee net salary.
        // =============================================

        BigDecimal netSalary =
                money(

                        grossSalary
                                .subtract(employeeEPF)
                                .subtract(otherDeductions)
                );

        // =============================================
        // RETURN COMPLETE PAYROLL RESULT
        //
        // All existing response fields and their
        // order are preserved.
        //
        // Regular pay and overtime pay are preserved
        // without recalculation or additional multiplier.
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
    // EXISTING HOURLY PAY WITH LUNCH
    //
    // LEGACY MULTIPLIER-BASED METHOD.
    //
    // Existing public method signature preserved.
    //
    // Existing callers continue to work without
    // modifications.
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
        // EXISTING REGULAR PAY
        // =============================================

        BigDecimal regularPay =
                money(

                        regularHours.multiply(
                                hourlyRate
                        )
                );

        // =============================================
        // EXISTING LEGACY OVERTIME PAY
        // =============================================

        BigDecimal overtimePay =
                money(

                        overtimeHours
                                .multiply(hourlyRate)
                                .multiply(overtimeMultiplier)
                );

        // =============================================
        // EXISTING COMMON PAYROLL CALCULATION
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
    // HOURLY PAY WITH FIXED OVERTIME RATE AND LUNCH
    //
    // Regular pay:
    // Actual regular hours x regular hourly rate.
    //
    // Overtime pay:
    // Eligible overtime hours x fixed overtime hourly rate.
    //
    // Existing method signature preserved.
    //
    // Contributions, deductions and lunch eligibility
    // are calculated using the shared method.
    // =====================================================

    public PayrollWithLunchResult
            calculateHourlyPayWithFixedOvertimeRateAndLunch(

                    long employeeId,

                    YearMonth selectedMonth,

                    BigDecimal regularHours,

                    BigDecimal overtimeHours,

                    BigDecimal hourlyRate,

                    BigDecimal overtimeHourlyRate,

                    BigDecimal epfEligibleAllowances,

                    BigDecimal otherGrossEarnings,

                    BigDecimal otherDeductions,

                    boolean lunchEpfEligible

            ) {

        // =============================================
        // VALIDATE HOURS AND SALARY RATES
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

        validateOvertimeHourlyRate(
                overtimeHourlyRate
        );

        // =============================================
        // REGULAR PAYMENT
        // =============================================

        BigDecimal regularPay =
                money(

                        regularHours.multiply(
                                hourlyRate
                        )
                );

        // =============================================
        // FIXED OVERTIME PAYMENT
        // =============================================

        BigDecimal overtimePay =
                calculateFixedOvertimePay(

                        overtimeHours,

                        overtimeHourlyRate
                );

        // =============================================
        // EXISTING COMMON PAYROLL CALCULATION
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
    // MONTHLY PAY WITH FIXED OVERTIME RATE AND LUNCH
    //
    // MONTHLY EMPLOYEES:
    //
    // Regular pay = registered monthly basic salary.
    //
    // Overtime pay =
    // eligible overtime hours x fixed overtime hourly rate.
    //
    // OUTLET MANAGERS:
    //
    // Eligible hours originate from completed
    // outlet_manager_shifts, calculated externally
    // by EmployeePayrollService.
    //
    // Lunch allowance is automatically excluded
    // by calculateLunchAllowance().
    //
    // No equivalent monthly hourly rate is calculated.
    // No overtime multiplier is applied.
    // No automatic basic salary prorating is introduced.
    //
    // Existing method signature preserved.
    // =====================================================

    public PayrollWithLunchResult
            calculateMonthlyPayWithFixedOvertimeRateAndLunch(

                    long employeeId,

                    YearMonth selectedMonth,

                    BigDecimal regularHours,

                    BigDecimal overtimeHours,

                    BigDecimal monthlyBasicSalary,

                    BigDecimal overtimeHourlyRate,

                    BigDecimal epfEligibleAllowances,

                    BigDecimal otherGrossEarnings,

                    BigDecimal otherDeductions,

                    boolean lunchEpfEligible

            ) {

        // =============================================
        // VALIDATE MONTHLY SALARY SETTINGS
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

                monthlyBasicSalary,

                "Monthly basic salary"
        );

        validateOvertimeHourlyRate(
                overtimeHourlyRate
        );

        // =============================================
        // FULL MONTHLY BASIC SALARY
        // =============================================

        BigDecimal regularPay =
                money(
                        monthlyBasicSalary
                );

        // =============================================
        // FIXED OVERTIME PAYMENT
        // =============================================

        BigDecimal overtimePay =
                calculateFixedOvertimePay(

                        overtimeHours,

                        overtimeHourlyRate
                );

        // =============================================
        // FINAL PAYROLL CALCULATION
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
    // PAYROLL WITH EXPLICIT APPROVED PAY AMOUNTS
    //
    // Shared entry point for hourly and monthly
    // employee payroll.
    //
    // Includes Outlet Manager payroll.
    //
    // EmployeePayrollService calculates the following:
    //
    // - Actual regular hours.
    // - Actual eligible overtime hours.
    // - Regular salary.
    // - Exact overtime payment.
    //
    // This method must not recalculate the supplied
    // salary amounts using rounded working hours.
    //
    // Existing contribution and deduction formulas
    // are reused.
    // =====================================================

    public PayrollWithLunchResult
            calculatePayWithApprovedAmountsAndLunch(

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

    // =====================================================
    // EXISTING MONTHLY PAY WITH LUNCH
    //
    // IMPORTANT:
    //
    // Public method signature preserved for compatibility
    // with EmployeePayrollService.java.
    //
    // The updated EmployeePayrollService calls this
    // method for both hourly and monthly employees,
    // including Outlet Managers.
    //
    // The regular and overtime payment amounts have
    // already been calculated by EmployeePayrollService.
    //
    // This method therefore does not:
    //
    // - Recalculate regular salary.
    // - Recalculate overtime payment.
    // - Multiply overtime payment again.
    // - Calculate a monthly hourly rate.
    // - Prorate monthly salary.
    //
    // Only the existing payroll contribution,
    // lunch allowance and deduction formulas are applied.
    //
    // Outlet Manager lunch allowance is always zero.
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

        return calculatePayWithApprovedAmountsAndLunch(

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