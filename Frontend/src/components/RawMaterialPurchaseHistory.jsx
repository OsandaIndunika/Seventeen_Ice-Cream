import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    History,
    Search,
    RefreshCw,
    FileText,
    Download,
    Eye,
    X,
    AlertCircle,
    Loader2,
  } from "lucide-react";
  
  import rawMaterialApi, {
    formatMoney,
    formatRecordedAt,
  } from "../services/rawMaterialApi";
  
  const inputClass =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm outline-none " +
    "focus:border-[#3654FF]";
  
  export default function RawMaterialPurchaseHistory({
    refreshKey = 0,
  }) {
    const [purchases, setPurchases] =
      useState([]);
  
    const [from, setFrom] = useState("");
  
    const [to, setTo] = useState("");
  
    const [search, setSearch] = useState("");
  
    const [filters, setFilters] =
      useState({
        from: "",
        to: "",
        search: "",
      });
  
    const [loading, setLoading] =
      useState(true);
  
    const [error, setError] =
      useState("");
  
    const [details, setDetails] =
      useState(null);
  
    const [detailsLoading, setDetailsLoading] =
      useState(false);
  
    const [downloadingId, setDownloadingId] =
      useState(null);
  
    const requestIdRef = useRef(0);
  
    const detailsRequestIdRef = useRef(0);
  
    // ===================================================
    // LOAD PURCHASE HISTORY
    // ===================================================
  
    const loadPurchases = useCallback(async () => {
      const requestId =
        ++requestIdRef.current;
  
      setLoading(true);
  
      setError("");
  
      try {
        const result =
          await rawMaterialApi.getPurchases(
            filters
          );
  
        if (
          requestId !== requestIdRef.current
        ) {
          return;
        }
  
        setPurchases(result);
  
      } catch (err) {
        if (
          requestId === requestIdRef.current
        ) {
          setPurchases([]);
  
          setError(
            err.message ||
            "Unable to load purchase history."
          );
        }
  
      } finally {
        if (
          requestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    }, [filters]);
  
    useEffect(() => {
      loadPurchases();
  
      return () => {
        requestIdRef.current++;
      };
  
    }, [loadPurchases, refreshKey]);
  
    useEffect(() => {
      return () => {
        detailsRequestIdRef.current++;
      };
    }, []);
  
    // ===================================================
    // APPLY FILTERS
    // ===================================================
  
    function applyFilters(event) {
      event.preventDefault();
  
      if (from && to && from > to) {
        setError(
          "From date cannot be after To date."
        );
        return;
      }
  
      setFilters({
        from,
  
        to,
  
        search: search.trim(),
      });
    }
  
    function clearFilters() {
      setFrom("");
  
      setTo("");
  
      setSearch("");
  
      setFilters({
        from: "",
        to: "",
        search: "",
      });
    }
  
    // ===================================================
    // VIEW PURCHASE DETAILS
    // ===================================================
  
    async function openDetails(id) {
      const requestId =
        ++detailsRequestIdRef.current;
  
      setDetails(null);
  
      setDetailsLoading(true);
  
      setError("");
  
      try {
        const result =
          await rawMaterialApi.getPurchase(id);
  
        if (
          requestId === detailsRequestIdRef.current
        ) {
          setDetails(result);
        }
  
      } catch (err) {
        if (
          requestId === detailsRequestIdRef.current
        ) {
          setError(
            err.message ||
            "Unable to retrieve purchase details."
          );
        }
  
      } finally {
        if (
          requestId === detailsRequestIdRef.current
        ) {
          setDetailsLoading(false);
        }
      }
    }
  
    function closeDetails() {
      detailsRequestIdRef.current++;
  
      setDetails(null);
  
      setDetailsLoading(false);
    }
  
    // ===================================================
    // DOWNLOAD SUPPLIER BILL
    // ===================================================
  
    async function downloadSupplierBill(purchase) {
      if (downloadingId !== null) return;
  
      setDownloadingId(purchase.id);
  
      setError("");
  
      try {
        await rawMaterialApi.downloadBill(
          purchase.id,
          purchase.billFileName
        );
  
      } catch (err) {
        setError(
          err.message ||
          "Unable to download supplier bill."
        );
  
      } finally {
        setDownloadingId(null);
      }
    }
  
    // ===================================================
    // FILTERED EXPENDITURE TOTAL
    // ===================================================
  
    const filteredTotal = purchases.reduce(
      (sum, purchase) =>
        sum +
        Math.round(
          Number(purchase.totalSpent || 0) * 100
        ),
      0
    ) / 100;
  
    // ===================================================
    // MAIN UI
    // ===================================================
  
    return (
      <section className="space-y-5 text-[#17265B]">
        {/* HEADER */}
  
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <History size={22} />
  
              Purchase History
            </h2>
  
            <p className="mt-1 text-sm text-[#71809C]">
              View previously recorded raw material purchases.
            </p>
          </div>
  
          <button
            type="button"
            onClick={loadPurchases}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={
                loading ? "animate-spin" : ""
              }
            />
  
            Refresh
          </button>
        </div>
  
        {/* ERROR */}
  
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
  
        {/* FILTERS */}
  
        <form
          onSubmit={applyFilters}
          className="space-y-4 rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm"
        >
          <h3 className="flex items-center gap-2 font-bold">
            <Search size={18} />
  
            Search Purchases
          </h3>
  
          <div className="grid gap-4 md:grid-cols-3">
            <label className="space-y-2 text-sm font-semibold">
              <span>From Date</span>
  
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) =>
                  setFrom(event.target.value)
                }
                className={inputClass}
              />
            </label>
  
            <label className="space-y-2 text-sm font-semibold">
              <span>To Date</span>
  
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) =>
                  setTo(event.target.value)
                }
                className={inputClass}
              />
            </label>
  
            <label className="space-y-2 text-sm font-semibold">
              <span>Supplier or Raw Material</span>
  
              <input
                type="search"
                value={search}
                maxLength={200}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search supplier or material"
                className={inputClass}
              />
            </label>
          </div>
  
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="rounded-xl bg-[#3654FF] px-5 py-3 text-sm font-bold text-white"
            >
              Apply Filters
            </button>
  
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-[#E5EAF5] px-5 py-3 text-sm font-semibold text-[#3654FF]"
            >
              Clear Filters
            </button>
          </div>
        </form>
  
        {/* FILTERED SUMMARY */}
  
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5">
            <p className="text-sm text-[#71809C]">
              Matching Purchases
            </p>
  
            <strong className="mt-2 block text-2xl">
              {loading || error
                ? "—"
                : purchases.length}
            </strong>
          </div>
  
          <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5">
            <p className="text-sm text-[#71809C]">
              Total Expenditure for Results
            </p>
  
            <strong className="mt-2 block text-2xl text-[#3654FF]">
              {loading || error
                ? "—"
                : formatMoney(filteredTotal)}
            </strong>
          </div>
        </div>
  
        {/* PURCHASE TABLE */}
  
        <div className="rounded-2xl border border-[#E5EAF5] bg-white p-5 shadow-sm">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-[#71809C]">
              <Loader2
                size={18}
                className="animate-spin"
              />
  
              Loading raw material purchases...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#F5F7FC] text-xs text-[#71809C]">
                  <tr>
                    <th className="p-4">
                      Purchase Date
                    </th>
  
                    <th className="p-4">
                      Supplier Name
                    </th>
  
                    <th className="p-4">
                      Material Items
                    </th>
  
                    <th className="p-4 text-right">
                      Total Spent
                    </th>
  
                    <th className="p-4">
                      Supplier Bill
                    </th>
  
                    <th className="p-4">
                      Recorded Date & Time
                    </th>
  
                    <th className="p-4">
                      Action
                    </th>
                  </tr>
                </thead>
  
                <tbody>
                  {purchases.map((purchase) => (
                    <tr
                      key={purchase.id}
                      className="border-t border-[#E5EAF5]"
                    >
                      <td className="p-4 font-semibold">
                        {purchase.purchaseDate}
                      </td>
  
                      <td className="p-4">
                        {purchase.supplierName}
                      </td>
  
                      <td className="p-4">
                        {purchase.totalItems}
                      </td>
  
                      <td className="p-4 text-right font-bold text-[#3654FF]">
                        {formatMoney(
                          purchase.totalSpent
                        )}
                      </td>
  
                      <td className="p-4">
                        {purchase.hasBill ? (
                          <button
                            type="button"
                            disabled={
                              downloadingId !== null
                            }
                            onClick={() =>
                              downloadSupplierBill(
                                purchase
                              )
                            }
                            className="flex items-center gap-2 text-sm font-semibold text-[#3654FF] disabled:opacity-50"
                          >
                            <Download size={16} />
  
                            {downloadingId === purchase.id
                              ? "Downloading..."
                              : "Download"}
                          </button>
                        ) : (
                          <span className="text-xs text-[#71809C]">
                            Not uploaded
                          </span>
                        )}
                      </td>
  
                      <td className="p-4 text-xs text-[#71809C]">
                        {formatRecordedAt(
                          purchase.recordedAt
                        )}
                      </td>
  
                      <td className="p-4">
                        <button
                          type="button"
                          onClick={() =>
                            openDetails(purchase.id)
                          }
                          className="flex items-center gap-2 rounded-lg bg-[#EDF1FF] px-3 py-2 font-semibold text-[#3654FF]"
                        >
                          <Eye size={16} />
  
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
  
                  {purchases.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-10 text-center text-[#71809C]"
                      >
                        {error
                          ? "Purchase history could not be loaded."
                          : "No matching purchase records found."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
  
        {/* PURCHASE DETAILS MODAL */}
  
        {(detailsLoading || details) && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#17265B]/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Raw material purchase details"
          >
            <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold">
                  Purchase Details
                </h2>
  
                <button
                  type="button"
                  onClick={closeDetails}
                  className="rounded-lg bg-slate-100 p-2"
                  aria-label="Close purchase details"
                >
                  <X size={20} />
                </button>
              </div>
  
              {error && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </div>
              )}
  
              {detailsLoading ? (
                <div className="flex items-center gap-2 py-8 text-sm text-[#71809C]">
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
  
                  Loading purchase details...
                </div>
              ) : (
                <>
                  <div className="mt-5 grid gap-3 rounded-xl bg-[#F5F7FC] p-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-[#71809C]">
                        Purchase Date
                      </p>
  
                      <p className="mt-1 font-bold">
                        {details.purchaseDate}
                      </p>
                    </div>
  
                    <div>
                      <p className="text-xs text-[#71809C]">
                        Supplier Name
                      </p>
  
                      <p className="mt-1 font-bold">
                        {details.supplierName}
                      </p>
                    </div>
  
                    <div>
                      <p className="text-xs text-[#71809C]">
                        Recorded Date & Time
                      </p>
  
                      <p className="mt-1 text-sm font-semibold">
                        {formatRecordedAt(
                          details.recordedAt
                        )}
                      </p>
                    </div>
                  </div>
  
                  <h3 className="mt-6 font-bold">
                    Purchased Raw Materials
                  </h3>
  
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[500px] text-left text-sm">
                      <thead className="bg-[#F5F7FC] text-[#71809C]">
                        <tr>
                          <th className="p-3">
                            Raw Material
                          </th>
  
                          <th className="p-3">
                            Quantity
                          </th>
  
                          <th className="p-3">
                            Measurement Unit
                          </th>
  
                          <th className="p-3 text-right">
                            Total Price
                          </th>
                        </tr>
                      </thead>
  
                      <tbody>
                        {(details.items || []).map(
                          (item) => (
                            <tr
                              key={item.id}
                              className="border-t border-[#E5EAF5]"
                            >
                              <td className="p-3 font-semibold">
                                {item.rawMaterialName}
                              </td>
  
                              <td className="p-3">
                                {Number(
                                  item.quantity
                                ).toLocaleString(
                                  "en-LK",
                                  {
                                    maximumFractionDigits: 3,
                                  }
                                )}
                              </td>
  
                              <td className="p-3">
                                {item.measurementUnit}
                              </td>
  
                              <td className="p-3 text-right font-semibold">
                                {formatMoney(
                                  item.totalPrice
                                )}
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
  
                  <div className="mt-5 flex items-center justify-between rounded-xl bg-[#EDF1FF] p-4">
                    <span className="font-bold">
                      Total Purchase Expenditure
                    </span>
  
                    <strong className="text-xl text-[#3654FF]">
                      {formatMoney(
                        details.totalSpent
                      )}
                    </strong>
                  </div>
  
                  <div className="mt-5">
                    <h3 className="font-bold">
                      Additional Notes
                    </h3>
  
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 text-sm text-[#71809C]">
                      {details.notes ||
                        "No additional notes."}
                    </p>
                  </div>
  
                  <div className="mt-5">
                    <h3 className="font-bold">
                      Supplier Bill
                    </h3>
  
                    {details.hasBill ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAF5] p-4">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText
                            size={20}
                            className="shrink-0 text-[#3654FF]"
                          />
  
                          <span className="break-all text-sm font-semibold">
                            {details.billFileName}
                          </span>
                        </div>
  
                        <button
                          type="button"
                          disabled={
                            downloadingId !== null
                          }
                          onClick={() =>
                            downloadSupplierBill(
                              details
                            )
                          }
                          className="flex items-center gap-2 rounded-lg bg-[#3654FF] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                        >
                          <Download size={16} />
  
                          {downloadingId === details.id
                            ? "Downloading..."
                            : "Download Bill"}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-[#71809C]">
                        No supplier bill was uploaded.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }