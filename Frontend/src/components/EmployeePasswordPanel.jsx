import { useEffect, useRef, useState } from "react";

import {
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Loader2,
  CheckCircle2,
  RefreshCw,
  LogOut,
} from "lucide-react";

// =====================================================
// API CONFIGURATION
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
// JWT HELPER
//
// Preserve existing authentication structures.
//
// Normalize the token to prevent:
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
// CLEAR PREVIOUS AUTHENTICATION SESSION
//
// Used after a successful password change when
// no parent logout callback is available.
//
// Password changes increment password_version.
//
// A fresh login is required to obtain a new JWT.
// =====================================================

function clearAuthenticationSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);

  sessionStorage.removeItem(AUTH_STORAGE_KEY);
}

// =====================================================
// PASSWORD API HELPER
//
// Existing endpoints:
//
// GET /api/employee/password/status
//
// POST /api/employee/password/change
//
// Both endpoints require a valid employee JWT.
//
// Password status responses must not be cached.
// =====================================================

async function passwordApi(
  path,
  options = {}
) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Your login session is missing. Please log in again."
    );
  }

  const response = await fetch(
    `${API_BASE}${path}`,
    {
      ...options,

      cache: "no-store",

      headers: {
        ...options.headers,

        Authorization: `Bearer ${token}`,

        Accept: "application/json",

        ...(options.body
          ? {
              "Content-Type":
                "application/json",
            }
          : {}),
      },
    }
  );

  const data = await response
    .json()
    .catch(() => null);

  // ===================================================
  // AUTHENTICATION FAILURE
  //
  // An invalid or expired JWT does not mean that
  // a mandatory password change is required.
  // ===================================================

  if (response.status === 401) {
    const error = new Error(
      "Your login session has expired. Please log in again."
    );

    error.status = 401;

    throw error;
  }

  // ===================================================
  // AUTHORIZATION FAILURE
  //
  // Preserve the actual backend error.
  // Do not interpret every 403 response as
  // a mandatory password change requirement.
  // ===================================================

  if (response.status === 403) {
    const error = new Error(
      data?.detail ||
      data?.message ||
      "You do not have permission to access this password management operation."
    );

    error.status = 403;

    error.code = data?.error;

    throw error;
  }

  // ===================================================
  // OTHER API ERRORS
  // ===================================================

  if (!response.ok) {
    const error = new Error(
      data?.detail ||
      data?.message ||
      data?.error ||
      `Request failed (${response.status}).`
    );

    error.status = response.status;

    error.code = data?.error;

    throw error;
  }

  return data;
}

// =====================================================
// PASSWORD INPUT COMPONENT
//
// Defined outside EmployeePasswordPanel.
//
// This prevents React from recreating the input
// component whenever the parent state changes.
//
// Existing input design and password visibility
// functionality preserved.
// =====================================================

function PasswordField({
  id,
  label,
  value,
  setValue,
  visible,
  setVisible,
  autoComplete,
  disabled = false,
}) {
  return (
    <div>

      <label
        htmlFor={id}
        className="mb-2 block text-sm font-semibold text-[#17265B]"
      >
        {label}
      </label>

      <div
        className={`flex items-center overflow-hidden rounded-xl border border-[#E5EAF5] bg-white focus-within:border-[#3654FF] ${
          disabled
            ? "opacity-60"
            : ""
        }`}
      >

        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) =>
            setValue(event.target.value)
          }
          required
          disabled={disabled}
          autoComplete={autoComplete}
          className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-[#17265B] outline-none disabled:cursor-not-allowed"
        />

        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            setVisible((previous) => !previous)
          }
          aria-label={
            visible
              ? "Hide password"
              : "Show password"
          }
          aria-pressed={visible}
          className="px-4 py-3 text-slate-500 hover:text-[#3654FF] disabled:cursor-not-allowed"
        >

          {visible ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}

        </button>

      </div>

    </div>
  );
}

// =====================================================
// EMPLOYEE PASSWORD MANAGEMENT COMPONENT
//
// forceChange:
//
// TRUE:
// Parent dashboard detected a mandatory temporary
// password change requirement.
//
// FALSE:
// Employee voluntarily opened Account Security.
//
// IMPORTANT:
//
// The actual mandatory password status must be
// verified using the backend.
//
// forceChange alone must not override an authoritative
// mustChangePassword = FALSE response.
//
// onPasswordChanged:
//
// Called only after the backend confirms that the
// password was successfully updated.
//
// The parent dashboard then logs out the employee.
//
// The next login uses the new personal password
// and receives a fresh JWT.
// =====================================================

