import {
    Wallet,
    Banknote,
    Landmark,
    ReceiptText,
    ArrowRight,
    CheckCircle2,
    ShieldCheck,
    AlertCircle,
    Loader2,
  } from "lucide-react";
  
  // =====================================================
  // SUPPORTED PAYMENT METHODS
  //
  // Only the following four payment methods are supported:
  //
  // 1. CASH
  // 2. BANK_TRANSFER
  // 3. CHEQUE
  // 4. CREDIT
  //
  // Cash on Delivery and other unsupported payment
  // methods are excluded.
  //
  // Payment eligibility remains controlled by the
  // authenticated backend.
  // =====================================================
  
  const SUPPORTED_PAYMENT_METHODS = Object.freeze([
    "CASH",
    "BANK_TRANSFER",
    "CHEQUE",
    "CREDIT",
  ]);
  
  // =====================================================
  // PAYMENT METHOD PRESENTATION
  //
  // These configurations describe payment methods.
  //
  // They do not define whether the customer is allowed
  // to use a particular payment method.
  //
  // Existing brand colours and icons are preserved.
  // =====================================================
  
  const PAYMENT_CONFIG = Object.freeze({
  
    // ===================================================
    // CASH PAYMENT
    // ===================================================
  
    CASH: {
      label: "Cash",
  
      icon: Banknote,
  
      description:
        "Pay for your wholesale ice cream order using the cash payment arrangement confirmed by the company.",
    },
  
    // ===================================================
    // BANK TRANSFER PAYMENT
    // ===================================================
  
    BANK_TRANSFER: {
      label: "Bank Transfer",
  
      icon: Landmark,
  
      description:
        "Transfer the payment according to the company's bank payment instructions. Payment is subject to administrator verification.",
    },
  
    // ===================================================
    // CHEQUE PAYMENT
    // ===================================================
  
    CHEQUE: {
      label: "Cheque",
  
      icon: ReceiptText,
  
      description:
        "Pay for your wholesale order using a cheque according to the company's accepted payment terms.",
    },
  
    // ===================================================
    // CREDIT PAYMENT
    // ===================================================
  
    CREDIT: {
      label: "Credit",
  
      icon: Wallet,
  
      description:
        "Purchase using the approved credit arrangement for your wholesale account.",
    },
  
  });
  
  // =====================================================
  // NORMALIZE PAYMENT METHOD CODE
  //
  // Examples:
  //
  // cash          -> CASH
  // Cash          -> CASH
  // bank transfer -> BANK_TRANSFER
  // Bank Transfer -> BANK_TRANSFER
  // cheque        -> CHEQUE
  // Credit        -> CREDIT
  // =====================================================
  
  function normalizePaymentCode(value) {
  
    return String(value ?? "")
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, "_");
  }
  
  // =====================================================
  // CHECK SUPPORTED PAYMENT METHOD
  //
  // Reject:
  //
  // CASH_ON_DELIVERY
  // CARD
  // ONLINE_PAYMENT
  // Other unsupported payment methods
  // =====================================================
  
  function isSupportedPaymentMethod(code) {
  
    return SUPPORTED_PAYMENT_METHODS.includes(
      normalizePaymentCode(code)
    );
  }
  
  // =====================================================
  // NORMALIZE BACKEND PAYMENT METHODS
  //
  // Supports existing backend response formats:
  //
  // Format 01:
  //
  // [
  //   "CASH",
  //   "BANK_TRANSFER",
  //   "CHEQUE",
  //   "CREDIT"
  // ]
  //
  // Format 02:
  //
  // [
  //   {
  //     code: "CHEQUE",
  //     label: "Cheque",
  //     available: true,
  //     eligible: true,
  //     requiresDetails: false
  //   }
  // ]
  //
  // Rules:
  //
  // 1. Only supported payment methods are displayed.
  // 2. Ineligible methods are excluded.
  // 3. Unavailable methods are excluded.
  // 4. Duplicate methods are excluded.
  // 5. Existing backend requirements are preserved.
  // 6. Payment methods follow the configured order.
  //
  // No unsupported payment method is automatically added.
  // =====================================================
  
  function normalizePaymentMethods(methods) {
  
    if (!Array.isArray(methods)) {
      return [];
    }
  
    const result = [];
  
    const seen = new Set();
  
    for (const method of methods) {
  
      // =================================================
      // VALIDATE PAYMENT METHOD RECORD
      // =================================================
  
      if (
        !method ||
        (
          typeof method !== "string" &&
          (
            typeof method !== "object" ||
            Array.isArray(method)
          )
        )
      ) {
        continue;
      }
  
      // =================================================
      // CHECK BACKEND PAYMENT ELIGIBILITY
      // =================================================
  
      if (
        method.available === false ||
        method.eligible === false
      ) {
        continue;
      }
  
      // =================================================
      // GET NORMALIZED PAYMENT METHOD CODE
      // =================================================
  
      const code =
        normalizePaymentCode(
  
          typeof method === "string"
  
            ? method
  
            : method.code
  
        );
  
      // =================================================
      // ONLY ALLOW THE FOUR SUPPORTED PAYMENT METHODS
      // =================================================
  
      if (
        !isSupportedPaymentMethod(code)
      ) {
        continue;
      }
  
      // =================================================
      // PREVENT DUPLICATE PAYMENT METHODS
      // =================================================
  
      if (seen.has(code)) {
        continue;
      }
  
      seen.add(code);
  
      // =================================================
      // GET PAYMENT METHOD PRESENTATION
      // =================================================
  
      const configuration =
        PAYMENT_CONFIG[code];
  
      if (!configuration) {
        continue;
      }
  
      // =================================================
      // PREPARE PAYMENT METHOD
      //
      // The configured labels ensure that only the
      // following names are displayed:
      //
      // Cash
      // Bank Transfer
      // Cheque
      // Credit
      // =================================================
  
      result.push({
  
        code,
  
        label:
          configuration.label,
  
        description:
          typeof method.description === "string" &&
          method.description.trim()
  
            ? method.description.trim()
  
            : configuration.description,
  
        icon:
          configuration.icon,
  
        // Preserve backend requirements for additional
        // bank transfer or cheque payment information.
  
        requiresDetails:
          method.requiresDetails === true,
  
      });
    }
  
    // ===================================================
    // SORT PAYMENT METHODS
    //
    // Existing backend ordering does not affect the
    // displayed payment method order.
    //
    // 1. Cash
    // 2. Bank Transfer
    // 3. Cheque
    // 4. Credit
    // ===================================================
  
    return result.sort(
      (first, second) =>
  
        SUPPORTED_PAYMENT_METHODS.indexOf(
          first.code
        ) -
  
        SUPPORTED_PAYMENT_METHODS.indexOf(
          second.code
        )
    );
  }
  
  // =====================================================
  // MAIN CHATBOT PAYMENT OPTIONS COMPONENT
  //
  // Existing props preserved:
  //
  // methods
  // selectedMethod
  // onSelect
  // disabled
  // busy
  // error
  //
  // Existing checkout callback preserved:
  //
  // onSelect("CASH")
  // onSelect("BANK_TRANSFER")
  // onSelect("CHEQUE")
  // onSelect("CREDIT")
  //
  // No order is created directly by this component.
  // =====================================================
  
  export default function ChatbotPaymentOptions({
  
    methods = [],
  
    selectedMethod = "",
  
    onSelect,
  
    disabled = false,
  
    busy = false,
  
    error = "",
  
  }) {
  
    // ===================================================
    // AVAILABLE PAYMENT METHODS
    // ===================================================
  
    const paymentMethods =
      normalizePaymentMethods(
        methods
      );
  
    // ===================================================
    // CURRENTLY SELECTED PAYMENT METHOD
    // ===================================================
  
    const currentSelectedMethod =
      normalizePaymentCode(
        selectedMethod
      );
  
    // ===================================================
    // PREVENT INTERACTION DURING PROCESSING
    // ===================================================
  
    const locked =
      disabled || busy;
  
    // ===================================================
    // HANDLE PAYMENT METHOD SELECTION
    //
    // Only available and supported payment methods
    // can be selected.
    //
    // The existing checkout hook is responsible
    // for further payment verification.
    // ===================================================
  
    function handlePaymentSelection(value) {
  
      if (
        locked ||
        typeof onSelect !== "function"
      ) {
        return;
      }
  
      const code =
        normalizePaymentCode(
          value
        );
  
      // Only allow the four supported payment methods.
  
      if (
        !isSupportedPaymentMethod(code)
      ) {
        return;
      }
  
      // Ensure that the selected payment method
      // was provided by the authenticated backend.
  
      const availableMethod =
        paymentMethods.find(
          (method) =>
            method.code === code
        );
  
      if (!availableMethod) {
        return;
      }
  
      // Continue using the existing checkout hook.
  
      onSelect(
        availableMethod.code
      );
    }
  
    // ===================================================
    // MAIN PAYMENT METHOD UI
    // ===================================================
  
    return (
  
      <div className="overflow-hidden rounded-2xl border border-[#DCE6FF] bg-white shadow-sm">
  
        {/* =============================================
            PAYMENT HEADER
            ============================================= */}
  
        <div className="flex items-start gap-3 border-b border-[#E5EAF5] bg-[#F5F8FF] p-4">
  
          {/* PAYMENT HEADER ICON */}
  
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#3654FF]">
  
            <Wallet size={23} />
  
          </div>
  
          {/* PAYMENT HEADER DETAILS */}
  
          <div>
  
            <h3 className="text-sm font-bold text-[#17265B]">
  
              Select Payment Method
  
            </h3>
  
            <p className="mt-1 text-xs leading-5 text-gray-500">
  
              Choose an available payment method
              for your wholesale order.
  
            </p>
  
          </div>
  
        </div>
  
        {/* =============================================
            PAYMENT BODY
            ============================================= */}
  
        <div className="space-y-3 p-4">
  
          {/* ===========================================
              AVAILABLE PAYMENT METHODS
  
              CASH
              BANK_TRANSFER
              CHEQUE
              CREDIT
  
              Only backend-approved payment methods
              are displayed.
              =========================================== */}
  
          {paymentMethods.length > 0 ? (
  
            paymentMethods.map((method) => {
  
              const Icon =
                method.icon;
  
              const selected =
                currentSelectedMethod ===
                method.code;
  
              const isBankTransfer =
                method.code === "BANK_TRANSFER";
  
              const isCheque =
                method.code === "CHEQUE";
  
              const isCredit =
                method.code === "CREDIT";
  
              return (
  
                <button
                  key={method.code}
  
                  type="button"
  
                  onClick={() =>
                    handlePaymentSelection(
                      method.code
                    )
                  }
  
                  disabled={
                    locked ||
                    typeof onSelect !== "function"
                  }
  
                  aria-pressed={
                    selected
                  }
  
                  className={`group flex w-full items-start gap-3 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected
  
                      ? "border-[#3654FF] bg-[#EDF1FF]"
  
                      : "border-[#E5EAF5] bg-white hover:border-[#A8B8FF] hover:bg-[#FAFBFF]"
                  }`}
                >
  
                  {/* ===================================
                      PAYMENT METHOD ICON
                      =================================== */}
  
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      selected
  
                        ? "bg-[#3654FF] text-white"
  
                        : "bg-[#EAF0FF] text-[#3654FF]"
                    }`}
                  >
  
                    <Icon size={21} />
  
                  </div>
  
                  {/* ===================================
                      PAYMENT METHOD DETAILS
                      =================================== */}
  
                  <div className="min-w-0 flex-1">
  
                    {/* PAYMENT METHOD NAME */}
  
                    <p className="text-sm font-bold text-[#17265B]">
  
                      {method.label}
  
                    </p>
  
                    {/* PAYMENT METHOD DESCRIPTION */}
  
                    <p className="mt-1 text-[11px] leading-5 text-gray-500">
  
                      {method.description}
  
                    </p>
  
                    {/* ===============================
                        BANK TRANSFER INFORMATION
  
                        Existing administrator payment
                        verification is preserved.
                        =============================== */}
  
                    {isBankTransfer && (
  
                      <div className="mt-2 flex items-start gap-1.5">
  
                        <ShieldCheck
                          size={13}
                          className="mt-0.5 shrink-0 text-[#3654FF]"
                        />
  
                        <p className="text-[10px] font-medium leading-4 text-[#3654FF]">
  
                          Subject to administrator
                          payment verification.
  
                        </p>
  
                      </div>
  
                    )}
  
                    {/* ===============================
                        CHEQUE PAYMENT INFORMATION
                        =============================== */}
  
                    {isCheque && (
  
                      <div className="mt-2 flex items-start gap-1.5">
  
                        <ShieldCheck
                          size={13}
                          className="mt-0.5 shrink-0 text-[#3654FF]"
                        />
  
                        <p className="text-[10px] font-medium leading-4 text-[#3654FF]">
  
                          Subject to cheque verification
                          and clearance.
  
                        </p>
  
                      </div>
  
                    )}
  
                    {/* ===============================
                        CREDIT PAYMENT INFORMATION
  
                        Credit eligibility remains
                        controlled by the backend.
                        =============================== */}
  
                    {isCredit && (
  
                      <div className="mt-2 flex items-start gap-1.5">
  
                        <ShieldCheck
                          size={13}
                          className="mt-0.5 shrink-0 text-[#3654FF]"
                        />
  
                        <p className="text-[10px] font-medium leading-4 text-[#3654FF]">
  
                          Subject to approved
                          wholesale credit terms.
  
                        </p>
  
                      </div>
  
                    )}
  
                    {/* ===============================
                        ADDITIONAL PAYMENT DETAILS
  
                        Examples:
  
                        Bank transfer reference.
                        Cheque information.
                        Supporting payment document.
  
                        Requirements are determined
                        by the authenticated backend.
                        =============================== */}
  
                    {method.requiresDetails && (
  
                      <p className="mt-2 text-[10px] font-semibold text-[#3654FF]">
  
                        Additional payment information required.
  
                      </p>
  
                    )}
  
                    {/* SELECTED METHOD STATUS */}
  
                    {selected && (
  
                      <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
  
                        <CheckCircle2 size={12} />
  
                        Selected payment method
  
                      </p>
  
                    )}
  
                  </div>
  
                  {/* ===================================
                      CURRENT SELECTION INDICATOR
                      =================================== */}
  
                  <div className="shrink-0 pt-1 text-[#3654FF]">
  
                    {selected ? (
  
                      <CheckCircle2 size={19} />
  
                    ) : (
  
                      <ArrowRight
                        size={18}
                        className="transition group-hover:translate-x-1"
                      />
  
                    )}
  
                  </div>
  
                </button>
  
              );
            })
  
          ) : (
  
            /* =========================================
               NO VERIFIED PAYMENT METHODS
               ========================================= */
  
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
  
              <AlertCircle
                size={18}
                className="shrink-0 text-amber-600"
              />
  
              <div>
  
                <p className="text-xs font-semibold text-amber-800">
  
                  Payment Methods Unavailable
  
                </p>
  
                <p className="mt-1 text-xs leading-5 text-amber-800">
  
                  No supported payment methods are currently
                  available for your wholesale account.
                  Please try again or contact the company.
  
                </p>
  
              </div>
  
            </div>
  
          )}
  
          {/* ===========================================
              PAYMENT PROCESSING STATUS
              =========================================== */}
  
          {busy && (
  
            <div
              role="status"
              className="flex items-center justify-center gap-2 rounded-xl bg-[#EDF1FF] px-3 py-3 text-xs font-medium text-[#3654FF]"
            >
  
              <Loader2
                size={16}
                className="animate-spin"
              />
  
              Verifying payment eligibility...
  
            </div>
  
          )}
  
          {/* ===========================================
              PAYMENT ERROR
              =========================================== */}
  
          {error && (
  
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700"
            >
  
              <AlertCircle
                size={16}
                className="shrink-0"
              />
  
              {error}
  
            </div>
  
          )}
  
          {/* ===========================================
              PAYMENT INFORMATION
  
              Selecting a payment method does not:
  
              - Create a new order.
              - Automatically approve payment.
              - Mark an order as paid.
              - Approve customer credit.
              - Confirm cheque clearance.
  
              Existing checkout and payment backend
              functionality remains responsible.
              =========================================== */}
  
          <div className="flex items-start gap-2 rounded-xl bg-[#F5F8FF] p-3">
  
            <ShieldCheck
              size={17}
              className="shrink-0 text-[#3654FF]"
            />
  
            <p className="text-[11px] leading-5 text-gray-500">
  
              Payment methods are verified against your
              wholesale account. Your order and payment
              information will be processed according to
              the selected payment method. Selecting a method
              does not mean that payment has already been completed.
  
            </p>
  
          </div>
  
        </div>
  
      </div>
  
    );
  }