import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Landmark,
  Loader2,
  Upload,
  RefreshCw,
  X,
  Wallet,
  CreditCard,
  Lock,
} from "lucide-react";

import {
  getMyOrderPayment,
  uploadMyBankSlip,
} from "../services/wholesalePaymentApi";

// =====================================================
// CONFIGURATION
// =====================================================

const MAX_FILE_SIZE = 5_000_000;

const PAYMENT_REFRESH_INTERVAL = 15000;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

const TIME_ZONE = "Asia/Colombo";

// =====================================================
// NUMBER HELPERS
//
// Missing financial values must not be
// incorrectly converted into zero.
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
// =====================================================

function money(value) {
  const amount = numberValue(value);

  if (amount === null) {
    return "Not available";
  }

  return `LKR ${amount.toLocaleString(
    "en-LK",
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  )}`;
}

// =====================================================
// MONEY VALIDATION
//
// Compare integer cents to avoid floating
// point comparison issues.
//
// No invoice balance calculation.
// =====================================================

function toCents(value) {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  const text = String(value).trim();

  if (
    !/^\d+(\.\d{1,2})?$/.test(text)
  ) {
    return null;
  }

  const amount = Number(text);

  if (
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    return null;
  }

  const cents =
    Math.round(amount * 100);

  if (!Number.isSafeInteger(cents)) {
    return null;
  }

  return cents;
}

// =====================================================
// VALIDATE FULL OUTSTANDING AMOUNT
// =====================================================

function validOutstandingAmount(value) {
  const cents = toCents(value);

  return (
    cents !== null &&
    cents > 0
  );
}

// =====================================================
// FORMAT REQUIRED PAYMENT AMOUNT
//
// Cash, bank transfer and cheque payments
// require the full outstanding amount.
//
// The amount comes directly from Spring Boot.
// =====================================================

function requiredAmount(value) {
  const cents = toCents(value);

  if (
    cents === null ||
    cents <= 0
  ) {
    return "";
  }

  return (cents / 100).toFixed(2);
}

// =====================================================
// NORMALIZE PAYMENT METHOD
// =====================================================

function normalizePaymentMethod(value) {
  const method = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  switch (method) {
    case "BANK":
    case "BANK_TRANSFER":
      return "BANK_TRANSFER";

    case "CASH":
      return "CASH";

    case "CREDIT":
      return "CREDIT";

    case "CHECK":
    case "CHEQUE":
      return "CHEQUE";

    default:
      return method;
  }
}

// =====================================================
// PAYMENT METHOD LABEL
// =====================================================

function paymentMethodLabel(value) {
  switch (normalizePaymentMethod(value)) {
    case "CASH":
      return "Cash";

    case "BANK_TRANSFER":
      return "Bank Transfer";

    case "CHEQUE":
      return "Cheque";

    case "CREDIT":
      return "Credit";

    case "CONFIRM":
      return "Confirm with Wholesale Team";

    default:
      return (
        String(value ?? "")
          .replaceAll("_", " ")
          .trim() ||
        "Not specified"
      );
  }
}

// =====================================================
// NORMALIZE PAYMENT AND DELIVERY STATUS
// =====================================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// PAYMENT STATUS LABEL
// =====================================================

function paymentStatusLabel(value) {
  switch (normalizeStatus(value)) {
    case "PAID":
      return "PAID";

    case "PARTIALLY_PAID":
      return "PARTIALLY PAID";

    case "PENDING_REVIEW":
      return "AWAITING ADMIN APPROVAL";

    case "APPROVED":
      return "APPROVED — AWAITING CONFIRMATION";

    case "CONFIRMED":
      return "CONFIRMED";

    case "OVERPAID":
      return "OVERPAID";

    case "REJECTED":
      return "REJECTED";

    case "PENDING":
      return "PENDING";

    case "UNVERIFIED":
      return "UNVERIFIED";

    default:
      return (
        normalizeStatus(value)
          .replaceAll("_", " ") ||
        "UNAVAILABLE"
      );
  }
}

// =====================================================
// CHECK BANK TRANSFER RECEIPT
// =====================================================

function isBankReceipt(receipt) {
  return (
    normalizePaymentMethod(
      receipt?.method ??
      receipt?.paymentMethod
    ) === "BANK_TRANSFER"
  );
}

// =====================================================
// CHECK CHEQUE RECEIPT
// =====================================================

function isChequeReceipt(receipt) {
  return (
    normalizePaymentMethod(
      receipt?.method ??
      receipt?.paymentMethod
    ) === "CHEQUE"
  );
}

// =====================================================
// CHECK CONFIRMED PAYMENT RECORD
//
// Only CONFIRMED payment records are
// authoritative for confirmed amounts.
//
// Actual financial totals still come
// directly from the backend summary.
// =====================================================

function isConfirmedReceipt(receipt) {
  return (
    normalizeStatus(
      receipt?.status
    ) === "CONFIRMED"
  );
}

// =====================================================
// BANK PAYMENT APPROVAL STATUS
// =====================================================

function isApprovedBankReceipt(receipt) {
  return (
    isBankReceipt(receipt) &&
    isConfirmedReceipt(receipt)
  );
}

// =====================================================
// CHECK PENDING BANK SLIP
//
// Prevent duplicate submissions while
// the existing payment awaits review
// or final confirmation.
// =====================================================

function hasPendingBankSlip(summary) {
  const receipts = Array.isArray(
    summary?.receipts
  )
    ? summary.receipts
    : [];

  return receipts.some(
    (receipt) =>
      isBankReceipt(receipt) &&
      [
        "PENDING_REVIEW",
        "PENDING",
        "APPROVED",
        "VERIFIED",
      ].includes(
        normalizeStatus(receipt.status)
      )
  );
}

// =====================================================
// CHECK PENDING CHEQUE
//
// Approved cheques are not treated
// as confirmed until clearance.
// =====================================================

function hasPendingCheque(summary) {
  const receipts = Array.isArray(
    summary?.receipts
  )
    ? summary.receipts
    : [];

  return receipts.some(
    (receipt) =>
      isChequeReceipt(receipt) &&
      [
        "PENDING",
        "PENDING_REVIEW",
        "APPROVED",
        "VERIFIED",
      ].includes(
        normalizeStatus(receipt.status)
      )
  );
}

// =====================================================
// BANK PAYMENT STATUS DISPLAY
// =====================================================

function getBankStatusDetails(status) {
  const value = normalizeStatus(status);

  switch (value) {
    case "CONFIRMED":
      return {
        label: "Payment Approved by Admin",

        className:
          "bg-green-100 text-green-700",
      };

    case "VERIFIED":
      return {
        label:
          "Verified — Awaiting Final Confirmation",

        className:
          "bg-amber-100 text-amber-700",
      };

    case "APPROVED":
      return {
        label:
          "Approved — Awaiting Final Confirmation",

        className:
          "bg-amber-100 text-amber-700",
      };

    case "PENDING_REVIEW":
    case "PENDING":
      return {
        label: "Awaiting Admin Approval",

        className:
          "bg-amber-100 text-amber-700",
      };

    case "REJECTED":
      return {
        label: "Bank Slip Rejected by Admin",

        className:
          "bg-red-100 text-red-700",
      };

    default:
      return {
        label:
          value.replaceAll("_", " ") ||
          "Payment Not Confirmed",

        className:
          "bg-slate-100 text-slate-600",
      };
  }
}

// =====================================================
// CHEQUE PAYMENT STATUS DISPLAY
// =====================================================

function getChequeStatusDetails(status) {
  const value =
    normalizeStatus(status);

  switch (value) {
    case "CONFIRMED":
      return {
        label: "Cheque Clearance Confirmed",

        className:
          "bg-green-100 text-green-700",
      };

    case "APPROVED":
    case "VERIFIED":
      return {
        label:
          "Cheque Approved — Awaiting Clearance",

        className:
          "bg-amber-100 text-amber-700",
      };

    case "PENDING":
    case "PENDING_REVIEW":
      return {
        label: "Awaiting Admin Review",

        className:
          "bg-amber-100 text-amber-700",
      };

    case "REJECTED":
      return {
        label: "Cheque Rejected",

        className:
          "bg-red-100 text-red-700",
      };

    default:
      return {
        label:
          value.replaceAll("_", " ") ||
          "Payment Not Confirmed",

        className:
          "bg-slate-100 text-slate-600",
      };
  }
}

