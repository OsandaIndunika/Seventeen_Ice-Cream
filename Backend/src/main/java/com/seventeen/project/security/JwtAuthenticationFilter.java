package com.seventeen.project.security;

import io.jsonwebtoken.JwtException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.HttpMethod;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

// =====================================================
// JWT AUTHENTICATION FILTER
//
// EXISTING FUNCTIONALITY PRESERVED:
//
// 1. JWT authentication for all existing user roles.
// 2. Public login and registration.
// 3. Public wholesale prices.
// 4. ESP32 fingerprint device authentication.
// 5. Admin Batch Number Management.
// 6. Admin manual Product Allocation.
// 7. Employee attendance reporting.
// 8. Outlet Manager shift reporting.
// 9. Existing account status validation.
// 10. Existing role-based authentication.
//
// =====================================================
// EMPLOYEE PASSWORD MANAGEMENT
// =====================================================
//
// JWT authentication and mandatory password change
// enforcement are separate responsibilities.
//
// JwtAuthenticationFilter:
//
// - Validates the supplied JWT.
// - Retrieves current user details.
// - Validates account availability.
// - Establishes authenticated Spring Security context.
//
// MandatoryPasswordChangeFilter:
//
// - Retrieves the current database password status.
// - Blocks normal employee functionality only when
//   must_change_password = TRUE.
// - Allows password status and password change requests.
//
// EmployeePasswordService:
//
// - Validates current and new passwords.
// - Updates the encoded password.
// - Sets must_change_password = FALSE.
// - Increments password_version.
//
// After changing a password, the employee should log
// in again using the new password.
//
// The newly authenticated account must retain its
// actual database password change status.
//
// This filter must never require a password change
// solely because the authenticated user is an EMPLOYEE.
//
// Existing role-based authorization remains enforced
// by SecurityConfig and controller-level restrictions.
// =====================================================

