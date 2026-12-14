package com.seventeen.project.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;

import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

// =====================================================
// MANDATORY EMPLOYEE PASSWORD CHANGE FILTER
//
// PASSWORD CHANGE POLICY:
//
// 1. Newly created employees using temporary passwords
//    must change their passwords before accessing
//    protected employee functionality.
//
// 2. After successfully changing the temporary password,
//    EmployeePasswordService sets:
//
//    must_change_password = FALSE
//
// 3. Subsequent normal logins must not require another
//    mandatory password change.
//
// 4. Employees can voluntarily change their passwords
//    through the Employee Dashboard Security section.
//
// 5. An authorized temporary password reset can set:
//
//    must_change_password = TRUE
//
// The authoritative password status is retrieved from:
//
// public.app_users.must_change_password
//
// This filter does not modify passwords or account flags.
//
// Existing role-based authentication and authorization
// remain enforced by JwtAuthenticationFilter,
// SecurityConfig and controller-level authorization.
//
// All existing Admin, Factory Manager, Sales Manager,
// Outlet Manager, Delivery Person and Wholesale
// functionality remains unchanged.
// =====================================================

@Component
public class MandatoryPasswordChangeFilter
        extends OncePerRequestFilter {

    private final JdbcTemplate jdbc;

    // =====================================================
    // EXISTING CONSTRUCTOR
    // =====================================================

    public MandatoryPasswordChangeFilter(
            JdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }

    // =====================================================
    // EMPLOYEE PASSWORD MANAGEMENT ENDPOINTS
    //
    // These endpoints must remain accessible when
    // an employee is required to change a password.
    //
    // GET  /api/employee/password/status
    // POST /api/employee/password/change
    //
    // They also remain available after the mandatory
    // password change has been completed.
    //
    // Authentication and employee role authorization
    // are still enforced by Spring Security.
    // =====================================================

    private boolean isPasswordManagementRequest(
            HttpServletRequest request
    ) {

        String path = request.getServletPath();

        String method = request.getMethod();

        boolean isStatusRequest =
                HttpMethod.GET.matches(method)
                && "/api/employee/password/status"
                        .equals(path);

        boolean isChangeRequest =
                HttpMethod.POST.matches(method)
                && "/api/employee/password/change"
                        .equals(path);

        return isStatusRequest || isChangeRequest;
    }

    // =====================================================
    // INACTIVE EMPLOYEE RESPONSE
    //
    // Existing HTTP status and JSON response preserved.
    // =====================================================

    private void writeInactiveEmployeeResponse(
            HttpServletResponse response
    ) throws IOException {

        response.setStatus(
                HttpServletResponse.SC_FORBIDDEN
        );

        response.setContentType("application/json");

        response.setCharacterEncoding("UTF-8");

        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        response.getWriter().write(
                """
                {
                  "status": 403,
                  "error": "Forbidden",
                  "message": "Employee account is not active"
                }
                """
        );
    }

    // =====================================================
    // INVALID PASSWORD STATUS RESPONSE
    //
    // Missing or invalid database status must not
    // automatically be interpreted as TRUE or FALSE.
    //
    // Reject the request safely without incorrectly
    // displaying the mandatory password change message.
    // =====================================================

    private void writeInvalidPasswordStatusResponse(
            HttpServletResponse response
    ) throws IOException {

        response.setStatus(
                HttpServletResponse.SC_INTERNAL_SERVER_ERROR
        );

        response.setContentType("application/json");

        response.setCharacterEncoding("UTF-8");

        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        response.getWriter().write(
                """
                {
                  "status": 500,
                  "error": "PASSWORD_STATUS_UNAVAILABLE",
                  "message": "Unable to verify employee password status"
                }
                """
        );
    }

    // =====================================================
    // MANDATORY PASSWORD CHANGE RESPONSE
    //
    // Return this response ONLY when PostgreSQL confirms:
    //
    // must_change_password = TRUE
    //
    // Existing HTTP status and error structure preserved.
    // =====================================================

    private void writePasswordChangeRequiredResponse(
            HttpServletResponse response
    ) throws IOException {

        response.setStatus(
                HttpServletResponse.SC_FORBIDDEN
        );

        response.setContentType("application/json");

        response.setCharacterEncoding("UTF-8");

        response.setHeader(
                "Cache-Control",
                "no-store"
        );

        response.getWriter().write(
                """
                {
                  "status": 403,
                  "error": "PASSWORD_CHANGE_REQUIRED",
                  "message": "Please change your temporary password before accessing the employee dashboard"
                }
                """
        );
    }

    // =====================================================
    // MAIN MANDATORY PASSWORD CHANGE FILTER
    // =====================================================

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        // =================================================
        // EXISTING CORS PREFLIGHT REQUESTS
        //
        // Preserve existing OPTIONS request handling.
        // =================================================

        if (
            HttpMethod.OPTIONS.matches(request.getMethod())
        ) {
            filterChain.doFilter(request, response);
            return;
        }

        // =================================================
        // EXISTING AUTHENTICATION CONTEXT
        //
        // Authentication is established by the existing
        // JwtAuthenticationFilter.
        // =================================================

        Authentication authentication =
                SecurityContextHolder
                        .getContext()
                        .getAuthentication();

        // =================================================
        // EXISTING UNAUTHENTICATED REQUEST HANDLING
        //
        // SecurityConfig remains responsible for final
        // authentication and endpoint authorization.
        //
        // This also preserves public login and
        // registration functionality.
        // =================================================

        if (
            authentication == null ||
            !authentication.isAuthenticated() ||
            authentication instanceof AnonymousAuthenticationToken
        ) {
            filterChain.doFilter(request, response);
            return;
        }

        // =================================================
        // EXISTING EMPLOYEE ROLE VALIDATION
        //
        // Mandatory employee password enforcement
        // applies only to ROLE_EMPLOYEE.
        //
        // The employee role alone must NOT determine
        // whether a password change is required.
        // =================================================

        boolean isEmployee =
                authentication.getAuthorities()
                        .stream()
                        .anyMatch(authority ->
                                "ROLE_EMPLOYEE".equals(
                                        authority.getAuthority()
                                )
                        );

        // =================================================
        // EXISTING NON-EMPLOYEE REQUEST HANDLING
        //
        // The following roles continue through the
        // existing security filter chain:
        //
        // ADMIN
        // FACTORY_MANAGER
        // SALES_MANAGER
        // OUTLET_MANAGER
        // DELIVERY_PERSON
        // WHOLESALE
        //
        // Existing administrative modules:
        //
        // - Batch Number Management.
        // - Product Allocation.
        // - Coolroom Management.
        // - Price Management.
        // - Offer Banner Management.
        // - Raw Material Management.
        // - Sales Monitoring.
        // - Payment Verification.
        // - Salary Allocations.
        //
        // All existing role-based endpoint
        // authorization remains unchanged.
        //
        // Skipping this employee-specific filter
        // does not bypass Spring Security.
        // =================================================

        if (!isEmployee) {
            filterChain.doFilter(request, response);
            return;
        }

        // =================================================
        // ALLOW EMPLOYEE PASSWORD MANAGEMENT
        //
        // GET /api/employee/password/status
        //
        // POST /api/employee/password/change
        //
        // These endpoints remain available regardless
        // of whether must_change_password is TRUE
        // or FALSE.
        //
        // This supports:
        //
        // 1. Mandatory first-login password changes.
        //
        // 2. Voluntary password changes through
        //    the Employee Dashboard Security section.
        //
        // EmployeePasswordService continues validating
        // the active account and current password.
        // =================================================

        if (isPasswordManagementRequest(request)) {

            filterChain.doFilter(request, response);

            return;
        }

        // =================================================
        // RETRIEVE AUTHENTICATED EMPLOYEE EMAIL
        //
        // Use the authenticated identity established
        // by the existing JWT authentication filter.
        //
        // Do not accept an employee email supplied
        // through frontend request parameters.
        // =================================================

        String email = authentication.getName();

        if (email == null || email.isBlank()) {

            writeInactiveEmployeeResponse(response);

            return;
        }

        // =================================================
        // RETRIEVE CURRENT PASSWORD STATUS
        //
        // Always use the current PostgreSQL value.
        //
        // Do not use:
        //
        // - A hardcoded TRUE value.
        // - The EMPLOYEE role alone.
        // - An outdated frontend authentication object.
        // - A stale mandatory password claim in the JWT.
        //
        // Existing database query preserved.
        //
        // Database:
        //
        // public.app_users
        //
        // Columns:
        //
        // email
        // role
        // enabled
        // must_change_password
        // =================================================

        var results = jdbc.queryForList(
                """
                SELECT must_change_password
                FROM public.app_users
                WHERE LOWER(email) = LOWER(?)
                  AND UPPER(TRIM(role)) = 'EMPLOYEE'
                  AND enabled = TRUE
                """,
                email
        );

        // =================================================
        // EXISTING INACTIVE EMPLOYEE ACCOUNT HANDLING
        //
        // Reject access if an enabled employee login
        // account cannot be found.
        // =================================================

        if (results.isEmpty()) {

            writeInactiveEmployeeResponse(response);

            return;
        }

        // =================================================
        // VERIFY UNIQUE ACCOUNT RESULT
        //
        // The authenticated email should identify
        // exactly one enabled employee account.
        //
        // Do not select an arbitrary account if
        // unexpected duplicate records exist.
        // =================================================

        if (results.size() != 1) {

            writeInvalidPasswordStatusResponse(response);

            return;
        }

        // =================================================
        // RETRIEVE ACTUAL DATABASE BOOLEAN
        //
        // PostgreSQL must_change_password is a
        // NOT NULL Boolean column.
        //
        // Existing verified employee accounts:
        //
        // must_change_password = FALSE
        //
        // FALSE must be preserved as FALSE.
        //
        // Do not automatically substitute TRUE.
        // =================================================

        Object passwordStatus =
                results.get(0)
                        .get("must_change_password");

        if (!(passwordStatus instanceof Boolean)) {

            writeInvalidPasswordStatusResponse(response);

            return;
        }

        boolean mustChange =
                Boolean.TRUE.equals(passwordStatus);

        // =================================================
        // MANDATORY TEMPORARY PASSWORD RESTRICTION
        //
        // Only block normal protected employee
        // functionality when the database explicitly
        // contains:
        //
        // must_change_password = TRUE
        //
        // Existing HTTP 403 response preserved.
        //
        // The frontend should display the mandatory
        // password change form only for the actual
        // password change requirement.
        // =================================================

        if (mustChange) {

            writePasswordChangeRequiredResponse(response);

            return;
        }

        // =================================================
        // NORMAL EMPLOYEE ACCESS
        //
        // PostgreSQL confirms:
        //
        // must_change_password = FALSE
        //
        // Continue with the existing employee request.
        //
        // No additional password change is required.
        //
        // The employee can access existing:
        //
        // - Employee Dashboard.
        // - Attendance records.
        // - Lunch selection.
        // - Leave requests.
        // - Salary information.
        // - Security settings.
        //
        // Security remains available for voluntary
        // password changes.
        //
        // Existing endpoint authorization is still
        // enforced by SecurityConfig and @PreAuthorize.
        //
        // Completing a password change does not grant
        // additional roles or administrative privileges.
        // =================================================

        filterChain.doFilter(request, response);
    }
}