export default function EmployeePasswordPanel({
  forceChange = false,
  onPasswordChanged,
}) {

  // ===================================================
  // EXISTING PASSWORD INPUT STATES
  // ===================================================

  const [
    currentPassword,
    setCurrentPassword,
  ] = useState("");

  const [
    newPassword,
    setNewPassword,
  ] = useState("");

  const [
    confirmPassword,
    setConfirmPassword,
  ] = useState("");

  // ===================================================
  // EXISTING PASSWORD VISIBILITY STATES
  // ===================================================

  const [showCurrent, setShowCurrent] =
    useState(false);

  const [showNew, setShowNew] =
    useState(false);

  const [showConfirm, setShowConfirm] =
    useState(false);

  // ===================================================
  // PASSWORD SUBMISSION STATES
  // ===================================================

  const [saving, setSaving] =
    useState(false);

  const [passwordChanged, setPasswordChanged] =
    useState(false);

  // Prevent duplicate submissions before React
  // finishes updating the saving state.

  const submittingRef = useRef(false);

  // ===================================================
  // ACCOUNT SECURITY STATUS
  //
  // null:
  // Backend status has not been verified.
  //
  // true:
  // Mandatory password change required.
  //
  // false:
  // No mandatory password change required.
  //
  // Do not initialize this value to forceChange.
  //
  // The actual database value is authoritative.
  // ===================================================

  const [
    mustChangePassword,
    setMustChangePassword,
  ] = useState(null);

  const [
    loadingStatus,
    setLoadingStatus,
  ] = useState(true);

  const [
    statusVerified,
    setStatusVerified,
  ] = useState(false);

  const [
    statusError,
    setStatusError,
  ] = useState("");

  const [
    sessionExpired,
    setSessionExpired,
  ] = useState(false);

  // ===================================================
  // PASSWORD STATUS RETRY
  // ===================================================

  const [
    statusRefresh,
    setStatusRefresh,
  ] = useState(0);

  // ===================================================
  // EXISTING MESSAGE STATES
  // ===================================================

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // ===================================================
  // CURRENT AUTHENTICATION SESSION
  // ===================================================

  const sessionToken = getToken();

  // ===================================================
  // VERIFIED AUTHENTICATION SESSION
  // ===================================================

  const [
    verifiedToken,
    setVerifiedToken,
  ] = useState(null);

  const accountStatusReady =
    statusVerified &&
    Boolean(sessionToken) &&
    verifiedToken === sessionToken &&
    typeof mustChangePassword === "boolean";

  // ===================================================
  // CHECK ACCOUNT SECURITY STATUS
  //
  // GET /api/employee/password/status
  //
  // Expected response:
  //
  // {
  //   "employeeId": 12,
  //   "mustChangePassword": false,
  //   "passwordVersion": 1
  // }
  //
  // Only explicit TRUE activates the mandatory warning.
  //
  // Explicit FALSE must remain FALSE.
  //
  // Missing or invalid values must not be silently
  // converted into TRUE or FALSE.
  // ===================================================

  useEffect(() => {
    if (passwordChanged) {
      return;
    }

    const controller = new AbortController();

    async function loadStatus() {

      setLoadingStatus(true);

      setStatusVerified(false);

      setVerifiedToken(null);

      setMustChangePassword(null);

      setStatusError("");

      setSessionExpired(false);

      if (!sessionToken) {
        if (!controller.signal.aborted) {
          setStatusError(
            "Your login session is missing. Please log in again."
          );

          setSessionExpired(true);

          setLoadingStatus(false);
        }

        return;
      }

      try {

        const data = await passwordApi(
          "/api/employee/password/status",
          {
            method: "GET",

            signal: controller.signal,
          }
        );

        // =============================================
        // IGNORE CANCELLED OR OUTDATED RESPONSES
        // =============================================

        if (
          controller.signal.aborted ||
          getToken() !== sessionToken
        ) {
          return;
        }

        // =============================================
        // VALIDATE ACTUAL BACKEND STATUS
        //
        // Incorrect:
        //
        // Boolean(data?.mustChangePassword)
        //
        // Correct:
        //
        // Require an actual Boolean value.
        // =============================================

        if (
          typeof data?.mustChangePassword !==
          "boolean"
        ) {
          throw new Error(
            "Invalid password status response from the server."
          );
        }

        // =============================================
        // PRESERVE THE ACTUAL BOOLEAN VALUE
        //
        // true  = mandatory password change.
        //
        // false = optional password change.
        //
        // Never replace FALSE with TRUE.
        // =============================================

        setMustChangePassword(
          data.mustChangePassword
        );

        setVerifiedToken(sessionToken);

        setStatusVerified(true);

        setStatusError("");

      } catch (err) {

        if (
          controller.signal.aborted ||
          err?.name === "AbortError" ||
          getToken() !== sessionToken
        ) {
          return;
        }

        setMustChangePassword(null);

        setStatusVerified(false);

        setVerifiedToken(null);

        setStatusError(
          err?.message ||
          "Unable to check account security status."
        );

        if (err?.status === 401) {
          setSessionExpired(true);
        }

      } finally {

        if (!controller.signal.aborted) {
          setLoadingStatus(false);
        }
      }
    }

    loadStatus();

    return () => {
      controller.abort();
    };

  }, [
    sessionToken,
    forceChange,
    statusRefresh,
    passwordChanged,
  ]);

  // ===================================================
  // RETRY PASSWORD STATUS VERIFICATION
  // ===================================================

  function retryPasswordStatus() {
    if (saving || passwordChanged) {
      return;
    }

    setError("");

    setStatusError("");

    setLoadingStatus(true);

    setStatusVerified(false);

    setVerifiedToken(null);

    setMustChangePassword(null);

    setStatusRefresh(
      (previous) => previous + 1
    );
  }

  // ===================================================
  // EXISTING PASSWORD VALIDATION
  //
  // Minimum length: 12 characters.
  //
  // Maximum length: 72 UTF-8 bytes.
  //
  // New password must differ from current password.
  //
  // Confirmation must match the new password.
  //
  // Backend additionally validates the restriction
  // against including the employee email username.
  // ===================================================

  const passwordByteLength =
    new TextEncoder()
      .encode(newPassword)
      .length;

  const passwordValid =
    newPassword.length >= 12 &&
    passwordByteLength <= 72;

  const passwordsMatch =
    newPassword.length > 0 &&
    newPassword === confirmPassword;

  // ===================================================
  // MANDATORY PASSWORD CHANGE STATUS
  //
  // Show the warning only after successful backend
  // verification of an explicit TRUE value.
  //
  // Do not show the warning while loading, after
  // successful password changes or on API failures.
  // ===================================================

  const mandatoryPasswordChange =
    !loadingStatus &&
    accountStatusReady &&
    mustChangePassword === true &&
    !passwordChanged;

  const optionalPasswordChange =
    !loadingStatus &&
    accountStatusReady &&
    mustChangePassword === false &&
    !passwordChanged;

  // ===================================================
  // DISABLE PASSWORD INPUTS WHEN NECESSARY
  // ===================================================

  const formDisabled =
    loadingStatus ||
    !accountStatusReady ||
    saving ||
    passwordChanged ||
    sessionExpired;

  // ===================================================
  // CLEAR SENSITIVE PASSWORD INPUTS
  // ===================================================

  function clearPasswordInputs() {
    setCurrentPassword("");

    setNewPassword("");

    setConfirmPassword("");

    setShowCurrent(false);

    setShowNew(false);

    setShowConfirm(false);
  }

  // ===================================================
  // COMPLETE PASSWORD CHANGE AND RETURN TO LOGIN
  //
  // EmployeePasswordService increments password_version.
  //
  // The previous JWT must be discarded.
  //
  // Existing parent callback is preserved.
  // ===================================================

  function finishPasswordChange() {
    clearAuthenticationSession();

    if (
      typeof onPasswordChanged === "function"
    ) {
      onPasswordChanged();

      return;
    }

    // Fallback if the component is used independently.

    window.location.assign("/login");
  }

  // ===================================================
  // SUBMIT PASSWORD CHANGE
  //
  // Supports:
  //
  // 1. Mandatory first-login password replacement.
  //
  // 2. Voluntary password changes through Security.
  //
  // Both operations use the existing endpoint:
  //
  // POST /api/employee/password/change
  // ===================================================

  async function handleSubmit(event) {
    event.preventDefault();

    // =================================================
    // PREVENT DUPLICATE SUBMISSIONS
    // =================================================

    if (
      submittingRef.current ||
      saving ||
      passwordChanged
    ) {
      return;
    }

    setError("");

    setSuccess("");

    // =================================================
    // REQUIRE VERIFIED ACCOUNT STATUS
    // =================================================

    if (
      loadingStatus ||
      !accountStatusReady
    ) {
      setError(
        "Please verify your account security status before changing your password."
      );

      return;
    }

    // =================================================
    // VERIFY CURRENT LOGIN SESSION
    // =================================================

    if (
      !sessionToken ||
      getToken() !== sessionToken
    ) {
      setError(
        "Your login session has changed. Please log in again."
      );

      setSessionExpired(true);

      return;
    }

    // =================================================
    // VALIDATE CURRENT PASSWORD
    // =================================================

    if (!currentPassword) {
      setError(
        "Enter your current password."
      );

      return;
    }

    // =================================================
    // VALIDATE NEW PASSWORD
    // =================================================

    if (!passwordValid) {
      setError(
        "Use at least 12 characters and at most 72 UTF-8 bytes."
      );

      return;
    }

    // =================================================
    // PREVENT CURRENT PASSWORD REUSE
    // =================================================

    if (
      currentPassword === newPassword
    ) {
      setError(
        "New password must be different from your current password."
      );

      return;
    }

    // =================================================
    // VALIDATE PASSWORD CONFIRMATION
    // =================================================

    if (!passwordsMatch) {
      setError(
        "New password and confirmation do not match."
      );

      return;
    }

    // =================================================
    // START PASSWORD CHANGE
    // =================================================

    submittingRef.current = true;

    setSaving(true);

    try {

      const data = await passwordApi(
        "/api/employee/password/change",
        {
          method: "POST",

          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        }
      );

      // Do not apply the response to a different session.

      if (getToken() !== sessionToken) {
        clearPasswordInputs();

        return;
      }

      // =============================================
      // VERIFY SUCCESSFUL BACKEND PASSWORD CHANGE
      //
      // Expected response:
      //
      // {
      //   "success": true,
      //   "employeeId": 12,
      //   "mustChangePassword": false,
      //   "passwordVersion": 2,
      //   "message": "Password changed successfully..."
      // }
      //
      // Do not assume every HTTP 200 response
      // represents a successful password change.
      // =============================================

      if (
        data?.success !== true ||
        data?.mustChangePassword !== false
      ) {
        clearPasswordInputs();

        setStatusVerified(false);

        setVerifiedToken(null);

        setMustChangePassword(null);

        setSessionExpired(true);

        setStatusError(
          "The server could not confirm the completed password change. Please log in again to verify your account."
        );

        return;
      }

      // =============================================
      // SUCCESSFUL PASSWORD CHANGE
      //
      // Backend has confirmed:
      //
      // must_change_password = FALSE
      //
      // Password version has been incremented by
      // EmployeePasswordService.
      // =============================================

      clearPasswordInputs();

      setMustChangePassword(false);

      setPasswordChanged(true);

      setStatusVerified(false);

      setVerifiedToken(null);

      setStatusError("");

      setError("");

      setSuccess(
        data?.message ||
        "Password changed successfully. Please log in again using your new password."
      );

    } catch (err) {

      // =============================================
      // PASSWORD CHANGE FAILURE
      //
      // Do not clear the mandatory password flag.
      //
      // Do not report a successful password change.
      //
      // Do not automatically force another mandatory
      // password change due to an API error.
      // =============================================

      if (getToken() !== sessionToken) {
        clearPasswordInputs();

        return;
      }

      setError(
        err?.message ||
        "Unable to change password."
      );

      if (err?.status === 401) {
        setSessionExpired(true);

        setStatusVerified(false);

        setVerifiedToken(null);

        clearPasswordInputs();

      } else if (
        !err?.status ||
        err.status >= 500
      ) {

        // The server might have completed the password
        // update even if the response was interrupted.
        // Require a fresh login rather than retrying
        // with a potentially invalid old JWT.

        setSessionExpired(true);

        setStatusVerified(false);

        setVerifiedToken(null);

        setMustChangePassword(null);

        clearPasswordInputs();

        setStatusError(
          "The password change result could not be verified. Please log in again before retrying."
        );
      }

    } finally {

      submittingRef.current = false;

      setSaving(false);
    }
  }

  // ===================================================
  // LOGOUT AFTER CONFIRMED PASSWORD CHANGE
  //
  // This runs only after successful backend
  // confirmation and after the sensitive input
  // values have been cleared.
  //
  // A fresh employee login will retrieve the actual
  // mustChangePassword = FALSE value.
  // ===================================================

  const logoutCompletedRef = useRef(false);

  useEffect(() => {
    if (
      !passwordChanged ||
      logoutCompletedRef.current
    ) {
      return;
    }

    logoutCompletedRef.current = true;

    clearAuthenticationSession();

    if (
      typeof onPasswordChanged === "function"
    ) {
      onPasswordChanged();

      return;
    }

    window.location.assign("/login");

  }, [
    passwordChanged,
    onPasswordChanged,
  ]);

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <section className="mx-auto max-w-2xl">

      <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm sm:p-7">

        {/* ========================================== */}
        {/* EXISTING PASSWORD FORM HEADER */}
        {/* ========================================== */}

        <div className="mb-6 flex items-center gap-3">

          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">

            <LockKeyhole size={24} />

          </div>

          <div>

            <h2 className="text-xl font-bold text-[#17265B]">
              Change Password
            </h2>

            <p className="mt-1 text-sm text-slate-500">

              {mandatoryPasswordChange
                ? "Replace your temporary password."
                : "Protect your employee account."}

            </p>

          </div>

        </div>

        {/* ========================================== */}
        {/* CHECKING ACCOUNT SECURITY STATUS */}
        {/* ========================================== */}

        {loadingStatus && !passwordChanged && (

          <p className="mb-4 flex items-center gap-2 text-sm text-slate-500">

            <Loader2
              size={16}
              className="animate-spin"
            />

            Checking password status...

          </p>

        )}

        {/* ========================================== */}
        {/* ACCOUNT STATUS VERIFICATION ERROR */}
        {/* ========================================== */}

        {statusError && !passwordChanged && (

          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >

            <div className="flex items-start gap-2">

              <AlertCircle
                size={18}
                className="shrink-0"
              />

              <div>

                <p className="font-bold">
                  Account Verification Failed
                </p>

                <p className="mt-2">
                  {statusError}
                </p>

              </div>

            </div>

            <div className="mt-4 flex flex-wrap gap-2">

              {!sessionExpired && (

                <button
                  type="button"
                  onClick={retryPasswordStatus}
                  disabled={loadingStatus || saving}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >

                  <RefreshCw
                    size={15}
                    className={
                      loadingStatus
                        ? "animate-spin"
                        : ""
                    }
                  />

                  Retry Verification

                </button>

              )}

              {sessionExpired && (

                <button
                  type="button"
                  onClick={finishPasswordChange}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                >

                  <LogOut size={15} />

                  Back to Login

                </button>

              )}

            </div>

          </div>

        )}

        {/* ========================================== */}
        {/* MANDATORY PASSWORD CHANGE WARNING */}
        {/*                                            */}
        {/* Display ONLY when the backend returns TRUE */}
        {/* ========================================== */}

        {mandatoryPasswordChange && (

          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">

            <strong>
              Password change required.
            </strong>

            <p className="mt-2">
              You are using a temporary password.
              Please create your personal password
              before continuing to the employee
              dashboard.
            </p>

          </div>

        )}

        {/* ========================================== */}
        {/* OPTIONAL PASSWORD CHANGE STATUS */}
        {/*                                            */}
        {/* Display when the backend returns FALSE.    */}
        {/*                                            */}
        {/* No mandatory password warning is shown.    */}
        {/* ========================================== */}

        {optionalPasswordChange && (

          <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">

            <CheckCircle2
              size={20}
              className="shrink-0 text-emerald-600"
            />

            <div>

              <strong>
                No mandatory password change required.
              </strong>

              <p className="mt-2">
                Your personal password is configured.
                You can voluntarily change your
                password whenever needed.
              </p>

            </div>

          </div>

        )}

        {/* ========================================== */}
        {/* EXISTING ERROR MESSAGE */}
        {/* ========================================== */}

        {error && (

          <div
            role="alert"
            className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >

            <div className="flex items-start gap-2">

              <AlertCircle
                size={18}
                className="shrink-0"
              />

              <span>{error}</span>

            </div>

            {sessionExpired && !statusError && (

              <button
                type="button"
                onClick={finishPasswordChange}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
              >

                <LogOut size={15} />

                Back to Login

              </button>

            )}

          </div>

        )}

        {/* ========================================== */}
        {/* EXISTING SUCCESS MESSAGE */}
        {/* ========================================== */}

        {success && (

          <div
            role="status"
            className="mb-5 flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700"
          >

            <CheckCircle2
              size={18}
              className="shrink-0"
            />

            {success}

          </div>

        )}

        {/* ========================================== */}
        {/* PASSWORD CHANGE COMPLETED */}
        {/* ========================================== */}

        {passwordChanged ? (

          <div className="space-y-4">

            <p className="text-sm text-slate-500">
              Your password has been changed
              successfully. Please log in again
              using your new personal password.
            </p>

            <button
              type="button"
              onClick={finishPasswordChange}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#2845E5]"
            >

              <LogOut size={18} />

              Back to Login

            </button>

          </div>

        ) : (

          // ==========================================
          // EXISTING PASSWORD CHANGE FORM
          //
          // Available for both mandatory and
          // voluntary password changes.
          // ==========================================

          <form
            onSubmit={handleSubmit}
            className="space-y-5"
          >

            {/* CURRENT PASSWORD */}

            <PasswordField
              id="employee-current-password"
              label="Current Password"
              value={currentPassword}
              setValue={setCurrentPassword}
              visible={showCurrent}
              setVisible={setShowCurrent}
              autoComplete="current-password"
              disabled={formDisabled}
            />

            {/* NEW PASSWORD */}

            <PasswordField
              id="employee-new-password"
              label="New Password"
              value={newPassword}
              setValue={setNewPassword}
              visible={showNew}
              setVisible={setShowNew}
              autoComplete="new-password"
              disabled={formDisabled}
            />

            {/* PASSWORD CONFIRMATION */}

            <div>

              <PasswordField
                id="employee-confirm-password"
                label="Confirm New Password"
                value={confirmPassword}
                setValue={setConfirmPassword}
                visible={showConfirm}
                setVisible={setShowConfirm}
                autoComplete="new-password"
                disabled={formDisabled}
              />

              {confirmPassword && (

                <p
                  className={`mt-2 text-xs ${
                    passwordsMatch
                      ? "text-emerald-600"
                      : "text-red-600"
                  }`}
                >

                  {passwordsMatch
                    ? "Passwords match."
                    : "Passwords do not match."}

                </p>

              )}

            </div>

            {/* ====================================== */}
            {/* EXISTING PASSWORD REQUIREMENTS */}
            {/* ====================================== */}

            <div className="rounded-xl bg-[#EDF1FF] p-4 text-xs leading-6 text-[#526589]">

              <div className="mb-2 flex items-center gap-2 font-bold text-[#17265B]">

                <ShieldCheck size={17} />

                Password Requirements

              </div>

              Use at least 12 characters and at most
              72 UTF-8 bytes. Longer passphrases are
              recommended. Do not reuse your current
              password or include your email username.

            </div>

            {/* ====================================== */}
            {/* EXISTING SUBMIT BUTTON */}
            {/* ====================================== */}

            <button
              type="submit"
              disabled={
                formDisabled ||
                !currentPassword ||
                !passwordValid ||
                !passwordsMatch ||
                currentPassword === newPassword
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#2845E5] disabled:cursor-not-allowed disabled:opacity-50"
            >

              {saving || loadingStatus ? (

                <Loader2
                  size={18}
                  className="animate-spin"
                />

              ) : (

                <LockKeyhole size={18} />

              )}

              {saving
                ? "Changing Password..."
                : loadingStatus
                ? "Verifying Account..."
                : "Change Password"}

            </button>

          </form>

        )}

      </div>

    </section>
  );
}