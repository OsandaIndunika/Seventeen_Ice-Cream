package com.seventeen.project.service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EmployeePasswordService {

    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;

    private static final SecureRandom RANDOM =
            new SecureRandom();

    public EmployeePasswordService(
            JdbcTemplate jdbc,
            PasswordEncoder passwordEncoder
    ) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
    }

    // =====================================================
    // EMPLOYEE ACCOUNT INFORMATION
    //
    // The mandatory password change status is retrieved
    // directly from public.app_users.must_change_password.
    //
    // TRUE:
    // Employee must replace the temporary password.
    //
    // FALSE:
    // Employee can access the normal dashboard and
    // voluntarily change the password through Security.
    //
    // Password version is preserved for existing JWT
    // authentication and session invalidation.
    // =====================================================

    private record Account(
            long id,
            long employeeId,
            String email,
            String passwordHash,
            boolean mustChangePassword,
            int passwordVersion
    ) {}

    // =====================================================
    // FIND EMPLOYEE ACCOUNT BY JWT EMAIL
    //
    // Always retrieve the current database account.
    //
    // Do not determine mandatory password changes
    // solely from the EMPLOYEE role.
    //
    // Existing account validation and row locking
    // functionality preserved.
    // =====================================================

    private Account findEmployee(
            String authenticatedEmail,
            boolean lock
    ) {
        if (
            authenticatedEmail == null ||
            authenticatedEmail.isBlank()
        ) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Authentication required"
            );
        }

        String sql =
                """
                SELECT
                    u.id,
                    u.employee_id,
                    u.email,
                    u.password,
                    u.must_change_password,
                    u.password_version

                FROM public.app_users u

                JOIN public.employee e
                    ON e.id = u.employee_id

                WHERE LOWER(u.email) = LOWER(?)
                  AND UPPER(TRIM(u.role)) = 'EMPLOYEE'
                  AND u.enabled = TRUE
                  AND UPPER(TRIM(e.status)) = 'ACTIVE'
                """
                + (lock ? " FOR UPDATE OF u" : "");

        var result = jdbc.query(
                sql,
                (rs, rowNum) -> new Account(
                        rs.getLong("id"),
                        rs.getLong("employee_id"),
                        rs.getString("email"),
                        rs.getString("password"),
                        rs.getBoolean("must_change_password"),
                        rs.getInt("password_version")
                ),
                authenticatedEmail.trim()
        );

        if (result.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Active employee account not found"
            );
        }

        return result.get(0);
    }

    // =====================================================
    // PASSWORD POLICY
    //
    // Existing password requirements preserved:
    //
    // 1. Minimum 12 characters.
    // 2. Maximum 72 UTF-8 bytes.
    // 3. Must not contain the employee's email username.
    //
    // Password confirmation and current password reuse
    // validation are handled separately.
    // =====================================================

    private void validateNewPassword(
            String newPassword,
            String employeeEmail
    ) {
        if (newPassword == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password is required"
            );
        }

        int byteLength = newPassword
                .getBytes(StandardCharsets.UTF_8)
                .length;

        // BCrypt hashes only the first 72 UTF-8 bytes.
        // Reject longer values to avoid truncation.

        if (
            newPassword.length() < 12 ||
            byteLength > 72
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Password must have at least 12 " +
                    "characters and at most 72 UTF-8 bytes"
            );
        }

        if (
            employeeEmail != null &&
            newPassword.toLowerCase(Locale.ROOT)
                .contains(
                    employeeEmail
                        .split("@")[0]
                        .toLowerCase(Locale.ROOT)
                )
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Password must not contain your email username"
            );
        }
    }

    // =====================================================
    // CHECK PASSWORD CHANGE REQUIREMENT
    //
    // GET /api/employee/password/status
    //
    // IMPORTANT:
    //
    // This method only retrieves the current account
    // information.
    //
    // It does not change the stored password.
    // It does not increment the password version.
    // It does not reset must_change_password to TRUE.
    //
    // New employee using a temporary password:
    //
    // mustChangePassword = true
    //
    // Employee who has configured a personal password:
    //
    // mustChangePassword = false
    //
    // The frontend must preserve the actual Boolean
    // value returned by this endpoint.
    // =====================================================

    @Transactional(readOnly = true)
    public Map<String, Object> passwordStatus(
            String authenticatedEmail
    ) {
        Account account = findEmployee(
                authenticatedEmail,
                false
        );

        boolean mustChangePassword =
                account.mustChangePassword();

        return Map.of(
                "employeeId",
                account.employeeId(),

                "mustChangePassword",
                mustChangePassword,

                "passwordVersion",
                account.passwordVersion()
        );
    }

    // =====================================================
    // CHANGE OWN PASSWORD
    //
    // POST /api/employee/password/change
    //
    // EMPLOYEE ONLY
    //
    // Supports both:
    //
    // 1. Mandatory first-login password change.
    //
    // 2. Voluntary password change through the
    //    Employee Dashboard Security section.
    //
    // An employee does not need to have
    // must_change_password = TRUE to change
    // their personal password.
    //
    // Every successful password change must set:
    //
    // must_change_password = FALSE
    //
    // Failed password changes must not modify
    // the password or mandatory password status.
    // =====================================================

    @Transactional
    public Map<String, Object> changePassword(
            String authenticatedEmail,
            String currentPassword,
            String newPassword,
            String confirmPassword
    ) {

        // ================================================
        // RETRIEVE AND LOCK EMPLOYEE ACCOUNT
        // ================================================

        Account account = findEmployee(
                authenticatedEmail,
                true
        );

        // ================================================
        // VERIFY CURRENT PASSWORD
        //
        // Existing password verification preserved.
        // ================================================

        if (
            currentPassword == null ||
            !passwordEncoder.matches(
                    currentPassword,
                    account.passwordHash()
            )
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Current password is incorrect"
            );
        }

        // ================================================
        // VALIDATE NEW PASSWORD
        // ================================================

        validateNewPassword(
                newPassword,
                account.email()
        );

        // ================================================
        // VALIDATE PASSWORD CONFIRMATION
        // ================================================

        if (
            confirmPassword == null ||
            !newPassword.equals(confirmPassword)
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password and confirmation do not match"
            );
        }

        // ================================================
        // PREVENT CURRENT PASSWORD REUSE
        // ================================================

        if (
            passwordEncoder.matches(
                    newPassword,
                    account.passwordHash()
            )
        ) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password must differ from current password"
            );
        }

        // ================================================
        // ENCODE NEW PASSWORD
        //
        // Never store the plaintext password.
        // ================================================

        String newHash =
                passwordEncoder.encode(newPassword);

        // ================================================
        // UPDATE PASSWORD AND CLEAR MANDATORY FLAG
        //
        // This is the main password change operation.
        //
        // Both mandatory and voluntary changes set
        // must_change_password to FALSE.
        //
        // Existing password_changed_at and
        // password_version functionality preserved.
        //
        // All updates occur within the same transaction.
        // ================================================

        int changed = jdbc.update(
                """
                UPDATE public.app_users
                SET
                    password = ?,
                    must_change_password = FALSE,
                    password_changed_at = CURRENT_TIMESTAMP,
                    password_version = password_version + 1,
                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                  AND enabled = TRUE
                """,
                newHash,
                account.id()
        );

        if (changed != 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Password update failed"
            );
        }

        // ================================================
        // RETRIEVE UPDATED ACCOUNT STATUS
        //
        // Read the actual stored values after the update.
        //
        // Do not return stale values from the Account
        // object retrieved before changing the password.
        //
        // The existing transaction can read its own
        // database changes.
        // ================================================

        Account updatedAccount = findEmployee(
                authenticatedEmail,
                false
        );

        // ================================================
        // VERIFY MANDATORY PASSWORD FLAG WAS CLEARED
        //
        // If the database does not contain FALSE after
        // the update, reject the operation.
        //
        // The transaction will roll back.
        // ================================================

        if (updatedAccount.mustChangePassword()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Unable to clear mandatory password change status"
            );
        }

        // ================================================
        // VERIFY PASSWORD VERSION WAS UPDATED
        //
        // Existing security versioning must be preserved.
        // ================================================

        if (
            (long) updatedAccount.passwordVersion() !=
            (long) account.passwordVersion() + 1L
        ) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Unable to update password version"
            );
        }

        // ================================================
        // RETURN SUCCESSFUL PASSWORD CHANGE RESPONSE
        //
        // Existing fields preserved:
        //
        // success
        // mustChangePassword
        // message
        //
        // Additional information:
        //
        // employeeId
        // passwordVersion
        //
        // The employee must log in again using the new
        // password to obtain a fresh authentication token.
        //
        // Subsequent login must return:
        //
        // user.mustChangePassword = false
        //
        // No mandatory password change should appear
        // during subsequent normal login.
        //
        // The Security menu remains available for
        // optional future password changes.
        // ================================================

        return Map.of(
                "success",
                true,

                "employeeId",
                updatedAccount.employeeId(),

                "mustChangePassword",
                updatedAccount.mustChangePassword(),

                "passwordVersion",
                updatedAccount.passwordVersion(),

                "message",
                "Password changed successfully. Please log in again."
        );
    }

    // =====================================================
    // MANAGER TEMPORARY PASSWORD RESET
    //
    // ONLY FOR ACTIVE EMPLOYEE ACCOUNTS
    //
    // This operation deliberately sets:
    //
    // must_change_password = TRUE
    //
    // This is different from an employee voluntarily
    // changing their own password.
    //
    // After a manager-issued temporary password reset,
    // the employee must change the temporary password
    // once again.
    //
    // IMPORTANT:
    //
    // The generated password is returned only once.
    // Do not log or save the plaintext password.
    //
    // Existing manager authorization must remain
    // enforced by the controller and Spring Security.
    // =====================================================

    @Transactional
    public Map<String, Object> resetEmployeePassword(
            long employeeId
    ) {

        // ================================================
        // VALIDATE EMPLOYEE ID
        // ================================================

        if (employeeId <= 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid employee ID"
            );
        }

        // ================================================
        // RETRIEVE AND LOCK ACTIVE EMPLOYEE ACCOUNT
        //
        // Existing account restrictions preserved.
        // ================================================

        var accounts = jdbc.queryForList(
                """
                SELECT u.id
                FROM public.app_users u

                JOIN public.employee e
                    ON e.id = u.employee_id

                WHERE u.employee_id = ?
                  AND UPPER(TRIM(u.role)) = 'EMPLOYEE'
                  AND u.enabled = TRUE
                  AND UPPER(TRIM(e.status)) = 'ACTIVE'

                FOR UPDATE OF u
                """,
                employeeId
        );

        if (accounts.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Active employee account not found"
            );
        }

        long userId = ((Number) accounts.get(0)
                .get("id")).longValue();

        // ================================================
        // GENERATE SECURE TEMPORARY PASSWORD
        //
        // 24 securely generated random bytes.
        //
        // URL-safe Base64 results in a 32-character
        // temporary password.
        //
        // Existing temporary password generation
        // functionality preserved.
        // ================================================

        byte[] randomBytes = new byte[24];

        RANDOM.nextBytes(randomBytes);

        String temporaryPassword =
                Base64.getUrlEncoder()
                        .withoutPadding()
                        .encodeToString(randomBytes);

        // ================================================
        // ENCODE TEMPORARY PASSWORD
        // ================================================

        String encodedPassword =
                passwordEncoder.encode(temporaryPassword);

        // ================================================
        // SAVE TEMPORARY PASSWORD
        //
        // A manager-issued temporary password must
        // require a mandatory password change.
        //
        // Existing password version increment preserved.
        //
        // Normal employee login must never execute
        // this reset operation automatically.
        // ================================================

        int changed = jdbc.update(
                """
                UPDATE public.app_users
                SET
                    password = ?,
                    must_change_password = TRUE,
                    password_changed_at = CURRENT_TIMESTAMP,
                    password_version = password_version + 1,
                    updated_at = CURRENT_TIMESTAMP

                WHERE id = ?
                """,
                encodedPassword,
                userId
        );

        // ================================================
        // VERIFY PASSWORD RESET WAS SUCCESSFUL
        //
        // Do not return a temporary password if the
        // corresponding database update failed.
        // ================================================

        if (changed != 1) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Temporary password reset failed"
            );
        }

        // ================================================
        // RETURN EXISTING RESET RESPONSE
        //
        // Existing response structure preserved.
        //
        // Temporary password is returned only to the
        // authorized manager performing the reset.
        // ================================================

        return Map.of(
                "employeeId",
                employeeId,

                "temporaryPassword",
                temporaryPassword,

                "mustChangePassword",
                true,

                "message",
                "Temporary password generated. " +
                "Share it securely with the employee."
        );
    }
}