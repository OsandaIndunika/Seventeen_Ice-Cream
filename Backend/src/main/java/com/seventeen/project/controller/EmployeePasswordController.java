package com.seventeen.project.controller;

import com.seventeen.project.service.EmployeePasswordService;

import java.security.Principal;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

// =====================================================
// EMPLOYEE PASSWORD CONTROLLER
//
// Existing functionality:
//
// 1. Retrieve employee password change status.
// 2. Change temporary employee password.
// 3. Voluntarily change personal password.
//
// PASSWORD CHANGE POLICY:
//
// Newly created employee accounts with temporary
// passwords must have:
//
// must_change_password = TRUE
//
// After a successful mandatory password change:
//
// must_change_password = FALSE
//
// Subsequent employee logins must not require
// another mandatory password change.
//
// Employees can voluntarily change their passwords
// through the Security section of EmployeeDashboard.
//
// Only new temporary password issuance or an
// authorized temporary password reset should
// set the mandatory password change flag to TRUE.
//
// Actual password verification, password encoding,
// database updates and validation are handled by
// EmployeePasswordService.
//
// All endpoints remain restricted to EMPLOYEE.
// =====================================================

@RestController
@RequestMapping("/api/employee/password")
@PreAuthorize("hasRole('EMPLOYEE')")
public class EmployeePasswordController {

    // =====================================================
    // EXISTING EMPLOYEE PASSWORD SERVICE
    // =====================================================

    private final EmployeePasswordService passwordService;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public EmployeePasswordController(
            EmployeePasswordService passwordService
    ) {
        this.passwordService = passwordService;
    }

    // =====================================================
    // EXISTING CHANGE PASSWORD REQUEST DTO
    //
    // Used for both:
    //
    // 1. Mandatory first-login password changes.
    // 2. Voluntary password changes through Security.
    //
    // Existing request field names preserved.
    //
    // Validation remains inside EmployeePasswordService.
    // =====================================================

    public record ChangePasswordRequest(
            String currentPassword,
            String newPassword,
            String confirmPassword
    ) {}

    // =====================================================
    // NO-CACHE RESPONSE HELPER
    //
    // Password status information must not be served
    // from an outdated browser or intermediary cache.
    //
    // Always return the current status obtained from
    // the EmployeePasswordService.
    //
    // Existing JSON response body remains unchanged.
    // =====================================================

    private ResponseEntity<Map<String, Object>> noCacheResponse(
            Map<String, Object> response
    ) {
        return ResponseEntity
                .ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .header(HttpHeaders.EXPIRES, "0")
                .body(response);
    }

    // =====================================================
    // GET EMPLOYEE PASSWORD STATUS
    //
    // GET /api/employee/password/status
    //
    // The authenticated employee is identified using
    // the existing Principal supplied by Spring Security.
    //
    // EmployeePasswordService must retrieve the actual
    // value from:
    //
    // public.app_users.must_change_password
    //
    // EXPECTED BEHAVIOUR:
    //
    // TRUE:
    //
    // Mandatory password change is required.
    //
    // FALSE:
    //
    // Employee can access the normal dashboard.
    //
    // The Security option remains available for
    // voluntary password changes.
    //
    // This endpoint must not modify the password
    // or reset the mandatory password change flag.
    //
    // Response caching is disabled.
    // =====================================================

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status(
            Principal principal
    ) {

        Map<String, Object> response =
                passwordService.passwordStatus(
                        principal.getName()
                );

        return noCacheResponse(response);
    }

    // =====================================================
    // CHANGE EMPLOYEE PASSWORD
    //
    // POST /api/employee/password/change
    //
    // Supports:
    //
    // 1. Mandatory temporary password replacement.
    //
    // 2. Voluntary personal password changes through
    //    the Employee Dashboard Security section.
    //
    // The employee does not need to have:
    //
    // must_change_password = TRUE
    //
    // to voluntarily change their password.
    //
    // EmployeePasswordService is responsible for:
    //
    // - Retrieving the authenticated account.
    // - Verifying the current password.
    // - Validating the new password.
    // - Checking the confirmation password.
    // - Preventing current password reuse.
    // - Encoding the new password.
    // - Updating the stored password.
    // - Setting must_change_password = FALSE.
    // - Updating the account modification timestamp.
    //
    // All successful password changes must preserve
    // or establish must_change_password = FALSE.
    //
    // Failed password changes must not clear the
    // mandatory password change requirement.
    //
    // Existing request fields and service invocation
    // remain unchanged.
    //
    // Response caching is disabled.
    // =====================================================

    @PostMapping("/change")
    public ResponseEntity<Map<String, Object>> changePassword(
            Principal principal,
            @RequestBody ChangePasswordRequest request
    ) {

        Map<String, Object> response =
                passwordService.changePassword(
                        principal.getName(),
                        request.currentPassword(),
                        request.newPassword(),
                        request.confirmPassword()
                );

        return noCacheResponse(response);
    }
}