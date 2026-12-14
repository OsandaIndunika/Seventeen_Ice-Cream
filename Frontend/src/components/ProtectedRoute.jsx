import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../context/AuthContext";

// =====================================================
// SUPPORTED APPLICATION ROLES
//
// All existing application roles are preserved.
//
// EMPLOYEE supports:
//
// - Daily Lunch Selection.
// - Employee Leave Request.
// - Monthly Salary.
// - Account Security.
// - Mandatory temporary password replacement.
// - Voluntary password changes.
//
// STAFF remains available for existing compatibility.
// =====================================================

const VALID_ROLES = [
  "ADMIN",
  "FACTORY_MANAGER",
  "SALES_MANAGER",
  "OUTLET_MANAGER",
  "DELIVERY_PERSON",
  "WHOLESALE",
  "STAFF",
  "EMPLOYEE",
];

// =====================================================
// NORMALIZE ROLE
//
// Supports:
//
// EMPLOYEE
// employee
// ROLE_EMPLOYEE
//
// Also supports all existing application roles.
//
// Existing role normalization preserved.
// =====================================================

function normalizeRole(role) {
  return String(role || "")
    .trim()
    .replace(/^ROLE_/i, "")
    .toUpperCase();
}

// =====================================================
// PROTECTED ROUTE COMPONENT
//
// RESPONSIBILITIES:
//
// 1. Verify authentication.
//
// 2. Verify an available JWT.
//
// 3. Verify the authenticated user role.
//
// 4. Verify permission to access the requested route.
//
// 5. Render the authorized child route.
//
// =====================================================
// EMPLOYEE PASSWORD MANAGEMENT
// =====================================================
//
// Mandatory password changes are handled separately
// from normal role-based route authorization.
//
// Existing protected employee routes:
//
// /employee/dashboard
//
// /employee/change-password
//
// Both routes require an authenticated EMPLOYEE.
//
// IMPORTANT:
//
// Do not automatically redirect every EMPLOYEE to
// the mandatory password change page.
//
// Do not rely exclusively on:
//
// user.mustChangePassword
//
// because previously saved authentication information
// may contain an outdated password status.
//
// The actual current password status is retrieved from:
//
// GET /api/employee/password/status
//
// =====================================================
// PASSWORD STATUS VERIFICATION RESPONSIBILITIES
// =====================================================
//
// App.jsx:
//
// Verifies the current backend password status before
// displaying the mandatory password change page.
//
// EmployeeDashboard.jsx:
//
// Verifies the current backend password status before
// displaying normal protected employee services.
//
// EmployeePasswordPanel.jsx:
//
// Supports both mandatory and voluntary password changes.
//
// MandatoryPasswordChangeFilter.java:
//
// Enforces the actual PostgreSQL password requirement
// independently of frontend route navigation.
//
// JwtService.java:
//
// Validates the employee JWT password version.
//
// =====================================================
// EXPECTED EMPLOYEE BEHAVIOUR
// =====================================================
//
// FIRST LOGIN:
//
// must_change_password = TRUE
//
// Mandatory password replacement is required.
//
// AFTER SUCCESSFUL PASSWORD CHANGE:
//
// must_change_password = FALSE
//
// Employee logs in again using the new personal
// password and receives a fresh JWT.
//
// SUBSEQUENT LOGINS:
//
// Normal Employee Dashboard access is available.
//
// Account Security remains available for voluntary
// password changes.
//
// FACTORY MANAGER PASSWORD RESET:
//
// must_change_password = TRUE
//
// Mandatory password replacement becomes required again.
//
// =====================================================
// EXISTING AUTHORIZATION
// =====================================================
//
// Completing a mandatory password change does not
// grant additional application roles or permissions.
//
// Existing Admin, Factory Manager, Sales Manager,
// Outlet Manager, Delivery Person, Wholesale and STAFF
// route permissions remain unchanged.
// =====================================================

