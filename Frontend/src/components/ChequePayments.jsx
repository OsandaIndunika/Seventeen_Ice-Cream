import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  RefreshCw,
  ReceiptText,
  CheckCircle2,
  X,
  Bell,
  BellRing,
  CalendarDays,
  CalendarClock,
  AlertCircle,
  Clock3,
  Landmark,
  Store,
  Truck,
} from "lucide-react";

import { adminPaymentApi } from "../services/adminPaymentApi";

// =====================================================
// CONFIGURATION
//
// Combined cheque payments:
//
// GET /api/admin/payment-proofs/all-cheques
//
// Existing wholesale payment operation APIs remain
// unchanged.
// =====================================================

const REFRESH_INTERVAL = 15000;

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-[#3654FF]";

// =====================================================
// PAYMENT STATUSES
// =====================================================

const statuses = {
  PENDING_REVIEW: [
    "Awaiting Admin Approval",
    "bg-amber-100 text-amber-800",
  ],

  APPROVED: [
    "Approved — Awaiting Clearance",
    "bg-blue-100 text-blue-800",
  ],

  CONFIRMED: [
    "Payment Confirmed",
    "bg-green-100 text-green-800",
  ],

  REJECTED: [
    "Rejected",
    "bg-red-100 text-red-800",
  ],
};

// =====================================================
// CHEQUE REMINDER STATUSES
// =====================================================

const reminderStatuses = {
  DUE_TODAY: {
    label: "Due Today",
    icon: BellRing,
    color: "border-amber-200 bg-amber-50 text-amber-800",
    badge: "bg-amber-100 text-amber-800",
  },

  OVERDUE: {
    label: "Overdue",
    icon: AlertCircle,
    color: "border-red-200 bg-red-50 text-red-800",
    badge: "bg-red-100 text-red-800",
  },

  UPCOMING: {
    label: "Upcoming",
    icon: CalendarDays,
    color: "border-blue-200 bg-blue-50 text-blue-800",
    badge: "bg-blue-100 text-blue-800",
  },

  UNKNOWN: {
    label: "Requires Review",
    icon: Clock3,
    color: "border-slate-200 bg-slate-50 text-slate-700",
    badge: "bg-slate-100 text-slate-700",
  },

  RESOLVED: {
    label: "Resolved",
    icon: CheckCircle2,
    color: "border-green-200 bg-green-50 text-green-800",
    badge: "bg-green-100 text-green-800",
  },
};

// =====================================================
// SUPPORTED PAYMENT SOURCES
// =====================================================

const PAYMENT_SOURCES = {
  WHOLESALE: "Wholesale",
  DIRECT_SALES: "Direct Sales",
};

// =====================================================
// CONFIRMED AND RESOLVED PAYMENT STATUSES
// =====================================================

const CONFIRMED_STATUSES = new Set([
  "CONFIRMED",
  "CLEARED",
  "PAYMENT_CONFIRMED",
  "PAID",
  "FULLY_PAID",
  "SETTLED",
]);

const RESOLVED_STATUSES = new Set([
  ...CONFIRMED_STATUSES,
  "REJECTED",
  "CANCELLED",
  "CANCELED",
  "BOUNCED",
  "CHEQUE_BOUNCED",
  "RETURNED",
]);

// =====================================================
// PAYMENT RECEIPT IDENTIFIER
// =====================================================

function idOf(receipt) {
  const value =
    receipt?.receiptId ??
    receipt?.id ??
    null;

  if (value == null) {
    return null;
  }

  const id = String(value).trim();

  if (
    !/^\d+$/.test(id) ||
    !Number.isSafeInteger(Number(id)) ||
    Number(id) <= 0
  ) {
    return null;
  }

  return String(Number(id));
}

// =====================================================
// ACTUAL PAYMENT STATUS
// =====================================================

function statusOf(receipt) {
  return String(
    receipt?.status ??
    receipt?.paymentStatus ??
    ""
  )
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// DISPLAY STATUS GROUP
//
// Does not modify actual database payment status.
// =====================================================

function statusGroupOf(receipt) {
  const status = statusOf(receipt);

  if (CONFIRMED_STATUSES.has(status)) {
    return "CONFIRMED";
  }

  return status || "UNKNOWN";
}

// =====================================================
// ACTUAL VEHICLE REGISTRATION NUMBER
//
// Never display the numeric vehicle ID as its
// registration number.
// =====================================================

function vehicleNumberOf(receipt) {
  const value = receipt?.vehicleNumber;

  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return "Not recorded";
  }

  return value.trim();
}

// =====================================================
// PAYMENT SOURCE
//
// Unknown sources must not be treated as wholesale.
// =====================================================

function sourceOf(receipt) {
  const source = String(
    receipt?.paymentSource ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    source === "WHOLESALE" ||
    source === "DIRECT_SALES"
  ) {
    return source;
  }

  return null;
}

// =====================================================
// SOURCE-SPECIFIC RECEIPT KEY
//
// WHOLESALE:4
// DIRECT_SALES:4
//
// These represent independent payment records.
// =====================================================

function reminderKeyOf(receipt) {
  const source = sourceOf(receipt);
  const receiptId = idOf(receipt);

  if (!source || receiptId == null) {
    return null;
  }

  return `${source}:${receiptId}`;
}

// =====================================================
// MONEY FORMATTER
// =====================================================

function money(value) {
  if (
    value === null ||
    value === undefined ||
    (
      typeof value !== "number" &&
      typeof value !== "string"
    ) ||
    String(value).trim() === "" ||
    !Number.isFinite(Number(value))
  ) {
    return "—";
  }

  return new Intl.NumberFormat(
    "en-LK",
    {
      style: "currency",
      currency: "LKR",
    }
  ).format(Number(value));
}

// =====================================================
// SAFE MONEY TOTAL CALCULATION
// =====================================================

function calculateReminderAmount(records) {
  let totalCents = 0;

  for (const record of records) {
    const value = record.amount;

    if (
      value === null ||
      value === undefined ||
      (
        typeof value !== "number" &&
        typeof value !== "string"
      ) ||
      String(value).trim() === ""
    ) {
      return null;
    }

    const amount = Number(value);
    const cents = Math.round(amount * 100);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(cents) ||
      Math.abs(amount * 100 - cents) >= 0.0001 ||
      !Number.isSafeInteger(totalCents + cents)
    ) {
      return null;
    }

    totalCents += cents;
  }

  return totalCents / 100;
}

// =====================================================
// FORMAT ACTUAL CHEQUE DATE
//
// Never substitute submission date for cheque date.
// =====================================================

function formatChequeDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return "Not recorded";
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return "Not recorded";
  }

  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}

// =====================================================
// FORMAT DATE AND TIME
// =====================================================

