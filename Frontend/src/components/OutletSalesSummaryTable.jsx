import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Store,
    Search,
    ArrowUpDown,
    Inbox,
  } from "lucide-react";
  
  // =====================================================
  // FORMATTING HELPERS
  // =====================================================
  
  function numberValue(value) {
    if (
      value === null ||
      value === undefined
    ) {
      return null;
    }
  
    const number = Number(value);
  
    return Number.isFinite(number)
      ? number
      : null;
  }
  
  function formatMoney(value) {
    const number = numberValue(value);
  
    if (number === null) {
      return "—";
    }
  
    return `Rs. ${number.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
  
      maximumFractionDigits: 2,
    })}`;
  }
  
  function formatCount(value) {
    const number = numberValue(value);
  
    return number === null
      ? "—"
      : number.toLocaleString("en-LK");
  }
  
  function sumField(rows, field) {
    if (
      rows.some(
        (row) =>
          numberValue(row[field]) === null
      )
    ) {
      return null;
    }
  
    return rows.reduce(
      (total, row) =>
        total + Number(row[field]),
      0
    );
  }
  
  // =====================================================
  // TABLE STYLES
  // =====================================================
  
  const headerClass =
    "whitespace-nowrap px-5 py-4 " +
    "text-left text-xs font-bold uppercase " +
    "tracking-wide text-[#71809C]";
  
  const cellClass =
    "whitespace-nowrap px-5 py-4 text-sm " +
    "text-[#17265B]";
  
  // =====================================================
  // OUTLET STATUS
  // =====================================================
  
  function OutletStatus({
    active,
  }) {
    if (
      active !== true &&
      active !== false
    ) {
      return (
        <span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-600">
  
          Unknown
  
        </span>
      );
    }
  
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
          active
            ? "bg-emerald-50 text-emerald-700"
            : "bg-gray-100 text-gray-600"
        }`}
      >
  
        <span
          className={`h-2 w-2 rounded-full ${
            active
              ? "bg-emerald-500"
              : "bg-gray-400"
          }`}
        />
  
        {active
          ? "Active"
          : "Inactive"}
  
      </span>
    );
  }
  
  // =====================================================
  // MAIN TABLE
  // =====================================================
  
  export default function OutletSalesSummaryTable({
    data = [],
  }) {
    const [search, setSearch] =
      useState("");
  
    const [sort, setSort] =
      useState({
        key: "totalSales",
  
        direction: "desc",
      });
  
    const rows = useMemo(() => {
      if (!Array.isArray(data)) {
        return [];
      }
  
      return data.filter(Boolean);
    }, [data]);
  
    const filteredRows = useMemo(() => {
      const query =
        search.trim().toLowerCase();
  
      const result = rows.filter((row) => {
        return (
          String(
            row.outletName || ""
          ).toLowerCase().includes(query) ||
  
          String(
            row.outletId ?? ""
          ).includes(query)
        );
      });
  
      result.sort((a, b) => {
        if (sort.key === "outletName") {
          const comparison =
            String(
              a.outletName || ""
            ).localeCompare(
              String(b.outletName || "")
            );
  
          return sort.direction === "asc"
            ? comparison
            : -comparison;
        }
  
        const first =
          numberValue(a[sort.key]);
  
        const second =
          numberValue(b[sort.key]);
  
        if (first === null) {
          return second === null ? 0 : 1;
        }
  
        if (second === null) {
          return -1;
        }
  
        return sort.direction === "asc"
          ? first - second
          : second - first;
      });
  
      return result;
    }, [rows, search, sort]);
  
    const totals = useMemo(
      () => ({
        sales: sumField(
          filteredRows,
          "totalSales"
        ),
  
        cash: sumField(
          filteredRows,
          "totalCashCollected"
        ),
  
        salesCount: sumField(
          filteredRows,
          "salesTransactionCount"
        ),
  
        cashCount: sumField(
          filteredRows,
          "cashTransactionCount"
        ),
      }),
      [filteredRows]
    );
  
    function changeSort(key) {
      setSort((previous) => ({
        key,
  
        direction:
          previous.key === key &&
          previous.direction === "desc"
            ? "asc"
            : "desc",
      }));
    }
  
    function sortHeader(key, label) {
      return (
        <button
          type="button"
          onClick={() => changeSort(key)}
          className="inline-flex items-center gap-2 hover:text-[#3654FF]"
        >
  
          {label}
  
          <ArrowUpDown size={13} />
  
        </button>
      );
    }
  
    function ariaSort(key) {
      return sort.key === key
        ? sort.direction === "asc"
          ? "ascending"
          : "descending"
        : "none";
    }
  
    return (
      <div className="overflow-hidden rounded-[20px] border border-[#E5EAF5] bg-white shadow-sm">
  
        {/* SEARCH AND COUNT */}
  
        <div className="flex flex-col gap-4 border-b border-[#E5EAF5] p-5 sm:flex-row sm:items-center sm:justify-between">
  
          <div>
  
            <p className="font-bold text-[#17265B]">
  
              Registered Outlets
  
            </p>
  
            <p className="mt-1 text-xs text-gray-500">
  
              Showing {filteredRows.length} of{" "}
              {rows.length} outlets
  
            </p>
  
          </div>
  
          <div className="relative w-full sm:max-w-[280px]">
  
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
  
            <input
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Search outlets"
              placeholder="Search outlet..."
              className="w-full rounded-xl border border-[#DDE4F0] py-2.5 pl-10 pr-3 text-sm text-[#17265B] outline-none focus:border-[#3654FF]"
            />
  
          </div>
  
        </div>
  
        {/* TABLE */}
  
        <div className="overflow-x-auto">
  
          <table className="w-full min-w-[850px] border-collapse">
  
            <thead className="bg-[#F8FAFD]">
  
              <tr>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  No.
  
                </th>
  
                <th
                  scope="col"
                  aria-sort={ariaSort("outletName")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "outletName",
                    "Outlet"
                  )}
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Status
  
                </th>
  
                <th
                  scope="col"
                  aria-sort={ariaSort("salesTransactionCount")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "salesTransactionCount",
                    "Sales Transactions"
                  )}
  
                </th>
  
                <th
                  scope="col"
                  aria-sort={ariaSort("totalSales")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "totalSales",
                    "Recorded Sales"
                  )}
  
                </th>
  
                <th
                  scope="col"
                  aria-sort={ariaSort("cashTransactionCount")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "cashTransactionCount",
                    "Cash Transactions"
                  )}
  
                </th>
  
                <th
                  scope="col"
                  aria-sort={ariaSort("totalCashCollected")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "totalCashCollected",
                    "Cash Collected"
                  )}
  
                </th>
  
              </tr>
  
            </thead>
  
            <tbody className="divide-y divide-[#EDF1F8]">
  
              {filteredRows.map((row, index) => (
  
                <tr
                  key={
                    row.outletId ??
                    `outlet-${index}`
                  }
                  className="transition hover:bg-[#F8FAFF]"
                >
  
                  <td className={cellClass}>
  
                    {index + 1}
  
                  </td>
  
                  <td className={cellClass}>
  
                    <div className="flex items-center gap-3">
  
                      <div className="rounded-xl bg-[#EDF1FF] p-2.5 text-[#3654FF]">
  
                        <Store size={18} />
  
                      </div>
  
                      <div>
  
                        <p className="font-bold">
  
                          {row.outletName ||
                            "Unnamed Outlet"}
  
                        </p>
  
                        <p className="mt-1 text-xs text-gray-500">
  
                          ID: {row.outletId ?? "—"}
  
                        </p>
  
                      </div>
  
                    </div>
  
                  </td>
  
                  <td className={cellClass}>
  
                    <OutletStatus
                      active={row.active}
                    />
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatCount(
                      row.salesTransactionCount
                    )}
  
                  </td>
  
                  <td className={`${cellClass} font-bold`}>
  
                    {formatMoney(row.totalSales)}
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatCount(
                      row.cashTransactionCount
                    )}
  
                  </td>
  
                  <td className={`${cellClass} font-bold text-emerald-700`}>
  
                    {formatMoney(
                      row.totalCashCollected
                    )}
  
                  </td>
  
                </tr>
  
              ))}
  
              {filteredRows.length === 0 && (
  
                <tr>
  
                  <td
                    colSpan={7}
                    className="px-5 py-16 text-center"
                  >
  
                    <Inbox
                      size={35}
                      className="mx-auto text-[#B7C4DF]"
                    />
  
                    <p className="mt-3 font-semibold text-[#71809C]">
  
                      {search
                        ? "No matching outlets found."
                        : "No outlet information is available."}
  
                    </p>
  
                  </td>
  
                </tr>
  
              )}
  
            </tbody>
  
            {filteredRows.length > 0 && (
  
              <tfoot className="border-t border-[#E5EAF5] bg-[#EDF1FF]">
  
                <tr className="font-bold">
  
                  <td
                    colSpan={3}
                    className={cellClass}
                  >
  
                    {search
                      ? "Filtered Outlet Total"
                      : "Total Outlet Performance"}
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatCount(
                      totals.salesCount
                    )}
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatMoney(totals.sales)}
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatCount(
                      totals.cashCount
                    )}
  
                  </td>
  
                  <td className={`${cellClass} text-emerald-700`}>
  
                    {formatMoney(totals.cash)}
  
                  </td>
  
                </tr>
  
              </tfoot>
  
            )}
  
          </table>
  
        </div>
  
      </div>
    );
  }