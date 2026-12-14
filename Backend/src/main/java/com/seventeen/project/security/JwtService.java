package com.seventeen.project.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.SecretKey;

import java.util.Date;
import java.util.List;

// =====================================================
// JWT SERVICE
//
// Existing functionality preserved:
//
// 1. JWT generation.
// 2. JWT signature validation.
// 3. Email extraction.
// 4. JWT expiration validation.
// 5. Enabled account validation.
// 6. Authentication for all existing user roles.
//
// EMPLOYEE PASSWORD MANAGEMENT:
//
// Employee JWTs include the current password_version.
//
// After an employee changes their password:
//
// password_version = password_version + 1
//
// Previously issued employee JWTs become invalid.
//
// The employee must log in again using the new password.
//
// Mandatory password change enforcement remains inside:
//
// MandatoryPasswordChangeFilter.java
//
// The mandatory password change flag must not be used
// to prevent an employee from authenticating.
//
// Newly registered employees using temporary passwords
// must still authenticate to access the password status
// and password change endpoints.
// =====================================================

@Service
public class JwtService {

    // =====================================================
    // EXISTING JWT CONFIGURATION
    // =====================================================

    private final SecretKey key;

    private final long expiration;

    // =====================================================
    // DATABASE ACCESS
    //
    // Used to retrieve the current password version
    // for employee JWT generation and validation.
    // =====================================================

    private final JdbcTemplate jdbc;

    // =====================================================
    // JWT PASSWORD VERSION CLAIM
    // =====================================================

    private static final String PASSWORD_VERSION_CLAIM =
            "passwordVersion";

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing JWT secret and expiration configuration
    // preserved.
    //
    // JdbcTemplate is injected by Spring Boot.
    // =====================================================

