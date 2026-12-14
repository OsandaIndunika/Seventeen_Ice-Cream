package com.seventeen.project.service;

import com.seventeen.project.model.AppUser;
import com.seventeen.project.repository.UserRepository;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Locale;

// =====================================================
// CUSTOM USER DETAILS SERVICE
//
// Existing functionality preserved:
//
// 1. Retrieve user accounts from PostgreSQL.
// 2. Normalize login email addresses.
// 3. Retrieve existing encoded passwords.
// 4. Retrieve existing user roles.
// 5. Validate account availability.
// 6. Support JWT authentication for all user roles.
//
// =====================================================
// EMPLOYEE PASSWORD CHANGE POLICY
// =====================================================
//
// Newly created employees using temporary passwords
// must change their passwords during the first login.
//
// The mandatory password change requirement is stored
// in:
//
// public.app_users.must_change_password
//
// TRUE:
//
// Employee must change the temporary password before
// accessing normal protected employee functionality.
//
// FALSE:
//
// Employee can access the normal dashboard without
// being required to change the password again.
//
// The Security section remains available for voluntary
// password changes.
//
// IMPORTANT:
//
// Mandatory password change and credential expiration
// are separate security concepts.
//
// Employees using temporary passwords must still be
// able to authenticate successfully.
//
// Do not mark employee credentials as expired solely
// because must_change_password = TRUE.
//
// Mandatory password change enforcement is handled by:
//
// MandatoryPasswordChangeFilter.java
//
// Actual password changes are handled by:
//
// EmployeePasswordService.java
//
// Employee JWT password version validation is handled by:
//
// JwtService.java
//
// This service does not modify passwords, account
// roles or mandatory password change flags.
// =====================================================

@Service
public class CustomUserDetailsService
        implements UserDetailsService {

    // =====================================================
    // EXISTING USER REPOSITORY
    // =====================================================

    private final UserRepository userRepository;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public CustomUserDetailsService(
            UserRepository userRepository
    ) {
        this.userRepository = userRepository;
    }

    // =====================================================
    // LOAD USER BY EMAIL
    //
    // Used by:
    //
    // AuthService.java
    // JwtAuthenticationFilter.java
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
    // All existing role-based authentication
    // functionality remains unchanged.
    // =====================================================

    @Override
    public UserDetails loadUserByUsername(String email)
            throws UsernameNotFoundException {

        // =================================================
        // VALIDATE EMAIL
        //
        // Reject missing or blank authentication identities.
        // =================================================

        if (email == null || email.isBlank()) {

            throw new UsernameNotFoundException(
                    "User not found"
            );
        }

        // =================================================
        // NORMALIZE EMAIL
        //
        // Existing case-insensitive email lookup preserved.
        // =================================================

        String normalizedEmail = email.trim()
                .toLowerCase(Locale.ROOT);

        // =================================================
        // RETRIEVE EXISTING USER ACCOUNT
        //
        // Always retrieve the account through the existing
        // UserRepository.
        //
        // Do not create a new account during authentication.
        //
        // Do not modify must_change_password during login.
        // =================================================

        AppUser appUser = userRepository
                .findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() ->
                        new UsernameNotFoundException(
                                "User not found"
                        )
                );

        // =================================================
        // CREATE SPRING SECURITY USER DETAILS
        //
        // Existing email, encoded password, role and
        // enabled-account information preserved.
        //
        // PASSWORD CHANGE POLICY:
        //
        // Employees requiring a mandatory password change
        // must still be able to authenticate.
        //
        // Do not use:
        //
        // .credentialsExpired(
        //     appUser.isMustChangePassword()
        // )
        //
        // That would prevent employees using temporary
        // passwords from authenticating successfully.
        //
        // MandatoryPasswordChangeFilter independently
        // checks the actual database password change flag.
        //
        // Existing default account locking and expiration
        // settings are explicitly preserved below.
        // =================================================

        return User.builder()

                // Existing authenticated email.
                .username(
                        appUser.getEmail()
                )

                // Existing encoded password.
                .password(
                        appUser.getPassword()
                )

                // Existing database-backed role authority.
                .authorities(
                        "ROLE_" + appUser.getRole().name()
                )

                // Preserve disabled account restrictions.
                .disabled(
                        !appUser.isEnabled()
                )

                // Preserve existing default account status.
                .accountExpired(false)

                .accountLocked(false)

                // Temporary password changes must not be
                // treated as expired Spring Security
                // credentials.
                .credentialsExpired(false)

                .build();
    }
}