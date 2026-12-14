import { useMemo } from "react";

import {
  Truck,
  PackageCheck,
  ClipboardList,
  CreditCard,
  Wallet,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Clock3,
  Landmark,
  Loader2,
} from "lucide-react";

// ==========================================
// HELPERS
// ==========================================

function numeric(value) {
  if (
    value == null ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return null;
  }

  const result = Number(value);

  return Number.isFinite(result)
    ? result
    : null;
}

function money(value) {
  const amount = numeric(value);

  if (amount === null) {
    return "Not available";
  }

  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function count(value) {
  const result = numeric(value);

  return result === null
    ? "—"
    : result.toLocaleString("en-LK");
}

function firstValue(...values) {
  return values.find(
    (value) =>
      value !== null &&
      value !== undefined &&
      value !== ""
  );
}

// ==========================================
// OPERATIONAL SUMMARY CARD
// ==========================================

function OperationCard({
  label,
  value,
  icon: Icon,
  tone = "blue",
  description,
}) {
  const styles = {
    blue: "bg-blue-50 text-[#3654FF]",
    green: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-rose-50 text-rose-700",
    purple: "bg-purple-50 text-purple-700",
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-start justify-between gap-3">

        <p className="text-sm font-semibold text-slate-500">
          {label}
        </p>

        <div
          className={
            "rounded-xl p-2 " +
            (styles[tone] || styles.blue)
          }
        >
          {Icon && <Icon size={20} />}
        </div>

      </div>

      <p className="mt-3 break-words text-2xl font-bold text-[#17265B]">
        {value}
      </p>

      {description && (
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}

    </article>
  );
}

// ==========================================
// SECTION HEADER
// ==========================================

function SectionHeader({
  icon: Icon,
  title,
  description,
}) {
  return (
    <div className="mb-5">

      <div className="flex items-center gap-2">

        {Icon && (
          <Icon
            size={21}
            className="text-[#3654FF]"
          />
        )}

        <h3 className="text-lg font-bold text-[#17265B]">
          {title}
        </h3>

      </div>

      {description && (
        <p className="mt-2 text-sm text-slate-500">
          {description}
        </p>
      )}

    </div>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function SalesOperationsReport({
  report,
  wholesaleSummary,
  creditSummary,
  vehicleSales,
  loading = false,
  error = "",
}) {

  // ========================================
  // NORMALIZE REPORT DATA
  // ========================================

  const wholesale =
    wholesaleSummary ??
    report?.wholesaleSummary ??
    {};

  const credit =
    creditSummary ??
    report?.creditSummary ??
    {};

  const payments =
    report?.paymentSummary ?? {};

  const summary =
    report?.summary ?? {};

  const vehicles = useMemo(() => {
    const data =
      vehicleSales ??
      report?.vehicleSales;

    if (!Array.isArray(data)) {
      return [];
    }

    return [...data].sort(
      (a, b) =>
        (numeric(b.totalSales) ?? 0) -
        (numeric(a.totalSales) ?? 0)
    );

  }, [vehicleSales, report?.vehicleSales]);

  // ========================================
  // WHOLESALE OPERATIONS
  // ========================================

  const assignedOrders = firstValue(
    wholesale.assignedOrders,
    wholesale.totalAssignedOrders,
    wholesale.totalOrders
  );

  const deliveredOrders = firstValue(
    wholesale.deliveredOrders,
    wholesale.completedOrders,
    summary.deliveredOrders
  );

  const pendingOrders = firstValue(
    wholesale.pendingOrders,
    wholesale.activeOrders,
    wholesale.undeliveredOrders
  );

  const wholesaleRevenue = firstValue(
    wholesale.deliveredSalesAmount,
    wholesale.totalSalesAmount,
    wholesale.wholesaleSales,
    summary.wholesaleSales
  );

  // ========================================
  // CREDIT INFORMATION
  //
  // These balances represent the current
  // outstanding balance of invoices created
  // within the selected reporting period.
  // ========================================

  const creditInvoices = firstValue(
    credit.totalCreditInvoices,
    credit.creditInvoiceCount,
    credit.totalInvoices,
    credit.creditInvoices
  );

  const outstandingInvoices = firstValue(
    credit.outstandingCreditInvoices,
    credit.outstandingInvoices,
    credit.unpaidInvoices
  );

  const creditSales = firstValue(
    credit.totalCreditAmount,
    credit.creditSalesAmount,
    credit.totalCreditSales,
    credit.totalCreditSalesAmount,
    credit.creditSales
  );

  const creditCollected = firstValue(
    credit.confirmedPaid,
    credit.collectedAmount,
    credit.confirmedCreditCash,
    credit.confirmedCollections,
    credit.confirmedPaidAmount
  );

  const outstandingCredit = firstValue(
    credit.outstandingCredit,
    credit.outstandingCreditBalance,
    credit.outstandingBalance,
    credit.remainingBalance
  );

  // ========================================
  // LOADING AND ERROR STATES
  // ========================================

  if (loading && !report && !wholesaleSummary) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
        <Loader2
          size={21}
          className="animate-spin text-[#3654FF]"
        />
        Loading operational reports...
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
      >
        <AlertCircle
          size={20}
          className="shrink-0"
        />

        <div>
          <p className="font-bold">
            Unable to load operational reports
          </p>

          <p className="mt-1">
            {error}
          </p>
        </div>
      </div>
    );
  }

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section className="space-y-6">

      {/* ================================== */}
      {/* WHOLESALE DELIVERY PERFORMANCE */}
      {/* ================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">

        <SectionHeader
          icon={Truck}
          title="Wholesale Delivery Performance"
          description="Wholesale order activity attributed to the selected reporting period and authorized vehicle records."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <OperationCard
            label="Assigned Orders"
            value={count(assignedOrders)}
            icon={ClipboardList}
            tone="blue"
          />

          <OperationCard
            label="Delivered Orders"
            value={count(deliveredOrders)}
            icon={PackageCheck}
            tone="green"
          />

          <OperationCard
            label="Pending Deliveries"
            value={count(pendingOrders)}
            icon={Clock3}
            tone="amber"
          />

          <OperationCard
            label="Wholesale Sales"
            value={money(wholesaleRevenue)}
            icon={TrendingUp}
            tone="green"
          />

        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">

          <OperationCard
            label="Confirmed Wholesale Cash"
            value={money(
              firstValue(
                payments.wholesaleCash,
                payments.wholesaleCashCollected,
                wholesale.confirmedCash
              )
            )}
            icon={Wallet}
            tone="green"
            description="Actual confirmed wholesale cash collections."
          />

          <OperationCard
            label="Confirmed Direct Sales Cash"
            value={money(
              firstValue(
                payments.directCash,
                payments.directCashCollected
              )
            )}
            icon={Wallet}
            tone="blue"
            description="Cash collected against direct sales invoices."
          />

        </div>

        <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-4 text-xs leading-relaxed text-blue-800">

          <AlertCircle
            size={17}
            className="shrink-0"
          />

          <p>
            Wholesale sales and cash collections
            are reported separately. A cash
            collection does not create additional
            sales revenue. Historical wholesale
            attribution depends on the recorded
            vehicle assignment and sales sessions.
          </p>

        </div>

      </div>

      {/* ================================== */}
      {/* CREDIT PERFORMANCE */}
      {/* ================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">

        <SectionHeader
          icon={CreditCard}
          title="Credit Sales Performance"
          description="Current payment balances of direct credit invoices created during the selected reporting period."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

          <OperationCard
            label="Credit Invoices"
            value={count(creditInvoices)}
            icon={ClipboardList}
            tone="blue"
          />

          <OperationCard
            label="Outstanding Credit Invoices"
            value={count(outstandingInvoices)}
            icon={Clock3}
            tone="amber"
          />

          <OperationCard
            label="Credit Sales Value"
            value={money(creditSales)}
            icon={CreditCard}
            tone="purple"
          />

          <OperationCard
            label="Confirmed Credit Payments"
            value={money(creditCollected)}
            icon={CheckCircle2}
            tone="green"
          />

          <OperationCard
            label="Outstanding Credit"
            value={money(outstandingCredit)}
            icon={Wallet}
            tone="red"
          />

          <OperationCard
            label="Confirmed Non-Cash Collections"
            value={
              numeric(payments.confirmedBankTransfers) !== null &&
              numeric(payments.confirmedCheques) !== null
                ? money(
                    Number(payments.confirmedBankTransfers) +
                    Number(payments.confirmedCheques)
                  )
                : "Not available"
            }
            icon={Landmark}
            tone="purple"
            description="Confirmed direct bank transfers and cleared cheques during the reporting period."
          />

        </div>

        <p className="mt-5 text-xs leading-relaxed text-slate-500">
          Outstanding credit is not an additional
          sale or cash collection. It represents
          the amount that remains payable.
          Balances may change after subsequent
          confirmed payments.
        </p>

      </div>

      {/* ================================== */}
      {/* VEHICLE-WISE SALES PERFORMANCE */}
      {/* ================================== */}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">

        <SectionHeader
          icon={Truck}
          title="Vehicle-wise Sales Performance"
          description="Historical sales and confirmed payment collections for authorized vehicles."
        />

        <div className="overflow-x-auto rounded-xl border border-slate-200">

          <table className="w-full min-w-[1100px] text-left text-sm">

            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
              <tr>
                <th className="p-4">
                  Vehicle
                </th>

                <th className="p-4 text-right">
                  Invoices
                </th>

                <th className="p-4 text-right">
                  Deliveries
                </th>

                <th className="p-4 text-right">
                  Direct Sales
                </th>

                <th className="p-4 text-right">
                  Wholesale Sales
                </th>

                <th className="p-4 text-right">
                  Total Sales
                </th>

                <th className="p-4 text-right">
                  Cash Collected
                </th>

                <th className="p-4 text-right">
                  Bank Transfers
                </th>

                <th className="p-4 text-right">
                  Cheques
                </th>
              </tr>
            </thead>

            <tbody>

              {vehicles.map((vehicle, index) => (
                <tr
                  key={vehicle.vehicleId ?? `vehicle-${index}`}
                  className="border-t border-slate-100 hover:bg-slate-50"
                >

                  <td className="p-4">
                    <div className="flex items-center gap-2 font-bold text-[#17265B]">
                      <Truck
                        size={17}
                        className="text-[#3654FF]"
                      />

                      {vehicle.vehicleNumber ||
                        "Unspecified Vehicle"}
                    </div>
                  </td>

                  <td className="p-4 text-right">
                    {count(
                      firstValue(
                        vehicle.invoiceCount,
                        vehicle.totalInvoices,
                        vehicle.directInvoiceCount
                      )
                    )}
                  </td>

                  <td className="p-4 text-right">
                    {count(
                      vehicle.deliveredOrders
                    )}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right">
                    {money(vehicle.directSales)}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right">
                    {money(vehicle.wholesaleSales)}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right font-bold text-[#3654FF]">
                    {money(vehicle.totalSales)}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right font-semibold text-emerald-700">
                    {money(
                      firstValue(
                        vehicle.totalCash,
                        vehicle.cashCollected,
                        vehicle.confirmedCash
                      )
                    )}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right">
                    {money(
                      firstValue(
                        vehicle.bankTransfers,
                        vehicle.confirmedBankTransfers
                      )
                    )}
                  </td>

                  <td className="whitespace-nowrap p-4 text-right">
                    {money(
                      firstValue(
                        vehicle.cheques,
                        vehicle.confirmedCheques
                      )
                    )}
                  </td>

                </tr>
              ))}

              {vehicles.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="p-8 text-center text-slate-500"
                  >
                    No vehicle report records were
                    returned for this selection.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

        <p className="mt-4 text-xs text-slate-500">
          Sales are gross recorded sales before
          any separately recorded return adjustments.
          Historical inventory balances are not
          included in this report.
        </p>

      </div>

    </section>
  );
}