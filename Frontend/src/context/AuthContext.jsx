import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

// =====================================================
// AUTHENTICATION CONTEXT
// =====================================================

const AuthContext = createContext(null);

// =====================================================
// EXISTING API CONFIGURATION
// =====================================================

const API_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// =====================================================
// EXISTING STORAGE KEYS
//
// sessionStorage remains the primary authentication
// storage location.
//
// Older authentication records in localStorage
// must not override newly issued session JWTs.
// =====================================================

const AUTH_STORAGE_KEY = "seventeen_auth";

const DELIVERY_SHIFT_KEY = "seventeen_delivery_shift";

// =====================================================
// NORMALIZE JWT TOKEN
//
// Prevent an existing Bearer prefix from producing:
//
// Authorization: Bearer Bearer TOKEN
// =====================================================

function normalizeToken(token) {
  if (typeof token !== "string") {
    return null;
  }

  const normalizedToken = token
    .trim()
    .replace(/^Bearer\s+/i, "")
    .trim();

  return normalizedToken || null;
}

// =====================================================
// CLEAR AUTHENTICATION STORAGE
//
// Remove authentication information from BOTH
// storage locations.
//
// This prevents outdated localStorage JWTs from
// overriding the latest sessionStorage JWT.
//
// Particularly important after employee password
// changes because password_version is incremented.
// =====================================================

function clearAuthenticationStorage() {
  sessionStorage.removeItem(
    AUTH_STORAGE_KEY
  );

  localStorage.removeItem(
    AUTH_STORAGE_KEY
  );
}

// =====================================================
// READ SAVED AUTHENTICATION
//
// Existing sessionStorage-based authentication
// restoration preserved.
//
// Do not restore obsolete localStorage sessions.
//
// The current employee password status is always
// verified by EmployeeDashboard through:
//
// GET /api/employee/password/status
//
// The saved user object is not the final authority
// for mandatory password change enforcement.
// =====================================================

const getSavedAuth = () => {
  try {
    const savedAuth = sessionStorage.getItem(
      AUTH_STORAGE_KEY
    );

    if (!savedAuth) {
      return null;
    }

    const parsedAuth = JSON.parse(savedAuth);

    // ================================================
    // VALIDATE SAVED AUTHENTICATION
    // ================================================

    const savedToken = normalizeToken(
      parsedAuth?.token
    );

    if (
      !parsedAuth ||
      !savedToken ||
      !parsedAuth.user ||
      !parsedAuth.user.role
    ) {
      return null;
    }

    // ================================================
    // PRESERVE EXISTING USER INFORMATION
    //
    // Do not overwrite mustChangePassword.
    //
    // TRUE:
    // Temporary password replacement is required.
    //
    // FALSE:
    // Mandatory password change is not required.
    //
    // Missing or invalid values:
    // EmployeeDashboard must verify through backend.
    // ================================================

    return {
      token: savedToken,
      user: parsedAuth.user,
    };

  } catch {
    return null;
  }
};

// =====================================================
// AUTHENTICATION PROVIDER
// =====================================================