function formatDateTime(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString(
    "en-LK",
    {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );
}

// =====================================================
// CONFIRMATION REVIEW HELPER
// =====================================================

function confirmationReviewOf(receipt) {
  return receipt?.confirmationReviewRequired === true;
}

// =====================================================
// CHEQUE REMINDER STATUS
//
// Review alerts take priority over resolved status.
//
// Confirmed cheques such as INV-6 can therefore
// remain visible under Requires Review without
// becoming outstanding debt.
// =====================================================

function reminderStatusOf(receipt) {
  if (confirmationReviewOf(receipt)) {
    return "UNKNOWN";
  }

  const paymentStatus = statusOf(receipt);

  if (
    RESOLVED_STATUSES.has(paymentStatus) ||
    receipt?.resolved === true
  ) {
    return "RESOLVED";
  }

  const reminderStatus = String(
    receipt?.reminderStatus ?? ""
  )
    .trim()
    .toUpperCase();

  if (
    reminderStatus === "RESOLVED" ||
    !Object.prototype.hasOwnProperty.call(
      reminderStatuses,
      reminderStatus
    )
  ) {
    return "UNKNOWN";
  }

  if (
    formatChequeDate(receipt?.chequeDate) ===
    "Not recorded"
  ) {
    return "UNKNOWN";
  }

  return reminderStatus;
}

// =====================================================
// ORDER / INVOICE REFERENCE
// =====================================================

function paymentReference(receipt) {
  if (sourceOf(receipt) === "DIRECT_SALES") {
    const invoiceNumber = String(
      receipt?.invoiceNumber ?? ""
    ).trim();

    if (invoiceNumber) {
      return invoiceNumber;
    }

    return receipt?.billId != null
      ? `Bill #${receipt.billId}`
      : `Receipt #${idOf(receipt)}`;
  }

  return receipt?.orderId != null
    ? `Order #${receipt.orderId}`
    : `Receipt #${idOf(receipt)}`;
}

// =====================================================
// SEARCHABLE CHEQUE INFORMATION
// =====================================================

function searchableTextOf(receipt) {
  return [
    idOf(receipt),
    receipt.orderId,
    receipt.billId,
    receipt.invoiceNumber,
    receipt.chequeNumber,
    receipt.issuingBank,
    receipt.shopName,
    receipt.customerName,
    receipt.salesManagerName,
    receipt.vehicleNumber,
    receipt.chequeDate,
    formatChequeDate(receipt.chequeDate),
    receipt.amount,
    paymentReference(receipt),
    PAYMENT_SOURCES[sourceOf(receipt)],
    statusOf(receipt),
    reminderStatusOf(receipt),
    statuses[statusGroupOf(receipt)]?.[0],
    reminderStatuses[reminderStatusOf(receipt)]?.label,
  ]
    .filter(
      (value) =>
        value !== null &&
        value !== undefined
    )
    .join(" ")
    .toLowerCase();
}

// =====================================================
// SORT CHEQUE REMINDERS
// =====================================================

function sortReminders(records) {
  const priority = {
    OVERDUE: 0,
    DUE_TODAY: 1,
    UPCOMING: 2,
    UNKNOWN: 3,
    RESOLVED: 4,
  };

  return [...records].sort((first, second) => {
    const difference =
      (priority[reminderStatusOf(first)] ?? 5) -
      (priority[reminderStatusOf(second)] ?? 5);

    if (difference !== 0) {
      return difference;
    }

    // Prioritize confirmation reviews within
    // the Requires Review reminder category.

    if (
      confirmationReviewOf(first) !==
      confirmationReviewOf(second)
    ) {
      return confirmationReviewOf(first) ? -1 : 1;
    }

    const firstDate =
      formatChequeDate(first.chequeDate) !== "Not recorded"
        ? first.chequeDate
        : "9999-12-31";

    const secondDate =
      formatChequeDate(second.chequeDate) !== "Not recorded"
        ? second.chequeDate
        : "9999-12-31";

    return firstDate.localeCompare(secondDate);
  });
}

// =====================================================
// VALIDATE COMBINED API RESPONSE
// =====================================================

function validateCombinedResponse(data) {
  if (
    !data ||
    data.success !== true ||
    !Array.isArray(data.chequePayments) ||
    !Array.isArray(data.reminders) ||
    !Array.isArray(data.reviewAlerts)
  ) {
    throw new Error(
      "Invalid combined cheque payment response."
    );
  }

  const paymentKeys = new Set();

  for (const receipt of data.chequePayments) {
    const key = reminderKeyOf(receipt);

    if (!key || paymentKeys.has(key)) {
      throw new Error(
        "Invalid or duplicate cheque payment record."
      );
    }

    paymentKeys.add(key);
  }

  for (const receipt of [
    ...data.reminders,
    ...data.reviewAlerts,
  ]) {
    const key = reminderKeyOf(receipt);

    if (!key || !paymentKeys.has(key)) {
      throw new Error(
        "A cheque reminder has no matching payment record."
      );
    }
  }

  return data;
}

// =====================================================
// PAYMENT STATUS BADGE
// =====================================================

function Status({ receipt }) {
  const status = statusGroupOf(receipt);

  const [label, color] =
    statuses[status] ??
    [
      status.replace(/_/g, " ") || "Unknown",
      "bg-slate-100 text-slate-600",
    ];

  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${color}`}
    >
      {label}
    </span>
  );
}

// =====================================================
// CHEQUE REMINDER STATUS BADGE
// =====================================================

function ReminderStatus({ receipt }) {
  const status = reminderStatusOf(receipt);

  const configuration =
    reminderStatuses[status] ??
    reminderStatuses.UNKNOWN;

  return (
    <div className="space-y-1">
      <span
        className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${configuration.badge}`}
      >
        {configuration.label}
      </span>

      {confirmationReviewOf(receipt) && (
        <p className="text-[11px] font-semibold text-amber-700">
          Confirmation review
        </p>
      )}
    </div>
  );
}

// =====================================================
// PAYMENT SOURCE BADGE
// =====================================================

function SourceBadge({ receipt }) {
  const source = sourceOf(receipt);

  if (!source) {
    return (
      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
        Unknown Source
      </span>
    );
  }

  const directSales = source === "DIRECT_SALES";
  const Icon = directSales ? Store : Truck;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold ${
        directSales
          ? "bg-violet-50 text-violet-700"
          : "bg-blue-50 text-blue-700"
      }`}
    >
      <Icon size={13} />

      {PAYMENT_SOURCES[source]}
    </span>
  );
}

// =====================================================
// CHEQUE REMINDER SUMMARY CARD
// =====================================================

function ReminderCard({
  status,
  records,
  selected,
  onClick,
  available = true,
}) {
  const configuration = reminderStatuses[status];
  const Icon = configuration.icon;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-2xl border p-4 text-left transition hover:shadow-sm ${
        configuration.color
      } ${
        selected
          ? "ring-2 ring-[#3654FF] ring-offset-2"
          : ""
      }`}
    >
      <div className="flex items-center gap-2">
        <Icon
          size={19}
          className="shrink-0"
        />

        <p className="text-xs font-semibold">
          {configuration.label}
        </p>
      </div>

      <strong className="mt-3 block text-3xl font-bold">
        {available ? records.length : "—"}
      </strong>

      {status !== "UNKNOWN" ? (
        <p className="mt-2 text-xs font-semibold">
          {available
            ? money(calculateReminderAmount(records))
            : "Amount unavailable"}
        </p>
      ) : (
        <p className="mt-2 text-xs leading-5">
          Missing cheque dates, payment status or
          confirmation details requiring review.
        </p>
      )}
    </button>
  );
}

// =====================================================
// COMBINED CHEQUE PAYMENT SUMMARY CARD
// =====================================================

