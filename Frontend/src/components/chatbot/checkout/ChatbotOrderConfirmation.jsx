import {
  CheckCircle2,
  PackageCheck,
  ArrowRight,
  RotateCcw,
  Wallet,
  ClipboardList,
  X,
  Banknote,
  Landmark,
  ReceiptText,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";

import {
  formatChatbotMoney,
  moneyToCents,
} from "../../../utils/chatbotValidation";

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../../utils/chatbotCheckoutSteps";

// =====================================================
// SUPPORTED PAYMENT METHOD CONFIGURATION
//
// Supported methods:
//
// CASH
// BANK_TRANSFER
// CHEQUE
// CREDIT
//
// These configurations provide display information.
//
// They do not define payment eligibility, approval,
// settlement or actual payment completion.
// =====================================================

const PAYMENT_CONFIG = Object.freeze({

  CASH: {
    icon:
      Banknote,

    title:
      "Cash Payment",

    description:
      "Follow the cash payment arrangement confirmed by the company. Payment completion will be recorded separately by the existing payment system.",
  },

  BANK_TRANSFER: {
    icon:
      Landmark,

    title:
      "Bank Transfer Payment",

    description:
      "Follow the company's bank transfer instructions. If a bank slip or payment reference is required, use the existing payment submission process. Payment remains subject to administrator verification.",
  },

  CHEQUE: {
    icon:
      ReceiptText,

    title:
      "Cheque Payment",

    description:
      "Follow the company's accepted cheque payment arrangement. Provide any required cheque details through the existing payment process. Payment remains subject to verification and applicable cheque clearance.",
  },

  CREDIT: {
    icon:
      Wallet,

    title:
      "Credit Payment",

    description:
      "Your order has been created using the selected credit payment arrangement. The intended cash payment and requested credit are recorded separately from actual payments received. Please review My Orders for the latest payment information and outstanding balance.",
  },

});

// =====================================================
// NORMALIZE BACKEND STATUS FOR DISPLAY
//
// Do not invent an order or payment status.
//
// Example:
//
// PENDING_VERIFICATION
//
// Pending Verification
// =====================================================

function formatStatus(value) {
  return String(value ?? "")
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(
      /\b\w/g,

      (character) =>
        character.toUpperCase()
    );
}

// =====================================================
// NORMALIZE BACKEND STATUS CODE
// =====================================================

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

// =====================================================
// PAYMENT METHOD DISPLAY
//
// Supported new methods use the shared payment labels.
//
// Preserve historical or legacy payment methods when
// displaying an already-created order.
//
// Do not convert historical Cash on Delivery orders
// into Cash orders.
// =====================================================

function formatPaymentMethod(value) {
  if (
    value === null ||

    value === undefined ||

    String(value).trim() === ""
  ) {
    return "";
  }

  const code =
    normalizePaymentMethod(value);

  if (
    isSupportedPaymentMethod(code)
  ) {
    return getPaymentMethodLabel(
      code
    );
  }

  // Preserve the actual historical backend value.

  return formatStatus(value);
}

// =====================================================
// NEW: FORMAT VERIFIED ORDER MONEY
//
// Missing monetary values must not become zero.
//
// Zero remains valid for:
//
// Intended cash payment.
// Requested credit.
// =====================================================

function formatVerifiedMoney(
  value,

  allowZero = true
) {
  if (
    moneyToCents(
      value,

      allowZero
    ) === null
  ) {
    return "Unavailable";
  }

  return formatChatbotMoney(
    value
  );
}

// =====================================================
// ORDER AND PAYMENT STATUS STYLING
//
// Styling only.
//
// Order status and payment status are treated
// separately.
//
// An order being CONFIRMED or DELIVERED does not
// automatically mean its payment has been completed.
// =====================================================

function getStatusClass(
  status,

  type = "order"
) {
  const value =
    normalizeStatus(status);

  // ===================================================
  // SUCCESSFUL / APPROVED STATUS
  // ===================================================

  const successfulStatuses =

    type === "payment"

      ? [
          "PAID",

          "APPROVED",

          "PAYMENT_APPROVED",

          "VERIFIED",

          "PAYMENT_VERIFIED",

          "CLEARED",

          "SETTLED",

          "FULLY_PAID",

          "PAYMENT_COMPLETED",
        ]

      : [
          "APPROVED",

          "COMPLETED",

          "DELIVERED",

          "CONFIRMED",
        ];

  if (
    successfulStatuses.includes(value)
  ) {
    return "bg-emerald-50 text-emerald-700";
  }

  // ===================================================
  // REJECTED / FAILED STATUS
  // ===================================================

  if (
    [
      "REJECTED",

      "PAYMENT_REJECTED",

      "FAILED",

      "PAYMENT_FAILED",

      "CANCELLED",

      "CANCELED",

      "DECLINED",

      "BOUNCED",

      "CHEQUE_BOUNCED",

      "RETURNED",

      "OVERDUE",
    ].includes(value)
  ) {
    return "bg-red-50 text-red-700";
  }

  // ===================================================
  // PENDING / OUTSTANDING STATUS
  // ===================================================

  if (
    [
      "PENDING",

      "PENDING_PAYMENT",

      "PENDING_APPROVAL",

      "PENDING_VERIFICATION",

      "PENDING_CLEARANCE",

      "AWAITING_PAYMENT",

      "AWAITING_VERIFICATION",

      "UNPAID",

      "PROCESSING",

      "PARTIALLY_PAID",

      "PARTIAL",

      "PAYMENT_PENDING",

      "CREDIT_PENDING",

      "CREDIT_APPROVED",

      "OUTSTANDING",

      "DUE",
    ].includes(value)
  ) {
    return "bg-amber-50 text-amber-800";
  }

  // ===================================================
  // OTHER BACKEND STATUS
  // ===================================================

  return "bg-[#EAF0FF] text-[#3654FF]";
}

// =====================================================
// PAYMENT STATUS INFORMATION
//
// Only explicit backend settlement statuses are
// treated as completed payments.
//
// APPROVED and VERIFIED do not automatically mean
// that an outstanding balance has been fully paid.
// =====================================================

function isPaymentCompleted(status) {
  return [
    "PAID",

    "SETTLED",

    "FULLY_PAID",

    "PAYMENT_COMPLETED",
  ].includes(
    normalizeStatus(status)
  );
}

// =====================================================
// PAYMENT APPROVAL
// =====================================================

function isPaymentApproved(status) {
  return [
    "APPROVED",

    "PAYMENT_APPROVED",

    "VERIFIED",

    "PAYMENT_VERIFIED",

    "CLEARED",
  ].includes(
    normalizeStatus(status)
  );
}

// =====================================================
// PAYMENT REJECTION
// =====================================================

function isPaymentRejected(status) {
  return [
    "REJECTED",

    "PAYMENT_REJECTED",

    "FAILED",

    "PAYMENT_FAILED",

    "DECLINED",

    "BOUNCED",

    "CHEQUE_BOUNCED",

    "RETURNED",
  ].includes(
    normalizeStatus(status)
  );
}

// =====================================================
// NEW: CHECK CANCELLED OR REJECTED ORDER
//
// Used to prevent instructions encouraging payment
// against cancelled or rejected orders.
// =====================================================

function isInactiveOrder(status) {
  return [
    "CANCELLED",

    "CANCELED",

    "REJECTED",
  ].includes(
    normalizeStatus(status)
  );
}

// =====================================================
// NEW: VALIDATE CONFIRMED CREDIT BREAKDOWN
//
// Expected confirmed Credit order:
//
// {
//   orderId: 25,
//   placed: true,
//   paymentMethod: "CREDIT",
//   totalAmount: 8370,
//   creditCashAmount: 3000,
//   requestedCredit: 5370
// }
//
// Full credit:
//
// {
//   totalAmount: 8370,
//   creditCashAmount: 0,
//   requestedCredit: 8370
// }
//
// Both amounts must originate from the verified order
// confirmation or its verified checkout quotation.
//
// The component must never invent missing credit
// values or calculate the actual outstanding balance.
//
// Intended cash payment is not actual received cash.
// =====================================================

function getVerifiedCreditBreakdown({
  totalAmount,

  creditCashAmount,

  requestedCredit,
}) {

  // ===================================================
  // VERIFY CONFIRMED ORDER TOTAL
  // ===================================================

  const totalCents =
    moneyToCents(
      totalAmount,

      false
    );

  // ===================================================
  // VERIFY INTENDED CASH AMOUNT
  //
  // Zero is allowed for full credit.
  // ===================================================

  const cashCents =
    moneyToCents(
      creditCashAmount,

      true
    );

  // ===================================================
  // VERIFY REQUESTED CREDIT
  //
  // Zero is allowed when the intended cash amount
  // covers the complete order total.
  // ===================================================

  const creditCents =
    moneyToCents(
      requestedCredit,

      true
    );

  // ===================================================
  // REJECT MISSING OR INVALID MONETARY VALUES
  // ===================================================

  if (
    totalCents === null ||

    cashCents === null ||

    creditCents === null
  ) {
    return null;
  }

  // ===================================================
  // VERIFY PAYMENT ARRANGEMENT LIMITS
  // ===================================================

  if (
    cashCents > totalCents ||

    creditCents > totalCents
  ) {
    return null;
  }

  // ===================================================
  // VERIFY COMPLETE PAYMENT BREAKDOWN
  //
  // Intended Cash + Requested Credit = Order Total
  //
  // Integer cents avoid floating-point comparison
  // errors.
  // ===================================================

  const combinedCents =
    cashCents +

    creditCents;

  if (
    !Number.isSafeInteger(
      combinedCents
    ) ||

    combinedCents !== totalCents
  ) {
    return null;
  }

  // ===================================================
  // DETERMINE PAYMENT ARRANGEMENT TYPE
  //
  // These describe the original payment arrangement.
  //
  // They do not indicate actual payment completion.
  // ===================================================

  const fullCredit =
    cashCents === 0 &&

    creditCents === totalCents;

  const partialCredit =
    cashCents > 0 &&

    creditCents > 0;

  const fullCashAmount =
    cashCents === totalCents &&

    creditCents === 0;

  // ===================================================
  // DISPLAY PERCENTAGES
  //
  // Used for visual presentation only.
  // ===================================================

  const cashPercentage =
    (
      cashCents /

      totalCents
    ) * 100;

  const creditPercentage =
    (
      creditCents /

      totalCents
    ) * 100;

  return {
    totalAmount:
      totalCents / 100,

    creditCashAmount:
      cashCents / 100,

    requestedCredit:
      creditCents / 100,

    fullCredit,

    partialCredit,

    fullCashAmount,

    cashPercentage,

    creditPercentage,
  };
}

// =====================================================
// NEW: CREDIT ARRANGEMENT LABEL
//
// Display only.
//
// The actual selected payment method remains CREDIT.
// =====================================================

function getCreditArrangementLabel(
  creditBreakdown
) {
  if (!creditBreakdown) {
    return "Unavailable";
  }

  if (creditBreakdown.fullCredit) {
    return "Full Credit";
  }

  if (creditBreakdown.partialCredit) {
    return "Partial Cash + Credit";
  }

  if (creditBreakdown.fullCashAmount) {
    return "Full Intended Cash Payment";
  }

  return "Credit Payment Arrangement";
}

// =====================================================
// CONFIRMATION INFORMATION ROW
// =====================================================

function ConfirmationRow({
  label,

  value,
}) {
  if (
    value === null ||

    value === undefined ||

    value === ""
  ) {
    return null;
  }

  return (
    <div className="flex items-start justify-between gap-3">

      <span className="text-xs text-gray-500">

        {label}

      </span>

      <span className="max-w-[65%] break-words text-right text-xs font-semibold text-[#17265B]">

        {String(value)}

      </span>

    </div>
  );
}

// =====================================================
// BACKEND STATUS BADGE
//
// Displays the actual status returned by the backend.
//
// No default PAID or APPROVED value is introduced.
// =====================================================

function StatusRow({
  label,

  status,

  type = "order",
}) {
  if (
    status === null ||

    status === undefined ||

    String(status).trim() === ""
  ) {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-3">

      <span className="text-xs text-gray-500">

        {label}

      </span>

      <span
        className={`rounded-full px-3 py-1.5 text-right text-[10px] font-bold ${getStatusClass(
          status,

          type
        )}`}
      >

        {formatStatus(status)}

      </span>

    </div>
  );
}

// =====================================================
// NEW: CONFIRMED CREDIT PAYMENT SUMMARY
//
// Displays the original Credit payment arrangement
// associated with a successfully created order.
//
// This is not the live outstanding balance.
//
// Actual cash receipts, payment verification and
// outstanding amounts remain managed by the existing
// payment system.
// =====================================================

function CreditPaymentConfirmation({
  creditBreakdown,

  paymentStatus,

  orderStatus,
}) {

  // ===================================================
  // MISSING OR INVALID CREDIT INFORMATION
  //
  // Preserve the successful order confirmation.
  //
  // Do not display fabricated credit values merely
  // because an order was successfully created.
  // ===================================================

  if (!creditBreakdown) {
    return (
      <div
        role="alert"

        className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
      >

        <AlertCircle
          size={19}

          className="shrink-0 text-amber-700"
        />

        <div>

          <p className="text-xs font-bold text-amber-800">

            Credit Information Unavailable

          </p>

          <p className="mt-1 text-[11px] leading-5 text-amber-800">

            Your order has been created, but its credit
            payment breakdown could not be verified.

            Please check the order and payment information
            in My Orders or contact the company.

          </p>

        </div>

      </div>
    );
  }

  // ===================================================
  // ACTUAL BACKEND SETTLEMENT STATUS
  // ===================================================

  const paymentCompleted =
    isPaymentCompleted(
      paymentStatus
    );

  const inactiveOrder =
    isInactiveOrder(
      orderStatus
    );

  const arrangementLabel =
    getCreditArrangementLabel(
      creditBreakdown
    );

  return (
    <div className="overflow-hidden rounded-xl border border-[#DCE6FF] bg-[#F5F8FF]">

      {/* =============================================
          CREDIT PAYMENT HEADER
          ============================================= */}

      <div className="flex items-center gap-3 border-b border-[#DCE6FF] p-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Wallet size={22} />

        </div>

        <div className="min-w-0">

          <h4 className="text-xs font-bold text-[#17265B]">

            Credit Payment Arrangement

          </h4>

          <p className="mt-1 text-[11px] font-medium text-[#3654FF]">

            {arrangementLabel}

          </p>

        </div>

      </div>

      {/* =============================================
          CONFIRMED CREDIT ARRANGEMENT VALUES
          ============================================= */}

      <div className="space-y-3 p-3">

        {/* TOTAL ORDER AMOUNT */}

        <ConfirmationRow

          label="Total Order Amount"

          value={
            formatVerifiedMoney(
              creditBreakdown.totalAmount,

              false
            )
          }

        />

        {/* ===========================================
            INTENDED CASH PAYMENT
            =========================================== */}

        <div className="rounded-xl border border-emerald-100 bg-white p-3">

          <div className="flex items-center gap-2">

            <Banknote
              size={18}

              className="shrink-0 text-emerald-600"
            />

            <span className="text-xs font-medium text-gray-500">

              Intended Cash Payment

            </span>

          </div>

          <p className="mt-2 break-words text-lg font-bold text-emerald-700">

            {
              formatVerifiedMoney(
                creditBreakdown.creditCashAmount,

                true
              )
            }

          </p>

          <p className="mt-1 text-[10px] leading-5 text-gray-500">

            Cash amount specified in the original
            payment arrangement.

          </p>

        </div>

        {/* ===========================================
            REQUESTED CREDIT AMOUNT
            =========================================== */}

        <div className="rounded-xl border border-[#DCE6FF] bg-white p-3">

          <div className="flex items-center gap-2">

            <Wallet
              size={18}

              className="shrink-0 text-[#3654FF]"
            />

            <span className="text-xs font-medium text-gray-500">

              Requested Credit at Order Creation

            </span>

          </div>

          <p className="mt-2 break-words text-xl font-bold text-[#3654FF]">

            {
              formatVerifiedMoney(
                creditBreakdown.requestedCredit,

                true
              )
            }

          </p>

          <p className="mt-1 text-[10px] leading-5 text-gray-500">

            Credit amount requested when the order
            was created.

          </p>

        </div>

        {/* ===========================================
            ORIGINAL PAYMENT ARRANGEMENT BREAKDOWN

            A visual representation of the verified
            original cash and credit amounts.

            Does not represent payment progress.
            =========================================== */}

        <div className="py-1">

          <div
            role="img"

            aria-label={`Original intended cash amount ${creditBreakdown.cashPercentage.toFixed(
              1
            )} percent, original requested credit ${creditBreakdown.creditPercentage.toFixed(
              1
            )} percent`}

            className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E5EAF5]"
          >

            {creditBreakdown.cashPercentage > 0 && (

              <div
                className="h-full bg-emerald-500"

                style={{
                  width:
                    `${creditBreakdown.cashPercentage}%`,
                }}
              />

            )}

            {creditBreakdown.creditPercentage > 0 && (

              <div
                className="h-full bg-[#3654FF]"

                style={{
                  width:
                    `${creditBreakdown.creditPercentage}%`,
                }}
              />

            )}

          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">

            <div className="flex items-center gap-1.5">

              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />

              <span className="text-[10px] text-gray-500">

                Intended Cash

                {" "}

                {
                  creditBreakdown.cashPercentage.toFixed(
                    1
                  )
                }

                %

              </span>

            </div>

            <div className="flex items-center gap-1.5">

              <span className="h-2 w-2 shrink-0 rounded-full bg-[#3654FF]" />

              <span className="text-[10px] text-gray-500">

                Requested Credit

                {" "}

                {
                  creditBreakdown.creditPercentage.toFixed(
                    1
                  )
                }

                %

              </span>

            </div>

          </div>

        </div>

        {/* ===========================================
            FULL CREDIT ARRANGEMENT
            =========================================== */}

        {creditBreakdown.fullCredit && (

          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-[#EDF1FF] p-3">

            <CheckCircle2
              size={17}

              className="shrink-0 text-[#3654FF]"
            />

            <div>

              <p className="text-xs font-semibold text-[#17265B]">

                Full Credit Requested

              </p>

              <p className="mt-1 text-[11px] leading-5 text-gray-600">

                The original intended cash amount was

                {" "}

                {
                  formatVerifiedMoney(
                    creditBreakdown.creditCashAmount,

                    true
                  )
                }

                .

                {" "}

                The entire order value was requested
                under the credit payment arrangement.

              </p>

            </div>

          </div>

        )}

        {/* ===========================================
            PARTIAL CASH + CREDIT ARRANGEMENT
            =========================================== */}

        {creditBreakdown.partialCredit && (

          <div className="rounded-lg bg-white p-3">

            <p className="text-xs font-semibold text-[#17265B]">

              Partial Cash + Credit

            </p>

            <p className="mt-1 text-[11px] leading-5 text-gray-600">

              Your original payment arrangement consists
              of

              {" "}

              <strong className="text-emerald-700">

                {
                  formatVerifiedMoney(
                    creditBreakdown.creditCashAmount,

                    true
                  )
                }

              </strong>

              {" "}

              in intended cash payment and

              {" "}

              <strong className="text-[#3654FF]">

                {
                  formatVerifiedMoney(
                    creditBreakdown.requestedCredit,

                    true
                  )
                }

              </strong>

              {" "}

              in requested credit.

            </p>

          </div>

        )}

        {/* ===========================================
            FULL INTENDED CASH AMOUNT

            Retain CREDIT as the actual stored payment
            method.

            Do not convert the order to CASH locally.
            =========================================== */}

        {creditBreakdown.fullCashAmount && (

          <div className="rounded-lg bg-white p-3">

            <p className="text-xs font-semibold text-[#17265B]">

              Full Intended Cash Payment

            </p>

            <p className="mt-1 text-[11px] leading-5 text-gray-600">

              The intended cash amount covers the
              entire original order total.

              No remaining credit amount was requested.

              The stored payment method remains Credit.

            </p>

          </div>

        )}

        {/* ===========================================
            ORIGINAL ARRANGEMENT / ACTUAL PAYMENT
            DISTINCTION
            =========================================== */}

        <div className="flex items-start gap-2 border-t border-[#DCE6FF] pt-3">

          <ShieldCheck
            size={17}

            className="shrink-0 text-[#3654FF]"
          />

          <div>

            <p className="text-[11px] leading-5 text-gray-500">

              These amounts describe the original
              payment arrangement, not cash already
              received or the current outstanding balance.

            </p>

            {inactiveOrder ? (

              <p className="mt-2 text-[11px] leading-5 text-amber-700">

                Please check the current order status
                in My Orders before taking further
                payment action.

              </p>

            ) : paymentCompleted ? (

              <p className="mt-2 text-[11px] font-medium leading-5 text-emerald-700">

                The backend has separately recorded
                your payment as completed.

              </p>

            ) : (

              <p className="mt-2 text-[11px] leading-5 text-gray-500">

                Please review My Orders for actual
                received payments, payment verification
                and the latest outstanding balance.

              </p>

            )}

          </div>

        </div>

      </div>

    </div>
  );
}

// =====================================================
// PAYMENT STATUS AND METHOD INFORMATION
//
// Displays payment-specific information without
// changing the existing backend payment status.
//
// Existing Cash, Bank Transfer and Cheque
// payment instructions remain preserved.
// =====================================================

function PaymentInformation({
  paymentMethod,

  paymentStatus,

  orderStatus,
}) {
  const paymentCode =
    normalizePaymentMethod(
      paymentMethod
    );

  const configuration =

    isSupportedPaymentMethod(
      paymentCode
    )

      ? PAYMENT_CONFIG[paymentCode]

      : null;

  // ===================================================
  // CANCELLED ORDER
  //
  // Do not provide instructions encouraging payment
  // against an already cancelled or rejected order.
  // ===================================================

  if (
    isInactiveOrder(
      orderStatus
    )
  ) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">

        <AlertCircle
          size={18}

          className="shrink-0 text-amber-700"
        />

        <p className="text-xs leading-5 text-amber-800">

          Please check the current order status in
          My Orders before taking any further
          payment action.

        </p>

      </div>
    );
  }

  // ===================================================
  // PAYMENT COMPLETED
  //
  // Show only when explicitly confirmed by the backend.
  // ===================================================

  if (
    isPaymentCompleted(
      paymentStatus
    )
  ) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">

        <CheckCircle2
          size={19}

          className="shrink-0 text-emerald-600"
        />

        <div>

          <p className="text-xs font-bold text-emerald-800">

            Payment Completed

          </p>

          <p className="mt-1 text-xs leading-5 text-emerald-700">

            Your payment has been recorded as
            completed by the existing payment system.

          </p>

        </div>

      </div>
    );
  }

  // ===================================================
  // PAYMENT REJECTED OR FAILED
  // ===================================================

  if (
    isPaymentRejected(
      paymentStatus
    )
  ) {
    return (
      <div
        role="alert"

        className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3"
      >

        <AlertCircle
          size={19}

          className="shrink-0 text-red-600"
        />

        <div>

          <p className="text-xs font-bold text-red-700">

            Payment Requires Attention

          </p>

          <p className="mt-1 text-xs leading-5 text-red-700">

            Your order has been created, but its payment
            requires attention.

            Please review the payment information in
            My Orders or contact the company before
            making another payment.

          </p>

        </div>

      </div>
    );
  }

  // ===================================================
  // PAYMENT APPROVED OR VERIFIED
  //
  // Approval is not automatically treated as
  // complete payment settlement.
  // ===================================================

  if (
    isPaymentApproved(
      paymentStatus
    )
  ) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-3">

        <ShieldCheck
          size={19}

          className="shrink-0 text-[#3654FF]"
        />

        <div>

          <p className="text-xs font-bold text-[#17265B]">

            Payment Verification Updated

          </p>

          <p className="mt-1 text-xs leading-5 text-gray-600">

            Your payment status has been updated by
            the existing payment system.

            Please review My Orders for the latest
            payment information and any remaining
            balance.

          </p>

        </div>

      </div>
    );
  }

  // ===================================================
  // PAYMENT METHOD NOT AVAILABLE
  //
  // Preserve historical records without inventing
  // payment instructions for an unsupported method.
  // ===================================================

  if (!configuration) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-[#E5EAF5] bg-white p-3">

        <AlertCircle
          size={18}

          className="shrink-0 text-[#3654FF]"
        />

        <p className="text-xs leading-5 text-gray-600">

          Please view My Orders to confirm the payment
          information associated with this order.

        </p>

      </div>
    );
  }

  // ===================================================
  // DISPLAY METHOD-SPECIFIC PAYMENT INFORMATION
  // ===================================================

  const Icon =
    configuration.icon;

  return (
    <div className="overflow-hidden rounded-xl border border-[#DCE6FF] bg-white">

      {/* PAYMENT METHOD HEADER */}

      <div className="flex items-center gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] p-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Icon size={22} />

        </div>

        <div>

          <p className="text-[11px] text-gray-500">

            Selected Payment Method

          </p>

          <p className="mt-1 text-sm font-bold text-[#17265B]">

            {configuration.title}

          </p>

        </div>

      </div>

      {/* PAYMENT METHOD DESCRIPTION */}

      <div className="space-y-3 p-3">

        <p className="text-xs leading-6 text-gray-600">

          {configuration.description}

        </p>

        {/* PAYMENT STATUS NOT PROVIDED */}

        {!String(
          paymentStatus ?? ""
        ).trim() && (

          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5">

            <AlertCircle
              size={16}

              className="shrink-0 text-amber-700"
            />

            <p className="text-[11px] leading-5 text-amber-800">

              Payment status has not yet been provided.
              Please verify the current payment state
              in My Orders before making a payment.

            </p>

          </div>

        )}

        {/* ORDER CREATION AND PAYMENT ARE SEPARATE */}

        <div className="flex items-start gap-2 border-t border-[#E5EAF5] pt-3">

          <ShieldCheck
            size={17}

            className="shrink-0 text-[#3654FF]"
          />

          <p className="text-[11px] leading-5 text-gray-500">

            Your order has been created successfully.
            Payment completion is verified separately.

          </p>

        </div>

      </div>

    </div>
  );
}