// =====================================================
// FORMAT PAYMENT DATE
//
// Original saved timestamp preserved.
//
// Asia/Colombo business timezone.
// =====================================================

function formatPaymentDate(value) {
  if (!value) {
    return "";
  }

  let dateValue = value;

  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(
      value
    )
  ) {
    dateValue = `${value}+05:30`;
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-LK", {
    timeZone: TIME_ZONE,

    year: "numeric",

    month: "short",

    day: "numeric",

    hour: "2-digit",

    minute: "2-digit",
  });
}

// =====================================================
// BANK SLIP FILE VALIDATION
//
// Supported formats:
// JPG, JPEG, PNG and PDF.
//
// Maximum size: 5 MB.
//
// Actual file content validation remains
// the responsibility of Spring Boot.
// =====================================================

function validateBankSlip(file) {
  if (!file) {
    return "Please select a bank transfer slip.";
  }

  if (file.size <= 0) {
    return "The selected bank slip file is empty.";
  }

  if (file.size > MAX_FILE_SIZE) {
    return "Maximum file size is 5 MB.";
  }

  const type = String(
    file.type || ""
  ).toLowerCase();

  const validExtension =
    /\.(jpg|jpeg|png|pdf)$/i.test(
      file.name || ""
    );

  if (
    !validExtension ||
    (
      type &&
      !ALLOWED_FILE_TYPES.includes(type)
    )
  ) {
    return (
      "Only JPG, JPEG, PNG or PDF " +
      "files are supported."
    );
  }

  return "";
}

// =====================================================
// VALIDATE PAYMENT SUMMARY
//
// Expected existing backend fields:
//
// orderId
// checkoutMethod
// orderTotal
// confirmedPaid
// remainingBalance
// paymentStatus
// plannedCash
// requestedCredit
// receipts
//
// No frontend financial calculations.
// =====================================================

function validatePaymentSummary(
  data,
  orderId
) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      "Invalid payment summary returned by Spring Boot."
    );
  }

  if (
    data.orderId != null &&
    String(data.orderId) !==
      String(orderId)
  ) {
    throw new Error(
      "The server returned payment information " +
      "for another wholesale order."
    );
  }

  if (!Array.isArray(data.receipts)) {
    throw new Error(
      "Payment receipt information is unavailable."
    );
  }

  return data;
}

// =====================================================
// PAYMENT REQUIREMENTS
//
// Read-only information for customers.
//
// Actual cash and cheque collections remain
// the responsibility of the Sales Manager.
//
// Bank transfer verification belongs to Admin.
// =====================================================

function PaymentRequirements({
  method,
  summary,
  remaining,
  delivered,
  fullyPaid,
}) {
  if (fullyPaid) {
    return null;
  }

  // ========================================
  // CASH PAYMENT
  // ========================================

  if (method === "CASH") {
    return (
      <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-2 font-semibold text-green-800">
          <Wallet size={19} />

          Full Cash Payment Required
        </div>

        <p className="mt-2 text-sm leading-6 text-green-700">
          This order was placed using the cash
          payment method. The full outstanding
          amount must be paid in cash to the
          authorized Sales Manager.
        </p>

        <p className="mt-2 text-sm text-green-700">
          Partial payments are not permitted
          for cash orders.
        </p>

        <div className="mt-4 rounded-lg bg-white p-3">
          <p className="text-xs text-slate-500">
            Required Cash Payment
          </p>

          <p className="mt-1 text-lg font-bold text-green-800">
            {money(remaining)}
          </p>
        </div>

        {!delivered && (
          <p className="mt-3 text-xs text-green-700">
            Payment collection becomes available
            after delivery.
          </p>
        )}

        <p className="mt-3 text-xs text-green-700">
          The payment is recorded by the Sales
          Manager after receiving the actual cash.
        </p>
      </div>
    );
  }

  // ========================================
  // CHEQUE PAYMENT
  // ========================================

  if (method === "CHEQUE") {
    return (
      <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
        <div className="flex items-center gap-2 font-semibold text-[#17265B]">
          <FileText size={19} />

          Full Cheque Payment Required
        </div>

        <p className="mt-2 text-sm leading-6 text-slate-700">
          The cheque must cover the entire
          outstanding order balance.
          Partial cheque payments are not
          permitted.
        </p>

        <div className="mt-4 rounded-lg bg-white p-3">
          <p className="text-xs text-slate-500">
            Required Cheque Amount
          </p>

          <p className="mt-1 text-lg font-bold text-[#17265B]">
            {money(remaining)}
          </p>
        </div>

        {!delivered && (
          <p className="mt-3 text-xs text-slate-600">
            Cheque collection becomes available
            after delivery.
          </p>
        )}

        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          Hand over the cheque to the authorized
          Sales Manager. Payment is confirmed
          only after Admin review and confirmation
          of cheque clearance.
        </p>
      </div>
    );
  }

  // ========================================
  // CREDIT PAYMENT
  // ========================================

  if (method === "CREDIT") {
    const plannedCash = numberValue(
      summary?.plannedCash
    );

    const requestedCredit = numberValue(
      summary?.requestedCredit
    );

    return (
      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <CreditCard size={19} />

          Credit Payment
        </div>

        <p className="mt-2 text-sm leading-6 text-amber-800">
          Partial cash payments may be made
          to the authorized Sales Manager.
          The unpaid amount remains recorded
          as outstanding credit.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {plannedCash !== null && (
            <div className="rounded-lg bg-white p-3">
              <p className="text-xs text-slate-500">
                Planned Cash Payment
              </p>

              <p className="mt-1 font-bold text-slate-800">
                {money(plannedCash)}
              </p>
            </div>
          )}

          {requestedCredit !== null && (
            <div className="rounded-lg bg-white p-3">
              <p className="text-xs text-slate-500">
                Originally Requested Credit
              </p>

              <p className="mt-1 font-bold text-slate-800">
                {money(requestedCredit)}
              </p>
            </div>
          )}

          <div className="rounded-lg bg-white p-3 sm:col-span-2">
            <p className="text-xs text-slate-500">
              Current Outstanding Credit
            </p>

            <p className="mt-1 text-lg font-bold text-amber-800">
              {money(remaining)}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-amber-700">
          Planned cash is not counted as paid
          until the Sales Manager records the
          actual cash received.
        </p>
      </div>
    );
  }

  return null;
}

// =====================================================
// PAYMENT HISTORY
//
// Displays actual saved payment records.
//
// Supports:
// - Cash receipts.
// - Credit cash collections.
// - Bank transfer approval.
// - Cheque approval and clearance.
// - Rejection reasons.
//
// Does not calculate financial balances.
// =====================================================

