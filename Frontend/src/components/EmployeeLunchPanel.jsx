
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  UtensilsCrossed,
  House,
  Wallet,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Loader2,
  CalendarDays,
  Clock3,
} from "lucide-react";

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

// =====================================================
// FACTORY DATE IN ASIA/COLOMBO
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
// JWT TOKEN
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
// AUTHENTICATED API REQUEST
// =====================================================

async function api(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error(
      "Please log in again to select lunch."
    );
  }

  const response = await fetch(
    `${API_BASE}${path}`,
    {
      ...options,
      headers: {
        Accept: "application/json",

        Authorization: `Bearer ${token}`,

        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),

        ...options.headers,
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
      `Lunch request failed (${response.status}).`
    );
  }

  return data;
}

// =====================================================
// CURRENCY FORMAT
// =====================================================

function money(value) {
  return `Rs. ${Number(value || 0).toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// EMPLOYEE LUNCH PANEL
// =====================================================

export default function EmployeeLunchPanel() {

  // ===================================================
  // TODAY'S DATE ONLY
  // ===================================================

  const [todayDate, setTodayDate] =
    useState(factoryToday);

  // ===================================================
  // LUNCH AND SUMMARY STATES
  // ===================================================

  const [daily, setDaily] = useState(null);

  const [monthly, setMonthly] = useState(null);

  const [selected, setSelected] = useState("");

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  // Used to refresh existing lunch information
  // without changing the selected date.

  const [refreshKey, setRefreshKey] = useState(0);

  // ===================================================
  // AUTOMATIC DATE CHANGE
  //
  // WHEN A NEW DAY STARTS IN SRI LANKA,
  // RESET THE PREVIOUS DAY'S LUNCH SELECTION.
  // ===================================================

  useEffect(() => {
    const updateToday = () => {
      const currentToday = factoryToday();

      setTodayDate((previousDate) => {
        if (previousDate !== currentToday) {
          return currentToday;
        }

        return previousDate;
      });
    };

    // Check date immediately
    updateToday();

    // Check date regularly to handle midnight
    // when the employee leaves the page open.

    const interval = setInterval(
      updateToday,
      30000
    );

    // Check again when the browser tab
    // becomes active.

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateToday();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, []);

  // ===================================================
  // LOAD TODAY'S LUNCH AND MONTHLY SUMMARY
  // ===================================================

  const refresh = useCallback(async () => {
    setLoading(true);

    setError("");

    try {
      const [dailyData, monthlyData] =
        await Promise.all([
          api(
            `/api/employee/lunch/date?date=${encodeURIComponent(
              todayDate
            )}`
          ),

          api(
            `/api/employee/lunch/month?month=${encodeURIComponent(
              todayDate.slice(0, 7)
            )}`
          ),
        ]);

      // If midnight occurred while the request
      // was running, ignore outdated results.

      if (factoryToday() !== todayDate) {
        setTodayDate(factoryToday());
        return;
      }

      setDaily(dailyData);

      setMonthly(monthlyData);

      // Restore only today's saved choice.
      // If no choice exists, leave both
      // options unselected.

      setSelected(dailyData?.choice || "");

    } catch (err) {
      setError(err.message);

    } finally {
      setLoading(false);
    }
  }, [todayDate]);

  // ===================================================
  // INITIAL LOAD / DATE CHANGE / MANUAL REFRESH
  // ===================================================

  useEffect(() => {
    // Clear previous day's selection before
    // requesting the current day's data.

    setDaily(null);

    setSelected("");

    setSuccess("");

    refresh();
  }, [refresh, refreshKey]);

  // ===================================================
  // SAVE TODAY'S LUNCH CHOICE
  //
  // NO FINGERPRINT IS REQUIRED.
  // ===================================================

  async function saveChoice() {
    if (!selected || saving || loading) return;

    const currentToday = factoryToday();

    // Prevent saving yesterday's selection
    // if the date changed while the employee
    // was using the page.

    if (todayDate !== currentToday) {
      setTodayDate(currentToday);

      setSelected("");

      setDaily(null);

      setSuccess("");

      setError(
        "A new day has started. Please select your lunch choice for today."
      );

      return;
    }

    setSaving(true);

    setError("");

    setSuccess("");

    try {
      await api(
        "/api/employee/lunch/date",
        {
          method: "POST",

          body: JSON.stringify({
            date: currentToday,
            choice: selected,
          }),
        }
      );

      // Refresh lunch information and
      // monthly allowance values after saving.

      await refresh();

      // Do not display the old day's success
      // message if the date changed.

      if (factoryToday() === currentToday) {
        setSuccess(
          "Your lunch choice for today has been saved successfully."
        );
      }

    } catch (err) {
      setError(err.message);

    } finally {
      setSaving(false);
    }
  }

  // ===================================================
  // MANUAL REFRESH
  // ===================================================

  function updateAvailableDates() {
    const currentToday = factoryToday();

    setError("");

    setSuccess("");

    if (currentToday !== todayDate) {
      setTodayDate(currentToday);
    } else {
      setRefreshKey((previous) => previous + 1);
    }
  }

  // ===================================================
  // LUNCH CHOICES
  // ===================================================

  const choices = [
    {
      value: "OWN",
      title: "I Bring My Lunch",
      description:
        "I will bring food from home. Rs. 150 is earned if I complete eligible attendance on this date.",
      Icon: House,
    },
    {
      value: "COMPANY",
      title: "I Need Company Lunch",
      description:
        "The factory should prepare lunch for me. No lunch allowance will be added.",
      Icon: UtensilsCrossed,
    },
  ];

  // ===================================================
  // EXPECTED VS EARNED ALLOWANCE
  // ===================================================

  const expectedAllowance =
    monthly?.expectedLunchAllowance ??
    Number(monthly?.ownLunchDays || 0) * 150;

  const earnedAllowance =
    monthly?.lunchAllowance ?? 0;

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <section className="rounded-[24px] border border-[#E5EAF5] bg-white p-5 shadow-sm sm:p-6">

      {/* ========================================== */}
      {/* HEADER */}
      {/* ========================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <div>

          <h2 className="flex items-center gap-2 text-xl font-bold text-[#17265B]">

            <UtensilsCrossed
              size={22}
              className="text-[#3654FF]"
            />

            Daily Lunch Selection

          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Select your lunch choice for today before
            arriving at the factory.
          </p>

        </div>

        <button
          type="button"
          onClick={updateAvailableDates}
          disabled={loading || saving}
          className="rounded-xl border border-[#E5EAF5] p-2.5 text-[#3654FF] hover:bg-[#EDF1FF] disabled:opacity-50"
          aria-label="Refresh lunch information"
        >

          <RefreshCw
            size={18}
            className={
              loading ? "animate-spin" : ""
            }
          />

        </button>

      </div>

      {/* ========================================== */}
      {/* TODAY'S DATE - NO TOMORROW SELECTION */}
      {/* ========================================== */}

      <div className="mt-5 rounded-2xl bg-[#EDF1FF] p-4">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <p className="flex items-center gap-2 text-sm font-bold text-[#17265B]">

              <CalendarDays size={18} />

              Today's Lunch Date

            </p>

            <p className="mt-2 text-sm font-semibold text-[#3654FF]">

              {todayDate}

            </p>

          </div>

          <span className="rounded-full border border-[#3654FF] bg-white px-4 py-2 text-xs font-semibold text-[#3654FF]">

            Today Only

          </span>

        </div>

        <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#526589]">

          <Clock3
            size={15}
            className="mt-0.5 shrink-0"
          />

          Today's lunch must be submitted before the
          factory's configured daily cutoff.
          A new lunch selection must be made
          each day.

        </p>

      </div>

      {/* ========================================== */}
      {/* ERROR / SUCCESS */}
      {/* ========================================== */}

      {error && (

        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"
        >

          <AlertCircle
            size={18}
            className="shrink-0"
          />

          {error}

        </div>

      )}

      {success && (

        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700"
        >

          <CheckCircle2
            size={18}
            className="shrink-0"
          />

          {success}

        </div>

      )}

      {/* ========================================== */}
      {/* MAIN CONTENT */}
      {/* ========================================== */}

      {loading ? (

        <div className="flex items-center gap-2 py-10 text-sm text-slate-500">

          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading lunch information...

        </div>

      ) : (

        <>

          {/* ====================================== */}
          {/* TODAY'S LUNCH STATUS */}
          {/* ====================================== */}

          <div className="mt-5 rounded-xl bg-[#F5F7FF] p-4">

            <p className="flex items-center gap-2 text-sm font-semibold text-[#17265B]">

              <CalendarDays size={17} />

              Lunch for {todayDate}

            </p>

            <p className="mt-2 text-xs text-[#526589]">

              {daily?.choice === "OWN"
                ? "Saved: Bringing lunch from home"
                : daily?.choice === "COMPANY"
                ? "Saved: Company lunch required"
                : "No lunch choice submitted yet"}

            </p>

          </div>

          {/* ====================================== */}
          {/* LUNCH CHOICE CARDS */}
          {/* ====================================== */}

          <div className="mt-5 grid gap-3 sm:grid-cols-2">

            {choices.map((choice) => {
              const Icon = choice.Icon;

              const active =
                selected === choice.value;

              return (

                <button
                  key={choice.value}
                  type="button"
                  onClick={() => {
                    setSelected(choice.value);
                    setSuccess("");
                  }}
                  disabled={saving}
                  className={`rounded-2xl border-2 p-5 text-left transition disabled:opacity-60 ${
                    active
                      ? "border-[#3654FF] bg-[#EDF1FF]"
                      : "border-[#E5EAF5] bg-white hover:border-[#AAB8FF]"
                  }`}
                >

                  <div className="flex items-center justify-between">

                    <Icon
                      size={25}
                      className="text-[#3654FF]"
                    />

                    {active && (

                      <CheckCircle2
                        size={20}
                        className="text-[#3654FF]"
                      />

                    )}

                  </div>

                  <p className="mt-4 text-sm font-bold text-[#17265B]">
                    {choice.title}
                  </p>

                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    {choice.description}
                  </p>

                </button>

              );
            })}

          </div>

          {/* ====================================== */}
          {/* SAVE TODAY'S LUNCH CHOICE */}
          {/* ====================================== */}

          <button
            type="button"
            onClick={saveChoice}
            disabled={!selected || saving || loading}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-bold text-white hover:bg-[#2845DB] disabled:opacity-50"
          >

            {saving && (

              <Loader2
                size={17}
                className="animate-spin"
              />

            )}

            {saving
              ? "Saving Today's Lunch Choice..."
              : "Save Today's Lunch Choice"}

          </button>

          {/* ====================================== */}
          {/* MONTHLY SUMMARY */}
          {/* ====================================== */}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

            {/* OWN LUNCH DAYS */}

            <div className="rounded-xl bg-[#F8FAFF] p-4">

              <p className="text-xs text-slate-500">
                Own Lunch Days
              </p>

              <p className="mt-2 text-2xl font-bold text-[#17265B]">
                {monthly?.ownLunchDays ?? 0}
              </p>

            </div>

            {/* COMPANY LUNCH DAYS */}

            <div className="rounded-xl bg-[#F8FAFF] p-4">

              <p className="text-xs text-slate-500">
                Company Lunch Days
              </p>

              <p className="mt-2 text-2xl font-bold text-[#17265B]">
                {monthly?.companyLunchDays ?? 0}
              </p>

            </div>

            {/* EXPECTED ALLOWANCE */}

            <div className="rounded-xl bg-[#EDF1FF] p-4">

              <p className="flex items-center gap-2 text-xs text-[#3654FF]">

                <Wallet size={16} />

                Expected Allowance

              </p>

              <p className="mt-2 text-xl font-bold text-[#17265B]">
                {money(expectedAllowance)}
              </p>

            </div>

            {/* EARNED ALLOWANCE */}

            <div className="rounded-xl bg-[#EAF9F2] p-4">

              <p className="flex items-center gap-2 text-xs text-emerald-700">

                <CheckCircle2 size={16} />

                Earned Allowance

              </p>

              <p className="mt-2 text-xl font-bold text-[#17265B]">
                {money(earnedAllowance)}
              </p>

            </div>

          </div>

          {/* ====================================== */}
          {/* ALLOWANCE INFORMATION */}
          {/* ====================================== */}

          <p className="mt-4 text-xs leading-5 text-slate-500">

            Expected allowance is based on saved
            own-lunch choices. Earned allowance
            includes only days with qualifying
            completed attendance.

            Fingerprint scanning is not required
            to submit your lunch choice.

          </p>

        </>

      )}

    </section>
  );
}
