import {
  IceCreamCone,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Wallet,
  PackageCheck,
  Banknote,
  Landmark,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";

import {
  formatChatbotMoney,
  moneyToCents,
} from "../../utils/chatbotValidation";

import {
  normalizePaymentMethod,
  isSupportedPaymentMethod,
  getPaymentMethodLabel,
} from "../../utils/chatbotCheckoutSteps";

// =====================================================
// PRODUCT DISPLAY NAMES
//
// Display fallback only.
//
// Prices always come from verified API responses.
// =====================================================

const PRODUCT_NAMES = {
  "ice-cream-cup":
    "Ice Cream Cup",

  "ice-packet":
    "Ice Packet",

  "popsicle":
    "Popsicle",

  "500ml-tub":
    "500ml Ice Cream Tub",

  "1l-tub":
    "1L Ice Cream Tub",

  "2l-tub":
    "2L Ice Cream Tub",

  "4l-bag":
    "4L Ice Cream Bag",

  "yoghurt-drink":
    "Yoghurt Drink",
};

// =====================================================
// SUPPORTED PAYMENT METHOD CONFIGURATION
//
// Existing payment methods preserved.
//
// CREDIT now supports displaying:
//
// - Intended cash payment.
// - Remaining requested credit.
// - Full credit when intended cash equals zero.
//
// This component does not approve credit or confirm
// any financial transaction.
// =====================================================

const PAYMENT_CONFIG = Object.freeze({
  CASH: {
    icon: Banknote,

    description:
      "Payment follows the company's confirmed cash payment arrangement.",
  },

  BANK_TRANSFER: {
    icon: Landmark,

    description:
      "Bank transfer payments are subject to the company's existing payment verification process.",
  },

  CHEQUE: {
    icon: ReceiptText,

    description:
      "Cheque payments are subject to verification and applicable clearance.",
  },

  CREDIT: {
    icon: Wallet,

    description:
      "Your selected credit arrangement includes the intended cash payment and the remaining requested credit shown below.",
  },
});

// =====================================================
// GET PAYMENT METHOD INFORMATION
//
// Supports normalized payment codes and labels.
//
// Examples:
//
// CASH
// Cash
// BANK_TRANSFER
// Bank Transfer
// BANK
// CHEQUE
// CREDIT
// =====================================================

function getPaymentInformation(value) {
  const code =
    normalizePaymentMethod(value);

  if (
    !isSupportedPaymentMethod(code) ||

    !Object.prototype.hasOwnProperty.call(
      PAYMENT_CONFIG,
      code
    )
  ) {
    return null;
  }

  return {
    code,

    label:
      getPaymentMethodLabel(code),

    ...PAYMENT_CONFIG[code],
  };
}

// =====================================================
// PRODUCT LABEL HELPERS
// =====================================================

function getProductName(item) {
  const productId =
    String(
      item.productId ?? ""
    ).toLowerCase();

  const name =
    item.productName ||

    PRODUCT_NAMES[productId] ||

    item.name ||

    "Ice Cream";

  const flavour =
    item.selectedFlavour ||

    item.flavour ||

    "";

  return `${flavour} ${name}`.trim();
}

// =====================================================
// FLAVOUR ICON COLOURS
// =====================================================

function getFlavourColor(flavour) {
  const value =
    String(
      flavour ?? ""
    ).toLowerCase();

  if (value.includes("chocolate")) {
    return "bg-[#F3E7DB] text-[#91613E]";
  }

  if (
    value.includes("fruit") ||

    value.includes("nut")
  ) {
    return "bg-rose-50 text-rose-500";
  }

  return "bg-[#EAF0FF] text-[#3654FF]";
}

// =====================================================
// VALID QUANTITY HELPER
// =====================================================

function validQuantity(
  quantity,

  allowZero = false
) {
  if (
    quantity === null ||

    quantity === undefined ||

    (
      typeof quantity !== "number" &&

      typeof quantity !== "string"
    ) ||

    String(quantity).trim() === ""
  ) {
    return false;
  }

  const value =
    Number(quantity);

  return (
    Number.isSafeInteger(value) &&

    value >= (
      allowZero

        ? 0

        : 1
    )
  );
}

// =====================================================
// VALIDATE DISPLAY QUANTITY
// =====================================================

function formatQuantity(quantity) {
  if (
    !validQuantity(
      quantity,

      true
    )
  ) {
    return "Unavailable";
  }

  return `${Number(quantity)} units`;
}

// =====================================================
// FORMAT ORDER MONEY
//
// Preserve authoritative monetary values.
//
// Missing amounts must not automatically become zero.
// =====================================================

function formatOrderMoney(
  amount,

  allowZero = true
) {
  if (
    amount === null ||

    amount === undefined ||

    amount === "" ||

    moneyToCents(
      amount,

      allowZero
    ) === null
  ) {
    return "Unavailable";
  }

  return formatChatbotMoney(amount);
}

// =====================================================
// NEW: CHECK VERIFIED MONETARY VALUE
//
// Zero is allowed for:
//
// Delivery charge.
// Tax.
// Intended cash amount.
// Requested credit.
//
// Missing or invalid monetary amounts remain unknown.
// =====================================================

function hasVerifiedMoney(
  amount,

  allowZero = true
) {
  return (
    amount !== null &&

    amount !== undefined &&

    amount !== "" &&

    moneyToCents(
      amount,

      allowZero
    ) !== null
  );
}

// =====================================================
// GET VERIFIED MINIMUM QUANTITY
//
// No substitute minimum is introduced when the
// backend does not provide its configured minimum.
// =====================================================

function getMinimumQuantity(selection) {
  const minimum =
    selection?.minimumQuantity;

  if (!validQuantity(minimum)) {
    return null;
  }

  return Number(minimum);
}

// =====================================================
// GET PRODUCT MINIMUM STATUS
//
// Display-level calculation only.
//
// Final checkout eligibility remains controlled by
// backend selection.minimumsMet.
// =====================================================

function getProductMinimumStatus(
  item,

  minimumQuantity
) {
  if (
    !validQuantity(item?.quantity) ||

    !validQuantity(minimumQuantity)
  ) {
    return null;
  }

  const quantity =
    Number(item.quantity);

  const minimum =
    Number(minimumQuantity);

  const remaining =
    Math.max(
      0,

      minimum - quantity
    );

  return {
    met:
      remaining === 0,

    remaining,
  };
}

// =====================================================
// STABLE PRODUCT / FLAVOUR DISPLAY KEY
// =====================================================

function getProductLineKey(item) {
  return JSON.stringify([
    String(
      item.productId ?? ""
    ).trim(),

    String(
      item.selectedFlavour ||

      item.flavour ||

      ""
    )
      .trim()
      .toLowerCase(),
  ]);
}

// =====================================================
// NEW: VERIFY CREDIT PAYMENT BREAKDOWN
//
// Expected authenticated backend quotation:
//
// {
//   paymentMethod: "CREDIT",
//   totalAmount: 8370,
//   creditCashAmount: 3000,
//   requestedCredit: 5370
// }
//
// Full credit example:
//
// {
//   paymentMethod: "CREDIT",
//   totalAmount: 8370,
//   creditCashAmount: 0,
//   requestedCredit: 8370
// }
//
// The amounts must originate from the verified
// quotation.
//
// This function only validates the supplied values.
//
// It does not generate a new credit arrangement,
// confirm payment or independently approve credit.
// =====================================================

function getVerifiedCreditBreakdown(
  source,

  paymentMethod
) {
  if (
    !source ||

    typeof source !== "object" ||

    Array.isArray(source)
  ) {
    return null;
  }

  const paymentCode =
    normalizePaymentMethod(
      paymentMethod
    );

  // Only Credit payment requires this breakdown.

  if (paymentCode !== "CREDIT") {
    return null;
  }

  // ===================================================
  // VERIFIED FINAL BILL AMOUNT
  //
  // Do not use the product subtotal because the final
  // amount may include tax and delivery charges.
  // ===================================================

  const totalCents =
    moneyToCents(
      source.totalAmount,

      false
    );

  // ===================================================
  // VERIFIED INTENDED CASH AMOUNT
  //
  // Zero is valid for full credit.
  // ===================================================

  const creditCashCents =
    moneyToCents(
      source.creditCashAmount,

      true
    );

  // ===================================================
  // VERIFIED REQUESTED CREDIT AMOUNT
  // ===================================================

  const requestedCreditCents =
    moneyToCents(
      source.requestedCredit,

      true
    );

  // ===================================================
  // REJECT MISSING OR INVALID AMOUNTS
  //
  // Never automatically substitute zero for an amount
  // that is missing from the backend.
  // ===================================================

  if (
    totalCents === null ||

    creditCashCents === null ||

    requestedCreditCents === null
  ) {
    return null;
  }

  // ===================================================
  // VERIFY CREDIT AMOUNT LIMITS
  // ===================================================

  if (
    creditCashCents > totalCents ||

    requestedCreditCents > totalCents
  ) {
    return null;
  }

  const combinedCents =
    creditCashCents +

    requestedCreditCents;

  // ===================================================
  // VERIFY THE COMPLETE PAYMENT BREAKDOWN
  //
  // Intended Cash + Requested Credit = Final Total
  //
  // Integer cents avoid floating-point money comparison
  // errors.
  // ===================================================

  if (
    !Number.isSafeInteger(
      combinedCents
    ) ||

    combinedCents !== totalCents
  ) {
    return null;
  }

  // ===================================================
  // DETERMINE CREDIT ARRANGEMENT TYPE
  // ===================================================

  const fullCredit =
    creditCashCents === 0 &&

    requestedCreditCents === totalCents;

  const fullCashAmount =
    requestedCreditCents === 0 &&

    creditCashCents === totalCents;

  const partialCredit =
    creditCashCents > 0 &&

    requestedCreditCents > 0;

  // ===================================================
  // DISPLAY PERCENTAGES
  //
  // Used for the visual breakdown only.
  //
  // The authoritative monetary amounts remain unchanged.
  // ===================================================

  const cashPercentage =
    (
      creditCashCents /

      totalCents
    ) * 100;

  const creditPercentage =
    (
      requestedCreditCents /

      totalCents
    ) * 100;

  return {
    totalAmount:
      totalCents / 100,

    creditCashAmount:
      creditCashCents / 100,

    requestedCredit:
      requestedCreditCents / 100,

    fullCredit,

    fullCashAmount,

    partialCredit,

    cashPercentage,

    creditPercentage,
  };
}

// =====================================================
// NEW: CREDIT ARRANGEMENT DISPLAY LABEL
//
// This is a presentation label only.
//
// It does not change the selected payment method.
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

  if (creditBreakdown.fullCashAmount) {
    return "Full Intended Cash Payment";
  }

  if (creditBreakdown.partialCredit) {
    return "Partial Cash + Credit";
  }

  return "Credit Arrangement";
}

