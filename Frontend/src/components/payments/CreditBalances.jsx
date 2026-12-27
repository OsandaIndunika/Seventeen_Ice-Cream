import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Wallet,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  CreditCard,
} from "lucide-react";

import {
  salesVehicleApi,
} from "../../services/salesVehicleApi";

// =====================================================
// CONFIGURATION
// =====================================================

const REFRESH_INTERVAL = 15000;

const EMPTY_ORDERS = [];

// =====================================================
// NUMBER VALIDATION
//
// Missing financial values remain unavailable.
//
// Do not convert missing values into zero.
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

  const amount = Number(value);

  return Number.isFinite(amount)
    ? amount
    : null;
}

// =====================================================
// CURRENCY FORMATTING
//
// Existing LKR currency formatting preserved.
//
// All financial amounts are obtained
// from Spring Boot.
// =====================================================

const money = (value) => {
  const amount = numberValue(value);

  if (amount === null) {
    return "Not available";
  }

  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

// =====================================================
// NORMALIZE PAYMENT METHOD
// =====================================================

function normalizeMethod(value) {
  const method = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (
    method === "BANK" ||
    method === "BANK_TRANSFER"
  ) {
    return "BANK_TRANSFER";
  }

  if (method === "CHECK") {
    return "CHEQUE";
  }

  return method;
}

// =====================================================
// NORMALIZE DELIVERY / PAYMENT STATUS
// =====================================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// VALIDATE WHOLESALE ORDER ID
//
// Supports:
//
// order.orderId
// order.id
// order.wholesaleOrderId
// =====================================================

function orderIdOf(order) {
  const value =
    order?.orderId ??
    order?.id ??
    order?.wholesaleOrderId;

  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  const raw = String(value).trim();

  if (!/^\d+$/.test(raw)) {
    return null;
  }

  const id = Number(raw);

  if (
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    return null;
  }

  return id;
}

// =====================================================
// CHECK DELIVERED CREDIT ORDER
//
// Existing requirement preserved:
//
// 1. Payment method must be CREDIT.
// 2. Delivery status must be DELIVERED.
//
// Cash, bank transfer and cheque orders
// are excluded from credit balances.
// =====================================================

function isDeliveredCreditOrder(order) {
  if (
    !order ||
    typeof order !== "object"
  ) {
    return false;
  }

  const method = normalizeMethod(
    order.paymentMethod ??
    order.checkoutMethod
  );

  const deliveryStatus =
    normalizeStatus(
      order.deliveryStatus ??
      order.status ??
      order.orderStatus
    );

  return (
    method === "CREDIT" &&
    deliveryStatus === "DELIVERED"
  );
}

// =====================================================
// VALIDATE PAYMENT SUMMARY
//
// Existing backend fields:
//
// orderId
// checkoutMethod
// orderTotal
// confirmedPaid
// remainingBalance
// plannedCash
// requestedCredit
// paymentStatus
// receipts
//
// No independent financial calculations.
// =====================================================

function validateSummary(
  summary,
  orderId
) {
  if (
    !summary ||
    typeof summary !== "object" ||
    Array.isArray(summary)
  ) {
    throw new Error(
      "Invalid payment summary returned by Spring Boot."
    );
  }

  if (
    summary.orderId != null &&
    String(summary.orderId) !==
      String(orderId)
  ) {
    throw new Error(
      "Payment information belongs to another order."
    );
  }

  const method =
    normalizeMethod(
      summary.checkoutMethod ??
      summary.paymentMethod
    );

  if (method !== "CREDIT") {
    throw new Error(
      "The backend did not confirm this as a credit order."
    );
  }

  if (
    summary.deliveryStatus != null &&
    normalizeStatus(
      summary.deliveryStatus
    ) !== "DELIVERED"
  ) {
    throw new Error(
      "This wholesale order has not been delivered."
    );
  }

  const total = numberValue(
    summary.orderTotal
  );

  const paid = numberValue(
    summary.confirmedPaid
  );

  const remaining = numberValue(
    summary.remainingBalance
  );

  if (
    total === null ||
    total <= 0 ||
    paid === null ||
    paid < 0 ||
    remaining === null ||
    remaining < 0
  ) {
    throw new Error(
      "Verified credit balance information is unavailable."
    );
  }

  return summary;
}

// =====================================================
// PAYMENT STATUS DETAILS
//
// Status is based on actual backend values.
//
// Historical overpayments remain visible.
// =====================================================

function getPaymentStatusDetails(item) {
  if (item.loadError) {
    return {
      label: "Unavailable",

      className:
        "bg-slate-100 text-slate-600",
    };
  }

  const status = normalizeStatus(
    item.paymentStatus
  );

  const remaining = numberValue(
    item.remainingBalance
  );

  const paid = numberValue(
    item.confirmedPaid
  );

  if (status === "OVERPAID") {
    return {
      label: "Overpaid",

      className:
        "bg-red-100 text-red-700",
    };
  }

  if (
    remaining !== null &&
    remaining === 0
  ) {
    return {
      label: "Fully Paid",

      className:
        "bg-emerald-100 text-emerald-700",
    };
  }

  if (
    paid !== null &&
    paid > 0 &&
    remaining !== null &&
    remaining > 0
  ) {
    return {
      label: "Partially Paid",

      className:
        "bg-amber-100 text-amber-700",
    };
  }

  if (
    remaining !== null &&
    remaining > 0
  ) {
    return {
      label: "Outstanding Credit",

      className:
        "bg-rose-100 text-rose-700",
    };
  }

  return {
    label:
      status.replaceAll("_", " ") ||
      "Unavailable",

    className:
      "bg-slate-100 text-slate-600",
  };
}

// =====================================================
// CREDIT BALANCE CARD
//
// Displays actual financial values.
//
// This component is read-only.
//
// Payment recording remains in
// WholesalePaymentPanel.jsx.
// =====================================================

function CreditBalanceCard({ item }) {
  const statusDetails =
    getPaymentStatusDetails(item);

  const remaining =
    numberValue(item.remainingBalance);

  const plannedCash =
    numberValue(item.plannedCash);

  const requestedCredit =
    numberValue(item.requestedCredit);

  const overpaid =
    normalizeStatus(
      item.paymentStatus
    ) === "OVERPAID";

  const fullyPaid =
    !item.loadError &&
    !overpaid &&
    remaining !== null &&
    remaining === 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">

      {/* ========================================
          ORDER HEADER
      ======================================== */}

      <div className="flex flex-wrap items-start justify-between gap-3">

        <div>
          <h3 className="font-bold text-[#17265B]">
            Order #{item.orderId}
          </h3>

          <p className="mt-1 text-sm text-slate-600">
            {item.shopName ||
              "Shop name unavailable"}
          </p>

          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#3654FF]">
            <CreditCard size={13} />

            Credit Order
          </span>
        </div>

        <span
          className={
            "rounded-full px-3 py-1 " +
            "text-xs font-semibold " +
            statusDetails.className
          }
        >
          {statusDetails.label}
        </span>

      </div>

      {/* ========================================
          INDIVIDUAL PAYMENT SUMMARY ERROR
      ======================================== */}

      {item.loadError ? (

        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-red-100 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={17}
            className="mt-0.5 shrink-0"
          />

          <div>
            <p className="font-semibold">
              Credit information unavailable
            </p>

            <p className="mt-1 text-xs">
              {item.loadError}
            </p>

            <p className="mt-2 text-xs">
              Refresh payment details to
              retrieve the actual balance.
            </p>
          </div>
        </div>

      ) : (

        <>

          {/* ====================================
              ACTUAL PAYMENT DETAILS
          ==================================== */}

          <div className="mt-4 space-y-3 text-sm">

            {/* ORDER TOTAL */}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">

              <span className="text-slate-600">
                Order Total
              </span>

              <strong className="text-[#17265B]">
                {money(item.orderTotal)}
              </strong>

            </div>

            {/* CONFIRMED PAID */}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-emerald-50 p-3">

              <span className="text-emerald-700">
                Confirmed Paid
              </span>

              <strong className="text-emerald-800">
                {money(item.confirmedPaid)}
              </strong>

            </div>

            {/* REMAINING CREDIT BALANCE */}

            <div
              className={
                "flex flex-wrap items-center " +
                "justify-between gap-3 " +
                "rounded-lg p-3 " +
                (
                  fullyPaid
                    ? "bg-emerald-50"
                    : "bg-rose-50"
                )
              }
            >

              <span
                className={
                  fullyPaid
                    ? "font-semibold text-emerald-700"
                    : "font-semibold text-rose-700"
                }
              >
                Remaining Credit Balance
              </span>

              <strong
                className={
                  fullyPaid
                    ? "text-emerald-800"
                    : "text-rose-700"
                }
              >
                {money(item.remainingBalance)}
              </strong>

            </div>

          </div>

          {/* ====================================
              ORIGINAL CREDIT INFORMATION

              Planned cash is not treated
              as confirmed paid.
          ==================================== */}

          {(
            plannedCash !== null ||
            requestedCredit !== null
          ) && (

            <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-4">

              <h4 className="text-xs font-bold text-slate-700">
                Original Credit Arrangement
              </h4>

              <div className="mt-3 space-y-3 text-sm">

                {plannedCash !== null && (

                  <div className="flex flex-wrap justify-between gap-2">

                    <span className="text-slate-500">
                      Planned Cash
                    </span>

                    <strong className="text-slate-800">
                      {money(plannedCash)}
                    </strong>

                  </div>

                )}

                {requestedCredit !== null && (

                  <div className="flex flex-wrap justify-between gap-2">

                    <span className="text-slate-500">
                      Originally Requested Credit
                    </span>

                    <strong className="text-slate-800">
                      {money(requestedCredit)}
                    </strong>

                  </div>

                )}

              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Planned cash is not counted
                as paid until the Sales Manager
                records the actual cash received.
              </p>

            </div>

          )}

          {/* ====================================
              OVERPAYMENT INFORMATION
          ==================================== */}

          {overpaid && (

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">

              <AlertCircle
                size={18}
                className="mt-0.5 shrink-0"
              />

              <p>
                An overpayment has been recorded.
                Contact Admin before collecting
                another payment for this order.
              </p>

            </div>

          )}

          {/* ====================================
              FULLY PAID CREDIT ORDER
          ==================================== */}

          {fullyPaid && (

            <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">

              <CheckCircle2 size={18} />

              This credit order is fully paid.

            </div>

          )}

          {/* ====================================
              OUTSTANDING CREDIT INFORMATION
          ==================================== */}

          {!fullyPaid &&
            !overpaid &&
            remaining !== null &&
            remaining > 0 && (

              <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-3">

                <p className="text-xs font-semibold text-amber-800">
                  Partial Cash Collection Permitted
                </p>

                <p className="mt-1 text-xs leading-relaxed text-amber-700">
                  Partial or full cash payments
                  may be recorded through the
                  existing wholesale payment panel.

                  Record only the cash actually
                  received from the customer.
                </p>

              </div>

            )}

        </>

      )}

    </div>
  );
}

