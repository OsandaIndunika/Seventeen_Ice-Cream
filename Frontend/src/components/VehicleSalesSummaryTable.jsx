import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Truck,
    Search,
    ArrowUpDown,
    Inbox,
    Info,
  } from "lucide-react";
  
  // =====================================================
  // NUMBER HELPERS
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
  // VEHICLE STATUS
  // =====================================================
  
  function VehicleStatus({
    status,
  }) {
    const value =
      String(status || "UNKNOWN")
        .trim()
        .toUpperCase();
  
    const styles = {
      ACTIVE:
        "bg-emerald-50 text-emerald-700",
  
      AVAILABLE:
        "bg-emerald-50 text-emerald-700",
  
      ONLINE:
        "bg-emerald-50 text-emerald-700",
  
      ON_THE_WAY:
        "bg-blue-50 text-blue-700",
  
      IN_TRANSIT:
        "bg-blue-50 text-blue-700",
  
      BUSY:
        "bg-amber-50 text-amber-700",
  
      IN_USE:
        "bg-blue-50 text-blue-700",
  
      MAINTENANCE:
        "bg-amber-50 text-amber-700",
  
      INACTIVE:
        "bg-gray-100 text-gray-600",
  
      OFFLINE:
        "bg-gray-100 text-gray-600",
  
      UNKNOWN:
        "bg-gray-100 text-gray-600",
    };
  
    const label = value
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(
        /\b\w/g,
        (letter) => letter.toUpperCase()
      );
  
    return (
      <span
        className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${
          styles[value] ||
          "bg-gray-100 text-gray-600"
        }`}
      >
  
        {label}
  
      </span>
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
    "whitespace-nowrap px-5 py-4 " +
    "text-sm text-[#17265B]";
  
  // =====================================================
  // MAIN COMPONENT
  // =====================================================
  
  export default function VehicleSalesSummaryTable({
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
            row.vehicleNumber || ""
          ).toLowerCase().includes(query) ||
  
          String(
            row.vehicleStatus || ""
          ).toLowerCase().includes(query) ||
  
          String(
            row.vehicleId ?? ""
          ).includes(query)
        );
      });
  
      result.sort((a, b) => {
        if (sort.key === "vehicleNumber") {
          const comparison =
            String(
              a.vehicleNumber || ""
            ).localeCompare(
              String(b.vehicleNumber || "")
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
  
        {/* HEADER */}
  
        <div className="flex flex-col gap-4 border-b border-[#E5EAF5] p-5 sm:flex-row sm:items-center sm:justify-between">
  
          <div>
  
            <p className="font-bold text-[#17265B]">
  
              Registered Delivery Vehicles
  
            </p>
  
            <p className="mt-1 text-xs text-gray-500">
  
              Showing {filteredRows.length} of{" "}
              {rows.length} vehicles
  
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
              aria-label="Search delivery vehicles"
              placeholder="Search vehicle number..."
              className="w-full rounded-xl border border-[#DDE4F0] py-2.5 pl-10 pr-3 text-sm text-[#17265B] outline-none focus:border-[#3654FF]"
            />
  
          </div>
  
        </div>
  
        {/* INFORMATION */}
  
        <div className="flex items-start gap-2 border-b border-[#E5EAF5] bg-[#F5F7FF] px-5 py-3 text-xs leading-5 text-[#566786]">
  
          <Info
            size={16}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />
  
          Vehicle sales include direct bills and
          completed wholesale orders. Cash collections
          are reported separately. Vehicle status
          represents its current registered status.
  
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
                  aria-sort={ariaSort("vehicleNumber")}
                  className={headerClass}
                >
  
                  {sortHeader(
                    "vehicleNumber",
                    "Vehicle Number"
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
                    row.vehicleId ??
                    `vehicle-${index}`
                  }
                  className="transition hover:bg-[#F8FAFF]"
                >
  
                  <td className={cellClass}>
  
                    {index + 1}
  
                  </td>
  
                  <td className={cellClass}>
  
                    <div className="flex items-center gap-3">
  
                      <div className="rounded-xl bg-[#EDF1FF] p-2.5 text-[#3654FF]">
  
                        <Truck size={20} />
  
                      </div>
  
                      <div>
  
                        <p className="font-bold">
  
                          {row.vehicleNumber ||
                            "Unknown Vehicle"}
  
                        </p>
  
                        <p className="mt-1 text-xs text-gray-500">
  
                          Vehicle ID:{" "}
  
                          {row.vehicleId ?? "—"}
  
                        </p>
  
                      </div>
  
                    </div>
  
                  </td>
  
                  <td className={cellClass}>
  
                    <VehicleStatus
                      status={row.vehicleStatus}
                    />
  
                  </td>
  
                  <td className={cellClass}>
  
                    {formatCount(
                      row.salesTransactionCount
                    )}
  
                  </td>
  
                  <td className={`${cellClass} font-bold`}>
  
                    {formatMoney(
                      row.totalSales
                    )}
  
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
                        ? "No matching vehicles found."
                        : "No vehicle information is available."}
  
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
                      ? "Filtered Vehicle Total"
                      : "Total Vehicle Performance"}
  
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