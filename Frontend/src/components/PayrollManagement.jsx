import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  Wallet,
  Users,
  Clock3,
  ShieldCheck,
  CalendarDays,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  UtensilsCrossed,
  Calculator,
  FileCheck2,
} from "lucide-react";

// =====================================================
// API CONFIGURATION
// =====================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// =====================================================
// FACTORY WORKING HOURS
//
// Display information only.
//
// Actual working hours, overtime hours and salary
// payments are calculated by EmployeePayrollService.
// =====================================================

const FACTORY_WORK_START = "8:00 AM";

const FACTORY_WORK_END = "5:00 PM";

const FACTORY_TIME_ZONE = "Asia/Colombo";

// =====================================================
// FACTORY CURRENT MONTH
// =====================================================

function factoryMonth() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: FACTORY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find(
    (part) => part.type === "year"
  )?.value;

  const month = parts.find(
    (part) => part.type === "month"
  )?.value;

  return `${year}-${month}`;
}

// =====================================================
// UPDATED: AUTHENTICATION
//
// Prioritize the currently authenticated browser session.
//
// Local storage remains supported for backward
// compatibility.
// =====================================================

function getToken() {
  try {
    const raw =
      sessionStorage.getItem("seventeen_auth") ??
      localStorage.getItem("seventeen_auth");

    if (!raw) {
      return null;
    }

    const auth = JSON.parse(raw);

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

    const cleanedToken = token
      .trim()
      .replace(/^Bearer\s+/i, "")
      .trim();

    if (
      !cleanedToken ||
      cleanedToken === "undefined" ||
      cleanedToken === "null"
    ) {
      return null;
    }

    return cleanedToken;

  } catch {
    return null;
  }
}

// =====================================================
// EXISTING API HELPER
// =====================================================

async function api(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Authentication required. Please log in again."
    );
  }

  const response = await fetch(
    `${API_BASE}${path}`,
    {
      ...options,

      cache: "no-store",

      headers: {
        Accept: "application/json",

        ...options.headers,

        Authorization: `Bearer ${token}`,
      },

      signal: options.signal,
    }
  );

  const contentType =
    response.headers.get("content-type") || "";

  const data =
    contentType.includes("application/json") ||
    contentType.includes("+json")
      ? await response.json().catch(() => null)
      : null;

  if (!response.ok) {

    if (response.status === 401) {
      throw new Error(
        "Your login session has expired. Please log in again."
      );
    }

    if (response.status === 403) {
      throw new Error(
        data?.detail ||
          data?.message ||
          "You do not have permission to access this payroll resource."
      );
    }

    throw new Error(
      data?.detail ||
        data?.message ||
        data?.error ||
        `Request failed (${response.status}).`
    );
  }

  return data;
}

// =====================================================
// VALIDATE API ARRAY RESPONSE
// =====================================================

function requireArray(data, description) {
  if (!Array.isArray(data)) {
    throw new Error(
      `Invalid ${description} response received from the server.`
    );
  }

  return data;
}

// =====================================================
// NUMERIC VALUE VALIDATION
//
// Missing values are not treated as zero.
//
// Explicit numeric zero remains a valid value.
// =====================================================

function hasNumber(value) {
  if (
    value == null ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    (
      typeof value === "string" &&
      value.trim() === ""
    )
  ) {
    return false;
  }

  return Number.isFinite(Number(value));
}

function hasNonNegativeNumber(value) {
  return (
    hasNumber(value) &&
    Number(value) >= 0
  );
}

// =====================================================
// CURRENCY FORMATTER
// =====================================================

function money(value) {
  if (!hasNumber(value)) {
    return "—";
  }

  return `LKR ${Number(value).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

function optionalMoney(value) {
  return hasNonNegativeNumber(value)
    ? money(value)
    : "Not configured";
}

// =====================================================
// WORKING HOURS FORMATTER
//
// Backend payroll hours are displayed using up to
// four decimal places.
//
// No salary calculation is performed here.
// =====================================================

function formatHours(value) {
  if (!hasNonNegativeNumber(value)) {
    return "—";
  }

  return Number(value).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    }
  );
}

function hoursLabel(value) {
  return hasNonNegativeNumber(value)
    ? `${formatHours(value)} hrs`
    : "—";
}

function formatDays(value) {
  if (!hasNonNegativeNumber(value)) {
    return "—";
  }

  return Number(value).toLocaleString("en-LK");
}

// =====================================================
// NORMALIZE ROLE, PAY TYPE AND STATUS
// =====================================================

function normalizeValue(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// IDENTIFY OUTLET MANAGER
//
// Supports employee list and monthly payroll
// register response fields.
//
// Outlet Manager
// OUTLET_MANAGER
// outlet manager
// =====================================================

function isOutletManager(employee) {
  return (
    normalizeValue(
      employee?.role ||
        employee?.employeeRole
    ) === "OUTLET_MANAGER"
  );
}

function employeeRoleLabel(employee) {
  if (isOutletManager(employee)) {
    return "Outlet Manager";
  }

  return (
    employee?.role ||
    employee?.employeeRole ||
    "Employee"
  );
}

// =====================================================
// SALARY TYPE LABEL
// =====================================================

function payTypeLabel(payType) {
  const normalized =
    normalizeValue(payType);

  if (normalized === "MONTHLY") {
    return "Monthly Basic Salary";
  }

  if (normalized === "HOURLY") {
    return "Hourly Salary";
  }

  return "Not configured";
}

// =====================================================
// ATTENDANCE SOURCE
//
// Outlet Managers:
// public.outlet_manager_shifts
//
// Factory employees:
// public.attendance
// =====================================================

function attendanceSourceLabel(employee) {
  const source = normalizeValue(
    employee?.attendanceSource
  );

  if (
    source === "OUTLET_SHIFT" ||
    source === "OUTLET_MANAGER_SHIFT" ||
    source === "OUTLET_MANAGER_SHIFTS" ||
    isOutletManager(employee)
  ) {
    return "Outlet Manager Work Shifts";
  }

  return "Fingerprint Attendance";
}

// =====================================================
// OVERTIME CALCULATION MODE
//
// FIXED_RATE:
// Registered overtime hourly rate.
//
// LEGACY_MULTIPLIER:
// Previously configured overtime multiplier.
//
// NOT_CONFIGURED:
// Missing overtime configuration.
// =====================================================

function overtimeMode(employee) {
  if (!employee?.salaryConfigured) {
    return "NOT_CONFIGURED";
  }

  const configuredMode = normalizeValue(
    employee.overtimeCalculationMode
  );

  if (
    configuredMode === "FIXED_RATE" ||
    configuredMode === "LEGACY_MULTIPLIER" ||
    configuredMode === "NOT_CONFIGURED"
  ) {
    return configuredMode;
  }

  // Compatibility with older API responses.

  if (
    hasNonNegativeNumber(
      employee.overtimeHourlyRate
    )
  ) {
    return "FIXED_RATE";
  }

  if (
    hasNonNegativeNumber(
      employee.overtimeMultiplier
    ) &&
    Number(employee.overtimeMultiplier) >= 1
  ) {
    return "LEGACY_MULTIPLIER";
  }

  return "NOT_CONFIGURED";
}

// =====================================================
// OVERTIME RATE DISPLAY
//
// Explicit zero is a configured fixed overtime rate.
// =====================================================

function overtimeRateLabel(employee) {
  const mode = overtimeMode(employee);

  if (mode === "FIXED_RATE") {
    if (
      !hasNonNegativeNumber(
        employee?.overtimeHourlyRate
      )
    ) {
      return "Not configured";
    }

    return `${money(
      employee.overtimeHourlyRate
    )} / hour`;
  }

  if (mode === "LEGACY_MULTIPLIER") {
    if (
      hasNonNegativeNumber(
        employee?.overtimeMultiplier
      ) &&
      Number(employee.overtimeMultiplier) >= 1
    ) {
      return `${employee.overtimeMultiplier}× (Legacy)`;
    }

    return "Legacy multiplier";
  }

  return "Not configured";
}

// =====================================================
// OUTLET MANAGER ACCOUNT ASSOCIATION
//
// Payroll calculations require the employee record
// to be linked to the correct Outlet Manager account.
//
// No account association is created or modified
// by this component.
// =====================================================

function hasOutletAccountProblem(employee) {
  return (
    isOutletManager(employee) &&
    employee?.outletAccountLinked === false
  );
}

// =====================================================
// SAVED PAYROLL TOTALS
//
// Only sums stored backend amounts.
//
// Missing amounts do not silently become zero.
// =====================================================

function sumPayrollAmount(payrolls, field) {
  if (
    payrolls.some(
      (payroll) =>
        !hasNumber(payroll[field])
    )
  ) {
    return null;
  }

  return payrolls.reduce(
    (total, payroll) =>
      total + Number(payroll[field]),
    0
  );
}

// =====================================================
// APPROVED DATE FORMATTER
// =====================================================

function formatApprovedDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-GB", {
    timeZone: FACTORY_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// =====================================================
// EXISTING SUMMARY CARD
// =====================================================

function SummaryCard({
  title,
  value,
  description,
  Icon,
}) {
  return (
    <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between">

        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {title}
        </p>

        <div className="rounded-xl bg-[#EDF1FF] p-3">

          <Icon
            size={20}
            className="text-[#3654FF]"
          />

        </div>
      </div>

      <p className="mt-3 text-2xl font-extrabold text-[#17265B]">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>

    </div>
  );
}

// =====================================================
// EXISTING SALARY BREAKDOWN ROW
// =====================================================

function SalaryRow({
  label,
  value,
  highlighted = false,
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl px-3 py-3 text-sm ${
        highlighted
          ? "bg-[#EDF1FF] font-bold"
          : "border-b border-slate-100"
      }`}
    >

      <span className="text-[#17265B]">
        {label}
      </span>

      <span className="whitespace-nowrap font-bold text-[#17265B]">
        {money(value)}
      </span>

    </div>
  );
}