// =====================================================
// MAIN CHATBOT ORDER CONFIRMATION
//
// Existing props preserved:
//
// order
// orderPlaced
// totalAmount
// paymentMethod
// onViewOrders
// onNewConversation
// onClose
// showActions
//
// NEW OPTIONAL PROPS:
//
// paymentMethodCode
// paymentStatus
// creditCashAmount
// requestedCredit
//
// This component displays an actual order creation
// response from the factory backend.
//
// It does not:
//
// - Create another order.
// - Process a payment.
// - Modify payment status.
// - Automatically approve payments.
// - Modify customer credit limits.
// - Calculate a live outstanding balance.
// - Call Ollama.
// - Change historical orders.
// =====================================================

export default function ChatbotOrderConfirmation({
  order = null,

  orderPlaced = false,

  totalAmount = null,

  paymentMethod = "",

  // ===================================================
  // NEW: VERIFIED PAYMENT INFORMATION
  //
  // Supplied by the updated ChatbotMessage.jsx.
  // ===================================================

  paymentMethodCode = "",

  paymentStatus: providedPaymentStatus = "",

  creditCashAmount,

  requestedCredit,

  // ===================================================
  // EXISTING NAVIGATION CALLBACKS
  // ===================================================

  onViewOrders,

  onNewConversation,

  onClose,

  showActions = true,
}) {

  // ===================================================
  // REQUIRE CONFIRMED ORDER CREATION
  //
  // Never display order success based solely on a
  // customer pressing the confirmation button.
  //
  // The updated checkout controller must explicitly
  // return placed: true.
  // ===================================================

  if (
    orderPlaced !== true ||

    !order ||

    typeof order !== "object" ||

    Array.isArray(order) ||

    order.success === false ||

    order.placed !== true ||

    order.orderId === null ||

    order.orderId === undefined ||

    (
      typeof order.orderId !== "string" &&

      typeof order.orderId !== "number"
    ) ||

    String(
      order.orderId
    ).trim() === ""
  ) {
    return null;
  }

  // Reject invalid numeric order identifiers.

  if (
    typeof order.orderId === "number" &&

    (
      !Number.isSafeInteger(
        order.orderId
      ) ||

      order.orderId <= 0
    )
  ) {
    return null;
  }

  // ===================================================
  // ACTUAL ORDER NUMBER
  // ===================================================

  const orderNumber =
    order.orderNumber ??

    order.orderId;

  // ===================================================
  // CONFIRMED ORDER TOTAL
  //
  // Prefer the actual backend order amount.
  //
  // Preserve the existing verified quotation fallback.
  // ===================================================

  const confirmedTotal =
    order.totalAmount ??

    totalAmount;

  // ===================================================
  // UPDATED: ACTUAL PAYMENT METHOD
  //
  // Prefer the original confirmed order information.
  //
  // Support paymentMethodCode introduced by the updated
  // ChatbotMessage.jsx.
  //
  // Preserve historical backend values.
  // ===================================================

  const payment =
    order.paymentMethod ||

    order.paymentMethodCode ||

    paymentMethod ||

    paymentMethodCode ||

    "";

  // ===================================================
  // CANONICAL PAYMENT METHOD
  // ===================================================

  const normalizedPaymentCode =
    normalizePaymentMethod(
      order.paymentMethodCode ||

      order.paymentMethod ||

      paymentMethodCode ||

      paymentMethod
    );

  const supportedPaymentCode =

    isSupportedPaymentMethod(
      normalizedPaymentCode
    )

      ? normalizedPaymentCode

      : "";

  const paymentLabel =
    formatPaymentMethod(
      supportedPaymentCode ||

      payment
    );

  // ===================================================
  // ACTUAL BACKEND ORDER STATUS
  // ===================================================

  const orderStatus =
    order.orderStatus ||

    order.status ||

    "";

  // ===================================================
  // UPDATED: ACTUAL BACKEND PAYMENT STATUS
  //
  // Prefer the confirmed order's payment status.
  //
  // The previously verified message status is
  // supported as a compatibility fallback.
  //
  // Never use orderStatus as a payment status.
  //
  // Never automatically assume PAID.
  // ===================================================

  const paymentStatus =
    order.paymentStatus ??

    providedPaymentStatus ??

    "";

  // ===================================================
  // NEW: IDENTIFY CREDIT PAYMENT
  // ===================================================

  const isCreditPayment =
    supportedPaymentCode === "CREDIT";

  // ===================================================
  // NEW: PRESERVE VERIFIED CREDIT CASH AMOUNT
  //
  // Use nullish coalescing rather than logical OR
  // because zero is a valid intended cash amount.
  // ===================================================

  const confirmedCreditCashAmount =
    order.creditCashAmount ??

    creditCashAmount;

  // ===================================================
  // NEW: PRESERVE VERIFIED REQUESTED CREDIT AMOUNT
  // ===================================================

  const confirmedRequestedCredit =
    order.requestedCredit ??

    requestedCredit;

  // ===================================================
  // NEW: VERIFY CONFIRMED CREDIT BREAKDOWN
  //
  // Credit values must equal the complete confirmed
  // final order amount.
  //
  // Do not use the product subtotal.
  //
  // Do not calculate missing backend amounts.
  // ===================================================

  const creditBreakdown =

    isCreditPayment

      ? getVerifiedCreditBreakdown({

          totalAmount:
            confirmedTotal,

          creditCashAmount:
            confirmedCreditCashAmount,

          requestedCredit:
            confirmedRequestedCredit,

        })

      : null;

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">

      {/* =============================================
          SUCCESSFUL ORDER HEADER
          ============================================= */}

      <div className="relative overflow-hidden bg-gradient-to-br from-emerald-50 to-green-100 px-5 py-7 text-center">

        <div
          aria-hidden="true"

          className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-white/45"
        />

        <div className="relative">

          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 ring-4 ring-white/80">

            <CheckCircle2
              size={39}

              strokeWidth={1.8}

              className="text-emerald-600"
            />

          </div>

          <h3 className="mt-5 text-lg font-extrabold text-emerald-800">

            Order Successfully Placed!

          </h3>

          <p className="mx-auto mt-2 max-w-xs text-xs leading-6 text-emerald-700">

            Your wholesale ice cream order has been
            successfully created.

          </p>

        </div>

      </div>

      {/* =============================================
          ACTUAL ORDER INFORMATION
          ============================================= */}

      <div className="space-y-4 p-4">

        {/* ORDER REFERENCE NUMBER */}

        <div className="flex items-center gap-3 rounded-xl border border-[#DCE6FF] bg-[#F5F8FF] p-4">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

            <PackageCheck
              size={24}
            />

          </div>

          <div className="min-w-0">

            <p className="text-[11px] text-gray-500">

              Your Order Number

            </p>

            <p className="mt-1 break-all text-lg font-extrabold text-[#17265B]">

              {String(
                orderNumber
              )}

            </p>

          </div>

        </div>

        {/* ===========================================
            ORDER STATUS AND PAYMENT STATUS
            =========================================== */}

        <div className="space-y-3 rounded-xl border border-[#E5EAF5] p-3">

          {/* ACTUAL ORDER STATUS */}

          <StatusRow
            label="Order Status"

            status={
              orderStatus
            }

            type="order"
          />

          {/* ACTUAL PAYMENT STATUS */}

          {String(
            paymentStatus
          ).trim() ? (

            <StatusRow
              label="Payment Status"

              status={
                paymentStatus
              }

              type="payment"
            />

          ) : (

            <ConfirmationRow
              label="Payment Status"

              value="Not available yet"
            />

          )}

          {/* UPDATED PAYMENT METHOD */}

          <ConfirmationRow
            label="Payment Method"

            value={
              paymentLabel ||

              "Not available"
            }
          />

          {/* =========================================
              CONFIRMED ORDER TOTAL
              ========================================= */}

          {moneyToCents(
            confirmedTotal
          ) !== null && (

            <div className="flex items-center justify-between gap-3 border-t border-[#E5EAF5] pt-3">

              <span className="text-sm font-bold text-[#17265B]">

                Order Total

              </span>

              <strong className="break-words text-right text-lg text-[#3654FF]">

                {
                  formatVerifiedMoney(
                    confirmedTotal
                  )
                }

              </strong>

            </div>

          )}

        </div>

        {/* ===========================================
            NEW: CONFIRMED CREDIT PAYMENT BREAKDOWN

            Display only when the actual payment
            method is CREDIT.

            The confirmed order amount is not
            automatically marked as paid.

            The original requested credit amount
            is not treated as a live outstanding balance.

            Existing Cash, Bank Transfer and Cheque
            orders do not display this section.
            =========================================== */}

        {isCreditPayment && (

          <CreditPaymentConfirmation

            creditBreakdown={
              creditBreakdown
            }

            paymentStatus={
              paymentStatus
            }

            orderStatus={
              orderStatus
            }

          />

        )}

        {/* ===========================================
            UPDATED PAYMENT INFORMATION

            CASH
            BANK_TRANSFER
            CHEQUE
            CREDIT

            Handles actual backend payment completion,
            approval, rejection and pending status.
            =========================================== */}

        <PaymentInformation

          paymentMethod={
            supportedPaymentCode ||

            payment
          }

          paymentStatus={
            paymentStatus
          }

          orderStatus={
            orderStatus
          }

        />

        {/* ===========================================
            SUCCESSFUL ORDER NAVIGATION

            Existing callbacks and navigation
            behavior preserved.

            When used inside ChatbotMessage.jsx,
            showActions is false because ChatbotWidget
            already displays these navigation actions.
            =========================================== */}

        {showActions && (

          <div className="space-y-2">

            {/* VIEW MY ORDERS */}

            {typeof onViewOrders === "function" && (

              <button
                type="button"

                onClick={
                  onViewOrders
                }

                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#233BC8]"
              >

                <ClipboardList
                  size={18}
                />

                View My Orders

                <ArrowRight
                  size={17}
                />

              </button>

            )}

            {/* START NEW CONVERSATION */}

            {typeof onNewConversation === "function" && (

              <button
                type="button"

                onClick={
                  onNewConversation
                }

                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE6FF] bg-white px-4 py-3 text-sm font-semibold text-[#3654FF] transition hover:bg-[#EDF1FF]"
              >

                <RotateCcw
                  size={17}
                />

                Start New Conversation

              </button>

            )}

            {/* CLOSE ASSISTANT */}

            {typeof onClose === "function" && (

              <button
                type="button"

                onClick={
                  onClose
                }

                className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-medium text-gray-500 transition hover:bg-gray-50"
              >

                <X
                  size={15}
                />

                Close Assistant

              </button>

            )}

          </div>

        )}

        {/* THANK YOU MESSAGE */}

        <p className="text-center text-xs leading-6 text-gray-500">

          Thank you for choosing Seventeen Ice Cream
          by Sathutu Sina Dairies.

        </p>

      </div>

    </div>
  );
}