function PaymentSummaryCard({
  label,
  records,
  icon: Icon,
  available,
  onClick,
  selected = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-2xl border bg-white p-4 text-left transition hover:shadow-sm ${
        selected
          ? "ring-2 ring-[#3654FF]"
          : ""
      }`}
    >
      <div className="flex items-center gap-2 text-slate-500">
        <Icon
          size={18}
          className="text-[#3654FF]"
        />

        <span className="text-xs font-semibold">
          {label}
        </span>
      </div>

      <strong className="mt-3 block text-3xl font-bold text-[#17265B]">
        {available ? records.length : "—"}
      </strong>

      <p className="mt-2 text-sm font-semibold text-slate-600">
        {available
          ? money(calculateReminderAmount(records))
          : "Amount unavailable"}
      </p>
    </button>
  );
}

// =====================================================
// REUSABLE DETAIL FIELD
// =====================================================

function DetailField({
  label,
  value,
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs text-slate-500">
        {label}
      </p>

      <p className="mt-2 break-words text-sm font-semibold text-[#17265B]">
        {value == null || value === ""
          ? "Not available"
          : String(value)}
      </p>
    </div>
  );
}

// =====================================================
// CONFIRMATION REVIEW NOTICE
// =====================================================

function ConfirmationReviewNotice({
  receipt,
}) {
  if (!confirmationReviewOf(receipt)) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-800"
    >
      <AlertCircle
        size={22}
        className="shrink-0"
      />

      <div>
        <p className="font-bold">
          Cheque Confirmation Requires Review
        </p>

        <p className="mt-2 text-sm leading-6">
          {receipt.reminderMessage ||
            "The recorded payment confirmation and cheque date require Administrator verification."}
        </p>

        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <p>
            <strong>Cheque Date:</strong>{" "}
            {formatChequeDate(receipt.chequeDate)}
          </p>

          <p>
            <strong>Confirmation Date:</strong>{" "}
            {formatChequeDate(receipt.confirmationDate)}
          </p>
        </div>

        <p className="mt-3 text-xs leading-5">
          This review alert does not reverse the recorded
          payment, create outstanding debt or require the
          customer to pay again.
        </p>
      </div>
    </div>
  );
}

// =====================================================
// COMMON CHEQUE REMINDER MESSAGE
// =====================================================

function ChequeReminderMessage({
  receipt,
  ready,
}) {
  if (!ready) {
    return null;
  }

  if (confirmationReviewOf(receipt)) {
    return (
      <ConfirmationReviewNotice
        receipt={receipt}
      />
    );
  }

  if (reminderStatusOf(receipt) === "RESOLVED") {
    return null;
  }

  const message =
    receipt.reminderMessage ||
    (
      formatChequeDate(receipt.chequeDate) === "Not recorded"
        ? "The actual cheque date has not been recorded."
        : "Review the current cheque clearance requirements."
    );

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
      <CalendarClock
        size={20}
        className="shrink-0"
      />

      <p className="text-sm leading-6">
        {message}
      </p>
    </div>
  );
}

// =====================================================
// REUSABLE PAYMENT DETAIL FIELDS
// =====================================================

function ChequeDetailFields({
  receipt,
  ready,
}) {
  const directSales =
    sourceOf(receipt) === "DIRECT_SALES";

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <DetailField
        label="Receipt ID"
        value={`#${idOf(receipt)}`}
      />

      <DetailField
        label={directSales ? "Invoice / Bill" : "Wholesale Order"}
        value={paymentReference(receipt)}
      />

      <DetailField
        label="Payment Source"
        value={PAYMENT_SOURCES[sourceOf(receipt)]}
      />

      <DetailField
        label="Vehicle Number"
        value={vehicleNumberOf(receipt)}
      />

      <DetailField
        label="Cheque Number"
        value={receipt.chequeNumber || "Not recorded"}
      />

      <DetailField
        label="Issuing Bank"
        value={receipt.issuingBank || "Not recorded"}
      />

      <DetailField
        label="Actual Cheque Date"
        value={formatChequeDate(receipt.chequeDate)}
      />

      <DetailField
        label="Cheque Amount"
        value={money(receipt.amount)}
      />

      <DetailField
        label="Submitted At"
        value={formatDateTime(
          receipt.createdAt ?? receipt.submittedAt
        )}
      />

      {directSales && (
        <DetailField
          label="Reviewed At"
          value={formatDateTime(receipt.reviewedAt)}
        />
      )}

      <DetailField
        label="Payment Confirmed At"
        value={formatDateTime(receipt.confirmedAt)}
      />

      {receipt.confirmationDate && (
        <DetailField
          label="Confirmation Date"
          value={formatChequeDate(receipt.confirmationDate)}
        />
      )}

      {receipt.shopName && (
        <DetailField
          label="Shop Name"
          value={receipt.shopName}
        />
      )}

      {receipt.customerName &&
        receipt.customerName !== receipt.shopName && (
          <DetailField
            label="Customer"
            value={receipt.customerName}
          />
        )}

      {receipt.salesManagerName && (
        <DetailField
          label="Sales Manager"
          value={receipt.salesManagerName}
        />
      )}

      {ready && reminderStatusOf(receipt) === "OVERDUE" && (
        <DetailField
          label="Days Overdue"
          value={receipt.daysOverdue ?? "Not available"}
        />
      )}
    </div>
  );
}

// =====================================================
// CONFIRMED / REJECTED PAYMENT NOTICE
// =====================================================

function PaymentResultNotice({
  receipt,
  ready,
}) {
  const status = statusOf(receipt);

  if (status === "REJECTED") {
    return (
      <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
        Reason:{" "}
        {receipt.rejectionReason || "Not provided"}
      </p>
    );
  }

  if (!CONFIRMED_STATUSES.has(status)) {
    return null;
  }

  return (
    <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
      <p className="flex items-center gap-2 font-semibold">
        <CheckCircle2 size={18} />

        Payment Confirmed
      </p>

      <p className="mt-2 text-sm leading-6">
        This payment is recorded as confirmed in the
        existing payment records.
      </p>

      {ready && confirmationReviewOf(receipt) ? (
        <p className="mt-2 text-xs text-amber-800">
          The recorded confirmation date still requires
          Administrator review.
        </p>
      ) : ready ? (
        <p className="mt-2 text-xs">
          This cheque no longer requires a clearance reminder.
        </p>
      ) : null}
    </div>
  );
}

// =====================================================
// DIRECT SALES CHEQUE DETAILS
//
// Read-only in the combined cheque payments page.
//
// Existing direct sales operations remain inside
// the Direct Sales Payments page.
// =====================================================

function DirectSalesReminderDetails({
  receipt,
  onClose,
  ready,
}) {
  return (
    <div className="space-y-4 rounded-2xl border border-violet-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <Store
              size={20}
              className="text-violet-700"
            />

            Direct Sales Cheque
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            {paymentReference(receipt)}

            {" — "}

            Receipt #{idOf(receipt)}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close direct sales cheque details"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Status receipt={receipt} />

        <SourceBadge receipt={receipt} />

        {ready && (
          <ReminderStatus receipt={receipt} />
        )}
      </div>

      {!ready && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          These details are from the last successful
          refresh and may no longer be current.
        </p>
      )}

      <ChequeDetailFields
        receipt={receipt}
        ready={ready}
      />

      <ChequeReminderMessage
        receipt={receipt}
        ready={ready}
      />

      <PaymentResultNotice
        receipt={receipt}
        ready={ready}
      />

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <p className="font-semibold text-blue-800">
          Direct Sales Payment Verification
        </p>

        <p className="mt-2 text-sm leading-6 text-blue-700">
          Open the existing Direct Sales Payments section
          and select {paymentReference(receipt)} or receipt
          #{idOf(receipt)} to view its cheque photograph
          and perform available payment operations.
        </p>

        <p className="mt-2 text-xs leading-5 text-blue-700">
          Direct sales payment records are read-only
          in this combined cheque history.
        </p>
      </div>
    </div>
  );
}

// =====================================================
// REUSABLE CHEQUE TABLE
//
// Used by both the clearance reminder table
// and the complete payment history table.
//
// Avoids duplicated JSX table implementations.
// =====================================================