    public JwtService(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.expiration-ms}") long expiration,
            JdbcTemplate jdbc
    ) {

        this.key = Keys.hmacShaKeyFor(
                Decoders.BASE64.decode(secret)
        );

        this.expiration = expiration;

        this.jdbc = jdbc;
    }

    // =====================================================
    // CHECK EMPLOYEE ROLE
    //
    // Employee password-version enforcement applies
    // only to ROLE_EMPLOYEE.
    //
    // Existing authentication for all other roles
    // remains unchanged.
    // =====================================================

    private boolean isEmployee(UserDetails user) {

        return user.getAuthorities()
                .stream()
                .anyMatch(authority ->
                        "ROLE_EMPLOYEE".equals(
                                authority.getAuthority()
                        )
                );
    }

    // =====================================================
    // RETRIEVE CURRENT EMPLOYEE PASSWORD VERSION
    //
    // Database:
    //
    // public.app_users
    //
    // Existing columns:
    //
    // email
    // role
    // enabled
    // password_version
    //
    // Do not determine password version from frontend
    // authentication information.
    //
    // Always retrieve the current database value.
    // =====================================================

    private Integer findEmployeePasswordVersion(
            String email
    ) {

        if (email == null || email.isBlank()) {
            return null;
        }

        List<Integer> versions = jdbc.query(
                """
                SELECT password_version
                FROM public.app_users

                WHERE LOWER(email) = LOWER(?)
                  AND UPPER(TRIM(role)) = 'EMPLOYEE'
                  AND enabled = TRUE
                """,

                (rs, rowNum) ->
                        rs.getObject(
                                "password_version",
                                Integer.class
                        ),

                email
        );

        // An authenticated email must identify exactly
        // one enabled employee account.

        if (versions.size() != 1) {
            return null;
        }

        Integer version = versions.get(0);

        // Do not accept missing or invalid versions.

        if (version == null || version < 0) {
            return null;
        }

        return version;
    }

    // =====================================================
    // CREATE A SIGNED JWT AFTER SUCCESSFUL LOGIN
    //
    // Existing public method signature preserved.
    //
    // Existing JWT fields:
    //
    // subject
    // issuedAt
    // expiration
    //
    // Additional employee JWT field:
    //
    // passwordVersion
    //
    // Non-employee JWT generation remains unchanged.
    //
    // IMPORTANT:
    //
    // must_change_password is not used to reject
    // authentication.
    //
    // Employees using temporary passwords must receive
    // a valid JWT so they can change their passwords.
    // =====================================================

    public String generateToken(UserDetails user) {

        long now = System.currentTimeMillis();

        JwtBuilder builder = Jwts.builder()
                .subject(user.getUsername())
                .issuedAt(new Date(now))
                .expiration(
                        new Date(now + expiration)
                );

        // ================================================
        // EMPLOYEE PASSWORD VERSION
        //
        // Include the current version in newly issued
        // employee JWTs.
        // ================================================

        if (isEmployee(user)) {

            Integer passwordVersion =
                    findEmployeePasswordVersion(
                            user.getUsername()
                    );

            if (passwordVersion == null) {

                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Unable to verify employee account"
                );
            }

            builder.claim(
                    PASSWORD_VERSION_CLAIM,
                    passwordVersion
            );
        }

        // ================================================
        // SIGN AND RETURN JWT
        //
        // Existing signing key preserved.
        // ================================================

        return builder
                .signWith(key)
                .compact();
    }

    // =====================================================
    // PARSE AND VERIFY JWT CLAIMS
    //
    // Verify the JWT signature before retrieving claims.
    //
    // JJWT also validates standard expiration claims
    // during parsing.
    // =====================================================

    private Claims extractClaims(String token) {

        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    // =====================================================
    // EXTRACT EMAIL FROM JWT
    //
    // Existing public method signature preserved.
    //
    // Used by JwtAuthenticationFilter.java.
    // =====================================================

    public String extractEmail(String token) {

        return extractClaims(token)
                .getSubject();
    }

    // =====================================================
    // EXTRACT EMPLOYEE PASSWORD VERSION
    //
    // Tokens issued before password-version support
    // may not contain this claim.
    //
    // Such employee tokens must not be accepted.
    //
    // The employee can obtain a fresh JWT by logging
    // in again using the current password.
    // =====================================================

    private Integer extractPasswordVersion(
            Claims claims
    ) {

        return claims.get(
                PASSWORD_VERSION_CLAIM,
                Integer.class
        );
    }

    // =====================================================
    // VALIDATE EMPLOYEE PASSWORD VERSION
    //
    // The JWT version must match the current database
    // version.
    //
    // EXAMPLE:
    //
    // JWT passwordVersion = 1
    // Database password_version = 1
    //
    // Result: VALID
    //
    // After password change:
    //
    // JWT passwordVersion = 1
    // Database password_version = 2
    //
    // Result: INVALID
    //
    // The employee must log in again to obtain a
    // newly generated JWT.
    //
    // This also invalidates previous employee JWTs
    // after a Factory Manager temporary password reset.
    // =====================================================

    private boolean isEmployeePasswordVersionValid(
            Claims claims,
            UserDetails user
    ) {

        Integer tokenPasswordVersion =
                extractPasswordVersion(claims);

        if (
            tokenPasswordVersion == null ||
            tokenPasswordVersion < 0
        ) {
            return false;
        }

        Integer databasePasswordVersion =
                findEmployeePasswordVersion(
                        user.getUsername()
                );

        if (databasePasswordVersion == null) {
            return false;
        }

        return tokenPasswordVersion.equals(
                databasePasswordVersion
        );
    }

    // =====================================================
    // VALIDATE TOKEN AGAINST CURRENT USER
    //
    // Existing validation preserved:
    //
    // 1. Valid JWT signature.
    // 2. Matching authenticated email.
    // 3. Valid expiration.
    // 4. Enabled account.
    //
    // Additional employee validation:
    //
    // 5. Matching password version.
    //
    // Mandatory password change enforcement is
    // deliberately NOT performed here.
    //
    // MandatoryPasswordChangeFilter retrieves the
    // actual must_change_password value from PostgreSQL.
    //
    // This allows employees to authenticate before
    // completing a mandatory password change.
    // =====================================================

    public boolean isValid(
            String token,
            UserDetails user
    ) {

        try {

            // ============================================
            // VERIFY TOKEN AND USER INFORMATION
            // ============================================

            if (
                token == null ||
                token.isBlank() ||
                user == null
            ) {
                return false;
            }

            // ============================================
            // VERIFY SIGNATURE AND RETRIEVE CLAIMS
            // ============================================

            Claims claims = extractClaims(token);

            // ============================================
            // VERIFY JWT SUBJECT
            // ============================================

            String subject = claims.getSubject();

            if (
                subject == null ||
                !subject.equalsIgnoreCase(
                        user.getUsername()
                )
            ) {
                return false;
            }

            // ============================================
            // VERIFY JWT EXPIRATION
            // ============================================

            Date expirationDate =
                    claims.getExpiration();

            if (
                expirationDate == null ||
                !expirationDate.after(new Date())
            ) {
                return false;
            }

            // ============================================
            // VERIFY ACCOUNT AVAILABILITY
            //
            // Existing enabled-account validation
            // preserved.
            // ============================================

            if (!user.isEnabled()) {
                return false;
            }

            // ============================================
            // EMPLOYEE PASSWORD VERSION VALIDATION
            //
            // Applies only to employees.
            //
            // Existing non-employee JWT behaviour
            // remains unchanged.
            // ============================================

            if (isEmployee(user)) {

                return isEmployeePasswordVersionValid(
                        claims,
                        user
                );
            }

            // ============================================
            // EXISTING NON-EMPLOYEE TOKEN VALIDATION
            //
            // ADMIN
            // FACTORY_MANAGER
            // SALES_MANAGER
            // OUTLET_MANAGER
            // DELIVERY_PERSON
            // WHOLESALE
            //
            // Existing JWT validation preserved.
            // ============================================

            return true;

        } catch (
                JwtException |
                IllegalArgumentException ex
        ) {

            // Invalid, expired or malformed JWT.
            //
            // Never expose JWT contents, signing keys
            // or authentication secrets.

            return false;
        }
    }
}