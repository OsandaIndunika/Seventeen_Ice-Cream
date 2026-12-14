import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    Package,
    Wallet,
    CalendarDays,
    ReceiptText,
    PlusCircle,
    History,
    ChartNoAxesCombined,
    RefreshCw,
    AlertCircle,
  } from "lucide-react";
  
  import RawMaterialPurchaseForm
    from "./RawMaterialPurchaseForm";
  
  import RawMaterialPurchaseHistory
    from "./RawMaterialPurchaseHistory";
  
  import RawMaterialExpenseReports
    from "./RawMaterialExpenseReports";
  
  import rawMaterialApi, {
    formatMoney,
    todayInSriLanka,
  } from "../services/rawMaterialApi";
  
  // =====================================================
  // RAW MATERIAL MANAGEMENT TABS
  // =====================================================
  
  const TABS = [
    {
      id: "RECORD",
      label: "Record Purchase",
      icon: PlusCircle,
    },
  
    {
      id: "HISTORY",
      label: "Purchase History",
      icon: History,
    },
  
    {
      id: "REPORTS",
      label: "Expense Reports",
      icon: ChartNoAxesCombined,
    },
  ];
  
  // =====================================================
  // SUMMARY CARD COMPONENT
  // =====================================================
  
  function SummaryCard({
    label,
    value,
    icon: Icon,
    primary = false,
  }) {
    return (
      <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#71809C]">
              {label}
            </p>
  
            <p
              className={
                "mt-3 break-words text-2xl font-bold " +
                (
                  primary
                    ? "text-[#3654FF]"
                    : "text-[#17265B]"
                )
              }
            >
              {value}
            </p>
          </div>
  
          <div className="shrink-0 rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
            <Icon size={21} />
          </div>
        </div>
      </div>
    );
  }
  
  // =====================================================
  // MAIN ADMIN RAW MATERIAL MANAGEMENT COMPONENT
  // =====================================================
  
  export default function AdminRawMaterialManagement() {
    const [activeTab, setActiveTab] =
      useState("RECORD");
  
    const [dailyReport, setDailyReport] =
      useState(null);
  
    const [monthlyReport, setMonthlyReport] =
      useState(null);
  
    const [loading, setLoading] =
      useState(true);
  
    const [error, setError] =
      useState("");
  
    const [refreshKey, setRefreshKey] =
      useState(0);
  
    const requestIdRef = useRef(0);
  
    // ===================================================
    // LOAD DAILY AND MONTHLY SUMMARY
    // ===================================================
  
    const loadSummary = useCallback(async () => {
      const requestId =
        ++requestIdRef.current;
  
      setLoading(true);
  
      setError("");
  
      const today =
        todayInSriLanka();
  
      const month =
        today.slice(0, 7);
  
      try {
        const [
          daily,
          monthly,
        ] = await Promise.allSettled([
          rawMaterialApi.getDailyReport(today),
  
          rawMaterialApi.getMonthlyReport(month),
        ]);
  
        if (
          requestId !== requestIdRef.current
        ) {
          return;
        }
  
        setDailyReport(
          daily.status === "fulfilled"
            ? daily.value
            : null
        );
  
        setMonthlyReport(
          monthly.status === "fulfilled"
            ? monthly.value
            : null
        );
  
        const failures = [
          daily,
          monthly,
        ].filter(
          (result) =>
            result.status === "rejected"
        );
  
        if (failures.length > 0) {
          setError(
            failures
              .map(
                (result) =>
                  result.reason?.message ||
                  "Unable to load expenditure summary."
              )
              .join(" ")
          );
        }
  
      } finally {
        if (
          requestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    }, []);
  
    // ===================================================
    // INITIAL SUMMARY LOAD
    // ===================================================
  
    useEffect(() => {
      loadSummary();
  
      return () => {
        requestIdRef.current++;
      };
  
    }, [loadSummary]);
  
    // ===================================================
    // REFRESH AFTER PURCHASE SAVE
    //
    // Automatically updates expenditure summaries,
    // history and report components.
    // ===================================================
  
    const handlePurchaseSaved =
      useCallback(async () => {
  
        setRefreshKey(
          (previous) => previous + 1
        );
  
        await loadSummary();
  
      }, [loadSummary]);
  
    // ===================================================
    // MANUAL REFRESH
    // ===================================================
  
    async function refreshAll() {
      setRefreshKey(
        (previous) => previous + 1
      );
  
      await loadSummary();
    }
  
    // ===================================================
    // MAIN UI
    // ===================================================
  
    return (
      <section className="space-y-6 text-[#17265B]">
        {/* MAIN HEADER */}
  
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl bg-[#EDF1FF] p-4 text-[#3654FF]">
              <Package size={27} />
            </div>
  
            <div>
              <h2 className="text-2xl font-bold">
                Raw Materials Purchase Management
              </h2>
  
              <p className="mt-1 text-sm text-[#71809C]">
                Record production material purchases,
                supplier bills and daily expenses.
              </p>
            </div>
          </div>
  
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={
                loading
                  ? "animate-spin"
                  : ""
              }
            />
  
            Refresh
          </button>
        </div>
  
        {/* SUMMARY ERROR */}
  
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle
              size={18}
              className="shrink-0"
            />
  
            <div>
              <p className="font-bold">
                Unable to load complete expense summary
              </p>
  
              <p className="mt-1">
                {error}
              </p>
            </div>
          </div>
        )}
  
        {/* SUMMARY CARDS */}
  
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            label="Today's Expenditure"
            value={
              loading
                ? "Loading..."
                : formatMoney(
                    dailyReport?.totalSpent
                  )
            }
            icon={Wallet}
            primary
          />
  
          <SummaryCard
            label="This Month's Expenditure"
            value={
              loading
                ? "Loading..."
                : formatMoney(
                    monthlyReport?.totalSpent
                  )
            }
            icon={CalendarDays}
          />
  
          <SummaryCard
            label="Today's Purchases"
            value={
              loading
                ? "Loading..."
                : dailyReport?.totalPurchases ?? "—"
            }
            icon={ReceiptText}
          />
  
          <SummaryCard
            label="Monthly Purchases"
            value={
              loading
                ? "Loading..."
                : monthlyReport?.totalPurchases ?? "—"
            }
            icon={Package}
          />
        </div>
  
        {/* MODULE NAVIGATION */}
  
        <div className="flex flex-wrap gap-3">
          {TABS.map((tab) => {
            const Icon = tab.icon;
  
            const active =
              activeTab === tab.id;
  
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveTab(tab.id)
                }
                className={
                  "flex items-center gap-2 rounded-xl " +
                  "border px-5 py-3 text-sm font-bold " +
                  "transition-colors " +
                  (
                    active
                      ? (
                          "border-[#3654FF] " +
                          "bg-[#3654FF] text-white"
                        )
                      : (
                          "border-[#E5EAF5] bg-white " +
                          "text-[#17265B] hover:bg-[#EDF1FF]"
                        )
                  )
                }
              >
                <Icon size={18} />
  
                {tab.label}
              </button>
            );
          })}
        </div>
  
        {/* PURCHASE RECORDING
            Keep the form mounted when changing module tabs.
            This preserves unsaved entries and pending retries.
        */}
  
        <div hidden={activeTab !== "RECORD"}>
          <RawMaterialPurchaseForm
            onSaved={handlePurchaseSaved}
          />
        </div>
  
        {/* PURCHASE HISTORY */}
  
        {activeTab === "HISTORY" && (
          <RawMaterialPurchaseHistory
            refreshKey={refreshKey}
          />
        )}
  
        {/* EXPENSE REPORTS */}
  
        {activeTab === "REPORTS" && (
          <RawMaterialExpenseReports
            refreshKey={refreshKey}
          />
        )}
      </section>
    );
  }