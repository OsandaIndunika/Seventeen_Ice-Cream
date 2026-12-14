import { useEffect, useState } from "react";

// =====================================================
// EXISTING COMPONENTS
// =====================================================

import EmployeeLunchPanel from "../components/EmployeeLunchPanel";

import EmployeeLeavePanel from "../components/EmployeeLeavePanel";

import EmployeePasswordPanel from "../components/EmployeePasswordPanel";

// =====================================================
// ICONS
// =====================================================

import {
  Wallet,
  Clock3,
  ShieldCheck,
  CalendarDays,
  RefreshCw,
  LogOut,
  AlertCircle,
  UtensilsCrossed,
  Menu,
  X,
  ChevronRight,
  IceCreamCone,
  CalendarCheck2,
  LayoutDashboard,
  LockKeyhole,
  Loader2,
  CheckCircle2,
} from "lucide-react";

// =====================================================
// EXISTING API CONFIGURATION
// =====================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// =====================================================
// AUTHENTICATION STORAGE KEY
// =====================================================

const AUTH_STORAGE_KEY = "seventeen_auth";

// =====================================================
// JWT TOKEN HELPER
//
// Preserve existing supported authentication structures.
//
// Remove an existing Bearer prefix if present to prevent:
//
// Authorization: Bearer Bearer TOKEN
// =====================================================

function getToken() {
  const storedValues = [
    localStorage.getItem(AUTH_STORAGE_KEY),
    sessionStorage.getItem(AUTH_STORAGE_KEY),
  ];

  for (const raw of storedValues) {
    if (!raw) {
      continue;
    }

    try {
      const auth = JSON.parse(raw);

      const token =
        auth?.token ||
        auth?.accessToken ||
        auth?.jwt ||
        auth?.user?.token ||
        auth?.user?.accessToken ||
        null;

      if (
        typeof token === "string" &&
        token.trim()
      ) {
        const normalizedToken = token
          .trim()
          .replace(/^Bearer\s+/i, "")
          .trim();

        if (normalizedToken) {
          return normalizedToken;
        }
      }
    } catch {
      // Continue checking the other storage location.
    }
  }

  return null;
}

// =====================================================
// CLEAR EXISTING AUTHENTICATION SESSION
//
// Password changes increment password_version.
//
// Old employee JWTs must not be reused after a
// successful password change.
// =====================================================

function clearAuthenticationSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);

  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

// =====================================================
// EXISTING MONEY FORMATTER
// =====================================================

const formatMoney = (value) =>
  Number(value || 0).toLocaleString("en-LK", {
    style: "currency",
    currency: "LKR",
  });

// =====================================================
// FACTORY CURRENT MONTH - ASIA/COLOMBO
// =====================================================

function getCurrentFactoryMonth() {
  return new Date()
    .toLocaleDateString("sv-SE", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
    })
    .slice(0, 7);
}

// =====================================================
// EMPLOYEE NAVIGATION MENU
//
// Existing navigation sections preserved.
//
// Account Security remains permanently available
// after the mandatory first-login password change.
// =====================================================

const employeeMenuItems = [
  {
    name: "Daily Lunch Selection",
    icon: UtensilsCrossed,
    description:
      "Choose today's lunch arrangement and view your lunch allowance.",
  },
  {
    name: "Employee Leave Request",
    icon: CalendarCheck2,
    description:
      "Request leave and check the Factory Manager's decision.",
  },
  {
    name: "Monthly Salary",
    icon: Wallet,
    description:
      "View approved salary details, EPF, ETF and allowances.",
  },
  {
    name: "Account Security",
    icon: LockKeyhole,
    description:
      "Change your password and manage employee account security.",
  },
];

// =====================================================
// EMPLOYEE DASHBOARD
// =====================================================

