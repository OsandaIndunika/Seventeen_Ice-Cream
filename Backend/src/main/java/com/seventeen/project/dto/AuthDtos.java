package com.seventeen.project.dto;

import com.seventeen.project.model.AppUser;
import com.seventeen.project.model.Role;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

// =====================================================
// AUTHENTICATION DATA TRANSFER OBJECTS
//
// Existing functionality preserved:
//
// 1. User login.
// 2. Public wholesale registration.
// 3. Safe authenticated user information.
// 4. JWT authentication response.
// 5. Staff account creation.
// 6. Employee email updates.
// 7. Administrative password resets.
// 8. Account activation and deactivation.
// 9. Role management.
//
// Employee password change status is retrieved from:
//
// public.app_users.must_change_password
//
// The DTO does not independently calculate or modify
// the mandatory password change requirement.
// =====================================================

public final class AuthDtos {

    private AuthDtos() {}

    // =================================================
    // LOGIN REQUEST
    //
    // React sends this request when a user logs in.
    //
    // Existing email and password validation preserved.
    //
    // Login must not automatically reset the employee's
    // mandatory password change status.
    // =================================================

    public record LoginRequest(

            @NotBlank
            @Email
            String email,

            @NotBlank
            String password

    ) {}

    // =================================================
    // PUBLIC WHOLESALE REGISTRATION
    //
    // Existing registration validation preserved.
    //
    // Public registration creates wholesale accounts
    // through AuthService.
    //
    // Minimum password length: 12 characters.
    //
    // Wholesale customers create personal passwords
    // during registration.
    // =================================================

    public record RegisterRequest(

            @NotBlank
            String fullName,

            @NotBlank
            @Email
            String email,

            @NotBlank
            @Size(min = 12)
            String password

    ) {}

    // =================================================
    // SAFE USER RESPONSE
    //
    // Returned to the React frontend after successful
    // authentication.
    //
    // The response must never contain:
    //
    // - Plain-text passwords.
    // - Encoded passwords.
    // - Password reset secrets.
    //
    // PASSWORD CHANGE POLICY:
    //
    // mustChangePassword = true
    //
    // The employee must change the temporary password
    // before accessing protected employee functionality.
    //
    // mustChangePassword = false
    //
    // The employee can access the normal dashboard
    // without being required to change the password.
    //
    // The Security section remains available for
    // voluntary password changes.
    //
    // The value must come directly from the AppUser
    // entity, which represents the current database
    // account information.
    // =================================================

    public record UserResponse(

            Long id,

            Integer employeeId,

            String fullName,

            String email,

            Role role,

            boolean enabled,

            boolean mustChangePassword

    ) {

        // =============================================
        // MAP APP USER TO SAFE USER RESPONSE
        //
        // IMPORTANT:
        //
        // Do not determine mustChangePassword using
        // only the EMPLOYEE role.
        //
        // Do not hardcode the value to TRUE.
        //
        // Do not hardcode the value to FALSE.
        //
        // Use the actual AppUser password change flag.
        //
        // Database:
        //
        // public.app_users.must_change_password
        //
        // Existing response structure preserved.
        // =============================================

        public static UserResponse from(AppUser user) {

            return new UserResponse(

                    user.getId(),

                    user.getEmployeeId(),

                    user.getFullName(),

                    user.getEmail(),

                    user.getRole(),

                    user.isEnabled(),

                    // Actual database password status.
                    user.isMustChangePassword()

            );
        }
    }

    // =================================================
    // SUCCESSFUL AUTHENTICATION RESPONSE
    //
    // Existing JSON response structure:
    //
    // {
    //     "token": "...",
    //     "tokenType": "Bearer",
    //     "user": {
    //         "id": 15,
    //         "employeeId": 12,
    //         "fullName": "Employee Name",
    //         "email": "employee@example.com",
    //         "role": "EMPLOYEE",
    //         "enabled": true,
    //         "mustChangePassword": false
    //     }
    // }
    //
    // The frontend must access:
    //
    // response.user.mustChangePassword
    //
    // A valid FALSE value must not be replaced with
    // TRUE by frontend fallback logic.
    //
    // Existing authentication response preserved.
    // =================================================

    public record AuthResponse(

            String token,

            String tokenType,

            UserResponse user

    ) {}

    // =================================================
    // STAFF ACCOUNT CREATION REQUEST
    //
    // Existing staff account creation fields and
    // validation preserved.
    //
    // Employees created with temporary passwords must
    // have must_change_password = TRUE.
    //
    // The actual initialization is performed by the
    // existing account creation service, not this DTO.
    // =================================================

    public record CreateStaffRequest(

            @NotBlank
            String fullName,

            @NotBlank
            @Email
            String email,

            @NotBlank
            @Size(min = 12)
            String password,

            @NotNull
            Role role,

            Integer employeeId

    ) {}

    // =================================================
    // EMPLOYEE EMAIL UPDATE REQUEST
    //
    // Existing functionality preserved.
    //
    // Updating an employee's email must not
    // automatically require another password change.
    // =================================================

    public record EmailRequest(

            @NotBlank
            @Email
            String email

    ) {}

    // =================================================
    // ADMINISTRATIVE PASSWORD RESET REQUEST
    //
    // Existing password reset validation preserved.
    //
    // When an authorized administrator or manager
    // resets an employee account to a temporary
    // password, the existing reset service should set:
    //
    // must_change_password = TRUE
    //
    // After the employee successfully changes that
    // temporary password, the password change service
    // should set:
    //
    // must_change_password = FALSE
    //
    // Administrative password resets and voluntary
    // employee password changes remain separate
    // operations.
    // =================================================

    public record PasswordResetRequest(

            @NotBlank
            @Size(min = 12)
            String newPassword

    ) {}

    // =================================================
    // ACCOUNT STATUS UPDATE REQUEST
    //
    // Existing enable and disable functionality
    // preserved.
    //
    // Account status changes must not automatically
    // modify the mandatory password change flag.
    // =================================================

    public record StatusRequest(

            boolean enabled

    ) {}

    // =================================================
    // ASSIGNED ROLE UPDATE REQUEST
    //
    // Existing role validation and role management
    // functionality preserved.
    //
    // Password change requirements must not be
    // determined solely from the assigned role.
    // =================================================

    public record RoleRequest(

            @NotNull
            Role role

    ) {}
}