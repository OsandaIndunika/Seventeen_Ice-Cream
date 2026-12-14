import {
    useEffect,
    useMemo,
    useState,
  } from "react";
  
  import {
    Banknote,
    Store,
    Truck,
    Search,
    CheckCircle2,
    Receipt,
    Inbox,
    ChevronLeft,
    ChevronRight,
    Filter,
  } from "lucide-react";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const FACTORY_TIME_ZONE = "Asia/Colombo";
  
  const PAGE_SIZE = 10;
  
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
  
  function formatDateTime(value) {
    if (!value) {
      return {
        date: "—",
  
        time: "—",
      };
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return {
        date: "—",
  
        time: "—",
      };
    }
  
    return {
      date: new Intl.DateTimeFormat(
        "en-GB",
        {
          day: "2-digit",
  
          month: "short",
  
          year: "numeric",
  
          timeZone: FACTORY_TIME_ZONE,
        }
      ).format(date),
  
      time: new Intl.DateTimeFormat(
        "en-GB",
        {
          hour: "2-digit",
  
          minute: "2-digit",
  
          second: "2-digit",
  
          hour12: true,
  
          timeZone: FACTORY_TIME_ZONE,
        }
      ).format(date),
    };
  }
  
  // =====================================================
  // CONFIRMED CASH VALIDATION
  //
  // The repository is responsible for financial
  // filtering. This additional display filter
  // prevents unrelated records being presented
  // as confirmed physical cash.
  // =====================================================
  
  function isConfirmedCash(row) {
    if (!row) {
      return false;
    }
  
    if (
      String(
        row.collectionStatus || ""
      ).toUpperCase() !== "CONFIRMED"
    ) {
      return false;
    }
  
    const source =
      String(
        row.sourceType || ""
      ).toUpperCase();
  
    const reference =
      String(
        row.referenceType || ""
      ).toUpperCase();
  
    return (
      (
        source === "OUTLET" &&
        reference === "OUTLET_SALE"
      ) ||
  
      (
        source === "VEHICLE" &&
        (
          reference === "DIRECT_BILL" ||
          reference === "WHOLESALE_ORDER"
        )
      )
    );
  }
  
  // =====================================================
  // COLLECTION SOURCE LABEL
  // =====================================================
  
  function SourceLabel({
    sourceType,
  
    referenceType,
  }) {
    if (sourceType === "OUTLET") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
  
          <Store size={14} />
  
          Outlet POS
  
        </span>
      );
    }
  
    if (
      sourceType === "VEHICLE" &&
      referenceType === "DIRECT_BILL"
    ) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
  
          <Truck size={14} />
  
          Direct Sale
  
        </span>
      );
    }
  
    if (
      sourceType === "VEHICLE" &&
      referenceType === "WHOLESALE_ORDER"
    ) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">
  
          <Truck size={14} />
  
          Wholesale Order
  
        </span>
      );
    }
  
    return (
      <span className="text-xs text-gray-500">
  
        Unknown Source
  
      </span>
    );
  }
  
  // =====================================================
  // REFERENCE LABEL
  // =====================================================
  
  function referenceLabel(row) {
    const id =
      row.referenceId ?? "—";
  
    switch (row.referenceType) {
      case "OUTLET_SALE":
        return `Sale #${id}`;
  
      case "DIRECT_BILL":
        return `Bill #${id}`;
  
      case "WHOLESALE_ORDER":
        return `Order #${id}`;
  
      default:
        return `Reference #${id}`;
    }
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
  
  export default function RecentCashCollectionsTable({
    data = [],
  
    limit = 25,
  }) {
    const [search, setSearch] =
      useState("");
  
    const [sourceFilter, setSourceFilter] =
      useState("ALL");
  
    const [page, setPage] =
      useState(1);
  
    // ===================================================
    // PREPARE CONFIRMED CASH RECORDS
    // ===================================================
  
    const rows = useMemo(() => {
      if (!Array.isArray(data)) {
        return [];
      }
  
      return data
        .filter(isConfirmedCash)
        .slice()
        .sort((a, b) => {
          const first =
            Date.parse(a.collectedAt) || 0;
  
          const second =
            Date.parse(b.collectedAt) || 0;
  
          return (
            second - first ||
  
            String(a.sourceType).localeCompare(
              String(b.sourceType)
            ) ||
  
            Number(b.collectionId || 0) -
            Number(a.collectionId || 0)
          );
        });
    }, [data]);
  
    // ===================================================
    // SEARCH AND SOURCE FILTER
    // ===================================================
  
    const filteredRows = useMemo(() => {
      const query =
        search.trim().toLowerCase();
  
      return rows.filter((row) => {
        const matchesSource =
          sourceFilter === "ALL" ||
  
          (
            sourceFilter === "OUTLET" &&
            row.sourceType === "OUTLET"
          ) ||
  
          (
            sourceFilter === "DIRECT_BILL" &&
            row.referenceType === "DIRECT_BILL"
          ) ||
  
          (
            sourceFilter === "WHOLESALE_ORDER" &&
            row.referenceType === "WHOLESALE_ORDER"
          );
  
        const searchable = [
          row.sourceName,
  
          row.collectedByName,
  
          row.referenceId,
  
          row.collectionId,
  
          row.receiptKey,
  
          row.sourceType,
  
          row.referenceType,
  
          referenceLabel(row),
        ]
          .filter(
            (value) =>
              value !== null &&
              value !== undefined
          )
          .join(" ")
          .toLowerCase();
  
        return (
          matchesSource &&
          searchable.includes(query)
        );
      });
    }, [rows, search, sourceFilter]);
  
    // ===================================================
    // PAGINATION
    // ===================================================
  
    const totalPages = Math.max(
      1,
      Math.ceil(
        filteredRows.length / PAGE_SIZE
      )
    );
  
    const currentPage = Math.min(
      page,
      totalPages
    );
  
    useEffect(() => {
      setPage(1);
    }, [search, sourceFilter]);
  
    useEffect(() => {
      setPage((previous) =>
        Math.min(previous, totalPages)
      );
    }, [totalPages]);
  
    const visibleRows = filteredRows.slice(
      (currentPage - 1) * PAGE_SIZE,
  
      currentPage * PAGE_SIZE
    );
  
    // ===================================================
    // TOTAL OF DISPLAYED FILTER RESULTS
    //
    // This is NOT the complete daily cash total.
    //
    // It includes only the recent records received
    // from the backend and matching the filters.
    // ===================================================
  
    const filteredTotal = useMemo(() => {
      if (
        filteredRows.some(
          (row) =>
            numberValue(row.amount) === null
        )
      ) {
        return null;
      }
  
      return filteredRows.reduce(
        (sum, row) =>
          sum + Number(row.amount),
        0
      );
    }, [filteredRows]);
  
    return (
      <div className="overflow-hidden rounded-[20px] border border-[#E5EAF5] bg-white shadow-sm">
  
        {/* HEADER */}
  
        <div className="border-b border-[#E5EAF5] p-5">
  
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
  
            <div>
  
              <p className="font-bold text-[#17265B]">
  
                Confirmed Cash Receipt History
  
              </p>
  
              <p className="mt-1 text-xs leading-5 text-gray-500">
  
                Showing up to the latest {limit} cash
                collections for the selected date.
  
              </p>
  
            </div>
  
            <div className="rounded-xl bg-emerald-50 px-4 py-3">
  
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
  
                <Banknote size={16} />
  
                Matching Recent Receipts
  
              </div>
  
              <p className="mt-1 text-lg font-extrabold text-emerald-800">
  
                {formatMoney(filteredTotal)}
  
              </p>
  
            </div>
  
          </div>
  
          {/* SEARCH AND FILTER */}
  
          <div className="mt-5 grid gap-3 md:grid-cols-2">
  
            <div className="relative">
  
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
                aria-label="Search cash collections"
                placeholder="Search collector, vehicle, outlet or reference..."
                className="w-full rounded-xl border border-[#DDE4F0] py-2.5 pl-10 pr-3 text-sm text-[#17265B] outline-none focus:border-[#3654FF]"
              />
  
            </div>
  
            <div className="relative">
  
              <Filter
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
  
              <select
                value={sourceFilter}
                onChange={(event) =>
                  setSourceFilter(
                    event.target.value
                  )
                }
                aria-label="Filter cash collection source"
                className="w-full rounded-xl border border-[#DDE4F0] bg-white py-2.5 pl-10 pr-3 text-sm text-[#17265B] outline-none focus:border-[#3654FF]"
              >
  
                <option value="ALL">
  
                  All Cash Sources
  
                </option>
  
                <option value="OUTLET">
  
                  Outlet Retail Sales
  
                </option>
  
                <option value="DIRECT_BILL">
  
                  Direct Vehicle Sales
  
                </option>
  
                <option value="WHOLESALE_ORDER">
  
                  Wholesale Order Payments
  
                </option>
  
              </select>
  
            </div>
  
          </div>
  
        </div>
  
        {/* TABLE */}
  
        <div className="overflow-x-auto">
  
          <table className="w-full min-w-[1050px] border-collapse">
  
            <thead className="bg-[#F8FAFD]">
  
              <tr>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Collection
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Source
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Outlet / Vehicle
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Reference
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Collected By
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Collected At
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Cash Amount
  
                </th>
  
                <th
                  scope="col"
                  className={headerClass}
                >
  
                  Status
  
                </th>
  
              </tr>
  
            </thead>
  
            <tbody className="divide-y divide-[#EDF1F8]">
  
              {visibleRows.map((row, index) => {
                const dateTime =
                  formatDateTime(
                    row.collectedAt
                  );
  
                const rowKey =
                  `${row.sourceType}-${row.collectionId ?? row.receiptKey ?? index}`;
  
                return (
                  <tr
                    key={rowKey}
                    className="transition hover:bg-[#F8FAFF]"
                  >
  
                    <td className={cellClass}>
  
                      <div className="flex items-center gap-3">
  
                        <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
  
                          <Receipt size={18} />
  
                        </div>
  
                        <div>
  
                          <p className="font-bold">
  
                            #{row.collectionId ?? "—"}
  
                          </p>
  
                          {row.receiptKey && (
  
                            <p
                              title={String(row.receiptKey)}
                              className="mt-1 max-w-[110px] truncate text-[10px] text-gray-500"
                            >
  
                              {String(row.receiptKey)}
  
                            </p>
  
                          )}
  
                        </div>
  
                      </div>
  
                    </td>
  
                    <td className={cellClass}>
  
                      <SourceLabel
                        sourceType={row.sourceType}
                        referenceType={row.referenceType}
                      />
  
                    </td>
  
                    <td className={`${cellClass} font-semibold`}>
  
                      {row.sourceName || "—"}
  
                    </td>
  
                    <td className={cellClass}>
  
                      {referenceLabel(row)}
  
                    </td>
  
                    <td className={cellClass}>
  
                      <p className="font-semibold">
  
                        {row.collectedByName ||
                          "Not recorded"}
  
                      </p>
  
                      {row.collectedBy != null && (
  
                        <p className="mt-1 text-xs text-gray-500">
  
                          User #{row.collectedBy}
  
                        </p>
  
                      )}
  
                    </td>
  
                    <td className={cellClass}>
  
                      <p>
  
                        {dateTime.date}
  
                      </p>
  
                      <p className="mt-1 text-xs text-gray-500">
  
                        {dateTime.time}
  
                      </p>
  
                    </td>
  
                    <td className={`${cellClass} font-bold text-emerald-700`}>
  
                      {formatMoney(row.amount)}
  
                    </td>
  
                    <td className={cellClass}>
  
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
  
                        <CheckCircle2 size={14} />
  
                        Confirmed
  
                      </span>
  
                    </td>
  
                  </tr>
                );
              })}
  
              {visibleRows.length === 0 && (
  
                <tr>
  
                  <td
                    colSpan={8}
                    className="px-5 py-16 text-center"
                  >
  
                    <Inbox
                      size={36}
                      className="mx-auto text-[#B7C4DF]"
                    />
  
                    <p className="mt-3 font-semibold text-[#71809C]">
  
                      {search ||
                      sourceFilter !== "ALL"
                        ? "No matching cash collections found."
                        : "No confirmed cash collections for this date."}
  
                    </p>
  
                    <p className="mt-2 text-xs text-gray-500">
  
                      Bank transfers, cheques and unpaid
                      credit are excluded.
  
                    </p>
  
                  </td>
  
                </tr>
  
              )}
  
            </tbody>
  
          </table>
  
        </div>
  
        {/* PAGINATION */}
  
        <div className="flex flex-col gap-4 border-t border-[#E5EAF5] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
  
          <div>
  
            <p className="text-xs font-medium text-[#71809C]">
  
              {filteredRows.length === 0
                ? "Showing 0 records"
                : `Showing ${
                    (currentPage - 1) * PAGE_SIZE + 1
                  }–${
                    Math.min(
                      currentPage * PAGE_SIZE,
  
                      filteredRows.length
                    )
                  } of ${filteredRows.length} records`}
  
            </p>
  
            <p className="mt-1 text-[11px] text-gray-400">
  
              Recent receipt total is not the complete daily cash total.
  
            </p>
  
          </div>
  
          <div className="flex items-center gap-3">
  
            <button
              type="button"
              onClick={() =>
                setPage(
                  Math.max(
                    1,
                    currentPage - 1
                  )
                )
              }
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="rounded-lg border border-[#E5EAF5] p-2 text-[#17265B] hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-40"
            >
  
              <ChevronLeft size={19} />
  
            </button>
  
            <span className="text-xs font-semibold text-[#17265B]">
  
              Page {currentPage} of {totalPages}
  
            </span>
  
            <button
              type="button"
              onClick={() =>
                setPage(
                  Math.min(
                    totalPages,
  
                    currentPage + 1
                  )
                )
              }
              disabled={
                currentPage >= totalPages
              }
              aria-label="Next page"
              className="rounded-lg border border-[#E5EAF5] p-2 text-[#17265B] hover:bg-[#EDF1FF] disabled:cursor-not-allowed disabled:opacity-40"
            >
  
              <ChevronRight size={19} />
  
            </button>
  
          </div>
  
        </div>
  
      </div>
    );
  }