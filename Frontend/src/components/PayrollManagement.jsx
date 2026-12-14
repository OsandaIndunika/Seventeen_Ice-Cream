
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
// FACTORY CURRENT MONTH
// =====================================================

function factoryMonth() {
  return new Date()
    .toLocaleDateString("sv-SE", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
    })
    .slice(0, 7);
}

// =====================================================
// AUTHENTICATION
// =====================================================

function getToken() {
  const raw =
    localStorage.getItem("seventeen_auth") ||
    sessionStorage.getItem("seventeen_auth");

  if (!raw) return null;

  try {
    const auth = JSON.parse(raw);

    return (
      auth?.token ||
      auth?.accessToken ||
      auth?.jwt ||
      auth?.user?.token ||
      auth?.user?.accessToken ||
      null
    );
  } catch {
    return null;
  }
}

// =====================================================
// API HELPER
// =====================================================

async function api(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Please log in again.");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
    signal: options.signal,
  });

  const contentType =
    response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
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
// CURRENCY
// =====================================================

function money(value) {
  return `LKR ${Number(value ?? 0).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// SUMMARY CARD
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
// SALARY BREAKDOWN ROW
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

      <span className="font-bold text-[#17265B]">
        {money(value)}
      </span>
    </div>
  );
}

// =====================================================
// FACTORY MANAGER PAYROLL MANAGEMENT
// =====================================================

export default function PayrollManagement() {

  // ===================================================
  // STATES
  // ===================================================

  const [month, setMonth] = useState(factoryMonth);

  const [employees, setEmployees] = useState([]);

  const [payrolls, setPayrolls] = useState([]);

  const [employeeId, setEmployeeId] = useState("");

  const [preview, setPreview] = useState(null);

  const [loading, setLoading] = useState(true);

  const [calculating, setCalculating] = useState(false);

  const [generating, setGenerating] = useState(false);

  const [approvingId, setApprovingId] = useState(null);

  const [error, setError] = useState("");

  // Separate error for employee-list loading
  const [employeeLoadError, setEmployeeLoadError] = useState("");

  const [success, setSuccess] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // ===================================================
  // LOAD EMPLOYEES AND MONTHLY PAYROLL INDEPENDENTLY
  //
  // GET /api/payroll/employees
  // GET /api/payroll/manager?month=YYYY-MM
  //
  // IMPORTANT:
  // Failure of employee endpoint will not discard
  // successfully loaded monthly payroll records.
  // ===================================================

  const refresh = useCallback(async (signal) => {

    const [employeeResult, payrollResult] =
      await Promise.allSettled([
        api("/api/payroll/employees", { signal }),

        api(
          `/api/payroll/manager?month=${encodeURIComponent(
            month
          )}`,
          { signal }
        ),
      ]);

    if (signal?.aborted) return;

    // -----------------------------------------------
    // EMPLOYEE RESPONSE
    // -----------------------------------------------

    if (employeeResult.status === "fulfilled") {
      const employeeData = employeeResult.value;

      setEmployees(
        Array.isArray(employeeData)
          ? employeeData
          : []
      );

      setEmployeeLoadError("");
    } else {
      if (
        employeeResult.reason?.name === "AbortError"
      ) {
        return;
      }

      setEmployees([]);

      setEmployeeLoadError(
        employeeResult.reason?.message ||
        "Unable to load employee information."
      );
    }

    // -----------------------------------------------
    // MONTHLY PAYROLL RESPONSE
    // -----------------------------------------------

    if (payrollResult.status === "fulfilled") {
      const payrollData = payrollResult.value;

      setPayrolls(
        Array.isArray(payrollData)
          ? payrollData
          : []
      );

      setError("");
    } else {
      if (
        payrollResult.reason?.name === "AbortError"
      ) {
        return;
      }

      setPayrolls([]);

      setError(
        payrollResult.reason?.message ||
        "Unable to load monthly payroll information."
      );
    }

  }, [month]);

  // ===================================================
  // INITIAL LOAD AND REFRESH
  // ===================================================

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");
      setEmployeeLoadError("");
      setSuccess("");

      try {
        await refresh(controller.signal);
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

    return () => controller.abort();
  }, [refresh, refreshKey]);

  // ===================================================
  // MONTH CHANGE
  // ===================================================

  function changeMonth(value) {
    if (!value) return;

    setMonth(value);
    setPreview(null);
    setError("");
    setEmployeeLoadError("");
    setSuccess("");
  }

  // ===================================================
  // EMPLOYEE CHANGE
  // ===================================================

  function changeEmployee(value) {
    setEmployeeId(value);
    setPreview(null);
    setError("");
    setSuccess("");
  }

  // ===================================================
  // MANUAL REFRESH
  // ===================================================

  function handleRefresh() {
    setPreview(null);
    setRefreshKey((previous) => previous + 1);
  }

  // ===================================================
  // CALCULATE SALARY PREVIEW
  //
  // Only calculates salary.
  // Does NOT save or approve.
  // ===================================================

  async function calculateSalary() {
    if (!employeeId || calculating) return;

    setCalculating(true);
    setError("");
    setSuccess("");
    setPreview(null);

    try {
      const data = await api(
        `/api/payroll/preview/${encodeURIComponent(
          employeeId
        )}?month=${encodeURIComponent(month)}`,
        {
          method: "POST",
        }
      );

      setPreview(data);

      setSuccess(
        "Salary calculated successfully. Review the figures before generating a draft."
      );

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
  // Saves the calculated monthly salary.
  //
  // Manager must verify before final approval.
  // ===================================================

  async function generatePayroll() {
    if (!employeeId || !preview || generating) return;

    const confirmed = window.confirm(
      "Generate a PENDING payroll draft using the current payroll calculations?"
    );

    if (!confirmed) return;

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
  // MANAGER VERIFICATION AND APPROVAL
  //
  // Only FACTORY_MANAGER role is authorized
  // to call this endpoint.
  //
  // Admin approval is not required.
  // ===================================================

  async function approvePayroll(payroll) {
    if (
      !payroll?.payrollId ||
      payroll.status !== "PENDING" ||
      approvingId
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Verify and approve payroll for ${
        payroll.employeeName || "this employee"
      }?\n\nAfter approval, the salary will become visible in the Employee Dashboard.`
    );

    if (!confirmed) return;

    setApprovingId(payroll.payrollId);
    setError("");
    setSuccess("");

    try {
      await api(
        `/api/payroll/approve/${payroll.payrollId}`,
        {
          method: "POST",
        }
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
  // CALCULATE SUMMARY
  // ===================================================

  const pendingPayrolls = payrolls.filter(
    (payroll) => payroll.status === "PENDING"
  );

  const approvedPayrolls = payrolls.filter(
    (payroll) => payroll.status === "APPROVED"
  );

  const totalLunchAllowance = payrolls.reduce(
    (total, payroll) =>
      total + Number(payroll.lunchAllowance || 0),
    0
  );

  const selectedEmployee = employees.find(
    (employee) =>
      String(employee.employeeId) ===
      String(employeeId)
  );

  const existingPayroll = payrolls.find(
    (payroll) =>
      String(payroll.employeeId) ===
      String(employeeId)
  );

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
          using fingerprint attendance, overtime, EPF,
          ETF and daily own-lunch allowances.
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
              onChange={(event) =>
                changeMonth(event.target.value)
              }
              className="rounded-xl border border-[#E5EAF5] p-3 text-sm"
            />

            <button
              type="button"
              onClick={handleRefresh}
              className="rounded-xl border border-[#E5EAF5] p-3 text-[#3654FF] hover:bg-[#EDF1FF]"
              aria-label="Refresh payroll"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ========================================== */}
      {/* GENERAL ERROR / SUCCESS */}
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
                  : "Active employees available for payroll"
              }
              Icon={Users}
            />

            <SummaryCard
              title="Pending Payroll"
              value={pendingPayrolls.length}
              description="Waiting for Factory Manager verification"
              Icon={Clock3}
            />

            <SummaryCard
              title="Approved Payroll"
              value={approvedPayrolls.length}
              description="Salaries verified by Factory Manager"
              Icon={ShieldCheck}
            />

            <SummaryCard
              title="Lunch Allowances"
              value={money(totalLunchAllowance)}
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
                  Monthly payroll records can still be viewed.
                  To calculate new salaries, the backend must
                  allow the Factory Manager to access
                  GET /api/payroll/employees.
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
                  Select an employee and calculate a monthly salary preview.
                </p>
              </div>
            </div>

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
                changeEmployee(event.target.value)
              }
              disabled={Boolean(employeeLoadError)}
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
                  {employee.fullName} (ID: {employee.employeeId})
                  {!employee.salaryConfigured
                    ? " - Salary not configured"
                    : ""}
                </option>
              ))}
            </select>

            {selectedEmployee && (
              <div className="mt-3 rounded-xl bg-[#F8FAFF] p-3 text-xs text-slate-600">
                Employee: {selectedEmployee.fullName}
                {" | "}
                Salary settings:{" "}
                {selectedEmployee.salaryConfigured
                  ? "Configured"
                  : "Not configured"}
              </div>
            )}

            {existingPayroll?.status === "APPROVED" && (
              <p className="mt-3 text-sm text-emerald-700">
                This employee already has an approved
                payroll for the selected month.
              </p>
            )}

            <button
              type="button"
              onClick={calculateSalary}
              disabled={
                !employeeId ||
                calculating ||
                generating ||
                !selectedEmployee?.salaryConfigured ||
                Boolean(employeeLoadError)
              }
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
                : "Calculate Monthly Salary"}
            </button>
          </section>

          {/* ====================================== */}
          {/* SALARY PREVIEW */}
          {/* ====================================== */}

          {preview && (
            <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-[#17265B]">
                    Salary Calculation Preview
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    {preview.employeeName} — {preview.month}
                  </p>
                </div>

                <span className="rounded-full bg-[#EDF1FF] px-3 py-1.5 text-xs font-bold text-[#3654FF]">
                  PREVIEW
                </span>
              </div>

              {/* ATTENDANCE INFORMATION */}

              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[#F8FAFF] p-4">
                  <p className="text-xs text-slate-500">
                    Completed Work Days
                  </p>

                  <p className="mt-2 text-xl font-bold text-[#17265B]">
                    {preview.completedWorkDays ?? 0}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F8FAFF] p-4">
                  <p className="text-xs text-slate-500">
                    Regular Hours
                  </p>

                  <p className="mt-2 text-xl font-bold text-[#17265B]">
                    {preview.regularHours ?? 0}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F8FAFF] p-4">
                  <p className="text-xs text-slate-500">
                    Overtime Hours
                  </p>

                  <p className="mt-2 text-xl font-bold text-[#17265B]">
                    {preview.overtimeHours ?? 0}
                  </p>
                </div>
              </div>

              {/* SALARY BREAKDOWN */}

              <div className="space-y-1">
                <SalaryRow
                  label="Regular Pay"
                  value={preview.regularPay}
                />

                <SalaryRow
                  label="Overtime Pay"
                  value={preview.overtimePay}
                />

                <SalaryRow
                  label="Other Earnings"
                  value={preview.otherEarnings}
                />

                <SalaryRow
                  label="Own-Lunch Allowance"
                  value={preview.lunchAllowance}
                />

                <div className="px-3 py-2 text-xs text-slate-500">
                  Eligible own-lunch days:{" "}
                  {preview.eligibleOwnLunchDays ?? 0}
                </div>

                <SalaryRow
                  label="Gross Salary"
                  value={preview.grossSalary}
                  highlighted
                />

                <SalaryRow
                  label="Employee EPF (8%)"
                  value={preview.epfEmployee}
                />

                <SalaryRow
                  label="Employer EPF (12%)"
                  value={preview.epfEmployer}
                />

                <SalaryRow
                  label="Employer ETF (3%)"
                  value={preview.etfEmployer}
                />

                <SalaryRow
                  label="Other Deductions"
                  value={preview.otherDeductions}
                />

                <SalaryRow
                  label="Net Salary"
                  value={preview.netSalary}
                  highlighted
                />
              </div>

              <p className="mt-4 text-xs leading-5 text-slate-500">
                Employer EPF and ETF are company
                contributions and are not deducted
                from employee net salary.
              </p>

              <button
                type="button"
                onClick={generatePayroll}
                disabled={
                  generating ||
                  existingPayroll?.status === "APPROVED"
                }
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 text-sm font-bold text-white hover:bg-[#2845DB] disabled:opacity-50"
              >
                {generating ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Wallet size={18} />
                )}

                {generating
                  ? "Generating Payroll..."
                  : "Generate Pending Payroll"}
              </button>
            </section>
          )}

          {/* ====================================== */}
          {/* MONTHLY PAYROLL REGISTER */}
          {/* ====================================== */}

          <section className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">

            <div className="mb-5">
              <h3 className="text-lg font-bold text-[#17265B]">
                Monthly Payroll Register
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                Factory Manager verifies pending salaries
                and approves them directly.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5EAF5] text-xs uppercase text-slate-500">
                    <th className="px-3 py-3">
                      Employee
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
                  {payrolls.map((payroll) => (
                    <tr
                      key={payroll.payrollId}
                      className="border-b border-slate-100"
                    >
                      <td className="px-3 py-4 font-semibold text-[#17265B]">
                        {payroll.employeeName}

                        <p className="mt-1 text-xs font-normal text-slate-500">
                          ID: {payroll.employeeId}
                        </p>
                      </td>

                      <td className="px-3 py-4">
                        {money(payroll.grossSalary)}
                      </td>

                      <td className="px-3 py-4">
                        {money(payroll.lunchAllowance)}
                      </td>

                      <td className="px-3 py-4 font-bold">
                        {money(payroll.netSalary)}
                      </td>

                      <td className="px-3 py-4">
                        <span
                          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                            payroll.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {payroll.status}
                        </span>
                      </td>

                      <td className="px-3 py-4">
                        {payroll.status === "PENDING" ? (
                          <button
                            type="button"
                            onClick={() =>
                              approvePayroll(payroll)
                            }
                            disabled={approvingId !== null}
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {approvingId === payroll.payrollId ? (
                              <Loader2
                                size={15}
                                className="animate-spin"
                              />
                            ) : (
                              <FileCheck2 size={15} />
                            )}

                            Verify & Approve
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 size={16} />
                            Verified
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {payrolls.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No payroll records have been generated
                  for {month}.
                </p>
              )}
            </div>
          </section>

          {/* ====================================== */}
          {/* INFORMATION NOTICE */}
          {/* ====================================== */}

          <div className="rounded-xl bg-[#EDF1FF] p-4 text-sm leading-6 text-[#17265B]">
            The Factory Manager is responsible for
            salary calculations, verification and
            approval. Approved salaries become visible
            to employees in their dashboards.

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
