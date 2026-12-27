import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Wallet,
  CheckCircle2,
  CreditCard,
  FileText,
  Upload,
  Download,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

import {
  salesVehicleApi,
} from "../../services/salesVehicleApi";

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_FILE_SIZE = 5_000_000;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

// ==========================================
// CURRENCY FORMATTING
//
// Missing financial amounts remain unknown.
// Do not replace missing values with zero.
// ==========================================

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

// ==========================================
// PAYMENT METHOD LABELS
// ==========================================

const labels = {
  cash: "Cash",
  bank: "Bank Transfer",
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  credit: "Credit",
  confirm: "Confirm with Wholesale Team",
};

// ==========================================
// INPUT STYLING
// ==========================================

const inputClass =
  "w-full rounded-lg border border-slate-200 " +
  "bg-white px-3 py-2.5 text-sm outline-none " +
  "focus:border-blue-400 focus:ring-2 focus:ring-blue-100";

const readOnlyInputClass =
  "w-full cursor-not-allowed rounded-lg " +
  "border border-slate-200 bg-slate-100 " +
  "px-3 py-2.5 text-sm font-bold " +
  "text-[#17265B] outline-none";

// ==========================================
// NORMALIZE PAYMENT METHOD
// ==========================================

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

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

function isBankReceipt(receipt) {
  return (
    normalizeMethod(
      receipt?.method ??
      receipt?.paymentMethod
    ) === "BANK_TRANSFER"
  );
}

function isChequeReceipt(receipt) {
  return (
    normalizeMethod(
      receipt?.method ??
      receipt?.paymentMethod
    ) === "CHEQUE"
  );
}

// ==========================================
// BANK PAYMENT APPROVAL STATUS
//
// Read-only information for Sales Manager.
//
// Only Admin can approve or reject.
// ==========================================

function bankStatusDetails(status) {
  const normalized =
    normalizeStatus(status);

  switch (normalized) {
    case "CONFIRMED":
    case "VERIFIED":
      return {
        label: "Payment Approved by Admin",

        className:
          "bg-emerald-50 text-emerald-700",
      };

    case "APPROVED":
      return {
        label: "Approved by Admin — Awaiting Confirmation",

        className:
          "bg-amber-50 text-amber-700",
      };

    case "PENDING_REVIEW":
    case "PENDING":
      return {
        label: "Awaiting Admin Approval",

        className:
          "bg-amber-50 text-amber-700",
      };

    case "REJECTED":
      return {
        label: "Bank Slip Rejected by Admin",

        className:
          "bg-red-50 text-red-700",
      };

    default:
      return {
        label:
          normalized.replaceAll("_", " ") ||
          "Payment Not Confirmed",

        className:
          "bg-slate-100 text-slate-600",
      };
  }
}

// ==========================================
// READ-ONLY BANK PAYMENT STATUS
// ==========================================

function BankPaymentStatus({ receipt }) {
  const details = bankStatusDetails(
    receipt?.status
  );

  return (
    <div
      className={
        "mt-3 rounded-lg px-3 py-2 " +
        "text-xs font-bold " +
        details.className
      }
    >
      {details.label}
    </div>
  );
}

// ==========================================
// MONETARY VALIDATION
//
// All payment comparisons are performed
// using integer cents.
//
// This avoids floating point comparison
// problems when checking payment amounts.
//
// No invoice balance calculation.
// ==========================================

function toCents(value) {
  if (
    typeof value !== "number" &&
    typeof value !== "string"
  ) {
    return null;
  }

  const text =
    String(value).trim();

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

  if (
    !Number.isSafeInteger(cents)
  ) {
    return null;
  }

  return cents;
}

// ==========================================
// CHECK VALID OUTSTANDING BALANCE
// ==========================================

function validOutstandingBalance(value) {
  const cents = toCents(value);

  return (
    cents !== null &&
    cents > 0
  );
}

// ==========================================
// STRICT PAYMENT AMOUNT VALIDATION
//
// CASH:
// Amount must equal full outstanding balance.
//
// CHEQUE:
// Amount must equal full outstanding balance.
//
// CREDIT:
// Amount must be positive and cannot exceed
// outstanding balance.
//
// BANK TRANSFER:
// Not recorded through Sales Manager.
// ==========================================

function validAmount(
  value,
  remaining,
  paymentMethod
) {
  const amountCents =
    toCents(value);

  const remainingCents =
    toCents(remaining);

  const method =
    normalizeMethod(paymentMethod);

  if (
    amountCents === null ||
    remainingCents === null ||
    amountCents <= 0 ||
    remainingCents <= 0 ||
    amountCents > remainingCents
  ) {
    return false;
  }

  if (
    method === "CASH" ||
    method === "CHEQUE"
  ) {
    return (
      amountCents === remainingCents
    );
  }

  if (method === "CREDIT") {
    return (
      amountCents <= remainingCents
    );
  }

  return false;
}

// ==========================================
// FORMAT REQUIRED PAYMENT AMOUNT
//
// Used for read-only cash and cheque inputs.
// ==========================================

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

// ==========================================
// VALIDATE CHEQUE FILE
//
// Supported proof formats:
//
// JPG
// JPEG
// PNG
// PDF
//
// Maximum size: 5 MB.
//
// Actual file content validation remains
// enforced by Spring Boot.
// ==========================================

function validateChequeFile(file) {
  if (!file) {
    return "Select a cheque proof file.";
  }

  if (file.size <= 0) {
    return "The selected cheque proof is empty.";
  }

  if (file.size > MAX_FILE_SIZE) {
    return "The cheque proof must not exceed 5 MB.";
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
      "Only JPG, JPEG, PNG and PDF " +
      "files are supported."
    );
  }

  return "";
}

// ==========================================
// PAYMENT SUMMARY VALIDATION
//
// Expected existing backend fields:
//
// orderId
// checkoutMethod
// orderTotal
// plannedCash
// requestedCredit
// confirmedPaid
// remainingBalance
// paymentStatus
// receipts
// ==========================================

function validateSummary(
  data,
  orderId
) {
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      "Invalid wholesale payment summary received."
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
      "Wholesale payment history is unavailable."
    );
  }

  return data;
}

