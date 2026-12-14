import { useRef, useState } from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  IceCreamCone,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  UserPlus,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

// =====================================================
// DASHBOARD ROUTES FOR EACH ACCOUNT ROLE
//
// All existing dashboard routes preserved.
// =====================================================

const dashboardByRole = {
  ADMIN: "/admin",

  FACTORY_MANAGER: "/factory-manager",

  SALES_MANAGER: "/sales/dashboard",

  OUTLET_MANAGER: "/outlet/dashboard",

  DELIVERY_PERSON: "/delivery/select-vehicle",

  WHOLESALE: "/wholesale/dashboard",

  EMPLOYEE: "/employee/dashboard",
};

// =====================================================
// MANDATORY EMPLOYEE PASSWORD CHANGE ROUTE
//
// Used only when the authenticated employee has
// an explicitly confirmed mandatory password
// change requirement.
//
// Existing route preserved.
// =====================================================

const EMPLOYEE_PASSWORD_CHANGE_ROUTE =
  "/employee/change-password";

// =====================================================
// ROLE NORMALIZATION
//
// Supports:
//
// EMPLOYEE
// employee
// ROLE_EMPLOYEE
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
// RESOLVE AUTHENTICATED USER
//
// Existing supported response structures:
//
// 1. { token, user }
//
// 2. { data: { token, user } }
//
// 3. { token, role, fullName }
//
// 4. User object directly.
//
// The backend AuthResponse normally returns:
//
// {
//   token: "...",
//   tokenType: "Bearer",
//   user: {
//     id: 15,
//     employeeId: 12,
//     fullName: "...",
//     role: "EMPLOYEE",
//     enabled: true,
//     mustChangePassword: false
//   }
// }
// =====================================================

function getAuthenticatedUser(result) {
  if (result?.user?.role) {
    return result.user;
  }

  if (result?.data?.user?.role) {
    return result.data.user;
  }

  if (result?.role) {
    return result;
  }

  if (result?.data?.role) {
    return result.data;
  }

  return (
    result?.user ??
    result?.data ??
    result
  );
}

// =====================================================
// RESOLVE BOOLEAN PASSWORD STATUS
//
// Only genuine Boolean values are accepted.
//
// true:
// Mandatory password change required.
//
// false:
// No mandatory password change required.
//
// null:
// Password status could not be determined.
//
// Do not use Boolean(value), because:
//
// Boolean("false") === true
//
// Do not use value || true, because:
//
// false || true === true
// =====================================================

function readBooleanPasswordStatus(value) {
  if (typeof value === "boolean") {
    return value;
  }

  return null;
}

// =====================================================
// READ ACTUAL PASSWORD CHANGE REQUIREMENT
//
// IMPORTANT CORRECTION:
//
// The authenticated user object is checked before
// any flattened or compatibility response fields.
//
// The backend AuthDtos.UserResponse contains:
//
// user.mustChangePassword
//
// An explicit FALSE in the authenticated user object
// must not be overridden by a stale top-level TRUE.
//
// If authoritative user fields conflict, return null.
//
// EmployeeDashboard independently checks:
//
// GET /api/employee/password/status
//
// before displaying protected employee services.
// =====================================================

function getMustChangePassword(
  result,
  authenticatedUser
) {
  // ===================================================
  // PRIMARY PASSWORD STATUS
  //
  // Prefer the actual authenticated user returned
  // by the existing AuthContext.
  // ===================================================

  const primaryStatus =
    readBooleanPasswordStatus(
      authenticatedUser?.mustChangePassword
    );

  const primarySnakeCaseStatus =
    readBooleanPasswordStatus(
      authenticatedUser?.must_change_password
    );

  // ===================================================
  // CHECK CONFLICTING USER STATUS FIELDS
  //
  // Do not force a password change when conflicting
  // information exists.
  //
  // EmployeeDashboard will independently verify
  // the actual PostgreSQL status.
  // ===================================================

  if (
    primaryStatus !== null &&
    primarySnakeCaseStatus !== null &&
    primaryStatus !== primarySnakeCaseStatus
  ) {
    return null;
  }

  // ===================================================
  // PRESERVE THE AUTHENTICATED USER BOOLEAN
  //
  // Explicit FALSE must remain FALSE.
  // ===================================================

  if (primaryStatus !== null) {
    return primaryStatus;
  }

  if (primarySnakeCaseStatus !== null) {
    return primarySnakeCaseStatus;
  }

  // ===================================================
  // EXISTING COMPATIBILITY RESPONSE STRUCTURES
  //
  // Supports flattened and nested AuthContext
  // response formats.
  //
  // These values are used only when the primary
  // authenticated user does not contain a valid
  // password change flag.
  // ===================================================

  const candidates = [
    result?.user?.mustChangePassword,

    result?.data?.user?.mustChangePassword,

    result?.user?.must_change_password,

    result?.data?.user?.must_change_password,

    result?.mustChangePassword,

    result?.data?.mustChangePassword,

    result?.must_change_password,

    result?.data?.must_change_password,
  ];

  const validStatuses = candidates.filter(
    (value) => typeof value === "boolean"
  );

  // ===================================================
  // MISSING PASSWORD STATUS
  //
  // Do not assume TRUE.
  // Do not assume FALSE.
  //
  // EmployeeDashboard will verify the current
  // password status through its existing API.
  // ===================================================

  if (validStatuses.length === 0) {
    return null;
  }

  // ===================================================
  // CONFLICTING PASSWORD STATUS
  //
  // Do not redirect using uncertain information.
  // ===================================================

  const hasRequiredStatus =
    validStatuses.includes(true);

  const hasOptionalStatus =
    validStatuses.includes(false);

  if (
    hasRequiredStatus &&
    hasOptionalStatus
  ) {
    return null;
  }

  // ===================================================
  // RETURN VERIFIED BOOLEAN
  // ===================================================

  return validStatuses[0];
}

