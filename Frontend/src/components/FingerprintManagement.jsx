
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Fingerprint,
  Users,
  UserPlus,
  RefreshCw,
  Trash2,
  UserX,
  UserMinus,
  CheckCircle2,
  AlertCircle,
  Clock3,
  Search,
  ShieldCheck,
  Activity,
  Loader2,
  Wifi,
  ClipboardList,
  X,
  CalendarDays,
  LogIn,
  LogOut,
  Timer,
  Mail,
  LockKeyhole,
  Wallet,
  Eye,
  EyeOff,
  BadgeCheck,
} from "lucide-react";

// =====================================================
// API CONFIGURATION
// =====================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

const AUTH_STORAGE_KEY = "seventeen_auth";

const REFRESH_INTERVAL = 5000;
const MAX_FINGERPRINT_SLOT = 127;
const FACTORY_TIME_ZONE = "Asia/Colombo";

// =====================================================
// EMPLOYEE ROLES
//
// Job descriptions, not JWT access roles.
// Existing functionality preserved.
// =====================================================

const EMPLOYEE_ROLES = [
  "Factory Manager",
  "Admin",
  "Delivery Person",
  "Sales Representative",
  "Employee",
];

const SUGGESTED_SLOTS = [
  { role: "Factory Manager", slot: 1 },
  { role: "Admin", slot: 2 },
  { role: "Delivery Person", slot: 3 },
  { role: "Sales Representative", slot: 4 },
];

// =====================================================
// INITIAL EMPLOYEE FORM
// =====================================================

const initialEmployeeForm = {
  fullName: "",
  role: "Production Worker",
  phone: "",
  address: "",

  createLogin: true,
  email: "",
  password: "",

  payType: "HOURLY",
  hourlyRate: "",
  monthlyBasicSalary: "",
  standardDailyHours: "8",
  overtimeMultiplier: "1.5",
};

// =====================================================
// SEVENTEEN UI STYLES
// =====================================================

const inputClass =
  "w-full rounded-xl border border-[#E5EAF5] bg-white px-3 py-2.5 text-sm text-[#17265B] outline-none transition focus:border-[#3654FF] focus:ring-2 focus:ring-[#3654FF]/15";

const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2845DB] disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-2.5 text-sm font-semibold text-[#17265B] transition hover:bg-[#F4F7FF] disabled:cursor-not-allowed disabled:opacity-50";

const cardClass =
  "rounded-[22px] border border-[#E5EAF5] bg-white p-5 shadow-sm";

// =====================================================
// AUTH HELPERS
//
// UPDATED:
//
// Prefer sessionStorage because the existing staff
// dashboards use session-based authentication.
//
// Fall back to localStorage only when sessionStorage
// does not contain an authentication record.
//
// Do not automatically switch accounts when a token
// is rejected by Spring Boot.
// =====================================================

function getAuth() {
  try {
    const sessionAuth =
      sessionStorage.getItem(AUTH_STORAGE_KEY);

    const localAuth =
      localStorage.getItem(AUTH_STORAGE_KEY);

    const raw = sessionAuth ?? localAuth;

    if (!raw) {
      return null;
    }

    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function getAccessToken() {
  const auth = getAuth();

  const token =
    auth?.token ||
    auth?.accessToken ||
    auth?.jwt ||
    auth?.user?.token ||
    auth?.user?.accessToken ||
    auth?.user?.jwt ||
    null;

  if (typeof token !== "string") {
    return null;
  }

  const normalizedToken = token
    .trim()
    .replace(/^Bearer\s+/i, "")
    .trim();

  if (
    !normalizedToken ||
    normalizedToken === "null" ||
    normalizedToken === "undefined"
  ) {
    return null;
  }

  return normalizedToken;
}

// =====================================================
// API ERROR HELPER
// =====================================================

function createApiError(message, status, path) {
  const error = new Error(message);

  error.status = status;
  error.path = path;

  return error;
}

// =====================================================
// API HELPER
//
// UPDATED:
// - Sends valid Bearer authorization.
// - Prevents accidental Bearer Bearer headers.
// - Handles outlet shift errors separately.
// - Does not bypass backend authentication.
// =====================================================

async function fingerprintRequest(path, options = {}) {
  const token = getAccessToken();

  if (!token) {
    throw createApiError(
      "Login session not found. Log in again as Factory Manager or Admin.",
      401,
      path
    );
  }

  const headers = {
    Accept: "application/json",

    ...(options.body
      ? { "Content-Type": "application/json" }
      : {}),

    ...(options.headers || {}),

    Authorization: `Bearer ${token}`,
  };

  let response;

  try {
    response = await fetch(
      `${API_BASE}/api/fingerprint${path}`,
      {
        ...options,
        cache: "no-store",
        headers,
      }
    );
  } catch {
    throw createApiError(
      "Cannot connect to Spring Boot. Check that the backend is running.",
      0,
      path
    );
  }

  const responseText = await response.text();

  let data = null;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = { message: responseText };
    }
  }

  if (!response.ok) {
    const backendMessage =
      data?.detail ||
      data?.message ||
      data?.error ||
      "";

    // ===============================================
    // 401 UNAUTHORIZED
    // ===============================================

    if (response.status === 401) {
      if (path === "/manager/outlet-shifts") {
        throw createApiError(
          "Outlet shift request was rejected (HTTP 401). " +
          "Check the JWT authentication and Spring Boot logs. " +
          "Sign in again if your session has expired.",
          401,
          path
        );
      }

      throw createApiError(
        "Your login could not be authenticated. Please log in again.",
        401,
        path
      );
    }

    // ===============================================
    // 403 FORBIDDEN
    // ===============================================

    if (response.status === 403) {
      throw createApiError(
        backendMessage ||
          "Only Admin and Factory Manager can access employee management.",
        403,
        path
      );
    }

    // ===============================================
    // 404 EMPLOYEE REGISTRATION
    // ===============================================

    if (
      response.status === 404 &&
      path === "/manager/employees/with-account"
    ) {
      throw createApiError(
        "Employee account registration endpoint was not found. " +
        "Add POST /api/fingerprint/manager/employees/with-account " +
        "to your Spring Boot controller.",
        404,
        path
      );
    }

    // ===============================================
    // 404 OUTLET SHIFT REPORTING
    // ===============================================

    if (
      response.status === 404 &&
      path === "/manager/outlet-shifts"
    ) {
      throw createApiError(
        "The Outlet Manager shift reporting endpoint was not found. " +
        "Check GET /api/fingerprint/manager/outlet-shifts " +
        "in FingerprintManagementController and restart Spring Boot.",
        404,
        path
      );
    }

    // ===============================================
    // 404 EMPLOYEE REMOVAL
    // ===============================================

    if (
      response.status === 404 &&
      /^\/manager\/employees\/\d+$/.test(path)
    ) {
      throw createApiError(
        "Employee removal endpoint was not found. " +
        "Check that DELETE /api/fingerprint/manager/employees/{id} " +
        "is implemented in FingerprintManagementController.",
        404,
        path
      );
    }

    // ===============================================
    // OTHER BACKEND ERRORS
    // ===============================================

    throw createApiError(
      backendMessage ||
        `Request failed (HTTP ${response.status}).`,
      response.status,
      path
    );
  }

  return data;
}

// =====================================================
// DATE AND TIME
// =====================================================

function parseDateTime(value, factoryLocal = false) {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value === "number") {
    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? null
      : date;
  }

  const text = String(value).trim();

  const normalized = text
    .replace(" ", "T")
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2");

  const hasOffset =
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);

  const iso =
    factoryLocal && !hasOffset
      ? `${normalized}+05:30`
      : normalized;

  const date = new Date(iso);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

