import { useNavigate } from "react-router-dom";

import {
  IceCreamCone,
  LogOut,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";

import EmployeePasswordPanel from
  "../components/EmployeePasswordPanel";

import { useAuth } from "../context/AuthContext";

// =====================================================
// EXISTING AUTHENTICATION STORAGE KEY
// =====================================================

const AUTH_STORAGE_KEY = "seventeen_auth";

// =====================================================
// EXISTING LOGIN ROUTE
// =====================================================

const LOGIN_ROUTE = "/login";

// =====================================================
// EMPLOYEE TEMPORARY PASSWORD CHANGE PAGE
//
// This page is used when:
//
// must_change_password = TRUE
//
// IMPORTANT:
//
// App.jsx independently verifies the actual employee
// password status through:
//
// GET /api/employee/password/status
//
// This page is rendered only when the backend confirms:
//
// mustChangePassword === true
//
// Employees who have already completed their mandatory
// password change are redirected by App.jsx to:
//
// /employee/dashboard
//
// Voluntary password changes remain available through
// the Account Security section of EmployeeDashboard.
//
// Existing Employee Dashboard functionality remains
// unchanged.
// =====================================================

export default function EmployeeChangePassword({
  onLogout,
}) {

  // ===================================================
  // EXISTING NAVIGATION
  // ===================================================

  const navigate = useNavigate();

  // ===================================================
  // EXISTING AUTHENTICATION CONTEXT
  // ===================================================

  const { logout } = useAuth();

  // ===================================================
  // CLEAR EXISTING AUTHENTICATION STORAGE
  //
  // Remove outdated authentication information from
  // both browser storage locations.
  //
  // This prevents old localStorage JWTs from overriding
  // newly issued sessionStorage JWTs.
  //
  // No PostgreSQL account information is modified.
  // ===================================================

  function clearAuthenticationSession() {

    localStorage.removeItem(
      AUTH_STORAGE_KEY
    );

    sessionStorage.removeItem(
      AUTH_STORAGE_KEY
    );
  }

  // ===================================================
  // LOGOUT AND RETURN TO LOGIN
  //
  // Used for:
  //
  // 1. Manual employee logout.
  //
  // 2. Successful mandatory password change.
  //
  // The updated App.jsx supplies an onLogout callback.
  //
  // If available, use that existing parent callback.
  //
  // Otherwise, use the existing AuthContext logout.
  //
  // Both authentication storage locations are cleared
  // to prevent outdated JWT reuse.
  // ===================================================

  function logoutAndReturnToLogin() {

    // ===============================================
    // REMOVE PREVIOUS AUTHENTICATION INFORMATION
    // ===============================================

    clearAuthenticationSession();

    // ===============================================
    // CLEAR REACT AUTHENTICATION STATE
    //
    // Prefer the callback supplied by App.jsx.
    //
    // Fall back to AuthContext when the component
    // is rendered without an onLogout prop.
    // ===============================================

    if (typeof onLogout === "function") {

      onLogout();

    } else if (typeof logout === "function") {

      logout();
    }

    // ===============================================
    // RETURN TO EXISTING LOGIN PAGE
    //
    // replace: true prevents the previous mandatory
    // password page from remaining as the immediate
    // browser history entry.
    // ===============================================

    navigate(
      LOGIN_ROUTE,
      {
        replace: true,
      }
    );
  }

  // ===================================================
  // SUCCESSFUL PASSWORD CHANGE
  //
  // EmployeePasswordPanel calls this callback only
  // after the backend confirms:
  //
  // success = TRUE
  //
  // mustChangePassword = FALSE
  //
  // EmployeePasswordService also increments:
  //
  // password_version
  //
  // The old employee JWT becomes invalid under the
  // updated JwtService.
  //
  // Therefore, the employee must log in again using
  // the new personal password.
  //
  // The next successful login retrieves the updated
  // mustChangePassword = FALSE value.
  //
  // Normal Employee Dashboard access is then available.
  // ===================================================

  function handlePasswordChanged() {

    logoutAndReturnToLogin();
  }

  // ===================================================
  // MANUAL LOGOUT
  //
  // Logging out does not clear the mandatory password
  // requirement from PostgreSQL.
  //
  // If the employee logs out without changing the
  // temporary password, the backend will continue
  // requiring a password change on the next login.
  // ===================================================

  function handleLogout() {

    logoutAndReturnToLogin();
  }

  // ===================================================
  // EXISTING PAGE UI
  //
  // Existing branding, layout, colours, icons and
  // responsive design are preserved.
  // ===================================================

  return (
    <div className="min-h-screen bg-[#FFF9F3]">

      {/* ========================================== */}
      {/* EXISTING HEADER */}
      {/* ========================================== */}

      <header className="bg-[#17265B] px-6 py-5 text-white">

        <div className="mx-auto flex max-w-5xl items-center justify-between">

          <div className="flex items-center gap-3">

            <IceCreamCone size={27} />

            <div>

              <h1 className="text-xl font-extrabold">
                SEVENTEEN
              </h1>

              <p className="text-xs text-blue-200">
                Employee Account Security
              </p>

            </div>

          </div>

          {/* ====================================== */}
          {/* EXISTING LOGOUT BUTTON */}
          {/* ====================================== */}

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
          >

            <LogOut size={16} />

            Logout

          </button>

        </div>

      </header>

      {/* ========================================== */}
      {/* EXISTING MAIN CONTENT */}
      {/* ========================================== */}

      <main className="mx-auto max-w-3xl px-4 py-10">

        {/* ======================================== */}
        {/* MANDATORY PASSWORD CHANGE HEADER */}
        {/* ======================================== */}

        <section className="mb-6 rounded-2xl bg-[#3654FF] p-6 text-white">

          <div className="flex items-center gap-3">

            <LockKeyhole size={30} />

            <div>

              <h2 className="text-xl font-bold">
                Change Temporary Password
              </h2>

              <p className="mt-2 text-sm text-blue-100">

                Create your personal password before
                accessing the employee dashboard.

              </p>

            </div>

          </div>

        </section>

        {/* ======================================== */}
        {/* EXISTING PASSWORD CHANGE FORM */}
        {/*
            forceChange is TRUE because App.jsx
            renders this page only after verifying
            that the actual backend password
            change requirement is TRUE.

            EmployeePasswordPanel independently
            verifies the current password status.

            An authoritative FALSE response must
            never be overridden by forceChange.

            The success callback clears the old
            JWT and returns the employee to login.

            Voluntary password changes remain
            available inside EmployeeDashboard
            using forceChange={false}.
        */}
        {/* ======================================== */}

        <EmployeePasswordPanel
          key="mandatory-employee-password-change"
          forceChange={true}
          onPasswordChanged={handlePasswordChanged}
        />

        {/* ======================================== */}
        {/* EXISTING SECURITY INFORMATION */}
        {/* ======================================== */}

        <div className="mt-6 flex items-start gap-3 rounded-xl bg-white p-5 text-sm text-slate-600">

          <ShieldCheck
            size={21}
            className="shrink-0 text-[#3654FF]"
          />

          <p>

            After successfully changing your password,
            sign in again using your new password.

            You can then access Daily Lunch Selection,
            Employee Leave Request, and Monthly Salary.

          </p>

        </div>

      </main>

    </div>
  );
}