// =====================================================
// EXISTING SALARY SETTING CARD
// =====================================================

function SalarySettingCard({
  label,
  value,
  description,
}) {
  return (
    <div className="rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-4">

      <p className="text-xs text-slate-500">
        {label}
      </p>

      <p className="mt-2 break-words text-sm font-bold text-[#17265B]">
        {value}
      </p>

      {description && (
        <p className="mt-2 text-[11px] leading-5 text-slate-500">
          {description}
        </p>
      )}

    </div>
  );
}

// =====================================================
// ATTENDANCE SUMMARY CARD
// =====================================================

function AttendanceCard({
  label,
  value,
  description,
  highlighted = false,
}) {
  return (
    <div
      className={`rounded-xl p-4 ${
        highlighted
          ? "bg-emerald-50"
          : "bg-[#F8FAFF]"
      }`}
    >

      <p
        className={`text-xs ${
          highlighted
            ? "text-emerald-700"
            : "text-slate-500"
        }`}
      >
        {label}
      </p>

      <p
        className={`mt-2 text-xl font-bold ${
          highlighted
            ? "text-emerald-800"
            : "text-[#17265B]"
        }`}
      >
        {value}
      </p>

      {description && (
        <p
          className={`mt-2 text-[11px] leading-5 ${
            highlighted
              ? "text-emerald-700"
              : "text-slate-500"
          }`}
        >
          {description}
        </p>
      )}

    </div>
  );
}

// =====================================================
// SHARED SALARY BREAKDOWN
//
// Used for both:
//
// 1. New salary previews.
// 2. Previously approved payroll records.
//
// All salary amounts are supplied by Spring Boot.
//
// No multiplication of displayed overtime hours
// or recalculation of approved salary is performed.
// =====================================================

function SalaryBreakdown({
  payroll,
  outletManager = false,
  saved = false,
}) {
  const monthly =
    normalizeValue(payroll?.payType) === "MONTHLY";

  return (
    <>

      <div className="space-y-1">

        <SalaryRow
          label={
            monthly
              ? "Monthly Basic Salary"
              : "Regular Pay"
          }
          value={payroll.regularPay}
        />

        <SalaryRow
          label="Overtime Pay"
          value={payroll.overtimePay}
        />

        <SalaryRow
          label="Other Earnings"
          value={payroll.otherEarnings}
        />

        <SalaryRow
          label={
            outletManager && !saved
              ? "Own-Lunch Allowance (Not Applicable)"
              : "Own-Lunch Allowance"
          }
          value={payroll.lunchAllowance}
        />

        <div className="px-3 py-2 text-xs text-slate-500">

          Eligible own-lunch days:{" "}

          {formatDays(
            payroll.eligibleOwnLunchDays
          )}

        </div>

        {outletManager && !saved && (
          <div className="rounded-xl bg-purple-50 px-3 py-3 text-xs leading-5 text-purple-700">

            Outlet Managers are excluded from the
            factory employee own-lunch allowance.

          </div>
        )}

        <SalaryRow
          label="Gross Salary"
          value={payroll.grossSalary}
          highlighted
        />

        <SalaryRow
          label="EPF / ETF Eligible Earnings"
          value={payroll.epfEligibleEarnings}
        />

        <SalaryRow
          label="Employee EPF (8%)"
          value={payroll.epfEmployee}
        />

        <SalaryRow
          label="Employer EPF (12%)"
          value={payroll.epfEmployer}
        />

        <SalaryRow
          label="Employer ETF (3%)"
          value={payroll.etfEmployer}
        />

        <SalaryRow
          label="Other Deductions"
          value={payroll.otherDeductions}
        />

        <SalaryRow
          label="Net Salary"
          value={payroll.netSalary}
          highlighted
        />

      </div>

      <p className="mt-4 text-xs leading-5 text-slate-500">

        Employer EPF and ETF are company
        contributions and are not deducted
        from employee net salary.

      </p>

    </>
  );
}

// =====================================================
// NEW: APPROVED PAYROLL DETAILS
//
// The saved payroll record is displayed directly.
//
// Current employee salary settings and current
// attendance records are not used to recalculate
// approved payroll amounts.
// =====================================================

function ApprovedPayrollDetails({
  payroll,
  month,
}) {
  if (!payroll) {
    return null;
  }

  const outletManager =
    isOutletManager(payroll);

  return (
    <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">

      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">

        <div className="flex items-start gap-3">

          <div className="rounded-xl bg-emerald-50 p-3">

            <ShieldCheck
              size={23}
              className="text-emerald-700"
            />

          </div>

          <div>

            <h3 className="text-lg font-bold text-[#17265B]">
              Approved Monthly Payroll
            </h3>

            <p className="mt-1 text-sm text-slate-500">

              {payroll.employeeName}

              {" — "}

              {month}

            </p>

            <p className="mt-1 text-xs text-slate-500">

              {employeeRoleLabel(payroll)}

              {" | "}

              {payTypeLabel(payroll.payType)}

            </p>

          </div>

        </div>

        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">

          <CheckCircle2 size={15} />

          APPROVED

        </span>

      </div>

      {/* SAVED RECORD INFORMATION */}

      <div className="mb-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-xs leading-5 text-emerald-800">

        <p className="font-bold">
          Verified and saved payroll
        </p>

        <p className="mt-1">

          These figures are retrieved from the
          previously approved payroll record.
          Changes to current attendance or salary
          settings will not modify this record.

        </p>

      </div>

      {/* SAVED ATTENDANCE TOTALS */}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

        <AttendanceCard
          label="Completed Work Days"
          value={formatDays(
            payroll.completedWorkDays
          )}
        />

        <AttendanceCard
          label="Regular Hours"
          value={hoursLabel(
            payroll.regularHours
          )}
        />

        <AttendanceCard
          label="Overtime Hours"
          value={hoursLabel(
            payroll.overtimeHours
          )}
          highlighted
        />

        <AttendanceCard
          label="Saved Overtime Payment"
          value={money(
            payroll.overtimePay
          )}
          highlighted
        />

      </div>

      {/* SAVED SALARY BREAKDOWN */}

      <SalaryBreakdown
        payroll={payroll}
        outletManager={outletManager}
        saved
      />

      {/* APPROVAL INFORMATION */}

      <div className="mt-5 grid gap-3 rounded-xl border border-[#E5EAF5] bg-[#F8FAFF] p-4 sm:grid-cols-2">

        <div>

          <p className="text-xs text-slate-500">
            Approved By
          </p>

          <p className="mt-1 break-all text-sm font-semibold text-[#17265B]">

            {payroll.approvedBy || "—"}

          </p>

        </div>

        <div>

          <p className="text-xs text-slate-500">
            Approved Date
          </p>

          <p className="mt-1 text-sm font-semibold text-[#17265B]">

            {formatApprovedDate(
              payroll.approvedAt
            )}

          </p>

        </div>

      </div>

      <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-emerald-700">

        <ShieldCheck size={17} />

        Approved salary records cannot be overwritten.

      </div>

    </section>
  );
}