function formatDateTime(value) {
  if (!value) return "-";

  const date = parseDateTime(value);

  if (!date) {
    return String(value).replace("T", " ");
  }

  return date.toLocaleString("en-LK", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatAttendanceDateTime(value) {
  if (!value) return "-";

  const date = parseDateTime(value, true);

  if (!date) {
    return String(value).replace("T", " ");
  }

  return date.toLocaleString("en-LK", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatWorkDuration(value) {
  if (value == null) {
    return "-";
  }

  const minutes = Number(value);

  if (
    !Number.isFinite(minutes) ||
    minutes < 0
  ) {
    return "-";
  }

  return `${Math.floor(minutes / 60)}h ${Math.floor(
    minutes % 60
  )}m`;
}

// =====================================================
// UPDATED: FACTORY LOCAL ATTENDANCE DATE
//
// Converts timestamps into the Sri Lankan date.
// Used for attendance date filtering.
// =====================================================

function getAttendanceDate(value) {
  if (!value) {
    return "";
  }

  const text = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const date = parseDateTime(value, true);

  if (!date) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  const day = parts.find(
    (part) => part.type === "day"
  )?.value;

  return year && month && day
    ? `${year}-${month}-${day}`
    : "";
}

// =====================================================
// NEW: NORMALIZE ATTENDANCE SOURCE
// =====================================================

function normalizeSource(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// NEW: IDENTIFY OUTLET SHIFT ROWS
//
// The current /manager/attendance backend endpoint
// uses UNION ALL and includes Outlet Manager rows.
//
// The separate /manager/outlet-shifts endpoint also
// returns these records.
//
// This helper identifies rows that should not be
// added twice to the combined attendance register.
//
// Prefer the explicit attendanceSource field when
// the backend provides one.
//
// The role/slot fallback supports the current
// FingerprintManagementController.java.
// =====================================================

function isOutletAttendanceRecord(record) {
  const source = normalizeSource(
    record?.attendanceSource ||
      record?.attendanceType ||
      record?.source
  );

  if (
    source === "OUTLET_SHIFT" ||
    source === "OUTLET_MANAGER_SHIFT"
  ) {
    return true;
  }

  if (
    source === "FINGERPRINT" ||
    source === "FINGERPRINT_ATTENDANCE"
  ) {
    return false;
  }

  const role = normalizeSource(
    record?.employeeRole
  );

  return (
    role === "OUTLET_MANAGER" &&
    record?.fingerprintSlot == null
  );
}

// =====================================================
// NEW: IDENTIFY ACTIVE OUTLET SHIFT
//
// Compatible with:
// - status = ACTIVE
// - active = true
// - attendanceStatus = CHECKED_IN
//
// A shift with an ending time is not active.
// =====================================================

function isActiveOutletShift(shift) {
  const endedAt =
    shift?.endedAt ??
    shift?.ended_at ??
    shift?.checkOutTime ??
    null;

  if (endedAt != null && endedAt !== "") {
    return false;
  }

  const status = normalizeSource(
    shift?.status
  );

  if (status) {
    return status === "ACTIVE";
  }

  if (typeof shift?.active === "boolean") {
    return shift.active;
  }

  return (
    normalizeSource(
      shift?.attendanceStatus
    ) === "CHECKED_IN"
  );
}

// =====================================================
// OUTLET MANAGER SHIFT NORMALIZATION
//
// UPDATED:
//
// Compatible with the corrected
// FingerprintManagementController.java.
//
// Converts outlet shifts into the common attendance
// register structure without inserting additional
// rows into PostgreSQL.
// =====================================================

function normalizeOutletShift(shift) {
  const shiftId =
    shift?.shiftId ??
    shift?.id ??
    shift?.attendanceId ??
    null;

  const managerUserId =
    shift?.managerUserId ??
    shift?.manager_user_id ??
    shift?.managerId ??
    null;

  const employeeId =
    shift?.employeeId ??
    shift?.employee_id ??
    null;

  const managerName =
    shift?.managerName ||
    shift?.employeeName ||
    shift?.fullName ||
    shift?.managerEmail ||
    shift?.email ||
    "Outlet Manager";

  const startedAt =
    shift?.startedAt ??
    shift?.started_at ??
    shift?.checkInTime ??
    null;

  const endedAt =
    shift?.endedAt ??
    shift?.ended_at ??
    shift?.checkOutTime ??
    null;

  const workSecondsValue =
    shift?.workSeconds ??
    shift?.work_seconds ??
    null;

  const workSeconds =
    workSecondsValue == null
      ? null
      : Number(workSecondsValue);

  const workMinutesValue =
    shift?.workMinutes ??
    shift?.work_minutes ??
    null;

  const status = normalizeSource(
    shift?.status
  );

  const active =
    isActiveOutletShift(shift);

  let workMinutes = null;

  // Prefer server-calculated working minutes.

  if (
    workMinutesValue != null &&
    Number.isFinite(Number(workMinutesValue)) &&
    Number(workMinutesValue) >= 0
  ) {
    workMinutes = Math.floor(
      Number(workMinutesValue)
    );

  } else if (
    workSeconds != null &&
    Number.isFinite(workSeconds) &&
    workSeconds >= 0
  ) {
    workMinutes = Math.floor(
      workSeconds / 60
    );

  } else if (startedAt) {

    // Fallback duration calculation when the
    // server does not provide workSeconds.

    const startDate =
      parseDateTime(startedAt, true);

    const endDate = endedAt
      ? parseDateTime(endedAt, true)
      : active
        ? new Date()
        : null;

    if (startDate && endDate) {
      workMinutes = Math.max(
        0,
        Math.floor(
          (
            endDate.getTime() -
            startDate.getTime()
          ) / 60000
        )
      );
    }
  }

  const completed =
    endedAt != null ||
    status === "COMPLETED" ||
    normalizeSource(
      shift?.attendanceStatus
    ) === "CHECKED_OUT";

  const attendanceStatus = completed
    ? "CHECKED_OUT"
    : active
      ? "CHECKED_IN"
      : status || "UNKNOWN";

  return {
    recordKey:
      `outlet-shift-${shiftId}`,

    attendanceId:
      `OS-${shiftId ?? "—"}`,

    shiftId,

    managerUserId,

    employeeId,

    employeeName:
      managerName,

    employeeRole:
      "Outlet Manager",

    fingerprintSlot:
      null,

    checkInTime:
      startedAt,

    checkOutTime:
      endedAt,

    workMinutes,

    attendanceStatus,

    attendanceType:
      "OUTLET SHIFT",

    attendanceSource:
      "OUTLET_SHIFT",

    outletName:
      shift?.outletName ||
      shift?.outlet_name ||
      "Outlet not specified",

    shiftDate:
      shift?.shiftDate ??
      shift?.shift_date ??
      getAttendanceDate(startedAt),

    originalShiftStatus:
      status ||
      (completed
        ? "COMPLETED"
        : active
          ? "ACTIVE"
          : "UNKNOWN"),

    active,

    workSeconds,
  };
}

// =====================================================
// NEW: VALIDATE ARRAY RESPONSE
// =====================================================

function requireArrayResponse(data, description) {
  if (!Array.isArray(data)) {
    throw new Error(
      `${description} API must return an array.`
    );
  }

  return data;
}

// =====================================================
// NEW: REMOVE DUPLICATE OUTLET SHIFT IDS
// =====================================================

function uniqueOutletShifts(rows) {
  const unique = new Map();

  for (const row of rows) {
    const id =
      row?.shiftId ??
      row?.id ??
      null;

    if (
      id == null ||
      String(id).trim() === ""
    ) {
      throw new Error(
        "Outlet shift response contains a missing shift ID."
      );
    }

    unique.set(String(id), row);
  }

  return [...unique.values()];
}

// =====================================================
// STATUS BADGE
// =====================================================

function StatusBadge({ status }) {
  const value = String(
    status || "UNKNOWN"
  ).toUpperCase();

  const colors = {
    ACTIVE: "bg-emerald-100 text-emerald-700",
    INACTIVE: "bg-slate-200 text-slate-600",
    SUCCESS: "bg-emerald-100 text-emerald-700",
    FAILED: "bg-red-100 text-red-700",
    PENDING: "bg-amber-100 text-amber-700",
    PROCESSING: "bg-blue-100 text-blue-700",
    CHECK_IN: "bg-emerald-100 text-emerald-700",
    CHECK_OUT: "bg-[#EDF1FF] text-[#3654FF]",
    ALREADY_RECORDED: "bg-slate-200 text-slate-700",
    CHECKED_IN: "bg-emerald-100 text-emerald-700",
    CHECKED_OUT: "bg-[#EDF1FF] text-[#3654FF]",
    COMPLETED: "bg-[#EDF1FF] text-[#3654FF]",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold ${
        colors[value] ||
        "bg-slate-100 text-slate-600"
      }`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

// =====================================================
// SUMMARY CARD
// =====================================================

function SummaryCard({
  icon: Icon,
  label,
  value,
  description,
}) {
  return (
    <div className={cardClass}>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">
          {label}
        </span>

        <div className="rounded-xl bg-[#EDF1FF] p-2.5 text-[#3654FF]">
          <Icon size={19} />
        </div>
      </div>

      <p className="text-3xl font-bold text-[#17265B]">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>
    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function FingerprintManagement() {

  // ===================================================
  // EMPLOYEE AND DEVICE STATES
  // ===================================================

  const [employees, setEmployees] =
    useState([]);

  const [commands, setCommands] =
    useState([]);

  const [recentScans, setRecentScans] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const initialLoad = useRef(true);

  const requestInProgress =
    useRef(false);

  // ===================================================
  // FINGERPRINT ATTENDANCE STATES
  // ===================================================

  const [
    attendanceRecords,
    setAttendanceRecords,
  ] = useState([]);

  // ===================================================
  // OUTLET MANAGER SHIFT STATES
  // ===================================================

  const [
    outletShiftRecords,
    setOutletShiftRecords,
  ] = useState([]);

  const [
    outletShiftError,
    setOutletShiftError,
  ] = useState("");

  // NEW:
  // Distinguishes an unavailable API from a valid
  // response containing zero outlet shifts.

  const [
    outletShiftsLoaded,
    setOutletShiftsLoaded,
  ] = useState(false);

  const [
    outletShiftsUpdatedAt,
    setOutletShiftsUpdatedAt,
  ] = useState(null);

  // ===================================================
  // ATTENDANCE FILTER STATES
  // ===================================================

  const [
    attendanceSearch,
    setAttendanceSearch,
  ] = useState("");

  const [
    attendanceStatusFilter,
    setAttendanceStatusFilter,
  ] = useState("all");

  const [
    attendanceDateFilter,
    setAttendanceDateFilter,
  ] = useState("");

  const [
    attendanceError,
    setAttendanceError,
  ] = useState("");

  // ===================================================
  // REGISTRATION STATES
  // ===================================================

  const [
    showAddEmployee,
    setShowAddEmployee,
  ] = useState(false);

  const [
    employeeForm,
    setEmployeeForm,
  ] = useState(initialEmployeeForm);

  const [
    showPassword,
    setShowPassword,
  ] = useState(false);

  // ===================================================
  // FINGERPRINT ENROLLMENT STATES
  // ===================================================

  const [
    selectedEmployeeId,
    setSelectedEmployeeId,
  ] = useState("");

  const [
    selectedSlot,
    setSelectedSlot,
  ] = useState("1");

  const [
    employeeSearch,
    setEmployeeSearch,
  ] = useState("");

  // ===================================================
  // NOTIFICATIONS AND ACTION STATUS
  // ===================================================

  const [
    processingAction,
    setProcessingAction,
  ] = useState("");

  const [
    notice,
    setNotice,
  ] = useState("");

  const [
    noticeType,
    setNoticeType,
  ] = useState("success");

  function showNotice(
    message,
    type = "success"
  ) {
    setNotice(message);
    setNoticeType(type);
  }

  // ===================================================
  // LOAD EXISTING DATA, ATTENDANCE AND OUTLET SHIFTS
  //
  // UPDATED:
  //
  // 1. Retrieves all existing employee information.
  // 2. Retrieves the combined backend attendance.
  // 3. Retrieves dedicated outlet shift details.
  // 4. Handles each request independently.
  // 5. Prevents invalid responses being interpreted
  //    as successful empty arrays.
  // ===================================================

  const loadData = useCallback(
    async (showLoading = false) => {
      if (requestInProgress.current) {
        return false;
      }

      requestInProgress.current = true;

      if (showLoading) {
        setRefreshing(true);
      }

      try {
        const [
          employeeResult,
          commandResult,
          scanResult,
          attendanceResult,
          outletShiftResult,
        ] = await Promise.allSettled([

          fingerprintRequest(
            "/manager/employees"
          ),

          fingerprintRequest(
            "/manager/commands"
          ),

          fingerprintRequest(
            "/manager/recent-scans"
          ),

          fingerprintRequest(
            "/manager/attendance"
          ).then((data) =>
            requireArrayResponse(
              data,
              "Attendance"
            )
          ),

          fingerprintRequest(
            "/manager/outlet-shifts"
          ).then((data) =>
            uniqueOutletShifts(
              requireArrayResponse(
                data,
                "Outlet shift"
              )
            )
          ),
        ]);

        // -----------------------------------------------
        // EMPLOYEES
        // -----------------------------------------------

        if (
          employeeResult.status === "fulfilled"
        ) {
          setEmployees(
            Array.isArray(employeeResult.value)
              ? employeeResult.value
              : []
          );
        }

        // -----------------------------------------------
        // FINGERPRINT COMMANDS
        // -----------------------------------------------

        if (
          commandResult.status === "fulfilled"
        ) {
          setCommands(
            Array.isArray(commandResult.value)
              ? commandResult.value
              : []
          );
        }

        // -----------------------------------------------
        // RECENT FINGERPRINT SCANS
        // -----------------------------------------------

        if (
          scanResult.status === "fulfilled"
        ) {
          setRecentScans(
            Array.isArray(scanResult.value)
              ? scanResult.value
              : []
          );
        }

        // -----------------------------------------------
        // EMPLOYEE ATTENDANCE
        //
        // Keep the backend response intact here.
        // Duplicate outlet rows are filtered later.
        // -----------------------------------------------

        if (
          attendanceResult.status === "fulfilled"
        ) {
          setAttendanceRecords(
            attendanceResult.value
          );

          setAttendanceError("");

        } else {
          if (
            attendanceResult.reason?.status === 401 ||
            attendanceResult.reason?.status === 403
          ) {
            setAttendanceRecords([]);
          }

          setAttendanceError(
            attendanceResult.reason?.message ||
              "Failed to load fingerprint attendance."
          );
        }

        // -----------------------------------------------
        // OUTLET MANAGER SHIFTS
        // -----------------------------------------------

        if (
          outletShiftResult.status === "fulfilled"
        ) {
          setOutletShiftRecords(
            outletShiftResult.value
          );

          setOutletShiftsLoaded(true);

          setOutletShiftError("");

          setOutletShiftsUpdatedAt(
            new Date().toISOString()
          );

        } else {

          // Do not display unauthorized data from
          // an earlier successful request.

          if (
            outletShiftResult.reason?.status === 401 ||
            outletShiftResult.reason?.status === 403
          ) {
            setOutletShiftRecords([]);

            setOutletShiftsLoaded(false);

            setOutletShiftsUpdatedAt(null);
          }

          setOutletShiftError(
            outletShiftResult.reason?.message ||
              "Failed to load Outlet Manager shifts."
          );
        }

        // -----------------------------------------------
        // EXISTING API FAILURE HANDLING
        // -----------------------------------------------

        const failedExisting = [
          employeeResult,
          commandResult,
          scanResult,
        ].find(
          (result) =>
            result.status === "rejected"
        );

        if (failedExisting) {
          if (
            showLoading ||
            initialLoad.current
          ) {
            showNotice(
              failedExisting.reason?.message ||
                "Failed to refresh fingerprint records.",
              "error"
            );
          }

          return false;
        }

        setNotice((current) =>
          current.startsWith("Cannot connect") ||
          current.startsWith("Failed to refresh")
            ? ""
            : current
        );

        return (
          attendanceResult.status === "fulfilled" &&
          outletShiftResult.status === "fulfilled"
        );

      } finally {

        requestInProgress.current = false;

        initialLoad.current = false;

        setLoading(false);

        setRefreshing(false);
      }
    },
    []
  );

  // ===================================================
  // AUTOMATIC REFRESH EVERY FIVE SECONDS
  // ===================================================

  useEffect(() => {
    loadData();

    const interval = setInterval(() => {
      loadData();
    }, REFRESH_INTERVAL);

    return () => {
      clearInterval(interval);
    };
  }, [loadData]);

  // ===================================================
  // SUMMARY CALCULATIONS
  // ===================================================

  const activeEmployees = useMemo(
    () =>
      employees.filter(
        (employee) =>
          employee.status === "ACTIVE"
      ),
    [employees]
  );

  const enrolledEmployees = useMemo(
    () =>
      employees.filter(
        (employee) =>
          employee.fingerprintSlot != null
      ),
    [employees]
  );

  const pendingCommands = useMemo(
    () =>
      commands.filter(
        (command) =>
          command.status === "PENDING" ||
          command.status === "PROCESSING"
      ),
    [commands]
  );

  // ===================================================
  // EMPLOYEE SEARCH
  // ===================================================

  const filteredEmployees = useMemo(() => {
    const search =
      employeeSearch.trim().toLowerCase();

    if (!search) {
      return employees;
    }

    return employees.filter((employee) => {
      const text = [
        employee.employeeId,
        employee.fullName,
        employee.role,
        employee.status,
        employee.fingerprintSlot,
      ]
        .join(" ")
        .toLowerCase();

      return text.includes(search);
    });
  }, [
    employees,
    employeeSearch,
  ]);

  // ===================================================
  // NEW: FINGERPRINT-ONLY ATTENDANCE RECORDS
  //
  // IMPORTANT DUPLICATION FIX
  //
  // /manager/attendance includes fingerprint records
  // and outlet shifts through UNION ALL.
  //
  // Remove the outlet shift rows from this source.
  // Dedicated outlet shift records are added separately.
  // ===================================================

  const fingerprintAttendanceRecords =
    useMemo(
      () =>
        attendanceRecords.filter(
          (record) =>
            !isOutletAttendanceRecord(record)
        ),
      [attendanceRecords]
    );

  // ===================================================
  // NEW: NORMALIZED OUTLET ATTENDANCE RECORDS
  //
  // Use the dedicated reporting endpoint as the
  // authoritative source of outlet information.
  // ===================================================

  const normalizedOutletAttendance =
    useMemo(
      () =>
        outletShiftRecords.map(
          normalizeOutletShift
        ),
      [outletShiftRecords]
    );

  // ===================================================
  // COMBINED ATTENDANCE REGISTER
  //
  // UPDATED:
  //
  // Fingerprint-only rows + dedicated outlet shifts.
  //
  // The same outlet shift is not added twice.
  //
  // Distinct React keys are used because a fingerprint
  // attendance ID and outlet shift ID can be identical.
  // ===================================================

  const combinedAttendanceRecords =
    useMemo(() => {

      const fingerprintRows =
        fingerprintAttendanceRecords.map(
          (record) => ({
            ...record,

            recordKey:
              `fingerprint-${record.attendanceId}`,

            attendanceType:
              "FINGERPRINT",

            attendanceSource:
              "FINGERPRINT",

            outletName:
              "",

            attendanceStatus:
              record.checkOutTime != null
                ? "CHECKED_OUT"
                : "CHECKED_IN",
          })
        );

      const combined = [
        ...fingerprintRows,
        ...normalizedOutletAttendance,
      ];

      combined.sort((a, b) => {
        const dateA = parseDateTime(
          a.checkInTime,
          true
        );

        const dateB = parseDateTime(
          b.checkInTime,
          true
        );

        return (
          (dateB?.getTime() || 0) -
          (dateA?.getTime() || 0)
        );
      });

      return combined;

    }, [
      fingerprintAttendanceRecords,
      normalizedOutletAttendance,
    ]);

  // ===================================================
  // COMBINED ATTENDANCE SUMMARY
  // ===================================================

  const checkedInCount = useMemo(
    () =>
      combinedAttendanceRecords.filter(
        (record) =>
          record.attendanceStatus === "CHECKED_IN"
      ).length,
    [combinedAttendanceRecords]
  );

  const checkedOutCount = useMemo(
    () =>
      combinedAttendanceRecords.filter(
        (record) =>
          record.attendanceStatus === "CHECKED_OUT"
      ).length,
    [combinedAttendanceRecords]
  );

  // ===================================================
  // UPDATED: CURRENTLY ACTIVE OUTLET SHIFTS
  //
  // Counts only shifts without an ending time
  // that are marked as ACTIVE by the backend.
  // ===================================================

  const outletActiveShiftCount =
    useMemo(
      () =>
        outletShiftRecords.filter(
          isActiveOutletShift
        ).length,
      [outletShiftRecords]
    );

  // ===================================================
  // NEW: OUTLET SUMMARY DISPLAY VALUES
  //
  // If the API is unavailable, display a dash
  // instead of a misleading zero.
  // ===================================================

  const outletShiftDisplayCount =
    outletShiftsLoaded && !outletShiftError
      ? outletShiftRecords.length
      : "—";

  const activeOutletShiftDisplayCount =
    outletShiftsLoaded && !outletShiftError
      ? outletActiveShiftCount
      : "—";

  // ===================================================
  // ATTENDANCE SEARCH AND FILTERS
  // ===================================================

  const filteredAttendance =
    useMemo(() => {
      const search =
        attendanceSearch.trim().toLowerCase();

      return combinedAttendanceRecords.filter(
        (record) => {

          const searchable = [
            record.attendanceId,
            record.employeeId,
            record.managerUserId,
            record.employeeName,
            record.employeeRole,
            record.fingerprintSlot,
            record.attendanceStatus,
            record.attendanceType,
            record.outletName,
          ]
            .join(" ")
            .toLowerCase();

          const workingDate =
            record.shiftDate
              ? getAttendanceDate(
                  record.shiftDate
                )
              : getAttendanceDate(
                  record.checkInTime
                );

          return (
            searchable.includes(search) &&

            (
              attendanceStatusFilter === "all" ||
              record.attendanceStatus ===
                attendanceStatusFilter
            ) &&

            (
              attendanceDateFilter === "" ||
              workingDate === attendanceDateFilter
            )
          );
        }
      );

    }, [
      combinedAttendanceRecords,
      attendanceSearch,
      attendanceStatusFilter,
      attendanceDateFilter,
    ]);

  // ===================================================
  // ENROLLMENT VALIDATION
  // ===================================================

  const selectedEmployee = employees.find(
    (employee) =>
      String(employee.employeeId) ===
      String(selectedEmployeeId)
  );

  const selectedSlotNumber =
    selectedSlot.trim() === ""
      ? NaN
      : Number(selectedSlot);

  const selectedSlotInDatabase =
    employees.some(
      (employee) =>
        employee.fingerprintSlot != null &&
        Number(employee.fingerprintSlot) ===
          selectedSlotNumber
    );

  const selectedSlotReserved =
    pendingCommands.some(
      (command) =>
        Number(command.fingerprintSlot) ===
          selectedSlotNumber
    );

  const selectedEmployeeHasCommand =
    pendingCommands.some(
      (command) =>
        String(command.employeeId) ===
        String(selectedEmployeeId)
    );

  const enrollmentAllowed =
    selectedEmployee &&
    selectedEmployee.status === "ACTIVE" &&
    selectedEmployee.fingerprintSlot == null &&
    !selectedEmployeeHasCommand &&
    Number.isInteger(selectedSlotNumber) &&
    selectedSlotNumber >= 1 &&
    selectedSlotNumber <= MAX_FINGERPRINT_SLOT &&
    !selectedSlotInDatabase &&
    !selectedSlotReserved &&
    !processingAction;

  // ===================================================
  // EMPLOYEE FORM HELPERS
  // ===================================================

  function updateEmployeeForm(field, value) {
    setEmployeeForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function resetEmployeeForm() {
    setEmployeeForm({
      ...initialEmployeeForm,
    });

    setShowPassword(false);
  }

  function closeEmployeeForm() {
    setShowAddEmployee(false);
    resetEmployeeForm();
  }

  // ===================================================
  // EMPLOYEE REGISTRATION WITH ACCOUNT + PAY
  // ===================================================

  async function createEmployee(event) {
    event.preventDefault();

    if (processingAction) {
      return;
    }

    const fullName =
      employeeForm.fullName.trim();

    const role =
      employeeForm.role.trim();

    if (!fullName || !role) {
      showNotice(
        "Employee name and role are required.",
        "error"
      );

      return;
    }

    if (employeeForm.createLogin) {

      const email =
        employeeForm.email.trim();

      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ) {
        showNotice(
          "Enter a valid employee email address.",
          "error"
        );

        return;
      }

      if (
        employeeForm.password.length < 12
      ) {
        showNotice(
          "The initial password must contain at least 12 characters.",
          "error"
        );

        return;
      }
    }

    const payType =
      employeeForm.payType;

    const hourlyRate =
      Number(employeeForm.hourlyRate);

    const monthlyBasicSalary =
      Number(
        employeeForm.monthlyBasicSalary
      );

    const standardDailyHours =
      Number(
        employeeForm.standardDailyHours
      );

    const overtimeMultiplier =
      Number(
        employeeForm.overtimeMultiplier
      );

    if (
      !Number.isFinite(standardDailyHours) ||
      standardDailyHours <= 0 ||
      standardDailyHours > 24 ||
      !Number.isFinite(overtimeMultiplier) ||
      overtimeMultiplier < 1
    ) {
      showNotice(
        "Enter valid daily working hours and overtime multiplier.",
        "error"
      );

      return;
    }

    if (
      payType === "HOURLY" &&
      (
        employeeForm.hourlyRate === "" ||
        !Number.isFinite(hourlyRate) ||
        hourlyRate < 0
      )
    ) {
      showNotice(
        "Enter a valid hourly salary rate.",
        "error"
      );

      return;
    }

    if (
      payType === "MONTHLY" &&
      (
        employeeForm.monthlyBasicSalary === "" ||
        !Number.isFinite(monthlyBasicSalary) ||
        monthlyBasicSalary < 0
      )
    ) {
      showNotice(
        "Enter a valid monthly basic salary.",
        "error"
      );

      return;
    }

    setProcessingAction("create");

    try {
      const response =
        await fingerprintRequest(
          "/manager/employees/with-account",
          {
            method: "POST",

            body: JSON.stringify({
              fullName,

              role,

              phone:
                employeeForm.phone.trim(),

              address:
                employeeForm.address.trim(),

              createLogin:
                employeeForm.createLogin,

              email:
                employeeForm.createLogin
                  ? employeeForm.email.trim()
                  : null,

              password:
                employeeForm.createLogin
                  ? employeeForm.password
                  : null,

              payType,

              hourlyRate:
                payType === "HOURLY"
                  ? hourlyRate
                  : 0,

              monthlyBasicSalary:
                payType === "MONTHLY"
                  ? monthlyBasicSalary
                  : null,

              standardDailyHours,

              overtimeMultiplier,
            }),
          }
        );

      const employeeId =
        response?.employeeId;

      showNotice(
        `Employee "${fullName}" registered successfully.` +
          (
            response?.loginCreated
              ? " The employee login account was also created."
              : ""
          ) +
          " You can now enroll their fingerprint."
      );

      setShowAddEmployee(false);

      resetEmployeeForm();

      if (employeeId != null) {
        setSelectedEmployeeId(
          String(employeeId)
        );
      }

      await loadData();

    } catch (error) {
      showNotice(
        error.message,
        "error"
      );

    } finally {
      setProcessingAction("");
    }
  }

  // ===================================================
  // ENROLL FINGERPRINT
  // ===================================================

  async function requestEnrollment() {
    if (!enrollmentAllowed) {

      showNotice(
        "Select an active employee without a fingerprint and choose an unused slot between 1 and 127.",
        "error"
      );

      return;
    }

    const employeeId =
      selectedEmployee.employeeId;

    const employeeName =
      selectedEmployee.fullName;

    const confirmed = window.confirm(
      `Enroll a fingerprint for ${employeeName} in slot ${selectedSlotNumber}?\n\n` +
        "First verify this slot is empty on the AS608 sensor.\n\n" +
        "After confirming, follow the ESP32 LCD instructions."
    );

    if (!confirmed) {
      return;
    }

    setProcessingAction("enroll");

    try {
      await fingerprintRequest(
        `/manager/employees/${employeeId}/enroll`,
        {
          method: "POST",

          body: JSON.stringify({
            fingerprintSlot:
              selectedSlotNumber,
          }),
        }
      );

      showNotice(
        `Enrollment queued for ${employeeName} in slot ${selectedSlotNumber}. Scan the same finger twice when instructed by the ESP32.`
      );

      await loadData();

    } catch (error) {
      showNotice(
        error.message,
        "error"
      );

    } finally {
      setProcessingAction("");
    }
  }

  // ===================================================
  // REMOVE FINGERPRINT
  //
  // This only removes the sensor template.
  // It does NOT remove or archive the employee.
  // ===================================================

  async function removeFingerprint(employee) {
    const slot =
      employee.fingerprintSlot;

    if (slot == null) {
      return;
    }

    const confirmed = window.confirm(
      `Remove fingerprint slot ${slot} for ${employee.fullName}?\n\n` +
        "The employee and attendance history will be preserved. " +
        "Only the fingerprint template will be removed from the sensor."
    );

    if (!confirmed) {
      return;
    }

    setProcessingAction(
      `remove-${employee.employeeId}`
    );

    try {
      await fingerprintRequest(
        `/manager/employees/${employee.employeeId}/remove-fingerprint`,
        {
          method: "POST",
        }
      );

      showNotice(
        `Fingerprint deletion queued for ${employee.fullName}.`
      );

      await loadData();

    } catch (error) {
      showNotice(
        error.message,
        "error"
      );

    } finally {
      setProcessingAction("");
    }
  }

  // ===================================================
  // DEACTIVATE EMPLOYEE
  // ===================================================

  async function deactivateEmployee(employee) {

    const confirmed = window.confirm(
      `Deactivate ${employee.fullName}?\n\n` +
        "Fingerprint attendance will no longer be accepted. " +
        "Previous attendance records will be preserved. " +
        "The employee will remain in the employee list."
    );

    if (!confirmed) {
      return;
    }

    setProcessingAction(
      `deactivate-${employee.employeeId}`
    );

    try {
      await fingerprintRequest(
        `/manager/employees/${employee.employeeId}/deactivate`,
        {
          method: "POST",
        }
      );

      showNotice(
        `${employee.fullName} deactivated successfully.`
      );

      await loadData();

    } catch (error) {
      showNotice(
        error.message,
        "error"
      );

    } finally {
      setProcessingAction("");
    }
  }

  // ===================================================
  // REMOVE / ARCHIVE EMPLOYEE
  //
  // DELETE /api/fingerprint/manager/employees/{id}
  //
  // Archives the employee in the backend.
  // Does not permanently delete historical records.
  // ===================================================

  async function removeEmployee(employee) {
    if (!employee?.employeeId) {
      showNotice(
        "Invalid employee ID. Cannot remove this employee.",
        "error"
      );

      return;
    }

    const confirmed = window.confirm(
      `Remove employee "${employee.fullName}"?\n\n` +
        "This will archive the employee from active employee management.\n\n" +
        "The employee's login account will be disabled and their fingerprint will be removed from the sensor.\n\n" +
        "IMPORTANT: Previous attendance, payroll, leave and other historical records will be preserved. The employee will no longer appear in the normal employee list.\n\n" +
        "Do you want to continue?"
    );

    if (!confirmed) {
      return;
    }

    const employeeId =
      employee.employeeId;

    setProcessingAction(
      `archive-${employeeId}`
    );

    try {
      await fingerprintRequest(
        `/manager/employees/${employeeId}`,
        {
          method: "DELETE",
        }
      );

      setEmployees((current) =>
        current.filter(
          (item) =>
            String(item.employeeId) !==
            String(employeeId)
        )
      );

      setSelectedEmployeeId((current) =>
        String(current) ===
        String(employeeId)
          ? ""
          : current
      );

      showNotice(
        `${employee.fullName} has been archived successfully. Historical records have been preserved.`
      );

      await loadData();

    } catch (error) {
      showNotice(
        error.message ||
          "Failed to archive the employee.",
        "error"
      );

    } finally {
      setProcessingAction("");
    }
  }

  // ===================================================
  // RENDER COMPONENT
  // ===================================================

  return (
    <div className="space-y-5">

      {/* =========================================== */}
      {/* HEADER */}
      {/* =========================================== */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>

          <div className="mb-2 flex items-center gap-2">
            <Fingerprint
              size={26}
              className="text-[#3654FF]"
            />

            <h2 className="text-2xl font-extrabold text-[#17265B] sm:text-3xl">
              Fingerprint Management
            </h2>
          </div>

          <p className="max-w-2xl text-xs leading-6 text-slate-500">
            Register employees, create their login accounts,
            configure salary details, enroll fingerprints,
            and monitor check-in and checkout attendance.
            Outlet Manager work shifts are also included
            in the attendance register.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className={secondaryButton}
          >
            <RefreshCw
              size={16}
              className={
                refreshing ? "animate-spin" : ""
              }
            />

            Refresh
          </button>

          <button
            type="button"
            onClick={() =>
              setShowAddEmployee(true)
            }
            className={primaryButton}
          >
            <UserPlus size={17} />
            Add Employee
          </button>
        </div>
      </div>

      {/* =========================================== */}
      {/* NOTIFICATION */}
      {/* =========================================== */}

      {notice && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            noticeType === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <div className="flex items-start gap-2">

            {noticeType === "error" ? (
              <AlertCircle
                size={18}
                className="mt-0.5 shrink-0"
              />
            ) : (
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0"
              />
            )}

            <span>{notice}</span>
          </div>

          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* =========================================== */}
      {/* SUMMARY CARDS */}
      {/* =========================================== */}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

        <SummaryCard
          icon={Users}
          label="Total Employees"
          value={employees.length}
          description="Employees saved in PostgreSQL"
        />

        <SummaryCard
          icon={ShieldCheck}
          label="Active Employees"
          value={activeEmployees.length}
          description="Currently active staff members"
        />

        <SummaryCard
          icon={Fingerprint}
          label="Enrolled Fingerprints"
          value={enrolledEmployees.length}
          description="Employees with assigned sensor slots"
        />

        <SummaryCard
          icon={Clock3}
          label="Pending Commands"
          value={pendingCommands.length}
          description="Waiting for ESP32 confirmation"
        />
      </div>

      {/* =========================================== */}
      {/* OUTLET MANAGER SHIFT SUMMARY - UPDATED */}
      {/* =========================================== */}

      <div className="grid gap-3 sm:grid-cols-2">

        <div className={cardClass}>

          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Outlet Manager Shift Records
            </span>

            <div className="rounded-xl bg-[#EDF1FF] p-2.5 text-[#3654FF]">
              <Clock3 size={19} />
            </div>
          </div>

          <p className="text-3xl font-bold text-[#17265B]">
            {outletShiftDisplayCount}
          </p>

          <p className="mt-2 text-xs text-slate-500">
            {outletShiftError
              ? "Unable to retrieve current outlet shift records"
              : loading
                ? "Loading outlet shift records..."
                : "Retrieved from outlet_manager_shifts"}
          </p>

          {!outletShiftError &&
            outletShiftsUpdatedAt && (
              <p className="mt-2 text-[11px] text-slate-400">
                Last updated:{" "}
                {formatDateTime(
                  outletShiftsUpdatedAt
                )}
              </p>
            )}
        </div>

        <div className={cardClass}>

          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Currently Active Outlet Shifts
            </span>

            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <Activity size={19} />
            </div>
          </div>

          <p className="text-3xl font-bold text-[#17265B]">
            {activeOutletShiftDisplayCount}
          </p>

          <p className="mt-2 text-xs text-slate-500">
            Outlet Managers currently on duty
          </p>

          {!outletShiftError &&
            outletShiftsLoaded &&
            outletActiveShiftCount > 0 && (
              <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />

                Active outlet shifts detected
              </div>
            )}

          {outletShiftError && (
            <p className="mt-2 text-xs font-semibold text-amber-700">
              Current active shift count is unavailable.
            </p>
          )}
        </div>
      </div>

      {/* =========================================== */}
      {/* ADD EMPLOYEE FORM */}
      {/* =========================================== */}

      {showAddEmployee && (
        <section className={cardClass}>

          <div className="mb-5 flex items-start justify-between gap-3">
            <div>

              <div className="flex items-center gap-2">
                <UserPlus
                  size={21}
                  className="text-[#3654FF]"
                />

                <h3 className="text-lg font-bold text-[#17265B]">
                  Register New Employee
                </h3>
              </div>

              <p className="mt-2 text-xs text-slate-500">
                Create an employee record, configure salary,
                and optionally create an employee login.
              </p>
            </div>

            <button
              type="button"
              onClick={closeEmployeeForm}
              disabled={Boolean(processingAction)}
              className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"
              aria-label="Close employee form"
            >
              <X size={18} />
            </button>
          </div>

          <form
            onSubmit={createEmployee}
            className="space-y-5"
          >

            {/* EMPLOYEE PERSONAL DETAILS */}

            <div className="rounded-2xl border border-[#E5EAF5] bg-white p-4 sm:p-5">

              <div className="mb-4 flex items-center gap-2">
                <Users
                  size={18}
                  className="text-[#3654FF]"
                />

                <h4 className="text-sm font-bold text-[#17265B]">
                  Employee Information
                </h4>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Full Name *
                  </label>

                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={employeeForm.fullName}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "fullName",
                        event.target.value
                      )
                    }
                    placeholder="Employee full name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Employee Role *
                  </label>

                  <select
                    required
                    value={employeeForm.role}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "role",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >
                    {EMPLOYEE_ROLES.map(
                      (role) => (
                        <option
                          key={role}
                          value={role}
                        >
                          {role}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Phone Number
                  </label>

                  <input
                    type="tel"
                    maxLength={20}
                    value={employeeForm.phone}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "phone",
                        event.target.value
                      )
                    }
                    placeholder="07XXXXXXXX"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Address
                  </label>

                  <input
                    type="text"
                    maxLength={2000}
                    value={employeeForm.address}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "address",
                        event.target.value
                      )
                    }
                    placeholder="Employee address"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* EMPLOYEE LOGIN ACCOUNT */}

            <div className="rounded-2xl border border-[#E5EAF5] bg-[#F4F7FF] p-4 sm:p-5">

              <div className="flex flex-wrap items-start justify-between gap-3">

                <div className="flex items-center gap-2">
                  <LockKeyhole
                    size={19}
                    className="text-[#3654FF]"
                  />

                  <h4 className="text-sm font-bold text-[#17265B]">
                    Employee Login Account
                  </h4>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#17265B]">

                  <input
                    type="checkbox"
                    checked={employeeForm.createLogin}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "createLogin",
                        event.target.checked
                      )
                    }
                    className="h-4 w-4 accent-[#3654FF]"
                  />

                  Create Login
                </label>
              </div>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Employees with login accounts can access
                their own attendance and approved monthly
                salary through the employee dashboard.
              </p>

              {employeeForm.createLogin && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                      Employee Email *
                    </label>

                    <div className="relative">

                      <Mail
                        size={17}
                        className="absolute left-3 top-3 text-slate-400"
                      />

                      <input
                        type="email"
                        required
                        maxLength={254}
                        autoComplete="off"
                        value={employeeForm.email}
                        onChange={(event) =>
                          updateEmployeeForm(
                            "email",
                            event.target.value
                          )
                        }
                        placeholder="employee@example.com"
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                  </div>

                  <div>

                    <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                      Initial Password *
                    </label>

                    <div className="relative">
                      <LockKeyhole
                        size={17}
                        className="absolute left-3 top-3 text-slate-400"
                      />

                      <input
                        type={
                          showPassword
                            ? "text"
                            : "password"
                        }
                        required
                        minLength={12}
                        autoComplete="new-password"
                        value={employeeForm.password}
                        onChange={(event) =>
                          updateEmployeeForm(
                            "password",
                            event.target.value
                          )
                        }
                        placeholder="At least 12 characters"
                        className={`${inputClass} pl-10 pr-10`}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword(
                            (current) => !current
                          )
                        }
                        aria-label={
                          showPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        className="absolute right-3 top-3 text-slate-500 hover:text-[#3654FF]"
                      >
                        {showPassword ? (
                          <EyeOff size={17} />
                        ) : (
                          <Eye size={17} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#DAE3FF] bg-white p-3 text-xs leading-5 text-[#526589]">

                <ShieldCheck
                  size={17}
                  className="mt-0.5 shrink-0 text-[#3654FF]"
                />

                <p>
                  Initial passwords must be securely hashed
                  in Spring Boot. Employees should change
                  their password on first login. Existing
                  Admin, Factory Manager, Sales Manager,
                  and Delivery Person accounts should be
                  linked rather than duplicated.
                </p>
              </div>
            </div>

            {/* EMPLOYEE SALARY SETTINGS */}

            <div className="rounded-2xl border border-[#E5EAF5] bg-white p-4 sm:p-5">

              <div className="mb-4 flex items-center gap-2">
                <Wallet
                  size={19}
                  className="text-[#3654FF]"
                />

                <h4 className="text-sm font-bold text-[#17265B]">
                  Employee Salary Settings
                </h4>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Salary Type *
                  </label>

                  <select
                    value={employeeForm.payType}
                    onChange={(event) =>
                      updateEmployeeForm(
                        "payType",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  >

                    <option value="HOURLY">
                      Hourly Salary
                    </option>

                    <option value="MONTHLY">
                      Monthly Basic Salary
                    </option>
                  </select>
                </div>

                {employeeForm.payType === "HOURLY" ? (
                  <div>

                    <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                      Hourly Rate (LKR) *
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={employeeForm.hourlyRate}
                      onChange={(event) =>
                        updateEmployeeForm(
                          "hourlyRate",
                          event.target.value
                        )
                      }
                      placeholder="e.g. 500.00"
                      className={inputClass}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                      Monthly Basic Salary (LKR) *
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={
                        employeeForm.monthlyBasicSalary
                      }
                      onChange={(event) =>
                        updateEmployeeForm(
                          "monthlyBasicSalary",
                          event.target.value
                        )
                      }
                      placeholder="e.g. 50000.00"
                      className={inputClass}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Standard Daily Hours
                  </label>

                  <input
                    type="number"
                    min="0.5"
                    max="24"
                    step="0.5"
                    required
                    value={
                      employeeForm.standardDailyHours
                    }
                    onChange={(event) =>
                      updateEmployeeForm(
                        "standardDailyHours",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#17265B]">
                    Overtime Multiplier
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="0.1"
                    required
                    value={
                      employeeForm.overtimeMultiplier
                    }
                    onChange={(event) =>
                      updateEmployeeForm(
                        "overtimeMultiplier",
                        event.target.value
                      )
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-[#EDF1FF] p-4">

                <div className="mb-2 flex items-center gap-2 text-xs font-bold text-[#17265B]">

                  <BadgeCheck
                    size={16}
                    className="text-[#3654FF]"
                  />

                  EPF & ETF Payroll Information
                </div>

                <div className="grid gap-3 sm:grid-cols-3">

                  <div className="rounded-xl bg-white p-3">

                    <p className="text-[11px] text-slate-500">
                      Employee EPF
                    </p>

                    <p className="mt-1 text-lg font-bold text-[#3654FF]">
                      8%
                    </p>

                    <p className="text-[10px] text-slate-500">
                      Salary deduction
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3">

                    <p className="text-[11px] text-slate-500">
                      Employer EPF
                    </p>

                    <p className="mt-1 text-lg font-bold text-[#3654FF]">
                      12%
                    </p>

                    <p className="text-[10px] text-slate-500">
                      Company contribution
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3">

                    <p className="text-[11px] text-slate-500">
                      Employer ETF
                    </p>

                    <p className="mt-1 text-lg font-bold text-[#3654FF]">
                      3%
                    </p>

                    <p className="text-[10px] text-slate-500">
                      Company contribution
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-[11px] leading-5 text-[#526589]">
                  These are standard Sri Lankan contribution
                  rates. Final payroll must use legally
                  eligible earnings, approved working hours,
                  leave, holidays and other applicable
                  deductions. Employer contributions
                  must not be deducted from employee pay.
                </p>
              </div>
            </div>

            {/* SAVE ACTIONS */}

            <div className="flex flex-wrap gap-3">

              <button
                type="submit"
                disabled={Boolean(processingAction)}
                className={primaryButton}
              >
                {processingAction === "create" ? (
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />
                ) : (
                  <UserPlus size={16} />
                )}

                Save Employee
              </button>

              <button
                type="button"
                onClick={closeEmployeeForm}
                disabled={Boolean(processingAction)}
                className={secondaryButton}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {/* =========================================== */}
      {/* ENROLLMENT AND SUGGESTED SLOTS */}
      {/* =========================================== */}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">

        <section className="rounded-[22px] bg-[#17265B] p-5 text-white shadow-sm">

          <div className="mb-5 flex items-center gap-3">

            <div className="rounded-xl bg-white/15 p-3">
              <Fingerprint size={24} />
            </div>

            <div>
              <h3 className="text-xl font-bold">
                Enroll Fingerprint
              </h3>

              <p className="mt-1 text-xs text-blue-200">
                Assign an AS608 sensor slot to an employee
              </p>
            </div>
          </div>

          <div className="space-y-4">

            <div>
              <label className="mb-2 block text-xs font-semibold text-blue-100">
                Select Employee
              </label>

              <select
                value={selectedEmployeeId}
                onChange={(event) =>
                  setSelectedEmployeeId(
                    event.target.value
                  )
                }
                className={inputClass}
              >

                <option value="">
                  Select employee
                </option>

                {activeEmployees.map((employee) => (
                  <option
                    key={employee.employeeId}
                    value={employee.employeeId}
                  >
                    #{employee.employeeId} -{" "}
                    {employee.fullName} ({employee.role})

                    {employee.fingerprintSlot != null
                      ? ` - Slot ${employee.fingerprintSlot}`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-blue-100">
                Fingerprint Slot (1 - 127)
              </label>

              <input
                type="number"
                min="1"
                max={MAX_FINGERPRINT_SLOT}
                step="1"
                value={selectedSlot}
                onChange={(event) =>
                  setSelectedSlot(
                    event.target.value
                  )
                }
                className={inputClass}
              />

              {selectedSlotInDatabase && (
                <p className="mt-2 text-xs text-red-200">
                  This slot is already assigned to an employee.
                </p>
              )}

              {selectedSlotReserved && (
                <p className="mt-2 text-xs text-amber-200">
                  This slot already has a pending device command.
                </p>
              )}
            </div>

            {selectedEmployee?.fingerprintSlot != null && (
              <div className="rounded-xl bg-white/10 p-3 text-xs text-white">

                This employee already has fingerprint
                slot{" "}

                <strong>
                  {selectedEmployee.fingerprintSlot}
                </strong>

                . Remove the existing fingerprint before
                requesting another enrollment.
              </div>
            )}

            {selectedEmployeeHasCommand && (
              <div className="rounded-xl bg-amber-300/15 p-3 text-xs text-amber-100">
                A fingerprint command is already pending
                for this employee.
              </div>
            )}

            <div className="rounded-xl bg-white/10 p-3 text-xs leading-6 text-blue-100">

              <div className="mb-1 flex items-center gap-2 font-semibold">
                <Wifi size={15} />

                ESP32 Enrollment Instructions
              </div>

              Select an employee and unused fingerprint
              slot, then click <strong>Start Enrollment</strong>.
              Follow the LCD instructions and scan
              the same finger twice.
            </div>

            <button
              type="button"
              disabled={!enrollmentAllowed}
              onClick={requestEnrollment}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#88DBB4] px-4 py-3 text-sm font-bold text-[#17265B] transition hover:bg-[#A4E7C9] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {processingAction === "enroll" ? (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              ) : (
                <Fingerprint size={18} />
              )}

              Start Enrollment
            </button>

            <p className="text-[11px] text-blue-200">
              The fingerprint slot is assigned in
              PostgreSQL only after the ESP32 reports
              successful enrollment.
            </p>
          </div>
        </section>

        <aside className={cardClass}>

          <h3 className="text-xl font-bold text-[#17265B]">
            Suggested Fingerprint Slots
          </h3>

          <p className="mt-2 text-xs leading-5 text-slate-500">
            Suggested slots for your first four
            staff registrations. Confirm the slots
            are empty on the AS608 sensor.
          </p>

          <div className="mt-5 space-y-3">

            {SUGGESTED_SLOTS.map((item) => {

              const assignedEmployee =
                employees.find(
                  (employee) =>
                    employee.fingerprintSlot != null &&
                    Number(employee.fingerprintSlot) ===
                      item.slot
                );

              const reserved =
                pendingCommands.some(
                  (command) =>
                    Number(command.fingerprintSlot) ===
                      item.slot
                );

              return (
                <div
                  key={item.slot}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-3"
                >

                  <div className="flex items-center gap-3">

                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EDF1FF] text-sm font-bold text-[#3654FF]">
                      {String(item.slot).padStart(2, "0")}
                    </div>

                    <div>

                      <p className="text-xs font-bold text-[#17265B]">
                        {item.role}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-500">
                        {assignedEmployee
                          ? assignedEmployee.fullName
                          : reserved
                            ? "Command pending"
                            : "Not assigned in database"}
                      </p>
                    </div>
                  </div>

                  {assignedEmployee ? (
                    <StatusBadge status="SUCCESS" />

                  ) : reserved ? (
                    <StatusBadge status="PENDING" />

                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSlot(
                          String(item.slot)
                        )
                      }
                      className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-xs font-semibold text-[#3654FF] hover:bg-[#DDE5FF]"
                    >
                      Select
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 rounded-xl bg-amber-50 p-4 text-xs leading-6 text-amber-800">
            <strong>Important:</strong> Database records
            cannot automatically confirm whether a
            fingerprint slot is empty on the physical sensor.
          </div>
        </aside>
      </div>

      {/* =========================================== */}
      {/* EMPLOYEE MANAGEMENT */}
      {/* =========================================== */}

      <section className={cardClass}>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>

            <h3 className="text-xl font-bold text-[#17265B]">
              Employee Fingerprint Records
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Employee information and fingerprint
              assignments from PostgreSQL.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] px-3">

            <Search
              size={16}
              className="text-slate-400"
            />

            <input
              type="text"
              value={employeeSearch}
              onChange={(event) =>
                setEmployeeSearch(
                  event.target.value
                )
              }
              placeholder="Search employees"
              className="w-48 max-w-full py-2.5 text-xs text-[#17265B] outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[1000px] text-left text-xs">

            <thead>

              <tr className="border-b border-[#E5EAF5] text-[10px] uppercase tracking-wider text-slate-500">

                <th className="pb-3 pr-3">
                  Employee ID
                </th>

                <th className="pb-3 pr-3">
                  Name
                </th>

                <th className="pb-3 pr-3">
                  Role
                </th>

                <th className="pb-3 pr-3">
                  Phone
                </th>

                <th className="pb-3 pr-3">
                  Status
                </th>

                <th className="pb-3 pr-3">
                  Fingerprint Slot
                </th>

                <th className="pb-3 text-right">
                  Actions
                </th>

              </tr>
            </thead>

            <tbody>

              {filteredEmployees.map((employee) => {

                const hasPendingCommand =
                  pendingCommands.some(
                    (command) =>
                      String(command.employeeId) ===
                      String(employee.employeeId)
                  );

                const hasFingerprint =
                  employee.fingerprintSlot != null;

                const isArchiving =
                  processingAction ===
                  `archive-${employee.employeeId}`;

                const isDeactivating =
                  processingAction ===
                  `deactivate-${employee.employeeId}`;

                const isRemovingFingerprint =
                  processingAction ===
                  `remove-${employee.employeeId}`;

                return (
                  <tr
                    key={employee.employeeId}
                    className="border-b border-slate-100"
                  >

                    <td className="py-4 pr-3 font-semibold text-[#3654FF]">
                      #{employee.employeeId}
                    </td>

                    <td className="py-4 pr-3">

                      <p className="font-semibold text-[#17265B]">
                        {employee.fullName}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        {employee.address || "-"}
                      </p>
                    </td>

                    <td className="py-4 pr-3 text-slate-700">
                      {employee.role}
                    </td>

                    <td className="py-4 pr-3 text-slate-600">
                      {employee.phone || "-"}
                    </td>

                    <td className="py-4 pr-3">
                      <StatusBadge
                        status={employee.status}
                      />
                    </td>

                    <td className="py-4 pr-3">

                      {hasFingerprint ? (
                        <span className="inline-flex items-center gap-2 rounded-lg bg-[#EDF1FF] px-3 py-2 font-bold text-[#3654FF]">

                          <Fingerprint size={15} />

                          Slot {employee.fingerprintSlot}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          Not enrolled
                        </span>
                      )}
                    </td>

                    <td className="py-4">

                      <div className="flex justify-end gap-2">

                        {employee.status === "ACTIVE" &&
                          !hasFingerprint && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEmployeeId(
                                  String(employee.employeeId)
                                );

                                window.scrollTo({
                                  top: 0,
                                  behavior: "smooth",
                                });
                              }}
                              disabled={hasPendingCommand}
                              className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-[11px] font-bold text-[#3654FF] hover:bg-[#DDE5FF] disabled:opacity-50"
                            >
                              Enroll
                            </button>
                          )}

                        {hasFingerprint && (
                          <button
                            type="button"
                            onClick={() =>
                              removeFingerprint(employee)
                            }
                            disabled={
                              Boolean(processingAction) ||
                              hasPendingCommand
                            }
                            title="Remove fingerprint"
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-2 text-[11px] font-semibold text-amber-800 hover:bg-amber-200 disabled:opacity-50"
                          >
                            {isRemovingFingerprint ? (
                              <Loader2
                                size={13}
                                className="animate-spin"
                              />
                            ) : (
                              <Trash2 size={13} />
                            )}

                            Remove Fingerprint
                          </button>
                        )}

                        {employee.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() =>
                              deactivateEmployee(employee)
                            }
                            disabled={
                              Boolean(processingAction) ||
                              hasPendingCommand
                            }
                            title="Deactivate employee"
                            className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-3 py-2 text-[11px] font-semibold text-red-700 hover:bg-red-200 disabled:opacity-50"
                          >

                            {isDeactivating ? (
                              <Loader2
                                size={13}
                                className="animate-spin"
                              />
                            ) : (
                              <UserX size={13} />
                            )}

                            Deactivate
                          </button>
                        )}

                        {/* ARCHIVE EMPLOYEE */}

                        <button
                          type="button"
                          onClick={() =>
                            removeEmployee(employee)
                          }
                          disabled={
                            Boolean(processingAction) ||
                            isArchiving
                          }
                          title="Archive employee and preserve historical records"
                          className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >

                          {isArchiving ? (
                            <Loader2
                              size={13}
                              className="animate-spin"
                            />
                          ) : (
                            <UserMinus size={13} />
                          )}

                          Remove Employee
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {loading && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">

              <Loader2
                size={18}
                className="animate-spin"
              />

              Loading employee records...
            </div>
          )}

          {!loading &&
            filteredEmployees.length === 0 && (
              <p className="py-10 text-center text-sm text-slate-500">
                No employees found.
              </p>
            )}
        </div>

        <p className="mt-4 text-[11px] text-slate-400">
          Showing {filteredEmployees.length} of{" "}
          {employees.length} employees.
        </p>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
          <strong>Important:</strong> Remove Employee archives
          the employee and disables their login. It does not
          permanently delete their historical attendance,
          payroll or leave records. Remove Fingerprint only
          removes the sensor template, while Deactivate keeps
          the employee record visible.
        </div>
      </section>

      {/* =========================================== */}
      {/* COMBINED ATTENDANCE REGISTER - UPDATED */}
      {/* =========================================== */}

      <section className={cardClass}>

        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">

          <div>

            <div className="flex items-center gap-2">

              <CalendarDays
                size={23}
                className="text-[#3654FF]"
              />

              <h3 className="text-xl font-bold text-[#17265B]">
                Employee Attendance Register
              </h3>
            </div>

            <p className="mt-2 text-xs leading-6 text-slate-500">
              Factory employee fingerprint attendance
              and Outlet Manager work shifts in one register.
            </p>
          </div>

          <span className="rounded-full bg-[#EDF1FF] px-3 py-2 text-xs font-semibold text-[#3654FF]">
            Auto-refresh every 5 seconds
          </span>
        </div>

        {/* ATTENDANCE SOURCE LEGEND */}

        <div className="mb-5 flex flex-wrap gap-3 text-xs">

          <span className="inline-flex items-center gap-2 rounded-lg bg-[#EDF1FF] px-3 py-2 font-semibold text-[#3654FF]">

            <Fingerprint size={15} />

            Factory Fingerprint Attendance
          </span>

          <span className="inline-flex items-center gap-2 rounded-lg bg-purple-50 px-3 py-2 font-semibold text-purple-700">

            <Clock3 size={15} />

            Outlet Manager Work Shifts
          </span>
        </div>

        {/* FINGERPRINT ATTENDANCE ERROR */}

        {attendanceError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700"
          >

            <AlertCircle
              size={17}
              className="shrink-0"
            />

            <div>
              <p className="font-bold">
                Unable to load fingerprint attendance
              </p>

              <p className="mt-1">
                {attendanceError}
              </p>

              <p className="mt-1">
                Check GET /api/fingerprint/manager/attendance.
              </p>
            </div>
          </div>
        )}

        {/* UPDATED OUTLET SHIFT ENDPOINT ERROR */}

        {outletShiftError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800"
          >

            <AlertCircle
              size={17}
              className="shrink-0"
            />

            <div className="flex-1">

              <p className="font-bold">
                Outlet Manager shift records are unavailable
              </p>

              <p className="mt-1">
                {outletShiftError}
              </p>

              <p className="mt-2">
                Check GET /api/fingerprint/manager/outlet-shifts.
                This endpoint requires a valid ADMIN or
                FACTORY_MANAGER login.
              </p>

              <p className="mt-2">
                Factory fingerprint attendance will
                continue to display independently.
                Outlet shift counts are unavailable
                until the request succeeds.
              </p>

              {outletShiftsLoaded && (
                <p className="mt-2 font-semibold">
                  Previously retrieved outlet shift rows
                  may be outdated.
                </p>
              )}

              <button
                type="button"
                onClick={() => loadData(true)}
                disabled={refreshing}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold text-amber-800 disabled:opacity-50"
              >

                <RefreshCw
                  size={14}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />

                Retry Loading Shifts
              </button>
            </div>
          </div>
        )}

        {/* COMBINED ATTENDANCE SUMMARY */}

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-xl bg-[#EDF1FF] p-4">

            <p className="flex items-center gap-2 text-xs font-semibold text-[#3654FF]">

              <ClipboardList size={17} />

              Total Records
            </p>

            <p className="mt-2 text-2xl font-bold text-[#17265B]">
              {combinedAttendanceRecords.length}
            </p>

            <p className="mt-1 text-[11px] text-slate-500">
              {attendanceError || outletShiftError
                ? "Available records only"
                : "Fingerprint and outlet shifts"}
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50 p-4">

            <p className="flex items-center gap-2 text-xs font-semibold text-emerald-700">

              <LogIn size={17} />

              Currently Checked In
            </p>

            <p className="mt-2 text-2xl font-bold text-emerald-800">
              {checkedInCount}
            </p>
          </div>

          <div className="rounded-xl bg-blue-50 p-4">

            <p className="flex items-center gap-2 text-xs font-semibold text-blue-700">

              <LogOut size={17} />

              Checked Out
            </p>

            <p className="mt-2 text-2xl font-bold text-blue-800">
              {checkedOutCount}
            </p>
          </div>

          <div className="rounded-xl bg-purple-50 p-4">

            <p className="flex items-center gap-2 text-xs font-semibold text-purple-700">

              <Clock3 size={17} />

              Active Outlet Shifts
            </p>

            <p className="mt-2 text-2xl font-bold text-purple-800">
              {activeOutletShiftDisplayCount}
            </p>
          </div>
        </div>

        {/* ATTENDANCE FILTERS */}

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_175px_185px]">

          <div className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-3">

            <Search
              size={16}
              className="text-slate-400"
            />

            <input
              type="text"
              value={attendanceSearch}
              onChange={(event) =>
                setAttendanceSearch(
                  event.target.value
                )
              }
              placeholder="Search employee, role, ID or outlet"
              className="w-full py-3 text-xs text-[#17265B] outline-none"
            />
          </div>

          <select
            value={attendanceStatusFilter}
            onChange={(event) =>
              setAttendanceStatusFilter(
                event.target.value
              )
            }
            className={inputClass}
          >

            <option value="all">
              All Attendance
            </option>

            <option value="CHECKED_IN">
              Checked In
            </option>

            <option value="CHECKED_OUT">
              Checked Out
            </option>
          </select>

          <input
            type="date"
            value={attendanceDateFilter}
            onChange={(event) =>
              setAttendanceDateFilter(
                event.target.value
              )
            }
            title="Filter by check-in or shift start date"
            className={inputClass}
          />
        </div>

        {/* COMBINED ATTENDANCE TABLE */}

        <div className="overflow-x-auto">

          <table className="w-full min-w-[1250px] text-left text-xs">

            <thead>

              <tr className="border-b border-[#E5EAF5] text-[10px] uppercase tracking-wider text-slate-500">

                <th className="pb-3 pr-3">
                  Record ID
                </th>

                <th className="pb-3 pr-3">
                  Employee / Manager
                </th>

                <th className="pb-3 pr-3">
                  Role
                </th>

                <th className="pb-3 pr-3">
                  Record Type
                </th>

                <th className="pb-3 pr-3">
                  Outlet
                </th>

                <th className="pb-3 pr-3">
                  Fingerprint Slot
                </th>

                <th className="pb-3 pr-3">
                  Check In / Start
                </th>

                <th className="pb-3 pr-3">
                  Check Out / End
                </th>

                <th className="pb-3 pr-3">
                  Work Duration
                </th>

                <th className="pb-3">
                  Status
                </th>

              </tr>
            </thead>

            <tbody>

              {filteredAttendance.map((record) => {

                const isOutletShift =
                  record.attendanceType ===
                  "OUTLET SHIFT";

                const checkedOut =
                  record.attendanceStatus ===
                  "CHECKED_OUT";

                const currentlyActive =
                  record.attendanceStatus ===
                  "CHECKED_IN";

                return (
                  <tr
                    key={
                      record.recordKey ||
                      record.attendanceId
                    }
                    className="border-b border-slate-100 hover:bg-[#F8FAFF]"
                  >

                    {/* RECORD ID */}

                    <td className="py-4 pr-3 font-semibold text-[#3654FF]">

                      {isOutletShift
                        ? record.attendanceId
                        : `#${record.attendanceId}`}
                    </td>

                    {/* EMPLOYEE / MANAGER */}

                    <td className="py-4 pr-3">

                      <p className="font-semibold text-[#17265B]">
                        {record.employeeName || "—"}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">

                        {isOutletShift
                          ? `Manager account #${record.managerUserId ?? "—"}`
                          : `Employee #${record.employeeId ?? "—"}`}
                      </p>

                      {isOutletShift &&
                        record.employeeId != null && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            Employee #{record.employeeId}
                          </p>
                        )}
                    </td>

                    {/* ROLE */}

                    <td className="py-4 pr-3 text-slate-600">
                      {record.employeeRole || "-"}
                    </td>

                    {/* RECORD TYPE */}

                    <td className="py-4 pr-3">

                      {isOutletShift ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-purple-50 px-3 py-2 font-semibold text-purple-700">

                          <Clock3 size={13} />

                          Outlet Shift
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#EDF1FF] px-3 py-2 font-semibold text-[#3654FF]">

                          <Fingerprint size={13} />

                          Fingerprint
                        </span>
                      )}
                    </td>

                    {/* OUTLET */}

                    <td className="py-4 pr-3 text-slate-600">

                      {isOutletShift
                        ? record.outletName
                        : "Factory"}
                    </td>

                    {/* FINGERPRINT SLOT */}

                    <td className="py-4 pr-3">

                      {!isOutletShift &&
                      record.fingerprintSlot != null ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#EDF1FF] px-3 py-2 font-semibold text-[#3654FF]">

                          <Fingerprint size={14} />

                          Slot {record.fingerprintSlot}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          —
                        </span>
                      )}
                    </td>

                    {/* CHECK-IN / SHIFT START */}

                    <td className="whitespace-nowrap py-4 pr-3">

                      <div
                        className={
                          "flex items-center gap-2 font-medium " +
                          (
                            isOutletShift
                              ? "text-purple-700"
                              : "text-emerald-700"
                          )
                        }
                      >

                        {isOutletShift ? (
                          <Clock3 size={15} />
                        ) : (
                          <LogIn size={15} />
                        )}

                        {formatAttendanceDateTime(
                          record.checkInTime
                        )}
                      </div>

                      {isOutletShift &&
                        record.shiftDate && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            Shift date:{" "}
                            {getAttendanceDate(
                              record.shiftDate
                            )}
                          </p>
                        )}
                    </td>

                    {/* CHECK-OUT / SHIFT END */}

                    <td className="whitespace-nowrap py-4 pr-3">

                      {checkedOut ? (
                        <div className="flex items-center gap-2 font-medium text-[#3654FF]">

                          <LogOut size={15} />

                          {formatAttendanceDateTime(
                            record.checkOutTime
                          )}
                        </div>

                      ) : currentlyActive ? (
                        <span className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700">

                          {isOutletShift
                            ? "Shift in progress"
                            : "Not checked out yet"}
                        </span>

                      ) : (
                        <span className="text-slate-400">
                          —
                        </span>
                      )}
                    </td>

                    {/* WORK DURATION */}

                    <td className="py-4 pr-3">

                      {checkedOut ? (
                        <span className="inline-flex items-center gap-2 font-bold text-[#17265B]">

                          <Timer
                            size={15}
                            className="text-[#3654FF]"
                          />

                          {formatWorkDuration(
                            record.workMinutes
                          )}
                        </span>

                      ) : isOutletShift &&
                          currentlyActive ? (

                        <div>

                          <span className="inline-flex items-center gap-2 font-bold text-emerald-700">

                            <Timer size={15} />

                            {formatWorkDuration(
                              record.workMinutes
                            )}
                          </span>

                          <p className="mt-1 text-[10px] text-emerald-600">
                            Working — last refresh
                          </p>
                        </div>

                      ) : (
                        <span className="text-slate-400">

                          {currentlyActive
                            ? "In progress"
                            : "—"}
                        </span>
                      )}
                    </td>

                    {/* STATUS */}

                    <td className="py-4">

                      <StatusBadge
                        status={
                          record.attendanceStatus
                        }
                      />

                      {isOutletShift &&
                        currentlyActive && (
                          <p className="mt-1 text-[10px] font-semibold text-emerald-600">
                            On Duty
                          </p>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {loading && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">

              <Loader2
                size={18}
                className="animate-spin"
              />

              Loading attendance records...
            </div>
          )}

          {!loading &&
            !attendanceError &&
            !outletShiftError &&
            filteredAttendance.length === 0 && (
              <div className="py-10 text-center">

                <Clock3
                  size={28}
                  className="mx-auto mb-3 text-slate-300"
                />

                <p className="text-sm font-semibold text-slate-600">
                  No attendance or outlet shift records found.
                </p>
              </div>
            )}

          {!loading &&
            (attendanceError || outletShiftError) &&
            filteredAttendance.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">
                Attendance information is incomplete.
                Resolve the API error and refresh.
              </div>
            )}
        </div>

        {/* ATTENDANCE FOOTER */}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">

          <p className="text-[11px] text-slate-400">
            Showing {filteredAttendance.length} of{" "}
            {combinedAttendanceRecords.length} combined records.
            Fingerprint records:{" "}
            {fingerprintAttendanceRecords.length}.
            Outlet shifts:{" "}
            {outletShiftDisplayCount}.
          </p>

          <button
            type="button"
            onClick={() => {
              setAttendanceSearch("");

              setAttendanceStatusFilter("all");

              setAttendanceDateFilter("");
            }}
            className="text-xs font-semibold text-[#3654FF] hover:text-[#17265B]"
          >
            Clear Filters
          </button>
        </div>

        {/* OUTLET SHIFT DATA SOURCE INFORMATION */}

        <div className="mt-5 rounded-xl border border-purple-100 bg-purple-50 p-4">

          <div className="flex items-center gap-2 text-xs font-bold text-purple-800">

            <Clock3 size={16} />

            Outlet Manager Shift Integration
          </div>

          <p className="mt-2 text-xs leading-6 text-purple-700">
            Outlet Managers start and end shifts using
            the Outlet Manager dashboard. Their shift
            start time, ending time and working duration
            are stored in the outlet_manager_shifts table.
            These records are retrieved separately and
            combined with factory fingerprint attendance
            in this register.
          </p>

          <p className="mt-2 text-[11px] text-purple-600">
            Data endpoint: GET{" "}
            /api/fingerprint/manager/outlet-shifts
          </p>

          <p className="mt-2 text-[11px] text-purple-600">
            Duplicate Outlet Manager shift records
            are excluded from the combined attendance
            response.
          </p>
        </div>

        {/* FINGERPRINT ATTENDANCE INFORMATION */}

        <div className="mt-5 rounded-xl bg-[#EDF1FF] p-4">

          <div className="flex items-center gap-2 text-xs font-bold text-[#17265B]">

            <ShieldCheck size={16} />

            Automatic Fingerprint Check-In and Check-Out
          </div>

          <p className="mt-2 text-xs leading-6 text-[#526589]">
            The first valid fingerprint scan records
            CHECK IN. A repeated scan within 90 seconds
            is treated as a duplicate. After the minimum
            checkout interval configured in Spring Boot,
            the next valid scan records CHECK OUT.
          </p>

          <p className="mt-2 text-[11px] text-[#3654FF]">
            Current backend testing configuration:
            minimum 5 minutes before checkout.
          </p>
        </div>
      </section>

      {/* =========================================== */}
      {/* FINGERPRINT DEVICE COMMANDS */}
      {/* =========================================== */}

      <section className="rounded-[22px] bg-[#17265B] p-5 text-white shadow-sm">

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

          <div>

            <div className="flex items-center gap-2">

              <ClipboardList size={21} />

              <h3 className="text-xl font-bold">
                Fingerprint Device Commands
              </h3>
            </div>

            <p className="mt-2 text-xs text-blue-200">
              Enrollment and deletion commands
              sent to ESP32.
            </p>
          </div>

          <span className="rounded-full bg-white/15 px-3 py-2 text-xs font-semibold text-blue-100">
            Auto-refresh every 5 seconds
          </span>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[750px] text-left text-xs">

            <thead>

              <tr className="border-b border-white/20 text-[10px] uppercase tracking-wider text-blue-200">

                <th className="pb-3 pr-3">
                  Command
                </th>

                <th className="pb-3 pr-3">
                  Employee
                </th>

                <th className="pb-3 pr-3">
                  Slot
                </th>

                <th className="pb-3 pr-3">
                  Type
                </th>

                <th className="pb-3 pr-3">
                  Status
                </th>

                <th className="pb-3 pr-3">
                  Requested
                </th>

                <th className="pb-3">
                  Message
                </th>

              </tr>
            </thead>

            <tbody>

              {commands.map((command) => (
                <tr
                  key={command.commandId}
                  className="border-b border-white/15"
                >

                  <td className="py-4 pr-3">
                    #{command.commandId}
                  </td>

                  <td className="py-4 pr-3 font-semibold">
                    {command.employeeName}
                  </td>

                  <td className="py-4 pr-3">
                    {command.fingerprintSlot}
                  </td>

                  <td className="py-4 pr-3">
                    {command.commandType}
                  </td>

                  <td className="py-4 pr-3">
                    <StatusBadge
                      status={command.status}
                    />
                  </td>

                  <td className="whitespace-nowrap py-4 pr-3 text-blue-200">
                    {formatDateTime(
                      command.requestedAt
                    )}
                  </td>

                  <td className="py-4 text-blue-100">
                    {command.message || "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading &&
            commands.length === 0 && (
              <p className="py-8 text-center text-xs text-blue-200">
                No fingerprint commands have been submitted yet.
              </p>
            )}
        </div>
      </section>

      {/* =========================================== */}
      {/* RECENT FINGERPRINT ATTENDANCE */}
      {/* =========================================== */}

      <section className={cardClass}>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

          <div>

            <div className="flex items-center gap-2">

              <Activity
                size={21}
                className="text-[#3654FF]"
              />

              <h3 className="text-xl font-bold text-[#17265B]">
                Recent Fingerprint Attendance
              </h3>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Latest check-in and checkout events
              recorded by Spring Boot.
            </p>
          </div>

          <span className="rounded-full bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            Auto-refresh enabled
          </span>
        </div>

        <div className="overflow-x-auto">

          <table className="w-full min-w-[730px] text-left text-xs">

            <thead>

              <tr className="border-b border-[#E5EAF5] text-[10px] uppercase tracking-wider text-slate-500">

                <th className="pb-3 pr-3">
                  Scan ID
                </th>

                <th className="pb-3 pr-3">
                  Employee
                </th>

                <th className="pb-3 pr-3">
                  Role
                </th>

                <th className="pb-3 pr-3">
                  Slot
                </th>

                <th className="pb-3 pr-3">
                  Action
                </th>

                <th className="pb-3 pr-3">
                  Date & Time
                </th>

                <th className="pb-3">
                  Attendance ID
                </th>

              </tr>
            </thead>

            <tbody>

              {recentScans.map((scan) => (
                <tr
                  key={scan.scanId}
                  className="border-b border-slate-100"
                >

                  <td className="py-4 pr-3 text-[#3654FF]">
                    #{scan.scanId}
                  </td>

                  <td className="py-4 pr-3 font-semibold text-[#17265B]">
                    {scan.employeeName}
                  </td>

                  <td className="py-4 pr-3 text-slate-600">
                    {scan.employeeRole}
                  </td>

                  <td className="py-4 pr-3">
                    {scan.fingerprintSlot}
                  </td>

                  <td className="py-4 pr-3">
                    <StatusBadge
                      status={scan.action}
                    />
                  </td>

                  <td className="whitespace-nowrap py-4 pr-3 text-slate-600">
                    {formatDateTime(
                      scan.scannedAt
                    )}
                  </td>

                  <td className="py-4 text-slate-600">
                    {scan.attendanceId ?? "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading &&
            recentScans.length === 0 && (
              <p className="py-10 text-center text-xs text-slate-500">
                No fingerprint attendance scans
                have been recorded yet.
              </p>
            )}
        </div>
      </section>

      {/* =========================================== */}
      {/* DATA PROTECTION FOOTER */}
      {/* =========================================== */}

      <div className="rounded-xl border border-[#DDE5FF] bg-[#EDF1FF] p-4 text-xs leading-6 text-[#17265B]">

        <div className="mb-1 flex items-center gap-2 font-bold">

          <ShieldCheck size={16} />

          Employee and Fingerprint Data Protection
        </div>

        Fingerprint templates remain on the AS608
        sensor. PostgreSQL stores employee information,
        sensor slot assignments, attendance records,
        account references and salary settings.
        Login passwords must be securely hashed by
        Spring Boot and must never be returned to
        this dashboard. Outlet Manager work shifts are
        stored separately from fingerprint attendance.
      </div>
    </div>
  );
}
