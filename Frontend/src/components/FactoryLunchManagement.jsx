
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  UtensilsCrossed,
  House,
  Users,
  Clock3,
  RefreshCw,
  Loader2,
  AlertCircle,
  CalendarDays,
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
// EXISTING AUTO REFRESH INTERVAL
// =====================================================

const REFRESH_INTERVAL = 5000;

// =====================================================
// FACTORY DATE - ASIA/COLOMBO
//
// Employees can select lunch ONLY for today.
//
// Factory Manager views today's lunch selections.
//
// Tomorrow becomes available automatically when
// the new day begins in Sri Lanka.
// =====================================================

function factoryToday() {
  return new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

// =====================================================
// EXISTING JWT TOKEN HELPER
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
// FETCH TODAY'S LUNCH SUMMARY
//
// EXISTING ENDPOINT:
//
// GET /api/factory-manager/lunch/date?date=YYYY-MM-DD
//
// The date is always today's factory date.
//
// The backend returns:
//
// date
// totalEmployees
// ownLunchCount
// companyLunchCount
// pendingCount
// mealsToPrepare
// employees
//
// Fingerprint attendance is NOT required for
// employees to appear in the lunch register.
// =====================================================

async function fetchLunchSummary(
  selectedDate,
  signal
) {
  const token = getToken();

  if (!token) {
    throw new Error("Login session expired.");
  }

  const response = await fetch(
    `${API_BASE}/api/factory-manager/lunch/date?date=${encodeURIComponent(
      selectedDate
    )}`,
    {
      method: "GET",
      signal,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const contentType =
    response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    throw new Error(
      data?.detail ||
      data?.message ||
      `Could not load lunch summary (${response.status}).`
    );
  }

  return data;
}

// =====================================================
// EXISTING COUNT CARD
//
// DESIGN AND FUNCTIONALITY PRESERVED
// =====================================================

function CountCard({
  title,
  value,
  description,
  Icon,
}) {
  return (
    <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between">

        <p className="text-xs font-semibold text-slate-500">
          {title}
        </p>

        <Icon
          size={20}
          className="text-[#3654FF]"
        />

      </div>

      <p className="mt-4 text-3xl font-bold text-[#17265B]">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>

    </div>
  );
}

// =====================================================
// FACTORY LUNCH MANAGEMENT
// =====================================================

export default function FactoryLunchManagement() {

  // ===================================================
  // TODAY'S FACTORY DATE ONLY
  //
  // Tomorrow date state has been removed.
  //
  // There is no manual date selection.
  // ===================================================

  const [todayDate, setTodayDate] =
    useState(factoryToday);

  // ===================================================
  // EXISTING STATES
  // ===================================================

  const [summary, setSummary] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  // ===================================================
  // REQUEST MANAGEMENT
  //
  // Prevents outdated API responses from replacing
  // the current day's lunch summary.
  // ===================================================

  const requestControllerRef = useRef(null);

  const requestNumberRef = useRef(0);

  // ===================================================
  // CHECK CURRENT FACTORY DATE
  //
  // Used when:
  //
  // - The component loads.
  // - Automatic refresh runs.
  // - Manager clicks Refresh.
  // - Browser tab becomes visible.
  //
  // When midnight passes, the displayed date changes.
  // ===================================================

  const updateTodayDate = useCallback(() => {

    const currentToday = factoryToday();

    if (currentToday !== todayDate) {

      // Cancel requests belonging to the previous day.

      if (requestControllerRef.current) {
        requestControllerRef.current.abort();

        requestControllerRef.current = null;
      }

      requestNumberRef.current += 1;

      // Clear yesterday's information.

      setSummary(null);

      setError("");

      setLoading(true);

      // Automatically load the new day's date.

      setTodayDate(currentToday);

      return false;
    }

    return true;

  }, [todayDate]);

  // ===================================================
  // REFRESH TODAY'S LUNCH SUMMARY
  //
  // Existing 5-second refresh behavior preserved.
  //
  // Refreshing does not require fingerprint
  // attendance from employees.
  // ===================================================

  const refresh = useCallback(async (
    showLoading = false
  ) => {

    // Confirm the date is still today.
    //
    // If a new day has started, update the date.
    // The date-change effect will fetch new data.

    if (!updateTodayDate()) {
      return;
    }

    // Cancel the previous request.

    if (requestControllerRef.current) {
      requestControllerRef.current.abort();
    }

    const controller = new AbortController();

    requestControllerRef.current = controller;

    const requestNumber =
      ++requestNumberRef.current;

    const requestedDate = todayDate;

    if (showLoading) {
      setLoading(true);
    }

    try {

      const data = await fetchLunchSummary(
        requestedDate,
        controller.signal
      );

      // Ignore cancelled or outdated responses.

      if (
        controller.signal.aborted ||
        requestNumber !== requestNumberRef.current
      ) {
        return;
      }

      // Prevent yesterday's response from being
      // displayed after midnight.

      if (factoryToday() !== requestedDate) {
        setTodayDate(factoryToday());
        setSummary(null);
        setLoading(true);
        return;
      }

      setSummary(data);

      setError("");

    } catch (err) {

      if (
        controller.signal.aborted ||
        err?.name === "AbortError" ||
        requestNumber !== requestNumberRef.current
      ) {
        return;
      }

      setError(
        err?.message ||
        "Unable to load lunch arrangements."
      );

    } finally {

      if (
        requestControllerRef.current === controller
      ) {
        requestControllerRef.current = null;

        setLoading(false);
      }
    }

  }, [todayDate, updateTodayDate]);

  // ===================================================
  // AUTO REFRESH EVERY 5 SECONDS
  //
  // Loads current employee lunch selections.
  //
  // If the date changes, today's new data is loaded.
  //
  // Automatically updates:
  //
  // - Total employees
  // - Company lunches
  // - Own lunches
  // - Pending choices
  // - Response percentage
  // - Meals to prepare
  // ===================================================

  useEffect(() => {

    setLoading(true);

    setSummary(null);

    setError("");

    // Initial request for today's lunch.

    refresh();

    // Automatically refresh every 5 seconds.

    const interval = setInterval(() => {

      refresh();

    }, REFRESH_INTERVAL);

    return () => {

      clearInterval(interval);

      // Cancel any previous request when
      // date changes or component unmounts.

      if (requestControllerRef.current) {

        requestControllerRef.current.abort();

        requestControllerRef.current = null;
      }

      requestNumberRef.current += 1;
    };

  }, [refresh]);

  // ===================================================
  // REFRESH WHEN BROWSER TAB BECOMES ACTIVE
  //
  // Useful when the manager leaves the
  // dashboard open overnight.
  // ===================================================

  useEffect(() => {

    const handleVisibilityChange = () => {

      if (document.visibilityState === "visible") {

        if (updateTodayDate()) {
          refresh();
        }
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };

  }, [refresh, updateTodayDate]);

  // ===================================================
  // MANUAL REFRESH BUTTON
  //
  // Always refreshes the current factory date.
  // ===================================================

  function handleManualRefresh() {

    if (updateTodayDate()) {
      refresh(true);
    }
  }

  // ===================================================
  // EXISTING EMPLOYEE LIST
  //
  // The backend returns only active employees
  // with employee-table role EMPLOYEE.
  //
  // No role column is displayed.
  // ===================================================

  const employees =
    Array.isArray(summary?.employees)
      ? summary.employees
      : [];

  // ===================================================
  // CONFIRMED COMPANY MEAL COUNT
  //
  // Only COMPANY selections are counted.
  //
  // Pending employees are NOT included.
  //
  // Fingerprint scanning is NOT required.
  // ===================================================

  const mealsToPrepare =
    summary?.mealsToPrepare ??
    summary?.companyLunchCount ??
    0;

  // ===================================================
  // EXISTING EMPLOYEE RESPONSE PROGRESS
  // ===================================================

  const totalEmployees =
    Number(summary?.totalEmployees || 0);

  const pendingCount =
    Number(summary?.pendingCount || 0);

  const respondedCount = Math.max(
    0,
    totalEmployees - pendingCount
  );

  const responsePercentage =
    totalEmployees > 0
      ? Math.round(
          (respondedCount / totalEmployees) * 100
        )
      : 0;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="space-y-5">

      {/* ========================================== */}
      {/* PAGE HEADER */}
      {/* ========================================== */}

      <div className="flex flex-wrap items-start justify-between gap-3">

        <div>

          <h2 className="text-2xl font-bold text-[#17265B]">
            Factory Lunch Management
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Track today's employee lunch arrangements
            and plan meals before employees arrive
            at the factory.
          </p>

          <p className="mt-1 text-xs text-[#3654FF]">
            Date: {todayDate}
          </p>

        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-2.5 text-sm font-semibold text-[#3654FF] transition hover:bg-[#EDF1FF]"
        >

          <RefreshCw size={16} />

          Refresh

        </button>

      </div>

      {/* ========================================== */}
      {/* TODAY'S LUNCH DATE
      /*
        TOMORROW SELECTION REMOVED.

        ONLY TODAY'S DATE IS DISPLAYED.
      */}
      {/* ========================================== */}

      <section className="rounded-[22px] border border-[#E5EAF5] bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDF1FF]">

              <CalendarDays
                size={22}
                className="text-[#3654FF]"
              />

            </div>

            <div>

              <h3 className="text-base font-bold text-[#17265B]">
                Today's Lunch Arrangements
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                View lunch choices submitted by
                employees for today.
              </p>

            </div>

          </div>

          <span className="rounded-full bg-[#EDF1FF] px-4 py-2 text-xs font-bold text-[#3654FF]">
            Today Only
          </span>

        </div>

        {/* TODAY'S DATE */}

        <div className="mt-4 rounded-xl border-2 border-[#3654FF] bg-[#EDF1FF] px-5 py-4">

          <div className="flex items-center justify-between gap-3">

            <div>

              <p className="text-sm font-bold text-[#17265B]">
                Today
              </p>

              <p className="mt-2 text-sm font-semibold text-[#3654FF]">
                {todayDate}
              </p>

            </div>

            <CheckCircle2
              size={21}
              className="text-[#3654FF]"
            />

          </div>

        </div>

        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-500">

          <Clock3
            size={15}
            className="mt-0.5 shrink-0"
          />

          Employees must submit a new lunch choice
          each day before the factory's configured
          daily cutoff. Tomorrow's arrangements
          will become available tomorrow.

        </p>

      </section>

      {/* ========================================== */}
      {/* ERROR MESSAGE */}
      {/* ========================================== */}

      {error && (

        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >

          <AlertCircle
            size={18}
            className="shrink-0"
          />

          {error}

        </div>

      )}

      {/* ========================================== */}
      {/* LOADING STATE */}
      {/* ========================================== */}

      {loading ? (

        <div className="flex items-center justify-center gap-3 rounded-xl bg-white p-10 text-slate-500">

          <Loader2
            size={20}
            className="animate-spin"
          />

          Loading lunch information...

        </div>

      ) : (

        <>

          {/* ====================================== */}
          {/* EXISTING SUMMARY CARDS */}
          {/* ====================================== */}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <CountCard
              title="Total Active Employees"
              value={summary?.totalEmployees ?? 0}
              description="Currently active employees"
              Icon={Users}
            />

            <CountCard
              title="Company Lunches"
              value={summary?.companyLunchCount ?? 0}
              description="Confirmed meals to prepare"
              Icon={UtensilsCrossed}
            />

            <CountCard
              title="Bringing Own Lunch"
              value={summary?.ownLunchCount ?? 0}
              description="No company meal required"
              Icon={House}
            />

            <CountCard
              title="Awaiting Response"
              value={summary?.pendingCount ?? 0}
              description="Follow up before food preparation"
              Icon={Clock3}
            />

          </div>

          {/* ====================================== */}
          {/* EXISTING RESPONSE PROGRESS */}
          {/* ====================================== */}

          <section className="rounded-[22px] border border-[#E5EAF5] bg-white p-5 shadow-sm">

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

              <h3 className="text-sm font-bold text-[#17265B]">
                Employee Lunch Responses
              </h3>

              <span className="text-xs font-semibold text-[#3654FF]">
                {respondedCount} / {totalEmployees} Responded
              </span>

            </div>

            <div className="h-3 overflow-hidden rounded-full bg-[#EDF1FF]">

              <div
                className="h-full rounded-full bg-[#3654FF] transition-all"
                style={{
                  width: `${responsePercentage}%`,
                }}
              />

            </div>

            <p className="mt-3 text-xs text-slate-500">

              {responsePercentage}% of active employees
              have submitted their lunch choice for{" "}
              {todayDate}.

            </p>

          </section>

          {/* ====================================== */}
          {/* EXISTING DAILY LUNCH REGISTER */}
          {/* ====================================== */}

          <section className="rounded-[22px] border border-[#E5EAF5] bg-white p-5 shadow-sm">

            <div className="mb-5 flex flex-wrap justify-between gap-3">

              <div>

                <h3 className="text-xl font-bold text-[#17265B]">
                  Daily Lunch Register
                </h3>

                <p className="mt-2 text-xs text-slate-500">
                  Automatically refreshes every 5 seconds.
                </p>

                <p className="mt-1 text-xs text-[#3654FF]">
                  Today's date: {todayDate}
                </p>

              </div>

              {/* CONFIRMED MEAL COUNT */}

              <span className="inline-flex items-center gap-2 rounded-xl bg-[#EDF1FF] px-4 py-2 text-sm font-bold text-[#3654FF]">

                <UtensilsCrossed size={17} />

                Prepare {mealsToPrepare} meals

              </span>

            </div>

            {/* ==================================== */}
            {/* EMPLOYEE TABLE */}
            {/* ==================================== */}

            <div className="overflow-x-auto">

              <table className="w-full min-w-[650px] text-left text-sm">

                <thead>

                  <tr className="border-b border-[#E5EAF5] text-xs uppercase text-slate-500">

                    <th className="pb-3 pr-4">
                      Employee ID
                    </th>

                    <th className="pb-3 pr-4">
                      Employee Name
                    </th>

                    <th className="pb-3">
                      Lunch Arrangement
                    </th>

                  </tr>

                </thead>

                <tbody>

                  {employees.map((employee) => (

                    <tr
                      key={employee.employeeId}
                      className="border-b border-slate-100"
                    >

                      {/* EMPLOYEE ID */}

                      <td className="py-4 pr-4 font-semibold text-[#3654FF]">

                        #{employee.employeeId}

                      </td>

                      {/* EMPLOYEE NAME */}

                      <td className="py-4 pr-4 font-semibold text-[#17265B]">

                        {employee.fullName}

                      </td>

                      {/* LUNCH CHOICE */}

                      <td className="py-4">

                        <span
                          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                            employee.choice === "OWN"
                              ? "bg-emerald-100 text-emerald-700"
                              : employee.choice === "COMPANY"
                              ? "bg-[#EDF1FF] text-[#3654FF]"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >

                          {employee.choice === "OWN"
                            ? "Bringing Own Lunch"
                            : employee.choice === "COMPANY"
                            ? "Company Lunch"
                            : "Pending"}

                        </span>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

              {/* NO EMPLOYEES FOUND */}

              {employees.length === 0 && (

                <p className="py-8 text-center text-sm text-slate-500">

                  No active employees found.

                </p>

              )}

            </div>

          </section>

          {/* ====================================== */}
          {/* EXISTING NOTICE - TODAY ONLY */}
          {/* ====================================== */}

          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">

            The company lunch count includes only
            confirmed requests for today ({todayDate}).

            Employees who have not selected an
            option remain Pending.

            <p className="mt-2">

              Employees can submit their lunch choices
              from home, before fingerprint attendance.
              Follow up with pending employees before
              preparing the final number of meals.

            </p>

            <p className="mt-2">

              A new lunch selection is required
              tomorrow. Today's choices are not
              automatically carried forward.

            </p>

          </div>

        </>

      )}

    </div>
  );
}