// =====================================================
// FACTORY MANAGER PAYROLL MANAGEMENT
// =====================================================

export default function PayrollManagement() {

  // ===================================================
  // STATES
  // ===================================================

  const [month, setMonth] =
    useState(factoryMonth);

  const [employees, setEmployees] =
    useState([]);

  const [payrolls, setPayrolls] =
    useState([]);

  const [employeeId, setEmployeeId] =
    useState("");

  const [preview, setPreview] =
    useState(null);

  // NEW:
  // Allows opening an approved record directly
  // from the monthly payroll register.

  const [
    viewedPayrollId,
    setViewedPayrollId,
  ] = useState(null);

  const [loading, setLoading] =
    useState(true);

  const [calculating, setCalculating] =
    useState(false);

  const [generating, setGenerating] =
    useState(false);

  const [approvingId, setApprovingId] =
    useState(null);

  const [error, setError] =
    useState("");

  const [
    employeeLoadError,
    setEmployeeLoadError,
  ] = useState("");

  const [
    payrollLoadError,
    setPayrollLoadError,
  ] = useState("");

  const [success, setSuccess] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  // ===================================================
  // PREVENT CONFLICTING PAYROLL ACTIONS
  // ===================================================

  const actionInProgress =
    calculating ||
    generating ||
    approvingId !== null;

  // ===================================================
  // LOAD REGISTERED EMPLOYEES AND MONTHLY PAYROLL
  //
  // Existing endpoints:
  //
  // GET /api/payroll/employees?month=YYYY-MM
  //
  // GET /api/payroll/manager?month=YYYY-MM
  //
  // All eligible employees returned by the backend
  // are displayed, including Outlet Managers without
  // fingerprint registration.
  // ===================================================

  const refresh = useCallback(
    async (signal) => {

      const monthParameter =
        encodeURIComponent(month);

      const [
        employeeResult,
        payrollResult,
      ] = await Promise.allSettled([

        api(
          `/api/payroll/employees?month=${monthParameter}`,
          { signal }
        ).then((data) =>
          requireArray(
            data,
            "employee salary settings"
          )
        ),

        api(
          `/api/payroll/manager?month=${monthParameter}`,
          { signal }
        ).then((data) =>
          requireArray(
            data,
            "monthly payroll"
          )
        ),
      ]);

      if (signal?.aborted) {
        return;
      }

      // =============================================
      // EMPLOYEE RESPONSE
      // =============================================

      if (
        employeeResult.status === "fulfilled"
      ) {

        const employeeData =
          employeeResult.value;

        setEmployees(employeeData);

        setEmployeeLoadError("");

        setEmployeeId((current) => {

          if (!current) {
            return "";
          }

          const stillExists =
            employeeData.some(
              (employee) =>
                String(employee.employeeId) ===
                String(current)
            );

          return stillExists
            ? current
            : "";
        });

      } else {

        if (
          employeeResult.reason?.name !==
          "AbortError"
        ) {

          setEmployees([]);

          setEmployeeLoadError(
            employeeResult.reason?.message ||
              "Unable to load employee information."
          );

        }
      }

      // =============================================
      // MONTHLY PAYROLL RESPONSE
      // =============================================

      if (
        payrollResult.status === "fulfilled"
      ) {

        const payrollData =
          payrollResult.value;

        setPayrolls(payrollData);

        setPayrollLoadError("");

        // Retain the selected approved payroll only
        // if it still exists in the monthly register.

        setViewedPayrollId((current) => {

          if (current == null) {
            return null;
          }

          const stillAvailable =
            payrollData.some(
              (payroll) =>
                String(payroll.payrollId) ===
                  String(current) &&
                normalizeValue(
                  payroll.status
                ) === "APPROVED"
            );

          return stillAvailable
            ? current
            : null;
        });

      } else {

        if (
          payrollResult.reason?.name !==
          "AbortError"
        ) {

          setPayrolls([]);

          setViewedPayrollId(null);

          setPayrollLoadError(
            payrollResult.reason?.message ||
              "Unable to load monthly payroll information."
          );

        }
      }
    },
    [month]
  );

  // ===================================================
  // INITIAL LOAD AND REFRESH
  // ===================================================

  useEffect(() => {

    const controller =
      new AbortController();

    async function load() {

      setLoading(true);

      setError("");

      setEmployeeLoadError("");

      setPayrollLoadError("");

      setSuccess("");

      try {

        await refresh(
          controller.signal
        );

      } catch (err) {

        if (
          controller.signal.aborted ||
          err?.name === "AbortError"
        ) {
          return;
        }

        setError(
          err?.message ||
            "Unable to load payroll information."
        );

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    load();

    return () =>
      controller.abort();

  }, [
    refresh,
    refreshKey,
  ]);

  // ===================================================
  // MONTH CHANGE
  // ===================================================

  function changeMonth(value) {

    if (
      !value ||
      value === month ||
      actionInProgress
    ) {
      return;
    }

    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ) {
      return;
    }

    setLoading(true);

    setMonth(value);

    setPreview(null);

    setViewedPayrollId(null);

    setError("");

    setEmployeeLoadError("");

    setPayrollLoadError("");

    setSuccess("");
  }

  // ===================================================
  // EMPLOYEE CHANGE
  // ===================================================

  function changeEmployee(value) {

    if (actionInProgress) {
      return;
    }

    setEmployeeId(value);

    setPreview(null);

    setViewedPayrollId(null);

    setError("");

    setSuccess("");
  }

  // ===================================================
  // MANUAL REFRESH
  // ===================================================

  function handleRefresh() {

    if (
      loading ||
      actionInProgress
    ) {
      return;
    }

    setLoading(true);

    setPreview(null);

    setRefreshKey(
      (previous) => previous + 1
    );
  }

  // ===================================================
  // SELECTED EMPLOYEE AND SAVED PAYROLL
  // ===================================================

  const selectedEmployee =
    employees.find(
      (employee) =>
        String(employee.employeeId) ===
        String(employeeId)
    );

  const existingPayroll =
    payrolls.find(
      (payroll) =>
        String(payroll.employeeId) ===
        String(employeeId)
    );

  const existingPayrollStatus =
    normalizeValue(
      existingPayroll?.status
    );

  const selectedOutletManager =
    isOutletManager(selectedEmployee);

  const selectedOvertimeMode =
    overtimeMode(selectedEmployee);

  const selectedOutletAccountProblem =
    hasOutletAccountProblem(
      selectedEmployee
    );

  const selectedSalaryConfigured =
    Boolean(
      selectedEmployee?.salaryConfigured
    );

  // ===================================================
  // NEW: SELECT SAVED APPROVED PAYROLL
  //
  // Priority:
  //
  // 1. Approved record selected from the register.
  // 2. Approved record of the selected employee.
  //
  // Never construct an approved payroll using
  // current salary settings.
  // ===================================================

  const viewedPayroll =
    viewedPayrollId == null
      ? null
      : payrolls.find(
          (payroll) =>
            String(payroll.payrollId) ===
              String(viewedPayrollId) &&
            normalizeValue(
              payroll.status
            ) === "APPROVED"
        );

  const approvedPayroll =
    viewedPayroll ||
    (
      existingPayrollStatus === "APPROVED"
        ? existingPayroll
        : null
    );

  // ===================================================
  // CALCULATE PERMISSION
  //
  // New previews can be calculated for monthly
  // and hourly employees.
  //
  // Outlet Manager records with an explicitly
  // reported account association problem cannot
  // generate new calculations.
  // ===================================================

  const canCalculate =
    Boolean(employeeId) &&
    Boolean(selectedEmployee) &&
    selectedSalaryConfigured &&
    !selectedOutletAccountProblem &&
    !employeeLoadError &&
    !loading &&
    !actionInProgress;

  // ===================================================
  // VALIDATE PREVIEW CONTEXT
  // ===================================================

  const validPreview =
    preview != null &&
    String(preview.employeeId) ===
      String(employeeId) &&
    String(preview.month) === month;

  const canGenerate =
    validPreview &&
    canCalculate &&
    !payrollLoadError &&
    (
      !existingPayroll ||
      existingPayrollStatus === "PENDING"
    );

  // ===================================================
  // NEW: VIEW APPROVED PAYROLL RECORD
  //
  // Works even if the employee is no longer in
  // the active employee selection list.
  // ===================================================

  function viewApprovedPayroll(payroll) {

    if (
      !payroll?.payrollId ||
      normalizeValue(
        payroll.status
      ) !== "APPROVED" ||
      loading ||
      actionInProgress ||
      payrollLoadError
    ) {
      return;
    }

    const registeredEmployee =
      employees.find(
        (employee) =>
          String(employee.employeeId) ===
          String(payroll.employeeId)
      );

    setEmployeeId(
      registeredEmployee
        ? String(payroll.employeeId)
        : ""
    );

    setViewedPayrollId(
      payroll.payrollId
    );

    setPreview(null);

    setError("");

    setSuccess("");
  }

  // ===================================================
  // CALCULATE SALARY PREVIEW
  //
  // Actual calculations remain inside:
  //
  // EmployeePayrollService.java
  // PayrollCalculationService.java
  //
  // Factory employees:
  // Completed fingerprint attendance.
  //
  // Outlet Managers:
  // Completed outlet work shifts.
  //
  // No frontend salary calculation is introduced.
  // ===================================================

  async function calculateSalary() {

    if (!canCalculate) {
      return;
    }

    setCalculating(true);

    setError("");

    setSuccess("");

    setPreview(null);

    setViewedPayrollId(null);

    try {

      const data = await api(
        `/api/payroll/preview/${encodeURIComponent(
          employeeId
        )}?month=${encodeURIComponent(month)}`,
        {
          method: "POST",
        }
      );

      // =============================================
      // VALIDATE PREVIEW RESPONSE
      // =============================================

      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        String(data.employeeId) !==
          String(employeeId) ||
        String(data.month) !== month
      ) {

        throw new Error(
          "The server returned an invalid salary preview."
        );
      }

      setPreview(data);

      if (
        existingPayrollStatus === "APPROVED"
      ) {

        setSuccess(
          "Comparison preview calculated successfully. The saved approved payroll remains unchanged."
        );

      } else {

        setSuccess(
          "Salary calculated successfully. Review the figures before generating a draft."
        );

      }

    } catch (err) {

      setError(
        err?.message ||
          "Unable to calculate employee salary."
      );

    } finally {

      setCalculating(false);

    }
  }

  // ===================================================
  // GENERATE PENDING PAYROLL
  //
  // Approved records cannot be overwritten.
  //
  // Backend recalculates the applicable salary
  // and saves the PENDING payroll record.
  // ===================================================

  async function generatePayroll() {

    if (!canGenerate) {
      return;
    }

    const attendanceDescription =
      selectedOutletManager
        ? "completed outlet work shifts"
        : "completed fingerprint attendance";

    const confirmed = window.confirm(

      `Generate a PENDING payroll draft for ${
        selectedEmployee?.fullName ||
        preview.employeeName ||
        "this employee"
      } for ${month}?\n\n` +

      `The backend will calculate the salary using the latest applicable salary settings and ${attendanceDescription}.\n\n` +

      "Review the saved payroll before approving it."

    );

    if (!confirmed) {
      return;
    }

    setGenerating(true);

    setError("");

    setSuccess("");

    try {

      await api(
        `/api/payroll/draft/${encodeURIComponent(
          employeeId
        )}?month=${encodeURIComponent(month)}`,
        {
          method: "POST",
        }
      );

      setPreview(null);

      setViewedPayrollId(null);

      setSuccess(
        "Payroll draft generated successfully."
      );

      await refresh();

    } catch (err) {

      setError(
        err?.message ||
          "Unable to generate payroll draft."
      );

    } finally {

      setGenerating(false);

    }
  }

  // ===================================================
  // FACTORY MANAGER VERIFICATION AND APPROVAL
  //
  // Only FACTORY_MANAGER is authorized by the backend.
  //
  // Existing approval workflow remains unchanged.
  // ===================================================

  async function approvePayroll(payroll) {

    if (
      !payroll?.payrollId ||
      normalizeValue(
        payroll.status
      ) !== "PENDING" ||
      actionInProgress ||
      loading ||
      payrollLoadError
    ) {
      return;
    }

    const confirmed = window.confirm(

      `Verify and approve payroll for ${
        payroll.employeeName ||
        "this employee"
      }?\n\n` +

      `Payroll month: ${month}\n` +

      `Employee role: ${employeeRoleLabel(
        payroll
      )}\n` +

      `Completed work days: ${formatDays(
        payroll.completedWorkDays
      )}\n` +

      `Regular hours: ${hoursLabel(
        payroll.regularHours
      )}\n` +

      `Regular pay: ${money(
        payroll.regularPay
      )}\n` +

      `Overtime hours: ${hoursLabel(
        payroll.overtimeHours
      )}\n` +

      `Overtime pay: ${money(
        payroll.overtimePay
      )}\n` +

      `Lunch allowance: ${money(
        payroll.lunchAllowance
      )}\n` +

      `Gross salary: ${money(
        payroll.grossSalary
      )}\n` +

      `Net salary: ${money(
        payroll.netSalary
      )}\n\n` +

      "After approval, the salary cannot be overwritten and will become available through the employee's authorized payroll endpoint."

    );

    if (!confirmed) {
      return;
    }

    setApprovingId(payroll.payrollId);

    setError("");

    setSuccess("");

    try {

      await api(
        `/api/payroll/approve/${encodeURIComponent(
          payroll.payrollId
        )}`,
        {
          method: "POST",
        }
      );

      setPreview(null);

      setViewedPayrollId(
        payroll.payrollId
      );

      const registeredEmployee =
        employees.find(
          (employee) =>
            String(employee.employeeId) ===
            String(payroll.employeeId)
        );

      setEmployeeId(
        registeredEmployee
          ? String(payroll.employeeId)
          : ""
      );

      setSuccess(
        "Payroll verified and approved successfully."
      );

      await refresh();

    } catch (err) {

      setError(
        err?.message ||
          "Unable to approve payroll."
      );

    } finally {

      setApprovingId(null);

    }
  }

  // ===================================================
  // MONTHLY PAYROLL SUMMARY
  // ===================================================

  const pendingPayrolls =
    payrolls.filter(
      (payroll) =>
        normalizeValue(
          payroll.status
        ) === "PENDING"
    );

  const approvedPayrolls =
    payrolls.filter(
      (payroll) =>
        normalizeValue(
          payroll.status
        ) === "APPROVED"
    );

  const totalLunchAllowance =
    sumPayrollAmount(
      payrolls,
      "lunchAllowance"
    );

  const totalOvertimePay =
    sumPayrollAmount(
      payrolls,
      "overtimePay"
    );

  const outletManagerCount =
    employees.filter(
      isOutletManager
    ).length;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="space-y-6">

      {/* ========================================== */}
      {/* HEADER */}
      {/* ========================================== */}

      <section className="rounded-3xl bg-[#17265B] p-7 text-white">

        <h2 className="text-2xl font-extrabold">
          Payroll Management
        </h2>

        <p className="mt-3 text-sm leading-6 text-blue-100">

          Calculate, verify and approve employee salaries
          using fingerprint attendance, Outlet Manager
          work shifts, fixed hourly overtime payments,
          EPF, ETF and daily own-lunch allowances.

        </p>

      </section>

      {/* ========================================== */}
      {/* MONTH SELECTOR */}
      {/* ========================================== */}

      <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-4">

          <div>

            <h3 className="text-lg font-bold text-[#17265B]">
              Select Payroll Month
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              View and generate payroll for the selected month.
            </p>

          </div>

          <div className="flex items-center gap-3">

            <CalendarDays
              size={19}
              className="text-[#3654FF]"
            />

            <input
              type="month"
              value={month}
              disabled={actionInProgress}
              onChange={(event) =>
                changeMonth(
                  event.target.value
                )
              }
              aria-label="Payroll month"
              className="rounded-xl border border-[#E5EAF5] p-3 text-sm disabled:cursor-not-allowed disabled:bg-slate-100"
            />

            <button
              type="button"
              onClick={handleRefresh}
              disabled={
                loading ||
                actionInProgress
              }
              className="rounded-xl border border-[#E5EAF5] p-3 text-[#3654FF] hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Refresh payroll"
            >

              <RefreshCw
                size={18}
                className={
                  loading
                    ? "animate-spin"
                    : ""
                }
              />

            </button>

          </div>

        </div>

      </section>

      {/* ========================================== */}
      {/* GENERAL ERROR */}
      {/* ========================================== */}

      {error && (

        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >

          <AlertCircle
            size={19}
            className="shrink-0"
          />

          {error}

        </div>

      )}

      {/* ========================================== */}
      {/* SUCCESS MESSAGE */}
      {/* ========================================== */}

      {success && (

        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >

          <CheckCircle2
            size={19}
            className="shrink-0"
          />

          {success}

        </div>

      )}

      {/* ========================================== */}
      {/* LOADING */}
      {/* ========================================== */}

      {loading ? (

        <div className="flex items-center justify-center gap-3 rounded-2xl bg-white p-10 text-slate-500">

          <Loader2
            size={20}
            className="animate-spin"
          />

          Loading payroll information...

        </div>

      ) : (

        <>

          {/* ====================================== */}
          {/* SUMMARY CARDS */}
          {/* ====================================== */}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <SummaryCard
              title="Registered Employees"
              value={
                employeeLoadError
                  ? "Unavailable"
                  : employees.length
              }
              description={
                employeeLoadError
                  ? "Employee list could not be loaded"
                  : `${outletManagerCount} Outlet Manager(s) included`
              }
              Icon={Users}
            />

            <SummaryCard
              title="Pending Payroll"
              value={
                payrollLoadError
                  ? "Unavailable"
                  : pendingPayrolls.length
              }
              description="Waiting for Factory Manager verification"
              Icon={Clock3}
            />

            <SummaryCard
              title="Approved Payroll"
              value={
                payrollLoadError
                  ? "Unavailable"
                  : approvedPayrolls.length
              }
              description="Salaries verified by Factory Manager"
              Icon={ShieldCheck}
            />

            <SummaryCard
              title="Lunch Allowances"
              value={
                payrollLoadError ||
                totalLunchAllowance == null
                  ? "Unavailable"
                  : money(totalLunchAllowance)
              }
              description="Total in saved payroll records"
              Icon={UtensilsCrossed}
            />

          </div>

          {/* ====================================== */}
          {/* EMPLOYEE LOADING ERROR */}
          {/* ====================================== */}

          {employeeLoadError && (

            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >

              <AlertCircle
                size={19}
                className="shrink-0"
              />

              <div>

                <p className="font-bold">
                  Unable to load registered employees
                </p>

                <p className="mt-1">
                  {employeeLoadError}
                </p>

                <p className="mt-2 text-xs">

                  Available monthly payroll records can
                  still be viewed. To calculate new salaries,
                  the backend must allow the Factory Manager
                  to access GET /api/payroll/employees.

                </p>

              </div>

            </div>

          )}

          {/* ====================================== */}
          {/* MONTHLY PAYROLL LOADING ERROR */}
          {/* ====================================== */}

          {payrollLoadError && (

            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >

              <AlertCircle
                size={19}
                className="shrink-0"
              />

              <div>

                <p className="font-bold">
                  Unable to load monthly payroll records
                </p>

                <p className="mt-1">
                  {payrollLoadError}
                </p>

                <p className="mt-2 text-xs">

                  Refresh the payroll register before
                  generating or approving salary records.

                </p>

              </div>

            </div>

          )}

          {/* ====================================== */}
          {/* CALCULATE EMPLOYEE SALARY */}
          {/* ====================================== */}

          <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

            <div className="mb-5 flex items-center gap-3">

              <div className="rounded-xl bg-[#EDF1FF] p-3">

                <Calculator
                  size={22}
                  className="text-[#3654FF]"
                />

              </div>

              <div>

                <h3 className="text-lg font-bold text-[#17265B]">
                  Calculate Employee Salary
                </h3>

                <p className="text-xs text-slate-500">

                  Select an employee and calculate
                  a monthly salary preview.

                </p>

              </div>

            </div>

            {/* ==================================== */}
            {/* EMPLOYEE DROPDOWN */}
            {/* ==================================== */}

            <label
              htmlFor="payroll-employee"
              className="mb-2 block text-sm font-semibold text-[#17265B]"
            >

              Select Employee

            </label>

            <select
              id="payroll-employee"
              value={employeeId}
              onChange={(event) =>
                changeEmployee(
                  event.target.value
                )
              }
              disabled={
                Boolean(employeeLoadError) ||
                actionInProgress
              }
              className="w-full rounded-xl border border-[#E5EAF5] bg-white p-3 text-sm disabled:cursor-not-allowed disabled:bg-slate-100"
            >

              <option value="">

                {employeeLoadError
                  ? "Employee list unavailable"
                  : "Choose an employee"}

              </option>

              {employees.map((employee) => (

                <option
                  key={employee.employeeId}
                  value={employee.employeeId}
                >

                  {employee.fullName}

                  {" — "}

                  {employeeRoleLabel(employee)}

                  {" "}

                  (ID: {employee.employeeId})

                  {!employee.salaryConfigured
                    ? " - Salary not configured"
                    : ""}

                  {hasOutletAccountProblem(employee)
                    ? " - Outlet account association required"
                    : ""}

                </option>

              ))}

            </select>

            {/* ==================================== */}
            {/* SELECTED EMPLOYEE INFORMATION */}
            {/* ==================================== */}

            {selectedEmployee && (

              <div className="mt-4 space-y-4">

                <div className="rounded-xl bg-[#F8FAFF] p-4">

                  <div className="flex flex-wrap items-center justify-between gap-3">

                    <div>

                      <p className="text-sm font-bold text-[#17265B]">

                        {selectedEmployee.fullName}

                      </p>

                      <p className="mt-1 text-xs text-slate-500">

                        Employee ID:{" "}

                        {selectedEmployee.employeeId}

                        {" | "}

                        {employeeRoleLabel(
                          selectedEmployee
                        )}

                      </p>

                    </div>

                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        selectedSalaryConfigured
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >

                      {selectedSalaryConfigured
                        ? "Salary Configured"
                        : "Salary Not Configured"}

                    </span>

                  </div>

                </div>

                {/* ================================== */}
                {/* EMPLOYEE SALARY SETTINGS */}
                {/* ================================== */}

                {selectedSalaryConfigured && (

                  <div>

                    <div className="mb-3">

                      <h4 className="text-sm font-bold text-[#17265B]">
                        Employee Salary Settings
                      </h4>

                      <p className="mt-1 text-xs text-slate-500">

                        Salary settings applicable to {month}.

                      </p>

                      {existingPayrollStatus === "APPROVED" && (

                        <p className="mt-1 text-[11px] text-emerald-700">

                          These settings are displayed for
                          reference. The saved approved
                          salary is shown separately.

                        </p>

                      )}

                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

                      <SalarySettingCard
                        label="Salary Type"
                        value={payTypeLabel(
                          selectedEmployee.payType
                        )}
                      />

                      <SalarySettingCard
                        label={
                          normalizeValue(
                            selectedEmployee.payType
                          ) === "MONTHLY"
                            ? "Monthly Basic Salary"
                            : "Regular Hourly Rate"
                        }
                        value={
                          normalizeValue(
                            selectedEmployee.payType
                          ) === "MONTHLY"
                            ? optionalMoney(
                                selectedEmployee.monthlyBasicSalary
                              )
                            : hasNonNegativeNumber(
                                selectedEmployee.hourlyRate
                              )
                              ? `${money(
                                  selectedEmployee.hourlyRate
                                )} / hour`
                              : "Not configured"
                        }
                      />

                      <SalarySettingCard
                        label="Standard Daily Working Hours"
                        value={
                          hasNonNegativeNumber(
                            selectedEmployee.standardDailyHours
                          ) &&
                          Number(
                            selectedEmployee.standardDailyHours
                          ) > 0
                            ? `${formatHours(
                                selectedEmployee.standardDailyHours
                              )} hours`
                            : "Not configured"
                        }
                      />

                      <SalarySettingCard
                        label={
                          selectedOvertimeMode ===
                          "LEGACY_MULTIPLIER"
                            ? "Legacy Overtime Multiplier"
                            : "Overtime Hourly Rate"
                        }
                        value={overtimeRateLabel(
                          selectedEmployee
                        )}
                      />

                    </div>

                    {/* SALARY EFFECTIVE DATE */}

                    {selectedEmployee.salaryEffectiveFrom && (

                      <p className="mt-3 text-[11px] text-slate-500">

                        Salary settings effective from:{" "}

                        {String(
                          selectedEmployee.salaryEffectiveFrom
                        ).slice(0, 10)}

                      </p>

                    )}

                  </div>

                )}

                {/* ================================== */}
                {/* ATTENDANCE SOURCE */}
                {/* ================================== */}

                <div
                  className={`rounded-xl border p-4 ${
                    selectedOutletManager
                      ? "border-purple-100 bg-purple-50"
                      : "border-[#DAE3FF] bg-[#EDF1FF]"
                  }`}
                >

                  <div
                    className={`flex items-center gap-2 text-xs font-bold ${
                      selectedOutletManager
                        ? "text-purple-800"
                        : "text-[#17265B]"
                    }`}
                  >

                    <Clock3 size={17} />

                    Attendance Source

                  </div>

                  <p
                    className={`mt-2 text-sm font-semibold ${
                      selectedOutletManager
                        ? "text-purple-700"
                        : "text-[#3654FF]"
                    }`}
                  >

                    {attendanceSourceLabel(
                      selectedEmployee
                    )}

                  </p>

                  <p className="mt-2 text-xs leading-5 text-slate-600">

                    {selectedOutletManager
                      ? "Salary calculations use completed outlet work shifts associated with this employee."
                      : "Salary calculations use completed fingerprint check-in and checkout attendance."}

                  </p>

                  {/* OUTLET ACCOUNT ASSOCIATION */}

                  {selectedOutletManager && (

                    <div className="mt-3 flex flex-wrap items-center gap-2">

                      <span className="text-xs font-semibold text-purple-800">
                        Outlet Account:
                      </span>

                      {selectedEmployee.outletAccountLinked === true ? (

                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">

                          <CheckCircle2 size={14} />

                          Linked

                        </span>

                      ) : selectedEmployee.outletAccountLinked === false ? (

                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">

                          Association Required

                        </span>

                      ) : (

                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">

                          Not Reported

                        </span>

                      )}

                    </div>

                  )}

                </div>

                {/* ================================== */}
                {/* OUTLET MANAGER LUNCH POLICY */}
                {/* ================================== */}

                {selectedOutletManager && (

                  <div className="flex items-start gap-3 rounded-xl border border-purple-100 bg-purple-50 p-4 text-xs leading-5 text-purple-800">

                    <UtensilsCrossed
                      size={18}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-bold">
                        Factory Lunch Allowance
                      </p>

                      <p className="mt-1">

                        Not applicable to Outlet Managers.
                        Outlet Manager payroll includes
                        the applicable basic salary,
                        overtime payments and existing
                        contribution and deduction amounts.

                      </p>

                    </div>

                  </div>

                )}

                {/* ================================== */}
                {/* OUTLET ACCOUNT ASSOCIATION ERROR */}
                {/* ================================== */}

                {selectedOutletAccountProblem && (

                  <div
                    role="alert"
                    className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800"
                  >

                    <AlertCircle
                      size={18}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-bold">
                        Outlet Manager account association required
                      </p>

                      <p className="mt-1">

                        This employee must be associated
                        with exactly one existing Outlet
                        Manager account so that completed
                        work shifts can be included in
                        salary calculations.

                      </p>

                      <p className="mt-2">

                        Correct the employee-account
                        association in the backend or
                        database, then refresh payroll
                        information.

                      </p>

                    </div>

                  </div>

                )}

                {/* ================================== */}
                {/* LEGACY SALARY CONFIGURATION */}
                {/* ================================== */}

                {selectedOvertimeMode ===
                  "LEGACY_MULTIPLIER" && (

                  <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800">

                    <AlertCircle
                      size={18}
                      className="shrink-0"
                    />

                    <div>

                      <p className="font-bold">
                        Legacy overtime configuration
                      </p>

                      <p className="mt-1">

                        This employee still uses the
                        previously configured overtime
                        multiplier because no fixed overtime
                        hourly rate has been configured
                        for the selected month.

                        The backend will apply the legacy
                        calculation for this salary configuration.

                      </p>

                    </div>

                  </div>

                )}

                {/* ================================== */}
                {/* MISSING SALARY CONFIGURATION */}
                {/* ================================== */}

                {!selectedSalaryConfigured && (

                  <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">

                    <AlertCircle
                      size={18}
                      className="shrink-0"
                    />

                    <p>

                      Salary settings are not configured
                      for this employee for the selected
                      month. Configure the employee salary
                      settings before calculating payroll.

                    </p>

                  </div>

                )}

                {selectedSalaryConfigured &&
                  selectedOvertimeMode ===
                    "NOT_CONFIGURED" && (

                    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">

                      <AlertCircle
                        size={18}
                        className="shrink-0"
                      />

                      <p>

                        An overtime payment configuration
                        could not be identified. The
                        backend will validate the applicable
                        salary settings before calculating
                        payroll.

                      </p>

                    </div>

                  )}

              </div>

            )}

            {/* ==================================== */}
            {/* WORKING HOURS AND OVERTIME POLICY */}
            {/* ==================================== */}

            <div className="mt-5 rounded-xl border border-[#DAE3FF] bg-[#F8FAFF] p-4">

              <div className="mb-3 flex items-center gap-2 text-xs font-bold text-[#17265B]">

                <Clock3
                  size={17}
                  className="text-[#3654FF]"
                />

                Working Hours & Overtime

              </div>

              <div className="grid gap-3 sm:grid-cols-3">

                <div className="rounded-xl border border-[#E5EAF5] bg-white p-3">

                  <p className="text-xs text-slate-500">
                    Regular Work Starts
                  </p>

                  <p className="mt-2 text-lg font-bold text-[#17265B]">

                    {FACTORY_WORK_START}

                  </p>

                </div>

                <div className="rounded-xl border border-[#E5EAF5] bg-white p-3">

                  <p className="text-xs text-slate-500">
                    Regular Work Ends
                  </p>

                  <p className="mt-2 text-lg font-bold text-[#17265B]">

                    {FACTORY_WORK_END}

                  </p>

                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">

                  <p className="text-xs text-emerald-700">
                    Overtime Starts After
                  </p>

                  <p className="mt-2 text-lg font-bold text-emerald-800">

                    {FACTORY_WORK_END}

                  </p>

                </div>

              </div>

              <p className="mt-3 text-xs leading-5 text-slate-600">

                Under the configured default working
                schedule, regular hours are calculated
                using actual completed working time between
                8:00 AM and 5:00 PM.

                Regular hours are capped at the employee's
                registered standard daily working hours.

              </p>

              <p className="mt-2 text-xs leading-5 text-slate-600">

                Eligible overtime is calculated using
                actual completed working time after
                5:00 PM until midnight in Sri Lanka local
                time. Early arrival before 8:00 AM is
                not counted as regular time or overtime.

              </p>

              <p className="mt-2 text-xs leading-5 text-slate-600">

                Fixed overtime payment = Eligible overtime
                hours × Configured overtime hourly rate.

              </p>

              {selectedOutletManager && (

                <p className="mt-2 text-xs font-semibold leading-5 text-purple-700">

                  For Outlet Managers, these calculations
                  use completed outlet shifts rather than
                  fingerprint attendance.

                </p>

              )}

              <p className="mt-2 text-[11px] leading-5 text-slate-500">

                The displayed schedule represents the default
                configuration. Actual payroll calculations
                are controlled by the backend settings.

              </p>

            </div>

            {/* ==================================== */}
            {/* EXISTING APPROVED PAYROLL STATUS */}
            {/* ==================================== */}

            {existingPayrollStatus === "APPROVED" && (

              <div className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-700">

                <CheckCircle2
                  size={17}
                  className="shrink-0"
                />

                <div>

                  <p className="font-bold">
                    Payroll Already Approved
                  </p>

                  <p className="mt-1">

                    This employee already has an approved
                    payroll for the selected month.
                    The complete saved salary breakdown
                    is displayed below.

                  </p>

                  <p className="mt-1">

                    A comparison preview may be calculated,
                    but approved payroll cannot be overwritten.

                  </p>

                </div>

              </div>

            )}

            {/* ==================================== */}
            {/* EXISTING PENDING PAYROLL STATUS */}
            {/* ==================================== */}

            {existingPayrollStatus === "PENDING" && (

              <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">

                <Clock3
                  size={17}
                  className="shrink-0"
                />

                <p>

                  A pending payroll already exists for
                  this employee. Generating a new draft
                  will update the pending salary using
                  the latest payroll calculation.

                </p>

              </div>

            )}

            {/* ==================================== */}
            {/* CALCULATE BUTTON */}
            {/* ==================================== */}

            <button
              type="button"
              onClick={calculateSalary}
              disabled={!canCalculate}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 text-sm font-bold text-white hover:bg-[#2845DB] disabled:cursor-not-allowed disabled:opacity-50"
            >

              {calculating ? (

                <Loader2
                  size={18}
                  className="animate-spin"
                />

              ) : (

                <Calculator size={18} />

              )}

              {calculating
                ? "Calculating Salary..."
                : existingPayrollStatus === "APPROVED"
                  ? "Calculate Comparison Preview"
                  : "Calculate Monthly Salary"}

            </button>

          </section>

          {/* ====================================== */}
          {/* NEW: SAVED APPROVED PAYROLL DETAILS */}
          {/* ====================================== */}

          {approvedPayroll &&
            !payrollLoadError && (

              <ApprovedPayrollDetails
                payroll={approvedPayroll}
                month={month}
              />

            )}

          {/* ====================================== */}
          {/* SALARY CALCULATION PREVIEW */}
          {/* ====================================== */}

          {validPreview && (

            <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

                <div>

                  <h3 className="text-lg font-bold text-[#17265B]">

                    {existingPayrollStatus === "APPROVED"
                      ? "Salary Comparison Preview"
                      : "Salary Calculation Preview"}

                  </h3>

                  <p className="mt-1 text-sm text-slate-500">

                    {preview.employeeName}

                    {" — "}

                    {preview.month}

                  </p>

                  <p className="mt-1 text-xs text-slate-500">

                    {employeeRoleLabel(
                      selectedEmployee
                    )}

                    {" | "}

                    {payTypeLabel(
                      preview.payType
                    )}

                  </p>

                </div>

                <span className="rounded-full bg-[#EDF1FF] px-3 py-1.5 text-xs font-bold text-[#3654FF]">

                  PREVIEW

                </span>

              </div>

              {/* ================================== */}
              {/* APPROVED RECORD COMPARISON NOTICE */}
              {/* ================================== */}

              {existingPayrollStatus === "APPROVED" && (

                <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">

                  <AlertCircle
                    size={17}
                    className="shrink-0"
                  />

                  <p>

                    This is a new calculation for comparison
                    only. It does not replace or modify the
                    employee's previously approved salary.

                  </p>

                </div>

              )}

              {/* ================================== */}
              {/* ATTENDANCE SOURCE INFORMATION */}
              {/* ================================== */}

              <div
                className={`mb-5 rounded-xl p-4 ${
                  selectedOutletManager
                    ? "bg-purple-50"
                    : "bg-[#EDF1FF]"
                }`}
              >

                <div
                  className={`flex items-center gap-2 text-xs font-bold ${
                    selectedOutletManager
                      ? "text-purple-800"
                      : "text-[#17265B]"
                  }`}
                >

                  <Clock3 size={16} />

                  {attendanceSourceLabel(
                    selectedEmployee
                  )}

                </div>

                <p className="mt-2 text-xs leading-5 text-slate-600">

                  {selectedOutletManager
                    ? "The attendance totals below are calculated using completed outlet shifts."
                    : "The attendance totals below are calculated using completed fingerprint attendance."}

                </p>

              </div>

              {/* ================================== */}
              {/* ATTENDANCE TOTALS */}
              {/* ================================== */}

              <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">

                <AttendanceCard
                  label="Completed Work Days"
                  value={formatDays(
                    preview.completedWorkDays
                  )}
                />

                <AttendanceCard
                  label="Standard Daily Hours"
                  value={hoursLabel(
                    selectedEmployee?.standardDailyHours
                  )}
                />

                <AttendanceCard
                  label="Regular Hours"
                  value={hoursLabel(
                    preview.regularHours
                  )}
                />

                <AttendanceCard
                  label="Eligible Overtime Hours"
                  value={hoursLabel(
                    preview.overtimeHours
                  )}
                  description="Calculated using the configured overtime start time"
                  highlighted
                />

              </div>

              {/* ================================== */}
              {/* OVERTIME SALARY BREAKDOWN */}
              {/* ================================== */}

              <div className="mb-5 rounded-2xl border border-[#E5EAF5] bg-[#F8FAFF] p-4">

                <div className="mb-4 flex items-center gap-2">

                  <Wallet
                    size={18}
                    className="text-[#3654FF]"
                  />

                  <h4 className="text-sm font-bold text-[#17265B]">
                    Overtime Payment
                  </h4>

                </div>

                <div className="grid gap-3 sm:grid-cols-3">

                  <div className="rounded-xl bg-white p-4">

                    <p className="text-xs text-slate-500">

                      {selectedOvertimeMode ===
                      "LEGACY_MULTIPLIER"
                        ? "Configured Legacy Multiplier"
                        : "Configured OT Hourly Rate"}

                    </p>

                    <p className="mt-2 break-words text-lg font-bold text-[#17265B]">

                      {overtimeRateLabel(
                        selectedEmployee
                      )}

                    </p>

                  </div>

                  <div className="rounded-xl bg-white p-4">

                    <p className="text-xs text-slate-500">
                      Eligible OT Hours
                    </p>

                    <p className="mt-2 text-lg font-bold text-[#17265B]">

                      {hoursLabel(
                        preview.overtimeHours
                      )}

                    </p>

                  </div>

                  <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">

                    <p className="text-xs font-semibold text-emerald-700">
                      Total Overtime Payment
                    </p>

                    <p className="mt-2 text-lg font-extrabold text-emerald-800">

                      {money(
                        preview.overtimePay
                      )}

                    </p>

                  </div>

                </div>

                <p className="mt-3 text-xs leading-5 text-slate-500">

                  {selectedOvertimeMode ===
                    "LEGACY_MULTIPLIER"
                      ? "Overtime payment has been calculated by the backend using the applicable legacy salary configuration."
                      : selectedOvertimeMode ===
                          "FIXED_RATE"
                        ? "The backend calculates overtime payment using actual eligible working time and the configured fixed hourly overtime rate."
                        : "Overtime payment is the calculated amount returned by the backend."}

                </p>

                {normalizeValue(
                  preview.payType
                ) === "MONTHLY" && (

                  <p className="mt-2 text-xs font-semibold leading-5 text-[#3654FF]">

                    Earned overtime payment is added to
                    the monthly basic salary.

                  </p>

                )}

                <p className="mt-2 text-[11px] leading-5 text-slate-500">

                  Displayed hours may be rounded to four
                  decimal places. Actual salary payments
                  are calculated by the backend using
                  worked time before display rounding.

                </p>

              </div>

              {/* ================================== */}
              {/* COMPLETE SALARY BREAKDOWN */}
              {/* ================================== */}

              <SalaryBreakdown
                payroll={preview}
                outletManager={selectedOutletManager}
              />

              {/* ================================== */}
              {/* GENERATE PENDING PAYROLL */}
              {/* ================================== */}

              <button
                type="button"
                onClick={generatePayroll}
                disabled={!canGenerate}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 text-sm font-bold text-white hover:bg-[#2845DB] disabled:cursor-not-allowed disabled:opacity-50"
              >

                {generating ? (

                  <Loader2
                    size={18}
                    className="animate-spin"
                  />

                ) : existingPayrollStatus === "APPROVED" ? (

                  <ShieldCheck size={18} />

                ) : (

                  <Wallet size={18} />

                )}

                {generating
                  ? "Generating Payroll..."
                  : existingPayrollStatus === "APPROVED"
                    ? "Payroll Already Approved"
                    : "Generate Pending Payroll"}

              </button>

            </section>

          )}

          {/* ====================================== */}
          {/* MONTHLY PAYROLL REGISTER */}
          {/* ====================================== */}

          <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">

              <div>

                <h3 className="text-lg font-bold text-[#17265B]">
                  Monthly Payroll Register
                </h3>

                <p className="mt-2 text-xs text-slate-500">

                  Factory Manager verifies pending salaries
                  and approves them directly.

                </p>

              </div>

              {/* TOTAL SAVED OVERTIME PAYMENTS */}

              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">

                <p className="text-xs text-emerald-700">
                  Total Saved Overtime Payments
                </p>

                <p className="mt-1 text-lg font-bold text-emerald-800">

                  {payrollLoadError ||
                  totalOvertimePay == null
                    ? "Unavailable"
                    : money(totalOvertimePay)}

                </p>

              </div>

            </div>

            <div className="overflow-x-auto">

              <table className="w-full min-w-[1580px] text-left text-sm">

                <thead>

                  <tr className="border-b border-[#E5EAF5] text-xs uppercase text-slate-500">

                    <th className="px-3 py-3">
                      Employee
                    </th>

                    <th className="px-3 py-3">
                      Salary Type
                    </th>

                    <th className="px-3 py-3">
                      Completed Work Days
                    </th>

                    <th className="px-3 py-3">
                      Regular / Basic Pay
                    </th>

                    <th className="px-3 py-3">
                      Regular Hours
                    </th>

                    <th className="px-3 py-3">
                      Overtime Hours
                    </th>

                    <th className="px-3 py-3">
                      Overtime Pay
                    </th>

                    <th className="px-3 py-3">
                      Gross Salary
                    </th>

                    <th className="px-3 py-3">
                      Lunch Allowance
                    </th>

                    <th className="px-3 py-3">
                      Net Salary
                    </th>

                    <th className="px-3 py-3">
                      Status
                    </th>

                    <th className="px-3 py-3">
                      Verification
                    </th>

                  </tr>

                </thead>

                <tbody>

                  {payrolls.map((payroll) => {

                    const outletManager =
                      isOutletManager(payroll);

                    const isApproving =
                      approvingId !== null &&
                      String(approvingId) ===
                        String(payroll.payrollId);

                    const status =
                      normalizeValue(
                        payroll.status
                      );

                    const approved =
                      status === "APPROVED";

                    const pending =
                      status === "PENDING";

                    const currentlyViewed =
                      approvedPayroll != null &&
                      String(
                        approvedPayroll.payrollId
                      ) ===
                        String(payroll.payrollId);

                    return (

                      <tr
                        key={payroll.payrollId}
                        className={`border-b border-slate-100 ${
                          currentlyViewed
                            ? "bg-emerald-50/40"
                            : ""
                        }`}
                      >

                        {/* EMPLOYEE DETAILS */}

                        <td className="px-3 py-4 font-semibold text-[#17265B]">

                          {payroll.employeeName}

                          <p className="mt-1 text-xs font-normal text-slate-500">

                            ID: {payroll.employeeId}

                          </p>

                          <span
                            className={`mt-2 inline-flex rounded-lg px-2 py-1 text-[10px] font-semibold ${
                              outletManager
                                ? "bg-purple-50 text-purple-700"
                                : "bg-[#EDF1FF] text-[#3654FF]"
                            }`}
                          >

                            {employeeRoleLabel(
                              payroll
                            )}

                          </span>

                        </td>

                        {/* SALARY TYPE */}

                        <td className="px-3 py-4 text-xs text-slate-600">

                          {payTypeLabel(
                            payroll.payType
                          )}

                        </td>

                        {/* COMPLETED WORK DAYS */}

                        <td className="whitespace-nowrap px-3 py-4 font-semibold text-slate-700">

                          {formatDays(
                            payroll.completedWorkDays
                          )}

                        </td>

                        {/* REGULAR / MONTHLY BASIC PAY */}

                        <td className="whitespace-nowrap px-3 py-4 font-semibold text-[#17265B]">

                          {money(
                            payroll.regularPay
                          )}

                        </td>

                        {/* REGULAR HOURS */}

                        <td className="whitespace-nowrap px-3 py-4 text-slate-700">

                          {hoursLabel(
                            payroll.regularHours
                          )}

                        </td>

                        {/* OVERTIME HOURS */}

                        <td className="whitespace-nowrap px-3 py-4">

                          <span className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">

                            {hoursLabel(
                              payroll.overtimeHours
                            )}

                          </span>

                        </td>

                        {/* OVERTIME PAY */}

                        <td className="whitespace-nowrap px-3 py-4 font-semibold text-emerald-700">

                          {money(
                            payroll.overtimePay
                          )}

                        </td>

                        {/* GROSS SALARY */}

                        <td className="whitespace-nowrap px-3 py-4">

                          {money(
                            payroll.grossSalary
                          )}

                        </td>

                        {/* LUNCH ALLOWANCE */}

                        <td className="whitespace-nowrap px-3 py-4">

                          {money(
                            payroll.lunchAllowance
                          )}

                          {outletManager &&
                            hasNumber(
                              payroll.lunchAllowance
                            ) &&
                            Number(
                              payroll.lunchAllowance
                            ) === 0 && (

                              <p className="mt-1 text-[10px] text-purple-600">

                                Not applicable

                              </p>

                            )}

                        </td>

                        {/* NET SALARY */}

                        <td className="whitespace-nowrap px-3 py-4 font-bold text-[#17265B]">

                          {money(
                            payroll.netSalary
                          )}

                        </td>

                        {/* PAYROLL STATUS */}

                        <td className="px-3 py-4">

                          <span
                            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                              approved
                                ? "bg-emerald-100 text-emerald-700"
                                : pending
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >

                            {status || "UNKNOWN"}

                          </span>

                        </td>

                        {/* FACTORY MANAGER VERIFICATION */}

                        <td className="px-3 py-4">

                          {pending ? (

                            <button
                              type="button"
                              onClick={() =>
                                approvePayroll(payroll)
                              }
                              disabled={
                                actionInProgress ||
                                Boolean(payrollLoadError)
                              }
                              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >

                              {isApproving ? (

                                <Loader2
                                  size={15}
                                  className="animate-spin"
                                />

                              ) : (

                                <FileCheck2 size={15} />

                              )}

                              {isApproving
                                ? "Approving..."
                                : "Verify & Approve"}

                            </button>

                          ) : approved ? (

                            <div className="flex flex-col items-start gap-2">

                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">

                                <CheckCircle2 size={16} />

                                Verified

                              </span>

                              {/* VIEW APPROVED PAYROLL */}

                              <button
                                type="button"
                                onClick={() =>
                                  viewApprovedPayroll(
                                    payroll
                                  )
                                }
                                disabled={
                                  actionInProgress ||
                                  Boolean(payrollLoadError)
                                }
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#DAE3FF] bg-[#EDF1FF] px-3 py-2 text-xs font-semibold text-[#3654FF] hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >

                                <FileCheck2 size={14} />

                                {currentlyViewed
                                  ? "Details Selected"
                                  : "View Details"}

                              </button>

                            </div>

                          ) : (

                            <span className="text-xs text-slate-500">

                              —

                            </span>

                          )}

                        </td>

                      </tr>

                    );
                  })}

                </tbody>

              </table>

              {/* EMPTY PAYROLL RECORDS */}

              {!payrollLoadError &&
                payrolls.length === 0 && (

                  <p className="py-8 text-center text-sm text-slate-500">

                    No payroll records have been generated
                    for {month}.

                  </p>

                )}

              {/* PAYROLL REGISTER ERROR */}

              {payrollLoadError && (

                <p className="py-8 text-center text-sm text-slate-500">

                  Monthly payroll records are unavailable.
                  Refresh after resolving the API error.

                </p>

              )}

            </div>

            <p className="mt-4 text-xs leading-5 text-slate-500">

              The register displays stored payroll amounts.
              Current employee salary settings are not used
              to recalculate previously saved or approved
              payroll records.

            </p>

            {/* APPROVED PAYROLL DETAILS NOTICE */}

            {approvedPayrolls.length > 0 && (

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">

                <ShieldCheck
                  size={16}
                  className="shrink-0"
                />

                <p>

                  Select View Details in an approved payroll
                  row to display its saved attendance totals,
                  overtime payment, contributions, deductions,
                  net salary and approval information above.

                </p>

              </div>

            )}

            {/* PENDING PAYROLL NOTICE */}

            {pendingPayrolls.length > 0 && (

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">

                <AlertCircle
                  size={16}
                  className="shrink-0"
                />

                <p>

                  If a pending payroll was generated before
                  the new overtime calculation was introduced,
                  calculate and regenerate that draft before
                  approving it.

                </p>

              </div>

            )}

          </section>

          {/* ====================================== */}
          {/* EXISTING INFORMATION NOTICE */}
          {/* ====================================== */}

          <div className="rounded-xl bg-[#EDF1FF] p-4 text-sm leading-6 text-[#17265B]">

            The Factory Manager is responsible for
            salary calculations, verification and
            approval. Approved salaries become visible
            to employees, including Outlet Managers
            with linked authorized accounts, through
            their personal payroll access.

            <p className="mt-2">

              Admin receives a read-only salary
              allocation summary and does not need
              to approve payroll.

            </p>

          </div>

        </>

      )}

    </div>
  );
}