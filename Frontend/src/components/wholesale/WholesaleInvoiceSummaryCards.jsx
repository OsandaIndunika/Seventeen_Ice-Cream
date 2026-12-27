import {
    ReceiptText,
    Wallet,
    CircleCheck,
    Clock3,
    AlertTriangle,
  } from "lucide-react";
  
  // =====================================================
  // FORMATTING HELPERS
  // =====================================================
  
  function numberValue(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      (
        typeof value === "string" &&
        !value.trim()
      )
    ) {
      return null;
    }
  
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return null;
    }
  
    const parsed = Number(value);
  
    return Number.isFinite(parsed)
      ? parsed
      : null;
  }
  
  function formatMoney(value) {
    const amount = numberValue(value);
  
    if (amount === null) {
      return "Unavailable";
    }
  
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  
  function formatCount(value) {
    const count = numberValue(value);
  
    if (
      count === null ||
      count < 0 ||
      !Number.isInteger(count)
    ) {
      return "—";
    }
  
    return count.toLocaleString("en-LK");
  }
  
  // =====================================================
  // CARD COLOUR CONFIGURATION
  // =====================================================
  
  const CARD_STYLES = {
    blue: {
      icon: "bg-blue-50 text-[#3654FF]",
      value: "text-slate-900",
    },
  
    green: {
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-700",
    },
  
    amber: {
      icon: "bg-amber-50 text-amber-600",
      value: "text-amber-700",
    },
  
    red: {
      icon: "bg-red-50 text-red-600",
      value: "text-red-700",
    },
  };
  
  // =====================================================
  // INDIVIDUAL SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    icon: Icon,
    title,
    value,
    description,
    colour = "blue",
    loading = false,
  }) {
    const styles =
      CARD_STYLES[colour] ||
      CARD_STYLES.blue;
  
    return (
      <div
        className="
          min-w-0 rounded-2xl border
          border-slate-200 bg-white
          p-5 shadow-sm
        "
        aria-busy={loading}
      >
        <div className="flex items-start justify-between gap-3">
          <div
            className={`
              flex h-11 w-11 shrink-0
              items-center justify-center
              rounded-xl ${styles.icon}
            `}
          >
            <Icon
              className="h-5 w-5"
              aria-hidden="true"
            />
          </div>
        </div>
  
        <p className="mt-4 text-sm font-medium text-slate-500">
          {title}
        </p>
  
        {loading ? (
          <div
            className="
              mt-2 h-8 w-36 max-w-full
              animate-pulse rounded-lg
              bg-slate-100
            "
            aria-label="Loading summary"
          />
        ) : (
          <p
            className={`
              mt-2 break-words text-xl
              font-bold tracking-tight
              ${styles.value}
            `}
          >
            {value}
          </p>
        )}
  
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
    );
  }
  
  // =====================================================
  // WHOLESALE INVOICE SUMMARY CARDS
  //
  // Uses the actual backend summary fields:
  //
  // totalInvoices
  // totalInvoicedAmount
  // totalPaidAmount
  // totalOutstandingBalance
  // totalOverpaidAmount
  //
  // No frontend payment balance calculations.
  // No hardcoded financial values.
  // =====================================================
  
  export default function WholesaleInvoiceSummaryCards({
    summary = null,
    loading = false,
  }) {
    const overpaidAmount = numberValue(
      summary?.totalOverpaidAmount
    );
  
    return (
      <section
        className="space-y-4"
        aria-label="Wholesale invoice summary"
      >
        <div
          className="
            grid grid-cols-1 gap-4
            sm:grid-cols-2
            xl:grid-cols-4
          "
        >
          {/* TOTAL INVOICES */}
  
          <SummaryCard
            icon={ReceiptText}
            title="Total Invoices"
            value={formatCount(
              summary?.totalInvoices
            )}
            description="Wholesale purchase invoices"
            colour="blue"
            loading={loading}
          />
  
          {/* TOTAL INVOICED AMOUNT */}
  
          <SummaryCard
            icon={Wallet}
            title="Total Invoiced Amount"
            value={formatMoney(
              summary?.totalInvoicedAmount
            )}
            description="Original recorded invoice values"
            colour="blue"
            loading={loading}
          />
  
          {/* CONFIRMED PAYMENTS */}
  
          <SummaryCard
            icon={CircleCheck}
            title="Confirmed Payments"
            value={formatMoney(
              summary?.totalPaidAmount
            )}
            description="Payments confirmed by the system"
            colour="green"
            loading={loading}
          />
  
          {/* OUTSTANDING BALANCE */}
  
          <SummaryCard
            icon={Clock3}
            title="Outstanding Balance"
            value={formatMoney(
              summary?.totalOutstandingBalance
            )}
            description="Remaining unpaid invoice amounts"
            colour="amber"
            loading={loading}
          />
        </div>
  
        {/* FINANCIAL RECONCILIATION WARNING */}
  
        {!loading &&
          overpaidAmount !== null &&
          overpaidAmount > 0 && (
            <div
              className="
                flex items-start gap-3
                rounded-xl border border-amber-200
                bg-amber-50 p-4
              "
              role="status"
            >
              <AlertTriangle
                className="
                  mt-0.5 h-5 w-5 shrink-0
                  text-amber-600
                "
              />
  
              <div>
                <p className="text-sm font-semibold text-amber-900">
                  Overpaid amount recorded
                </p>
  
                <p className="mt-1 text-sm leading-relaxed text-amber-800">
                  The system has recorded an overpaid amount of{" "}
                  <strong>
                    {formatMoney(overpaidAmount)}
                  </strong>
                  . Please contact the administration for
                  reconciliation.
                </p>
              </div>
            </div>
          )}
  
        {/* UNAVAILABLE SUMMARY */}
  
        {!loading && !summary && (
          <div
            className="
              rounded-xl border border-slate-200
              bg-slate-50 px-4 py-3
              text-sm text-slate-600
            "
          >
            Invoice summary information is currently unavailable.
            Refresh the invoice history to try again.
          </div>
        )}
      </section>
    );
  }