// =====================================================
// MAIN CREDIT BALANCES COMPONENT
//
// Existing component name:
//
// CreditBalances
//
// Existing prop:
//
// orders
//
// Existing parent component usage retained.
// =====================================================

export default function CreditBalances({
  orders,
}) {
  // ========================================
  // COMPONENT STATE
  // ========================================

  const [balances, setBalances] =
    useState([]);

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [refreshVersion, setRefreshVersion] =
    useState(0);

  const [loadedRequestKey, setLoadedRequestKey] =
    useState(null);

  // ========================================
  // VALIDATE INCOMING ORDER LIST
  // ========================================

  const safeOrders = Array.isArray(orders)
    ? orders
    : EMPTY_ORDERS;

  // ========================================
  // FILTER DELIVERED CREDIT ORDERS
  //
  // Existing credit order filter retained.
  //
  // Duplicate order IDs are removed to
  // prevent duplicate balance cards and
  // unnecessary payment API requests.
  // ========================================

  const creditOrders = useMemo(() => {
    const result = [];

    const seenIds = new Set();

    for (const order of safeOrders) {
      if (!isDeliveredCreditOrder(order)) {
        continue;
      }

      const orderId =
        orderIdOf(order);

      if (
        orderId === null ||
        seenIds.has(orderId)
      ) {
        continue;
      }

      seenIds.add(orderId);

      result.push({
        orderId,

        shopName:
          order.shopName ??
          order.customerShopName ??
          "",
      });
    }

    return result;

  }, [safeOrders]);

  // ========================================
  // STABLE REQUEST KEY
  //
  // Parent dashboard may refresh its
  // orders frequently.
  //
  // Avoid unnecessary requests when the
  // actual credit order list has not changed.
  // ========================================

  const requestKey =
    JSON.stringify(creditOrders);

  // ========================================
  // LOAD ACTUAL CREDIT BALANCES
  //
  // Existing API:
  //
  // salesVehicleApi.getPaymentSummary(orderId)
  //
  // GET /api/sales/payments/orders/{orderId}
  //
  // Each order is loaded independently.
  //
  // A failed request for one order will
  // not hide all other credit balances.
  //
  // Supports AbortController through the
  // updated salesVehicleApi.js.
  // ========================================

  useEffect(() => {
    let active = true;

    let running = false;

    let controller = null;

    const currentOrders =
      JSON.parse(requestKey);

    // ======================================
    // NO DELIVERED CREDIT ORDERS
    // ======================================

    if (currentOrders.length === 0) {
      setBalances([]);

      setError("");

      setLoading(false);

      setRefreshing(false);

      setLoadedRequestKey(requestKey);

      return undefined;
    }

    // ======================================
    // LOAD PAYMENT SUMMARIES
    // ======================================

    async function load({
      background = false,
    } = {}) {
      if (!active || running) {
        return;
      }

      running = true;

      controller = new AbortController();

      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const result =
          await Promise.allSettled(

            currentOrders.map(
              async (order) => {

                const response =
                  await salesVehicleApi.getPaymentSummary(
                    order.orderId,

                    {
                      signal: controller.signal,
                    }
                  );

                const summary =
                  validateSummary(
                    response,

                    order.orderId
                  );

                // Preserve actual backend
                // financial information.
                //
                // Do not calculate:
                //
                // orderTotal - confirmedPaid
                //
                // remainingBalance is supplied
                // directly by Spring Boot.

                return {
                  ...order,

                  ...summary,

                  orderId: order.orderId,

                  shopName:
                    summary.shopName ??
                    order.shopName,

                  loadError: "",
                };
              }
            )
          );

        if (
          !active ||
          controller.signal.aborted
        ) {
          return;
        }

        // ==================================
        // HANDLE AUTHORIZATION FAILURE
        //
        // Do not retain private financial
        // information when login expires
        // or access is denied.
        // ==================================

        const unauthorized =
          result.find(
            (entry) =>
              entry.status === "rejected" &&
              (
                entry.reason?.status === 401 ||
                entry.reason?.status === 403
              )
          );

        if (unauthorized) {
          setBalances([]);

          setError(
            unauthorized.reason?.message ||
            "You are not authorized to access these credit balances."
          );

          setLoadedRequestKey(
            requestKey
          );

          return;
        }

        // ==================================
        // PRESERVE SUCCESSFUL RESPONSES
        //
        // Failed orders remain visible
        // with unavailable financial values.
        // ==================================

        const loadedBalances =
          result.map((entry, index) => {

            if (
              entry.status === "fulfilled"
            ) {
              return entry.value;
            }

            return {
              ...currentOrders[index],

              orderTotal: null,

              confirmedPaid: null,

              remainingBalance: null,

              plannedCash: null,

              requestedCredit: null,

              paymentStatus: "UNAVAILABLE",

              loadError:
                entry.reason?.message ||
                "Unable to load payment information.",
            };
          });

        const failedCount =
          loadedBalances.filter(
            (item) =>
              Boolean(item.loadError)
          ).length;

        setBalances(loadedBalances);

        setLoadedRequestKey(
          requestKey
        );

        if (failedCount > 0) {
          setError(
            `Payment information could not be loaded ` +
            `for ${failedCount} credit order(s). ` +
            `Refresh to retrieve the latest balances.`
          );
        } else {
          setError("");
        }

      } catch (err) {

        if (
          active &&
          err?.name !== "AbortError"
        ) {
          setBalances([]);

          setLoadedRequestKey(
            requestKey
          );

          setError(
            err?.message ||
            "Unable to load credit balances."
          );
        }

      } finally {

        running = false;

        if (active) {
          setLoading(false);

          setRefreshing(false);
        }

      }
    }

    // ======================================
    // INITIAL LOAD
    // ======================================

    void load();

    // ======================================
    // AUTOMATIC REFRESH
    //
    // Updates actual credit balances
    // after confirmed cash collections.
    //
    // Only refresh while the browser
    // tab is visible.
    // ======================================

    const timer = window.setInterval(
      () => {

        if (
          document.visibilityState !== "visible"
        ) {
          return;
        }

        void load({
          background: true,
        });

      },

      REFRESH_INTERVAL
    );

    // ======================================
    // REFRESH WHEN TAB BECOMES VISIBLE
    // ======================================

    function handleVisibilityChange() {
      if (
        document.visibilityState === "visible"
      ) {
        void load({
          background: true,
        });
      }
    }

    document.addEventListener(
      "visibilitychange",

      handleVisibilityChange
    );

    // ======================================
    // CLEANUP
    //
    // Prevent outdated requests from
    // overwriting current order information.
    // ======================================

    return () => {
      active = false;

      controller?.abort();

      window.clearInterval(timer);

      document.removeEventListener(
        "visibilitychange",

        handleVisibilityChange
      );
    };

  }, [
    requestKey,
    refreshVersion,
  ]);

  // ========================================
  // CURRENT BALANCES
  //
  // Prevent displaying previous vehicle
  // or order balances while a new list
  // is being loaded.
  // ========================================

  const currentBalances =
    loadedRequestKey === requestKey
      ? balances
      : [];

  const isInitialLoading =
    creditOrders.length > 0 &&
    (
      loading ||
      loadedRequestKey !== requestKey
    );

  // ========================================
  // MANUAL REFRESH
  // ========================================

  function handleRefresh() {
    if (
      loading ||
      refreshing ||
      creditOrders.length === 0
    ) {
      return;
    }

    setRefreshVersion(
      (version) => version + 1
    );
  }

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section
      aria-busy={
        isInitialLoading ||
        refreshing
      }
    >

      {/* ====================================
          HEADER
      ==================================== */}

      <div className="flex flex-wrap items-start justify-between gap-4">

        <div>

          <div className="flex items-center gap-2">

            <Wallet
              size={25}
              className="text-[#3654FF]"
            />

            <h2 className="text-2xl font-bold text-[#17265B]">
              Credit Balances
            </h2>

          </div>

          <p className="mt-2 text-sm text-slate-500">
            Remaining amounts from delivered
            wholesale credit orders.
          </p>

        </div>

        {/* MANUAL REFRESH */}

        <button
          type="button"
          onClick={handleRefresh}
          disabled={
            loading ||
            refreshing ||
            creditOrders.length === 0
          }
          className="
            inline-flex items-center gap-2
            rounded-lg border border-slate-200
            bg-white px-4 py-2
            text-sm font-semibold text-[#3654FF]
            transition hover:bg-blue-50
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >

          <RefreshCw
            size={16}
            className={
              loading || refreshing
                ? "animate-spin"
                : ""
            }
          />

          {loading || refreshing
            ? "Refreshing..."
            : "Refresh Balances"}

        </button>

      </div>

      {/* ====================================
          CREDIT PAYMENT REQUIREMENT
      ==================================== */}

      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">

        <div className="flex items-start gap-3">

          <CreditCard
            size={20}
            className="mt-0.5 shrink-0 text-[#3654FF]"
          />

          <div>

            <p className="text-sm font-bold text-[#17265B]">
              Wholesale Credit Payments
            </p>

            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Partial payments are permitted
              only for wholesale credit orders.

              Cash, bank transfer and cheque
              orders require full outstanding
              payment using their selected
              payment method.
            </p>

            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              The amounts displayed below are
              obtained directly from confirmed
              backend payment records.
            </p>

          </div>

        </div>

      </div>

      {/* ====================================
          API ERROR
      ==================================== */}

      {error &&
        loadedRequestKey === requestKey && (

          <div
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700"
          >

            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
            />

            <div>

              <p>
                {error}
              </p>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={
                  loading ||
                  refreshing
                }
                className="mt-2 text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
              >
                Try Again
              </button>

            </div>

          </div>

        )}

      {/* ====================================
          LOADING STATE
      ==================================== */}

      {isInitialLoading &&
        currentBalances.length === 0 && (

          <div
            role="status"
            className="mt-6 flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500"
          >

            <Loader2
              size={20}
              className="animate-spin text-[#3654FF]"
            />

            Loading credit balances...

          </div>

        )}

      {/* ====================================
          CREDIT BALANCE LIST
      ==================================== */}

      {currentBalances.length > 0 && (

        <div className="mt-6">

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

            <p className="text-sm font-semibold text-slate-700">

              {currentBalances.length}
              {" "}credit order(s)

            </p>

            <p className="text-xs text-slate-400">
              Automatically refreshes every
              15 seconds while visible
            </p>

          </div>

          <div className="space-y-4">

            {currentBalances.map((item) => (

              <CreditBalanceCard
                key={item.orderId}

                item={item}
              />

            ))}

          </div>

        </div>

      )}

      {/* ====================================
          NO DELIVERED CREDIT ORDERS
      ==================================== */}

      {!isInitialLoading &&
        !error &&
        creditOrders.length === 0 && (

          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center">

            <Wallet
              size={35}
              className="mx-auto text-slate-300"
            />

            <p className="mt-3 text-sm font-semibold text-slate-600">
              No delivered credit orders found.
            </p>

            <p className="mt-2 text-xs text-slate-400">
              Credit orders will appear here
              after delivery has been completed.
            </p>

          </div>

        )}

      {/* ====================================
          PAYMENT COLLECTION INFORMATION
      ==================================== */}

      {currentBalances.length > 0 && (

        <p className="mt-5 text-xs leading-relaxed text-slate-500">
          To record a credit payment, open
          the corresponding wholesale order
          and use its existing payment panel.

          Confirmed cash collections update
          the outstanding credit balance,
          wholesale invoices and Today's Cash
          through the backend.
        </p>

      )}

    </section>
  );
}