@Component
public class JwtAuthenticationFilter
        extends OncePerRequestFilter {

    private static final Logger logger =
            LoggerFactory.getLogger(
                    JwtAuthenticationFilter.class
            );

    private final JwtService jwtService;

    private final UserDetailsService userDetailsService;

    // =====================================================
    // CONSTRUCTOR
    //
    // Existing dependency injection preserved.
    // =====================================================

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UserDetailsService userDetailsService
    ) {

        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
    }

    // =====================================================
    // SKIP PUBLIC AND DEVICE-AUTHENTICATED ENDPOINTS
    //
    // Only existing explicitly permitted public and
    // device endpoints bypass JWT processing.
    //
    // SecurityConfig must still authorize those paths.
    //
    // Device endpoints must independently validate
    // their configured device credentials.
    // =====================================================

    @Override
    protected boolean shouldNotFilter(
            HttpServletRequest request
    ) throws ServletException {

        String path = request.getServletPath();

        String method = request.getMethod();

        // =================================================
        // 1. CORS PREFLIGHT REQUESTS
        //
        // Existing functionality preserved.
        // =================================================

        if (HttpMethod.OPTIONS.matches(method)) {

            return true;
        }

        // =================================================
        // 2. PUBLIC LOGIN AND REGISTRATION
        //
        // Login must not depend on an existing JWT.
        //
        // This allows an employee to log in again after
        // successfully changing their password.
        //
        // Any previous token attached to these requests
        // is not processed by this filter.
        //
        // Existing public authentication endpoints
        // remain unchanged.
        // =================================================

        if (HttpMethod.POST.matches(method)) {

            if (
                    path.equals("/api/auth/login")
                    || path.equals("/api/auth/register")
                    || path.equals("/api/auth/wholesale/register")
            ) {

                return true;
            }
        }

        // =================================================
        // 3. PUBLIC WHOLESALE PRICE API
        //
        // Only GET requests are public.
        // =================================================

        if (
                HttpMethod.GET.matches(method)
                && path.equals(
                        "/api/public/wholesale-prices"
                )
        ) {

            return true;
        }

        // =================================================
        // 4. ESP32 FINGERPRINT DEVICE API
        //
        // Existing fingerprint device authentication
        // remains unchanged.
        //
        // Device authentication is performed using:
        //
        // X-Device-Id
        // X-Device-Key
        //
        // FingerprintManagementController validates
        // the configured device credentials.
        //
        // Only fingerprint device endpoints bypass
        // JWT processing.
        // =================================================

        if (
                path.equals("/api/fingerprint/device")
                || path.startsWith(
                        "/api/fingerprint/device/"
                )
        ) {

            logger.debug(
                    "Skipping JWT filter for ESP32 device endpoint: {}",
                    path
            );

            return true;
        }

        // =================================================
        // 5. EMPLOYEE PASSWORD MANAGEMENT
        //
        // GET /api/employee/password/status
        //
        // POST /api/employee/password/change
        //
        // These endpoints require a valid employee JWT.
        //
        // They must NEVER bypass JWT authentication.
        //
        // MandatoryPasswordChangeFilter allows access
        // to the intended password management endpoints
        // even when must_change_password = TRUE.
        //
        // This supports:
        //
        // 1. Mandatory first-login password changes.
        //
        // 2. Voluntary password changes through the
        //    Employee Dashboard Security section.
        //
        // 3. Password status verification after login.
        //
        // Existing EMPLOYEE role authorization remains
        // enforced by SecurityConfig and
        // EmployeePasswordController.
        // =================================================

        if (
                path.equals("/api/employee/password")
                || path.startsWith(
                        "/api/employee/password/"
                )
        ) {

            logger.debug(
                    "JWT processing required for employee password management endpoint: {}",
                    path
            );

            return false;
        }

        // =================================================
        // DISCONTINUED IOT PRODUCT SORTING ENDPOINTS
        //
        // The previous IoT-based sorting functionality
        // has been replaced by manual product allocation.
        //
        // Obsolete sorting device endpoints do not
        // bypass JWT authentication.
        //
        // Existing restrictions remain enforced
        // by SecurityConfig.
        // =================================================

        // =================================================
        // 6. ADMIN BATCH NUMBER MANAGEMENT
        //
        // Existing protected endpoints:
        //
        // GET /api/admin/production/products
        //
        // GET /api/admin/production/batches/latest
        //
        // POST /api/admin/production/batches
        //
        // GET /api/admin/production/batches
        //
        // GET /api/admin/production/batches/{id}
        //
        // GET /api/admin/production/summary
        //
        // Existing production registration, batch
        // reference lookup and manufactured quantity
        // management remain unchanged.
        //
        // All production endpoints require JWT
        // authentication and ADMIN authorization.
        // =================================================

        if (
                path.equals("/api/admin/production")
                || path.startsWith(
                        "/api/admin/production/"
                )
        ) {

            logger.debug(
                    "JWT processing required for Admin Batch Number Management endpoint: {}",
                    path
            );

            return false;
        }

        // =================================================
        // 7. ADMIN MANUAL PRODUCT ALLOCATION
        //
        // Existing protected endpoints:
        //
        // GET /api/admin/sorting/products
        //
        // GET /api/admin/sorting/batches
        //
        // GET /api/admin/sorting/coolrooms
        //
        // POST /api/admin/sorting/allocations
        //
        // GET /api/admin/sorting/allocations
        //
        // GET /api/admin/sorting/stock
        //
        // Existing compatibility endpoints:
        //
        // POST /api/admin/sorting/jobs
        //
        // GET /api/admin/sorting/jobs
        //
        // GET /api/admin/sorting/history
        //
        // Existing manual product allocation and
        // coolroom stock overview remain unchanged.
        //
        // All requests require JWT authentication
        // and existing ADMIN authorization.
        // =================================================

        if (
                path.equals("/api/admin/sorting")
                || path.startsWith(
                        "/api/admin/sorting/"
                )
        ) {

            logger.debug(
                    "JWT processing required for Admin manual product allocation endpoint: {}",
                    path
            );

            return false;
        }

        // =================================================
        // 8. EMPLOYEE ATTENDANCE AND OUTLET SHIFT REPORTING
        //
        // Existing protected endpoints:
        //
        // GET /api/fingerprint/manager/attendance
        //
        // GET /api/fingerprint/manager/outlet-shifts
        //
        // Existing ADMIN and FACTORY_MANAGER
        // authorization remains unchanged.
        // =================================================

        if (
                path.equals("/api/fingerprint/manager")
                || path.startsWith(
                        "/api/fingerprint/manager/"
                )
        ) {

            logger.debug(
                    "JWT processing required for fingerprint manager endpoint: {}",
                    path
            );

            return false;
        }

        // =================================================
        // 9. OUTLET MANAGER SHIFT ENDPOINTS
        //
        // Existing protected endpoints:
        //
        // GET  /api/outlet/shifts/active
        //
        // POST /api/outlet/shifts/start
        //
        // POST /api/outlet/shifts/end
        //
        // GET  /api/outlet/shifts/history
        //
        // Existing OUTLET_MANAGER authorization
        // remains unchanged.
        // =================================================

        if (
                path.equals("/api/outlet/shifts")
                || path.startsWith(
                        "/api/outlet/shifts/"
                )
        ) {

            logger.debug(
                    "JWT processing required for outlet shift endpoint: {}",
                    path
            );

            return false;
        }

        // =================================================
        // 10. ALL OTHER ENDPOINTS
        //
        // Existing JWT authentication remains active.
        //
        // Includes all existing:
        //
        // ADMIN
        // FACTORY_MANAGER
        // SALES_MANAGER
        // OUTLET_MANAGER
        // DELIVERY_PERSON
        // EMPLOYEE
        // WHOLESALE
        //
        // Existing application permissions and module
        // authorization remain unchanged.
        // =================================================

        return false;
    }

    // =====================================================
    // JWT AUTHENTICATION
    //
    // Authentication must remain independent of the
    // mandatory password change flag.
    //
    // An employee using a temporary password must still
    // be authenticated to access the protected password
    // status and password change endpoints.
    //
    // MandatoryPasswordChangeFilter separately restricts
    // normal employee functionality when required.
    // =====================================================

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String requestPath =
                request.getRequestURI();

        String authorizationHeader =
                request.getHeader("Authorization");

        // =================================================
        // NO AUTHORIZATION HEADER
        //
        // Existing functionality preserved.
        //
        // SecurityConfig determines whether the
        // endpoint requires authentication.
        // =================================================

        if (
                authorizationHeader == null
                || authorizationHeader.isBlank()
        ) {

            logger.debug(
                    "Authorization header missing for {} {}",
                    request.getMethod(),
                    requestPath
            );

            filterChain.doFilter(
                    request,
                    response
            );

            return;
        }

        // =================================================
        // VALIDATE BEARER AUTHORIZATION SCHEME
        //
        // HTTP authentication scheme names are
        // case-insensitive.
        // =================================================

        if (
                !authorizationHeader.regionMatches(
                        true,
                        0,
                        "Bearer ",
                        0,
                        7
                )
        ) {

            logger.debug(
                    "Bearer authorization header not found for {} {}",
                    request.getMethod(),
                    requestPath
            );

            filterChain.doFilter(
                    request,
                    response
            );

            return;
        }

        // =================================================
        // AUTHENTICATE ONLY WHEN CONTEXT IS EMPTY
        //
        // Preserve existing authentication if another
        // trusted security component established it.
        // =================================================

        if (
                SecurityContextHolder
                        .getContext()
                        .getAuthentication() == null
        ) {

            try {

                // =========================================
                // EXTRACT JWT TOKEN
                // =========================================

                String token =
                        authorizationHeader
                                .substring(7)
                                .trim();

                if (token.isEmpty()) {

                    logger.warn(
                            "JWT authentication failed for {} {}: empty Bearer token",
                            request.getMethod(),
                            requestPath
                    );

                    SecurityContextHolder.clearContext();

                } else {

                    // =====================================
                    // EXTRACT EMAIL FROM JWT
                    //
                    // Existing JWT service preserved.
                    // =====================================

                    String email =
                            jwtService.extractEmail(
                                    token
                            );

                    if (
                            email == null
                            || email.isBlank()
                    ) {

                        logger.warn(
                                "JWT authentication failed for {} {}: missing subject",
                                request.getMethod(),
                                requestPath
                        );

                        SecurityContextHolder.clearContext();

                    } else {

                        // =================================
                        // LOAD CURRENT USER DETAILS
                        //
                        // Existing user details service
                        // retrieves account information
                        // and database-backed authorities.
                        //
                        // Do not assign roles manually
                        // based on the requested endpoint.
                        //
                        // Do not force password changes
                        // based solely on ROLE_EMPLOYEE.
                        // =================================

                        UserDetails userDetails =
                                userDetailsService
                                        .loadUserByUsername(
                                                email
                                        );

                        // =================================
                        // CHECK ACCOUNT STATUS
                        //
                        // Existing account validation
                        // remains unchanged.
                        // =================================

                        if (
                                !userDetails.isEnabled()
                        ) {

                            logger.warn(
                                    "JWT authentication failed for {} {}: account disabled",
                                    request.getMethod(),
                                    requestPath
                            );

                            SecurityContextHolder.clearContext();

                        } else if (
                                !userDetails.isAccountNonLocked()
                        ) {

                            logger.warn(
                                    "JWT authentication failed for {} {}: account locked",
                                    request.getMethod(),
                                    requestPath
                            );

                            SecurityContextHolder.clearContext();

                        } else if (
                                !userDetails.isAccountNonExpired()
                        ) {

                            logger.warn(
                                    "JWT authentication failed for {} {}: account expired",
                                    request.getMethod(),
                                    requestPath
                            );

                            SecurityContextHolder.clearContext();

                        } else if (
                                !userDetails.isCredentialsNonExpired()
                        ) {

                            // Preserve existing credential
                            // expiration validation.
                            //
                            // Mandatory temporary password
                            // changes must be represented
                            // separately from credential
                            // expiration in UserDetails.

                            logger.warn(
                                    "JWT authentication failed for {} {}: credentials expired",
                                    request.getMethod(),
                                    requestPath
                            );

                            SecurityContextHolder.clearContext();

                        } else if (
                                !jwtService.isValid(
                                        token,
                                        userDetails
                                )
                        ) {

                            // =================================
                            // EXISTING JWT VALIDATION
                            //
                            // Invalid or expired tokens
                            // must not establish an
                            // authenticated security context.
                            //
                            // Any existing password-version
                            // checks in JwtService remain
                            // active.
                            //
                            // Password change requirements
                            // are handled separately by
                            // MandatoryPasswordChangeFilter.
                            // =================================

                            logger.warn(
                                    "JWT authentication failed for {} {}: token validation returned false",
                                    request.getMethod(),
                                    requestPath
                            );

                            SecurityContextHolder.clearContext();

                        } else {

                            // =================================
                            // CREATE SPRING AUTHENTICATION
                            //
                            // Use existing user authorities.
                            //
                            // Both employees who require
                            // a password change and employees
                            // who have already changed their
                            // passwords can establish an
                            // authenticated security context.
                            //
                            // MandatoryPasswordChangeFilter
                            // determines whether access to
                            // normal employee functionality
                            // must be restricted.
                            // =================================

                            UsernamePasswordAuthenticationToken authentication =
                                    new UsernamePasswordAuthenticationToken(
                                            userDetails,
                                            null,
                                            userDetails.getAuthorities()
                                    );

                            authentication.setDetails(
                                    new WebAuthenticationDetailsSource()
                                            .buildDetails(request)
                            );

                            // =================================
                            // STORE AUTHENTICATION
                            //
                            // Existing role-based permissions
                            // remain enforced by Spring
                            // Security and @PreAuthorize.
                            // =================================

                            SecurityContextHolder
                                    .getContext()
                                    .setAuthentication(
                                            authentication
                                    );

                            logger.debug(
                                    "JWT authentication successful for {} {}",
                                    request.getMethod(),
                                    requestPath
                            );

                            // =================================
                            // EMPLOYEE PASSWORD DIAGNOSTICS
                            //
                            // Log only successful
                            // authentication of password
                            // management requests.
                            //
                            // Do not log:
                            //
                            // Passwords
                            // JWT tokens
                            // Temporary passwords
                            // Device credentials
                            // =================================

                            if (
                                    request.getServletPath()
                                            .startsWith(
                                                    "/api/employee/password/"
                                            )
                            ) {

                                logger.debug(
                                        "Employee password management request authenticated successfully"
                                );
                            }

                            // =================================
                            // EXISTING OUTLET SHIFT REPORTING
                            // DIAGNOSTICS
                            //
                            // Existing functionality preserved.
                            //
                            // Logs authorities only.
                            // =================================

                            if (
                                    request.getServletPath().equals(
                                            "/api/fingerprint/manager/outlet-shifts"
                                    )
                            ) {

                                logger.debug(
                                        "Outlet shift reporting request authenticated. Authorities: {}",
                                        userDetails.getAuthorities()
                                );
                            }
                        }
                    }
                }

            } catch (JwtException ex) {

                // Invalid, expired or malformed JWT.

                logger.warn(
                        "JWT authentication failed for {} {}: {}",
                        request.getMethod(),
                        requestPath,
                        ex.getClass().getSimpleName()
                );

                SecurityContextHolder.clearContext();

            } catch (AuthenticationException ex) {

                // User was not found or authentication
                // could not be established.

                logger.warn(
                        "JWT authentication failed for {} {}: {}",
                        request.getMethod(),
                        requestPath,
                        ex.getClass().getSimpleName()
                );

                SecurityContextHolder.clearContext();

            } catch (IllegalArgumentException ex) {

                logger.warn(
                        "JWT authentication failed for {} {}: invalid token or arguments",
                        request.getMethod(),
                        requestPath
                );

                SecurityContextHolder.clearContext();
            }
        }

        // =================================================
        // CONTINUE THROUGH SPRING SECURITY
        //
        // Existing filter chain remains unchanged.
        //
        // MandatoryPasswordChangeFilter must execute
        // after successful JWT authentication.
        //
        // EMPLOYEE WITH TEMPORARY PASSWORD:
        //
        // must_change_password = TRUE
        //
        // Password status and change endpoints remain
        // accessible, while normal protected employee
        // functionality is restricted.
        //
        // EMPLOYEE WITH PERSONAL PASSWORD:
        //
        // must_change_password = FALSE
        //
        // Normal protected employee functionality
        // remains accessible.
        //
        // Employees can voluntarily change passwords
        // through the Security section.
        //
        // SecurityConfig performs final authentication
        // and role-based authorization checks.
        //
        // Existing administrative, sales, wholesale,
        // production, fingerprint and outlet modules
        // remain unchanged.
        // =================================================

        filterChain.doFilter(
                request,
                response
        );
    }
}