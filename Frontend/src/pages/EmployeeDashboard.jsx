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
  Timer,
  BadgeCheck,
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
// FACTORY TIME ZONE
// =====================================================

const FACTORY_TIME_ZONE = "Asia/Colombo";

// =====================================================
// JWT TOKEN HELPER
//
// Existing supported authentication structures
// are preserved.
//
// Remove an existing Bearer prefix if present.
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
// Old employee JWTs must not be reused after
// successful password replacement.
// =====================================================

function clearAuthenticationSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);

  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

// =====================================================
// NEW: VALIDATE NUMERIC PAYROLL VALUE
//
// Prevent missing salary information from being
// incorrectly displayed as zero.
// =====================================================

function hasNumericValue(value) {
  if (
    value == null ||
    (
      typeof value === "string" &&
      value.trim() === ""
    )
  ) {
    return false;
  }

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return false;
  }

  return Number.isFinite(
    Number(value)
  );
}

// =====================================================
// UPDATED MONEY FORMATTER
// =====================================================

function formatMoney(value) {
  if (!hasNumericValue(value)) {
    return "—";
  }

  return Number(value).toLocaleString(
    "en-LK",
    {
      style: "currency",
      currency: "LKR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );
}

// =====================================================
// NEW: WORKING HOURS FORMATTER
//
// Supports fractional overtime hours.
//
// Examples:
// 1 hour
// 1.5 hours
// 2.25 hours
//
// Does not recalculate working hours.
// =====================================================

function formatHours(value) {
  if (
    !hasNumericValue(value) ||
    Number(value) < 0
  ) {
    return "—";
  }

  return (
    Number(value).toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4,
      }
    ) + " hrs"
  );
}

// =====================================================
// NEW: WORK DAY FORMATTER
// =====================================================

function formatWorkDays(value) {
  if (
    !hasNumericValue(value) ||
    Number(value) < 0
  ) {
    return "—";
  }

  return Number(value).toLocaleString(
    "en-LK",
    {
      maximumFractionDigits: 0,
    }
  );
}

// =====================================================
// NEW: NORMALIZE PAYROLL VALUES
// =====================================================

