import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getMyOrderPayment,
  uploadMyBankSlip,
} from "../../services/wholesalePaymentApi";

// =====================================================
// CONFIGURATION
// =====================================================

const MAX_FILE_SIZE = 5_000_000;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

// =====================================================
// MONEY HELPERS
//
// Missing financial information must not be
// incorrectly displayed as zero.
//
// All payment amounts are retrieved from
// the existing Spring Boot backend.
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

const money = (value) => {
  const amount = numberValue(value);

  if (amount === null) {
    return "Unavailable";
  }

  return new Intl.NumberFormat("en-LK", {
    style: "currency",
    currency: "LKR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

// =====================================================
// VALIDATE MONETARY AMOUNT
//
// Supports the existing backend NUMERIC(12,2)
// monetary range.
//
// Prevents invalid or negative amounts from
// being submitted.
// =====================================================

function validPaymentAmount(value) {
  const amount = numberValue(value);

  if (
    amount === null ||
    amount <= 0 ||
    amount > 9999999999.99
  ) {
    return false;
  }

  const cents = Math.round(amount * 100);

  return (
    Number.isSafeInteger(cents) &&
    Number(amount.toFixed(2)) === amount
  );
}

// =====================================================
// PAYMENT METHOD NORMALIZATION
//
// Existing checkout methods:
//
// cash
// bank
// bank_transfer
// cheque
// credit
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

    case "CHECK":
    case "CHEQUE":
      return "CHEQUE";

    case "CASH":
      return "CASH";

    case "CREDIT":
      return "CREDIT";

    default:
      return method;
  }
}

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

    default:
      return value || "Unavailable";
  }
}

// =====================================================
// PAYMENT STATUS HELPERS
// =====================================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

function paymentStatusLabel(value) {
  switch (normalizeStatus(value)) {
    case "CONFIRMED":
      return "Confirmed";

    case "VERIFIED":
      return "Verified";

    case "PAID":
      return "Paid";

    case "PARTIALLY_PAID":
      return "Partially Paid";

    case "PENDING":
      return "Pending";

    case "PENDING_REVIEW":
      return "Awaiting Admin Approval";

    case "APPROVED":
      return "Approved";

    case "REJECTED":
      return "Rejected";

    case "VOIDED":
      return "Voided";

    case "OVERPAID":
      return "Overpaid";

    default:
      return (
        normalizeStatus(value)
          .replaceAll("_", " ") ||
        "Unavailable"
      );
  }
}

function paymentStatusClass(value) {
  switch (normalizeStatus(value)) {
    case "CONFIRMED":
    case "VERIFIED":
    case "PAID":
      return "bg-green-100 text-green-700";

    case "PENDING":
    case "PENDING_REVIEW":
    case "PARTIALLY_PAID":
    case "APPROVED":
      return "bg-amber-100 text-amber-700";

    case "REJECTED":
    case "VOIDED":
    case "OVERPAID":
      return "bg-red-100 text-red-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

// =====================================================
// PAYMENT STATUS BADGE
// =====================================================

function PaymentStatusBadge({ status }) {
  return (
    <span
      className={`
        inline-flex rounded-full
        px-3 py-1 text-xs font-semibold
        ${paymentStatusClass(status)}
      `}
    >
      {paymentStatusLabel(status)}
    </span>
  );
}

// =====================================================
// DATE FORMATTING
//
// Existing saved timestamps are preserved.
//
// Business timezone:
// Asia/Colombo.
// =====================================================

function formatDate(value) {
  if (!value) {
    return "Unavailable";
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
    return "Unavailable";
  }

  return date.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo",

    year: "numeric",

    month: "short",

    day: "numeric",

    hour: "2-digit",

    minute: "2-digit",
  });
}

// =====================================================
// FILE VALIDATION
//
// Existing supported formats:
//
// JPG
// JPEG
// PNG
// PDF
//
// Maximum size matches WholesalePaymentService:
// 5,000,000 bytes.
//
// Backend file signature validation remains
// authoritative.
// =====================================================

function validateFile(file) {
  if (!file) {
    return "Select a bank transfer slip.";
  }

  if (file.size <= 0) {
    return "The selected file is empty.";
  }

  if (file.size > MAX_FILE_SIZE) {
    return "The bank slip must not exceed 5 MB.";
  }

  if (
    !ALLOWED_FILE_TYPES.includes(
      String(file.type || "").toLowerCase()
    )
  ) {
    return "Only JPG, JPEG, PNG and PDF files are supported.";
  }

  return "";
}

// =====================================================
// VALIDATE PAYMENT SUMMARY RESPONSE
//
// No financial values are independently calculated.
//
// Existing backend fields:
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
// =====================================================

