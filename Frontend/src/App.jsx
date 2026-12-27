import {
  useEffect,
  useState,
} from "react";

import {
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";

import {
  Loader2,
  AlertCircle,
  RefreshCw,
  LogOut,
  ShieldCheck,
} from "lucide-react";

import { useAuth } from "./context/AuthContext";

// ==========================================
// SHARED COMPONENTS
// ==========================================

import Navbar from "./components/Navbar";

import Footer from "./components/Footer";

import ProtectedRoute
  from "./components/ProtectedRoute";

// ==========================================
// NEW: CHATBOT WIDGET
//
// Public customer assistance.
//
// Supports:
//
// - Product information.
// - Wholesale prices.
// - AI-assisted conversations.
// - Educational questions.
// - Event serving calculations.
// - Wholesale registration.
// - Conversational checkout.
//
// Existing chatbot component is reused.
// ==========================================

import ChatbotWidget
  from "./components/chatbot/ChatbotWidget";

// ==========================================
// PUBLIC PAGES
// ==========================================

import Home from "./pages/Home";

import Shop from "./pages/Shop";

import HowToOrder from "./pages/HowToOrder";

import About from "./pages/About";

import ProductDetails from "./pages/ProductDetails";

import Cart from "./pages/Cart";

import Checkout from "./pages/Checkout";

import Wholesale from "./pages/Wholesale";

import Contact from "./pages/Contact";

import Login from "./pages/Login";

// ==========================================
// EMPLOYEE PASSWORD CHANGE PAGE
//
// Only rendered when the backend confirms
// mustChangePassword = true.
// ==========================================

import EmployeeChangePassword
  from "./pages/EmployeeChangePassword";

// ==========================================
// ADMIN DASHBOARD
//
// Existing functionality preserved:
//
// - Batch Number Management.
// - Manual Product Allocation.
// - Coolroom Management.
// - Price Management.
// - Offer Banner Management.
// - Sales Monitoring.
// - Raw Material Purchase Management.
// - Bank Transfer Payments.
// - Cheque Payments.
// - Direct Sales Payments.
// - Salary Allocations.
//
// No inventory initialization or modification
// is performed inside App.jsx.
// ==========================================

import AdminDashboard
  from "./pages/AdminDashboard";

// ==========================================
// EMPLOYEE DASHBOARD
//
// Existing functionality preserved:
//
// - Daily Lunch Selection.
// - Employee Leave Request.
// - Monthly Salary.
// - Account Security.
// - Employee EPF.
// - Employer EPF.
// - Employer ETF.
// - Net Salary.
// ==========================================

import EmployeeDashboard
  from "./pages/EmployeeDashboard";

// ==========================================
// WHOLESALE CUSTOMER PAGES
// ==========================================

import WholesaleRegister
  from "./pages/WholesaleRegister";

import WholesaleDashboard
  from "./pages/WholesaleDashboard";

import OrderConfirmation
  from "./pages/OrderConfirmation";

// ==========================================
// ROLE-BASED DASHBOARDS
// ==========================================

import FactoryManagerDashboard
  from "./pages/FactoryManagerDashboard";

import SalesManagerDashboard
  from "./pages/SalesManagerDashboard";

import OutletManagerDashboard
  from "./pages/OutletManagerDashboard";

// ==========================================
// OUTLET OPERATIONS
//
// Existing database-connected Outlet POS,
// inventory and daily reports.
// ==========================================

import OutletManagerOperations
  from "./components/outlet/OutletManagerOperations";

// ==========================================
// DELIVERY PERSON DASHBOARDS
// ==========================================

import DeliveryPersonDashboard
  from "./pages/DeliveryPersonDashboard";

import DeliveryVehicleSelection
  from "./pages/DeliveryVehicleSelection";

// ==========================================
// API CONFIGURATION
//
// Used only by employee password change
// route verification.
//
// Existing API configuration preserved.
//
// Chatbot API configuration remains inside
// its dedicated API service.
// ==========================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// ==========================================
// EMPLOYEE ROUTE CONSTANTS
// ==========================================

const EMPLOYEE_DASHBOARD_ROUTE =
  "/employee/dashboard";

const EMPLOYEE_PASSWORD_CHANGE_ROUTE =
  "/employee/change-password";

// ==========================================
// NEW: CHATBOT ROUTE CONSTANTS
//
// Uses existing application routes.
//
// No new authentication or registration
// routes are introduced.
// ==========================================

const CHATBOT_LOGIN_ROUTE =
  "/login";

const CHATBOT_REGISTRATION_ROUTE =
  "/wholesale/register";

const CHATBOT_ORDERS_ROUTE =
  "/wholesale/dashboard";

// ==========================================
// NEW: CHATBOT LAUNCHER STYLE
//
// The existing ChatbotWidget currently uses
// MessageCircle from lucide-react.
//
// Replace only the visible launcher icon
// using a scoped CSS rule.
//
// This avoids modifying ChatbotWidget.jsx
// or unrelated components.
//
// All existing click handlers, accessibility
// labels and chatbot functionality remain
// unchanged.
//
// The close, minimize, reset and other
// chatbot icons are not affected.
// ==========================================

const CHATBOT_LAUNCHER_STYLES = `

  .seventeen-public-chatbot
  button[aria-label="Open Seventeen Ice Cream chatbot"]
  > svg {
    display: none;
  }

  .seventeen-public-chatbot
  button[aria-label="Open Seventeen Ice Cream chatbot"]::before {

    content: "🍦";

    display: flex;

    align-items: center;

    justify-content: center;

    font-size: 35px;

    line-height: 1;

    pointer-events: none;

  }

  @media print {

    .seventeen-public-chatbot {
      display: none !important;
    }

  }

`;

// ==========================================
// 404 PAGE
//
// Existing functionality preserved.
// ==========================================

function NotFound() {

  return (

    <main className="flex min-h-[65vh] flex-col items-center justify-center bg-[#FFF9F3] px-6 text-center print:hidden">

      <h1 className="font-serif text-7xl font-bold text-[#3654FF]">

        404

      </h1>

      <h2 className="mt-5 text-3xl font-semibold text-[#17265B]">

        Page Not Found

      </h2>

      <p className="mt-4 max-w-md text-gray-600">

        Sorry, the page you are looking for
        does not exist. Please return to
        the homepage.

      </p>

      <Link
        to="/"
        className="mt-8 inline-block rounded-full bg-[#3654FF] px-8 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#233BC8]"
      >

        Back to Home

      </Link>

    </main>

  );
}

// ==========================================
// ADMIN DASHBOARD WRAPPER
//
// Existing functionality preserved.
// ==========================================

function AdminPage() {

  const {
    user,
    logout,
  } = useAuth();

  return (

    <AdminDashboard

      user={user}

      onLogout={logout}

    />

  );
}

// ==========================================
// FACTORY MANAGER DASHBOARD WRAPPER
//
// Existing functionality preserved:
//
// - Employee registration.
// - Fingerprint management.
// - Attendance monitoring.
// - Outlet shift monitoring.
// - Lunch management.
// - Leave management.
// - Payroll management.
// - Production management.
// - Delivery stock management.
//
// No stock is initialized or reset here.
// ==========================================

function FactoryManagerPage() {

  const {
    user,
    logout,
  } = useAuth();

  return (

    <FactoryManagerDashboard

      user={user}

      onLogout={logout}

    />

  );
}

// ==========================================
// SALES MANAGER DASHBOARD WRAPPER
//
// Existing physical vehicle stock and
// sales functionality preserved.
// ==========================================

function SalesManagerPage() {

  const {
    user,
    logout,
  } = useAuth();

  return (

    <SalesManagerDashboard

      user={user}

      onLogout={logout}

    />

  );
}

// ==========================================
// OUTLET MANAGER WRAPPER
//
// Existing functionality preserved.
// ==========================================

function OutletManagerPage() {

  const {
    logout,
  } = useAuth();

  return (

    <OutletManagerOperations

      onLogout={logout}

    />

  );
}

// ==========================================
// DELIVERY VEHICLE SELECTION WRAPPER
//
// Removing frontend selection information
// does not modify PostgreSQL vehicle stock.
// ==========================================

function DeliveryVehicleSelectionPage() {

  const {
    logout,
  } = useAuth();

  const handleLogout = () => {

    sessionStorage.removeItem(
      "seventeen_delivery_shift"
    );

    sessionStorage.removeItem(
      "seventeen_delivery_vehicle"
    );

    logout();
  };

  return (

    <DeliveryVehicleSelection

      onLogout={handleLogout}

    />

  );
}

// ==========================================
// DELIVERY PERSON DASHBOARD WRAPPER
//
// Existing functionality preserved:
//
// - Select an existing vehicle.
// - View wholesale orders.
// - Claim wholesale orders.
// - Mark orders ON_THE_WAY.
// - Mark orders DELIVERED.
// - Update GPS location.
//
// Physical stock deductions remain inside
// the existing backend services.
// ==========================================

function DeliveryPersonPage() {

  const {
    user,
    logout,
  } = useAuth();

  const handleLogout = () => {

    sessionStorage.removeItem(
      "seventeen_delivery_shift"
    );

    sessionStorage.removeItem(
      "seventeen_delivery_vehicle"
    );

    logout();
  };

  return (

    <DeliveryPersonDashboard

      user={user}

      onLogout={handleLogout}

    />

  );
}

// ==========================================
// EMPLOYEE DASHBOARD WRAPPER
//
// EmployeeDashboard independently checks:
//
// GET /api/employee/password/status
//
// Existing account security behavior
// remains unchanged.
// ==========================================

function EmployeePage() {

  const {
    user,
    token,
    logout,
  } = useAuth();

  return (

    <EmployeeDashboard

      key={
        token || "employee-dashboard"
      }

      user={user}

      onLogout={logout}

    />

  );
}

// ==========================================
// VERIFY EMPLOYEE PASSWORD CHANGE ROUTE
//
// Existing mandatory password verification
// functionality preserved.
//
// Backend:
//
// GET /api/employee/password/status
//
// TRUE:
//
// Display EmployeeChangePassword.
//
// FALSE:
//
// Redirect to Employee Dashboard.
//
// Missing or invalid response:
//
// Show account verification error.
//
// HTTP 401:
//
// Require a new login.
//
// HTTP 403:
//
// Display authorization error.
//
// Existing ProtectedRoute role enforcement
// remains active.
// ==========================================

function EmployeeChangePasswordPage() {

  const {
    user,
    token,
    logout,
  } = useAuth();

  // ========================================
  // PASSWORD STATUS
  // ========================================

  const [
    passwordStatus,
    setPasswordStatus,
  ] = useState(null);

  // ========================================
  // VERIFICATION STATES
  // ========================================

  const [
    checking,
    setChecking,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState("");

  const [
    authenticationFailed,
    setAuthenticationFailed,
  ] = useState(false);

  // ========================================
  // VERIFIED AUTHENTICATION SESSION
  // ========================================

  const [
    verifiedSession,
    setVerifiedSession,
  ] = useState(null);

  const [
    refreshCount,
    setRefreshCount,
  ] = useState(0);

  // ========================================
  // CURRENT EMPLOYEE IDENTITY
  // ========================================

  const employeeIdentity =

    user?.id ??

    user?.employeeId ??

    user?.email ??

    null;

  const employeeId =
    user?.employeeId;

  // ========================================
  // VERIFY SESSION
  // ========================================

  const currentSessionVerified =

    Boolean(token) &&

    verifiedSession?.token === token &&

    verifiedSession?.identity ===
      employeeIdentity;

  // ========================================
  // CHECK BACKEND PASSWORD STATUS
  //
  // Use the current AuthContext token.
  // ========================================

  useEffect(() => {

    const controller =
      new AbortController();

    async function verifyPasswordStatus() {

      // ====================================
      // RESET VERIFICATION STATES
      // ====================================

      setChecking(true);

      setPasswordStatus(null);

      setVerifiedSession(null);

      setError("");

      setAuthenticationFailed(false);

      // ====================================
      // VALIDATE AUTHENTICATION TOKEN
      // ====================================

      const normalizedToken =

        typeof token === "string"

          ? token

              .trim()

              .replace(/^Bearer\s+/i, "")

              .trim()

          : "";

      if (!normalizedToken) {

        if (!controller.signal.aborted) {

          setError(

            "Your login session is missing. Please log in again."
          );

          setAuthenticationFailed(true);

          setChecking(false);
        }

        return;
      }

      try {

        // ==================================
        // REQUEST ACTUAL BACKEND STATUS
        // ==================================

        const response =
          await fetch(

            `${API_BASE}/api/employee/password/status`,

            {

              method:
                "GET",

              signal:
                controller.signal,

              cache:
                "no-store",

              headers: {

                Authorization:
                  `Bearer ${normalizedToken}`,

                Accept:
                  "application/json",
              },
            }
          );

        // ==================================
        // READ SERVER RESPONSE
        // ==================================

        const data =
          await response

            .json()

            .catch(() => null);

        // ==================================
        // IGNORE CANCELLED REQUESTS
        // ==================================

        if (controller.signal.aborted) {

          return;
        }

        // ==================================
        // INVALID OR EXPIRED JWT
        // ==================================

        if (response.status === 401) {

          setAuthenticationFailed(true);

          throw new Error(

            "Your login session has expired. Please log in again."
          );
        }

        // ==================================
        // AUTHORIZATION ERROR
        // ==================================

        if (response.status === 403) {

          throw new Error(

            data?.message ||

            "You do not have permission to access employee account security."
          );
        }

        // ==================================
        // OTHER BACKEND ERRORS
        // ==================================

        if (!response.ok) {

          throw new Error(

            data?.detail ||

            data?.message ||

            `Unable to verify account security (${response.status}).`
          );
        }

        // ==================================
        // VALIDATE ACTUAL BOOLEAN
        //
        // Do not convert "false" to true.
        // ==================================

        if (

          typeof data?.mustChangePassword !==
            "boolean"

        ) {

          throw new Error(

            "Invalid password status response from the server."
          );
        }

        // ==================================
        // VERIFY EMPLOYEE IDENTITY
        // ==================================

        if (

          employeeId != null &&

          data?.employeeId != null &&

          String(employeeId) !==
            String(data.employeeId)

        ) {

          setAuthenticationFailed(true);

          throw new Error(

            "The verified employee account does not match your current login session. Please log in again."
          );
        }

        // ==================================
        // SAVE VERIFIED PASSWORD STATUS
        // ==================================

        setVerifiedSession({

          token,

          identity:
            employeeIdentity,
        });

        setPasswordStatus(
          data.mustChangePassword
        );

        setError("");

      } catch (err) {

        if (

          controller.signal.aborted ||

          err?.name === "AbortError"

        ) {

          return;
        }

        setPasswordStatus(null);

        setVerifiedSession(null);

        setError(

          err?.message ||

          "Unable to verify your account security status."
        );

      } finally {

        if (!controller.signal.aborted) {

          setChecking(false);
        }
      }
    }

    verifyPasswordStatus();

    return () => {

      controller.abort();
    };

  }, [

    token,

    employeeIdentity,

    employeeId,

    refreshCount,
  ]);

  // ========================================
  // RETRY ACCOUNT VERIFICATION
  // ========================================

  function retryVerification() {

    setChecking(true);

    setError("");

    setPasswordStatus(null);

    setVerifiedSession(null);

    setAuthenticationFailed(false);

    setRefreshCount(

      (previous) =>
        previous + 1
    );
  }

  // ========================================
  // LOGOUT HANDLER
  // ========================================

  function handleLogout() {

    logout();
  }

  // ========================================
  // NO AUTHENTICATION
  // ========================================

  if (!token || !user) {

    return (

      <Navigate

        to="/login"

        replace

      />

    );
  }

  // ========================================
  // ACCOUNT VERIFICATION ERROR
  //
  // Do not display mandatory password form
  // when backend status is unavailable.
  // ========================================

  if (!checking && error) {

    return (

      <main className="flex min-h-screen items-center justify-center bg-[#FFF9F3] px-4 py-10">

        <section

          role="alert"

          className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-6 shadow-sm sm:p-8"
        >

          <div className="flex items-start gap-3">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">

              <AlertCircle size={24} />

            </div>

            <div>

              <h1 className="text-xl font-bold text-[#17265B]">

                Account Verification Failed

              </h1>

              <p className="mt-3 text-sm leading-6 text-red-700">

                {error}

              </p>

              <p className="mt-3 text-sm leading-6 text-slate-500">

                Please verify your login session
                before continuing to employee
                services.

              </p>

            </div>

          </div>

          <div className="mt-6 flex flex-wrap gap-3">

            {!authenticationFailed && (

              <button

                type="button"

                onClick={retryVerification}

                className="inline-flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-sm font-bold text-[#3654FF] transition hover:bg-[#EDF1FF]"
              >

                <RefreshCw size={17} />

                Retry Verification

              </button>

            )}

            <button

              type="button"

              onClick={handleLogout}

              className="inline-flex items-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#233BC8]"
            >

              <LogOut size={17} />

              Back to Login

            </button>

          </div>

        </section>

      </main>

    );
  }

  // ========================================
  // VERIFYING ACCOUNT
  // ========================================

  if (

    checking ||

    !currentSessionVerified ||

    passwordStatus === null

  ) {

    return (

      <main className="flex min-h-screen items-center justify-center bg-[#FFF9F3] px-4 py-10">

        <section

          role="status"

          className="w-full max-w-md rounded-2xl border border-[#E5EAF5] bg-white p-8 text-center shadow-sm"
        >

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">

            <ShieldCheck size={28} />

          </div>

          <h1 className="mt-5 text-xl font-bold text-[#17265B]">

            Verifying Account Security

          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-500">

            Checking whether a mandatory password
            change is required.

          </p>

          <div className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-[#3654FF]">

            <Loader2

              size={19}

              className="animate-spin"

            />

            Verifying account...

          </div>

          <button

            type="button"

            onClick={handleLogout}

            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-[#3654FF]"
          >

            <LogOut size={16} />

            Back to Login

          </button>

        </section>

      </main>

    );
  }

  // ========================================
  // EMPLOYEE HAS ALREADY COMPLETED
  // THE MANDATORY PASSWORD CHANGE
  //
  // Redirect to normal dashboard.
  // ========================================

  if (passwordStatus === false) {

    return (

      <Navigate

        to={EMPLOYEE_DASHBOARD_ROUTE}

        replace

      />

    );
  }

  // ========================================
  // MANDATORY PASSWORD CHANGE
  //
  // Display only when confirmed by backend.
  // ========================================

  if (passwordStatus === true) {

    return (

      <EmployeeChangePassword

        key={token}

        onLogout={handleLogout}

      />

    );
  }

  return null;
}

// ==========================================
// DASHBOARD ROUTE DETECTION
//
// Existing dashboard paths preserved.
//
// Public Navbar, Footer and Chatbot are
// hidden on these routes and their subpaths.
// ==========================================

const dashboardPaths = [

  "/wholesale/dashboard",

  "/admin",

  "/factory-manager",

  "/sales/dashboard",

  "/outlet/dashboard",

  "/delivery/select-vehicle",

  "/delivery/dashboard",

  EMPLOYEE_DASHBOARD_ROUTE,

  EMPLOYEE_PASSWORD_CHANGE_ROUTE,
];

// ==========================================
// CHECK CURRENT DASHBOARD ROUTE
// ==========================================

function isDashboardRoute(pathname) {

  return dashboardPaths.some(

    (path) =>

      pathname === path ||

      pathname.startsWith(`${path}/`)
  );
}

// ==========================================
// NEW: PUBLIC CHATBOT ROUTE DETECTION
//
// The chatbot is available on public
// customer-facing website pages.
//
// It is hidden on:
//
// - Admin dashboard.
// - Factory Manager dashboard.
// - Sales Manager dashboard.
// - Outlet Manager dashboard.
// - Delivery Person dashboard.
// - Employee dashboard.
// - Employee password change page.
// - Wholesale customer dashboard.
//
// Existing dashboard route detection
// remains unchanged.
// ==========================================

function shouldShowChatbot(pathname) {

  return !isDashboardRoute(pathname);
}

// ==========================================
// NEW: PUBLIC CHATBOT WRAPPER
//
// This wrapper:
//
// - Mounts the existing ChatbotWidget.
// - Supplies existing application routes.
// - Displays the ice cream launcher icon.
// - Hides the chatbot during printing.
//
// No chatbot conversation or checkout
// functionality is duplicated here.
//
// ChatbotWidget must be mounted within the
// existing Router and CartProvider.
// ==========================================

function PublicChatbot() {

  return (

    <div className="seventeen-public-chatbot print:hidden">

      {/* ==================================
          SCOPED ICE CREAM LAUNCHER STYLE
      ================================== */}

      <style>

        {CHATBOT_LAUNCHER_STYLES}

      </style>

      {/* ==================================
          EXISTING CHATBOT COMPONENT
      ================================== */}

      <ChatbotWidget

        language="en"

        loginRoute={
          CHATBOT_LOGIN_ROUTE
        }

        registrationRoute={
          CHATBOT_REGISTRATION_ROUTE
        }

        ordersRoute={
          CHATBOT_ORDERS_ROUTE
        }

      />

    </div>

  );
}

// ==========================================
// MAIN APPLICATION
//
// Existing application routing preserved.
//
// Responsibilities:
//
// - Public page routes.
// - Role-based dashboard protection.
// - Authentication integration.
// - Dashboard layout selection.
// - Navbar and Footer visibility.
// - Employee password change verification.
//
// NEW:
//
// - Public chatbot mounting.
// - Floating ice cream chatbot launcher.
// - Existing chatbot navigation routes.
//
// No inventory or financial operations
// are executed directly in App.jsx.
// ==========================================

export default function App() {

  const location =
    useLocation();

  // ========================================
  // EXISTING DASHBOARD DETECTION
  // ========================================

  const isDashboard =
    isDashboardRoute(
      location.pathname
    );

  // ========================================
  // NEW: CHATBOT VISIBILITY
  // ========================================

  const showChatbot =
    shouldShowChatbot(
      location.pathname
    );

  return (

    <div className="min-h-screen bg-[#FFF9F3] print:min-h-0 print:bg-white">

      {/* ====================================
          PUBLIC NAVBAR

          Hidden on dashboard routes
          and during printing.
      ==================================== */}

      {!isDashboard && (

        <div className="print:hidden">

          <Navbar />

        </div>

      )}

      {/* ====================================
          APPLICATION ROUTES
      ==================================== */}

      <Routes>

        {/* ================================
            PUBLIC HOME PAGE
        ================================ */}

        <Route

          path="/"

          element={<Home />}

        />

        {/* ================================
            SHOP / FLAVOURS
        ================================ */}

        <Route

          path="/flavours"

          element={<Shop />}

        />

        {/* Alternative shop route */}

        <Route

          path="/shop"

          element={<Shop />}

        />

        {/* ================================
            HOW TO ORDER
        ================================ */}

        <Route

          path="/how-to-order"

          element={<HowToOrder />}

        />

        {/* ================================
            ABOUT / OUR STORY
        ================================ */}

        <Route

          path="/our-story"

          element={<About />}

        />

        <Route

          path="/about"

          element={<About />}

        />

        {/* ================================
            PRODUCT DETAILS

            Both existing routes retained.
        ================================ */}

        <Route

          path="/product/:id"

          element={<ProductDetails />}

        />

        <Route

          path="/products/:id"

          element={<ProductDetails />}

        />

        {/* ================================
            CART
        ================================ */}

        <Route

          path="/cart"

          element={<Cart />}

        />

        {/* ================================
            CHECKOUT
        ================================ */}

        <Route

          path="/checkout"

          element={<Checkout />}

        />

        {/* ================================
            WHOLESALE INFORMATION
        ================================ */}

        <Route

          path="/wholesale"

          element={<Wholesale />}

        />

        {/* ================================
            WHOLESALE REGISTRATION
        ================================ */}

        <Route

          path="/wholesale/register"

          element={<WholesaleRegister />}

        />

        {/* ================================
            CONTACT
        ================================ */}

        <Route

          path="/contact"

          element={<Contact />}

        />

        {/* ================================
            LOGIN
        ================================ */}

        <Route

          path="/login"

          element={<Login />}

        />

        {/* ================================
            WHOLESALE ORDER CONFIRMATION

            Existing print support preserved.
        ================================ */}

        <Route

          path="/order-confirmation/:orderId"

          element={<OrderConfirmation />}

        />

        {/* ================================
            WHOLESALE CUSTOMER DASHBOARD

            Existing route preserved.
        ================================ */}

        <Route

          path="/wholesale/dashboard"

          element={<WholesaleDashboard />}

        />

        {/* ================================
            ADMIN DASHBOARD

            ROLE: ADMIN

            Existing dashboard modules
            and role protection preserved.
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={["ADMIN"]}

            />

          }
        >

          <Route

            path="/admin"

            element={<AdminPage />}

          />

        </Route>

        {/* ================================
            FACTORY MANAGER DASHBOARD

            ROLE: FACTORY_MANAGER
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={[
                "FACTORY_MANAGER",
              ]}

            />

          }
        >

          <Route

            path="/factory-manager"

            element={<FactoryManagerPage />}

          />

        </Route>

        {/* ================================
            SALES MANAGER DASHBOARD

            ROLE: SALES_MANAGER
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={[
                "SALES_MANAGER",
              ]}

            />

          }
        >

          <Route

            path="/sales/dashboard"

            element={<SalesManagerPage />}

          />

        </Route>

        {/* ================================
            OUTLET MANAGER DASHBOARD

            ROLE: OUTLET_MANAGER

            Existing POS, shift and supply
            operations preserved.
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={[
                "OUTLET_MANAGER",
              ]}

            />

          }
        >

          <Route

            path="/outlet/dashboard"

            element={<OutletManagerPage />}

          />

          {/* Existing database-connected
              Outlet Manager operations */}

          <Route

            path="/outlet/dashboard/operations"

            element={<OutletManagerOperations />}

          />

        </Route>

        {/* ================================
            DELIVERY PERSON ROUTES

            ROLE: DELIVERY_PERSON
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={[
                "DELIVERY_PERSON",
              ]}

            />

          }
        >

          <Route

            path="/delivery/select-vehicle"

            element={
              <DeliveryVehicleSelectionPage />
            }

          />

          <Route

            path="/delivery/dashboard"

            element={<DeliveryPersonPage />}

          />

        </Route>

        {/* ================================
            EMPLOYEE ROUTES

            ROLE: EMPLOYEE

            Existing role protection
            preserved.
        ================================ */}

        <Route

          element={

            <ProtectedRoute

              allowedRoles={["EMPLOYEE"]}

            />

          }
        >

          {/* ==================================
              NORMAL EMPLOYEE DASHBOARD
          ================================== */}

          <Route

            path={EMPLOYEE_DASHBOARD_ROUTE}

            element={<EmployeePage />}

          />

          {/* ==================================
              MANDATORY PASSWORD CHANGE

              Backend verification preserved.
          ================================== */}

          <Route

            path={EMPLOYEE_PASSWORD_CHANGE_ROUTE}

            element={
              <EmployeeChangePasswordPage />
            }

          />

        </Route>

        {/* ================================
            404 NOT FOUND
        ================================ */}

        <Route

          path="*"

          element={<NotFound />}

        />

      </Routes>

      {/* ====================================
          PUBLIC FOOTER

          Hidden on dashboard routes
          and during printing.
      ==================================== */}

      {!isDashboard && (

        <div className="print:hidden">

          <Footer />

        </div>

      )}

      {/* ====================================
          NEW: FLOATING ICE CREAM CHATBOT

          IMPORTANT:

          The chatbot is rendered outside
          the Routes component.

          Benefits:

          - Appears on the homepage.
          - Remains available when navigating
            between public customer pages.
          - Preserves conversation state
            between public page navigations.
          - Does not affect dashboard layouts.
          - Does not require a new route.
          - Does not appear on printed pages.

          Existing ChatbotWidget controls its
          own open and closed state.
      ==================================== */}

      {showChatbot && (

        <PublicChatbot />

      )}

    </div>

  );
}