export default function ProtectedRoute({
  allowedRoles = [],
}) {

  // ===================================================
  // RETRIEVE CURRENT AUTHENTICATION
  //
  // Use the latest AuthContext state.
  //
  // Do not independently retrieve an outdated JWT
  // from localStorage.
  //
  // AuthContext remains responsible for:
  //
  // - Current authenticated user.
  // - Current JWT.
  // - Authentication state.
  // - Login and logout.
  // - Authentication storage.
  // ===================================================

  const {
    user,
    token,
    isAuthenticated,
  } = useAuth();

  // ===================================================
  // STEP 1: CHECK AUTHENTICATION
  //
  // If the user is not logged in, redirect to the
  // existing login page.
  //
  // Following a successful employee password change,
  // AuthContext clears the old authentication state.
  //
  // The employee must then log in again using the
  // newly configured personal password.
  //
  // This allows JwtService to issue a fresh JWT
  // containing the current password version.
  // ===================================================

  if (
    !isAuthenticated ||
    !user ||
    typeof token !== "string" ||
    !token.trim()
  ) {

    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  // ===================================================
  // STEP 2: NORMALIZE AUTHENTICATED USER ROLE
  //
  // Existing role normalization preserved.
  //
  // Examples:
  //
  // ROLE_EMPLOYEE -> EMPLOYEE
  //
  // ROLE_ADMIN -> ADMIN
  //
  // factory_manager -> FACTORY_MANAGER
  // ===================================================

  const userRole = normalizeRole(
    user.role
  );

  // ===================================================
  // STEP 3: CHECK SUPPORTED APPLICATION ROLE
  //
  // Preserve existing supported application roles.
  //
  // Unknown or unsupported roles cannot access
  // protected application routes.
  //
  // Existing unauthorized redirection preserved.
  // ===================================================

  if (!VALID_ROLES.includes(userRole)) {

    return (
      <Navigate
        to="/unauthorized"
        replace
      />
    );
  }

  // ===================================================
  // STEP 4: CHECK PAGE PERMISSIONS
  //
  // Normalize allowed roles to ensure consistent
  // role comparison.
  //
  // Existing allowedRoles functionality preserved.
  //
  // Examples:
  //
  // allowedRoles={["ADMIN"]}
  //
  // allowedRoles={["FACTORY_MANAGER"]}
  //
  // allowedRoles={["EMPLOYEE"]}
  //
  // Employees cannot access Admin or other
  // role-restricted dashboards.
  // ===================================================

  const normalizedAllowedRoles =
    allowedRoles.map(
      (role) => normalizeRole(role)
    );

  if (
    normalizedAllowedRoles.length > 0 &&
    !normalizedAllowedRoles.includes(userRole)
  ) {

    return (
      <Navigate
        to="/unauthorized"
        replace
      />
    );
  }

  // ===================================================
  // STEP 5: EMPLOYEE PASSWORD CHANGE POLICY
  //
  // IMPORTANT:
  //
  // Do not introduce mandatory password redirection
  // directly inside this route authorization component.
  //
  // Incorrect implementation:
  //
  // if (userRole === "EMPLOYEE") {
  //   return (
  //     <Navigate
  //       to="/employee/change-password"
  //       replace
  //     />
  //   );
  // }
  //
  // This would incorrectly force every employee
  // to change passwords on every login.
  //
  // Also avoid redirecting exclusively according to
  // an old saved user.mustChangePassword value.
  //
  // The actual password status must be retrieved
  // from the backend.
  //
  // Existing App.jsx route verification:
  //
  // /employee/change-password
  //
  // TRUE:
  //
  // Display mandatory password replacement.
  //
  // FALSE:
  //
  // Redirect to /employee/dashboard.
  //
  // Existing EmployeeDashboard verification:
  //
  // /employee/dashboard
  //
  // TRUE:
  //
  // Restrict normal employee services and display
  // the mandatory password change interface.
  //
  // FALSE:
  //
  // Display the normal Employee Dashboard.
  //
  // Account Security remains available for voluntary
  // password changes.
  //
  // Missing or invalid password status:
  //
  // Display account verification error without
  // exposing protected employee services.
  //
  // Backend MandatoryPasswordChangeFilter remains
  // responsible for actual API access restrictions.
  //
  // This separation prevents conflicting redirects
  // between ProtectedRoute and App.jsx.
  // ===================================================

  // ===================================================
  // STEP 6: RENDER AUTHORIZED CHILD ROUTE
  //
  // The authenticated user has passed existing
  // authentication and role authorization checks.
  //
  // Employee-specific password verification occurs
  // inside the corresponding employee route.
  //
  // Existing Outlet functionality preserved.
  //
  // Existing protected dashboards remain unchanged:
  //
  // ADMIN
  // FACTORY_MANAGER
  // SALES_MANAGER
  // OUTLET_MANAGER
  // DELIVERY_PERSON
  // WHOLESALE
  // STAFF
  // EMPLOYEE
  //
  // Frontend authorization does not replace backend
  // JWT validation and role-based API authorization.
  // ===================================================

  return <Outlet />;
}