function validateSummary(result, orderId) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    throw new Error(
      "Invalid wholesale payment summary received."
    );
  }

  if (
    result.orderId != null &&
    String(result.orderId) !== String(orderId)
  ) {
    throw new Error(
      "The server returned payment information for another order."
    );
  }

  if (!Array.isArray(result.receipts)) {
    throw new Error(
      "Wholesale payment history is unavailable."
    );
  }

  return result;
}

// =====================================================
// BANK TRANSFER RECEIPT HELPERS
// =====================================================

function bankReceiptsOf(summary) {
  const receipts = Array.isArray(
    summary?.receipts
  )
    ? summary.receipts
    : [];

  return receipts.filter(
    (receipt) =>
      normalizePaymentMethod(
        receipt?.method
      ) === "BANK_TRANSFER"
  );
}

function hasPendingBankTransfer(summary) {
  return bankReceiptsOf(summary).some(
    (receipt) =>
      [
        "PENDING",
        "PENDING_REVIEW",
        "APPROVED",
      ].includes(
        normalizeStatus(receipt?.status)
      )
  );
}

// =====================================================
// PAYMENT REQUIREMENT INFORMATION
//
// No payment calculator.
//
// Payment amounts and balances come directly
// from the backend.
// =====================================================

function PaymentRequirements({
  method,
  summary,
}) {
  const remaining = numberValue(
    summary?.remainingBalance
  );

  const fullyPaid =
    remaining !== null &&
    remaining === 0;

  if (fullyPaid) {
    return (
      <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
        <p className="text-sm font-bold text-green-800">
          Order Fully Paid
        </p>

        <p className="mt-2 text-sm text-green-700">
          No further payment is required for this order.
        </p>
      </div>
    );
  }

  // ==========================================
  // CASH
  // ==========================================

  if (method === "CASH") {
    return (
      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h4 className="text-sm font-bold text-blue-900">
          Cash Payment
        </h4>

        <p className="mt-2 text-sm leading-relaxed text-blue-800">
          The full outstanding amount must be paid
          using cash to the authorized Sales Manager.
          Partial cash payments are not permitted
          for orders placed using the cash payment method.
        </p>

        <div className="mt-3">
          <p className="text-xs text-blue-700">
            Required Cash Payment
          </p>

          <p className="mt-1 text-lg font-bold text-blue-900">
            {money(summary.remainingBalance)}
          </p>
        </div>
      </div>
    );
  }

  // ==========================================
  // CHEQUE
  // ==========================================

  if (method === "CHEQUE") {
    return (
      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h4 className="text-sm font-bold text-blue-900">
          Cheque Payment
        </h4>

        <p className="mt-2 text-sm leading-relaxed text-blue-800">
          The full outstanding amount must be paid
          using cheque to the authorized Sales Manager.
          Partial cheque payments are not permitted.
        </p>

        <div className="mt-3">
          <p className="text-xs text-blue-700">
            Required Cheque Amount
          </p>

          <p className="mt-1 text-lg font-bold text-blue-900">
            {money(summary.remainingBalance)}
          </p>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-blue-700">
          Cheque payments are counted as confirmed
          payments only after Admin confirms cheque
          clearance.
        </p>
      </div>
    );
  }

  // ==========================================
  // CREDIT
  // ==========================================

  if (method === "CREDIT") {
    const plannedCash = numberValue(
      summary.plannedCash
    );

    const requestedCredit = numberValue(
      summary.requestedCredit
    );

    return (
      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <h4 className="text-sm font-bold text-amber-900">
          Credit Payment
        </h4>

        <p className="mt-2 text-sm leading-relaxed text-amber-800">
          Partial cash payments may be made to
          the authorized Sales Manager.
          Any unpaid amount remains recorded
          as outstanding credit.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {plannedCash !== null &&
            plannedCash >= 0 && (
              <div className="rounded-lg bg-white p-3">
                <p className="text-xs text-slate-500">
                  Planned Cash Payment
                </p>

                <p className="mt-1 font-bold text-slate-800">
                  {money(plannedCash)}
                </p>
              </div>
            )}

          {requestedCredit !== null &&
            requestedCredit >= 0 && (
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

            <p className="mt-1 font-bold text-amber-800">
              {money(summary.remainingBalance)}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-amber-700">
          Cash collections are recorded by the
          Sales Manager through the existing
          wholesale payment system.
        </p>
      </div>
    );
  }

  // ==========================================
  // BANK TRANSFER
  // ==========================================

  if (method === "BANK_TRANSFER") {
    return (
      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h4 className="text-sm font-bold text-blue-900">
          Bank Transfer Payment
        </h4>

        <p className="mt-2 text-sm leading-relaxed text-blue-800">
          Transfer the full outstanding amount
          after the products have been delivered
          to your shop.
        </p>

        <p className="mt-2 text-sm leading-relaxed text-blue-800">
          Upload the bank transfer slip below.
          Partial bank transfer payments are not
          permitted.
        </p>

        <p className="mt-3 text-xs leading-relaxed text-blue-700">
          Only Admin can verify bank transfers.
          Uploaded slips do not reduce the confirmed
          invoice balance until verification.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
      The selected payment method is currently
      unavailable.
    </div>
  );
}

// =====================================================
// PAYMENT HISTORY
//
// Displays actual saved payment records.
//
// Bank transfer:
// Pending slips remain PENDING_REVIEW.
//
// Cheque:
// APPROVED does not mean cleared.
//
// Confirmed payments are determined by the backend.
// =====================================================

function PaymentHistory({
  receipts,
}) {
  const records = Array.isArray(receipts)
    ? receipts
    : [];

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-bold text-slate-900">
          Payment History
        </h4>

        <span className="text-xs text-slate-500">
          {records.length} record(s)
        </span>
      </div>

      {records.length === 0 ? (
        <div className="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
          No payment records are available
          for this order.
        </div>
      ) : (
        records.map((receipt, index) => {
          const method =
            normalizePaymentMethod(
              receipt.method
            );

          const status =
            normalizeStatus(
              receipt.status
            );

          const isBank =
            method === "BANK_TRANSFER";

          const isCheque =
            method === "CHEQUE";

          const confirmed =
            status === "CONFIRMED" ||
            status === "VERIFIED";

          return (
            <div
              key={
                receipt.id ??
                receipt.receiptId ??
                index
              }
              className="
                mt-3 rounded-xl border
                border-slate-100 bg-slate-50 p-4
                text-sm
              "
            >
              {/* PAYMENT METHOD AND STATUS */}

              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-800">
                    {paymentMethodLabel(
                      receipt.method
                    )}
                  </p>

                  {receipt.id != null && (
                    <p className="mt-1 text-xs text-slate-500">
                      Receipt #{receipt.id}
                    </p>
                  )}
                </div>

                <PaymentStatusBadge
                  status={receipt.status}
                />
              </div>

              {/* ACTUAL PAYMENT AMOUNT */}

              <div className="mt-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-slate-500">
                    {isBank
                      ? "Submitted Amount"
                      : "Payment Amount"}
                  </span>

                  <strong className="text-right text-slate-800">
                    {money(
                      isBank
                        ? receipt.declaredAmount ??
                          receipt.amount
                        : receipt.amount
                    )}
                  </strong>
                </div>

                {/* VERIFIED BANK TRANSFER AMOUNT */}

                {isBank &&
                  confirmed &&
                  receipt.verifiedAmount != null && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500">
                        Verified Amount
                      </span>

                      <strong className="text-right text-green-700">
                        {money(
                          receipt.verifiedAmount
                        )}
                      </strong>
                    </div>
                  )}

                {/* RECEIPT CREATION DATE */}

                {receipt.createdAt && (
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <span className="text-slate-500">
                      Submitted
                    </span>

                    <span className="text-right text-slate-600">
                      {formatDate(
                        receipt.createdAt
                      )}
                    </span>
                  </div>
                )}

                {/* PAYMENT CONFIRMATION DATE */}

                {confirmed &&
                  (
                    receipt.confirmedAt ||
                    receipt.verifiedAt
                  ) && (
                    <div className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-slate-500">
                        Confirmed
                      </span>

                      <span className="text-right text-green-700">
                        {formatDate(
                          receipt.confirmedAt ??
                          receipt.verifiedAt
                        )}
                      </span>
                    </div>
                  )}
              </div>

              {/* BANK TRANSFER APPROVAL STATUS */}

              {isBank && confirmed && (
                <p className="mt-3 text-xs font-semibold text-green-700">
                  Bank transfer confirmed by Admin.
                </p>
              )}

              {isBank &&
                [
                  "PENDING",
                  "PENDING_REVIEW",
                  "APPROVED",
                ].includes(status) && (
                  <p className="mt-3 text-xs font-semibold text-amber-700">
                    Awaiting final Admin verification.
                  </p>
                )}

              {/* CHEQUE CLEARANCE STATUS */}

              {isCheque &&
                status === "APPROVED" && (
                  <p className="mt-3 text-xs font-semibold text-amber-700">
                    Cheque approved. Awaiting clearance.
                  </p>
                )}

              {isCheque && confirmed && (
                <p className="mt-3 text-xs font-semibold text-green-700">
                  Cheque clearance confirmed.
                </p>
              )}

              {/* REJECTION REASON */}

              {status === "REJECTED" && (
                <div className="mt-3 rounded-lg border border-red-100 bg-red-50 p-3">
                  <p className="text-xs font-bold text-red-700">
                    Payment Rejected
                  </p>

                  {receipt.rejectionReason && (
                    <p className="mt-1 break-words text-xs leading-relaxed text-red-700">
                      Reason:{" "}
                      {receipt.rejectionReason}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// =====================================================
// MAIN WHOLESALE CUSTOMER PAYMENT CONTENT
//
// Existing API methods retained:
//
// wholesalePaymentApi.summary(orderId)
//
// wholesalePaymentApi.uploadBankSlip(
//   orderId,
//   amount,
//   file,
//   receiptKey
// )
//
// Uses the existing wholesalePaymentApi.js service.
// =====================================================

function WholesaleCustomerPaymentContent({
  orderId,
}) {
  // ========================================
  // EXISTING PAYMENT STATE
  // ========================================

  const [summary, setSummary] =
    useState(null);

  const [file, setFile] =
    useState(null);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  // ========================================
  // NEW: LOADING AND SUCCESS STATE
  // ========================================

  const [loading, setLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // ========================================
  // EXISTING RECEIPT KEY
  //
  // Preserve the same receipt key when
  // retrying a failed submission.
  //
  // Generate a new receipt key after a
  // successful upload.
  // ========================================

  const [receiptKey, setReceiptKey] =
    useState(
      () => crypto.randomUUID()
    );

  // ========================================
  // REQUEST AND FILE REFERENCES
  // ========================================

  const mountedRef = useRef(false);

  const requestVersionRef =
    useRef(0);

  const submittingRef =
    useRef(false);

  const fileInputRef =
    useRef(null);

  const submittedPayloadRef =
    useRef(null);

  // ========================================
  // LOAD ACTUAL PAYMENT SUMMARY
  //
  // Existing summary API preserved.
  //
  // The newest request takes precedence.
  //
  // No frontend payment balance calculation.
  // ========================================

  const load = useCallback(async () => {
    const requestVersion =
      ++requestVersionRef.current;

    if (mountedRef.current) {
      setLoading(true);

      setLoadError("");
    }

    try {
      if (
        orderId === null ||
        orderId === undefined ||
        !/^[1-9]\d*$/.test(
          String(orderId)
        )
      ) {
        throw new Error(
          "A valid wholesale order ID is required."
        );
      }

      const response =
      await getMyOrderPayment(orderId);
      const result =
        validateSummary(
          response,
          orderId
        );

      if (
        !mountedRef.current ||
        requestVersion !==
          requestVersionRef.current
      ) {
        return null;
      }

      setSummary(result);

      setLoadError("");

      return result;
    } catch (err) {
      if (
        mountedRef.current &&
        requestVersion ===
          requestVersionRef.current
      ) {
        // Do not permit payment submission
        // using an unavailable or stale summary.

        setSummary(null);

        setLoadError(
          err?.message ||
          "Unable to load wholesale payment information."
        );
      }

      return null;
    } finally {
      if (
        mountedRef.current &&
        requestVersion ===
          requestVersionRef.current
      ) {
        setLoading(false);
      }
    }
  }, [orderId]);

  // ========================================
  // INITIAL PAYMENT SUMMARY LOAD
  //
  // Existing initial loading functionality
  // preserved.
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    void load();

    return () => {
      mountedRef.current = false;

      // Invalidate any pending response.

      requestVersionRef.current += 1;
    };
  }, [load]);

  // ========================================
  // ACTUAL CHECKOUT PAYMENT METHOD
  // ========================================

  const checkoutMethod =
    normalizePaymentMethod(
      summary?.checkoutMethod
    );

  const isBankTransfer =
    checkoutMethod === "BANK_TRANSFER";

  // ========================================
  // ACTUAL OUTSTANDING BALANCE
  //
  // IMPORTANT:
  //
  // Do not use an editable amount state.
  //
  // Cash, bank transfer and cheque orders
  // require full outstanding payment.
  //
  // The required bank transfer amount comes
  // directly from summary.remainingBalance.
  //
  // Historical partially paid orders retain
  // their actual recorded outstanding amount.
  // ========================================

  const remainingBalance =
    numberValue(
      summary?.remainingBalance
    );

  const fullyPaid =
    remainingBalance !== null &&
    remainingBalance === 0;

  const validOutstandingBalance =
    validPaymentAmount(
      remainingBalance
    );

  const amount =
    validOutstandingBalance
      ? remainingBalance.toFixed(2)
      : "";

  // ========================================
  // BANK TRANSFER APPROVAL STATUS
  // ========================================

  const bankTransferPending =
    hasPendingBankTransfer(summary);

  const bankTransferRejected =
    bankReceiptsOf(summary).some(
      (receipt) =>
        normalizeStatus(
          receipt.status
        ) === "REJECTED"
    );

  // ========================================
  // VALIDATE SELECTED FILE
  // ========================================

  function handleFileChange(event) {
    if (busy || submittingRef.current) {
      return;
    }

    setError("");

    setSuccess("");

    const selectedFile =
      event.target.files?.[0] || null;

    if (!selectedFile) {
      setFile(null);

      return;
    }

    const validationError =
      validateFile(selectedFile);

    if (validationError) {
      setFile(null);

      setError(validationError);

      event.target.value = "";

      return;
    }

    setFile(selectedFile);
  }

  // ========================================
  // MANUAL PAYMENT SUMMARY REFRESH
  // ========================================

  function handleRefresh() {
    if (
      busy ||
      loading ||
      submittingRef.current
    ) {
      return;
    }

    setError("");

    setSuccess("");

    void load();
  }

  // ========================================
  // UPLOAD BANK TRANSFER SLIP
  //
  // UPDATED STRICT PAYMENT VALIDATION
  //
  // 1. Customer must have selected bank transfer.
  //
  // 2. Order must have an outstanding balance.
  //
  // 3. No pending bank slip may already exist.
  //
  // 4. The uploaded amount must be the full
  //    outstanding amount.
  //
  // 5. Refresh the actual balance before
  //    submitting the bank slip.
  //
  // 6. Preserve the existing receipt key.
  //
  // 7. Do not automatically confirm payments.
  //
  // Backend remains authoritative for:
  //
  // - Customer ownership.
  // - Delivery completion.
  // - Selected payment method.
  // - Exact required payment amount.
  // - Duplicate payment prevention.
  // - Admin verification.
  // ========================================

  async function uploadSlip() {
    // Prevent duplicate button clicks.

    if (
      submittingRef.current ||
      busy ||
      loading
    ) {
      return;
    }

    setError("");

    setSuccess("");

    // --------------------------------------
    // VALIDATE PAYMENT SUMMARY
    // --------------------------------------

    if (!summary || loadError) {
      setError(
        "Refresh the payment information before uploading a bank slip."
      );

      return;
    }

    // --------------------------------------
    // VERIFY CHECKOUT PAYMENT METHOD
    // --------------------------------------

    if (!isBankTransfer) {
      setError(
        "Bank slip uploads are only available for bank transfer orders."
      );

      return;
    }

    // --------------------------------------
    // PREVENT PAYMENT FOR PAID ORDERS
    // --------------------------------------

    if (fullyPaid) {
      setError(
        "This order has already been fully paid."
      );

      return;
    }

    // --------------------------------------
    // PREVENT DUPLICATE PENDING BANK SLIPS
    // --------------------------------------

    if (bankTransferPending) {
      setError(
        "A bank transfer slip is already awaiting Admin approval."
      );

      return;
    }

    // --------------------------------------
    // VALIDATE FULL OUTSTANDING AMOUNT
    // --------------------------------------

    if (!validOutstandingBalance) {
      setError(
        "The required bank transfer amount is unavailable."
      );

      return;
    }

    // --------------------------------------
    // VALIDATE BANK SLIP FILE
    // --------------------------------------

    const validationError =
      validateFile(file);

    if (validationError) {
      setError(validationError);

      return;
    }

    // Preserve the amount displayed when the
    // customer pressed Upload Bank Receipt.

    const displayedAmount =
      remainingBalance;

    const selectedFile = file;

    // --------------------------------------
    // PREVENT CONCURRENT SUBMISSIONS
    // --------------------------------------

    submittingRef.current = true;

    setBusy(true);

    try {
      // ====================================
      // RELOAD CURRENT PAYMENT SUMMARY
      //
      // This prevents uploading a bank slip
      // using an outdated outstanding amount.
      // ====================================

      const latestSummary =
        await load();

      if (!mountedRef.current) {
        return;
      }

      if (!latestSummary) {
        throw new Error(
          "Unable to verify the latest payment information. Please try again."
        );
      }

      const latestMethod =
        normalizePaymentMethod(
          latestSummary.checkoutMethod
        );

      if (
        latestMethod !== "BANK_TRANSFER"
      ) {
        throw new Error(
          "This order no longer supports bank transfer payments."
        );
      }

      const latestBalance =
        numberValue(
          latestSummary.remainingBalance
        );

      // ------------------------------------
      // VERIFY ORDER IS NOT ALREADY PAID
      // ------------------------------------

      if (latestBalance === 0) {
        throw new Error(
          "This order has already been fully paid."
        );
      }

      // ------------------------------------
      // VERIFY NO EXISTING PENDING SLIP
      // ------------------------------------

      if (
        hasPendingBankTransfer(
          latestSummary
        )
      ) {
        throw new Error(
          "A bank slip is already awaiting Admin approval."
        );
      }

      // ------------------------------------
      // VALIDATE ACTUAL LATEST BALANCE
      // ------------------------------------

      if (
        !validPaymentAmount(
          latestBalance
        )
      ) {
        throw new Error(
          "The current outstanding balance is unavailable."
        );
      }

      // ------------------------------------
      // REQUIRE THE SAME DISPLAYED AMOUNT
      //
      // Do not silently submit a different
      // amount if the balance has changed.
      // ------------------------------------

      if (
        Math.round(latestBalance * 100) !==
        Math.round(displayedAmount * 100)
      ) {
        throw new Error(
          "The outstanding balance has changed. Review the updated amount and ensure your bank slip matches it before uploading."
        );
      }

      // ====================================
      // RECEIPT KEY MANAGEMENT
      //
      // Reuse the receipt key for the same
      // payment submission.
      //
      // If the amount or selected file changes
      // after a failed submission, use a new
      // receipt key for that new payload.
      // ====================================

      let submissionKey = receiptKey;

      const previousPayload =
        submittedPayloadRef.current;

      if (
        previousPayload &&
        (
          previousPayload.amount !==
            latestBalance ||

          previousPayload.file !==
            selectedFile
        )
      ) {
        submissionKey =
          crypto.randomUUID();

        setReceiptKey(submissionKey);
      }

      submittedPayloadRef.current = {
        amount: latestBalance,

        file: selectedFile,
      };

      // ====================================
      // EXISTING BANK SLIP UPLOAD API
      //
      // The amount is always the latest full
      // outstanding balance.
      //
      // No customer-entered partial amount.
      // ====================================

      await uploadMyBankSlip(
        orderId,
        selectedFile,
        latestBalance,
        submissionKey
      );

      if (!mountedRef.current) {
        return;
      }

      // ====================================
      // SUCCESSFUL BANK SLIP SUBMISSION
      //
      // Reset the file input and receipt key.
      //
      // Do not set paymentStatus to PAID.
      //
      // Payment remains pending until
      // Admin verification.
      // ====================================

      setFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setReceiptKey(
        crypto.randomUUID()
      );

      submittedPayloadRef.current =
        null;

      setSuccess(
        "Bank transfer slip submitted successfully. Your payment is awaiting Admin approval."
      );

      // ====================================
      // REFRESH EXISTING PAYMENT HISTORY
      //
      // Actual confirmed payment information
      // will be retrieved from Spring Boot.
      //
      // If Admin later confirms the transfer,
      // invoice balances reflect that confirmed
      // payment on the next invoice API request.
      // ====================================

      await load();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err?.message ||
          "Unable to upload the bank transfer slip."
        );
      }
    } finally {
      submittingRef.current = false;

      if (mountedRef.current) {
        setBusy(false);
      }
    }
  }

  // ========================================
  // BANK SLIP UPLOAD AVAILABILITY
  // ========================================

  const canUploadBankSlip =
    Boolean(summary) &&
    isBankTransfer &&
    !fullyPaid &&
    !bankTransferPending &&
    validOutstandingBalance &&
    !loadError;

  const uploadDisabled =
    busy ||
    loading ||
    !canUploadBankSlip ||
    !file ||
    Boolean(validateFile(file));

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section
      className="
        rounded-xl border border-slate-200
        bg-white p-5
      "
      aria-busy={loading || busy}
    >
      {/* ====================================
          HEADER
      ==================================== */}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#17265B]">
            Order #{orderId} — Payments
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            View actual payment information
            for your wholesale order.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || busy}
          className="
            rounded-lg border border-slate-200
            px-3 py-2 text-xs font-semibold
            text-[#3654FF] transition
            hover:bg-blue-50
            disabled:cursor-not-allowed
            disabled:opacity-50
          "
        >
          {loading
            ? "Refreshing..."
            : "Refresh Payments"}
        </button>
      </div>

      {/* ====================================
          INITIAL LOADING
      ==================================== */}

      {loading && !summary && (
        <div
          className="
            mt-5 rounded-xl bg-slate-50
            p-6 text-center text-sm
            text-slate-500
          "
          role="status"
        >
          Loading wholesale payment information...
        </div>
      )}

      {/* ====================================
          SUMMARY LOADING ERROR
      ==================================== */}

      {loadError && (
        <div
          className="
            mt-4 rounded-xl border
            border-red-200 bg-red-50 p-4
          "
          role="alert"
        >
          <p className="text-sm font-semibold text-red-700">
            Unable to load payment information
          </p>

          <p className="mt-1 text-sm text-red-600">
            {loadError}
          </p>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || busy}
            className="
              mt-3 rounded-lg border
              border-red-200 bg-white
              px-4 py-2 text-xs font-semibold
              text-red-700 hover:bg-red-100
              disabled:opacity-50
            "
          >
            Try Again
          </button>
        </div>
      )}

      {/* ====================================
          ACTUAL PAYMENT SUMMARY
      ==================================== */}

      {summary && (
        <>
          {/* PAYMENT METHOD AND STATUS */}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
            <div>
              <p className="text-xs text-slate-500">
                Selected Payment Method
              </p>

              <p className="mt-1 text-sm font-bold text-slate-800">
                {paymentMethodLabel(
                  summary.checkoutMethod
                )}
              </p>
            </div>

            <PaymentStatusBadge
              status={summary.paymentStatus}
            />
          </div>

          {/* ORIGINAL PAYMENT SUMMARY VALUES */}

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 p-3">
              <span className="text-slate-600">
                Order Total
              </span>

              <strong className="text-right text-[#17265B]">
                {money(
                  summary.orderTotal
                )}
              </strong>
            </div>

            <div className="flex items-start justify-between gap-3 rounded-lg bg-green-50 p-3">
              <span className="text-green-700">
                Confirmed Paid
              </span>

              <strong className="text-right text-green-800">
                {money(
                  summary.confirmedPaid
                )}
              </strong>
            </div>

            <div
              className={`
                flex items-start justify-between
                gap-3 rounded-lg p-3
                ${
                  fullyPaid
                    ? "bg-green-50"
                    : "bg-amber-50"
                }
              `}
            >
              <span
                className={
                  fullyPaid
                    ? "font-semibold text-green-700"
                    : "font-semibold text-amber-700"
                }
              >
                Remaining Balance
              </span>

              <strong
                className={
                  fullyPaid
                    ? "text-right text-green-800"
                    : "text-right text-amber-800"
                }
              >
                {money(
                  summary.remainingBalance
                )}
              </strong>
            </div>
          </div>

          {/* ==================================
              PAYMENT METHOD REQUIREMENTS
          ================================== */}

          <PaymentRequirements
            method={checkoutMethod}
            summary={summary}
          />

          {/* ==================================
              BANK TRANSFER PAYMENT SECTION
          ================================== */}

          {isBankTransfer && !fullyPaid && (
            <div className="mt-5 space-y-3">
              <h4 className="font-semibold text-slate-900">
                Upload Bank Transfer Slip
              </h4>

              {/* ==============================
                  PENDING ADMIN APPROVAL
              ============================== */}

              {bankTransferPending && (
                <div
                  className="
                    rounded-xl border
                    border-amber-200
                    bg-amber-50 p-4
                  "
                  role="status"
                >
                  <p className="text-sm font-bold text-amber-800">
                    Awaiting Admin Approval
                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-amber-700">
                    A bank transfer slip has already
                    been submitted for this order.
                    Another bank slip cannot be uploaded
                    while the existing payment is
                    awaiting verification.
                  </p>

                  <p className="mt-2 text-xs text-amber-700">
                    Refresh the payment information
                    to check the latest approval status.
                  </p>
                </div>
              )}

              {/* ==============================
                  UNAVAILABLE BALANCE
              ============================== */}

              {!bankTransferPending &&
                !validOutstandingBalance && (
                  <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                    A valid outstanding balance
                    is required before uploading
                    a bank transfer slip.
                  </div>
                )}

              {/* ==============================
                  PREVIOUS REJECTED BANK SLIP
              ============================== */}

              {bankTransferRejected &&
                canUploadBankSlip && (
                  <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                    <p className="text-sm font-semibold text-red-700">
                      Previous Bank Slip Rejected
                    </p>

                    <p className="mt-1 text-xs leading-relaxed text-red-600">
                      Review the rejection reason
                      in the payment history below
                      and upload a valid bank slip.
                      Contact Admin if money has already
                      been transferred.
                    </p>
                  </div>
                )}

              {/* ==============================
                  BANK TRANSFER UPLOAD FORM
              ============================== */}

              {canUploadBankSlip && (
                <>
                  {/* FULL PAYMENT AMOUNT */}

                  <div>
                    <label
                      htmlFor={`bank-amount-${orderId}`}
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Required Transfer Amount (LKR)
                    </label>

                    <input
                      id={`bank-amount-${orderId}`}
                      type="text"
                      inputMode="decimal"
                      value={amount}
                      readOnly
                      aria-readonly="true"
                      className="
                        w-full cursor-not-allowed
                        rounded-lg border
                        border-slate-200
                        bg-slate-100 p-3
                        font-bold text-[#17265B]
                        outline-none
                      "
                    />

                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      This amount is automatically
                      retrieved from your outstanding
                      order balance and cannot be changed.
                    </p>
                  </div>

                  {/* FULL PAYMENT REQUIREMENT */}

                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
                    <p className="text-sm font-semibold text-blue-800">
                      Full Bank Transfer Required
                    </p>

                    <p className="mt-1 text-lg font-bold text-[#17265B]">
                      {money(remainingBalance)}
                    </p>

                    <p className="mt-2 text-xs leading-relaxed text-blue-700">
                      The bank slip must correspond
                      to the full outstanding amount.
                      Partial bank transfers are not
                      permitted.
                    </p>
                  </div>

                  {/* DELIVERY REQUIREMENT */}

                  <p className="text-xs leading-relaxed text-slate-500">
                    Upload your bank slip only after
                    the order has been delivered.
                    The backend verifies delivery
                    completion before accepting payment.
                  </p>

                  {/* BANK SLIP FILE */}

                  <div>
                    <label
                      htmlFor={`bank-proof-${orderId}`}
                      className="mb-2 block text-sm font-semibold text-slate-700"
                    >
                      Bank Transfer Slip
                    </label>

                    <input
                      ref={fileInputRef}
                      id={`bank-proof-${orderId}`}
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      disabled={busy || loading}
                      onChange={handleFileChange}
                      className="
                        w-full rounded-lg border
                        border-slate-200 p-3
                        text-sm text-slate-600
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
                      Supported formats: JPG, JPEG,
                      PNG and PDF. Maximum size: 5 MB.
                    </p>
                  </div>

                  {/* SELECTED FILE INFORMATION */}

                  {file && (
                    <div className="rounded-lg bg-slate-50 p-3 text-sm">
                      <p className="break-all font-semibold text-slate-700">
                        {file.name}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Selected file size:{" "}
                        {(file.size / 1000).toFixed(1)} KB
                      </p>

                      <button
                        type="button"
                        disabled={busy || loading}
                        onClick={() => {
                          setFile(null);

                          setError("");

                          if (fileInputRef.current) {
                            fileInputRef.current.value = "";
                          }
                        }}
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

                  {/* UPLOAD BUTTON */}

                  <button
                    type="button"
                    disabled={uploadDisabled}
                    onClick={uploadSlip}
                    className="
                      w-full rounded-xl
                      bg-[#3654FF] px-5 py-3
                      text-sm font-semibold
                      text-white transition
                      hover:bg-blue-700
                      disabled:cursor-not-allowed
                      disabled:opacity-50
                    "
                  >
                    {busy
                      ? "Uploading Bank Receipt..."
                      : "Upload Bank Receipt"}
                  </button>

                  <p className="text-xs leading-relaxed text-slate-500">
                    Uploading a bank slip does not
                    automatically confirm your payment.
                    The payment status will be updated
                    after Admin verification.
                  </p>
                </>
              )}
            </div>
          )}

          {/* ==================================
              EXISTING PAYMENT HISTORY
          ================================== */}

          <PaymentHistory
            receipts={summary.receipts}
          />
        </>
      )}

      {/* ====================================
          SUCCESS MESSAGE
      ==================================== */}

      {success && (
        <div
          className="
            mt-4 rounded-xl border
            border-green-200
            bg-green-50 p-4
          "
          role="status"
        >
          <p className="text-sm font-semibold text-green-700">
            {success}
          </p>
        </div>
      )}

      {/* ====================================
          PAYMENT ERROR
      ==================================== */}

      {error && (
        <div
          className="
            mt-4 rounded-xl border
            border-red-200
            bg-red-50 p-4
          "
          role="alert"
        >
          <p className="text-sm text-red-700">
            {error}
          </p>
        </div>
      )}
    </section>
  );
}

// =====================================================
// EXPORTED WHOLESALE CUSTOMER PAYMENTS COMPONENT
//
// Existing component name and orderId prop
// remain unchanged.
//
// The key ensures that payment information,
// selected files and receipt keys are reset
// when switching between wholesale orders.
// =====================================================

export default function WholesaleCustomerPayments({
  orderId,
}) {
  return (
    <WholesaleCustomerPaymentContent
      key={String(orderId ?? "")}
      orderId={orderId}
    />
  );
}