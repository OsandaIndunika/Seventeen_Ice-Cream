package com.seventeen.project.service;

import com.seventeen.project.dto.AuthDtos.AuthResponse;
import com.seventeen.project.dto.AuthDtos.LoginRequest;
import com.seventeen.project.dto.AuthDtos.RegisterRequest;
import com.seventeen.project.dto.AuthDtos.UserResponse;

import com.seventeen.project.model.AppUser;
import com.seventeen.project.model.Role;
import com.seventeen.project.repository.UserRepository;
import com.seventeen.project.security.JwtService;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;

@Service
public class AuthService {

    // =====================================================
    // EXISTING DEPENDENCIES
    // =====================================================

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final AuthenticationManager manager;
    private final CustomUserDetailsService details;
    private final JwtService jwt;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public AuthService(
            UserRepository users,
            PasswordEncoder encoder,
            AuthenticationManager manager,
            CustomUserDetailsService details,
            JwtService jwt
    ) {
        this.users = users;
        this.encoder = encoder;
        this.manager = manager;
        this.details = details;
        this.jwt = jwt;
    }

    // =====================================================
    // LOGIN FOR ALL USER ROLES
    //
    // Existing supported roles:
    //
    // ADMIN
    // FACTORY_MANAGER
    // SALES_MANAGER
    // OUTLET_MANAGER
    // DELIVERY_PERSON
    // EMPLOYEE
    // WHOLESALE
    //
    // PASSWORD CHANGE POLICY:
    //
    // New employee accounts created with temporary
    // passwords have:
    //
    // must_change_password = TRUE
    //
    // After successfully changing the temporary
    // password, the password management service sets:
    //
    // must_change_password = FALSE
    //
    // Subsequent login attempts must preserve that
    // database value.
    //
    // Login must NEVER automatically reset the
    // mandatory password change flag to TRUE.
    //
    // UserResponse.from(user) must return the actual
    // password change flag stored in the AppUser entity.
    // =====================================================

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {

        // ================================================
        // NORMALIZE EMAIL
        //
        // Existing functionality preserved.
        // ================================================

        String email = req.email()
                .trim()
                .toLowerCase(Locale.ROOT);

        // ================================================
        // AUTHENTICATE EXISTING LOGIN CREDENTIALS
        //
        // The AuthenticationManager verifies the
        // submitted password against the stored
        // encoded password.
        // ================================================

        try {

            manager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            email,
                            req.password()
                    )
            );

        } catch (AuthenticationException e) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid email or password"
            );
        }

        // ================================================
        // RETRIEVE EXISTING USER ACCOUNT
        //
        // The actual account information is retrieved
        // from the database during login.
        //
        // This includes the mapped value of:
        //
        // public.app_users.must_change_password
        //
        // No hardcoded mandatory password change
        // value is assigned based on the user's role.
        // ================================================

        AppUser user = users.findByEmailIgnoreCase(email)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.UNAUTHORIZED,
                                "Invalid email or password"
                        )
                );

        // ================================================
        // VERIFY ACCOUNT IS ENABLED
        //
        // Existing disabled-account protection
        // remains unchanged.
        // ================================================

        if (!user.isEnabled()) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Invalid email or password"
            );
        }

        // ================================================
        // LOAD EXISTING SPRING SECURITY USER DETAILS
        //
        // Existing role-based authorities and
        // authentication functionality preserved.
        // ================================================

        UserDetails userDetails =
                details.loadUserByUsername(email);

        // ================================================
        // GENERATE JWT TOKEN
        //
        // Existing JWT generation preserved.
        //
        // A new token is generated for every successful
        // login using the existing security service.
        // ================================================

        String token =
                jwt.generateToken(userDetails);

        // ================================================
        // PREPARE AUTHENTICATED USER RESPONSE
        //
        // UserResponse.from(user) must include the
        // authoritative mustChangePassword value
        // retrieved from the existing account.
        //
        // FIRST LOGIN:
        //
        // mustChangePassword = true
        //
        // SUBSEQUENT LOGIN AFTER PASSWORD CHANGE:
        //
        // mustChangePassword = false
        //
        // Do not modify the database password flag
        // during normal authentication.
        // ================================================

        UserResponse userResponse =
                UserResponse.from(user);

        // ================================================
        // RETURN EXISTING AUTHENTICATION RESPONSE
        //
        // Existing response structure preserved:
        //
        // token
        // tokenType
        // user
        //
        // The employee password change status belongs
        // inside the existing UserResponse object.
        // ================================================

        return new AuthResponse(
                token,
                "Bearer",
                userResponse
        );
    }

    // =====================================================
    // PUBLIC REGISTRATION FOR WHOLESALE CUSTOMERS ONLY
    //
    // Existing public registration functionality
    // remains unchanged.
    //
    // Public registration must never create accounts
    // with privileged administrative or staff roles.
    //
    // Wholesale customers select their own passwords
    // during registration, so a mandatory temporary
    // password change is not required.
    // =====================================================

    @Transactional
    public AuthResponse register(RegisterRequest req) {

        // ================================================
        // NORMALIZE EMAIL
        // ================================================

        String email = req.email()
                .trim()
                .toLowerCase(Locale.ROOT);

        // ================================================
        // CHECK DUPLICATE EMAIL
        //
        // Existing functionality preserved.
        // ================================================

        if (users.existsByEmailIgnoreCase(email)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Email already registered"
            );
        }

        // ================================================
        // CREATE WHOLESALE CUSTOMER ACCOUNT
        // ================================================

        AppUser user = new AppUser();

        user.setFullName(
                req.fullName().trim()
        );

        user.setEmail(email);

        // ================================================
        // BCRYPT PASSWORD HASHING
        //
        // Existing password encoding preserved.
        // ================================================

        user.setPassword(
                encoder.encode(req.password())
        );

        // ================================================
        // PREVENT PRIVILEGED PUBLIC REGISTRATION
        //
        // Publicly registered accounts must always
        // receive the WHOLESALE role.
        // ================================================

        user.setRole(Role.WHOLESALE);

        user.setEnabled(true);

        // ================================================
        // WHOLESALE PASSWORD CHANGE STATUS
        //
        // Wholesale customers create their own
        // personal passwords during registration.
        //
        // Therefore, mandatory temporary password
        // change is not required.
        //
        // Employee accounts created separately by
        // the Factory Manager must still initialize:
        //
        // must_change_password = TRUE
        //
        // This does not modify existing employee
        // registration or password reset operations.
        // ================================================

        user.setMustChangePassword(false);

        // ================================================
        // SAVE CUSTOMER ACCOUNT
        //
        // Existing duplicate-email protection
        // remains unchanged.
        // ================================================

        try {

            user = users.saveAndFlush(user);

        } catch (DataIntegrityViolationException e) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Email already registered"
            );
        }

        // ================================================
        // LOAD REGISTERED USER DETAILS
        // ================================================

        UserDetails userDetails =
                details.loadUserByUsername(email);

        // ================================================
        // GENERATE EXISTING JWT TOKEN
        // ================================================

        String token =
                jwt.generateToken(userDetails);

        // ================================================
        // PREPARE USER RESPONSE
        // ================================================

        UserResponse userResponse =
                UserResponse.from(user);

        // ================================================
        // RETURN EXISTING AUTHENTICATION RESPONSE
        // ================================================

        return new AuthResponse(
                token,
                "Bearer",
                userResponse
        );
    }
}