function ChequeTable({
  records,
  selectedKey,
  onSelect,
  ready,
  busy,
  loading,
  isReminderTable = false,
}) {
  const headings = isReminderTable
    ? [
        "Reference",
        "Source",
        "Vehicle Number",
        "Cheque Number",
        "Issuing Bank",
        "Cheque Date",
        "Amount",
        "Payment Status",
        "Reminder",
        "Action",
      ]
    : [
        "Receipt",
        "Order / Invoice",
        "Source",
        "Vehicle Number",
        "Cheque Number",
        "Issuing Bank",
        "Cheque Date",
        "Amount",
        "Payment Status",
        "Reminder",
        "Action",
      ];

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table
        className={`w-full text-left text-sm ${
          isReminderTable
            ? "min-w-[1200px]"
            : "min-w-[1350px]"
        }`}
      >
        <thead className="border-b bg-[#F5F8FF] text-xs text-slate-600">
          <tr>
            {headings.map((heading) => (
              <th
                key={heading}
                scope="col"
                className="p-3 font-semibold"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {records.map((receipt) => (
            <tr
              key={reminderKeyOf(receipt)}
              className={`border-b last:border-b-0 ${
                selectedKey === reminderKeyOf(receipt)
                  ? "bg-blue-50"
                  : "hover:bg-slate-50"
              }`}
            >
              {!isReminderTable && (
                <td className="p-3 font-medium">
                  #{idOf(receipt)}
                </td>
              )}

              {/* ORDER / INVOICE REFERENCE */}

              <td className="p-3">
                <p className="font-semibold text-[#17265B]">
                  {paymentReference(receipt)}
                </p>

                {isReminderTable && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Receipt #{idOf(receipt)}
                  </p>
                )}

                {(
                  receipt.shopName ||
                  receipt.customerName
                ) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {receipt.shopName || receipt.customerName}
                  </p>
                )}
              </td>

              {/* PAYMENT SOURCE */}

              <td className="p-3">
                <SourceBadge receipt={receipt} />
              </td>

              {/* ACTUAL VEHICLE NUMBER */}

              <td className="whitespace-nowrap p-3">
                {vehicleNumberOf(receipt)}
              </td>

              {/* CHEQUE NUMBER */}

              <td className="p-3">
                {receipt.chequeNumber || "Not recorded"}
              </td>

              {/* ISSUING BANK */}

              <td className="p-3">
                {receipt.issuingBank || "Not recorded"}
              </td>

              {/* ACTUAL CHEQUE DATE */}

              <td className="p-3">
                <span className="whitespace-nowrap font-medium">
                  {formatChequeDate(receipt.chequeDate)}
                </span>

                {ready &&
                  reminderStatusOf(receipt) === "OVERDUE" && (
                    <p className="mt-1 text-xs font-semibold text-red-600">
                      {receipt.daysOverdue ?? "—"} day(s) overdue
                    </p>
                  )}
              </td>

              {/* PAYMENT AMOUNT */}

              <td className="whitespace-nowrap p-3 font-semibold text-[#17265B]">
                {money(receipt.amount)}
              </td>

              {/* PAYMENT STATUS */}

              <td className="p-3">
                <Status receipt={receipt} />
              </td>

              {/* REMINDER STATUS */}

              <td className="p-3">
                {ready ? (
                  <ReminderStatus receipt={receipt} />
                ) : (
                  <span className="text-xs text-slate-500">
                    Not refreshed
                  </span>
                )}
              </td>

              {/* VIEW / REVIEW BUTTON */}

              <td className="p-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSelect(receipt)}
                  className="whitespace-nowrap rounded-lg border border-cyan-300 px-3 py-2 text-xs font-semibold text-[#17265B] transition hover:bg-cyan-50 disabled:opacity-50"
                >
                  {isReminderTable
                    ? "View Details"
                    : sourceOf(receipt) === "WHOLESALE" &&
                      statusOf(receipt) === "PENDING_REVIEW"
                      ? "Review"
                      : "View"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!records.length && (
        <div className="flex flex-col items-center justify-center px-4 py-10">
          {loading ? (
            <RefreshCw
              size={27}
              className="animate-spin text-[#3654FF]"
            />
          ) : (
            <CalendarDays
              size={30}
              className="text-slate-400"
            />
          )}

          <p className="mt-3 text-center text-sm text-slate-500">
            {loading
              ? isReminderTable
                ? "Loading cheque reminders..."
                : "Loading cheque payments..."
              : !ready
                ? "Cheque information is currently unavailable."
                : isReminderTable
                  ? "No matching cheque reminders."
                  : "No matching cheque payment records."}
          </p>
        </div>
      )}
    </div>
  );
}

// =====================================================
// REUSABLE PAYMENT SOURCE FILTER
// =====================================================

function PaymentSourceFilter({
  id,
  value,
  onChange,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-semibold text-slate-600"
      >
        Payment Source
      </label>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        <option value="ALL">
          All Cheques
        </option>

        <option value="WHOLESALE">
          Wholesale Cheques
        </option>

        <option value="DIRECT_SALES">
          Direct Sales Cheques
        </option>
      </select>
    </div>
  );
}

// =====================================================
// MAIN CHEQUE PAYMENTS COMPONENT
//
// IMPORTANT:
//
// Only ONE default export is declared.
// =====================================================

export default function ChequePayments() {

  // ===================================================
  // COMBINED PAYMENT RESPONSE STATE
  // ===================================================

  const [snapshot, setSnapshot] = useState(null);

  const [ready, setReady] = useState(false);

  const [loading, setLoading] = useState(true);

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");

  const [actionError, setActionError] = useState("");

  const [message, setMessage] = useState("");

  // ===================================================
  // SELECTED CHEQUE
  // ===================================================

  const [selectedKey, setSelectedKey] = useState(null);

  // ===================================================
  // PAYMENT HISTORY FILTERS
  // ===================================================

  const [filter, setFilter] = useState("ALL");

  const [historySource, setHistorySource] = useState("ALL");

  const [historySearch, setHistorySearch] = useState("");

  // ===================================================
  // REMINDER FILTERS
  // ===================================================

  const [sourceFilter, setSourceFilter] = useState("ALL");

  const [reminderFilter, setReminderFilter] = useState("ALL");

  const [reminderSearch, setReminderSearch] = useState("");

  // ===================================================
  // EXISTING WHOLESALE CHEQUE PROOF STATE
  // ===================================================

  const [proof, setProof] = useState(null);

  const [proofError, setProofError] = useState("");

  const [proofLoading, setProofLoading] = useState(false);

  const [checked, setChecked] = useState(false);

  const [reason, setReason] = useState("");

  // ===================================================
  // LAST SUCCESSFUL REFRESH
  // ===================================================

  const [lastReminderRefresh, setLastReminderRefresh] =
    useState(null);

  // ===================================================
  // REQUEST / ELEMENT REFERENCES
  // ===================================================

  const active = useRef(null);

  const lock = useRef(false);

  const mounted = useRef(false);

  const detailsRef = useRef(null);

  const historyRef = useRef(null);

  const remindersRef = useRef(null);

  // ===================================================
  // COMPLETE PAYMENT HISTORY
  //
  // Never remove confirmed or rejected payments.
  // ===================================================

  const receipts = useMemo(() => {
    return Array.isArray(snapshot?.chequePayments)
      ? snapshot.chequePayments
      : [];
  }, [snapshot]);

  // ===================================================
  // SEPARATE PAYMENT SOURCE LISTS
  // ===================================================

  const wholesaleReceipts = useMemo(() => {
    return receipts.filter(
      (receipt) => sourceOf(receipt) === "WHOLESALE"
    );
  }, [receipts]);

  const directSalesReceipts = useMemo(() => {
    return receipts.filter(
      (receipt) => sourceOf(receipt) === "DIRECT_SALES"
    );
  }, [receipts]);

  const confirmedReceipts = useMemo(() => {
    return receipts.filter(
      (receipt) => CONFIRMED_STATUSES.has(statusOf(receipt))
    );
  }, [receipts]);

  // ===================================================
  // SELECTED SOURCE-SPECIFIC PAYMENT RECORD
  // ===================================================

  const selected = useMemo(() => {
    if (selectedKey == null) {
      return null;
    }

    return receipts.find(
      (receipt) =>
        reminderKeyOf(receipt) === selectedKey
    ) ?? null;
  }, [receipts, selectedKey]);

  const selectedIsWholesale =
    sourceOf(selected) === "WHOLESALE";

  const selectedIsDirectSales =
    sourceOf(selected) === "DIRECT_SALES";

  const selectedWholesaleId =
    selectedIsWholesale
      ? idOf(selected)
      : null;

  const selectedWholesaleKey =
    selectedIsWholesale
      ? reminderKeyOf(selected)
      : null;

  const selectedHasProof =
    selected?.hasProof !== false;

  const status = statusOf(selected);

  const canReview =
    selectedIsWholesale &&
    status === "PENDING_REVIEW";

  const canClear =
    selectedIsWholesale &&
    status === "APPROVED";

  // ===================================================
  // LOAD COMBINED CHEQUE PAYMENTS
  //
  // One request returns all wholesale and
  // direct sales cheque payment information.
  // ===================================================

  const load = useCallback(
    async ({
      afterAction = false,
    } = {}) => {
      if (
        active.current ||
        !mounted.current ||
        (lock.current && !afterAction)
      ) {
        return false;
      }

      const controller = new AbortController();

      active.current = controller;

      setLoading(true);

      const isCurrentRequest = () =>
        mounted.current &&
        !controller.signal.aborted &&
        active.current === controller;

      try {
        const response =
          await adminPaymentApi.getAllChequePayments(
            controller.signal,
            "ALL"
          );

        if (!isCurrentRequest()) {
          return false;
        }

        const data = validateCombinedResponse(response);

        // Preserve all backend response fields.

        setSnapshot(data);

        setReady(true);

        setError("");

        setActionError("");

        setLastReminderRefresh(
          new Date().toISOString()
        );

        return true;

      } catch (requestError) {
        if (isCurrentRequest()) {
          // Previous records may remain visible,
          // but payment operations are disabled.

          setReady(false);

          setError(
            requestError?.message ||
            "Unable to load wholesale and direct sales cheques."
          );
        }

        return false;

      } finally {
        if (active.current === controller) {
          active.current = null;

          if (
            mounted.current &&
            !controller.signal.aborted
          ) {
            setLoading(false);
          }
        }
      }
    },
    []
  );

  // ===================================================
  // EXISTING AUTOMATIC REFRESH
  //
  // Refresh every 15 seconds while the page is visible.
  // Also refresh when returning to the browser tab.
  // ===================================================

  useEffect(() => {
    mounted.current = true;

    load();

    function refreshIfVisible() {
      if (
        !lock.current &&
        document.visibilityState === "visible"
      ) {
        load();
      }
    }

    const timer = window.setInterval(
      refreshIfVisible,
      REFRESH_INTERVAL
    );

    window.addEventListener(
      "focus",
      refreshIfVisible
    );

    document.addEventListener(
      "visibilitychange",
      refreshIfVisible
    );

    return () => {
      mounted.current = false;

      window.clearInterval(timer);

      window.removeEventListener(
        "focus",
        refreshIfVisible
      );

      document.removeEventListener(
        "visibilitychange",
        refreshIfVisible
      );

      active.current?.abort();

      active.current = null;
    };
  }, [load]);

  // ===================================================
  // CLOSE DETAILS IF PAYMENT NO LONGER EXISTS
  //
  // Confirmed payments remain selected as long
  // as the record exists in full payment history.
  // ===================================================

  useEffect(() => {
    if (
      ready &&
      selectedKey !== null &&
      !selected
    ) {
      setSelectedKey(null);
    }
  }, [
    ready,
    selectedKey,
    selected,
  ]);

  // ===================================================
  // WHOLESALE CHEQUE PROOF RETRIEVAL
  //
  // Never request wholesale payment proofs using
  // direct sales receipt IDs.
  // ===================================================

  useEffect(() => {
    setProof(null);

    setProofError("");

    setProofLoading(false);

    if (
      selectedWholesaleId == null ||
      selectedWholesaleKey == null
    ) {
      return;
    }

    if (!selectedHasProof) {
      setProofError(
        "No cheque proof has been recorded for this payment."
      );

      return;
    }

    const controller = new AbortController();

    let url;

    setProofLoading(true);

    adminPaymentApi
      .getChequeProof(
        selectedWholesaleId,
        controller.signal
      )
      .then((blob) => {
        if (controller.signal.aborted) {
          return;
        }

        if (!(blob instanceof Blob) || !blob.size) {
          throw new Error(
            "Invalid or empty cheque proof response."
          );
        }

        const type = String(blob.type || "")
          .split(";")[0]
          .trim()
          .toLowerCase();

        if (
          ![
            "image/jpeg",
            "image/png",
            "application/pdf",
          ].includes(type)
        ) {
          throw new Error(
            "Unsupported proof content type returned by server."
          );
        }

        url = URL.createObjectURL(blob);

        setProof({
          url,
          type,
          key: selectedWholesaleKey,
        });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setProofError(
            requestError?.message ||
            "Unable to load cheque photo."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProofLoading(false);
        }
      });

    return () => {
      controller.abort();

      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [
    selectedWholesaleId,
    selectedWholesaleKey,
    selectedHasProof,
  ]);

  // ===================================================
  // RESET CONFIRMATION INPUTS WHEN SELECTION CHANGES
  // ===================================================

  useEffect(() => {
    setChecked(false);

    setReason("");
  }, [selectedKey]);

  useEffect(() => {
    setChecked(false);
  }, [
    status,
    selected?.amount,
    selectedHasProof,
  ]);

  const proofReady = Boolean(
    selectedIsWholesale &&
    selectedHasProof &&
    proof &&
    selectedWholesaleKey &&
    proof.key === selectedWholesaleKey
  );

  // ===================================================
  // COMPLETE REMINDER LIST
  //
  // Merge reminder keys and review alert keys.
  //
  // Use canonical cheque history for record data.
  // Do not count the same receipt twice.
  // ===================================================

  const allReminders = useMemo(() => {
    if (!ready || !snapshot) {
      return [];
    }

    const reminderKeys = new Set();

    for (const receipt of [
      ...snapshot.reminders,
      ...snapshot.reviewAlerts,
    ]) {
      const key = reminderKeyOf(receipt);

      if (key) {
        reminderKeys.add(key);
      }
    }

    return sortReminders(
      receipts.filter((receipt) => {
        const included =
          reminderKeys.has(reminderKeyOf(receipt)) ||
          confirmationReviewOf(receipt);

        return (
          included &&
          reminderStatusOf(receipt) !== "RESOLVED"
        );
      })
    );
  }, [
    snapshot,
    receipts,
    ready,
  ]);

  // ===================================================
  // REMINDER SUMMARY COUNTS
  // ===================================================

  const dueTodayReminders = useMemo(
    () =>
      allReminders.filter(
        (receipt) =>
          reminderStatusOf(receipt) === "DUE_TODAY"
      ),
    [allReminders]
  );

  const overdueReminders = useMemo(
    () =>
      allReminders.filter(
        (receipt) =>
          reminderStatusOf(receipt) === "OVERDUE"
      ),
    [allReminders]
  );

  const upcomingReminders = useMemo(
    () =>
      allReminders.filter(
        (receipt) =>
          reminderStatusOf(receipt) === "UPCOMING"
      ),
    [allReminders]
  );

  const unknownReminders = useMemo(
    () =>
      allReminders.filter(
        (receipt) =>
          reminderStatusOf(receipt) === "UNKNOWN"
      ),
    [allReminders]
  );

  // ===================================================
  // CONFIRMATION REVIEW ALERTS
  // ===================================================

  const confirmationReviewAlerts = useMemo(
    () =>
      allReminders.filter(confirmationReviewOf),
    [allReminders]
  );

  const confirmationReviewCount =
    confirmationReviewAlerts.length;

  // ===================================================
  // CLEARANCE NOTIFICATION COUNT
  //
  // Confirmed review alerts are not counted as
  // outstanding payment amounts.
  // ===================================================

  const notificationCount =
    dueTodayReminders.length +
    overdueReminders.length;

  const notificationAmount =
    calculateReminderAmount([
      ...dueTodayReminders,
      ...overdueReminders,
    ]);

  const reminderDate = snapshot?.currentDate || "";

  // ===================================================
  // FILTER REMINDERS
  // ===================================================

  const visibleReminders = useMemo(() => {
    const search = reminderSearch
      .trim()
      .toLowerCase();

    return allReminders.filter((receipt) => {
      if (
        sourceFilter !== "ALL" &&
        sourceOf(receipt) !== sourceFilter
      ) {
        return false;
      }

      if (
        reminderFilter !== "ALL" &&
        reminderStatusOf(receipt) !== reminderFilter
      ) {
        return false;
      }

      return (
        !search ||
        searchableTextOf(receipt).includes(search)
      );
    });
  }, [
    allReminders,
    sourceFilter,
    reminderFilter,
    reminderSearch,
  ]);

  // ===================================================
  // COMPLETE PAYMENT HISTORY STATUS OPTIONS
  // ===================================================

  const paymentStatusOptions = useMemo(() => {
    return Array.from(
      new Set([
        ...Object.keys(statuses),
        ...receipts.map(statusGroupOf),
      ])
    );
  }, [receipts]);

  // ===================================================
  // FILTER COMPLETE PAYMENT HISTORY
  //
  // Independent from reminder filters.
  // ===================================================

  const visible = useMemo(() => {
    const search = historySearch
      .trim()
      .toLowerCase();

    return receipts.filter((receipt) => {
      if (
        historySource !== "ALL" &&
        sourceOf(receipt) !== historySource
      ) {
        return false;
      }

      if (
        filter !== "ALL" &&
        statusGroupOf(receipt) !== filter
      ) {
        return false;
      }

      return (
        !search ||
        searchableTextOf(receipt).includes(search)
      );
    });
  }, [
    receipts,
    historySource,
    filter,
    historySearch,
  ]);

  // ===================================================
  // SCROLL TO SELECTED CHEQUE
  // ===================================================

  useEffect(() => {
    if (selectedKey !== null && detailsRef.current) {
      detailsRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [selectedKey]);

  // ===================================================
  // OPEN SOURCE-SPECIFIC CHEQUE DETAILS
  // ===================================================

  function openChequeDetails(receipt) {
    if (busy || lock.current) {
      return;
    }

    const key = reminderKeyOf(receipt);

    if (!key) {
      return;
    }

    setSelectedKey(key);

    setChecked(false);

    setReason("");

    if (
      selectedKey === key &&
      detailsRef.current
    ) {
      detailsRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }

  // ===================================================
  // CLOSE CHEQUE DETAILS
  // ===================================================

  function closeChequeDetails() {
    if (busy || lock.current) {
      return;
    }

    setSelectedKey(null);

    setChecked(false);

    setReason("");
  }

  // ===================================================
  // SELECT HISTORY SOURCE FROM SUMMARY CARDS
  // ===================================================

  function selectHistorySource(source) {
    setHistorySource(source);

    setFilter("ALL");

    setHistorySearch("");

    historyRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }

  // ===================================================
  // SELECT PAYMENT STATUS FROM SUMMARY CARDS
  // ===================================================

  function selectPaymentStatus(value) {
    setFilter(value);

    setHistorySource("ALL");

    setHistorySearch("");

    historyRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }

  // ===================================================
  // CLEAR REMINDER FILTERS
  // ===================================================

  function clearReminderFilters() {
    setSourceFilter("ALL");

    setReminderFilter("ALL");

    setReminderSearch("");
  }

  // ===================================================
  // CLEAR PAYMENT HISTORY FILTERS
  // ===================================================

  function clearHistoryFilters() {
    setHistorySource("ALL");

    setFilter("ALL");

    setHistorySearch("");
  }

  // ===================================================
  // EXISTING WHOLESALE CHEQUE PAYMENT OPERATIONS
  //
  // Direct sales records cannot enter this handler.
  // ===================================================

  async function submit(action) {
    if (
      !selected ||
      !selectedIsWholesale ||
      selectedWholesaleId == null ||
      lock.current ||
      active.current ||
      loading ||
      busy ||
      error ||
      actionError ||
      !ready
    ) {
      return;
    }

    if (
      !["approve", "clear", "reject"].includes(action)
    ) {
      return;
    }

    // Validate approval.

    if (
      action === "approve" &&
      (!canReview || !proofReady || !checked)
    ) {
      return;
    }

    // Validate manual clearance.

    if (
      action === "clear" &&
      (!canClear || !checked)
    ) {
      return;
    }

    // Validate rejection.

    if (
      action === "reject" &&
      (
        !(canReview || canClear) ||
        !reason.trim() ||
        reason.trim().length > 500
      )
    ) {
      return;
    }

    const question =
      action === "clear"
        ? `Confirm that ${money(selected.amount)} has actually cleared and been credited to the company bank account?`
        : action === "approve"
          ? "Approve this cheque for bank clearance? This does not confirm payment."
          : "Reject this cheque?";

    if (!window.confirm(question)) {
      return;
    }

    const receiptId = selectedWholesaleId;
    const rejectionReason = reason.trim();

    lock.current = true;

    setBusy(true);

    setActionError("");

    setMessage("");

    try {
      // Existing wholesale payment endpoints.

      if (action === "approve") {
        await adminPaymentApi.approveCheque(receiptId);

      } else if (action === "clear") {
        await adminPaymentApi.confirmChequeCleared(receiptId);

      } else {
        await adminPaymentApi.rejectCheque(
          receiptId,
          rejectionReason
        );
      }

      if (!mounted.current) {
        return;
      }

      setChecked(false);

      setReason("");

      setMessage(
        action === "approve"
          ? "Cheque approved. Awaiting bank clearance."
          : action === "clear"
            ? "Cheque payment confirmed."
            : "Cheque rejected."
      );

      // Refresh authoritative backend response.
      //
      // Do not guess the final reminder classification
      // or update unrelated direct sales records.

      setReady(false);

      const refreshed = await load({
        afterAction: true,
      });

      if (mounted.current && !refreshed) {
        setActionError(
          "The payment operation succeeded, but the updated " +
          "payment history could not be loaded. Refresh before " +
          "performing another payment operation."
        );
      }

    } catch (requestError) {
      if (mounted.current) {
        setReady(false);

        setChecked(false);

        setActionError(
          requestError?.message ||
          "Unable to update cheque. Refresh before retrying."
        );
      }

    } finally {
      lock.current = false;

      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  // ===================================================
  // PAYMENT ACTION AVAILABILITY
  // ===================================================

  const paymentActionsDisabled =
    busy ||
    loading ||
    !!error ||
    !!actionError ||
    !ready;

  // ===================================================
  // MAIN CHEQUE PAYMENTS RENDER
  // ===================================================

  return (
    <section className="space-y-5">

      {/* =============================================
          PAGE HEADER
          ============================================= */}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h3 className="flex items-center gap-2 text-xl font-bold">
            <ReceiptText size={20} />

            Cheque Payments
          </h3>

          <p className="mt-2 text-sm text-slate-500">
            Manage wholesale and direct sales cheque history,
            clearance reminders and payment verification.
          </p>
        </div>

        <div className="flex items-center gap-3">

          {/* NOTIFICATION INDICATOR */}

          <button
            type="button"
            aria-label={
              ready
                ? `${notificationCount} clearance reminders and ${confirmationReviewCount} confirmation review alerts`
                : "Cheque reminders are unavailable"
            }
            title={
              ready
                ? `${notificationCount} due or overdue cheques; ${confirmationReviewCount} confirmation reviews`
                : "Cheque information has not been refreshed"
            }
            onClick={() => {
              clearReminderFilters();

              remindersRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "nearest",
              });
            }}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE6FF] bg-[#EAF0FF] text-[#3654FF]"
          >
            <Bell size={21} />

            {ready && notificationCount > 0 && (
              <span className="absolute -right-2 -top-2 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                {notificationCount}
              </span>
            )}

            {(!ready || unknownReminders.length > 0) && (
              <span
                className={`absolute rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white ${
                  ready && notificationCount > 0
                    ? "-bottom-1 -right-1"
                    : "-right-1 -top-1"
                }`}
              >
                !
              </span>
            )}
          </button>

          {/* REFRESH BUTTON */}

          <button
            type="button"
            onClick={() => load()}
            disabled={loading || busy}
            className="flex items-center gap-2 rounded-xl bg-[#5CDBDF] px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />

            Refresh
          </button>
        </div>
      </div>

      {/* =============================================
          ERROR / SUCCESS MESSAGES
          ============================================= */}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={20}
            className="shrink-0"
          />

          <div>
            <p className="font-semibold">
              Cheque Information Unavailable
            </p>

            <p className="mt-1">
              {error}
            </p>

            {snapshot && (
              <p className="mt-2 text-xs leading-5">
                The previous payment history is displayed
                for reference only. Payment operations are
                disabled until a successful refresh.
              </p>
            )}
          </div>
        </div>
      )}

      {actionError && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {actionError}
        </p>
      )}

      {message && (
        <p
          role="status"
          className="rounded-xl bg-green-50 p-4 text-sm text-green-800"
        >
          {message}
        </p>
      )}

      {/* =============================================
          COMBINED PAYMENT SUMMARY
          ============================================= */}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <PaymentSummaryCard
          label="Total Cheque Payments"
          records={receipts}
          icon={ReceiptText}
          available={ready}
          selected={
            historySource === "ALL" &&
            filter === "ALL"
          }
          onClick={() => selectHistorySource("ALL")}
        />

        <PaymentSummaryCard
          label="Wholesale Cheques"
          records={wholesaleReceipts}
          icon={Truck}
          available={ready}
          selected={historySource === "WHOLESALE"}
          onClick={() => selectHistorySource("WHOLESALE")}
        />

        <PaymentSummaryCard
          label="Direct Sales Cheques"
          records={directSalesReceipts}
          icon={Store}
          available={ready}
          selected={historySource === "DIRECT_SALES"}
          onClick={() => selectHistorySource("DIRECT_SALES")}
        />

        <PaymentSummaryCard
          label="Confirmed Payments"
          records={confirmedReceipts}
          icon={CheckCircle2}
          available={ready}
          selected={
            filter === "CONFIRMED" &&
            historySource === "ALL"
          }
          onClick={() => selectPaymentStatus("CONFIRMED")}
        />
      </div>

      {/* =============================================
          PAYMENT STATUS CARDS
          ============================================= */}

      <div>
        <h4 className="mb-3 text-sm font-bold text-[#17265B]">
          Cheque Payment Status
        </h4>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(statuses).map(
            ([value, [label, color]]) => (
              <button
                type="button"
                key={value}
                aria-pressed={
                  filter === value &&
                  historySource === "ALL"
                }
                onClick={() => selectPaymentStatus(value)}
                className={`rounded-2xl border bg-white p-4 text-left transition hover:shadow-sm ${
                  filter === value && historySource === "ALL"
                    ? "ring-2 ring-[#3654FF]"
                    : ""
                }`}
              >
                <p className="text-xs text-slate-500">
                  {label}
                </p>

                <strong
                  className={`mt-2 inline-block rounded-lg px-3 py-1 text-xl ${color}`}
                >
                  {ready
                    ? receipts.filter(
                        (receipt) =>
                          statusGroupOf(receipt) === value
                      ).length
                    : "—"}
                </strong>
              </button>
            )
          )}
        </div>
      </div>

      {/* =============================================
          INTEGRATED CHEQUE CLEARANCE REMINDERS
          ============================================= */}

      <div
        ref={remindersRef}
        className="space-y-5 rounded-2xl border border-[#DCE6FF] bg-white p-5"
      >

        {/* REMINDER HEADER */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">
              <CalendarClock
                size={23}
                className="text-[#3654FF]"
              />

              Cheque Clearance Reminders
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Monitor wholesale and direct sales cheque
              clearance requirements.
            </p>

            {ready && reminderDate && (
              <p className="mt-1 text-xs font-semibold text-[#3654FF]">
                Current factory date:{" "}
                {formatChequeDate(reminderDate)}
              </p>
            )}
          </div>

          <div className="text-right text-xs text-slate-500">
            <p>Auto-refresh every 15 seconds</p>

            {lastReminderRefresh && (
              <p className="mt-1">
                Last successful refresh:{" "}
                {formatDateTime(lastReminderRefresh)}
              </p>
            )}
          </div>
        </div>

        {/* REMINDER AVAILABILITY WARNING */}

        {!ready && !loading && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          >
            Current clearance reminder counts are unavailable.
            Refresh cheque information before reviewing
            clearance requirements.
          </div>
        )}

        {/* REMINDER SUMMARY CARDS */}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ReminderCard
            status="DUE_TODAY"
            records={dueTodayReminders}
            available={ready}
            selected={reminderFilter === "DUE_TODAY"}
            onClick={() => setReminderFilter("DUE_TODAY")}
          />

          <ReminderCard
            status="OVERDUE"
            records={overdueReminders}
            available={ready}
            selected={reminderFilter === "OVERDUE"}
            onClick={() => setReminderFilter("OVERDUE")}
          />

          <ReminderCard
            status="UPCOMING"
            records={upcomingReminders}
            available={ready}
            selected={reminderFilter === "UPCOMING"}
            onClick={() => setReminderFilter("UPCOMING")}
          />

          <ReminderCard
            status="UNKNOWN"
            records={unknownReminders}
            available={ready}
            selected={reminderFilter === "UNKNOWN"}
            onClick={() => setReminderFilter("UNKNOWN")}
          />
        </div>

        {/* CLEARANCE NOTIFICATION ALERT */}

        {ready && notificationCount > 0 ? (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              overdueReminders.length > 0
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            <BellRing
              size={23}
              className="shrink-0"
            />

            <div>
              <p className="font-bold">
                Cheque Clearance Reminder
              </p>

              <p className="mt-2 text-sm leading-6">
                {dueTodayReminders.length} cheque(s) due today
                and {overdueReminders.length} overdue cheque(s)
                require attention.
              </p>

              <p className="mt-2 text-sm font-semibold">
                Total amount requiring attention:{" "}
                {money(notificationAmount)}
              </p>

              <p className="mt-2 text-xs leading-5">
                Check actual cheque approval and bank
                clearance before confirming payment.
              </p>
            </div>
          </div>
        ) : ready && !loading ? (
          <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
            <CheckCircle2
              size={22}
              className="shrink-0"
            />

            <div>
              <p className="font-semibold">
                No Due or Overdue Cheque Reminders
              </p>

              <p className="mt-1 text-sm">
                No recorded unresolved cheque dates currently
                require due-date notification.
              </p>

              {unknownReminders.length > 0 && (
                <p className="mt-2 text-xs text-amber-800">
                  {unknownReminders.length} cheque record(s)
                  still require Administrator review.
                </p>
              )}
            </div>
          </div>
        ) : null}

        {/* ===========================================
            EARLY CONFIRMATION REVIEW ALERT
            =========================================== */}

        {ready && confirmationReviewCount > 0 && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-800"
          >
            <AlertCircle
              size={23}
              className="shrink-0"
            />

            <div className="flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">
                  Cheque Confirmation Review Alerts
                </p>

                <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-bold">
                  {confirmationReviewCount} Require Review
                </span>
              </div>

              <p className="mt-2 text-sm leading-6">
                {confirmationReviewCount} confirmed cheque(s)
                have recorded confirmation details requiring
                additional verification.
              </p>

              <p className="mt-2 text-sm font-semibold">
                Amount represented by these records:{" "}
                {money(
                  calculateReminderAmount(
                    confirmationReviewAlerts
                  )
                )}
              </p>

              <p className="mt-2 text-xs leading-5">
                These payments remain confirmed in the
                payment records. They are not counted as
                outstanding debt.
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {confirmationReviewAlerts
                  .slice(0, 8)
                  .map((receipt) => (
                    <button
                      type="button"
                      key={reminderKeyOf(receipt)}
                      disabled={busy}
                      onClick={() => openChequeDetails(receipt)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-100 disabled:opacity-50"
                    >
                      {paymentReference(receipt)}
                    </button>
                  ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSourceFilter("ALL");

                  setReminderFilter("UNKNOWN");

                  setReminderSearch("");
                }}
                className="mt-3 rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-semibold hover:bg-amber-100"
              >
                View Records Requiring Review
              </button>
            </div>
          </div>
        )}

        {/* MISSING WHOLESALE CHEQUE DATE NOTICE */}

        {ready &&
          unknownReminders.some(
            (receipt) =>
              sourceOf(receipt) === "WHOLESALE" &&
              formatChequeDate(receipt.chequeDate) ===
                "Not recorded"
          ) && (
            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <AlertCircle
                size={20}
                className="shrink-0 text-slate-600"
              />

              <div>
                <p className="text-sm font-semibold text-slate-700">
                  Some Wholesale Cheque Dates Are Not Recorded
                </p>

                <p className="mt-1 text-xs leading-6 text-slate-500">
                  Unresolved records without cheque dates
                  are shown under Requires Review.
                  Submission dates are not used as cheque
                  clearance dates.
                </p>
              </div>
            </div>
          )}

        {/* ===========================================
            REMINDER FILTERS
            =========================================== */}

        <div className="grid gap-3 lg:grid-cols-3">
          <PaymentSourceFilter
            id="cheque-reminder-source"
            value={sourceFilter}
            onChange={setSourceFilter}
          />

          <div>
            <label
              htmlFor="cheque-reminder-status"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Reminder Status
            </label>

            <select
              id="cheque-reminder-status"
              value={reminderFilter}
              onChange={(event) =>
                setReminderFilter(event.target.value)
              }
              className={inputClass}
            >
              <option value="ALL">
                All Active Reminders and Reviews
              </option>

              <option value="DUE_TODAY">
                Due Today
              </option>

              <option value="OVERDUE">
                Overdue
              </option>

              <option value="UPCOMING">
                Upcoming
              </option>

              <option value="UNKNOWN">
                Requires Review
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cheque-reminder-search"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Search Cheques
            </label>

            <input
              id="cheque-reminder-search"
              type="search"
              value={reminderSearch}
              onChange={(event) =>
                setReminderSearch(event.target.value)
              }
              placeholder="Invoice, order, cheque or bank"
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            {ready
              ? `${visibleReminders.length} matching reminder(s)`
              : "Reminder count unavailable"}
          </p>

          <button
            type="button"
            onClick={clearReminderFilters}
            className="text-xs font-semibold text-[#3654FF] hover:underline"
          >
            Clear Filters
          </button>
        </div>

        {/* COMBINED REMINDER TABLE */}

        <ChequeTable
          records={visibleReminders}
          selectedKey={selectedKey}
          onSelect={openChequeDetails}
          ready={ready}
          busy={busy}
          loading={loading}
          isReminderTable={true}
        />
      </div>

      {/* =============================================
          COMPLETE COMBINED CHEQUE PAYMENT HISTORY

          Includes all wholesale and direct sales
          payments, including confirmed and rejected.
          ============================================= */}

      <div
        ref={historyRef}
        className="space-y-4 rounded-2xl border bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#17265B]">
              <ReceiptText size={20} />

              All Cheque Payments
            </h3>

            <p className="mt-1 text-xs text-slate-500">
              Complete wholesale and direct sales
              cheque payment history.
            </p>
          </div>

          <span className="rounded-lg bg-[#EAF0FF] px-3 py-2 text-xs font-semibold text-[#3654FF]">
            {ready
              ? `${receipts.length} Total Payments`
              : "Not refreshed"}
          </span>
        </div>

        {!ready && receipts.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Showing the last successfully retrieved cheque
            history. Current payment status must be verified
            before performing payment operations.
          </div>
        )}

        {/* PAYMENT HISTORY FILTERS */}

        <div className="grid gap-3 lg:grid-cols-3">
          <PaymentSourceFilter
            id="cheque-history-source"
            value={historySource}
            onChange={setHistorySource}
          />

          <div>
            <label
              htmlFor="cheque-history-status"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Payment Status
            </label>

            <select
              id="cheque-history-status"
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value)
              }
              className={inputClass}
            >
              <option value="ALL">
                All Statuses
              </option>

              {paymentStatusOptions.map((value) => (
                <option
                  key={value}
                  value={value}
                >
                  {statuses[value]?.[0] ||
                    value.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="cheque-history-search"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Search Payment History
            </label>

            <input
              id="cheque-history-search"
              type="search"
              value={historySearch}
              onChange={(event) =>
                setHistorySearch(event.target.value)
              }
              placeholder="Invoice, order, vehicle or cheque"
              className={inputClass}
            />
          </div>
        </div>

        {/* HISTORY COUNT AND TOTAL */}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            {visible.length} matching payment(s)

            {" — "}

            {ready
              ? money(calculateReminderAmount(visible))
              : "Total not refreshed"}
          </p>

          <button
            type="button"
            onClick={clearHistoryFilters}
            className="text-xs font-semibold text-[#3654FF] hover:underline"
          >
            Clear Filters
          </button>
        </div>

        {/* COMPLETE PAYMENT HISTORY TABLE */}

        <ChequeTable
          records={visible}
          selectedKey={selectedKey}
          onSelect={openChequeDetails}
          ready={ready}
          busy={busy}
          loading={loading}
          isReminderTable={false}
        />
      </div>

      {/* =============================================
          DIRECT SALES CHEQUE DETAIL PANEL

          Confirmed direct sales cheques such as INV-6
          remain accessible from the payment history.
          ============================================= */}

      {selected && selectedIsDirectSales && (
        <div ref={detailsRef}>
          <DirectSalesReminderDetails
            receipt={selected}
            ready={ready}
            onClose={closeChequeDetails}
          />
        </div>
      )}

      {/* =============================================
          WHOLESALE CHEQUE DETAIL PANEL

          All existing proof, approval, rejection
          and clearance functionality preserved.
          ============================================= */}

      {selected && selectedIsWholesale && (
        <div
          ref={detailsRef}
          className="space-y-4 rounded-2xl border bg-white p-5"
        >

          {/* DETAIL HEADER */}

          <div className="flex justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                Cheque #{idOf(selected)}

                {" — "}

                {paymentReference(selected)}
              </h3>

              <p className="mt-2 text-sm">
                Amount:{" "}

                <strong>
                  {money(selected.amount)}
                </strong>
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={closeChequeDetails}
              aria-label="Close cheque details"
            >
              <X size={20} />
            </button>
          </div>

          {/* PAYMENT / REMINDER STATUS */}

          <div className="flex flex-wrap gap-2">
            <Status receipt={selected} />

            <SourceBadge receipt={selected} />

            {ready && (
              <ReminderStatus receipt={selected} />
            )}
          </div>

          {!ready && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              Payment information must be refreshed before
              approval, rejection or confirmation.
            </p>
          )}

          {/* CHEQUE INFORMATION */}

          <ChequeDetailFields
            receipt={selected}
            ready={ready}
          />

          {/* CHEQUE REMINDER / CONFIRMATION REVIEW */}

          <ChequeReminderMessage
            receipt={selected}
            ready={ready}
          />

          {/* =========================================
              EXISTING CHEQUE PHOTOGRAPH / PDF
              ========================================= */}

          <div className="rounded-xl border bg-slate-50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Landmark
                size={18}
                className="text-slate-600"
              />

              <p className="font-semibold">
                {selected.proofOriginalName || "Cheque photo"}
              </p>
            </div>

            {proofLoading && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <RefreshCw
                  size={16}
                  className="animate-spin"
                />

                Loading photo...
              </div>
            )}

            {proofError && (
              <p
                role="alert"
                className="text-sm text-red-700"
              >
                {proofError}
              </p>
            )}

            {proofReady && (
              <>
                {proof.type.startsWith("image/") ? (
                  <img
                    src={proof.url}
                    alt="Submitted cheque"
                    className="mx-auto max-h-[600px] max-w-full object-contain"
                  />
                ) : (
                  <iframe
                    title="Cheque proof"
                    src={proof.url}
                    className="h-[500px] w-full"
                  />
                )}

                <a
                  href={proof.url}
                  download={`cheque-${idOf(selected)}.${
                    proof.type === "application/pdf"
                      ? "pdf"
                      : proof.type === "image/png"
                        ? "png"
                        : "jpg"
                  }`}
                  className="mt-3 inline-block text-sm font-semibold text-blue-700 underline"
                >
                  Download cheque proof
                </a>
              </>
            )}
          </div>

          {/* =========================================
              EXISTING APPROVAL / CLEARANCE / REJECTION
              ========================================= */}

          {(canReview || canClear) && (
            <div className="grid gap-4 lg:grid-cols-2">

              {/* APPROVAL / CLEARANCE PANEL */}

              <div className="space-y-3 rounded-xl border border-green-200 p-4">
                <h4 className="flex items-center gap-2 font-bold text-green-800">
                  <CheckCircle2 size={18} />

                  {canReview
                    ? "Approve Cheque"
                    : "Confirm Bank Clearance"}
                </h4>

                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={
                      paymentActionsDisabled ||
                      (canReview && !proofReady)
                    }
                    onChange={(event) =>
                      setChecked(event.target.checked)
                    }
                  />

                  {canReview
                    ? "I reviewed the cheque photo and amount."
                    : "I verified the cheque has cleared and the amount was credited to the company account."}
                </label>

                <button
                  type="button"
                  onClick={() =>
                    submit(
                      canReview
                        ? "approve"
                        : "clear"
                    )
                  }
                  disabled={
                    paymentActionsDisabled ||
                    !checked ||
                    (canReview && !proofReady)
                  }
                  className="w-full rounded-xl bg-green-600 px-4 py-3 font-bold text-white disabled:opacity-50"
                >
                  {busy
                    ? "Processing..."
                    : canReview
                      ? "Approve Cheque"
                      : "Confirm Bank Clearance"}
                </button>
              </div>

              {/* REJECTION PANEL */}

              <div className="space-y-3 rounded-xl border border-red-200 p-4">
                <h4 className="font-bold text-red-800">
                  Reject Cheque
                </h4>

                <textarea
                  aria-label="Rejection reason"
                  value={reason}
                  onChange={(event) =>
                    setReason(event.target.value)
                  }
                  maxLength={500}
                  disabled={busy}
                  rows={3}
                  placeholder="Reason for rejection or dishonour"
                  className="w-full rounded-xl border p-3 text-sm"
                />

                <button
                  type="button"
                  onClick={() => submit("reject")}
                  disabled={
                    paymentActionsDisabled ||
                    !reason.trim() ||
                    reason.trim().length > 500
                  }
                  className="w-full rounded-xl bg-red-600 px-4 py-3 font-bold text-white disabled:opacity-50"
                >
                  Reject Cheque
                </button>
              </div>
            </div>
          )}

          {/* CONFIRMED / REJECTED PAYMENT INFORMATION */}

          <PaymentResultNotice
            receipt={selected}
            ready={ready}
          />
        </div>
      )}

    </section>
  );
}