
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
  } from "react";
  
  import {
    CalendarDays,
    Users,
    Clock3,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Loader2,
    AlertCircle,
  } from "lucide-react";
  
  const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  function getToken() {
    try {
      const auth = JSON.parse(
        localStorage.getItem("seventeen_auth") ||
        sessionStorage.getItem("seventeen_auth") ||
        "null"
      );
  
      return (
        auth?.token ||
        auth?.accessToken ||
        auth?.jwt ||
        auth?.user?.token ||
        null
      );
    } catch {
      return null;
    }
  }
  
  async function api(path, options = {}) {
    const token = getToken();
  
    if (!token) {
      throw new Error("Please log in again.");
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
  
    const data = await response.json().catch(() => null);
  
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
  
  function dateOnly(value) {
    return value ? String(value).slice(0, 10) : "";
  }
  
  function SummaryCard({ title, value, Icon }) {
    return (
      <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {title}
          </p>
  
          <Icon size={20} className="text-[#3654FF]" />
        </div>
  
        <p className="mt-3 text-3xl font-bold text-[#17265B]">
          {value}
        </p>
      </div>
    );
  }
  
  const statusStyles = {
    PENDING: "bg-amber-100 text-amber-800",
    APPROVED: "bg-emerald-100 text-emerald-800",
    REJECTED: "bg-red-100 text-red-800",
    CANCELLED: "bg-slate-100 text-slate-600",
  };
  
  export default function FactoryLeaveManagement() {
    const [requests, setRequests] = useState([]);
    const [upcoming, setUpcoming] = useState([]);
  
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [search, setSearch] = useState("");
  
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState(null);
  
    const [rejectingId, setRejectingId] = useState(null);
    const [rejectionReason, setRejectionReason] = useState("");
  
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);
  
    // ===================================================
    // LOAD REQUESTS AND UPCOMING APPROVED LEAVE
    // ===================================================
  
    const refresh = useCallback(async (signal) => {
      const [leaveData, upcomingData] = await Promise.all([
        api("/api/factory-manager/leaves", { signal }),
        api(
          "/api/factory-manager/leaves/approved/upcoming",
          { signal }
        ),
      ]);
  
      if (signal?.aborted) return;
  
      setRequests(Array.isArray(leaveData) ? leaveData : []);
      setUpcoming(
        Array.isArray(upcomingData) ? upcomingData : []
      );
    }, []);
  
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
  
          setError(
            err.message || "Unable to load employee leaves."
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
    // SUMMARY
    // ===================================================
  
    const pending = requests.filter(
      (item) => item.status === "PENDING"
    ).length;
  
    const approved = requests.filter(
      (item) => item.status === "APPROVED"
    ).length;
  
    const filtered = useMemo(() => {
      const keyword = search.trim().toLowerCase();
  
      return requests.filter((item) => {
        if (
          statusFilter !== "ALL" &&
          item.status !== statusFilter
        ) {
          return false;
        }
  
        if (!keyword) return true;
  
        return [
          item.employeeId,
          item.employeeName,
          item.leaveDate,
          item.leaveType,
          item.reason,
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword);
      });
    }, [requests, statusFilter, search]);
  
    // ===================================================
    // MANAGER APPROVAL
    // ===================================================
  
    async function approve(item) {
      if (busyId !== null || item.status !== "PENDING") {
        return;
      }
  
      if (
        !window.confirm(
          `Approve ${item.employeeName}'s leave on ${dateOnly(
            item.leaveDate
          )}?`
        )
      ) {
        return;
      }
  
      setBusyId(item.leaveId);
      setError("");
      setSuccess("");
  
      try {
        await api(
          `/api/factory-manager/leaves/${item.leaveId}/approve`,
          { method: "POST" }
        );
  
        setSuccess("Leave request approved successfully.");
        await refresh();
      } catch (err) {
        setError(err.message);
      } finally {
        setBusyId(null);
      }
    }
  
    // ===================================================
    // MANAGER REJECTION
    // ===================================================
  
    async function reject(item) {
      if (
        busyId !== null ||
        item.status !== "PENDING" ||
        rejectingId !== item.leaveId
      ) {
        return;
      }
  
      const comment = rejectionReason.trim();
  
      if (comment.length < 3) {
        setError("Enter a rejection reason.");
        return;
      }
  
      setBusyId(item.leaveId);
      setError("");
      setSuccess("");
  
      try {
        await api(
          `/api/factory-manager/leaves/${item.leaveId}/reject`,
          {
            method: "POST",
            body: JSON.stringify({ comment }),
          }
        );
  
        setRejectingId(null);
        setRejectionReason("");
        setSuccess("Leave request rejected.");
        await refresh();
      } catch (err) {
        setError(err.message);
      } finally {
        setBusyId(null);
      }
    }
  
    return (
      <div className="space-y-6">
        {/* HEADER */}
  
        <section className="rounded-3xl bg-[#17265B] p-7 text-white">
          <h2 className="flex items-center gap-3 text-2xl font-extrabold">
            <CalendarDays size={26} />
            Leave Management
          </h2>
  
          <p className="mt-3 text-sm leading-6 text-blue-100">
            Review employee leave requests and approve
            or reject them before the requested leave date.
          </p>
        </section>
  
        {/* SUMMARY CARDS */}
  
        <div className="grid gap-4 sm:grid-cols-3">
          <SummaryCard
            title="Total Requests"
            value={requests.length}
            Icon={Users}
          />
  
          <SummaryCard
            title="Pending Approval"
            value={pending}
            Icon={Clock3}
          />
  
          <SummaryCard
            title="Approved Requests"
            value={approved}
            Icon={CheckCircle2}
          />
        </div>
  
        {/* ACTION BAR */}
  
        <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5">
          <div className="flex flex-wrap gap-3">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employee, date or reason"
              className="min-w-[180px] flex-1 rounded-xl border border-slate-200 p-3 text-sm"
            />
  
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className="rounded-xl border border-slate-200 p-3 text-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
  
            <button
              type="button"
              onClick={() => setRefreshKey((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm text-[#3654FF]"
            >
              <RefreshCw size={18} />
              Refresh
            </button>
          </div>
        </section>
  
        {/* MESSAGES */}
  
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} />
            {error}
          </div>
        )}
  
        {success && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}
  
        {/* LEAVE REQUEST LIST */}
  
        <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
          <h3 className="mb-5 text-lg font-bold text-[#17265B]">
            Employee Leave Requests
          </h3>
  
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={18} className="animate-spin" />
              Loading leave requests...
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No leave requests match your filters.
            </p>
          ) : (
            <div className="space-y-4">
              {filtered.map((item) => (
                <article
                  key={item.leaveId}
                  className="rounded-xl border border-[#E5EAF5] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-[#17265B]">
                        {item.employeeName}
                      </h4>
  
                      <p className="mt-1 text-xs text-slate-500">
                        Employee ID: {item.employeeId}
                      </p>
  
                      <p className="mt-2 text-sm text-[#3654FF]">
                        {dateOnly(item.leaveDate)} ·{" "}
                        {item.leaveType} Leave
                      </p>
                    </div>
  
                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        statusStyles[item.status] ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
  
                  <p className="mt-4 text-sm text-slate-600">
                    <strong>Employee's reason: </strong>
                    {item.reason}
                  </p>
  
                  {item.managerComment && (
                    <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      Manager's comment: {item.managerComment}
                    </p>
                  )}
  
                  {item.status === "PENDING" && (
                    <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => approve(item)}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          <CheckCircle2 size={17} />
                          {busyId === item.leaveId
                            ? "Processing..."
                            : "Approve Leave"}
                        </button>
  
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => {
                            setRejectingId(item.leaveId);
                            setRejectionReason("");
                          }}
                          className="inline-flex items-center gap-2 rounded-xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-600 disabled:opacity-50"
                        >
                          <XCircle size={17} />
                          Reject Leave
                        </button>
                      </div>
  
                      {rejectingId === item.leaveId && (
                        <div className="rounded-xl bg-red-50 p-4">
                          <label className="block text-sm font-semibold text-red-800">
                            Reason for Rejection
                          </label>
  
                          <textarea
                            rows={3}
                            maxLength={500}
                            value={rejectionReason}
                            onChange={(event) =>
                              setRejectionReason(event.target.value)
                            }
                            className="mt-2 w-full rounded-xl border border-red-200 p-3 text-sm"
                          />
  
                          <div className="mt-3 flex gap-3">
                            <button
                              type="button"
                              disabled={
                                busyId !== null ||
                                rejectionReason.trim().length < 3
                              }
                              onClick={() => reject(item)}
                              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                              Confirm Rejection
                            </button>
  
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectionReason("");
                              }}
                              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
  
        {/* UPCOMING APPROVED LEAVE */}
  
        <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-lg font-bold text-[#17265B]">
            Upcoming Approved Leave
          </h3>
  
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-500">
              No upcoming approved leave dates.
            </p>
          ) : (
            <div className="space-y-3">
              {upcoming.map((item) => (
                <div
                  key={item.leaveId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EDF1FF] p-4"
                >
                  <div>
                    <p className="font-semibold text-[#17265B]">
                      {item.employeeName}
                    </p>
  
                    <p className="mt-1 text-xs text-slate-500">
                      {item.leaveType} Leave
                    </p>
                  </div>
  
                  <span className="font-bold text-[#3654FF]">
                    {dateOnly(item.leaveDate)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }
  