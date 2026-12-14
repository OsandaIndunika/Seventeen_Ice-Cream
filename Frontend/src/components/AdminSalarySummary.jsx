
import {
    useCallback,
    useEffect,
    useState,
  } from "react";
  
  import {
    Wallet,
    Users,
    CalendarDays,
    RefreshCw,
    AlertCircle,
    Loader2,
    ShieldCheck,
  } from "lucide-react";
  
  const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  function factoryMonth() {
    return new Date()
      .toLocaleDateString("sv-SE", {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
      })
      .slice(0, 7);
  }
  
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
  
  function money(value) {
    return `LKR ${Number(value ?? 0).toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    )}`;
  }
  
  export default function AdminSalarySummary() {
    const [month, setMonth] = useState(factoryMonth);
  
    const [summary, setSummary] = useState(null);
  
    const [loading, setLoading] = useState(true);
  
    const [error, setError] = useState("");
  
    const [refreshKey, setRefreshKey] = useState(0);
  
    const refresh = useCallback(
      async (signal) => {
        const token = getToken();
  
        if (!token) {
          throw new Error("Please log in again.");
        }
  
        const response = await fetch(
          `${API_BASE}/api/payroll/admin/summary?month=${encodeURIComponent(
            month
          )}`,
          {
            signal,
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );
  
        const data = await response.json().catch(() => null);
  
        if (!response.ok) {
          throw new Error(
            data?.detail ||
            data?.message ||
            `Unable to load salary summary (${response.status}).`
          );
        }
  
        if (!signal.aborted) {
          setSummary(data);
          setError("");
        }
      },
      [month]
    );
  
    useEffect(() => {
      const controller = new AbortController();
  
      async function load() {
        setLoading(true);
        setError("");
  
        try {
          await refresh(controller.signal);
        } catch (err) {
          if (
            controller.signal.aborted ||
            err?.name === "AbortError"
          ) {
            return;
          }
  
          setError(err.message);
        } finally {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        }
      }
  
      load();
  
      return () => controller.abort();
    }, [refresh, refreshKey]);
  
    const allocations = Array.isArray(summary?.allocations)
      ? summary.allocations
      : [];
  
    return (
      <div className="space-y-5">
        <section className="rounded-3xl bg-[#17265B] p-7 text-white">
          <div className="flex items-center gap-3">
            <Wallet size={26} />
  
            <h2 className="text-2xl font-bold">
              Employee Salary Allocation Summary
            </h2>
          </div>
  
          <p className="mt-3 text-sm text-blue-100">
            View employee salaries approved by the
            Factory Manager.
          </p>
        </section>
  
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5EAF5] bg-white p-5">
          <div>
            <h3 className="font-bold text-[#17265B]">
              Select Salary Month
            </h3>
  
            <p className="mt-1 text-xs text-slate-500">
              Approved salary allocations only
            </p>
          </div>
  
          <div className="flex items-center gap-3">
            <CalendarDays
              size={18}
              className="text-[#3654FF]"
            />
  
            <input
              type="month"
              value={month}
              onChange={(event) => {
                if (event.target.value) {
                  setMonth(event.target.value);
                  setSummary(null);
                }
              }}
              className="rounded-xl border border-slate-200 p-2.5 text-sm"
            />
  
            <button
              type="button"
              onClick={() =>
                setRefreshKey((value) => value + 1)
              }
              className="rounded-xl border border-slate-200 p-2.5 text-[#3654FF]"
              aria-label="Refresh salary summary"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </section>
  
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} />
            {error}
          </div>
        )}
  
        {loading ? (
          <div className="flex items-center gap-2 rounded-xl bg-white p-8 text-sm text-slate-500">
            <Loader2
              size={19}
              className="animate-spin"
            />
            Loading approved salaries...
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: "Approved Employees",
                  value: summary?.approvedEmployees ?? 0,
                  Icon: Users,
                },
                {
                  title: "Total Gross Salaries",
                  value: money(summary?.totalGrossSalary),
                  Icon: Wallet,
                },
                {
                  title: "Total Net Salaries",
                  value: money(summary?.totalNetSalary),
                  Icon: ShieldCheck,
                },
                {
                  title: "Total Lunch Allowances",
                  value: money(summary?.totalLunchAllowance),
                  Icon: Wallet,
                },
              ].map(({ title, value, Icon }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm"
                >
                  <Icon
                    size={21}
                    className="text-[#3654FF]"
                  />
  
                  <p className="mt-3 text-xs text-slate-500">
                    {title}
                  </p>
  
                  <p className="mt-2 text-xl font-bold text-[#17265B]">
                    {value}
                  </p>
                </div>
              ))}
            </div>
  
            <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
              <h3 className="text-lg font-bold text-[#17265B]">
                Approved Employee Salaries
              </h3>
  
              <p className="mt-2 text-xs text-slate-500">
                Read-only salary allocations for {month}
              </p>
  
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="px-3 py-3">Employee</th>
                      <th className="px-3 py-3">Gross Salary</th>
                      <th className="px-3 py-3">Lunch Allowance</th>
                      <th className="px-3 py-3">Net Salary</th>
                      <th className="px-3 py-3">Status</th>
                    </tr>
                  </thead>
  
                  <tbody>
                    {allocations.map((item) => (
                      <tr
                        key={item.payrollId}
                        className="border-b border-slate-100"
                      >
                        <td className="px-3 py-4 font-semibold text-[#17265B]">
                          {item.employeeName}
  
                          <p className="mt-1 text-xs font-normal text-slate-500">
                            ID: {item.employeeId}
                          </p>
                        </td>
  
                        <td className="px-3 py-4">
                          {money(item.grossSalary)}
                        </td>
  
                        <td className="px-3 py-4">
                          {money(item.lunchAllowance)}
                        </td>
  
                        <td className="px-3 py-4 font-bold">
                          {money(item.netSalary)}
                        </td>
  
                        <td className="px-3 py-4">
                          <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-700">
                            APPROVED
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
  
                {allocations.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No approved salary allocations are
                    available for this month.
                  </p>
                )}
              </div>
            </section>
  
            <div className="rounded-xl bg-[#EDF1FF] p-4 text-sm text-[#17265B]">
              <ShieldCheck
                size={18}
                className="mr-2 inline text-[#3654FF]"
              />
              Salary verification and approval are
              handled by the Factory Manager.
              This Admin page is read-only.
            </div>
          </>
        )}
      </div>
    );
  }
  