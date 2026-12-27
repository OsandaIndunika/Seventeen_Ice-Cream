
package com.seventeen.project.service;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.Map;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EmployeeAccountRegistrationService {

    // =====================================================
    // EXISTING DEPENDENCIES
    // =====================================================

    private final JdbcTemplate jdbc;

    private final PasswordEncoder passwordEncoder;

    // =====================================================
    // SALARY CONFIGURATION
    // =====================================================

    private static final String PAY_TYPE_HOURLY =
            "HOURLY";

    private static final String PAY_TYPE_MONTHLY =
            "MONTHLY";

    private static final BigDecimal DEFAULT_DAILY_HOURS =
            new BigDecimal("8");

    private static final BigDecimal MAX_MONEY_AMOUNT =
            new BigDecimal("9999999999.99");

    // =====================================================
    // LEGACY OVERTIME MULTIPLIER
    //
    // The existing overtime_multiplier database
    // column is still NOT NULL.
    //
    // Preserve its default value for database
    // compatibility.
    //
    // New employee overtime payments use the
    // registered overtime_hourly_rate instead.
    // =====================================================

    private static final BigDecimal DEFAULT_OT_MULTIPLIER =
            new BigDecimal("1.5");

    // =====================================================
    // OUTLET MANAGER EMPLOYEE ROLE
    //
    // Employee table role:
    // Outlet Manager
    //
    // Application login role:
    // OUTLET_MANAGER
    //
    // Registering an Outlet Manager as an employee
    // does not create another application login.
    // =====================================================

    private static final String OUTLET_MANAGER_EMPLOYEE_ROLE =
            "Outlet Manager";

    private static final String OUTLET_MANAGER_LOGIN_ROLE =
            "OUTLET_MANAGER";

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public EmployeeAccountRegistrationService(

            JdbcTemplate jdbc,

            PasswordEncoder passwordEncoder

    ) {

        this.jdbc = jdbc;

        this.passwordEncoder = passwordEncoder;
    }

    // =====================================================
    // UPDATED EMPLOYEE REGISTRATION REQUEST
    //
    // Existing request fields preserved.
    //
    // NEW FIELD:
    //
    // overtimeHourlyRate
    //
    // Example:
    //
    // overtimeHourlyRate = 350.00
    //
    // This represents the fixed payment amount
    // for one eligible overtime working hour.
    //
    // The existing overtimeMultiplier request field
    // is retained for backward compatibility.
    //
    // It is not used when creating new fixed-rate
    // employee salary settings.
    // =====================================================

    public record RegistrationRequest(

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

            BigDecimal overtimeMultiplier,

            BigDecimal overtimeHourlyRate

    ) {

        // =============================================
        // LEGACY CONSTRUCTOR
        //
        // Preserves source compatibility for existing
        // Java callers using the previous constructor.
        //
        // New salary registration still requires a
        // configured overtime hourly rate.
        //
        // Missing rates are rejected during validation.
        // =============================================

        public RegistrationRequest(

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

        ) {

            this(

                    fullName,

                    role,

                    phone,

                    address,

                    createLogin,

                    email,

                    password,

                    payType,

                    hourlyRate,

                    monthlyBasicSalary,

                    standardDailyHours,

                    overtimeMultiplier,

                    null
            );
        }
    }

    // =====================================================
    // NEW: IDENTIFY OUTLET MANAGER EMPLOYEE ROLE
    //
    // Supports both:
    //
    // Outlet Manager
    // OUTLET_MANAGER
    //
    // Role matching is case-insensitive.
    // =====================================================

    private boolean isOutletManagerRole(
            String role
    ) {

        if (
                role == null ||

                role.isBlank()
        ) {

            return false;
        }

        String normalizedRole =
                role.trim();

        return

                OUTLET_MANAGER_EMPLOYEE_ROLE
                        .equalsIgnoreCase(
                                normalizedRole
                        )

                ||

                OUTLET_MANAGER_LOGIN_ROLE
                        .equalsIgnoreCase(
                                normalizedRole
                        );
    }

    // =====================================================
    // NEW: NORMALIZE EMPLOYEE ROLE
    //
    // Outlet Manager aliases are normalized to
    // the employee table's existing display format.
    //
    // All other employee roles retain their original
    // registration behavior.
    // =====================================================

    private String normalizeEmployeeRole(
            String role
    ) {

        String normalizedRole =
                role.trim();

        if (
                isOutletManagerRole(
                        normalizedRole
                )
        ) {

            return OUTLET_MANAGER_EMPLOYEE_ROLE;
        }

        return normalizedRole;
    }

    // =====================================================
    // NEW: RESOLVE EMPLOYEE SALARY TYPE
    //
    // Outlet Manager:
    //
    // MONTHLY salary only.
    //
    // Other employee roles:
    //
    // Existing HOURLY or MONTHLY salary options.
    //
    // The previous default HOURLY salary type for
    // other employees remains unchanged.
    // =====================================================

    private String resolvePayType(

            String jobRole,

            String requestedPayType

    ) {

        boolean outletManager =
                isOutletManagerRole(
                        jobRole
                );

        String payType;

        if (outletManager) {

            if (
                    requestedPayType == null ||

                    requestedPayType.isBlank()
            ) {

                payType =
                        PAY_TYPE_MONTHLY;

            } else {

                payType =
                        requestedPayType
                                .trim()
                                .toUpperCase(
                                        Locale.ROOT
                                );
            }

            if (
                    !PAY_TYPE_MONTHLY.equals(
                            payType
                    )
            ) {

                throw new ResponseStatusException(

                        HttpStatus.BAD_REQUEST,

                        "Outlet Managers must have a monthly salary"
                );
            }

            return PAY_TYPE_MONTHLY;
        }

        // =============================================
        // PRESERVE EXISTING SALARY TYPE BEHAVIOR
        // FOR ALL OTHER EMPLOYEE ROLES
        // =============================================

        payType =

                requestedPayType == null

                        ? PAY_TYPE_HOURLY

                        : requestedPayType
                                .trim()
                                .toUpperCase(
                                        Locale.ROOT
                                );

        if (

                !PAY_TYPE_HOURLY.equals(payType)

                &&

                !PAY_TYPE_MONTHLY.equals(payType)

        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid salary type"
            );
        }

        return payType;
    }

    // =====================================================
    // NEW: FIXED OVERTIME HOURLY RATE VALIDATION
    //
    // A rate must be explicitly provided for each
    // new salary-configured employee.
    //
    // Examples:
    //
    // Rs. 250.00
    // Rs. 350.00
    // Rs. 500.00
    //
    // Null values are rejected.
    //
    // Negative values are rejected.
    //
    // Maximum two decimal places.
    //
    // Explicit zero values are permitted under
    // the existing nonnegative monetary policy.
    //
    // The actual rate must be verified by the
    // authorized payroll administrator.
    // =====================================================

    private BigDecimal validateOvertimeHourlyRate(
            BigDecimal overtimeHourlyRate
    ) {

        if (overtimeHourlyRate == null) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Overtime hourly rate is required"
            );
        }

        if (
                overtimeHourlyRate.signum() < 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Overtime hourly rate cannot be negative"
            );
        }

        if (
                overtimeHourlyRate.compareTo(
                        MAX_MONEY_AMOUNT
                ) > 0
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Overtime hourly rate is too large"
            );
        }

        if (
                overtimeHourlyRate
                        .stripTrailingZeros()
                        .scale() > 2
        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Overtime hourly rate allows at most " +
                    "2 decimal places"
            );
        }

        return overtimeHourlyRate;
    }

    // =====================================================
    // UPDATED EMPLOYEE REGISTRATION
    //
    // Supported by:
    //
    // ADMIN
    // FACTORY_MANAGER
    //
    // Existing employee registration and optional
    // login account creation preserved.
    //
    // New functionality:
    //
    // 1. Fixed overtime hourly rate storage.
    // 2. Outlet Manager monthly salary registration.
    // 3. No unnecessary Outlet Manager login creation.
    //
    // Employee record, salary settings and optional
    // login account are saved transactionally.
    // =====================================================

    @Transactional
    @PreAuthorize(
            "hasAnyRole('ADMIN','FACTORY_MANAGER')"
    )
    public Map<String, Object> register(

            RegistrationRequest request

    ) {

        // =============================================
        // EXISTING EMPLOYEE INFORMATION VALIDATION
        // =============================================

        if (

                request == null

                ||

                request.fullName() == null

                ||

                request.fullName().isBlank()

                ||

                request.role() == null

                ||

                request.role().isBlank()

        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Employee name and role are required"
            );
        }

        String name =
                request.fullName().trim();

        String requestedRole =
                request.role().trim();

        if (

                name.length() > 150

                ||

                requestedRole.length() > 100

        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Employee name or role is too long"
            );
        }

        // =============================================
        // UPDATED EMPLOYEE ROLE NORMALIZATION
        //
        // OUTLET_MANAGER becomes Outlet Manager
        // in the employee database table.
        //
        // Other employee role values are unchanged.
        // =============================================

        String jobRole =
                normalizeEmployeeRole(
                        requestedRole
                );

        // =============================================
        // NEW: IDENTIFY OUTLET MANAGER
        // =============================================

        boolean outletManager =
                isOutletManagerRole(
                        jobRole
                );

        // =============================================
        // UPDATED LOGIN ACCOUNT CREATION RULE
        //
        // Outlet Manager:
        //
        // Never create another app_users account
        // through employee salary registration.
        //
        // Other employee roles:
        //
        // Existing optional login creation preserved.
        //
        // Even if an outdated frontend submits
        // createLogin = true for an Outlet Manager,
        // no additional employee login is created.
        // =============================================

        boolean createLogin =

                !outletManager

                &&

                Boolean.TRUE.equals(
                        request.createLogin()
                );

        String email =
                null;

        String passwordHash =
                null;

        // =============================================
        // EXISTING LOGIN VALIDATION
        //
        // Skipped for Outlet Manager registration.
        // =============================================

        if (createLogin) {

            if (

                    request.email() == null

                    ||

                    request.email().isBlank()

                    ||

                    request.password() == null

                    ||

                    request.password().length() < 12

            ) {

                throw new ResponseStatusException(

                        HttpStatus.BAD_REQUEST,

                        "Valid email and password of at least " +
                        "12 characters are required"
                );
            }

            email =
                    request.email()
                            .trim()
                            .toLowerCase(
                                    Locale.ROOT
                            );

            if (

                    email.length() > 254

                    ||

                    !email.matches(
                            "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
                    )

            ) {

                throw new ResponseStatusException(

                        HttpStatus.BAD_REQUEST,

                        "Invalid employee email"
                );
            }

            passwordHash =
                    passwordEncoder.encode(
                            request.password()
                    );
        }

        // =============================================
        // UPDATED SALARY TYPE
        //
        // Outlet Managers:
        // MONTHLY only.
        //
        // Existing employee roles:
        // HOURLY or MONTHLY.
        // =============================================

        String payType =
                resolvePayType(

                        jobRole,

                        request.payType()
                );

        // =============================================
        // EXISTING HOURLY SALARY CONFIGURATION
        //
        // Outlet Manager regular hourly rate remains
        // zero because the employee receives a
        // configured monthly basic salary.
        //
        // Other roles retain existing behavior.
        // =============================================

        BigDecimal hourlyRate =

                outletManager

                        ? BigDecimal.ZERO

                        : (
                                request.hourlyRate() == null

                                        ? BigDecimal.ZERO

                                        : request.hourlyRate()
                        );

        // =============================================
        // EXISTING MONTHLY BASIC SALARY
        //
        // Outlet Manager monthly salary is validated
        // as a mandatory salary setting below.
        // =============================================

        BigDecimal monthlySalary =
                request.monthlyBasicSalary();

        // =============================================
        // EXISTING STANDARD DAILY WORKING HOURS
        //
        // Default = 8 hours.
        //
        // Actual regular and overtime working hours
        // will be calculated by EmployeePayrollService.
        // =============================================

        BigDecimal dailyHours =

                request.standardDailyHours() == null

                        ? DEFAULT_DAILY_HOURS

                        : request.standardDailyHours();

        // =============================================
        // NEW: FIXED OVERTIME HOURLY RATE
        //
        // Example:
        //
        // Overtime hourly rate = Rs.350
        //
        // Payroll calculation:
        //
        // Actual overtime hours x Rs.350
        //
        // Actual overtime hours are calculated
        // separately from completed attendance
        // after the configured factory closing time.
        //
        // No overtime multiplier calculation here.
        // =============================================

        BigDecimal overtimeHourlyRate =
                validateOvertimeHourlyRate(

                        request.overtimeHourlyRate()

                );

        // =============================================
        // LEGACY OVERTIME MULTIPLIER
        //
        // The existing database column is still
        // NOT NULL.
        //
        // Save the existing default value only for
        // backward compatibility.
        //
        // The legacy request multiplier is no longer
        // used for new salary registrations.
        // =============================================

        BigDecimal otMultiplier =
                DEFAULT_OT_MULTIPLIER;

        // =============================================
        // EXISTING SALARY CONFIGURATION VALIDATION
        //
        // Original hourly and monthly basic salary
        // rules preserved.
        //
        // Legacy overtime multiplier validation is
        // no longer required for newly supplied
        // fixed-rate overtime settings.
        // =============================================

        if (

                hourlyRate.signum() < 0

                ||

                dailyHours.signum() <= 0

                ||

                dailyHours.compareTo(
                        new BigDecimal("24")
                ) > 0

                ||

                (
                        PAY_TYPE_MONTHLY.equals(payType)

                        &&

                        (
                                monthlySalary == null

                                ||

                                monthlySalary.signum() < 0
                        )
                )

        ) {

            throw new ResponseStatusException(

                    HttpStatus.BAD_REQUEST,

                    "Invalid salary configuration"
            );
        }

        // =============================================
        // SAVE EMPLOYEE, SALARY SETTINGS AND
        // OPTIONAL LOGIN ACCOUNT
        //
        // All writes remain inside the existing
        // Spring Boot transaction.
        // =============================================

        try {

            // =========================================
            // EXISTING INSERT EMPLOYEE RECORD
            // =========================================

            Long employeeId =
                    jdbc.queryForObject(
                            """
                            INSERT INTO public.employee (
                                full_name,
                                role,
                                phone,
                                address,
                                status,
                                joined_date
                            )
                            VALUES (
                                ?, ?, ?, ?,
                                'ACTIVE',
                                CURRENT_DATE
                            )
                            RETURNING id
                            """,

                            Long.class,

                            name,

                            jobRole,

                            request.phone(),

                            request.address()
                    );

            if (employeeId == null) {

                throw new IllegalStateException(
                        "Failed to create employee"
                );
            }

            // =========================================
            // UPDATED INSERT EMPLOYEE SALARY SETTINGS
            //
            // NEW FIELD:
            //
            // overtime_hourly_rate
            //
            // Monthly Outlet Manager example:
            //
            // employee_id          = new employee ID
            // pay_type             = MONTHLY
            // hourly_rate          = 0
            // monthly_basic_salary = 50000
            // standard_daily_hours = 8
            // overtime_multiplier  = 1.50 (legacy)
            // overtime_hourly_rate = 350.00
            //
            // The existing effective_from and updated_at
            // database defaults remain unchanged.
            // =========================================

            jdbc.update(
                    """
                    INSERT INTO public.employee_pay_settings (
                        employee_id,
                        pay_type,
                        hourly_rate,
                        monthly_basic_salary,
                        standard_daily_hours,
                        overtime_multiplier,
                        overtime_hourly_rate
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,

                    employeeId,

                    payType,

                    hourlyRate,

                    monthlySalary,

                    dailyHours,

                    otMultiplier,

                    overtimeHourlyRate
            );

            // =========================================
            // EXISTING OPTIONAL EMPLOYEE LOGIN CREATION
            //
            // Other roles retain their previous
            // account registration behavior.
            //
            // Outlet Manager registrations do not
            // execute this block.
            //
            // Existing Outlet Manager accounts are
            // not modified or linked automatically.
            // =========================================

            if (createLogin) {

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
                        VALUES (
                            ?, ?, ?, ?, 'EMPLOYEE',
                            TRUE, TRUE,
                            CURRENT_TIMESTAMP,
                            CURRENT_TIMESTAMP
                        )
                        """,

                        employeeId,

                        name,

                        email,

                        passwordHash
                );
            }

            // =========================================
            // EXISTING REGISTRATION RESPONSE
            //
            // Original response keys and message
            // preserved for frontend compatibility.
            //
            // Outlet Manager:
            // loginCreated = false
            //
            // Other roles:
            // loginCreated follows requested option.
            // =========================================

            return Map.of(

                    "employeeId",

                    employeeId,

                    "loginCreated",

                    createLogin,

                    "message",

                    "Employee registration completed"
            );

        } catch (DuplicateKeyException exception) {

            // =========================================
            // EXISTING DUPLICATE ACCOUNT HANDLING
            //
            // The transaction is rolled back if a
            // database uniqueness violation occurs.
            // =========================================

            throw new ResponseStatusException(

                    HttpStatus.CONFLICT,

                    "Employee email or account already exists"
            );
        }
    }
}