// ==========================================
// PENDING CHEQUE VALIDATION
//
// Prevent another cheque submission while
// an existing cheque is awaiting approval
// or clearance.
// ==========================================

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
      ].includes(
        normalizeStatus(receipt.status)
      )
  );
}

// ==========================================
// DOWNLOAD NON-BANK PAYMENT PROOF
//
// Existing cheque proof viewing retained.
//
// Bank slip viewing belongs to Admin.
// ==========================================

async function openProof(receipt) {
  if (isBankReceipt(receipt)) {
    throw new Error(
      "Only the Admin can view bank transfer slips."
    );
  }

  const receiptId =
    receipt.id ??
    receipt.receiptId;

  if (!receiptId) {
    throw new Error(
      "Invalid payment receipt ID."
    );
  }

  const blob =
    await salesVehicleApi.getPaymentProof(
      receiptId
    );

  if (!(blob instanceof Blob)) {
    throw new Error(
      "Invalid payment proof received."
    );
  }

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  const extensions = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "application/pdf": ".pdf",
  };

  const extension =
    extensions[blob.type] || "";

  link.href = url;

  link.download =
    `payment-proof-${receiptId}${extension}`;

  try {
    document.body.appendChild(link);

    link.click();
  } finally {
    link.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

// ==========================================
// MAIN WHOLESALE PAYMENT PANEL CONTENT
//
// Existing salesVehicleApi methods retained:
//
// getPaymentSummary(orderId)
//
// receiveWholesaleCash(
//   orderId,
//   amount,
//   receiptKey
// )
//
// submitCheque(
//   orderId,
//   amount,
//   file,
//   receiptKey
// )
//
// getPaymentProof(receiptId)
// ==========================================

function WholesalePaymentPanelContent({
  order,
  onRecorded,
}) {
  const orderId =
    order.orderId ?? order.id;

  const originalMethod =
    normalizeMethod(
      order.paymentMethod
    );

  const delivered =
    normalizeStatus(
      order.deliveryStatus ||
      order.status
    ) === "DELIVERED";

  // ========================================
  // STATES
  // ========================================

  const [summary, setSummary] =
    useState(null);

  // This editable amount is used only for
  // CREDIT orders.

  const [amount, setAmount] =
    useState("");

  const [file, setFile] =
    useState(null);

  const [busy, setBusy] =
    useState(false);

  const [loading, setLoading] =
    useState(delivered);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [receiptKey, setReceiptKey] =
    useState(() => crypto.randomUUID());

  // ========================================
  // REQUEST MANAGEMENT
  //
  // Prevent duplicate submissions and
  // outdated requests updating the panel.
  // ========================================

  const mountedRef =
    useRef(false);

  const loadingRef =
    useRef(false);

  const submittingRef =
    useRef(false);

  const requestVersionRef =
    useRef(0);

  const fileInputRef =
    useRef(null);

  const submittedPayloadRef =
    useRef(null);

  // ========================================
  // LOAD PAYMENT SUMMARY
  //
  // Retrieves actual financial values from
  // Spring Boot and PostgreSQL.
  //
  // Returns latest summary for submission
  // validation.
  // ========================================

  const load = useCallback(async () => {
    if (!mountedRef.current) {
      return null;
    }

    if (!delivered) {
      setSummary(null);

      setLoading(false);

      return null;
    }

    if (loadingRef.current) {
      return null;
    }

    const requestVersion =
      ++requestVersionRef.current;

    loadingRef.current = true;

    setLoading(true);

    setError("");

    const isCurrentRequest = () =>
      mountedRef.current &&
      requestVersionRef.current ===
        requestVersion;

    try {
      if (
        orderId == null ||
        !/^[1-9]\d*$/.test(
          String(orderId)
        )
      ) {
        throw new Error(
          "A valid wholesale order ID is required."
        );
      }

      const data =
        await salesVehicleApi.getPaymentSummary(
          orderId
        );

      const validated =
        validateSummary(
          data,
          orderId
        );

      if (!isCurrentRequest()) {
        return null;
      }

      setSummary(validated);

      setError("");

      return validated;
    } catch (err) {
      if (isCurrentRequest()) {
        // Do not permit payment collection
        // using unavailable financial data.

        setSummary(null);

        setError(
          err?.message ||
          "Unable to load payment information."
        );
      }

      return null;
    } finally {
      if (
        requestVersionRef.current ===
        requestVersion
      ) {
        loadingRef.current = false;

        if (mountedRef.current) {
          setLoading(false);
        }
      }
    }
  }, [
    orderId,
    delivered,
  ]);

  // ========================================
  // INITIAL PAYMENT SUMMARY
  //
  // Also supports React StrictMode.
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    void load();

    return () => {
      mountedRef.current = false;

      requestVersionRef.current += 1;

      loadingRef.current = false;
    };
  }, [load]);

  // ========================================
  // ACTUAL CHECKOUT PAYMENT METHOD
  //
  // Prefer the verified backend summary.
  //
  // Fall back to the original order method
  // only for display before summary loads.
  // ========================================

  const normalizedMethod =
    normalizeMethod(
      summary?.checkoutMethod ??
      originalMethod
    );

  const method =
    normalizedMethod.toLowerCase();

  const isCash =
    normalizedMethod === "CASH";

  const isCredit =
    normalizedMethod === "CREDIT";

  const isCheque =
    normalizedMethod === "CHEQUE";

  const isBank =
    normalizedMethod === "BANK_TRANSFER";

  // ========================================
  // DETECT PAYMENT METHOD MISMATCH
  //
  // Prevent payment submission if the
  // displayed order and backend summary
  // contain different checkout methods.
  // ========================================

  const summaryMethod =
    normalizeMethod(
      summary?.checkoutMethod
    );

  const methodMismatch =
    Boolean(
      summary &&
      originalMethod &&
      summaryMethod &&
      originalMethod !== summaryMethod
    );

  // ========================================
  // AUTO REFRESH BANK PAYMENT STATUS
  //
  // Existing 15-second automatic refresh
  // functionality preserved.
  //
  // Sales Manager sees updated status after
  // Admin verification.
  // ========================================

  useEffect(() => {
    if (!delivered || !isBank) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      if (
        document.visibilityState !==
          "visible" ||

        submittingRef.current ||

        loadingRef.current ||

        busy
      ) {
        return;
      }

      void load();
    }, 15000);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    delivered,
    isBank,
    busy,
    load,
  ]);

  // ========================================
  // ACTUAL PAYMENT DETAILS
  //
  // No independent outstanding balance
  // calculation.
  //
  // Preserve backend confirmed payment
  // amounts and original order totals.
  // ========================================

  const total =
    summary?.orderTotal ??
    order.orderTotal;

  const confirmedPaid =
    summary?.confirmedPaid ??
    null;

  const remaining =
    numberValue(
      summary?.remainingBalance
    );

  const plannedCash =
    summary?.plannedCash ??
    order.creditCashAmount ??
    null;

  const requestedCredit =
    summary?.requestedCredit ??
    order.requestedCredit ??
    null;

  const receipts = Array.isArray(
    summary?.receipts
  )
    ? summary.receipts
    : [];

  const fullyPaid =
    Boolean(summary) &&
    remaining !== null &&
    remaining === 0;

  const validBalance =
    validOutstandingBalance(
      remaining
    );

  // ========================================
  // BANK TRANSFER RECEIPTS
  // ========================================

  const bankReceipts =
    receipts.filter(isBankReceipt);

  const pendingBank =
    bankReceipts.some(
      (receipt) =>
        [
          "PENDING",
          "PENDING_REVIEW",
          "APPROVED",
        ].includes(
          normalizeStatus(
            receipt.status
          )
        )
    );

  const approvedBank =
    bankReceipts.some(
      (receipt) =>
        [
          "VERIFIED",
          "CONFIRMED",
        ].includes(
          normalizeStatus(
            receipt.status
          )
        )
    );

  const rejectedBank =
    bankReceipts.some(
      (receipt) =>
        normalizeStatus(
          receipt.status
        ) === "REJECTED"
    );

  // ========================================
  // PENDING CHEQUE
  // ========================================

  const pendingCheque =
    hasPendingCheque(summary);

  // ========================================
  // STRICT PAYMENT AMOUNT
  //
  // CASH:
  // Automatically use full outstanding.
  //
  // CHEQUE:
  // Automatically use full outstanding.
  //
  // CREDIT:
  // Use editable actual received amount.
  //
  // BANK:
  // No Sales Manager amount submission.
  // ========================================

  const fixedAmount =
    requiredAmount(remaining);

  const paymentAmount =
    isCredit
      ? amount
      : isCash || isCheque
        ? fixedAmount
        : "";

  const amountIsValid =
    Boolean(summary) &&
    !methodMismatch &&
    validAmount(
      paymentAmount,
      remaining,
      normalizedMethod
    );

  // ========================================
  // PAYMENT FORM AVAILABILITY
  // ========================================

  const collectionAvailable =
    delivered &&
    Boolean(summary) &&
    !methodMismatch &&
    validBalance &&
    !fullyPaid;

  // ========================================
  // CHANGE CREDIT PAYMENT AMOUNT
  //
  // Only CREDIT orders allow manual amount
  // changes.
  //
  // Cash and cheque amounts cannot be edited.
  // ========================================

  function changeAmount(value) {
    if (
      busy ||
      loading ||
      submittingRef.current ||
      !isCredit
    ) {
      return;
    }

    const nextValue =
      String(value);

    if (nextValue === amount) {
      return;
    }

    setAmount(nextValue);

    // A genuinely changed credit amount
    // represents a different payment payload.

    setReceiptKey(
      crypto.randomUUID()
    );

    submittedPayloadRef.current = null;

    setError("");

    setMessage("");
  }

  // ========================================
  // SELECT CHEQUE PROOF
  // ========================================

  function handleChequeFileChange(event) {
    if (
      busy ||
      loading ||
      submittingRef.current
    ) {
      return;
    }

    setError("");

    setMessage("");

    const selectedFile =
      event.target.files?.[0] ||
      null;

    if (!selectedFile) {
      setFile(null);

      return;
    }

    const validationError =
      validateChequeFile(
        selectedFile
      );

    if (validationError) {
      setFile(null);

      event.target.value = "";

      setError(validationError);

      return;
    }

    setFile(selectedFile);

    // A newly selected proof represents
    // a changed cheque submission.

    setReceiptKey(
      crypto.randomUUID()
    );

    submittedPayloadRef.current = null;
  }

  // ========================================
  // MANUAL PAYMENT REFRESH
  // ========================================

  function handleRefresh() {
    if (
      busy ||
      loadingRef.current ||
      submittingRef.current
    ) {
      return;
    }

    void load();
  }

  // ========================================
  // NOTIFY SALES DASHBOARD
  //
  // Existing onRecorded callback retained.
  //
  // Today's Cash and Sales Manager payment
  // reports can refresh after collection.
  // ========================================

  async function notifyDashboard() {
    if (!onRecorded) {
      return;
    }

    try {
      await onRecorded();
    } catch {
      if (mountedRef.current) {
        setError(
          "Payment was saved, but dashboard " +
          "refresh failed. Please refresh the page."
        );
      }
    }
  }

  // ========================================
  // RECEIPT KEY MANAGEMENT
  //
  // Preserve the same receipt UUID for
  // identical submission retries.
  //
  // Generate a new key only for a changed
  // payment payload or successful submission.
  // ========================================

  function getSubmissionKey({
    type,
    amount,
    file = null,
  }) {
    const amountCents =
      toCents(amount);

    const previous =
      submittedPayloadRef.current;

    if (
      previous &&
      previous.type === type &&
      previous.amountCents ===
        amountCents &&
      previous.file === file
    ) {
      return previous.key;
    }

    const key = previous
      ? crypto.randomUUID()
      : receiptKey;

    submittedPayloadRef.current = {
      type,

      amountCents,

      file,

      key,
    };

    if (key !== receiptKey) {
      setReceiptKey(key);
    }

    return key;
  }

  // ========================================
  // RESET SUCCESSFUL PAYMENT FORM
  // ========================================

  function resetPaymentForm() {
    setAmount("");

    setFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setReceiptKey(
      crypto.randomUUID()
    );

    submittedPayloadRef.current =
      null;
  }

  // ========================================
  // REFRESH AND VALIDATE CURRENT PAYMENT
  //
  // Retrieve the latest backend information
  // before recording money.
  //
  // Never silently change the amount that
  // the Sales Manager intends to record.
  //
  // If the outstanding balance changes,
  // stop submission and ask the user to
  // review the updated information.
  // ========================================

  async function validateLatestPayment({
    expectedMethod,

    submittedAmount,

    displayedRemaining,

    cheque = false,
  }) {
    const latestSummary =
      await load();

    if (!mountedRef.current) {
      return null;
    }

    if (!latestSummary) {
      throw new Error(
        "Unable to verify current payment information. " +
        "Please refresh and try again."
      );
    }

    const latestMethod =
      normalizeMethod(
        latestSummary.checkoutMethod ??
        originalMethod
      );

    if (
      latestMethod !== expectedMethod
    ) {
      throw new Error(
        "The selected payment method has changed. " +
        "Refresh the order before collecting payment."
      );
    }

    const latestRemaining =
      numberValue(
        latestSummary.remainingBalance
      );

    if (latestRemaining === 0) {
      throw new Error(
        "This wholesale order has already been fully paid."
      );
    }

    if (
      !validOutstandingBalance(
        latestRemaining
      )
    ) {
      throw new Error(
        "The current outstanding balance is unavailable."
      );
    }

    if (
      toCents(latestRemaining) !==
      toCents(displayedRemaining)
    ) {
      throw new Error(
        "The outstanding balance has changed. " +
        "Review the latest amount before recording payment."
      );
    }

    if (
      !validAmount(
        submittedAmount,
        latestRemaining,
        expectedMethod
      )
    ) {
      if (expectedMethod === "CREDIT") {
        throw new Error(
          "The actual cash received must be positive " +
          "and cannot exceed the outstanding credit balance."
        );
      }

      throw new Error(
        "The payment must equal the full outstanding balance."
      );
    }

    if (
      cheque &&
      hasPendingCheque(latestSummary)
    ) {
      throw new Error(
        "A cheque is already awaiting Admin review " +
        "or bank clearance."
      );
    }

    return latestSummary;
  }

  // ========================================
  // CASH RECEIVED
  //
  // UPDATED PAYMENT REQUIREMENTS:
  //
  // CASH:
  // Full outstanding payment is mandatory.
  //
  // CREDIT:
  // Partial or full cash payment is allowed.
  //
  // BANK / CHEQUE:
  // Cash collection is not permitted.
  // ========================================

  async function receiveCash() {
    if (
      busy ||
      loading ||
      submittingRef.current ||
      !collectionAvailable ||
      !amountIsValid ||
      !(isCash || isCredit)
    ) {
      return;
    }

    const selectedMethod =
      normalizedMethod;

    const submittedAmount =
      paymentAmount;

    const displayedRemaining =
      remaining;

    submittingRef.current = true;

    setBusy(true);

    setError("");

    setMessage("");

    try {
      // ====================================
      // CHECK LATEST PAYMENT SUMMARY
      // ====================================

      const latestSummary =
        await validateLatestPayment({
          expectedMethod:
            selectedMethod,

          submittedAmount,

          displayedRemaining,
        });

      if (
        !latestSummary ||
        !mountedRef.current
      ) {
        return;
      }

      // ====================================
      // ACTUAL CASH CONFIRMATION
      //
      // Do not record cash automatically.
      //
      // Sales Manager must confirm actual
      // physical cash received.
      // ====================================

      const confirmed = window.confirm(
        `Have you actually received ${money(
          submittedAmount
        )} in cash for order #${orderId}?`
      );

      if (!confirmed) {
        return;
      }

      const submissionKey =
        getSubmissionKey({
          type: "CASH",

          amount: submittedAmount,
        });

      // ====================================
      // EXISTING CASH COLLECTION API
      //
      // Signature preserved.
      //
      // Backend updates confirmed payments
      // and existing cash collection records.
      // ====================================

      await salesVehicleApi.receiveWholesaleCash(
        orderId,

        submittedAmount,

        submissionKey
      );

      if (mountedRef.current) {
        setMessage(
          "Cash received and recorded successfully."
        );

        resetPaymentForm();

        await load();
      }

      await notifyDashboard();
    } catch (err) {
      // Keep the receipt key for an
      // identical retry.

      if (mountedRef.current) {
        setError(
          err?.message ||
          "Unable to record wholesale cash payment."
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
  // SUBMIT CHEQUE FOR ADMIN REVIEW
  //
  // UPDATED:
  //
  // Cheque amount must equal the full
  // outstanding order balance.
  //
  // Partial cheque payments are prohibited.
  //
  // Payment remains unconfirmed until
  // Admin confirms bank clearance.
  // ========================================

  async function submitCheque() {
    if (
      busy ||
      loading ||
      submittingRef.current ||
      !collectionAvailable ||
      !isCheque ||
      !amountIsValid ||
      !file ||
      pendingCheque
    ) {
      return;
    }

    const validationError =
      validateChequeFile(file);

    if (validationError) {
      setError(validationError);

      return;
    }

    const submittedAmount =
      fixedAmount;

    const displayedRemaining =
      remaining;

    const selectedFile =
      file;

    submittingRef.current = true;

    setBusy(true);

    setError("");

    setMessage("");

    try {
      // ====================================
      // VERIFY CURRENT OUTSTANDING BALANCE
      // ====================================

      const latestSummary =
        await validateLatestPayment({
          expectedMethod: "CHEQUE",

          submittedAmount,

          displayedRemaining,

          cheque: true,
        });

      if (
        !latestSummary ||
        !mountedRef.current
      ) {
        return;
      }

      // ====================================
      // CONFIRM ACTUAL CHEQUE AMOUNT
      // ====================================

      const confirmed = window.confirm(
        `Confirm that the actual cheque is worth ${money(
          submittedAmount
        )} and submit it for wholesale order #${orderId} ` +
        "to the Admin?"
      );

      if (!confirmed) {
        return;
      }

      const submissionKey =
        getSubmissionKey({
          type: "CHEQUE",

          amount: submittedAmount,

          file: selectedFile,
        });

      // ====================================
      // EXISTING CHEQUE SUBMISSION API
      //
      // Signature preserved.
      // ====================================

      await salesVehicleApi.submitCheque(
        orderId,

        submittedAmount,

        selectedFile,

        submissionKey
      );

      if (mountedRef.current) {
        setMessage(
          "Cheque submitted for Admin review. " +
          "Payment has not been confirmed yet."
        );

        resetPaymentForm();

        await load();
      }

      await notifyDashboard();
    } catch (err) {
      // Preserve receipt key for the same
      // cheque submission retry.

      if (mountedRef.current) {
        setError(
          err?.message ||
          "Unable to submit cheque for Admin review."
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
  // BANK TRANSFER VERIFICATION
  //
  // Sales Manager remains read-only.
  //
  // No verifyBank() function.
  // No verifyBankTransfer() API call.
  // No bank approval button.
  //
  // Only Admin can approve bank transfers.
  // ========================================

  // ========================================
  // VIEW NON-BANK PAYMENT PROOF
  //
  // Existing cheque proof viewing retained.
  // ========================================

  async function handleOpenProof(receipt) {
    setError("");

    if (isBankReceipt(receipt)) {
      setError(
        "Only the Admin can view bank transfer slips."
      );

      return;
    }

    try {
      await openProof(receipt);
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err?.message ||
          "Unable to download payment proof."
        );
      }
    }
  }

  // ========================================
  // RENDER PAYMENT PANEL
  // ========================================

  return (
    <section
      className="
        mt-5 rounded-xl border
        border-blue-100 bg-blue-50 p-5
      "
      aria-busy={loading || busy}
    >

      {/* ================================== */}
      {/* HEADER                             */}
      {/* ================================== */}

      <div className="flex items-center gap-2">

        <Wallet
          size={20}
          className="text-blue-600"
        />

        <h3 className="font-bold text-slate-800">
          Wholesale Payment
        </h3>

      </div>

      {/* ================================== */}
      {/* SELECTED PAYMENT METHOD            */}
      {/* ================================== */}

      <div className="mt-4 space-y-2 text-sm text-slate-700">

        <p>
          <strong>
            Selected Method:
          </strong>{" "}

          {labels[method] ||
            method ||
            "Not specified"}
        </p>

        <p>
          <strong>
            Order Total:
          </strong>{" "}

          {money(total)}
        </p>

        <p>
          <strong>
            Payment Status:
          </strong>{" "}

          {summary?.paymentStatus ||
            order.paymentStatus ||
            "PENDING"}
        </p>

        {/* CREDIT ORDER INFORMATION */}

        {isCredit && (
          <div className="mt-3 space-y-2 rounded-lg bg-white p-3">

            <p>
              <strong>
                Planned Cash:
              </strong>{" "}

              {money(plannedCash)}
            </p>

            <p>
              <strong>
                Requested Credit:
              </strong>{" "}

              {money(requestedCredit)}
            </p>

            <p className="text-xs text-slate-500">
              Planned cash is not counted as paid
              until actual receipt is confirmed.
            </p>

            <p className="text-xs leading-relaxed text-slate-500">
              Partial cash payments are permitted
              only for credit orders.
            </p>

          </div>
        )}

      </div>

      {/* ================================== */}
      {/* PAYMENT METHOD MISMATCH             */}
      {/* ================================== */}

      {methodMismatch && (
        <div
          role="alert"
          className="
            mt-4 flex items-start gap-2
            rounded-lg bg-red-50 p-3
            text-sm text-red-700
          "
        >

          <AlertTriangle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <p>
            The payment method returned by the
            backend differs from the current
            order information. Refresh the
            dashboard before collecting payment.
          </p>

        </div>
      )}

      {/* ================================== */}
      {/* NOT DELIVERED                       */}
      {/* ================================== */}

      {!delivered && (
        <div className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">

          <AlertTriangle
            size={18}
            className="shrink-0"
          />

          <p>
            Payment collection becomes available
            after the delivery person marks this
            wholesale order as Delivered.
          </p>

        </div>
      )}

      {/* ================================== */}
      {/* DELIVERED ORDER                     */}
      {/* ================================== */}

      {delivered && (
        <>

          {/* LOADING */}

          {loading && !summary && (
            <p
              role="status"
              className="mt-4 text-sm text-slate-500"
            >
              Loading payment records...
            </p>
          )}

          {/* REFRESH */}

          <button
            type="button"
            disabled={busy || loading}
            onClick={handleRefresh}
            className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-blue-600 disabled:opacity-50"
          >

            <RefreshCw
              size={14}
              className={
                loading
                  ? "animate-spin"
                  : ""
              }
            />

            {loading
              ? "Refreshing Payment Details..."
              : "Refresh Payment Details"}

          </button>

          {/* ================================== */}
          {/* ACTUAL PAYMENT BALANCES            */}
          {/* ================================== */}

          {summary && (
            <div className="mt-4 grid gap-3 rounded-lg bg-white p-4 sm:grid-cols-2">

              <div>

                <p className="text-xs text-slate-500">
                  Confirmed Paid
                </p>

                <p className="mt-1 text-lg font-bold text-emerald-700">
                  {money(confirmedPaid)}
                </p>

              </div>

              <div>

                <p className="text-xs text-slate-500">
                  Remaining Balance
                </p>

                <p
                  className={`
                    mt-1 text-lg font-bold
                    ${
                      fullyPaid
                        ? "text-emerald-700"
                        : "text-rose-600"
                    }
                  `}
                >
                  {money(remaining)}
                </p>

              </div>

            </div>
          )}

          {/* ================================== */}
          {/* UNAVAILABLE PAYMENT BALANCE        */}
          {/* ================================== */}

          {summary &&
            !fullyPaid &&
            !validBalance && (

              <div
                role="alert"
                className="
                  mt-4 flex items-start gap-2
                  rounded-lg bg-red-50 p-3
                  text-sm text-red-700
                "
              >

                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0"
                />

                <p>
                  A valid outstanding balance is
                  required before recording payment.
                  Refresh the payment details.
                </p>

              </div>
            )}

          {/* ================================== */}
          {/* CASH AND CREDIT ORDERS             */}
          {/*                                    */}
          {/* CASH = FULL OUTSTANDING            */}
          {/* CREDIT = PARTIAL OR FULL CASH      */}
          {/* ================================== */}

          {collectionAvailable &&
            (isCash || isCredit) && (

              <div className="mt-5 space-y-3 rounded-lg bg-white p-4">

                <div className="flex items-center gap-2">

                  <CheckCircle2
                    size={18}
                    className="text-emerald-600"
                  />

                  <h4 className="font-bold">
                    Cash Collection
                  </h4>

                </div>

                {/* ============================ */}
                {/* CASH PAYMENT REQUIREMENT     */}
                {/* ============================ */}

                {isCash && (

                  <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3">

                    <p className="text-sm font-bold text-emerald-800">
                      Full Cash Payment Required
                    </p>

                    <p className="mt-2 text-xs leading-relaxed text-emerald-700">
                      This order was placed using
                      the cash payment method.
                      The full outstanding amount
                      must be received in cash.
                      Partial payments are not allowed.
                    </p>

                  </div>
                )}

                {/* ============================ */}
                {/* CREDIT PAYMENT REQUIREMENT   */}
                {/* ============================ */}

                {isCredit && (

                  <div className="rounded-lg border border-amber-100 bg-amber-50 p-3">

                    <p className="text-sm font-bold text-amber-800">
                      Credit Cash Collection
                    </p>

                    <p className="mt-2 text-xs leading-relaxed text-amber-700">
                      Enter only the actual cash
                      received from the customer.
                      Partial or full cash payment
                      is permitted up to the current
                      outstanding credit balance.
                    </p>

                  </div>
                )}

                <label className="block text-sm font-semibold">

                  {isCash
                    ? "Required Full Cash Payment (LKR)"
                    : "Actual Cash Received (LKR)"}

                </label>

                {/* ============================ */}
                {/* CASH: READ-ONLY AMOUNT       */}
                {/* ============================ */}

                {isCash && (

                  <input
                    type="text"
                    inputMode="decimal"
                    value={fixedAmount}
                    readOnly
                    aria-readonly="true"
                    aria-label="Required full cash payment"
                    className={readOnlyInputClass}
                  />

                )}

                {/* ============================ */}
                {/* CREDIT: EDITABLE AMOUNT      */}
                {/* ============================ */}

                {isCredit && (

                  <input
                    type="number"
                    min="0.01"
                    max={remaining}
                    step="0.01"
                    value={amount}
                    disabled={busy || loading}
                    onChange={(event) =>
                      changeAmount(
                        event.target.value
                      )
                    }
                    placeholder="Enter actual cash received"
                    aria-label="Actual credit cash payment"
                    className={inputClass}
                  />

                )}

                {/* INVALID CREDIT PAYMENT AMOUNT */}

                {isCredit &&
                  amount !== "" &&
                  !amountIsValid && (

                    <p className="text-xs text-red-600">

                      Enter a valid positive amount
                      not exceeding{" "}
                      {money(remaining)}.

                    </p>
                  )}

                {/* FULL CASH AMOUNT EXPLANATION */}

                {isCash && (

                  <p className="text-xs text-slate-500">
                    The required amount is automatically
                    retrieved from the backend and
                    cannot be changed.
                  </p>

                )}

                {/* RECORD ACTUAL CASH RECEIVED */}

                <button
                  type="button"
                  disabled={
                    busy ||
                    loading ||
                    !amountIsValid ||
                    !collectionAvailable
                  }
                  onClick={receiveCash}
                  className="
                    flex w-full items-center
                    justify-center gap-2 rounded-lg
                    bg-emerald-600 px-5 py-3
                    font-bold text-white
                    hover:bg-emerald-700
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >

                  <CheckCircle2 size={18} />

                  {busy
                    ? "Saving..."
                    : isCash
                      ? "Confirm Full Cash Received"
                      : "Cash Received"}

                </button>

                {/* CASH COLLECTION INFORMATION */}

                {isCash && (

                  <p className="text-xs leading-relaxed text-slate-500">
                    Confirm this payment only after
                    receiving the entire required
                    cash amount from the customer.
                  </p>

                )}

                {/* EXISTING CREDIT INFORMATION */}

                {isCredit && (

                  <p className="text-xs text-slate-500">
                    Confirmed cash reduces the
                    customer's remaining credit
                    balance and increases
                    Today's Cash.
                  </p>

                )}

              </div>
            )}

          {/* ================================== */}
          {/* BANK TRANSFER                      */}
          {/* ADMIN APPROVAL — READ ONLY         */}
          {/* ================================== */}

          {summary && isBank && (

            <div className="mt-5 rounded-lg border border-blue-100 bg-white p-4">

              <div className="flex items-center gap-2">

                <CreditCard
                  size={18}
                  className="text-blue-600"
                />

                <h4 className="font-bold">
                  Bank Transfer
                </h4>

              </div>

              <p className="mt-2 text-xs text-slate-500">
                The wholesale customer uploads
                the bank transfer slip through
                their dashboard after delivery.
              </p>

              <p className="mt-2 text-xs text-slate-500">
                Only the Admin can review bank
                slips, verify the transferred
                amount and approve or reject
                bank payments.
              </p>

              {/* FULL BANK TRANSFER REQUIREMENT */}

              {!fullyPaid && validBalance && (

                <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-4">

                  <p className="text-sm font-bold text-blue-900">
                    Full Bank Transfer Required
                  </p>

                  <p className="mt-2 text-xs text-blue-700">
                    Required Outstanding Transfer
                  </p>

                  <p className="mt-1 text-lg font-bold text-[#17265B]">
                    {money(remaining)}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-blue-700">
                    The customer must transfer
                    the full outstanding amount.
                    Partial bank transfer payments
                    are not permitted.
                  </p>

                </div>

              )}

              {/* NO BANK SLIP */}

              {bankReceipts.length === 0 &&
                !fullyPaid && (

                  <div className="mt-4 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-700">

                    <AlertTriangle
                      size={18}
                      className="shrink-0"
                    />

                    Waiting for the customer to
                    upload the bank transfer slip.

                  </div>
                )}

              {/* PENDING ADMIN APPROVAL */}

              {pendingBank && (

                <div className="mt-4 rounded-lg border border-amber-100 bg-amber-50 p-4">

                  <div className="flex items-center gap-2 font-bold text-amber-700">

                    <AlertTriangle size={18} />

                    Awaiting Admin Approval

                  </div>

                  <p className="mt-2 text-xs text-amber-700">
                    The customer has submitted a
                    bank transfer receipt.
                    Payment will be confirmed
                    after Admin verification.
                  </p>

                </div>

              )}

              {/* APPROVED BANK TRANSFER */}

              {approvedBank && (

                <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 p-4">

                  <div className="flex items-center gap-2 font-bold text-emerald-700">

                    <CheckCircle2 size={20} />

                    Payment Approved by Admin

                  </div>

                  <p className="mt-2 text-sm text-emerald-700">
                    At least one bank transfer
                    receipt has been verified
                    by the administration team.
                  </p>

                  <div className="mt-3 space-y-2 border-t border-emerald-200 pt-3 text-sm">

                    <div className="flex justify-between gap-3">

                      <span>
                        Confirmed Paid
                      </span>

                      <strong>
                        {money(confirmedPaid)}
                      </strong>

                    </div>

                    <div className="flex justify-between gap-3">

                      <span>
                        Remaining Balance
                      </span>

                      <strong>
                        {money(remaining)}
                      </strong>

                    </div>

                  </div>

                  {fullyPaid && (

                    <p className="mt-3 text-xs font-bold text-emerald-800">
                      The full required payment
                      has been confirmed.
                    </p>

                  )}

                </div>

              )}

              {/* REJECTED BANK SLIP */}

              {rejectedBank && (

                <div className="mt-4 rounded-lg border border-red-100 bg-red-50 p-4">

                  <div className="flex items-center gap-2 font-bold text-red-700">

                    <AlertTriangle size={18} />

                    Bank Slip Rejected by Admin

                  </div>

                  <p className="mt-2 text-xs text-red-700">
                    A submitted bank slip has
                    been rejected. The customer
                    can check the payment details
                    and upload corrected proof
                    where appropriate.
                  </p>

                </div>

              )}

              {/* READ-ONLY NOTICE */}

              <div className="mt-4 rounded-lg bg-slate-50 p-3">

                <p className="text-xs font-semibold text-slate-500">
                  Admin Approval Required
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Bank transfer information is
                  read-only for Sales Managers.
                  Payment status updates automatically
                  after Admin approval.
                </p>

              </div>

            </div>

          )}

          {/* ================================== */}
          {/* CHEQUE SUBMISSION                  */}
          {/*                                    */}
          {/* FULL OUTSTANDING AMOUNT REQUIRED   */}
          {/* ================================== */}

          {collectionAvailable &&
            isCheque && (

              <div className="mt-5 space-y-3 rounded-lg bg-white p-4">

                <div className="flex items-center gap-2">

                  <FileText
                    size={18}
                    className="text-blue-600"
                  />

                  <h4 className="font-bold">
                    Cheque Collection
                  </h4>

                </div>

                {/* FULL CHEQUE PAYMENT REQUIREMENT */}

                <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">

                  <p className="text-sm font-bold text-blue-900">
                    Full Cheque Payment Required
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-blue-700">
                    This order was placed using
                    the cheque payment method.
                    The cheque must cover the
                    entire outstanding balance.
                    Partial cheque payments
                    are not permitted.
                  </p>

                </div>

                {/* PENDING CHEQUE */}

                {pendingCheque ? (

                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">

                    A cheque has already been
                    submitted and is awaiting
                    Admin review or bank clearance.
                    Another cheque cannot be
                    submitted until the existing
                    payment is resolved.

                  </p>

                ) : (

                  <>

                    <label className="block text-sm font-semibold">
                      Required Cheque Amount (LKR)
                    </label>

                    {/* ======================== */}
                    {/* READ-ONLY CHEQUE AMOUNT  */}
                    {/* ======================== */}

                    <input
                      type="text"
                      inputMode="decimal"
                      value={fixedAmount}
                      readOnly
                      aria-readonly="true"
                      aria-label="Required full cheque amount"
                      className={readOnlyInputClass}
                    />

                    <p className="text-xs leading-relaxed text-slate-500">
                      This amount is automatically
                      retrieved from the current
                      outstanding order balance
                      and cannot be changed.
                    </p>

                    {/* ======================== */}
                    {/* CHEQUE PHOTO / PROOF     */}
                    {/* ======================== */}

                    <label className="block text-sm font-semibold">
                      Upload Cheque Photo
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      disabled={busy || loading}
                      onChange={
                        handleChequeFileChange
                      }
                      aria-label="Upload cheque proof"
                      className={inputClass}
                    />

                    <p className="text-xs text-slate-500">
                      Supported formats: JPG, JPEG,
                      PNG and PDF. Maximum size: 5 MB.
                    </p>

                    {/* SELECTED FILE */}

                    {file && (

                      <div className="rounded-lg bg-slate-50 p-3">

                        <p className="break-all text-sm font-medium text-slate-700">
                          {file.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">

                          File size:{" "}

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
                          className="mt-2 text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                        >
                          Remove Selected File
                        </button>

                      </div>

                    )}

                    {/* SUBMIT CHEQUE */}

                    <button
                      type="button"
                      disabled={
                        busy ||
                        loading ||
                        !file ||
                        !amountIsValid ||
                        pendingCheque ||
                        !collectionAvailable ||
                        Boolean(
                          validateChequeFile(file)
                        )
                      }
                      onClick={submitCheque}
                      className="
                        flex w-full items-center
                        justify-center gap-2 rounded-lg
                        bg-blue-600 px-5 py-3
                        font-bold text-white
                        hover:bg-blue-700
                        disabled:cursor-not-allowed
                        disabled:opacity-50
                      "
                    >

                      <Upload size={18} />

                      {busy
                        ? "Uploading..."
                        : "Submit Cheque for Admin"}

                    </button>

                    <p className="text-xs text-slate-500">
                      Submitting a cheque does not
                      confirm payment. Admin review
                      and bank clearance are required.
                    </p>

                  </>

                )}

              </div>
            )}

          {/* ================================== */}
          {/* PAYMENT HISTORY                    */}
          {/*                                    */}
          {/* Existing actual records retained.  */}
          {/* ================================== */}

          {summary && (

            <div className="mt-5">

              <h4 className="mb-3 font-bold text-slate-800">
                Payment History
              </h4>

              {receipts.length === 0 ? (

                <p className="text-sm text-slate-500">
                  No payment records yet.
                </p>

              ) : (

                <div className="space-y-3">

                  {receipts.map((receipt, index) => {

                    const bankReceipt =
                      isBankReceipt(receipt);

                    const chequeReceipt =
                      isChequeReceipt(receipt);

                    const receiptId =
                      receipt.id ??
                      receipt.receiptId;

                    const receiptMethod =
                      normalizeMethod(
                        receipt.method ??
                        receipt.paymentMethod
                      ).toLowerCase();

                    const receiptStatus =
                      normalizeStatus(
                        receipt.status
                      );

                    const confirmedReceipt =
                      receiptStatus === "CONFIRMED" ||
                      receiptStatus === "VERIFIED";

                    const hasProof =
                      receipt.hasProof === true ||
                      receipt.proofAvailable === true;

                    return (

                      <div
                        key={receiptId ?? index}
                        className="rounded-lg border border-slate-200 bg-white p-4"
                      >

                        <div className="flex flex-wrap items-start justify-between gap-3">

                          <div>

                            <p className="text-sm font-bold">

                              {labels[receiptMethod] ||
                                receipt.method ||
                                "Payment"}

                            </p>

                            <p className="mt-1 text-sm">

                              {money(receipt.amount)}

                            </p>

                            <p className="mt-1 text-xs text-slate-500">

                              Status:{" "}

                              {receipt.status ||
                                "PENDING"}

                            </p>

                            {/* VERIFIED BANK AMOUNT */}

                            {bankReceipt &&
                              receipt.verifiedAmount != null && (

                                <p
                                  className={`
                                    mt-2 text-sm font-semibold
                                    ${
                                      confirmedReceipt
                                        ? "text-emerald-700"
                                        : "text-slate-600"
                                    }
                                  `}
                                >

                                  Verified Amount:{" "}

                                  {money(
                                    receipt.verifiedAmount
                                  )}

                                </p>
                              )}

                          </div>

                          {/* ======================== */}
                          {/* CHEQUE / NON-BANK PROOF  */}
                          {/* ======================== */}

                          {!bankReceipt &&
                            hasProof &&
                            receiptId && (

                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenProof(
                                    receipt
                                  )
                                }
                                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600"
                              >

                                <Download size={16} />

                                View Proof

                              </button>
                            )}

                          {/* ======================== */}
                          {/* BANK SLIP ADMIN ONLY     */}
                          {/* ======================== */}

                          {bankReceipt && (

                            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">

                              Admin Review Only

                            </span>

                          )}

                        </div>

                        {/* ======================== */}
                        {/* BANK APPROVAL STATUS     */}
                        {/* ======================== */}

                        {bankReceipt && (

                          <>

                            <BankPaymentStatus
                              receipt={receipt}
                            />

                            {receipt.verifiedAt && (

                              <p className="mt-2 text-xs text-slate-500">

                                Verified At:{" "}

                                {receipt.verifiedAt}

                              </p>

                            )}

                          </>

                        )}

                        {/* ======================== */}
                        {/* CHEQUE APPROVAL STATUS   */}
                        {/* ======================== */}

                        {chequeReceipt &&
                          [
                            "PENDING",
                            "PENDING_REVIEW",
                          ].includes(
                            receiptStatus
                          ) && (

                            <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">

                              Awaiting Admin Review

                            </div>

                          )}

                        {/* ======================== */}
                        {/* CHEQUE AWAITING CLEARANCE */}
                        {/* ======================== */}

                        {chequeReceipt &&
                          receiptStatus === "APPROVED" && (

                            <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700">

                              Cheque Approved —
                              Awaiting Bank Clearance

                            </div>

                          )}

                        {/* ======================== */}
                        {/* CONFIRMED CHEQUE PAYMENT */}
                        {/* ======================== */}

                        {chequeReceipt &&
                          confirmedReceipt && (

                            <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">

                              Cheque Clearance Confirmed

                            </div>

                          )}

                        {/* ======================== */}
                        {/* CONFIRMED CASH PAYMENT   */}
                        {/* ======================== */}

                        {!bankReceipt &&
                          !chequeReceipt &&
                          receiptMethod === "cash" &&
                          confirmedReceipt && (

                            <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">

                              Cash Payment Confirmed

                            </div>

                          )}

                        {/* ======================== */}
                        {/* REJECTION REASON         */}
                        {/* ======================== */}

                        {receiptStatus === "REJECTED" &&
                          receipt.rejectionReason && (

                            <p className="mt-2 break-words text-xs text-red-600">

                              Reason:{" "}

                              {receipt.rejectionReason}

                            </p>

                          )}

                        {/* ======================== */}
                        {/* NO BANK APPROVAL BUTTON  */}
                        {/* ======================== */}

                      </div>
                    );
                  })}

                </div>

              )}

            </div>

          )}

          {/* ================================== */}
          {/* FULLY PAID                         */}
          {/* ================================== */}

          {fullyPaid && (

            <div className="mt-5 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-700">

              <CheckCircle2 size={18} />

              This wholesale order is fully paid.

            </div>

          )}

        </>
      )}

      {/* ================================== */}
      {/* ERROR                              */}
      {/* ================================== */}

      {error && (

        <div
          role="alert"
          className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >

          {error}

        </div>

      )}

      {/* ================================== */}
      {/* SUCCESS                            */}
      {/* ================================== */}

      {message && (

        <div
          role="status"
          className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700"
        >

          {message}

        </div>

      )}

    </section>
  );
}

// ==========================================
// EXPORTED WHOLESALE PAYMENT PANEL
//
// Existing component name and props:
//
// order
// onRecorded
//
// The component key resets private order
// information, receipt keys, selected files
// and entered credit amounts when switching
// between orders.
//
// No changes required to the existing
// parent component usage.
// ==========================================

export default function WholesalePaymentPanel({
  order,
  onRecorded,
}) {
  if (!order) {
    return null;
  }

  const orderId =
    order.orderId ?? order.id;

  const deliveryStatus =
    normalizeStatus(
      order.deliveryStatus ||
      order.status
    );

  return (
    <WholesalePaymentPanelContent
      key={`${orderId}-${deliveryStatus}`}
      order={order}
      onRecorded={onRecorded}
    />
  );
}