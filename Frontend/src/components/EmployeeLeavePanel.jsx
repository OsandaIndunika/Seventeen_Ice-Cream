
import {
    useCallback,
    useEffect,
    useState,
  } from "react";
  
  import {
    CalendarDays,
    Send,
    RefreshCw,
    Loader2,
    CheckCircle2,
    XCircle,
    Clock3,
    AlertCircle,
    Trash2,
  } from "lucide-react";
  
  const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  function factoryToday() {
    return new Date().toLocaleDateString("sv-SE", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  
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
  
  async function leaveApi(path, options = {}) {
    const token = getToken();
  
    if (!token) {
      throw new Error("Please log in again.");
    }
  
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(options.body
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  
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
  
  const statusStyles = {
    PENDING: "bg-amber-100 text-amber-800",
    APPROVED: "bg-emerald-100 text-emerald-800",
    REJECTED: "bg-red-100 text-red-800",
    CANCELLED: "bg-slate-100 text-slate-600",
  };
  
  export default function EmployeeLeavePanel() {
    const [leaveDate, setLeaveDate] = useState(factoryToday);
    const [leaveType, setLeaveType] = useState("CASUAL");
    const [reason, setReason] = useState("");
  
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [cancellingId, setCancellingId] = useState(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);
  
    const today = factoryToday();
  
    const loadRequests = useCallback(async (signal) => {
      const data = await leaveApi("/api/employee/leaves", {
        signal,
      });
  
      if (!signal?.aborted) {
        setRequests(Array.isArray(data) ? data : []);
      }
    }, []);
  
    useEffect(() => {
      const controller = new AbortController();
  
      async function load() {
        setLoading(true);
  
        try {
          await loadRequests(controller.signal);
          if (!controller.signal.aborted) {
            setError("");
          }
        } catch (err) {
          if (
            controller.signal.aborted ||
            err?.name === "AbortError"
          ) {
            return;
          }
  
          setError(err.message || "Unable to load leaves.");
        } finally {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        }
      }
  
      load();
  
      return () => controller.abort();
    }, [loadRequests, refreshKey]);
  
    const activeRequest = requests.find(
      (request) =>
        dateOnly(request.leaveDate) === leaveDate &&
        ["PENDING", "APPROVED"].includes(request.status)
    );
  
    const pendingCount = requests.filter(
      (request) => request.status === "PENDING"
    ).length;
  
    const approvedCount = requests.filter(
      (request) => request.status === "APPROVED"
    ).length;
  
    async function submitLeave(event) {
      event.preventDefault();
  
      const currentToday = factoryToday();
  
      if (!leaveDate || leaveDate < currentToday) {
        setError("Select today or a future leave date.");
        return;
      }
  
      if (reason.trim().length < 5) {
        setError("Enter a reason of at least 5 characters.");
        return;
      }
  
      if (activeRequest) {
        setError(
          "A pending or approved request already exists for this date."
        );
        return;
      }
  
      setSaving(true);
      setError("");
      setSuccess("");
  
      try {
        await leaveApi("/api/employee/leaves", {
          method: "POST",
          body: JSON.stringify({
            leaveDate,
            leaveType,
            reason: reason.trim(),
          }),
        });
  
        setReason("");
  
        setSuccess(
          "Leave request submitted. Please wait for Factory Manager approval."
        );
  
        await loadRequests();
      } catch (err) {
        setError(err.message);
      } finally {
        setSaving(false);
      }
    }
  
    async function cancelLeave(request) {
      if (request.status !== "PENDING") return;
  
      if (
        !window.confirm(
          `Cancel your leave request for ${dateOnly(
            request.leaveDate
          )}?`
        )
      ) {
        return;
      }
  
      setCancellingId(request.leaveId);
      setError("");
      setSuccess("");
  
      try {
        await leaveApi(
          `/api/employee/leaves/${request.leaveId}/cancel`,
          { method: "POST" }
        );
  
        setSuccess("Leave request cancelled.");
        await loadRequests();
      } catch (err) {
        setError(err.message);
      } finally {
        setCancellingId(null);
      }
    }
  
    return (
      <section className="space-y-5">
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">
                <CalendarDays
                  size={21}
                  className="text-[#3654FF]"
                />
                Employee Leave Request
              </h3>
  
              <p className="mt-2 text-sm text-slate-500">
                Request a day off from today onwards.
                Factory Manager approval is required.
              </p>
            </div>
  
            <button
              type="button"
              onClick={() => setRefreshKey((n) => n + 1)}
              className="rounded-xl border border-slate-200 p-3 text-[#3654FF]"
              aria-label="Refresh leave requests"
            >
              <RefreshCw size={18} />
            </button>
          </div>
  
          <div className="mb-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-xs text-amber-700">
                Pending Requests
              </p>
              <p className="mt-2 text-2xl font-bold text-[#17265B]">
                {pendingCount}
              </p>
            </div>
  
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs text-emerald-700">
                Approved Requests
              </p>
              <p className="mt-2 text-2xl font-bold text-[#17265B]">
                {approvedCount}
              </p>
            </div>
          </div>
  
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle size={18} className="shrink-0" />
              {error}
            </div>
          )}
  
          {success && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700"
            >
              <CheckCircle2 size={18} className="shrink-0" />
              {success}
            </div>
          )}
  
          <form onSubmit={submitLeave} className="space-y-4">
            <div>
              <label
                htmlFor="employee-leave-date"
                className="mb-2 block text-sm font-semibold text-[#17265B]"
              >
                Requested Leave Date
              </label>
  
              <input
                id="employee-leave-date"
                type="date"
                min={today}
                required
                value={leaveDate}
                onChange={(event) =>
                  setLeaveDate(event.target.value)
                }
                className="w-full rounded-xl border border-[#E5EAF5] bg-white p-3 text-sm"
              />
            </div>
  
            <div>
              <label
                htmlFor="employee-leave-type"
                className="mb-2 block text-sm font-semibold text-[#17265B]"
              >
                Leave Type
              </label>
  
              <select
                id="employee-leave-type"
                value={leaveType}
                onChange={(event) =>
                  setLeaveType(event.target.value)
                }
                className="w-full rounded-xl border border-[#E5EAF5] bg-white p-3 text-sm"
              >
                <option value="ANNUAL">Annual Leave</option>
                <option value="CASUAL">Casual Leave</option>
                <option value="SICK">Sick Leave</option>
              </select>
            </div>
  
            <div>
              <label
                htmlFor="employee-leave-reason"
                className="mb-2 block text-sm font-semibold text-[#17265B]"
              >
                Reason for Leave
              </label>
  
              <textarea
                id="employee-leave-reason"
                rows={3}
                maxLength={500}
                required
                value={reason}
                onChange={(event) =>
                  setReason(event.target.value)
                }
                placeholder="Explain why you are requesting leave."
                className="w-full rounded-xl border border-[#E5EAF5] bg-white p-3 text-sm outline-none focus:border-[#3654FF]"
              />
  
              <p className="mt-1 text-right text-xs text-slate-400">
                {reason.length}/500 characters
              </p>
            </div>
  
            {activeRequest && (
              <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                You already have a{" "}
                <strong>{activeRequest.status}</strong>{" "}
                request for {leaveDate}.
              </div>
            )}
  
            <button
              type="submit"
              disabled={saving || Boolean(activeRequest)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 font-bold text-white hover:bg-[#2845DB] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Send size={18} />
              )}
  
              {saving
                ? "Submitting Request..."
                : "Submit Leave Request"}
            </button>
          </form>
        </div>
  
        <section className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-lg font-bold text-[#17265B]">
            My Leave Requests
          </h3>
  
          {loading ? (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={17} className="animate-spin" />
              Loading leave requests...
            </p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-slate-500">
              You have not submitted any leave requests.
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((request) => (
                <div
                  key={request.leaveId}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#17265B]">
                        {dateOnly(request.leaveDate)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {request.leaveType} Leave
                      </p>
                    </div>
  
                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        statusStyles[request.status] ||
                        "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {request.status}
                    </span>
                  </div>
  
                  <p className="mt-3 text-sm text-slate-600">
                    {request.reason}
                  </p>
  
                  {request.managerComment && (
                    <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      Manager's comment:{" "}
                      {request.managerComment}
                    </p>
                  )}
  
                  {request.status === "PENDING" && (
                    <p className="mt-3 flex items-center gap-2 text-xs text-amber-700">
                      <Clock3 size={15} />
                      Awaiting Factory Manager review
                    </p>
                  )}
  
                  {request.status === "APPROVED" && (
                    <p className="mt-3 flex items-center gap-2 text-xs text-emerald-700">
                      <CheckCircle2 size={15} />
                      Approved leave
                    </p>
                  )}
  
                  {request.status === "REJECTED" && (
                    <p className="mt-3 flex items-center gap-2 text-xs text-red-700">
                      <XCircle size={15} />
                      Leave not approved
                    </p>
                  )}
  
                  {request.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => cancelLeave(request)}
                      disabled={cancellingId === request.leaveId}
                      className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      {cancellingId === request.leaveId
                        ? "Cancelling..."
                        : "Cancel Request"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </section>
    );
  }
  