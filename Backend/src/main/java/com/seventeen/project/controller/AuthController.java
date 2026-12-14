package com.seventeen.project.controller;

import com.seventeen.project.dto.AuthDtos.AuthResponse;
import com.seventeen.project.dto.AuthDtos.LoginRequest;
import com.seventeen.project.dto.AuthDtos.RegisterRequest;

import com.seventeen.project.service.AuthService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.*;

// =====================================================
// AUTHENTICATION CONTROLLER
//
// EXISTING FUNCTIONALITY PRESERVED:
//
// 1. User login.
// 2. User registration.
// 3. JWT authentication through AuthService.
// 4. Existing role-based login.
// 5. Wholesale and staff authentication.
//
// =====================================================
// EMPLOYEE PASSWORD MANAGEMENT
// =====================================================
//
// The authoritative mandatory password change status
// is stored in:
//
// public.app_users.must_change_password
//
// NEW EMPLOYEE ACCOUNT:
//
// When an employee account is created with a temporary
// password:
//
// must_change_password = TRUE
//
// FIRST LOGIN:
//
// AuthService must retrieve the actual password change
// status from the database and include it in AuthResponse.
//
// When mustChangePassword = true:
//
// The employee must successfully change the temporary
// password before accessing protected employee
// dashboard functionality.
//
// AFTER SUCCESSFUL PASSWORD CHANGE:
//
// The employee password management service must:
//
// 1. Verify the current password.
// 2. Validate the new password.
// 3. Encode the new password.
// 4. Save the encoded password.
// 5. Set must_change_password = FALSE.
// 6. Update the account modification timestamp.
//
// SUBSEQUENT LOGINS:
//
// When mustChangePassword = false:
//
// The employee must be allowed to access the normal
// employee dashboard without being forced to change
// the password again.
//
// VOLUNTARY PASSWORD CHANGE:
//
// Employees can access the Security section of the
// Employee Dashboard whenever they want to change
// their personal passwords.
//
// A successful voluntary password change must keep:
//
// must_change_password = FALSE
//
// TEMPORARY PASSWORD RESET:
//
// Only an authorized temporary password reset or new
// employee account creation should set:
//
// must_change_password = TRUE
//
// Normal login must never reset this flag to TRUE.
//
// =====================================================
// EXISTING PASSWORD MANAGEMENT ENDPOINTS
// =====================================================
//
// GET /api/employee/password/status
//
// POST /api/employee/password/change
//
// Factory Manager password reset:
//
// POST /api/factory-manager/
// employee-passwords/{employeeId}/reset
//
// Actual password updates and reset operations are
// handled by the existing password management services.
//
// AuthController does not directly update passwords,
// modify password change flags or query the database.
//
// All existing authentication operations remain
// delegated to AuthService.
// =====================================================

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    // =================================================
    // EXISTING AUTHENTICATION SERVICE
    //
    // Responsible for:
    //
    // - Authenticating login credentials.
    // - Retrieving the existing user account.
    // - Validating account availability.
    // - Retrieving the existing user role.
    // - Retrieving the current mandatory password
    //   change status.
    // - Generating the JWT token.
    // - Returning the authentication response.
    // - Existing registration functionality.
    // =================================================

    private final AuthService auth;

    // =================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =================================================

    public AuthController(AuthService auth) {

        this.auth = auth;
    }

    // =================================================
    // LOGIN
    //
    // POST /api/auth/login
    //
    // Existing request validation and authentication
    // behavior preserved.
    //
    // AuthService must retrieve the current value of:
    //
    // public.app_users.must_change_password
    //
    // FIRST LOGIN WITH TEMPORARY PASSWORD:
    //
    // mustChangePassword = true
    //
    // The frontend opens the mandatory password
    // change interface.
    //
    // LOGIN AFTER PERSONAL PASSWORD IS CONFIGURED:
    //
    // mustChangePassword = false
    //
    // The frontend opens the normal employee
    // dashboard.
    //
    // The mandatory password change status must
    // never be determined solely from the EMPLOYEE
    // role.
    //
    // The Employee Dashboard can independently
    // verify the authoritative account status using:
    //
    // GET /api/employee/password/status
    //
    // Existing login behavior for:
    //
    // - ADMIN
    // - FACTORY_MANAGER
    // - SALES_MANAGER
    // - OUTLET_MANAGER
    // - DELIVERY_PERSON
    // - WHOLESALE
    //
    // remains unchanged.
    //
    // No direct password or database updates are
    // performed by this controller.
    // =================================================

    @PostMapping("/login")
    public AuthResponse login(
            @Valid @RequestBody LoginRequest req
    ) {

        return auth.login(req);
    }

    // =================================================
    // REGISTER
    //
    // POST /api/auth/register
    //
    // Existing registration functionality preserved.
    //
    // Existing account creation rules remain
    // within AuthService.
    //
    // Employee accounts created separately by the
    // Factory Manager with temporary passwords must
    // explicitly initialize:
    //
    // must_change_password = TRUE
    //
    // Existing regular registration behavior,
    // validation and HTTP response remain unchanged.
    //
    // Successful registration returns:
    //
    // HTTP 201 CREATED
    // =================================================

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(
            @Valid @RequestBody RegisterRequest req
    ) {

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(auth.register(req));
    }
}