export default function EmployeeDashboard({
  user,
  onLogout,
}) {
  // ===================================================
  // EXISTING ACTIVE PAGE
  //
  // Normal employee login opens Daily Lunch Selection.
  // ===================================================

  const [activeMenu, setActiveMenu] = useState(
    "Daily Lunch Selection"
  );

  // ===================================================
  // EXISTING MOBILE NAVIGATION STATE
  // ===================================================

  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  // ===================================================
  // PASSWORD SECURITY STATES
  //
  // checking:
  // Verify current database password status.
  //
  // ready:
  // Normal employee dashboard access.
  //
  // required:
  // Mandatory temporary password replacement.
  //
  // error:
  // Unable to verify account security.
  //
  // signing-out:
  // Password changed successfully; old JWT discarded.
  // ===================================================

  const [passwordStatus, setPasswordStatus] =
    useState("checking");

  const [
    passwordStatusError,
    setPasswordStatusError,
  ] = useState("");

  // ===================================================
  // PASSWORD STATUS RETRY
  // ===================================================

  const [
    passwordStatusRefresh,
    setPasswordStatusRefresh,
  ] = useState(0);

  // ===================================================
  // CURRENT AUTHENTICATED SESSION
  //
  // Password verification is repeated when the
  // authenticated employee or JWT changes.
  // ===================================================

  const sessionToken = getToken();

  const employeeSessionIdentity =
    user?.id ??
    user?.employeeId ??
    user?.email ??
    null;

  // ===================================================
  // VERIFIED SESSION INFORMATION
  //
  // Prevent a previously verified account status
  // from being reused by a different session.
  // ===================================================

  const [
    verifiedSession,
    setVerifiedSession,
  ] = useState(null);

  // ===================================================
  // EXISTING CURRENT PAYROLL MONTH
  // ===================================================

  const [month, setMonth] = useState(
    getCurrentFactoryMonth
  );

  // ===================================================
  // EXISTING PAYROLL STATES
  // ===================================================

  const [payroll, setPayroll] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [payrollAvailable, setPayrollAvailable] =
    useState(false);

  const [payrollMessage, setPayrollMessage] =
    useState("");

  // ===================================================
  // VERIFY CURRENT SESSION
  // ===================================================

  const sessionVerified =
    Boolean(sessionToken) &&
    verifiedSession?.token === sessionToken &&
    verifiedSession?.identity ===
      employeeSessionIdentity;

  const effectivePasswordStatus =
    passwordStatus === "signing-out"
      ? "signing-out"
      : passwordStatus === "error"
      ? "error"
      : sessionVerified
      ? passwordStatus
      : "checking";

  const passwordChangeRequired =
    effectivePasswordStatus === "required";

  const accountReady =
    effectivePasswordStatus === "ready";

  // ===================================================
  // CHECK CURRENT EMPLOYEE PASSWORD STATUS
  //
  // GET /api/employee/password/status
  //
  // Backend response:
  //
  // {
  //   "employeeId": 12,
  //   "mustChangePassword": false,
  //   "passwordVersion": 1
  // }
  //
  // IMPORTANT:
  //
  // Only an explicit Boolean TRUE activates the
  // mandatory password change interface.
  //
  // A Boolean FALSE must never be replaced by TRUE.
  //
  // An invalid response or authentication failure
  // must not be treated as a mandatory change.
  // ===================================================

  useEffect(() => {
    const controller = new AbortController();

    async function checkPasswordStatus() {
      setPasswordStatus("checking");

      setPasswordStatusError("");

      setVerifiedSession(null);

      setMobileMenuOpen(false);

      const token = sessionToken;

      if (!token) {
        if (!controller.signal.aborted) {
          setPasswordStatus("error");

          setPasswordStatusError(
            "Your login session is missing. Please log in again."
          );
        }

        return;
      }

      try {
        const response = await fetch(
          `${API_BASE}/api/employee/password/status`,
          {
            method: "GET",

            signal: controller.signal,

            cache: "no-store",

            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );

        const data = await response
          .json()
          .catch(() => null);

        // ===========================================
        // IGNORE OUTDATED OR CANCELLED RESPONSES
        // ===========================================

        if (controller.signal.aborted) {
          return;
        }

        if (getToken() !== token) {
          return;
        }

        // ===========================================
        // AUTHENTICATION FAILURE
        //
        // An expired or invalid JWT does not mean
        // that a mandatory password change is needed.
        // ===========================================

        if (response.status === 401) {
          throw new Error(
            "Your login session has expired. Please log in again."
          );
        }

        // ===========================================
        // AUTHORIZATION FAILURE
        //
        // Do not interpret every HTTP 403 response
        // as PASSWORD_CHANGE_REQUIRED.
        // ===========================================

        if (response.status === 403) {
          throw new Error(
            data?.message ||
              "You do not have permission to access employee account security."
          );
        }

        if (!response.ok) {
          throw new Error(
            data?.detail ||
              data?.message ||
              `Unable to check password status (${response.status}).`
          );
        }

        // ===========================================
        // VALIDATE AUTHORITATIVE BACKEND BOOLEAN
        // ===========================================

        if (
          typeof data?.mustChangePassword !==
          "boolean"
        ) {
          throw new Error(
            "Invalid password status response from the server."
          );
        }

        // ===========================================
        // VERIFY CURRENT EMPLOYEE ID
        //
        // Perform this check when the existing
        // authenticated user contains employeeId.
        // ===========================================

        if (
          user?.employeeId != null &&
          data?.employeeId != null &&
          String(user.employeeId) !==
            String(data.employeeId)
        ) {
          throw new Error(
            "The verified employee account does not match your current login session. Please log in again."
          );
        }

        // ===========================================
        // RECORD VERIFIED SESSION
        // ===========================================

        setVerifiedSession({
          token,
          identity: employeeSessionIdentity,
        });

        // ===========================================
        // MANDATORY TEMPORARY PASSWORD CHANGE
        //
        // Only activate when the backend explicitly
        // returns TRUE.
        // ===========================================

        if (data.mustChangePassword === true) {
          setActiveMenu("Account Security");

          setMobileMenuOpen(false);

          setPasswordStatus("required");

          return;
        }

        // ===========================================
        // NORMAL EMPLOYEE ACCOUNT
        //
        // Backend explicitly returned FALSE.
        //
        // Do not force the employee to change the
        // password again.
        //
        // Open the normal default employee page.
        // ===========================================

        setActiveMenu("Daily Lunch Selection");

        setPasswordStatus("ready");

        setPasswordStatusError("");

      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.name === "AbortError" ||
          getToken() !== token
        ) {
          return;
        }

        setVerifiedSession(null);

        setPasswordStatus("error");

        setPasswordStatusError(
          err?.message ||
            "Unable to verify your account security status."
        );
      }
    }

    checkPasswordStatus();

    return () => {
      controller.abort();
    };

  }, [
    sessionToken,
    employeeSessionIdentity,
    user?.employeeId,
    passwordStatusRefresh,
  ]);

  // ===================================================
  // EXISTING PAYROLL API
  //
  // GET /api/employee/me/payroll?month=YYYY-MM
  //
  // Only fetch payroll when:
  //
  // 1. Employee security status is verified.
  // 2. Employee opens Monthly Salary.
  //
  // Existing salary response handling preserved.
  // ===================================================

  useEffect(() => {
    if (
      !accountReady ||
      activeMenu !== "Monthly Salary"
    ) {
      return;
    }

    const controller = new AbortController();

    async function loadPayroll() {
      // =============================================
      // RESET PAYROLL STATES
      // =============================================

      setLoading(true);

      setError("");

      setPayroll(null);

      setPayrollAvailable(false);

      setPayrollMessage("");

      // =============================================
      // GET AUTHENTICATION TOKEN
      // =============================================

      const token = sessionToken;

      if (!token) {
        if (!controller.signal.aborted) {
          setError("Please log in again.");

          setLoading(false);
        }

        return;
      }

      // =============================================
      // LOAD APPROVED PAYROLL
      // =============================================

      try {
        const response = await fetch(
          `${API_BASE}/api/employee/me/payroll?month=${encodeURIComponent(
            month
          )}`,
          {
            method: "GET",

            signal: controller.signal,

            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );

        // ===========================================
        // READ RESPONSE
        // ===========================================

        const contentType =
          response.headers.get("content-type") || "";

        const data = contentType.includes(
          "application/json"
        )
          ? await response.json().catch(() => null)
          : null;

        if (
          controller.signal.aborted ||
          getToken() !== token
        ) {
          return;
        }

        // ===========================================
        // SUPPORT OLDER BACKEND 404 RESPONSE
        // ===========================================

        if (response.status === 404) {
          setPayroll(null);

          setPayrollAvailable(false);

          setPayrollMessage(
            "No approved payslip is available for this month."
          );

          return;
        }

        // ===========================================
        // AUTHENTICATION ERRORS
        // ===========================================

        if (response.status === 401) {
          throw new Error(
            "Your login session has expired. Please log in again."
          );
        }

        if (response.status === 403) {
          // =========================================
          // MANDATORY PASSWORD CHANGE
          //
          // Only react to the specific error code
          // returned by MandatoryPasswordChangeFilter.
          // =========================================

          if (
            data?.error === "PASSWORD_CHANGE_REQUIRED"
          ) {
            setActiveMenu("Account Security");

            setMobileMenuOpen(false);

            setPasswordStatus("required");

            return;
          }

          throw new Error(
            "You do not have permission to view this payroll."
          );
        }

        // ===========================================
        // OTHER API ERRORS
        // ===========================================

        if (!response.ok) {
          throw new Error(
            data?.detail ||
              data?.message ||
              `Unable to load your payroll information (${response.status}).`
          );
        }

        // ===========================================
        // NO APPROVED PAYSLIP
        // ===========================================

        if (
          data?.available === false ||
          data?.status === "NOT_AVAILABLE"
        ) {
          setPayroll(null);

          setPayrollAvailable(false);

          setPayrollMessage(
            data?.message ||
              "No approved payslip is available for this month."
          );

          setError("");

          return;
        }

        // ===========================================
        // VALIDATE APPROVED PAYROLL
        // ===========================================

        if (
          data &&
          data.status === "APPROVED" &&
          data.available !== false
        ) {
          setPayroll(data);

          setPayrollAvailable(true);

          setPayrollMessage("");

          setError("");

          return;
        }

        // ===========================================
        // UNEXPECTED OR EMPTY RESPONSE
        // ===========================================

        setPayroll(null);

        setPayrollAvailable(false);

        setPayrollMessage(
          "No approved payslip is available for this month."
        );

      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.name === "AbortError" ||
          getToken() !== token
        ) {
          return;
        }

        setPayroll(null);

        setPayrollAvailable(false);

        setPayrollMessage("");

        setError(
          err?.message ||
            "Unable to load your payroll information."
        );

      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadPayroll();

    return () => {
      controller.abort();
    };

  }, [
    month,
    activeMenu,
    accountReady,
    sessionToken,
  ]);

  // ===================================================
  // EXISTING EMPLOYEE NAME
  // ===================================================

  const employeeName =
    user?.fullName || "Employee";

  // ===================================================
  // EXISTING APPROVED PAYROLL LUNCH ALLOWANCE
  //
  // Backend already calculates this allowance.
  // Do not add it again in React.
  // ===================================================

  const hasLunchAllowance =
    payrollAvailable &&
    payroll?.lunchAllowance !== undefined &&
    payroll?.lunchAllowance !== null;

  // ===================================================
  // EMPLOYEE NAVIGATION HANDLER
  //
  // Normal account:
  // All existing navigation sections available.
  //
  // Temporary password:
  // Only Account Security available.
  //
  // Checking/error:
  // No protected employee sections available.
  // ===================================================

  function navigateTo(menuName) {
    if (passwordChangeRequired) {
      if (menuName !== "Account Security") {
        return;
      }
    } else if (!accountReady) {
      return;
    }

    setActiveMenu(menuName);

    setMobileMenuOpen(false);
  }

  // ===================================================
  // RETRY PASSWORD STATUS VERIFICATION
  // ===================================================

  function retryPasswordStatus() {
    setPasswordStatus("checking");

    setPasswordStatusError("");

    setVerifiedSession(null);

    setPasswordStatusRefresh(
      (previous) => previous + 1
    );
  }

  // ===================================================
  // LOGOUT HANDLER
  //
  // Preserve existing parent logout functionality.
  //
  // Clear both authentication storage locations
  // to prevent outdated JWT reuse.
  // ===================================================

  function handleLogout() {
    setMobileMenuOpen(false);

    clearAuthenticationSession();

    if (typeof onLogout === "function") {
      onLogout();

      return;
    }

    window.location.assign("/login");
  }

  // ===================================================
  // SUCCESSFUL PASSWORD CHANGE
  //
  // Applies to:
  //
  // 1. Mandatory first-login password change.
  // 2. Voluntary password change.
  //
  // EmployeePasswordService sets:
  //
  // must_change_password = FALSE
  //
  // EmployeePasswordService also increments:
  //
  // password_version
  //
  // Previous JWT is therefore no longer valid under
  // the updated JwtService.
  //
  // Clear the previous authentication session and
  // require a fresh login using the new password.
  //
  // On subsequent login, the backend returns FALSE
  // and Daily Lunch Selection opens normally.
  // ===================================================

  function handlePasswordChanged() {
    setPasswordStatus("signing-out");

    setVerifiedSession(null);

    setPasswordStatusError("");

    setActiveMenu("Daily Lunch Selection");

    setMobileMenuOpen(false);

    // Clear previous payroll information.

    setPayroll(null);

    setPayrollAvailable(false);

    setPayrollMessage("");

    setError("");

    // Clear outdated authentication.

    handleLogout();
  }

  // ===================================================
  // ACTIVE PAGE DETAILS
  // ===================================================

  const effectiveMenu =
    passwordChangeRequired
      ? "Account Security"
      : activeMenu;

  const activePage =
    employeeMenuItems.find(
      (item) => item.name === effectiveMenu
    ) || employeeMenuItems[0];

  const ActivePageIcon = activePage.icon;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="min-h-screen bg-[#FFF9F3] text-[#17265B] md:flex">

      {/* ============================================ */}
      {/* MOBILE SIDEBAR OVERLAY */}
      {/* ============================================ */}

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#17265B]/50 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ============================================ */}
      {/* EMPLOYEE SIDEBAR */}
      {/* ============================================ */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 transform flex-col bg-[#17265B] text-white shadow-xl transition-transform duration-300 md:sticky md:top-0 md:h-screen md:translate-x-0 md:shadow-none ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full"
        }`}
      >

        {/* ========================================== */}
        {/* BRAND */}
        {/* ========================================== */}

        <div className="border-b border-white/10 px-5 pb-6 pt-7">

          <div className="flex items-center justify-between gap-2">

            <div className="flex items-center gap-3">

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#3654FF]">

                <IceCreamCone
                  size={24}
                  className="text-white"
                />

              </div>

              <div>

                <h1 className="text-lg font-extrabold leading-tight">
                  SEVENTEEN
                </h1>

                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-200">
                  Ice Cream
                </p>

              </div>

            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg p-2 text-white/80 hover:bg-white/10 md:hidden"
              aria-label="Close menu"
            >
              <X size={19} />
            </button>

          </div>

          <div className="mt-6 rounded-xl border border-white/10 bg-white/10 px-4 py-3">

            <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-200">
              Employee Portal
            </p>

            <p className="mt-1 text-sm font-bold">
              My Workspace
            </p>

          </div>

        </div>

        {/* ========================================== */}
        {/* NAVIGATION */}
        {/* ========================================== */}

        <div className="flex-1 overflow-y-auto px-3 py-6">

          <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200/70">
            Employee Services
          </p>

          <nav className="space-y-1.5">

            {employeeMenuItems.map(
              ({ name, icon: Icon }) => {
                const isActive =
                  (accountReady ||
                    passwordChangeRequired) &&
                  effectiveMenu === name;

                const isDisabled =
                  !accountReady &&
                  !(
                    passwordChangeRequired &&
                    name === "Account Security"
                  );

                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => navigateTo(name)}
                    disabled={isDisabled}
                    aria-current={
                      isActive ? "page" : undefined
                    }
                    className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-3.5 text-left text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-[#3654FF] text-white shadow-lg shadow-blue-950/20"
                        : isDisabled
                        ? "cursor-not-allowed text-blue-100/30"
                        : "text-blue-100/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >

                    <Icon
                      size={18}
                      className="shrink-0"
                    />

                    <span className="flex-1">
                      {name}
                    </span>

                    {isActive && (
                      <ChevronRight
                        size={15}
                        className="text-white/80"
                      />
                    )}

                  </button>
                );
              }
            )}

          </nav>

          {/* ======================================== */}
          {/* SIDEBAR INFO */}
          {/* ======================================== */}

          <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-4">

            <div className="flex items-center gap-2 text-xs font-semibold">

              <ShieldCheck
                size={16}
                className="text-[#90A5FF]"
              />

              Employee Access

            </div>

            <p className="mt-2 text-[11px] leading-5 text-blue-100/70">

              {passwordChangeRequired
                ? "Please change your temporary password before using employee services."
                : "Manage your lunch selection, leave requests, monthly salary and account security."}

            </p>

          </div>

        </div>

        {/* ========================================== */}
        {/* EMPLOYEE ACCOUNT AND LOGOUT */}
        {/* ========================================== */}

        <div className="border-t border-white/10 p-4">

          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/5 p-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3654FF] font-bold">

              {employeeName.charAt(0).toUpperCase()}

            </div>

            <div className="min-w-0">

              <p className="truncate text-xs font-bold">
                {employeeName}
              </p>

              <p className="mt-1 text-[10px] text-blue-200">
                Employee
              </p>

            </div>

          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-bold text-white transition hover:border-red-300/40 hover:bg-red-500/20"
          >

            <LogOut size={16} />

            Logout

          </button>

        </div>

      </aside>

      {/* ============================================ */}
      {/* MAIN EMPLOYEE WORKSPACE */}
      {/* ============================================ */}

      <div className="min-w-0 flex-1">

        {/* ========================================== */}
        {/* TOP HEADER */}
        {/* ========================================== */}

        <header className="sticky top-0 z-30 border-b border-[#E5EAF5] bg-white/95 px-4 py-4 shadow-sm backdrop-blur-md sm:px-6 lg:px-8">

          <div className="flex flex-wrap items-center justify-between gap-4">

            <div className="flex min-w-0 items-center gap-3">

              {/* MOBILE MENU */}

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-xl border border-[#E5EAF5] p-2.5 text-[#17265B] hover:bg-[#EDF1FF] md:hidden"
                aria-label="Open employee navigation"
              >

                <Menu size={20} />

              </button>

              {/* CURRENT PAGE ICON */}

              <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF] sm:flex">

                <ActivePageIcon size={22} />

              </div>

              {/* CURRENT PAGE */}

              <div className="min-w-0">

                <h2 className="truncate text-sm font-extrabold sm:text-base">

                  {effectivePasswordStatus === "checking"
                    ? "Verifying Account"
                    : effectivePasswordStatus === "error"
                    ? "Account Security"
                    : effectivePasswordStatus === "signing-out"
                    ? "Password Updated"
                    : effectiveMenu}

                </h2>

                <p className="mt-1 text-[11px] text-[#71809C]">

                  {passwordChangeRequired
                    ? "Temporary password change is required"
                    : activePage.description}

                </p>

              </div>

            </div>

            {/* EMPLOYEE PROFILE */}

            <div className="flex items-center gap-3">

              <div className="hidden text-right sm:block">

                <p className="text-xs font-bold text-[#17265B]">
                  {employeeName}
                </p>

                <p className="mt-1 text-[10px] uppercase tracking-wide text-[#71809C]">
                  Employee
                </p>

              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3654FF] text-sm font-bold text-white">

                {employeeName.charAt(0).toUpperCase()}

              </div>

            </div>

          </div>

        </header>

        {/* ========================================== */}
        {/* MAIN CONTENT */}
        {/* ========================================== */}

        <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">

          {/* ======================================== */}
          {/* EXISTING WELCOME SECTION */}
          {/* ======================================== */}

          <section className="rounded-3xl bg-[#3654FF] p-7 text-white">

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>

                <p className="text-sm text-blue-100">
                  Welcome back
                </p>

                <h2 className="mt-2 text-3xl font-bold">
                  {employeeName}
                </h2>

                <p className="mt-2 text-sm text-blue-100">

                  {passwordChangeRequired
                    ? "For your account security, please replace your temporary password before continuing."
                    : "Manage your employee services through the sections on the left."}

                </p>

              </div>

              <LayoutDashboard
                size={42}
                className="hidden text-blue-200/70 sm:block"
              />

            </div>

          </section>

          {/* ======================================== */}
          {/* SUCCESSFUL PASSWORD CHANGE */}
          {/* ======================================== */}

          {effectivePasswordStatus === "signing-out" ? (

            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">

              <div className="flex items-start gap-3">

                <CheckCircle2
                  size={24}
                  className="shrink-0 text-emerald-600"
                />

                <div>

                  <h3 className="font-bold text-emerald-800">
                    Password Changed Successfully
                  </h3>

                  <p className="mt-2 text-sm text-emerald-700">
                    Please log in again using your new
                    personal password.
                  </p>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white"
                  >

                    <LogOut size={16} />

                    Back to Login

                  </button>

                </div>

              </div>

            </section>

          ) : effectivePasswordStatus === "checking" ? (

            // ========================================
            // PASSWORD STATUS CHECKING
            // ========================================

            <section className="rounded-2xl border border-[#E5EAF5] bg-white p-8">

              <div className="flex items-center gap-3">

                <Loader2
                  size={22}
                  className="animate-spin text-[#3654FF]"
                />

                <div>

                  <h3 className="font-bold">
                    Verifying Account Security
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Checking your current account
                    security status.
                  </p>

                </div>

              </div>

            </section>

          ) : effectivePasswordStatus === "error" ? (

            // ========================================
            // PASSWORD STATUS ERROR
            //
            // Do not expose employee services when
            // account verification fails.
            //
            // Do not automatically force a password
            // change because of an API failure.
            // ========================================

            <section
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-6"
            >

              <div className="flex items-start gap-3">

                <AlertCircle
                  size={22}
                  className="shrink-0 text-red-600"
                />

                <div>

                  <h3 className="font-bold text-red-800">
                    Account Verification Failed
                  </h3>

                  <p className="mt-2 text-sm text-red-700">
                    {passwordStatusError}
                  </p>

                  <p className="mt-2 text-xs text-red-600">
                    Please try again, log in again or
                    contact your Factory Manager if
                    the issue continues.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3">

                    <button
                      type="button"
                      onClick={retryPasswordStatus}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm font-bold text-red-700 transition hover:bg-red-100"
                    >

                      <RefreshCw size={16} />

                      Retry Verification

                    </button>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white"
                    >

                      <LogOut size={16} />

                      Back to Login

                    </button>

                  </div>

                </div>

              </div>

            </section>

          ) : passwordChangeRequired ? (

            // ========================================
            // MANDATORY TEMPORARY PASSWORD CHANGE
            //
            // Only display when the backend explicitly
            // confirms mustChangePassword = TRUE.
            //
            // This must not appear during subsequent
            // normal employee logins.
            // ========================================

            <section
              aria-label="Mandatory password change"
              className="space-y-5"
            >

              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">

                <div className="flex items-start gap-3">

                  <LockKeyhole
                    size={23}
                    className="shrink-0 text-amber-700"
                  />

                  <div>

                    <h3 className="text-lg font-bold text-amber-900">
                      Temporary Password Change Required
                    </h3>

                    <p className="mt-2 text-sm leading-6 text-amber-800">
                      Your account currently uses a
                      temporary password provided by
                      the Factory Manager.
                      Please create a new personal password
                      before accessing Daily Lunch Selection,
                      Employee Leave Request or Monthly Salary.
                    </p>

                  </div>

                </div>

              </div>

              {/* MANDATORY PASSWORD CHANGE FORM */}

              <EmployeePasswordPanel
                key="mandatory-password-change"
                forceChange={true}
                onPasswordChanged={handlePasswordChanged}
              />

            </section>

          ) : accountReady &&
            effectiveMenu === "Daily Lunch Selection" ? (

            // ========================================
            // SECTION 1: DAILY LUNCH SELECTION
            //
            // Existing functionality preserved.
            // Normal employee login opens this page.
            // ========================================

            <section
              aria-label="Employee daily lunch selection"
              className="space-y-5"
            >

              <div className="flex flex-wrap items-center justify-between gap-3">

                <div>

                  <h3 className="flex items-center gap-2 text-xl font-bold text-[#17265B]">

                    <UtensilsCrossed
                      size={22}
                      className="text-[#3654FF]"
                    />

                    Daily Lunch Selection

                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Choose whether you will bring lunch
                    from home or need lunch provided by
                    the company.
                  </p>

                </div>

                <span className="rounded-full bg-[#EDF1FF] px-3 py-2 text-xs font-semibold text-[#3654FF]">

                  Rs. 150 Own-Lunch Allowance

                </span>

              </div>

              {/* EXISTING LUNCH COMPONENT */}

              <EmployeeLunchPanel />

            </section>

          ) : accountReady &&
            effectiveMenu === "Employee Leave Request" ? (

            // ========================================
            // SECTION 2: EMPLOYEE LEAVE REQUEST
            //
            // Existing functionality preserved.
            // ========================================

            <section
              aria-label="Employee leave requests"
              className="space-y-5"
            >

              <div>

                <h3 className="flex items-center gap-2 text-xl font-bold text-[#17265B]">

                  <CalendarCheck2
                    size={23}
                    className="text-[#3654FF]"
                  />

                  Employee Leave Request

                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  Request leave from today onwards,
                  track approval status and view
                  the Factory Manager's decision.
                </p>

              </div>

              {/* EXISTING LEAVE COMPONENT */}

              <EmployeeLeavePanel />

            </section>

          ) : accountReady &&
            effectiveMenu === "Monthly Salary" ? (

            // ========================================
            // SECTION 3: MONTHLY SALARY
            //
            // Existing functionality preserved.
            // ========================================

            <div className="space-y-6">

              {/* ==================================== */}
              {/* MONTHLY SALARY HEADER */}
              {/* ==================================== */}

              <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5">

                <div className="flex flex-wrap items-center justify-between gap-4">

                  <div>

                    <h3 className="flex items-center gap-2 text-lg font-bold">

                      <Wallet
                        size={21}
                        className="text-[#3654FF]"
                      />

                      Monthly Salary

                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      View approved salary details
                      and statutory contributions.
                    </p>

                  </div>

                  {/* MONTH SELECTOR */}

                  <div className="flex items-center gap-2">

                    <CalendarDays
                      size={18}
                      className="text-[#3654FF]"
                    />

                    <input
                      type="month"
                      value={month}
                      onChange={(event) =>
                        setMonth(event.target.value)
                      }
                      className="rounded-xl border border-slate-200 p-2 text-sm"
                    />

                  </div>

                </div>

              </section>

              {/* ==================================== */}
              {/* EXISTING PAYROLL LOADING / ERROR */}
              {/* ==================================== */}

              {loading ? (

                <div className="flex items-center gap-2 rounded-2xl bg-white p-6">

                  <RefreshCw
                    size={18}
                    className="animate-spin text-[#3654FF]"
                  />

                  Loading payroll...

                </div>

              ) : error ? (

                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
                >

                  <AlertCircle
                    size={20}
                    className="shrink-0"
                  />

                  <span>{error}</span>

                </div>

              ) : !payrollAvailable ? (

                <div
                  role="status"
                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800"
                >

                  <AlertCircle
                    size={20}
                    className="shrink-0"
                  />

                  <span>
                    {payrollMessage ||
                      "No approved payslip is available for this month."}
                  </span>

                </div>

              ) : payroll ? (

                <>

                  {/* ================================== */}
                  {/* EXISTING SALARY SUMMARY CARDS */}
                  {/* ================================== */}

                  <div className="grid gap-4 sm:grid-cols-3">

                    {/* GROSS SALARY */}

                    <div className="rounded-2xl bg-white p-6 shadow-sm">

                      <Wallet className="text-[#3654FF]" />

                      <p className="mt-4 text-xs text-slate-500">
                        Gross Salary
                      </p>

                      <p className="mt-2 text-2xl font-bold">
                        {formatMoney(payroll.grossSalary)}
                      </p>

                    </div>

                    {/* COMPLETED WORKING HOURS */}

                    <div className="rounded-2xl bg-white p-6 shadow-sm">

                      <Clock3 className="text-[#3654FF]" />

                      <p className="mt-4 text-xs text-slate-500">
                        Completed Working Hours
                      </p>

                      <p className="mt-2 text-2xl font-bold">

                        {Number(payroll.regularHours || 0) +
                          Number(payroll.overtimeHours || 0)}

                        {" "}hrs

                      </p>

                    </div>

                    {/* NET SALARY */}

                    <div className="rounded-2xl bg-[#17265B] p-6 text-white">

                      <Wallet className="text-blue-200" />

                      <p className="mt-4 text-xs text-blue-200">
                        Net Salary
                      </p>

                      <p className="mt-2 text-2xl font-bold">
                        {formatMoney(payroll.netSalary)}
                      </p>

                    </div>

                  </div>

                  {/* ================================== */}
                  {/* EXISTING SALARY BREAKDOWN */}
                  {/* ================================== */}

                  <section className="rounded-2xl bg-white p-6 shadow-sm">

                    <h3 className="mb-5 text-lg font-bold">
                      Salary Breakdown
                    </h3>

                    <div className="space-y-4 text-sm">

                      {[
                        [
                          "Regular Pay",
                          payroll.regularPay,
                        ],

                        [
                          "Overtime Pay",
                          payroll.overtimePay,
                        ],

                        [
                          "Other Earnings",
                          payroll.otherEarnings,
                        ],

                        ...(
                          hasLunchAllowance
                            ? [[
                                "Own-Lunch Allowance",
                                payroll.lunchAllowance,
                              ]]
                            : []
                        ),

                        [
                          "Gross Salary",
                          payroll.grossSalary,
                        ],

                        [
                          "Employee EPF (8%)",
                          payroll.epfEmployee,
                        ],

                        [
                          "Other Deductions",
                          payroll.otherDeductions,
                        ],

                      ].map(([label, value]) => (

                        <div
                          key={label}
                          className="flex justify-between gap-3 border-b border-slate-100 pb-3"
                        >

                          <span className="text-slate-600">
                            {label}
                          </span>

                          <strong>
                            {formatMoney(value)}
                          </strong>

                        </div>

                      ))}

                      <div className="flex justify-between gap-3 rounded-xl bg-[#EDF1FF] p-4 font-bold">

                        <span>Net Salary</span>

                        <span>
                          {formatMoney(payroll.netSalary)}
                        </span>

                      </div>

                    </div>

                  </section>

                  {/* ================================== */}
                  {/* EXISTING EMPLOYER CONTRIBUTIONS */}
                  {/* ================================== */}

                  <section className="rounded-2xl bg-white p-6 shadow-sm">

                    <div className="mb-5 flex items-center gap-2">

                      <ShieldCheck
                        className="text-[#3654FF]"
                      />

                      <h3 className="text-lg font-bold">
                        Employer Contributions
                      </h3>

                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">

                      {/* EMPLOYER EPF */}

                      <div className="rounded-xl bg-[#EDF1FF] p-5">

                        <p className="text-xs text-slate-600">
                          Employer EPF (12%)
                        </p>

                        <p className="mt-2 text-xl font-bold">
                          {formatMoney(payroll.epfEmployer)}
                        </p>

                      </div>

                      {/* EMPLOYER ETF */}

                      <div className="rounded-xl bg-[#EDF1FF] p-5">

                        <p className="text-xs text-slate-600">
                          Employer ETF (3%)
                        </p>

                        <p className="mt-2 text-xl font-bold">
                          {formatMoney(payroll.etfEmployer)}
                        </p>

                      </div>

                    </div>

                    <p className="mt-4 text-xs text-slate-500">
                      Employer EPF and ETF are paid
                      by the company and are not
                      deducted from your net salary.
                    </p>

                  </section>

                </>

              ) : null}

            </div>

          ) : accountReady &&
            effectiveMenu === "Account Security" ? (

            // ========================================
            // SECTION 4: OPTIONAL ACCOUNT SECURITY
            //
            // Employee has already completed the
            // mandatory first-login password change.
            //
            // Employee can voluntarily change their
            // personal password whenever needed.
            //
            // No mandatory password warning should
            // appear in this mode.
            // ========================================

            <section
              aria-label="Employee account security"
              className="space-y-5"
            >

              <div className="flex items-start gap-3 rounded-2xl border border-[#E5EAF5] bg-white p-5">

                <CheckCircle2
                  size={22}
                  className="shrink-0 text-emerald-600"
                />

                <div>

                  <h3 className="font-bold text-[#17265B]">
                    Account Security
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Your account is active and no
                    mandatory password change is required.
                    You can update your personal password
                    whenever needed.
                  </p>

                </div>

              </div>

              {/* VOLUNTARY PASSWORD CHANGE FORM */}

              <EmployeePasswordPanel
                key="voluntary-password-change"
                forceChange={false}
                onPasswordChanged={handlePasswordChanged}
              />

            </section>

          ) : null}

        </main>

      </div>

    </div>
  );
}