// =====================================================
// LOGIN PAGE
// =====================================================

export default function Login() {

  const navigate = useNavigate();

  // ===================================================
  // EXISTING AUTHCONTEXT LOGIN
  //
  // AuthContext remains responsible for:
  //
  // - Authenticating user credentials.
  // - Receiving the backend JWT.
  // - Saving authentication information.
  // - Updating the authenticated user state.
  //
  // Existing login() invocation preserved.
  // ===================================================

  const { login } = useAuth();

  // ===================================================
  // EXISTING LOGIN FORM STATES
  // ===================================================

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  // ===================================================
  // PREVENT DUPLICATE LOGIN SUBMISSIONS
  //
  // Prevent multiple simultaneous login requests
  // before React updates the loading state.
  // ===================================================

  const submittingRef = useRef(false);

  // ===================================================
  // LOGIN FORM SUBMISSION
  //
  // Existing role-based redirection preserved.
  //
  // Employee password status is resolved separately
  // without incorrectly overriding FALSE values.
  // ===================================================

  const handleSubmit = async (event) => {

    event.preventDefault();

    if (
      loading ||
      submittingRef.current
    ) {
      return;
    }

    setError("");

    // ===============================================
    // NORMALIZE EMAIL
    //
    // Existing functionality preserved.
    // ===============================================

    const normalizedEmail = email
      .trim()
      .toLowerCase();

    if (!normalizedEmail) {

      setError(
        "Please enter your email address."
      );

      return;
    }

    if (!password) {

      setError(
        "Please enter your password."
      );

      return;
    }

    submittingRef.current = true;

    setLoading(true);

    try {

      // ============================================
      // AUTHENTICATE THROUGH EXISTING AUTHCONTEXT
      //
      // AuthContext must replace previous JWT and
      // user information with the new login response.
      //
      // No direct authentication storage changes
      // are performed in this Login component.
      // ============================================

      const result = await login(
        normalizedEmail,
        password
      );

      // ============================================
      // RESOLVE AUTHENTICATED USER
      // ============================================

      const authenticatedUser =
        getAuthenticatedUser(result);

      // ============================================
      // VALIDATE USER ROLE
      // ============================================

      if (!authenticatedUser?.role) {

        throw new Error(
          "Login succeeded, but the account role was not returned."
        );
      }

      // ============================================
      // NORMALIZE USER ROLE
      // ============================================

      const role = normalizeRole(
        authenticatedUser.role
      );

      // ============================================
      // VALIDATE DASHBOARD ROUTE
      // ============================================

      const destination =
        dashboardByRole[role];

      if (
        !Object.prototype.hasOwnProperty.call(
          dashboardByRole,
          role
        ) ||
        !destination
      ) {

        throw new Error(
          `No dashboard has been configured for the ${role} role.`
        );
      }

      // ============================================
      // EXISTING DELIVERY PERSON HANDLING
      //
      // Clear previously selected delivery shift
      // whenever a Delivery Person logs in.
      //
      // Existing functionality preserved.
      // ============================================

      if (role === "DELIVERY_PERSON") {

        sessionStorage.removeItem(
          "seventeen_delivery_shift"
        );
      }

      // ============================================
      // CLEAR PASSWORD FROM REACT STATE
      //
      // Authentication has completed successfully.
      //
      // Do not retain the submitted password.
      // ============================================

      setPassword("");

      setShowPassword(false);

      // ============================================
      // EMPLOYEE PASSWORD CHANGE REQUIREMENT
      //
      // Applies ONLY to EMPLOYEE.
      //
      // Other user roles continue to their existing
      // dashboard routes without changes.
      // ============================================

      if (role === "EMPLOYEE") {

        const mustChangePassword =
          getMustChangePassword(
            result,
            authenticatedUser
          );

        // ==========================================
        // MANDATORY TEMPORARY PASSWORD CHANGE
        //
        // Only redirect to the mandatory password
        // change page when the resolved backend
        // password status explicitly equals TRUE.
        //
        // The password change page must independently
        // verify the current backend status.
        //
        // Do not determine the requirement solely
        // from the employee role.
        // ==========================================

        if (mustChangePassword === true) {

          navigate(
            EMPLOYEE_PASSWORD_CHANGE_ROUTE,
            {
              replace: true,
            }
          );

          return;
        }

        // ==========================================
        // NORMAL EMPLOYEE DASHBOARD
        //
        // mustChangePassword === false:
        //
        // The employee has no mandatory password
        // change requirement.
        //
        // The normal dashboard must open.
        //
        // Account Security remains available for
        // voluntary password changes.
        //
        // mustChangePassword === null:
        //
        // Login did not provide a reliable password
        // change status.
        //
        // EmployeeDashboard performs an independent
        // backend verification before displaying
        // protected employee functionality.
        //
        // MandatoryPasswordChangeFilter continues
        // enforcing the actual database requirement.
        // ==========================================

        navigate(
          dashboardByRole.EMPLOYEE,
          {
            replace: true,
          }
        );

        return;
      }

      // ============================================
      // EXISTING OTHER ROLE REDIRECTS
      //
      // ADMIN
      // FACTORY_MANAGER
      // SALES_MANAGER
      // OUTLET_MANAGER
      // DELIVERY_PERSON
      // WHOLESALE
      //
      // All existing destination routes preserved.
      // ============================================

      navigate(destination, {
        replace: true,
      });

    } catch (err) {

      // ============================================
      // EXISTING LOGIN ERROR HANDLING
      //
      // Do not log passwords, JWT tokens or the
      // complete authentication response.
      // ============================================

      console.error(
        "Login failed:",
        err?.message || "Authentication error"
      );

      setError(
        err?.message ||
        "Unable to sign in. Please check your credentials."
      );

    } finally {

      submittingRef.current = false;

      setLoading(false);
    }
  };

  // =====================================================
  // EXISTING LOGIN UI
  //
  // Branding, layout, colours, wholesale registration,
  // form styling and navigation preserved.
  // =====================================================

  return (
    <main className="min-h-screen bg-[#FFF9F3] px-4 py-12 sm:px-6 lg:py-20">

      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-[32px] bg-white shadow-xl lg:grid-cols-2">

        {/* ====================================== */}
        {/* LEFT SIDE */}
        {/* EXISTING FUNCTIONALITY PRESERVED */}
        {/* ====================================== */}

        <section className="relative flex flex-col justify-between overflow-hidden bg-[#3654FF] px-8 py-12 text-white sm:px-12 lg:min-h-[680px]">

          {/* ==================================== */}
          {/* BRAND */}
          {/* ==================================== */}

          <div className="relative z-10">

            <Link
              to="/"
              className="inline-flex items-center gap-3"
            >

              <div className="rounded-2xl bg-white/15 p-3">

                <IceCreamCone size={32} />

              </div>

              <div>

                <h2 className="text-xl font-bold">
                  Sathutu Sina
                </h2>

                <p className="text-sm text-blue-100">
                  Dairies
                </p>

              </div>

            </Link>

          </div>

          {/* ==================================== */}
          {/* WELCOME SECTION */}
          {/* ==================================== */}

          <div className="relative z-10 my-16">

            <span className="rounded-full border border-white/30 bg-white/10 px-4 py-2 text-sm">

              Welcome Back!

            </span>

            <h1 className="mt-8 font-serif text-4xl font-bold leading-tight sm:text-5xl">

              Your Sweet
              <br />
              Journey Starts
              <br />
              Here.

            </h1>

            <p className="mt-6 max-w-md text-lg leading-8 text-blue-100">

              Sign in to manage your ice cream orders,
              explore our delicious flavours, and stay
              connected with Sathutu Sina Dairies.

            </p>

            <div className="mt-10 flex items-center gap-3">

              <ShieldCheck size={22} />

              <span className="text-sm text-blue-100">
                Secure account access
              </span>

            </div>

          </div>

          {/* ==================================== */}
          {/* COPYRIGHT */}
          {/* ==================================== */}

          <p className="relative z-10 text-sm text-blue-100">

            © {new Date().getFullYear()} Sathutu Sina Dairies

          </p>

          {/* ==================================== */}
          {/* BACKGROUND DECORATIONS */}
          {/* ==================================== */}

          <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-white/10" />

          <div className="pointer-events-none absolute right-12 top-20 h-32 w-32 rounded-full bg-white/10" />

        </section>

        {/* ====================================== */}
        {/* RIGHT SIDE */}
        {/* EXISTING FUNCTIONALITY PRESERVED */}
        {/* ====================================== */}

        <section className="flex items-center px-7 py-12 sm:px-12 lg:px-16">

          <div className="w-full">

            {/* ================================== */}
            {/* HEADING */}
            {/* ================================== */}

            <div className="mb-10">

              <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#3654FF]">
                Account Login
              </p>

              <h2 className="font-serif text-4xl font-bold text-[#17265B]">
                Sign In
              </h2>

              <p className="mt-4 text-gray-500">
                Enter your account details to continue.
              </p>

            </div>

            {/* ================================== */}
            {/* ERROR MESSAGE */}
            {/* ================================== */}

            {error && (

              <div
                role="alert"
                className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >

                {error}

              </div>

            )}

            {/* ================================== */}
            {/* LOGIN FORM */}
            {/* ================================== */}

            <form
              onSubmit={handleSubmit}
              className="space-y-6"
            >

              {/* ================================ */}
              {/* EMAIL */}
              {/* ================================ */}

              <div>

                <label
                  htmlFor="login-email"
                  className="mb-2 block text-sm font-semibold text-[#17265B]"
                >
                  Email Address
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-gray-200 px-4 focus-within:border-[#3654FF]">

                  <Mail
                    size={20}
                    className="text-gray-400"
                  />

                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    placeholder="Enter your email"
                    disabled={loading}
                    className="w-full bg-transparent py-4 outline-none disabled:opacity-60"
                  />

                </div>

              </div>

              {/* ================================ */}
              {/* PASSWORD */}
              {/* ================================ */}

              <div>

                <label
                  htmlFor="login-password"
                  className="mb-2 block text-sm font-semibold text-[#17265B]"
                >
                  Password
                </label>

                <div className="flex items-center gap-3 rounded-xl border border-gray-200 px-4 focus-within:border-[#3654FF]">

                  <Lock
                    size={20}
                    className="text-gray-400"
                  />

                  <input
                    id="login-password"
                    type={
                      showPassword
                        ? "text"
                        : "password"
                    }
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) =>
                      setPassword(
                        event.target.value
                      )
                    }
                    placeholder="Enter your password"
                    disabled={loading}
                    className="w-full bg-transparent py-4 outline-none disabled:opacity-60"
                  />

                  {/* PASSWORD VISIBILITY TOGGLE */}

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="text-gray-400 hover:text-[#3654FF]"
                  >

                    {showPassword ? (

                      <EyeOff size={20} />

                    ) : (

                      <Eye size={20} />

                    )}

                  </button>

                </div>

              </div>

              {/* ================================ */}
              {/* SUBMIT BUTTON */}
              {/* ================================ */}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-full bg-[#3654FF] px-6 py-4 font-semibold text-white transition hover:bg-[#233BC8] disabled:cursor-not-allowed disabled:opacity-60"
              >

                {loading ? (

                  <>

                    <LoaderCircle
                      size={20}
                      className="animate-spin"
                    />

                    Signing In...

                  </>

                ) : (

                  <>

                    Sign In

                    <ArrowRight size={20} />

                  </>

                )}

              </button>

            </form>

            {/* ================================== */}
            {/* WHOLESALE REGISTRATION */}
            {/* EXISTING FUNCTIONALITY PRESERVED */}
            {/* ================================== */}

            <div className="mt-10 border-t border-gray-100 pt-8">

              <p className="text-center text-gray-500">

                Want to become a wholesale customer?

              </p>

              <Link
                to="/wholesale/register"
                className="flex w-full items-center justify-center gap-3 rounded-full border-2 border-[#3654FF] px-6 py-4 text-lg font-bold text-[#3654FF] transition hover:bg-blue-50"
              >

                <UserPlus size={22} />

                Create Wholesale Account

              </Link>

              <p className="mt-6 text-center text-sm text-gray-400">

                Staff and managers can sign in using
                their assigned accounts.

              </p>

            </div>

            {/* ================================== */}
            {/* BACK TO HOME */}
            {/* ================================== */}

            <Link
              to="/"
              className="mt-8 block text-center text-sm font-medium text-[#3654FF] hover:underline"
            >

              Back to Home

            </Link>

          </div>

        </section>

      </div>

    </main>
  );
}