import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    CalendarDays,
    Wallet,
    ReceiptText,
    Package,
    RefreshCw,
    ChartNoAxesCombined,
    AlertCircle,
    Loader2,
  } from "lucide-react";
  
  import rawMaterialApi, {
    formatMoney,
    todayInSriLanka,
  } from "../services/rawMaterialApi";
  
  const inputClass =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm outline-none " +
    "focus:border-[#3654FF]";
  
  function SummaryCards({ report }) {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total Expenditure",
            value: report
              ? formatMoney(report.totalSpent)
              : "—",
            icon: Wallet,
          },
          {
            label: "Total Purchases",
            value:
              report?.totalPurchases ?? "—",
            icon: ReceiptText,
          },
          {
            label: "Raw Material Items",
            value:
              report?.totalItems ?? "—",
            icon: Package,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm"
          >
            <div className="flex items-center gap-2 text-sm text-[#71809C]">
              <Icon
                size={18}
                className="text-[#3654FF]"
              />
  
              {label}
            </div>
  
            <p className="mt-3 break-words text-2xl font-bold text-[#17265B]">
              {value}
            </p>
          </div>
        ))}
      </div>
    );
  }
  
  export default function RawMaterialExpenseReports({
    refreshKey = 0,
  }) {
    const [reportType, setReportType] =
      useState("DAILY");
  
    const [selectedDate, setSelectedDate] =
      useState(todayInSriLanka);
  
    const [selectedMonth, setSelectedMonth] =
      useState(
        () => todayInSriLanka().slice(0, 7)
      );
  
    const [report, setReport] =
      useState(null);
  
    const [loading, setLoading] =
      useState(true);
  
    const [error, setError] =
      useState("");
  
    const requestIdRef = useRef(0);
  
    // ===================================================
    // LOAD SELECTED EXPENDITURE REPORT
    // ===================================================
  
    const loadReport = useCallback(async () => {
      const requestId =
        ++requestIdRef.current;
  
      setLoading(true);
  
      setError("");
  
      setReport(null);
  
      try {
        const result =
          reportType === "DAILY"
            ? await rawMaterialApi.getDailyReport(
                selectedDate
              )
            : await rawMaterialApi.getMonthlyReport(
                selectedMonth
              );
  
        if (
          requestId === requestIdRef.current
        ) {
          setReport(result);
        }
  
      } catch (err) {
        if (
          requestId === requestIdRef.current
        ) {
          setError(
            err.message ||
            "Unable to load expenditure report."
          );
        }
  
      } finally {
        if (
          requestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    }, [
      reportType,
      selectedDate,
      selectedMonth,
    ]);
  
    useEffect(() => {
      loadReport();
  
      return () => {
        requestIdRef.current++;
      };
  
    }, [loadReport, refreshKey]);
  
    // ===================================================
    // MONTHLY CHART DATA
    // ===================================================
  
    const dailyExpenses =
      Array.isArray(report?.dailyExpenses)
        ? report.dailyExpenses
        : [];
  
    const maxExpense = Math.max(
      1,
  
      ...dailyExpenses.map(
        (row) => Number(row.totalSpent || 0)
      )
    );
  
    // ===================================================
    // REPORT UI
    // ===================================================
  
    return (
      <section className="space-y-5 text-[#17265B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <ChartNoAxesCombined size={22} />
  
              Raw Material Expense Reports
            </h2>
  
            <p className="mt-1 text-sm text-[#71809C]">
              Monitor daily and monthly production material expenditure.
            </p>
          </div>
  
          <button
            type="button"
            onClick={loadReport}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={
                loading ? "animate-spin" : ""
              }
            />
  
            Refresh Report
          </button>
        </div>
  
        {/* REPORT TYPE */}
  
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap gap-3">
            {[
              {
                value: "DAILY",
                label: "Daily Expenditure",
              },
              {
                value: "MONTHLY",
                label: "Monthly Expenditure",
              },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  setReportType(option.value)
                }
                className={
                  "rounded-xl px-5 py-3 text-sm font-bold " +
                  (
                    reportType === option.value
                      ? "bg-[#3654FF] text-white"
                      : "bg-[#EDF1FF] text-[#17265B]"
                  )
                }
              >
                {option.label}
              </button>
            ))}
          </div>
  
          <div className="mt-5 max-w-sm">
            {reportType === "DAILY" ? (
              <label className="block space-y-2 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <CalendarDays size={17} />
  
                  Select Purchase Date
                </span>
  
                <input
                  type="date"
                  value={selectedDate}
                  max={todayInSriLanka()}
                  onChange={(event) => {
                    if (event.target.value) {
                      setSelectedDate(
                        event.target.value
                      );
                    }
                  }}
                  className={inputClass}
                />
              </label>
            ) : (
              <label className="block space-y-2 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  <CalendarDays size={17} />
  
                  Select Purchase Month
                </span>
  
                <input
                  type="month"
                  value={selectedMonth}
                  max={
                    todayInSriLanka().slice(0, 7)
                  }
                  onChange={(event) => {
                    if (event.target.value) {
                      setSelectedMonth(
                        event.target.value
                      );
                    }
                  }}
                  className={inputClass}
                />
              </label>
            )}
          </div>
        </div>
  
        {/* ERRORS */}
  
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle
              size={18}
              className="shrink-0"
            />
  
            {error}
          </div>
        )}
  
        {/* LOADING */}
  
        {loading && (
          <div className="flex items-center gap-2 rounded-xl bg-[#EDF1FF] p-4 text-sm text-[#3654FF]">
            <Loader2
              size={18}
              className="animate-spin"
            />
  
            Calculating expenditure report...
          </div>
        )}
  
        {/* REPORT SUMMARY */}
  
        {!loading && !error && report && (
          <>
            <div className="rounded-xl border border-[#E5EAF5] bg-white p-4 text-sm">
              <span className="text-[#71809C]">
                Reporting Period:{" "}
              </span>
  
              <strong>
                {reportType === "DAILY"
                  ? selectedDate
                  : selectedMonth}
              </strong>
            </div>
  
            <SummaryCards report={report} />
  
            {Number(report.totalPurchases) === 0 && (
              <div className="rounded-xl border border-[#E5EAF5] bg-white p-6 text-center text-sm text-[#71809C]">
                No raw material purchases were recorded
                for the selected period.
              </div>
            )}
  
            {/* MONTHLY DAILY BREAKDOWN */}
  
            {reportType === "MONTHLY" &&
              dailyExpenses.length > 0 && (
                <>
                  <div className="rounded-2xl border border-[#E5EAF5] bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-bold">
                      Daily Expenditure Breakdown
                    </h3>
  
                    <p className="mt-1 text-sm text-[#71809C]">
                      Amount spent on each recorded purchase date.
                    </p>
  
                    <div className="mt-6 space-y-5">
                      {dailyExpenses.map((row) => (
                        <div key={row.purchaseDate}>
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="font-semibold">
                              {row.purchaseDate}
                            </span>
  
                            <strong className="text-[#3654FF]">
                              {formatMoney(
                                row.totalSpent
                              )}
                            </strong>
                          </div>
  
                          <div className="h-3 overflow-hidden rounded-full bg-[#EDF1FF]">
                            <div
                              className="h-full rounded-full bg-[#3654FF]"
                              style={{
                                width:
                                  `${(
                                    Number(row.totalSpent || 0) /
                                    maxExpense
                                  ) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
  
                  <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
                    <h3 className="font-bold">
                      Monthly Expense Records
                    </h3>
  
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left text-sm">
                        <thead className="bg-[#F5F7FC] text-[#71809C]">
                          <tr>
                            <th className="p-4">
                              Purchase Date
                            </th>
  
                            <th className="p-4">
                              Purchases
                            </th>
  
                            <th className="p-4">
                              Material Items
                            </th>
  
                            <th className="p-4 text-right">
                              Total Spent
                            </th>
                          </tr>
                        </thead>
  
                        <tbody>
                          {dailyExpenses.map((row) => (
                            <tr
                              key={row.purchaseDate}
                              className="border-t border-[#E5EAF5]"
                            >
                              <td className="p-4 font-semibold">
                                {row.purchaseDate}
                              </td>
  
                              <td className="p-4">
                                {row.totalPurchases}
                              </td>
  
                              <td className="p-4">
                                {row.totalItems}
                              </td>
  
                              <td className="p-4 text-right font-bold">
                                {formatMoney(
                                  row.totalSpent
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
  
                        <tfoot className="bg-[#EDF1FF] font-bold">
                          <tr>
                            <td className="p-4">
                              Monthly Total
                            </td>
  
                            <td className="p-4">
                              {report.totalPurchases}
                            </td>
  
                            <td className="p-4">
                              {report.totalItems}
                            </td>
  
                            <td className="p-4 text-right text-[#3654FF]">
                              {formatMoney(
                                report.totalSpent
                              )}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </>
              )}
          </>
        )}
      </section>
    );
  }