export function AuthProvider({ children }) {

  // ===================================================
  // RESTORE EXISTING AUTHENTICATION ON PAGE REFRESH
  // ===================================================

  const [savedAuth] = useState(
    getSavedAuth
  );

  const [user, setUser] = useState(
    savedAuth?.user || null
  );

  const [token, setToken] = useState(
    savedAuth?.token || null
  );

  // ===================================================
  // LOGIN FUNCTION
  //
  // Existing authentication endpoint:
  //
  // POST /api/auth/login
  //
  // Existing backend response:
  //
  // {
  //   "token": "...",
  //   "tokenType": "Bearer",
  //   "user": {
  //     "id": 15,
  //     "employeeId": 12,
  //     "fullName": "...",
  //     "email": "...",
  //     "role": "EMPLOYEE",
  //     "enabled": true,
  //     "mustChangePassword": false
  //   }
  // }
  //
  // IMPORTANT:
  //
  // Always save the latest authenticated user.
  //
  // Do not merge the previous user object into
  // the newly returned user object.
  //
  // Never automatically reset mustChangePassword
  // to TRUE during normal employee login.
  // ===================================================

  const login = useCallback(
    async (email, password) => {

      let response;

      // ==============================================
      // NORMALIZE EXISTING LOGIN EMAIL
      // ==============================================

      const normalizedEmail =
        typeof email === "string"
          ? email.trim().toLowerCase()
          : "";

      if (!normalizedEmail || !password) {

        throw new Error(
          "Email and password are required."
        );
      }

      // ==============================================
      // SEND LOGIN REQUEST
      //
      // Existing login endpoint preserved.
      //
      // Disable response caching.
      // ==============================================

      try {
        response = await fetch(
          `${API_URL}/api/auth/login`,
          {
            method: "POST",

            cache: "no-store",

            headers: {
              "Content-Type": "application/json",

              Accept: "application/json",
            },

            body: JSON.stringify({
              email: normalizedEmail,
              password,
            }),
          }
        );

      } catch {

        throw new Error(
          "Cannot connect to the server. Check that Spring Boot is running."
        );
      }

      // ==============================================
      // READ BACKEND RESPONSE
      // ==============================================

      let data;

      try {

        data = await response.json();

      } catch {

        throw new Error(
          "Invalid response from the server."
        );
      }

      // ==============================================
      // HANDLE EXISTING LOGIN ERRORS
      // ==============================================

      if (!response.ok) {

        throw new Error(
          typeof data?.message === "string"
            ? data.message
            : typeof data?.detail === "string"
            ? data.detail
            : "Invalid email or password."
        );
      }

      // ==============================================
      // VALIDATE BACKEND AUTHENTICATION RESPONSE
      // ==============================================

      const newToken = normalizeToken(
        data?.token
      );

      if (
        !newToken ||
        !data?.user ||
        typeof data.user !== "object" ||
        typeof data.user.role !== "string" ||
        !data.user.role.trim()
      ) {

        throw new Error(
          "The server did not return a valid login response."
        );
      }

      // ==============================================
      // PRESERVE THE CURRENT BACKEND USER OBJECT
      //
      // AuthDtos.java returns the actual PostgreSQL
      // password change flag inside:
      //
      // data.user.mustChangePassword
      //
      // IMPORTANT:
      //
      // Do not use:
      //
      // data.user.mustChangePassword || true
      //
      // Do not use:
      //
      // data.user.role === "EMPLOYEE"
      //
      // Do not use Boolean() to convert an unknown
      // password status.
      //
      // Preserve the backend response exactly.
      //
      // EmployeeDashboard independently verifies
      // the actual password status.
      // ==============================================

      const authenticatedUser = {
        ...data.user,
      };

      // ==============================================
      // CREATE FRESH AUTHENTICATION DATA
      //
      // Do not merge with previously saved
      // authentication information.
      //
      // No duplicate top-level mustChangePassword
      // property is introduced.
      //
      // The authenticated user object remains the
      // canonical source of the login response flag.
      // ==============================================

      const authData = {
        token: newToken,

        user: authenticatedUser,
      };

      // ==============================================
      // REMOVE OUTDATED AUTHENTICATION
      //
      // Clear obsolete localStorage information
      // before saving the latest session.
      //
      // Prevent older employee JWTs from being
      // selected by existing API helper functions.
      // ==============================================

      clearAuthenticationStorage();

      // ==============================================
      // SAVE FRESH AUTHENTICATION
      //
      // Existing sessionStorage-based persistence
      // remains unchanged.
      // ==============================================

      sessionStorage.setItem(
        AUTH_STORAGE_KEY,

        JSON.stringify(authData)
      );

      // ==============================================
      // EXISTING DELIVERY SHIFT HANDLING
      //
      // Clear previously selected delivery shift.
      //
      // Existing functionality preserved for
      // Delivery Person and other login sessions.
      // ==============================================

      sessionStorage.removeItem(
        DELIVERY_SHIFT_KEY
      );

      // ==============================================
      // UPDATE REACT AUTHENTICATION STATE
      //
      // Replace the previous JWT and user object.
      //
      // If the backend returns:
      //
      // mustChangePassword = false
      //
      // React authentication state must preserve
      // that exact FALSE value.
      // ==============================================

      setToken(newToken);

      setUser(authenticatedUser);

      // ==============================================
      // RETURN EXISTING LOGIN RESPONSE STRUCTURE
      //
      // Preserve compatibility with Login.jsx and
      // other existing AuthContext consumers.
      //
      // Existing tokenType and additional backend
      // response fields remain available.
      // ==============================================

      return {
        ...data,

        token: newToken,

        user: authenticatedUser,
      };
    },
    []
  );

  // ===================================================
  // LOGOUT FUNCTION
  //
  // Used by all existing dashboards.
  //
  // Also called after successful employee password
  // changes.
  //
  // Password changes increment password_version.
  //
  // The previous JWT must be discarded and a fresh
  // login must be performed using the new password.
  //
  // Logging out does not modify the actual database
  // must_change_password flag.
  // ===================================================

  const logout = useCallback(() => {

    // ================================================
    // REMOVE AUTHENTICATION FROM BOTH STORAGE AREAS
    // ================================================

    clearAuthenticationStorage();

    // ================================================
    // EXISTING DELIVERY SHIFT CLEARING
    // ================================================

    sessionStorage.removeItem(
      DELIVERY_SHIFT_KEY
    );

    // ================================================
    // CLEAR REACT AUTHENTICATION STATE
    //
    // Do not retain previous employee user information
    // or mandatory password change status.
    // ================================================

    setToken(null);

    setUser(null);

  }, []);

  // ===================================================
  // CONTEXT VALUES
  //
  // Existing public AuthContext interface preserved:
  //
  // user
  // token
  // login
  // logout
  // isAuthenticated
  //
  // No additional required properties.
  //
  // All existing role-based dashboards remain
  // compatible with this context.
  // ===================================================

  const value = useMemo(
    () => ({
      user,

      token,

      login,

      logout,

      isAuthenticated: Boolean(
        token && user
      ),
    }),
    [
      user,
      token,
      login,
      logout,
    ]
  );

  // ===================================================
  // EXISTING AUTHENTICATION PROVIDER
  // ===================================================

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// =====================================================
// CUSTOM AUTHENTICATION HOOK
//
// Existing useAuth() functionality preserved.
// =====================================================

export function useAuth() {

  const context = useContext(AuthContext);

  if (!context) {

    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}