function PaymentHistory({
  receipts,
}) {
  if (!Array.isArray(receipts)) {
    return null;
  }

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-bold text-[#17265B]">
          Payment History
        </h4>

        <span className="text-xs text-slate-500">
          {receipts.length} record(s)
        </span>
      </div>

      {receipts.length === 0 ? (
        <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
          No payment records are currently
          available for this order.
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {receipts.map((receipt, index) => {
            const bankReceipt =
              isBankReceipt(receipt);

            const chequeReceipt =
              isChequeReceipt(receipt);

            const confirmed =
              isConfirmedReceipt(receipt);

            const approvedBank =
              isApprovedBankReceipt(receipt);

            const rejected =
              normalizeStatus(
                receipt.status
              ) === "REJECTED";

            const statusDetails =
              bankReceipt
                ? getBankStatusDetails(
                    receipt.status
                  )
                : chequeReceipt
                  ? getChequeStatusDetails(
                      receipt.status
                    )
                  : null;

            const receiptMethod =
              normalizePaymentMethod(
                receipt.method ??
                receipt.paymentMethod
              );

            return (
              <div
                key={
                  receipt.id ??
                  receipt.receiptId ??
                  index
                }
                className="rounded-xl border border-slate-200 p-4"
              >
                {/* PAYMENT INFORMATION */}

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#17265B]">
                      {paymentMethodLabel(
                        receiptMethod
                      )}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Receipt #
                      {receipt.id ??
                        receipt.receiptId ??
                        "—"}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Status:{" "}
                      {paymentStatusLabel(
                        receipt.status
                      )}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-500">
                      {bankReceipt
                        ? "Receipt Amount"
                        : "Payment Amount"}
                    </p>

                    <strong className="text-[#3654FF]">
                      {money(receipt.amount)}
                    </strong>
                  </div>
                </div>

                {/* BANK / CHEQUE STATUS */}

                {statusDetails && (
                  <span
                    className={
                      "mt-3 inline-block rounded-full " +
                      "px-3 py-1 text-xs font-semibold " +
                      statusDetails.className
                    }
                  >
                    {statusDetails.label}
                  </span>
                )}

                {/* CONFIRMED CASH RECEIPT */}

                {!bankReceipt &&
                  !chequeReceipt &&
                  receiptMethod === "CASH" &&
                  confirmed && (
                    <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                      <CheckCircle2 size={14} />

                      Cash Payment Confirmed
                    </span>
                  )}

                {/* VERIFIED BANK AMOUNT */}

                {approvedBank &&
                  receipt.verifiedAmount != null && (
                    <div className="mt-3 rounded-lg bg-green-50 p-3">
                      <div className="flex flex-wrap justify-between gap-2 text-sm text-green-700">
                        <span>
                          Verified Amount
                        </span>

                        <strong>
                          {money(
                            receipt.verifiedAmount
                          )}
                        </strong>
                      </div>
                    </div>
                  )}

                {/* ORIGINAL SUBMISSION DATE */}

                {receipt.createdAt && (
                  <p className="mt-3 text-xs text-slate-500">
                    Submitted At:{" "}
                    {formatPaymentDate(
                      receipt.createdAt
                    )}
                  </p>
                )}

                {/* BANK APPROVAL DATE */}

                {approvedBank &&
                  (
                    receipt.verifiedAt ||
                    receipt.approvedAt ||
                    receipt.confirmedAt
                  ) && (
                    <p className="mt-3 text-xs text-slate-500">
                      Approved At:{" "}
                      {formatPaymentDate(
                        receipt.verifiedAt ??
                        receipt.approvedAt ??
                        receipt.confirmedAt
                      )}
                    </p>
                  )}

                {/* CASH / CHEQUE CONFIRMATION DATE */}

                {!bankReceipt &&
                  confirmed &&
                  receipt.confirmedAt && (
                    <p className="mt-3 text-xs text-slate-500">
                      Confirmed At:{" "}
                      {formatPaymentDate(
                        receipt.confirmedAt
                      )}
                    </p>
                  )}

                {/* REJECTION REASON */}

                {rejected &&
                  (
                    receipt.rejectionReason ||
                    receipt.rejectReason
                  ) && (
                    <div className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                      <strong>
                        Rejection Reason:
                      </strong>{" "}

                      {receipt.rejectionReason ||
                        receipt.rejectReason}
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// =====================================================
// MAIN WHOLESALE ORDER PAYMENT CONTENT
//
// Existing API methods:
//
// getMyOrderPayment(orderId)
//
// uploadMyBankSlip(
//   orderId,
//   file,
//   declaredAmount
// )
//
// Existing props:
//
// order
// onClose
// onUpdated
// =====================================================

function WholesaleOrderPaymentContent({
  order,
  onClose,
  onUpdated,
}) {
  const orderId =
    order?.orderId ??
    order?.id;

  // ===================================================
  // PAYMENT STATES
  // ===================================================

  const [summary, setSummary] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [uploading, setUploading] =
    useState(false);

  const [file, setFile] =
    useState(null);

  const [error, setError] =
    useState("");

  const [loadError, setLoadError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // Customer explicitly confirms that the
  // actual transfer matches the required amount.

  const [
    transferConfirmed,
    setTransferConfirmed,
  ] = useState(false);

  // If an upload fails with an uncertain
  // result, require the customer to refresh
  // the payment history before retrying.

  const [
    reviewRequired,
    setReviewRequired,
  ] = useState(false);

  // ===================================================
  // REQUEST CONTROL
  //
  // Prevent overlapping automatic refreshes
  // and outdated responses from changing
  // the current order.
  // ===================================================

  const mountedRef =
    useRef(false);

  const generationRef =
    useRef(0);

  const uploadRef =
    useRef(false);

  const activeRequestRef =
    useRef(null);

  const fileInputRef =
    useRef(null);

  const latestOrderRef =
    useRef(order);

  // Keep delivery information current.

  useEffect(() => {
    latestOrderRef.current = order;
  }, [order]);

  // ===================================================
  // ORDER DELIVERY STATUS
  // ===================================================

  const orderStatus = normalizeStatus(
    order?.deliveryStatus ||
    order?.status
  );

  const delivered =
    orderStatus === "DELIVERED";

  // ===================================================
  // ORIGINAL CHECKOUT PAYMENT METHOD
  // ===================================================

  const originalMethod =
    normalizePaymentMethod(
      order?.paymentMethod
    );

  // ===================================================
  // ACTUAL BACKEND PAYMENT METHOD
  // ===================================================

  const summaryMethod =
    normalizePaymentMethod(
      summary?.checkoutMethod ??
      summary?.paymentMethod
    );

  const method =
    summaryMethod ||
    originalMethod;

  const bankTransfer =
    method === "BANK_TRANSFER";

  const cashPayment =
    method === "CASH";

  const chequePayment =
    method === "CHEQUE";

  const creditPayment =
    method === "CREDIT";

  // ===================================================
  // PAYMENT METHOD MISMATCH
  //
  // Prevent uploads if the order and
  // backend summary disagree.
  // ===================================================

  const methodMismatch =
    Boolean(
      summary &&
      originalMethod &&
      summaryMethod &&
      originalMethod !== summaryMethod
    );

  // ===================================================
  // ORDER TOTAL
  //
  // Missing values remain unavailable.
  // ===================================================

  const total = numberValue(
    summary?.orderTotal ??
    order?.finalTotal ??
    order?.total ??
    order?.totalAmount
  );

  // ===================================================
  // CONFIRMED PAYMENTS
  //
  // Pending bank slips and uncleared
  // cheques do not count as confirmed.
  //
  // Uses backend-confirmed financial values.
  // ===================================================

  const paid = numberValue(
    summary?.confirmedPaid ??
    summary?.confirmedTotal
  );

  // ===================================================
  // ACTUAL REMAINING BALANCE
  //
  // IMPORTANT:
  //
  // Do not independently calculate
  // the invoice balance.
  //
  // If the backend does not return the
  // remaining balance, payment submission
  // is disabled.
  // ===================================================

  const remaining = numberValue(
    summary?.remainingBalance
  );

  const validBalance =
    validOutstandingAmount(
      remaining
    );

  // ===================================================
  // AUTOMATIC FULL BANK TRANSFER AMOUNT
  //
  // Replaces the previous editable amount state.
  //
  // Bank transfer amount always equals the
  // full outstanding backend balance.
  // ===================================================

  const amount =
    requiredAmount(remaining);

  // ===================================================
  // PAYMENT RECEIPTS
  // ===================================================

  const receipts = Array.isArray(
    summary?.receipts
  )
    ? summary.receipts
    : [];

  // ===================================================
  // BANK TRANSFER RECEIPTS
  // ===================================================

  const bankReceipts =
    receipts.filter(isBankReceipt);

  // ===================================================
  // PENDING BANK SLIP
  // ===================================================

  const pendingSlip =
    hasPendingBankSlip(summary);

  // ===================================================
  // PENDING CHEQUE
  // ===================================================

  const pendingCheque =
    hasPendingCheque(summary);

  // ===================================================
  // ADMIN CONFIRMED BANK RECEIPTS
  // ===================================================

  const approvedBankReceipts =
    bankReceipts.filter(
      isApprovedBankReceipt
    );

  const approvedBank =
    approvedBankReceipts.length > 0;

  // ===================================================
  // ADMIN REJECTED BANK RECEIPTS
  // ===================================================

  const rejectedBankReceipts =
    bankReceipts.filter(
      (receipt) =>
        normalizeStatus(
          receipt.status
        ) === "REJECTED"
    );

  const rejectedBank =
    rejectedBankReceipts.length > 0;

  // ===================================================
  // FULL PAYMENT STATUS
  //
  // Determined from actual backend values.
  // ===================================================

  const fullyPaid =
    summary !== null &&
    total !== null &&
    total > 0 &&
    remaining !== null &&
    toCents(remaining) === 0;

  // ===================================================
  // HISTORICAL PARTIAL PAYMENT STATUS
  //
  // Existing partial payments are preserved.
  //
  // No new partial cash, bank transfer or
  // cheque payments are permitted for those
  // non-credit checkout methods.
  // ===================================================

  const partiallyPaid =
    summary !== null &&
    paid !== null &&
    paid > 0 &&
    remaining !== null &&
    remaining > 0;

  // ===================================================
  // RESET CUSTOMER CONFIRMATION IF AMOUNT CHANGES
  //
  // Prevent a confirmation for an old balance
  // from being reused after a refresh.
  // ===================================================

  useEffect(() => {
    setTransferConfirmed(false);
  }, [amount, method, delivered]);

  // ===================================================
  // CAN CUSTOMER UPLOAD BANK SLIP?
  //
  // Allowed only when:
  //
  // 1. Order is delivered.
  // 2. Selected method is bank transfer.
  // 3. Backend summary is available.
  // 4. No pending bank slip exists.
  // 5. Outstanding balance is positive.
  // 6. Payment method matches.
  // 7. Order is not fully paid.
  // 8. Latest payment information is valid.
  // ===================================================

  const canUpload =
    summary !== null &&
    delivered &&
    bankTransfer &&
    summaryMethod === "BANK_TRANSFER" &&
    !methodMismatch &&
    !pendingSlip &&
    !fullyPaid &&
    validBalance &&
    !loading &&
    !loadError;

  // ===================================================
  // LOAD PAYMENT SUMMARY
  //
  // Reads latest payment details through
  // the existing wholesalePaymentApi.js.
  //
  // Returns the actual summary so the
  // upload handler can validate the latest
  // outstanding amount before submission.
  // ===================================================

  const loadPayment = useCallback(
    async ({
      background = false,
      force = false,
    } = {}) => {
      if (!mountedRef.current) {
        return null;
      }

      if (
        orderId == null ||
        !/^[1-9]\d*$/.test(
          String(orderId)
        )
      ) {
        setLoadError(
          "Invalid wholesale order ID."
        );

        setLoading(false);

        setRefreshing(false);

        return null;
      }

      // Automatic refresh must not interrupt
      // an active bank slip upload.

      if (
        uploadRef.current &&
        !force
      ) {
        return null;
      }

      const existingRequest =
        activeRequestRef.current;

      if (
        existingRequest &&
        !force
      ) {
        return existingRequest.promise;
      }

      const generation =
        generationRef.current;

      const requestRecord = {
        promise: null,
      };

      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const isCurrent = () =>
        mountedRef.current &&
        generationRef.current ===
          generation &&
        activeRequestRef.current ===
          requestRecord;

      requestRecord.promise =
        Promise.resolve().then(
          async () => {
            try {
              const response =
                await getMyOrderPayment(
                  orderId
                );

              const data =
                validatePaymentSummary(
                  response,
                  orderId
                );

              if (!isCurrent()) {
                return null;
              }

              setSummary(data);

              setLoadError("");

              return data;
            } catch (err) {
              if (isCurrent()) {
                // Do not retain stale financial
                // data for payment submission.

                setSummary(null);

                setLoadError(
                  err?.message ||
                  "Unable to load payment details."
                );
              }

              return null;
            } finally {
              if (isCurrent()) {
                activeRequestRef.current =
                  null;

                setLoading(false);

                setRefreshing(false);
              }
            }
          }
        );

      activeRequestRef.current =
        requestRecord;

      return requestRecord.promise;
    },

    [orderId]
  );

  // ===================================================
  // INITIAL PAYMENT SUMMARY
  //
  // Existing lifecycle functionality retained.
  //
  // Supports React StrictMode and prevents
  // previous order responses overwriting
  // the currently selected order.
  // ===================================================

  useEffect(() => {
    mountedRef.current = true;

    generationRef.current += 1;

    activeRequestRef.current = null;

    uploadRef.current = false;

    setSummary(null);

    setFile(null);

    setError("");

    setLoadError("");

    setSuccess("");

    setUploading(false);

    setRefreshing(false);

    setLoading(true);

    setTransferConfirmed(false);

    setReviewRequired(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    void loadPayment();

    return () => {
      mountedRef.current = false;

      generationRef.current += 1;

      activeRequestRef.current = null;
    };
  }, [loadPayment]);

  // ===================================================
  // AUTOMATIC PAYMENT STATUS REFRESH
  //
  // Existing 15-second bank payment refresh
  // functionality preserved.
  //
  // Also refresh cheque orders while
  // awaiting confirmation.
  //
  // Refreshes only when the browser tab
  // is visible.
  // ===================================================

  useEffect(() => {
    if (
      orderId == null ||
      !delivered ||
      !(bankTransfer || chequePayment)
    ) {
      return undefined;
    }

    const timer = window.setInterval(
      () => {
        if (
          document.visibilityState !==
            "visible" ||

          uploadRef.current ||

          activeRequestRef.current
        ) {
          return;
        }

        void loadPayment({
          background: true,
        });
      },

      PAYMENT_REFRESH_INTERVAL
    );

    return () => {
      window.clearInterval(timer);
    };
  }, [
    orderId,
    delivered,
    bankTransfer,
    chequePayment,
    loadPayment,
  ]);

  // ===================================================
  // REFRESH WHEN BROWSER TAB BECOMES VISIBLE
  // ===================================================

  useEffect(() => {
    function handleVisibilityChange() {
      if (
        document.visibilityState ===
          "visible" &&

        !uploadRef.current
      ) {
        void loadPayment({
          background: true,
        });
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [loadPayment]);

  // ===================================================
  // MANUAL REFRESH
  //
  // Does not automatically retry an upload.
  //
  // If a previous upload had an uncertain
  // outcome, review the actual payment
  // history before submitting again.
  // ===================================================

  async function handleRefresh() {
    if (
      uploadRef.current ||
      uploading
    ) {
      return;
    }

    const generation =
      generationRef.current;

    const data = await loadPayment({
      background: true,
    });

    if (
      !data ||
      !mountedRef.current ||
      generationRef.current !==
        generation
    ) {
      return;
    }

    if (reviewRequired) {
      setTransferConfirmed(false);

      const latestRemaining =
        numberValue(
          data.remainingBalance
        );

      if (
        hasPendingBankSlip(data) ||
        latestRemaining === 0
      ) {
        setReviewRequired(false);

        setFile(null);

        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }

        setError("");
      } else {
        setError(
          "Payment history refreshed. Review the existing " +
          "receipts before deciding whether another upload is necessary."
        );
      }
    }
  }

  // ===================================================
  // CHANGE BANK SLIP FILE
  //
  // Validate the selected file immediately.
  // ===================================================

  function handleFileChange(event) {
    if (
      uploading ||
      uploadRef.current
    ) {
      return;
    }

    setError("");

    setSuccess("");

    setTransferConfirmed(false);

    const selectedFile =
      event.target.files?.[0] ||
      null;

    if (!selectedFile) {
      setFile(null);

      return;
    }

    const validationError =
      validateBankSlip(
        selectedFile
      );

    if (validationError) {
      setFile(null);

      event.target.value = "";

      setError(validationError);

      return;
    }

    setFile(selectedFile);
  }

  // ===================================================
  // REMOVE SELECTED BANK SLIP
  // ===================================================

  function removeSelectedFile() {
    if (
      uploading ||
      uploadRef.current
    ) {
      return;
    }

    setFile(null);

    setTransferConfirmed(false);

    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // ===================================================
  // HANDLE BANK SLIP UPLOAD
  //
  // STRICT PAYMENT REQUIREMENTS:
  //
  // The customer cannot manually enter
  // a partial bank transfer amount.
  //
  // The submitted amount always matches
  // the full outstanding backend balance.
  //
  // The customer must confirm that the
  // actual bank transaction matches this amount.
  //
  // Uploading does not confirm payment.
  // ===================================================

  async function handleUpload(event) {
    event.preventDefault();

    if (
      !canUpload ||
      uploading ||
      refreshing ||
      reviewRequired ||
      uploadRef.current
    ) {
      return;
    }

    setError("");

    setSuccess("");

    // ================================================
    // VALIDATE CUSTOMER CONFIRMATION
    // ================================================

    if (!transferConfirmed) {
      setError(
        "Confirm that the actual bank transfer " +
        "matches the full required payment amount."
      );

      return;
    }

    // ================================================
    // VALIDATE SELECTED BANK SLIP
    // ================================================

    const validationError =
      validateBankSlip(file);

    if (validationError) {
      setError(validationError);

      return;
    }

    // ================================================
    // VALIDATE FULL OUTSTANDING AMOUNT
    //
    // No user-entered partial amount.
    // ================================================

    const displayedAmount =
      numberValue(amount);

    const displayedRemaining =
      remaining;

    if (
      !validOutstandingAmount(
        displayedAmount
      ) ||

      toCents(displayedAmount) !==
        toCents(displayedRemaining)
    ) {
      setError(
        "The bank transfer must equal the " +
        "full outstanding order balance."
      );

      return;
    }

    const selectedFile =
      file;

    const generation =
      generationRef.current;

    uploadRef.current = true;

    setUploading(true);

    // Track whether the actual upload
    // request has been attempted.

    let uploadAttempted = false;

    const isCurrentOrder = () =>
      mountedRef.current &&
      generationRef.current ===
        generation;

    try {
      // ==============================================
      // RETRIEVE LATEST PAYMENT SUMMARY
      //
      // Prevent submitting an outdated amount.
      // ==============================================

      const latestSummary =
        await loadPayment({
          background: true,

          force: true,
        });

      if (!isCurrentOrder()) {
        return;
      }

      if (!latestSummary) {
        throw new Error(
          "Unable to verify the latest payment " +
          "information. Please refresh and try again."
        );
      }

      // ==============================================
      // VERIFY CURRENT DELIVERY STATUS
      //
      // Backend also verifies delivery completion.
      // ==============================================

      const latestOrder =
        latestOrderRef.current;

      const latestDeliveryStatus =
        normalizeStatus(
          latestOrder?.deliveryStatus ||
          latestOrder?.status
        );

      if (
        latestDeliveryStatus !==
        "DELIVERED"
      ) {
        throw new Error(
          "Bank slip upload becomes available " +
          "only after delivery."
        );
      }

      // ==============================================
      // VERIFY CHECKOUT PAYMENT METHOD
      // ==============================================

      const latestMethod =
        normalizePaymentMethod(
          latestSummary.checkoutMethod ??
          latestSummary.paymentMethod
        );

      if (
        latestMethod !==
        "BANK_TRANSFER"
      ) {
        throw new Error(
          "This order does not support " +
          "bank transfer payments."
        );
      }

      const latestOriginalMethod =
        normalizePaymentMethod(
          latestOrder?.paymentMethod
        );

      if (
        latestOriginalMethod &&
        latestOriginalMethod !== latestMethod
      ) {
        throw new Error(
          "Payment method information has changed. " +
          "Refresh the order before uploading."
        );
      }

      // ==============================================
      // PREVENT DUPLICATE PENDING BANK SLIP
      // ==============================================

      if (
        hasPendingBankSlip(
          latestSummary
        )
      ) {
        throw new Error(
          "A bank transfer slip is already " +
          "awaiting Admin approval."
        );
      }

      // ==============================================
      // CHECK CURRENT OUTSTANDING BALANCE
      // ==============================================

      const latestRemaining =
        numberValue(
          latestSummary.remainingBalance
        );

      if (latestRemaining === 0) {
        throw new Error(
          "This wholesale order is already fully paid."
        );
      }

      if (
        !validOutstandingAmount(
          latestRemaining
        )
      ) {
        throw new Error(
          "The current outstanding payment " +
          "amount is unavailable."
        );
      }

      // ==============================================
      // REQUIRE EXACT FULL PAYMENT
      //
      // Do not silently change the amount
      // if another payment was confirmed
      // during the refresh.
      // ==============================================

      if (
        toCents(latestRemaining) !==
          toCents(displayedRemaining) ||

        toCents(displayedAmount) !==
          toCents(latestRemaining)
      ) {
        setTransferConfirmed(false);

        throw new Error(
          "The outstanding balance has changed. " +
          "Review the updated amount and ensure " +
          "your bank slip matches it before uploading."
        );
      }

      // ==============================================
      // EXISTING BANK SLIP UPLOAD API
      //
      // Existing method signature preserved:
      //
      // uploadMyBankSlip(
      //   orderId,
      //   file,
      //   declaredAmount
      // )
      //
      // No additional financial modification.
      // ==============================================

      uploadAttempted = true;

      await uploadMyBankSlip(
        orderId,

        selectedFile,

        latestRemaining
      );

      if (!isCurrentOrder()) {
        return;
      }

      // ==============================================
      // SUCCESSFUL BANK SLIP SUBMISSION
      //
      // Payment is NOT marked as PAID.
      //
      // Admin must verify the actual transfer.
      // ==============================================

      setSuccess(
        "Bank slip uploaded successfully. " +
        "Your payment is awaiting Admin approval."
      );

      setFile(null);

      setTransferConfirmed(false);

      setReviewRequired(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      // Prevent another upload until
      // the latest summary is available.

      setSummary(null);

      // ==============================================
      // REFRESH PAYMENT HISTORY
      // ==============================================

      const refreshed =
        await loadPayment({
          background: true,

          force: true,
        });

      if (!isCurrentOrder()) {
        return;
      }

      if (!refreshed) {
        setError(
          "Your slip was uploaded successfully, " +
          "but payment status could not be refreshed. " +
          "Please refresh the payment details."
        );
      }

      // ==============================================
      // REFRESH PARENT WHOLESALE DASHBOARD
      //
      // Existing callback retained.
      //
      // The dashboard refreshes order history
      // and its actual invoice summary.
      //
      // Pending slips do not reduce the
      // confirmed invoice balance.
      // ==============================================

      if (
        typeof onUpdated === "function"
      ) {
        try {
          await onUpdated();
        } catch {
          if (isCurrentOrder()) {
            setError(
              "Your slip was uploaded successfully, " +
              "but order history could not be refreshed."
            );
          }
        }
      }
    } catch (err) {
      if (!isCurrentOrder()) {
        return;
      }

      setTransferConfirmed(false);

      // ==============================================
      // HANDLE UNCERTAIN UPLOAD OUTCOME
      //
      // Do not immediately allow duplicate
      // submission after an upload error.
      //
      // First retrieve actual payment history.
      // ==============================================

      if (uploadAttempted) {
        setReviewRequired(true);

        setSummary(null);

        const refreshed =
          await loadPayment({
            background: true,

            force: true,
          });

        if (!isCurrentOrder()) {
          return;
        }

        if (
          refreshed &&
          (
            hasPendingBankSlip(
              refreshed
            ) ||

            numberValue(
              refreshed.remainingBalance
            ) === 0
          )
        ) {
          setFile(null);

          setReviewRequired(false);

          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }

          setError(
            "The upload response was unsuccessful, " +
            "but the latest payment history shows a pending " +
            "or settled payment. Review the records before " +
            "taking further action."
          );
        } else {
          setError(
            (
              err?.message ||
              "Unable to upload bank slip."
            ) +
            " Review the latest payment history before retrying."
          );
        }
      } else {
        setError(
          err?.message ||
          "Unable to upload bank slip."
        );
      }
    } finally {
      if (isCurrentOrder()) {
        uploadRef.current = false;

        setUploading(false);
      }
    }
  }

  // ===================================================
  // ALLOW MANUAL RETRY AFTER REVIEW
  //
  // Does not automatically resend the payment.
  //
  // Customer must select or confirm the proof
  // again before submitting.
  // ===================================================

  function acknowledgePaymentReview() {
    if (
      !summary ||
      loadError ||
      loading ||
      refreshing ||
      uploading ||
      pendingSlip ||
      fullyPaid ||
      !canUpload
    ) {
      return;
    }

    setReviewRequired(false);

    setTransferConfirmed(false);

    setError("");

    setSuccess("");
  }

  // ===================================================
  // PAYMENT STATUS DISPLAY
  //
  // Prefer actual backend payment status.
  //
  // Do not trust an old recorded order status
  // when the latest payment data is unavailable.
  // ===================================================

  const currentPaymentStatus =
    normalizeStatus(
      summary?.paymentStatus
    );

  // ===================================================
  // UPLOAD BUTTON VALIDATION
  // ===================================================

  const uploadDisabled =
    uploading ||
    refreshing ||
    loading ||
    reviewRequired ||
    !canUpload ||
    !file ||
    !transferConfirmed ||
    !amount ||
    Boolean(
      validateBankSlip(file)
    );

  // ===================================================
  // RENDER COMPONENT
  // ===================================================

  return (
    <div
      className="
        rounded-2xl border border-blue-200
        bg-white p-5 shadow-sm sm:p-7
      "
      aria-busy={
        loading ||
        refreshing ||
        uploading
      }
    >
      {/* ============================================
          HEADER
      ============================================ */}

      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-[#17265B]">
            Payment Details — Order #{orderId}
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            View your confirmed payments,
            outstanding balance and payment
            approval information.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={uploading}
          className="
            rounded-lg border border-slate-200
            p-2 hover:bg-slate-50
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
          aria-label="Close payment details"
        >
          <X size={19} />
        </button>
      </div>

      {/* ============================================
          REFRESH PAYMENT DETAILS
      ============================================ */}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={
            loading ||
            refreshing ||
            uploading
          }
          onClick={handleRefresh}
          className="
            inline-flex items-center gap-2
            rounded-lg border border-blue-200
            px-3 py-2 text-xs font-semibold
            text-[#3654FF] hover:bg-blue-50
            disabled:opacity-50
          "
        >
          <RefreshCw
            size={15}
            className={
              refreshing
                ? "animate-spin"
                : ""
            }
          />

          {refreshing
            ? "Refreshing Payment Details..."
            : "Refresh Payment Details"}
        </button>

        {delivered &&
          (
            bankTransfer ||
            chequePayment
          ) && (
            <span className="text-xs text-slate-400">
              Payment status refreshes every
              15 seconds
            </span>
          )}
      </div>

      {/* ============================================
          LOADING
      ============================================ */}

      {loading ? (
        <p
          role="status"
          className="mt-6 flex items-center gap-2 text-sm text-slate-500"
        >
          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading payment details...
        </p>
      ) : (
        <>
          {/* ========================================
              PAYMENT BALANCES

              All values are supplied by the backend.
          ======================================== */}

          <div className="mt-6 grid gap-3 sm:grid-cols-3">

            {/* ORDER TOTAL */}

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Order Total
              </p>

              <p className="mt-2 font-bold text-[#17265B]">
                {money(total)}
              </p>
            </div>

            {/* CONFIRMED PAID */}

            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-xs text-green-700">
                Confirmed Paid
              </p>

              <p className="mt-2 font-bold text-green-700">
                {money(paid)}
              </p>
            </div>

            {/* ACTUAL REMAINING BALANCE */}

            <div
              className={`
                rounded-xl p-4
                ${
                  fullyPaid
                    ? "bg-green-50"
                    : "bg-blue-50"
                }
              `}
            >
              <p
                className={
                  fullyPaid
                    ? "text-xs text-green-700"
                    : "text-xs text-[#3654FF]"
                }
              >
                Remaining Balance
              </p>

              <p
                className={
                  fullyPaid
                    ? "mt-2 font-bold text-green-700"
                    : "mt-2 font-bold text-[#3654FF]"
                }
              >
                {money(remaining)}
              </p>
            </div>
          </div>

          {/* ========================================
              PAYMENT METHOD AND DELIVERY STATUS
          ======================================== */}

          <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <p className="text-sm">
              <strong>
                Payment method:
              </strong>{" "}

              {paymentMethodLabel(method)}
            </p>

            <p className="mt-2 text-sm">
              <strong>
                Delivery:
              </strong>{" "}

              {orderStatus.replaceAll(
                "_",
                " "
              ) || "Not available"}
            </p>

            <p className="mt-2 text-sm">
              <strong>
                Payment Status:
              </strong>{" "}

              {!summary ? (
                <span className="font-semibold text-slate-500">
                  UNAVAILABLE
                </span>
              ) : currentPaymentStatus === "OVERPAID" ? (
                <span className="font-semibold text-amber-700">
                  OVERPAID
                </span>
              ) : fullyPaid ? (
                <span className="font-semibold text-green-700">
                  PAID
                </span>
              ) : partiallyPaid ? (
                <span className="font-semibold text-amber-700">
                  PARTIALLY PAID
                </span>
              ) : pendingSlip ? (
                <span className="font-semibold text-amber-700">
                  AWAITING ADMIN APPROVAL
                </span>
              ) : pendingCheque ? (
                <span className="font-semibold text-amber-700">
                  AWAITING CHEQUE CONFIRMATION
                </span>
              ) : (
                <span className="font-semibold text-slate-600">
                  {paymentStatusLabel(
                    summary.paymentStatus
                  )}
                </span>
              )}
            </p>
          </div>

          {/* ========================================
              PAYMENT SUMMARY UNAVAILABLE
          ======================================== */}

          {loadError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-red-700">
                <AlertCircle size={18} />

                Payment Information Unavailable
              </p>

              <p className="mt-2 text-sm text-red-700">
                {loadError}
              </p>

              <p className="mt-2 text-xs text-red-600">
                Payment submission is disabled
                until current financial information
                becomes available.
              </p>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={
                  refreshing ||
                  uploading
                }
                className="
                  mt-3 inline-flex items-center
                  gap-2 rounded-lg border
                  border-red-200 bg-white
                  px-3 py-2 text-xs font-semibold
                  text-red-700 hover:bg-red-100
                  disabled:opacity-50
                "
              >
                <RefreshCw size={14} />

                Try Again
              </button>
            </div>
          )}

          {/* ========================================
              PAYMENT METHOD MISMATCH
          ======================================== */}

          {methodMismatch && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle
                size={18}
                className="mt-0.5 shrink-0"
              />

              <p>
                The selected payment method differs
                from the latest backend payment
                information. Refresh your order
                details before making payment.
              </p>
            </div>
          )}

          {/* ========================================
              CASH / CREDIT / CHEQUE REQUIREMENTS

              Informational only.

              Customer cannot record cash or cheque
              payments directly.

              Existing Sales Manager workflows
              remain responsible for collections.
          ======================================== */}

          {summary &&
            (
              cashPayment ||
              creditPayment ||
              chequePayment
            ) && (
              <PaymentRequirements
                method={method}
                summary={summary}
                remaining={remaining}
                delivered={delivered}
                fullyPaid={fullyPaid}
              />
            )}

          {/* ========================================
              PENDING CHEQUE
          ======================================== */}

          {chequePayment &&
            pendingCheque &&
            !fullyPaid && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-amber-800">
                  <FileText size={18} />

                  Cheque Awaiting Confirmation
                </p>

                <p className="mt-2 text-sm leading-relaxed text-amber-800">
                  A cheque has been submitted
                  for this order and is awaiting
                  Admin review or bank clearance.
                </p>

                <p className="mt-2 text-xs text-amber-700">
                  The cheque will count as a confirmed
                  payment only after clearance is
                  confirmed by Admin.
                </p>
              </div>
            )}

          {/* ========================================
              BANK TRANSFER BEFORE DELIVERY
          ======================================== */}

          {bankTransfer &&
            !delivered &&
            !fullyPaid && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                Please make your bank transfer
                after the order has been
                delivered to your shop.

                Slip upload becomes available
                after delivery.
              </div>
            )}

          {/* ========================================
              BANK TRANSFER AFTER DELIVERY
          ======================================== */}

          {bankTransfer &&
            delivered &&
            !fullyPaid && (
              <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
                <div className="flex items-center gap-2 font-semibold text-[#17265B]">
                  <Landmark size={19} />

                  Full Bank Transfer Required
                </div>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Transfer the full outstanding
                  amount using the verified company
                  bank account details provided
                  at checkout.
                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Partial bank transfer payments
                  are not permitted.
                  Upload a clear bank transfer
                  slip after completing the
                  required payment.
                </p>

                <div className="mt-4 rounded-lg bg-white p-3">
                  <p className="text-xs text-slate-500">
                    Required Bank Transfer Amount
                  </p>

                  <p className="mt-1 text-lg font-bold text-[#17265B]">
                    {money(remaining)}
                  </p>
                </div>

                <p className="mt-3 text-xs font-semibold text-[#3654FF]">
                  Only the Admin can review and
                  approve your bank transfer payment.
                </p>
              </div>
            )}

          {/* ========================================
              INVALID OUTSTANDING AMOUNT
          ======================================== */}

          {summary &&
            bankTransfer &&
            delivered &&
            !fullyPaid &&
            !validBalance && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <p>
                  A valid outstanding balance is
                  required before uploading your
                  bank transfer slip.

                  Refresh the payment details.
                </p>
              </div>
            )}

          {/* ========================================
              WAITING FOR CUSTOMER BANK SLIP
          ======================================== */}

          {summary &&
            bankTransfer &&
            delivered &&
            !fullyPaid &&
            bankReceipts.length === 0 && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-slate-700">
                  <FileText size={18} />

                  Awaiting Bank Slip Upload
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  Please upload your bank transfer
                  slip after transferring the full
                  required outstanding amount.
                </p>
              </div>
            )}

          {/* ========================================
              PENDING ADMIN APPROVAL
          ======================================== */}

          {bankTransfer && pendingSlip && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="flex items-center gap-2 font-semibold text-amber-800">
                <FileText size={18} />

                Awaiting Admin Approval
              </p>

              <p className="mt-2 text-sm text-amber-800">
                Your bank slip has been submitted
                successfully.

                The Admin will verify the amount
                transferred against the company
                bank account before confirming
                your payment.
              </p>

              <p className="mt-3 text-xs font-semibold text-amber-700">
                You cannot submit another bank
                slip while an existing slip
                is awaiting approval or final
                confirmation.
              </p>
            </div>
          )}

          {/* ========================================
              APPROVED BANK TRANSFER
          ======================================== */}

          {bankTransfer &&
            approvedBank && (
              <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-green-800">
                  <CheckCircle2
                    size={20}
                    className="shrink-0"
                  />

                  {fullyPaid
                    ? "Payment Approved by Admin — Fully Paid"
                    : "Bank Transfer Approved by Admin"}
                </p>

                {fullyPaid ? (
                  <p className="mt-2 text-sm text-green-800">
                    Your bank transfer has been
                    verified by our administration
                    team.

                    This wholesale order is fully
                    paid. Thank you for your payment.
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-green-800">
                    At least one of your bank
                    transfer receipts has been
                    confirmed by the Admin.

                    Please check your remaining
                    balance for any outstanding
                    payment.
                  </p>
                )}

                <div className="mt-4 space-y-3 border-t border-green-200 pt-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-green-700">
                      Confirmed Paid
                    </span>

                    <strong className="text-green-800">
                      {money(paid)}
                    </strong>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-green-700">
                      Remaining Balance
                    </span>

                    <strong className="text-green-800">
                      {money(remaining)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

          {/* ========================================
              HISTORICAL PARTIALLY PAID BANK ORDER

              Existing records remain visible.

              Customer must settle the entire
              remaining outstanding amount.

              No new partial transfers allowed.
          ======================================== */}

          {bankTransfer &&
            partiallyPaid &&
            !fullyPaid && (
              <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
                <p className="font-semibold text-[#17265B]">
                  Previous Partial Payment Confirmed
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  Existing confirmed payment records
                  cover part of your original
                  order total.
                </p>

                <p className="mt-2 text-sm text-slate-600">
                  The remaining amount is{" "}

                  <strong>
                    {money(remaining)}
                  </strong>
                  .
                </p>

                {!pendingSlip && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    The entire remaining balance
                    must now be settled using bank
                    transfer. Further partial
                    payments are not permitted.
                  </p>
                )}
              </div>
            )}

          {/* ========================================
              REJECTED BANK SLIP
          ======================================== */}

          {bankTransfer &&
            rejectedBank &&
            !fullyPaid && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-red-800">
                  <AlertCircle
                    size={19}
                    className="shrink-0"
                  />

                  Bank Slip Rejected by Admin
                </p>

                <p className="mt-2 text-sm text-red-700">
                  One or more submitted bank
                  slips could not be accepted
                  by the Admin.

                  Rejected receipts are not
                  counted as confirmed payments.
                </p>

                {rejectedBankReceipts.map(
                  (receipt, index) => (
                    <div
                      key={
                        receipt.id ??
                        receipt.receiptId ??
                        index
                      }
                      className="mt-3 rounded-lg bg-white p-3 text-sm"
                    >
                      <p className="font-semibold text-red-700">
                        Receipt #
                        {receipt.id ??
                          receipt.receiptId ??
                          "—"}
                      </p>

                      <p className="mt-1 text-red-700">
                        Submitted Amount:{" "}

                        {money(
                          receipt.declaredAmount ??
                          receipt.amount
                        )}
                      </p>

                      <p className="mt-2 break-words text-red-700">
                        Reason:{" "}

                        {receipt.rejectionReason ||
                          receipt.rejectReason ||
                          "No rejection reason provided."}
                      </p>
                    </div>
                  )
                )}

                {!pendingSlip && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-semibold text-red-700">
                      Review your bank transaction
                      and upload corrected payment
                      proof where appropriate.
                    </p>

                    <p className="text-xs leading-relaxed text-red-700">
                      If the money has already
                      been transferred, contact
                      the administration before
                      making another bank transfer.
                    </p>
                  </div>
                )}
              </div>
            )}

          {/* ========================================
              FULLY PAID NON-BANK ORDERS
          ======================================== */}

          {fullyPaid &&
            (!bankTransfer || !approvedBank) && (
              <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
                <p className="flex items-center gap-2 font-semibold text-green-800">
                  <CheckCircle2 size={18} />

                  Payment Fully Confirmed
                </p>

                <p className="mt-2 text-sm text-green-700">
                  No further payment is required
                  for this wholesale order.
                </p>
              </div>
            )}

          {/* ========================================
              OVERPAID PAYMENT INFORMATION
          ======================================== */}

          {summary &&
            currentPaymentStatus === "OVERPAID" && (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="font-semibold text-amber-800">
                  Overpayment Recorded
                </p>

                <p className="mt-2 text-sm text-amber-700">
                  Please contact the administration
                  regarding the recorded overpayment.
                  Do not make an additional payment
                  for this order.
                </p>
              </div>
            )}

          {/* ========================================
              PAYMENT REVIEW REQUIRED

              Handles uncertain upload failures.

              Never automatically resend
              an unsuccessful payment upload.
          ======================================== */}

          {reviewRequired && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4"
            >
              <p className="flex items-center gap-2 font-semibold text-amber-800">
                <AlertCircle size={18} />

                Review Payment History Before Retrying
              </p>

              <p className="mt-2 text-sm leading-relaxed text-amber-800">
                The previous upload may not have
                completed successfully.

                Refresh and review your payment
                history before attempting another
                submission.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={
                    uploading ||
                    refreshing
                  }
                  onClick={handleRefresh}
                  className="
                    rounded-lg border border-amber-200
                    bg-white px-3 py-2 text-xs
                    font-semibold text-amber-800
                    disabled:opacity-50
                  "
                >
                  Refresh Payment History
                </button>

                <button
                  type="button"
                  disabled={
                    !canUpload ||
                    refreshing ||
                    uploading
                  }
                  onClick={
                    acknowledgePaymentReview
                  }
                  className="
                    rounded-lg border border-amber-200
                    bg-white px-3 py-2 text-xs
                    font-semibold text-amber-800
                    disabled:opacity-50
                  "
                >
                  I Have Reviewed the Payment History
                </button>
              </div>
            </div>
          )}

          {/* ========================================
              BANK SLIP UPLOAD FORM

              FULL OUTSTANDING AMOUNT REQUIRED

              Customer cannot edit the amount.
          ======================================== */}

          {canUpload &&
            currentPaymentStatus !== "OVERPAID" && (
              <form
                onSubmit={handleUpload}
                className="mt-6 space-y-5 rounded-xl border border-slate-200 p-5"
              >
                <div>
                  <h4 className="font-bold text-[#17265B]">
                    {rejectedBank
                      ? "Upload Corrected Bank Transfer Slip"
                      : "Upload Bank Transfer Slip"}
                  </h4>

                  <p className="mt-2 text-xs text-slate-500">
                    Your bank slip will be sent
                    to the Admin for payment
                    verification.
                  </p>
                </div>

                {/* ==================================
                    REQUIRED FULL TRANSFER AMOUNT
                ================================== */}

                <div>
                  <label
                    htmlFor={`transferAmount-${orderId}`}
                    className="mb-2 block text-sm font-semibold text-[#17265B]"
                  >
                    Required Transfer Amount (LKR)
                  </label>

                  <div className="relative">
                    <input
                      id={`transferAmount-${orderId}`}
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      readOnly
                      aria-readonly="true"
                      className="
                        w-full cursor-not-allowed
                        rounded-xl border
                        border-slate-200
                        bg-slate-100 px-4 py-3
                        pr-11 text-sm font-bold
                        text-[#17265B] outline-none
                      "
                    />

                    <Lock
                      size={17}
                      className="
                        pointer-events-none
                        absolute right-4 top-1/2
                        -translate-y-1/2
                        text-slate-400
                      "
                    />
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    This amount is automatically
                    retrieved from your actual
                    outstanding order balance
                    and cannot be changed.
                  </p>
                </div>

                {/* ==================================
                    FULL PAYMENT NOTICE
                ================================== */}

                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                  <p className="text-sm font-semibold text-[#17265B]">
                    Full Outstanding Payment Required
                  </p>

                  <p className="mt-1 text-lg font-bold text-[#3654FF]">
                    {money(remaining)}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    Your actual bank transaction
                    must match the full outstanding
                    amount. Partial bank transfer
                    payments are not allowed.
                  </p>
                </div>

                {/* ==================================
                    BANK TRANSFER SLIP
                ================================== */}

                <div>
                  <label
                    htmlFor={`bankSlip-${orderId}`}
                    className="mb-2 block text-sm font-semibold text-[#17265B]"
                  >
                    Bank Transfer Slip
                  </label>

                  <input
                    ref={fileInputRef}
                    id={`bankSlip-${orderId}`}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    disabled={
                      uploading ||
                      refreshing ||
                      reviewRequired
                    }
                    onChange={handleFileChange}
                    required
                    className="
                      w-full rounded-xl
                      border border-slate-200
                      px-4 py-3 text-sm
                      file:mr-3 file:rounded-lg
                      file:border-0
                      file:bg-blue-50
                      file:px-3 file:py-2
                      file:text-xs
                      file:font-semibold
                      file:text-[#3654FF]
                      disabled:opacity-50
                    "
                  />

                  <p className="mt-2 text-xs text-slate-500">
                    JPG, JPEG, PNG or PDF.
                    Maximum 5 MB.
                  </p>

                  {/* SELECTED FILE */}

                  {file && (
                    <div className="mt-3 rounded-lg bg-blue-50 p-3">
                      <div className="flex items-start gap-2 text-sm text-[#3654FF]">
                        <FileText
                          size={17}
                          className="mt-0.5 shrink-0"
                        />

                        <span className="break-all">
                          {file.name}
                        </span>
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        File size:{" "}

                        {(file.size / 1000).toFixed(1)} KB
                      </p>

                      <button
                        type="button"
                        disabled={
                          uploading ||
                          refreshing
                        }
                        onClick={
                          removeSelectedFile
                        }
                        className="
                          mt-2 text-xs font-semibold
                          text-red-600 hover:underline
                          disabled:opacity-50
                        "
                      >
                        Remove Selected File
                      </button>
                    </div>
                  )}
                </div>

                {/* ==================================
                    ACTUAL TRANSFER CONFIRMATION

                    Customer confirms actual payment
                    matches the full required amount.

                    Does not confirm bank settlement.
                    Admin verification is still required.
                ================================== */}

                <label
                  className="
                    flex cursor-pointer items-start
                    gap-3 rounded-xl border
                    border-slate-200 bg-slate-50 p-4
                  "
                >
                  <input
                    type="checkbox"
                    checked={
                      transferConfirmed
                    }
                    disabled={
                      uploading ||
                      refreshing ||
                      reviewRequired
                    }
                    onChange={(event) => {
                      setTransferConfirmed(
                        event.target.checked
                      );

                      setError("");
                    }}
                    className="
                      mt-1 h-4 w-4 shrink-0
                      accent-[#3654FF]
                    "
                  />

                  <span className="text-sm leading-relaxed text-slate-700">
                    I confirm that the actual bank
                    transfer amount is{" "}

                    <strong className="text-[#17265B]">
                      {money(remaining)}
                    </strong>

                    {" "}and that the selected bank
                    slip corresponds to this
                    payment.
                  </span>
                </label>

                {/* ==================================
                    SUBMIT BANK SLIP
                ================================== */}

                <button
                  type="submit"
                  disabled={uploadDisabled}
                  className="
                    inline-flex w-full
                    items-center justify-center gap-2
                    rounded-xl bg-[#3654FF]
                    px-5 py-3 font-semibold
                    text-white transition
                    hover:bg-blue-700
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >
                  {uploading ? (
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                  ) : (
                    <Upload size={18} />
                  )}

                  {uploading
                    ? "Uploading Slip..."
                    : "Submit Bank Slip for Admin Approval"}
                </button>

                <p className="text-center text-xs leading-relaxed text-slate-500">
                  Uploading a bank slip does not
                  automatically confirm your payment.

                  Your invoice balance will be
                  updated after Admin confirms
                  the actual bank transfer.
                </p>
              </form>
            )}

          {/* ========================================
              FULLY PAID BANK ORDER NOTICE
          ======================================== */}

          {bankTransfer &&
            fullyPaid && (
              <div className="mt-5 rounded-xl border border-green-200 bg-white p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-green-700">
                  <CheckCircle2 size={18} />

                  No further payment is required.
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  Bank slip uploading has been
                  disabled because your order
                  is fully paid.
                </p>
              </div>
            )}

          {/* ========================================
              EXISTING PAYMENT HISTORY

              Actual saved records only.
          ======================================== */}

          {summary && (
            <PaymentHistory
              receipts={receipts}
            />
          )}
        </>
      )}

      {/* ============================================
          ERROR MESSAGE
      ============================================ */}

      {error && (
        <div
          role="alert"
          className="
            mt-5 flex items-start gap-2
            rounded-xl border border-red-200
            bg-red-50 p-4 text-sm text-red-700
          "
        >
          <AlertCircle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <p>
            {error}
          </p>
        </div>
      )}

      {/* ============================================
          SUCCESS MESSAGE
      ============================================ */}

      {success && (
        <div
          role="status"
          className="
            mt-5 flex items-start gap-2
            rounded-xl border border-green-200
            bg-green-50 p-4 text-sm text-green-800
          "
        >
          <CheckCircle2
            size={18}
            className="mt-0.5 shrink-0"
          />

          <p>
            {success}
          </p>
        </div>
      )}
    </div>
  );
}

// =====================================================
// EXPORTED WHOLESALE ORDER PAYMENT COMPONENT
//
// Existing name and props preserved.
//
// The key resets private payment information
// and selected files when the customer opens
// another wholesale order.
//
// Existing WholesaleDashboard.jsx usage
// remains compatible.
// =====================================================

export default function WholesaleOrderPayment({
  order,
  onClose,
  onUpdated,
}) {
  if (!order) {
    return null;
  }

  const orderId =
    order.orderId ??
    order.id;

  return (
    <WholesaleOrderPaymentContent
      key={String(orderId ?? "")}
      order={order}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}