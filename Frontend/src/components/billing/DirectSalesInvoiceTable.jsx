import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Search,
    RefreshCw,
    ReceiptText,
    AlertCircle,
    Loader2,
    Eye,
    Landmark,
    FileCheck,
    ChevronLeft,
    ChevronRight,
    X,
  } from "lucide-react";
  
  // ==========================================
  // CONFIGURATION
  // ==========================================
  
  const PAGE_SIZE = 10;
  
  // ==========================================
  // STYLES
  // ==========================================
  
  const inputClass =
    "w-full rounded-xl border border-slate-200 " +
    "bg-slate-50 px-4 py-3 text-sm outline-none " +
    "focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";
  
  // ==========================================
  // HELPERS
  // ==========================================
  
  function normalize(value) {
    return String(value ?? "")
      .trim()
      .toUpperCase();
  }
  
  function money(value) {
    if (
      value == null ||
      String(value).trim() === "" ||
      typeof value === "boolean"
    ) {
      return "—";
    }
  
    const amount = Number(value);
  
    if (
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      return "—";
    }
  
    return (
      "LKR " +
      amount.toLocaleString("en-LK", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }
  
  function formatDate(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "—";
    }
  
    return date.toLocaleDateString(
      "en-GB",
      {
        timeZone: "Asia/Colombo",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }
  
  function invoiceNumber(invoice) {
    return (
      invoice?.invoiceNumber ||
      `INV-${invoice?.id}`
    );
  }
  
  function paymentMethodName(method) {
    const value = normalize(method);
  
    return (
      {
        BANK_TRANSFER: "Bank Transfer",
        CHEQUE: "Cheque",
        CASH: "Cash",
        CREDIT: "Credit",
      }[value] ||
      value ||
      "Unknown"
    );
  }
  
  // ==========================================
  // PAYMENT PROOF STATUS
  //
  // NOT_SUBMITTED is a display status.
  //
  // APPROVED cheques are not treated
  // as confirmed payments.
  // ==========================================
  
  function proofStatusName(status) {
    const value = normalize(status);
  
    return (
      {
        NOT_SUBMITTED: "Not Submitted",
        PENDING_REVIEW: "Pending Review",
        APPROVED: "Approved",
        CONFIRMED: "Confirmed",
        REJECTED: "Rejected",
      }[value] ||
      value ||
      "Unknown"
    );
  }
  
  function proofStatusClass(status) {
    switch (normalize(status)) {
      case "CONFIRMED":
        return (
          "bg-green-100 text-green-700"
        );
  
      case "PENDING_REVIEW":
        return (
          "bg-amber-100 text-amber-800"
        );
  
      case "APPROVED":
        return (
          "bg-blue-100 text-blue-700"
        );
  
      case "REJECTED":
        return (
          "bg-red-100 text-red-700"
        );
  
      case "NOT_SUBMITTED":
        return (
          "bg-slate-100 text-slate-600"
        );
  
      default:
        return (
          "bg-slate-100 text-slate-600"
        );
    }
  }
  
  // ==========================================
  // PAYMENT STATUS BADGE
  // ==========================================
  
  function ProofStatusBadge({
    status,
    method,
  }) {
    const normalizedStatus =
      normalize(status);
  
    const label =
      normalizedStatus === "APPROVED" &&
      normalize(method) === "CHEQUE"
        ? "Awaiting Clearance"
        : proofStatusName(status);
  
    return (
      <span
        className={
          "inline-flex whitespace-nowrap " +
          "rounded-full px-3 py-1 " +
          "text-xs font-semibold " +
          proofStatusClass(status)
        }
      >
        {label}
      </span>
    );
  }
  
  // ==========================================
  // PAYMENT METHOD DISPLAY
  // ==========================================
  
  function PaymentMethod({
    method,
  }) {
    const normalizedMethod =
      normalize(method);
  
    return (
      <div className="flex items-center gap-2">
  
        {normalizedMethod ===
          "BANK_TRANSFER" && (
          <Landmark
            size={16}
            className="shrink-0 text-[#3654FF]"
          />
        )}
  
        {normalizedMethod ===
          "CHEQUE" && (
          <FileCheck
            size={16}
            className="shrink-0 text-[#3654FF]"
          />
        )}
  
        <span className="whitespace-nowrap">
          {paymentMethodName(method)}
        </span>
  
      </div>
    );
  }
  
  // ==========================================
  // MAIN COMPONENT
  //
  // Expected props:
  //
  // invoices:
  //   Array returned by
  //   salesBillingApi.getDirectPaymentInvoices()
  //
  // loading:
  //   Invoice list loading state.
  //
  // error:
  //   Invoice list error message.
  //
  // selectedInvoiceId:
  //   Currently selected invoice ID.
  //
  // onSelectInvoice:
  //   Receives the selected numeric invoice ID.
  //
  // onRefresh:
  //   Reloads invoices from Spring Boot.
  //
  // selectionLoading:
  //   Optional invoice details loading state.
  //
  // This component is read-only.
  //
  // It does not confirm payments,
  // modify balances or deduct inventory.
  // ==========================================
  
  export default function DirectSalesInvoiceTable({
    invoices = [],
    loading = false,
    error = "",
    selectedInvoiceId = null,
    onSelectInvoice,
    onRefresh,
    selectionLoading = false,
  }) {
  
    // ========================================
    // FILTER STATES
    // ========================================
  
    const [search, setSearch] =
      useState("");
  
    const [methodFilter, setMethodFilter] =
      useState("ALL");
  
    const [statusFilter, setStatusFilter] =
      useState("ALL");
  
    const [page, setPage] =
      useState(1);
  
    // ========================================
    // VALIDATE INVOICE ARRAY
    //
    // The parent component retrieves records
    // using salesBillingApi.
    //
    // Financial fields remain unchanged.
    // ========================================
  
    const invoiceList = useMemo(() => {
      return Array.isArray(invoices)
        ? invoices
        : [];
    }, [invoices]);
  
    // ========================================
    // OPTIONAL INVOICE FILTERING
    //
    // Search is not required to display
    // invoices.
    //
    // By default, all returned invoices
    // are included.
    //
    // Previously confirmed invoices
    // remain visible.
    // ========================================
  
    const filteredInvoices = useMemo(() => {
  
      const query =
        search.trim().toLowerCase();
  
      return invoiceList
        .filter((invoice) => {
  
          if (
            !invoice ||
            typeof invoice !== "object"
          ) {
            return false;
          }
  
          const method =
            normalize(
              invoice.paymentMethod
            );
  
          const proofStatus =
            normalize(
              invoice.proofStatus
            );
  
          if (
            ![
              "BANK_TRANSFER",
              "CHEQUE",
            ].includes(method)
          ) {
            return false;
          }
  
          if (
            methodFilter !== "ALL" &&
            method !== methodFilter
          ) {
            return false;
          }
  
          if (
            statusFilter !== "ALL" &&
            proofStatus !== statusFilter
          ) {
            return false;
          }
  
          if (!query) {
            return true;
          }
  
          const searchableText = [
            invoice.id,
            invoiceNumber(invoice),
            invoice.customerName,
            invoice.customerPhone,
            invoice.vehicleNumber,
          ]
            .filter(
              (value) => value != null
            )
            .join(" ")
            .toLowerCase();
  
          return searchableText.includes(
            query
          );
  
        })
        .sort((first, second) => {
  
          const firstDate =
            new Date(
              first.createdAt || ""
            ).getTime();
  
          const secondDate =
            new Date(
              second.createdAt || ""
            ).getTime();
  
          if (
            Number.isFinite(firstDate) &&
            Number.isFinite(secondDate) &&
            firstDate !== secondDate
          ) {
            return secondDate - firstDate;
          }
  
          return (
            Number(second.id) -
            Number(first.id)
          );
        });
  
    }, [
      invoiceList,
      search,
      methodFilter,
      statusFilter,
    ]);
  
    // ========================================
    // SUMMARY COUNTS
    //
    // These are invoice counts only.
    //
    // They do not calculate or alter
    // financial payment balances.
    // ========================================
  
    const summary = useMemo(() => {
  
      let total = 0;
      let notSubmitted = 0;
      let awaitingVerification = 0;
      let confirmed = 0;
      let rejected = 0;
  
      for (const invoice of invoiceList) {
  
        if (
          ![
            "BANK_TRANSFER",
            "CHEQUE",
          ].includes(
            normalize(
              invoice?.paymentMethod
            )
          )
        ) {
          continue;
        }
  
        total += 1;
  
        switch (
          normalize(
            invoice.proofStatus
          )
        ) {
          case "NOT_SUBMITTED":
            notSubmitted += 1;
            break;
  
          case "PENDING_REVIEW":
          case "APPROVED":
            awaitingVerification += 1;
            break;
  
          case "CONFIRMED":
            confirmed += 1;
            break;
  
          case "REJECTED":
            rejected += 1;
            break;
  
          default:
            break;
        }
      }
  
      return {
        total,
        notSubmitted,
        awaitingVerification,
        confirmed,
        rejected,
      };
  
    }, [invoiceList]);
  
    // ========================================
    // CLIENT-SIDE PAGINATION
    //
    // All eligible invoices are retrieved
    // from the existing backend endpoint.
    //
    // Pagination only controls how many
    // invoice rows are displayed at once.
    // ========================================
  
    const totalPages = Math.max(
      1,
      Math.ceil(
        filteredInvoices.length /
        PAGE_SIZE
      )
    );
  
    const currentPage = Math.min(
      Math.max(page, 1),
      totalPages
    );
  
    const startIndex =
      (currentPage - 1) * PAGE_SIZE;
  
    const displayedInvoices =
      filteredInvoices.slice(
        startIndex,
        startIndex + PAGE_SIZE
      );
  
    const hasFilters =
      Boolean(search.trim()) ||
      methodFilter !== "ALL" ||
      statusFilter !== "ALL";
  
    // ========================================
    // CLEAR FILTERS
    // ========================================
  
    function clearFilters() {
      setSearch("");
      setMethodFilter("ALL");
      setStatusFilter("ALL");
      setPage(1);
    }
  
    // ========================================
    // SELECT INVOICE
    //
    // The parent component retrieves the
    // complete invoice and payment details.
    // ========================================
  
    function selectInvoice(invoice) {
      const id = Number(invoice?.id);
  
      if (
        selectionLoading ||
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        typeof onSelectInvoice !== "function"
      ) {
        return;
      }
  
      onSelectInvoice(id);
    }
  
    // ========================================
    // MAIN RENDER
    // ========================================
  
    return (
      <section
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
  
        {/* ================================== */}
        {/* HEADER */}
        {/* ================================== */}
  
        <div className="flex flex-wrap items-center justify-between gap-4">
  
          <div>
  
            <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-[#17265B]">
  
              <ReceiptText
                size={21}
                className="text-[#3654FF]"
              />
  
              Direct Sales Invoices
  
            </h3>
  
            <p className="mt-2 text-sm text-slate-500">
  
              View bank transfer and cheque
              invoices, submit payment evidence
              and track Admin verification.
  
            </p>
  
          </div>
  
          <button
            type="button"
            onClick={() => {
              if (
                typeof onRefresh === "function"
              ) {
                onRefresh();
              }
            }}
            disabled={
              loading ||
              selectionLoading ||
              typeof onRefresh !== "function"
            }
            className="flex items-center gap-2 rounded-xl border border-blue-200 px-4 py-3 text-sm font-semibold text-[#3654FF] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
  
            <RefreshCw
              size={17}
              className={
                loading
                  ? "animate-spin"
                  : ""
              }
            />
  
            {loading
              ? "Refreshing..."
              : "Refresh Invoices"}
  
          </button>
  
        </div>
  
        {/* ================================== */}
        {/* SUMMARY CARDS */}
        {/* ================================== */}
  
        <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-5">
  
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
  
            <p className="text-xs font-medium text-slate-500">
              Total Invoices
            </p>
  
            <p className="mt-2 text-2xl font-bold text-[#17265B]">
              {summary.total}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
  
            <p className="text-xs font-medium text-slate-500">
              Not Submitted
            </p>
  
            <p className="mt-2 text-2xl font-bold text-slate-700">
              {summary.notSubmitted}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
  
            <p className="text-xs font-medium text-amber-800">
              Awaiting Verification
            </p>
  
            <p className="mt-2 text-2xl font-bold text-amber-700">
              {summary.awaitingVerification}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-green-200 bg-green-50 p-4">
  
            <p className="text-xs font-medium text-green-800">
              Confirmed
            </p>
  
            <p className="mt-2 text-2xl font-bold text-green-700">
              {summary.confirmed}
            </p>
  
          </div>
  
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
  
            <p className="text-xs font-medium text-red-800">
              Rejected
            </p>
  
            <p className="mt-2 text-2xl font-bold text-red-700">
              {summary.rejected}
            </p>
  
          </div>
  
        </div>
  
        {/* ================================== */}
        {/* OPTIONAL SEARCH AND FILTERS */}
        {/* ================================== */}
  
        <div className="mt-6 grid gap-3 lg:grid-cols-3">
  
          {/* OPTIONAL SEARCH */}
  
          <div className="relative">
  
            <Search
              size={18}
              className="absolute left-3 top-3.5 text-slate-400"
            />
  
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(
                  event.target.value
                );
  
                setPage(1);
              }}
              aria-label="Filter invoices"
              placeholder="Invoice, shop or vehicle..."
              className={
                inputClass +
                " pl-10"
              }
            />
  
          </div>
  
          {/* PAYMENT METHOD FILTER */}
  
          <select
            value={methodFilter}
            onChange={(event) => {
              setMethodFilter(
                event.target.value
              );
  
              setPage(1);
            }}
            aria-label="Filter payment method"
            className={inputClass}
          >
  
            <option value="ALL">
              All Payment Methods
            </option>
  
            <option value="BANK_TRANSFER">
              Bank Transfer
            </option>
  
            <option value="CHEQUE">
              Cheque
            </option>
  
          </select>
  
          {/* PAYMENT PROOF STATUS FILTER */}
  
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(
                event.target.value
              );
  
              setPage(1);
            }}
            aria-label="Filter payment proof status"
            className={inputClass}
          >
  
            <option value="ALL">
              All Proof Statuses
            </option>
  
            <option value="NOT_SUBMITTED">
              Not Submitted
            </option>
  
            <option value="PENDING_REVIEW">
              Pending Review
            </option>
  
            <option value="APPROVED">
              Approved / Awaiting Clearance
            </option>
  
            <option value="CONFIRMED">
              Confirmed
            </option>
  
            <option value="REJECTED">
              Rejected
            </option>
  
          </select>
  
        </div>
  
        {/* CLEAR FILTERS */}
  
        {hasFilters && (
          <div className="mt-3 flex justify-end">
  
            <button
              type="button"
              onClick={clearFilters}
              className="flex items-center gap-1 text-sm font-medium text-[#3654FF] hover:underline"
            >
  
              <X size={15} />
  
              Clear Filters
  
            </button>
  
          </div>
        )}
  
        {/* ================================== */}
        {/* ERROR MESSAGE */}
        {/* ================================== */}
  
        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
  
            <AlertCircle
              size={20}
              className="shrink-0"
            />
  
            <div>
  
              <p className="font-semibold">
                Unable to load direct sales invoices
              </p>
  
              <p className="mt-1">
                {error}
              </p>
  
              <p className="mt-1 text-xs">
                Refresh the invoice list
                and try again.
              </p>
  
              {invoiceList.length > 0 && (
                <p className="mt-2 text-xs">
                  Previously loaded records
                  may be outdated.
                </p>
              )}
  
            </div>
  
          </div>
        )}
  
        {/* ================================== */}
        {/* INITIAL LOADING */}
        {/* ================================== */}
  
        {loading &&
          invoiceList.length === 0 && (
  
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-12">
  
            <Loader2
              size={28}
              className="animate-spin text-[#3654FF]"
            />
  
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading direct sales invoices...
            </p>
  
          </div>
  
        )}
  
        {/* ================================== */}
        {/* NO INVOICES AVAILABLE */}
        {/* ================================== */}
  
        {!loading &&
          !error &&
          invoiceList.length === 0 && (
  
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
  
            <ReceiptText
              size={34}
              className="text-slate-400"
            />
  
            <p className="mt-4 font-semibold text-[#17265B]">
              No direct payment invoices found
            </p>
  
            <p className="mt-2 max-w-md text-sm text-slate-500">
  
              Bank transfer and cheque invoices
              created through Sales Billing will
              automatically appear here.
  
            </p>
  
          </div>
  
        )}
  
        {/* ================================== */}
        {/* INVOICE TABLE */}
        {/* ================================== */}
  
        {invoiceList.length > 0 && (
  
          <div
            className="mt-6 overflow-x-auto rounded-xl border border-slate-200"
            aria-busy={loading}
          >
  
            <table className="w-full min-w-[1100px] text-left text-sm">
  
              <thead className="bg-slate-100 text-slate-700">
  
                <tr>
  
                  <th className="p-3 font-semibold">
                    Invoice No.
                  </th>
  
                  <th className="p-3 font-semibold">
                    Customer / Shop
                  </th>
  
                  <th className="p-3 font-semibold">
                    Vehicle
                  </th>
  
                  <th className="p-3 font-semibold">
                    Date
                  </th>
  
                  <th className="p-3 font-semibold">
                    Payment Method
                  </th>
  
                  <th className="p-3 text-right font-semibold">
                    Invoice Total
                  </th>
  
                  <th className="p-3 text-right font-semibold">
                    Remaining Balance
                  </th>
  
                  <th className="p-3 font-semibold">
                    Proof Status
                  </th>
  
                  <th className="p-3 text-center font-semibold">
                    Action
                  </th>
  
                </tr>
  
              </thead>
  
              <tbody>
  
                {displayedInvoices.map(
                  (invoice) => {
  
                    const id =
                      Number(invoice.id);
  
                    const isSelected =
                      selectedInvoiceId != null &&
                      Number(
                        selectedInvoiceId
                      ) === id;
  
                    const balance =
                      invoice.remainingBalance == null
                        ? NaN
                        : Number(
                            invoice.remainingBalance
                          );
  
                    return (
                      <tr
                        key={invoice.id}
                        className={
                          "border-t border-slate-100 transition-colors " +
                          (
                            isSelected
                              ? "bg-blue-50"
                              : "hover:bg-slate-50"
                          )
                        }
                      >
  
                        {/* INVOICE NUMBER */}
  
                        <td className="whitespace-nowrap p-3">
  
                          <span className="font-bold text-[#3654FF]">
  
                            {invoiceNumber(
                              invoice
                            )}
  
                          </span>
  
                        </td>
  
                        {/* CUSTOMER DETAILS */}
  
                        <td className="p-3">
  
                          <p className="font-medium text-slate-800">
  
                            {invoice.customerName ||
                              "—"}
  
                          </p>
  
                          {invoice.customerPhone && (
  
                            <p className="mt-1 text-xs text-slate-500">
  
                              {invoice.customerPhone}
  
                            </p>
  
                          )}
  
                        </td>
  
                        {/* VEHICLE */}
  
                        <td className="whitespace-nowrap p-3 text-slate-600">
  
                          {invoice.vehicleNumber ||
                            "—"}
  
                        </td>
  
                        {/* INVOICE DATE */}
  
                        <td className="whitespace-nowrap p-3 text-slate-600">
  
                          {formatDate(
                            invoice.createdAt
                          )}
  
                        </td>
  
                        {/* PAYMENT METHOD */}
  
                        <td className="p-3">
  
                          <PaymentMethod
                            method={
                              invoice.paymentMethod
                            }
                          />
  
                        </td>
  
                        {/* ORIGINAL INVOICE TOTAL */}
  
                        <td className="whitespace-nowrap p-3 text-right font-semibold text-[#17265B]">
  
                          {money(
                            invoice.totalAmount
                          )}
  
                        </td>
  
                        {/* AUTHORITATIVE REMAINING BALANCE */}
  
                        <td
                          className={
                            "whitespace-nowrap p-3 text-right font-semibold " +
                            (
                              balance === 0
                                ? "text-green-700"
                                : balance > 0
                                  ? "text-rose-600"
                                  : "text-slate-500"
                            )
                          }
                        >
  
                          {money(
                            invoice.remainingBalance
                          )}
  
                        </td>
  
                        {/* PAYMENT PROOF STATUS */}
  
                        <td className="p-3">
  
                          <ProofStatusBadge
                            status={
                              invoice.proofStatus
                            }
                            method={
                              invoice.paymentMethod
                            }
                          />
  
                        </td>
  
                        {/* VIEW INVOICE */}
  
                        <td className="p-3 text-center">
  
                          <button
                            type="button"
                            onClick={() =>
                              selectInvoice(
                                invoice
                              )
                            }
                            disabled={
                              loading ||
                              selectionLoading ||
                              !Number.isSafeInteger(id) ||
                              id <= 0 ||
                              typeof onSelectInvoice !== "function"
                            }
                            aria-label={
                              `View ${invoiceNumber(invoice)}`
                            }
                            className={
                              "inline-flex items-center justify-center gap-2 " +
                              "rounded-lg px-4 py-2 text-xs font-bold " +
                              "disabled:cursor-not-allowed disabled:opacity-50 " +
                              (
                                isSelected
                                  ? "bg-[#3654FF] text-white"
                                  : "bg-[#EEF1FF] text-[#3654FF] hover:bg-blue-100"
                              )
                            }
                          >
  
                            {selectionLoading &&
                            isSelected ? (
  
                              <Loader2
                                size={15}
                                className="animate-spin"
                              />
  
                            ) : (
  
                              <Eye size={15} />
  
                            )}
  
                            {isSelected
                              ? "Selected"
                              : "View"}
  
                          </button>
  
                        </td>
  
                      </tr>
                    );
                  }
                )}
  
                {/* NO FILTER RESULTS */}
  
                {displayedInvoices.length === 0 && (
  
                  <tr>
  
                    <td
                      colSpan={9}
                      className="p-8 text-center text-slate-500"
                    >
  
                      No invoices match the
                      selected filters.
  
                    </td>
  
                  </tr>
  
                )}
  
              </tbody>
  
            </table>
  
          </div>
  
        )}
  
        {/* ================================== */}
        {/* PAGINATION */}
        {/* ================================== */}
  
        {filteredInvoices.length > 0 && (
  
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
  
            <p className="text-sm text-slate-500">
  
              Showing
              {" "}
              {startIndex + 1}
              {"–"}
              {Math.min(
                startIndex + PAGE_SIZE,
                filteredInvoices.length
              )}
              {" "}
              of
              {" "}
              {filteredInvoices.length}
              {" "}
              invoices
  
            </p>
  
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
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
  
                <ChevronLeft size={16} />
  
                Previous
  
              </button>
  
              <span className="text-sm font-semibold text-[#17265B]">
  
                {currentPage} / {totalPages}
  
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
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
  
                Next
  
                <ChevronRight size={16} />
  
              </button>
  
            </div>
  
          </div>
  
        )}
  
        {/* ================================== */}
        {/* PAYMENT POLICY INFORMATION */}
        {/* ================================== */}
  
        <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-4 text-xs text-blue-800">
  
          <AlertCircle
            size={17}
            className="shrink-0"
          />
  
          <p>
  
            Bank transfers and cheques count
            as paid only after confirmation
            through the existing Admin
            verification process.
  
            Approved but uncleared cheques
            remain unconfirmed.
  
            Confirmed historical invoices
            remain available in this list.
  
          </p>
  
        </div>
  
      </section>
    );
  }