// =====================================================
// SUMMARY ROW
// =====================================================

function SummaryRow({
  label,

  value,

  strong = false,
}) {
  return (
    <div className="flex items-start justify-between gap-4">

      <span className="text-xs leading-5 text-gray-500">

        {label}

      </span>

      <span
        className={`max-w-[65%] break-words text-right text-xs leading-5 ${
          strong

            ? "font-bold text-[#3654FF]"

            : "font-semibold text-[#17265B]"
        }`}
      >

        {value}

      </span>

    </div>
  );
}

// =====================================================
// INDIVIDUAL PRODUCT MINIMUM BADGE
//
// Displayed only for the initial product selection.
// Not displayed again in the final order quotation.
// =====================================================

function ProductMinimumBadge({
  item,

  minimumQuantity,
}) {
  const status =
    getProductMinimumStatus(
      item,

      minimumQuantity
    );

  if (!status) {
    return null;
  }

  return (
    <div
      className={`mt-2 inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-medium ${
        status.met

          ? "bg-emerald-50 text-emerald-700"

          : "bg-amber-50 text-amber-800"
      }`}
    >

      {status.met ? (

        <CheckCircle2
          size={12}

          className="shrink-0"
        />

      ) : (

        <AlertCircle
          size={12}

          className="shrink-0"
        />

      )}

      <span>

        {status.met

          ? "Wholesale minimum met"

          : `${status.remaining} more ${
              status.remaining === 1

                ? "unit"

                : "units"
            } required`
        }

      </span>

    </div>
  );
}

