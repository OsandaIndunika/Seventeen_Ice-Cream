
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

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;

    public EmployeeAccountRegistrationService(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder
    ) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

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
            BigDecimal overtimeMultiplier
    ) {}

    @Transactional
    @PreAuthorize(
        "hasAnyRole('ADMIN','FACTORY_MANAGER')"
    )
    public Map<String, Object> register(
            RegistrationRequest request
    ) {
        if (request == null
                || request.fullName() == null
                || request.fullName().isBlank()
                || request.role() == null
                || request.role().isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Employee name and role are required"
            );
        }

        String name = request.fullName().trim();
        String jobRole = request.role().trim();

        if (name.length() > 150 || jobRole.length() > 100) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Employee name or role is too long"
            );
        }

        boolean createLogin =
                Boolean.TRUE.equals(request.createLogin());

        String email = null;
        String passwordHash = null;

        if (createLogin) {
            if (request.email() == null
                    || request.email().isBlank()
                    || request.password() == null
                    || request.password().length() < 12) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Valid email and password of at least " +
                    "12 characters are required"
                );
            }

            email = request.email()
                    .trim()
                    .toLowerCase(Locale.ROOT);

            if (email.length() > 254
                    || !email.matches(
                        "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"
                    )) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid employee email"
                );
            }

            passwordHash =
                    passwordEncoder.encode(request.password());
        }

        String payType = request.payType() == null
                ? "HOURLY"
                : request.payType().trim().toUpperCase(Locale.ROOT);

        if (!payType.equals("HOURLY")
                && !payType.equals("MONTHLY")) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid salary type"
            );
        }

        BigDecimal hourlyRate = request.hourlyRate() == null
                ? BigDecimal.ZERO
                : request.hourlyRate();

        BigDecimal monthlySalary = request.monthlyBasicSalary();

        BigDecimal dailyHours = request.standardDailyHours() == null
                ? new BigDecimal("8")
                : request.standardDailyHours();

        BigDecimal otMultiplier = request.overtimeMultiplier() == null
                ? new BigDecimal("1.5")
                : request.overtimeMultiplier();

        if (hourlyRate.signum() < 0
                || dailyHours.signum() <= 0
                || dailyHours.compareTo(
                    new BigDecimal("24")
                ) > 0
                || otMultiplier.compareTo(
                    BigDecimal.ONE
                ) < 0
                || (payType.equals("MONTHLY")
                    && (monthlySalary == null
                        || monthlySalary.signum() < 0))) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid salary configuration"
            );
        }

        try {
            Long employeeId = jdbc.queryForObject(
                """
                INSERT INTO public.employee (
                    full_name,
                    role,
                    phone,
                    address,
                    status,
                    joined_date
                )
                VALUES (?, ?, ?, ?, 'ACTIVE', CURRENT_DATE)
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

            jdbc.update(
                """
                INSERT INTO public.employee_pay_settings (
                    employee_id,
                    pay_type,
                    hourly_rate,
                    monthly_basic_salary,
                    standard_daily_hours,
                    overtime_multiplier
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                employeeId,
                payType,
                hourlyRate,
                monthlySalary,
                dailyHours,
                otMultiplier
            );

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

            return Map.of(
                "employeeId", employeeId,
                "loginCreated", createLogin,
                "message",
                "Employee registration completed"
            );

        } catch (DuplicateKeyException exception) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Employee email or account already exists"
            );
        }
    }
}
