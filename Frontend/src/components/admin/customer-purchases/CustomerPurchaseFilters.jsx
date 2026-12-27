import {
    useEffect,
    useState,
  } from "react";
  
  import {
    Search,
    Filter,
    RotateCcw,
    AlertCircle,
  } from "lucide-react";
  
  import {
    DEFAULT_PURCHASE_FILTERS,
  } from "../../../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // STYLES
  // =====================================================
  
  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";
  
  const labelClass =
    "mb-1.5 block text-xs font-semibold text-slate-600";
  
  // =====================================================
  // CUSTOMER PURCHASE FILTERS
  // =====================================================
  
  export default function CustomerPurchaseFilters({
    filters,
    onApply,
    onClear,
  }) {
    const [draft, setDraft] = useState({
      ...DEFAULT_PURCHASE_FILTERS,
      ...filters,
    });
  
    const [error, setError] = useState("");
  
    // ===================================================
    // SYNCHRONIZE APPLIED FILTERS
    // ===================================================
  
    useEffect(() => {
      setDraft({
        ...DEFAULT_PURCHASE_FILTERS,
        ...filters,
      });
  
      setError("");
    }, [filters]);
  
    // ===================================================
    // UPDATE FILTER FIELD
    // ===================================================
  
    function updateField(field, value) {
      setDraft((current) => ({
        ...current,
        [field]: value,
      }));
  
      setError("");
    }
  
    // ===================================================
    // APPLY FILTERS
    // ===================================================
  
    function handleSubmit(event) {
      event.preventDefault();
  
      if (
        draft.from &&
        draft.to &&
        draft.from > draft.to
      ) {
        setError(
          "The start date cannot be after the end date."
        );
  
        return;
      }
  
      onApply?.({
        source: draft.source,
  
        search: draft.search.trim(),
  
        from: draft.from,
  
        to: draft.to,
      });
    }
  
    // ===================================================
    // RESET FILTERS
    // ===================================================
  
    function handleClear() {
      setDraft({
        ...DEFAULT_PURCHASE_FILTERS,
      });
  
      setError("");
  
      onClear?.();
    }
  
    // ===================================================
    // UI
    // ===================================================
  
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
  
        <div className="mb-5 flex items-center gap-2">
  
          <Filter
            size={19}
            className="text-[#3654FF]"
          />
  
          <h2 className="font-semibold text-slate-900">
            Filter Customer Purchases
          </h2>
  
        </div>
  
        <form onSubmit={handleSubmit}>
  
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  
            {/* PURCHASE SOURCE */}
  
            <div>
  
              <label
                htmlFor="customer-purchase-source"
                className={labelClass}
              >
                Purchase Source
              </label>
  
              <select
                id="customer-purchase-source"
                className={inputClass}
                value={draft.source}
                onChange={(event) =>
                  updateField(
                    "source",
                    event.target.value
                  )
                }
              >
  
                <option value="ALL">
                  All Customer Shops
                </option>
  
                <option value="WHOLESALE">
                  Online Wholesale Customers
                </option>
  
                <option value="SALES_MANAGER">
                  Sales Manager Customers
                </option>
  
              </select>
  
            </div>
  
            {/* SEARCH */}
  
            <div>
  
              <label
                htmlFor="customer-purchase-search"
                className={labelClass}
              >
                Search Customer
              </label>
  
              <div className="relative">
  
                <Search
                  size={17}
                  className="pointer-events-none absolute left-3 top-3 text-slate-400"
                />
  
                <input
                  id="customer-purchase-search"
                  type="search"
                  value={draft.search}
                  onChange={(event) =>
                    updateField(
                      "search",
                      event.target.value
                    )
                  }
                  placeholder="Shop, phone or invoice..."
                  className={`${inputClass} pl-10`}
                />
  
              </div>
  
            </div>
  
            {/* FROM DATE */}
  
            <div>
  
              <label
                htmlFor="customer-purchase-from"
                className={labelClass}
              >
                From Date
              </label>
  
              <input
                id="customer-purchase-from"
                type="date"
                value={draft.from}
                max={draft.to || undefined}
                onChange={(event) =>
                  updateField(
                    "from",
                    event.target.value
                  )
                }
                className={inputClass}
              />
  
            </div>
  
            {/* TO DATE */}
  
            <div>
  
              <label
                htmlFor="customer-purchase-to"
                className={labelClass}
              >
                To Date
              </label>
  
              <input
                id="customer-purchase-to"
                type="date"
                value={draft.to}
                min={draft.from || undefined}
                onChange={(event) =>
                  updateField(
                    "to",
                    event.target.value
                  )
                }
                className={inputClass}
              />
  
            </div>
  
          </div>
  
          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
  
              <AlertCircle size={17} />
  
              {error}
  
            </div>
          )}
  
          <div className="mt-5 flex flex-wrap items-center gap-3">
  
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#3654FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
  
              <Search size={17} />
  
              Apply Filters
  
            </button>
  
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
  
              <RotateCcw size={16} />
  
              Clear Filters
  
            </button>
  
            <p className="text-xs text-slate-500">
              Business dates use Sri Lanka time.
            </p>
  
          </div>
  
        </form>
  
      </section>
    );
  }