function normalizeValue(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// NEW: IDENTIFY SALARY TYPE
//
// Uses the salary type saved in the approved
// monthly payroll record.
// =====================================================

function getSalaryTypeLabel(payType) {
  const normalized =
    normalizeValue(payType);

  if (normalized === "MONTHLY") {
    return "Monthly Basic Salary";
  }

  if (normalized === "HOURLY") {
    return "Hourly Salary";
  }

  return "Salary";
}

// =====================================================
// FACTORY CURRENT MONTH - ASIA/COLOMBO
// =====================================================

function getCurrentFactoryMonth() {
  return new Date()
    .toLocaleDateString("sv-SE", {
      timeZone: FACTORY_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
    })
    .slice(0, 7);
}

// =====================================================
// NEW: APPROVED PAYROLL SUMMARY CARD
// =====================================================

function PayrollSummaryCard({
  icon: Icon,
  label,
  value,
  description,
  variant = "default",
}) {
  const isDark =
    variant === "dark";

  const isOvertime =
    variant === "overtime";

  const cardClass = isDark
    ? "bg-[#17265B] text-white"
    : isOvertime
      ? "border border-emerald-100 bg-emerald-50 text-emerald-800"
      : "bg-white text-[#17265B] shadow-sm";

  const iconClass = isDark
    ? "text-blue-200"
    : isOvertime
      ? "text-emerald-600"
      : "text-[#3654FF]";

  const labelClass = isDark
    ? "text-blue-200"
    : isOvertime
      ? "text-emerald-700"
      : "text-slate-500";

  return (
    <div
      className={`rounded-2xl p-6 ${cardClass}`}
    >

      <Icon
        size={23}
        className={iconClass}
      />

      <p
        className={`mt-4 text-xs ${labelClass}`}
      >
        {label}
      </p>

      <p className="mt-2 break-words text-2xl font-bold">
        {value}
      </p>

      {description && (
        <p
          className={`mt-2 text-[11px] leading-5 ${labelClass}`}
        >
          {description}
        </p>
      )}
    </div>
  );
}

// =====================================================
// EMPLOYEE NAVIGATION MENU
//
// Existing navigation sections preserved.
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
      "View approved basic salary, overtime earnings, EPF, ETF and allowances.",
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

  const [activeMenu, setActiveMenu] =
    useState("Daily Lunch Selection");

  // ===================================================
  // EXISTING MOBILE NAVIGATION STATE
  // ===================================================

  const [
    mobileMenuOpen,
    setMobileMenuOpen,
  ] = useState(false);

  // ===================================================
  // PASSWORD SECURITY STATES
  // ===================================================

  const [
    passwordStatus,
    setPasswordStatus,
  ] = useState("checking");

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
  // ===================================================

  const sessionToken =
    getToken();

  const employeeSessionIdentity =
    user?.id ??
    user?.employeeId ??
    user?.email ??
    null;

  // ===================================================
  // VERIFIED SESSION INFORMATION
  // ===================================================

  const [
    verifiedSession,
    setVerifiedSession,
  ] = useState(null);

  // ===================================================
  // EXISTING CURRENT PAYROLL MONTH
  // ===================================================

  const [month, setMonth] =
    useState(
      getCurrentFactoryMonth
    );

  // ===================================================
  // EXISTING PAYROLL STATES
  // ===================================================

  const [payroll, setPayroll] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [
    payrollAvailable,
    setPayrollAvailable,
  ] = useState(false);

  const [
    payrollMessage,
    setPayrollMessage,
  ] = useState("");

  // ===================================================
  // NEW: PAYROLL REFRESH STATE
  // ===================================================

  const [
    payrollRefresh,
    setPayrollRefresh,
  ] = useState(0);

  // ===================================================
  // NEW: PAYROLL REQUEST CONTEXT
  //
  // Prevent a salary record from being displayed
  // under a different month or authenticated session.
  // ===================================================

  const [
    payrollContext,
    setPayrollContext,
  ] = useState(null);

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
  // Only Boolean TRUE activates mandatory
  // temporary password replacement.
  //
  // Existing account security logic preserved.
  // ===================================================

  useEffect(() => {
    const controller =
      new AbortController();

    async function checkPasswordStatus() {

      setPasswordStatus("checking");

      setPasswordStatusError("");

      setVerifiedSession(null);

      setMobileMenuOpen(false);

      const token =
        sessionToken;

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
        // ===========================================

        if (response.status === 401) {
          throw new Error(
            "Your login session has expired. Please log in again."
          );
        }

        // ===========================================
        // AUTHORIZATION FAILURE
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
        // ===========================================

        if (
          data.mustChangePassword === true
        ) {
          setActiveMenu(
            "Account Security"
          );

          setMobileMenuOpen(false);

          setPasswordStatus("required");

          return;
        }

        // ===========================================
        // NORMAL EMPLOYEE ACCOUNT
        //
        // Existing default employee page preserved.
        // ===========================================

        setActiveMenu(
          "Daily Lunch Selection"
        );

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
  // APPROVED EMPLOYEE PAYROLL API
  //
  // GET /api/employee/me/payroll?month=YYYY-MM
  //
  // UPDATED PAYROLL RESPONSE:
  //
  // payType
  // completedWorkDays
  // regularHours
  // overtimeHours
  // regularPay
  // overtimePay
  // otherEarnings
  // lunchAllowance
  // eligibleOwnLunchDays
  // epfEligibleEarnings
  // grossSalary
  // epfEmployee
  // epfEmployer
  // etfEmployer
  // otherDeductions
  // netSalary
  // status
  //
  // IMPORTANT:
  //
  // React does not calculate overtime salary,
  // EPF, ETF or net salary.
  //
  // All financial values are obtained from the
  // approved payroll record generated by Spring Boot.
  // ===================================================

  useEffect(() => {

    if (
      !accountReady ||
      activeMenu !== "Monthly Salary"
    ) {
      return;
    }

    const controller =
      new AbortController();

    async function loadPayroll() {

      // =============================================
      // RESET PAYROLL STATES
      // =============================================

      setLoading(true);

      setError("");

      setPayroll(null);

      setPayrollAvailable(false);

      setPayrollMessage("");

      setPayrollContext({
        token: sessionToken,

        identity: employeeSessionIdentity,

        month,

        refresh: payrollRefresh,
      });

      // =============================================
      // GET AUTHENTICATION TOKEN
      // =============================================

      const token =
        sessionToken;

      if (!token) {
        if (!controller.signal.aborted) {
          setError(
            "Please log in again."
          );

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

            cache: "no-store",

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
          response.headers.get("content-type") ||
          "";

        const data = contentType.includes(
          "application/json"
        )
          ? await response.json().catch(
              () => null
            )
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
          // Only respond to the specific error code.
          // =========================================

          if (
            data?.error ===
            "PASSWORD_CHANGE_REQUIRED"
          ) {
            setActiveMenu(
              "Account Security"
            );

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
        // VALIDATE RESPONSE OBJECT
        // ===========================================

        if (
          !data ||
          typeof data !== "object" ||
          Array.isArray(data)
        ) {
          throw new Error(
            "Invalid payroll response received from the server."
          );
        }

        // ===========================================
        // NO APPROVED PAYSLIP
        // ===========================================

        if (
          data.available === false ||
          data.status === "NOT_AVAILABLE"
        ) {
          setPayroll(null);

          setPayrollAvailable(false);

          setPayrollMessage(
            data.message ||
              "No approved payslip is available for this month."
          );

          setError("");

          return;
        }

        // ===========================================
        // VALIDATE APPROVED PAYROLL
        //
        // Never display pending salary calculations.
        // ===========================================

        if (
          data.status === "APPROVED" &&
          data.available !== false
        ) {

          // Verify returned month when available.

          const returnedMonth =
            data.month ??
            data.payrollMonth ??
            null;

          if (
            returnedMonth != null &&
            String(returnedMonth).slice(0, 7) !==
              month
          ) {
            throw new Error(
              "The returned payslip does not match the selected payroll month."
            );
          }

          // Verify employee identity when provided.

          if (
            user?.employeeId != null &&
            data.employeeId != null &&
            String(user.employeeId) !==
              String(data.employeeId)
          ) {
            throw new Error(
              "The returned payslip does not match your employee account."
            );
          }

          setPayroll(data);

          setPayrollAvailable(true);

          setPayrollMessage("");

          setError("");

          return;
        }

        // ===========================================
        // NOT APPROVED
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
    employeeSessionIdentity,
    user?.employeeId,
    payrollRefresh,
  ]);

  // ===================================================
  // EXISTING EMPLOYEE NAME
  // ===================================================

  const employeeName =
    user?.fullName ||
    "Employee";

  // ===================================================
  // NEW: VERIFY CURRENT PAYROLL CONTEXT
  // ===================================================

  const payrollContextMatches =
    accountReady &&
    payrollContext?.token ===
      sessionToken &&
    payrollContext?.identity ===
      employeeSessionIdentity &&
    payrollContext?.month ===
      month &&
    payrollContext?.refresh ===
      payrollRefresh;

  const payrollLoading =
    loading ||
    !payrollContextMatches;

  const approvedPayrollAvailable =
    payrollContextMatches &&
    !loading &&
    !error &&
    payrollAvailable &&
    payroll?.status === "APPROVED";

  // ===================================================
  // NEW: APPROVED SALARY TYPE
  // ===================================================

  const payrollPayType =
    normalizeValue(
      payroll?.payType
    );

  const isMonthlySalary =
    payrollPayType === "MONTHLY";

  const basicPayLabel =
    isMonthlySalary
      ? "Monthly Basic Salary"
      : "Regular Pay";

  // ===================================================
  // NEW: REGULAR AND OVERTIME HOURS
  //
  // These values are already calculated by backend.
  // ===================================================

  const regularHours =
    payroll?.regularHours;

  const overtimeHours =
    payroll?.overtimeHours;

  // ===================================================
  // TOTAL REGULAR + OVERTIME HOURS
  //
  // Used for display only.
  //
  // Does not calculate overtime or salary.
  // Does not represent uncredited early arrivals,
  // excluded time or incomplete attendance records.
  // ===================================================

  const totalWorkingHours =
    hasNumericValue(regularHours) &&
    hasNumericValue(overtimeHours) &&
    Number(regularHours) >= 0 &&
    Number(overtimeHours) >= 0
      ? Number(regularHours) +
        Number(overtimeHours)
      : null;

  // ===================================================
  // EXISTING LUNCH ALLOWANCE
  //
  // Backend already includes the allowance.
  // Never add it again in React.
  // ===================================================

  const hasLunchAllowance =
    approvedPayrollAvailable &&
    payroll?.lunchAllowance !== undefined &&
    payroll?.lunchAllowance !== null;

  // ===================================================
  // NEW: ELIGIBLE OWN-LUNCH DAYS
  // ===================================================

  const hasEligibleOwnLunchDays =
    approvedPayrollAvailable &&
    hasNumericValue(
      payroll?.eligibleOwnLunchDays
    );

  // ===================================================
  // NEW: EPF / ETF ELIGIBLE EARNINGS
  // ===================================================

  const hasEpfEligibleEarnings =
    approvedPayrollAvailable &&
    hasNumericValue(
      payroll?.epfEligibleEarnings
    );

  // ===================================================
  // NEW: CHANGE PAYROLL MONTH
  // ===================================================

  function changePayrollMonth(value) {

    if (
      !value ||
      value === month
    ) {
      return;
    }

    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ) {
      return;
    }

    setLoading(true);

    setPayroll(null);

    setPayrollAvailable(false);

    setPayrollContext(null);

    setPayrollMessage("");

    setError("");

    setMonth(value);
  }

  // ===================================================
  // NEW: REFRESH APPROVED PAYROLL
  // ===================================================

  function refreshPayroll() {

    if (
      !accountReady ||
      activeMenu !== "Monthly Salary" ||
      payrollLoading
    ) {
      return;
    }

    setLoading(true);

    setPayroll(null);

    setPayrollAvailable(false);

    setPayrollContext(null);

    setPayrollMessage("");

    setError("");

    setPayrollRefresh(
      (previous) => previous + 1
    );
  }

  // ===================================================
  // EMPLOYEE NAVIGATION HANDLER
  //
  // Existing password protection preserved.
  // ===================================================

  function navigateTo(menuName) {

    if (passwordChangeRequired) {

      if (
        menuName !== "Account Security"
      ) {
        return;
      }

    } else if (!accountReady) {

      return;
    }

    if (
      menuName === "Monthly Salary" &&
      activeMenu !== "Monthly Salary"
    ) {
      setLoading(true);

      setPayroll(null);

      setPayrollAvailable(false);

      setPayrollContext(null);

      setPayrollMessage("");

      setError("");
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
  // Existing parent logout functionality preserved.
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
  // Existing mandatory and voluntary password
  // replacement behavior preserved.
  // ===================================================

  function handlePasswordChanged() {

    setPasswordStatus("signing-out");

    setVerifiedSession(null);

    setPasswordStatusError("");

    setActiveMenu(
      "Daily Lunch Selection"
    );

    setMobileMenuOpen(false);

    // Clear previous payroll information.

    setPayroll(null);

    setPayrollAvailable(false);

    setPayrollContext(null);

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
      (item) =>
        item.name === effectiveMenu
    ) || employeeMenuItems[0];

  const ActivePageIcon =
    activePage.icon;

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
          onClick={() =>
            setMobileMenuOpen(false)
          }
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
              onClick={() =>
                setMobileMenuOpen(false)
              }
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
                  (
                    accountReady ||
                    passwordChangeRequired
                  ) &&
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
                    onClick={() =>
                      navigateTo(name)
                    }
                    disabled={isDisabled}
                    aria-current={
                      isActive
                        ? "page"
                        : undefined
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

              {employeeName
                .charAt(0)
                .toUpperCase()}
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
                onClick={() =>
                  setMobileMenuOpen(true)
                }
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

                  {effectivePasswordStatus ===
                  "checking"
                    ? "Verifying Account"
                    : effectivePasswordStatus ===
                        "error"
                      ? "Account Security"
                      : effectivePasswordStatus ===
                          "signing-out"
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

                {employeeName
                  .charAt(0)
                  .toUpperCase()}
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

          {effectivePasswordStatus ===
          "signing-out" ? (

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

          ) : effectivePasswordStatus ===
            "checking" ? (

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

          ) : effectivePasswordStatus ===
            "error" ? (

            // ========================================
            // PASSWORD STATUS ERROR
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
                onPasswordChanged={
                  handlePasswordChanged
                }
              />
            </section>

          ) : accountReady &&
            effectiveMenu ===
              "Daily Lunch Selection" ? (

            // ========================================
            // SECTION 1: DAILY LUNCH SELECTION
            //
            // Existing functionality preserved.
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
            effectiveMenu ===
              "Employee Leave Request" ? (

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
            effectiveMenu ===
              "Monthly Salary" ? (

            // ========================================
            // SECTION 3: UPDATED MONTHLY SALARY
            //
            // Displays approved payroll information.
            //
            // Includes:
            // - Basic salary
            // - Completed working days
            // - Regular hours
            // - Eligible overtime hours
            // - Overtime earnings
            // - Lunch allowances
            // - Gross salary
            // - EPF / ETF
            // - Net salary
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
                      View approved basic salary,
                      regular working hours, overtime
                      earnings and statutory contributions.
                    </p>
                  </div>

                  {/* MONTH SELECTOR */}

                  <div className="flex flex-wrap items-center gap-2">

                    <CalendarDays
                      size={18}
                      className="text-[#3654FF]"
                    />

                    <input
                      type="month"
                      value={month}
                      onChange={(event) =>
                        changePayrollMonth(
                          event.target.value
                        )
                      }
                      aria-label="Select payroll month"
                      className="rounded-xl border border-slate-200 p-2 text-sm"
                    />

                    {/* NEW: REFRESH PAYSLIP */}

                    <button
                      type="button"
                      onClick={refreshPayroll}
                      disabled={payrollLoading}
                      aria-label="Refresh approved payslip"
                      className="rounded-xl border border-[#E5EAF5] p-2.5 text-[#3654FF] transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-50"
                    >

                      <RefreshCw
                        size={17}
                        className={
                          payrollLoading
                            ? "animate-spin"
                            : ""
                        }
                      />
                    </button>
                  </div>
                </div>
              </section>

              {/* ==================================== */}
              {/* PAYROLL LOADING / ERROR */}
              {/* ==================================== */}

              {payrollLoading ? (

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

                  <div>

                    <p className="font-semibold">
                      Unable to load payroll
                    </p>

                    <p className="mt-1">
                      {error}
                    </p>

                    <button
                      type="button"
                      onClick={refreshPayroll}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >

                      <RefreshCw size={14} />

                      Try Again
                    </button>
                  </div>
                </div>

              ) : !approvedPayrollAvailable ? (

                <div
                  role="status"
                  className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800"
                >

                  <AlertCircle
                    size={20}
                    className="shrink-0"
                  />

                  <div>

                    <p className="font-bold">
                      Payslip Not Available
                    </p>

                    <p className="mt-2">

                      {payrollMessage ||
                        "No approved payslip is available for this month."}
                    </p>

                    <p className="mt-2 text-xs">
                      Your salary will become available
                      after the Factory Manager generates,
                      verifies and approves the payroll.
                    </p>
                  </div>
                </div>

              ) : payroll ? (

                <>

                  {/* ================================== */}
                  {/* NEW: APPROVED PAYSLIP INFORMATION */}
                  {/* ================================== */}

                  <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">

                    <div className="flex flex-wrap items-center justify-between gap-4">

                      <div className="flex items-center gap-3">

                        <div className="rounded-xl bg-white p-3">

                          <BadgeCheck
                            size={24}
                            className="text-emerald-600"
                          />
                        </div>

                        <div>

                          <h3 className="font-bold text-emerald-800">
                            Approved Monthly Payslip
                          </h3>

                          <p className="mt-1 text-xs text-emerald-700">

                            Payroll month: {month}
                          </p>

                          <p className="mt-1 text-xs text-emerald-700">

                            Salary type:{" "}

                            {getSalaryTypeLabel(
                              payroll.payType
                            )}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-700">

                        <CheckCircle2 size={15} />

                        APPROVED
                      </span>
                    </div>
                  </section>

                  {/* ================================== */}
                  {/* UPDATED SALARY SUMMARY CARDS */}
                  {/* ================================== */}

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                    {/* BASIC SALARY / REGULAR PAY */}

                    <PayrollSummaryCard
                      icon={Wallet}
                      label={basicPayLabel}
                      value={formatMoney(
                        payroll.regularPay
                      )}
                      description={
                        isMonthlySalary
                          ? "Approved monthly basic salary"
                          : "Approved regular working earnings"
                      }
                    />

                    {/* NEW: OVERTIME EARNINGS */}

                    <PayrollSummaryCard
                      icon={Timer}
                      label="Overtime Earnings"
                      value={formatMoney(
                        payroll.overtimePay
                      )}
                      description={
                        hasNumericValue(
                          payroll.overtimeHours
                        )
                          ? `${formatHours(
                              payroll.overtimeHours
                            )} of approved overtime`
                          : "Approved overtime payment"
                      }
                      variant="overtime"
                    />

                    {/* GROSS SALARY */}

                    <PayrollSummaryCard
                      icon={Wallet}
                      label="Gross Salary"
                      value={formatMoney(
                        payroll.grossSalary
                      )}
                      description="Total approved earnings before deductions"
                    />

                    {/* NET SALARY */}

                    <PayrollSummaryCard
                      icon={Wallet}
                      label="Net Salary"
                      value={formatMoney(
                        payroll.netSalary
                      )}
                      description="Final salary after employee deductions"
                      variant="dark"
                    />
                  </div>

                  {/* ================================== */}
                  {/* NEW: MONTHLY WORKING HOURS */}
                  {/* ================================== */}

                  <section className="rounded-2xl bg-white p-6 shadow-sm">

                    <div className="mb-5 flex items-center gap-3">

                      <div className="rounded-xl bg-[#EDF1FF] p-3">

                        <Clock3
                          size={22}
                          className="text-[#3654FF]"
                        />
                      </div>

                      <div>

                        <h3 className="text-lg font-bold">
                          Monthly Working Hours
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          Regular and overtime hours
                          included in your approved salary.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                      {/* COMPLETED WORK DAYS */}

                      <div className="rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-4">

                        <CalendarCheck2
                          size={20}
                          className="text-[#3654FF]"
                        />

                        <p className="mt-3 text-xs text-slate-500">
                          Completed Work Days
                        </p>

                        <p className="mt-2 text-xl font-bold">

                          {formatWorkDays(
                            payroll.completedWorkDays
                          )}
                        </p>
                      </div>

                      {/* REGULAR WORKING HOURS */}

                      <div className="rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-4">

                        <Clock3
                          size={20}
                          className="text-[#3654FF]"
                        />

                        <p className="mt-3 text-xs text-slate-500">
                          Regular Working Hours
                        </p>

                        <p className="mt-2 text-xl font-bold">

                          {formatHours(
                            regularHours
                          )}
                        </p>
                      </div>

                      {/* ELIGIBLE OVERTIME HOURS */}

                      <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">

                        <Timer
                          size={20}
                          className="text-emerald-600"
                        />

                        <p className="mt-3 text-xs text-emerald-700">
                          Eligible Overtime Hours
                        </p>

                        <p className="mt-2 text-xl font-bold text-emerald-800">

                          {formatHours(
                            overtimeHours
                          )}
                        </p>
                      </div>

                      {/* TOTAL APPROVED HOURS */}

                      <div className="rounded-xl bg-[#EDF1FF] p-4">

                        <Clock3
                          size={20}
                          className="text-[#3654FF]"
                        />

                        <p className="mt-3 text-xs text-slate-600">
                          Total Approved Hours
                        </p>

                        <p className="mt-2 text-xl font-bold text-[#17265B]">

                          {formatHours(
                            totalWorkingHours
                          )}
                        </p>

                        <p className="mt-2 text-[11px] text-slate-500">
                          Regular hours + overtime hours
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-xs leading-5 text-slate-500">
                      These working hours are taken directly
                      from your approved monthly payroll record.
                    </p>
                  </section>

                  {/* ================================== */}
                  {/* NEW: OVERTIME PAYMENT DETAILS */}
                  {/* ================================== */}

                  <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

                    <div className="mb-5 flex items-center gap-3">

                      <div className="rounded-xl bg-emerald-50 p-3">

                        <Timer
                          size={23}
                          className="text-emerald-600"
                        />
                      </div>

                      <div>

                        <h3 className="text-lg font-bold">
                          Overtime Payment
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          Additional earnings included
                          in your approved monthly salary.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">

                      {/* APPROVED OVERTIME HOURS */}

                      <div className="rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-5">

                        <p className="text-xs text-slate-500">
                          Approved Overtime Hours
                        </p>

                        <p className="mt-2 text-2xl font-bold text-[#17265B]">

                          {formatHours(
                            payroll.overtimeHours
                          )}
                        </p>
                      </div>

                      {/* APPROVED OVERTIME PAYMENT */}

                      <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-5">

                        <p className="text-xs font-semibold text-emerald-700">
                          Total Overtime Payment
                        </p>

                        <p className="mt-2 text-2xl font-extrabold text-emerald-800">

                          {formatMoney(
                            payroll.overtimePay
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 rounded-xl bg-[#EDF1FF] p-4">

                      <div className="flex items-start gap-2">

                        <Clock3
                          size={17}
                          className="mt-0.5 shrink-0 text-[#3654FF]"
                        />

                        <div>

                          <p className="text-xs font-bold text-[#17265B]">
                            Current Overtime Policy
                          </p>

                          <p className="mt-2 text-xs leading-5 text-slate-600">
                            Under the updated payroll policy,
                            eligible overtime is calculated
                            from actual completed working time
                            after 5:00 PM in Sri Lanka local time.
                          </p>

                          <p className="mt-2 text-xs leading-5 text-slate-600">
                            When a fixed overtime hourly rate
                            is configured, the payment is
                            calculated using eligible overtime
                            hours and that hourly rate.
                          </p>

                          <p className="mt-2 text-xs leading-5 text-slate-600">
                            Previously approved payslips retain
                            their original calculated amounts.
                          </p>
                        </div>
                      </div>
                    </div>

                    {isMonthlySalary && (

                      <p className="mt-4 text-xs font-semibold leading-5 text-emerald-700">
                        Your approved overtime earnings
                        are included in your gross salary
                        together with your monthly basic salary.
                      </p>
                    )}
                  </section>

                  {/* ================================== */}
                  {/* UPDATED SALARY BREAKDOWN */}
                  {/* ================================== */}

                  <section className="rounded-2xl bg-white p-6 shadow-sm">

                    <div className="mb-5 flex items-center gap-2">

                      <Wallet
                        size={21}
                        className="text-[#3654FF]"
                      />

                      <h3 className="text-lg font-bold">
                        Salary Breakdown
                      </h3>
                    </div>

                    <div className="space-y-4 text-sm">

                      {/* ============================== */}
                      {/* EARNINGS */}
                      {/* ============================== */}

                      <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Earnings
                      </div>

                      {/* BASIC SALARY / REGULAR PAY */}

                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                        <span className="text-slate-600">
                          {basicPayLabel}
                        </span>

                        <strong className="text-right">

                          {formatMoney(
                            payroll.regularPay
                          )}
                        </strong>
                      </div>

                      {/* OVERTIME PAY */}

                      <div className="flex justify-between gap-3 rounded-xl bg-emerald-50 px-3 py-3">

                        <div>

                          <span className="font-semibold text-emerald-700">
                            Overtime Pay
                          </span>

                          <p className="mt-1 text-[11px] text-emerald-600">

                            {formatHours(
                              payroll.overtimeHours
                            )}
                          </p>
                        </div>

                        <strong className="text-right text-emerald-800">

                          {formatMoney(
                            payroll.overtimePay
                          )}
                        </strong>
                      </div>

                      {/* OTHER EARNINGS */}

                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                        <span className="text-slate-600">
                          Other Earnings
                        </span>

                        <strong className="text-right">

                          {formatMoney(
                            payroll.otherEarnings
                          )}
                        </strong>
                      </div>

                      {/* OWN-LUNCH ALLOWANCE */}

                      {hasLunchAllowance && (

                        <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                          <div>

                            <span className="text-slate-600">
                              Own-Lunch Allowance
                            </span>

                            {hasEligibleOwnLunchDays && (

                              <p className="mt-1 text-[11px] text-slate-500">

                                Eligible own-lunch days:{" "}

                                {formatWorkDays(
                                  payroll.eligibleOwnLunchDays
                                )}
                              </p>
                            )}
                          </div>

                          <strong className="text-right">

                            {formatMoney(
                              payroll.lunchAllowance
                            )}
                          </strong>
                        </div>
                      )}

                      {/* GROSS SALARY */}

                      <div className="flex justify-between gap-3 rounded-xl bg-[#F4F7FF] p-4 font-bold">

                        <span>
                          Gross Salary
                        </span>

                        <span className="text-right">

                          {formatMoney(
                            payroll.grossSalary
                          )}
                        </span>
                      </div>

                      {/* ============================== */}
                      {/* DEDUCTIONS */}
                      {/* ============================== */}

                      <div className="pt-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                        Deductions
                      </div>

                      {/* EPF / ETF ELIGIBLE EARNINGS */}

                      {hasEpfEligibleEarnings && (

                        <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                          <span className="text-slate-600">
                            EPF / ETF Eligible Earnings
                          </span>

                          <strong className="text-right">

                            {formatMoney(
                              payroll.epfEligibleEarnings
                            )}
                          </strong>
                        </div>
                      )}

                      {/* EMPLOYEE EPF */}

                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                        <span className="text-slate-600">
                          Employee EPF (8%)
                        </span>

                        <strong className="text-right text-red-600">

                          {formatMoney(
                            payroll.epfEmployee
                          )}
                        </strong>
                      </div>

                      {/* OTHER DEDUCTIONS */}

                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-3">

                        <span className="text-slate-600">
                          Other Deductions
                        </span>

                        <strong className="text-right text-red-600">

                          {formatMoney(
                            payroll.otherDeductions
                          )}
                        </strong>
                      </div>

                      {/* ============================== */}
                      {/* FINAL NET SALARY */}
                      {/* ============================== */}

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#17265B] p-5 font-bold text-white">

                        <div>

                          <span className="text-sm">
                            Net Salary
                          </span>

                          <p className="mt-1 text-[11px] font-normal text-blue-200">
                            Final approved salary
                          </p>
                        </div>

                        <span className="text-xl">

                          {formatMoney(
                            payroll.netSalary
                          )}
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

                          {formatMoney(
                            payroll.epfEmployer
                          )}
                        </p>
                      </div>

                      {/* EMPLOYER ETF */}

                      <div className="rounded-xl bg-[#EDF1FF] p-5">

                        <p className="text-xs text-slate-600">
                          Employer ETF (3%)
                        </p>

                        <p className="mt-2 text-xl font-bold">

                          {formatMoney(
                            payroll.etfEmployer
                          )}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-xs text-slate-500">
                      Employer EPF and ETF are paid
                      by the company and are not
                      deducted from your net salary.
                    </p>
                  </section>

                  {/* ================================== */}
                  {/* NEW: APPROVED PAYROLL INFORMATION */}
                  {/* ================================== */}

                  <div className="rounded-xl border border-[#DAE3FF] bg-[#EDF1FF] p-4">

                    <div className="flex items-start gap-3">

                      <ShieldCheck
                        size={19}
                        className="mt-0.5 shrink-0 text-[#3654FF]"
                      />

                      <div>

                        <p className="text-xs font-bold text-[#17265B]">
                          Approved Payroll Information
                        </p>

                        <p className="mt-2 text-xs leading-6 text-slate-600">
                          This salary record has been approved
                          by the Factory Manager. All salary,
                          overtime, allowance and deduction
                          amounts are obtained from your
                          approved payroll record.
                        </p>

                        <p className="mt-2 text-xs leading-5 text-slate-600">
                          Contact the Factory Manager if
                          you have any questions regarding
                          your working hours or salary.
                        </p>
                      </div>
                    </div>
                  </div>
                </>

              ) : null}
            </div>

          ) : accountReady &&
            effectiveMenu ===
              "Account Security" ? (

            // ========================================
            // SECTION 4: OPTIONAL ACCOUNT SECURITY
            //
            // Existing functionality preserved.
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
                onPasswordChanged={
                  handlePasswordChanged
                }
              />
            </section>

          ) : null}

        </main>
      </div>
    </div>
  );
}