// =====================================================
// PRODUCT LINE
//
// Supports multiple product/flavour entries.
//
// Each verified product is displayed independently.
//
// Prices and subtotals are taken from the backend.
// =====================================================

function ProductLine({
  item,

  minimumQuantity = null,

  showMinimumStatus = false,
}) {
  if (
    !item ||

    typeof item !== "object" ||

    Array.isArray(item)
  ) {
    return null;
  }

  const name =
    getProductName(item);

  const flavour =
    item.selectedFlavour ||

    item.flavour;

  const unitPrice =
    item.unitPrice ??

    item.price;

  const subtotal =
    item.subtotal ??

    item.lineTotal;

  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#E5EAF5] py-4 last:border-b-0">

      {/* PRODUCT INFORMATION */}

      <div className="flex min-w-0 items-start gap-3">

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${getFlavourColor(
            flavour
          )}`}
        >

          <IceCreamCone size={21} />

        </div>

        <div className="min-w-0">

          <p className="break-words text-sm font-bold leading-5 text-[#17265B]">

            {name}

          </p>

          {item.size && (

            <p className="mt-0.5 text-xs text-gray-400">

              {item.size}

            </p>

          )}

          {/* PRODUCT QUANTITY AND UNIT PRICE */}

          <p className="mt-1 text-xs leading-5 text-gray-500">

            {
              formatQuantity(
                item.quantity
              )
            }

            {" × "}

            {
              formatOrderMoney(
                unitPrice,

                false
              )
            }

          </p>

          {/* INDIVIDUAL WHOLESALE MINIMUM STATUS */}

          {showMinimumStatus && (

            <ProductMinimumBadge
              item={item}

              minimumQuantity={
                minimumQuantity
              }
            />

          )}

        </div>

      </div>

      {/* VERIFIED PRODUCT SUBTOTAL */}

      <strong className="shrink-0 pt-1 text-right text-sm text-[#3654FF]">

        {
          formatOrderMoney(
            subtotal,

            false
          )
        }

      </strong>

    </div>
  );
}

// =====================================================
// UPDATED: SELECTED PAYMENT METHOD
//
// Existing Cash, Bank Transfer, Cheque and Credit
// presentation preserved.
//
// Credit payment information is displayed separately
// using verified backend quotation values.
// =====================================================

function PaymentMethodSummary({
  paymentMethod,
}) {
  const payment =
    getPaymentInformation(
      paymentMethod
    );

  if (!payment) {
    return (
      <div
        role="alert"

        className="mt-3 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
      >

        <AlertCircle
          size={20}

          className="shrink-0 text-amber-700"
        />

        <div>

          <p className="text-[11px] text-amber-700">

            Selected Payment Method

          </p>

          <p className="mt-1 text-sm font-bold text-amber-800">

            Unavailable

          </p>

          <p className="mt-2 text-xs leading-5 text-amber-800">

            Please select an available payment method
            before confirming your order.

          </p>

        </div>

      </div>
    );
  }

  const Icon =
    payment.icon;

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-[#E5EAF5] bg-[#FAFBFF]">

      <div className="flex items-center gap-3 p-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Icon size={22} />

        </div>

        <div className="min-w-0">

          <p className="text-[11px] text-gray-500">

            Selected Payment Method

          </p>

          <p className="mt-1 break-words text-sm font-bold text-[#17265B]">

            {payment.label}

          </p>

        </div>

      </div>

      <div className="border-t border-[#E5EAF5] px-3 py-3">

        <p className="text-[11px] leading-5 text-gray-500">

          {payment.description}

        </p>

      </div>

    </div>
  );
}

// =====================================================
// NEW: CREDIT PAYMENT BREAKDOWN COMPONENT
//
// Displayed only when the selected payment method
// is CREDIT.
//
// Shows:
//
// - Total order amount.
// - Intended cash payment.
// - Remaining requested credit.
// - Credit arrangement type.
//
// Does not display money as already received.
// =====================================================

function CreditPaymentSummary({
  creditBreakdown,
}) {
  // ===================================================
  // MISSING OR INVALID CREDIT BREAKDOWN
  //
  // Do not calculate missing backend credit values
  // locally or display false financial information.
  // ===================================================

  if (!creditBreakdown) {
    return (
      <div
        role="alert"

        className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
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

            The credit payment breakdown could not be
            verified against the final order amount.

            Please change your credit amount or select
            your payment method again to obtain a
            verified quotation.

          </p>

        </div>

      </div>
    );
  }

  const arrangementLabel =
    getCreditArrangementLabel(
      creditBreakdown
    );

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-[#DCE6FF] bg-[#F5F8FF]">

      {/* =============================================
          CREDIT SUMMARY HEADER
          ============================================= */}

      <div className="flex items-center gap-3 border-b border-[#DCE6FF] px-3 py-3">

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          <Wallet size={21} />

        </div>

        <div className="min-w-0">

          <h4 className="text-xs font-bold text-[#17265B]">

            Credit Payment Breakdown

          </h4>

          <p className="mt-1 text-[10px] font-medium text-[#3654FF]">

            {arrangementLabel}

          </p>

        </div>

      </div>

      {/* =============================================
          VERIFIED CREDIT AMOUNTS
          ============================================= */}

      <div className="space-y-4 p-3">

        <SummaryRow
          label="Total Order Amount"

          value={
            formatOrderMoney(
              creditBreakdown.totalAmount,

              false
            )
          }

          strong={true}
        />

        {/* INTENDED CASH AMOUNT */}

        <div className="rounded-xl border border-emerald-100 bg-white p-3">

          <div className="flex items-center gap-2">

            <Banknote
              size={17}

              className="shrink-0 text-emerald-600"
            />

            <p className="text-xs font-medium text-gray-500">

              Intended Cash Payment

            </p>

          </div>

          <p className="mt-2 break-words text-lg font-bold text-emerald-700">

            {
              formatOrderMoney(
                creditBreakdown.creditCashAmount,

                true
              )
            }

          </p>

          <p className="mt-1 text-[10px] leading-4 text-gray-500">

            The cash amount you intend to pay.

          </p>

        </div>

        {/* REQUESTED CREDIT AMOUNT */}

        <div className="rounded-xl border border-[#DCE6FF] bg-white p-3">

          <div className="flex items-center gap-2">

            <Wallet
              size={17}

              className="shrink-0 text-[#3654FF]"
            />

            <p className="text-xs font-medium text-gray-500">

              Remaining Requested Credit

            </p>

          </div>

          <p className="mt-2 break-words text-xl font-bold text-[#3654FF]">

            {
              formatOrderMoney(
                creditBreakdown.requestedCredit,

                true
              )
            }

          </p>

          <p className="mt-1 text-[10px] leading-4 text-gray-500">

            Amount requested under your credit
            payment arrangement.

          </p>

        </div>

        {/* ===========================================
            PAYMENT ARRANGEMENT VISUAL BREAKDOWN
            =========================================== */}

        <div>

          <div
            role="img"

            aria-label={`Intended cash ${creditBreakdown.cashPercentage.toFixed(
              1
            )} percent, requested credit ${creditBreakdown.creditPercentage.toFixed(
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

              <span className="text-[10px] font-medium text-gray-500">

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

              <span className="text-[10px] font-medium text-gray-500">

                Credit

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
            FULL CREDIT INFORMATION
            =========================================== */}

        {creditBreakdown.fullCredit && (

          <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-[#EDF1FF] p-3">

            <CheckCircle2
              size={16}

              className="shrink-0 text-[#3654FF]"
            />

            <p className="text-[11px] leading-5 text-[#17265B]">

              You have selected full credit for this
              order. Your intended cash payment is

              {" "}

              {
                formatOrderMoney(
                  creditBreakdown.creditCashAmount,

                  true
                )
              }

              .

              {" "}

              The entire order amount has been requested
              under your credit arrangement.

            </p>

          </div>

        )}

        {/* ===========================================
            PARTIAL CASH + CREDIT INFORMATION
            =========================================== */}

        {creditBreakdown.partialCredit && (

          <div className="rounded-lg bg-white px-3 py-2.5">

            <p className="text-[11px] leading-5 text-gray-600">

              Your selected payment arrangement consists
              of

              {" "}

              <strong className="text-emerald-700">

                {
                  formatOrderMoney(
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
                  formatOrderMoney(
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
            =========================================== */}

        {creditBreakdown.fullCashAmount && (

          <div className="rounded-lg bg-white px-3 py-2.5">

            <p className="text-[11px] leading-5 text-gray-600">

              Your intended cash amount covers the entire
              order total. No remaining credit amount
              has been requested.

              Your selected payment method remains Credit.

            </p>

          </div>

        )}

        {/* ===========================================
            PAYMENT VERIFICATION NOTICE
            =========================================== */}

        <div className="flex items-start gap-2 border-t border-[#DCE6FF] pt-3">

          <ShieldCheck
            size={16}

            className="shrink-0 text-[#3654FF]"
          />

          <p className="text-[10px] leading-5 text-gray-500">

            This is the requested payment arrangement.

            The intended cash amount has not been
            recorded as received, and payment has not
            been confirmed by this quotation.

          </p>

        </div>

      </div>

    </div>
  );
}

// =====================================================
// EMPTY PRODUCT SELECTION
// =====================================================

function EmptySelection({
  finalReview,
}) {
  if (finalReview) {
    return (
      <p className="py-4 text-xs text-gray-500">

        No verified products are available.

      </p>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center px-3 py-7 text-center">

      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F4FF] text-[#3654FF]">

        <ShoppingCart size={23} />

      </div>

      <p className="text-sm font-semibold text-[#17265B]">

        Your cart is empty

      </p>

      <p className="mt-1 text-xs leading-5 text-gray-500">

        Tell the assistant which ice cream products
        you would like to add.

      </p>

    </div>
  );
}

// =====================================================
// WHOLESALE MINIMUM SUMMARY
//
// Uses authoritative backend minimumsMet.
// =====================================================

function WholesaleMinimumSummary({
  selection,

  minimumQuantity,
}) {
  const minimumsMet =
    selection?.minimumsMet === true;

  return (
    <div
      className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-xs leading-5 ${
        minimumsMet

          ? "bg-emerald-50 text-emerald-700"

          : "bg-amber-50 text-amber-800"
      }`}
    >

      {minimumsMet ? (

        <CheckCircle2
          size={17}

          className="shrink-0"
        />

      ) : (

        <AlertCircle
          size={17}

          className="shrink-0"
        />

      )}

      <div>

        {
          minimumsMet

            ? "Wholesale minimum quantities met."

            : minimumQuantity !== null

              ? `Each product/flavour requires at least ${minimumQuantity} units.`

              : "The wholesale minimum quantity requirements have not been met."
        }

      </div>

    </div>
  );
}

// =====================================================
// MAIN ORDER SUMMARY COMPONENT
//
// Existing props preserved:
//
// selection
// orderSummary
// title
//
// NEW:
//
// Reads the following optional verified order fields:
//
// paymentMethodCode
// taxAmount
// creditCashAmount
// requestedCredit
// delivery.city
// delivery.province
// delivery.postalCode
//
// This component remains read-only.
//
// Order modifications and actual order confirmation
// remain controlled by ChatbotWidget.jsx and
// useChatbotCheckout.js.
// =====================================================

export default function ChatbotOrderSummary({
  selection = null,

  orderSummary = null,

  title,
}) {
  // ===================================================
  // IDENTIFY SUMMARY TYPE
  // ===================================================

  const finalReview =
    Boolean(orderSummary);

  const source =
    orderSummary ||

    selection;

  if (
    !source ||

    typeof source !== "object" ||

    Array.isArray(source)
  ) {
    return null;
  }

  // ===================================================
  // COMPLETE VERIFIED PRODUCT SELECTION
  //
  // Render every product/flavour combination returned
  // by the backend validation service.
  //
  // Do not merge or recalculate prices here.
  // ===================================================

  const items =

    Array.isArray(source.items)

      ? source.items.filter(
          (item) =>
            item &&

            typeof item === "object" &&

            !Array.isArray(item)
        )

      : [];

  const hasItems =
    items.length > 0;

  // ===================================================
  // VERIFIED TOTAL QUANTITY
  // ===================================================

  const totalQuantity =

    !finalReview && !hasItems

      ? 0

      : source.totalQuantity;

  // ===================================================
  // VERIFIED PRODUCT SUBTOTAL
  // ===================================================

  const productSubtotal =

    !finalReview && !hasItems

      ? 0

      : finalReview

        ? source.productSubtotal

        : source.totalAmount ??

          source.productSubtotal;

  // ===================================================
  // WHOLESALE MINIMUM REQUIREMENTS
  // ===================================================

  const minimumQuantity =

    finalReview

      ? null

      : getMinimumQuantity(selection);

  const validSelection =
    finalReview ||

    selection?.valid === true;

  // ===================================================
  // VALIDATION WARNINGS AND ERRORS
  // ===================================================

  const warnings =

    Array.isArray(source.warnings)

      ? source.warnings

      : [];

  const errors =

    Array.isArray(source.errors)

      ? source.errors

      : [];

  // ===================================================
  // VERIFIED FINAL DELIVERY CHARGE
  // ===================================================

  const deliveryChargeAvailable =
    hasVerifiedMoney(
      source.deliveryCharge,

      true
    );

  // ===================================================
  // NEW: VERIFIED FINAL TAX AMOUNT
  //
  // Zero is a valid tax amount.
  //
  // Missing tax values are not automatically set to zero.
  // ===================================================

  const taxAmountAvailable =
    hasVerifiedMoney(
      source.taxAmount,

      true
    );

  // ===================================================
  // UPDATED: SUPPORTED FINAL PAYMENT METHOD
  //
  // Prefer the canonical backend payment method code.
  //
  // Existing paymentMethod label remains supported.
  // ===================================================

  const selectedPaymentValue =
    source.paymentMethodCode ||

    source.paymentMethod;

  const selectedPayment =

    finalReview

      ? getPaymentInformation(
          selectedPaymentValue
        )

      : null;

  // ===================================================
  // NEW: IDENTIFY CREDIT PAYMENT
  // ===================================================

  const isCreditPayment =
    finalReview &&

    selectedPayment?.code === "CREDIT";

  // ===================================================
  // NEW: LOAD VERIFIED CREDIT BREAKDOWN
  //
  // Do not calculate the credit balance from an
  // unverified customer-entered amount.
  //
  // Both amounts must originate from the backend's
  // verified final quotation.
  // ===================================================

  const creditBreakdown =

    isCreditPayment

      ? getVerifiedCreditBreakdown(
          source,

          selectedPayment.code
        )

      : null;

  // ===================================================
  // DELIVERY DETAILS
  //
  // Additional fields are optional for backward
  // compatibility with existing order summaries.
  // ===================================================

  const delivery =

    source.delivery &&

    typeof source.delivery === "object" &&

    !Array.isArray(source.delivery)

      ? source.delivery

      : {};

  // ===================================================
  // MAIN RENDER
  // ===================================================

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#DFE6FA] bg-white shadow-sm">

      {/* =============================================
          SUMMARY HEADER
          ============================================= */}

      <div className="flex items-center gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] px-4 py-3">

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">

          {finalReview

            ? <PackageCheck size={20} />

            : <ShoppingCart size={20} />
          }

        </div>

        <div>

          <h3 className="text-sm font-bold text-[#17265B]">

            {
              title ||

              (
                finalReview

                  ? "Final Order Summary"

                  : "Your Product Selection"
              )
            }

          </h3>

          <p className="mt-0.5 text-[10px] text-gray-500">

            {items.length}

            {" "}

            product/flavour

            {" "}

            {
              items.length === 1

                ? "entry"

                : "entries"
            }

          </p>

        </div>

      </div>

      {/* =============================================
          SUMMARY CONTENT
          ============================================= */}

      <div className="px-4 pb-4">

        {/* COMPLETE SELECTED PRODUCT LIST */}

        {hasItems ? (

          <div>

            {items.map((item, index) => (

              <ProductLine
                key={
                  `${getProductLineKey(item)}-${index}`
                }

                item={item}

                minimumQuantity={
                  minimumQuantity
                }

                showMinimumStatus={
                  !finalReview &&

                  validSelection
                }
              />

            ))}

          </div>

        ) : (

          <EmptySelection
            finalReview={finalReview}
          />

        )}

        {/* ===========================================
            PRODUCT SUBTOTAL
            =========================================== */}

        <div className="space-y-3 border-t border-[#E5EAF5] pt-4">

          <SummaryRow
            label="Total Quantity"

            value={
              formatQuantity(
                totalQuantity
              )
            }
          />

          <div className="flex items-center justify-between gap-4">

            <span className="text-sm font-medium text-gray-500">

              Product Subtotal

            </span>

            <strong className="text-lg text-[#3654FF]">

              {
                formatOrderMoney(
                  productSubtotal
                )
              }

            </strong>

          </div>

        </div>

        {/* ===========================================
            WHOLESALE MINIMUM STATUS
            =========================================== */}

        {!finalReview &&

          hasItems &&

          validSelection && (

            <WholesaleMinimumSummary
              selection={selection}

              minimumQuantity={
                minimumQuantity
              }
            />

          )}

        {/* ===========================================
            VALIDATION WARNINGS
            =========================================== */}

        {warnings.length > 0 && (

          <div className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3">

            {warnings.map(
              (warning, index) => (

                <p
                  key={index}

                  className="text-xs leading-5 text-amber-800"
                >

                  {String(warning)}

                </p>

              )
            )}

          </div>

        )}

        {/* ===========================================
            VALIDATION ERRORS
            =========================================== */}

        {errors.length > 0 && (

          <div
            role="alert"

            className="mt-3 space-y-1 rounded-xl bg-red-50 p-3"
          >

            {errors.map(
              (error, index) => (

                <p
                  key={index}

                  className="text-xs leading-5 text-red-700"
                >

                  {String(error)}

                </p>

              )
            )}

          </div>

        )}

        {/* ===========================================
            FINAL ORDER DETAILS
            =========================================== */}

        {finalReview && (
          <>

            {/* =======================================
                UPDATED FINAL DELIVERY INFORMATION
                ======================================= */}

            <div className="mt-5 rounded-xl border border-[#E5EAF5] bg-[#FAFBFF] p-3">

              <div className="mb-3 flex items-center gap-2">

                <MapPin
                  size={17}

                  className="text-[#3654FF]"
                />

                <h4 className="text-xs font-bold text-[#17265B]">

                  Delivery Details

                </h4>

              </div>

              <div className="space-y-2.5">

                <SummaryRow
                  label="Address"

                  value={
                    delivery.address ||

                    "Unavailable"
                  }
                />

                {/* NEW: DELIVERY CITY */}

                {delivery.city && (

                  <SummaryRow
                    label="City"

                    value={
                      delivery.city
                    }
                  />

                )}

                {/* NEW: DELIVERY PROVINCE */}

                {delivery.province && (

                  <SummaryRow
                    label="Province"

                    value={
                      delivery.province
                    }
                  />

                )}

                {/* NEW: DELIVERY POSTAL CODE */}

                {delivery.postalCode && (

                  <SummaryRow
                    label="Postal Code"

                    value={
                      delivery.postalCode
                    }
                  />

                )}

                <SummaryRow
                  label="Contact Number"

                  value={
                    delivery.phone ||

                    "Unavailable"
                  }
                />

                <SummaryRow
                  label="GPS Location"

                  value={
                    delivery.location

                      ? "Location selected"

                      : "Not selected"
                  }
                />

                <SummaryRow
                  label="Instructions"

                  value={
                    delivery.notes ||

                    "None"
                  }
                />

              </div>

            </div>

            {/* =======================================
                SELECTED PAYMENT METHOD

                Cash
                Bank Transfer
                Cheque
                Credit
                ======================================= */}

            <PaymentMethodSummary
              paymentMethod={
                selectedPaymentValue
              }
            />

            {/* =======================================
                UPDATED FINAL VERIFIED AMOUNT
                ======================================= */}

            <div className="mt-5 space-y-3">

              {/* VERIFIED DELIVERY CHARGE */}

              <SummaryRow
                label="Delivery Charge"

                value={
                  deliveryChargeAvailable

                    ? formatOrderMoney(
                        source.deliveryCharge,

                        true
                      )

                    : "Not separately provided"
                }
              />

              {/* NEW: VERIFIED TAX AMOUNT */}

              <SummaryRow
                label="Tax"

                value={
                  taxAmountAvailable

                    ? formatOrderMoney(
                        source.taxAmount,

                        true
                      )

                    : "Not separately provided"
                }
              />

              {/* AUTHORITATIVE FINAL BILL TOTAL */}

              <div className="flex items-center justify-between gap-4 border-t border-[#E5EAF5] pt-4">

                <span className="text-sm font-bold text-[#17265B]">

                  Final Order Total

                </span>

                <strong className="break-words text-right text-xl text-[#3654FF]">

                  {
                    formatOrderMoney(
                      source.totalAmount,

                      false
                    )
                  }

                </strong>

              </div>

            </div>

            {/* =======================================
                NEW: CREDIT PAYMENT BREAKDOWN

                Display only when CREDIT is selected.

                Cash, Bank Transfer and Cheque remain
                unchanged.

                The requested cash and credit amounts
                must originate from the verified
                authenticated backend quotation.
                ======================================= */}

            {isCreditPayment && (

              <CreditPaymentSummary
                creditBreakdown={
                  creditBreakdown
                }
              />

            )}

            {/* =======================================
                FINAL ORDER CONFIRMATION INFORMATION
                ======================================= */}

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#F5F8FF] p-3">

              <ShieldCheck
                size={17}

                className="shrink-0 text-[#3654FF]"
              />

              <div>

                <p className="text-[11px] leading-5 text-gray-500">

                  Your order will be submitted after you
                  explicitly confirm the final details.

                </p>

                {/* NEW: CREDIT AMOUNT CHANGE NOTICE */}

                {isCreditPayment && creditBreakdown && (

                  <p className="mt-2 text-[11px] leading-5 text-gray-500">

                    If you want to change your intended
                    cash amount, select

                    {" "}

                    <span className="font-semibold text-[#3654FF]">

                      Change Credit Amount

                    </span>

                    {" "}

                    from the available order review actions
                    before confirming your order.

                  </p>

                )}

                {/* EXISTING PAYMENT VERIFICATION NOTICE */}

                {selectedPayment && (

                  <p className="mt-2 text-[11px] leading-5 text-gray-500">

                    Selecting

                    {" "}

                    {selectedPayment.label}

                    {" "}

                    does not mean that payment has
                    already been completed.

                  </p>

                )}

              </div>

            </div>

          </>
        )}

        {/* ===========================================
            CONVERSATIONAL CART INFORMATION
            =========================================== */}

        {!finalReview &&

          hasItems && (

            <div className="mt-4 space-y-2 border-t border-[#E5EAF5] pt-3">

              <p className="text-[11px] leading-5 text-[#17265B]">

                You can continue adding products to your
                current selection by telling the assistant
                the product name, flavour and quantity.

              </p>

              <p className="text-[10px] leading-5 text-gray-500">

                Type "Show my cart" to view your current
                selection or "Clear my cart" to start a
                new product selection.

              </p>

              <p className="text-[10px] leading-5 text-gray-500">

                Final delivery charges and payment
                eligibility are verified during checkout.

              </p>

            </div>

          )}

      </div>

    </div>
  );
}